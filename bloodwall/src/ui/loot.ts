import { pal } from '../render/palette';
import { button, rarityFrame, text, tierColor, type Hit, type UiView } from './widgets';
import { wrapLines } from './quartermaster';

/** 首领战利品三选一：卡片用稀有度边框区分（紫双线角标 / 橙双层花饰框）；选中带亮框，确认前可随意更换 */
export function renderLoot(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const run = view.run;
  if (!run || !run.loot) return hits;
  ctx.fillStyle = 'rgba(8,9,7,0.86)';
  ctx.fillRect(0, 0, 1920, 1080);
  text(ctx, '首领战利品', 960, 170, 46, pal.brass[2], 'center', true);
  const cw = 420;
  const gap = 30;
  const x0 = (1920 - (cw * 3 + gap * 2)) / 2;
  const selected = run.lootChosen;
  run.loot.forEach((card, i) => {
    const x = x0 + i * (cw + gap);
    const y = 280;
    const h = 420;
    const isSel = selected === i;
    hits.push({ x, y, w: cw, h, act: 'loot', arg: i });
    ctx.fillStyle = isSel ? '#1e2119' : '#171914';
    ctx.fillRect(x, y, cw, h);
    ctx.fillStyle = tierColor(card.tier);
    ctx.fillRect(x + 10, y, cw - 20, 6);
    rarityFrame(ctx, x, y, cw, h, card.tier, { selected: isSel });
    if (isSel) {
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 4;
      ctx.strokeRect(x - 5, y - 5, cw + 10, h + 10);
      text(ctx, '已选', x + cw - 28, y + 30, 16, pal.brass[2], 'right', true);
    }
    const tag = card.kind === 'mod' ? '改装' : card.kind === 'system' ? '毁灭协议' : '补给包';
    text(ctx, tag, x + cw / 2, y + 52, 15, pal.ui.muted, 'center');
    text(ctx, card.name, x + cw / 2, y + 116, 32, pal.ui.text, 'center', true);
    text(ctx, card.tier === 'orange' ? '原型' : card.tier === 'purple' ? '特制' : '制式', x + cw / 2, y + 158, 16, tierColor(card.tier), 'center', true);
    wrapLines(card.desc, 16)
      .slice(0, 5)
      .forEach((ln, k) => {
        text(ctx, ln, x + cw / 2, y + 224 + k * 32, 20, pal.ui.muted, 'center');
      });
  });
  button(ctx, hits, 760, 780, 400, 62, '确认选择', 'lootConfirm', undefined, {
    primary: true,
    disabled: selected === null,
  });
  text(ctx, '1/2/3 选择 · 可更换 · Enter 确认', 960, 884, 15, pal.ui.muted, 'center');
  return hits;
}
