import { clamp } from '../world/rng.ts';
import { computeShape } from './body.ts';
import { TAU, type Frame } from './figure.ts';
import { drawFront } from './front.ts';
import { KITS, SKINS } from './palette.ts';
import type { ArenaScene } from './arena.ts';

type Ctx = CanvasRenderingContext2D;

/** 创建页：正面站立的体型预览，随比例、体重实时变化。 */
export function drawPortrait(c: Ctx, w: number, h: number, s: ArenaScene): void {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#141a30'); g.addColorStop(1, '#0b0d16');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const shape = computeShape(s.ratios, s.height, s.bodyWeight, s.muscle);
  const f: Frame = { x: w * 0.5, y: h * 0.94, k: h * 0.86 * clamp(s.height / 175, 0.9, 1.08) };
  c.fillStyle = 'rgba(255,236,190,.07)'; c.beginPath(); c.ellipse(f.x, f.y, w * 0.3, h * 0.05, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.ellipse(f.x, f.y + 2, 0.17 * f.k, 0.02 * f.k, 0, 0, TAU); c.fill();
  const idx = (n: number): number => Math.abs(Math.round(n)) % 4;
  drawFront(c, f, shape, { skin: SKINS[idx(s.appearance.skin)], top: null, bottom: '#232842', style: idx(s.appearance.hair), stripe: KITS[idx(s.appearance.kit)] }, true);
  c.fillStyle = '#949bb5'; c.font = '11px "Microsoft YaHei", sans-serif'; c.textBaseline = 'alphabetic';
  c.textAlign = 'left'; c.fillText(`身高 ${s.height} cm`, 10, h - 8);
  c.textAlign = 'right'; c.fillText(`体重 ${s.bodyWeight.toFixed(1)} kg`, w - 10, h - 8);
  c.textAlign = 'left';
}

export function drawTitleLights(c: Ctx, w: number, h: number, time: number): void {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#111526'); g.addColorStop(1, '#0b0d14');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) {
    const x = w / 2 + (i - 1) * 56; const y = h * 0.46;
    const on = (Math.floor(time * 1.6) % 4) === i + 1;
    c.fillStyle = '#07080d'; c.beginPath(); c.roundRect(x - 22, y - 22, 44, 44, 8); c.fill();
    c.strokeStyle = '#3a4159'; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#1b1e2b'; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill();
    c.strokeStyle = '#4a5070'; c.lineWidth = 2.5; c.stroke();
    if (on) {
      const glow = c.createRadialGradient(x, y, 4, x, y, 34);
      glow.addColorStop(0, 'rgba(255,255,255,.5)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(x, y, 34, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill();
    }
  }
  c.fillStyle = '#949bb5'; c.font = '12px "Microsoft YaHei", sans-serif'; c.textAlign = 'center';
  c.fillText('举得起，和算数，是两回事', w / 2, h * 0.46 + 58);
  c.textAlign = 'left';
}
