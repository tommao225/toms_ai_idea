import { pal } from './palette';

/**
 * 局外页面（整备 / 结算）的轻底板：底部一条低对比的楼群剪影 + 极淡的余烬霞光 + 四角暗角。
 * 只在卡片缝隙与页边露出一点世界感，不抢正文对比度；一次性构建缓存，每帧 drawImage。
 */

const W = 1920;
const H = 1080;
const HORIZON = 1050;
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 极低对比的底部余烬色阶（比主场景天幕更暗一档，保持页面仍以阅读为主） */
const PAGE_RAMP = ['#121411', '#131512', '#151613', '#171713', '#1a1814', '#1e1a15', '#221b16'];

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
const PAGE_RGB = PAGE_RAMP.map(hexToRgb);

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPageBackdrop(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = pal.background[0];
  g.fillRect(0, 0, W, H);

  // 底部极淡的余烬霞光：自下而上淡出、右侧略暖（有序抖动）
  const bandTop = 780;
  const bh = H - bandTop;
  const img = g.getImageData(0, bandTop, W, bh);
  const d = img.data;
  for (let yy = 0; yy < bh; yy++) {
    const hn = yy / bh;
    const brow = (yy & 3) * 4;
    for (let x = 0; x < W; x++) {
      let rb = (x - 0.4 * W) / (0.6 * W);
      rb = rb < 0 ? 0 : rb > 1 ? 1 : rb * rb * (3 - 2 * rb);
      const v = hn * hn * (0.9 + 2.4 * rb) + hn * (0.2 + 0.8 * rb);
      const b = (BAYER4[brow + (x & 3)] + 0.5) / 16;
      const col = PAGE_RGB[Math.max(0, Math.min(PAGE_RGB.length - 1, Math.floor(v + b)))];
      const o = (yy * W + x) * 4;
      d[o] = col[0];
      d[o + 1] = col[1];
      d[o + 2] = col[2];
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, bandTop);

  // 远景楼群剪影（低矮，贴地平线）
  const rand = rng(20270102);
  g.fillStyle = '#0d0f0c';
  let fx = 560;
  while (fx < W) {
    const fw = 56 + Math.floor(rand() * 100);
    const fh = 26 + Math.floor(rand() * 84);
    g.fillRect(fx, HORIZON - fh, fw, fh);
    if (rand() < 0.3) g.fillRect(fx + Math.floor(fw * 0.4), HORIZON - fh - 18, 3, 18);
    fx += fw + 10 + Math.floor(rand() * 34);
  }
  let x = 760;
  while (x < W) {
    const bw = 44 + Math.floor(rand() * 72);
    const bh2 = 14 + Math.floor(rand() * 58);
    g.fillStyle = '#11140f';
    g.fillRect(x, HORIZON - bh2, bw, bh2);
    if (x > W * 0.56 && rand() < 0.55) {
      const n = 1 + Math.floor(rand() * 2);
      for (let k = 0; k < n; k++) {
        const wx = x + 5 + Math.floor(rand() * Math.max(1, bw - 14));
        const wy = HORIZON - bh2 + 6 + Math.floor(rand() * Math.max(1, bh2 - 12));
        g.fillStyle = rand() < 0.5 ? '#6e5327' : '#8a6a32';
        g.fillRect(wx, wy, 3, 4);
      }
    }
    x += bw + 6 + Math.floor(rand() * 24);
  }
  // 地面带
  g.fillStyle = '#0d0f0c';
  g.fillRect(0, HORIZON, W, H - HORIZON);

  // 四角暗角（有序抖动分档，轻）
  const img2 = g.getImageData(0, 0, W, H);
  const d2 = img2.data;
  const cx = W * 0.5;
  const cy = H * 0.52;
  const rx = W * 0.68;
  const ry = H * 0.68;
  const LEVELS = [1, 0.94, 0.88, 0.82, 0.76];
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / ry;
    const brow = (y & 3) * 4;
    for (let xx = 0; xx < W; xx++) {
      const nx = (xx - cx) / rx;
      const dist = Math.sqrt(nx * nx + ny * ny);
      if (dist <= 0.7) continue;
      let s = (dist - 0.7) / (1.1 - 0.7);
      if (s > 1) s = 1;
      const b = (BAYER4[brow + (xx & 3)] + 0.5) / 16;
      const li = Math.min(LEVELS.length - 1, Math.floor(s * (LEVELS.length - 1) + b));
      const f = LEVELS[li];
      if (f >= 1) continue;
      const o = (y * W + xx) * 4;
      d2[o] = Math.round(d2[o] * f);
      d2[o + 1] = Math.round(d2[o + 1] * f);
      d2[o + 2] = Math.round(d2[o + 2] * f);
    }
  }
  g.putImageData(img2, 0, 0);
  return c;
}

let cached: HTMLCanvasElement | null = null;

/** 局外页面轻底板（一次性构建、缓存复用） */
export function getPageBackdrop(): HTMLCanvasElement {
  if (!cached) cached = buildPageBackdrop();
  return cached;
}
