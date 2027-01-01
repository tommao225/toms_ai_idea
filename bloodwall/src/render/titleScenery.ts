import { pal } from './palette';

/**
 * 开始页主视觉的场景层（天幕、燃烧楼群、地面、高墙、45° 尸山）。
 * 与战场背景同源配色与抖动语言；首领/尸群/暗幕/暗角与缓存见 titleBackdrop.ts。
 */

export const TW = 1920;
export const TH = 1080;
export const HORIZON = 900;

export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 天幕色阶（与战场背景同一套：天顶冷暗 → 地平线余烬） */
const SKY_RAMP = ['#0e100e', '#141712', '#1a1e18', '#21241d', '#2a2921', '#342a22', '#412920', '#50291f'];
const SMOKE_RAMP = ['#191410', '#221b16', '#2c221b', '#382920'];
const FIRE_COLS = ['#c49446', '#e8c98a', '#9c5a2a', '#8a6a32'];

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
const SKY_RGB = SKY_RAMP.map(hexToRgb);
const SMOKE_RGB = SMOKE_RAMP.map(hexToRgb);

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLUMES = [
  { x: 1120, y: HORIZON, h: 500, w0: 10, w1: 72, lean: 128 },
  { x: 1390, y: HORIZON, h: 420, w0: 9, w1: 58, lean: 96 },
  { x: 1650, y: HORIZON, h: 560, w0: 11, w1: 82, lean: 142 },
  { x: 1850, y: HORIZON, h: 470, w0: 9, w1: 66, lean: 116 },
];

function paintSky(g: CanvasRenderingContext2D): void {
  const img = g.createImageData(TW, HORIZON);
  const data = img.data;
  for (let y = 0; y < HORIZON; y++) {
    const hn = y / HORIZON;
    const base = hn * hn * 1.9 + hn * 0.85;
    const glowK = Math.exp(-(1 - hn) * 1.9);
    const washK = 0.35 + 0.65 * hn;
    const brow = (y & 3) * 4;
    for (let x = 0; x < TW; x++) {
      let rb = (x - 0.28 * TW) / (0.72 * TW);
      rb = rb < 0 ? 0 : rb > 1 ? 1 : rb * rb * (3 - 2 * rb);
      const v = base + glowK * (0.22 + 3.7 * rb) + washK * rb;
      const b = (BAYER4[brow + (x & 3)] + 0.5) / 16;
      let c = SKY_RGB[Math.max(0, Math.min(SKY_RGB.length - 1, Math.floor(v + b)))];
      let dens = 0;
      let tTop = 0;
      for (const p of PLUMES) {
        const t = (p.y - y) / p.h;
        if (t <= 0 || t >= 1) continue;
        const cx = p.x - p.lean * t * t;
        const wid = p.w0 + p.w1 * t;
        const d = (x - cx) / wid;
        if (d < -1.5 || d > 1.5) continue;
        const k = Math.exp(-d * d * 2.4) * (1 - t) * 1.65;
        if (k > dens) {
          dens = k;
          tTop = t;
        }
      }
      if (dens > 0) {
        const th = (BAYER4[((y + 1) & 3) * 4 + ((x + 2) & 3)] + 0.5) / 16;
        if (dens > th) {
          const lvl = Math.max(0, Math.min(SMOKE_RGB.length - 1, Math.floor((1 - tTop) * 2.4 + dens * 1.1 + th * 0.8)));
          c = SMOKE_RGB[lvl];
        }
      }
      const o = (y * TW + x) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

function drawSkyline(g: CanvasRenderingContext2D, rand: () => number): void {
  // 远层剪影
  g.fillStyle = '#0c0e0c';
  let fx = 520;
  while (fx < TW) {
    const fw = 60 + Math.floor(rand() * 110);
    const fh = 110 + Math.floor(rand() * 230);
    g.fillRect(fx, HORIZON - fh, fw, fh);
    if (rand() < 0.4) g.fillRect(fx + Math.floor(fw * 0.4), HORIZON - fh - 24, 3, 24);
    fx += fw + 12 + Math.floor(rand() * 40);
  }
  // 近层楼群：右侧被火烧亮
  let x = 760;
  while (x < TW) {
    const bw = 44 + Math.floor(rand() * 80);
    const bh = 46 + Math.floor(rand() * 170);
    const top = HORIZON - bh;
    const rightness = Math.max(0, Math.min(1, (x - TW * 0.52) / (TW * 0.48)));
    g.fillStyle = rightness > 0.25 ? '#241f1a' : '#1b1e18';
    g.fillRect(x, top, bw, bh);
    g.fillStyle = '#151712';
    g.fillRect(x + 3, top + 4, Math.max(2, bw - 12), 3);
    if (rightness > 0.3 && rand() < 0.3 + rightness * 0.45) {
      const lit = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < lit; k++) {
        const wx = x + 5 + Math.floor(rand() * Math.max(1, bw - 14));
        const wy = top + 12 + Math.floor(rand() * Math.max(1, bh - 28));
        g.fillStyle = FIRE_COLS[Math.floor(rand() * FIRE_COLS.length)];
        g.fillRect(wx, wy, 4, 5);
      }
      g.fillStyle = '#5c3524';
      g.fillRect(x, top, bw, 2);
      if (rand() < 0.32) {
        const fx2 = x + 4 + Math.floor(rand() * Math.max(1, bw - 12));
        g.fillStyle = '#c49446';
        g.fillRect(fx2, top - 6, 5, 6);
        g.fillStyle = '#e8c98a';
        g.fillRect(fx2 + 1, top - 8, 3, 4);
      }
    } else if (rand() < 0.35) {
      const wx = x + 6 + Math.floor(rand() * Math.max(1, bw - 14));
      const wy = top + 14 + Math.floor(rand() * Math.max(1, bh - 30));
      g.fillStyle = '#8a6a32';
      g.fillRect(wx, wy, 4, 5);
    }
    x += bw + 6 + Math.floor(rand() * 26);
  }
}

function drawGround(g: CanvasRenderingContext2D, rand: () => number): void {
  g.fillStyle = '#0b0d0a';
  g.fillRect(0, HORIZON, TW, TH - HORIZON);
  // 地平线：左冷右暖
  g.fillStyle = '#151712';
  g.fillRect(0, HORIZON, 900, 2);
  g.fillStyle = '#2a2019';
  g.fillRect(900, HORIZON, TW - 900, 3);
  // 右侧地面余烬反光
  for (let i = 0; i < 26; i++) {
    const x = Math.round(1000 + rand() * 880);
    g.fillStyle = rand() < 0.5 ? '#6e3d28' : '#9c5a2a';
    g.fillRect(x, HORIZON + 4 + Math.floor(rand() * 46), 1 + Math.floor(rand() * 3), 1 + Math.floor(rand() * 2));
  }
}

function drawWall(g: CanvasRenderingContext2D): void {
  const x0 = 730;
  const x1 = 1040;
  const top = 300;
  const bot = HORIZON;
  // 主体
  g.fillStyle = '#0a0c09';
  g.fillRect(x0, top, x1 - x0, bot - top);
  // 内腔四层甲板（与战场同构）+ 支撑短柱
  for (const y of [448, 574, 700, 818]) {
    g.fillStyle = '#151913';
    g.fillRect(x0 + 16, y, x1 - x0 - 42, 6);
    g.fillStyle = '#0a0c09';
    g.fillRect(x0 + 16, y + 6, x1 - x0 - 42, 3);
    g.fillStyle = '#10130e';
    g.fillRect(x0 + 36, y + 9, 5, 40);
    g.fillRect(x1 - 74, y + 9, 5, 40);
  }
  // 立柱
  g.fillStyle = '#10130e';
  g.fillRect(x0, top, 9, bot - top);
  g.fillRect(x1 - 58, top, 7, bot - top);
  // 横向射击孔（窄缝；只有三处透出暖光，其余是暗孔）
  const slits: [number, number, boolean][] = [
    [x0 + 36, 470, false],
    [x0 + 106, 470, true],
    [x0 + 60, 596, true],
    [x0 + 144, 596, false],
    [x0 + 90, 722, false],
    [x0 + 34, 840, true],
  ];
  for (const [sx, sy, lit] of slits) {
    g.fillStyle = '#050605';
    g.fillRect(sx, sy, 36, 10);
    if (lit) {
      g.fillStyle = pal.brass[0];
      g.fillRect(sx + 3, sy + 2, 30, 5);
      g.fillStyle = pal.brass[1];
      g.fillRect(sx + 6, sy + 3, 11, 2);
    }
    g.fillStyle = '#1c2019';
    g.fillRect(sx - 2, sy - 2, 40, 2);
  }
  // 外墙立面（右侧窄条）与被火光照亮的边
  g.fillStyle = '#12150f';
  g.fillRect(x1 - 28, top, 28, bot - top);
  g.fillStyle = '#1e221a';
  g.fillRect(x1 - 28, top, 2, bot - top);
  g.fillStyle = '#7a432a';
  g.fillRect(x1 - 2, top + 8, 2, bot - top - 8);
  // 顶部垛口
  for (let bx = x0 - 6; bx < x1; bx += 44) {
    g.fillStyle = '#0d100c';
    g.fillRect(bx, top - 18, 26, 18);
    g.fillStyle = '#242a20';
    g.fillRect(bx, top - 18, 26, 2);
  }
  // 垛口上的铁丝卷
  for (let xx = x0 - 4; xx < x1; xx += 22) {
    g.fillStyle = '#0f120e';
    g.fillRect(xx, top - 44, 18, 3);
    g.fillRect(xx + 5, top - 51, 8, 3);
    g.fillStyle = '#0a0c09';
    g.fillRect(xx + 10, top - 40, 3, 6);
    if (((xx - x0) / 22) % 2 === 0) {
      g.fillStyle = '#5c3524';
      g.fillRect(xx + 14, top - 44, 3, 1);
    }
  }
}

/** 45° 阶梯形尸山：从墙外侧立面斜落至地面 */
function drawPile(g: CanvasRenderingContext2D, rand: () => number): void {
  const xStart = 1040;
  const yStart = 470;
  const step = 32;
  const body = '#231216';
  const edge = '#411c21';
  const ember = '#7a432a';
  const cols = Math.ceil((HORIZON - yStart) / step);
  for (let i = 0; i < cols; i++) {
    g.fillStyle = body;
    g.fillRect(xStart + i * step, yStart + i * step, step, HORIZON - (yStart + i * step));
  }
  // 台阶顶边与立面
  for (let i = 0; i < cols; i++) {
    const x = xStart + i * step;
    const y = yStart + i * step;
    g.fillStyle = edge;
    g.fillRect(x, y, step, 3);
    g.fillRect(x + step - 3, y, 3, step);
  }
  // 立面受火光的暖边
  for (let i = 0; i < cols; i += 2) {
    const x = xStart + i * step;
    const y = yStart + i * step;
    g.fillStyle = ember;
    g.fillRect(x + step - 2, y + 2, 2, Math.min(11, step - 2));
  }
  // 阶梯上露出的个体剪影（尸山是一只只堆起来的）
  for (let i = 0; i < cols; i++) {
    if (rand() < 0.42) continue;
    const x = xStart + i * step + 4 + Math.floor(rand() * (step - 16));
    const y = yStart + i * step - 8 - Math.floor(rand() * 6);
    g.fillStyle = '#160d10';
    g.fillRect(x, y, 10, 10);
    g.fillStyle = '#2a1418';
    g.fillRect(x + 1, y, 8, 2);
    if (rand() < 0.3) {
      g.fillStyle = '#c49446';
      g.fillRect(x + 3, y + 4, 2, 2);
    }
  }
}

/** 依次画完天空、楼群、地面、高墙与尸山（不含首领/尸群/暗幕/暗角） */
export function drawTitleScenery(g: CanvasRenderingContext2D, rand: () => number): void {
  paintSky(g);
  drawSkyline(g, rand);
  drawGround(g, rand);
  drawWall(g);
  drawPile(g, rand);
}
