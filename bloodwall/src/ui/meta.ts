import economy from '../../data/economy.json';
import { pal } from '../render/palette';
import { metaPrice, type MetaSave, type Purchase } from '../world/meta';
import { button, pageHeader, panel, tabBar, text, type Hit, type MetaTab, type UiView } from './widgets';

const shortEffect = (s: string): string => s.split('（')[0];

const TABS: { id: MetaTab; label: string }[] = [
  { id: 'blueprint', label: '重器蓝图' },
  { id: 'perk', label: '暗牌' },
  { id: 'buff', label: '守城根基' },
];

const CARD_X = 48;
const CARD_W = 1824;
const CARD_TOP = 272;

/** 大卡片：名称 + 说明 + 右侧购买/已解锁区 */
function buyRow(
  ctx: CanvasRenderingContext2D,
  hits: Hit[],
  m: MetaSave,
  p: Purchase,
  name: string,
  desc: string,
  owned: boolean,
  y: number,
  h: number,
): void {
  panel(ctx, CARD_X, y, CARD_W, h);
  text(ctx, name, CARD_X + 40, y + 66, 36, pal.ui.text, 'left', true);
  text(ctx, desc, CARD_X + 40, y + 122, 24, pal.ui.muted);
  if (owned) {
    text(ctx, '已解锁', CARD_X + CARD_W - 48, y + h / 2, 30, pal.weapon[3], 'right', true);
    return;
  }
  const cost = metaPrice(m, p);
  if (cost === null) {
    text(ctx, '—', CARD_X + CARD_W - 48, y + h / 2, 30, pal.ui.muted, 'right');
    return;
  }
  const can = m.crystals >= cost;
  button(ctx, hits, CARD_X + CARD_W - 48 - 360, y + (h - 112) / 2, 360, 112, `${cost} 血晶`, 'buy', p, {
    disabled: !can,
    primary: can,
    fontSize: 30,
  });
}

export function renderMetaScreen(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const m = view.meta;
  pageHeader(ctx, 1920, '局外整备', undefined, true);
  text(ctx, `血晶 ${m.crystals}`, 1548, 66, 28, pal.brass[2], 'right', true);
  button(ctx, hits, 1592, 10, 280, 112, '返回主页', 'title', undefined, { primary: true, fontSize: 28 });

  tabBar(ctx, hits, 48, 148, 1824, 112, TABS, view.metaTab, 'metaTab');

  const tab = view.metaTab;
  if (tab === 'blueprint') {
    economy.meta.weaponBlueprints.forEach((b, i) => {
      const owned = m.blueprints.includes(b.id);
      buyRow(ctx, hits, m, { kind: 'blueprint', id: b.id }, b.name, '绝境武器 · 第 3 波后进入武器池', owned, CARD_TOP + i * 248, 224);
    });
  } else if (tab === 'perk') {
    economy.meta.perks.forEach((pk, i) => {
      const owned = m.perks.includes(pk.id);
      buyRow(ctx, hits, m, { kind: 'perk', id: pk.id }, pk.name, shortEffect(pk.effect), owned, CARD_TOP + i * 248, 224);
    });
  } else {
    economy.meta.buffs.forEach((b, i) => {
      const lv = m.buffs[b.id] ?? 0;
      const y = CARD_TOP + i * 264;
      panel(ctx, CARD_X, y, CARD_W, 248);
      text(ctx, b.name, CARD_X + 40, y + 50, 36, pal.ui.text, 'left', true);
      text(ctx, `Lv.${lv} / 3 · ${shortEffect(b.effect)}`, CARD_X + 40, y + 94, 24, pal.ui.muted);
      const bw = 570;
      const gap = 16;
      for (let k = 0; k < 3; k++) {
        const owned = k < lv;
        const next = k === lv;
        const cost = next ? b.costs[k] : null;
        const label = owned ? `Lv.${k + 1} 已拥有` : cost !== null ? `Lv.${k + 1} · ${cost} 血晶` : `Lv.${k + 1} · 未解锁`;
        const can = next && cost !== null && m.crystals >= cost;
        button(ctx, hits, CARD_X + 40 + k * (bw + gap), y + 124, bw, 112, label, 'buy', { kind: 'buff', id: b.id }, {
          disabled: !can,
          selected: owned,
          fontSize: 26,
        });
      }
    });
  }
  return hits;
}
