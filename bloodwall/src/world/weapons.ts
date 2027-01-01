import { enemyDefs, geo, isBigZombie, muzzleOffset, normalSlots, specialSlots, weaponDefs, weaponRadius } from './config';
import { K } from './config';
import type { PileUnit } from './pile';
import type { Weapon, WeaponKind, Zombie } from './types';
import type { World } from './world';
import { applyWeaponStats } from './weaponStats';

function def(id: string) {
  const d = weaponDefs[id];
  if (!d) throw new Error(`未知武器：${id}`);
  return d;
}

let weaponSeq = 0;

function make(
  id: string,
  kind: WeaponKind,
  x: number,
  y: number,
  heavy: boolean,
  level = 1,
  mods: string[] = [],
  overclock = 0,
): Weapon {
  const d = def(id);
  const wp: Weapon = {
    id,
    uid: `w${++weaponSeq}`,
    name: d.name,
    kind,
    heavy,
    x,
    y,
    reach: kind === 'special' ? geo.range.special : geo.range.normal * (d.rangeFactor ?? 1),
    minRange: id === 'mortar' ? geo.range.mortarMin : 0,
    timer: 0.15 + Math.random() * 0.1,
    cd: 0,
    cdMax: 1,
    flash: 0,
    aimX: 0,
    aimY: 0,
    beamOn: false,
    pellets: d.pellets ?? 1,
    yell: 0,
    suppress: 0,
    suppressFactor: 1,
    cdSlowT: 0,
    heat: 0,
    level,
    overclock,
    mods: [...mods],
    dmg: 0,
    dps: 0,
    pierce: 1,
    maxTargets: 1,
    radius: 0,
    salvo: 0,
    rounds: 0,
    burstDur: 0,
    rampMax: 1,
    rampSec: 3,
    knock: 0,
    burnDur: 0,
    shots: 0,
  };
  applyWeaponStats(wp);
  return wp;
}

/**
 * 武器（最多 12 座，墙内四层甲板 × 3 槽）与重器（最多 3 座，庇护所屋顶）分开放置。
 * demo 配置（四层从四楼到一楼都放武器）：
 * - 四楼：近防炮 / 激光塔 / 机枪塔
 * - 三楼：机枪塔 / 霰弹枪塔 / 喷火塔
 * - 二楼：迫击炮塔 / 霰弹枪塔 / 空槽
 * - 一楼：机枪塔 / 空槽 / 空槽
 * - 屋顶重器位：激光炮 / 金属风暴 / 导弹（三把同时在场）
 */
export function createWeapons(): Weapon[] {
  return [
    make('ciws', 'normal', normalSlots[0].x, normalSlots[0].y, false),
    make('laser', 'normal', normalSlots[1].x, normalSlots[1].y, false),
    make('mg', 'normal', normalSlots[2].x, normalSlots[2].y, false),
    make('mg', 'normal', normalSlots[3].x, normalSlots[3].y, false),
    make('shotgun', 'normal', normalSlots[4].x, normalSlots[4].y, false),
    make('flamer', 'normal', normalSlots[5].x, normalSlots[5].y, false),
    make('mortar', 'normal', normalSlots[6].x, normalSlots[6].y, false),
    make('shotgun', 'normal', normalSlots[7].x, normalSlots[7].y, false),
    make('mg', 'normal', normalSlots[9].x, normalSlots[9].y, false),
    createHeavy('lasercannon', 0),
    createHeavy('metalstorm', 1),
    createHeavy('missile', 2),
  ];
}

/** 造一座绝境武器放在指定屋顶重器位 */
export function createHeavy(id: string, slotIndex = 0, level = 1, mods: string[] = [], overclock = 0): Weapon {
  const slot = specialSlots[Math.max(0, Math.min(specialSlots.length - 1, slotIndex))];
  return make(id, 'special', slot.x, slot.y, true, level, mods, overclock);
}

/** 造一座武器放在墙内指定武器位（按 normalSlots 顺序） */
export function createNormal(id: string, slotIndex = 0, level = 1, mods: string[] = [], overclock = 0): Weapon {
  const slot = normalSlots[Math.max(0, Math.min(normalSlots.length - 1, slotIndex))];
  return make(id, 'normal', slot.x, slot.y, false, level, mods, overclock);
}

export function muzzlePos(wp: Weapon): { x: number; y: number } {
  const off = muzzleOffset[wp.id] ?? { dx: 30, dy: -30 };
  return { x: wp.x + off.dx, y: wp.y + off.dy };
}

/** 目标点是否落在武器的攻击范围内：武器为以炮口为圆心的完整圆形，迫击炮扣掉内径成完整环形；绝境武器为全屏 */
export function inWeaponRange(wp: Weapon, x: number, y: number): boolean {
  if (wp.kind === 'special') return x >= 0 && x <= geo.W && y >= 0 && y <= geo.H;
  const m = muzzlePos(wp);
  const d = Math.hypot(x - m.x, y - m.y);
  if (d > wp.reach) return false;
  if (d < wp.minRange) return false;
  return true;
}

/**
 * 僵尸对关卡失守的威胁评分（越高越该先打）：
 * - 移动速度：以行尸 360 为基准折算 30 分，速度越快分越高（疾行者 40.5、狂奔者 72、攀墙者 39）；
 * - 可翻墙（攀墙者 kind=climber）：+90 分，优先清楚；
 * - 正沿墙面上爬（state=wallclimb）：再 +150 分，马上翻入墙内；
 * - 在尸山坡面向上爬（state=climb）：+20 分，更接近山顶溢出；
 * - 已翻入墙内（state=inside）：+220 分，直接计入失守倒计时。
 * - 首领：+120 分（高于普通潮，仍低于翻墙/墙内威胁），让首领不会在残局里排在最后被无限拖延。
 */
export function threatScore(z: Zombie): number {
  const base = enemyDefs.walker?.speed ?? 360;
  let score = (z.speed / base) * 30;
  if (z.kind === 'climber') score += 90;
  if (z.state === 'wallclimb') score += 150;
  else if (z.state === 'climb') score += 20;
  if (z.state === 'inside') score += 220;
  if (z.boss) score += 120;
  return score;
}

interface Target {
  x: number;
  y: number;
  col?: number;
  z?: Zombie;
  /** 尸山里的某个个体（与活动僵尸共用同一套伤害结算） */
  unit?: PileUnit;
}

/** 某列尸山顶上的个体作为目标（没有则 null） */
function pileTargetAt(w: World, col: number, jitter = 0): Target | null {
  const unit = w.pile.topUnit(col);
  if (!unit) return null;
  const c = w.pile.topCenter(col);
  return { x: c.x + jitter, y: c.y, unit, col };
}

/**
 * 自动武器统一索敌：在自身完整圆形/环形射程内，优先锁定威胁评分最高的僵尸
 * （已入墙 / 正在爬墙 / 可翻墙的攀墙者 / 移动速度更快者；同分取离炮口最近的一只，行走/攀墙/爬坡/墙内一视同仁）；
 * 射程内一只僵尸都没有时，才退回去削射程内最高的几列尸山。
 */
export function pickTarget(w: World, wp: Weapon): Target | null {
  const m = muzzlePos(wp);
  let best: Zombie | null = null;
  let bestScore = -Infinity;
  let bestD = Infinity;
  for (const z of w.zombies) {
    const py = z.y - 18;
    if (!inWeaponRange(wp, z.x, py)) continue;
    const score = threatScore(z);
    const d = Math.hypot(z.x - m.x, py - m.y);
    if (score > bestScore || (score === bestScore && d < bestD)) {
      bestScore = score;
      bestD = d;
      best = z;
    }
  }
  if (best) return { x: best.x, y: best.y - 18, z: best };

  // 射程内没有僵尸：削射程内最高的几列尸山表层（按列顶个体结算，种类血量各自计算）
  const cols: number[] = [];
  for (let i = 0; i < geo.maxCols; i++) {
    if (w.pile.heights[i] <= 0 || !w.pile.topUnit(i)) continue;
    const cx = w.pile.columnX(i);
    const cy = w.pile.topCenter(i).y;
    if (!inWeaponRange(wp, cx, cy)) continue;
    cols.push(i);
  }
  if (cols.length === 0) return null;
  cols.sort((a, b) => w.pile.heights[b] - w.pile.heights[a]);
  const pool = cols.slice(0, Math.min(5, cols.length));
  const col = pool[Math.floor(Math.random() * pool.length)];
  return pileTargetAt(w, col, (Math.random() - 0.5) * 14);
}

/** 杀伤形状内的一个命中目标：移动中的僵尸，或尸山里的个体 */
interface Hit {
  proj: number;
  z?: Zombie;
  unit?: PileUnit;
  col?: number;
}

/** 把 dy 区间按线性不等式 a*dy <= b 裁剪；返回 null 表示无解 */
function clipLe(lo: number, hi: number, a: number, b: number): [number, number] | null {
  if (Math.abs(a) < 1e-9) return b >= 0 ? [lo, hi] : null;
  if (a > 0) hi = Math.min(hi, b / a);
  else lo = Math.max(lo, b / a);
  return lo <= hi ? [lo, hi] : null;
}

function minProjInInterval(dx: number, ux: number, uy: number, iv: [number, number] | null): number {
  if (!iv) return -1;
  const p0 = dx * ux + iv[0] * uy;
  const p1 = dx * ux + iv[1] * uy;
  return Math.max(0, Math.min(p0, p1));
}

/**
 * 竖直列线段 x=cx, y∈[topY,groundY] 与扇形是否相交。
 * 扇形条件：proj∈[0,reach]，且 |perp| ≤ max(18, proj*tan)（与僵尸点判定同一公式）。
 * 命中时返回线段内离炮口最近的投影距离，未命中返回 -1。
 */
function columnInConeProj(
  mx: number,
  my: number,
  ux: number,
  uy: number,
  tan: number,
  reach: number,
  cx: number,
  topY: number,
  groundY: number,
): number {
  const dx = cx - mx;
  let base = clipLe(topY - my, groundY - my, -uy, dx * ux);
  if (!base) return -1;
  base = clipLe(base[0], base[1], uy, reach - dx * ux);
  if (!base) return -1;
  // 近距恒定半宽 18 的条带
  let strip = clipLe(base[0], base[1], -ux, 18 - dx * uy);
  if (strip) strip = clipLe(strip[0], strip[1], ux, 18 + dx * uy);
  // 随距离张开的楔形
  let wedge = clipLe(base[0], base[1], -ux - tan * uy, tan * dx * ux - dx * uy);
  if (wedge) wedge = clipLe(wedge[0], wedge[1], ux - tan * uy, tan * dx * ux + dx * uy);
  return Math.max(minProjInInterval(dx, ux, uy, strip), minProjInInterval(dx, ux, uy, wedge));
}

/** 竖直列线段与直线带（proj∈[0,reach]、|perp|≤halfWidth）相交时返回最近投影，否则 -1 */
function columnInLineProj(
  mx: number,
  my: number,
  ux: number,
  uy: number,
  halfWidth: number,
  reach: number,
  cx: number,
  topY: number,
  groundY: number,
): number {
  const dx = cx - mx;
  let iv = clipLe(topY - my, groundY - my, -uy, dx * ux);
  if (!iv) return -1;
  iv = clipLe(iv[0], iv[1], uy, reach - dx * ux);
  if (!iv) return -1;
  iv = clipLe(iv[0], iv[1], -ux, halfWidth - dx * uy);
  if (!iv) return -1;
  iv = clipLe(iv[0], iv[1], ux, halfWidth + dx * uy);
  if (!iv) return -1;
  return minProjInInterval(dx, ux, uy, iv);
}

/** 扇形/锥形范围查询：从炮口朝瞄准方向张开半角，返回带内僵尸与尸山列（按离炮口由近到远） */
function coneTargets(w: World, wp: Weapon, aimX: number, aimY: number, halfAngleDeg: number): Hit[] {
  const m = muzzlePos(wp);
  const dx = aimX - m.x;
  const dy = aimY - m.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const tan = Math.tan((halfAngleDeg * Math.PI) / 180);
  const projInCone = (px: number, py: number): number => {
    const rx = px - m.x;
    const ry = py - m.y;
    const proj = rx * ux + ry * uy;
    if (proj < 0 || proj > wp.reach) return -1;
    const perp = Math.abs(rx * uy - ry * ux);
    return perp <= Math.max(18, proj * tan) ? proj : -1;
  };
  const hits: Hit[] = [];
  for (const z of w.zombies) {
    const proj = projInCone(z.x, z.y - 18);
    if (proj >= 0) hits.push({ z, proj });
  }
  for (let c = 0; c < geo.maxCols; c++) {
    if (w.pile.heights[c] <= 0) continue;
    const proj = columnInConeProj(m.x, m.y, ux, uy, tan, wp.reach, w.pile.columnX(c), w.pile.topY(c), geo.groundY);
    if (proj < 0) continue;
    const unit = w.pile.topUnit(c);
    if (unit) hits.push({ unit, col: c, proj });
  }
  hits.sort((a, b) => a.proj - b.proj);
  const seen = new Set<PileUnit>();
  return hits.filter((h) => {
    if (!h.unit) return true;
    if (seen.has(h.unit)) return false;
    seen.add(h.unit);
    return true;
  });
}

/** 直线贯穿查询：沿瞄准方向的光束带内 zombies 与尸山列按距离排序（同一把尺子量两类目标） */
function lineTargets(w: World, wp: Weapon, aimX: number, aimY: number, halfWidth: number): Hit[] {
  const m = muzzlePos(wp);
  const dx = aimX - m.x;
  const dy = aimY - m.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const hits: Hit[] = [];
  for (const z of w.zombies) {
    const rx = z.x - m.x;
    const ry = z.y - 18 - m.y;
    const proj = rx * ux + ry * uy;
    if (proj < 0 || proj > wp.reach) continue;
    if (Math.abs(rx * uy - ry * ux) > halfWidth) continue;
    hits.push({ z, proj });
  }
  for (let c = 0; c < geo.maxCols; c++) {
    if (w.pile.heights[c] <= 0) continue;
    const proj = columnInLineProj(m.x, m.y, ux, uy, halfWidth, wp.reach, w.pile.columnX(c), w.pile.topY(c), geo.groundY);
    if (proj < 0) continue;
    const unit = w.pile.topUnit(c);
    if (unit) hits.push({ unit, col: c, proj });
  }
  hits.sort((a, b) => a.proj - b.proj);
  const seen = new Set<PileUnit>();
  return hits.filter((h) => {
    if (!h.unit) return true;
    if (seen.has(h.unit)) return false;
    seen.add(h.unit);
    return true;
  });
}

/** 射程内按威胁评分从高到低（同分取更近）的 n 只僵尸（可排除某只），供双联/穿甲等追加目标使用 */
function nearestZombies(w: World, wp: Weapon, n: number, exclude?: Zombie): Zombie[] {
  const m = muzzlePos(wp);
  const list: { z: Zombie; d: number; score: number }[] = [];
  for (const z of w.zombies) {
    if (z === exclude) continue;
    if (!inWeaponRange(wp, z.x, z.y - 18)) continue;
    list.push({ z, d: Math.hypot(z.x - m.x, z.y - 18 - m.y), score: threatScore(z) });
  }
  list.sort((a, b) => b.score - a.score || a.d - b.d);
  return list.slice(0, n).map((x) => x.z);
}

/** 射程内高度最高的 n 列（跳过 skip 列） */
function highestCols(w: World, wp: Weapon, n: number, skip: number[] = []): number[] {
  const cols: number[] = [];
  for (let i = 0; i < geo.maxCols; i++) {
    if (skip.includes(i) || w.pile.heights[i] <= 0 || !w.pile.topUnit(i)) continue;
    const cx = w.pile.columnX(i);
    const cy = w.pile.topCenter(i).y;
    if (!inWeaponRange(wp, cx, cy)) continue;
    cols.push(i);
  }
  cols.sort((a, b) => w.pile.heights[b] - w.pile.heights[a]);
  return cols.slice(0, n);
}

function updateLaser(w: World, wp: Weapon): void {
  wp.timer = 0.1;
  const tgt = pickTarget(w, wp);
  if (!tgt) {
    wp.beamOn = false;
    wp.heat = Math.max(0, wp.heat - 0.04);
    return;
  }
  const d = def('laser');
  const kill = d.kill;
  wp.aimX = tgt.x;
  wp.aimY = tgt.y;
  wp.beamOn = true;
  wp.flash = 0.18;
  wp.heat = Math.min(1, wp.heat + 0.1 / Math.max(0.1, wp.rampSec));
  const dmg = wp.dps * 0.1 * (1 + (wp.rampMax - 1) * wp.heat);
  const halfWidth = (kill.halfWidth ?? 162) * K;
  const hits = lineTargets(w, wp, tgt.x, tgt.y, halfWidth);
  const pierce = wp.pierce;
  const apply = (h: Hit, amount: number) => {
    if (h.z) w.hitZombie(h.z, amount);
    else if (h.unit) {
      w.hurtPileUnit(h.unit, amount);
      if (wp.mods.includes('laser_split') && h.col !== undefined) w.ignitePile(h.col, 1);
    }
  };
  if (hits.length > 0) {
    for (const h of hits.slice(0, pierce)) apply(h, dmg);
    // 折射棱镜：同一光束再分给带内后两个目标，各 65% 伤害
    if (wp.mods.includes('laser_split')) {
      for (const h of hits.slice(pierce, pierce + 2)) apply(h, dmg * 0.65);
    }
  } else if (tgt.unit) {
    w.hurtPileUnit(tgt.unit, dmg);
    if (wp.mods.includes('laser_split') && tgt.col !== undefined) w.ignitePile(tgt.col, 1);
  }
}

function updateFlamer(w: World, wp: Weapon): void {
  wp.timer = 0.1;
  const kill = def('flamer').kill;
  const tgt = pickTarget(w, wp);
  if (!tgt) {
    wp.beamOn = false;
    return;
  }
  wp.aimX = tgt.x;
  wp.aimY = tgt.y;
  wp.beamOn = true;
  wp.flash = 0.16;
  const tick = wp.dps * 0.1;
  const burn = wp.burnDur;
  const dragon = wp.mods.includes('shotgun_dragon') || wp.mods.includes('flamer_napalm');
  const white = wp.mods.includes('flamer_white');
  const targets = coneTargets(w, wp, tgt.x, tgt.y, kill.angleDeg ?? 12);
  for (const h of targets.slice(0, wp.maxTargets)) {
    if (h.z) {
      w.hitZombie(h.z, tick);
      h.z.burn = Math.max(h.z.burn, burn);
    } else if (h.unit) {
      w.hurtPileUnit(h.unit, tick);
      if (h.col !== undefined) {
        w.ignitePile(h.col, burn);
        if (dragon || white) w.ignitePile(h.col, burn);
        if (white) {
          if (h.col > 0) w.ignitePile(h.col - 1, burn * 0.5);
          if (h.col + 1 < geo.maxCols) w.ignitePile(h.col + 1, burn * 0.5);
        }
      }
    }
  }
}

function fireShotgun(w: World, wp: Weapon, tgt: Target): void {
  wp.flash = 0.14;
  wp.yell = 0.1;
  wp.shots++;
  const kill = def('shotgun').kill;
  const total = wp.dmg * wp.pellets;
  const slug = wp.mods.includes('shotgun_slug') && wp.shots % 4 === 0;
  const push = (z: Zombie, kb: number) => {
    if (z.kind === 'butcher') return;
    if (z.state === 'walk' || z.state === 'inside') {
      z.x = Math.min(geo.spawnX + 30, z.x + kb / Math.max(1, z.mass));
    }
  };
  if (slug) {
    // 独头弹：穿透 3 个个体并击退 2 格，不溅射
    const hits = lineTargets(w, wp, tgt.x, tgt.y, 30);
    for (const h of hits.slice(0, 3)) {
      if (h.z) {
        w.hitZombie(h.z, total);
        push(h.z, geo.cell * 2);
      } else if (h.unit) {
        w.hurtPileUnit(h.unit, total);
      }
    }
    return;
  }
  const targets = coneTargets(w, wp, tgt.x, tgt.y, kill.angleDeg ?? 14);
  const splash = kill.splash ?? 0.4;
  const dragon = wp.mods.includes('shotgun_dragon');
  targets.slice(0, wp.maxTargets).forEach((h, idx) => {
    const dmg = idx === 0 ? total : total * splash;
    if (h.z) {
      w.hitZombie(h.z, dmg);
      push(h.z, wp.knock);
    } else if (h.unit) {
      w.hurtPileUnit(h.unit, dmg);
      if (dragon && h.col !== undefined) w.ignitePile(h.col, 4);
    }
  });
}

function fireMg(w: World, wp: Weapon, tgt: Target): void {
  wp.flash = 0.07;
  wp.yell = 0.05;
  const dmg = wp.dmg;
  const incendiary = wp.mods.includes('mg_incendiary');
  const hit = (t: Target, amount: number) => {
    if (t.z) {
      w.hitZombie(t.z, amount);
      if (incendiary && Math.random() < 0.3) t.z.burn = Math.max(t.z.burn, 4);
    } else if (t.unit) {
      w.hurtPileUnit(t.unit, amount);
      if (incendiary && Math.random() < 0.3 && t.col !== undefined) w.ignitePile(t.col, 4);
    }
  };
  hit(tgt, dmg);
  const hitExtraCol = (c: number | undefined) => {
    if (c === undefined) return;
    const t = pileTargetAt(w, c);
    if (t) hit(t, dmg);
  };
  if (wp.mods.includes('mg_twin')) {
    if (tgt.z) {
      const z2 = nearestZombies(w, wp, 1, tgt.z)[0];
      if (z2) hit({ x: z2.x, y: z2.y - 18, z: z2 }, dmg);
    } else if (tgt.col !== undefined) {
      hitExtraCol(highestCols(w, wp, 1, [tgt.col])[0]);
    }
  }
  if (wp.mods.includes('mg_ap')) {
    if (tgt.z) {
      for (const z2 of nearestZombies(w, wp, 2, tgt.z)) hit({ x: z2.x, y: z2.y - 18, z: z2 }, dmg);
    } else if (tgt.col !== undefined) {
      for (const c of highestCols(w, wp, 2, [tgt.col])) hitExtraCol(c);
    }
  }
}

function fireCiws(w: World, wp: Weapon, tgt: Target): void {
  wp.flash = 0.05;
  wp.yell = 0.03;
  const hit = (t: Target, amount: number) => {
    if (t.z) {
      let d = amount;
      if (wp.level >= 3 && (t.z.kind === 'climber' || t.z.state === 'inside')) d *= 2;
      if (wp.mods.includes('ciws_du') && isBigZombie(t.z.kind)) d *= 1.5;
      w.hitZombie(t.z, d);
    } else if (t.unit) {
      let d = amount;
      if (wp.level >= 3 && t.unit.kind === 'climber') d *= 2;
      if (wp.mods.includes('ciws_du') && isBigZombie(t.unit.kind)) d *= 1.5;
      w.hurtPileUnit(t.unit, d);
    }
  };
  hit(tgt, wp.dmg);
  if (wp.mods.includes('ciws_twin')) {
    if (tgt.z) {
      const z2 = nearestZombies(w, wp, 1, tgt.z)[0];
      if (z2) hit({ x: z2.x, y: z2.y - 18, z: z2 }, wp.dmg);
    } else if (tgt.col !== undefined) {
      const c = highestCols(w, wp, 1, [tgt.col])[0];
      if (c !== undefined) {
        const t2 = pileTargetAt(w, c);
        if (t2) hit(t2, wp.dmg);
      }
    }
  }
}

export function updateWeapons(w: World, dt: number): void {
  for (const wp of w.weapons) {
    wp.flash = Math.max(0, wp.flash - dt);
    wp.yell = Math.max(0, wp.yell - dt);
    if (wp.heavy) {
      // 蚀重器：只拖慢冷却恢复，不锁死发射（已就绪的武器仍可立即开火）
      if (wp.cdSlowT > 0) wp.cdSlowT = Math.max(0, wp.cdSlowT - dt);
      const heavySlow = wp.cdSlowT > 0 ? (enemyDefs.wellspring.heavyCdFactor ?? 0.5) : 1;
      wp.cd = Math.max(0, wp.cd - dt * heavySlow);
      continue;
    }
    if (wp.suppress > 0) {
      wp.suppress = Math.max(0, wp.suppress - dt);
      if (wp.suppress === 0) wp.suppressFactor = 1;
    }
    // 被喷吐者/尸语枢机腐蚀：只降低射速，不会停火（普通武器始终可以开火）
    wp.timer -= dt * (wp.suppress > 0 ? wp.suppressFactor : 1);
    if (wp.timer > 0) continue;

    if (wp.id === 'laser') {
      updateLaser(w, wp);
      continue;
    }
    if (wp.id === 'flamer') {
      updateFlamer(w, wp);
      continue;
    }

    const tgt = pickTarget(w, wp);
    if (!tgt) {
      wp.timer = 0.1;
      wp.beamOn = false;
      continue;
    }
    wp.aimX = tgt.x;
    wp.aimY = tgt.y;
    wp.timer = wp.cdMax;
    const m = muzzlePos(wp);
    w.events.push({ type: 'fire', weapon: wp.id, x: m.x, y: m.y });

    if (wp.id === 'mortar') {
      wp.flash = 0.16;
      const cluster = wp.mods.includes('mortar_cluster');
      w.shootMortar(m.x, m.y, tgt.x, tgt.y, {
        radius: wp.radius,
        damage: wp.dmg,
        white: wp.mods.includes('mortar_white'),
        stun: wp.mods.includes('mortar_stun'),
        cluster,
      });
    } else if (wp.id === 'shotgun') {
      fireShotgun(w, wp, tgt);
    } else if (wp.id === 'ciws') {
      fireCiws(w, wp, tgt);
    } else {
      fireMg(w, wp, tgt);
    }
  }
}

export function mortarRadius(): number {
  return weaponRadius('mortar');
}
