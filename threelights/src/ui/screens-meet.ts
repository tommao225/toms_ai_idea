import type { AppView, ScreenParts } from './screens.ts';
import type { Lift } from '../world/types.ts';
import type { FlightEntry } from '../world/timeline.ts';
import { btn, choice, esc, kv, lamps, panel } from './parts.ts';
import { attemptTable } from './parts.ts';
import { totalOf } from '../world/timeline.ts';
import { standardFor, tierById } from '../world/career.ts';

const LIFT_NAMES: Record<string, string> = { S: '深蹲', B: '卧推', 'D': '硬拉' };

function entryLabel(e: FlightEntry): string {
  return e.isPlayer ? '你 · ' + e.name : (e.legend ? '★ ' : '') + e.name + (e.nation ? ` · ${e.nation}` : '');
}

function topBoard(v: AppView): string {
  const { data, state, session } = v;
  const m = session.meet!;
  const lift = data.meet.lifts[m.liftIdx] as Lift;
  const tier = tierById(data, state.tierId);
  const player = m.flight.find((e) => e.isPlayer)!;
  const std = standardFor(data, state.tierId, state.athlete.bodyWeight);
  return `<div class="title-row"><h2>${esc(tier.name)}</h2><span class="tag">${LIFT_NAMES[lift]} 第 ${m.number} 把</span></div>
    <div class="row small muted" style="margin-bottom:4px"><span>${esc(tier.venue)} · 观众 ${tier.crowd}</span><span>达标 ${std}kg</span></div>
    ${attemptTable(data, m.flight, lift, m.number)}
    <div class="grid3" style="margin-top:6px">
      ${(['S', 'B', 'D'] as const).map((L) => `<div class="kv" style="display:block"><span class="muted small">${LIFT_NAMES[L]}</span> <b>${player.best[L] || '—'}</b></div>`).join('')}
    </div>
    ${m.flight.some((e) => e.legend) ? '<p class="small gold" style="margin:6px 0 0">★ 参考现实赛事阵容的选手，游戏内数值为可玩标定</p>' : ''}
    ${m.changes.length ? `<p class="small gold" style="margin:6px 0 0">${esc(m.changes.at(-1))}</p>` : ''}
    ${m.feed.length ? `<p class="small muted" style="margin:4px 0 0">${esc(m.feed.at(-1))}</p>` : ''}`;
}

export function meetScreen(v: AppView): ScreenParts {
  const { data, state, session } = v;
  const m = session.meet!;
  const lift = data.meet.lifts[m.liftIdx] as Lift;
  const top = topBoard(v);
  const last = m.attempts.at(-1);
  const speedText = last ? `上一把杠速读数 ${last.barSpeed.toFixed(2)}` : '还没有杠速读数';
  const order = m.order;
  const remaining = order.findIndex((e) => e.isPlayer) - m.orderIdx;

  switch (m.step) {
    case 'intro':
      return { top, bottom: `<div class="stack">
        ${panel('航班名单', m.flight.map((e) => kv(entryLabel(e), e.trait)).join(''))}
        ${panel('出场顺序', order.map((e, i) => kv(`${i + 1}. ${entryLabel(e)}`, `${e.weights[lift][m.number - 1]}kg`)).join(''))}
        <p class="small">试举表按重量排序，别人临时改把会把你从热身房拽回台上。</p>
        ${btn('meet-start', '进入赛场', { cls: 'primary' })}
      </div>` };
    case 'warmup':
      return { top, bottom: `<div class="stack">
        ${panel('热身房', `<p style="margin:0">你前面还有 <b class="gold">${Math.max(0, remaining)}</b> 人，能热 <b class="gold">${m.warmupSets}</b> 组。开太早会冷掉，开太迟会上台仓促。</p>`)}
        ${panel('热身进度', Array.from({ length: data.meet.warmup.sets }, (_, i) =>
          `<div class="kv"><span>第 ${i + 1} 组</span><span class="${i < m.warmupSets ? 'green' : 'muted'}">${i < m.warmupSets ? '已完成' : '未做'}</span></div>`).join(''))}
        <p class="hint">热身充分度 ${Math.round(m.warmupQuality * 100)}% · 影响伤病与犯规</p>
        ${btn('to-report', '上台报重', { cls: 'primary' })}
      </div>` };
    case 'report': {
      const jump = (d: number) => choice('report-weight', d === 2.5 ? '保守 +2.5' : d === 5 ? '标准 +5' : '冒进 +10', String(d), false);
      return { top, bottom: `<div class="stack">
        ${panel('报重', `<div class="row"><span class="muted small">${LIFT_NAMES[lift]} 第 ${m.number} 把</span><b style="font-size:24px;color:var(--gold)">${m.weight}kg</b></div>
          <div class="row" style="margin-top:8px"><button class="choice small-btn" data-action="weight-step" data-value="-">−2.5</button><button class="choice small-btn" data-action="weight-step" data-value="+">＋2.5</button></div>
          <div class="grid3" style="margin-top:8px">${jump(2.5)}${jump(5)}${jump(10)}</div>
          <p class="small" style="margin:8px 0 0">${speedText}。报完不能反悔，下一把只能加不能降。</p>`)}
        ${panel('举法倾向', `<div class="grid2">${choice('report-style', '稳 · 技术风险低', 'safe', m.style === 'safe')}${choice('report-style', '拼 · 有效实力高', 'push', m.style === 'push')}</div>`)}
        ${btn('lift-go', '起杠', { cls: 'primary' })}
      </div>` };
    }
    case 'lift':
      return { top, bottom: `<div class="stack">
        ${panel('试举中', `<p style="margin:0">${esc(state.athlete.name)} 走上试举台，${m.weight}kg。杠弯了，观众安静下来。</p>`)}
        ${btn('lift-resolve', '看结果', { cls: 'primary' })}
      </div>` };
    case 'grind': {
      const wnd = m.stage!.window;
      const max = data.meet.grind.maxTicks;
      const pct = (n: number) => `${(n / max) * 100}%`;
      return { top, bottom: `<div class="stack">
        ${panel('极限区', `<p style="margin:0">重量压在身上，顶住还有机会白灯，也可能变形吃红、透支后面两把。放杠认栽但保体力。</p>`)}
        <div class="grind-track"><div class="grind-window" style="left:${pct(wnd.start)};width:${pct(wnd.end - wnd.start)}"></div>
          <div class="grind-fill" style="width:${pct(m.grindTicks)}"></div><div class="grind-cursor" style="left:${pct(m.grindTicks)}"></div></div>
        <p class="hint">按住蓄力，进度进入绿色窗口时松手</p>
        <button class="btn primary" data-action="grind-hold">按住顶住</button>
        ${btn('grind-release', '放杠认栽', { cls: 'danger' })}
      </div>` };
    }
    case 'lights':
      return { top, bottom: `<div class="stack">
        <div class="panel"><h3 style="text-align:center;margin-bottom:6px">三盏裁判灯</h3>${lamps(m.result?.lights ?? null, m.lightStep)}</div>
        ${btn('lights-next', '继续', { cls: 'primary' })}
      </div>` };
    case 'attemptResult': {
      const r = m.result!;
      return { top, bottom: `<div class="stack">
        <div class="panel" style="text-align:center"><h2 class="${r.success ? 'green' : 'red'}">${r.success ? '白灯 · 算数' : (!r.powerPass ? (r.inGrind ? '放杠 / 没顶住' : '力量不足') : '红灯 · 不算数')}</h2>
          ${lamps(r.lights, 3)}
          <p style="margin:0">${esc(r.reason ?? (r.success ? '动作干净，三盏白灯' : '没顶住，这一把烧掉了'))}</p>
          <p class="small" style="margin-top:6px">杠速读数 ${r.barSpeed.toFixed(2)} · 相对负荷 ${r.relativeLoad.toFixed(2)}</p></div>
        ${btn('next-entry', '继续比赛', { cls: 'primary' })}
      </div>` };
    }
    case 'opponent':
      return { top, bottom: `<div class="stack">
        ${panel('航班推进', `<p style="margin:0">${esc(m.opponentNote)}</p>`)}
        ${btn('next-entry', '继续', { cls: 'primary' })}
      </div>` };
    case 'liftEnd':
      return { top, bottom: `<div class="stack">
        ${panel(`${LIFT_NAMES[lift]} 结束`, m.flight.map((e) => kv(entryLabel(e), e.best[lift] ? e.best[lift] + 'kg' : '炸项')).join(''))}
        ${btn('next-lift', m.liftIdx < 2 ? `进入${LIFT_NAMES[data.meet.lifts[m.liftIdx + 1]]}` : '进入结算', { cls: 'primary' })}
      </div>` };
    case 'done':
      return { top, bottom: `<div class="stack">
        ${panel('比赛结束', m.flight.map((e) => kv(entryLabel(e), totalOf(e) ? totalOf(e) + 'kg' : '无总成绩')).join(''))}
        ${m.goal === 'record' && !m.fourth ? btn('record-attempt', '挑战破纪录第四把', { cls: 'danger' }) : ''}
        ${btn('settle', '查看成绩与复盘', { cls: 'primary' })}
      </div>` };
    default:
      return { top, bottom: '' };
  }
}
