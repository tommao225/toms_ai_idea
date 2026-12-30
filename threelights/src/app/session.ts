import type { AttemptResult, DayLog, GameData, GameState, Lift, Plan, Ratios } from '../world/types.ts';
import type { FlightEntry } from '../world/timeline.ts';
import { effectiveAvailable } from '../world/meet.ts';

export type MeetStep = 'intro' | 'warmup' | 'report' | 'lift' | 'grind' | 'lights' | 'attemptResult' | 'opponent' | 'liftEnd' | 'done';

export interface MeetSession {
  flight: FlightEntry[];
  liftIdx: number;
  number: number;
  order: FlightEntry[];
  orderIdx: number;
  step: MeetStep;
  opening: Record<Lift, number>;
  weight: number;
  minWeight: number;
  style: 'safe' | 'push';
  stage: { relativeLoad: number; inGrind: boolean; easyPass: boolean; window: { start: number; end: number } } | null;
  result: AttemptResult | null;
  grindTicks: number;
  holding: boolean;
  warmupSets: number;
  warmupQuality: number;
  attempts: AttemptResult[];
  changes: string[];
  feed: string[];
  goal: 'rank' | 'standard' | 'record';
  fourth: boolean;
  opponentNote: string;
  lightStep: number;
}

export interface Session {
  toast: string;
  create: { name: string; height: number; ratios: Ratios; appearance: { skin: number; hair: number; kit: number } };
  cycle: {
    goal: string; plan: Plan | null; week: number; logs: DayLog[];
    keyPending: boolean; keyChoice: 'advance' | 'backoff' | null; extra: 'rest' | 'extra' | null;
  };
  pre: { goal: 'rank' | 'standard' | 'record'; classIdx: number; cut: string; opening: Record<Lift, number>; weighed: boolean; failed: boolean };
  meet: MeetSession | null;
}

export function suggestedOpening(data: GameData, state: GameState): Record<Lift, number> {
  const lifts: Lift[] = ['S', 'B', 'D'];
  const out = {} as Record<Lift, number>;
  for (const L of lifts) {
    const v = effectiveAvailable(data, L, state.athlete, 'safe') * data.meet.openingLoad;
    out[L] = Math.max(data.meet.minWeight, Math.round(v / data.meet.step) * data.meet.step);
  }
  return out;
}

export function createSession(data: GameData, state: GameState): Session {
  const ant = data.anthropometry;
  const opening = suggestedOpening(data, state);
  return {
    toast: '',
    create: {
      name: '', height: ant.height.default,
      ratios: { ...ant.defaultRatios } as Ratios,
      appearance: { skin: 0, hair: 0, kit: 0 },
    },
    cycle: { goal: 'strength', plan: null, week: 0, logs: [], keyPending: false, keyChoice: null, extra: null },
    pre: { goal: 'standard', classIdx: 0, cut: 'none', opening, weighed: false, failed: false },
    meet: null,
  };
}
