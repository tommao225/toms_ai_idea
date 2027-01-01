import { pal } from '../render/palette';
import { rerollPrice, type Card } from '../world/progression';
import { button, rarityFrame, text, tierColor, type Hit, type UiView } from './widgets';
import { wrapLines } from './quartermaster';

type RewardMode = 'boss' | 'draft';

const CARD_W = 560;
const CARD_H = 520;
const CARD_GAP = 32;
const CARD_Y = 250;

function tagFor(card: Card, mode: RewardMode): string {
  if (card.kind === 'boost') return '后备强化';
  if (mode === 'boss') return card.kind === 'mod' ? '改装' : '补给包';
  return card.kind === 'weapon' ? '武器位' : card.kind === 'mod' ? '改装位' : '补给位';
}

/** 首领奖励页头：血红 + 黄铜双线、56px 大标题与副标，整体比波次奖励更重 */
function bossHeader(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = pal.blood.mid;
  ctx.fillRect(360, 86, 1200, 4);
  ctx.fillStyle = pal.brass[1];
  ctx.fillRect(360, 92, 1200, 2);
  ctx.fillStyle = pal.blood.bright;
  for (const x of [350, 1562]) ctx.fillRect(x, 80, 8, 20);
  text(ctx, '首领战利品', 960, 146, 56, pal.brass[2], 'center', true);
  text(ctx, '击败首领 · 专属战利品', 960, 200, 24, pal.brass[1], 'center');
  ctx.fillStyle = pal.blood.mid;
  ctx.fillRect(360, 226, 1200, 3);
  ctx.fillStyle = pal.brass[1];
  ctx.fillRect(360, 231, 1200, 1);
}

/** 波次奖励页头：44px 标题 + 常规黄铜短线，克制朴素 */
function draftHeader(ctx: CanvasRenderingContext2D): void {
  text(ctx, '波次奖励 · 三选一', 960, 150, 44, pal.brass[2], 'center', true);
  text(ctx, '清空本波 · 常规补给', 960, 200, 22, pal.ui.muted, 'center');
  ctx.fillStyle = pal.brass[1];
  ctx.fillRect(760, 226, 400, 2);
}

function drawCard(ctx: CanvasRenderingContext2D, card: Card, mode: RewardMode, x: number, y: number, selected: boolean): void {
  const boss = mode === 'boss';
  ctx.fillStyle = selected ? (boss ? '#2b1814' : '#1e2119') : boss ? '#21130f' : '#171914';
  ctx.fillRect(x, y, CARD_W, CARD_H);
  ctx.fillStyle = tierColor(card.tier);
  ctx.fillRect(x + 10, y, CARD_W - 20, 8);
  rarityFrame(ctx, x, y, CARD_W, CARD_H, card.tier, { selected });
  if (boss) {
    // 首领奖励：外圈血红粗边 + 四角黄铜角饰，强调专属感
    ctx.strokeStyle = selected ? pal.blood.bright : pal.blood.mid;
    ctx.lineWidth = 5;
    ctx.strokeRect(x - 9, y - 9, CARD_W + 18, CARD_H + 18);
    ctx.fillStyle = pal.brass[2];
    for (const [cx, cy, sx, sy] of [
      [x - 14, y - 14, 1, 1],
      [x + CARD_W + 14, y - 14, -1, 1],
      [x - 14, y + CARD_H + 14, 1, -1],
      [x + CARD_W + 14, y + CARD_H + 14, -1, -1],
    ]) {
      ctx.fillRect(Math.min(cx, cx + sx * 26), Math.min(cy, cy + sy * 6), 26, 6);
      ctx.fillRect(Math.min(cx, cx + sx * 6), Math.min(cy, cy + sy * 26), 6, 26);
    }
  } else if (selected) {
    ctx.strokeStyle = pal.brass[2];
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 5, y - 5, CARD_W + 10, CARD_H + 10);
  }
  if (selected) text(ctx, '已选', x + CARD_W - 28, y + 42, 24, pal.brass[2], 'right', true);
  text(ctx, tagFor(card, mode), x + CARD_W / 2, y + 54, 22, pal.ui.muted, 'center');
  text(ctx, card.name, x + CARD_W / 2, y + 126, 38, pal.ui.text, 'center', true);
  text(ctx, card.tier === 'orange' ? '原型' : card.tier === 'purple' ? '特制' : '制式', x + CARD_W / 2, y + 172, 22, tierColor(card.tier), 'center', true);
  wrapLines(card.desc, 15)
    .slice(0, 4)
    .forEach((ln, k) => {
      text(ctx, ln, x + CARD_W / 2, y + 240 + k * 36, 24, pal.ui.muted, 'center');
    });
}

function renderRewardModal(ctx: CanvasRenderingContext2D, view: UiView, mode: RewardMode): Hit[] {
  const hits: Hit[] = [];
  const run = view.run;
  if (!run) return hits;
  const cards = mode === 'boss' ? run.loot : run.draft;
  const chosen = mode === 'boss' ? run.lootChosen : run.draftChosen;
  if (!cards || cards.length === 0) return hits;

  ctx.fillStyle = mode === 'boss' ? 'rgba(14,7,5,0.92)' : 'rgba(8,9,7,0.88)';
  ctx.fillRect(0, 0, 1920, 1080);
  if (mode === 'boss') bossHeader(ctx);
  else draftHeader(ctx);

  cards.forEach((card, i) => {
    const x = 88 + i * (CARD_W + CARD_GAP);
    hits.push({ x, y: CARD_Y - 14, w: CARD_W, h: CARD_H + 28, act: mode === 'boss' ? 'loot' : 'pick', arg: i });
    drawCard(ctx, card, mode, x, CARD_Y, chosen === i);
  });

  const selCard = chosen !== null ? cards[chosen] : undefined;
  const ready =
    mode === 'boss'
      ? chosen !== null
      : !!selCard && (selCard.kind !== 'weapon' || run.draftSlot !== null);

  if (mode === 'boss') {
    button(ctx, hits, 720, 828, 480, 120, '确认选择', 'lootConfirm', undefined, {
      primary: true,
      disabled: !ready,
      fontSize: 32,
    });
    text(ctx, '1/2/3 选择 · 可更换 · Enter 确认', 960, 1004, 20, pal.ui.muted, 'center');
  } else {
    const rerollCost = rerollPrice(run.picks, view.meta);
    const canReroll = view.world.scrap >= rerollCost;
    button(ctx, hits, 490, 832, 420, 112, rerollCost === 0 ? '重抽 · 免费' : `重抽 · ${rerollCost} 废料`, 'reroll', undefined, {
      disabled: !canReroll,
      fontSize: 28,
    });
    button(ctx, hits, 950, 828, 480, 120, '确认选择', 'draftConfirm', undefined, {
      primary: true,
      disabled: !ready,
      fontSize: 32,
    });
    text(ctx, '1/2/3 选择 · 可重抽 · Enter 确认', 960, 1004, 20, pal.ui.muted, 'center');
  }
  return hits;
}

/** 首领战利品弹窗（风格更重，强调首领专属） */
export function renderLoot(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  return renderRewardModal(ctx, view, 'boss');
}

/** 波次奖励弹窗（常规三选一，支持重抽） */
export function renderDraftModal(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  return renderRewardModal(ctx, view, 'draft');
}
