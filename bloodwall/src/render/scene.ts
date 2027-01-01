import { geo } from '../world/config';
import type { Weapon } from '../world/types';
import { muzzlePos } from '../world/weapons';
import type { World } from '../world/world';
import type { BloodSystem } from './blood';
import { pal } from './palette';
import type { PileView } from './pileView';
import type { SpriteBank } from './sprites';

/** hover 武器时显示的射程带：低饱和黄、20% 透明度 */
const RANGE_FILL = 'rgba(216,196,110,0.20)';
const RANGE_EDGE = 'rgba(228,208,128,0.55)';

const LABEL_FONT = '700 12px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

export interface SceneAssets {
  bg: HTMLCanvasElement;
  sprites: SpriteBank;
  blood: BloodSystem;
  pileView: PileView;
}

/** 塌方时翻滚的尸体：抛物线轨迹 + 90° 整格翻转，保持像素边缘锐利 */
function drawDebris(ctx: CanvasRenderingContext2D, world: World, sprites: SpriteBank): void {
  if (world.debris.length === 0) return;
  const bank = sprites.corpses;
  const tiles = bank.lit;
  const half = bank.size / 2;
  for (const d of world.debris) {
    const x = Math.round(d.x0 + d.vx * d.t);
    const y = Math.round(d.y0 + d.vy * d.t + 0.5 * d.g * d.t * d.t);
    const tile = tiles[d.variant % tiles.length];
    const spin = Math.floor((d.t / d.dur) * 3 + (d.variant % 4)) * (d.flip ? 1 : -1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((spin * Math.PI) / 2);
    ctx.drawImage(tile, -half, -half);
    ctx.restore();
  }
}

function drawWeaponFlame(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const r = 5 + (t > 0.06 ? 5 : 2);
  ctx.fillStyle = pal.brass[2];
  ctx.fillRect(Math.round(x - r * 0.45), Math.round(y - r), Math.round(r * 0.9), r * 2);
  ctx.fillRect(Math.round(x - r), Math.round(y - r * 0.45), r * 2, Math.round(r * 0.9));
  ctx.fillStyle = pal.flash;
  ctx.fillRect(Math.round(x - r * 0.25), Math.round(y - r * 0.55), Math.round(r * 0.5), r);
  ctx.fillRect(Math.round(x - r * 0.55), Math.round(y - r * 0.25), r, Math.round(r * 0.5));
}

/**
 * 射程（可攻击范围）：武器为以炮口为圆心、360° 全向的完整圆形；迫击炮是完整环形（扣掉内径最小射程）；
 * 绝境武器的射程是全屏（任意点都能瞄准），整块战场铺一层低饱和黄 20% 透明；实际杀伤半径另按各武器的杀伤形状局部结算。
 * 填充统一低饱和黄 20% 透明，外沿（与环形内沿）描一圈。
 */
function drawRange(ctx: CanvasRenderingContext2D, wp: Weapon): void {
  if (wp.kind === 'special') {
    ctx.fillStyle = RANGE_FILL;
    ctx.fillRect(0, 0, geo.W, geo.H);
    ctx.strokeStyle = RANGE_EDGE;
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 14]);
    ctx.strokeRect(3, 3, geo.W - 6, geo.H - 6);
    ctx.setLineDash([]);
    return;
  }
  const m = muzzlePos(wp);
  const r = wp.reach;
  ctx.fillStyle = RANGE_FILL;
  ctx.beginPath();
  ctx.arc(m.x, m.y, r, 0, Math.PI * 2, false);
  if (wp.minRange > 0) {
    // 反向绕行的内圆在 nonzero 规则下挖出环形孔
    ctx.moveTo(m.x + wp.minRange, m.y);
    ctx.arc(m.x, m.y, wp.minRange, 0, Math.PI * 2, true);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = RANGE_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(m.x, m.y, r, 0, Math.PI * 2, false);
  ctx.stroke();
  if (wp.minRange > 0) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, wp.minRange, 0, Math.PI * 2, false);
    ctx.stroke();
  }
}

/**
 * 绝境武器自身的状态表现（不用文字）：
 * 未就绪整机保持深色；就绪后恢复亮态，六格灯与装填条常亮（静止，不闪烁）。
 * 每把绝境武器在本体上留了 6 格进度灯与竖向装填条的位置。
 */
interface HeavyUi {
  /** 6 格进度灯在精灵内的左上角 */
  lights: [number, number][];
  /** 竖向装填条在精灵内的位置（x、y、高） */
  bar: { x: number; y: number; h: number };
}

const grid6 = (x0: number, y0: number, dx: number, dy = 0): [number, number][] =>
  [0, 1, 2, 3, 4, 5].map((i) => [x0 + i * dx, y0 + i * dy] as [number, number]);

const HEAVY_UI: Record<string, HeavyUi> = {
  // 六联装发射管就是 6 格进度灯的位置（2 排 × 3 列）
  missile: {
    lights: [0, 1, 2, 3, 4, 5].map((i) => [42 + (i % 3) * 21, 31 + Math.floor(i / 3) * 18] as [number, number]),
    bar: { x: 102, y: 25, h: 48 },
  },
  metalstorm: { lights: grid6(42, 18, 11), bar: { x: 14, y: 47, h: 26 } },
  lasercannon: { lights: grid6(26, 22, 12), bar: { x: 31, y: 37, h: 20 } },
};

function drawHeavyStatus(
  ctx: CanvasRenderingContext2D,
  wp: Weapon,
  sprite: HTMLCanvasElement,
  left: number,
  top: number,
): void {
  const ui = HEAVY_UI[wp.id] ?? HEAVY_UI.missile;
  const ready = wp.cd <= 0;
  // 未就绪：保持深色，不画任何进度灯或闪点（避免未射击时头顶闪黄点）
  if (!ready) return;

  // 就绪：高亮但保持静止。六格灯与装填条常亮，不闪烁。
  for (let idx = 0; idx < ui.lights.length; idx++) {
    const [lx, ly] = ui.lights[idx];
    const tx = left + lx;
    const ty = top + ly;
    ctx.fillStyle = '#f0c45a';
    ctx.fillRect(tx + 6, ty + 4, 5, 7);
    ctx.fillStyle = pal.flash;
    ctx.fillRect(tx + 7, ty + 5, 2, 3);
    ctx.fillStyle = pal.brass[2];
    ctx.fillRect(tx + 5, ty + 3, 7, 1);
  }

  const bx = left + ui.bar.x;
  const by = top + ui.bar.y;
  const bh = ui.bar.h;
  ctx.fillStyle = '#12140d';
  ctx.fillRect(bx - 1, by - 1, 7, bh + 2);
  ctx.fillStyle = pal.brass[2];
  ctx.fillRect(bx, by, 5, bh);

  // 整机叠加一层静止的亮光（不脉动）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.1;
  ctx.drawImage(sprite, left, top);
  ctx.restore();
}

/** 武器底座在原精灵坐标系内的实际范围（x0..x1/y0..y1），刻度铭牌贴在其中央 */
const WEAPON_BASE: Record<string, [number, number, number, number]> = {
  mg: [28, 62, 62, 70],
  shotgun: [28, 66, 62, 70],
  mortar: [20, 76, 64, 71],
  laser: [28, 64, 63, 70],
  ciws: [26, 62, 63, 70],
  flamer: [28, 66, 63, 70],
  missile: [28, 90, 86, 94],
  metalstorm: [26, 90, 86, 94],
  lasercannon: [26, 90, 86, 94],
};

/** 底座铭牌：L2 1 条 / L3 2 条镀金杠 + 超频>0 时的 5 格灯，整组居中贴底座 */
export function drawWeaponTier(ctx: CanvasRenderingContext2D, wp: Weapon, left: number, top: number): void {
  const level = Math.max(1, Math.min(3, Math.floor(wp.level)));
  const oc = Math.max(0, Math.min(5, Math.floor(wp.overclock ?? 0)));
  if (level <= 1 && oc <= 0) return;
  const heavy = wp.heavy;
  const base = WEAPON_BASE[wp.id] ?? (heavy ? [26, 90, 86, 94] : [28, 66, 62, 70]);
  const bars = level - 1;
  const barW = heavy ? 10 : 6;
  const barH = heavy ? 3 : 2;
  const barGap = 1;
  const cell = heavy ? 5 : 4;
  const gap = heavy ? 3 : 2;
  const pad = 1;
  const cellsW = oc > 0 ? 5 * cell + 4 : 0;
  const groupW = (bars > 0 ? barW : 0) + (bars > 0 && cellsW > 0 ? gap : 0) + cellsW;
  const plateW = groupW + pad * 2;
  const plateH = heavy ? 8 : 6;
  const baseCx = (base[0] + base[1]) / 2;
  const baseCy = (base[2] + base[3]) / 2;
  const px = left + Math.round(baseCx - plateW / 2);
  const py = top + Math.round(baseCy - plateH / 2);
  // 深橄榄铭牌 + 金属外框；直接覆盖底座正面，不再悬在底座两侧
  ctx.fillStyle = pal.gunmetal[0];
  ctx.fillRect(px - 1, py - 1, plateW + 2, plateH + 2);
  ctx.fillStyle = pal.weapon[0];
  ctx.fillRect(px, py, plateW, plateH);
  let x = px + pad;
  if (bars > 0) {
    const barsH = bars * barH + (bars - 1) * barGap;
    const by = py + Math.round((plateH - barsH) / 2);
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle = level >= 3 && i === bars - 1 ? pal.brass[2] : pal.brass[1];
      ctx.fillRect(x, by + i * (barH + barGap), barW, barH);
    }
    x += barW + gap;
  }
  if (cellsW > 0) {
    const cy = py + Math.round((plateH - cell) / 2);
    for (let i = 0; i < 5; i++) {
      const cx = x + i * (cell + 1);
      ctx.fillStyle = pal.gunmetal[0];
      ctx.fillRect(cx - 1, cy - 1, cell + 2, cell + 2);
      ctx.fillStyle = i < oc ? pal.brass[2] : pal.gunmetal[1];
      ctx.fillRect(cx, cy, cell, cell);
    }
  }
}

function drawWeapons(ctx: CanvasRenderingContext2D, world: World, sprites: SpriteBank, t: number): void {
  for (const wp of world.weapons) {
    const sprite = sprites.weapons[wp.id];
    if (!sprite) continue;
    const w = sprite.width;
    const h = sprite.height;
    const recoil = wp.flash > 0 && wp.id !== 'laser' && wp.id !== 'flamer' ? (wp.id === 'shotgun' || wp.id === 'mortar' ? 3 : 2) : 0;
    const left = Math.round(wp.x - w / 2 - recoil);
    const top = Math.round(wp.y - h);
    // 被喷吐者腐蚀：照常开火不打断，只在塔顶用几颗暗橄榄酸液点提示射速下降（不闪、不变色、不压暗）
    if (!wp.heavy && wp.suppress > 0) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = pal.weapon[2];
      const j = Math.floor(t * 2 + wp.x) % 3;
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(left + 18 + k * 13, top + 8 + ((k + j) % 3) * 4, 4, 4);
      }
      ctx.restore();
    }
    if (wp.heavy) {
      // 就绪前整体保持深色，就绪后恢复高亮
      const dim = sprites.weaponsDim[wp.id];
      const ready = wp.cd <= 0;
      if (ready || !dim) {
        ctx.drawImage(sprite, left, top);
      } else {
        ctx.drawImage(dim, left, top);
      }
      drawHeavyStatus(ctx, wp, sprite, left, top);
    } else {
      ctx.drawImage(sprite, left, top);
    }
    drawWeaponTier(ctx, wp, left, top);
    if (wp.flash > 0 && wp.id !== 'laser' && wp.id !== 'lasercannon') {
      const m = muzzlePos(wp);
      drawWeaponFlame(ctx, m.x + 2, m.y, wp.flash);
    }
  }
}

/** 武器名固定在武器头顶；hover 时高亮 */
function drawWeaponLabels(
  ctx: CanvasRenderingContext2D,
  world: World,
  sprites: SpriteBank,
  hover: Weapon | null,
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = LABEL_FONT;
  ctx.lineJoin = 'round';
  for (const wp of world.weapons) {
    const sprite = sprites.weapons[wp.id];
    if (!sprite) continue;
    const x = Math.round(wp.x);
    const y = Math.round(wp.y - sprite.height - 10);
    const active = hover === wp;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,9,7,0.88)';
    ctx.strokeText(wp.name, x, y);
    ctx.fillStyle = active ? '#f4e3a0' : wp.heavy ? pal.brass[2] : '#cbc7b6';
    ctx.fillText(wp.name, x, y);
  }
  ctx.restore();
}

function drawZombies(ctx: CanvasRenderingContext2D, world: World, sprites: SpriteBank): void {
  for (const z of world.zombies) {
    const set = sprites.zombies[z.kind] ?? sprites.zombies.walker;
    const isClimb = z.state === 'climb' || z.state === 'wallclimb';
    const frames = isClimb ? set.climb : set.walk;
    const img = frames[((z.frame % 4) + 4) % 4];
    const dx = Math.round(z.x - set.w / 2);
    const dy = Math.round(z.y - set.h + 2);
    // 首领：行走时躯干起伏 + 前倾，施法时按技能类型做起手姿态（只改表现，不改判定位置）
    let bob = 0;
    let lean = 0;
    let sx = 1;
    let sy = 1;
    if (z.boss) {
      const walking = z.state === 'walk' || z.state === 'climb';
      const ph = z.anim * Math.PI;
      if (walking) {
        bob = -Math.abs(Math.sin(ph)) * (set.h > 150 ? 5 : 3.6);
        lean = -0.03 + Math.sin(ph) * 0.022;
      } else {
        bob = Math.sin(z.anim * 1.1) * 0.8;
      }
      if (z.castAnim > 0 && z.castDur > 0) {
        const p = Math.max(0, Math.min(1, 1 - z.castAnim / z.castDur));
        const bell = Math.sin(p * Math.PI);
        if (z.castKind === 'smash') {
          // 双臂举起后砸下：先抬高再压低身体
          bob += p < 0.45 ? -10 * Math.sin((p / 0.45) * (Math.PI / 2)) : -10 + 22 * ((p - 0.45) / 0.55);
          sy *= 1 + 0.03 * bell;
        } else if (z.castKind === 'suppress') {
          bob -= 5 * bell;
          lean -= 0.04 * bell;
          sy *= 1 + 0.035 * bell;
        } else if (z.castKind === 'breach') {
          lean += p < 0.5 ? 0.05 * Math.sin((p / 0.5) * Math.PI) : -0.06 * Math.sin(((p - 0.5) / 0.5) * Math.PI);
          bob -= 3 * bell;
        } else if (z.castKind === 'summon') {
          bob -= 8 * bell;
          sy *= 1 + 0.05 * bell;
          sx *= 1 - 0.025 * bell;
        } else if (z.castKind === 'pressure') {
          lean -= 0.07 * bell;
          bob -= 4 * bell;
        } else if (z.castKind === 'heavy') {
          bob -= 4 * bell;
          sy *= 1 + 0.04 * bell;
          lean -= 0.03 * bell;
        } else if (z.castKind === 'spawn') {
          const pulse = Math.sin(p * Math.PI * 3) * (1 - p);
          sx *= 1 + 0.07 * pulse;
          sy *= 1 - 0.05 * pulse;
        }
      }
    }
    ctx.save();
    if (z.boss) {
      const cx = Math.round(z.x);
      const by = Math.round(z.y + 2);
      ctx.translate(cx, by + bob);
      ctx.rotate(lean);
      ctx.scale(sx, sy);
      ctx.translate(-cx, -by);
    }
    ctx.drawImage(img, dx, dy);
    if (z.burn > 0) {
      // 燃烧：整只叠一层琥珀色火光 + 顶部跳动的小火星
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 + 0.1 * Math.sin(z.anim * 3.3);
      ctx.drawImage(img, dx, dy);
      ctx.fillStyle = pal.brass[2];
      const fy = dy + Math.round((Math.sin(z.anim * 7) * 0.5 + 0.5) * 7);
      ctx.fillRect(dx + set.w * 0.32, fy, 3, 3);
      ctx.fillRect(dx + set.w * 0.62, fy - 5, 2, 2);
      ctx.restore();
    }
    if (z.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, z.hitFlash / 0.08) * 0.6;
      ctx.drawImage(img, dx, dy);
      ctx.restore();
    }
    ctx.restore();
  }
}

/** 首领施法起手特效：每个技能有自己的颜色与走向，能看出在放什么 */
function drawBossFx(ctx: CanvasRenderingContext2D, world: World, t: number): void {
  if (world.bossFx.length === 0) return;
  for (const f of world.bossFx) {
    const u = Math.max(0, Math.min(1, f.t / f.dur));
    const k = 1 - u;
    const ease = 1 - (1 - u) * (1 - u);
    ctx.save();
    if (f.kind === 'suppress') {
      // 蚀械：从权杖射向被腐蚀武器的橄榄绿脉冲线 + 目标处蚀纹圈
      const mx = (f.x + f.tx) / 2;
      const my = Math.min(f.y, f.ty) - 70;
      ctx.strokeStyle = '#a9c24a';
      ctx.globalAlpha = 0.55 * k;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.quadraticCurveTo(mx, my, f.tx, f.ty);
      ctx.stroke();
      ctx.strokeStyle = pal.flash;
      ctx.globalAlpha = 0.8 * k;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.quadraticCurveTo(mx, my, f.tx, f.ty);
      ctx.stroke();
      ctx.globalAlpha = 0.8 * k;
      ctx.strokeStyle = '#a9c24a';
      ctx.lineWidth = 2;
      const r = 8 + 20 * ease;
      ctx.beginPath();
      ctx.arc(f.tx, f.ty, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.kind === 'smash') {
      // 砸墙：城墙落点爆开红铜色冲击环与裂缝
      ctx.strokeStyle = pal.blood.bright;
      ctx.globalAlpha = 0.8 * k;
      ctx.lineWidth = 5;
      const r = 14 + 34 * ease;
      ctx.beginPath();
      ctx.arc(f.tx, f.ty, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.85 + i * 0.36;
        ctx.globalAlpha = 0.7 * k;
        ctx.beginPath();
        ctx.moveTo(f.tx + Math.cos(a) * 8, f.ty + Math.sin(a) * 8);
        ctx.lineTo(f.tx + Math.cos(a) * r, f.ty + Math.sin(a) * r);
        ctx.stroke();
      }
      // 首领到墙面的冲击连线
      ctx.strokeStyle = pal.blood.mist;
      ctx.globalAlpha = 0.3 * k;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.tx, f.ty);
      ctx.stroke();
    } else if (f.kind === 'breach' || f.kind === 'pressure') {
      // 催墙 / 压城：从首领到墙顶的几道血红色裂隙
      ctx.strokeStyle = pal.blood.bright;
      ctx.globalAlpha = 0.75 * k;
      ctx.lineWidth = f.kind === 'pressure' ? 4 : 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(f.x + i * 10, f.y);
        ctx.lineTo(f.tx + i * 14, f.ty + i * 12);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85 * k;
      ctx.fillStyle = pal.blood.bright;
      const r = 4 + 10 * ease;
      for (let i = -1; i <= 1; i++) ctx.fillRect(Math.round(f.tx + i * 14 - r / 2), Math.round(f.ty + i * 12 - r / 2), r, r);
    } else if (f.kind === 'summon') {
      // 唤山：尸山脚下的土尘环与向上跳的碎屑
      ctx.strokeStyle = pal.brass[1];
      ctx.globalAlpha = 0.8 * k;
      ctx.lineWidth = 3;
      const rx = 16 + 38 * ease;
      ctx.beginPath();
      ctx.ellipse(f.tx, f.ty, rx, rx * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.brass[2];
      for (let i = 0; i < 6; i++) {
        ctx.globalAlpha = (0.4 + 0.6 * k) * (i % 2 ? 0.7 : 1);
        const ox = ((i * 37) % 60) - 30;
        const oy = -Math.abs(Math.sin(u * Math.PI + i)) * (18 + i * 2);
        ctx.fillRect(Math.round(f.tx + ox), Math.round(f.ty + oy), 3, 3);
      }
    } else if (f.kind === 'heavy') {
      // 蚀重器：胸口源核到屋顶重器的黄铜色脉冲束
      ctx.strokeStyle = pal.brass[2];
      ctx.globalAlpha = 0.65 * k;
      ctx.lineWidth = 2 + 3 * Math.abs(Math.sin(t * 30));
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.tx, f.ty);
      ctx.stroke();
      ctx.strokeStyle = pal.flash;
      ctx.globalAlpha = 0.9 * k;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.tx, f.ty);
      ctx.stroke();
      ctx.globalAlpha = 0.8 * k;
      ctx.strokeStyle = pal.brass[1];
      const r = 10 + 22 * ease;
      ctx.beginPath();
      ctx.arc(f.tx, f.ty, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.kind === 'spawn') {
      // 母巢产仔：腹部向外的弧圈
      ctx.strokeStyle = '#b8b060';
      ctx.globalAlpha = 0.75 * k;
      ctx.lineWidth = 3;
      const r = 18 + 34 * ease;
      ctx.beginPath();
      ctx.arc(f.tx, f.ty, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawFlameStream(ctx: CanvasRenderingContext2D, wp: World['weapons'][number], t: number): void {
  const m = muzzlePos(wp);
  const dx = wp.aimX - m.x;
  const dy = wp.aimY - m.y;
  const len = Math.max(24, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const steps = Math.floor(len / 3);
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    const wob = Math.sin(t * 42 + i * 0.6) * (1.8 + p * 11);
    const cx = m.x + ux * (p * len) + nx * wob;
    const cy = m.y + uy * (p * len) + ny * wob;
    const w = 3 + p * 11;
    ctx.globalAlpha = 0.42 + 0.3 * (1 - p);
    ctx.fillStyle = pal.brass[1];
    ctx.fillRect(Math.round(cx - w / 2), Math.round(cy - w / 2), Math.round(w), Math.round(w));
    if (p < 0.9) {
      const w2 = w * 0.62;
      ctx.fillStyle = pal.brass[2];
      ctx.fillRect(Math.round(cx - w2 / 2), Math.round(cy - w2 / 2), Math.round(w2), Math.round(w2));
    }
    if (p < 0.55) {
      const w3 = w * 0.34;
      ctx.fillStyle = pal.flash;
      ctx.fillRect(Math.round(cx - w3 / 2), Math.round(cy - w3 / 2), Math.round(w3), Math.round(w3));
    }
  }
  ctx.globalAlpha = 1;
}

function drawTracers(ctx: CanvasRenderingContext2D, world: World, t: number): void {
  for (const wp of world.weapons) {
    if (wp.flash <= 0 && !wp.beamOn) continue;
    const m = muzzlePos(wp);
    if (wp.id === 'flamer') {
      if (wp.beamOn) drawFlameStream(ctx, wp, t);
      continue;
    }
    if (wp.id === 'ciws') {
      if (wp.flash <= 0) continue;
      const j = Math.sin(t * 110 + wp.x * 0.7) * 2.5;
      ctx.strokeStyle = pal.brass[2];
      ctx.globalAlpha = Math.min(1, wp.flash / 0.05);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x + 2, m.y);
      ctx.lineTo(wp.aimX, wp.aimY + j);
      ctx.stroke();
      ctx.strokeStyle = pal.flash;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(m.x + 2, m.y);
      ctx.lineTo(wp.aimX, wp.aimY + j);
      ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    if (wp.id === 'laser') {
      if (!wp.beamOn) continue;
      ctx.strokeStyle = 'rgba(255,244,222,0.22)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(wp.aimX, wp.aimY);
      ctx.stroke();
      ctx.strokeStyle = pal.flash;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(wp.aimX, wp.aimY);
      ctx.stroke();
      ctx.strokeStyle = pal.weapon[3];
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(wp.aimX, wp.aimY);
      ctx.stroke();
      drawWeaponFlame(ctx, m.x, m.y, 0.1);
      continue;
    }
    if (wp.flash <= 0) continue;
    if (wp.id === 'mg') {
      ctx.strokeStyle = pal.flash;
      ctx.globalAlpha = Math.min(1, wp.flash / 0.07);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x + 4, m.y);
      ctx.lineTo(wp.aimX, wp.aimY);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (wp.id === 'shotgun') {
      ctx.strokeStyle = pal.brass[2];
      ctx.globalAlpha = Math.min(1, wp.flash / 0.13);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < wp.pellets; i++) {
        const spread = (i - (wp.pellets - 1) / 2) * 9;
        ctx.beginPath();
        ctx.moveTo(m.x + 3, m.y);
        ctx.lineTo(wp.aimX + spread, wp.aimY + (i % 2 === 0 ? 4 : -4));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
}

/** 绝境武器的持续打击表现：金属风暴的弹幕带曳光、激光炮的直线贯穿粗束 */
function drawHeavyFx(ctx: CanvasRenderingContext2D, world: World, t: number): void {
  if (world.heavyStrikes.length === 0 && world.heavyTracers.length === 0) return;
  // 金属风暴曳光
  for (const tr of world.heavyTracers) {
    const k = Math.max(0, 1 - tr.t / tr.dur);
    // 曳光从炮口（x0,y0）一直画到落点，起点不截断
    const hx = Math.round(tr.x0);
    const hy = Math.round(tr.y0);
    ctx.globalAlpha = 0.25 + 0.65 * k;
    ctx.strokeStyle = pal.brass[2];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tr.x1, tr.y1);
    ctx.stroke();
    ctx.strokeStyle = pal.flash;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx + (tr.x1 - hx) * 0.45, hy + (tr.y1 - hy) * 0.45);
    ctx.lineTo(tr.x1, tr.y1);
    ctx.stroke();
    // 弹着点火花
    ctx.fillStyle = pal.flash;
    ctx.fillRect(Math.round(tr.x1) - 2, Math.round(tr.y1) - 2, 4, 4);
    ctx.fillStyle = pal.brass[2];
    ctx.fillRect(Math.round(tr.x1) - 4, Math.round(tr.y1) - 1, 8, 2);
  }
  ctx.globalAlpha = 1;

  for (const st of world.heavyStrikes) {
    if (st.kind === 'metalstorm') {
      // 炮口火光
      const flick = 0.6 + 0.4 * Math.sin(t * 90);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 + 0.35 * flick;
      ctx.fillStyle = pal.brass[2];
      ctx.beginPath();
      ctx.arc(st.mx, st.my, 15 + 6 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.flash;
      ctx.beginPath();
      ctx.arc(st.mx, st.my, 6 + 3 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }
    // 激光炮：沿瞄准方向的粗束直线贯穿
    const len = Math.hypot(geo.W, geo.H);
    const flick = 0.84 + 0.16 * Math.sin(t * 70);
    const drawBeam = (ang: number, k: number) => {
      const ex = st.mx + Math.cos(ang) * len;
      const ey = st.my + Math.sin(ang) * len;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.15 * k;
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 84 * flick * k;
      ctx.beginPath();
      ctx.moveTo(st.mx, st.my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.globalAlpha = 0.32 * k;
      ctx.strokeStyle = '#ffd696';
      ctx.lineWidth = 44 * flick * k;
      ctx.beginPath();
      ctx.moveTo(st.mx, st.my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.globalAlpha = 0.7 * k;
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 20 * flick * k;
      ctx.beginPath();
      ctx.moveTo(st.mx, st.my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.globalAlpha = 0.95 * k;
      ctx.strokeStyle = pal.flash;
      ctx.lineWidth = 8 * k;
      ctx.beginPath();
      ctx.moveTo(st.mx, st.my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.globalAlpha = k;
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(st.mx, st.my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    };
    drawBeam(st.ang, 1);
    // 炮口光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = pal.brass[2];
    ctx.beginPath();
    ctx.arc(st.mx, st.my, 34 + 6 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = pal.flash;
    ctx.beginPath();
    ctx.arc(st.mx, st.my, 15 + 3 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** 爆炸冲击环：导弹与迫击炮落点的局部爆炸视觉 */
function drawBlasts(ctx: CanvasRenderingContext2D, world: World): void {
  for (const b of world.blasts) {
    const u = Math.min(1, b.t / b.dur);
    const ease = 1 - (1 - u) * (1 - u);
    const r = b.r * (0.18 + 0.82 * ease);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - u) * (b.heavy ? 0.65 : 0.6);
    ctx.strokeStyle = b.heavy ? pal.flash : pal.brass[2];
    ctx.lineWidth = b.heavy ? 5 : 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (b.heavy) {
      ctx.globalAlpha = (1 - u) * 0.3;
      ctx.strokeStyle = pal.brass[2];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (u < 0.3) {
      const k = 1 - u / 0.3;
      ctx.globalAlpha = k * 0.6;
      ctx.fillStyle = pal.flash;
      ctx.beginPath();
      ctx.arc(b.x, b.y, (b.heavy ? b.r * 0.42 : 40) * (0.45 + 0.55 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, world: World): void {
  for (const p of world.projectiles) {
    if (p.t < 0) continue;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (p.kind === 'mortar') {
      ctx.fillStyle = pal.gunmetal[1];
      ctx.fillRect(x - 3, y - 5, 6, 8);
      ctx.fillStyle = pal.brass[1];
      ctx.fillRect(x - 3, y - 6, 6, 3);
      ctx.fillStyle = pal.flash;
      ctx.fillRect(x - 1, y + 3, 2, 4);
    } else {
      const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
      const tx = Math.round(x - Math.cos(ang) * 10);
      const ty = Math.round(y - Math.sin(ang) * 10);
      ctx.fillStyle = pal.brass[2];
      ctx.fillRect(tx - 2, ty - 2, 5, 5);
      ctx.fillStyle = pal.flash;
      ctx.fillRect(tx - 4, ty - 1, 3, 3);
      ctx.fillStyle = pal.gunmetal[2];
      ctx.fillRect(x - 5, y - 3, 10, 6);
      ctx.fillStyle = pal.gunmetal[3];
      ctx.fillRect(x - 5, y - 3, 10, 2);
      ctx.fillStyle = pal.brass[1];
      ctx.fillRect(x + 4, y - 2, 3, 4);
    }
  }
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  world: World,
  assets: SceneAssets,
  shakeX: number,
  shakeY: number,
  flash: number,
  t: number,
  hover: Weapon | null = null,
): void {
  const { bg, sprites, blood, pileView } = assets;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = pal.background[0];
  ctx.fillRect(0, 0, geo.W, geo.H);
  ctx.save();
  ctx.translate(Math.round(shakeX), Math.round(shakeY));
  ctx.drawImage(bg, 0, 0);
  pileView.draw(ctx, world, sprites, t);
  blood.drawStains(ctx);
  drawDebris(ctx, world, sprites);
  drawZombies(ctx, world, sprites);
  drawBossFx(ctx, world, t);
  drawTracers(ctx, world, t);
  drawProjectiles(ctx, world);
  blood.drawFx(ctx);
  drawBlasts(ctx, world);
  drawHeavyFx(ctx, world, t);
  if (hover) drawRange(ctx, hover);
  // 武器永远压在最上层：不被僵尸、血雾、弹道盖住
  drawWeapons(ctx, world, sprites, t);
  ctx.restore();

  blood.drawOverlay(ctx);
  if (flash > 0) {
    ctx.fillStyle = `rgba(224,96,104,${Math.min(0.28, flash * 0.36)})`;
    ctx.fillRect(0, 0, geo.W, geo.H);
    ctx.fillStyle = `rgba(255,244,222,${Math.min(0.18, flash * 0.26)})`;
    ctx.fillRect(0, 0, geo.W, geo.H);
  }
  drawWeaponLabels(ctx, world, sprites, hover);
}
