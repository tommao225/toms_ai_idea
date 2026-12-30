import type { Athlete, DayLog, GameData, Lift, Plan } from './types.ts';
import { barSpeedLabel, computeLeverage, readiness } from './model.ts';
import { clamp, round } from './rng.ts';

export interface DayContext {
  keyDay: boolean;
  keyChoice: 'advance' | 'backoff' | null;
  extra: 'rest' | 'extra' | null;
  deload: boolean;
  taper: boolean;
  eventId: string | null;
  rng: () => number;
}

export function defaultPlan(data: GameData, goal: string): Plan {
  return {
    goal,
    mainLift: 'S',
    intensity: 'medium',
    volume: 'mid',
    assistance: 'hypertrophy',
    diet: 'maintain',
  };
}

export function trainability(data: GameData, lift: Lift | string, a: Athlete): number {
  const L = (lift === 'S' || lift === 'B' || lift === 'D') ? lift : 'S';
  return data.training.baseTrain * computeLeverage(data, L, a.ratios);
}

export function dailySignal(data: GameData, a: Athlete, lift: Lift, rng: () => number): { barSpeed: string; feel: string } {
  const r = readiness(data, a);
  const feel = r > 0.78 ? '今天状态很顶' : r > 0.6 ? '状态尚可比' : r > 0.42 ? '有点沉' : '身体发沉';
  return { barSpeed: barSpeedLabel(data, lift, a, rng), feel };
}

function bump(value: number, delta: number, cap: number): number {
  return round(clamp(value + delta, 0, cap), 2);
}

export function applyDay(data: GameData, a: Athlete, plan: Plan, ctx: DayContext): { athlete: Athlete; log: DayLog } {
  const tr = data.training;
  const cap = data.attributes.attributeCap;
  const intensity = tr.intensity[plan.intensity];
  const volume = tr.volume[plan.volume];
  const goal = tr.goals[plan.goal];
  const diet = tr.diet[plan.diet];
  const assist = tr.assistance[plan.assistance];
  const key = ctx.keyDay && ctx.keyChoice ? tr.keyDay[ctx.keyChoice] : { stimulus: 1, fatigue: 1, ego: 0 };
  const extra = ctx.extra ? tr.extra[ctx.extra] : { stimulus: 0, fatigue: 0, fatigueClear: 0 };
  const event = ctx.eventId ? tr.events.find((e: any) => e.id === ctx.eventId) : null;
  const lift: Lift = plan.mainLift === 'S' || plan.mainLift === 'B' || plan.mainLift === 'D' ? plan.mainLift : 'S';
  const isTraining = plan.mainLift !== 'rest';
  const taperMul = ctx.taper ? tr.taper.stimulus : 1;
  const deloadMul = ctx.deload ? tr.deload.fitness : 1;
  const clearBoost = (ctx.deload ? tr.deload.fatigueClear : 1) * (ctx.taper ? tr.taper.fatigueClear : 1);

  const stimulus = intensity.stimulus * volume * goal.fitness * key.stimulus * taperMul * deloadMul
    * (isTraining ? 1 : 0) * (event ? 1 + event.stimulus : 1) * (ctx.extra === 'rest' ? 0 : 1)
    * (ctx.extra === 'extra' ? extra.stimulus : 1);
  const recovery = 1 + a.workCapacity / 200;
  const dFitness = tr.mainGain.fitness * stimulus * trainability(data, lift, a) * recovery - data.attributes.fitnessDecay * 0.5;
  const load = intensity.fatigue * volume * key.fatigue * (ctx.taper ? 0.4 : 1) * (ctx.deload ? 0.3 : 1)
    * (isTraining ? 1 : 0) + (ctx.extra === 'extra' ? extra.fatigue : 0);
  const fc = data.attributes.fatigueClear;
  const clear = fc.base * (1 + a.workCapacity * fc.perWorkCapacity)
    * diet.fatigueClear * goal.fatigueClear * clearBoost
    + (ctx.extra === 'rest' ? (extra as any).fatigueClear : 0);
  const dFatigue = tr.mainGain.fatigue * load - clear;

  const next: Athlete = {
    ...a,
    ratios: { ...a.ratios },
    appearance: { ...a.appearance },
    healthFactor: { ...a.healthFactor },
    fatigueLifts: { ...a.fatigueLifts },
    injury: { ...a.injury },
    fitness: bump(a.fitness, dFitness, cap),
    fatigue: bump(a.fatigue, dFatigue, cap),
    technique: bumpMap(a.technique, lift, isTraining ? tr.mainGain.technique * intensity.technique * volume * goal.technique * key.stimulus : 0, cap),
    neural: bump(a.neural, isTraining ? tr.mainGain.neural * stimulus * goal.technique : 0, cap),
    bodyWeight: round(clamp(a.bodyWeight + diet.weight, 40, 200), 2),
    nerves: bump(a.nerves + (event?.nerves ?? 0) - 0.4, 0, cap),
  };
  const target = assist.target as keyof Athlete;
  (next as any)[target] = bump((next as any)[target], assist.gain * (target === 'muscle' ? goal.muscle * diet.muscleEff : goal.muscle / 1.2), cap);
  next.fatigue = bump(next.fatigue, assist.fatigue, cap);
  next.fatigueLifts[lift] = bump(a.fatigueLifts[lift] + (isTraining ? tr.mainGain.liftFatigue * load : 0) - clear * 0.5, 0, cap);
  if (next.injury.daysLeft > 0) {
    next.injury.daysLeft -= 1;
    if (next.injury.daysLeft === 0 && next.injury.lift) {
      next.healthFactor[next.injury.lift] = 1;
      next.injury.lift = null;
    }
  }

  const liftName = data.meet.liftNames[lift];
  const mainText = isTraining ? `${liftName} ${Math.round(intensity.pct * 100)}%` : '休息';
  const signal = dailySignal(data, next, lift, ctx.rng);
  const log: DayLog = {
    day: 0,
    text: `${mainText} · ${tr.assistance[plan.assistance].target} 辅助 · ${plan.diet}`,
    barSpeed: signal.barSpeed,
    feel: signal.feel,
    event: event ? event.text : null,
  };
  return { athlete: next, log };
}

function bumpMap(map: Record<Lift, number>, lift: Lift, delta: number, cap: number): Record<Lift, number> {
  return { ...map, [lift]: bump(map[lift], delta, cap) };
}
