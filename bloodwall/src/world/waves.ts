import wavesData from '../../data/waves.json';
import enemiesData from '../../data/enemies.json';
import type { EnemyKind } from './config';

export interface ActRule {
  id: 'none' | 'acid_rain' | 'hive';
  name: string;
  burnDpsMult: number;
  spitterIntervalMult: number;
  breachHoldSec: number;
  note: string;
}

export interface WaveDef {
  wave: number;
  label: string;
  spawnCount: number;
  durationSec: number;
  note: string;
  mix: Record<string, number>;
}

export interface ActDef {
  act: number;
  name: string;
  rule: ActRule;
  waves: WaveDef[];
}

export interface SpawnItem {
  t: number;
  kind: EnemyKind;
}

export interface WaveCfg {
  bossAtPct: number;
  residualCarrySec: number;
  hpByAct: number[];
  hpPerWaveInAct: number;
  countPerWave: number;
  regularWindow: [number, number];
  specialWindow: [number, number];
}

const acts = wavesData.acts as unknown as ActDef[];
export const WAVE_COUNT = acts.reduce((n, a) => n + a.waves.length, 0);
export const waveCfg: WaveCfg = {
  bossAtPct: wavesData.bossAtPct,
  residualCarrySec: wavesData.residualCarrySec,
  hpByAct: wavesData.hpByAct,
  hpPerWaveInAct: wavesData.hpPerWaveInAct,
  countPerWave: wavesData.countPerWave,
  regularWindow: wavesData.regularWindow as [number, number],
  specialWindow: wavesData.specialWindow as [number, number],
};

/** 波次僵尸血量倍率：按幕抬升 + 幕内逐波微增，抵消后期武器数量与升级的膨胀 */
export function waveHpMult(wave: number): number {
  const w = Math.max(1, wave);
  const actIdx = Math.min(waveCfg.hpByAct.length - 1, Math.floor((w - 1) / 4));
  const within = (w - 1) % 4;
  return (waveCfg.hpByAct[actIdx] ?? 1) + waveCfg.hpPerWaveInAct * within;
}

/** 波次非首领出怪数量倍率：随波次线性抬升，保证后期尸潮密度与压力 */
export function waveCountMult(wave: number): number {
  return 1 + waveCfg.countPerWave * Math.max(0, wave - 1);
}

const enemyTier: Record<string, string> = Object.fromEntries(
  (enemiesData.types as { id: string; tier: string }[]).map((e) => [e.id, e.tier]),
);
const enemyName: Record<string, string> = Object.fromEntries(
  (enemiesData.types as { id: string; name: string }[]).map((e) => [e.id, e.name]),
);

export function enemyDisplayName(kind: string): string {
  return enemyName[kind] ?? kind;
}

export function getActForWave(wave: number): ActDef {
  for (const a of acts) {
    if (a.waves.some((w) => w.wave === wave)) return a;
  }
  return acts[0];
}

export function getWaveDef(wave: number): WaveDef {
  const act = getActForWave(wave);
  return act.waves.find((w) => w.wave === wave) ?? act.waves[act.waves.length - 1];
}

export function ruleForWave(wave: number): ActRule {
  if (wave <= 0) {
    return { id: 'none', name: '标准', burnDpsMult: 1, spitterIntervalMult: 1, breachHoldSec: 5, note: '' };
  }
  return getActForWave(wave).rule;
}

export function waveHasBoss(def: WaveDef): boolean {
  return Object.keys(def.mix).some((k) => enemyTier[k] === 'boss');
}

export function waveIntel(wave: number): { wave: number; act: ActDef; def: WaveDef; mix: { kind: string; name: string; count: number }[]; boss: boolean } {
  const act = getActForWave(wave);
  const def = getWaveDef(wave);
  const scale = waveCountMult(def.wave);
  const mix = Object.entries(def.mix).map(([kind, count]) => ({
    kind,
    name: enemyDisplayName(kind),
    count: enemyTier[kind] === 'boss' ? count : Math.round(count * scale),
  }));
  return { wave, act, def, mix, boss: waveHasBoss(def) };
}

/**
 * 按 waves.json 的 mix 生成洗牌出怪队列：
 * - 常规（行尸/疾行者/狂奔者/攀墙者）均匀铺在 duration 前 90%；
 * - 壮尸/悍尸/喷吐者集中在 20%–80% 时段；
 * - 首领固定在约 55% 时间点入场；
 * - 围城契约每级使非首领出怪 +10%。
 */
export function buildWaveQueue(def: WaveDef, contractLevel = 0, rng: () => number = Math.random): SpawnItem[] {
  const dur = def.durationSec;
  const scale = (1 + 0.1 * Math.max(0, contractLevel)) * waveCountMult(def.wave);
  const q: SpawnItem[] = [];
  const add = (kind: EnemyKind, count: number, lo: number, hi: number) => {
    for (let i = 0; i < count; i++) {
      q.push({ t: lo + rng() * (hi - lo), kind });
    }
  };
  const [r0, r1] = waveCfg.regularWindow;
  const [s0, s1] = waveCfg.specialWindow;
  for (const [kind, raw] of Object.entries(def.mix)) {
    const tier = enemyTier[kind] ?? 'normal';
    if (tier === 'boss') {
      add(kind as EnemyKind, raw, dur * waveCfg.bossAtPct, dur * waveCfg.bossAtPct);
    } else if (tier === 'special' || kind === 'brute' || kind === 'spitter' || kind === 'stout') {
      add(kind as EnemyKind, Math.round(raw * scale), dur * s0, dur * s1);
    } else {
      add(kind as EnemyKind, Math.round(raw * scale), dur * r0, dur * r1);
    }
  }
  q.sort((a, b) => a.t - b.t);
  return q;
}
