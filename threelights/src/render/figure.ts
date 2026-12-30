import type { Lift } from '../world/types.ts';
import type { Pose, Pt, Shape } from './body.ts';
import { HAIRS, LEATHER, shade } from './palette.ts';

/** 场景坐标系：原点在脚下，k 为一个身高对应的像素数，y 轴向上。 */
export interface Frame { x: number; y: number; k: number }
export interface Look { skin: string; kit: string; style: number }

type Ctx = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
const LIGHT = { x: 0.45, y: -0.89 };
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });

export function px(f: Frame, p: Pt): [number, number] { return [f.x + p.x * f.k, f.y - p.y * f.k]; }

/** 光照渐变：起点暗、终点亮，调用方保证终点朝向光源。 */
export function lit(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shade(color, -0.3)); g.addColorStop(0.42, color); g.addColorStop(0.7, shade(color, 0.14)); g.addColorStop(1, shade(color, -0.12));
  return g;
}

export function smooth(c: Ctx, pts: [number, number][], close = true): void {
  const n = pts.length;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (close) c.closePath();
}

/** 两端粗细不同的肢体，带圆柱光照。 */
export function limb(c: Ctx, f: Frame, a: Pt, ra: number, b: Pt, rb: number, color: string): void {
  const [ax, ay] = px(f, a); const [bx, by] = px(f, b);
  const raP = Math.max(0.8, ra * f.k); const rbP = Math.max(0.8, rb * f.k);
  let ex = bx - ax; let ey = by - ay; const len = Math.hypot(ex, ey) || 1; ex /= len; ey /= len;
  const nx = -ey; const ny = ex;
  const sgn = nx * LIGHT.x + ny * LIGHT.y >= 0 ? 1 : -1;
  c.fillStyle = lit(c, ax - nx * sgn * raP, ay - ny * sgn * raP, ax + nx * sgn * raP, ay + ny * sgn * raP, color);
  const ang = Math.atan2(ny, nx);
  c.beginPath();
  c.arc(bx, by, rbP, ang, ang - Math.PI, true);
  c.arc(ax, ay, raP, ang + Math.PI, ang, true);
  c.closePath(); c.fill();
}

export function oval(c: Ctx, f: Frame, p: Pt, rx: number, ry: number, rot: number, color: string): void {
  const [x, y] = px(f, p); const r = Math.max(rx, ry) * f.k;
  c.fillStyle = lit(c, x - LIGHT.x * r, y - LIGHT.y * r, x + LIGHT.x * r, y + LIGHT.y * r, color);
  c.beginPath(); c.ellipse(x, y, Math.max(0.7, rx * f.k), Math.max(0.7, ry * f.k), -rot, 0, TAU); c.fill();
}

/** 肌肉隆起：与肢体同色的实心椭圆加下缘阴影，叠在肢体上不露接缝。 */
export function bulge(c: Ctx, f: Frame, p: Pt, rx: number, ry: number, rot: number, color: string): void {
  const [x, y] = px(f, p); const rxP = Math.max(0.7, rx * f.k); const ryP = Math.max(0.7, ry * f.k);
  c.fillStyle = color;
  c.beginPath(); c.ellipse(x, y, rxP, ryP, -rot, 0, TAU); c.fill();
  c.strokeStyle = shade(color, 0.3); c.lineWidth = Math.max(0.8, 0.006 * f.k); c.lineCap = 'round'; c.globalAlpha = 0.32;
  c.beginPath(); c.ellipse(x, y, rxP * 0.82, ryP * 0.82, -rot, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); c.globalAlpha = 1;
}

export function stroke(c: Ctx, f: Frame, pts: Pt[], color: string, width: number, alpha: number): void {
  if (alpha <= 0.01) return;
  c.save(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = Math.max(0.7, width * f.k); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); pts.forEach((p, i) => { const [x, y] = px(f, p); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.stroke(); c.restore();
}

/** 侧视运动员。mid 回调画杠铃（夹在身体与近侧手臂之间）。 */
export function drawLifter(c: Ctx, f: Frame, lift: Lift | 'idle', p: Pose, s: Shape, lk: Look, strain: number, mid: () => void): void {
  const dx = p.shoulder.x - p.hip.x; const dy = p.shoulder.y - p.hip.y; const len = Math.hypot(dx, dy) || 1;
  const a = { x: dx / len, y: dy / len }; const fw = { x: a.y, y: -a.x };
  const tp = (u: number, v: number): Pt => ({ x: p.hip.x + a.x * u + fw.x * v, y: p.hip.y + a.y * u + fw.y * v });
  const back = { x: -0.014, y: 0.006 };
  arm(c, f, add(p.shoulder, back), p.far, s, shade(lk.skin, -0.22));
  leg(c, f, add(p.hip, back), p.far, s, shade(lk.skin, -0.22), shade(lk.kit, -0.32), lift);
  torso(c, f, tp, s, lk, lift);
  limb(c, f, tp(s.T - 0.02, 0), s.neck, p.head, s.neck * 0.92, lk.skin);
  head(c, f, p.head, s.headR, p.headAngle, lk, s.fat, strain);
  leg(c, f, p.hip, p.near, s, lk.skin, lk.kit, lift);
  mid();
  arm(c, f, p.shoulder, p.near, s, lk.skin);
}

function arm(c: Ctx, f: Frame, sh: Pt, L: Pose['near'], s: Shape, skin: string): void {
  bulge(c, f, sh, s.uArm * 1.16, s.uArm * 1.1, 0, skin);
  limb(c, f, sh, s.uArm * 0.98, L.elbow, s.uArm * 0.7, skin);
  const bq = lerp(sh, L.elbow, 0.42);
  bulge(c, f, { x: bq.x + s.uArm * 0.2, y: bq.y }, s.uArm * 0.56 * (0.35 + s.lean * 0.9), s.uArm * 0.5, 0.5, skin);
  limb(c, f, L.elbow, s.fArm * 1.12, L.hand, s.fArm * 0.6, skin);
  const fq = lerp(L.elbow, L.hand, 0.26);
  bulge(c, f, fq, s.fArm * 0.64 * (0.35 + s.lean * 0.8), s.fArm * 0.55, 0.4, skin);
  oval(c, f, lerp(L.elbow, L.hand, 0.8), s.fArm * 0.8, s.fArm * 0.2, 0.35, '#ececf2');
  oval(c, f, L.hand, s.fArm * 0.86, s.fArm * 0.8, 0.2, shade(skin, -0.08));
}

function leg(c: Ctx, f: Frame, hip: Pt, L: Pose['near'], s: Shape, skin: string, kit: string, lift: Lift | 'idle'): void {
  const hipJ = { x: hip.x, y: hip.y - 0.01 };
  limb(c, f, hipJ, s.thighR, L.knee, s.thighR * 0.72, skin);
  const q = lerp(hipJ, L.knee, 0.46);
  bulge(c, f, { x: q.x + s.thighR * 0.3, y: q.y }, s.thighR * 0.5 * (0.4 + s.lean * 0.8), s.thighR * 0.5, -0.5, skin);
  const cuff = lerp(hipJ, L.knee, 0.42);
  limb(c, f, hipJ, s.thighR * 1.05, cuff, s.thighR * 0.88, kit);
  oval(c, f, cuff, s.thighR * 0.88, s.thighR * 0.1, 0, shade(kit, 0.25));
  const sock = lift === 'D' ? '#ece9df' : skin;
  limb(c, f, L.knee, s.calfR * 1.02, L.ankle, 0.022, sock);
  const cq = lerp(L.knee, L.ankle, 0.3);
  bulge(c, f, { x: cq.x - s.calfR * 0.24, y: cq.y }, s.calfR * 0.56 * (0.35 + s.lean * 0.85), s.calfR * 0.55, 0.35, sock);
  if (lift === 'S') limb(c, f, lerp(hipJ, L.knee, 0.8), s.thighR * 0.78, lerp(L.knee, L.ankle, 0.24), s.calfR * 1.06, '#1d2135');
  else if (sock === skin) limb(c, f, lerp(L.knee, L.ankle, 0.74), 0.024, L.ankle, 0.024, '#e6e4dc');
  shoe(c, f, L.ankle, lift === 'S' ? 0.044 : 0.03, kit);
}

function shoe(c: Ctx, f: Frame, an: Pt, heel: number, kit: string): void {
  const pts: Pt[] = [{ x: an.x - 0.045, y: 0.008 }, { x: an.x - 0.05, y: heel }, { x: an.x + 0.01, y: heel * 0.8 }, { x: an.x + 0.07, y: 0.02 }, { x: an.x + 0.1, y: 0.008 }];
  smooth(c, pts.map((p) => px(f, p)));
  c.fillStyle = lit(c, f.x, f.y - 0.05 * f.k, f.x, f.y, '#eeece4'); c.fill();
  stroke(c, f, [{ x: an.x - 0.05, y: 0.006 }, { x: an.x + 0.1, y: 0.006 }], '#17181f', 0.012, 1);
  stroke(c, f, [{ x: an.x - 0.022, y: 0.016 }, { x: an.x + 0.062, y: 0.014 }], kit, 0.009, 0.9);
}

type Tp = (u: number, v: number) => Pt;

function torso(c: Ctx, f: Frame, tp: Tp, s: Shape, lk: Look, lift: Lift | 'idle'): void {
  const T = s.T;
  const pts: Pt[] = [
    tp(T + 0.02, -s.neck), tp(T - 0.035, -s.chest * 0.95), tp(T * 0.62, -s.belly * 0.7), tp(T * 0.3, -s.belly * 0.64),
    tp(0.06, -s.glute * 0.85), tp(-0.03, -s.glute), tp(-0.09, -s.glute * 0.5),
    tp(-0.05, s.glute * 0.4), tp(0.06, s.belly * 0.92), tp(T * 0.4, s.belly), tp(T * 0.64, s.belly * 0.78 + s.chest * 0.22),
    tp(T * 0.86, s.chest), tp(T + 0.005, s.chest * 0.7), tp(T + 0.02, s.neck * 0.7),
  ];
  const [bx, by] = px(f, tp(0, -s.belly)); const [fx, fy] = px(f, tp(0, s.belly));
  const toward = (fx - bx) * LIGHT.x + (fy - by) * LIGHT.y >= 0;
  smooth(c, pts.map((p) => px(f, p)));
  c.fillStyle = toward ? lit(c, bx, by, fx, fy, lk.kit) : lit(c, fx, fy, bx, by, lk.kit); c.fill();
  stroke(c, f, [tp(T * 0.92, -s.chest * 0.05), tp(T * 0.5, -s.belly * 0.1), tp(T * 0.14, s.belly * 0.08)], shade(lk.kit, 0.3), 0.006, 0.55);
  if (s.cut > 0.15) {
    const dk = shade(lk.kit, -0.5); const al = s.cut * 0.45;
    stroke(c, f, [tp(T * 0.74, s.chest * 0.9), tp(T * 0.88, s.chest * 0.2)], dk, 0.007, al);
    for (const u of [0.14, 0.24, 0.34]) stroke(c, f, [tp(T * u, s.belly * 0.3), tp(T * u, s.belly * 0.74)], dk, 0.006, al * 0.8);
    stroke(c, f, [tp(T * 0.86, -s.chest * 0.55), tp(T * 0.55, -s.belly * 0.42)], dk, 0.007, al * 0.7);
  }
  if (lift !== 'B' && lift !== 'idle') belt(c, f, tp, s);
}

function belt(c: Ctx, f: Frame, tp: Tp, s: Shape): void {
  const u1 = s.T * 0.1; const u2 = s.T * 0.27;
  const [bx, by] = px(f, tp(u1, -s.belly)); const [fx, fy] = px(f, tp(u1, s.belly * 1.05));
  smooth(c, [tp(u2, -s.belly * 0.95), tp(u2, s.belly * 1.02), tp(u1, s.belly * 1.05), tp(u1, -s.belly * 0.95)].map((p) => px(f, p)));
  c.fillStyle = lit(c, bx, by, fx, fy, LEATHER); c.fill();
  stroke(c, f, [tp(u2, -s.belly * 0.9), tp(u2, s.belly * 0.98)], shade(LEATHER, 0.3), 0.005, 0.7);
  const um = (u1 + u2) / 2;
  limb(c, f, tp(um, s.belly * 1.0), 0.013, tp(um, s.belly * 1.1), 0.013, '#c9ced8');
}

/** 头部：侧脸朝 +x，angle 为画布旋转角。 */
export function head(c: Ctx, f: Frame, p: Pt, R: number, angle: number, lk: Look, fat: number, strain: number): void {
  const [x, y] = px(f, p); const r = R * f.k;
  const style = lk.style % 4; const hair = HAIRS[style % HAIRS.length]; const cap = [1, 0.72, 1.22, 0][style];
  c.save(); c.translate(x, y); c.rotate(angle);
  c.fillStyle = lit(c, -r, r, r, -r, lk.skin);
  c.beginPath(); c.arc(0, 0, r, 0, TAU);
  c.moveTo(r * 0.62, r * 0.42); c.quadraticCurveTo(r * 0.5, r * (0.98 + fat * 0.25), -r * 0.05, r * (1 + fat * 0.22)); c.quadraticCurveTo(-r * 0.85, r * 0.85, -r * 0.92, r * 0.2);
  c.closePath(); c.fill();
  c.beginPath(); c.moveTo(r * 0.86, -r * 0.12); c.quadraticCurveTo(r * 1.22, r * 0.1, r * 0.9, r * 0.28); c.quadraticCurveTo(r * 0.78, r * 0.2, r * 0.8, r * 0.05); c.fill();
  c.fillStyle = shade(lk.skin, -0.16); c.beginPath(); c.ellipse(-r * 0.18, r * 0.1, r * 0.16, r * 0.22, 0.1, 0, TAU); c.fill();
  if (cap > 0) {
    c.fillStyle = hair; c.beginPath();
    c.moveTo(r * 0.62, -r * 0.72); c.quadraticCurveTo(r * 0.3, -r * 1.12, -r * 0.2, -r * 1.04); c.quadraticCurveTo(-r * 1.1, -r * 0.9, -r * 1.02, -r * 0.05);
    c.quadraticCurveTo(-r * 0.98, r * 0.45 * cap, -r * 0.78, r * 0.55 * cap); c.quadraticCurveTo(-r * 0.6, r * 0.15, -r * 0.42, -r * 0.12);
    c.quadraticCurveTo(-r * 0.1, -r * 0.5, r * 0.2, -r * 0.5); c.quadraticCurveTo(r * 0.45, -r * 0.5, r * 0.62, -r * 0.72); c.fill();
  } else {
    c.save(); c.globalAlpha = 0.8; c.fillStyle = hair; c.beginPath();
    c.moveTo(r * 0.56, r * 0.46); c.quadraticCurveTo(r * 0.45, r * 1.22, -r * 0.08, r * 1.2); c.quadraticCurveTo(-r * 0.8, r * 1.0, -r * 0.84, r * 0.5);
    c.quadraticCurveTo(-r * 0.5, r * 0.72, -r * 0.1, r * 0.66); c.quadraticCurveTo(r * 0.3, r * 0.6, r * 0.56, r * 0.46); c.fill(); c.restore();
  }
  c.fillStyle = '#1c1620'; c.beginPath(); c.ellipse(r * 0.5, -r * 0.1, r * 0.1, r * 0.055 * (1 - strain * 0.6), 0, 0, TAU); c.fill();
  c.strokeStyle = hair; c.lineWidth = r * 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(r * 0.3, -r * 0.3); c.lineTo(r * 0.74, -r * 0.27); c.stroke();
  if (strain > 0.4) { c.fillStyle = '#f4f1ea'; c.fillRect(r * 0.58, r * 0.44, r * 0.34, r * 0.13); c.lineWidth = 1; c.strokeStyle = '#6a4a3a'; c.strokeRect(r * 0.58, r * 0.44, r * 0.34, r * 0.13); }
  else stroke(c, { x: 0, y: 0, k: 1 }, [{ x: r * 0.56, y: -r * 0.52 }, { x: r * 0.94, y: -r * 0.48 }], shade(lk.skin, -0.5), r * 0.07, 1);
  c.restore();
}
