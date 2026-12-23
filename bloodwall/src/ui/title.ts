import economy from '../../data/economy.json';
import { pal } from '../render/palette';
import { button, text, type Hit, type UiView } from './widgets';

export const titleHits: Hit[] = [];

export function renderTitle(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const { meta } = view;
  const W = 1920;
  const H = 1080;

  ctx.fillStyle = pal.background[0];
  ctx.fillRect(0, 0, W, H);
  // 背景：远墙与尸山剪影（纯色块，不用图片）
  ctx.fillStyle = pal.background[1];
  ctx.fillRect(0, 720, W, 360);
  ctx.fillStyle = pal.background[2];
  ctx.fillRect(0, 860, W, 220);
  ctx.fillStyle = pal.structure[0];
  ctx.fillRect(120, 300, 150, 600);
  ctx.fillStyle = pal.structure[1];
  for (let i = 0; i < 5; i++) ctx.fillRect(128, 330 + i * 112, 134, 78);
  ctx.fillStyle = pal.blood.dark;
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(280 + i * 34, 900 - Math.min(240, i * 15), 34, 240);
  }
  ctx.fillStyle = 'rgba(8,9,7,0.55)';
  ctx.fillRect(0, 0, W, H);

  // 标题
  ctx.fillStyle = pal.blood.mid;
  ctx.fillRect(120, 150, 10, 200);
  text(ctx, '血墙', 156, 210, 132, pal.ui.text, 'left', true);
  text(ctx, 'BLOODWALL', 164, 310, 26, pal.brass[2], 'left', true);
  text(ctx, '2D 侧视剖面 · 像素肉鸽塔防', 164, 356, 22, pal.ui.muted);
  text(ctx, '僵尸在墙脚堆成尸山，翻进墙内 8 只即失守。守住 12 波。', 164, 428, 18, pal.ui.muted);

  // 主按钮
  button(ctx, hits, 164, 590, 380, 70, '开始游戏', 'start', undefined, { primary: true });
  button(ctx, hits, 164, 678, 380, 58, '局外整备', 'meta');

  // 携带封存毁灭（仅在拥有时出现）
  if (meta.sealedClear > 0) {
    const on = view.carrySealed;
    button(ctx, hits, 164, 756, 380, 52, on ? '携带封存毁灭（开局 +1 次）' : '不携带封存毁灭', 'carry', undefined, {
      selected: on,
      tier: 'orange',
      small: true,
    });
  }

  // 围城契约（首次通关后解锁，默认 0 级、最高 5 级）
  const unlocked = meta.victories > 0;
  const maxContract = economy.meta.contracts.maxLevel;
  if (unlocked) {
    button(ctx, hits, 164, 824, 48, 44, '−', 'contract-', undefined, { small: true, disabled: meta.contractLevel <= 0 });
    text(ctx, `围城契约 Lv.${meta.contractLevel} / ${maxContract}`, 372, 846, 20, pal.brass[2], 'center', true);
    button(ctx, hits, 532, 824, 48, 44, '+', 'contract+', undefined, { small: true, disabled: meta.contractLevel >= maxContract });
  } else {
    text(ctx, '围城契约 · 首次通关解锁', 164, 846, 16, pal.ui.muted);
  }

  // 右侧存档摘要
  ctx.fillStyle = 'rgba(18,19,16,0.9)';
  ctx.fillRect(1180, 150, 620, 440);
  ctx.strokeStyle = pal.structure[1];
  ctx.lineWidth = 2;
  ctx.strokeRect(1181, 151, 618, 438);
  text(ctx, '作战档案', 1212, 192, 26, pal.ui.text, 'left', true);
  const rows: [string, string][] = [
    ['血晶', String(meta.crystals)],
    ['通关次数', String(meta.victories)],
    ['最高通过波次', `${meta.highestWave} / 12`],
    ['最长单次毁灭', `${meta.bestClear} 格`],
    ['围城契约等级', unlocked ? String(meta.contractLevel) : '未解锁'],
    ['已解锁重器蓝图', `${meta.blueprints.length} / ${economy.meta.weaponBlueprints.length}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 256 + i * 52;
    text(ctx, k, 1212, y, 20, pal.ui.muted);
    text(ctx, v, 1768, y, 22, pal.ui.text, 'right', true, true);
    ctx.fillStyle = pal.background[2];
    ctx.fillRect(1212, y + 24, 556, 1);
  });
  return hits;
}
