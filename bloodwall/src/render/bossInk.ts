export type G = CanvasRenderingContext2D;

/** 在目标画布上按归一化坐标直接落像素块（不缩放底图，1 画布像素 = 1 屏像素） */
export function b(g: G, W: number, H: number, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const px = Math.round(x0 * W);
  const py = Math.round(y0 * H);
  const pw = Math.max(1, Math.round((x1 - x0) * W));
  const ph = Math.max(1, Math.round((y1 - y0) * H));
  g.fillStyle = color;
  g.fillRect(px, py, pw, ph);
}

const FRAME_SWAY = [0, 1.8, 0, -1.8];
export const sway = (f: number): number => FRAME_SWAY[((f % 4) + 4) % 4];

export const BONE = '#c9bd9a';
export const BONE_D = '#8f8468';
export const BLOOD_D = '#6b1e24';
export const BLOOD_M = '#8f1d2b';
export const GOLD = '#e0b45c';
export const GOLD_L = '#f0d890';
export const DARK = '#1c1815';
