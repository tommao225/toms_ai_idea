import { deckOrder, decks, geo, normalSlots, specialSlots } from '../world/config';
import { pal } from './palette';
import { makeCanvas } from './sprites';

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

/** 4×4 有序抖动矩阵（像素抖动渐变与暗角用） */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** 天幕色阶：天顶冷暗 → 中段烟灰绿 → 地平线暖烟/余烬（全部 r≥g≥b，不引入蓝色） */
const SKY_RAMP = ['#0e100e', '#141712', '#1a1e18', '#21241d', '#2a2921', '#342a22', '#412920', '#50291f'];
/** 烟柱色阶：柱底被火映暖 → 柱顶灰暗 */
const SMOKE_RAMP = ['#191410', '#221b16', '#2c221b', '#382920'];
/** 右侧楼群的窗口火光（限黄铜琥珀与暗赭，不引入高饱和红/橙） */
const FIRE_COLS = ['#c49446', '#e8c98a', '#9c5a2a', '#8a6a32'];

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
const SKY_RGB = SKY_RAMP.map(hexToRgb);
const SMOKE_RGB = SMOKE_RAMP.map(hexToRgb);

/** 三缕从右侧火场升起的烟柱（柱底藏进楼群后面，向左上方飘散） */
const SMOKE_PLUMES = [
  { x: 1050, y: 952, h: 560, w0: 9, w1: 68, lean: 120 },
  { x: 1360, y: 952, h: 460, w0: 8, w1: 56, lean: 92 },
  { x: 1680, y: 952, h: 620, w0: 10, w1: 76, lean: 140 },
];

/**
 * 天幕：按像素铺有序抖动渐变。上冷下暖、左冷右暖——
 * 地平线附近靠右（尸潮方向）叠加余烬辉光与烟柱，左侧保持冷暗；
 * 整幅天空不再是一两条硬边平涂。
 */
function paintSky(g: CanvasRenderingContext2D): void {
  const W = geo.W;
  const H = geo.groundY;
  const img = g.createImageData(W, H);
  const data = img.data;
  for (let y = 0; y < H; y++) {
    const hn = y / geo.groundY; // 0=天顶 1=地平线
    const base = hn * hn * 2.1 + hn * 1.05;
    const glowK = Math.exp(-(1 - hn) * 2.4);
    const washK = 0.3 + 0.7 * hn;
    const brow = (y & 3) * 4;
    for (let x = 0; x < W; x++) {
      // 右侧（威胁方）偏暖：x 从 34% 画宽起平滑升到 1
      let rb = (x - 0.34 * geo.W) / (0.66 * geo.W);
      rb = rb < 0 ? 0 : rb > 1 ? 1 : rb * rb * (3 - 2 * rb);
      const v = base + glowK * (0.25 + 3.4 * rb) + washK * rb;
      const b = (BAYER4[brow + (x & 3)] + 0.5) / 16;
      let c = SKY_RGB[Math.max(0, Math.min(SKY_RGB.length - 1, Math.floor(v + b)))];
      // 烟柱：柱底被火映暖、柱顶灰暗，边缘用抖动过渡
      let dens = 0;
      let tTop = 0;
      for (const p of SMOKE_PLUMES) {
        const t = (p.y - y) / p.h;
        if (t <= 0 || t >= 1) continue;
        const cx = p.x - p.lean * t * t;
        const wid = p.w0 + p.w1 * t;
        const d = (x - cx) / wid;
        if (d < -1.5 || d > 1.5) continue;
        const k = Math.exp(-d * d * 2.4) * (1 - t) * 1.55;
        if (k > dens) {
          dens = k;
          tTop = t;
        }
      }
      if (dens > 0) {
        const th = (BAYER4[((y + 1) & 3) * 4 + ((x + 2) & 3)] + 0.5) / 16;
        if (dens > th) {
          const lvl = Math.max(0, Math.min(SMOKE_RGB.length - 1, Math.floor((1 - tTop) * 2.4 + dens * 1.2 + th * 0.8)));
          c = SMOKE_RGB[lvl];
        }
      }
      const o = (y * W + x) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/** 暗角：四周向画面中心收束压暗（有序抖动分档，保留像素颗粒） */
function applyVignette(g: CanvasRenderingContext2D): void {
  const W = geo.W;
  const H = geo.H;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const cx = W * 0.5;
  const cy = H * 0.6;
  const rx = W * 0.66;
  const ry = H * 0.66;
  const LEVELS = [1, 0.9, 0.8, 0.7, 0.6, 0.52];
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / ry;
    const brow = (y & 3) * 4;
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx;
      const dist = Math.sqrt(nx * nx + ny * ny);
      if (dist <= 0.62) continue;
      let s = (dist - 0.62) / (1.05 - 0.62);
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

function drawSkyline(g: CanvasRenderingContext2D, rand: () => number): void {
  const bg = pal.background;
  // 远层剪影（更暗、更高）：给墙顶之上的夜空一点纵深
  g.fillStyle = bg[0];
  let fx = -30;
  while (fx < geo.W) {
    const fw = 48 + Math.floor(rand() * 90);
    const fh = 220 + Math.floor(rand() * 400);
    g.fillRect(fx, geo.groundY - fh, fw, fh);
    if (rand() < 0.4) g.fillRect(fx + Math.floor(fw * 0.38), geo.groundY - fh - 26, 4, 26);
    fx += fw + 10 + Math.floor(rand() * 38);
  }
  // 近层楼群：右侧（尸潮方向）被火光映暖并有明火；左侧保持冷暗
  let x = -20;
  while (x < geo.W) {
    const bw = 34 + Math.floor(rand() * 70);
    const maxH = x < 650 ? 330 : 190;
    const bh = 40 + Math.floor(rand() * maxH);
    const top = geo.groundY - bh;
    const rightness = Math.max(0, Math.min(1, (x - geo.W * 0.42) / (geo.W * 0.58)));
    g.fillStyle = rightness > 0.25 ? '#29231e' : bg[2];
    g.fillRect(x, top, bw, bh);
    g.fillStyle = bg[1];
    g.fillRect(x + 3, top + 4, Math.max(2, bw - 12), 3);
    if (rand() < 0.55) {
      g.fillStyle = rightness > 0.25 ? '#29231e' : bg[2];
      g.fillRect(x + Math.floor(rand() * (bw - 8)), top - 14 - Math.floor(rand() * 16), 5, 20);
    }
    if (rightness > 0.3 && rand() < 0.35 + rightness * 0.45) {
      // 火场一侧：多扇暖橙黄窗 + 屋顶受火光勾边 + 偶尔的楼顶火苗
      const lit = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < lit; k++) {
        const wx = x + 5 + Math.floor(rand() * Math.max(1, bw - 14));
        const wy = top + 12 + Math.floor(rand() * Math.max(1, bh - 28));
        g.fillStyle = FIRE_COLS[Math.floor(rand() * FIRE_COLS.length)];
        g.fillRect(wx, wy, 4, 5);
      }
      g.fillStyle = '#5c3524';
      g.fillRect(x, top, bw, 2);
      if (rand() < 0.35) {
        const fx2 = x + 4 + Math.floor(rand() * Math.max(1, bw - 12));
        g.fillStyle = '#c49446';
        g.fillRect(fx2, top - 6, 5, 6);
        g.fillStyle = '#e8c98a';
        g.fillRect(fx2 + 1, top - 8, 3, 4);
      }
    } else {
      // 冷区：稀疏几盏暖黄窗
      for (let k = 0; k < 2; k++) {
        if (rand() < 0.68) continue;
        const wx = x + 6 + Math.floor(rand() * Math.max(1, bw - 14));
        const wy = top + 14 + Math.floor(rand() * Math.max(1, bh - 30));
        g.fillStyle = rand() < 0.5 ? '#8a6a32' : bg[3];
        g.fillRect(wx, wy, 4, 5);
      }
    }
    if (bh > 120 && rand() < 0.5) {
      g.fillStyle = bg[3];
      g.fillRect(x + Math.floor(bw * 0.3), top - 22, 2, 22);
    }
    x += bw + 4 + Math.floor(rand() * 26);
  }
}

function drawGround(g: CanvasRenderingContext2D, rand: () => number): void {
  const bg = pal.background;
  const gy = geo.groundY;
  g.fillStyle = bg[2];
  g.fillRect(0, gy, geo.W, geo.H - gy);
  // 地平线：左侧冷色、右侧受余烬微光反照偏暖
  g.fillStyle = bg[3];
  g.fillRect(0, gy, Math.round(geo.W * 0.45), 2);
  g.fillStyle = '#3f2c21';
  g.fillRect(Math.round(geo.W * 0.45), gy, geo.W - Math.round(geo.W * 0.45), 3);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rand() * geo.W);
    const y = gy + 3 + Math.floor(rand() * 18);
    const w = 2 + Math.floor(rand() * 9);
    g.fillStyle = rand() < 0.5 ? bg[1] : bg[3];
    g.fillRect(x, y, w, 1 + Math.floor(rand() * 2));
  }
  // 右侧地面上的几点余烬/火星反光
  for (let i = 0; i < 14; i++) {
    const x = Math.round(geo.W * 0.5 + rand() * geo.W * 0.48);
    g.fillStyle = rand() < 0.5 ? '#9c5a2a' : '#c49446';
    g.fillRect(x, gy + 2 + Math.floor(rand() * 6), 1 + Math.floor(rand() * 2), 1);
  }
}

function drawShelter(g: CanvasRenderingContext2D, rand: () => number): void {
  const S = pal.structure;
  const x = geo.shelterX;
  const w = geo.shelterW;
  const h = geo.shelterH;
  const top = geo.groundY - h;
  g.fillStyle = S[0];
  g.fillRect(x, top, w, h);
  g.fillStyle = S[1];
  g.fillRect(x, top + 8, w, 4);
  for (let y = top + 70; y < geo.groundY - 20; y += 66) {
    g.fillStyle = S[0];
    g.fillRect(x, y, w, 3);
    g.fillStyle = S[2];
    g.fillRect(x, y + 3, w, 1);
  }
  g.fillStyle = S[1];
  g.fillRect(x - 10, top - 16, w + 20, 18);
  g.fillStyle = S[2];
  g.fillRect(x - 10, top - 16, w + 20, 3);
  g.fillStyle = pal.background[0];
  g.fillRect(x - 10, top + 2, w + 20, 4);
  // 门与灯
  const dx = x + w - 86;
  const dw = 62;
  const dh = 168;
  g.fillStyle = S[2];
  g.fillRect(dx - 5, geo.groundY - dh - 5, dw + 10, dh + 5);
  g.fillStyle = pal.background[0];
  g.fillRect(dx, geo.groundY - dh, dw, dh);
  g.fillStyle = S[0];
  g.fillRect(dx + 6, geo.groundY - dh + 8, dw - 12, 6);
  g.fillStyle = pal.brass[1];
  g.fillRect(dx + dw - 14, geo.groundY - dh / 2, 4, 8);
  g.fillStyle = pal.flash;
  g.fillRect(dx + dw / 2 - 8, geo.groundY - dh - 30, 16, 6);
  g.fillStyle = pal.brass[0];
  g.fillRect(dx + dw / 2 - 12, geo.groundY - dh - 24, 24, 4);
  // 射击孔
  g.fillStyle = pal.background[0];
  g.fillRect(x + 44, top + 90, 72, 14);
  g.fillRect(x + 44, top + 180, 72, 14);
  g.fillStyle = S[2];
  g.fillRect(x + 44, top + 88, 72, 2);
  g.fillRect(x + 44, top + 178, 72, 2);
  // 棚内暖灯窗：左侧冷区的一点人气（黄铜色窗格，不引入蓝色）
  for (const [wx, wy] of [
    [x + 146, top + 42],
    [x + 204, top + 42],
  ] as const) {
    g.fillStyle = S[2];
    g.fillRect(wx - 3, wy - 3, 36, 42);
    g.fillStyle = pal.brass[0];
    g.fillRect(wx, wy, 30, 36);
    g.fillStyle = pal.brass[1];
    g.fillRect(wx + 3, wy + 3, 10, 13);
    g.fillRect(wx + 17, wy + 3, 10, 13);
    g.fillRect(wx + 3, wy + 20, 10, 13);
    g.fillRect(wx + 17, wy + 20, 10, 13);
    g.fillStyle = pal.background[0];
    g.fillRect(wx + 14, wy, 2, 36);
    g.fillRect(wx, wy + 17, 30, 2);
  }
  // 天线
  g.fillStyle = pal.gunmetal[1];
  g.fillRect(x + w - 10, top - 92, 3, 80);
  g.fillStyle = pal.brass[2];
  g.fillRect(x + w - 13, top - 98, 9, 6);
  g.fillStyle = pal.brass[1];
  g.fillRect(x + w - 11, top - 96, 5, 2);
  // 屋顶重器位底座（按布局数量，空位只留底座）
  for (const slot of specialSlots) {
    const cx = slot.x;
    const base = geo.roofTopY;
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(cx - 46, base - 10, 92, 10);
    g.fillStyle = pal.gunmetal[1];
    g.fillRect(cx - 46, base - 10, 92, 5);
    g.fillStyle = pal.gunmetal[2];
    g.fillRect(cx - 46, base - 10, 92, 2);
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(cx - 30, base - 16, 60, 6);
    g.fillStyle = pal.gunmetal[2];
    g.fillRect(cx - 26, base - 16, 52, 2);
    g.fillStyle = pal.brass[1];
    for (const dx of [-38, -22, 22, 38]) g.fillRect(cx + dx - 1, base - 8, 3, 3);
    g.fillStyle = pal.brass[0];
    g.fillRect(cx - 12, base - 13, 24, 2);
  }
  // 沙袋
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5 - row; i++) {
      const sx = x + 16 + i * 34 + row * 14;
      const sy = geo.groundY - 18 - row * 15;
      g.fillStyle = row % 2 === 0 ? pal.weapon[1] : pal.weapon[0];
      g.fillRect(sx, sy, 30, 13);
      g.fillStyle = pal.weapon[2];
      g.fillRect(sx, sy, 30, 2);
      g.fillStyle = pal.background[0];
      g.fillRect(sx, sy + 13, 30, 2);
    }
  }
  for (let i = 0; i < 8; i++) {
    g.fillStyle = rand() < 0.5 ? S[0] : S[1];
    g.fillRect(x + Math.floor(rand() * w), top + 20 + Math.floor(rand() * (h - 40)), 8 + Math.floor(rand() * 16), 3);
  }
}

function drawWall(g: CanvasRenderingContext2D, rand: () => number): void {
  const S = pal.structure;
  const x = geo.wallX;
  const outer = geo.wallOuterX;
  const top = geo.wallTopY;
  const gy = geo.groundY;
  const H = geo.wallH;
  const faceW = 24;
  const innerR = outer - faceW;
  // 剖开的内腔
  g.fillStyle = '#141612';
  g.fillRect(x, top, geo.wallW, H);
  g.fillStyle = pal.background[1];
  for (let y = top + 20; y < gy; y += 72) {
    g.fillRect(x + 12, y, innerR - x - 26, 2);
  }
  // 框架立柱
  g.fillStyle = S[0];
  g.fillRect(x, top, 12, H);
  g.fillRect(innerR - 10, top, 10, H);
  g.fillStyle = S[1];
  g.fillRect(x, top, 3, H);
  // 四层甲板
  for (const fy of deckOrder) {
    const y = Math.round(fy);
    g.fillStyle = S[1];
    g.fillRect(x + 12, y, innerR - x - 12, 10);
    g.fillStyle = S[2];
    g.fillRect(x + 12, y, innerR - x - 12, 2);
    g.fillStyle = '#0d0f0c';
    g.fillRect(x + 12, y + 10, innerR - x - 12, 4);
    for (let sx = x + 20; sx < innerR - 20; sx += 26) {
      g.fillStyle = sx % 52 === 0 ? pal.brass[0] : pal.background[1];
      g.fillRect(sx, y + 4, 10, 3);
    }
    // 甲板下支撑（不伸到下一层甲板以下）
    g.fillStyle = S[0];
    g.fillRect(x + 28, y + 13, 6, 38);
    g.fillRect(innerR - 42, y + 13, 6, 38);
  }
  // 梯子
  const lx = innerR - 36;
  g.fillStyle = pal.gunmetal[1];
  g.fillRect(lx, top + 20, 2, H - 40);
  g.fillRect(lx + 12, top + 20, 2, H - 40);
  for (let y = top + 30; y < gy - 20; y += 14) {
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(lx + 2, y, 10, 2);
  }
  // 内腔装饰：管线（夹在甲板之间）、线缆、通风格栅、弹药箱与挂灯
  const pipeY1 = Math.round((decks.top + decks.upper) / 2);
  const pipeY2 = Math.round((decks.lower + decks.low) / 2);
  for (const py of [pipeY1, pipeY2]) {
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(x + 24, py, innerR - x - 40, 4);
    g.fillStyle = pal.gunmetal[2];
    g.fillRect(x + 24, py, innerR - x - 40, 1);
  }
  for (let i = 0; i < 7; i++) {
    const vx = x + 54 + i * 32;
    g.fillStyle = pal.brass[0];
    g.fillRect(vx, pipeY1 - 4, 8, 12);
    g.fillStyle = pal.brass[1];
    g.fillRect(vx + 2, pipeY1 - 2, 4, 3);
  }
  for (let i = 0; i < 3; i++) {
    const cy0 = top + 28 + i * 5;
    let cx0 = innerR - 26 - i * 10;
    g.fillStyle = pal.gunmetal[0];
    for (let k = 0; k < 9; k++) {
      g.fillRect(cx0 - k * 5, cy0 + Math.round(Math.sin(k * 0.8) * 7) + k * 6, 5, 2);
    }
  }
  const ventY = Math.round((decks.upper + decks.lower) / 2) - 14;
  g.fillStyle = pal.gunmetal[0];
  g.fillRect(x + 30, ventY, 44, 28);
  g.fillStyle = pal.background[0];
  for (let yy = ventY + 6; yy < ventY + 24; yy += 5) g.fillRect(x + 34, yy, 36, 2);
  g.fillStyle = pal.structure[1];
  g.fillRect(x + 30, ventY, 44, 2);
  // 武器位底座：四层甲板每层 3 个，空位只显示底座，不放杂物
  for (const slot of normalSlots) {
    const cx = slot.x;
    const cy = slot.y;
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(cx - 34, cy - 8, 68, 8);
    g.fillStyle = pal.gunmetal[1];
    g.fillRect(cx - 34, cy - 8, 68, 4);
    g.fillStyle = pal.gunmetal[2];
    g.fillRect(cx - 34, cy - 8, 68, 2);
    g.fillStyle = pal.gunmetal[0];
    g.fillRect(cx - 26, cy - 12, 52, 4);
    g.fillStyle = pal.brass[0];
    g.fillRect(cx - 30, cy - 6, 3, 3);
    g.fillRect(cx + 27, cy - 6, 3, 3);
  }
  // 内壁竖向加强筋
  g.fillStyle = pal.structure[0];
  for (const rx of [x + 40, x + 110, x + 186]) {
    g.fillRect(rx, top + 18, 3, H - 30);
  }

  // 檐口
  g.fillStyle = S[1];
  g.fillRect(x - 4, top - 4, geo.wallW + 8, 20);
  g.fillStyle = S[2];
  g.fillRect(x - 4, top - 4, geo.wallW + 8, 3);
  g.fillStyle = '#0d0f0c';
  g.fillRect(x - 4, top + 16, geo.wallW + 8, 4);
  // 外墙立面（铁丝网）
  const fx = innerR;
  g.fillStyle = S[0];
  g.fillRect(fx, top + 20, faceW, H - 20);
  g.fillStyle = S[1];
  g.fillRect(fx, top + 20, 2, H - 20);
  g.fillStyle = S[2];
  g.fillRect(outer - 4, top + 20, 4, H - 20);
  g.fillStyle = pal.background[0];
  for (let y = top + 36; y < gy; y += 62) {
    g.fillRect(fx, y, faceW, 3);
  }
  // 铁丝网菱格
  for (let y = top + 24; y < gy - 8; y += 10) {
    for (let xx = fx + 4; xx < outer - 4; xx += 10) {
      const odd = ((y - top) / 10 + (xx - fx) / 10) % 2 < 1;
      g.fillStyle = odd ? S[1] : S[0];
      if (odd) {
        g.fillRect(xx, y, 1, 8);
        g.fillRect(xx - 2, y + 4, 5, 1);
      }
    }
  }
  // 排水管
  g.fillStyle = pal.gunmetal[0];
  g.fillRect(outer - 14, top + 30, 4, H - 50);
  g.fillStyle = pal.gunmetal[2];
  g.fillRect(outer - 14, top + 30, 1, H - 50);
  for (let y = top + 14; y < gy - 10; y += 70) {
    g.fillStyle = pal.background[0];
    g.fillRect(fx - 1, y, faceW + 2, 4);
  }
  // 顶部铁丝卷
  for (let xx = x + 8; xx < outer; xx += 26) {
    g.fillStyle = S[1];
    g.fillRect(xx, top - 18, 18, 3);
    g.fillRect(xx + 4, top - 24, 10, 3);
    g.fillStyle = S[2];
    g.fillRect(xx + 2, top - 20, 3, 2);
  }
  // 锈迹与污渍
  for (let i = 0; i < 26; i++) {
    g.fillStyle = rand() < 0.5 ? S[0] : S[1];
    g.fillRect(x + 14 + Math.floor(rand() * (geo.wallW - 46)), top + 30 + Math.floor(rand() * (H - 60)), 3 + Math.floor(rand() * 6), 8 + Math.floor(rand() * 20));
  }
  // 地面碎石
  for (let i = 0; i < 30; i++) {
    g.fillStyle = i % 2 ? S[0] : S[1];
    g.fillRect(outer + Math.floor(rand() * 1280), gy - 3 - Math.floor(rand() * 3), 4 + Math.floor(rand() * 8), 3);
  }
}

export function buildBackground(): HTMLCanvasElement {
  const { c, g } = makeCanvas(geo.W, geo.H);
  const rand = rng(20261222);
  paintSky(g);
  drawSkyline(g, rand);
  drawGround(g, rand);
  drawShelter(g, rand);
  drawWall(g, rand);
  applyVignette(g);
  return c;
}
