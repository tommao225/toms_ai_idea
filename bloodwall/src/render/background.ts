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

function drawSkyline(g: CanvasRenderingContext2D, rand: () => number): void {
  const bg = pal.background;
  // 夜空：上深下浅两段
  g.fillStyle = bg[0];
  g.fillRect(0, 0, geo.W, 180);
  g.fillStyle = bg[1];
  g.fillRect(0, 180, geo.W, geo.groundY - 180);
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
  // 近层楼群
  let x = -20;
  while (x < geo.W) {
    const bw = 34 + Math.floor(rand() * 70);
    const maxH = x < 650 ? 330 : 190;
    const bh = 40 + Math.floor(rand() * maxH);
    const top = geo.groundY - bh;
    g.fillStyle = bg[2];
    g.fillRect(x, top, bw, bh);
    g.fillStyle = bg[1];
    g.fillRect(x + 3, top + 4, Math.max(2, bw - 12), 3);
    if (rand() < 0.55) {
      g.fillStyle = bg[2];
      g.fillRect(x + Math.floor(rand() * (bw - 8)), top - 14 - Math.floor(rand() * 16), 5, 20);
    }
    g.fillStyle = bg[3];
    for (let k = 0; k < 3; k++) {
      if (rand() < 0.5) continue;
      const wx = x + 6 + Math.floor(rand() * Math.max(1, bw - 14));
      const wy = top + 14 + Math.floor(rand() * Math.max(1, bh - 30));
      g.fillRect(wx, wy, 4, 5);
    }
    if (bh > 120 && rand() < 0.5) {
      g.fillStyle = bg[3];
      g.fillRect(x + Math.floor(bw * 0.3), top - 22, 2, 22);
    }
    x += bw + 4 + Math.floor(rand() * 26);
  }
  g.fillStyle = bg[2];
  g.fillRect(0, 1000, geo.W, 56);
}

function drawGround(g: CanvasRenderingContext2D, rand: () => number): void {
  const bg = pal.background;
  const gy = geo.groundY;
  g.fillStyle = bg[2];
  g.fillRect(0, gy, geo.W, geo.H - gy);
  g.fillStyle = bg[3];
  g.fillRect(0, gy, geo.W, 2);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rand() * geo.W);
    const y = gy + 3 + Math.floor(rand() * 18);
    const w = 2 + Math.floor(rand() * 9);
    g.fillStyle = rand() < 0.5 ? bg[1] : bg[3];
    g.fillRect(x, y, w, 1 + Math.floor(rand() * 2));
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
  // 天线
  g.fillStyle = pal.gunmetal[1];
  g.fillRect(x + w - 10, top - 92, 3, 80);
  g.fillStyle = pal.brass[1];
  g.fillRect(x + w - 13, top - 98, 9, 6);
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
  g.fillStyle = pal.background[0];
  g.fillRect(0, 0, geo.W, geo.H);
  drawSkyline(g, rand);
  drawGround(g, rand);
  drawShelter(g, rand);
  drawWall(g, rand);
  return c;
}
