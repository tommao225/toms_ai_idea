import type { Lift, Ratios } from '../world/types.ts';
import { clamp } from '../world/rng.ts';
import { computeShape, pose, type Pose } from './body.ts';
import { drawLifter, type Frame, type Look } from './figure.ts';
import { drawBarbell, planPlates } from './plates.ts';
import { KITS, SKINS } from './palette.ts';
import { backdrop, backArea, ledBoard, lightBoard, officials, platform, stands } from './venue.ts';
import { benchPress, floorProps, squatRack } from './equipment.ts';
import { drawPortrait, drawTitleLights } from './scenes.ts';

export interface ArenaScene {
  mode: 'title' | 'create' | 'arena' | 'result';
  ratios: Ratios;
  height: number;
  appearance: { skin: number; hair: number; kit: number };
  bodyWeight: number;
  muscle: number;
  name: string;
  lift: Lift;
  weight: number;
  lights: boolean[] | null;
  lightStep: number;
  phase: 'idle' | 'load' | 'grind' | 'locked';
  bend: number;
  tremble: number;
  crowd: number;
  venue: string;
  tierName: string;
  banner: string;
  flash: number;
  failed: boolean;
  opp: boolean;
  oppOk: boolean;
}

export function defaultScene(): ArenaScene {
  return {
    mode: 'title', ratios: { arm: 0.44, leg: 0.48, torso: 0.3, shoulder: 0.22 }, height: 175,
    appearance: { skin: 0, hair: 0, kit: 0 }, bodyWeight: 67.4, muscle: 20, name: '',
    lift: 'S', weight: 0, lights: null, lightStep: 0, phase: 'idle', bend: 0, tremble: 0,
    crowd: 320, venue: '市体育馆', tierName: '城市公开赛', banner: '', flash: 0, failed: false, opp: false, oppOk: true,
  };
}

const ease = (t: number): number => t * t * (3 - 2 * t);

/** 一次试举的动作时间线：返回深度，0 为锁定、1 为最低点。 */
function timeline(lift: Lift, t: number): number {
  if (lift === 'S') return t < 0.28 ? ease(t / 0.28) : t < 0.4 ? 1 : 1 - ease((t - 0.4) / 0.6);
  if (lift === 'D') return t < 0.16 ? 1 : 1 - ease((t - 0.16) / 0.84);
  return t < 0.22 ? ease(t / 0.22) : t < 0.34 ? 1 : 1 - ease((t - 0.34) / 0.66);
}

export class Arena {
  private ctx: CanvasRenderingContext2D;
  private scene: ArenaScene = defaultScene();
  private time = 0;
  private last = 0;
  private acc = 0;
  private w = 400;
  private h = 300;
  private phaseSince = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D 不可用');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    requestAnimationFrame((t) => this.loop(t));
  }

  setScene(patch: Partial<ArenaScene>): void {
    if (patch.phase && (patch.phase !== this.scene.phase || patch.opp !== this.scene.opp)) this.phaseSince = this.time;
    this.scene = { ...this.scene, ...patch };
  }

  private motion(): { depth: number; strain: number } {
    const s = this.scene; const dur = s.opp ? 0.62 : 1.1;
    const t = clamp((this.time - this.phaseSince) / dur, 0, 1);
    if (s.phase === 'load') {
      const depth = s.opp && !s.oppOk ? Math.min(1, t * 2.2) : timeline(s.lift, t);
      return { depth, strain: 0.3 + 0.6 * Math.sin(Math.PI * t) };
    }
    if (s.phase === 'grind') return { depth: 0.2 - 0.1 * clamp((this.time - this.phaseSince) / 2.4, 0, 1), strain: 1 };
    const done = s.phase === 'locked' && !s.failed;
    return { depth: s.phase === 'locked' ? (s.failed ? 1 : 0) : s.lift === 'D' ? 1 : 0, strain: done ? 0.55 : 0.12 };
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(200, rect.width);
    this.h = Math.max(160, rect.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop(t: number): void {
    const dt = Math.min(100, t - (this.last || t));
    this.last = t;
    this.acc += dt;
    while (this.acc >= 1000 / 60) {
      this.time += 1 / 60;
      this.acc -= 1000 / 60;
    }
    this.draw();
    requestAnimationFrame((n) => this.loop(n));
  }

  private draw(): void {
    const c = this.ctx; const { w, h, scene: s } = this;
    c.clearRect(0, 0, w, h);
    if (s.mode === 'title') { drawTitleLights(c, w, h, this.time); return; }
    if (s.mode === 'create') { drawPortrait(c, w, h, s); return; }
    const ground = h - Math.max(h * 0.16, 34);
    const k = Math.min(h * 0.7, w * 0.46) * clamp(s.height / 175, 0.9, 1.1);
    const shape = computeShape(s.ratios, s.height, s.bodyWeight, s.muscle);
    const lifting = s.weight > 0 || s.opp;
    const lift = (lifting ? s.lift : 'idle') as Lift | 'idle';
    const f: Frame = { x: lift === 'B' ? w * 0.47 + 0.02 * k : w * 0.47, y: ground, k };
    const { depth, strain } = this.motion();
    const p = pose(lift, depth, shape);
    const amp = s.tremble * k / 170;
    const fl: Frame = { ...f, x: f.x + amp * Math.sin(this.time * 41) * 1.6, y: f.y + amp * Math.sin(this.time * 57) };
    const lk: Look = { skin: SKINS[Math.abs(s.appearance.skin) % SKINS.length], kit: KITS[Math.abs(s.appearance.kit) % KITS.length], style: Math.abs(s.appearance.hair) };

    const ledTop = ground - k * 0.68 - Math.max(17, Math.min(h * 0.064, 30));
    backdrop(c, w, h, ground, this.time);
    stands(c, w, ledTop - 3, s.crowd, this.time, s.flash);
    const ledBottom = ledBoard(c, w, h, `${s.name || '选手'}  ·  ${s.banner || s.venue}`, lifting ? `${s.weight} kg` : '', this.time, ledTop);
    backArea(c, w, h, ground, s.tierName, ledBottom);
    officials(c, w, h, ground, k);
    platform(c, w, h, ground);
    c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.ellipse(fl.x - 0.02 * k, ground + 2, 0.17 * k, 0.022 * k, 0, 0, Math.PI * 2); c.fill();
    if (lift === 'S') squatRack(c, f, pose('S', 0, shape).bar.y);
    if (lift === 'B') benchPress(c, f, pose('B', 0, shape).bar.y, lk.kit);
    if (lift === 'D') floorProps(c, f);
    drawLifter(c, fl, lift, p, shape, lk, strain, () => {
      if (s.weight <= 0) return;
      const [bx, by] = [fl.x + p.bar.x * k, fl.y - p.bar.y * k];
      drawBarbell(c, bx, by, Math.min(w * 0.27, 0.62 * k), planPlates(s.weight), k, s.bend * (0.35 + 0.65 * depth));
    });
    lightBoard(c, w, Math.max(6, ledTop - 38), s.lights, s.lightStep, this.time);
    if (s.mode === 'result') this.confetti();
    if (s.flash > 0) { c.fillStyle = `rgba(255,255,255,${0.18 * s.flash})`; c.fillRect(0, 0, w, h); }
  }

  private confetti(): void {
    const c = this.ctx; const { w, h, time } = this;
    for (let i = 0; i < 44; i++) {
      const x = ((i * 71 + Math.sin(time + i) * 20) % w + w) % w;
      const y = ((i * 47 + time * 34) % (h * 0.7));
      c.fillStyle = ['#f2c14e', '#e2504b', '#6f9cf0', '#57c98a'][i % 4];
      c.fillRect(x, y, 4, 7);
    }
  }
}
