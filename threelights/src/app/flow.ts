import type { App } from './main.ts';
import type { Plan } from '../world/types.ts';
import { applyDay, defaultPlan } from '../world/training.ts';
import { createAthlete, createGameState, findWeightClass } from '../world/career.ts';
import { bodyTypeLabel } from '../world/model.ts';
import { clearSave, loadGame } from '../world/save.ts';
import { clamp, pick, round } from '../world/rng.ts';
import { createSession, suggestedOpening } from './session.ts';
import { classIndexOf } from '../ui/screens-outside.ts';
import { startMeet } from './meet-flow.ts';

export function handleOutside(app: App, action: string, value: string): boolean {
  const { data, state, session } = app;
  const cy = session.cycle;
  const pre = session.pre;
  switch (action) {
    case 'new-career':
      session.create = createSession(data, state).create;
      state.phase = 'create';
      app.toast('先捏比例：形贴真实，效可为好玩放大');
      return true;
    case 'continue': {
      const loaded = loadGame(localStorage, data);
      if (!loaded) { app.toast('没有可用存档'); return true; }
      app.state = loaded;
      if (loaded.phase === 'meet') loaded.phase = 'pre';
      app.session = createSession(data, loaded);
      app.hasSave = true;
      app.toast(`欢迎回来，${loaded.athlete.name}`);
      return true;
    }
    case 'appearance': {
      const key = value as 'skin' | 'hair' | 'kit';
      const max = key === 'kit' ? 4 : 4;
      session.create.appearance[key] = (session.create.appearance[key] + 1) % max;
      return true;
    }
    case 'confirm-create': {
      const c = session.create;
      const athlete = createAthlete(data, { name: c.name.trim(), height: c.height, ratios: c.ratios, appearance: c.appearance });
      app.state = createGameState(data, athlete, (Date.now() >>> 0) || 1);
      app.session = createSession(data, app.state);
      app.rng = (() => {
        let s = app.state.seed >>> 0;
        return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      })();
      app.persist();
      app.toast(`${athlete.name} · ${bodyTypeLabel(data, c.ratios)}，从普通人开始`);
      return true;
    }
    case 'start-cycle':
      if (data.training.cycleDays - state.cycleDay <= 0) {
        enterPre(app);
      } else {
        cy.week = Math.floor(state.cycleDay / 7);
        cy.logs = [];
        state.phase = 'cycle';
      }
      return true;
    case 'plan-set': {
      const [key, val] = value.split(':');
      const plan: Plan = { ...(cy.plan ?? defaultPlan(data, cy.goal)), [key]: val } as Plan;
      cy.plan = plan;
      if (key === 'goal') cy.goal = val;
      return true;
    }
    case 'advance-week':
      cy.keyPending = true;
      app.toast('关键日：热身杠速很慢');
      return true;
    case 'extra':
      cy.extra = value as 'rest' | 'extra';
      app.toast(value === 'rest' ? '本周加入全天休息' : '本周再加练一组');
      return true;
    case 'key-choice':
      cy.keyChoice = value as 'advance' | 'backoff';
      runWeek(app);
      return true;
    case 'go-pre':
      enterPre(app);
      return true;
    case 'pre-goal':
      pre.goal = value as 'rank' | 'standard' | 'record';
      return true;
    case 'pre-class':
      pre.classIdx = Number(value);
      return true;
    case 'pre-cut':
      pre.cut = value;
      return true;
    case 'opening': {
      const [lift, sign] = value.split(':');
      const L = lift as 'S' | 'B' | 'D';
      const step = data.meet.step;
      const cap = Math.round(suggestedOpening(data, state)[L] * 1.25 / step) * step;
      pre.opening[L] = clamp(pre.opening[L] + (sign === '+' ? step : -step), data.meet.minWeight, cap);
      return true;
    }
    case 'weigh-in':
      return weighIn(app);
    case 'retry-weigh':
      return retryWeigh(app, value);
    case 'back-hub':
      state.phase = 'hub';
      state.cycleDay = 0;
      session.cycle = createSession(data, state).cycle;
      session.meet = null;
      app.persist();
      return true;
    case 'reset-career':
      clearSave(localStorage);
      app.hasSave = false;
      app.state = createGameState(data, createAthlete(data, {
        name: '', height: data.anthropometry.height.default,
        ratios: { ...data.anthropometry.defaultRatios }, appearance: { skin: 0, hair: 0, kit: 0 },
      }), 1);
      app.state.phase = 'title';
      app.session = createSession(data, app.state);
      app.toast('存档已清空');
      return true;
    default:
      return false;
  }
}

export function enterPre(app: App): void {
  const { data, state, session } = app;
  state.phase = 'pre';
  state.cycleDay = data.training.cycleDays;
  session.pre = {
    goal: 'standard', classIdx: classIndexOf(data, state.athlete.bodyWeight),
    cut: 'none', opening: suggestedOpening(data, state), weighed: false, failed: false,
  };
  app.persist();
  app.toast('赛前 48 小时：选目标、减重、交第一把');
}

function runWeek(app: App): void {
  const { data, state, session } = app;
  const cy = session.cycle;
  const plan = cy.plan ?? defaultPlan(data, cy.goal);
  const totalWeeks = Math.ceil(data.training.cycleDays / 7);
  const days = Math.min(7, data.training.cycleDays - cy.week * 7);
  for (let i = 0; i < days; i++) {
    const dayIndex = cy.week * 7 + i;
    const keyDay = i === data.training.keyDayOfWeek;
    const taper = dayIndex >= data.training.cycleDays - data.training.taperDays;
    const deload = taper && i >= 5;
    const eventId = app.rng() < 0.16 ? (pick(app.rng, data.training.events) as any).id : null;
    const out = applyDay(data, state.athlete, plan, {
      keyDay, keyChoice: keyDay ? cy.keyChoice : null,
      extra: keyDay ? cy.extra : null, deload, taper, eventId, rng: app.rng,
    });
    state.athlete = out.athlete;
    out.log.day = state.day + 1;
    cy.logs.push(out.log);
    state.day += 1;
    state.cycleDay += 1;
  }
  state.athlete.weightClass = findWeightClass(data, state.athlete.bodyWeight).name;
  cy.week += 1;
  cy.keyPending = false;
  cy.keyChoice = null;
  cy.extra = null;
  app.persist();
  app.toast(cy.week >= totalWeeks ? '周期完成，赛前 taper 已把疲劳压下去' : `第 ${cy.week} 周结束，${cy.logs.at(-1)?.feel ?? ''}`);
}

function weighIn(app: App): boolean {
  const { data, state, session } = app;
  const p = session.pre;
  const cls = data.events.weightClasses[p.classIdx];
  const opt = data.cuts.options[p.cut];
  const bw = state.athlete.bodyWeight - opt.weightLoss;
  const pass = bw <= cls.max && app.rng() >= opt.failRisk;
  if (!pass) {
    p.failed = true;
    app.toast('称重没过：还差一点，得做选择');
    return true;
  }
  state.athlete.bodyWeight = round(bw, 1);
  state.athlete.dehydration = round(opt.dehydration * (1 - data.cuts.rehydration), 3);
  state.athlete.weightClass = cls.name;
  state.athlete.nerves = clamp(state.athlete.nerves + opt.dehydration * 30, 0, 100);
  p.weighed = true;
  p.failed = false;
  app.persist();
  startMeet(app, p.opening, p.goal);
  return true;
}

function retryWeigh(app: App, value: string): boolean {
  const { data, state, session } = app;
  const p = session.pre;
  if (value === 'again') {
    const order = ['none', 'light', 'hard'];
    p.cut = order[Math.min(order.length - 1, order.indexOf(p.cut) + 1)];
    p.failed = false;
    app.toast('再减一次，状态会差一些');
    return weighIn(app);
  }
  if (value === 'up') {
    p.classIdx = Math.min(data.events.weightClasses.length - 1, p.classIdx + 1);
    p.cut = 'none';
    p.failed = false;
    app.toast(`升到 ${data.events.weightClasses[p.classIdx].name}`);
    return weighIn(app);
  }
  state.phase = 'hub';
  state.cycleDay = 0;
  p.failed = false;
  session.cycle = createSession(data, state).cycle;
  app.persist();
  app.toast('弃赛，回到总部重新备赛');
  return true;
}
