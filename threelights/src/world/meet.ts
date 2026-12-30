import type { Athlete, AttemptResult, GameData, Lift } from './types.ts';
import { available } from './model.ts';
import { chance, clamp, noise, round } from './rng.ts';

export function effectiveAvailable(data: GameData, lift: Lift, a: Athlete, style: string): number {
  return available(data, lift, a) * data.meet.style[style].strength;
}

export function techFaultProb(data: GameData, lift: Lift, a: Athlete, relativeLoad: number, style: string): number {
  const f = data.meet.techFault;
  const raw = f.base
    + f.loadPer * Math.max(0, relativeLoad - f.loadFrom)
    + f.fatiguePer * a.fatigue
    + f.nervesPer * a.nerves
    + f.mobilityPer * a.mobility
    + f.stabilityPer * a.stability
    + f.techniquePer * a.technique[lift];
  return clamp(raw * data.meet.style[style].fault, f.min, f.max);
}

export function faultReason(data: GameData, lift: Lift, a: Athlete, relativeLoad = 0.95): string {
  const gaps = [
    { text: '蹲幅不够 · 柔韧偏低', gap: 50 - a.mobility },
    { text: '未锁定 · 稳定不足', gap: 50 - a.stability },
    { text: '停顿不足 · 技术生疏', gap: 50 - a.technique[lift] },
    { text: '口令抢跑 · 太紧张', gap: a.nerves - 20 },
    { text: '杠位偏移 · 负荷压得太近', gap: (relativeLoad - 0.9) * 120 },
  ];
  gaps.sort((x, y) => y.gap - x.gap);
  return gaps[0].text;
}

export function judgeLights(data: GameData, prob: number, rng: () => number): boolean[] {
  return Array.from({ length: data.meet.judges }, () => !chance(rng, prob));
}

export function grindWindow(data: GameData, style: string, relativeLoad: number): { start: number; end: number } {
  const g = data.meet.grind;
  const w = g.windowWidth * data.meet.style[style].grindWidth * clamp(1.15 - (relativeLoad - 0.97) * 4, 0.6, 1.2);
  const center = g.windowCenter + (relativeLoad - 0.97) * 60;
  return { start: round(clamp(center - w / 2, 5, g.maxTicks - 5)), end: round(clamp(center + w / 2, 6, g.maxTicks)) };
}

export function judgeGrind(data: GameData, ticks: number, window: { start: number; end: number }): 'success' | 'early' | 'late' {
  if (ticks >= window.start && ticks <= window.end) return 'success';
  return ticks < window.start ? 'early' : 'late';
}

export function attemptStage(
  data: GameData, lift: Lift, weight: number, style: string, a: Athlete,
): { relativeLoad: number; inGrind: boolean; easyPass: boolean; window: { start: number; end: number } } {
  const rel = weight / effectiveAvailable(data, lift, a, style);
  const axis = data.meet.powerAxis;
  const inGrind = rel > axis.easy && rel <= axis.grind;
  return { relativeLoad: round(rel, 4), inGrind, easyPass: rel <= axis.easy, window: grindWindow(data, style, rel) };
}

export function barSpeed(data: GameData, relativeLoad: number, rng: () => number): number {
  return round(clamp(1.05 - relativeLoad * 0.72 + noise(rng, 0.05), 0.05, 1), 2);
}

export function finishAttempt(
  data: GameData,
  args: {
    lift: Lift; number: number; weight: number; style: string; relativeLoad: number;
    powerPass: boolean; inGrind: boolean; a: Athlete; rng: () => number;
  },
): AttemptResult {
  const { lift, number, weight, style, relativeLoad, powerPass, inGrind, a, rng } = args;
  const prob = techFaultProb(data, lift, a, relativeLoad, style);
  const lights = powerPass ? judgeLights(data, prob, rng) : [false, false, false];
  const reds = lights.filter((v) => !v).length;
  const success = powerPass && reds < data.meet.redsToFail;
  return {
    lift, number, weight, style, relativeLoad, inGrind, powerPass, lights, reds,
    reason: reds > 0 && powerPass ? faultReason(data, lift, a, relativeLoad) : null,
    success,
    barSpeed: barSpeed(data, relativeLoad, rng),
    fatigueCost: inGrind && powerPass ? data.meet.grind.fatigueCost : data.meet.fatiguePerAttempt,
  };
}

export function applyAttemptFatigue(data: GameData, a: Athlete, result: AttemptResult): Athlete {
  const lift = result.lift;
  return {
    ...a,
    fatigue: clamp(a.fatigue + result.fatigueCost, 0, 100),
    fatigueLifts: { ...a.fatigueLifts, [lift]: clamp(a.fatigueLifts[lift] + result.fatigueCost * 0.6, 0, 100) },
    nerves: clamp(a.nerves + data.meet.nervesPerAttempt, 0, 100),
  };
}

export function injuryProbability(data: GameData, a: Athlete, relativeLoad: number, ego: number, warmupQuality: number): number {
  const i = data.injury;
  const raw = i.base
    + i.loadPer * Math.max(0, relativeLoad - i.loadFrom)
    + i.fatiguePer * a.fatigue
    + i.ego * ego
    + i.mobilityPer * a.mobility
    + i.stabilityPer * a.stability
    + i.warmupPer * warmupQuality;
  return clamp(raw, i.min, i.max);
}

export function applyInjury(data: GameData, a: Athlete, lift: Lift): Athlete {
  const i = data.injury;
  return {
    ...a,
    healthFactor: { ...a.healthFactor, [lift]: i.healthFactor },
    injury: { lift, daysLeft: i.recoveryDays },
  };
}

export function warmupQuality(data: GameData, setsDone: number): number {
  const w = data.meet.warmup;
  return round(clamp(setsDone * w.qualityPerSet, 0, w.maxQuality), 2);
}
