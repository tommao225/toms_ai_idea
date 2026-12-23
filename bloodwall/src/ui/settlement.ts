import { pal } from '../render/palette';
import { button, panel, pageBackdrop, text, type Hit, type UiView } from './widgets';

export function renderSettlement(ctx: CanvasRenderingContext2D, view: UiView): Hit[] {
  const hits: Hit[] = [];
  const s = view.settle;
  const r = view.result;
  const w = view.world;
  const meta = view.meta;
  if (!s || !r) return hits;

  pageBackdrop(ctx, 1920, 1080, '结算', `血晶 ${meta.crystals}`);
  const pw = 1160;
  const ph = 860;
  const x = (1920 - pw) / 2;
  const y = 120;
  panel(ctx, x, y, pw, ph, r.victory ? pal.brass[2] : pal.ui.gauge);
  text(ctx, r.victory ? '通关 · 尸山毁灭' : '庇护所失守', 960, y + 66, 54, r.victory ? pal.brass[2] : pal.ui.gauge, 'center', true);
  text(ctx, `通过 ${r.clearedWave} / 12 波 · 击杀 ${w.kills}`, 960, y + 116, 18, pal.ui.muted, 'center');

  let ly = y + 190;
  const labelX = x + 160;
  const valX = x + pw - 200;
  const line = (k: string, v: string, color = pal.ui.text): void => {
    text(ctx, k, labelX, ly, 20, pal.ui.muted);
    text(ctx, v, valX, ly, 20, color, 'right', true, true);
    ctx.fillStyle = pal.background[2];
    ctx.fillRect(labelX, ly + 18, pw - 320, 1);
    ly += 40;
  };
  text(ctx, '血晶结算', x + 60, y + 152, 18, pal.brass[2], 'left', true);
  line(`波次 ${r.clearedWave} × 2`, `+${s.wavePart}`);
  line(`击杀 ${w.kills}`, `+${s.killPart}`);
  line(`最大毁灭 ${w.maxClear} 格`, `+${s.clearPart}`);
  line(`首领击杀 ${w.bossKills} × 5`, `+${s.bossPart}`);
  if (r.victory) line('通关', `+${s.victoryBonus}`);
  line(`围城契约 ×${s.threatMult.toFixed(2)} · 血晶提纯 +${s.refinePct}%`, '');
  line('本局血晶', `+${s.total}`, pal.brass[2]);

  if (s.milestones.length > 0) {
    text(ctx, '首次奖励', x + 60, ly + 4, 18, pal.brass[2], 'left', true);
    ly += 38;
    for (const ms of s.milestones) {
      line(ms.name, `+${ms.crystal}`, pal.weapon[3]);
    }
  }
  if (s.sealedGained) {
    ly += 12;
    text(ctx, '封存毁灭 ×1（已封存，可在主页携带）', 960, ly, 19, pal.brass[2], 'center', true);
  }

  button(ctx, hits, 660, y + ph - 110, 280, 64, '返回主页', 'title', undefined, { primary: true });
  button(ctx, hits, 980, y + ph - 110, 280, 64, '再来一局', 'start');
  return hits;
}
