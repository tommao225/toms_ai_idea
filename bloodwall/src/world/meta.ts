import economy from '../../data/economy.json';

export interface MetaSave {
  version: number;
  crystals: number;
  /** 已解锁的重器蓝图（激光炮初始解锁） */
  blueprints: string[];
  /** 已解锁的毁灭协议 */
  systemMods: string[];
  /** 守城根基等级 0–3 */
  buffs: Record<string, number>;
  /** 已解锁暗牌 */
  perks: string[];
  contractLevel: number;
  highestWave: number;
  victories: number;
  runs: number;
  bestClear: number;
  milestones: Record<string, boolean>;
  /** 封存毁灭库存 0/1 */
  sealedClear: number;
}

const KEY = 'bloodwall_save_v1';
export const MAX_CONTRACT_LEVEL = economy.meta.contracts.maxLevel;

function clampContractLevel(lv: number): number {
  return Math.max(0, Math.min(MAX_CONTRACT_LEVEL, Math.round(Number.isFinite(lv) ? lv : 0)));
}

export function defaultMeta(): MetaSave {
  return {
    version: 1,
    crystals: 0,
    blueprints: ['lasercannon'],
    systemMods: [],
    buffs: {},
    perks: [],
    contractLevel: 0,
    highestWave: 0,
    victories: 0,
    runs: 0,
    bestClear: 0,
    milestones: {},
    sealedClear: 0,
  };
}

export function loadMeta(): MetaSave {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultMeta();
    const p = JSON.parse(raw) as Partial<MetaSave>;
    const d = defaultMeta();
    const merged: MetaSave = {
      ...d,
      ...p,
      blueprints: Array.isArray(p.blueprints) ? p.blueprints : d.blueprints,
      systemMods: Array.isArray(p.systemMods) ? p.systemMods : d.systemMods,
      perks: Array.isArray(p.perks) ? p.perks : d.perks,
      buffs: p.buffs && typeof p.buffs === 'object' ? p.buffs : {},
      milestones: p.milestones && typeof p.milestones === 'object' ? p.milestones : {},
    };
    merged.contractLevel = contractUnlocked(merged) ? clampContractLevel(merged.contractLevel) : 0;
    return merged;
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(m: MetaSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // 存档不可用时继续以内存状态运行
  }
}

export type Purchase =
  | { kind: 'blueprint'; id: string }
  | { kind: 'system'; id: string }
  | { kind: 'buff'; id: string }
  | { kind: 'perk'; id: string };

export function metaPrice(m: MetaSave, p: Purchase): number | null {
  if (p.kind === 'blueprint') {
    if (m.blueprints.includes(p.id)) return null;
    return economy.meta.weaponBlueprints.find((x) => x.id === p.id)?.cost ?? null;
  }
  if (p.kind === 'system') {
    if (m.systemMods.includes(p.id)) return null;
    return economy.meta.systemMods.find((x) => x.id === p.id)?.cost ?? null;
  }
  if (p.kind === 'perk') {
    if (m.perks.includes(p.id)) return null;
    return economy.meta.perks.find((x) => x.id === p.id)?.cost ?? null;
  }
  const b = economy.meta.buffs.find((x) => x.id === p.id);
  if (!b) return null;
  const lv = m.buffs[p.id] ?? 0;
  if (lv >= 3) return null;
  return b.costs[lv];
}

export function buyMeta(m: MetaSave, p: Purchase): boolean {
  const price = metaPrice(m, p);
  if (price === null || m.crystals < price) return false;
  m.crystals -= price;
  if (p.kind === 'blueprint') m.blueprints.push(p.id);
  else if (p.kind === 'system') m.systemMods.push(p.id);
  else if (p.kind === 'perk') m.perks.push(p.id);
  else m.buffs[p.id] = (m.buffs[p.id] ?? 0) + 1;
  saveMeta(m);
  return true;
}

export function getBuff(m: MetaSave, stat: string): number {
  const b = economy.meta.buffs.find((x) => x.stat === stat);
  if (!b) return 0;
  const lv = m.buffs[b.id] ?? 0;
  return lv > 0 ? b.levels[Math.min(lv, b.levels.length) - 1] : 0;
}

export function contractUnlocked(m: MetaSave): boolean {
  return m.victories > 0;
}

export function setContractLevel(m: MetaSave, lv: number): void {
  if (!contractUnlocked(m)) {
    m.contractLevel = 0;
    return;
  }
  m.contractLevel = clampContractLevel(lv);
  saveMeta(m);
}

export interface RunSummary {
  /** 已通过波数（0–12） */
  clearedWave: number;
  victory: boolean;
  kills: number;
  maxClear: number;
  bossKills: number;
  clears: number;
  charges: number;
  carriedSealed: boolean;
}

export interface SettlementResult {
  wavePart: number;
  killPart: number;
  clearPart: number;
  bossPart: number;
  victoryBonus: number;
  base: number;
  contractLevel: number;
  threatMult: number;
  refinePct: number;
  total: number;
  milestones: { id: string; name: string; crystal: number }[];
  sealedGained: boolean;
}

export function settleRun(m: MetaSave, s: RunSummary): SettlementResult {
  const c = economy.crystal.parts;
  const wavePart = s.clearedWave * c.perWaveCleared;
  const killPart = Math.floor(s.kills / 100) * c.per100Kills;
  const clearPart = Math.floor(s.maxClear / 100) * c.per100MaxClear;
  const bossPart = s.bossKills * c.perBossKill;
  const victoryBonus = s.victory ? c.victoryBonus : 0;
  const base = wavePart + killPart + clearPart + bossPart + victoryBonus;
  const threatMult = 1 + 0.15 * m.contractLevel;
  const refinePct = getBuff(m, 'crystalGainPct');
  const total = Math.floor(base * threatMult * (1 + refinePct / 100));
  const milestones: SettlementResult['milestones'] = [];
  for (const ms of economy.crystal.firstTimeMilestones) {
    if (m.milestones[ms.id]) continue;
    const ok =
      (ms.id === 'first_act1' && s.clearedWave >= 4) ||
      (ms.id === 'first_clear_300' && s.maxClear >= 300) ||
      (ms.id === 'first_win' && s.victory);
    if (!ok) continue;
    m.milestones[ms.id] = true;
    milestones.push(ms);
    m.crystals += ms.crystal;
  }
  let sealedGained = false;
  const acq = economy.carryItems.sealedClear.acquire;
  if (
    s.victory &&
    s.clears === acq.requireClearsUsed &&
    s.charges >= 2 &&
    m.contractLevel >= acq.requireContractLevelMin &&
    !s.carriedSealed &&
    m.sealedClear < economy.carryItems.sealedClear.inventoryCap
  ) {
    m.sealedClear += 1;
    sealedGained = true;
  }
  m.crystals += total;
  m.highestWave = Math.max(m.highestWave, s.clearedWave);
  if (s.victory) m.victories++;
  m.runs++;
  m.bestClear = Math.max(m.bestClear, s.maxClear);
  saveMeta(m);
  return { wavePart, killPart, clearPart, bossPart, victoryBonus, base, contractLevel: m.contractLevel, threatMult, refinePct, total, milestones, sealedGained };
}
