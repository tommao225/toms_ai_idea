import type { GameData, GameState, Lift, Ratios } from '../world/types.ts';
import type { AppView, ScreenParts } from './screens.ts';
import { btn, choice, esc, kv, lamps, logList, meter, panel } from './parts.ts';
import { bodyTypeLabel, initialBodyWeight, leverageAll, ratioBounds, readiness, strengthAll } from '../world/model.ts';
import { standardFor, tierById, findWeightClass } from '../world/career.ts';
import { suggestedOpening } from '../app/session.ts';
import { clamp } from '../world/rng.ts';

const LIFT_NAMES: Record<Lift, string> = { S: '深蹲', B: '卧推', D: '硬拉' };
const RATIO_NAMES: Record<keyof Ratios, string> = { arm: '臂长', leg: '腿长', torso: '躯干', shoulder: '肩宽' };

function leverPreview(data: GameData, ratios: Ratios): string {
  const l = leverageAll(data, ratios);
  const pct = (v: number) => Math.round(clamp((v - 0.85) / 0.3, 0.04, 0.96) * 100);
  const benchShort = l.B < 0.97 ? '卧推难练' : '卧推好练';
  const dlLong = l.D > 1.03 ? '硬拉好练' : '硬拉一般';
  return `<div class="grid3">${(['S', 'B', 'D'] as Lift[]).map((L) =>
    `<div><div class="bar-label"><span>${LIFT_NAMES[L]}</span><span>${L === 'S' ? '蹲' : L === 'B' ? '卧' : '拉'}</span></div><div class="bar"><i style="width:${pct(l[L])}%"></i></div></div>`).join('')}</div>
    <p class="small" style="margin-top:8px;margin-bottom:0">${esc(bodyTypeLabel(data, ratios))}：${benchShort}、${dlLong}。三条长短只给方向，真实上限自己练出来才知道。</p>`;
}

export function titleScreen(v: AppView): ScreenParts {
  return {
    top: `<div class="title-row"><h1>三盏灯</h1><span class="tag">力量举生涯</span></div>
      <p>造一个人，把他从城市公开赛举到谢菲尔德大赛夺冠。</p>
      <div class="row small muted"><span>城市赛 → 全国 → 洲际 → 世锦赛 → 谢菲尔德</span></div>`,
    bottom: `<div class="stack">
      ${btn('new-career', '开始新生涯', { cls: 'primary' })}
      ${v.hasSave ? btn('continue', '继续生涯') : ''}
      <p class="small" style="margin:4px 0 0">举得起，和算数，是两回事。九次试举，每次报重都不能反悔；终点是谢菲尔德的第 1 名。</p>
    </div>`,
  };
}

export function createScreen(v: AppView): ScreenParts {
  const { data, session } = v;
  const c = session.create;
  const sliders = (['arm', 'leg', 'torso', 'shoulder'] as (keyof Ratios)[]).map((key) => {
    const b = ratioBounds(data, key);
    const cm = Math.round(c.height * c.ratios[key]);
    return `<div class="slider-row"><label><span>${RATIO_NAMES[key]} / 身高</span><b>${c.ratios[key].toFixed(2)} · ${cm}cm</b></label>
      <input type="range" data-slider="${key}" min="${b.min}" max="${b.max}" step="0.005" value="${c.ratios[key]}" /></div>`;
  }).join('');
  const heightB = data.anthropometry.height;
  return {
    top: `<div class="title-row"><h2>创建运动员</h2><span class="tag">${esc(bodyTypeLabel(data, c.ratios))}</span></div>
      ${leverPreview(data, c.ratios)}
      ${panel('开局设定', kv('体重', `${initialBodyWeight(data, c.height).toFixed(1)}kg（只由身高决定）`) + kv('水平', '普通人 · 可训练属性全 20'))}`,
    bottom: `<div class="stack">
      <div class="slider-row"><label><span>身高</span><b>${c.height}cm</b></label>
        <input type="range" data-slider="height" min="${heightB.min}" max="${heightB.max}" step="1" value="${c.height}" /></div>
      ${sliders}
      <input type="text" data-input="name" placeholder="给选手起个名字" maxlength="10" value="${esc(c.name)}" />
      <div class="grid3">
        <button class="choice" data-action="appearance" data-value="skin">肤色 ${c.appearance.skin + 1}/4</button>
        <button class="choice" data-action="appearance" data-value="hair">发型 ${c.appearance.hair + 1}/4</button>
        <button class="choice" data-action="appearance" data-value="kit">护具 ${c.appearance.kit + 1}/4</button>
      </div>
      <p class="small" style="margin:0">外观不影响数值。比例只比现实最极端的人多一点点。</p>
      ${btn('confirm-create', '确认建档', { cls: 'primary' })}
    </div>`,
  };
}

function bestLifts(v: AppView): Record<Lift, number> {
  return v.state.lastResult?.best ?? { S: 0, B: 0, D: 0 };
}

export function hubScreen(v: AppView): ScreenParts {
  const { data, state } = v;
  const a = state.athlete;
  const best = bestLifts(v);
  const tier = tierById(data, state.tierId);
  const std = standardFor(data, state.tierId, a.bodyWeight);
  const r = readiness(data, a);
  const daysLeft = Math.max(0, data.training.cycleDays - state.cycleDay);
  return {
    top: `<div class="title-row"><h2>${esc(a.name)}</h2><span class="tag">${esc(a.weightClass)}</span></div>
      ${meter('就绪度', r, r > 0.7 ? 'green' : '', r > 0.7 ? '状态很顶' : '还需要减载')}
      <div class="grid3" style="margin-top:8px">
        ${(['S', 'B', 'D'] as Lift[]).map((L) => `<div class="panel" style="margin:0;padding:7px"><div class="small muted">${LIFT_NAMES[L]}</div><div style="font-size:16px;font-weight:600">${best[L] ? best[L] + 'kg' : '—'}</div></div>`).join('')}
      </div>
      ${state.champion ? '<p class="small gold" style="margin-top:8px;margin-bottom:0">已达成终极目标 · 谢菲尔德冠军（可继续卫冕）</p>' : ''}
      ${a.injury.daysLeft > 0 ? `<p class="small red" style="margin-top:8px;margin-bottom:0">带伤：${esc(a.injury.lift ? LIFT_NAMES[a.injury.lift] : '')} 还需 ${a.injury.daysLeft} 天恢复</p>` : ''}`,
    bottom: `<div class="stack">
      ${panel('下一场', `<div class="row"><b>${esc(tier.name)}</b><span class="small muted">${esc(tier.venue)}</span></div>`
        + kv('体重级达标线', `${std}kg 总成绩`) + kv('距离比赛', `${daysLeft} 天`)
        + kv('终极目标', state.champion ? '已达成 · 谢菲尔德冠军' : '谢菲尔德大赛夺冠')
        + (tier.id === data.events.final.tierId && !state.champion ? kv('夺冠条件', '本场拿到第 1 名') : '')
        + (state.bestTotal ? kv('生涯最好总成绩', `${state.bestTotal}kg`) : '')
        + (state.unlocks.length ? `<p class="small gold" style="margin:6px 0 0">已解锁：${esc(state.unlocks.join('、'))}</p>` : ''))}
      ${btn('start-cycle', daysLeft > 0 ? '开始周期训练' : '进入赛前阶段', { cls: 'primary' })}
      ${state.history.length ? panel('成绩簿', state.history.slice(-3).map((h) => kv(tierById(data, h.tierId).name, `${h.total}kg · 第 ${h.rank} 名`)).join('')) : ''}
      <button class="btn ghost small-btn" data-action="reset-career">重开生涯（清空存档）</button>
    </div>`,
  };
}

const OPTIONS: Record<string, { label: string; items: [string, string][] }> = {
  goal: { label: '周期目标', items: Object.entries({ hypertrophy: '增肌块', strength: '力量块', peak: '峰值块', cut: '减重块' }) as [string, string][] },
  mainLift: { label: '本周主项', items: [['S', '深蹲'], ['B', '卧推'], ['D', '硬拉'], ['rest', '休息']] },
  intensity: { label: '强度', items: [['light', '轻'], ['medium', '中'], ['heavy', '重'], ['max', '极限']] },
  volume: { label: '训练量', items: [['low', '少'], ['mid', '中'], ['high', '多']] },
  assistance: { label: '辅助项', items: [['hypertrophy', '增肌'], ['mobility', '柔韧'], ['stability', '稳定'], ['recovery', '恢复']] },
  diet: { label: '饮食', items: [['deficit', '热量缺口'], ['maintain', '维持'], ['surplus', '热量盈余']] },
};

export function cycleScreen(v: AppView): ScreenParts {
  const { data, state, session } = v;
  const cy = session.cycle;
  const totalWeeks = Math.ceil(data.training.cycleDays / 7);
  const r = readiness(data, state.athlete);
  const top = `<div class="title-row"><h2>周期训练</h2><span class="tag">第 ${Math.min(cy.week + 1, totalWeeks)} / ${totalWeeks} 周</span></div>
    ${meter('就绪度', r, r > 0.7 ? 'green' : '')}
    ${kv('体重', `${state.athlete.bodyWeight.toFixed(1)}kg`)}
    ${panel('训练日志', logList(cy.logs) || '<p class="small" style="margin:0">还没开始训练。</p>')}`;
  if (cy.keyPending) {
    return {
      top,
      bottom: `<div class="stack">
        ${panel('关键日 · 热身杠速很慢', '<p style="margin:0">计划写着今天上大重量，但杠速比平时沉。硬上，还是退让？</p>')}
        <div class="grid2">${choice('key-choice', '按计划硬上', 'advance', false)}${choice('key-choice', '退让降强度', 'backoff', false)}</div>
        <div class="grid2" style="margin-top:8px"><button class="choice" data-action="extra" data-value="rest">今天加个全天休息</button><button class="choice" data-action="extra" data-value="extra">再加练一组</button></div>
        <p class="hint">选完上面一项就开始推进本周，多数天自动快进。</p>
      </div>`,
    };
  }
  const plan = cy.plan ?? { goal: cy.goal, mainLift: 'S', intensity: 'medium', volume: 'mid', assistance: 'hypertrophy', diet: 'maintain' };
  const groups = Object.entries(OPTIONS).map(([key, o]) =>
    `<div style="margin-bottom:8px"><h3 style="margin-bottom:4px">${o.label}</h3><div class="grid${o.items.length > 3 ? '3' : '2'}">${o.items.map(([val, label]) => choice('plan-set', label, `${key}:${val}`, (plan as any)[key] === val)).join('')}</div></div>`).join('');
  const finished = cy.week >= totalWeeks;
  return {
    top,
    bottom: `<div class="stack">${finished
      ? panel('周期完成', `<p style="margin:0">${data.training.cycleDays} 天训练结束，赛前 taper 已把疲劳压下去。下一站：${esc(tierById(data, state.tierId).name)}。</p>`)
      : groups}
      ${finished ? btn('go-pre', '进入赛前阶段', { cls: 'primary' }) : btn('advance-week', '推进本周', { cls: 'primary' })}
      <p class="hint">训练同时推高体能与疲劳，比赛只看差值；赛前收一收，状态才会到峰。</p>
    </div>`,
  };
}

function cutBars(data: GameData, cut: string, classMax: number, bw: number): string {
  const o = data.cuts.options[cut];
  const gap = bw - o.weightLoss - classMax;
  const passPct = clamp(0.98 - o.failRisk - Math.max(0, gap) * 0.25, 0.05, 0.98);
  return meter('称重达标把握', passPct, 'green')
    + meter('场上状态损失', o.dehydration / 0.12, 'red', o.dehydration ? `脱水 ${Math.round(o.dehydration * 100)}%` : '无');
}

export function preScreen(v: AppView): ScreenParts {
  const { data, state, session } = v;
  const p = session.pre;
  const classes = data.events.weightClasses;
  const cls = classes[p.classIdx];
  const std = standardFor(data, state.tierId, state.athlete.bodyWeight);
  const opening = p.opening.S ? p.opening : suggestedOpening(data, state);
  const failed = p.failed;
  return {
    top: `<div class="title-row"><h2>赛前 · ${esc(tierById(data, state.tierId).name)}</h2><span class="tag">${esc(cls.name)}</span></div>
      ${kv('当前体重', `${state.athlete.bodyWeight.toFixed(1)}kg`)}
      ${kv('本场达标线', `${std}kg 总成绩`)}
      ${tierById(data, state.tierId).id === data.events.final.tierId
        ? kv('终极目标', state.champion ? '谢菲尔德冠军 · 卫冕之战' : '夺冠条件：本场第 1 名') : ''}
      ${cutBars(data, p.cut, cls.max, state.athlete.bodyWeight)}
      ${failed ? '<p class="small red" style="margin-top:8px;margin-bottom:0">称重没过：还差一点，得做选择。</p>' : ''}`,
    bottom: `<div class="stack">
      ${failed ? `<div class="grid3">${choice('retry-weigh', '再减一次', 'again', false)}${choice('retry-weigh', '升一级', 'up', false)}${choice('retry-weigh', '弃赛', 'quit', false)}</div>` : `
      ${panel('这场图什么', `<div class="grid3">${choice('pre-goal', '夺名次', 'rank', p.goal === 'rank')}${choice('pre-goal', '打达标线', 'standard', p.goal === 'standard')}${choice('pre-goal', '破纪录', 'record', p.goal === 'record')}</div>`)}
      ${panel('体重级', `<div class="grid3">${classes.slice(0, 6).map((c: any, i: number) => choice('pre-class', c.name, String(i), p.classIdx === i)).join('')}</div><p class="small" style="margin:6px 0 0">降级相对更亮眼，留级绝对力量更大。</p>`)}
      ${panel('急性减重', `<div class="grid3">${Object.entries(data.cuts.options).map(([k, o]: [string, any]) => choice('pre-cut', o.name, k, p.cut === k)).join('')}</div><p class="small" style="margin:6px 0 0">称重前 ${data.cuts.weighInHours} 小时，控水掉的是水重，代价是场上的状态。</p>`)}
      ${panel('提交三项第一把', (['S', 'B', 'D'] as Lift[]).map((L) =>
        `<div class="row"><span class="small">${LIFT_NAMES[L]}</span><span class="row" style="gap:6px"><button class="choice small-btn" data-action="opening" data-value="${L}:-">−</button><b>${opening[L]}kg</b><button class="choice small-btn" data-action="opening" data-value="${L}:+">＋</button></span></div>`).join('')
        + '<p class="small" style="margin:6px 0 0">报完不能反悔。第一把要先交，后面每把只能加不能降。</p>')}
      ${btn('weigh-in', '称重进场', { cls: 'primary' })}`}
    </div>`,
  };
}

export function resultScreen(v: AppView): ScreenParts {
  const { data, state } = v;
  const r = state.lastResult;
  if (!r) return hubScreen(v);
  const tier = tierById(data, r.tierId);
  const rows = r.attempts.map((a) => `<tr class="${a.success ? 'ok' : 'no'}"><td>${LIFT_NAMES[a.lift]}${a.number}</td><td>${a.weight}kg</td><td>${a.success ? '白灯' : (a.reds >= 2 ? '红灯' : '力量不足')}</td><td>${esc(a.reason ?? (a.success ? '—' : '举不动'))}</td></tr>`).join('');
  return {
    top: `<div class="title-row"><h2>${esc(tier.name)} · 结算</h2><span class="tag">第 ${r.rank} 名</span></div>
      <div class="row"><div><div class="muted small">总成绩</div><div class="hero-number">${r.bombed ? '炸项' : r.total + 'kg'}</div></div><div style="text-align:right"><div class="muted small">达标线</div><div style="font-size:18px">${r.standard}kg</div></div></div>
      ${lamps(r.bombed ? [false, false, false] : [true, true, true], 3)}
      ${panel('九把回看', `<table><thead><tr><th>试举</th><th>重量</th><th>灯</th><th>原因</th></tr></thead><tbody>${rows}</tbody></table>`)}`,
    bottom: `<div class="stack">
      ${r.champion ? `<div class="panel" style="text-align:center"><h2 class="gold" style="margin-bottom:6px">谢菲尔德冠军</h2>
        <p style="margin:0">顶级邀请赛的舞台上，你把第 1 名拿下了。三盏白灯亮起，全场沸腾——生涯终极目标达成，还可以继续卫冕。</p></div>` : ''}
      ${panel('赛后', kv('三项最好', `${r.best.S} / ${r.best.B} / ${r.best.D} kg`)
        + kv('晋级', r.champion ? '终极目标达成 · 可继续卫冕' : r.qualified ? `达标，解锁 ${esc(tierById(data, state.tierId).name)}` : '未达标，再来一个周期')
        + kv('疲劳与伤病', state.athlete.injury.daysLeft > 0 ? `带伤 ${state.athlete.injury.daysLeft} 天` : '疲劳带入下一周期'))}
      ${btn('back-hub', '回到生涯总部', { cls: 'primary' })}
      <p class="hint">红灯能归因到减重、疲劳、紧张和拼得太狠；下一周期照着复盘调。</p>
    </div>`,
  };
}

export function strengthPreview(v: AppView): string {
  return (['S', 'B', 'D'] as Lift[]).map((L) => `${LIFT_NAMES[L]} ${Math.round(strengthAll(v.data, v.state.athlete)[L])}kg`).join(' · ');
}

export function classIndexOf(data: GameData, bw: number): number {
  const name = findWeightClass(data, bw).name;
  return data.events.weightClasses.findIndex((c: any) => c.name === name);
}
