import type { GameData, GameState, Json } from './types.ts';
import { standardFor, tierById } from './career.ts';
import { round } from './rng.ts';

/** 对手池与明星实力缩放。选池确定性，只依赖档位序号与已赛场数。 */
export function isLegend(o: Json): boolean {
  return typeof o.standardFactor === 'number';
}

export function tierIndex(data: GameData, state: GameState): number {
  return Math.max(0, data.events.tiers.findIndex((t: Json) => t.id === state.tierId));
}

function rotating(list: Json[], count: number, offset: number): Json[] {
  if (list.length === 0 || count <= 0) return [];
  const start = ((offset % list.length) + list.length) % list.length;
  const out: Json[] = [];
  for (let i = 0; i < count; i++) out.push(list[(start + i) % list.length]);
  return out;
}

/** 按当前档位的 pool 规则取满 flightSize 个对手（不含玩家）。 */
export function opponentsForTier(data: GameData, state: GameState): Json[] {
  const tier = tierById(data, state.tierId);
  const rule = data.opponents.poolRules[tier.pool];
  const legends: Json[] = [...data.opponents.legends];
  const rookies: Json[] = [...data.opponents.opponents];
  const idx = tierIndex(data, state);
  const quota = Math.min(rule.legendQuota, tier.flightSize);
  const isFinal = tier.id === data.events.final?.tierId;
  const stars = isFinal
    ? legends.slice().sort((a, b) => b.standardFactor - a.standardFactor).slice(0, quota)
    : rotating(legends, quota, state.meetCount + idx * 2);
  const rest = rotating(rookies, tier.flightSize - stars.length, state.meetCount * 2 + idx);
  return [...stars, ...rest];
}

/** 虚构对手用绝对总成绩；现实选手按本场达标线缩放，数值仍全量可复算。 */
export function opponentTotalFor(data: GameData, o: Json, state: GameState): number {
  const growth = 1 + (o.growth ?? 0) * Math.min(state.meetCount, data.opponents.meetCountGrowthCap);
  const base = isLegend(o)
    ? standardFor(data, state.tierId, state.athlete.bodyWeight) * o.standardFactor
    : o.total;
  return round(base * growth, 1);
}
