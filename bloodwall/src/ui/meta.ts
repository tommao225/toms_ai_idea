import economy from '../../data/economy.json';
import weaponsData from '../../data/weapons.json';
import { pal } from '../render/palette';
import { metaPrice, type MetaSave, type Purchase } from '../world/meta';
import { button, pageBackdrop, panel, text, type Hit, type UiView } from './widgets';

interface MetaRow {
  p: Purchase;
  name: string;
  desc: string;
  cost: number | null;
  owned: boolean;
}

const modName: Record<string, { name: string; effect: string }> = Object.fromEntries(
  (weaponsData.mods as { id: string; name: string; effect: string }[]).map((m) => [m.id, { name: m.name, effect: m.effect }]),
);

const shortEffect = (s: string): string => s.split('（')[0];

function rowFor(m: MetaSave, p: Purchase, name: string, desc: string, owned: boolean): MetaRow {
  return { p, name, desc, owned, cost: metaPrice(m, p) };
}

function renderRow(ctx: CanvasRenderingContext2D, hits: Hit[], m: MetaSave, r: MetaRow, x: number, y: number, w: number, h = 60): void {
  panel(ctx, x, y, w, h);
  text(ctx, r.name, x + 16, y + 20, 18, pal.ui.text, 'left', true);
  text(ctx, r.desc, x + 16, y + 43, 13, pal.ui.muted);
  if (r.owned) {
    text(ctx, '已解锁', x + w - 20, y + h / 2, 16, pal.weapon[3], 'right', true);
  } else if (r.cost === null) {
    text(ctx, '—', x + w - 20, y + h / 2, 16, pal.ui.muted, 'right');
  } else {
    const can = m.crystals >= r.cost;
    button(ctx, hits, x + w - 128, y + 10, 112, h - 20, `${r.cost} 血晶`, 'buy', r.p, {
      small: true,
      disabled: !can,
      primary: can,
    });
  }
}

export function renderMetaScreen(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const m = view.meta;
  pageBackdrop(ctx, 1920, 1080, '局外整备');
  text(ctx, `血晶 ${m.crystals}`, 1640, 44, 18, pal.brass[2], 'right', true);
  button(ctx, hits, 1680, 20, 200, 46, '返回主页', 'title', undefined, { primary: true });

  const LX = 48;
  const LW = 900;
  let y = 112;
  text(ctx, '重器蓝图', LX, y, 17, pal.brass[2], 'left', true);
  y += 18;
  for (const b of economy.meta.weaponBlueprints) {
    const owned = m.blueprints.includes(b.id);
    renderRow(ctx, hits, m, rowFor(m, { kind: 'blueprint', id: b.id }, b.name, '绝境武器 · 第 3 波后进池', owned), LX, y, LW, 56);
    y += 62;
  }
  y += 14;
  text(ctx, '毁灭协议', LX, y, 17, pal.brass[2], 'left', true);
  y += 18;
  for (const s of economy.meta.systemMods) {
    const owned = m.systemMods.includes(s.id);
    const info = modName[s.id] ?? { name: s.id, effect: '' };
    renderRow(ctx, hits, m, rowFor(m, { kind: 'system', id: s.id }, info.name, shortEffect(info.effect), owned), LX, y, LW, 54);
    y += 60;
  }
  y += 12;
  text(ctx, '暗牌', LX, y, 17, pal.brass[2], 'left', true);
  y += 16;
  for (const pk of economy.meta.perks) {
    const owned = m.perks.includes(pk.id);
    renderRow(ctx, hits, m, rowFor(m, { kind: 'perk', id: pk.id }, pk.name, shortEffect(pk.effect), owned), LX, y, LW, 52);
    y += 58;
  }

  const RX = 992;
  const RW = 880;
  let ry = 112;
  text(ctx, '守城根基', RX, ry, 17, pal.brass[2], 'left', true);
  ry += 20;
  for (const b of economy.meta.buffs) {
    const lv = m.buffs[b.id] ?? 0;
    panel(ctx, RX, ry, RW, 132);
    text(ctx, b.name, RX + 16, ry + 26, 20, pal.ui.text, 'left', true);
    text(ctx, `Lv.${lv} / 3 · ${shortEffect(b.effect)}`, RX + 16, ry + 52, 14, pal.ui.muted);
    for (let i = 0; i < 3; i++) {
      const owned = i < lv;
      const next = i === lv;
      const cost = next ? b.costs[i] : null;
      const label = owned ? `Lv.${i + 1} 已拥有` : cost !== null ? `Lv.${i + 1} · ${cost} 血晶` : `Lv.${i + 1} · 未解锁`;
      const can = next && cost !== null && m.crystals >= cost;
      button(ctx, hits, RX + 16 + i * 286, ry + 72, 272, 44, label, 'buy', { kind: 'buff', id: b.id }, {
        small: true,
        disabled: !can,
        selected: owned,
      });
    }
    ry += 144;
  }
  return hits;
}
