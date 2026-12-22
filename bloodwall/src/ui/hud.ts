import { SLOT_COUNT, SPECIAL_SLOT_COUNT, clearDef, geo } from '../world/config';
import type { World } from '../world/world';
import { pal } from '../render/palette';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 清算与两个大杀器按钮收在顶部信息条里，不占用战场画面；大杀器按钮按屋顶两个特殊位从左到右排列 */
export const clearBtn: Rect = { x: 264, y: 20, w: 196, h: 36 };
export const heavyBtns: Rect[] = [
  { x: 468, y: 20, w: 146, h: 36 },
  { x: 620, y: 20, w: 146, h: 36 },
];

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

function drawButtons(ctx: CanvasRenderingContext2D, w: World, t: number): void {
  const ui = pal.ui;

  // 城墙清算（有限次数，靠武器击杀充能）
  const ready = w.charges > 0;
  ctx.fillStyle = ready ? (Math.floor(t * 6) % 2 === 0 ? ui.gauge : pal.blood.mid) : '#26221f';
  ctx.fillRect(clearBtn.x, clearBtn.y, clearBtn.w, clearBtn.h);
  ctx.strokeStyle = ready ? pal.flash : pal.structure[0];
  ctx.lineWidth = 2;
  ctx.strokeRect(clearBtn.x + 1, clearBtn.y + 1, clearBtn.w - 2, clearBtn.h - 2);
  text(
    ctx,
    ready ? `空格 · 城墙清算 ×${w.charges}` : `清算充能 ${w.chargeKills} / ${clearDef.killsPerCharge}`,
    clearBtn.x + clearBtn.w / 2,
    clearBtn.y + clearBtn.h / 2 + 1,
    15,
    ready ? '#fff1e0' : ui.muted,
    'center',
    ready,
  );

  // 屋顶两个特殊位的大杀器：各一个按钮，直接点击就开火；未就绪保持深色，就绪高亮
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
      heavy ? (ready ? `左键 · ${heavy.name}` : `${heavy.name} · 装填中`) : '大杀器 · 空位',
      btn.x + btn.w / 2,
      btn.y + btn.h / 2 + 1,
      14,
      ready ? '#f2efdc' : ui.muted,
      'center',
      ready,
    );
  }
}

function drawTopBar(ctx: CanvasRenderingContext2D, w: World, t: number): void {
  const ui = pal.ui;
  ctx.fillStyle = 'rgba(14,16,13,0.9)';
  ctx.fillRect(0, 0, geo.W, 76);
  ctx.fillStyle = pal.structure[0];
  ctx.fillRect(0, 76, geo.W, 2);

  text(ctx, '血墙', 24, 25, 26, ui.text, 'left', true);
  text(ctx, 'W0 实机切片', 86, 26, 15, ui.accent, 'left', false);
  text(ctx, `作战时间 ${fmtTime(w.time)}`, 24, 53, 15, ui.muted, 'left', false, true);

  drawButtons(ctx, w, t);

  // 清算充能条（武器击杀充能，满 killsPerCharge 得 1 次，最多存 maxCharges 次）
  const gx = 784;
  const gy = 22;
  const gw = 486;
  const gh = 22;
  const maxed = w.charges >= clearDef.maxCharges;
  const pct = maxed ? 1 : Math.min(1, w.chargeKills / clearDef.killsPerCharge);
  const hasClear = w.charges > 0;
  text(ctx, '清算充能', gx, 12, 14, ui.muted);
  text(ctx, maxed ? '已充能满' : `${w.chargeKills} / ${clearDef.killsPerCharge} 击杀`, gx + 62, 12, 14, maxed ? ui.gauge : ui.text, 'left', true, true);
  // 可用清算次数标记
  for (let i = 0; i < clearDef.maxCharges; i++) {
    const px = gx + 236 + i * 20;
    const filled = i < w.charges;
    ctx.fillStyle = filled ? (Math.floor(t * 6) % 2 === 0 ? ui.gauge : pal.blood.mid) : ui.gaugeTrack;
    ctx.fillRect(px, 4, 14, 14);
    ctx.strokeStyle = filled ? pal.flash : pal.structure[0];
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, 4.5, 13, 13);
  }
  text(ctx, `尸山 ${w.pile.volume} / ${geo.maxZombies} 格`, gx + gw, 12, 14, ui.muted, 'right', false, true);
  ctx.fillStyle = ui.gaugeTrack;
  ctx.fillRect(gx, gy, gw, gh);
  if (pct > 0) {
    ctx.fillStyle = maxed ? pal.blood.mid : ui.gauge;
    ctx.fillRect(gx, gy, Math.round(gw * pct), gh);
    ctx.fillStyle = pal.blood.mist;
    ctx.fillRect(gx, gy, Math.round(gw * pct), 3);
    ctx.fillStyle = ui.gaugeDim;
    ctx.fillRect(gx, gy + gh - 4, Math.round(gw * pct), 4);
  }
  ctx.fillStyle = 'rgba(10,10,8,0.55)';
  for (let i = 1; i < 20; i++) ctx.fillRect(gx + Math.round((gw * i) / 20), gy, 2, gh);
  ctx.strokeStyle = hasClear ? (Math.floor(t * 6) % 2 === 0 ? pal.flash : ui.gauge) : pal.structure[0];
  ctx.lineWidth = 2;
  ctx.strokeRect(gx - 1, gy - 1, gw + 2, gh + 2);

  // 失守状态
  const inside = w.insideCount;
  const by = 60;
  if (inside > 0) {
    text(ctx, `墙内 ${inside} / ${geo.breachCount} 只`, gx, by, 14, ui.gauge, 'left', true);
    if (inside >= geo.breachCount) {
      text(ctx, `失守倒计时 ${Math.max(0, geo.breachHold - w.breachTimer).toFixed(1)}s`, gx + 118, by, 14, pal.blood.mist, 'left', true, true);
      const bw = 200;
      ctx.fillStyle = ui.gaugeTrack;
      ctx.fillRect(gx + gw - bw, by - 5, bw, 10);
      ctx.fillStyle = ui.gauge;
      ctx.fillRect(gx + gw - bw, by - 5, Math.round(bw * Math.min(1, w.breachTimer / geo.breachHold)), 10);
    } else {
      text(ctx, '安全 · 达 8 只并持续 5 秒失守', gx + 118, by, 14, ui.muted);
    }
  } else {
    text(ctx, `墙内 0 / ${geo.breachCount} 只 · 安全`, gx, by, 14, ui.muted);
  }

  // 右侧统计
  const normalCount = w.weapons.filter((x) => !x.heavy).length;
  const specialCount = w.weapons.filter((x) => x.heavy).length;
  const cols: [string, string, string][] = [
    ['废料', String(w.scrap), pal.brass[2]],
    ['击杀', String(w.kills), ui.text],
    ['清算', String(w.clears), ui.text],
    ['普通武器', `${normalCount}/${SLOT_COUNT}`, ui.accent],
    ['特殊武器', `${specialCount}/${SPECIAL_SLOT_COUNT}`, ui.accent],
  ];
  cols.forEach(([label, val, color], i) => {
    const x = 1290 + i * 122;
    text(ctx, label, x, 18, 12, ui.muted);
    text(ctx, val, x, 47, 21, color, 'left', true, true);
  });
  void w.maxClear;
}

export function drawHud(ctx: CanvasRenderingContext2D, w: World, paused: boolean, t: number): void {
  const ui = pal.ui;
  drawTopBar(ctx, w, t);
  text(ctx, '空格 清算 · 点顶部大杀器按钮或 1/2/3 选大杀器 · 左键开火（全屏瞄准）· 悬停武器看范围 · P 暂停 · R 重开', 24, 94, 14, 'rgba(170,166,152,0.78)');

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
    text(ctx, '墙内僵尸达到 8 只并持续 5 秒', geo.W / 2, y + 152, 20, ui.muted, 'center');
    const rows: [string, string][] = [
      ['存活时间', fmtTime(w.time)],
      ['击杀总数', String(w.kills)],
      ['清算次数', String(w.clears)],
      ['最大单次清算', `${w.maxClear} 格`],
      ['累计废料', String(w.scrap)],
    ];
    rows.forEach(([k, v], i) => {
      text(ctx, k, x + 150, y + 210 + i * 34, 20, ui.muted);
      text(ctx, v, x + pw - 150, y + 210 + i * 34, 20, ui.text, 'right', true, true);
    });
    text(ctx, Math.floor(t * 2) % 2 === 0 ? '按 R 或点击任意处重新开始' : '', geo.W / 2, y + ph - 40, 20, pal.brass[2], 'center', true);
  } else if (paused) {
    ctx.fillStyle = 'rgba(10,11,9,0.62)';
    ctx.fillRect(0, 0, geo.W, geo.H);
    text(ctx, '已暂停', geo.W / 2, geo.H / 2 - 12, 58, ui.text, 'center', true);
    text(ctx, '按 P 继续', geo.W / 2, geo.H / 2 + 42, 22, ui.muted, 'center');
  }
}
