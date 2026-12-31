import type { MetaSave } from '../world/meta';
import {
  buyShopItem,
  makeBossLoot,
  makeDraft,
  makeShop,
  newPicks,
  payReroll,
  applyCard,
  shopRefreshPrice,
  type Card,
  type RunPicks,
  type ShopItem,
} from '../world/progression';
import type { World } from '../world/world';

/** 待选位的武器（三选一抽到武器 / 商店买武器后先选空位再落位） */
export interface PendingDeploy {
  source: 'draft' | 'shop';
  cardIdx?: number;
  shopIdx?: number;
  card: Card;
}

export interface RunState {
  /** 正在准备/即将迎战的波次（1–15） */
  nextWave: number;
  /** 上一波结束时是否触发首领战利品（第 3/6/9/12 波） */
  lastBossKilled: boolean;
  picks: RunPicks;
  draft: Card[];
  /** 三选一当前选中卡索引（迎战确认前只标记，不立即生效，可反复更换） */
  draftChosen: number | null;
  /** 选中的武器卡已指定的空槽位（同样在迎战确认时才真正部署） */
  draftSlot: string | null;
  shop: ShopItem[];
  loot: Card[] | null;
  /** 战利品当前选中卡索引（确认前可反复更换） */
  lootChosen: number | null;
  /** 新武器部署：等待玩家点空位 */
  deploy: PendingDeploy | null;
  /** 阵型部署面板（军需整备内随时可打开调整/交换位置） */
  arrangeOpen: boolean;
  /** 已选中的待移动武器实例 uid（同名多座时区分是哪一座） */
  arrangeSel: string | null;
}

export function newRun(): RunState {
  return {
    nextWave: 1,
    lastBossKilled: false,
    picks: newPicks(),
    draft: [],
    draftChosen: null,
    draftSlot: null,
    shop: [],
    loot: null,
    lootChosen: null,
    deploy: null,
    arrangeOpen: false,
    arrangeSel: null,
  };
}

export function prepareQuartermaster(run: RunState, world: World, meta: MetaSave): void {
  const completed = run.nextWave - 1;
  run.draft = makeDraft(world, run.picks, meta, completed);
  run.draftChosen = null;
  run.draftSlot = null;
  const draftWeapons = run.draft.filter((c) => c.kind === 'weapon').map((c) => c.id);
  const draftMods = run.draft.filter((c) => c.kind === 'mod').map((c) => c.id);
  run.shop = makeShop(world, meta, completed, Math.random, draftWeapons, draftMods);
  run.deploy = null;
  run.arrangeOpen = false;
  run.arrangeSel = null;
}

export function prepareLoot(run: RunState, world: World, meta: MetaSave): void {
  run.loot = makeBossLoot(world, run.picks, meta);
  run.lootChosen = null;
}

/**
 * 三选一：只切换选中项，不立即生效（迎战确认时才应用）；确认前可反复更换任意一张。
 * 武器卡选中后先弹出选位面板指定空槽位（槽位也在确认时才真正部署）；再次点击该武器卡可重新选位。
 */
export function pickDraft(run: RunState, world: World, idx: number): boolean {
  if (run.deploy) return false;
  const card = run.draft[idx];
  if (!card) return false;
  if (run.draftChosen === idx && card.kind !== 'weapon') return true;
  run.draftChosen = idx;
  run.draftSlot = null;
  if (card.kind === 'weapon') {
    run.deploy = { source: 'draft', cardIdx: idx, card };
  }
  return true;
}

/** 迎战确认：把当前选中的三选一卡应用到世界（武器卡按已选槽位部署）；失败返回 false 且不改状态 */
export function commitDraft(run: RunState, world: World): boolean {
  if (run.draftChosen === null) return false;
  const card = run.draft[run.draftChosen];
  if (!card) return false;
  if (card.kind === 'weapon') {
    if (!run.draftSlot) return false;
    const wp = world.deployWeapon(card.id, run.draftSlot, 1, []);
    if (!wp) return false;
  } else {
    applyCard(world, card);
  }
  run.draftChosen = null;
  run.draftSlot = null;
  return true;
}

/** 当前选中项是否已完整（武器=还需选定空槽位；改装/补给=选中即可） */
export function draftReady(run: RunState): boolean {
  if (run.draftChosen === null) return false;
  const card = run.draft[run.draftChosen];
  if (!card) return false;
  return card.kind !== 'weapon' || run.draftSlot !== null;
}

/** 战利品：只记录选中卡，不立即生效；确认前可反复更换 */
export function selectLoot(run: RunState, idx: number): boolean {
  if (!run.loot || idx < 0 || idx >= run.loot.length) return false;
  run.lootChosen = idx;
  return true;
}

/** 确认战利品选择：将当前选中的卡应用到世界并清空选中 */
export function confirmLoot(run: RunState, world: World): boolean {
  if (run.lootChosen === null || !run.loot) return false;
  const card = run.loot[run.lootChosen];
  if (!card) return false;
  applyCard(world, card);
  run.lootChosen = null;
  return true;
}

export function rerollDraft(run: RunState, world: World, meta: MetaSave): boolean {
  if (run.deploy) return false;
  if (!payReroll(world, run.picks, meta)) return false;
  run.draft = makeDraft(world, run.picks, meta, run.nextWave - 1);
  run.draftChosen = null;
  run.draftSlot = null;
  return true;
}

/** 花废料刷新商店（全部未售出商品换新；价格每次刷新后递增） */
export function refreshShop(run: RunState, world: World, meta: MetaSave): boolean {
  if (run.deploy) return false;
  const price = shopRefreshPrice(run.picks, meta);
  if (world.scrap < price) return false;
  world.scrap -= price;
  run.picks.shopRerolls++;
  const draftWeapons = run.draft.filter((c) => c.kind === 'weapon').map((c) => c.id);
  const draftMods = run.draft.filter((c) => c.kind === 'mod').map((c) => c.id);
  run.shop = makeShop(world, meta, run.nextWave - 1, Math.random, draftWeapons, draftMods);
  return true;
}

/** 商店：武器格先进入选位，其余格立即结算 */
export function buyShop(run: RunState, world: World, idx: number): boolean {
  const item = run.shop[idx];
  if (!item || item.sold || world.scrap < item.price) return false;
  if (run.deploy) return false;
  if (item.slot === 'weapon') {
    run.deploy = {
      source: 'shop',
      shopIdx: idx,
      card: { kind: 'weapon', tier: item.tier, id: item.id, name: item.name, desc: item.desc },
    };
    return true;
  }
  return buyShopItem(world, item);
}

/** 新武器选位：只能落到空位且类型匹配（武器→墙内 12 位，绝境武器→屋顶 3 位） */
export function deploySlot(run: RunState, world: World, slotKey: string): boolean {
  const d = run.deploy;
  if (!d) return false;
  if (d.source === 'shop') {
    const item = run.shop[d.shopIdx ?? -1];
    if (!item || item.sold || world.scrap < item.price) return false;
    if (run.draftSlot === slotKey) return false; // 该槽位已留给三选一里选中的武器卡
    const wp = world.deployWeapon(d.card.id, slotKey, 1, []);
    if (!wp) return false;
    world.scrap -= item.price;
    item.sold = true;
    run.deploy = null;
    return true;
  }
  // 三选一武器卡：只校验并记录空槽位，真正部署推迟到迎战确认；确认前仍可改选其他卡
  if (!world.canDeployWeapon(d.card.id, slotKey)) return false;
  run.draftChosen = d.cardIdx ?? run.draftChosen;
  run.draftSlot = slotKey;
  run.deploy = null;
  return true;
}

export function cancelDeploy(run: RunState): void {
  // 取消三选一武器选位：同时撤销该卡选中，回到未选状态（可重新选其他卡）
  if (run.deploy?.source === 'draft' && run.draft[run.deploy.cardIdx ?? -1]?.kind === 'weapon') {
    run.draftChosen = null;
    run.draftSlot = null;
  }
  run.deploy = null;
}

export function toggleArrange(run: RunState): void {
  if (run.deploy) return;
  run.arrangeOpen = !run.arrangeOpen;
  run.arrangeSel = null;
}

export function closeArrange(run: RunState): void {
  run.arrangeOpen = false;
  run.arrangeSel = null;
}

/**
 * 阵型部署点格：空槽位 → 把已选武器挪过去；有武器 → 未选时选中它，已选时两把武器交换（同类）；
 * 再次点已选武器 = 取消选择。
 */
export function arrangeSlot(run: RunState, world: World, slotKey: string): boolean {
  if (!run.arrangeOpen || run.deploy) return false;
  const occupant = world.weaponAtSlotKey(slotKey);
  if (!occupant) {
    if (!run.arrangeSel || run.draftSlot === slotKey) return false; // 预留给待部署武器卡的槽位不可挪用
    const ok = world.moveWeapon(run.arrangeSel, slotKey);
    if (ok) run.arrangeSel = null;
    return ok;
  }
  if (!run.arrangeSel) {
    run.arrangeSel = occupant.uid;
    return true;
  }
  if (run.arrangeSel === occupant.uid) {
    run.arrangeSel = null;
    return true;
  }
  const ok = world.moveWeapon(run.arrangeSel, slotKey);
  if (ok) run.arrangeSel = null;
  return ok;
}
