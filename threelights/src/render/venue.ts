import { computeShape } from './body.ts';
import { TAU, type Frame } from './figure.ts';
import { drawFront } from './front.ts';
import { CROWD_COLORS } from './palette.ts';
import { clamp } from '../world/rng.ts';

type Ctx = CanvasRenderingContext2D;
const FONT = '"DIN Alternate", "Consolas", "Microsoft YaHei", sans-serif';

export function backdrop(c: Ctx, w: number, h: number, ground: number, time: number): void {
  const g = c.createLinearGradient(0, 0, 0, ground);
  g.addColorStop(0, '#0a0c16'); g.addColorStop(0.55, '#171c30'); g.addColorStop(1, '#0e111c');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const top = Math.max(6, h * 0.03);
  c.fillStyle = '#05060b'; c.fillRect(0, 0, w, top);
  for (const bx of [0.18, 0.5, 0.82]) {
    const x = bx * w; const sway = Math.sin(time * 0.7 + bx * 9) * 4;
    const g2 = c.createLinearGradient(0, top, 0, ground);
    g2.addColorStop(0, 'rgba(255,236,190,.17)'); g2.addColorStop(1, 'rgba(255,236,190,0)');
    c.fillStyle = g2;
    c.beginPath(); c.moveTo(x - 5, top); c.lineTo(x + 5, top); c.lineTo(x + w * 0.13 + sway, ground); c.lineTo(x - w * 0.13 + sway, ground); c.fill();
    c.fillStyle = '#2a3044'; c.fillRect(x - 6, top, 12, 5); c.fillStyle = '#ffe9b8'; c.fillRect(x - 4, top + 5, 8, 2);
  }
}

/** 看台与观众：从 LED 屏上沿往上排，越远越暗；观众数决定上座率，成功时欢呼。 */
export function stands(c: Ctx, w: number, yBottom: number, crowd: number, time: number, flash: number): void {
  if (yBottom < 14) return;
  const rh = clamp(yBottom / 5, 12, 26); const rows = Math.ceil(yBottom / rh);
  const g = c.createLinearGradient(0, 0, 0, yBottom);
  g.addColorStop(0, '#0f1322'); g.addColorStop(1, '#1c2238');
  c.fillStyle = g; c.fillRect(0, 0, w, yBottom);
  const density = clamp(crowd / 9000, 0.3, 1); const s = rh * 0.19; const step = s * 3.3;
  for (let r = 0; r < rows; r++) {
    const y = yBottom - rh * (r + 0.5);
    for (let i = 0; i < Math.ceil(w / step); i++) {
      const seed = ((i * 73 + r * 151 + ((i * r) % 7) * 31) % 100) / 100;
      if (seed > density) continue;
      const x = i * step + step / 2 + ((i * 37 + r) % 5) * 0.6;
      const jump = flash > 0 ? Math.abs(Math.sin(time * 7 + seed * 20)) * s * 0.9 * flash : 0;
      const yy = y - jump; const sway = Math.sin(time * 1.7 + seed * 9 + r) * 0.5;
      c.globalAlpha = Math.max(0.35, 0.95 - r * 0.07);
      c.fillStyle = CROWD_COLORS[(Math.floor(seed * 97) + r) % CROWD_COLORS.length];
      c.beginPath(); c.roundRect(x - s * 1.25 + sway, yy + s * 0.7, s * 2.5, s * 2.1, s * 0.8); c.fill();
      c.fillStyle = seed > 0.5 ? '#d9a77c' : '#a87351';
      c.beginPath(); c.arc(x + sway, yy, s, 0, TAU); c.fill();
      c.fillStyle = '#1a1622'; c.beginPath(); c.arc(x + sway, yy - s * 0.15, s * 0.95, Math.PI, TAU); c.fill();
    }
  }
  c.globalAlpha = 1;
  c.fillStyle = '#2a3149'; c.fillRect(0, yBottom - 3, w, 3);
}

/** 场边 LED 屏：左侧滚动播报，右侧固定重量。 */
export function ledBoard(c: Ctx, w: number, h: number, text: string, right: string, time: number, yTop: number): number {
  const y = yTop; const bh = Math.max(17, Math.min(h * 0.064, 30));
  c.fillStyle = '#06070c'; c.fillRect(0, y, w, bh);
  c.save(); c.beginPath(); c.rect(0, y, w, bh); c.clip();
  c.font = `600 ${Math.round(bh * 0.5)}px ${FONT}`; c.textBaseline = 'middle';
  const tw = c.measureText(text).width;
  c.fillStyle = '#f5b73a'; c.fillText(text, w - ((time * 46) % (tw + w * 0.4)), y + bh / 2 + 1);
  if (right) {
    c.fillStyle = '#06070c'; c.fillRect(w * 0.74, y, w * 0.26, bh);
    c.strokeStyle = '#f5b73a'; c.strokeRect(w * 0.74 + 0.5, y + 0.5, w * 0.26 - 1, bh - 1);
    c.fillStyle = '#fff4d6'; c.textAlign = 'right'; c.font = `700 ${Math.round(bh * 0.62)}px ${FONT}`;
    c.fillText(right, w - 7, y + bh / 2 + 1);
  }
  c.restore(); c.textAlign = 'left';
  return y + bh;
}

/** LED 屏到平台之间的场地：广告围挡与地面。 */
export function backArea(c: Ctx, w: number, h: number, ground: number, name: string, y0: number): void {
  const g = c.createLinearGradient(0, y0, 0, ground);
  g.addColorStop(0, '#0b0e18'); g.addColorStop(1, '#171b2c');
  c.fillStyle = g; c.fillRect(0, y0, w, ground - y0);
  const bh = Math.min(h * 0.078, 30); const by = ground - bh - h * 0.012;
  for (const [x, bw, label, color] of [[0.52, 0.46, name, '#dfe5f5']] as const) {
    c.fillStyle = '#11162a'; c.beginPath(); c.roundRect(w * x, by, w * bw, bh, 3); c.fill();
    c.strokeStyle = '#2b3350'; c.strokeRect(w * x + 0.5, by + 0.5, w * bw - 1, bh - 1);
    c.fillStyle = color; c.font = `700 ${Math.max(7, Math.round(bh * 0.3))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, w * (x + bw / 2), by + bh / 2);
  }
  c.textAlign = 'left';
}

export function platform(c: Ctx, w: number, h: number, ground: number): void {
  const th = Math.max(10, h * 0.055); const x0 = w * 0.1; const x1 = w * 0.9; const face = th * 0.42;
  const top = ground - (th - face);
  const g = c.createLinearGradient(0, top, 0, ground);
  g.addColorStop(0, '#b08757'); g.addColorStop(1, '#8d6a43');
  c.fillStyle = g; c.fillRect(x0, top, x1 - x0, th - face);
  c.strokeStyle = 'rgba(50,30,12,.35)'; c.lineWidth = 1;
  for (let x = x0 + 15; x < x1; x += 15) { c.beginPath(); c.moveTo(x + 0.5, top); c.lineTo(x + 0.5, ground); c.stroke(); }
  c.fillStyle = '#1b1d27'; c.fillRect(0, top, x0, th - face); c.fillRect(x1, top, w - x1, th - face);
  c.fillStyle = 'rgba(233,184,74,.22)'; c.beginPath(); c.ellipse(w / 2, ground - 2, w * 0.11, face * 0.42, 0, 0, TAU); c.fill();
  const g2 = c.createLinearGradient(0, ground, 0, ground + face);
  g2.addColorStop(0, '#6a4b2d'); g2.addColorStop(1, '#3a2918');
  c.fillStyle = g2; c.fillRect(x0, ground, x1 - x0, face);
  c.fillStyle = '#e9b84a'; c.fillRect(x0, ground, x1 - x0, 1);
  const g3 = c.createLinearGradient(0, ground + face, 0, h);
  g3.addColorStop(0, '#0a0b12'); g3.addColorStop(1, '#141828');
  c.fillStyle = g3; c.fillRect(0, ground + face, w, h - ground - face);
}

/** 裁判灯板：三盏灯，逐盏亮起。 */
export function lightBoard(c: Ctx, w: number, y: number, lights: boolean[] | null, step: number, time: number): void {
  const bw = 88; const bh = 34; const x = w - bw - 8;
  c.fillStyle = '#07080d'; c.beginPath(); c.roundRect(x, y, bw, bh, 6); c.fill();
  c.strokeStyle = '#3a4159'; c.lineWidth = 1; c.stroke();
  for (let i = 0; i < 3; i++) {
    const lx = x + 18 + i * 26; const ly = y + bh / 2;
    const litLamp = lights && i < step ? lights[i] : null;
    c.fillStyle = '#1b1e2b'; c.beginPath(); c.arc(lx, ly, 10, 0, TAU); c.fill();
    c.strokeStyle = '#4a5070'; c.lineWidth = 2; c.stroke();
    if (litLamp === null) continue;
    const color = litLamp ? '#ffffff' : '#ff5a52';
    const glow = c.createRadialGradient(lx, ly, 3, lx, ly, 18 + Math.sin(time * 8 + i) * 2);
    glow.addColorStop(0, color); glow.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.globalAlpha = 0.55; c.fillStyle = glow; c.beginPath(); c.arc(lx, ly, 20, 0, TAU); c.fill(); c.restore();
    c.fillStyle = color; c.beginPath(); c.arc(lx, ly, 7.5, 0, TAU); c.fill();
    c.fillStyle = litLamp ? '#ffffff' : '#ffd0cc'; c.beginPath(); c.arc(lx - 2, ly - 2.5, 2, 0, TAU); c.fill();
  }
}

function backPerson(c: Ctx, x: number, baseY: number, H: number, color: string): void {
  const hr = H * 0.085;
  c.fillStyle = color;
  c.beginPath(); c.arc(x, baseY - H + hr, hr, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(x - H * 0.17, baseY - H * 0.78); c.quadraticCurveTo(x, baseY - H * 0.92, x + H * 0.17, baseY - H * 0.78);
  c.lineTo(x + H * 0.14, baseY - H * 0.36); c.lineTo(x - H * 0.14, baseY - H * 0.36); c.closePath(); c.fill();
  c.fillRect(x - H * 0.13, baseY - H * 0.38, H * 0.11, H * 0.38); c.fillRect(x + H * 0.02, baseY - H * 0.38, H * 0.11, H * 0.38);
}

/** 裁判与护杠员：远侧主裁判面向选手，后方两名护杠员，近侧两名侧裁只露出背影。 */
export function officials(c: Ctx, w: number, h: number, ground: number, k: number): void {
  const base = ground - h * 0.012; const H = Math.min(k * 0.58, w * 0.25);
  const shape = computeShape({ arm: 0.44, leg: 0.48, torso: 0.3, shoulder: 0.22 }, 175, 76, 14);
  drawFront(c, { x: w * 0.085, y: base, k: H }, shape, { skin: '#e2ab7f', top: '#17203a', bottom: '#0c0e16', style: 0 }, false);
  backPerson(c, w * 0.87, base, H, '#0f1220'); backPerson(c, w * 0.96, base, H * 0.97, '#131729');
  const Hj = Math.min(h * 0.2, k * 0.3);
  backPerson(c, w * 0.05, h + 2, Hj, '#07080e'); backPerson(c, w * 0.96, h + 2, Hj, '#07080e');
}
