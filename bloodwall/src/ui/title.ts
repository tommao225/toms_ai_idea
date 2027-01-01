import economy from '../../data/economy.json';
import { pal } from '../render/palette';
import { WAVE_COUNT } from '../world/waves';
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
  text(ctx, '2D像素肉鸽塔防', 164, 356, 22, pal.ui.muted);

  // 主按钮：开始游戏与局外整备统一尺寸（加宽到 420，给围城契约的 −/+ 与文字留出间距）
  const BTN_X = 164;
  const BTN_W = 420;
  button(ctx, hits, BTN_X, 560, BTN_W, 112, '开始游戏', 'start', undefined, { primary: true, fontSize: 30 });
  button(ctx, hits, BTN_X, 686, BTN_W, 112, '局外整备', 'meta', undefined, { fontSize: 30 });

  // 围城契约（首次通关后解锁，默认 0 级、最高 5 级）：− 左边框与 + 右边框分别对齐主按钮的左右边框
  const unlocked = meta.victories > 0;
  const maxContract = economy.meta.contracts.maxLevel;
  if (unlocked) {
    const side = 88;
    button(ctx, hits, BTN_X, 824, side, side, '−', 'contract-', undefined, { small: true, disabled: meta.contractLevel <= 0, fontSize: 32 });
    text(ctx, `围城契约 Lv.${meta.contractLevel} / ${maxContract}`, BTN_X + BTN_W / 2, 868, 22, pal.brass[2], 'center', true);
    button(ctx, hits, BTN_X + BTN_W - side, 824, side, side, '+', 'contract+', undefined, { small: true, disabled: meta.contractLevel >= maxContract, fontSize: 32 });
  } else {
    text(ctx, '围城契约 · 首次通关解锁', BTN_X, 868, 18, pal.ui.muted);
  }

  // 音效开关：右下角图标按钮（扬声器 / 静音扬声器），M 键同样可切换
  const Sx = 1760;
  const Sy = 920;
  button(ctx, hits, Sx, Sy, 112, 112, '', 'toggleSound', undefined, {});
  drawSoundIcon(ctx, Sx + 56, Sy + 56, view.muted);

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
    ['最高通过波次', `${meta.highestWave} / ${WAVE_COUNT}`],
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

/** 音效图标：开启=扬声器 + 两道声波；静音=扬声器 + 叉号（常见网页静音图标） */
function drawSoundIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, muted: boolean): void {
  const col = muted ? pal.ui.muted : pal.ui.text;
  ctx.fillStyle = col;
  ctx.fillRect(cx - 24, cy - 8, 11, 16);
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy - 8);
  ctx.lineTo(cx + 2, cy - 20);
  ctx.lineTo(cx + 2, cy + 20);
  ctx.lineTo(cx - 13, cy + 8);
  ctx.closePath();
  ctx.fill();
  if (!muted) {
    ctx.strokeStyle = pal.brass[2];
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 15, -Math.PI / 4, Math.PI / 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 27, -Math.PI / 4, Math.PI / 4);
    ctx.stroke();
  } else {
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 11);
    ctx.lineTo(cx + 30, cy + 11);
    ctx.moveTo(cx + 30, cy - 11);
    ctx.lineTo(cx + 12, cy + 11);
    ctx.stroke();
  }
}
