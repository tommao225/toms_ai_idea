import { SLOT_COUNT, SPECIAL_SLOT_COUNT, geo } from '../world/config';
import type { World } from '../world/world';
import { pal } from '../render/palette';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 顶栏内容统一垂直中线（按钮、进度条、数字、文字全部以此对齐） */
const CY = 38;
/** 分组区块：顶边 8、高 60 */
const PANEL_Y = 8;
const PANEL_H = 60;

/** 顶部信息条：三个绝境武器按钮按屋顶重器位从左到右排列 */
export const heavyBtns: Rect[] = [
  { x: 268, y: 20, w: 122, h: 36 },
  { x: 398, y: 20, w: 122, h: 36 },
  { x: 528, y: 20, w: 122, h: 36 },
];

/** 顶栏内、标题右侧的钢蓝色「阵型」按钮：触屏没有 B 键，点它即暂停并进入摆位面板 */
export const arrangeBtn: Rect = { x: 84, y: 18, w: 92, h: 40 };

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = 'Consolas, "Courier New", monospace';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', bold = false, mono = false): void {
  ctx.font = `${bold ? '700' : '400'} ${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, Math.round(x), Math.round(y));
}

/** 顶栏分组区块：淡色底 + 同色 1px 框 + 左侧 4px 色条（stripeH 可单独把色条缩短并垂直居中） */
function drawGroup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  line: string,
  fill: string,
  stripe: string,
  stripeH?: number,
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = stripe;
  const sh = stripeH ?? h;
  ctx.fillRect(x, y + Math.round((h - sh) / 2), 4, sh);
}

/** 单行统计：标签 + 数值水平并排，垂直居中于 y，返回结束 x */
function inlineStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  labelColor: string,
  valueColor: string,
  size = 22,
): number {
  ctx.font = `400 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = labelColor;
  ctx.fillText(label, Math.round(x), Math.round(y));
  const lw = ctx.measureText(label).width;
  const vx = x + lw + 8;
  ctx.font = `700 ${size}px ${MONO}`;
  const vw = ctx.measureText(value).width;
  ctx.fillStyle = valueColor;
  ctx.fillText(value, Math.round(vx), Math.round(y));
  return vx + vw;
}

function drawButtons(ctx: CanvasRenderingContext2D, w: World, t: number): void {
  const ui = pal.ui;

  // 屋顶三个重器位的绝境武器：各一个按钮，直接点击就开火；未就绪保持深色，就绪高亮
  const heavies = w.weapons.filter((x) => x.heavy).sort((a, b) => a.x - b.x);
  for (let i = 0; i < heavyBtns.length; i++) {
    const btn = heavyBtns[i];
    const heavy = heavies[i];
    const ready = !!heavy && heavy.cd <= 0;
    const active = !!heavy && heavy.id === w.heavyWeapon?.id;
    const charge = heavy ? (heavy.cd <= 0 ? 1 : Math.max(0, Math.min(1, 1 - heavy.cd / heavy.cdMax))) : 0;
    ctx.fillStyle = ready ? pal.weapon[1] : '#23251f';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    if (!ready && heavy) {
      ctx.fillStyle = 'rgba(168,134,70,0.34)';
      ctx.fillRect(btn.x + 2, btn.y + 2, Math.round((btn.w - 4) * charge), btn.h - 4);
    }
    ctx.strokeStyle = ready ? (active ? pal.flash : pal.weapon[3]) : active ? pal.weapon[3] : pal.structure[0];
    ctx.lineWidth = active ? 3 : 2;
    ctx.strokeRect(btn.x + 1, btn.y + 1, btn.w - 2, btn.h - 2);
    text(
      ctx,
      heavy ? heavy.name : '重器 · 空位',
      btn.x + btn.w / 2,
      CY,
      14,
      ready ? '#f2efdc' : ui.muted,
      'center',
      ready,
    );
  }
}

function drawTopBar(ctx: CanvasRenderingContext2D, w: World, t: number): void {
  const ui = pal.ui;
  ctx.fillStyle = 'rgba(14,16,13,0.92)';
  ctx.fillRect(0, 0, geo.W, 76);
  ctx.fillStyle = pal.structure[0];
  ctx.fillRect(0, 76, geo.W, 2);

  // 左：标题 → 阵型按钮（drawHud 内绘制）→ 紧凑的波次与作战时间
  text(ctx, '血墙', 20, CY, 26, ui.text, 'left', true);
  text(ctx, w.wave > 0 ? `${w.wave}/12 波` : 'W0 演示', 188, 28, 14, ui.accent, 'left', true);
  text(ctx, fmtTime(w.time), 188, 49, 13, ui.muted, 'left', false, true);

  const pulse = Math.floor(t * 6) % 2 === 0;
  const normalCount = w.weapons.filter((x) => !x.heavy).length;
  const specialCount = w.weapons.filter((x) => x.heavy).length;

  // ── 武器区块（橄榄绿）：绝境武器按钮 + 武器/重器数量
  drawGroup(ctx, 252, PANEL_Y, 614, PANEL_H, pal.weapon[2], 'rgba(100,117,56,0.14)', pal.weapon[3]);
  drawButtons(ctx, w, t);
  const wEnd = inlineStat(ctx, 670, CY, '武器', `${normalCount}/${SLOT_COUNT}`, ui.muted, pal.weapon[3], 20);
  inlineStat(ctx, wEnd + 22, CY, '重器', `${specialCount}/${SPECIAL_SLOT_COUNT}`, ui.muted, pal.weapon[3], 20);

  // ── 波次区块（钢灰）：当前波次击杀数 / 总数进度条
  drawGroup(ctx, 890, PANEL_Y, 470, PANEL_H, pal.gunmetal[2], 'rgba(106,109,104,0.12)', pal.gunmetal[3]);
  text(ctx, '波次', 910, CY, 13, ui.muted, 'left');
  const waveTotal = w.waveTotal;
  const waveKilled = Math.min(w.waveKills, waveTotal);
  const wavePct = waveTotal > 0 ? waveKilled / waveTotal : 0;
  const bx = 954;
  const bw = 384;
  const by = CY - 12;
  const bh = 24;
  ctx.fillStyle = 'rgba(10,10,8,0.55)';
  ctx.fillRect(bx, by, bw, bh);
  if (wavePct > 0) {
    ctx.fillStyle = pal.weapon[2];
    ctx.fillRect(bx, by, Math.round(bw * wavePct), bh);
    ctx.fillStyle = pal.weapon[3];
    ctx.fillRect(bx, by, Math.round(bw * wavePct), 3);
  }
  ctx.strokeStyle = pal.structure[2];
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  text(ctx, waveTotal > 0 ? `${waveKilled} / ${waveTotal}` : '-- / --', bx + bw / 2, CY, 16, '#fff5e2', 'center', true, true);

  // ── 资源区块（黄铜）：废料
  drawGroup(ctx, 1380, PANEL_Y, 136, PANEL_H, pal.brass[1], 'rgba(196,148,70,0.12)', pal.brass[2]);
  inlineStat(ctx, 1400, CY, '废料', String(w.scrap), pal.brass[1], pal.brass[2], 22);

  // ── 威胁区块（血红）：墙内（红）、尸山；达到失守阈值时区块与倒计时一起脉冲
  const inside = w.insideCount;
  const breaching = inside >= w.breachLimit;
  const thLine = breaching ? (pulse ? pal.blood.mist : pal.blood.bright) : pal.blood.mid;
  drawGroup(ctx, 1530, PANEL_Y, 366, PANEL_H, thLine, 'rgba(143,29,43,0.20)', breaching ? thLine : pal.blood.bright, 28);
  const dimLabel = 'rgba(224,96,104,0.72)';
  const tx = inlineStat(
    ctx,
    1552,
    CY,
    '墙内',
    `${inside}/${w.breachLimit}`,
    dimLabel,
    breaching && pulse ? pal.flash : pal.blood.mist,
    22,
  );
  inlineStat(ctx, tx + 28, CY, '尸山', `${w.pile.volume}/${geo.maxZombies}`, dimLabel, pal.blood.mist, 22);
  if (breaching) {
    const remain = Math.max(0, w.breachHold - w.breachTimer);
    text(ctx, `失守 ${remain.toFixed(1)}s`, 1878, CY, 17, pulse ? pal.flash : pal.blood.mist, 'right', true, true);
    // 区块底边：失守倒计时进度
    const bw = 366 - 8;
    ctx.fillStyle = 'rgba(10,10,8,0.55)';
    ctx.fillRect(1534, PANEL_Y + PANEL_H - 5, bw, 5);
    ctx.fillStyle = pal.blood.mist;
    ctx.fillRect(1534, PANEL_Y + PANEL_H - 5, Math.round(bw * Math.min(1, w.breachTimer / w.breachHold)), 5);
  }
  void ui;
}

/** 顶栏内的钢蓝色「阵型」按钮：2×2 小方格图标 + 文字，白边浅色字，内容水平居中 */
function drawArrangeButton(ctx: CanvasRenderingContext2D): void {
  const b = arrangeBtn;
  const blue = pal.items.shield[0];
  const light = pal.items.shield[1];
  ctx.fillStyle = blue;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, 6);
  ctx.strokeStyle = light;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  const iconW = 18;
  const gap = 7;
  const textW = 44;
  const startX = b.x + Math.max(10, Math.round((b.w - (iconW + gap + textW)) / 2));
  const iy = b.y + Math.round((b.h - iconW) / 2);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const on = r === 0 && c === 1;
      ctx.fillStyle = on ? light : 'rgba(232,228,216,0.34)';
      ctx.fillRect(startX + c * 10, iy + r * 10, 8, 8);
    }
  }
  text(ctx, '阵型', startX + iconW + gap, b.y + b.h / 2, 22, light, 'left', true);
}

export function drawHud(ctx: CanvasRenderingContext2D, w: World, paused: boolean, t: number): void {
  const ui = pal.ui;
  drawTopBar(ctx, w, t);

  if (w.status === 'playing' && !paused && w.mode === 'run') drawArrangeButton(ctx);

  if (w.status === 'defeat') {
    ctx.fillStyle = 'rgba(10,11,9,0.74)';
    ctx.fillRect(0, 0, geo.W, geo.H);
    const pw = 780;
    const ph = 460;
    const x = (geo.W - pw) / 2;
    const y = 300;
    ctx.fillStyle = ui.panel;
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = ui.gauge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 2, y + 2, pw - 4, ph - 4);
    text(ctx, '庇护所失守', geo.W / 2, y + 92, 66, ui.gauge, 'center', true);
    const rows: [string, string][] = [
      ['存活时间', fmtTime(w.time)],
      ['击杀总数', String(w.kills)],
      ['累计废料', String(w.scrap)],
    ];
    rows.forEach(([k, v], i) => {
      text(ctx, k, x + 150, y + 180 + i * 40, 20, ui.muted);
      text(ctx, v, x + pw - 150, y + 180 + i * 40, 20, ui.text, 'right', true, true);
    });
    text(ctx, '点击或按 R 重开', geo.W / 2, y + ph - 44, 20, pal.brass[2], 'center', true);
  } else if (paused) {
    ctx.fillStyle = 'rgba(10,11,9,0.62)';
    ctx.fillRect(0, 0, geo.W, geo.H);
    text(ctx, '已暂停', geo.W / 2, geo.H / 2 - 12, 58, ui.text, 'center', true);
    text(ctx, '点击继续 · 顶栏「阵型」调整（B）', geo.W / 2, geo.H / 2 + 42, 22, ui.muted, 'center');
  }
}
