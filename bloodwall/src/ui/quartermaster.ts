import weaponsData from '../../data/weapons.json';
import { pal } from '../render/palette';
import { overclockCost, rerollPrice, shopRefreshPrice, upgradeCost, type Tier } from '../world/progression';
import { getActForWave, waveIntel, WAVE_COUNT, type ActRule } from '../world/waves';
import type { World } from '../world/world';
import type { RunState } from '../app/run';
import { button, pageHeader, panel, rarityFrame, tabBar, text, tierColor, tierName, type Hit, type QmTab, type UiView } from './widgets';
import { renderDeployOverlay } from './deploy';

export function wrapLines(s: string, maxChars: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > maxChars) {
    out.push(rest.slice(0, maxChars));
    rest = rest.slice(maxChars);
  }
  if (rest) out.push(rest);
  return out;
}

const QM_TABS: { id: QmTab; label: string }[] = [
  { id: 'shop', label: '军需商店' },
  { id: 'upgrade', label: '武器升级' },
  { id: 'intel', label: '下波情报' },
];

const ROW_X = 48;
const ROW_W = 1824;
const TOP = 268;

/** 军需商店页：4 个大商品条 + 刷新按钮 */
function drawShop(ctx: CanvasRenderingContext2D, hits: Hit[], view: UiView, run: RunState, w: World, meta: UiView['meta']): void {
  run.shop.forEach((item, i) => {
    const y = TOP + i * 132;
    const can = !item.sold && w.scrap >= item.price;
    ctx.fillStyle = item.sold ? 'rgba(24,25,21,0.5)' : '#191b16';
    ctx.fillRect(ROW_X, y, ROW_W, 122);
    ctx.fillStyle = item.sold ? pal.structure[0] : tierColor(item.tier);
    ctx.fillRect(ROW_X, y, 8, 122);
    rarityFrame(ctx, ROW_X, y, ROW_W, 122, item.tier, { dim: item.sold });
    const slotName = item.slot === 'weapon' ? '武器' : item.slot === 'boost' ? '后备强化' : '改装';
    text(ctx, `${slotName} · ${tierName(item.tier)}`, ROW_X + 44, y + 34, 20, item.sold ? pal.ui.muted : tierColor(item.tier), 'left', true);
    text(ctx, item.name, ROW_X + 44, y + 70, 30, item.sold ? '#6c6a60' : pal.ui.text, 'left', true);
    text(ctx, wrapLines(item.desc, 48)[0] ?? '', ROW_X + 44, y + 102, 22, item.sold ? '#5d5c54' : pal.ui.muted);
    button(ctx, hits, ROW_X + ROW_W - 24 - 340, y + 5, 340, 112, item.sold ? '已售出' : `${item.price} 废料`, 'buyShop', i, {
      disabled: !can,
      primary: can,
      fontSize: 28,
    });
  });
  const refreshCost = shopRefreshPrice(run.picks, meta);
  const canRefresh = w.scrap >= refreshCost;
  button(ctx, hits, 700, 800, 520, 112, `刷新商店 · ${refreshCost} 废料`, 'shopReroll', undefined, {
    disabled: !canRefresh,
    primary: canRefresh,
    fontSize: 28,
  });
}

/** 武器升级页：两列大卡片（最多 10 格） */
function drawUpgrade(ctx: CanvasRenderingContext2D, hits: Hit[], w: World): void {
  const typeIds: string[] = [];
  for (const def of weaponsData.weapons as { id: string; layer: string }[]) {
    if (w.hasWeapon(def.id) && !typeIds.includes(def.id)) typeIds.push(def.id);
  }
  const cardW = 904;
  const cardH = 122;
  typeIds.forEach((id, i) => {
    const x = ROW_X + (i % 2) * (cardW + 16);
    const y = TOP + Math.floor(i / 2) * 130;
    const count = w.weapons.filter((wp) => wp.id === id).length;
    const rep = w.weapons.find((wp) => wp.id === id);
    if (!rep) return;
    panel(ctx, x, y, cardW, cardH);
    text(ctx, `${rep.name}${count > 1 ? ` ×${count}` : ''}`, x + 28, y + 42, 30, pal.ui.text, 'left', true);
    text(ctx, `Lv.${rep.level}${rep.overclock > 0 ? ` · 超频 ${rep.overclock}` : ''}`, x + 28, y + 86, 22, pal.ui.muted);
    const upCost = upgradeCost(w, id);
    const ocCost = upCost === null ? overclockCost(w, id) : null;
    if (upCost !== null) {
      const can = w.scrap >= upCost;
      button(ctx, hits, x + cardW - 320, y + 5, 300, 112, `升级 ${upCost}`, 'upgrade', id, {
        disabled: !can,
        primary: can,
        fontSize: 26,
      });
    } else if (ocCost !== null) {
      const can = w.scrap >= ocCost;
      button(ctx, hits, x + cardW - 320, y + 5, 300, 112, `超频 ${ocCost}`, 'overclock', id, {
        disabled: !can,
        primary: can,
        fontSize: 26,
      });
    } else {
      text(ctx, '已满级', x + cardW - 28, y + 62, 26, pal.weapon[3], 'right', true);
    }
  });
}

/** 下波情报页：整页大卡 */
function drawIntel(ctx: CanvasRenderingContext2D, info: ReturnType<typeof waveIntel>, rule: ActRule, next: number): void {
  panel(ctx, ROW_X, TOP, ROW_W, 656);
  const X = ROW_X + 40;
  let y = TOP + 56;
  text(ctx, `${info.act.name} · 第 ${next} 波「${info.def.label}」`, X, y, 36, pal.ui.text, 'left', true);
  if (info.boss) text(ctx, '首领波', ROW_X + ROW_W - 40, y, 26, pal.ui.gauge, 'right', true);
  y += 54;
  for (const ln of wrapLines(info.def.note, 52)) {
    text(ctx, ln, X, y, 24, pal.ui.muted);
    y += 34;
  }
  y += 14;
  ctx.fillStyle = pal.background[2];
  ctx.fillRect(X, y, ROW_W - 80, 1);
  y += 34;
  text(ctx, `幕规则 · ${rule.name}`, X, y, 28, rule.id === 'none' ? pal.ui.muted : pal.brass[2], 'left', true);
  y += 38;
  if (rule.note) {
    for (const ln of wrapLines(rule.note, 58)) {
      text(ctx, ln, X, y, 22, pal.ui.muted);
      y += 30;
    }
  }
  y += 14;
  ctx.fillStyle = pal.background[2];
  ctx.fillRect(X, y, ROW_W - 80, 1);
  y += 36;
  text(ctx, '敌人构成', X, y, 28, pal.brass[2], 'left', true);
  y += 34;
  const colW = 860;
  info.mix.forEach((m, i) => {
    const cx = X + (i % 2) * colW;
    const cy = y + Math.floor(i / 2) * 32;
    text(ctx, m.name, cx, cy, 22, pal.ui.text);
    text(ctx, `× ${m.count}`, cx + 360, cy, 22, pal.ui.text, 'left', true, true);
  });
}

export function renderQuartermaster(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const { world: w, meta, run } = view;
  if (!run) return hits;
  if (run.deploy || run.arrangeOpen) return renderDeployOverlay(ctx, view, hits);

  const next = run.nextWave;
  const info = waveIntel(next);
  const act = getActForWave(next);

  pageHeader(ctx, 1920, `军需整备 · 第 ${next} / ${WAVE_COUNT} 波`, `废料 ${w.scrap}`);
  tabBar(ctx, hits, 48, 148, 1824, 112, QM_TABS, view.qmTab, 'qmTab');

  if (view.qmTab === 'shop') drawShop(ctx, hits, view, run, w, meta);
  else if (view.qmTab === 'upgrade') drawUpgrade(ctx, hits, w);
  else drawIntel(ctx, info, act.rule, next);

  ctx.fillStyle = pal.background[2];
  ctx.fillRect(48, 928, 1824, 1);
  button(ctx, hits, 48, 946, 420, 112, '部署阵型', 'arrange', undefined, { fontSize: 28 });
  button(ctx, hits, 1112, 940, 760, 120, `迎战 第 ${next} 波`, 'advance', undefined, { primary: true, fontSize: 34 });
  return hits;
}
