import type { Lift, Ratios } from '../world/types.ts';
import { clamp } from '../world/rng.ts';

export type PoseKind = Lift | 'idle';
export interface Pt { x: number; y: number }

/** 各部位尺寸，单位为身高的比例（y 轴向上，原点在脚下）。 */
export interface Shape {
  T: number; hipY: number; thigh: number; shin: number; ua: number; fa: number; headR: number; neck: number;
  chest: number; belly: number; glute: number; uArm: number; fArm: number; thighR: number; calfR: number;
  shoulderW: number; chestW: number; waistW: number; hipW: number; lean: number; fat: number; cut: number;
}

/** 体型：由身高、比例、体重、肌肉量推出各部位尺寸。体重大而肌肉低是脂肪，肌肉高是围度。 */
export function computeShape(r: Ratios, height: number, bodyWeight: number, muscle: number): Shape {
  const bmi = bodyWeight / (height / 100) ** 2;
  const mass = clamp((bmi - 17) / 12, 0, 1.6);
  const mus = muscle / 100;
  const lean = mus * (0.55 + 0.45 * Math.min(mass, 1.2));
  const fat = clamp(mass - mus * 0.75 - 0.08, 0, 1);
  const bulge = (base: number, l: number, f: number): number => base * (1 + l * lean + f * fat);
  return {
    T: r.torso * 0.9, hipY: r.leg + 0.03, thigh: r.leg * 0.55, shin: r.leg * 0.46 - 0.025,
    ua: r.arm * 0.47, fa: r.arm * 0.43, headR: 0.066, neck: bulge(0.032, 0.35, 0.25),
    chest: bulge(0.072, 0.28, 0.22), belly: bulge(0.06, 0.08, 0.95), glute: bulge(0.05, 0.3, 0.35),
    uArm: bulge(0.034, 0.6, 0.4), fArm: bulge(0.026, 0.35, 0.25), thighR: bulge(0.058, 0.45, 0.45), calfR: bulge(0.036, 0.4, 0.3),
    shoulderW: 0.125 * (r.shoulder / 0.22) * (1 + 0.3 * lean + 0.1 * fat),
    chestW: bulge(0.105, 0.35, 0.2), waistW: bulge(0.08, 0.03, 0.75), hipW: bulge(0.09, 0.2, 0.5),
    lean, fat, cut: clamp((mus - 0.2) * 1.8, 0, 1) * (1 - fat * 0.9),
  };
}

export interface Limb { knee: Pt; ankle: Pt; elbow: Pt; hand: Pt }
export interface Pose { head: Pt; headAngle: number; shoulder: Pt; hip: Pt; near: Limb; far: Limb; bar: Pt }

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const ease = (t: number): number => t * t * (3 - 2 * t);

/** 两段骨骼的反向运动学：给定两端与两段长度，返回中间关节；prefer 取值更小的一侧。 */
export function ik(a: Pt, b: Pt, l1: number, l2: number, prefer: (p: Pt) => number): Pt {
  const dx = b.x - a.x; const dy = b.y - a.y;
  const raw = Math.hypot(dx, dy) || 1e-6;
  const d = clamp(raw, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const ex = dx / raw; const ey = dy / raw;
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const mx = a.x + ex * along; const my = a.y + ey * along;
  const c1 = { x: mx - ey * h, y: my + ex * h }; const c2 = { x: mx + ey * h, y: my - ex * h };
  return prefer(c1) <= prefer(c2) ? c1 : c2;
}

/** depth：0 为锁定位置，1 为最低点（深蹲底部、硬拉离地前、卧推触胸）。 */
export function pose(kind: PoseKind, depth: number, s: Shape): Pose {
  const d = ease(clamp(depth, 0, 1));
  if (kind === 'S') return squat(d, s);
  if (kind === 'B') return bench(d, s);
  return deadlift(kind === 'idle' ? 0 : d, s);
}

function squat(d: number, s: Shape): Pose {
  const hip = lerp({ x: -0.012, y: s.hipY }, { x: -0.15, y: 0.27 + s.glute * 0.2 }, d);
  const lean = 0.06 + 0.58 * d;
  const ax = Math.sin(lean); const ay = Math.cos(lean);
  const shoulder = { x: hip.x + ax * s.T, y: hip.y + ay * s.T };
  const bar = { x: shoulder.x - ay * 0.034 + ax * 0.026, y: shoulder.y + ax * 0.034 + ay * 0.026 };
  const limb = (ankle: Pt, hand: Pt): Limb => ({
    ankle, hand,
    knee: ik(hip, ankle, s.thigh, s.shin, (p) => -p.x),
    elbow: ik(shoulder, hand, s.ua, s.fa, (p) => -p.y),
  });
  return {
    shoulder, hip, bar,
    head: { x: shoulder.x + 0.016, y: shoulder.y + s.neck + s.headR * 1.05 }, headAngle: lean * 0.3,
    near: limb({ x: 0.014, y: 0.045 }, { x: bar.x + 0.004, y: bar.y + 0.004 }),
    far: limb({ x: -0.008, y: 0.045 }, { x: bar.x - 0.008, y: bar.y + 0.008 }),
  };
}

function deadlift(d: number, s: Shape): Pose {
  const hip = lerp({ x: -0.012, y: s.hipY }, { x: -0.05, y: 0.47 }, d);
  const lean = 0.1 + 1.3 * d;
  const shoulder = { x: hip.x + Math.sin(lean) * s.T, y: hip.y + Math.cos(lean) * s.T };
  const bar = lerp({ x: shoulder.x + 0.03, y: 0.4 }, { x: shoulder.x, y: PLATE_Y }, d);
  const limb = (ankle: Pt, hand: Pt): Limb => ({
    ankle, hand,
    knee: ik(hip, ankle, s.thigh, s.shin, (p) => -p.x),
    elbow: ik(shoulder, hand, s.ua, s.fa, (p) => p.x),
  });
  return {
    shoulder, hip, bar,
    head: { x: shoulder.x + 0.022 + d * 0.03, y: shoulder.y + s.neck + s.headR * 0.92 }, headAngle: lean * 0.45,
    near: limb({ x: 0.03, y: 0.045 }, { x: bar.x + 0.004, y: bar.y + 0.004 }),
    far: limb({ x: 0.012, y: 0.045 }, { x: bar.x - 0.008, y: bar.y + 0.008 }),
  };
}

const PLATE_Y = 0.128;

function bench(d: number, s: Shape): Pose {
  const by = 0.28 + s.chest * 0.95;
  const shoulder = { x: -0.17, y: by };
  const hip = { x: shoulder.x + s.T, y: by };
  const reach = (s.ua + s.fa) * 0.97;
  const bar = lerp({ x: shoulder.x + 0.05, y: by + reach }, { x: shoulder.x + 0.14, y: by + s.chest + 0.025 }, d);
  const limb = (off: Pt): Limb => {
    const ankle = { x: 0.37 + off.x, y: 0.045 };
    const hand = { x: bar.x + off.x * 0.5, y: bar.y + off.y * 0.5 };
    return { ankle, hand, knee: ik(hip, ankle, s.thigh, s.shin, (p) => -p.x), elbow: ik(shoulder, hand, s.ua, s.fa, (p) => -p.x) };
  };
  return {
    shoulder, hip, bar,
    head: { x: shoulder.x - 0.105 - s.neck * 0.4, y: by + 0.046 }, headAngle: -Math.PI * 0.42,
    near: limb({ x: 0, y: 0 }), far: limb({ x: -0.012, y: 0.012 }),
  };
}
