import type { Shape } from './body.ts';
import { bulge, limb, lit, oval, px, smooth, stroke, TAU, type Frame } from './figure.ts';
import { HAIRS } from './palette.ts';

export interface FrontLook { skin: string; top: string | null; bottom: string; style: number; stripe?: string }

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };
const mid = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** 正面站立的人：创建页体型预览（bare 为真时画肌肉线条），也用来画裁判与工作人员。 */
export function drawFront(c: Ctx, f: Frame, s: Shape, lk: FrontLook, bare: boolean): void {
  const Sh = s.hipY + s.T; const headY = Sh + s.neck * 0.95 + s.headR;
  const body = lk.top ?? lk.skin;
  const joints: Record<string, Pt> = {};
  for (const d of [-1, 1]) {
    const hip = { x: d * s.hipW * 0.5, y: s.hipY + 0.005 }; const knee = { x: d * s.hipW * 0.56, y: 0.045 + s.shin }; const ankle = { x: d * s.hipW * 0.52, y: 0.045 };
    limb(c, f, hip, s.thighR * 0.8, knee, s.thighR * 0.6, lk.skin);
    limb(c, f, knee, s.calfR * 0.95, ankle, 0.021, lk.skin);
    bulge(c, f, { x: knee.x + d * s.calfR * 0.2, y: mid(knee, ankle, 0.3).y }, s.calfR * 0.62 * (0.4 + s.lean * 0.8), s.calfR * 0.55, 0, lk.skin);
    oval(c, f, { x: ankle.x + d * 0.012, y: 0.014 }, 0.05, 0.017, 0, '#eeece4');
    joints[`h${d}`] = hip; joints[`k${d}`] = knee;
  }
  const torso: Pt[] = [
    { x: -s.shoulderW, y: Sh - 0.004 }, { x: -s.chestW, y: Sh - 0.05 }, { x: -s.chestW * 0.92, y: Sh - 0.13 }, { x: -s.waistW, y: s.hipY + s.T * 0.36 },
    { x: -s.hipW, y: s.hipY + 0.01 }, { x: 0, y: s.hipY - 0.015 }, { x: s.hipW, y: s.hipY + 0.01 }, { x: s.waistW, y: s.hipY + s.T * 0.36 },
    { x: s.chestW * 0.92, y: Sh - 0.13 }, { x: s.chestW, y: Sh - 0.05 }, { x: s.shoulderW, y: Sh - 0.004 }, { x: 0, y: Sh + s.neck * 0.45 },
  ];
  const [tx, ty] = px(f, { x: 0, y: Sh });
  smooth(c, torso.map((p) => px(f, p)));
  c.fillStyle = lit(c, tx - s.chestW * 1.3 * f.k, ty, tx + s.chestW * 1.3 * f.k, ty, body); c.fill();
  if (lk.top) { smooth(c, torso.map((p) => px(f, p))); c.fillStyle = lit(c, tx - s.chestW * 1.3 * f.k, ty, tx + s.chestW * 1.3 * f.k, ty, lk.top); c.fill(); }
  for (const d of [-1, 1]) limb(c, f, { x: joints[`h${d}`].x, y: s.hipY - 0.02 }, s.thighR * 0.8, mid(joints[`h${d}`], joints[`k${d}`], 0.4), s.thighR * 0.7, lk.bottom);
  if (lk.stripe) for (const d of [-1, 1]) stroke(c, f, [{ x: d * s.hipW * 0.5, y: s.hipY - 0.03 }, { x: d * s.hipW * 0.56, y: mid(joints[`h${d}`], joints[`k${d}`], 0.38).y }], lk.stripe, 0.012, 0.9);
  limb(c, f, { x: 0, y: Sh - 0.02 }, s.neck * 0.82, { x: 0, y: headY - s.headR * 0.45 }, s.neck * 0.78, lk.skin);
  for (const d of [-1, 1]) {
    const sleeve = lk.top ?? lk.skin;
    bulge(c, f, { x: d * (s.shoulderW - s.uArm * 0.2), y: Sh - s.uArm * 0.14 }, s.uArm * 1.16, s.uArm * 1.1, 0, sleeve);
    const A = { x: d * (s.shoulderW + s.uArm * 0.55), y: Sh - s.uArm * 0.35 }; const E = { x: d * (s.shoulderW + s.uArm * 0.8), y: Sh - s.ua * 0.96 };
    const W = { x: d * (s.shoulderW + s.uArm * 0.55), y: Sh - s.ua - s.fa * 0.95 };
    limb(c, f, A, s.uArm * 0.95, lk.top ? mid(A, E, 0.5) : E, lk.top ? s.uArm * 0.84 : s.uArm * 0.7, sleeve);
    if (!lk.top) bulge(c, f, mid(A, E, 0.42), s.uArm * 0.56 * (0.35 + s.lean * 0.9), s.uArm * 0.52, 0, lk.skin);
    else limb(c, f, mid(A, E, 0.5), s.uArm * 0.8, E, s.uArm * 0.7, lk.skin);
    limb(c, f, E, s.fArm * 1.1, W, s.fArm * 0.58, lk.skin);
    bulge(c, f, mid(E, W, 0.28), s.fArm * 0.62 * (0.35 + s.lean * 0.8), s.fArm * 0.55, 0, lk.skin);
    oval(c, f, { x: W.x, y: W.y - s.fArm * 0.6 }, s.fArm * 0.78, s.fArm * 0.95, 0, lk.skin);
  }
  if (bare) muscleLines(c, f, s, Sh, joints);
  if (lk.top) oval(c, f, { x: -s.chestW * 0.55, y: Sh - 0.075 }, 0.009, 0.009, 0, '#e9b84a');
  face(c, f, headY, s.headR, lk, s.fat);
}

function muscleLines(c: Ctx, f: Frame, s: Shape, Sh: number, j: Record<string, Pt>): void {
  const al = s.cut * 0.32; const dk = '#7a4a34';
  if (al < 0.05) return;
  stroke(c, f, [{ x: 0, y: Sh - 0.04 }, { x: 0, y: s.hipY + s.T * 0.4 }], dk, 0.0038, al);
  for (const d of [-1, 1]) {
    stroke(c, f, [{ x: d * s.chestW * 0.88, y: Sh - 0.055 }, { x: d * s.chestW * 0.5, y: Sh - 0.095 }, { x: d * s.chestW * 0.08, y: Sh - 0.08 }], dk, 0.0045, al);
    stroke(c, f, [{ x: d * s.chestW * 0.1, y: Sh - 0.1 }, { x: d * s.chestW * 0.1, y: s.hipY + s.T * 0.38 }], dk, 0.0038, al * 0.9);
    for (let i = 0; i < 3; i++) stroke(c, f, [{ x: d * s.chestW * 0.1, y: Sh - 0.13 - i * 0.055 }, { x: d * s.chestW * 0.72, y: Sh - 0.125 - i * 0.055 }], dk, 0.0038, al * 0.8);
    stroke(c, f, [{ x: d * s.chestW * 0.95, y: Sh - 0.14 }, { x: d * s.waistW * 1.05, y: s.hipY + s.T * 0.42 }], dk, 0.0038, al * 0.7);
    stroke(c, f, [{ x: d * (s.shoulderW + s.uArm * 0.1), y: Sh - s.uArm * 0.9 }, { x: d * (s.shoulderW + s.uArm * 0.6), y: Sh - s.uArm * 1.05 }], dk, 0.0038, al * 0.8);
    const hip = j[`h${d}`]; const knee = j[`k${d}`];
    stroke(c, f, [mid(hip, knee, 0.3), mid(hip, knee, 0.72)], dk, 0.0038, al * 0.7);
    stroke(c, f, [{ x: hip.x + d * s.thighR * 0.5, y: mid(hip, knee, 0.3).y }, { x: knee.x + d * s.thighR * 0.3, y: mid(hip, knee, 0.8).y }], dk, 0.0038, al * 0.7);
  }
}

function face(c: Ctx, f: Frame, y: number, R: number, lk: FrontLook, fat: number): void {
  const [x, py] = px(f, { x: 0, y }); const r = R * f.k;
  const style = lk.style % 4; const hair = HAIRS[style % HAIRS.length]; const cap = [1, 0.82, 1.16, 0][style];
  c.fillStyle = lit(c, x - r, py - r, x + r, py + r, lk.skin);
  c.beginPath(); c.ellipse(x, py, r * 0.92, r * (1 + fat * 0.12), 0, 0, TAU); c.fill();
  c.fillStyle = '#1c1620';
  for (const d of [-1, 1]) { c.beginPath(); c.ellipse(x + d * r * 0.34, py + r * 0.02, r * 0.07, r * 0.05, 0, 0, TAU); c.fill(); }
  if (cap > 0) {
    c.fillStyle = hair; c.beginPath(); c.ellipse(x, py - r * 0.18, r * 0.98, r * 0.92 * cap, 0, Math.PI, TAU);
    c.quadraticCurveTo(x + r * 0.5, py - r * 0.4, x, py - r * 0.44); c.quadraticCurveTo(x - r * 0.5, py - r * 0.4, x - r * 0.98, py - r * 0.18); c.fill();
  } else {
    c.save(); c.globalAlpha = 0.75; c.fillStyle = hair; c.beginPath(); c.ellipse(x, py + r * 0.62, r * 0.74, r * 0.5, 0, 0, TAU); c.fill(); c.restore();
  }
  c.strokeStyle = hair; c.lineWidth = r * 0.08; c.lineCap = 'round';
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * r * 0.18, py - r * 0.2); c.lineTo(x + d * r * 0.5, py - r * 0.19); c.stroke(); }
  c.strokeStyle = '#4a2a22'; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(x - r * 0.2, py + r * 0.52); c.lineTo(x + r * 0.2, py + r * 0.52); c.stroke();
}
