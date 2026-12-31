import wavesData from '../../data/waves.json';
import enemiesData from '../../data/enemies.json';
import type { EnemyKind } from './config';

export interface ActRule {
  id: 'none' | 'acid_rain' | 'hive' | 'inferno' | 'dawn';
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
/** 每幕波数：优先读数据源 wavesPerAct（当前 3），缺失时退回第一幕实际波数，不写死 */
export const WAVES_PER_ACT =
  Number.isInteger((wavesData as { wavesPerAct?: number }).wavesPerAct) && (wavesData as { wavesPerAct?: number }).wavesPerAct! > 0
    ? (wavesData as { wavesPerAct: number }).wavesPerAct
    : acts.length > 0
      ? acts[0].waves.length
      : 3;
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
  const actIdx = Math.min(waveCfg.hpByAct.length - 1, Math.floor((w - 1) / WAVES_PER_ACT));
  const within = (w - 1) % WAVES_PER_ACT;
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

/**
 * 本波各兵种实际出怪数：首领保持基础数量，其余按围城契约与波次成长放大；
 * 再把「出怪 + 上一波残兵」的总数四舍五入到最近的 10 的倍数，差额记在数量最多的非首领兵种上。
 */
export function waveMixCounts(
  def: WaveDef,
  contractLevel = 0,
  residual = 0,
): { kind: string; count: number }[] {
  const scale = (1 + 0.1 * Math.max(0, contractLevel)) * waveCountMult(def.wave);
  const rows = Object.entries(def.mix).map(([kind, raw]) => {
    const boss = (enemyTier[kind] ?? 'normal') === 'boss';
    return { kind, boss, count: boss ? raw : Math.round(raw * scale) };
  });
  const total = rows.reduce((n, r) => n + r.count, 0) + Math.max(0, residual);
  let diff = Math.round(total / 10) * 10 - total;
  if (diff !== 0) {
    const adj = rows.filter((r) => !r.boss && r.count > 0).sort((a, b) => b.count - a.count);
    for (const r of adj) {
      if (diff === 0) break;
      // 正向加在最大兵种上；负向从最大兵种扣，但保留至少 1 只
      const step = diff > 0 ? diff : -Math.min(r.count - 1, -diff);
      r.count += step;
      diff -= step;
    }
  }
  return rows.map(({ kind, count }) => ({ kind, count }));
}

export function waveIntel(wave: number): { wave: number; act: ActDef; def: WaveDef; mix: { kind: string; name: string; count: number }[]; boss: boolean } {
  const act = getActForWave(wave);
  const def = getWaveDef(wave);
  const mix = waveMixCounts(def).map(({ kind, count }) => ({ kind, name: enemyDisplayName(kind), count }));
  return { wave, act, def, mix, boss: waveHasBoss(def) };
}

/**
 * 按 waves.json 的 mix 生成洗牌出怪队列：
 * 非首领按比例放大后把总数对齐到 10 的倍数；首领固定在 55% 时点入场；常规/特殊/壮尸/喷吐者分时间窗。
 */
export function buildWaveQueue(
  def: WaveDef,
  contractLevel = 0,
  rng: () => number = Math.random,
  residual = 0,
): SpawnItem[] {
  const dur = def.durationSec;
  const q: SpawnItem[] = [];
  const add = (kind: EnemyKind, count: number, lo: number, hi: number) => {
    for (let i = 0; i < count; i++) {
      q.push({ t: lo + rng() * (hi - lo), kind });
    }
  };
  const [r0, r1] = waveCfg.regularWindow;
  const [s0, s1] = waveCfg.specialWindow;
  for (const { kind, count } of waveMixCounts(def, contractLevel, residual)) {
    const tier = enemyTier[kind] ?? 'normal';
    if (tier === 'boss') {
      add(kind as EnemyKind, count, dur * waveCfg.bossAtPct, dur * waveCfg.bossAtPct);
    } else if (tier === 'special' || kind === 'brute' || kind === 'spitter' || kind === 'stout') {
      add(kind as EnemyKind, count, dur * s0, dur * s1);
    } else {
      add(kind as EnemyKind, count, dur * r0, dur * r1);
    }
  }
  q.sort((a, b) => a.t - b.t);
  return q;
}
