import economy from '../../data/economy.json';
import weaponsData from '../../data/weapons.json';
import { clearDef, weaponDefs } from './config';
import type { MetaSave } from './meta';
import { getActForWave } from './waves';
import type { World } from './world';

export type Tier = 'blue' | 'purple' | 'orange';

/** 充能补给按毁灭充能口径给 25% 击杀进度 */
const CHARGE_SUPPLY_KILLS = Math.round(clearDef.killsPerCharge * 0.25);

export interface Card {
  kind: 'weapon' | 'mod' | 'system' | 'supply';
  tier: Tier;
  id: string;
  name: string;
  desc: string;
  forWeapon?: string;
}

export interface ShopItem {
  slot: 'weapon' | 'mod' | 'charge';
  tier: Tier;
  id: string;
  name: string;
  desc: string;
  price: number;
  sold: boolean;
  forWeapon?: string;
  system?: boolean;
}

export interface RunPicks {
  /** 连续非橙卡计数（保底阈值 6 张） */
  orangeSince: number;
  /** 连续全蓝三选一次数（保底阈值 2 次） */
  allBlueStreak: number;
  rerollCount: number;
  rerollFreeUsed: boolean;
}

export function newPicks(): RunPicks {
  return { orangeSince: 0, allBlueStreak: 0, rerollCount: 0, rerollFreeUsed: false };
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

interface ModCand {
  modId: string;
  forWeapon: string;
  tier: Tier;
  system: boolean;
}

function modPool(w: World, meta: MetaSave, onlySystem = false): ModCand[] {
  const out: ModCand[] = [];
  if (!onlySystem) {
    for (const wp of w.weapons) {
      const mods = (wp.mods as string[]).slice();
      const def = weaponsData.weapons.find((x) => x.id === wp.id);
      if (!def) continue;
      for (const mid of def.mods) {
        if (mods.includes(mid)) continue;
        const m = modMap[mid];
        if (m) out.push({ modId: mid, forWeapon: wp.id, tier: m.tier, system: false });
      }
    }
  }
  for (const mid of meta.systemMods) {
    if (w.systemMods.has(mid)) continue;
    const m = modMap[mid];
    if (m) out.push({ modId: mid, forWeapon: '', tier: m.tier, system: true });
  }
  return out;
}

function modCard(c: ModCand): Card {
  const m = modMap[c.modId];
  if (c.system) {
    return { kind: 'system', tier: c.tier, id: c.modId, name: m.name, desc: m.effect };
  }
  return {
    kind: 'mod',
    tier: c.tier,
    id: c.modId,
    forWeapon: c.forWeapon,
    name: `${weaponNameMap[c.forWeapon] ?? c.forWeapon} · ${m.name}`,
    desc: m.effect,
  };
}

function supplyCard(rng: () => number): Card {
  if (rng() < 0.5) {
    return { kind: 'supply', tier: 'blue', id: 'scrap', name: '+40 废料', desc: '立即获得 40 局内废料' };
  }
  return { kind: 'supply', tier: 'blue', id: 'charge', name: '+25% 毁灭充能', desc: `毁灭充能进度 +${CHARGE_SUPPLY_KILLS} 击杀` };
}

function weaponCardFor(id: string): Card {
  const heavy = weaponDefs[id]?.layer === 'heavy';
  return {
    kind: 'weapon',
    tier: heavy ? 'orange' : 'blue',
    id,
    name: weaponNameMap[id] ?? id,
    desc: weaponRoleMap[id] ?? '',
  };
}

interface WeaponRoll {
  card: Card | null;
}

function rollWeaponSlot(
  w: World,
  meta: MetaSave,
  completedWave: number,
  picks: RunPicks | null,
  forceOrange: boolean,
  rng: () => number,
  exclude: string[] = [],
): WeaponRoll {
  const normalPool = economy.basePool.weapons.filter((id) => !w.hasWeapon(id) && !exclude.includes(id));
  const heavyOwned = w.weapons.filter((x) => x.heavy).length;
  const unlockedHeavy = economy.meta.weaponBlueprints
    .map((b) => b.id)
    .filter((id) => meta.blueprints.includes(id) && !w.hasWeapon(id) && !exclude.includes(id));
  const canHeavy =
    completedWave >= economy.draft.heavyEntryWave &&
    heavyOwned < economy.draft.maxHeavyOwned &&
    unlockedHeavy.length > 0;
  let pct = 0;
  if (canHeavy) {
    const row = economy.rarity.weaponSlot.heavyByOwned.find((r) => r.owned === heavyOwned);
    pct = row?.orangePct ?? 0;
    if (forceOrange) pct = 100;
  }
  const wantOrange = canHeavy && rng() * 100 < pct;
  if (wantOrange) return { card: weaponCardFor(rngPick(unlockedHeavy, rng)) };
  if (normalPool.length > 0) return { card: weaponCardFor(rngPick(normalPool, rng)) };
  if (canHeavy) return { card: weaponCardFor(rngPick(unlockedHeavy, rng)) };
  return { card: null };
}

function tierWeightsForMod(completedWave: number, atLeastPurple: boolean): Record<Tier, number> {
  const act = getActForWave(Math.min(12, completedWave + 1)).act;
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

export function makeDraft(w: World, picks: RunPicks, meta: MetaSave, completedWave: number, rng: () => number = Math.random): Card[] {
  const cards: Card[] = [];
  const forceOrange = picks.orangeSince >= economy.rarity.pity.orange.afterNonOrangeOffers;
  const weapon = rollWeaponSlot(w, meta, completedWave, picks, forceOrange, rng);
  cards.push(weapon.card ?? supplyCard(rng));
  const pool = modPool(w, meta);
  const minPurple = picks.allBlueStreak >= economy.rarity.pity.purple.afterAllBlueDrafts;
  const weights = tierWeightsForMod(completedWave, minPurple);
  const cand = pickModCand(pool, weights, rng, minPurple);
  cards.push(cand ? modCard(cand) : supplyCard(rng));
  cards.push(supplyCard(rng));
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
  }
  else if (card.kind === 'mod') w.addWeaponMod(card.forWeapon ?? '', card.id);
  else if (card.kind === 'system') w.addSystemMod(card.id);
  else if (card.kind === 'supply') {
    if (card.id === 'scrap') w.scrap += 40;
    else if (card.id === 'charge') w.gainChargeProgress(CHARGE_SUPPLY_KILLS);
    else if (card.id === 'supply_pack') {
      w.scrap += 60;
      w.gainChargeProgress(CHARGE_SUPPLY_KILLS);
    }
  }
}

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
  // 商店武器不与本次三选一的武器卡重复（避免同一把武器两边同时卖、确认时冲突）
  const wp = rollWeaponSlot(w, meta, completedWave, null, false, rng, excludeWeapons).card;
  if (wp) {
    const base = wp.tier === 'orange' ? economy.shop.priceByTier.weapon.orange : economy.shop.priceByTier.weapon.blue;
    items.push({ slot: 'weapon', tier: wp.tier, id: wp.id, name: wp.name, desc: wp.desc, price: Math.round(base * discount), sold: false });
  }
  const pool = modPool(w, meta).filter((c) => !excludeMods.includes(c.modId));
  const minPurple = completedWave > 0 && completedWave % 4 === 0;
  const weights = tierWeightsForMod(completedWave, false);
  const cand = pickModCand(pool, weights, rng, minPurple);
  if (cand) {
    const m = modMap[cand.modId];
    const base = (economy.shop.priceByTier.mod as Record<string, number>)[cand.tier] ?? 50;
    items.push({
      slot: 'mod',
      tier: cand.tier,
      id: cand.modId,
      forWeapon: cand.forWeapon,
      system: cand.system,
      name: cand.system ? m.name : `${weaponNameMap[cand.forWeapon] ?? cand.forWeapon} · ${m.name}`,
      desc: m.effect,
      price: Math.round(base * discount),
      sold: false,
    });
  }
  items.push({
    slot: 'charge',
    tier: 'blue',
    id: 'charge',
    name: '充能补给',
    desc: `毁灭充能进度 +25%（${CHARGE_SUPPLY_KILLS} 击杀）`,
    price: Math.round(economy.shop.priceByTier.charge.blue * discount),
    sold: false,
  });
  return items;
}

export function buyShopItem(w: World, item: ShopItem): boolean {
  if (item.sold || w.scrap < item.price) return false;
  w.scrap -= item.price;
  item.sold = true;
  if (item.slot === 'weapon') w.grantWeapon(item.id);
  else if (item.slot === 'mod') {
    if (item.system) w.addSystemMod(item.id);
    else w.addWeaponMod(item.forWeapon ?? '', item.id);
  } else w.gainChargeProgress(CHARGE_SUPPLY_KILLS);
  return true;
}

export function makeBossLoot(w: World, picks: RunPicks, meta: MetaSave, rng: () => number = Math.random): Card[] {
  const cards: Card[] = [];
  const pool = modPool(w, meta);
  const forceOrange = picks.orangeSince >= economy.rarity.pity.orange.afterNonOrangeOffers;
  const modCands = pool.filter((c) => !c.system && (c.tier === 'purple' || c.tier === 'orange'));
  const sysCands = pool.filter((c) => c.system && (c.tier === 'purple' || c.tier === 'orange'));
  const pickByTier = (cands: ModCand[]): ModCand | null => {
    if (!cands.length) return null;
    const orange = cands.filter((c) => c.tier === 'orange');
    const wO = economy.rarity.bossLoot.weights.orange;
    const chosenTier: Tier = orange.length && rng() * 100 < wO ? 'orange' : 'purple';
    const t = cands.filter((c) => c.tier === chosenTier);
    return rngPick(t.length ? t : cands, rng);
  };
  let modCand = pickByTier(modCands);
  let sysCand = pickByTier(sysCands);
  if (forceOrange) {
    const modOrange = modCands.find((c) => c.tier === 'orange');
    const sysOrange = sysCands.find((c) => c.tier === 'orange');
    if (modCand && modCand.tier !== 'orange') modCand = (sysOrange ? null : modOrange) ?? modCand;
    if (sysCand && sysCand.tier !== 'orange') sysCand = sysOrange ?? sysCand;
  }
  cards.push(modCand ? modCard(modCand) : supplyCard(rng));
  if (sysCand) cards.push(modCard(sysCand));
  else {
    const alt = modCands.filter((c) => !modCand || c.modId !== modCand.modId);
    cards.push(alt.length ? modCard(rngPick(alt, rng)) : supplyCard(rng));
  }
  cards.push({
    kind: 'supply',
    tier: 'blue',
    id: 'supply_pack',
    name: '补给包',
    desc: `+60 废料，且毁灭充能进度 +25%（${CHARGE_SUPPLY_KILLS} 击杀）`,
  });
  const nonOrange = cards.filter((c) => c.tier !== 'orange').length;
  picks.orangeSince = cards.some((c) => c.tier === 'orange') ? 0 : picks.orangeSince + nonOrange;
  return cards;
}

export function upgradeCost(w: World, id: string): number | null {
  const wp = w.weaponById(id);
  if (!wp || wp.level >= economy.upgrade.maxLevel) return null;
  return economy.upgrade.costs[wp.level - 1] ?? null;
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
