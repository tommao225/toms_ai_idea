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
  /** 技能冷却（喷吐者停用武器 / 母巢产仔 / 攻墙巨像砸墙） */
  castT: number;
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
  id: string;
  name: string;
  kind: WeaponKind;
  heavy: boolean;
  /** 底座中心（底部中点） */
  x: number;
  y: number;
  /** 扇形射程半径（从炮口量起，只覆盖右侧半圆） */
  reach: number;
  /** 最小射程：迫击炮为环形，打不了太近；其余为 0 */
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
  /** 被喷吐者停用的剩余秒数 */
  disabled: number;
  /** 激光塔蓄热进度 0..1（越照越痛） */
  heat: number;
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
}

/** 正在持续的大杀器打击（金属风暴弹幕 / 激光炮扫射）：全屏杀伤，按时间推进 */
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
  /** 已造成、尚未上报血效的击杀 */
  accCells: number;
  accKills: number;
  emitT: number;
  /** 金属风暴：已经发射的弹数 */
  fired: number;
}

/** 导弹落点 / 大杀器爆炸的视觉冲击环（只渲染，不参与判定） */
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

export type WorldEvent =
  | { type: 'clear'; cells: number; profile: number[]; insideKilled: number }
  | { type: 'explode'; x: number; y: number; radius: number; cells: number; zombieKills: number; heavy?: boolean }
  | { type: 'hit'; x: number; y: number; kind: 'pile' | 'zombie' | 'kill' }
  | { type: 'defeat' };

export type Phase = 'playing' | 'defeat';
