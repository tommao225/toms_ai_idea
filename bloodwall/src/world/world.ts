import {
  BURN_DPS,
  DEMO_HP,
  K,
  PILE_CELL_HP,
  enemyClimbSpeed,
  enemyDefs,
  enemySpeed,
  clearDef,
  geo,
  normalDeployOrder,
  normalSlots,
  parseSlotKey,
  specialSlots,
  spawnTable,
  weaponDefs,
} from './config';
import { Pile } from './pile';
import type { EnemyKind } from './config';
import type { BlastFx, HeavyStrike, HeavyTracer, Phase, Projectile, WorldEvent, Zombie, Debris } from './types';
import { createHeavy, createNormal, createWeapons, muzzlePos, updateWeapons } from './weapons';
import { weaponRadius } from './config';
import type { Weapon } from './types';
import { applyWeaponStats } from './weaponStats';
import { buildWaveQueue, getActForWave, getWaveDef, ruleForWave, waveCfg, type ActRule, type SpawnItem, type WaveDef } from './waves';

export interface WorldOpts {
  mode?: 'demo' | 'run';
  rule?: ActRule;
  loadout?: { id: string; level?: number; mods?: string[] }[];
  systemMods?: string[];
  perks?: string[];
  startScrap?: number;
  startChargeKills?: number;
  startCharges?: number;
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

const DEMO_RULE: ActRule = { id: 'none', name: '标准', burnDpsMult: 1, spitterIntervalMult: 1, breachHoldSec: 5, maxCharges: 2, note: '' };
const BOSS_KINDS = new Set(['butcher', 'hive', 'colossus']);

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
  events: WorldEvent[] = [];

  time = 0;
  /** 可用的毁灭次数（有限，靠武器击杀充能获得） */
  charges: number = clearDef.startingCharges;
  /** 当前这一发毁灭已积累的武器击杀数 */
  chargeKills = 0;
  scrap = 0;
  kills = 0;
  clears = 0;
  maxClear = 0;
  breachTimer = 0;
  status: Phase = 'playing';
  residueTimer = 0;
  /** 尸山各列的燃烧剩余秒数（喷火塔点燃） */
  readonly pileBurn = new Float32Array(geo.maxCols);

  mode: 'demo' | 'run' = 'demo';
  rule: ActRule = DEMO_RULE;
  systemMods = new Set<string>();
  perks = new Set<string>();
  contractLevel = 0;
  bossHpMult = 1;
  breachHoldBonusSec = 0;
  emergencySealUsed = false;
  /** 波次驱动状态 */
  wave = 0;
  waveLabel = '';
  actName = '';
  ruleName = '标准';
  waveDef: WaveDef | null = null;
  waveDone = false;
  bossKills = 0;
  bossKilledThisWave = false;
  /** 毁灭后冷凝与残骸带燃烧的剩余时间 */
  chillT = 0;
  residueFireT = 0;
  /** 二次坍缩延迟 */
  aftershockT = -1;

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
    this.systemMods = new Set(opts.systemMods ?? []);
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
      this.chargeKills = opts.startChargeKills ?? 0;
      this.charges = opts.startCharges ?? 0;
    } else {
      this.charges = clearDef.startingCharges;
    }
  }

  get maxCharges(): number {
    return Math.max(clearDef.maxCharges, this.rule.maxCharges ?? clearDef.maxCharges);
  }

  get breachLimit(): number {
    return geo.breachCount + (this.systemMods.has('sys_fortify') ? 2 : 0);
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

  /** 武器击杀（杀僵尸或削掉尸山格）给毁灭充能：每 killsPerCharge 次 +1，最多存 maxCharges */
  private addChargeProgress(n: number): void {
    if (n <= 0 || this.charges >= this.maxCharges) return;
    this.chargeKills += n;
    while (this.chargeKills >= clearDef.killsPerCharge && this.charges < this.maxCharges) {
      this.chargeKills -= clearDef.killsPerCharge;
      this.charges++;
    }
  }

  consumeEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---------- 生成 ----------

  private makeZombie(kind: EnemyKind, x: number): Zombie {
    const def = enemyDefs[kind];
    let castT = 0;
    if (kind === 'spitter') castT = (def.disableEvery ?? 3.5) * this.rule.spitterIntervalMult * (0.4 + Math.random() * 0.6);
    else if (kind === 'hive') castT = def.spawnEvery ?? 5;
    else if (kind === 'colossus') castT = def.smashEvery ?? 6;
    const hpScale = DEMO_HP * (BOSS_KINDS.has(kind) ? this.bossHpMult : 1);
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
      slowT: 0,
      boss: BOSS_KINDS.has(kind),
    };
  }

  spawnZombie(kind: EnemyKind, x = geo.spawnX): void {
    this.zombies.push(this.makeZombie(kind, x + (Math.random() - 0.5) * 12));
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

  killZombie(z: Zombie): void {
    if (!this.zombies.includes(z)) return;
    this.removeZombie(z);
    this.kills++;
    this.scrap += z.scrap;
    this.addChargeProgress(1);
    if (z.boss) {
      this.bossKills++;
      this.bossKilledThisWave = true;
    }
    this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'kill' });
    this.onZombieDeath(z);
  }

  /** 死亡时触发的特性：壮尸倒下原地补 4 格尸山；母巢死亡释放 6 只狂奔者 */
  private onZombieDeath(z: Zombie): void {
    if (z.kind === 'brute') {
      this.pile.addMass(4);
    } else if (z.kind === 'hive') {
      const n = enemyDefs.hive.deathSpawn ?? 6;
      for (let i = 0; i < n; i++) {
        const x = Math.max(geo.wallOuterX + 60, Math.min(geo.spawnX - 40, z.x + 10 + i * 22));
        this.spawnZombie('sprinter', x);
      }
    }
  }

  /** 点燃尸山某一列（喷火塔） */
  ignitePile(col: number, sec: number): void {
    if (col < 0 || col >= geo.maxCols) return;
    if (this.pileBurn[col] < sec) this.pileBurn[col] = sec;
  }

  hitZombie(z: Zombie, dmg: number): void {
    if (!this.zombies.includes(z)) return;
    z.hp -= dmg;
    z.hitFlash = Math.max(z.hitFlash, 0.1);
    this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'zombie' });
    if (z.hp <= 0) this.killZombie(z);
  }

  damagePile(col: number, dmg: number): void {
    if (this.pile.heights[col] === 0) return;
    const x = this.pile.columnX(col);
    const y = this.pile.topY(col) + 8;
    const popped = this.pile.damageTop(col, dmg);
    this.events.push({ type: 'hit', x, y, kind: popped > 0 ? 'kill' : 'pile' });
    if (popped > 0) {
      this.kills += popped;
      this.scrap += popped;
      this.addChargeProgress(popped);
      // 被削下来的尸体从坡面滚落，给武器削顶一点实感
      const n = Math.min(popped, 2);
      for (let k = 0; k < n; k++) {
        const lx = Math.min(geo.W - 30, x + 26 + Math.random() * 54);
        const ly = Math.min(geo.groundY - 4, this.pile.surfaceY(lx) - 4);
        this.pushDebris(x + (Math.random() - 0.5) * 10, y - 6, lx, ly);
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

  damageZombiesArea(x: number, y: number, radius: number, dmg: number): number {
    let killed = 0;
    for (const z of [...this.zombies]) {
      if (Math.hypot(z.x - x, z.y - 18 - y) > radius + 8) continue;
      const before = z.hp;
      z.hp -= dmg;
      z.hitFlash = Math.max(z.hitFlash, 0.1);
      if (z.hp <= 0) {
        this.killZombie(z);
        killed++;
      } else if (before > 0) {
        this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'zombie' });
      }
    }
    return killed;
  }

  damageArea(x: number, y: number, radius: number, dmg: number): number {
    const popped = this.pile.blast(x, y, radius, dmg);
    if (popped > 0) {
      this.kills += popped;
      this.scrap += popped;
      this.addChargeProgress(popped);
    }
    return popped;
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
    wp.cd = wp.cdMax;
    wp.flash = 0.24;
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
      accCells: 0,
      accKills: 0,
      emitT: 0,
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
      accCells: 0,
      accKills: 0,
      emitT: 0,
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

  /** 把一次持续打击攒下的击杀拆成几个血效爆点上报 */
  private flushStrikeFx(st: HeavyStrike, n: number): void {
    const cells = st.accCells;
    const kills = st.accKills;
    st.accCells = 0;
    st.accKills = 0;
    st.emitT = 0;
    if (cells + kills <= 0) return;
    let restC = cells;
    let restK = kills;
    for (let k = 0; k < n; k++) {
      const c = k === n - 1 ? restC : Math.floor(cells / n);
      const kk = k === n - 1 ? restK : Math.floor(kills / n);
      restC -= c;
      restK -= kk;
      if (c + kk <= 0) continue;
      let p: { x: number; y: number };
      if (st.kind === 'lasercannon') {
        // 光束指向瞄准点，血雾沿光束落点一带炸开
        const dist = Math.min(1500, Math.hypot(st.aimX - st.mx, st.aimY - st.my) + 60);
        const d = dist * (0.72 + Math.random() * 0.36);
        p = {
          x: Math.max(20, Math.min(geo.W - 20, st.mx + Math.cos(st.ang) * d)),
          y: Math.max(100, Math.min(geo.groundY - 6, st.my + Math.sin(st.ang) * d)),
        };
      } else {
        p = this.pickTracerTarget(st);
      }
      this.events.push({
        type: 'explode',
        x: p.x,
        y: p.y,
        radius: st.kind === 'lasercannon' ? 120 : 140,
        cells: c,
        zombieKills: kk,
        heavy: false,
      });
    }
  }

  /** 金属风暴单发命中：带内最近僵尸优先，否则削命中的尸山列顶格 */
  private damageAtPoint(x: number, y: number, dmg: number, du = false, tracer = false): { cells: number; kills: number } {
    let target: Zombie | null = null;
    let best = 34;
    for (const z of this.zombies) {
      if (z.state === 'inside') continue;
      const d = Math.hypot(z.x - x, z.y - 18 - y);
      if (d < best) {
        best = d;
        target = z;
      }
    }
    if (target) {
      const was = this.zombies.includes(target);
      let d = dmg;
      if (du && (target.kind === 'brute' || target.kind === 'butcher' || target.kind === 'hive' || target.kind === 'colossus')) d *= 1.6;
      this.hitZombie(target, d);
      if (tracer && this.zombies.includes(target) && Math.random() < 0.25) target.burn = Math.max(target.burn, 4);
      return { cells: 0, kills: was && !this.zombies.includes(target) ? 1 : 0 };
    }
    const col = Math.floor((x - geo.wallOuterX) / geo.cell);
    if (col >= 0 && col < geo.maxCols && this.pile.heights[col] > 0) {
      const before = this.kills;
      this.damagePile(col, dmg);
      if (tracer && Math.random() < 0.25) this.ignitePile(col, 4);
      return { cells: this.kills - before, kills: 0 };
    }
    return { cells: 0, kills: 0 };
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
          const r = this.damageAtPoint(px, py, st.dmg, st.du, st.tracer);
          st.accCells += r.cells;
          st.accKills += r.kills;
        }
        st.emitT += dt;
        if (st.emitT >= 0.1 && st.accCells + st.accKills > 0) this.flushStrikeFx(st, 2);
        if (st.t >= dur) {
          this.flushStrikeFx(st, 2);
          this.blasts.push({ x: st.aimX, y: Math.min(st.aimY, geo.groundY - 6), r: 280, t: 0, dur: 0.35, heavy: false });
          this.heavyStrikes.splice(i, 1);
        }
      } else {
        const dur = st.dur;
        const applyBeam = (ang: number, mul: number) => {
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const step = st.dps * mul * dt;
          for (const z of [...this.zombies]) {
            if (z.state === 'inside') continue;
            const rx = z.x - st.mx;
            const ry = z.y - 18 - st.my;
            const proj = rx * ux + ry * uy;
            if (proj < 0) continue;
            if (Math.abs(rx * uy - ry * ux) > st.hw) continue;
            const was = this.zombies.includes(z);
            this.hitZombie(z, step);
            if (was && !this.zombies.includes(z)) st.accKills++;
          }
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
            const before = this.kills;
            this.damagePile(c, step);
            if (st.ember) this.ignitePile(c, 4);
            st.accCells += this.kills - before;
          }
        };
        st.ang = st.aimAng;
        applyBeam(st.ang, 1);
        if (st.prism) {
          applyBeam(st.ang - 0.16, 0.55);
          applyBeam(st.ang + 0.16, 0.55);
        }
        st.emitT += dt;
        if (st.emitT >= 0.09 && st.accCells + st.accKills > 0) this.flushStrikeFx(st, 2);
        if (st.t >= dur) {
          this.flushStrikeFx(st, 2);
          this.heavyStrikes.splice(i, 1);
        }
      }
    }
  }

  tryClear(): boolean {
    if (this.status !== 'playing' || this.charges <= 0) return false;
    // 毁灭是净场：只移除/削弱目标，不触发亡语（母巢不放狂奔者、壮尸不补格）
    const { cells, profile } = this.pile.clear();
    this.pileBurn.fill(0);
    let insideKilled = 0;
    let fieldKills = 0;
    let bonusScrap = 0;
    for (const z of [...this.zombies]) {
      const def = enemyDefs[z.kind];
      const cd = def.clearDamage ?? 1;
      if (z.state === 'inside') {
        // 墙内僵尸必清
        insideKilled++;
        this.removeZombie(z);
        continue;
      }
      if (cd >= 1) {
        // 常规敌人：毁灭必杀
        fieldKills++;
        bonusScrap += z.scrap;
        this.removeZombie(z);
        continue;
      }
      // 壮尸与首领：只吃 clearDamage 比例的最大生命
      z.hp -= z.maxHp * cd;
      z.hitFlash = 0.15;
      this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'zombie' });
      if (z.hp <= 0) {
        fieldKills++;
        bonusScrap += z.scrap;
        if (z.boss) {
          this.bossKills++;
          this.bossKilledThisWave = true;
        }
        this.removeZombie(z);
      }
    }
    const mult = Math.min(2, 1 + 0.25 * Math.floor(cells / 50));
    this.kills += cells + insideKilled + fieldKills;
    let gained = Math.floor(cells * mult) + Math.floor(bonusScrap * mult);
    if (this.systemMods.has('sys_bloodtax')) gained = Math.floor(gained * 1.3);
    this.scrap += gained;
    this.clears++;
    this.maxClear = Math.max(this.maxClear, cells);
    this.charges--;
    this.breachTimer = 0;
    this.residueTimer = geo.residueSec;
    if (this.systemMods.has('sys_chain')) this.gainChargeProgress(Math.round(clearDef.killsPerCharge * 0.25));
    if (this.systemMods.has('sys_frost')) this.chillT = 4;
    if (this.systemMods.has('sys_immolate')) this.residueFireT = 6;
    if (this.systemMods.has('sys_aftershock')) this.aftershockT = 1;
    this.events.push({ type: 'clear', cells, profile, insideKilled });
    return true;
  }

  // ---------- 更新 ----------

  update(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    this.residueTimer = Math.max(0, this.residueTimer - dt);
    this.updateSpawn(dt);
    this.updateZombies(dt);
    updateWeapons(this, dt);
    this.updateHeavy(dt);
    this.updateProjectiles(dt);
    this.updatePileBurn(dt);
    this.updateModTimers(dt);
    this.drainPileMoves();
    this.updateDebris(dt);
    this.updateBreach(dt);
    if (this.mode === 'run') this.checkWaveDone();
  }

  private updateModTimers(dt: number): void {
    if (this.chillT > 0) this.chillT = Math.max(0, this.chillT - dt);
    if (this.residueFireT > 0) this.residueFireT = Math.max(0, this.residueFireT - dt);
    if (this.aftershockT > 0) {
      this.aftershockT -= dt;
      if (this.aftershockT <= 0) {
        this.aftershockT = -1;
        this.applyAftershock();
      }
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
    this.waveQueue = buildWaveQueue(def, this.contractLevel);
    this.waveIdx = 0;
    this.waveClock = 0;
    this.waveAllAt = -1;
    this.waveDone = false;
    this.bossKilledThisWave = false;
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
    if (this.time - this.waveAllAt >= waveCfg.residualCarrySec) this.waveDone = true;
  }

  /** 发放一把新武器到空槽位（武器位按顺序，绝境武器占屋顶空重器位） */
  grantWeapon(id: string, level = 1, mods: string[] = []): Weapon | null {
    if (this.hasWeapon(id)) return null;
    const def = weaponDefs[id];
    if (!def) return null;
    if (def.layer === 'heavy') {
      const occupied = new Set(this.roofHeavies.map((w) => Math.round(w.x)));
      const idx = specialSlots.findIndex((s) => !occupied.has(Math.round(s.x)));
      if (idx < 0) return null;
      const wp = createHeavy(id, idx, level, mods);
      this.weapons.push(wp);
      this.selectedHeavyId = id;
      return wp;
    }
    const idx = normalDeployOrder.find((i) => !this.weaponAtNormalSlot(i));
    if (idx === undefined) return null;
    const wp = createNormal(id, idx, level, mods);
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

  /** 新武器部署到玩家指定的空槽位（类型必须匹配：武器→n、绝境武器→s）；占用或类型不符返回 null */
  /** 校验某把武器能否部署到指定槽位（类型必须匹配：武器→n、绝境武器→s；槽位须为空且未拥有该武器） */
  canDeployWeapon(id: string, slotKey: string): boolean {
    if (this.hasWeapon(id)) return false;
    const def = weaponDefs[id];
    const p = parseSlotKey(slotKey);
    if (!def || !p) return false;
    if (def.layer === 'heavy') return p.kind === 's' && !!specialSlots[p.index] && !this.weaponAtSpecialSlot(p.index);
    return p.kind === 'n' && !!normalSlots[p.index] && !this.weaponAtNormalSlot(p.index);
  }

  /** 新武器部署到玩家指定的空槽位（类型必须匹配：武器→n、绝境武器→s）；占用或类型不符返回 null */
  deployWeapon(id: string, slotKey: string, level = 1, mods: string[] = []): Weapon | null {
    if (!this.canDeployWeapon(id, slotKey)) return null;
    const def = weaponDefs[id];
    const p = parseSlotKey(slotKey)!;
    if (def.layer === 'heavy') {
      const wp = createHeavy(id, p.index, level, mods);
      this.weapons.push(wp);
      this.selectedHeavyId = id;
      return wp;
    }
    const wp = createNormal(id, p.index, level, mods);
    this.weapons.push(wp);
    return wp;
  }


  /** 挪动/交换已有武器：目标为空则移到该槽位，有同类武器则两者交换；跨类（武器↔屋顶重器）或同一槽返回 false */
  moveWeapon(weaponId: string, slotKey: string): boolean {
    const wp = this.weaponById(weaponId);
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

  addWeaponMod(id: string, modId: string): boolean {
    const wp = this.weaponById(id);
    if (!wp || wp.mods.includes(modId)) return false;
    wp.mods.push(modId);
    applyWeaponStats(wp);
    return true;
  }

  upgradeWeapon(id: string): boolean {
    const wp = this.weaponById(id);
    if (!wp || wp.level >= 3) return false;
    wp.level++;
    applyWeaponStats(wp);
    return true;
  }

  addSystemMod(id: string): void {
    this.systemMods.add(id);
  }

  /** 直接推进毁灭充能进度（补给/连锁回路用，可能自然转成毁灭次数） */
  gainChargeProgress(n: number): void {
    this.addChargeProgress(n);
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
    this.pile.addMass(z.mass);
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

  private updateZombies(dt: number): void {
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z) continue;
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
      // 燃烧伤害（喷火塔点燃）
      if (z.slowT > 0) z.slowT = Math.max(0, z.slowT - dt);
      const slow = z.slowT > 0 && (z.state === 'climb' || z.state === 'wallclimb') ? 0.5 : 1;
      const chill = this.chillT > 0 ? 0.6 : 1;
      if (z.burn > 0) {
        z.burn = Math.max(0, z.burn - dt);
        z.hp -= BURN_DPS * this.rule.burnDpsMult * dt;
        if (z.hp <= 0) {
          this.killZombie(z);
          continue;
        }
      }
      if (z.kind === 'brute') z.anim += dt * 2.4;
      else if (z.kind === 'colossus' || z.kind === 'hive' || z.kind === 'butcher') z.anim += dt * 1.8;
      else z.anim += dt * (z.state === 'wallclimb' ? 5 : 4.2);
      z.frame = Math.floor(z.anim) % 4;

      if (z.state === 'walk') {
        const def = enemyDefs[z.kind];
        // 攻墙巨像：不爬尸山，走到墙边停下，每 smashEvery 秒强制 2 只行尸翻入墙内
        if (z.kind === 'colossus') {
          if (z.x > geo.wallOuterX + 36) {
            z.x -= z.speed * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = def.smashEvery ?? 6;
              for (let k = 0; k < (def.smashCount ?? 2); k++) {
                const nz = this.makeZombie('walker', geo.wallOuterX);
                this.enterInside(nz, true);
                this.zombies.push(nz);
              }
            }
          }
          continue;
        }
        // 喷吐者：停在距墙 stopDistancePx 处，每 disableEvery 秒停用 1 个随机武器位
        if (z.kind === 'spitter') {
          const stopX = geo.wallOuterX + (def.stopDistancePx ?? 4320) * K;
          if (z.x > stopX) {
            z.x -= z.speed * dt;
          } else {
            z.castT -= dt;
            if (z.castT <= 0) {
              z.castT = (def.disableEvery ?? 3.5) * this.rule.spitterIntervalMult;
              const cands = this.weapons.filter((w) => w.disabled <= 0);
              if (cands.length > 0) {
                const wp = cands[Math.floor(Math.random() * cands.length)];
                wp.disabled = def.disableSec ?? 3;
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
            for (let k = 0; k < (def.spawnCount ?? 2); k++) {
              this.spawnZombie('walker', Math.min(geo.spawnX, z.x + 16 + k * 14));
            }
          }
        }
        z.x -= z.speed * chill * dt;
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
        z.x -= z.speed * 1.15 * mult * slow * chill * dt;
        if (z.x <= geo.wallOuterX + 3) {
          z.x = geo.wallOuterX;
          this.absorb(z);
          continue;
        }
        z.y = this.pile.surfaceY(z.x);
        continue;
      }

      if (z.state === 'wallclimb') {
        z.y -= enemyClimbSpeed() * slow * chill * dt;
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
        let cells = this.damageArea(p.tx, p.ty, p.radius, p.damage);
        let zombieKills = this.damageZombiesArea(p.tx, p.ty, p.radius, p.damage);
        if (p.thermo) this.igniteArea(p.tx, p.radius, 4);
        if (p.cluster) {
          for (let k = 0; k < 4; k++) {
            const ox = Math.max(20, Math.min(geo.W - 20, p.tx + (Math.random() - 0.5) * p.radius * 0.9));
            const oy = Math.max(80, Math.min(geo.groundY - 20, p.ty + (Math.random() - 0.5) * p.radius * 0.7));
            cells += this.damageArea(ox, oy, p.radius * 0.45, p.damage * 0.35);
            zombieKills += this.damageZombiesArea(ox, oy, p.radius * 0.45, p.damage * 0.35);
            this.blasts.push({ x: ox, y: oy, r: p.radius * 0.5, t: 0, dur: 0.35, heavy: true });
          }
        }
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.08, t: 0, dur: 0.5, heavy: true });
        this.events.push({ type: 'explode', x: p.tx, y: p.ty, radius: p.radius, cells, zombieKills, heavy: true });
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
        const cells = this.damageArea(p.tx, p.ty, p.radius, p.damage);
        const zombieKills = this.damageZombiesArea(p.tx, p.ty, p.radius, p.damage);
        if (p.white) this.igniteArea(p.tx, p.radius, 5);
        if (p.stun) {
          for (const z of this.zombies) {
            if (Math.hypot(z.x - p.tx, z.y - 18 - p.ty) <= p.radius + 8) z.slowT = 3;
          }
        }
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.5, t: 0, dur: 0.4, heavy: false });
        this.events.push({ type: 'explode', x: p.tx, y: p.ty, radius: p.radius, cells, zombieKills, heavy: false });
      }
    }
  }

  /** 尸山燃烧（喷火塔点燃）：每 0.25 秒结算一次伤害；酸雨幕燃烧伤害 ×1.5 */
  private updatePileBurn(dt: number): void {
    if (this.residueFireT > 0) {
      // 残焰：残骸带燃烧 6 秒，点燃靠近墙脚的新僵尸
      for (const z of this.zombies) {
        if (z.state === 'inside') continue;
        if (z.x < geo.wallOuterX + geo.cell * 4) z.burn = Math.max(z.burn, 0.6);
      }
    }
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

  /** 二次坍缩：毁灭 1 秒后再对残存目标造成 50% 毁灭伤害 */
  private applyAftershock(): void {
    for (const z of [...this.zombies]) {
      if (z.state === 'inside') continue;
      const cd = enemyDefs[z.kind].clearDamage ?? 1;
      if (cd >= 1) {
        this.removeZombie(z);
        continue;
      }
      const hp0 = z.hp;
      z.hp -= z.maxHp * cd * 0.5;
      z.hitFlash = 0.15;
      this.events.push({ type: 'hit', x: z.x, y: z.y - 18, kind: 'zombie' });
      if (z.hp <= 0) {
        this.removeZombie(z);
        if (z.boss) {
          this.bossKills++;
          this.bossKilledThisWave = true;
        }
        this.kills++;
        this.scrap += z.scrap;
        void hp0;
      }
    }
    for (let c = 0; c < geo.maxCols; c++) {
      if (this.pile.heights[c] > 0) this.damagePile(c, PILE_CELL_HP * 0.5);
    }
  }

  private updateBreach(dt: number): void {
    if (this.insideCount >= this.breachLimit) {
      this.breachTimer += dt;
      if (this.breachTimer >= this.breachHold) {
        if (this.perks.has('emergency_seal') && !this.emergencySealUsed) {
          this.emergencySealUsed = true;
          for (const z of [...this.zombies]) {
            if (z.state === 'inside') this.removeZombie(z);
          }
          this.breachTimer = 0;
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
        const z = this.makeZombie('walker', geo.wallOuterX);
        this.enterInside(z, true);
        this.zombies.push(z);
      }
    } else {
      this.overflowTimer = Math.min(this.overflowTimer, 0.3);
    }
  }
}

export { PILE_CELL_HP };
