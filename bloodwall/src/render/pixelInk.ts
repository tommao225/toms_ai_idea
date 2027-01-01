/**
 * 像素绘制原语：全部按整数像素落笔、无抗锯齿。
 * 斜边由扫描线逐行横段自然形成 1px 台阶，这是像素画表达「斜线」的标准方式。
 */
export type G = CanvasRenderingContext2D;

export function px(g: G, x: number, y: number, w: number, h: number, color: string): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));
  g.fillStyle = color;
  g.fillRect(rx, ry, rw, rh);
}

/** 任意多边形扫描线填充（像素坐标） */
export function poly(g: G, pts: number[][], color: string): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  g.fillStyle = color;
  const y0 = Math.floor(minY);
  const y1 = Math.ceil(maxY);
  for (let y = y0; y < y1; y++) {
    const sy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
        const t = (sy - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + t * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.round(xs[k]);
      const xb = Math.round(xs[k + 1]);
      if (xb > xa) g.fillRect(xa, y, xb - xa, 1);
    }
  }
}

/** 像素椭圆（逐行横段） */
export function oval(g: G, cx: number, cy: number, rx: number, ry: number, color: string): void {
  if (rx <= 0 || ry <= 0) return;
  g.fillStyle = color;
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y < y1; y++) {
    const dy = (y + 0.5 - cy) / ry;
    if (Math.abs(dy) >= 1) continue;
    const dx = rx * Math.sqrt(1 - dy * dy);
    const xa = Math.round(cx - dx);
    const xb = Math.round(cx + dx);
    if (xb > xa) g.fillRect(xa, y, xb - xa, 1);
  }
}

/** 变宽斜带（锥形肢体）：从 (x0,y0) 宽 w0 收到 (x1,y1) 宽 w1 */
export function taper(g: G, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: string): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 0.5;
  const ny = (dx / len) * 0.5;
  poly(
    g,
    [
      [x0 + nx * w0, y0 + ny * w0],
      [x0 - nx * w0, y0 - ny * w0],
      [x1 - nx * w1, y1 - ny * w1],
      [x1 + nx * w1, y1 + ny * w1],
    ],
    color,
  );
}

/** 等宽斜线（粗斜线） */
export function slant(g: G, x0: number, y0: number, x1: number, y1: number, thick: number, color: string): void {
  taper(g, x0, y0, x1, y1, thick, thick, color);
}

// ---- 归一化坐标包装（首领原生画布宽高各异，用 0..1 描述骨架） ----

export function polyN(g: G, pts: number[][], color: string): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  poly(g, pts.map(([x, y]) => [x * W, y * H]), color);
}

export function ovalN(g: G, cx: number, cy: number, rx: number, ry: number, color: string): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  oval(g, cx * W, cy * H, rx * W, ry * H, color);
}

export function taperN(g: G, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: string): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  taper(g, x0 * W, y0 * H, x1 * W, y1 * H, w0 * W, w1 * W, color);
}

export function slantN(g: G, x0: number, y0: number, x1: number, y1: number, thick: number, color: string): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  slant(g, x0 * W, y0 * H, x1 * W, y1 * H, thick * W, color);
}
