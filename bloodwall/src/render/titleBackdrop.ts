import { oval, poly, taper } from './pixelInk';
import { BAYER4, HORIZON, TH, TW, drawTitleScenery, rng } from './titleScenery';

/**
 * 开始页主视觉：一次性预渲染的 1920×1080 关键画面。
 * 场景层（天幕/楼群/高墙/尸山）在 titleScenery.ts；本文件叠加首领与尸群剪影、左侧暗幕、
 * 暗角并缓存；每帧只在 title.ts 里 drawImage + 叠余烬微动态。
 */

const W = TW;
const H = TH;

/** 右后方的首领剪影（棘冠、巨肩、垂臂、胸口源核） */
function drawBoss(g: CanvasRenderingContext2D): void {
  const cx = 1700;
  const base = HORIZON;
  const dark = '#070907';
  const rim = '#7a432a';
  const draw = (ox: number, col: string): void => {
    const x = cx + ox;
    // 下摆与腿
    poly(g, [[x - 58, base], [x - 46, base - 120], [x + 46, base - 120], [x + 58, base]], col);
    // 躯干
    poly(g, [[x - 74, base - 118], [x - 64, base - 232], [x + 64, base - 232], [x + 74, base - 118]], col);
    // 斜肩
    poly(g, [[x - 96, base - 196], [x - 58, base - 244], [x + 58, base - 244], [x + 96, base - 196], [x + 70, base - 176], [x - 70, base - 176]], col);
    // 双臂与爪
    taper(g, x - 84, base - 200, x - 112, base - 40, 34, 24, col);
    taper(g, x + 84, base - 200, x + 112, base - 40, 34, 24, col);
    oval(g, x - 118, base - 30, 20, 22, col);
    oval(g, x + 118, base - 30, 20, 22, col);
    taper(g, x - 126, base - 22, x - 136, base - 2, 8, 5, col);
    taper(g, x - 116, base - 20, x - 118, base - 2, 8, 5, col);
    taper(g, x + 126, base - 22, x + 136, base - 2, 8, 5, col);
    taper(g, x + 116, base - 20, x + 118, base - 2, 8, 5, col);
    // 头（缩在肩里）与棘冠
    oval(g, x, base - 262, 26, 24, col);
    for (let k = -2; k <= 2; k++) {
      const bx = x + k * 18;
      const tipY = base - 300 - (Math.abs(k) === 1 ? 8 : 22);
      poly(g, [[bx - 9, base - 238], [bx, tipY], [bx + 9, base - 238]], col);
    }
  };
  draw(3, rim);
  draw(0, dark);
  // 眼与胸口源核（琥珀微光，不是高饱和红）
  g.fillStyle = '#e8c98a';
  g.fillRect(cx - 10, base - 264, 4, 3);
  g.fillRect(cx + 6, base - 264, 4, 3);
  g.fillStyle = '#8a6a32';
  g.fillRect(cx - 8, base - 190, 16, 18);
  g.fillStyle = '#c49446';
  g.fillRect(cx - 5, base - 187, 10, 12);
  g.fillStyle = '#e8c98a';
  g.fillRect(cx - 2, base - 184, 4, 6);
  // 躯干裂纹微光
  g.fillStyle = '#8a4a2c';
  g.fillRect(cx - 40, base - 168, 3, 22);
  g.fillRect(cx + 34, base - 148, 3, 18);
}

/** 单只僵尸剪影：朝左驼背、双臂前伸（(x,y)= 双脚落点，u 为缩放） */
function zombieFigure(g: CanvasRenderingContext2D, x: number, y: number, u: number, col: string): void {
  taper(g, x + 2 * u, y - 38 * u, x - 10 * u, y - 2 * u, 14 * u, 9 * u, col);
  taper(g, x + 14 * u, y - 38 * u, x + 18 * u, y - 2 * u, 14 * u, 9 * u, col);
  poly(
    g,
    [
      [x - 18 * u, y - 72 * u],
      [x + 6 * u, y - 78 * u],
      [x + 22 * u, y - 52 * u],
      [x + 12 * u, y - 32 * u],
      [x - 14 * u, y - 40 * u],
      [x - 26 * u, y - 56 * u],
    ],
    col,
  );
  taper(g, x - 14 * u, y - 66 * u, x - 44 * u, y - 60 * u, 12 * u, 7 * u, col);
  taper(g, x - 12 * u, y - 56 * u, x - 40 * u, y - 44 * u, 11 * u, 7 * u, col);
  oval(g, x - 22 * u, y - 80 * u, 13 * u, 12 * u, col);
}

function drawHorde(g: CanvasRenderingContext2D): void {
  const dark = '#080a08';
  const rim = '#7a432a';
  // 尸山斜坡上的两只攀爬者
  const slope: [number, number, number][] = [
    [1040 + 4 * 32 + 18, 470 + 3 * 32, 0.5],
    [1040 + 9 * 32 + 14, 470 + 8 * 32, 0.46],
  ];
  for (const [x, y, u] of slope) {
    zombieFigure(g, x + 2, y, u, rim);
    zombieFigure(g, x, y, u, dark);
  }
  // 地面上涌来的尸群
  const horde: [number, number, number][] = [
    [1492, HORIZON, 0.62],
    [1556, HORIZON, 0.8],
    [1612, HORIZON, 0.68],
    [1776, HORIZON, 0.74],
    [1832, HORIZON, 0.88],
    [1888, HORIZON, 0.7],
    [1930, HORIZON, 0.78],
  ];
  for (const [x, y, u] of horde) {
    zombieFigure(g, x + 2, y, u, rim);
    zombieFigure(g, x, y, u, dark);
    // 少数几只露出两点琥珀眼
    if (x % 3 === 0) {
      g.fillStyle = '#c49446';
      g.fillRect(Math.round(x - 28 * u), Math.round(y - 83 * u), 3, 2);
    }
  }
}

/** 左侧暗幕：压住标题/按钮区域的背景，保证文字对比 */
function applyScrim(g: CanvasRenderingContext2D): void {
  const grd = g.createLinearGradient(0, 0, 900, 0);
  grd.addColorStop(0, 'rgba(6,8,6,0.92)');
  grd.addColorStop(0.58, 'rgba(6,8,6,0.84)');
  grd.addColorStop(0.82, 'rgba(6,8,6,0.36)');
  grd.addColorStop(1, 'rgba(6,8,6,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 900, H);
}

/** 暗角：中心不变，四角压暗（有序抖动分档） */
function applyVignette(g: CanvasRenderingContext2D): void {
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const cx = W * 0.5;
  const cy = H * 0.58;
  const rx = W * 0.66;
  const ry = H * 0.66;
  const LEVELS = [1, 0.9, 0.8, 0.7, 0.62];
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / ry;
    const brow = (y & 3) * 4;
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx;
      const dist = Math.sqrt(nx * nx + ny * ny);
      if (dist <= 0.64) continue;
      let s = (dist - 0.64) / (1.06 - 0.64);
      if (s > 1) s = 1;
      const b = (BAYER4[brow + (x & 3)] + 0.5) / 16;
      const li = Math.min(LEVELS.length - 1, Math.floor(s * (LEVELS.length - 1) + b));
      const f = LEVELS[li];
      if (f >= 1) continue;
      const o = (y * W + x) * 4;
      d[o] = Math.round(d[o] * f);
      d[o + 1] = Math.round(d[o + 1] * f);
      d[o + 2] = Math.round(d[o + 2] * f);
    }
  }
  g.putImageData(img, 0, 0);
}

function buildTitleBackdrop(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const rand = rng(20270101);
  drawTitleScenery(g, rand);
  drawBoss(g);
  drawHorde(g);
  applyScrim(g);
  applyVignette(g);
  return c;
}

let cachedTitle: HTMLCanvasElement | null = null;

/** 开始页主视觉（一次性构建、缓存复用） */
export function getTitleBackdrop(): HTMLCanvasElement {
  if (!cachedTitle) cachedTitle = buildTitleBackdrop();
  return cachedTitle;
}

interface Ember {
  x: number;
  y: number;
  spd: number;
  drift: number;
  phase: number;
  size: number;
  col: string;
}

const EMBER_SEEDS = (() => {
  const rand = rng(9977);
  const cols = ['#c49446', '#e8c98a', '#9c5a2a', '#c49446'];
  const list: Ember[] = [];
  for (let i = 0; i < 26; i++) {
    list.push({
      x: 620 + Math.floor(rand() * 1280),
      y: Math.floor(rand() * 700),
      spd: 26 + rand() * 34,
      drift: 16 + rand() * 30,
      phase: rand() * Math.PI * 2,
      size: rand() < 0.35 ? 4 : 2,
      col: cols[i % cols.length],
    });
  }
  return list;
})();

/** 开始页余烬火星：缓慢上飘、轻微左右摆动，逐帧叠在主视觉之上（~26 个像素点） */
export function drawTitleEmbers(ctx: CanvasRenderingContext2D, tMs: number): void {
  const t = tMs / 1000;
  for (const e of EMBER_SEEDS) {
    const rise = (t * e.spd + e.y) % 760;
    const y = HORIZON - 40 - rise;
    if (y < 360) continue;
    const life = Math.max(0, Math.min(1, rise / 760));
    const alpha = Math.sin(life * Math.PI) * (0.45 + 0.25 * Math.sin(t * 2.4 + e.phase));
    if (alpha <= 0.03) continue;
    const x = e.x - (t * e.drift + e.phase * 20) % 140 + Math.sin(t * 1.1 + e.phase) * 14;
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, alpha);
    ctx.fillStyle = e.col;
    ctx.fillRect(Math.round(x), Math.round(y), e.size, e.size);
    ctx.restore();
  }
}
