import economy from '../../data/economy.json';
import weaponsData from '../../data/weapons.json';
import { SLOT_COUNT, boostCfg, boostDefs, weaponDefs, type BoostDef } from './config';
import type { MetaSave } from './meta';
import { getActForWave, WAVE_COUNT, WAVES_PER_ACT } from './waves';
import type { World } from './world';

export type Tier = 'blue' | 'purple' | 'orange';
export type CardKind = 'weapon' | 'mod' | 'supply' | 'boost';
type WeightKind = 'weapon' | 'mod' | 'supply';

export interface Card {
  kind: CardKind;
  tier: Tier;
  id: string;
  name: string;
  desc: string;
  forWeapon?: string;
}

export interface ShopItem {
  slot: 'weapon' | 'mod' | 'boost';
  tier: Tier;
  id: string;
  name: string;
  desc: string;
  price: number;
  sold: boolean;
  forWeapon?: string;
}

export interface RunPicks {
  /** 连续非橙卡计数（保底阈值 6 张） */
  orangeSince: number;
  /** 连续全蓝三选一次数（保底阈值 2 次） */
  allBlueStreak: number;
  rerollCount: number;
  rerollFreeUsed: boolean;
  /** 本局已刷新商店次数（刷新价格递增） */
  shopRerolls: number;
}

export function newPicks(): RunPicks {
  return { orangeSince: 0, allBlueStreak: 0, rerollCount: 0, rerollFreeUsed: false, shopRerolls: 0 };
}

interface ModInfo {
  id: string;
  name: string;
  for: string;
  tier: Tier;
  effect: string;
}

const modMap: Record<string, ModInfo> = Object.fromEntries(
  (weaponsData.mods as unknown as ModInfo[]).map((m) => [m.id, m]),
);
const weaponNameMap: Record<string, string> = Object.fromEntries(
  (weaponsData.weapons as { id: string; name: string; role: string }[]).map((w) => [w.id, w.name]),
);
const weaponRoleMap: Record<string, string> = Object.fromEntries(
  (weaponsData.weapons as { id: string; name: string; role: string }[]).map((w) => [w.id, w.role]),
);

function rngPick<T>(arr: T[], rng: () => number): T {
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
}

/** 12 个普通武器位是否已摆满：满了以后三选一、重抽与商店不再出售任何普通武器（屋顶还有空位时绝境武器仍按原概率出） */
function normalWeaponsFull(w: World): boolean {
  return w.weapons.filter((x) => !x.heavy).length >= SLOT_COUNT;
}

interface ModCand {
  modId: string;
  forWeapon: string;
  tier: Tier;
}

/** 可改装池：按武器类型去重（同名多座共享改装），只列尚未装配的改装 */
function modPool(w: World): ModCand[] {
  const out: ModCand[] = [];
  const seenType = new Set<string>();
  for (const wp of w.weapons) {
    if (seenType.has(wp.id)) continue;
    seenType.add(wp.id);
    const mods = wp.mods.slice();
    const def = weaponsData.weapons.find((x) => x.id === wp.id);
    if (!def) continue;
    for (const mid of def.mods) {
      if (mods.includes(mid)) continue;
      const m = modMap[mid];
      if (m) out.push({ modId: mid, forWeapon: wp.id, tier: m.tier });
    }
  }
  return out;
}

function modCard(c: ModCand): Card {
  const m = modMap[c.modId];
  return {
    kind: 'mod',
    tier: c.tier,
    id: c.modId,
    forWeapon: c.forWeapon,
    name: `${weaponNameMap[c.forWeapon] ?? c.forWeapon} · ${m.name}`,
    desc: m.effect,
  };
}

function supplyCard(rng: () => number, used?: Set<string>): Card {
  const options: Card[] = [
    { kind: 'supply', tier: 'blue', id: 'scrap', name: '+40 废料', desc: '立即获得 40 局内废料' },
    { kind: 'supply', tier: 'blue', id: 'scrap_big', name: '+70 废料', desc: '立即获得 70 局内废料' },
  ];
  const pool = options.filter((c) => !used?.has(`supply:${c.id}`));
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] : rngPick(options, rng);
}

function weaponCardFor(id: string, dup: boolean): Card {
  const heavy = weaponDefs[id]?.layer === 'heavy';
  const role = weaponRoleMap[id] ?? '';
  return {
    kind: 'weapon',
    tier: heavy ? 'orange' : 'blue',
    id,
    name: weaponNameMap[id] ?? id,
    desc: dup ? `${role} · 同名可再添一座` : role,
  };
}

function boostCard(def: BoostDef): Card {
  return { kind: 'boost', tier: def.tier, id: def.id, name: def.name, desc: def.desc };
}

/** 强化是否还能被抽到：极速整备有层数上限，其余三张可一直叠加/重复拿 */
function boostAvailable(w: World, def: BoostDef): boolean {
  if (def.id === 'heavy_cooldown') return w.heavyCdStacks < boostCfg.heavyCdMaxStacks;
  return true;
}

/** 从后备强化池取一张未用过的（可选优先橙卡以满足橙保底） */
function pickBoostDef(w: World, used: string[], rng: () => number, preferOrange = false): BoostDef | null {
  const pool = boostDefs.filter((d) => boostAvailable(w, d) && !used.includes(d.id));
  if (pool.length === 0) return null;
  if (preferOrange) {
    const orange = pool.filter((d) => d.tier === 'orange');
    if (orange.length) return rngPick(orange, rng);
  }
  return rngPick(pool, rng);
}

/**
 * 抽一张武器卡：
 * - 普通武器可重复（未拥有优先，已拥有也能再出一座同名塔把 12 个武器位放满）；
 * - 绝境武器按已拥有数 100/60/10/0 出橙，已拥有不再出；
 * - exclude 用于同一组三选一 / 同一间商店内不重复；
 * - forceOrange 时若可出绝境武器则必出。
 */
function rollWeaponCard(
  w: World,
  meta: MetaSave,
  completedWave: number,
  rng: () => number,
  forceOrange: boolean,
  exclude: string[],
  allowHeavy = true,
): Card | null {
  const excl = new Set(exclude);
  const full = normalWeaponsFull(w);
  const allNormal = full ? [] : economy.basePool.weapons.filter((id) => !excl.has(id));
  const unowned = allNormal.filter((id) => !w.hasWeapon(id));
  const heavyOwned = w.weapons.filter((x) => x.heavy).length;
  const unlockedHeavy = economy.meta.weaponBlueprints
    .map((b) => b.id)
    .filter((id) => meta.blueprints.includes(id) && !w.hasWeapon(id) && !excl.has(id));
  const canHeavy =
    allowHeavy &&
    completedWave >= economy.draft.heavyEntryWave &&
    heavyOwned < economy.draft.maxHeavyOwned &&
    unlockedHeavy.length > 0;
  let pct = 0;
  if (canHeavy) {
    const row = economy.rarity.weaponSlot.heavyByOwned.find((r) => r.owned === heavyOwned);
    pct = row?.orangePct ?? 0;
    if (forceOrange) pct = 100;
  }
  const wantOrange = canHeavy && (forceOrange || rng() * 100 < pct);
  if (wantOrange) return weaponCardFor(rngPick(unlockedHeavy, rng), false);
  if (allNormal.length > 0) {
    // 未拥有的优先（约 60%），其余直接出同名副本；两者最终都能出
    const pool = unowned.length > 0 && (allNormal.length === unowned.length || rng() < 0.6) ? unowned : allNormal;
    const id = rngPick(pool, rng);
    return weaponCardFor(id, w.hasWeapon(id));
  }
  // 普通武器位已满时不再补普通武器；没抽中绝境就返回空，由调用方换成改装/补给
  if (!full && canHeavy) return weaponCardFor(rngPick(unlockedHeavy, rng), false);
  return null;
}

function tierWeightsForMod(completedWave: number, atLeastPurple: boolean): Record<Tier, number> {
  const act = getActForWave(Math.min(WAVE_COUNT, completedWave + 1)).act;
  const row = economy.rarity.modSlot.byAct.find((r) => r.act === act) ?? economy.rarity.modSlot.byAct[0];
  const w: Record<Tier, number> = { blue: row.blue, purple: row.purple, orange: row.orange };
  if (atLeastPurple) {
    w.blue = 0;
  }
  return w;
}

function pickModCand(pool: ModCand[], weights: Record<Tier, number>, rng: () => number, minPurple = false): ModCand | null {
  const tiers: Tier[] = minPurple ? ['purple', 'orange'] : ['blue', 'purple', 'orange'];
  const order = tiers.filter((t) => weights[t] > 0 || minPurple);
  const tryTiers = order.slice().sort((a, b) => (weights[b] || 0) - (weights[a] || 0));
  const total = tryTiers.reduce((n, t) => n + Math.max(minPurple && t !== 'blue' ? weights[t] || 1 : weights[t], 0), 0);
  if (total <= 0) return pool.length ? rngPick(pool, rng) : null;
  let r = rng() * total;
  let chosen: Tier = tryTiers[0];
  for (const t of tryTiers) {
    const wgt = Math.max(minPurple && t !== 'blue' ? weights[t] || 1 : weights[t], 0);
    r -= wgt;
    if (r <= 0) {
      chosen = t;
      break;
    }
  }
  const tierPool = pool.filter((c) => c.tier === chosen);
  if (tierPool.length) return rngPick(tierPool, rng);
  // 目标档位池空则降一档（紫色优先，其次任意）
  const fallback = pool.filter((c) => (minPurple ? c.tier === 'purple' || c.tier === 'orange' : true));
  return fallback.length ? rngPick(fallback, rng) : null;
}

function rollModCard(
  w: World,
  completedWave: number,
  rng: () => number,
  minPurple: boolean,
  usedMods: string[],
): Card | null {
  const pool = modPool(w).filter((c) => !usedMods.includes(c.modId));
  if (pool.length === 0) return null;
  const weights = tierWeightsForMod(completedWave, minPurple);
  const cand = pickModCand(pool, weights, rng, minPurple);
  return cand ? modCard(cand) : null;
}

/** 当前幕的三选一类别权重（武器位 / 改装位 / 补给位），缺省回退第一幕 */
function kindWeightsForWave(completedWave: number): Record<WeightKind, number> {
  const act = getActForWave(Math.min(WAVE_COUNT, completedWave + 1)).act;
  const row = economy.draft.kindWeightsByAct.find((r) => r.act === act) ?? economy.draft.kindWeightsByAct[0];
  return { weapon: row.weapon, mod: row.mod, supply: row.supply };
}

function rollKind(weights: Record<WeightKind, number>, counts: Record<WeightKind, number>, rng: () => number): WeightKind {
  const kinds: WeightKind[] = ['weapon', 'mod', 'supply'];
  const pool = kinds.map((k) => ({ k, w: counts[k] < 2 ? weights[k] : 0 })).filter((x) => x.w > 0);
  if (pool.length === 0) return 'supply';
  const total = pool.reduce((n, x) => n + x.w, 0);
  let r = rng() * total;
  for (const x of pool) {
    r -= x.w;
    if (r <= 0) return x.k;
  }
  return pool[pool.length - 1].k;
}

/** Fisher–Yates 洗牌（用传入 rng，保证可复现测试） */
function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 军需三选一：3 张卡按当前幕的类别权重随机抽（武器 / 改装 / 补给），再洗牌打乱顺序。
 * - 至少 1 张武器卡（只要武器池能出）；
 * - 同类最多 2 张，保证 3 张组合有变化；
 * - 同组不重复；橙/紫保底照旧；
 * - 普通武器可重复获得（已拥有的也能再抽到第二座同名塔）。
 */
export function makeDraft(w: World, picks: RunPicks, meta: MetaSave, completedWave: number, rng: () => number = Math.random): Card[] {
  const forceOrange = picks.orangeSince >= economy.rarity.pity.orange.afterNonOrangeOffers;
  const minPurple = picks.allBlueStreak >= economy.rarity.pity.purple.afterAllBlueDrafts;
  const weights = kindWeightsForWave(completedWave);
  const cards: Card[] = [];
  const counts: Record<WeightKind, number> = { weapon: 0, mod: 0, supply: 0 };
  const usedIds = new Set<string>();
  const usedMods: string[] = [];
  const usedWeapons: string[] = [];

  const addCard = (c: Card): void => {
    if (c.kind === 'weapon') usedWeapons.push(c.id);
    if (c.kind === 'mod') usedMods.push(c.id);
    cards.push(c);
    if (c.kind !== 'boost') counts[c.kind]++;
    usedIds.add(`${c.kind}:${c.id}`);
  };

  // 1) 至少 1 张武器卡（有可出的武器时）；保底橙也优先在这里落实。普通位已满且没有可出的绝境武器时不再出武器卡
  const firstWeapon = rollWeaponCard(w, meta, completedWave, rng, forceOrange, usedWeapons);
  if (firstWeapon) addCard(firstWeapon);
  else weights.weapon = 0;

  // 2) 其余卡按当前幕权重随机类别（同类最多 2 张），池空就换一类
  while (cards.length < economy.draft.options) {
    const hasPurplePool = modPool(w).some(
      (c) => (c.tier === 'purple' || c.tier === 'orange') && !usedMods.includes(c.modId),
    );
    const needPurple = minPurple && hasPurplePool && !cards.some((c) => c.tier === 'purple' || c.tier === 'orange');
    let kind: WeightKind = needPurple ? 'mod' : rollKind(weights, counts, rng);
    let card: Card | null = null;
    for (let attempt = 0; attempt < 3 && !card; attempt++) {
      if (kind === 'weapon') card = rollWeaponCard(w, meta, completedWave, rng, false, usedWeapons);
      else if (kind === 'mod') card = rollModCard(w, completedWave, rng, needPurple, usedMods);
      else card = supplyCard(rng, usedIds);
      if (!card) kind = kind === 'weapon' ? 'mod' : kind === 'mod' ? 'supply' : 'weapon';
    }
    if (!card) card = supplyCard(rng);
    addCard(card);
  }

  // 3) 橙保底兜底：若当前池子可出橙改装而三张都不是橙，则替换一张非武器装备
  if (forceOrange && !cards.some((c) => c.tier === 'orange')) {
    const orangeMod = modPool(w).find((c) => c.tier === 'orange' && !usedMods.includes(c.modId));
    let swapAt = cards.findIndex((c) => c.kind === 'supply');
    if (swapAt < 0) swapAt = cards.findIndex((c) => c.kind === 'mod');
    if (orangeMod && swapAt >= 0) cards[swapAt] = modCard(orangeMod);
  }

  // 3.5) 武器位已满且改装池抽空：把原本会退化成废料的补给卡换成后备强化卡（可重复强化，永不枯竭）
  if (normalWeaponsFull(w) && modPool(w).length === 0) {
    const usedBoosts: string[] = [];
    for (let i = 0; i < cards.length; i++) {
      if (cards[i].kind !== 'supply') continue;
      const def = pickBoostDef(w, usedBoosts, rng, forceOrange && !cards.some((c) => c.tier === 'orange'));
      if (!def) break;
      usedBoosts.push(def.id);
      cards[i] = boostCard(def);
    }
  }

  shuffle(cards, rng);
  const nonOrange = cards.filter((c) => c.tier !== 'orange').length;
  picks.orangeSince = cards.some((c) => c.tier === 'orange') ? 0 : picks.orangeSince + nonOrange;
  const allBlue = cards.every((c) => c.tier === 'blue');
  picks.allBlueStreak = allBlue ? picks.allBlueStreak + 1 : 0;
  return cards;
}

/** 应用卡牌：武器可指定部署槽位（slotKey；不传则按靠下靠右的空位自动落位） */
export function applyCard(w: World, card: Card, slotKey?: string): void {
  if (card.kind === 'weapon') {
    if (slotKey) w.deployWeapon(card.id, slotKey);
    else w.grantWeapon(card.id);
  } else if (card.kind === 'mod') w.addWeaponMod(card.forWeapon ?? '', card.id);
  else if (card.kind === 'boost') w.applyBoost(card.id);
  else if (card.kind === 'supply') {
    if (card.id === 'scrap') w.scrap += 40;
    else if (card.id === 'scrap_big') w.scrap += 70;
    else if (card.id === 'supply_pack') w.scrap += 60;
  }
}

export function shopRefreshPrice(picks: RunPicks, meta: MetaSave): number {
  const r = economy.shop.refresh;
  const base = r.base + r.step * picks.shopRerolls;
  return meta.perks.includes(economy.shop.discountPerk) ? Math.round(base * 0.9) : base;
}

/**
 * 军需商店：按 economy.shop.slots 随机出 4 格（2 武器 + 2 改装）。
 * 武器格可重复出售已有类型的第二座（同名多座）；同一次商店内不重复；
 * 与本次三选一已出现的武器 / 改装互斥，避免两边同时卖同一件。
 */
export function makeShop(
  w: World,
  meta: MetaSave,
  completedWave: number,
  rng: () => number = Math.random,
  excludeWeapons: string[] = [],
  excludeMods: string[] = [],
): ShopItem[] {
  const items: ShopItem[] = [];
  const discount = meta.perks.includes(economy.shop.discountPerk) ? 0.9 : 1;
  const usedWeapons = [...excludeWeapons];
  let firstHeavy = false;
  const weaponSlots = economy.shop.slots.filter((x) => x === 'weapon').length;
  let extraModSlots = 0;
  for (let k = 0; k < weaponSlots; k++) {
    const wp = rollWeaponCard(w, meta, completedWave, rng, false, usedWeapons, !firstHeavy);
    if (!wp) {
      // 普通位已满或没有可出的武器：武器格不卖普通武器，位置改出改装，商店仍保持 4 格
      extraModSlots++;
      continue;
    }
    usedWeapons.push(wp.id);
    if (wp.tier === 'orange') firstHeavy = true;
    const base = wp.tier === 'orange' ? economy.shop.priceByTier.weapon.orange : economy.shop.priceByTier.weapon.blue;
    items.push({ slot: 'weapon', tier: wp.tier, id: wp.id, name: wp.name, desc: wp.desc, price: Math.round(base * discount), sold: false });
  }
  const pool = modPool(w).filter((c) => !excludeMods.includes(c.modId));
  const minPurple = completedWave > 0 && completedWave % WAVES_PER_ACT === 0;
  const weights = tierWeightsForMod(completedWave, false);
  const used: string[] = [];
  const modSlots = economy.shop.slots.filter((x) => x === 'mod').length + extraModSlots;
  for (let k = 0; k < modSlots; k++) {
    const avail = pool.filter((c) => !used.includes(c.modId));
    if (avail.length === 0) break;
    const cand = pickModCand(avail, weights, rng, minPurple && k === 0);
    if (!cand) break;
    used.push(cand.modId);
    const m = modMap[cand.modId];
    const base = (economy.shop.priceByTier.mod as Record<string, number>)[cand.tier] ?? 50;
    items.push({
      slot: 'mod',
      tier: cand.tier,
      id: cand.modId,
      forWeapon: cand.forWeapon,
      name: `${weaponNameMap[cand.forWeapon] ?? cand.forWeapon} · ${m.name}`,
      desc: m.effect,
      price: Math.round(base * discount),
      sold: false,
    });
  }
  // 武器与改装都不够填满 4 格时，空位用后备强化补齐（满配后商店也不空）
  const usedBoosts: string[] = [];
  const offers = economy.shop.offers ?? 4;
  while (items.length < offers) {
    const def = pickBoostDef(w, usedBoosts, rng);
    if (!def) break;
    usedBoosts.push(def.id);
    const base = boostCfg.shopPriceByTier[def.tier] ?? 90;
    items.push({ slot: 'boost', tier: def.tier, id: def.id, name: def.name, desc: def.desc, price: Math.round(base * discount), sold: false });
  }
  return items;
}

export function buyShopItem(w: World, item: ShopItem): boolean {
  if (item.sold || w.scrap < item.price) return false;
  if (item.slot === 'boost' && !w.applyBoost(item.id)) return false;
  w.scrap -= item.price;
  item.sold = true;
  if (item.slot === 'weapon') w.grantWeapon(item.id);
  else if (item.slot === 'mod') w.addWeaponMod(item.forWeapon ?? '', item.id);
  return true;
}

export function makeBossLoot(w: World, picks: RunPicks, meta: MetaSave, rng: () => number = Math.random): Card[] {
  const cards: Card[] = [];
  const pool = modPool(w).filter((c) => c.tier === 'purple' || c.tier === 'orange');
  const forceOrange = picks.orangeSince >= economy.rarity.pity.orange.afterNonOrangeOffers;
  const pickByTier = (cands: ModCand[]): ModCand | null => {
    if (!cands.length) return null;
    const orange = cands.filter((c) => c.tier === 'orange');
    const wO = economy.rarity.bossLoot.weights.orange;
    const chosenTier: Tier = orange.length && rng() * 100 < wO ? 'orange' : 'purple';
    const t = cands.filter((c) => c.tier === chosenTier);
    return rngPick(t.length ? t : cands, rng);
  };
  let first = pickByTier(pool);
  if (forceOrange && first && first.tier !== 'orange') {
    const orange = pool.find((c) => c.tier === 'orange');
    if (orange) first = orange;
  }
  let second = pickByTier(pool.filter((c) => !first || c.modId !== first.modId));
  if (forceOrange && second && second.tier !== 'orange' && first?.tier !== 'orange') {
    const orange = pool.find((c) => c.tier === 'orange' && c.modId !== first?.modId);
    if (orange) second = orange;
  }
  const usedBoosts: string[] = [];
  const nextBoost = (): Card => {
    const def = pickBoostDef(w, usedBoosts, rng, forceOrange);
    if (!def) return supplyCard(rng);
    usedBoosts.push(def.id);
    return boostCard(def);
  };
  cards.push(first ? modCard(first) : nextBoost());
  cards.push(second ? modCard(second) : nextBoost());
  cards.push({
    kind: 'supply',
    tier: 'blue',
    id: 'supply_pack',
    name: '补给包',
    desc: '+60 废料',
  });
  const nonOrange = cards.filter((c) => c.tier !== 'orange').length;
  picks.orangeSince = cards.some((c) => c.tier === 'orange') ? 0 : picks.orangeSince + nonOrange;
  void meta;
  return cards;
}

export function upgradeCost(w: World, idOrUid: string): number | null {
  const wp = w.weaponByUid(idOrUid) ?? w.weaponById(idOrUid);
  if (!wp || wp.level >= economy.upgrade.maxLevel) return null;
  return economy.upgrade.costs[wp.level - 1] ?? null;
}

export function overclockCost(w: World, idOrUid: string): number | null {
  const wp = w.weaponByUid(idOrUid) ?? w.weaponById(idOrUid);
  if (!wp || wp.level < economy.upgrade.maxLevel) return null;
  if ((wp.overclock ?? 0) >= economy.upgrade.overclock.maxStacks) return null;
  return economy.upgrade.overclock.cost;
}

export function rerollPrice(picks: RunPicks, meta: MetaSave): number {
  const rr = economy.draft.reroll;
  const free = meta.perks.includes(rr.firstFreePerk) && !picks.rerollFreeUsed;
  if (free) return 0;
  const base = rr.base + rr.step * picks.rerollCount;
  return meta.perks.includes(rr.discountPerk) ? Math.round(base * 0.9) : base;
}

export function payReroll(w: World, picks: RunPicks, meta: MetaSave): boolean {
  const price = rerollPrice(picks, meta);
  if (w.scrap < price) return false;
  if (price === 0) picks.rerollFreeUsed = true;
  else {
    w.scrap -= price;
    picks.rerollCount++;
  }
  return true;
}
