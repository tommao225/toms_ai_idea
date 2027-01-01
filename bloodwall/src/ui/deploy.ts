import weaponsData from '../../data/weapons.json';
import { pal } from '../render/palette';
import { parseSlotKey, specialSlots } from '../world/config';
import { button, panel, rarityFrame, text, tierColor, type Hit, type UiView } from './widgets';
import type { Tier } from '../world/progression';

const weaponLayerMap: Record<string, string> = Object.fromEntries(
  (weaponsData.weapons as { id: string; layer: string }[]).map((x) => [x.id, x.layer]),
);
const weaponTierMap: Record<string, Tier> = Object.fromEntries(
  (weaponsData.weapons as { id: string; tier: string }[]).map((x) => [x.id, x.tier as Tier]),
);
function weaponLayer(id: string): string {
  return weaponLayerMap[id] ?? 'sustain';
}
function wpTier(id: string): Tier {
  return weaponTierMap[id] ?? 'blue';
}

/** 槽位短名：屋顶重器位 s0–s2 / 墙内楼层武器位 n0–n11 */
function slotCaption(key: string): string {
  const p = parseSlotKey(key);
  if (!p) return key;
  if (p.kind === 's') return `重器位 ${p.index + 1}`;
  const row = Math.floor(p.index / 3);
  const col = p.index % 3;
  return `${4 - row} 楼 ${['左', '中', '右'][col]}`;
}

/** 阵型/部署面板：屋顶 3 个重器位 + 墙内 4 层 × 3 个武器位；空格可部署/移动，同类武器可交换 */
export function renderDeployOverlay(ctx: CanvasRenderingContext2D, view: UiView, hits: Hit[] = []): Hit[] {
  const run = view.run;
  const w = view.world;
  if (!run) return hits;
  const deploy = run.deploy;
  const d = deploy?.card ?? null;
  ctx.fillStyle = 'rgba(8,9,7,0.74)';
  ctx.fillRect(0, 0, 1920, 1080);
  const PX = 370;
  const PY = 140;
  const PW = 1180;
  const PH = 800;
  panel(ctx, PX, PY, PW, PH, pal.brass[2]);

  const title = d ? `部署 · ${d.name}` : '阵型部署';
  text(ctx, title, PX + 28, PY + 42, 30, d ? tierColor(d.tier) : pal.brass[2], 'left', true);
  const hint = d
    ? '点击高亮空位部署'
    : run.arrangeSel
      ? '点击高亮空位移动，或点另一把武器交换'
      : '先点一把武器，再点空位或另一把武器';
  text(ctx, hint, PX + PW - 28, PY + 42, 16, pal.ui.muted, 'right');

  const BX = PX + 76;
  const BW = 330;
  const GAP = 24;
  const BH = 88;
  const roofY = PY + 106;
  const wallY0 = PY + 240;
  const ROW_GAP = 108;

  const boxAt = (col: number, rowY: number) => ({ x: BX + col * (BW + GAP), y: rowY, w: BW, h: BH });

  const drawSlot = (key: string, box: { x: number; y: number; w: number; h: number }) => {
    const p = parseSlotKey(key);
    if (!p) return;
    const wp = w.weaponAtSlotKey(key);
    const slotEmpty = !wp;
    const wantKind = d ? (d.kind === 'weapon' && weaponLayer(d.id) === 'heavy' ? 's' : 'n') : null;
    const selectedWp = !d && run.arrangeSel ? (w.weaponByUid(run.arrangeSel) ?? w.weaponById(run.arrangeSel)) : undefined;
    const selHeavy = selectedWp ? selectedWp.heavy : null;
    const isSelected = !!wp && !!run.arrangeSel && wp.uid === run.arrangeSel;
    const kindOk = deploy ? p.kind === wantKind : selHeavy === null ? true : (p.kind === 's') === selHeavy;
    const reserved = slotEmpty && run.draftSlot === key && !(deploy && deploy.source === 'draft');
    const isTarget = deploy ? slotEmpty && p.kind === wantKind && !reserved : !!selectedWp && !isSelected && kindOk && !reserved;
    const clickable = deploy ? slotEmpty && p.kind === wantKind && !reserved : !reserved;

    const sc = box.x + box.w / 2;
    if (wp) {
      const tier = wpTier(wp.id);
      ctx.fillStyle = isSelected ? '#3a3d2c' : '#191b16';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = tierColor(tier);
      ctx.fillRect(box.x, box.y, 6, box.h);
      rarityFrame(ctx, box.x, box.y, box.w, box.h, tier, { selected: isSelected });
      text(ctx, wp.name, sc, box.y + box.h / 2, 21, pal.ui.text, 'center', true);
      if (isTarget) {
        ctx.strokeStyle = pal.brass[2];
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
        ctx.setLineDash([]);
        text(ctx, '交换', box.x + box.w - 10, box.y + 14, 12, pal.brass[2], 'right', true);
      }
    } else {
      ctx.fillStyle = isTarget ? 'rgba(196,148,70,0.10)' : '#15170f';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.save();
      ctx.strokeStyle = isTarget ? pal.brass[2] : pal.structure[1];
      ctx.lineWidth = isTarget ? 3 : 2;
      if (isTarget) ctx.setLineDash([10, 6]);
      ctx.strokeRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);
      ctx.restore();
      text(
        ctx,
        reserved ? '已预留' : isTarget ? (deploy ? '部署' : '放入') : '空位',
        sc,
        box.y + box.h / 2,
        isTarget ? 19 : 15,
        isTarget ? pal.brass[2] : reserved ? pal.weapon[2] : '#54544a',
        'center',
        !!isTarget,
      );
      if (deploy && !isTarget) {
        // 不匹配的空位压暗
        ctx.fillStyle = 'rgba(10,11,9,0.45)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
    }
    if (clickable) hits.push({ x: box.x, y: box.y, w: box.w, h: box.h, act: 'slot', arg: key });
  };

  // 屋顶重器位（3）
  text(ctx, '屋顶', PX + 20, roofY + BH / 2, 15, pal.brass[2], 'left', true);
  for (let c = 0; c < specialSlots.length && c < 3; c++) {
    drawSlot(`s${c}`, boxAt(c, roofY));
  }
  // 墙内四层：上排为四楼(n0–n2)，下排为一楼(n9–n11)
  const floorNames = ['四楼', '三楼', '二楼', '一楼'];
  for (let row = 0; row < 4; row++) {
    const y = wallY0 + row * ROW_GAP;
    text(ctx, floorNames[row], PX + 20, y + BH / 2, 15, pal.brass[2], 'left', true);
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      drawSlot(`n${idx}`, boxAt(col, y));
    }
  }

  // 底部按钮
  const by = PY + PH - 68;
  if (deploy) {
    button(ctx, hits, PX + PW / 2 - 110, by, 220, 48, '取消', 'deployCancel', undefined, { small: true });
  } else {
    button(ctx, hits, PX + PW / 2 - 110, by, 220, 48, '完成', 'arrangeClose', undefined, { primary: true });
  }
  return hits;
}
