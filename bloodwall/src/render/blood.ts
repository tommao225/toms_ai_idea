import { K, geo } from '../world/config';
import type { WorldEvent } from '../world/types';
import { pal } from './palette';
import { makeCanvas } from './sprites';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'mist' | 'spray';
  grav: number;
  drag: number;
  delay: number;
}

interface Core {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  r: number;
}

interface Drip {
  x: number;
  y: number;
  vy: number;
  life: number;
}

const fx = pal.bloodFx;
const pxRange = {
  mist: [Math.max(1, Math.round(fx.particlePx.mist[0] * K)), Math.max(2, Math.round(fx.particlePx.mist[1] * K))],
  spray: [Math.max(1, Math.round(fx.particlePx.spray[0] * K)), Math.max(3, Math.round(fx.particlePx.spray[1] * K))],
  stain: [Math.max(2, Math.round(fx.particlePx.stain[0] * K)), Math.max(4, Math.round(fx.particlePx.stain[1] * K))],
};
const B = pal.blood;

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class BloodSystem {
  private particles: Particle[] = [];
  private cores: Core[] = [];
  private drips: Drip[] = [];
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
    this.drips = [];
    this.sg.clearRect(0, 0, geo.W, geo.H);
    this.frame = 0;
  }

  get particleCount(): number {
    return this.particles.length;
  }

  onEvent(ev: WorldEvent): void {
    if (ev.type === 'clear') this.burstFromPile(ev.cells, ev.profile);
    else if (ev.type === 'explode') this.burstAt(ev.x, ev.y, ev.radius, ev.cells + ev.zombieKills);
    else if (ev.type === 'hit') this.smallHit(ev.x, ev.y, ev.kind);
  }

  // ---------- 溅痕绘制 ----------

  private splat(x: number, y: number, size: number, dark = true): void {
    const g = this.sg;
    const cx = Math.max(0, Math.min(geo.W - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(geo.H - 1, Math.round(y)));
    g.fillStyle = dark ? B.dark : B.mid;
    g.fillRect(cx, cy, size, Math.max(2, Math.round(size * 0.7)));
    g.fillRect(cx - Math.round(size * 0.4), cy + 1, Math.max(2, Math.round(size * 0.5)), 2);
    g.fillRect(cx + 2, cy - 2, Math.max(1, Math.round(size * 0.4)), 2);
    if (Math.random() < 0.6) {
      g.fillStyle = B.mid;
      g.fillRect(cx + 1, cy + 1, Math.max(1, size - 2), 1);
    }
  }

  private stainBurst(cells: number, profile: number[]): void {
    const c = Math.max(1, cells);
    const big = Math.min(1, c / 320);
    const faceL = geo.wallOuterX - 28;
    const faceR = geo.wallOuterX + 2;

    // 1) 墙面血幕：沿被清尸山的轮廓，把外墙糊上一层血，越高越厚
    let peak = 0;
    for (const h of profile) if (h > peak) peak = h;
    if (peak > 0) {
      for (let i = 0; i < profile.length; i++) {
        const h = profile[i];
        if (!h) continue;
        const topY = geo.groundY - h * geo.cell;
        const span = Math.max(20, geo.groundY - topY);
        for (let y = topY; y < geo.groundY; y += 4) {
          const t = (y - topY) / span;
          if (Math.random() > 0.22 + t * 0.5) continue;
          this.sg.fillStyle = Math.random() < 0.58 ? B.dark : B.mid;
          this.sg.fillRect(
            Math.round(rand(faceL, faceR - 8)),
            Math.round(y),
            Math.round(rand(4, 11)),
            4,
          );
        }
      }
    }

    // 2) 地面血泊：毁灭越大摊得越宽
    const pools = 2 + Math.floor(big * 2.4);
    for (let i = 0; i < pools; i++) {
      const pw = Math.round(Math.min(980, 160 + c * 1.9) * rand(0.5, 1));
      const ph = Math.round(rand(10, 18) + big * 12);
      const px0 = Math.round(rand(geo.wallOuterX - 4, geo.wallOuterX + 130));
      const py0 = Math.round(geo.groundY - ph - rand(2, 14));
      this.sg.fillStyle = B.dark;
      for (let x = 0; x < pw; x += 10) {
        const edge = Math.min(1, (x + 10) / 50, (pw - x) / 50);
        const h = Math.max(3, Math.round(ph * (0.5 + 0.5 * Math.sin((x / pw) * Math.PI)) * edge));
        this.sg.fillRect(px0 + x, py0 + ph - h, 10, h);
      }
      this.sg.fillStyle = B.mid;
      for (let x = 0; x < pw; x += 18) {
        if (Math.random() < 0.55) this.sg.fillRect(px0 + x + Math.round(rand(0, 6)), py0 + ph - 5, Math.round(rand(5, 14)), 3);
      }
    }

    // 3) 飞溅点：墙面贴着被清尸山的高度往上溅，地面沿尸山脚向外铺
    const reach = Math.min(geo.groundY - geo.wallTopY, peak * geo.cell + 200);
    const wallTop = geo.groundY - reach;
    const n = Math.min(150, 24 + Math.floor(c / 3));
    for (let i = 0; i < n; i++) {
      const size = Math.min(26, Math.round(rand(pxRange.stain[0], pxRange.stain[1]) * rand(0.9, 1.7 + big)));
      if (Math.random() < 0.5) {
        this.splat(rand(faceL, faceR), rand(wallTop, geo.groundY + 6), size, Math.random() < 0.62);
      } else {
        this.splat(
          rand(geo.wallOuterX, geo.wallOuterX + Math.min(1000, 260 + c * 2.4)),
          rand(geo.groundY - 34, geo.groundY + 8),
          size,
          Math.random() < 0.5,
        );
      }
    }

    // 4) 墙面长流痕
    const streaks = Math.min(80, 10 + Math.floor(c / 8));
    for (let i = 0; i < streaks; i++) {
      const x = Math.round(rand(faceL + 4, faceR - 2));
      const y = Math.round(rand(wallTop, Math.max(wallTop + 20, geo.groundY - 180)));
      const len = Math.round(rand(90, 200 + big * 300));
      const w = Math.random() < 0.3 ? 3 : 2;
      for (let k = 0; k < len && y + k < geo.groundY; k += 5) {
        this.sg.fillStyle = Math.random() < 0.5 ? B.dark : B.mid;
        this.sg.fillRect(x + (Math.random() < 0.2 ? 1 : 0), y + k, w, 4);
      }
    }

    // 5) 零星血滴
    const drops = Math.min(140, 24 + Math.floor(c / 3));
    this.sg.fillStyle = B.mid;
    for (let i = 0; i < drops; i++) {
      const x = Math.round(rand(geo.wallX + 20, geo.wallOuterX + 980));
      const y = Math.round(rand(wallTop + 20, geo.groundY));
      this.sg.fillRect(x, y, 2, Math.round(rand(3, 7)));
    }
  }

  // ---------- 事件 ----------

  private samplePile(profile: number[]): { x: number; y: number } {
    let total = 0;
    for (const h of profile) total += h;
    if (total <= 0) return { x: rand(700, 1300), y: rand(600, 1000) };
    let r = Math.random() * total;
    let col = 0;
    for (let i = 0; i < profile.length; i++) {
      r -= profile[i];
      if (r <= 0) {
        col = i;
        break;
      }
    }
    const h = Math.max(1, profile[col]);
    const row = Math.floor(Math.random() * h);
    return {
      x: geo.wallOuterX + col * geo.cell + rand(0, geo.cell),
      y: geo.groundY - row * geo.cell - rand(0, geo.cell),
    };
  }

  private addMist(x: number, y: number, vx: number, vy: number, delay: number): void {
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life: rand(0.5, 1.15),
      maxLife: 1.15,
      size: Math.round(rand(pxRange.mist[0], pxRange.mist[1])),
      color: Math.random() < 0.55 ? B.mist : Math.random() < 0.7 ? B.bright : B.mid,
      kind: 'mist',
      grav: 26,
      drag: 1.8,
      delay,
    });
  }

  private addSpray(x: number, y: number, vx: number, vy: number, delay: number): void {
    this.particles.push({
      x,
      y,
      vx,
      vy,
      life: rand(0.7, 1.55),
      maxLife: 1.55,
      size: Math.round(rand(pxRange.spray[0], pxRange.spray[1])),
      color: Math.random() < 0.65 ? B.bright : B.mid,
      kind: 'spray',
      grav: 620,
      drag: 0.2,
      delay,
    });
  }

  private burstFromPile(cells: number, profile: number[]): void {
    if (cells <= 0) return;
    let totalW = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < profile.length; i++) {
      const h = profile[i];
      if (!h) continue;
      totalW += h;
      cx += h * (geo.wallOuterX + i * geo.cell + geo.cell / 2);
      cy += h * (geo.groundY - (h * geo.cell) / 2);
    }
    cx = totalW > 0 ? cx / totalW : 900;
    cy = totalW > 0 ? cy / totalW : 700;

    this.cores.push({ x: cx, y: cy, life: 0.16, maxLife: 0.16, r: 32 + Math.sqrt(cells) * 3.4 });
    this.cores.push({ x: cx + 44, y: cy + 60, life: 0.1, maxLife: 0.1, r: 20 + Math.sqrt(cells) * 1.8 });
    this.stainBurst(cells, profile);

    const room = Math.max(0, fx.particleCap - this.particles.length);
    const wantMist = fx.mistPerKill * cells;
    const wantSpray = fx.sprayPerKill * cells;
    const scale = Math.min(1, room / Math.max(1, wantMist + wantSpray));
    const mistN = Math.round(wantMist * scale);
    const sprayN = Math.round(wantSpray * scale);

    for (let i = 0; i < mistN; i++) {
      const p = this.samplePile(profile);
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = Math.max(20, Math.hypot(dx, dy));
      const sp = rand(40, 180);
      this.addMist(p.x, p.y, (dx / len) * sp + rand(-40, 40), (dy / len) * sp - rand(20, 90), rand(0, 0.04));
    }
    for (let i = 0; i < sprayN; i++) {
      const p = this.samplePile(profile);
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = Math.max(16, Math.hypot(dx, dy));
      const sp = rand(90, 360);
      this.addSpray(p.x, p.y, (dx / len) * sp + rand(-90, 90), (dy / len) * sp - rand(60, 200), rand(0, 0.1));
    }
    const drips = Math.min(48, 8 + Math.floor(cells / 18));
    for (let i = 0; i < drips; i++) {
      this.drips.push({ x: rand(578, 596), y: rand(geo.wallTopY + 60, geo.groundY - 220), vy: rand(22, 60), life: rand(1.2, 2.8) });
    }
  }

  private burstAt(x: number, y: number, radius: number, total: number): void {
    this.cores.push({ x, y, life: 0.11, maxLife: 0.11, r: Math.max(14, radius * 0.55) });
    const room = Math.max(0, fx.particleCap - this.particles.length);
    const want = Math.min(140, 18 + total * 3);
    const n = Math.min(want, room);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const dist = rand(0, radius);
      const px = x + Math.cos(a) * dist;
      const py = y + Math.sin(a) * dist * 0.8;
      if (Math.random() < 0.6) this.addMist(px, py, Math.cos(a) * rand(20, 120), Math.sin(a) * rand(20, 80) - rand(10, 70), rand(0, 0.05));
      else this.addSpray(px, py, Math.cos(a) * rand(80, 280), Math.sin(a) * rand(60, 180) - rand(40, 160), rand(0, 0.05));
    }
    const splats = Math.min(14, 3 + Math.floor(total / 2));
    for (let i = 0; i < splats; i++) {
      this.splat(x + rand(-radius, radius), Math.min(geo.groundY + 8, y + rand(0, radius)), rand(pxRange.stain[0], pxRange.stain[1]) * 0.8);
    }
  }

  private smallHit(x: number, y: number, kind: 'pile' | 'zombie' | 'kill'): void {
    const cap = fx.particleCap;
    const room = cap - this.particles.length;
    if (room <= 0) return;
    if (kind === 'zombie') {
      // 命中：溅一小点血雾，频率高，别铺满屏
      if (Math.random() < 0.55) this.addMist(x, y, rand(-40, 10), rand(-80, -20), 0);
      return;
    }
    if (kind === 'pile') {
      this.addMist(x, y, rand(-30, 20), rand(-55, -10), 0);
      return;
    }
    // 击杀 / 削掉一格尸山：一团血雾 + 几道喷溅 + 亮红一闪
    const mN = Math.min(8, room);
    for (let i = 0; i < mN; i++) {
      this.addMist(x + rand(-5, 5), y + rand(-5, 5), rand(-90, 60), rand(-140, -30), 0);
    }
    const sN = Math.min(4, Math.max(0, cap - this.particles.length));
    for (let i = 0; i < sN; i++) {
      this.addSpray(x, y, rand(-150, 100), rand(-230, -80), 0);
    }
    if (this.particles.length < cap) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        life: 0.09,
        maxLife: 0.09,
        size: Math.max(3, pxRange.mist[0]),
        color: B.bright,
        kind: 'mist',
        grav: 0,
        drag: 0,
        delay: 0,
      });
    }
    if (Math.random() < 0.6) {
      this.splat(x + rand(-8, 8), Math.min(geo.groundY + 6, y + rand(6, 20)), pxRange.stain[0] * rand(1, 1.9), Math.random() < 0.5);
    }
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
      if (p.kind === 'spray' && p.y >= geo.groundY - 1) {
        if (p.x > geo.wallOuterX - 20 && p.x < geo.W) this.splat(p.x, geo.groundY + rand(0, 10), Math.max(2, p.size), Math.random() < 0.65);
        continue;
      }
      if (p.x < -20 || p.x > geo.W + 20 || p.y < -40) continue;
      out.push(p);
    }
    this.particles = out;

    this.cores = this.cores.filter((c) => {
      c.life -= dt;
      return c.life > 0;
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
  }

  /** 用 4px 阶梯画像素圆盘，避免抗锯齿 */
  private disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    const step = 4;
    for (let yy = -r; yy < r; yy += step) {
      const half = Math.sqrt(Math.max(0, r * r - yy * yy));
      const w = Math.max(2, Math.round(half / 4) * 4);
      ctx.fillRect(cx - w, cy + yy, w * 2, step);
    }
  }

  drawStains(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.stain, 0, 0);
  }

  drawFx(ctx: CanvasRenderingContext2D): void {
    for (const c of this.cores) {
      const a = Math.max(0, c.life / c.maxLife);
      const r = Math.max(8, Math.round(c.r * (0.72 + (1 - a) * 0.45)));
      const x = Math.round(c.x);
      const y = Math.round(c.y);
      ctx.globalAlpha = Math.min(0.45, a * 0.6);
      ctx.fillStyle = pal.blood.dark;
      this.disc(ctx, x, y, Math.round(r * 1.3));
      ctx.globalAlpha = Math.min(0.75, a * 0.95);
      ctx.fillStyle = pal.blood.mid;
      this.disc(ctx, x, y, r);
      ctx.globalAlpha = Math.min(0.95, a * 1.2);
      ctx.fillStyle = pal.brass[2];
      this.disc(ctx, x, y, Math.round(r * 0.72));
      ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.fillStyle = pal.flash;
      this.disc(ctx, x, y, Math.round(r * 0.46));
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + 0.32;
        for (let k = 1; k <= 4; k++) {
          const d = r * (0.85 + k * 0.3);
          const sz = Math.max(2, Math.round(r * 0.16 * (1 - k / 6)));
          ctx.globalAlpha = Math.max(0, a * 1.3 * (1 - k / 5.2));
          ctx.fillStyle = k < 2 ? pal.flash : pal.brass[2];
          ctx.fillRect(Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d), sz, sz);
        }
      }
    }
    for (const p of this.particles) {
      if (p.delay > 0) continue;
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.kind === 'mist' ? Math.min(1, t * 1.7) : Math.min(1, t * 2.4);
      ctx.fillStyle = p.color;
      const s = p.kind === 'mist' ? Math.round(p.size * (1.25 - t * 0.35)) : p.size;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      if (p.kind === 'spray' && s > 2) {
        ctx.fillRect(Math.round(p.x - p.vx * 0.012), Math.round(p.y - p.vy * 0.012), Math.max(1, s - 1), Math.max(1, s - 2));
      }
    }
    ctx.globalAlpha = 1;
  }
}
