import layout from '../../data/layout.json';
import enemies from '../../data/enemies.json';
import weaponsData from '../../data/weapons.json';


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
  residueH: s(layout.corpsePile.residueHeight),
  residueSec: layout.corpsePile.residueSeconds,
  weaponW: s(layout.weaponSprite.width),
  weaponH: s(layout.weaponSprite.height),
  heavyW: s(layout.heavySprite.width),
  heavyH: s(layout.heavySprite.height),
  /** 射程：普通武器为右侧扇形固定半径；迫击炮另有最小射程（环形）；大杀器杀伤范围为全屏 */
  range: {
    normal: s(layout.ranges.normal),
    special: Math.hypot(OUT_W, OUT_H),
    mortarMin: s(layout.ranges.mortarMin),
  },
  /** 庇护所屋顶顶面 y（特殊武器底座落在屋顶上） */
  roofTopY: s(layout.groundY) - s(layout.shelter.height) - 16,
  breachCount: layout.breach.zombieCount,
  breachHold: layout.breach.holdSeconds,
  overflowPerSec: layout.breach.overflowPerSecond,
  overflowCell: layout.corpsePile.maxHeightCells - 4,
} as const;

export const clearDef = {
  killsPerCharge: weaponsData.clear.killsPerCharge as number,
  maxCharges: weaponsData.clear.maxCharges as number,
  startingCharges: weaponsData.clear.startingCharges as number,
} as const;
export const PILE_CELL_HP = 24;

export interface EnemyDef {
  id: string;
  name: string;
  tier: string;
  hp: number;
  speed: number;
  climbSpeed?: number;
  climbMult?: number;
  stopDistancePx?: number;
  disableEvery?: number;
  disableSec?: number;
  spawnEvery?: number;
  spawnCount?: number;
  deathSpawn?: number;
  smashEvery?: number;
  smashCount?: number;
  mass: number;
  scrap: number;
  clearDamage: number;
  sprite: { width: number; height: number };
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
  | 'colossus';

/** 喷火塔点燃：每秒 3 伤害，持续 4 秒（燃烧层数按武器数据接入） */
export const BURN_DPS = 3;
export const BURN_SECONDS = 4;

/** demo 节奏倍率：行走放慢一点，让尸潮有推进过程；攀墙单独提速，避免高墙爬太久 */
const DEMO_SPEED = 1.35;
/** demo 血量倍率：让普通武器需要持续扫射才能放倒一只，而不是一碰就碎（否则尸山堆不起来） */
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

/** 墙内四层可放武器的甲板（自上而下，最下层停在底部 HUD 之上），共 4×3 = 12 个槽位；坐标都是屏幕像素 */
export const decks = {
  top: geo.wallTopY + 0.19 * geo.wallH,
  upper: geo.wallTopY + 0.4 * geo.wallH,
  lower: geo.wallTopY + 0.61 * geo.wallH,
  low: geo.wallTopY + 0.8 * geo.wallH,
} as const;

export const deckOrder = [decks.top, decks.upper, decks.lower, decks.low] as const;

/** 每层 3 个武器槽（水平位置） */
export const slotXs = [348, 436, 524] as const;

/** 墙内四层普通武器甲板，每层 3 槽，共 12 个普通武器位；坐标都是屏幕像素 */
export interface WeaponSlot {
  x: number;
  y: number;
}

export const normalSlots: WeaponSlot[] = (['top', 'upper', 'lower', 'low'] as const).flatMap((k) =>
  slotXs.map((x) => ({ x, y: decks[k] })),
);

/** 庇护所屋顶上的 2 个特殊武器位（大杀器）；底座高 14，武器落在底座顶面 */
export const specialSlots: WeaponSlot[] = [
  { x: 104, y: geo.roofTopY - 14 },
  { x: 204, y: geo.roofTopY - 14 },
];

export const SLOT_COUNT = normalSlots.length;
export const SPECIAL_SLOT_COUNT = specialSlots.length;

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
