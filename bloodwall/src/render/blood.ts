import { K, geo } from '../world/config';
import type { WorldEvent } from '../world/types';
import { pal } from './palette';
import { makeCanvas } from './sprites';

type PKind = 'mist' | 'spray' | 'glob' | 'streak';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: PKind;
  grav: number;
  drag: number;
  delay: number;
  /** spray 落地后的弹跳次数（最多弹一次） */
  bounce: number;
  /** 带高亮血芯（更亮、更有冲击力） */
  hot: boolean;
}

interface Core {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  r: number;
  big: boolean;
}

interface Ring {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  r0: number;
  r1: number;
  heavy: boolean;
}

interface Drip {
  x: number;
  y: number;
  vy: number;
  life: number;
}

interface EdgeDrop {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

/** 镜头边缘的溅血：大爆炸时贴在屏幕四边，短暂停留后消退 */
interface EdgeSplat {
  drops: EdgeDrop[];
  life: number;
  maxLife: number;
}

const fx = pal.bloodFx;
const toPx = (r: [number, number]): [number, number] => [
  Math.max(1, Math.round(r[0] * K)),
  Math.max(2, Math.round(r[1] * K)),
];
const pxRange = {
  mist: toPx(fx.particlePx.mist as [number, number]),
  spray: toPx(fx.particlePx.spray as [number, number]),
  glob: toPx(fx.particlePx.glob as [number, number]),
  streak: toPx(fx.particlePx.streak as [number, number]),
  stain: toPx(fx.particlePx.stain as [number, number]),
};
const B = pal.blood;
const GRAV = { mist: 20, spray: 1180, glob: 1650, streak: 60 };

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export class BloodSystem {
  private particles: Particle[] = [];
  private cores: Core[] = [];
  private rings: Ring[] = [];
  private drips: Drip[] = [];
  private edge: EdgeSplat[] = [];
  private stain: HTMLCanvasElement;
  private sg: CanvasRenderingContext2D;
  private frame = 0;

  constructor() {
    const { c, g } = makeCanvas(geo.W, geo.H);
    this.stain = c;
    this.sg = g;
  }

  reset(): void {
    this.particles = [];
    this.cores = [];
    this.rings = [];
    this.drips = [];
    this.edge = [];
    this.sg.clearRect(0, 0, geo.W, geo.H);
    this.frame = 0;
  }

  get particleCount(): number {
    return this.particles.length;
  }

  onEvent(ev: WorldEvent): void {
    if (ev.type === 'explode') {
      this.explodeBurst(ev.x, ev.y, ev.radius, ev.cells, ev.zombieKills, !!ev.heavy);
    } else if (ev.type === 'hit') {
      if (ev.kind === 'kill') this.killBurst(ev.x, ev.y);
      else if (ev.kind === 'zombie') this.hitBurst(ev.x, ev.y);
      else this.pileBurst(ev.x, ev.y);
    }
  }

  private room(): number {
    return Math.max(0, fx.particleCap - this.particles.length);
  }

  // ---------- 溅痕绘制 ----------

  /** 像素血斑：主体不规则块 + 碎溅点 + 可选方向拖溅（飞溅落点拉出尾巴） */
  private splat(
    x: number,
    y: number,
    size: number,
    dark = true,
    dir?: { x: number; y: number; len: number },
    minSize = 2,
  ): void {
    const g = this.sg;
    const s = Math.max(minSize, Math.round(size));
    const cx = Math.max(4, Math.min(geo.W - 5, Math.round(x)));
    const cy = Math.max(4, Math.min(geo.H - 5, Math.round(y)));
    g.fillStyle = dark ? B.dark : B.mid;
    g.fillRect(cx - Math.round(s * 0.5), cy - Math.round(s * 0.35), s, Math.max(2, Math.round(s * 0.7)));
    g.fillRect(cx - Math.round(s * 0.7), cy, Math.max(2, Math.round(s * 0.6)), Math.max(2, Math.round(s * 0.3)));
    g.fillRect(cx + Math.round(s * 0.2), cy - Math.round(s * 0.55), Math.max(2, Math.round(s * 0.45)), 2);
    g.fillStyle = dark ? B.mid : B.bright;
    g.fillRect(cx + Math.round(s * 0.1), cy + 1, Math.max(1, Math.round(s * 0.45)), 1);
    const dots = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < dots; i++) {
      const ang = rand(0, Math.PI * 2);
      const d = s * rand(0.55, 1.25);
      const ds = Math.max(1, Math.round(s * rand(0.12, 0.3)));
      g.fillStyle = Math.random() < 0.5 ? B.dark : B.mid;
      g.fillRect(cx + Math.round(Math.cos(ang) * d), cy + Math.round(Math.sin(ang) * d * 0.55), ds, ds);
    }
    if (dir) {
      const n = Math.max(3, Math.round(dir.len * 2.5));
      for (let i = 0; i < n; i++) {
        const f = i / n;
        const dx = cx + Math.round(dir.x * s * (0.55 + f * dir.len));
        const dy = cy + Math.round(dir.y * s * (0.55 + f * dir.len) * 0.5);
        const ds = Math.max(1, Math.round(s * 0.24 * (1 - f * 0.65)));
        g.fillStyle = Math.random() < 0.5 ? B.dark : B.mid;
        g.fillRect(dx, dy, ds, Math.max(1, Math.round(ds * 0.6)));
      }
    }
  }

  // ---------- 粒子生成 ----------

  private spawnMist(x: number, y: number, vx: number, vy: number, delay = 0, hot = false): void {
    if (this.room() <= 0) return;
    const life = rand(0.42, 1.05);
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life,
      maxLife: life,
      size: Math.round(rand(pxRange.mist[0], pxRange.mist[1] * (hot ? 1.1 : 1))),
      color: Math.random() < 0.42 ? B.mist : Math.random() < 0.68 ? B.bright : B.mid,
      kind: 'mist',
      grav: GRAV.mist,
      drag: 1.5,
      delay,
      bounce: 0,
      hot: hot || Math.random() < 0.35,
    });
  }

  private spawnSpray(x: number, y: number, vx: number, vy: number, delay = 0, sizeOverride = 0): void {
    if (this.room() <= 0) return;
    const life = rand(0.55, 1.35);
    const size = sizeOverride > 0 ? sizeOverride : Math.round(rand(pxRange.spray[0], pxRange.spray[1]));
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life,
      maxLife: life,
      size,
      color: Math.random() < 0.72 ? B.bright : B.mid,
      kind: 'spray',
      grav: GRAV.spray,
      drag: 0.35,
      delay,
      bounce: 0,
      hot: Math.random() < 0.55,
    });
  }

  private spawnGlob(x: number, y: number, vx: number, vy: number, size = 0): void {
    if (this.room() <= 0) return;
    const life = rand(0.9, 1.8);
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life,
      maxLife: life,
      size: size > 0 ? Math.round(size) : Math.round(rand(pxRange.glob[0], pxRange.glob[1])),
      color: B.mid,
      kind: 'glob',
      grav: GRAV.glob,
      drag: 0.12,
      delay: 0,
      bounce: 0,
      hot: Math.random() < 0.6,
    });
  }

  private spawnStreak(x: number, y: number, vx: number, vy: number, life = 0): void {
    if (this.room() <= 0) return;
    const lf = life > 0 ? life : rand(0.07, 0.15);
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life: lf,
      maxLife: lf,
      size: Math.round(rand(pxRange.streak[0], pxRange.streak[1])),
      color: B.bright,
      kind: 'streak',
      grav: GRAV.streak,
      drag: 5,
      delay: 0,
      bounce: 0,
      hot: true,
    });
  }

  private pushCore(x: number, y: number, r: number, big: boolean, life = 0.11): void {
    if (this.cores.length > 64) this.cores.shift();
    this.cores.push({ x, y, life, maxLife: life, r, big });
  }

  private pushRing(x: number, y: number, r0: number, r1: number, life: number, heavy: boolean): void {
    if (this.rings.length > 28) this.rings.shift();
    this.rings.push({ x, y, life, maxLife: life, r0, r1, heavy });
  }

  // ---------- 事件 ----------

  /** 单只僵尸死亡：小爆点 + 扇形血柱 + 血滴 + 血雾 + 落地拖溅；偶发大血块 */
  private killBurst(x: number, y: number): void {
    this.pushCore(x, y, 20, false, 0.1);
    this.pushRing(x, y, 8, 34, 0.2, false);

    const room = this.room();
    const wantSpray = Math.min(room, 7);
    for (let i = 0; i < wantSpray; i++) {
      // 从命中点向上扇形喷开（略偏外），带一点水平横飞
      const a = -Math.PI / 2 + rand(-1.25, 1.25);
      const sp = rand(220, 660);
      this.spawnSpray(
        x + rand(-4, 4),
        y + rand(-6, 2),
        Math.cos(a) * sp * 0.8 + rand(-70, 70),
        Math.sin(a) * sp * 0.95 - rand(20, 140),
      );
    }
    const wantMist = Math.min(Math.max(0, this.room()), 6);
    for (let i = 0; i < wantMist; i++) {
      this.spawnMist(x + rand(-6, 6), y + rand(-6, 6), rand(-150, 150), rand(-170, -20), 0, true);
    }
    const wantStreak = Math.min(this.room(), 3);
    for (let i = 0; i < wantStreak; i++) {
      const a = -Math.PI / 2 + rand(-1.35, 1.35);
      const sp = rand(820, 1500);
      this.spawnStreak(x + rand(-3, 3), y + rand(-4, 4), Math.cos(a) * sp, Math.sin(a) * sp);
    }
    if (Math.random() < 0.16) {
      this.spawnGlob(x + rand(-5, 5), y - 4, rand(-190, 190), -rand(320, 600), rand(pxRange.glob[0], pxRange.glob[1] * 0.85));
    }
    if (Math.random() < 0.68) {
      this.splat(
        x + rand(-8, 8),
        Math.min(geo.groundY + 10, y + rand(10, 26)),
        rand(pxRange.stain[0], pxRange.stain[1]) * rand(0.7, 1.1),
        Math.random() < 0.6,
        Math.random() < 0.45 ? { x: rand(-1, 1), y: 0.2, len: rand(1, 2.4) } : undefined,
      );
    }
  }

  /** 普通命中：一股更明显的血花，但仍然轻，不铺满屏 */
  private hitBurst(x: number, y: number): void {
    if (this.room() <= 0) return;
    if (Math.random() < 0.8) {
      this.spawnMist(x + rand(-4, 4), y + rand(-4, 4), rand(-80, 70), rand(-150, -30), 0, Math.random() < 0.5);
    }
    if (Math.random() < 0.4) {
      const a = -Math.PI / 2 + rand(-1.3, 1.3);
      const sp = rand(150, 420);
      this.spawnSpray(x, y, Math.cos(a) * sp, Math.sin(a) * sp);
    }
    if (Math.random() < 0.25) {
      const a = -Math.PI / 2 + rand(-1.2, 1.2);
      const sp = rand(500, 950);
      this.spawnStreak(x, y, Math.cos(a) * sp, Math.sin(a) * sp);
    }
  }

  /** 削到尸山：血雾 + 几滴斜飞 */
  private pileBurst(x: number, y: number): void {
    const n = Math.min(this.room(), 3);
    for (let i = 0; i < n; i++) {
      this.spawnMist(x + rand(-6, 6), y + rand(-5, 5), rand(-110, 70), rand(-130, -20), 0, Math.random() < 0.4);
    }
    const s = Math.min(this.room(), 2);
    for (let i = 0; i < s; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1);
      const sp = rand(180, 460);
      this.spawnSpray(x, y, Math.cos(a) * sp, Math.sin(a) * sp);
    }
    if (Math.random() < 0.3) {
      this.splat(x + rand(-8, 8), Math.min(geo.groundY + 8, y + rand(4, 18)), rand(pxRange.stain[0], pxRange.stain[1]) * 0.7, Math.random() < 0.6);
    }
  }

  /**
   * 爆炸（导弹 / 迫击炮）只按被清掉的尸山格（cells）在爆炸点集中出血：每格 3 血雾 + 2 飞溅 + 0.6 大血块 + 1 血线，
   * 单次封顶后按比例抽样。被炸死的僵尸已在各自位置由 hit kill 出血，这里不按击杀数重复；没炸到尸山时中心不出血，
   * 只有规模够大（heavy 或 cells + kills ≥ 16）时溅一下镜头边缘。
   */
  private explodeBurst(x: number, y: number, radius: number, cells: number, kills: number, heavy: boolean): void {
    const totalN = Math.max(0, cells);
    const totalHits = totalN + kills;
    if (totalN <= 0) {
      if (heavy || totalHits >= 16) this.addEdgeSplats(Math.min(14, 4 + Math.floor(totalHits / 6)));
      return;
    }
    const coreR = Math.min(190, 28 + Math.sqrt(totalN) * 5.2 + (heavy ? 26 : 0));
    this.pushCore(x, y, coreR, true, 0.13);
    if (heavy || totalN >= 24) {
      this.pushCore(x + rand(-18, 18), y + rand(-14, 14), coreR * 0.55, false, 0.09);
    }
    this.pushRing(x, y, radius * 0.22, radius * (heavy ? 1.28 : 1.04), heavy ? 0.42 : 0.3, heavy);

    const room0 = this.room();
    const wantMist = Math.max(1, Math.ceil(totalN * fx.mistPerKill));
    const wantSpray = Math.max(1, Math.ceil(totalN * fx.sprayPerKill));
    const wantGlob = Math.round(totalN * fx.globPerKill);
    const wantStreak = Math.round(totalN * fx.streakPerKill);
    const wantAll = wantMist + wantSpray + wantGlob + wantStreak;
    // 受总量上限与单次爆炸封顶（burstParticleMax）双重约束，超限按比例抽样
    const scale = Math.min(1, room0 / Math.max(1, wantAll), fx.burstParticleMax / Math.max(1, wantAll));
    const n = (v: number): number => (v > 0 && scale > 0 ? Math.max(1, Math.round(v * scale)) : 0);

    const mistN = Math.min(this.room(), n(wantMist));
    for (let i = 0; i < mistN; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(0, radius * 0.55);
      const sp = rand(40, 260) * (heavy ? 1.2 : 1);
      this.spawnMist(
        x + Math.cos(a) * d,
        Math.min(geo.groundY - 2, y + Math.sin(a) * d * 0.7),
        Math.cos(a) * sp,
        Math.sin(a) * sp * 0.7 - rand(20, 140),
        0,
        Math.random() < 0.5,
      );
    }

    const sprayN = Math.min(this.room(), n(wantSpray));
    for (let i = 0; i < sprayN; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(0, radius * 0.62);
      const sp = rand(200, heavy ? 980 : 800);
      this.spawnSpray(
        x + Math.cos(a) * d,
        Math.min(geo.groundY - 2, y + Math.sin(a) * d * 0.7),
        Math.cos(a) * sp * rand(0.45, 1.1) + rand(-90, 90),
        Math.sin(a) * sp * rand(0.3, 0.75) - rand(80, heavy ? 520 : 380),
      );
    }

    const globN = Math.min(this.room(), n(wantGlob));
    for (let i = 0; i < globN; i++) {
      const a = -Math.PI / 2 + rand(-1.2, 1.2);
      const sp = rand(220, 720) * (heavy ? 1.15 : 1);
      const dist = rand(0, radius * 0.4);
      this.spawnGlob(
        x + Math.cos(a) * dist,
        Math.min(geo.groundY - 4, y + Math.sin(a) * dist),
        Math.cos(a) * sp * 0.8,
        Math.sin(a) * sp - rand(180, 460),
      );
    }

    const streakN = Math.min(this.room(), n(wantStreak));
    for (let i = 0; i < streakN; i++) {
      const a = rand(0, Math.PI * 2);
      const dist = rand(6, radius * 0.5);
      const sp = rand(900, 1750) * (heavy ? 1.15 : 1);
      this.spawnStreak(
        Math.max(8, Math.min(geo.W - 8, x + Math.cos(a) * dist)),
        Math.max(8, Math.min(geo.groundY - 4, y + Math.sin(a) * dist * 0.7)),
        Math.cos(a) * sp,
        Math.sin(a) * sp * 0.72,
        rand(0.07, 0.17),
      );
    }

    // 溅痕：沿冲击方向放射铺开，越远越稀
    const splats = Math.min(30, 5 + Math.floor(totalN / 2));
    for (let i = 0; i < splats; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(0.18, 1.08) * radius;
      const sx = Math.max(6, Math.min(geo.W - 6, x + Math.cos(a) * d));
      const sy = Math.min(geo.groundY + 10, Math.max(4, y + Math.sin(a) * d * 0.55 + rand(0, 14)));
      this.splat(
        sx,
        sy,
        rand(pxRange.stain[0], pxRange.stain[1]) * rand(0.85, 1.3),
        Math.random() < 0.58,
        { x: Math.cos(a), y: Math.sin(a) * 0.4, len: rand(1.2, 3.6) },
      );
    }

    // 大爆炸 / 高击杀时屏幕边缘溅血（镜头反馈按尸山格 + 击杀总数）
    if (heavy || totalHits >= 16) {
      this.addEdgeSplats(Math.min(14, 4 + Math.floor(totalHits / 6)));
    }
  }

  /** 镜头边缘溅血：贴边的不规则血块 + 朝屏幕内甩出的血珠，0.6–1.1 秒内淡出 */
  private addEdgeSplats(n: number): void {
    if (this.edge.length > 40) return;
    const W = geo.W;
    const H = geo.H;
    for (let i = 0; i < n; i++) {
      const side = Math.floor(rand(0, 4));
      const drops: EdgeDrop[] = [];
      const baseColor = Math.random() < 0.4 ? B.mid : Math.random() < 0.75 ? B.bright : B.dark;
      const midColor = Math.random() < 0.5 ? B.mid : B.bright;
      const w = rand(26, 74);
      const h = rand(10, 24);
      if (side === 0 || side === 2) {
        const cx = rand(w, W - w);
        const top = side === 0;
        // 三个错位块叠成锯齿边缘，不像规则色条
        drops.push({ x: cx - w / 2, y: top ? 0 : H - h, w, h, color: baseColor });
        drops.push({ x: cx - w * 0.3, y: top ? 0 : H - h * 1.6, w: w * 0.46, h: h * 1.6, color: midColor });
        drops.push({ x: cx + w * 0.14, y: top ? 0 : H - h * 0.75, w: w * 0.32, h: h * 0.75, color: baseColor });
        const dir = top ? 1 : -1;
        const extra = 2 + Math.floor(rand(0, 2));
        let dy = top ? h + 4 : H - h - 4;
        for (let k = 0; k < extra; k++) {
          const ds = Math.round(11 - k * 3);
          dy += dir * (ds + 5);
          drops.push({
            x: cx + rand(-w * 0.36, w * 0.36) - ds / 2,
            y: dy - ds / 2,
            w: ds,
            h: ds,
            color: k === 0 ? B.bright : baseColor,
          });
        }
      } else {
        const cy = rand(h, H - h);
        const left = side === 3;
        drops.push({ x: left ? 0 : W - w, y: cy - h / 2, w, h, color: baseColor });
        drops.push({ x: left ? 0 : W - w * 1.6, y: cy - h * 0.3, w: w * 1.6, h: h * 0.55, color: midColor });
        drops.push({ x: left ? 0 : W - w * 0.75, y: cy + h * 0.12, w: w * 0.75, h: h * 0.45, color: baseColor });
        const dir = left ? 1 : -1;
        const extra = 2 + Math.floor(rand(0, 2));
        let dx = left ? w + 4 : W - w - 4;
        for (let k = 0; k < extra; k++) {
          const ds = Math.round(11 - k * 3);
          dx += dir * (ds + 5);
          drops.push({
            x: dx - ds / 2,
            y: cy + rand(-h * 0.55, h * 0.55) - ds / 2,
            w: ds,
            h: ds,
            color: k === 0 ? B.bright : baseColor,
          });
        }
      }
      const life = rand(0.6, 1.1);
      this.edge.push({ drops, life, maxLife: life });
    }
  }

  /** 大血块落地：砸出大血斑 + 向上崩起一簇小血滴 */
  private globSplash(p: Particle): void {
    const gy = geo.groundY;
    const s = p.size;
    this.splat(p.x, gy + rand(0, 8), Math.max(pxRange.stain[0], Math.round(s * rand(1.4, 2.2))), Math.random() < 0.5, undefined, 3);
    const n = Math.min(this.room(), 5);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rand(-1.15, 1.15);
      const sp = rand(170, 460);
      this.spawnSpray(p.x, gy - 2, Math.cos(a) * sp, Math.sin(a) * sp, 0, Math.max(2, Math.round(s * rand(0.32, 0.55))));
    }
    this.spawnMist(p.x + rand(-4, 4), gy - 5, rand(-60, 60), -rand(20, 80), 0, true);
  }

  // ---------- 更新与绘制 ----------

  update(dt: number): void {
    this.frame++;
    const out: Particle[] = [];
    for (const p of this.particles) {
      if (p.delay > 0) {
        p.delay -= dt;
        out.push(p);
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.grav * dt;
      if (p.drag > 0) {
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.kind === 'glob' && p.y >= geo.groundY - 2 && p.vy > 0) {
        this.globSplash(p);
        continue;
      }
      if (p.kind === 'spray' && p.y >= geo.groundY - 1 && p.vy > 0) {
        if (p.bounce < 1 && p.vy > 110) {
          // 血滴落地弹一下，再贴地溅开
          p.bounce++;
          p.y = geo.groundY - 1;
          p.vy = -p.vy * 0.36 - 30;
          p.vx *= 0.68;
          p.life = Math.max(p.life, 0.22);
          out.push(p);
          continue;
        }
        if (p.x > geo.wallOuterX - 24 && p.x < geo.W) {
          this.splat(
            p.x,
            geo.groundY + rand(0, 12),
            Math.max(2, Math.round(p.size * rand(0.7, 1.15))),
            Math.random() < 0.62,
            Math.abs(p.vx) > 80 ? { x: Math.sign(p.vx), y: 0, len: rand(1, 2.2) } : undefined,
          );
        }
        continue;
      }
      if (p.x < -40 || p.x > geo.W + 40 || p.y < -60) continue;
      out.push(p);
    }
    this.particles = out;

    this.cores = this.cores.filter((c) => {
      c.life -= dt;
      return c.life > 0;
    });
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });

    const liveDrips: Drip[] = [];
    for (const d of this.drips) {
      d.life -= dt;
      d.y += d.vy * dt;
      if (d.life <= 0 || d.y >= geo.groundY) continue;
      if (this.frame % 2 === 0) {
        this.sg.fillStyle = Math.random() < 0.5 ? B.mid : B.dark;
        this.sg.fillRect(Math.round(d.x), Math.round(d.y), 2, 4);
      }
      liveDrips.push(d);
    }
    this.drips = liveDrips;

    this.edge = this.edge.filter((e) => {
      e.life -= dt;
      return e.life > 0;
    });
  }

  /** 用 4px 阶梯画像素圆盘，避免抗锯齿 */
  private disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    const step = 3;
    for (let yy = -r; yy < r; yy += step) {
      const half = Math.sqrt(Math.max(0, r * r - yy * yy));
      const w = Math.max(2, Math.round(half / 3) * 3);
      ctx.fillRect(cx - w, cy + yy, w * 2, step);
    }
  }

  drawStains(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.stain, 0, 0);
  }

  /** 场景空间的血液特效：血环 → 爆点 → 粒子 */
  drawFx(ctx: CanvasRenderingContext2D): void {
    // 血环：断续的像素溅血环，快速外扩变薄
    for (const rg of this.rings) {
      const a = Math.max(0, rg.life / rg.maxLife);
      const u = 1 - a;
      const ease = 1 - (1 - u) * (1 - u);
      const r = rg.r0 + (rg.r1 - rg.r0) * ease;
      const thick = Math.max(2, Math.round((rg.heavy ? 12 : 8) * a * 0.75 + 2));
      const n = Math.max(12, Math.round(r * 0.62));
      for (let i = 0; i < n; i++) {
        if (i % 3 === 1) continue;
        const ang = (i / n) * Math.PI * 2;
        const px = Math.round((rg.x + Math.cos(ang) * r) / 3) * 3;
        const py = Math.round((rg.y + Math.sin(ang) * r) / 3) * 3;
        ctx.globalAlpha = Math.min(0.9, a * (0.55 + 0.45 * ((i % 5) / 4)));
        ctx.fillStyle = i % 2 === 0 ? B.bright : B.mid;
        const ts = i % 4 === 0 ? thick : Math.max(2, thick - 2);
        ctx.fillRect(px - Math.round(ts / 2), py - Math.round(ts / 2), ts, ts);
      }
    }

    // 爆点：暗红外晕 → 血红 → 亮红 → 白心，外圈带长短交错的放射血刺；爆闪后迅速收拢，不留大圆盘
    for (const c of this.cores) {
      const lifeK = Math.max(0, c.life / c.maxLife);
      const a = Math.pow(lifeK, 1.4);
      const r = Math.max(5, Math.round(c.r * (0.32 + 0.68 * lifeK)));
      const x = Math.round(c.x);
      const y = Math.round(c.y);
      ctx.globalAlpha = Math.min(0.42, a * 0.6);
      ctx.fillStyle = B.dark;
      this.disc(ctx, x, y, Math.round(r * 1.18));
      ctx.globalAlpha = Math.min(0.78, a * 0.95);
      ctx.fillStyle = B.mid;
      this.disc(ctx, x, y, r);
      ctx.globalAlpha = Math.min(0.95, a * 1.25);
      ctx.fillStyle = B.bright;
      this.disc(ctx, x, y, Math.round(r * 0.68));
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = pal.flash;
      this.disc(ctx, x, y, Math.max(2, Math.round(r * 0.3)));
      const spikes = c.big ? 12 : 8;
      for (let i = 0; i < spikes; i++) {
        const ang = (i * Math.PI * 2) / spikes + 0.32;
        const lenK = i % 2 === 0 ? 1.9 : 1.15;
        for (let k = 1; k <= 5; k++) {
          const d = r * (0.82 + k * 0.3 * lenK);
          const sz = Math.max(2, Math.round(r * 0.2 * (1 - k / 6.5)));
          ctx.globalAlpha = Math.max(0, a * 1.5 * (1 - k / 6));
          ctx.fillStyle = k < 2 ? pal.flash : k < 4 ? B.bright : B.mid;
          ctx.fillRect(Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d), sz, sz);
        }
      }
    }

    for (const p of this.particles) {
      if (p.delay > 0) continue;
      const t = Math.max(0, Math.min(1, p.life / p.maxLife));
      if (p.kind === 'mist') {
        // 血雾扩散变大、变淡；带亮芯的雾粒更猛
        const s = Math.max(1, Math.round(p.size * (0.75 + (1 - t) * 1.05)));
        ctx.globalAlpha = Math.min(0.9, t * 1.55);
        ctx.fillStyle = t < 0.32 ? B.mid : p.color;
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        if (p.hot && s >= 3) {
          ctx.globalAlpha = Math.min(0.9, t * 1.65);
          ctx.fillStyle = t > 0.5 ? B.mist : B.bright;
          const hs = Math.max(1, Math.round(s * 0.45));
          ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
        }
        continue;
      }
      if (p.kind === 'spray') {
        // 速度拉出的血线尾巴 + 亮血头
        const sp = Math.hypot(p.vx, p.vy);
        const ux = sp > 1 ? p.vx / sp : 0;
        const uy = sp > 1 ? p.vy / sp : 1;
        const tl = Math.min(22, sp * 0.024);
        const col = t > 0.55 ? p.color : t > 0.25 ? B.mid : B.dark;
        if (tl > 2.5) {
          const seg = 4;
          for (let i = seg; i >= 1; i--) {
            const f = i / seg;
            const ts = Math.max(1, Math.round(p.size * (1 - f * 0.74)));
            ctx.globalAlpha = Math.min(0.86, t * 1.6) * (1 - f * 0.74);
            ctx.fillStyle = i >= 3 ? B.mid : col;
            ctx.fillRect(Math.round(p.x - ux * tl * f - ts / 2), Math.round(p.y - uy * tl * f - ts / 2), ts, ts);
          }
        }
        ctx.globalAlpha = Math.min(1, t * 2.3);
        ctx.fillStyle = col;
        const s = p.size;
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        if (p.hot && t > 0.5) {
          ctx.fillStyle = B.mist;
          const hs = Math.max(1, Math.round(s * 0.45));
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), hs, hs);
        }
        continue;
      }
      if (p.kind === 'glob') {
        // 大血块：拖尾 + 多层高光，飞起来能看清是一团血
        const s = p.size;
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        const sp = Math.hypot(p.vx, p.vy);
        const ux = sp > 1 ? p.vx / sp : 0;
        const uy = sp > 1 ? p.vy / sp : 1;
        const tl = Math.min(28, sp * 0.03);
        for (let i = 2; i >= 1; i--) {
          const ts = Math.max(2, Math.round(s * (0.6 - i * 0.14)));
          ctx.globalAlpha = Math.min(0.82, t * 1.8) * 0.72;
          ctx.fillStyle = B.mid;
          ctx.fillRect(Math.round(x - ux * tl * (i / 2) - ts / 2), Math.round(y - uy * tl * (i / 2) - ts / 2), ts, ts);
        }
        const wob = 0;
        ctx.globalAlpha = Math.min(1, t * 2.5);
        ctx.fillStyle = B.dark;
        ctx.fillRect(x - Math.round(s * 0.56), y - Math.round(s * 0.5), Math.round(s * 1.12), s);
        ctx.fillStyle = B.mid;
        ctx.fillRect(x - Math.round(s * 0.5), y - Math.round(s * 0.55) + wob, s, Math.round(s * 0.9));
        ctx.fillStyle = B.bright;
        ctx.fillRect(
          x - Math.round(s * 0.32),
          y - Math.round(s * 0.44) + wob,
          Math.max(2, Math.round(s * 0.45)),
          Math.max(2, Math.round(s * 0.4)),
        );
        if (p.hot) {
          ctx.fillStyle = B.mist;
          ctx.fillRect(
            x - Math.round(s * 0.3),
            y - Math.round(s * 0.42) + wob,
            Math.max(1, Math.round(s * 0.2)),
            Math.max(1, Math.round(s * 0.18)),
          );
        }
        continue;
      }
      // streak：高速血箭（前段亮、后段暗、尾巴细）
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / sp;
      const uy = p.vy / sp;
      const len = Math.min(150, sp * p.maxLife * 0.85);
      const seg = 10;
      for (let i = seg - 1; i >= 0; i--) {
        const f = i / seg;
        const ws = Math.max(1, Math.round(p.size * (1 - f * 0.84)));
        ctx.globalAlpha = Math.min(0.96, t * 1.5) * (1 - f * 0.85);
        ctx.fillStyle = f < 0.3 ? B.bright : f < 0.66 ? B.mid : B.dark;
        ctx.fillRect(Math.round(p.x - ux * len * f - ws / 2), Math.round(p.y - uy * len * f - ws / 2), ws, ws);
      }
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = pal.flash;
      const hs = Math.max(1, Math.round(p.size * 0.45));
      ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
    }
    ctx.globalAlpha = 1;
  }

  /** 屏幕空间的镜头边缘溅血（画在场景之上、闪屏之下，不随镜头抖动） */
  drawOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.edge.length === 0) return;
    for (const e of this.edge) {
      const t = Math.max(0, e.life / e.maxLife);
      const a = Math.min(1, t * 2.6);
      for (const d of e.drops) {
        ctx.globalAlpha = a * 0.88;
        ctx.fillStyle = d.color;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), Math.round(d.w), Math.round(d.h));
      }
    }
    ctx.globalAlpha = 1;
  }
}
