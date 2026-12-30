import type { GameData, GameState, Ratios } from './types.ts';
import { createAthlete, createGameState } from './career.ts';

export const SAVE_KEY = 'threelights.save.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaults(data: GameData): GameState {
  const ant = data.anthropometry;
  const athlete = createAthlete(data, {
    name: '无名选手', height: ant.height.default,
    ratios: { ...ant.defaultRatios } as Ratios,
    appearance: { skin: 0, hair: 0, kit: 0 },
  });
  return createGameState(data, athlete, 1);
}

export function normalizeSave(data: GameData, raw: any): GameState | null {
  if (!raw || typeof raw !== 'object' || !raw.athlete || typeof raw.athlete !== 'object') return null;
  const base = defaults(data);
  const a = raw.athlete;
  const merged: GameState = {
    ...base,
    ...raw,
    version: 1,
    athlete: {
      ...base.athlete,
      ...a,
      ratios: { ...base.athlete.ratios, ...(a.ratios ?? {}) },
      appearance: { ...base.athlete.appearance, ...(a.appearance ?? {}) },
      technique: { ...base.athlete.technique, ...(a.technique ?? {}) },
      healthFactor: { ...base.athlete.healthFactor, ...(a.healthFactor ?? {}) },
      fatigueLifts: { ...base.athlete.fatigueLifts, ...(a.fatigueLifts ?? {}) },
      injury: { ...base.athlete.injury, ...(a.injury ?? {}) },
    },
    history: Array.isArray(raw.history) ? raw.history : [],
    unlocks: Array.isArray(raw.unlocks) ? raw.unlocks : [],
    plan: raw.plan ?? null,
    champion: raw.champion === true,
    lastResult: raw.lastResult ?? null,
  };
  return merged;
}

export function loadGame(storage: StorageLike, data: GameData): GameState | null {
  const text = storage.getItem(SAVE_KEY);
  if (!text) return null;
  try {
    return normalizeSave(data, JSON.parse(text));
  } catch {
    return null;
  }
}

export function saveGame(storage: StorageLike, state: GameState): void {
  storage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function clearSave(storage: StorageLike): void {
  storage.setItem(SAVE_KEY, '');
}
