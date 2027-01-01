import layout from '../../data/layout.json';
import enemies from '../../data/enemies.json';
import weaponsData from '../../data/weapons.json';
import economy from '../../data/economy.json';


export const OUT_W = 1920;
export const OUT_H = 1080;
/** viewport-direct：逻辑坐标 17280 映射到 1920 输出宽，1 逻辑像素 = 1/9 屏像素 */
export const K = OUT_W / layout.logicalSize.width;

const s = (v: number): number => v * K;

export const geo = {
  W: OUT_W,
  H: OUT_H,
  groundY: s(layout.groundY),
  wallX: s(layout.wall.x),
  wallOuterX: s(layout.wall.outerFaceX),
  wallW: s(layout.wall.width),
  wallH: s(layout.wall.height),
  wallTopY: s(layout.wall.topY),
  shelterX: s(layout.shelter.x),
  shelterW: s(layout.shelter.width),
  shelterH: s(layout.shelter.height),
  spawnX: s(layout.spawn.x),
  zombieW: s(layout.zombie.width),
  zombieH: s(layout.zombie.height),
  cell: s(layout.corpsePile.cellWidth),
  cellH: s(layout.corpsePile.cellHeight),
  maxCols: layout.corpsePile.maxColumns,
  maxHeight: layout.corpsePile.maxHeightCells,
  maxZombies: layout.corpsePile.maxZombies,
  weaponW: s(layout.weaponSprite.width),
  weaponH: s(layout.weaponSprite.height),
  heavyW: s(layout.heavySprite.width),
  heavyH: s(layout.heavySprite.height),
  /** 射程：武器为以炮口为圆心的完整圆形（固定半径）；迫击炮另有最小射程（完整环形）；绝境武器杀伤范围为全屏 */
  range: {
    normal: s(layout.ranges.normal),
    special: Math.hypot(OUT_W, OUT_H),
    mortarMin: s(layout.ranges.mortarMin),
  },
  /** 庇护所屋顶顶面 y（重器底座落在屋顶上） */
  roofTopY: s(layout.groundY) - s(layout.shelter.height) - 16,
  breachCount: layout.breach.zombieCount,
  breachHold: layout.breach.holdSeconds,
  overflowPerSec: layout.breach.overflowPerSecond,
  overflowCell: layout.corpsePile.maxHeightCells - 4,
} as const;

export const PILE_CELL_HP = 24;

/** 武器满级后的超频强化：每层花费 / 伤害加成 / 最大层数（单一事实源 economy.upgrade.overclock） */
export const overclockDef = {
  cost: economy.upgrade.overclock.cost as number,
  damagePct: economy.upgrade.overclock.damagePct as number,
  maxStacks: economy.upgrade.overclock.maxStacks as number,
} as const;

export interface BoostDef {
  id: string;
  name: string;
  tier: 'purple' | 'orange';
  desc: string;
}

/** 后备强化池：武器位与改装池抽空后使用（单一事实源 economy.boosts） */
const boostsRaw = (economy as unknown as {
  boosts: {
    items: BoostDef[];
    damagePctPerStack: number;
    heavyCdPctPerStack: number;
    heavyCdMaxStacks: number;
    heavyCdMinMult: number;
    shopPriceByTier: Record<string, number>;
  };
}).boosts;
export const boostDefs: BoostDef[] = boostsRaw.items;
export const boostCfg = {
  damagePctPerStack: boostsRaw.damagePctPerStack,
  heavyCdPctPerStack: boostsRaw.heavyCdPctPerStack,
  heavyCdMaxStacks: boostsRaw.heavyCdMaxStacks,
  heavyCdMinMult: boostsRaw.heavyCdMinMult,
  shopPriceByTier: boostsRaw.shopPriceByTier,
} as const;

export interface EnemyDef {
  id: string;
  name: string;
  tier: string;
  hp: number;
  speed: number;
  climbSpeed?: number;
  climbMult?: number;
  stopDistancePx?: number;
  /** 喷吐者腐蚀普通武器：间隔 / 持续秒数 / 射速倍率（不会停火） */
  suppressEvery?: number;
  suppressSec?: number;
  suppressFactor?: number;
  spawnEvery?: number;
  spawnCount?: number;
  deathSpawn?: number;
  smashEvery?: number;
  smashCount?: number;
  /** 尸语枢机蚀械：间隔 / 目标塔数 / 持续秒数 / 射速倍率（降速不停火） */
  suppressTowersEvery?: number;
  suppressTowersCount?: number;
  suppressTowersSec?: number;
  suppressTowersFactor?: number;
  /** 尸语枢机/血墙本源催墙压城：间隔 / 翻入数量 */
  breachEvery?: number;
  breachCount?: number;
  /** 血墙本源唤山：间隔 / 数量 / 召唤兵种 */
  summonEvery?: number;
  summonCount?: number;
  summonKind?: string;
  /** 血墙本源压城翻入兵种 */
  breachKind?: string;
  /** 血墙本源蚀重器：间隔 / 持续秒数 / 冷却恢复倍率（只减速，不锁死发射） */
  suppressHeavyEvery?: number;
  suppressHeavySec?: number;
  heavyCdFactor?: number;
  /** 尸语枢机亡语：全场普通塔蚀械秒数 */
  deathSuppressSec?: number;
  mass: number;
  scrap: number;
  sprite: { width: number; height: number };
  /** 仅放大视觉渲染画布，不改物理碰撞（缺省 1；首领用于拉开剪影尺寸） */
  visualScale?: number;
  /** 抵墙型首领的入场步速倍率（缺省 1）：让技能在波次内有足够时间生效，而非走完整条战场 */
  approachSpeedMult?: number;
  ability?: string;
}

export const enemyDefs: Record<string, EnemyDef> = Object.fromEntries(
  enemies.types.map((t) => [t.id, t as EnemyDef]),
);

export type EnemyKind =
  | 'walker'
  | 'runner'
  | 'sprinter'
  | 'stout'
  | 'brute'
  | 'climber'
  | 'spitter'
  | 'butcher'
  | 'hive'
  | 'colossus'
  | 'pontifex'
  | 'wellspring';

/** 贫铀弹等改装的增伤对象：壮尸与所有首领（活动僵尸与尸山个体共用同一判定） */
export function isBigZombie(kind: EnemyKind): boolean {
  return kind === 'brute' || enemyDefs[kind]?.tier === 'boss';
}

/** 喷火塔点燃：每秒 3 伤害，持续 4 秒（燃烧层数按武器数据接入） */
export const BURN_DPS = 3;
export const BURN_SECONDS = 4;

/** demo 节奏倍率：行走放慢一点，让尸潮有推进过程；攀墙单独提速，避免高墙爬太久 */
const DEMO_SPEED = 1.35;
/** demo 血量倍率：让武器需要持续扫射才能放倒一只，而不是一碰就碎（否则尸山堆不起来） */
export const DEMO_HP = 2.2;
const DEMO_CLIMB = 2.6;

export function enemySpeed(kind: EnemyKind): number {
  return s(enemyDefs[kind].speed) * DEMO_SPEED;
}

export function enemyClimbSpeed(): number {
  return s(enemyDefs.climber.climbSpeed ?? 0) * DEMO_CLIMB;
}

/**
 * 杀伤形状：每把武器必须显式声明，不靠代码里的临时约定。
 * - single 单体攻击：命中 1 个目标（targets 为目标数）
 * - area 范围攻击：shape 为 circle（圆形爆炸，radius 逻辑像素）、cone（扇形，angleDeg/maxTargets/splash）或 band（竖直带，halfWidth/halfHeight）
 * - pierce 穿透攻击：shape 为 line（直线贯穿，halfWidth 半宽逻辑像素，pierce 最多穿透数或 pierceAll）
 */
export interface KillSpec {
  type: 'single' | 'area' | 'pierce';
  shape?: 'point' | 'circle' | 'cone' | 'band' | 'line';
  targets?: number;
  radius?: number;
  halfWidth?: number;
  halfHeight?: number;
  angleDeg?: number;
  maxTargets?: number;
  splash?: number;
  knockback?: number;
  burnSeconds?: number;
  pierce?: number;
  pierceAll?: boolean;
  scatterX?: number;
  scatterY?: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  layer: string;
  slot: string;
  /** 普通武器射程系数：实际射程 = ranges.normal × rangeFactor（各武器有远近之分） */
  rangeFactor?: number;
  damage?: number;
  fireRate?: number;
  pellets?: number;
  cooldown?: number;
  dps?: number;
  salvo?: number;
  burstRounds?: number;
  burstSeconds?: number;
  duration?: number;
  rampMax?: number;
  rampSeconds?: number;
  kill: KillSpec;
}

export const weaponDefs: Record<string, WeaponDef> = Object.fromEntries(
  weaponsData.weapons.map((w) => [w.id, w as WeaponDef]),
);

/** 范围攻击的圆形半径（逻辑像素 → 屏幕像素） */
export function weaponRadius(id: string): number {
  const def = weaponDefs[id];
  const r = def?.kill?.radius ?? 0;
  return r * K;
}

/**
 * 墙内四层可放武器的甲板（自上而下第 4 层→第 1 层，总高不变）：
 * 四层均分墙内空间，最下层贴近地面，武器从一楼摆到四楼，不再悬空一层。
 */
export const decks = {
  top: geo.wallTopY + 0.245 * geo.wallH,
  upper: geo.wallTopY + 0.49 * geo.wallH,
  lower: geo.wallTopY + 0.735 * geo.wallH,
  low: geo.wallTopY + 0.98 * geo.wallH,
} as const;

export const deckOrder = [decks.top, decks.upper, decks.lower, decks.low] as const;

/** 每层 3 个武器槽（水平位置，随墙内面平移） */
export const slotXs = [geo.wallX + 48, geo.wallX + 136, geo.wallX + 224] as const;

/** 墙内四层武器甲板，每层 3 槽，共 12 个武器位；坐标都是屏幕像素 */
export interface WeaponSlot {
  x: number;
  y: number;
}

export const normalSlots: WeaponSlot[] = (['top', 'upper', 'lower', 'low'] as const).flatMap((k) =>
  slotXs.map((x) => ({ x, y: decks[k] })),
);

/** 庇护所屋顶上的重器位（绝境武器，按布局数量均分屋顶宽度，可并排 3 座）；底座高 14 */
const specialCount = Math.max(1, layout.slots.find((s) => s.tier === 'special')?.count ?? 3);
export const specialSlots: WeaponSlot[] = Array.from({ length: specialCount }, (_, i) => ({
  x: Math.round(geo.shelterX + (geo.shelterW * (i + 0.5)) / specialCount),
  y: geo.roofTopY - 14,
}));

export const SLOT_COUNT = normalSlots.length;
export const SPECIAL_SLOT_COUNT = specialSlots.length;

/** 武器位部署优先级：先一楼（最下层）最右，再依次向左、逐层向上；索引对应 normalSlots */
export const normalDeployOrder: number[] = Array.from({ length: 4 }, (_, i) => 3 - i).flatMap((row) =>
  [2, 1, 0].map((col) => row * 3 + col),
);

/** 槽位键：'n0'–'n11' 武器位（normalSlots 索引）、's0'–'s2' 屋顶重器位（specialSlots 索引） */
export type SlotKind = 'n' | 's';
export function parseSlotKey(key: string): { kind: SlotKind; index: number } | null {
  const m = /^([ns])(\d+)$/.exec(key);
  if (!m) return null;
  return { kind: m[1] as SlotKind, index: Number(m[2]) };
}

export const muzzleOffset: Record<string, { dx: number; dy: number }> = {
  mg: { dx: 43, dy: -33 },
  shotgun: { dx: 42, dy: -26 },
  mortar: { dx: 30, dy: -60 },
  laser: { dx: 46, dy: -30 },
  missile: { dx: 42, dy: -48 },
  metalstorm: { dx: 47, dy: -50 },
  lasercannon: { dx: 49, dy: -52 },
  ciws: { dx: 47, dy: -32 },
  flamer: { dx: 44, dy: -30 },
};

export const spawnTable = {
  overflowCell: geo.overflowCell,
} as const;
