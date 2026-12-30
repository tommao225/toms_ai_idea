import type { GameData, GameState, Lift } from './types.ts';
import { LIFTS } from './model.ts';
import { opponentsForTier, opponentTotalFor } from './opponents.ts';
import { clamp, round } from './rng.ts';

export interface FlightEntry {
  id: string;
  name: string;
  isPlayer: boolean;
  trait: string;
  legend: boolean;
  nation: string | null;
  capacity: Record<Lift, number>;
  weights: Record<Lift, number[]>;
  best: Record<Lift, number>;
  bombed: boolean;
}

function stepWeight(data: GameData, value: number): number {
  return Math.max(data.meet.minWeight, Math.round(value / data.meet.step) * data.meet.step);
}

export function buildFlight(data: GameData, state: GameState, opening: Record<Lift, number>): FlightEntry[] {
  const entries: FlightEntry[] = [];
  for (const o of opponentsForTier(data, state)) {
    const total = opponentTotalFor(data, o, state);
    const capacity = {} as Record<Lift, number>;
    const weights = {} as Record<Lift, number[]>;
    for (const L of LIFTS) {
      capacity[L] = total * o.ratio[L];
      weights[L] = [
        stepWeight(data, capacity[L] * 0.9 * o.aggression),
        stepWeight(data, capacity[L] * 0.97 * o.aggression),
        stepWeight(data, capacity[L] * 1.02 * o.aggression),
      ];
    }
    entries.push({
      id: o.id, name: o.name, isPlayer: false, trait: o.trait,
      legend: o.standardFactor !== undefined, nation: o.nation ?? null,
      capacity, weights, best: { S: 0, B: 0, D: 0 }, bombed: false,
    });
  }
  entries.push({
    id: 'player', name: state.athlete.name, isPlayer: true, trait: '你', legend: false, nation: null,
    capacity: { S: 0, B: 0, D: 0 },
    weights: {
      S: [opening.S, opening.S, opening.S],
      B: [opening.B, opening.B, opening.B],
      D: [opening.D, opening.D, opening.D],
    },
    best: { S: 0, B: 0, D: 0 }, bombed: false,
  });
  return entries;
}

export function orderForAttempt(data: GameData, flight: FlightEntry[], lift: Lift, number: number): FlightEntry[] {
  return flight
    .filter((e) => !e.bombed)
    .slice()
    .sort((a, b) => a.weights[lift][number - 1] - b.weights[lift][number - 1] || (a.isPlayer ? 1 : -1));
}

export function applyOpponentChanges(
  data: GameData, flight: FlightEntry[], lift: Lift, number: number, playerBest: number, rng: () => number,
): { flight: FlightEntry[]; changes: string[] } {
  const changes: string[] = [];
  const next = flight.map((e) => ({ ...e, weights: { S: [...e.weights.S], B: [...e.weights.B], D: [...e.weights.D] } }));
  for (const e of next) {
    if (e.isPlayer || number < 2) continue;
    const behind = playerBest > 0 && e.best[lift] + e.capacity[lift] * 0.1 < playerBest;
    const delta = behind ? data.meet.opponentStep * 2 : data.meet.opponentStep * (0.5 + rng());
    e.weights[lift][number - 1] = stepWeight(data, Math.max(e.weights[lift][number - 1] + delta, e.weights[lift][number - 2] + data.meet.step));
    if (behind) changes.push(`${e.name} 临时改把，加到 ${e.weights[lift][number - 1]}kg`);
  }
  return { flight: next, changes };
}

export function opponentAttempt(
  data: GameData, entry: FlightEntry, lift: Lift, number: number, rng: () => number,
): { success: boolean; weight: number } {
  const weight = entry.weights[lift][number - 1];
  const rel = weight / Math.max(1, entry.capacity[lift]);
  const p = clamp(0.95 - (rel - 0.88) * 5 + (rng() - 0.5) * data.meet.opponentAttemptNoise * 2, 0.05, 0.98);
  return { success: rng() < p, weight };
}

export function recordResult(flight: FlightEntry[], id: string, lift: Lift, success: boolean, weight: number): FlightEntry[] {
  return flight.map((e) => {
    if (e.id !== id) return e;
    return { ...e, best: { ...e.best, [lift]: success ? Math.max(e.best[lift], weight) : e.best[lift] } };
  });
}

export function totalOf(entry: FlightEntry): number {
  if (LIFTS.some((L) => entry.best[L] === 0)) return 0;
  return round(LIFTS.reduce((s, L) => s + entry.best[L], 0), 1);
}

export function remainingBeforePlayer(data: GameData, order: FlightEntry[]): number {
  const idx = order.findIndex((e) => e.isPlayer);
  return idx < 0 ? 0 : idx;
}

export function warmupSets(data: GameData, remaining: number): number {
  const w = data.meet.warmup;
  return Math.min(w.sets, Math.max(1, Math.round(remaining * w.peoplePerSet)));
}
