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
  specialSlots,
  spawnTable,
  weaponDefs,
} from './config';
import { Pile } from './pile';
import type { EnemyKind } from './config';
import type { BlastFx, HeavyStrike, HeavyTracer, Phase, Projectile, WorldEvent, Zombie, Debris } from './types';
import { createHeavy, createWeapons, muzzlePos, updateWeapons } from './weapons';
import { weaponRadius } from './config';
import type { Weapon } from './types';

export class World {
  pile = new Pile();
  zombies: Zombie[] = [];
  weapons: Weapon[] = createWeapons();
  projectiles: Projectile[] = [];
  /** 塌方时翻滚的尸体，纯视觉 */
  debris: Debris[] = [];
  /** 正在进行的大杀器打击（金属风暴弹幕 / 激光炮扫射） */
  heavyStrikes: HeavyStrike[] = [];
  /** 金属风暴的全屏曳光，纯视觉 */
  heavyTracers: HeavyTracer[] = [];
  /** 导弹落点 / 迫击炮落点的爆炸冲击环，纯视觉 */
  blasts: BlastFx[] = [];
  events: WorldEvent[] = [];

  time = 0;
  /** 可用的城墙清算次数（有限，靠武器击杀充能获得） */
  charges: number = clearDef.startingCharges;
  /** 当前这一发清算已积累的武器击杀数 */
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

  private nextId = 1;
  private spawnTimer = 0.5;
  private climberTimer = 5;
  private overflowTimer = 0;
  private burnAcc = 0;
  private bossSpawned: Record<string, boolean> = {};
  /**
   * 当前选中的大杀器 id：只表示“左键战场时触发哪一把”，
   * 与屋顶装配（mountHeavy）和按钮触发（fireHeavyWith / fireHeavyAtSlot）互不影响。
   */
  selectedHeavyId = 'lasercannon';

  /** 供渲染与 UI 读取的派生值 */
  get insideCount(): number {
    let n = 0;
    for (const z of this.zombies) if (z.state === 'inside') n++;
    return n;
  }

  /** 屋顶大杀器按特殊位从左到右排列 */
  get roofHeavies(): Weapon[] {
    return this.weapons.filter((w) => w.heavy).sort((a, b) => a.x - b.x);
  }

  /** 当前选中的大杀器（左键战场时触发） */
  get heavyWeapon(): Weapon | undefined {
    return this.weapons.find((w) => w.heavy && w.id === this.selectedHeavyId) ?? this.roofHeavies[0];
  }

  /** 武器击杀（杀僵尸或削掉尸山格）给清算充能：每 killsPerCharge 次 +1，最多存 maxCharges */
  private addChargeProgress(n: number): void {
    if (n <= 0 || this.charges >= clearDef.maxCharges) return;
    this.chargeKills += n;
    while (this.chargeKills >= clearDef.killsPerCharge && this.charges < clearDef.maxCharges) {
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
    if (kind === 'spitter') castT = (def.disableEvery ?? 3.5) * (0.4 + Math.random() * 0.6);
    else if (kind === 'hive') castT = def.spawnEvery ?? 5;
    else if (kind === 'colossus') castT = def.smashEvery ?? 6;
    return {
      id: this.nextId++,
      kind,
      state: 'walk',
      x,
      y: geo.groundY,
      hp: Math.round(def.hp * DEMO_HP),
      maxHp: Math.round(def.hp * DEMO_HP),
      speed: enemySpeed(kind) * (0.86 + Math.random() * 0.28),
      mass: def.mass,
      scrap: def.scrap,
      anim: Math.random() * 4,
      frame: Math.floor(Math.random() * 4),
      t: 0,
      hitFlash: 0,
      burn: 0,
      castT,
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
      // 被削下来的尸体从坡面滚落，给普通武器削顶一点实感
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
   * 仅换装（demo 展示用）：把大杀器装到第 2 特殊位，替换该位原有武器。
   * 不改选中；已在屋顶则不动；若换下的正是当前选中武器，则选中回退到仍在屋顶的另一把。
   */
  mountHeavy(id: string): void {
    if (!weaponDefs[id]) return;
    if (this.weapons.some((w) => w.heavy && w.id === id)) return;
    const slot1X = specialSlots[1].x;
    const replaced = this.weapons.find((w) => w.heavy && w.x === slot1X);
    const next = this.weapons.filter((w) => w !== replaced);
    next.push(createHeavy(id, 1));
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

  shootMortar(sx: number, sy: number, tx: number, ty: number): void {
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
      dur: 0.55,
      arc: 130,
      radius: weaponRadius('mortar'),
      damage: def.damage ?? 30,
    });
  }

  /**
   * 触发指定的屋顶大杀器：只检查这把武器自己的冷却，不改选中、不改装配。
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
    else if (wp.id === 'metalstorm') this.startMetalstorm(m, ax, ay);
    else if (wp.id === 'lasercannon') this.startLasercannon(m, ax, ay);
    else return false;
    wp.cd = wp.cdMax;
    wp.flash = 0.24;
    return true;
  }

  /** 触发屋顶第 index 个特殊位的大杀器（按钮触发用，与选中无关） */
  fireHeavyAtSlot(index: number, tx: number, ty: number): boolean {
    const wp = this.roofHeavies[index];
    return wp ? this.fireHeavyWith(wp, tx, ty) : false;
  }

  /** 左键战场：触发当前选中的大杀器 */
  fireHeavy(tx: number, ty: number): boolean {
    const wp = this.heavyWeapon;
    return wp ? this.fireHeavyWith(wp, tx, ty) : false;
  }

  /** 导弹：六联装齐射六枚，沿同一目标点飞行、只带小幅散布；每枚落点做一次局部圆形范围爆破 */
  private startMissile(wp: Weapon, _m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.missile;
    const salvo = def.salvo ?? 6;
    const kill = def.kill;
    const radius = (kill.radius ?? 1440) * K;
    const scatterX = (kill.scatterX ?? 576) * K;
    const scatterY = (kill.scatterY ?? 360) * K;
    // 六联装发射管（与导弹精灵 2 排 × 3 列对齐）
    const left = wp.x - 64;
    const top = wp.y - 96;
    const tubes: { x: number; y: number }[] = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) tubes.push({ x: left + 42 + c * 21 + 9, y: top + 31 + r * 18 + 8 });
    }
    for (let i = 0; i < salvo; i++) {
      const tube = tubes[i % tubes.length];
      // 六发大体沿同一方向飞向瞄准点，只带小幅散布（数据里 576×360 逻辑像素 = 屏幕 ±32 × ±20）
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
        damage: def.damage ?? 40,
      });
    }
  }

  private startMetalstorm(m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.metalstorm;
    this.heavyStrikes.push({
      kind: 'metalstorm',
      t: 0,
      dur: def.burstSeconds ?? 3,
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
    });
  }

  private startLasercannon(m: { x: number; y: number }, tx: number, ty: number): void {
    const def = weaponDefs.lasercannon;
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
  private damageAtPoint(x: number, y: number, dmg: number): { cells: number; kills: number } {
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
      this.hitZombie(target, dmg);
      return { cells: 0, kills: was && !this.zombies.includes(target) ? 1 : 0 };
    }
    const col = Math.floor((x - geo.wallOuterX) / geo.cell);
    if (col >= 0 && col < geo.maxCols && this.pile.heights[col] > 0) {
      const before = this.kills;
      this.damagePile(col, dmg);
      return { cells: this.kills - before, kills: 0 };
    }
    return { cells: 0, kills: 0 };
  }

  /** 推进大杀器持续打击：金属风暴 1 秒弹幕带、激光炮 1.8 秒直线贯穿光束，都只结算各自杀伤形状内的目标 */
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
        const def = weaponDefs.metalstorm;
        const rounds = def.burstRounds ?? 300;
        const dur = def.burstSeconds ?? 1;
        const want = st.t >= dur ? rounds : Math.min(rounds, Math.floor((st.t / dur) * rounds));
        const n = Math.max(0, want - st.fired);
        st.fired = want;
        const kill = def.kill;
        const hw = (kill.halfWidth ?? 1080) * K;
        const hh = (kill.halfHeight ?? 1620) * K;
        for (let k = 0; k < n; k++) {
          const raw = this.pickTracerTarget(st);
          const px = Math.max(st.aimX - hw, Math.min(st.aimX + hw, raw.x));
          const py = Math.max(st.aimY - hh, Math.min(st.aimY + hh, raw.y));
          // 曳光从六孔炮口面板起飞（炮口中心 ±3 × ±12，落点仍集中在瞄准点附近）
          this.heavyTracers.push({
            x0: st.mx + (Math.random() - 0.5) * 6,
            y0: st.my + (Math.random() - 0.5) * 24,
            x1: px,
            y1: py,
            t: 0,
            dur: 0.09,
          });
          // 范围攻击·竖直带：每发只结算落点处一个目标（僵尸或尸山格）
          const r = this.damageAtPoint(px, py, def.damage ?? 4);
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
        const def = weaponDefs.lasercannon;
        const dur = def.duration ?? 3;
        const kill = def.kill;
        const hw = (kill.halfWidth ?? 720) * K;
        const dmg = (def.dps ?? 90) * dt;
        // 穿透攻击·直线：光束锁在瞄准方向，带内所有僵尸与尸山列顶格都吃伤害
        st.ang = st.aimAng;
        const ux = Math.cos(st.ang);
        const uy = Math.sin(st.ang);
        for (const z of [...this.zombies]) {
          if (z.state === 'inside') continue;
          const rx = z.x - st.mx;
          const ry = z.y - 18 - st.my;
          const proj = rx * ux + ry * uy;
          if (proj < 0) continue;
          if (Math.abs(rx * uy - ry * ux) > hw) continue;
          this.hitZombie(z, dmg);
          if (!this.zombies.includes(z)) st.accKills++;
        }
        // 粗束是一个朝右的射线带（ux 恒 > 0）。尸山列是竖直线段 [topY, groundY]，
        // 只要这条线段有任何一点落在光带内，光束就切穿了这列：按贯穿结算，不只判列顶。
        for (let c = 0; c < geo.maxCols; c++) {
          if (this.pile.heights[c] <= 0) continue;
          const cx = this.pile.columnX(c);
          const topY = this.pile.topY(c);
          const dx = cx - st.mx;
          // |dx*uy - (y-my)*ux| <= hw  →  y 落在光带内的区间
          let lo = st.my + (dx * uy - hw) / ux;
          let hi = st.my + (dx * uy + hw) / ux;
          // 只算射线前方：proj = dx*ux + (y-my)*uy >= 0
          if (uy > 1e-6) lo = Math.max(lo, st.my - (dx * ux) / uy);
          else if (uy < -1e-6) hi = Math.min(hi, st.my - (dx * ux) / uy);
          else if (dx * ux < 0) continue;
          if (hi < topY || lo > geo.groundY) continue;
          const before = this.kills;
          this.damagePile(c, dmg);
          st.accCells += this.kills - before;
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
    // 清算是净场：只移除/削弱目标，不触发亡语（母巢不放狂奔者、壮尸不补格）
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
        // 常规敌人：清算必杀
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
        this.removeZombie(z);
      }
    }
    const mult = Math.min(2, 1 + 0.25 * Math.floor(cells / 50));
    this.kills += cells + insideKilled + fieldKills;
    this.scrap += Math.floor(cells * mult) + Math.floor(bonusScrap * mult);
    this.clears++;
    this.maxClear = Math.max(this.maxClear, cells);
    this.charges--;
    this.breachTimer = 0;
    this.residueTimer = geo.residueSec;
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
    this.drainPileMoves();
    this.updateDebris(dt);
    this.updateBreach(dt);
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
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const interval = 0.16 - 0.06 * Math.min(1, this.time / 100);
      this.spawnTimer = interval * (0.75 + Math.random() * 0.5);
      this.spawnOne();
    }
    this.climberTimer -= dt;
    if (this.time > 18 && this.climberTimer <= 0) {
      this.climberTimer = 6 + Math.random() * 4;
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
      if (z.burn > 0) {
        z.burn = Math.max(0, z.burn - dt);
        z.hp -= BURN_DPS * dt;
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
              z.castT = def.disableEvery ?? 3.5;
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
        z.x -= z.speed * 1.15 * mult * dt;
        if (z.x <= geo.wallOuterX + 3) {
          z.x = geo.wallOuterX;
          this.absorb(z);
          continue;
        }
        z.y = this.pile.surfaceY(z.x);
        continue;
      }

      if (z.state === 'wallclimb') {
        z.y -= enemyClimbSpeed() * dt;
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
        // 大杀器导弹：每枚在落点做一次圆形范围爆破（只伤害半径内目标）
        const cells = this.damageArea(p.tx, p.ty, p.radius, p.damage);
        const zombieKills = this.damageZombiesArea(p.tx, p.ty, p.radius, p.damage);
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.08, t: 0, dur: 0.5, heavy: true });
        this.events.push({
          type: 'explode',
          x: p.tx,
          y: p.ty,
          radius: p.radius,
          cells,
          zombieKills,
          heavy: true,
        });
      } else {
        const cells = this.damageArea(p.tx, p.ty, p.radius, p.damage);
        const zombieKills = this.damageZombiesArea(p.tx, p.ty, p.radius, p.damage);
        this.blasts.push({ x: p.tx, y: p.ty, r: p.radius * 1.5, t: 0, dur: 0.4, heavy: false });
        this.events.push({ type: 'explode', x: p.tx, y: p.ty, radius: p.radius, cells, zombieKills, heavy: false });
      }
    }
  }

  /** 尸山燃烧（喷火塔点燃）：每 0.25 秒结算一次伤害 */
  private updatePileBurn(dt: number): void {
    this.burnAcc += dt;
    if (this.burnAcc < 0.25) return;
    const step = this.burnAcc;
    this.burnAcc = 0;
    for (let c = 0; c < geo.maxCols; c++) {
      if (this.pileBurn[c] <= 0) continue;
      this.pileBurn[c] = Math.max(0, this.pileBurn[c] - step);
      if (this.pile.heights[c] > 0) this.damagePile(c, BURN_DPS * step);
    }
  }

  private updateBreach(dt: number): void {
    if (this.insideCount >= geo.breachCount) {
      this.breachTimer += dt;
      if (this.breachTimer >= geo.breachHold) {
        this.status = 'defeat';
        this.events.push({ type: 'defeat' });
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
