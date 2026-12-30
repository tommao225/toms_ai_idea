import type { Athlete, GameData, Lift, Ratios } from './types.ts';
import { clamp, round } from './rng.ts';

export const LIFTS: Lift[] = ['S', 'B', 'D'];

export function ratioBounds(data: GameData, key: keyof Ratios): { min: number; max: number } {
  const e = data.anthropometry.extreme[key];
  const m = data.anthropometry.margin;
  return { min: e.min - m, max: e.max + m };
}

export function computeLeverage(data: GameData, lift: Lift, ratios: Ratios): number {
  const ant = data.anthropometry;
  let v = 1;
  for (const [key, coef] of Object.entries(ant.leverage[lift])) {
    const r = key as keyof Ratios;
    v += (coef as number) * (ratios[r] - ant.reference[r]);
  }
  v = clamp(v, ant.clamp.min, ant.clamp.max);
  return round(clamp(v, ant.outputBand.min, ant.outputBand.max), 3);
}

export function leverageAll(data: GameData, ratios: Ratios): Record<Lift, number> {
  return {
    S: computeLeverage(data, 'S', ratios),
    B: computeLeverage(data, 'B', ratios),
    D: computeLeverage(data, 'D', ratios),
  };
}

export function bodyTypeLabel(data: GameData, ratios: Ratios): string {
  for (const label of data.anthropometry.labels) {
    const when = label.when ?? {};
    if (!when.key) return label.text;
    const v = ratios[when.key as keyof Ratios];
    if (when.min !== undefined && v >= when.min) return label.text;
    if (when.max !== undefined && v <= when.max) return label.text;
  }
  return '均衡型';
}

export function initialBodyWeight(data: GameData, height: number): number {
  return round(data.attributes.bmi * (height / 100) ** 2, 1);
}

export function techniqueMult(data: GameData, technique: number): number {
  const t = data.attributes.techniqueMult;
  return t.base + t.per * technique;
}

export function growth(data: GameData, lift: Lift, a: Athlete): number {
  const g = data.attributes.growth;
  const w = data.attributes.weights[lift];
  return 1 + g.musclePer * (a.muscle - 20) * w.muscle + g.neuralPer * (a.neural - 20) * w.neural;
}

export function strength(data: GameData, lift: Lift, a: Athlete): number {
  return data.attributes.base[lift]
    * computeLeverage(data, lift, a.ratios)
    * growth(data, lift, a)
    * techniqueMult(data, a.technique[lift])
    * a.healthFactor[lift];
}

export function strengthAll(data: GameData, a: Athlete): Record<Lift, number> {
  return { S: strength(data, 'S', a), B: strength(data, 'B', a), D: strength(data, 'D', a) };
}

export function readiness(data: GameData, a: Athlete): number {
  const r = data.attributes.readiness;
  return clamp((a.fitness - a.fatigue + r.offset) / r.divisor, 0, 1);
}

export function nerveEffect(data: GameData, a: Athlete): number {
  const n = data.attributes.nerve;
  const t = clamp((a.nerves - n.calmPerExperience * a.experience) / 100, 0, 1);
  return round(n.effectMax - (n.effectMax - n.effectMin) * t, 4);
}

export function available(data: GameData, lift: Lift, a: Athlete): number {
  const m = data.attributes.readinessMult;
  const readinessMult = m.base + m.per * readiness(data, a);
  const cutMult = 1 - data.attributes.cut.perDehydration * a.dehydration;
  const nerveMult = 1 + nerveEffect(data, a);
  return strength(data, lift, a) * readinessMult * cutMult * nerveMult;
}

export function availableAll(data: GameData, a: Athlete): Record<Lift, number> {
  return { S: available(data, 'S', a), B: available(data, 'B', a), D: available(data, 'D', a) };
}

export function barSpeedLabel(data: GameData, lift: Lift, a: Athlete, rng: () => number): string {
  const speed = clamp(1 - (a.fatigue + a.fatigueLifts[lift]) / 160 + (rng() - 0.5) * 0.18, 0.15, 1.1);
  if (speed > 0.82) return '杠速飞快';
  if (speed > 0.62) return '杠速正常';
  if (speed > 0.42) return '杠速偏慢';
  return '杠速很沉';
}
