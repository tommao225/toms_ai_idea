import type { EnemyKind } from './config';

export type ZombieState = 'walk' | 'climb' | 'wallclimb' | 'inside';

export interface Zombie {
  id: number;
  kind: EnemyKind;
  state: ZombieState;
  /** 脚底中心 x 与脚底 y */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  mass: number;
  scrap: number;
  anim: number;
  frame: number;
  /** inside 计时 */
  t: number;
  /** 受击白闪计时 */
  hitFlash: number;
  /** 燃烧剩余秒数（喷火塔点燃） */
  burn: number;
  /** 主技能冷却（喷吐者停用武器 / 母巢产仔 / 攻墙巨像砸墙 / 枢机蚀械 / 本源唤山） */
  castT: number;
  /** 副技能冷却（枢机催墙 / 本源压城） */
  cast2T: number;
  /** 第三技能冷却（本源蚀重器） */
  cast3T: number;
  /** 被震爆弹减速的剩余秒数 */
  slowT: number;
  /** 是否为首领（计分与击杀统计用） */
  boss: boolean;
  /** 出生时所在波次（用于波次击杀进度） */
  wave: number;
  /** 是否计入本波击杀分母/分子：只有本波队列自带的僵尸计；召唤、溢增援、残留与复活的不计 */
  counted: boolean;
  /** 首领技能起手动画剩余秒数与类型（渲染用，不影响伤害） */
  castAnim: number;
  castKind: string;
  castDur: number;
}

/** 尸山塌方时翻滚的单个尸体（渲染层按抛物线画） */
export interface Debris {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vx: number;
  vy: number;
  g: number;
  t: number;
  dur: number;
  variant: number;
  flip: boolean;
}

export type WeaponKind = 'normal' | 'special';

export interface Weapon {
  /** 武器类型 id（mg / shotgun / …） */
  id: string;
  /** 实例唯一 id（同名塔可多座，摆位/选中有靠 uid 区分） */
  uid: string;
  name: string;
  kind: WeaponKind;
  heavy: boolean;
  /** 底座中心（底部中点） */
  x: number;
  y: number;
  /** 完整圆形射程半径（以炮口为圆心 360° 全向） */
  reach: number;
  /** 最小射程：迫击炮为完整环形，打不了太近；其余为 0 */
  minRange: number;
  timer: number;
  cd: number;
  cdMax: number;
  flash: number;
  /** 最近一次瞄准点（画曳光 / 激光用） */
  aimX: number;
  aimY: number;
  beamOn: boolean;
  pellets: number;
  yell: number;
  /** 被喷吐者腐蚀的剩余秒数（期间射速降低，不会停火） */
  suppress: number;
  /** 当前腐蚀的射速倍率（喷吐者 0.7、尸语枢机蚀械 0.5；未腐蚀时 1） */
  suppressFactor: number;
  /** 被血墙本源蚀重器的剩余秒数（期间仅冷却恢复减速，不锁死发射） */
  cdSlowT: number;
  /** 激光塔蓄热进度 0..1（越照越痛） */
  heat: number;
  /** 局内升级等级 1–3（局末清零，按类型共享） */
  level: number;
  /** 超频层数 0–5：满级后用废料继续强化，每层 +10% 伤害（按类型共享） */
  overclock: number;
  /** 已装配的武器改装 id（来自本局三选一/商店/战利品） */
  mods: string[];
  /** 由等级与改装算出的当前数值（applyWeaponStats 维护） */
  dmg: number;
  dps: number;
  pierce: number;
  maxTargets: number;
  radius: number;
  salvo: number;
  rounds: number;
  burstDur: number;
  rampMax: number;
  rampSec: number;
  knock: number;
  burnDur: number;
  /** 开火次数（霰弹独头弹每 4 发） */
  shots: number;
}

export interface Projectile {
  kind: 'mortar' | 'missile';
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  arc: number;
  radius: number;
  damage: number;
  /** 改装标记：温压弹/子母弹/白磷弹/集束弹/震爆弹 */
  thermo?: boolean;
  cluster?: boolean;
  white?: boolean;
  stun?: boolean;
  sub?: boolean;
}

/** 正在持续的绝境武器打击（金属风暴弹幕 / 激光炮扫射）：全屏杀伤，按时间推进 */
export interface HeavyStrike {
  kind: 'metalstorm' | 'lasercannon';
  t: number;
  dur: number;
  /** 炮口位置（发射时固定） */
  mx: number;
  my: number;
  /** 触发瞬间的瞄准点 */
  aimX: number;
  aimY: number;
  /** 当前光束角度（激光炮用，世界与渲染共用） */
  ang: number;
  /** 瞄准方向的基础角度（激光炮）：光束只在它两侧小幅摆动 */
  aimAng: number;
  /** 金属风暴：已经发射的弹数 */
  fired: number;
  /** 发射时锁定的数值与改装标记 */
  dmg: number;
  rounds: number;
  hw: number;
  hh: number;
  dps: number;
  du: boolean;
  tracer: boolean;
  ember: boolean;
  prism: boolean;
}

/** 导弹落点 / 绝境武器爆炸的视觉冲击环（只渲染，不参与判定） */
export interface BlastFx {
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number;
  heavy: boolean;
}

/** 金属风暴的全屏曳光弹（只渲染） */
export interface HeavyTracer {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
}

/** 首领施法的起手特效（只渲染）：从首领到目标点的技能表现 */
export interface CastFx {
  kind: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
}

export type WorldEvent =
  | { type: 'explode'; x: number; y: number; radius: number; cells: number; zombieKills: number; heavy?: boolean }
  | { type: 'hit'; x: number; y: number; kind: 'pile' | 'zombie' | 'kill' }
  | { type: 'fire'; weapon: string; x: number; y: number; heavy?: boolean }
  | { type: 'defeat' };

export type Phase = 'playing' | 'defeat' | 'victory';
