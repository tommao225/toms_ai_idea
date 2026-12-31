import weaponsData from '../../data/weapons.json';
import { pal } from '../render/palette';
import { parseSlotKey, specialSlots } from '../world/config';
import { overclockCost, rerollPrice, shopRefreshPrice, upgradeCost, type Tier } from '../world/progression';
import { getActForWave, waveIntel, WAVE_COUNT } from '../world/waves';
import { button, pageBackdrop, panel, rarityFrame, text, tierColor, tierName, type Hit, type UiView } from './widgets';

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

export function renderQuartermaster(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const { world: w, meta, run } = view;
  if (!run) return hits;
  if (run.deploy || run.arrangeOpen) return renderDeployOverlay(ctx, view, hits);

  const next = run.nextWave;
  const info = waveIntel(next);
  const act = getActForWave(next);
  const rule = act.rule;

  pageBackdrop(ctx, 1920, 1080, `军需整备 · 第 ${next} / ${WAVE_COUNT} 波`, `废料 ${w.scrap}`);

  // 三栏比例：免费三选一 40% / 商店 35% / 下波情报 25%（各栏统一 106–1036 高）
  const PAD = 40;
  const GAP = 20;
  const TOP = 106;
  const PH = 930;
  const contentW = 1920 - PAD * 2 - GAP * 2;
  const LW = Math.round(contentW * 0.4);
  const MW = Math.round(contentW * 0.35);
  const RW = contentW - LW - MW;
  const LX = PAD;
  const MX = LX + LW + GAP;
  const RX = MX + MW + GAP;

  // ── 左（40%）：免费三选一
  panel(ctx, LX, TOP, LW, PH);
  text(ctx, '选择 1 项', LX + 20, 140, 22, pal.brass[2], 'left', true);
  text(ctx, '可随时更换 · 迎战确认', LX + LW - 20, 140, 14, pal.ui.muted, 'right');
  const CARD_X = LX + 20;
  const CARD_W = LW - 40;
  const CARD_H = 210;
  const CARD_GAP = 16;
  const CARD_Y0 = 176;
  run.draft.forEach((card, i) => {
    const cy = CARD_Y0 + i * (CARD_H + CARD_GAP);
    const chosen = run.draftChosen === i;
    const rect = { x: CARD_X, y: cy, w: CARD_W, h: CARD_H, act: 'pick', arg: i };
    hits.push(rect);
    ctx.fillStyle = chosen ? '#1e2119' : '#191b16';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = tierColor(card.tier);
    ctx.fillRect(rect.x, rect.y, 8, rect.h);
    rarityFrame(ctx, rect.x, rect.y, rect.w, rect.h, card.tier, { selected: chosen });
    if (chosen) {
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 3;
      ctx.strokeRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8);
    }
    const tag = card.kind === 'weapon' ? '武器位' : card.kind === 'mod' ? '改装位' : '补给位';
    text(ctx, `${tag} · ${tierName(card.tier)}`, CARD_X + 28, cy + 34, 15, tierColor(card.tier), 'left', true);
    text(ctx, card.name, CARD_X + 28, cy + 82, 28, pal.ui.text, 'left', true);
    wrapLines(card.desc, 34)
      .slice(0, 2)
      .forEach((ln, k) => {
        text(ctx, ln, CARD_X + 28, cy + 128 + k * 26, 16, pal.ui.muted);
      });
    if (chosen) {
      const label = card.kind === 'weapon' ? (run.draftSlot ? `已选 · ${slotCaption(run.draftSlot)}` : '已选 · 选位中') : '已选';
      text(ctx, label, CARD_X + CARD_W - 24, cy + 34, 16, pal.brass[2], 'right', true);
    }
  });

  const rerollCost = rerollPrice(run.picks, meta);
  const canReroll = w.scrap >= rerollCost;
  button(
    ctx,
    hits,
    CARD_X,
    884,
    CARD_W,
    52,
    rerollCost === 0 ? '重抽 · 免费' : `重抽 · ${rerollCost} 废料`,
    'reroll',
    undefined,
    { small: true, disabled: !canReroll },
  );
  const chosenCard = run.draftChosen !== null ? run.draft[run.draftChosen] : undefined;
  const canGo = !!chosenCard && (chosenCard.kind !== 'weapon' || run.draftSlot !== null);

  // ── 中（35%）：军需商店（4 格 + 刷新） + 武器升级 / 超频
  panel(ctx, MX, TOP, MW, 486);
  text(ctx, '军需商店', MX + 20, 138, 22, pal.brass[2], 'left', true);
  if (meta.perks.includes('shop_discount_10')) text(ctx, '九折', MX + MW - 20, 138, 14, pal.ui.muted, 'right');
  run.shop.forEach((item, i) => {
    const sy = 156 + i * 88;
    const can = !item.sold && w.scrap >= item.price;
    ctx.fillStyle = item.sold ? 'rgba(24,25,21,0.5)' : '#191b16';
    ctx.fillRect(MX + 16, sy, MW - 32, 80);
    ctx.fillStyle = item.sold ? pal.structure[0] : tierColor(item.tier);
    ctx.fillRect(MX + 16, sy, 5, 80);
    rarityFrame(ctx, MX + 16, sy, MW - 32, 80, item.tier, { dim: item.sold });
    const slotName = item.slot === 'weapon' ? '武器' : '改装';
    const descFirst = wrapLines(item.desc, 30)[0] ?? '';
    text(ctx, `${slotName} · ${tierName(item.tier)}`, MX + 32, sy + 15, 13, item.sold ? pal.ui.muted : tierColor(item.tier), 'left', true);
    text(ctx, item.name, MX + 32, sy + 37, 18, item.sold ? '#6c6a60' : pal.ui.text, 'left', true);
    text(ctx, descFirst, MX + 32, sy + 60, 13, item.sold ? '#5d5c54' : pal.ui.muted);
    button(ctx, hits, MX + MW - 158, sy + 20, 126, 40, item.sold ? '已售出' : `${item.price} 废料`, 'buyShop', i, {
      small: true,
      disabled: !can,
      primary: can,
    });
  });
  const refreshCost = shopRefreshPrice(run.picks, meta);
  const canRefresh = w.scrap >= refreshCost;
  button(
    ctx,
    hits,
    MX + 16,
    522,
    MW - 32,
    48,
    `刷新商店 · ${refreshCost} 废料`,
    'shopReroll',
    undefined,
    { small: true, disabled: !canRefresh, primary: canRefresh },
  );

  panel(ctx, MX, 604, MW, 432);
  text(ctx, '武器升级', MX + 20, 634, 20, pal.brass[2], 'left', true);
  text(ctx, '满级可超频', MX + MW - 20, 634, 13, pal.ui.muted, 'right');
  const typeIds: string[] = [];
  for (const def of weaponsData.weapons as { id: string; layer: string }[]) {
    if (w.hasWeapon(def.id) && !typeIds.includes(def.id)) typeIds.push(def.id);
  }
  const rowH = 41;
  const upBtnH = 30;
  typeIds.forEach((id, i) => {
    const copies = w.weapons.filter((x) => x.id === id);
    const rep = copies[0];
    const cy = 652 + i * rowH + rowH / 2;
    const count = copies.length;
    const lvText = `${rep.name}${count > 1 ? ` ×${count}` : ''}  Lv.${rep.level}${rep.overclock > 0 ? ` 超频${rep.overclock}` : ''}`;
    text(ctx, lvText, MX + 24, cy, 16, pal.ui.text, 'left', true);
    const upCost = upgradeCost(w, id);
    const ocCost = upCost === null ? overclockCost(w, id) : null;
    if (upCost !== null) {
      const can = w.scrap >= upCost;
      button(ctx, hits, MX + MW - 160, cy - upBtnH / 2, 132, upBtnH, `升级 ${upCost}`, 'upgrade', id, {
        small: true,
        disabled: !can,
        primary: can,
      });
    } else if (ocCost !== null) {
      const can = w.scrap >= ocCost;
      button(ctx, hits, MX + MW - 160, cy - upBtnH / 2, 132, upBtnH, `超频 ${ocCost}`, 'overclock', id, {
        small: true,
        disabled: !can,
        primary: can,
      });
    } else {
      text(ctx, '已满级', MX + MW - 24, cy, 15, pal.weapon[3], 'right', true);
    }
    ctx.fillStyle = pal.background[2];
    ctx.fillRect(MX + 20, 652 + (i + 1) * rowH - 1, MW - 40, 1);
  });

  // ── 右（25%）：下波情报；底部依次为「部署阵型」与其下方的「迎战 第 N 波」
  panel(ctx, RX, TOP, RW, PH);
  text(ctx, '下波情报', RX + 20, 140, 22, pal.brass[2], 'left', true);
  text(ctx, `${info.act.name} · 第 ${next} 波「${info.def.label}」`, RX + 20, 182, 20, pal.ui.text, 'left', true);
  let y = 216;
  for (const ln of wrapLines(info.def.note, 25)) {
    text(ctx, ln, RX + 20, y, 15, pal.ui.muted);
    y += 24;
  }
  y += 8;
  ctx.fillStyle = pal.background[2];
  ctx.fillRect(RX + 20, y, RW - 40, 1);
  y += 24;
  text(ctx, `幕规则 · ${rule.name}`, RX + 20, y, 17, rule.id === 'none' ? pal.ui.muted : pal.brass[2], 'left', true);
  if (info.boss) {
    text(ctx, '首领波', RX + RW - 20, y, 15, pal.ui.gauge, 'right', true);
  }
  y += 26;
  ctx.fillStyle = pal.background[2];
  ctx.fillRect(RX + 20, y, RW - 40, 1);
  y += 26;
  text(ctx, '敌人构成', RX + 20, y, 17, pal.brass[2], 'left', true);
  y += 28;
  for (const m of info.mix) {
    text(ctx, m.name, RX + 28, y, 16, pal.ui.text);
    text(ctx, `× ${m.count}`, RX + RW - 28, y, 16, pal.ui.text, 'right', true, true);
    y += 26;
  }

  ctx.fillStyle = pal.background[2];
  ctx.fillRect(RX + 20, 868, RW - 40, 1);
  button(ctx, hits, RX + 20, 886, RW - 40, 52, '部署阵型', 'arrange', undefined, { small: true });
  button(ctx, hits, RX + 20, 952, RW - 40, 64, `迎战 第 ${next} 波`, 'advance', undefined, {
    primary: canGo,
    disabled: !canGo,
  });
  return hits;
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
