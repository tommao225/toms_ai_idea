import type { App } from './main.ts';
import type { AttemptResult, Lift } from '../world/types.ts';
import type { MeetSession } from './session.ts';
import {
  applyOpponentChanges, buildFlight, opponentAttempt, orderForAttempt, recordResult, totalOf, warmupSets,
} from '../world/timeline.ts';
import {
  applyAttemptFatigue, applyInjury, attemptStage, finishAttempt, injuryProbability, judgeGrind, warmupQuality,
} from '../world/meet.ts';
import { applyMeetResult, settleMeet, tierById } from '../world/career.ts';
import { clamp } from '../world/rng.ts';

function liftOf(app: App): Lift { return app.data.meet.lifts[app.session.meet!.liftIdx] as Lift; }
function meet(app: App): MeetSession { return app.session.meet!; }

export function startMeet(app: App, opening: Record<Lift, number>, goal: 'rank' | 'standard' | 'record'): void {
  const { data, state } = app;
  const flight = buildFlight(data, state, opening);
  const m: MeetSession = {
    flight, liftIdx: 0, number: 1, order: [], orderIdx: 0, step: 'intro',
    opening: { ...opening }, weight: opening[data.meet.lifts[0] as Lift], minWeight: opening[data.meet.lifts[0] as Lift],
    style: 'safe', stage: null, result: null, grindTicks: 0, holding: false,
    warmupSets: 0, warmupQuality: 0, attempts: [], changes: [], feed: [],
    goal, fourth: false, opponentNote: '', lightStep: 0,
  };
  app.session.meet = m;
  state.phase = 'meet';
  prepareRound(app);
  app.persist();
  const isFinal = state.tierId === data.events.final.tierId;
  app.toast(isFinal
    ? `谢菲尔德大赛开赛 · 现实顶尖阵容同台，夺冠只认第 1 名`
    : `${tierById(data, state.tierId).name} 开赛，航班共 ${flight.length} 人`);
}

function prepareRound(app: App): void {
  const { data } = app;
  const m = meet(app);
  const lift = liftOf(app);
  if (m.number >= 2) {
    const player = m.flight.find((e) => e.isPlayer)!;
    const r = applyOpponentChanges(data, m.flight, lift, m.number, player.best[lift], app.rng);
    m.flight = r.flight;
    m.changes.push(...r.changes);
  }
  m.order = orderForAttempt(data, m.flight, lift, m.number);
  m.orderIdx = 0;
}

function advanceEntry(app: App): void {
  app.cancelSchedule();
  const { data } = app;
  const m = meet(app);
  if (m.orderIdx >= m.order.length) { endAttempt(app); return; }
  const entry = m.order[m.orderIdx];
  const lift = liftOf(app);
  if (entry.isPlayer) {
    const remaining = m.order.slice(m.orderIdx).filter((e) => !e.isPlayer).length;
    m.warmupSets = warmupSets(data, remaining);
    m.warmupQuality = warmupQuality(data, m.warmupSets);
    m.step = 'warmup';
    return;
  }
  const r = opponentAttempt(data, entry, lift, m.number, app.rng);
  m.flight = recordResult(m.flight, entry.id, lift, r.success, r.weight);
  const tag = entry.legend ? `★ ${entry.name}${entry.nation ? ' · ' + entry.nation : ''}` : entry.name;
  m.opponentNote = `${tag} ${data.meet.liftNames[lift]}第${m.number}把 ${r.weight}kg · ${r.success ? '三盏白灯' : '失败'}`;
  m.feed.push(m.opponentNote);
  m.step = 'opponent';
  app.schedule(() => { m.orderIdx += 1; advanceEntry(app); }, 620);
}

function endAttempt(app: App): void {
  const { data } = app;
  const m = meet(app);
  if (m.number < data.meet.attemptsPerLift) {
    m.number += 1;
    m.minWeight = Math.max(m.weight + data.meet.step, m.opening[liftOf(app)] + (m.number - 1) * data.meet.step);
    m.weight = m.minWeight;
    m.step = 'intro';
    prepareRound(app);
    return;
  }
  m.step = 'liftEnd';
}

function finish(app: App, powerPass: boolean, inGrind: boolean): void {
  const { data, state } = app;
  const m = meet(app);
  const lift = liftOf(app);
  const rel = m.stage?.relativeLoad ?? 1;
  const result = finishAttempt(data, {
    lift, number: m.number, weight: m.weight, style: m.style, relativeLoad: rel,
    powerPass, inGrind, a: state.athlete, rng: app.rng,
  });
  state.athlete = applyAttemptFatigue(data, state.athlete, result);
  const ego = inGrind && powerPass ? 1 : 0;
  const pInjury = injuryProbability(data, state.athlete, rel, ego, m.warmupQuality);
  if (app.rng() < pInjury) {
    state.athlete = applyInjury(data, state.athlete, lift);
    m.feed.push(`小拉伤：${data.meet.liftNames[lift]} 的健康系数下降，要休养 ${data.injury.recoveryDays} 天`);
  }
  m.result = result;
  m.attempts.push(result);
  m.flight = recordResult(m.flight, 'player', lift, result.success, result.weight);
  m.feed.push(`${state.athlete.name} ${result.weight}kg ${result.success ? '白灯' : '失败'}`);
  m.lightStep = 0;
  m.step = 'lights';
  app.persist();
  startLights(app);
}

function startLights(app: App): void {
  const m = meet(app);
  if (m.lightStep >= 3) return;
  app.schedule(() => {
    if (app.session.meet !== m || m.step !== 'lights') return;
    m.lightStep += 1;
    if (m.lightStep < 3) startLights(app);
  }, 420);
}

export function beginHold(app: App): void {
  const m = meet(app);
  if (m.step !== 'grind' || m.holding) return;
  m.holding = true;
  m.grindTicks = 0;
}

export function endHold(app: App): void {
  const m = meet(app);
  if (!m.holding || m.step !== 'grind') return;
  m.holding = false;
  const verdict = judgeGrind(app.data, m.grindTicks, m.stage!.window);
  app.toast(verdict === 'success' ? '顶住了！' : (verdict === 'early' ? '松手太早' : '撑过头，动作变形'));
  finish(app, verdict === 'success', true);
}

export function handleMeet(app: App, action: string, value: string): boolean {
  const { data, state } = app;
  const m = app.session.meet;
  if (!m) return false;
  const lift = liftOf(app);
  switch (action) {
    case 'meet-start':
      app.cancelSchedule();
      advanceEntry(app);
      return true;
    case 'to-report':
      m.weight = Math.max(m.weight, m.minWeight);
      m.stage = null;
      m.step = 'report';
      return true;
    case 'report-weight':
      m.weight = clamp(m.minWeight + Number(value), m.minWeight, m.minWeight + data.meet.step * 8);
      return true;
    case 'weight-step':
      m.weight = clamp(m.weight + (value === '+' ? data.meet.step : -data.meet.step), m.minWeight, m.minWeight + data.meet.step * 8);
      return true;
    case 'report-style':
      m.style = value as 'safe' | 'push';
      return true;
    case 'lift-go':
      m.stage = attemptStage(data, lift, m.weight, m.style, state.athlete);
      m.step = 'lift';
      app.schedule(() => resolveLift(app), 1100);
      return true;
    case 'lift-resolve':
      app.cancelSchedule();
      resolveLift(app);
      return true;
    case 'grind-release':
      finish(app, false, true);
      return true;
    case 'lights-next':
      app.cancelSchedule();
      m.step = 'attemptResult';
      return true;
    case 'next-entry':
      app.cancelSchedule();
      m.orderIdx += 1;
      advanceEntry(app);
      return true;
    case 'next-lift':
      if (m.liftIdx < data.meet.lifts.length - 1) {
        m.liftIdx += 1;
        m.number = 1;
        const next = liftOf(app);
        m.weight = m.opening[next];
        m.minWeight = m.opening[next];
        m.step = 'intro';
        prepareRound(app);
      } else {
        m.step = 'done';
      }
      return true;
    case 'record-attempt': {
      const best = Math.max(...m.attempts.filter((a) => a.lift === 'D').map((a) => a.success ? a.weight : 0), m.opening.D);
      const rel = (best + data.meet.step) / (state.athlete.healthFactor.D * 120);
      const extra: AttemptResult = finishAttempt(data, {
        lift: 'D', number: 4, weight: best + data.meet.step, style: 'push', relativeLoad: clamp(rel, 0.8, 1.2),
        powerPass: app.rng() < 0.55, inGrind: true, a: state.athlete, rng: app.rng,
      });
      m.attempts.push(extra);
      m.flight = recordResult(m.flight, 'player', 'D', extra.success, extra.weight);
      m.feed.push(`破纪录第四把 ${extra.weight}kg · ${extra.success ? '白灯！' : '失败'}`);
      m.fourth = true;
      app.toast(extra.success ? '第四把白灯，全场沸腾' : '第四把没起来，观众还是给了掌声');
      return true;
    }
    case 'settle': {
      const totals = m.flight.filter((e) => !e.isPlayer).map(totalOf);
      const result = settleMeet(data, state, m.attempts, totals);
      app.state = applyMeetResult(data, state, result);
      app.session.meet = null;
      app.persist();
      app.toast(result.champion ? `谢菲尔德冠军！总成绩 ${result.total}kg，第 1 名`
        : result.bombed ? '炸项：没有总成绩' : `总成绩 ${result.total}kg，第 ${result.rank} 名`);
      return true;
    }
    default:
      return false;
  }
}

function resolveLift(app: App): void {
  const m = meet(app);
  if (m.step !== 'lift') return;
  if (m.stage?.inGrind) {
    m.step = 'grind';
    return;
  }
  finish(app, m.stage?.easyPass ?? false, false);
}
