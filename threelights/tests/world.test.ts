import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData, makeAthlete } from './helpers.ts';
import {
  computeLeverage, ratioBounds, initialBodyWeight, strength, available, readiness,
  techniqueMult, growth, leverageAll, bodyTypeLabel,
} from '../src/world/model.ts';
import { applyDay, defaultPlan, trainability } from '../src/world/training.ts';
import {
  techFaultProb, judgeLights, grindWindow, judgeGrind, attemptStage,
  finishAttempt, warmupQuality, injuryProbability, applyInjury, effectiveAvailable, faultReason,
} from '../src/world/meet.ts';
import { buildFlight, orderForAttempt, applyOpponentChanges, totalOf, warmupSets, opponentAttempt } from '../src/world/timeline.ts';
import { createAthlete, createGameState, settleMeet, applyMeetResult, standardFor, findWeightClass } from '../src/world/career.ts';
import { normalizeSave, loadGame, saveGame } from '../src/world/save.ts';
import { opponentsForTier, opponentTotalFor, isLegend } from '../src/world/opponents.ts';
import { makeRng } from '../src/world/rng.ts';

const data = loadData();
const rng = () => 0.5;

function near(actual: number, expected: number, tol = 0.06): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} 应接近 ${expected}`);
}

test('形态：区间、杠杆方向与输出带', () => {
  assert.deepEqual(ratioBounds(data, 'arm'), { min: 0.39, max: 0.50 });
  const def = data.anthropometry.defaultRatios;
  assert.equal(computeLeverage(data, 'B', def), 1);
  assert.equal(computeLeverage(data, 'S', def), 1);
  assert.equal(computeLeverage(data, 'D', def), 1);
  const longArm = { ...def, arm: 0.47 };
  assert.equal(computeLeverage(data, 'B', longArm), 0.94);
  assert.equal(computeLeverage(data, 'D', longArm), 1.054);
  const all = leverageAll(data, { arm: 0.50, leg: 0.43, torso: 0.35, shoulder: 0.26 });
  for (const v of Object.values(all)) assert.ok(v >= 0.9 && v <= 1.1, `杠杆 ${v} 越出输出带`);
  assert.equal(bodyTypeLabel(data, longArm), '长臂型');
});

test('复算例子：开局普通人与练后卧推、比赛日可用力量', () => {
  near(initialBodyWeight(data, 180), 71.3, 0.05);
  const a = makeAthlete(data);
  near(strength(data, 'B', a), 32.9);
  near(strength(data, 'D', a), 73.8);
  assert.equal(growth(data, 'B', a), 1);
  assert.equal(techniqueMult(data, 20), 1);
  const trained = makeAthlete(data, { muscle: 60, neural: 50, technique: { S: 20, B: 40, D: 20 } });
  near(growth(data, 'B', trained), 1.64, 0.001);
  near(techniqueMult(data, 40), 1.1, 0.001);
  near(strength(data, 'B', trained), 59.4);
  const meetDay = makeAthlete(data, {
    muscle: 60, neural: 50, technique: { S: 20, B: 40, D: 20 },
    fitness: 90, fatigue: 10, dehydration: 0.05, nerves: 62.5,
  });
  near(readiness(data, meetDay), 0.9, 0.001);
  near(available(data, 'B', meetDay), 53.9);
});

test('训练日：纯函数、有增量、只给代理信号', () => {
  const a = makeAthlete(data);
  const plan = defaultPlan(data, 'strength');
  const ctx = { keyDay: false, keyChoice: null, extra: null, deload: false, taper: false, eventId: null, rng };
  const out = applyDay(data, a, plan, ctx);
  assert.equal(a.fitness, 40, '原对象不应被改');
  assert.ok(out.athlete.fitness > a.fitness, '训练应涨体能');
  assert.ok(out.athlete.technique.S > a.technique.S, '主项应涨技术');
  assert.ok(out.athlete.muscle > a.muscle, '辅助应涨肌肉量');
  assert.ok(out.log.barSpeed.length > 0 && out.log.feel.length > 0, '应给代理信号');
  assert.ok(!JSON.stringify(out.log).includes('fitness'), '日志不应泄漏真实数值');
  assert.ok(trainability(data, 'B', a) > 0);
  const taper = applyDay(data, a, plan, { ...ctx, taper: true });
  assert.ok(taper.athlete.fatigue < out.athlete.fatigue, 'taper 清疲劳更多');
  const deload = applyDay(data, a, plan, { ...ctx, deload: true });
  assert.ok(deload.athlete.fitness < out.athlete.fitness, '减载刺激更少');
});

test('比赛双轴：力量轴分区、蓄力窗口、三灯与归因', () => {
  const a = makeAthlete(data);
  const avail = effectiveAvailable(data, 'B', a, 'safe');
  const easy = attemptStage(data, 'B', avail * 0.9, 'safe', a);
  assert.equal(easy.easyPass, true);
  assert.equal(easy.inGrind, false);
  const grind = attemptStage(data, 'B', avail * 1.0, 'safe', a);
  assert.equal(grind.inGrind, true);
  const tooHeavy = attemptStage(data, 'B', avail * 1.2, 'safe', a);
  assert.ok(tooHeavy.relativeLoad > 1.03);
  const w = grindWindow(data, 'safe', 1.0);
  assert.ok(w.start < w.end);
  assert.equal(judgeGrind(data, (w.start + w.end) / 2, w), 'success');
  assert.equal(judgeGrind(data, w.start - 5, w), 'early');
  assert.equal(judgeGrind(data, w.end + 5, w), 'late');
  const passed = finishAttempt(data, {
    lift: 'B', number: 1, weight: 30, style: 'safe', relativeLoad: 0.9,
    powerPass: true, inGrind: false, a, rng,
  });
  assert.equal(passed.lights.length, 3);
  assert.ok(passed.success);
  const powerFail = finishAttempt(data, {
    lift: 'B', number: 2, weight: 60, style: 'push', relativeLoad: 1.3,
    powerPass: false, inGrind: false, a, rng,
  });
  assert.equal(powerFail.reds, 3);
  assert.equal(powerFail.success, false);
  const techFail = finishAttempt(data, {
    lift: 'B', number: 3, weight: 30, style: 'push', relativeLoad: 0.95,
    powerPass: true, inGrind: false, a, rng: () => 0.01,
  });
  assert.ok(techFail.reds >= 2, '高犯规概率下应吃红灯');
  assert.ok(techFail.reason && techFail.reason.length > 0, '红灯必须可归因');
});

test('概率单调与伤病持续', () => {
  const a = makeAthlete(data);
  assert.ok(techFaultProb(data, 'B', a, 1.0, 'push') > techFaultProb(data, 'B', a, 0.9, 'safe'));
  assert.ok(judgeLights(data, 0, rng).every(Boolean));
  assert.equal(warmupQuality(data, 8), 1);
  assert.ok(injuryProbability(data, a, 1.2, 1, 0) > injuryProbability(data, a, 0.9, 0, 1));
  const hurt = applyInjury(data, a, 'S');
  assert.equal(hurt.healthFactor.S, data.injury.healthFactor);
  assert.ok(hurt.injury.daysLeft > 0);
  assert.equal(strength(data, 'S', hurt) < strength(data, 'S', a), true);
});

test('红灯原因归因到最弱环节', () => {
  const a = makeAthlete(data);
  assert.match(faultReason(data, 'B', { ...a, mobility: 20 }, 0.95), /柔韧/);
  assert.match(faultReason(data, 'B', { ...a, nerves: 90 }, 0.95), /紧张/);
  const strong = { ...a, mobility: 90, stability: 90, technique: { S: 90, B: 90, D: 90 }, nerves: 0 };
  assert.match(faultReason(data, 'B', strong, 1.02), /负荷/);
});

test('航班：按重量排序、改把跳变、炸项无总成绩', () => {
  const a = makeAthlete(data);
  const state = createGameState(data, a, 7);
  const flight = buildFlight(data, state, { S: 60, B: 40, D: 80 });
  assert.equal(flight.length, 4);
  const order = orderForAttempt(data, flight, 'S', 1);
  assert.ok(order.length === 4);
  for (let i = 1; i < order.length; i++) {
    assert.ok(order[i].weights.S[0] >= order[i - 1].weights.S[0], '出场应按重量升序');
  }
  const changed = applyOpponentChanges(data, flight, 'S', 2, 999, makeRng(3));
  assert.ok(changed.changes.length >= 1, '落后时应改把');
  assert.ok(changed.flight.filter((e) => !e.isPlayer).every((e) => e.weights.S[1] >= e.weights.S[0] + data.meet.step));
  const first = opponentAttempt(data, flight[0], 'S', 1, makeRng(5));
  assert.equal(first.success, true, '对手首把相对负荷低，应有较高成功率');
  const bombed = { ...flight[0], best: { S: 0, B: 0, D: 0 } };
  assert.equal(totalOf(bombed), 0);
  assert.ok(warmupSets(data, 3) >= 1);
});

test('生涯：达标线、结算、晋级与存档兼容', () => {
  const a = createAthlete(data, {
    name: '小力', height: 175, ratios: { ...data.anthropometry.defaultRatios },
    appearance: { skin: 0, hair: 1, kit: 2 },
  });
  assert.equal(findWeightClass(data, a.bodyWeight).name, '74kg级');
  assert.ok(standardFor(data, 'local', a.bodyWeight) > 0);
  const state = createGameState(data, a, 11);
  const mk = (lift: any, w: number) => ({ lift, weight: w, success: true });
  const attempts: any = [mk('S', 90), mk('B', 60), mk('D', 110)];
  const result = settleMeet(data, state, attempts, [232, 266, 255]);
  assert.equal(result.total, 260);
  assert.equal(result.rank, 2);
  assert.equal(result.bombed, false);
  assert.equal(result.qualified, true);
  const next = applyMeetResult(data, state, result);
  assert.equal(next.tierId, 'national');
  assert.equal(next.meetCount, 1);
  assert.equal(next.athlete.experience, 1);
  assert.ok(next.unlocks.length > 0);
  const bomb = settleMeet(data, state, [mk('B', 60)], [232]);
  assert.equal(bomb.total, 0);
  assert.equal(bomb.bombed, true);

  const raw = { ...next, customField: 'keep', athlete: { ...next.athlete, customNested: 42 } };
  const norm = normalizeSave(data, raw);
  assert.equal((norm as any).customField, 'keep');
  assert.equal((norm as any).athlete.customNested, 42);
  const partial = normalizeSave(data, { athlete: { name: '老档' }, phase: 'hub' });
  assert.equal(partial?.athlete.fitness, data.attributes.start.fitness);
  assert.deepEqual(partial?.history, []);
  assert.equal(normalizeSave(data, null), null);
  const store: any = { v: null as string | null, getItem() { return this.v; }, setItem(_k: string, v: string) { this.v = v; } };
  saveGame(store, next);
  assert.equal(loadGame(store, data)?.athlete.name, '小力');
  store.v = '{坏档';
  assert.equal(loadGame(store, data), null);
});

test('终局：五档阶梯、按档对手池、明星缩放与夺冠判定', () => {
  const a = createAthlete(data, {
    name: '小力', height: 175, ratios: { ...data.anthropometry.defaultRatios },
    appearance: { skin: 0, hair: 0, kit: 0 },
  });
  const base = createGameState(data, a, 7);
  assert.deepEqual(data.events.tiers.map((t: any) => t.id), ['local', 'national', 'continental', 'worlds', 'sheffield']);
  assert.equal(data.events.final.tierId, 'sheffield');
  assert.equal(data.events.final.condition, 'rank1');

  const expected: [string, number][] = [
    ['local', 0], ['national', 0], ['continental', 2], ['worlds', 3], ['sheffield', 4],
  ];
  for (const [tierId, legends] of expected) {
    const st = { ...base, tierId };
    const tier = data.events.tiers.find((t: any) => t.id === tierId);
    const pool = opponentsForTier(data, st);
    assert.equal(pool.length, tier.flightSize, `${tierId} 池人数`);
    assert.equal(pool.filter(isLegend).length, legends, `${tierId} 现实选手数`);
    const flight = buildFlight(data, st, { S: 100, B: 70, D: 130 });
    assert.equal(flight.length, tier.flightSize + 1);
    assert.equal(flight.filter((e) => e.legend).length, legends);
    assert.equal(new Set(pool.map((o) => o.id)).size, pool.length, `${tierId} 不应重复取人`);
  }

  const st = { ...base, tierId: 'sheffield' };
  const std = standardFor(data, 'sheffield', a.bodyWeight);
  const stars = opponentsForTier(data, st).filter(isLegend);
  assert.ok(stars.every((o) => o.nation && typeof o.standardFactor === 'number'));
  assert.equal(stars[0].standardFactor, 1.04, '终局应取系数最高的阵容');
  const total = opponentTotalFor(data, stars[0], st);
  assert.equal(total, Math.round(std * stars[0].standardFactor * 10) / 10, '明星总成绩＝达标线×系数×成长');
  assert.ok(total > standardFor(data, 'local', a.bodyWeight), '终局明星应显著强于起步对手');

  const mk = (lift: any, w: number) => ({ lift, weight: w, success: true });
  const attempts: any = [mk('S', 150), mk('B', 100), mk('D', 180)];
  const win = settleMeet(data, st, attempts, [total, 410, 405, 400]);
  assert.equal(win.rank, 1);
  assert.equal(win.champion, true, '谢菲尔德第 1 名应夺冠');
  assert.equal(win.qualified, false, '终局不再晋级');
  const lose = settleMeet(data, st, attempts, [500]);
  assert.equal(lose.champion, false, '非第 1 名不夺冠');
  const earlyWin = settleMeet(data, { ...base, tierId: 'worlds' }, attempts, [1]);
  assert.equal(earlyWin.champion, false, '只有终局档才判冠军');
  const next = applyMeetResult(data, st, win);
  assert.equal(next.champion, true);
  assert.ok(next.unlocks.includes(data.events.final.title));
  assert.equal(normalizeSave(data, { athlete: { name: '老档' }, phase: 'hub' })?.champion, false, '旧档补默认');
});

test('阶梯链：连续达标可从城市赛走到谢菲尔德并夺冠', () => {
  const a = createAthlete(data, {
    name: '小力', height: 175, ratios: { ...data.anthropometry.defaultRatios },
    appearance: { skin: 0, hair: 0, kit: 0 },
  });
  let st = createGameState(data, a, 3);
  const visited: string[] = [];
  for (let i = 0; i < 6; i++) {
    visited.push(st.tierId);
    const std = standardFor(data, st.tierId, st.athlete.bodyWeight);
    const each = Math.ceil(std / 3 / data.meet.step) * data.meet.step;
    const attempts: any = (['S', 'B', 'D'] as const).map((L) => ({ lift: L, weight: each, success: true }));
    const res = settleMeet(data, st, attempts, []);
    assert.ok(res.total >= std, `${st.tierId} 复算成绩应过达标线`);
    assert.equal(res.champion, st.tierId === data.events.final.tierId, '只有终局档夺冠');
    const from = st.tierId;
    st = applyMeetResult(data, st, res);
    if (st.tierId === from) break;
  }
  assert.deepEqual(visited, data.events.tiers.map((t: any) => t.id));
  assert.equal(st.tierId, data.events.final.tierId);
  assert.equal(st.champion, true);
  assert.ok(st.unlocks.includes(data.events.final.title));
});
