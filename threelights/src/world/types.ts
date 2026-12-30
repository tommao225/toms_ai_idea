export type Lift = 'S' | 'B' | 'D';
export type Phase = 'title' | 'create' | 'hub' | 'cycle' | 'pre' | 'meet' | 'result';
export type Json = Record<string, any>;

export interface GameData {
  anthropometry: Json;
  attributes: Json;
  training: Json;
  meet: Json;
  injury: Json;
  cuts: Json;
  events: Json;
  opponents: Json;
}

export interface Ratios {
  arm: number;
  leg: number;
  torso: number;
  shoulder: number;
}

export interface Athlete {
  name: string;
  height: number;
  ratios: Ratios;
  appearance: { skin: number; hair: number; kit: number };
  bodyWeight: number;
  muscle: number;
  neural: number;
  mobility: number;
  stability: number;
  workCapacity: number;
  technique: Record<Lift, number>;
  healthFactor: Record<Lift, number>;
  fitness: number;
  fatigue: number;
  fatigueLifts: Record<Lift, number>;
  nerves: number;
  dehydration: number;
  experience: number;
  injury: { lift: Lift | null; daysLeft: number };
  weightClass: string;
}

export interface Plan {
  goal: string;
  mainLift: Lift | 'assist' | 'rest';
  intensity: string;
  volume: string;
  assistance: string;
  diet: string;
}

export interface DayLog {
  day: number;
  text: string;
  barSpeed: string;
  feel: string;
  event: string | null;
}

export interface LightResult {
  lights: boolean[];
  reds: number;
  reason: string | null;
}

export interface AttemptResult {
  lift: Lift;
  number: number;
  weight: number;
  style: string;
  relativeLoad: number;
  inGrind: boolean;
  powerPass: boolean;
  lights: boolean[];
  reds: number;
  reason: string | null;
  success: boolean;
  barSpeed: number;
  fatigueCost: number;
}

export interface MeetResult {
  tierId: string;
  total: number;
  rank: number;
  standard: number;
  qualified: boolean;
  champion: boolean;
  attempts: AttemptResult[];
  best: Record<Lift, number>;
  bombed: boolean;
}

export interface GameState {
  version: number;
  phase: Phase;
  athlete: Athlete;
  day: number;
  cycleDay: number;
  cycleGoal: string;
  plan: Plan | null;
  tierId: string;
  meetCount: number;
  history: MeetResult[];
  seed: number;
  bestTotal: number;
  unlocks: string[];
  champion: boolean;
  lastResult: MeetResult | null;
}
