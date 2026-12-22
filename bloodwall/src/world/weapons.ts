import { geo, muzzleOffset, normalSlots, specialSlots, weaponDefs, weaponRadius } from './config';
import { K } from './config';
import type { Weapon, WeaponKind, Zombie } from './types';
import type { World } from './world';

function def(id: string) {
  const d = weaponDefs[id];
  if (!d) throw new Error(`未知武器：${id}`);
  return d;
}

function make(id: string, kind: WeaponKind, x: number, y: number, heavy: boolean): Weapon {
  const d = def(id);
  const cdMax = heavy ? (d.cooldown ?? 10) : (d.cooldown ?? (d.fireRate ? 1 / d.fireRate : 0.1));
  return {
    id,
    name: d.name,
    kind,
    heavy,
    x,
    y,
    reach: kind === 'special' ? geo.range.special : geo.range.normal,
    minRange: id === 'mortar' ? geo.range.mortarMin : 0,
    timer: 0.15 + Math.random() * 0.1,
    cd: 0,
    cdMax,
    flash: 0,
    aimX: 0,
    aimY: 0,
    beamOn: false,
    pellets: d.pellets ?? 1,
    yell: 0,
    disabled: 0,
    heat: 0,
  };
}

/**
 * 普通武器（最多 12 座，墙内四层甲板 × 3 槽）与特殊武器（最多 2 座，庇护所屋顶）分开放置。
 * demo 配置：
 * - 顶层：近防炮 / 激光塔 / 机枪塔
 * - 次层：机枪塔 / 霰弹枪塔 / 喷火塔
 * - 第三层：迫击炮塔 / 霰弹枪塔 / 空槽
 * - 底层：机枪塔 / 空槽 / 空槽
 * - 屋顶特殊位：导弹（另一座特殊位留空，只显示底座）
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
  ];
}

/** 造一座大杀器放在指定屋顶特殊位（demo 切换展示用） */
export function createHeavy(id: string, slotIndex = 0): Weapon {
  const slot = specialSlots[Math.max(0, Math.min(specialSlots.length - 1, slotIndex))];
  return make(id, 'special', slot.x, slot.y, true);
}

export function muzzlePos(wp: Weapon): { x: number; y: number } {
  const off = muzzleOffset[wp.id] ?? { dx: 30, dy: -30 };
  return { x: wp.x + off.dx, y: wp.y + off.dy };
}

/** 目标点是否落在武器的杀伤范围内：普通武器为右侧扇形，迫击炮扣掉内径；大杀器为全屏 */
export function inWeaponRange(wp: Weapon, x: number, y: number): boolean {
  if (wp.kind === 'special') return x >= 0 && x <= geo.W && y >= 0 && y <= geo.H;
  const m = muzzlePos(wp);
  const dx = x - m.x;
  if (dx < 0) return false;
  const d = Math.hypot(dx, y - m.y);
  if (d > wp.reach) return false;
  if (d < wp.minRange) return false;
  return true;
}

interface Target {
  x: number;
  y: number;
  col?: number;
  z?: Zombie;
}

/** 各武器会顺手打行走僵尸的概率；其余时候都用来削尸山 */
const WALKER_PROB: Record<string, number> = {
  mg: 0.05,
  laser: 0.05,
  mortar: 0.08,
  shotgun: 0.26,
  ciws: 0.22,
  flamer: 0.28,
};

export function pickTarget(w: World, wp: Weapon): Target | null {
  // 1) 正在翻墙的攀墙者最优先处理；一旦落进墙内就不再是武器目标
  let urgent: Zombie | null = null;
  for (const z of w.zombies) {
    if (z.state !== 'wallclimb') continue;
    if (!inWeaponRange(wp, z.x, z.y - 18)) continue;
    if (!urgent || z.y < urgent.y) urgent = z;
  }
  if (urgent) return { x: urgent.x, y: urgent.y - 18, z: urgent };

  // 1.5) 近防炮优先清已经翻进墙内的僵尸（最靠近庇护所的那只）
  if (wp.id === 'ciws') {
    let inside: Zombie | null = null;
    for (const z of w.zombies) {
      if (z.state !== 'inside') continue;
      if (!inWeaponRange(wp, z.x, z.y - 18)) continue;
      if (!inside || z.x < inside.x) inside = z;
    }
    if (inside) return { x: inside.x, y: inside.y - 18, z: inside };
  }

  // 2) 扇形射程内的行走僵尸：随机挑一只，不集火墙脚那一只，保证总有人漏过去垒尸山
  const walkers = w.zombies.filter(
    (z) => z.state === 'walk' && z.x > geo.wallOuterX - 6 && inWeaponRange(wp, z.x, z.y - 18),
  );
  if (walkers.length > 0 && Math.random() < (WALKER_PROB[wp.id] ?? 0.4)) {
    const z = walkers[Math.floor(Math.random() * walkers.length)];
    return { x: z.x, y: z.y - 18, z };
  }

  // 3) 主目标：射程内最高的几列尸山表层（削顶）
  const cols: number[] = [];
  for (let i = 0; i < geo.maxCols; i++) {
    if (w.pile.heights[i] <= 0) continue;
    const cx = w.pile.columnX(i);
    const cy = w.pile.topY(i) + 8;
    if (!inWeaponRange(wp, cx, cy)) continue;
    cols.push(i);
  }
  if (cols.length === 0) return null;
  cols.sort((a, b) => w.pile.heights[b] - w.pile.heights[a]);
  const pool = cols.slice(0, Math.min(5, cols.length));
  const col = pool[Math.floor(Math.random() * pool.length)];
  return {
    x: w.pile.columnX(col) + (Math.random() - 0.5) * 14,
    y: w.pile.topY(col) + 8,
    col,
  };
}

/** 杀伤形状内的一个命中目标：移动中的僵尸，或尸山的一列 */
interface Hit {
  proj: number;
  z?: Zombie;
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
    if (z.state === 'inside') continue;
    const proj = projInCone(z.x, z.y - 18);
    if (proj >= 0) hits.push({ z, proj });
  }
  for (let c = 0; c < geo.maxCols; c++) {
    if (w.pile.heights[c] <= 0) continue;
    const proj = columnInConeProj(m.x, m.y, ux, uy, tan, wp.reach, w.pile.columnX(c), w.pile.topY(c), geo.groundY);
    if (proj >= 0) hits.push({ col: c, proj });
  }
  hits.sort((a, b) => a.proj - b.proj);
  return hits;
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
    if (proj >= 0) hits.push({ col: c, proj });
  }
  hits.sort((a, b) => a.proj - b.proj);
  return hits;
}

function updateLaser(w: World, wp: Weapon): void {
  wp.timer = 0.1;
  const d = def('laser');
  const tgt = pickTarget(w, wp);
  if (!tgt) {
    wp.beamOn = false;
    wp.heat = Math.max(0, wp.heat - 0.04);
    return;
  }
  wp.aimX = tgt.x;
  wp.aimY = tgt.y;
  wp.beamOn = true;
  wp.flash = 0.18;
  // 持续照射同一目标时蓄热：伤害从 1 倍线性升到 rampMax 倍
  const rampSec = Math.max(0.1, d.rampSeconds ?? 3);
  const rampMax = d.rampMax ?? 2;
  wp.heat = Math.min(1, wp.heat + 0.1 / rampSec);
  const dmg = (d.dps ?? 14) * 0.1 * (1 + (rampMax - 1) * wp.heat);
  // 穿透攻击·直线：沿光束方向命中带内目标（僵尸与尸山列混排），最多穿透 pierce 个
  const kill = d.kill;
  const halfWidth = (kill.halfWidth ?? 162) * K;
  const hits = lineTargets(w, wp, tgt.x, tgt.y, halfWidth);
  if (hits.length > 0) {
    const pierce = kill.pierceAll ? hits.length : Math.max(1, kill.pierce ?? 1);
    for (const h of hits.slice(0, pierce)) {
      if (h.z) w.hitZombie(h.z, dmg);
      else if (h.col !== undefined) w.damagePile(h.col, dmg);
    }
  } else if (tgt.col !== undefined) {
    // 兜底：目标列一定与光束带相交，正常不会走到这里
    w.damagePile(tgt.col, dmg);
  }
}

function updateFlamer(w: World, wp: Weapon): void {
  wp.timer = 0.1;
  const d = def('flamer');
  const kill = d.kill;
  const tgt = pickTarget(w, wp);
  if (!tgt) {
    wp.beamOn = false;
    return;
  }
  wp.aimX = tgt.x;
  wp.aimY = tgt.y;
  wp.beamOn = true;
  wp.flash = 0.16;
  const tick = (d.dps ?? 15) * 0.1;
  const burn = kill.burnSeconds ?? 4;
  // 范围攻击·扇形：锥形内最多 maxTargets 个目标（僵尸与尸山列同一套判定、同一份伤害与燃烧）
  const targets = coneTargets(w, wp, tgt.x, tgt.y, kill.angleDeg ?? 12);
  for (const h of targets.slice(0, kill.maxTargets ?? 3)) {
    if (h.z) {
      w.hitZombie(h.z, tick);
      h.z.burn = Math.max(h.z.burn, burn);
    } else if (h.col !== undefined) {
      w.damagePile(h.col, tick);
      w.ignitePile(h.col, burn);
    }
  }
}

export function updateWeapons(w: World, dt: number): void {
  for (const wp of w.weapons) {
    wp.flash = Math.max(0, wp.flash - dt);
    wp.yell = Math.max(0, wp.yell - dt);
    if (wp.disabled > 0) {
      wp.disabled = Math.max(0, wp.disabled - dt);
      wp.beamOn = false;
      if (wp.heavy) wp.cd = Math.max(0, wp.cd - dt);
      wp.timer = 0.08;
      continue;
    }
    if (wp.heavy) {
      wp.cd = Math.max(0, wp.cd - dt);
      continue;
    }
    wp.timer -= dt;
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
    const d = def(wp.id);

    if (wp.id === 'mortar') {
      wp.flash = 0.16;
      const m = muzzlePos(wp);
      w.shootMortar(m.x, m.y, tgt.x, tgt.y);
    } else if (wp.id === 'shotgun') {
      wp.flash = 0.14;
      wp.yell = 0.1;
      const kill = d.kill;
      const total = (d.damage ?? 1.3) * (d.pellets ?? 8);
      // 范围攻击·扇形：锥形内最近的最多 maxTargets 个目标（僵尸或尸山列），主目标满额、其余按 splash 衰减
      const targets = coneTargets(w, wp, tgt.x, tgt.y, kill.angleDeg ?? 14);
      const maxT = kill.maxTargets ?? 4;
      const splash = kill.splash ?? 0.4;
      const kbBase = (kill.knockback ?? 108) * K;
      targets.slice(0, maxT).forEach((h, idx) => {
        const dmg = idx === 0 ? total : total * splash;
        if (h.z) {
          w.hitZombie(h.z, dmg);
          if (h.z.kind !== 'butcher' && h.z.state === 'walk') {
            h.z.x = Math.min(geo.spawnX + 30, h.z.x + kbBase / Math.max(1, h.z.mass));
          }
        } else if (h.col !== undefined) {
          w.damagePile(h.col, dmg);
        }
      });
    } else if (wp.id === 'ciws') {
      wp.flash = 0.05;
      wp.yell = 0.03;
      const dmg = d.damage ?? 0.6;
      if (tgt.z) w.hitZombie(tgt.z, dmg);
      else if (tgt.col !== undefined) w.damagePile(tgt.col, dmg);
    } else {
      // mg
      wp.flash = 0.07;
      wp.yell = 0.05;
      const dmg = d.damage ?? 1.8;
      if (tgt.z) w.hitZombie(tgt.z, dmg);
      else if (tgt.col !== undefined) w.damagePile(tgt.col, dmg);
    }
  }
}

export function mortarRadius(): number {
  return weaponRadius('mortar');
}
