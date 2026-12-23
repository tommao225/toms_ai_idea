import { pal } from '../render/palette';
import type { Tier } from '../world/progression';

export interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  act: string;
  arg?: unknown;
}

export interface UiView {
  meta: import('../world/meta').MetaSave;
  world: import('../world/world').World;
  run: import('../app/run').RunState | null;
  carrySealed: boolean;
  settle: import('../world/meta').SettlementResult | null;
  result: { victory: boolean; clearedWave: number; carriedSealed: boolean } | null;
  screen: string;
}

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = 'Consolas, "Courier New", monospace';

export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  bold = false,
  mono = false,
): void {
  ctx.font = `${bold ? '700' : '400'} ${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, Math.round(x), Math.round(y));
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, border?: string): void {
  ctx.fillStyle = 'rgba(18,19,16,0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = border ?? pal.structure[1];
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

export function tierColor(t: Tier): string {
  const r = pal.rarity as Record<string, string[]>;
  return (r[t] ?? r.blue)[1];
}

export function tierColorDim(t: Tier): string {
  const r = pal.rarity as Record<string, string[]>;
  return (r[t] ?? r.blue)[0];
}

export function tierName(t: Tier): string {
  return t === 'orange' ? '原型' : t === 'purple' ? '特制' : '制式';
}

/**
 * 稀有度边框：三档各有不同的边框语言（不只靠颜色区分）——
 * 制式（蓝）：单线细框；
 * 特制（紫）：粗外框 + 内细线 + 四角亮色 L 形角标；
 * 原型（橙）：粗外框 + 内细线 + 四角双线 L 角标 + 菱形角钉 + 上下边饰钉。
 * selected 再套一圈黄铜外亮框；dim 压成灰框。
 */
export function rarityFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tier: Tier,
  opts: { selected?: boolean; dim?: boolean } = {},
): void {
  const dim = !!opts.dim;
  const palT = pal.rarity as Record<string, string[]>;
  const c = dim ? pal.structure[0] : tierColor(tier);
  const cLo = dim ? pal.structure[0] : tierColorDim(tier);
  const cHi = dim ? pal.structure[1] : (palT[tier] ?? palT.blue)[1];
  ctx.save();
  if (dim || tier === 'blue') {
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (!dim && tier === 'blue') {
      // 制式：四角小方点，区别于无装饰的灰框
      ctx.fillStyle = cHi;
      for (const [cx, cy] of [[x + 3, y + 3], [x + w - 5, y + 3], [x + 3, y + h - 5], [x + w - 5, y + h - 5]]) {
        ctx.fillRect(cx, cy, 3, 3);
      }
    }
  } else if (tier === 'purple') {
    ctx.strokeStyle = c;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = cLo;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 6.5, y + 6.5, w - 13, h - 13);
    const arm = 16;
    const d = 9;
    ctx.strokeStyle = cHi;
    ctx.lineWidth = 3;
    for (const [cx, cy, sx, sy] of [[x + d, y + d, 1, 1], [x + w - d, y + d, -1, 1], [x + d, y + h - d, 1, -1], [x + w - d, y + h - d, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();
    }
  } else {
    // 原型：最华丽的双层框 + 角部双 L + 菱形钉 + 上下饰钉
    ctx.strokeStyle = c;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.strokeStyle = cHi;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
    ctx.strokeStyle = cLo;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 9.5, y + 9.5, w - 19, h - 19);
    const arm = 22;
    const d = 12;
    ctx.strokeStyle = cHi;
    ctx.lineWidth = 3;
    for (const [cx, cy, sx, sy] of [[x + d, y + d, 1, 1], [x + w - d, y + d, -1, 1], [x + d, y + h - d, 1, -1], [x + w - d, y + h - d, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();
      // 角部菱形钉
      ctx.fillStyle = cHi;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy - 5);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
    }
    // 上下边饰钉
    ctx.fillStyle = cLo;
    for (let px = x + 48; px <= x + w - 48; px += 28) {
      ctx.fillRect(px - 2, y + 5, 4, 4);
      ctx.fillRect(px - 2, y + h - 9, 4, 4);
    }
  }
  if (opts.selected) {
    ctx.strokeStyle = pal.brass[2];
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }
  ctx.restore();
}

export interface BtnOpts {
  primary?: boolean;
  disabled?: boolean;
  selected?: boolean;
  small?: boolean;
  sub?: string;
  tier?: Tier;
}

/** 画一个按钮并把命中区推进 hits；返回命中区 */
export function button(
  ctx: CanvasRenderingContext2D,
  hits: Hit[],
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  act: string,
  arg?: unknown,
  opts: BtnOpts = {},
): Hit {
  const disabled = !!opts.disabled;
  const hit: Hit = { x, y, w, h, act, arg };
  if (!disabled) hits.push(hit);
  const border = opts.tier ? tierColor(opts.tier) : opts.primary ? pal.brass[2] : pal.structure[2];
  let bg = '#22241f';
  if (disabled) bg = '#1a1b17';
  else if (opts.primary) bg = pal.weapon[0];
  else if (opts.selected) bg = pal.weapon[1];
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  if (opts.tier && !disabled) {
    ctx.fillStyle = tierColorDim(opts.tier);
    ctx.fillRect(x, y, w, 4);
  }
  ctx.strokeStyle = disabled ? pal.structure[0] : border;
  ctx.lineWidth = opts.selected || opts.primary ? 3 : 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  const size = opts.small ? 14 : 17;
  const col = disabled ? '#6b6a60' : opts.primary ? '#fff1e0' : pal.ui.text;
  if (opts.sub) {
    text(ctx, label, x + w / 2, y + h / 2 - 8, size, col, 'center', !disabled);
    text(ctx, opts.sub, x + w / 2, y + h / 2 + 12, 12, disabled ? '#5d5c54' : pal.ui.muted, 'center');
  } else {
    text(ctx, label, x + w / 2, y + h / 2 + 1, size, col, 'center', !disabled);
  }
  return hit;
}

export function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, color: string, track = pal.ui.gaugeTrack): void {
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, pct))), h);
  ctx.strokeStyle = pal.structure[0];
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** 页面通用底板 */
export function pageBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, subtitle?: string): void {
  ctx.fillStyle = pal.background[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(18,19,16,0.92)';
  ctx.fillRect(0, 0, w, 86);
  ctx.fillStyle = pal.brass[1];
  ctx.fillRect(0, 86, w, 2);
  text(ctx, title, 48, 44, 34, pal.ui.text, 'left', true);
  if (subtitle) text(ctx, subtitle, w - 48, 44, 16, pal.ui.muted, 'right');
}
