import {
  BURN_DPS,
  DEMO_HP,
  K,
  boostCfg,
  overclockDef,
  enemyClimbSpeed,
  enemyDefs,
  enemySpeed,
  geo,
  isBigZombie,
  normalDeployOrder,
  normalSlots,
  parseSlotKey,
  specialSlots,
  spawnTable,
  weaponDefs,
} from './config';
import { Pile } from './pile';
import type { PileUnit } from './pile';
import type { EnemyKind } from './config';
import type { BlastFx, CastFx, HeavyStrike, HeavyTracer, Phase, Projectile, WorldEvent, Zombie, Debris } from './types';
import { createHeavy, createNormal, createWeapons, muzzlePos, updateWeapons } from './weapons';
import { weaponRadius } from './config';
import type { Weapon } from './types';
import { applyWeaponStats } from './weaponStats';
import { buildWaveQueue, getActForWave, getWaveDef, ruleForWave, waveCfg, waveHpMult, type ActRule, type SpawnItem, type WaveDef } from './waves';

export interface WorldOpts {
  mode?: 'demo' | 'run';
  rule?: ActRule;
  loadout?: { id: string; level?: number; mods?: string[] }[];
  perks?: string[];
  startScrap?: number;
  breachHoldBonusSec?: number;
  contractLevel?: number;
  bossHpMult?: number;
}

export interface MortarOpts {
  radius?: number;
  damage?: number;
  white?: boolean;
  stun?: boolean;
  cluster?: boolean;
  sub?: boolean;
}

const DEMO_RULE: ActRule = { id: 'none', name: '标准', burnDpsMult: 1, spitterIntervalMult: 1, breachHoldSec: 5, note: '' };
const BOSS_KINDS = new Set(['butcher', 'hive', 'colossus', 'pontifex', 'wellspring']);

export class World {
  pile = new Pile();
  zombies: Zombie[] = [];
  weapons: Weapon[] = createWeapons();
  projectiles: Projectile[] = [];
  /** 塌方时翻滚的尸体，纯视觉 */
  debris: Debris[] = [];
  /** 正在进行的绝境武器打击（金属风暴弹幕 / 激光炮扫射） */
  heavyStrikes: HeavyStrike[] = [];
  /** 金属风暴的全屏曳光，纯视觉 */
  heavyTracers: HeavyTracer[] = [];
  /** 导弹落点 / 迫击炮落点的爆炸冲击环，纯视觉 */
  blasts: BlastFx[] = [];
  /** 首领施法起手特效（只看表现，不参与伤害） */
  bossFx: CastFx[] = [];
  events: WorldEvent[] = [];

  time = 0;
  scrap = 0;
  kills = 0;
  breachTimer = 0;
  status: Phase = 'playing';
  /** 尸山各列的燃烧剩余秒数（喷火塔点燃） */
  readonly pileBurn = new Float32Array(geo.maxCols);

  mode: 'demo' | 'run' = 'demo';
  rule: ActRule = DEMO_RULE;
  perks = new Set<string>();
  contractLevel = 0;
  bossHpMult = 1;
  breachHoldBonusSec = 0;
  emergencySealUsed = false;
  /** 后备强化池累计：全武器伤害层数、绝境冷却层数、应急封堵充能次数 */
  armoryStacks = 0;
  heavyCdStacks = 0;
  sealCharges = 0;
  /** 波次驱动状态 */
  wave = 0;
  waveLabel = '';
  actName = '';
  ruleName = '标准';
  waveDef: WaveDef | null = null;
  waveDone = false;
  /** 当前波次已击杀/清除的僵尸数与总数（含墙内增援与后续波残留） */
  waveKills = 0;
  waveTotal = 0;
  bossKills = 0;
  bossKilledThisWave = false;

  private nextId = 1;
  private waveQueue: SpawnItem[] = [];
  private waveIdx = 0;
  private waveClock = 0;
  private waveAllAt = -1;
  private spawnTimer = 0.5;
  private climberTimer = 5;
  private overflowTimer = 0;
  private burnAcc = 0;
  private bossSpawned: Record<string, boolean> = {};
  /**
   * 当前选中的绝境武器 id：只表示“左键战场时触发哪一把”，
   * 与屋顶装配（mountHeavy）和按钮触发（fireHeavyWith / fireHeavyAtSlot）互不影响。
   */
  selectedHeavyId = 'lasercannon';

  constructor(opts: WorldOpts = {}) {
    this.mode = opts.mode ?? 'demo';
    this.rule = opts.rule ?? DEMO_RULE;
    this.perks = new Set(opts.perks ?? []);
    this.breachHoldBonusSec = opts.breachHoldBonusSec ?? 0;
    this.contractLevel = opts.contractLevel ?? 0;
    this.bossHpMult = opts.bossHpMult ?? 1;
    if (this.mode === 'run') {
      this.weapons = [];
      // 初始与后续武器都优先占据靠下靠右的空位（一楼最右 → 向左 → 逐层向上）
      const freeNormal = normalDeployOrder.slice();
      let hi = 0;
      for (const l of opts.loadout ?? [{ id: 'mg' }, { id: 'shotgun' }]) {
        const def = weaponDefs[l.id];
        if (!def) continue;
        if (def.layer === 'heavy') this.weapons.push(createHeavy(l.id, hi++, l.level ?? 1, l.mods ?? []));
        else this.weapons.push(createNormal(l.id, freeNormal.shift() ?? 0, l.level ?? 1, l.mods ?? []));
      }
      this.selectedHeavyId = this.roofHeavies[0]?.id ?? '';
      this.scrap = opts.startScrap ?? 0;
    }
  }

  get breachLimit(): number {
    return geo.breachCount;
  }

  /** 后备强化「军械精研」的全局伤害倍率（1 + 层数 × 每层百分比） */
  get damageMult(): number {
    return 1 + (boostCfg.damagePctPerStack / 100) * this.armoryStacks;
  }

  /** 后备强化「极速整备」的绝境武器冷却倍率（有下限，不会归零） */
  get heavyCdMult(): number {
    return Math.max(boostCfg.heavyCdMinMult, 1 - (boostCfg.heavyCdPctPerStack / 100) * this.heavyCdStacks);
  }

  /** 应用一张后备强化卡（波次奖励 / 首领战利品 / 商店共用）；失败返回 false */
  applyBoost(id: string): boolean {
    if (id === 'armory_damage') {
      this.armoryStacks += 1;
      return true;
    }
    if (id === 'heavy_cooldown') {
      if (this.heavyCdStacks >= boostCfg.heavyCdMaxStacks) return false;
      this.heavyCdStacks += 1;
      return true;
    }
    if (id === 'heavy_charge') {
      for (const wp of this.weapons) if (wp.heavy) wp.cd = 0;
      return true;
    }
    if (id === 'seal_charge') {
      this.sealCharges += 1;
      return true;
    }
    return false;
  }

  get breachHold(): number {
    return (this.rule.breachHoldSec ?? geo.breachHold) + this.breachHoldBonusSec;
  }

  /** 供渲染与 UI 读取的派生值 */
  get insideCount(): number {
    let n = 0;
    for (const z of this.zombies) if (z.state === 'inside') n++;
    return n;
  }

  /** 屋顶绝境武器按重器位从左到右排列 */
  get roofHeavies(): Weapon[] {
    return this.weapons.filter((w) => w.heavy).sort((a, b) => a.x - b.x);
  }

  /** 当前选中的绝境武器（左键战场时触发） */
  get heavyWeapon(): Weapon | undefined {
    return this.weapons.find((w) => w.heavy && w.id === this.selectedHeavyId) ?? this.roofHeavies[0];
  }

  consumeEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---------- 生成 ----------

  private makeZombie(kind: EnemyKind, x: number, counted = true): Zombie {
    const def = enemyDefs[kind];
    let castT = 0;
    let cast2T = 0;
    let cast3T = 0;
    if (kind === 'spitter') castT = (def.suppressEvery ?? 3.5) * this.rule.spitterIntervalMult * (0.4 + Math.random() * 0.6);
    else if (kind === 'hive') castT = def.spawnEvery ?? 5;
    else if (kind === 'colossus') castT = def.smashEvery ?? 6;
    else if (kind === 'pontifex') {
      castT = def.suppressTowersEvery ?? 6;
      cast2T = def.breachEvery ?? 6;
    } else if (kind === 'wellspring') {
      castT = def.summonEvery ?? 5;
      cast2T = def.breachEvery ?? 8;
      cast3T = def.suppressHeavyEvery ?? 10;
    }
    const waveHp = this.mode === 'run' && this.wave > 0 ? waveHpMult(this.wave) : 1;
    const hpScale = DEMO_HP * waveHp * (BOSS_KINDS.has(kind) ? this.bossHpMult : 1);
    return {
      id: this.nextId++,
      kind,
      state: 'walk',
      x,
      y: geo.groundY,
      hp: Math.round(def.hp * hpScale),
      maxHp: Math.round(def.hp * hpScale),
      speed: enemySpeed(kind) * (0.86 + Math.random() * 0.28),
      mass: def.mass,
      scrap: def.scrap,
      anim: Math.random() * 4,
      frame: Math.floor(Math.random() * 4),
      t: 0,
      hitFlash: 0,
      burn: 0,
      castT,
      cast2T,
      cast3T,
      slowT: 0,
      boss: BOSS_KINDS.has(kind),
      wave: this.wave,
      counted,
      castAnim: 0,
      castKind: '',
      castDur: 0,
    };
  }

  spawnZombie(kind: EnemyKind, x = geo.spawnX, counted = true): void {
    this.zombies.push(this.makeZombie(kind, x + (Math.random() - 0.5) * 12, counted));
  }

  private spawnOne(): void {
    const t = this.time;
    // 三种首领按时间依次登场，各只出一次
    const lineup: [EnemyKind, number, number][] = [
      ['butcher', 62, 0],
      ['hive', 96, 50],
      ['colossus', 122, 120],
    ];
    for (const [kind, at, dx] of lineup) {
      if (!this.bossSpawned[kind] && t >= at) {
        this.bossSpawned[kind] = true;
        this.spawnZombie(kind, geo.spawnX - dx);
      }
    }
    // 普通尸潮：按时间逐步加入新种类
    const r = Math.random();
    let kind: EnemyKind = 'walker';
    if (t > 58 && r < 0.05) kind = 'brute';
    else if (t > 44 && r < 0.13) kind = 'spitter';
    else if (t > 34 && r < 0.25) kind = 'sprinter';
    else if (t > 24 && r < 0.4) kind = 'stout';
    else if (t > 12 && r < 0.6) kind = 'runner';
    this.spawnZombie(kind);
  }

  // ---------- 伤害 ----------

  private removeZombie(z: Zombie): void {
    const i = this.zombies.indexOf(z);
    if (i >= 0) this.zombies.splice(i, 1);
  }

  /** 击杀永远在僵尸所在位置推 hit kill：哪里的僵尸被打死，血就溅在哪里（爆炸/持续打击同样逐只推） */
  killZombie(z: Zombie): void {
    if (!this.zombies.includes(z)) return;
    this.removeZombie(z);
    this.kills++;
    this.scrap += z.scrap;
    if (this.mode === 'run' && this.wave > 0 && z.wave === this.wave && z.counted) this.waveKills++;
    if (z.boss) {
      this.bossKills++;
      this.bossKilledThisWave = true;
    }
    this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'kill' });
    this.onZombieDeath(z);
  }

  /** 死亡时触发的特性：壮尸死在尸山脚附近时原地补 4 格尸山；母巢死亡释放 6 只狂奔者 */
  private onZombieDeath(z: Zombie): void {
    if (z.kind === 'brute') {
      // 壮尸倒在尸山脚：尸体本身并入尸山（保留种类，血量按尸块折算），不是凭空 4 个白板格
      if (z.x <= this.pile.footX() + geo.cell * 0.75) {
        this.pile.addCorpse('brute', Math.max(1, z.maxHp * 0.3), z.maxHp, 4);
      }
    } else if (z.kind === 'hive') {
      const n = enemyDefs.hive.deathSpawn ?? 6;
      for (let i = 0; i < n; i++) {
        const x = Math.max(geo.wallOuterX + 60, Math.min(geo.spawnX - 40, z.x + 10 + i * 22));
        this.spawnZombie('sprinter', x, false);
      }
    } else if (z.kind === 'pontifex') {
      // 亡语：全场普通塔蚀械（降射速、不停火，绝境武器不受影响）
      const sec = enemyDefs.pontifex.deathSuppressSec ?? 6;
      const factor = enemyDefs.pontifex.suppressTowersFactor ?? 0.5;
      for (const w of this.weapons) {
        if (w.heavy) continue;
        w.suppress = Math.max(w.suppress, sec);
        w.suppressFactor = factor;
      }
    }
  }

  /** 点燃尸山某一列（喷火塔） */
  ignitePile(col: number, sec: number): void {
    if (col < 0 || col >= geo.maxCols) return;
    if (this.pileBurn[col] < sec) this.pileBurn[col] = sec;
  }

  /** silent 只静音未致命的命中血花（持续伤害防刷屏）；击杀永远在目标位置推 hit kill */
  hitZombie(z: Zombie, dmg: number, silent = false): void {
    if (!this.zombies.includes(z)) return;
    z.hp -= dmg * this.damageMult;
    z.hitFlash = Math.max(z.hitFlash, 0.1);
    if (!silent) this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'zombie' });
    if (z.hp <= 0) this.killZombie(z);
  }

  /**
   * 尸山里的个体吃伤害：血量、种类与废料都跟移动中那只僵尸保持同一套规则。
   * 打死的是「一只僵尸」，不是一格抽象尸体；溅落位置在该个体当前所在格。
   */
  hurtPileUnit(u: PileUnit, dmg: number, silent = false): boolean {
    if (u.cells <= 0 || u.hp <= 0) return false;
    const pos = this.pile.unitCenter(u) ?? { x: geo.wallOuterX, y: geo.groundY };
    u.hp -= dmg * this.damageMult;
    u.hitFlash = Math.max(u.hitFlash, 0.1);
    if (u.hp > 0) {
      if (!silent) this.events.push({ type: 'hit', x: pos.x, y: pos.y, kind: 'pile' });
      return false;
    }
    this.pile.removeUnit(u);
    this.pile.reorganize();
    this.kills++;
    this.scrap += u.scrap;
    this.events.push({ type: 'hit', x: pos.x, y: pos.y, kind: 'kill' });
    // 被削下来的尸体从坡面滚落，给武器削顶一点实感
    const lx = Math.min(geo.W - 30, pos.x + 26 + Math.random() * 54);
    const ly = Math.min(geo.groundY - 4, this.pile.surfaceY(lx) - 4);
    this.pushDebris(pos.x + (Math.random() - 0.5) * 10, pos.y - 6, lx, ly);
    return true;
  }

  /** silent 只静音未致死的命中提示；击杀永远推 hit kill */
  damagePile(col: number, dmg: number, silent = false): void {
    const u = this.pile.topUnit(col);
    if (!u) return;
    this.hurtPileUnit(u, dmg, silent);
  }

  /** 尸山个体受击闪光衰减 */
  private updatePileUnits(dt: number): void {
    for (let c = 0; c < geo.maxCols; c++) {
      const arr = this.pile.columns[c];
      for (let i = 0; i < arr.length; i++) {
        const u = arr[i];
        if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      }
    }
  }

  private pushDebris(x0: number, y0: number, x1: number, y1: number): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const dur = 0.22 + Math.random() * 0.12 + Math.min(0.3, dist / 720);
    const g = 1500;
    this.debris.push({
      x0,
      y0,
      x1,
      y1,
      vx: (x1 - x0) / dur,
      vy: (y1 - y0 - 0.5 * g * dur * dur) / dur,
      g,
      t: 0,
      dur,
      variant: Math.floor(Math.random() * 24),
      flip: Math.random() < 0.5,
    });
  }

  /**
   * 范围爆炸：对圆内每个「个体」结算一次（活动僵尸与尸山个体使用同一套距离与伤害）。
   * 尸山不再按抽象格算血量，也不会出现同一只多格尸个体被重复命中。
   */
  private blastAll(x: number, y: number, radius: number, dmg: number): { cells: number; zombieKills: number } {
    let zombieKills = 0;
    let cells = 0;
    const scaled = dmg * this.damageMult;
    for (const z of [...this.zombies]) {
      if (!this.zombies.includes(z)) continue;
      if (Math.hypot(z.x - x, z.y - 18 - y) > radius + 8) continue;
      z.hp -= scaled;
      z.hitFlash = Math.max(z.hitFlash, 0.12);
      if (z.hp <= 0) {
        this.killZombie(z);
        zombieKills++;
      }
    }
    const units = this.pile.unitsInCircle(x, y, radius);
    let changed = false;
    for (const u of units) {
      if (u.cells <= 0 || u.hp <= 0) continue;
      u.hp -= scaled;
      u.hitFlash = Math.max(u.hitFlash, 0.12);
      if (u.hp > 0) continue;
      const pos = this.pile.unitCenter(u) ?? { x, y };
      cells += u.cells;
      this.pile.removeUnit(u);
      this.kills++;
      this.scrap += u.scrap;
      zombieKills++;
      changed = true;
      const lx = Math.min(geo.W - 30, pos.x + 40 + Math.random() * 180);
      const ly = Math.min(geo.groundY - 8, this.pile.surfaceY(lx) - 6);
      this.pushDebris(pos.x + (Math.random() - 0.5) * 14, Math.min(geo.groundY - 8, y), lx, ly);
    }
    if (changed) this.pile.reorganize();
    return { cells, zombieKills };
  }

  /** 仅切换选中：只改 selectedHeavyId，不改屋顶装配、不触发开火 */
  selectHeavy(id: string): boolean {
    const wp = this.weapons.find((w) => w.heavy && w.id === id);
    if (!wp) return false;
    this.selectedHeavyId = id;
    return true;
  }

  /**
   * 仅换装（demo 展示用）：把绝境武器装到空余的屋顶重器位（优先最靠左的空位），没有空位时替换最右位。
   * 不改选中；已在屋顶则不动；若换下的正是当前选中武器，则选中回退到仍在屋顶的另一把。
   * 三把绝境武器已同时在屋顶时本方法是空操作。
   */
  mountHeavy(id: string): void {
    if (!weaponDefs[id]) return;
    if (this.weapons.some((w) => w.heavy && w.id === id)) return;
    const occupied = new Set(this.roofHeavies.map((w) => w.x));
    let slotIndex = specialSlots.findIndex((s) => !occupied.has(s.x));
    if (slotIndex < 0) slotIndex = specialSlots.length - 1;
    const replaced = this.weapons.find((w) => w.heavy && w.x === specialSlots[slotIndex].x);
    const next = this.weapons.filter((w) => w !== replaced);
    next.push(createHeavy(id, slotIndex));
    this.weapons = next;
    if (replaced && this.selectedHeavyId === replaced.id) {
      const fallback = this.roofHeavies[0];
      if (fallback) this.selectedHeavyId = fallback.id;
    }
    this.heavyStrikes.length = 0;
    this.heavyTracers.length = 0;
    this.projectiles = this.projectiles.filter((p) => p.kind !== 'missile');
  }

  // ---------- 主动技能 ----------

  shootMortar(sx: number, sy: number, tx: number, ty: number, opts: MortarOpts = {}): void {
    const def = weaponDefs.mortar;
    this.projectiles.push({
      kind: 'mortar',
      x: sx,
      y: sy,
      sx,
      sy,
      tx,
      ty,
      t: 0,
      dur: opts.sub ? 0.3 : 0.55,
      arc: opts.sub ? 60 : 130,
      radius: opts.radius ?? weaponRadius('mortar'),
      damage: opts.damage ?? def.damage ?? 30,
      white: opts.white,
      stun: opts.stun,
      cluster: opts.cluster,
      sub: opts.sub,
    });
  }

  /**
   * 触发指定的屋顶绝境武器：只检查这把武器自己的冷却，不改选中、不改装配。
   * 可攻击范围全屏（战场任意点都能瞄准），实际杀伤按各自杀伤形状在瞄准点附近结算。
   */
  fireHeavyWith(wp: Weapon, tx: number, ty: number): boolean {
    if (!wp || !wp.heavy || wp.cd > 0 || this.status !== 'playing') return false;
    if (ty < 20 || ty > geo.groundY + 6 || tx > geo.W + 10) return false;
    const m = muzzlePos(wp);
    // 全屏射程：瞄准点收进战场内（含墙内与墙脚）
    const ax = Math.max(12, Math.min(geo.W - 12, tx));
    const ay = Math.max(40, Math.min(geo.groundY - 6, ty));
    if (wp.id === 'missile') this.startMissile(wp, m, ax, ay);
    else if (wp.id === 'metalstorm') this.startMetalstorm(wp, m, ax, ay);
    else if (wp.id === 'lasercannon') this.startLasercannon(wp, m, ax, ay);
    else return false;
    wp.cd = wp.cdMax * this.heavyCdMult;
    wp.flash = 0.24;
    this.events.push({ type: 'fire', weapon: wp.id, x: m.x, y: m.y, heavy: true });
    return true;
  }

  /** 触发屋顶第 index 个重器位的绝境武器（按钮触发用，与选中无关） */
  fireHeavyAtSlot(index: number, tx: number, ty: number): boolean {
    const wp = this.roofHeavies[index];
    return wp ? this.fireHeavyWith(wp, tx, ty) : false;
  }

  /** 左键战场：触发当前选中的绝境武器 */
  fireHeavy(tx: number, ty: number): boolean {
    const wp = this.heavyWeapon;
    return wp ? this.fireHeavyWith(wp, tx, ty) : false;
  }

  /** 导弹：按当前齐射数发射，沿同一目标点飞行、只带小幅散布；每枚落点做一次局部圆形范围爆破 */
  private startMissile(wp: Weapon, _m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.missile;
    const salvo = wp.salvo || def.salvo || 6;
    const kill = def.kill;
    const radius = wp.radius || (kill.radius ?? 1440) * K;
    const scatterX = (kill.scatterX ?? 576) * K;
    const scatterY = (kill.scatterY ?? 360) * K;
    const thermo = wp.mods.includes('missile_thermo');
    const cluster = wp.mods.includes('missile_cluster');
    const left = wp.x - 64;
    const top = wp.y - 96;
    const tubes: { x: number; y: number }[] = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) tubes.push({ x: left + 42 + c * 21 + 9, y: top + 31 + r * 18 + 8 });
    }
    for (let i = 0; i < salvo; i++) {
      const tube = tubes[i % tubes.length];
      const px = Math.max(12, Math.min(geo.W - 12, tx + (Math.random() - 0.5) * scatterX));
      const py = Math.max(40, Math.min(geo.groundY - 6, ty + (Math.random() - 0.5) * scatterY));
      const dist = Math.hypot(px - tube.x, py - tube.y);
      this.projectiles.push({
        kind: 'missile',
        x: tube.x,
        y: tube.y,
        sx: tube.x,
        sy: tube.y,
        tx: px,
        ty: py,
        t: -i * 0.05,
        dur: 0.46 + Math.min(0.16, dist / 5200) + Math.random() * 0.02,
        arc: 120 + Math.random() * 10,
        radius,
        damage: wp.dmg,
        thermo,
        cluster,
      });
    }
  }

  private startMetalstorm(wp: Weapon, m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.metalstorm;
    const kill = def.kill;
    this.heavyStrikes.push({
      kind: 'metalstorm',
      t: 0,
      dur: wp.burstDur || def.burstSeconds || 4,
      mx: m.x,
      my: m.y,
      aimX: tx,
      aimY: ty,
      ang: 0,
      aimAng: 0,
      fired: 0,
      dmg: wp.dmg,
      rounds: wp.rounds || def.burstRounds || 1200,
      hw: (kill.halfWidth ?? 1080) * K,
      hh: (kill.halfHeight ?? 1620) * K,
      dps: 0,
      du: wp.mods.includes('metalstorm_du'),
      tracer: wp.mods.includes('metalstorm_tracer'),
      ember: false,
      prism: false,
    });
  }

  private startLasercannon(wp: Weapon, m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.lasercannon;
    const kill = def.kill;
    const raw = Math.atan2(ty - m.y, tx - m.x);
    const aimAng = Math.max(-1.32, Math.min(1.32, raw));
    this.heavyStrikes.push({
      kind: 'lasercannon',
      t: 0,
      dur: def.duration ?? 3,
      mx: m.x,
      my: m.y,
      aimX: tx,
      aimY: ty,
      ang: aimAng,
      aimAng,
      fired: 0,
      dmg: 0,
      rounds: 0,
      hw: (kill.halfWidth ?? 720) * K,
      hh: 0,
      dps: wp.dps || def.dps || 90,
      du: false,
      tracer: false,
      ember: wp.mods.includes('lasercannon_ember'),
      prism: wp.mods.includes('lasercannon_prism'),
    });
  }

  /** 金属风暴弹着点：集中在瞄准点附近的小片区域，随连射越打越散 */
  private pickTracerTarget(st?: HeavyStrike): { x: number; y: number } {
    if (!st) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 70;
      return { x: geo.W * 0.6 + Math.cos(a) * d, y: geo.groundY - 200 + Math.sin(a) * d };
    }
    const u = Math.max(0, Math.min(1, st.t / st.dur));
    const spread = 54 + 60 * u;
    const a = Math.random() * Math.PI * 2;
    const d = Math.pow(Math.random(), 0.7) * spread;
    return {
      x: Math.max(geo.wallOuterX + 12, Math.min(geo.W - 12, st.aimX + Math.cos(a) * d * 1.35)),
      y: Math.max(100, Math.min(geo.groundY - 4, st.aimY + Math.sin(a) * d * 0.9)),
    };
  }

  /** 落点附近最近的一个「个体」：活动僵尸（任意状态）与尸山里的个体用同一套命中半径 */
  private nearestIndividual(
    x: number,
    y: number,
    maxDist: number,
  ): { z?: Zombie; unit?: PileUnit; d: number } | null {
    let best = maxDist;
    let bz: Zombie | null = null;
    let bu: PileUnit | null = null;
    for (const z of this.zombies) {
      const def = enemyDefs[z.kind];
      const body = Math.max(0, def.sprite.width * K * (def.visualScale ?? 1) * 0.25 - 6);
      const d = Math.hypot(z.x - x, z.y - 18 - y) - body;
      if (d < best) {
        best = d;
        bz = z;
        bu = null;
      }
    }
    for (let col = 0; col < geo.maxCols; col++) {
      const arr = this.pile.columns[col];
      if (arr.length === 0) continue;
      const cx = this.pile.columnX(col);
      if (Math.abs(cx - x) > maxDist) continue;
      for (let row = arr.length - 1; row >= 0; row--) {
        const cy = this.pile.cellY(row);
        const d = Math.hypot(cx - x, cy - y) - geo.cell * 0.15;
        if (d < best) {
          best = d;
          bu = arr[row];
          bz = null;
        }
      }
    }
    if (bz) return { z: bz, d: best };
    if (bu) return { unit: bu, d: best };
    return null;
  }

  /** 金属风暴单发命中：落点附近的个体（活动僵尸或尸山个体）统一判定 */
  private damageAtPoint(x: number, y: number, dmg: number, du = false, tracer = false): { cells: number; kills: number } {
    const hit = this.nearestIndividual(x, y, 34);
    if (!hit) return { cells: 0, kills: 0 };
    if (hit.z) {
      const z = hit.z;
      const was = this.zombies.includes(z);
      let d = dmg;
      if (du && isBigZombie(z.kind)) d *= 1.6;
      this.hitZombie(z, d, true);
      if (tracer && this.zombies.includes(z) && Math.random() < 0.25) z.burn = Math.max(z.burn, 4);
      return { cells: 0, kills: was && !this.zombies.includes(z) ? 1 : 0 };
    }
    const u = hit.unit!;
    const before = u.cells;
    let d = dmg;
    if (du && isBigZombie(u.kind)) d *= 1.6;
    const died = this.hurtPileUnit(u, d, true);
    if (tracer && !died && Math.random() < 0.25) {
      const pos = this.pile.unitCenter(u);
      if (pos) this.ignitePile(pos.col, 4);
    }
    return { cells: died ? before : 0, kills: died ? 1 : 0 };
  }

  /** 推进绝境武器持续打击：金属风暴弹幕带、激光炮直线贯穿光束，都只结算各自杀伤形状内的目标 */
  private updateHeavy(dt: number): void {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t += dt;
      if (b.t >= b.dur) this.blasts.splice(i, 1);
    }
    for (let i = this.heavyTracers.length - 1; i >= 0; i--) {
      const tr = this.heavyTracers[i];
      tr.t += dt;
      if (tr.t >= tr.dur) this.heavyTracers.splice(i, 1);
    }
    for (let i = this.heavyStrikes.length - 1; i >= 0; i--) {
      const st = this.heavyStrikes[i];
      st.t += dt;
      if (st.kind === 'metalstorm') {
        const rounds = st.rounds;
        const dur = st.dur;
        const want = st.t >= dur ? rounds : Math.min(rounds, Math.floor((st.t / dur) * rounds));
        const n = Math.max(0, want - st.fired);
        st.fired = want;
        for (let k = 0; k < n; k++) {
          const raw = this.pickTracerTarget(st);
          const px = Math.max(st.aimX - st.hw, Math.min(st.aimX + st.hw, raw.x));
          const py = Math.max(st.aimY - st.hh, Math.min(st.aimY + st.hh, raw.y));
          this.heavyTracers.push({
            x0: st.mx + (Math.random() - 0.5) * 6,
            y0: st.my + (Math.random() - 0.5) * 24,
            x1: px,
            y1: py,
            t: 0,
            dur: 0.09,
          });
          this.damageAtPoint(px, py, st.dmg, st.du, st.tracer);
        }
        if (st.t >= dur) {
          this.blasts.push({ x: st.aimX, y: Math.min(st.aimY, geo.groundY - 6), r: 280, t: 0, dur: 0.35, heavy: false });
          this.heavyStrikes.splice(i, 1);
        }
      } else {
        const dur = st.dur;
        const applyBeam = (ang: number, mul: number) => {
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const step = st.dps * mul * dt;
          // 活动僵尸：墙内、攀爬、行走一视同仁（同一套命中形状）
          for (const z of [...this.zombies]) {
            const rx = z.x - st.mx;
            const ry = z.y - 18 - st.my;
            const proj = rx * ux + ry * uy;
            if (proj < 0) continue;
            if (Math.abs(rx * uy - ry * ux) > st.hw) continue;
            this.hitZombie(z, step, true);
          }
          // 尸山个体：光束穿过的列，取列顶个体；同一只多格个体每条光束每次只算一次
          const seen = new Set<PileUnit>();
          for (let c = 0; c < geo.maxCols; c++) {
            if (this.pile.heights[c] <= 0) continue;
            const cx = this.pile.columnX(c);
            const topY = this.pile.topY(c);
            const dx = cx - st.mx;
            let lo = st.my + (dx * uy - st.hw) / ux;
            let hi = st.my + (dx * uy + st.hw) / ux;
            if (uy > 1e-6) lo = Math.max(lo, st.my - (dx * ux) / uy);
            else if (uy < -1e-6) hi = Math.min(hi, st.my - (dx * ux) / uy);
            else if (dx * ux < 0) continue;
            if (hi < topY || lo > geo.groundY) continue;
            const u = this.pile.topUnit(c);
            if (u && !seen.has(u)) {
              seen.add(u);
              this.hurtPileUnit(u, step, true);
            }
            if (st.ember) this.ignitePile(c, 4);
          }
        };
        st.ang = st.aimAng;
        applyBeam(st.ang, 1);
        if (st.prism) {
          applyBeam(st.ang - 0.16, 0.55);
          applyBeam(st.ang + 0.16, 0.55);
        }
        if (st.t >= dur) {
          this.heavyStrikes.splice(i, 1);
        }
      }
    }
  }

  // ---------- 更新 ----------

  update(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    this.updateSpawn(dt);
    this.updateZombies(dt);
    updateWeapons(this, dt);
    this.updateHeavy(dt);
    this.updateProjectiles(dt);
    this.updatePileBurn(dt);
    this.drainPileMoves();
    this.updateDebris(dt);
    this.updateBreach(dt);
    this.updatePileUnits(dt);
    this.updateBossFx(dt);
    this.syncPileRevivals();
    if (this.mode === 'run') this.checkWaveDone();
  }

  /** 首领施法特效的寿命推进（纯表现） */
  private updateBossFx(dt: number): void {
    for (let i = this.bossFx.length - 1; i >= 0; i--) {
      const f = this.bossFx[i];
      f.t += dt;
      if (f.t >= f.dur) this.bossFx.splice(i, 1);
    }
  }

  /** 把尸山坍塌后失去墙侧支撑的个体恢复成活动僵尸（不算进波次击杀统计） */
  private syncPileRevivals(): void {
    const list = this.pile.drainRevived();
    if (list.length === 0) return;
    for (const rv of list) {
      const u = rv.unit;
      const x = this.pile.columnX(rv.col);
      const z = this.makeZombie(u.kind, x, false);
      z.hp = Math.max(1, u.hp > 0 ? u.hp : u.maxHp);
      z.maxHp = Math.max(1, u.maxHp);
      z.scrap = u.scrap;
      if (this.pile.volume > 0 && x <= this.pile.footX()) {
        z.state = 'climb';
        z.x = Math.min(x, this.pile.footX());
        z.y = this.pile.surfaceY(z.x);
      } else {
        z.state = 'walk';
        z.y = geo.groundY;
      }
      this.zombies.push(z);
      this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'pile' });
    }
  }

  /** 开始指定波次：装配该幕规则并按 mix 生成出怪队列 */
  startWave(n: number): void {
    this.wave = n;
    const def = getWaveDef(n);
    const act = getActForWave(n);
    this.rule = act.rule ?? ruleForWave(n);
    this.waveDef = def;
    this.waveLabel = def.label;
    this.actName = act.name;
    this.ruleName = act.rule.name;
    // 每波目标只由本波队列决定：与上一波杀了多少、留了多少、召唤了多少都无关
    this.waveQueue = buildWaveQueue(def, this.contractLevel, Math.random);
    this.waveIdx = 0;
    this.waveClock = 0;
    this.waveAllAt = -1;
    this.waveDone = false;
    this.bossKilledThisWave = false;
    this.waveKills = 0;
    this.waveTotal = this.waveQueue.length;
  }

  private checkWaveDone(): void {
    if (this.waveDone || this.wave <= 0) return;
    if (this.waveIdx < this.waveQueue.length) return;
    const active = this.zombies.some((z) => z.state !== 'inside');
    if (!active) {
      this.waveDone = true;
      return;
    }
    if (this.waveAllAt < 0) this.waveAllAt = this.time;
    // 首领是幕末考试：首领未死不得靠 12 秒残兵窗口强行结波，否则会跨波留场持续施放技能
    if (this.zombies.some((z) => z.boss)) return;
    if (this.time - this.waveAllAt >= waveCfg.residualCarrySec) this.waveDone = true;
  }

  /**
   * 发放一把新武器到空槽位（武器位按顺序，绝境武器占屋顶空重器位）。
   * 普通武器允许同名多座（最多填满 12 个武器位）；同名副本继承该类型当前的等级 / 改装 / 超频。
   */
  grantWeapon(id: string, level = 1, mods: string[] = []): Weapon | null {
    const def = weaponDefs[id];
    if (!def) return null;
    const proto = this.weaponById(id);
    const lv = proto?.level ?? level;
    const md = proto ? [...proto.mods] : [...mods];
    const oc = proto?.overclock ?? 0;
    if (def.layer === 'heavy') {
      if (this.hasWeapon(id)) return null;
      const occupied = new Set(this.roofHeavies.map((w) => Math.round(w.x)));
      const idx = specialSlots.findIndex((s) => !occupied.has(Math.round(s.x)));
      if (idx < 0) return null;
      const wp = createHeavy(id, idx, lv, md, oc);
      this.weapons.push(wp);
      this.selectedHeavyId = id;
      return wp;
    }
    const idx = normalDeployOrder.find((i) => !this.weaponAtNormalSlot(i));
    if (idx === undefined) return null;
    const wp = createNormal(id, idx, lv, md, oc);
    this.weapons.push(wp);
    return wp;
  }

  /** 指定武器位上的武器（normalSlots 索引） */
  weaponAtNormalSlot(slotIndex: number): Weapon | undefined {
    const s = normalSlots[slotIndex];
    if (!s) return undefined;
    return this.weapons.find((w) => !w.heavy && Math.abs(w.x - s.x) < 1 && Math.abs(w.y - s.y) < 1);
  }

  /** 指定屋顶重器位上的武器（specialSlots 索引） */
  weaponAtSpecialSlot(slotIndex: number): Weapon | undefined {
    const s = specialSlots[slotIndex];
    if (!s) return undefined;
    return this.weapons.find((w) => w.heavy && Math.abs(w.x - s.x) < 1 && Math.abs(w.y - s.y) < 1);
  }

  /** 槽位键（'n0'–'n11' | 's0'–'s2'）上的武器 */
  weaponAtSlotKey(key: string): Weapon | undefined {
    const p = parseSlotKey(key);
    if (!p) return undefined;
    return p.kind === 'n' ? this.weaponAtNormalSlot(p.index) : this.weaponAtSpecialSlot(p.index);
  }

  /** 校验某把武器能否部署到指定槽位：普通武器→武器位（可为已有类型的第二座），绝境武器→屋顶重器位且每种只能一座 */
  canDeployWeapon(id: string, slotKey: string): boolean {
    const def = weaponDefs[id];
    const p = parseSlotKey(slotKey);
    if (!def || !p) return false;
    if (def.layer === 'heavy') return !this.hasWeapon(id) && p.kind === 's' && !!specialSlots[p.index] && !this.weaponAtSpecialSlot(p.index);
    return p.kind === 'n' && !!normalSlots[p.index] && !this.weaponAtNormalSlot(p.index);
  }

  /** 新武器部署到玩家指定的空槽位（类型匹配：武器→n、绝境武器→s）；同名副本继承该类型当前等级/改装/超频 */
  deployWeapon(id: string, slotKey: string, level = 1, mods: string[] = []): Weapon | null {
    if (!this.canDeployWeapon(id, slotKey)) return null;
    const def = weaponDefs[id];
    const p = parseSlotKey(slotKey)!;
    const proto = this.weaponById(id);
    const lv = proto?.level ?? level;
    const md = proto ? [...proto.mods] : [...mods];
    const oc = proto?.overclock ?? 0;
    if (def.layer === 'heavy') {
      const wp = createHeavy(id, p.index, lv, md, oc);
      this.weapons.push(wp);
      this.selectedHeavyId = id;
      return wp;
    }
    const wp = createNormal(id, p.index, lv, md, oc);
    this.weapons.push(wp);
    return wp;
  }


  /** 挪动/交换已有武器：目标为空则移到该槽位，有同类武器则两者交换；跨类（武器↔屋顶重器）或同一槽返回 false（uid 或类型 id 均可） */
  moveWeapon(weaponId: string, slotKey: string): boolean {
    const wp = this.resolveWeapon(weaponId);
    const p = parseSlotKey(slotKey);
    if (!wp || !p) return false;
    if ((p.kind === 's') !== wp.heavy) return false;
    const slot = p.kind === 's' ? specialSlots[p.index] : normalSlots[p.index];
    if (!slot) return false;
    const other = p.kind === 's' ? this.weaponAtSpecialSlot(p.index) : this.weaponAtNormalSlot(p.index);
    if (other === wp) return false;
    const ox = wp.x;
    const oy = wp.y;
    wp.x = slot.x;
    wp.y = slot.y;
    if (other) {
      other.x = ox;
      other.y = oy;
    }
    return true;
  }

  hasWeapon(id: string): boolean {
    return this.weapons.some((w) => w.id === id);
  }

  weaponById(id: string): Weapon | undefined {
    return this.weapons.find((w) => w.id === id);
  }

  /** 按实例 uid 找武器（同名多座时区分是哪一座） */
  weaponByUid(uid: string): Weapon | undefined {
    return this.weapons.find((w) => w.uid === uid);
  }

  private resolveWeapon(idOrUid: string): Weapon | undefined {
    return this.weaponByUid(idOrUid) ?? this.weaponById(idOrUid);
  }

  /** 某类型的塔数（同名可多座） */
  weaponCount(id: string): number {
    return this.weapons.filter((w) => w.id === id).length;
  }

  /** 装甲改：同一武器类型的全部塔同步生效（同名副本共享改装） */
  addWeaponMod(idOrUid: string, modId: string): boolean {
    const tgt = this.resolveWeapon(idOrUid);
    if (!tgt) return false;
    const copies = this.weapons.filter((w) => w.id === tgt.id);
    if (copies.every((w) => w.mods.includes(modId))) return false;
    for (const w of copies) {
      if (!w.mods.includes(modId)) w.mods.push(modId);
      applyWeaponStats(w);
    }
    return true;
  }

  /** 升级武器类型（同名塔共享等级，最高 L3）；可传类型 id 或实例 uid */
  upgradeWeapon(idOrUid: string): boolean {
    const tgt = this.resolveWeapon(idOrUid);
    if (!tgt || tgt.level >= 3) return false;
    for (const w of this.weapons) {
      if (w.id !== tgt.id) continue;
      w.level = Math.min(3, w.level + 1);
      applyWeaponStats(w);
    }
    return true;
  }

  /** 超频强化（满级 L3 后用废料继续强化，同名塔共享）：每层 +10% 伤害，最多 5 层 */
  overclockWeapon(idOrUid: string): boolean {
    const tgt = this.resolveWeapon(idOrUid);
    if (!tgt || tgt.level < 3 || tgt.overclock >= overclockDef.maxStacks) return false;
    for (const w of this.weapons) {
      if (w.id !== tgt.id) continue;
      w.overclock = Math.min(overclockDef.maxStacks, (w.overclock ?? 0) + 1);
      applyWeaponStats(w);
    }
    return true;
  }

  /** 把尸山本帧记录的滑落转成翻滚的尸体（超出上限时抽样，只少画不丢数据） */
  private drainPileMoves(): void {
    const moves = this.pile.moves;
    if (moves.length === 0) return;
    const cap = 300;
    const n = moves.length;
    const stride = Math.max(1, Math.ceil((this.debris.length + n - cap) / Math.max(1, n)));
    for (let i = 0; i < n; i += stride) {
      const mv = moves[i];
      const dist = Math.hypot(mv.x1 - mv.x0, mv.y1 - mv.y0);
      const dur = 0.18 + Math.random() * 0.1 + Math.min(0.34, dist / 760);
      const g = 1500;
      this.debris.push({
        x0: mv.x0,
        y0: mv.y0,
        x1: mv.x1,
        y1: mv.y1,
        vx: (mv.x1 - mv.x0) / dur,
        vy: (mv.y1 - mv.y0 - 0.5 * g * dur * dur) / dur,
        g,
        t: 0,
        dur,
        variant: Math.floor(Math.random() * 24),
        flip: Math.random() < 0.5,
      });
    }
    moves.length = 0;
  }

  private updateDebris(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.t += dt;
      if (d.t >= d.dur) this.debris.splice(i, 1);
    }
  }

  private updateSpawn(dt: number): void {
    if (this.mode === 'run') {
      this.waveClock += dt;
      while (this.waveIdx < this.waveQueue.length && this.waveQueue[this.waveIdx].t <= this.waveClock) {
        const item = this.waveQueue[this.waveIdx++];
        this.spawnZombie(item.kind);
      }
      return;
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const interval = 0.16 - 0.06 * Math.min(1, this.time / 100);
      this.spawnTimer = interval * (0.75 + Math.random() * 0.5);
      this.spawnOne();
    }
    this.climberTimer -= dt;
    if (this.time > 18 && this.climberTimer <= 0) {
      // 攀墙者定时渗入：每 12–20 秒 1 只（原 6–10 秒的半数频率）
      this.climberTimer = 12 + Math.random() * 8;
      this.spawnZombie('climber');
    }
  }

  private absorb(z: Zombie): void {
    // 进入尸山的每只僵尸作为独立个体压进堆里：保留种类、剩余血量、废料与 block 数
    this.pile.addZombie(z.kind, z.hp, z.maxHp, z.scrap, z.mass);
    if (this.mode === 'run' && this.wave > 0 && z.wave === this.wave && z.counted) this.waveKills++;
    this.removeZombie(z);
  }

  private enterInside(z: Zombie, fromTop: boolean): void {
    z.state = 'inside';
    z.t = 0;
    if (fromTop) {
      z.x = geo.wallOuterX - 26;
      z.y = geo.wallTopY + 18;
    } else {
      z.x = geo.wallOuterX - 20;
      z.y = geo.groundY;
    }
  }

  /** 首领技能起手：记录动画类型与时长（渲染用，技能效果本身即时结算） */
  private startCast(z: Zombie, kind: string, dur = 0.6): void {
    z.castKind = kind;
    z.castDur = dur;
    z.castAnim = dur;
  }

  private castFx(kind: string, x: number, y: number, tx: number, ty: number, dur = 0.6): void {
    this.bossFx.push({ kind, x, y, tx, ty, t: 0, dur });
  }

  private updateZombies(dt: number): void {
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z) continue;
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
      if (z.castAnim > 0) z.castAnim = Math.max(0, z.castAnim - dt);
      // 燃烧伤害（喷火塔点燃）
      if (z.slowT > 0) z.slowT = Math.max(0, z.slowT - dt);
      const slow = z.slowT > 0 && (z.state === 'climb' || z.state === 'wallclimb') ? 0.5 : 1;
      if (z.burn > 0) {
        z.burn = Math.max(0, z.burn - dt);
        z.hp -= BURN_DPS * this.rule.burnDpsMult * this.damageMult * dt;
        if (z.hp <= 0) {
          this.killZombie(z);
          continue;
        }
      }
      if (z.kind === 'brute') z.anim += dt * 2.4;
      else if (z.kind === 'colossus' || z.kind === 'hive' || z.kind === 'butcher' || z.kind === 'pontifex' || z.kind === 'wellspring') z.anim += dt * 1.8;
      else z.anim += dt * (z.state === 'wallclimb' ? 5 : 4.2);
      z.frame = Math.floor(z.anim) % 4;

      if (z.state === 'walk') {
        const def = enemyDefs[z.kind];
        // 攻墙巨像：不爬尸山，走到墙边停下，每 smashEvery 秒强制 2 只行尸翻入墙内
        if (z.kind === 'colossus') {
          if (z.x > geo.wallOuterX + 36) {
            z.x -= z.speed * (def.approachSpeedMult ?? 1) * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = def.smashEvery ?? 6;
              const cnt = def.smashCount ?? 2;
              this.startCast(z, 'smash', 0.65);
              this.castFx('smash', z.x, z.y - 70, geo.wallOuterX - 30, geo.wallTopY + 70, 0.65);
              for (let k = 0; k < cnt; k++) {
                const nz = this.makeZombie('walker', geo.wallOuterX, false);
                this.enterInside(nz, true);
                this.zombies.push(nz);
              }
            }
          }
          continue;
        }
        // 尸语枢机：走到墙边停下，两套技能各自独立计时
        // 主技能「蚀械」：每 suppressTowersEvery 秒随机 suppressTowersCount 座未受蚀普通塔（射速 −50%，不停火，不碰绝境武器）
        // 副技能「催墙」：每 breachEvery 秒 breachCount 只疾行者翻入墙内
        if (z.kind === 'pontifex') {
          if (z.x > geo.wallOuterX + 120) {
            z.x -= z.speed * (def.approachSpeedMult ?? 1) * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = def.suppressTowersEvery ?? 6;
              const n = def.suppressTowersCount ?? 2;
              const cands = this.weapons.filter((w) => !w.heavy && w.suppress <= 0);
              this.startCast(z, 'suppress', 0.55);
              for (let k = 0; k < n && k < cands.length; k++) {
                const wp = cands[k];
                wp.suppress = def.suppressTowersSec ?? 3;
                wp.suppressFactor = def.suppressTowersFactor ?? 0.5;
                this.castFx('suppress', z.x, z.y - 80, wp.x, wp.y - 34, 0.55);
              }
            }
            z.cast2T -= dt;
            if (z.cast2T <= 0) {
              z.cast2T = def.breachEvery ?? 6;
              const cnt = def.breachCount ?? 3;
              this.startCast(z, 'breach', 0.55);
              this.castFx('breach', z.x, z.y - 70, geo.wallOuterX - 26, geo.wallTopY + 40, 0.55);
              for (let k = 0; k < cnt; k++) {
                const nz = this.makeZombie('runner', geo.wallOuterX, false);
                this.enterInside(nz, true);
                this.zombies.push(nz);
              }
            }
          }
          continue;
        }
        // 血墙本源：走到墙边停下，三套技能各自独立计时
        // 主技能「唤山」：召狂奔者；副技能「压城」：攀墙者翻入；第三技能「蚀重器」：只拖慢重器冷却恢复、不锁死发射
        if (z.kind === 'wellspring') {
          if (z.x > geo.wallOuterX + 160) {
            z.x -= z.speed * (def.approachSpeedMult ?? 1) * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = def.summonEvery ?? 5;
              const cnt = def.summonCount ?? 3;
              const kind = (def.summonKind ?? 'sprinter') as EnemyKind;
              // 从尸山右脚（而非墙脚）召出，让狂奔者沿尸山斜坡压上去
              const footX = this.pile.footX() + 24;
              this.startCast(z, 'summon', 0.6);
              this.castFx('summon', z.x, z.y - 80, footX, geo.groundY - 12, 0.6);
              for (let k = 0; k < cnt; k++) {
                this.spawnZombie(kind, Math.min(geo.spawnX - 20, footX + k * 24), false);
              }
            }
            z.cast2T -= dt;
            if (z.cast2T <= 0) {
              z.cast2T = def.breachEvery ?? 8;
              const cnt = def.breachCount ?? 3;
              const kind = (def.breachKind ?? 'climber') as EnemyKind;
              this.startCast(z, 'pressure', 0.6);
              this.castFx('pressure', z.x, z.y - 80, geo.wallOuterX - 26, geo.wallTopY + 40, 0.6);
              for (let k = 0; k < cnt; k++) {
                const nz = this.makeZombie(kind, geo.wallOuterX, false);
                this.enterInside(nz, true);
                this.zombies.push(nz);
              }
            }
            z.cast3T -= dt;
            if (z.cast3T <= 0) {
              z.cast3T = def.suppressHeavyEvery ?? 10;
              const cands = this.weapons.filter((w) => w.heavy && w.cdSlowT <= 0);
              // 优先挑正在冷却的重器，拖慢恢复才有意义；没有则任选一座未受蚀重器
              const cooling = cands.filter((w) => w.cd > 0);
              const pool = cooling.length > 0 ? cooling : cands;
              if (pool.length > 0) {
                const wp = pool[Math.floor(Math.random() * pool.length)];
                wp.cdSlowT = def.suppressHeavySec ?? 4;
                this.startCast(z, 'heavy', 0.6);
                this.castFx('heavy', z.x, z.y - 90, wp.x, wp.y - 34, 0.6);
              }
            }
          }
          continue;
        }
        // 喷吐者：停在距墙 stopDistancePx 处，每 suppressEvery 秒腐蚀 1 座随机普通武器塔（射速 -30%，不会停火）
        if (z.kind === 'spitter') {
          const stopX = geo.wallOuterX + (def.stopDistancePx ?? 4320) * K;
          if (z.x > stopX) {
            z.x -= z.speed * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = (def.suppressEvery ?? 3.5) * this.rule.spitterIntervalMult;
              const cands = this.weapons.filter((w) => !w.heavy && w.suppress <= 0);
              if (cands.length > 0) {
                const wp = cands[Math.floor(Math.random() * cands.length)];
                wp.suppress = def.suppressSec ?? 3;
                wp.suppressFactor = def.suppressFactor ?? 0.7;
              }
            }
          }
          continue;
        }
        // 母巢：边走边产行尸
        if (z.kind === 'hive') {
          z.castT -= dt;
          if (z.castT <= 0) {
            z.castT = def.spawnEvery ?? 5;
            const cnt = def.spawnCount ?? 2;
            this.startCast(z, 'spawn', 0.5);
            this.castFx('spawn', z.x, z.y - 40, z.x, z.y - 40, 0.5);
            for (let k = 0; k < cnt; k++) {
              this.spawnZombie('walker', Math.min(geo.spawnX, z.x + 16 + k * 14), false);
            }
          }
        }
        z.x -= z.speed * dt;
        const foot = this.pile.footX();
        if (z.kind === 'climber') {
          if (z.x <= geo.wallOuterX + 4) {
            z.state = 'wallclimb';
            z.x = geo.wallOuterX - 10;
            z.t = 0;
          }
          continue;
        }
        if (z.x <= foot + 2) {
          if (this.pile.volume <= 0) {
            this.absorb(z);
            continue;
          }
          // 顺着尸山上边缘一段一段爬上去：脚下高度由 pile.surfaceY 实时给出
          z.state = 'climb';
          z.x = Math.min(z.x, foot);
          z.y = this.pile.surfaceY(z.x);
        }
        continue;
      }

      if (z.state === 'climb') {
        const mult = enemyDefs[z.kind].climbMult ?? 1;
        z.x -= z.speed * 1.15 * mult * slow * dt;
        if (z.x <= geo.wallOuterX + 3) {
          z.x = geo.wallOuterX;
          this.absorb(z);
          continue;
        }
        z.y = this.pile.surfaceY(z.x);
        continue;
      }

      if (z.state === 'wallclimb') {
        z.y -= enemyClimbSpeed() * slow * dt;
        if (z.y <= geo.wallTopY + 14) this.enterInside(z, true);
        continue;
      }

      if (z.state === 'inside') {
        if (z.y < geo.groundY) {
          z.y = Math.min(geo.groundY, z.y + 300 * dt);
        } else if (z.x > geo.wallX + 36) {
          z.x -= 26 * dt;
        } else {
          z.t += dt;
        }
      }
    }
  }

  /** 点燃某点附近半径内的尸山列（温压弹/白磷弹） */
  private igniteArea(x: number, radius: number, sec: number): void {
    for (let c = 0; c < geo.maxCols; c++) {
      if (this.pile.heights[c] <= 0) continue;
      if (Math.abs(this.pile.columnX(c) - x) <= radius + geo.cell * 0.5) this.ignitePile(c, sec);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt;
      if (p.t < 0) continue;
      const u = Math.min(1, p.t / p.dur);
      p.x = p.sx + (p.tx - p.sx) * u;
      p.y = p.sy + (p.ty - p.sy) * u - Math.sin(Math.PI * u) * p.arc;
      if (u < 1) continue;
      this.projectiles.splice(i, 1);
      if (p.kind === 'missile') {
        let res = this.blastAll(p.tx, p.ty, p.radius, p.damage);
        if (p.thermo) this.igniteArea(p.tx, p.radius, 4);
        if (p.cluster) {
          for (let k = 0; k < 4; k++) {
            const ox = Math.max(20, Math.min(geo.W - 20, p.tx + (Math.random() - 0.5) * p.radius * 0.9));
            const oy = Math.max(80, Math.min(geo.groundY - 20, p.ty + (Math.random() - 0.5) * p.radius * 0.7));
            const sub = this.blastAll(ox, oy, p.radius * 0.45, p.damage * 0.35);
            res = { cells: res.cells + sub.cells, zombieKills: res.zombieKills + sub.zombieKills };
            this.blasts.push({ x: ox, y: oy, r: p.radius * 0.5, t: 0, dur: 0.35, heavy: true });
          }
        }
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.08, t: 0, dur: 0.5, heavy: true });
        this.events.push({ type: 'explode', x: p.tx, y: p.ty, radius: p.radius, cells: res.cells, zombieKills: res.zombieKills, heavy: true });
      } else if (p.cluster && !p.sub) {
        // 集束弹：主弹落地分裂为 3 枚子弹（各 60% 伤害）
        for (let k = 0; k < 3; k++) {
          const ox = p.tx + (Math.random() - 0.5) * p.radius * 1.2;
          const oy = p.ty + (Math.random() - 0.5) * p.radius * 0.6;
          this.shootMortar(p.tx, p.ty - 40, ox, oy, {
            radius: p.radius * 0.8,
            damage: p.damage * 0.6,
            white: p.white,
            stun: p.stun,
            sub: true,
          });
        }
      } else {
        const res = this.blastAll(p.tx, p.ty, p.radius, p.damage);
        if (p.white) this.igniteArea(p.tx, p.radius, 5);
        if (p.stun) {
          for (const z of this.zombies) {
            if (Math.hypot(z.x - p.tx, z.y - 18 - p.ty) <= p.radius + 8) z.slowT = 3;
          }
        }
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.5, t: 0, dur: 0.4, heavy: false });
        this.events.push({ type: 'explode', x: p.tx, y: p.ty, radius: p.radius, cells: res.cells, zombieKills: res.zombieKills, heavy: false });
      }
    }
  }

  /** 尸山燃烧（喷火塔点燃）：每 0.25 秒结算一次伤害；酸雨幕燃烧伤害 ×1.5 */
  private updatePileBurn(dt: number): void {
    this.burnAcc += dt;
    if (this.burnAcc < 0.25) return;
    const step = this.burnAcc;
    this.burnAcc = 0;
    for (let c = 0; c < geo.maxCols; c++) {
      if (this.pileBurn[c] <= 0) continue;
      this.pileBurn[c] = Math.max(0, this.pileBurn[c] - step);
      if (this.pile.heights[c] > 0) this.damagePile(c, BURN_DPS * this.rule.burnDpsMult * step);
    }
  }

  /** 应急封堵：清空墙内僵尸并重置失守计时（局外暗牌与局内强化共用） */
  private clearInside(): void {
    for (const z of [...this.zombies]) {
      if (z.state === 'inside') this.removeZombie(z);
    }
    this.breachTimer = 0;
  }

  private updateBreach(dt: number): void {
    if (this.insideCount >= this.breachLimit) {
      this.breachTimer += dt;
      if (this.breachTimer >= this.breachHold) {
        if (this.perks.has('emergency_seal') && !this.emergencySealUsed) {
          this.emergencySealUsed = true;
          this.clearInside();
        } else if (this.sealCharges > 0) {
          this.sealCharges -= 1;
          this.clearInside();
        } else {
          this.status = 'defeat';
          this.events.push({ type: 'defeat' });
        }
      }
    } else {
      this.breachTimer = 0;
    }

    if (this.pile.heights[0] >= spawnTable.overflowCell) {
      this.overflowTimer -= dt;
      if (this.overflowTimer <= 0) {
        this.overflowTimer = 1 / geo.overflowPerSec;
        const z = this.makeZombie('walker', geo.wallOuterX, false);
        this.enterInside(z, true);
        this.zombies.push(z);
      }
    } else {
      this.overflowTimer = Math.min(this.overflowTimer, 0.3);
    }
  }
}
