import type { Pt } from './body.ts';
import { oval, px, TAU, lit, type Frame } from './figure.ts';
import { METAL, PLATE_COLORS, shade } from './palette.ts';

type Ctx = CanvasRenderingContext2D;

/** 带调节孔与 J 钩的立柱。dir 为钩子伸出的方向（朝向选手）。 */
function post(c: Ctx, f: Frame, x: number, top: number, color: string, hookY: number, dir: number): void {
  const [xl, yb] = px(f, { x: x - 0.024, y: 0 }); const [, yt] = px(f, { x, y: top });
  const w = 0.048 * f.k;
  c.fillStyle = lit(c, xl, 0, xl + w, 0, color); c.fillRect(xl, yt, w, yb - yt);
  c.fillStyle = shade(color, -0.5);
  for (let y = 0.1; y < top - 0.04; y += 0.055) {
    const [, yy] = px(f, { x, y });
    c.beginPath(); c.arc(xl + w / 2, yy, Math.max(0.8, 0.007 * f.k), 0, TAU); c.fill();
  }
  const [fx] = px(f, { x: x - 0.1, y: 0 });
  c.fillStyle = shade(color, -0.35); c.fillRect(fx, yb - 0.018 * f.k, 0.2 * f.k, 0.018 * f.k);
  const [hx, hy] = px(f, { x, y: hookY });
  c.fillStyle = '#c9ced8';
  c.fillRect(Math.min(hx, hx + dir * 0.055 * f.k), hy - 0.012 * f.k, 0.055 * f.k, 0.024 * f.k);
  c.fillRect(hx + (dir > 0 ? 0.042 : -0.057) * f.k, hy - 0.04 * f.k, 0.015 * f.k, 0.052 * f.k);
}

/** 深蹲架：两根立柱分居选手前后，钩口托着杠铃。 */
export function squatRack(c: Ctx, f: Frame, hookY: number): void {
  post(c, f, -0.22, 0.88, shade(METAL.steel, -0.34), hookY, 1);
  post(c, f, 0.2, 0.88, METAL.steel, hookY, -1);
}

/** 卧推凳：头端两根立柱、钢架腿、坐垫。 */
export function benchPress(c: Ctx, f: Frame, hookY: number, kit: string): void {
  post(c, f, -0.435, 0.84, shade(METAL.steel, -0.34), hookY, 1);
  post(c, f, -0.375, 0.84, METAL.steel, hookY, 1);
  const leg = shade(METAL.steel, -0.08);
  for (const x of [-0.16, 0.2]) {
    const [lx, ly] = px(f, { x: x - 0.016, y: 0.25 }); const [, yb] = px(f, { x, y: 0 });
    c.fillStyle = lit(c, lx, 0, lx + 0.032 * f.k, 0, leg); c.fillRect(lx, ly, 0.032 * f.k, yb - ly);
    const [fx] = px(f, { x: x - 0.07, y: 0 });
    c.fillStyle = shade(leg, -0.3); c.fillRect(fx, yb - 0.016 * f.k, 0.14 * f.k, 0.016 * f.k);
  }
  const [bx, by] = px(f, { x: -0.2, y: 0.04 });
  c.fillStyle = shade(leg, -0.15); c.fillRect(bx, by, 0.44 * f.k, 0.02 * f.k);
  const [x0, y1] = px(f, { x: -0.23, y: 0.248 }); const [x1, y0] = px(f, { x: 0.24, y: 0.28 });
  c.fillStyle = lit(c, 0, y0, 0, y1, '#1e2a4a'); c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, 4); c.fill();
  c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x0 + 4, y0 + 1, x1 - x0 - 8, 1.5);
  c.fillStyle = kit; c.globalAlpha = 0.7; c.fillRect(x0 + 2, y0 + (y1 - y0) * 0.55, x1 - x0 - 4, 1.5); c.globalAlpha = 1;
}

/** 硬拉台旁：平放的两片 25kg 红片与镁粉盆。 */
export function floorProps(c: Ctx, f: Frame): void {
  const p: Pt = { x: -0.5, y: 0 };
  for (let i = 0; i < 2; i++) {
    oval(c, f, { ...p, y: 0.014 + i * 0.02 }, 0.128, 0.024, 0, PLATE_COLORS['25']);
    oval(c, f, { ...p, y: 0.017 + i * 0.02 }, 0.03, 0.006, 0, METAL.barDark);
  }
  oval(c, f, { x: -0.74, y: 0.02 }, 0.055, 0.022, 0, '#2a3048');
  oval(c, f, { x: -0.74, y: 0.034 }, 0.042, 0.01, 0, '#f1efe8');
}
