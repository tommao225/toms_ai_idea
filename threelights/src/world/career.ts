import type { Athlete, GameData, GameState, Lift, MeetResult, Ratios, AttemptResult } from './types.ts';
import { initialBodyWeight, LIFTS } from './model.ts';
import { clamp, round } from './rng.ts';

export interface NewAthleteOptions {
  name: string;
  height: number;
  ratios: Ratios;
  appearance: { skin: number; hair: number; kit: number };
}

export function createAthlete(data: GameData, opts: NewAthleteOptions): Athlete {
  const s = data.attributes.start;
  return {
    name: opts.name || '无名选手',
    height: opts.height,
    ratios: { ...opts.ratios },
    appearance: { ...opts.appearance },
    bodyWeight: initialBodyWeight(data, opts.height),
    muscle: s.muscle,
    neural: s.neural,
    mobility: s.mobility,
    stability: s.stability,
    workCapacity: s.workCapacity,
    technique: { ...s.technique },
    healthFactor: { ...s.healthFactor },
    fitness: s.fitness,
    fatigue: s.fatigue,
    fatigueLifts: { ...s.fatigueLifts },
    nerves: s.nerves,
    dehydration: s.dehydration,
    experience: 0,
    injury: { lift: null, daysLeft: 0 },
    weightClass: findWeightClass(data, initialBodyWeight(data, opts.height)).name,
  };
}

export function findWeightClass(data: GameData, bw: number): { max: number; name: string } {
  return data.events.weightClasses.find((c: any) => bw <= c.max) ?? data.events.weightClasses.at(-1);
}

export function tierById(data: GameData, id: string): any {
  return data.events.tiers.find((t: any) => t.id === id) ?? data.events.tiers[0];
}

export function standardFor(data: GameData, tierId: string, bw: number): number {
  const s = tierById(data, tierId).standard;
  return Math.round(s.base + s.perKg * (bw - 70));
}

export function createGameState(data: GameData, athlete: Athlete, seed: number): GameState {
  return {
    version: 1,
    phase: 'hub',
    athlete,
    day: 0,
    cycleDay: 0,
    cycleGoal: 'strength',
    plan: null,
    tierId: data.events.tiers[0].id,
    meetCount: 0,
    history: [],
    seed,
    bestTotal: 0,
    unlocks: [],
    champion: false,
    lastResult: null,
  };
}

export function bestLifts(attempts: AttemptResult[]): Record<Lift, number> {
  const best: Record<Lift, number> = { S: 0, B: 0, D: 0 };
  for (const a of attempts) if (a.success) best[a.lift] = Math.max(best[a.lift], a.weight);
  return best;
}

export function settleMeet(
  data: GameData,
  state: GameState,
  attempts: AttemptResult[],
  opponentTotals: number[],
): MeetResult {
  const best = bestLifts(attempts);
  const bombed = LIFTS.some((L) => best[L] === 0);
  const total = bombed ? 0 : LIFTS.reduce((s, L) => s + best[L], 0);
  const rank = 1 + opponentTotals.filter((t) => t > total).length;
  const standard = standardFor(data, state.tierId, state.athlete.bodyWeight);
  const tier = tierById(data, state.tierId);
  const final = data.events.final;
  const champion = !bombed && !!final && final.condition === 'rank1'
    && tier.id === final.tierId && rank === 1;
  return {
    tierId: state.tierId,
    total,
    rank,
    standard,
    qualified: !bombed && total >= standard && tier.qualifiesTo !== null,
    champion,
    attempts: [...attempts],
    best,
    bombed,
  };
}

export function applyMeetResult(data: GameData, state: GameState, result: MeetResult): GameState {
  const tier = tierById(data, state.tierId);
  const unlocks = [...state.unlocks];
  let tierId = state.tierId;
  if (result.qualified && tier.qualifiesTo) {
    tierId = tier.qualifiesTo;
    if (tier.unlock && !unlocks.includes(tier.unlock)) unlocks.push(tier.unlock);
  }
  if (result.champion && data.events.final?.title && !unlocks.includes(data.events.final.title)) {
    unlocks.push(data.events.final.title);
  }
  const a = state.athlete;
  return {
    ...state,
    phase: 'result',
    athlete: {
      ...a,
      experience: a.experience + 1,
      fatigue: clamp(a.fatigue + 8, 0, 100),
      nerves: clamp(a.nerves * 0.9, 0, 100),
    },
    tierId,
    meetCount: state.meetCount + 1,
    history: [...state.history, result],
    bestTotal: Math.max(state.bestTotal, result.total),
    unlocks,
    champion: state.champion === true || result.champion,
    lastResult: result,
    cycleDay: 0,
    day: state.day + 1,
  };
}

export function opponentTotal(data: GameData, opponent: any, meetCount: number): number {
  const growth = 1 + opponent.growth * Math.min(meetCount, data.opponents.meetCountGrowthCap);
  return round(opponent.total * growth, 0);
}
