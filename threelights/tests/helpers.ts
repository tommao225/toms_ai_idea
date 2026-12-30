import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = ['anthropometry', 'attributes', 'training', 'meet', 'injury', 'cuts', 'events', 'opponents'];

export function loadData(): any {
  const data: any = {};
  for (const name of NAMES) data[name] = JSON.parse(readFileSync(join(ROOT, 'data', `${name}.json`), 'utf8'));
  return data;
}

export function makeAthlete(data: any, overrides: any = {}): any {
  const s = data.attributes.start;
  return {
    name: '测试选手', height: 180,
    ratios: { ...data.anthropometry.defaultRatios, arm: 0.47 },
    appearance: { skin: 0, hair: 0, kit: 0 },
    bodyWeight: 71.3,
    muscle: s.muscle, neural: s.neural, mobility: s.mobility,
    stability: s.stability, workCapacity: s.workCapacity,
    technique: { ...s.technique }, healthFactor: { ...s.healthFactor },
    fitness: s.fitness, fatigue: s.fatigue, fatigueLifts: { ...s.fatigueLifts },
    nerves: s.nerves, dehydration: 0, experience: 0,
    injury: { lift: null, daysLeft: 0 }, weightClass: '74kg级',
    ...overrides,
  };
}
