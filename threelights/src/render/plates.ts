import { METAL, PLATE_COLORS, shade } from './palette.ts';

export interface Plate { kg: number; color: string; th: number; r: number }

/** 单侧可用的片：重量、厚度、半径（半径以 25kg 标准片 450mm 直径为 1 的比例）。 */
const SPECS: [number, number, number][] = [
  [25, 0.04, 1], [20, 0.036, 1], [15, 0.032, 1], [10, 0.028, 1], [5, 0.022, 1], [2.5, 0.018, 0.56], [1.25, 0.014, 0.4],
];
export const PLATE_RADIUS = 0.128;
const COLLAR = 0.016;

/** 算出杠铃一侧要挂哪些片（从内到外）。 */
export function planPlates(weight: number, barKg = 20): Plate[] {
  let side = Math.round(Math.max(0, (weight - barKg) / 2) * 100) / 100;
  const out: Plate[] = [];
  for (const [kg, th, rr] of SPECS) {
    while (side >= kg - 0.01 && out.length < 14) {
      out.push({ kg, color: PLATE_COLORS[String(kg)], th, r: rr });
      side = Math.round((side - kg) * 100) / 100;
    }
  }
  return out;
}

export function stackWidth(plates: Plate[]): number {
  return plates.reduce((s, p) => s + p.th, 0) + COLLAR;
}

type Ctx = CanvasRenderingContext2D;

function plate(c: Ctx, x: number, y: number, p: Plate, k: number): void {
  const w = p.th * k; const h = p.r * PLATE_RADIUS * k;
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, shade(p.color, -0.42)); g.addColorStop(0.3, p.color); g.addColorStop(0.55, shade(p.color, 0.22)); g.addColorStop(1, shade(p.color, -0.3));
  c.fillStyle = g;
  c.beginPath(); c.roundRect(x, y - h, w, h * 2, w * 0.45); c.fill();
  c.strokeStyle = shade(p.color, -0.55); c.lineWidth = 0.6; c.stroke();
  c.fillStyle = METAL.barDark;
  c.beginPath(); c.ellipse(x + w / 2, y, w * 0.5, h * 0.2, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = METAL.barLight;
  c.beginPath(); c.ellipse(x + w / 2, y, w * 0.3, h * 0.11, 0, 0, Math.PI * 2); c.fill();
}

/** 侧视略带俯角的杠铃：杆身、套筒、按重量配色的片、卡箍。bend 为杆身弯曲程度 0..1。 */
export function drawBarbell(c: Ctx, x: number, y: number, halfW: number, plates: Plate[], k: number, bend: number): void {
  const sag = bend * k * 0.055;
  const need = k * (0.3 + stackWidth(plates));
  const half = Math.min(Math.max(halfW, need), k * 0.78);
  const xIn = Math.min(half - k * (stackWidth(plates) + 0.01), k * 0.3);
  c.save(); c.translate(x, y);
  c.lineCap = 'round';
  const metal = c.createLinearGradient(0, -k * 0.016, 0, k * 0.016);
  metal.addColorStop(0, METAL.barDark); metal.addColorStop(0.4, METAL.bar); metal.addColorStop(0.62, METAL.barLight); metal.addColorStop(1, METAL.barDark);
  c.strokeStyle = metal; c.lineWidth = Math.max(2.4, k * 0.017);
  c.beginPath(); c.moveTo(-xIn, sag); c.quadraticCurveTo(0, bend * k * 0.07, xIn, sag); c.stroke();
  c.strokeStyle = 'rgba(20,22,30,.5)'; c.lineWidth = Math.max(1.6, k * 0.011); c.setLineDash([1.2, 1.6]);
  c.beginPath(); c.moveTo(-k * 0.19, bend * k * 0.058); c.quadraticCurveTo(0, bend * k * 0.07, k * 0.19, bend * k * 0.058); c.stroke();
  c.setLineDash([]);
  for (const dir of [-1, 1]) {
    c.strokeStyle = metal; c.lineWidth = Math.max(3.4, k * 0.028);
    c.beginPath(); c.moveTo(dir * xIn, sag); c.lineTo(dir * half, sag); c.stroke();
    let px = xIn;
    for (const p of plates) { px += p.th * k / 2; plate(c, dir * px - p.th * k / 2, sag, p, k); px += p.th * k / 2; }
    const cx = dir * (px + COLLAR * k / 2);
    c.fillStyle = METAL.steelLight; c.beginPath(); c.roundRect(cx - COLLAR * k / 2, sag - k * 0.055, COLLAR * k, k * 0.11, 1.5); c.fill();
    c.fillStyle = METAL.steel; c.fillRect(cx - COLLAR * k / 2, sag - k * 0.055, COLLAR * k, k * 0.012);
  }
  c.restore();
}
