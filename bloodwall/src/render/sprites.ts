import { pal, outline } from './palette';
import { oval, poly, px, slant, taper } from './pixelInk';
import { K, enemyDefs } from '../world/config';
import { drawBossBase } from './bossSprites';

export function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return { c, g };
}

/** 给透明底精灵加 1px 深色描边（只描外轮廓，不描内部） */
export function addOutline(c: HTMLCanvasElement, color = outline): void {
  const g = c.getContext('2d')!;
  const w = c.width;
  const h = c.height;
  const src = g.getImageData(0, 0, w, h);
  const dst = new ImageData(new Uint8ClampedArray(src.data), w, h);
  const r = parseInt(color.slice(1, 3), 16);
  const gr = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src.data[i + 3] > 0) continue;
      const near =
        (x > 0 && src.data[i - 4 + 3] > 0) ||
        (x < w - 1 && src.data[i + 4 + 3] > 0) ||
        (y > 0 && src.data[i - w * 4 + 3] > 0) ||
        (y < h - 1 && src.data[i + w * 4 + 3] > 0);
      if (near) {
        dst.data[i] = r;
        dst.data[i + 1] = gr;
        dst.data[i + 2] = b;
        dst.data[i + 3] = 255;
      }
    }
  }
  g.putImageData(dst, 0, 0);
}

export interface ZombieSet {
  walk: HTMLCanvasElement[];
  climb: HTMLCanvasElement[];
  w: number;
  h: number;
}

export interface SpriteBank {
  /** 所有敌人种类按 id 索引的行走/攀爬精灵（尺寸由数据里的 sprite 决定） */
  zombies: Record<string, ZombieSet>;
  /** 尸山尸体精灵库（整具人形、多角度、三层明暗），也用于塌方翻滚的尸体 */
  corpses: CorpseBank;
  /** 尸山表层挣扎的僵尸：2 种 × 4 帧（28×32） */
  wrigglers: HTMLCanvasElement[][];
  weapons: Record<string, HTMLCanvasElement>;
  /** 武器暗态版本：绝境武器装填中显示，随进度回到亮态 */
  weaponsDim: Record<string, HTMLCanvasElement>;
}

const Z = pal.zombie;
const CLOTH = pal.structure[0];
const CLOTH2 = pal.structure[1];
const PANTS = '#343a31';
const EYE = '#d8d3a8';

/** 僵尸外观风格：底色、破衣、眼睛与标志性配件 */
interface ZombieStyle {
  skin: [string, string, string, string];
  cloth: string;
  cloth2: string;
  eye: string;
  pants: string;
  extra?: (g: CanvasRenderingContext2D, f: number, climb: boolean) => void;
}

const BASE_STYLE: ZombieStyle = {
  skin: [Z[0], Z[1], Z[2], Z[3]],
  cloth: CLOTH,
  cloth2: CLOTH2,
  eye: EYE,
  pants: PANTS,
};

/** 各种类的辨识特征：行走速度越快越偏红/瘦，体型越大越偏重甲，技能型带酸囊/尸囊 */
const ZOMBIE_STYLES: Record<string, Partial<ZombieStyle>> = {
  walker: {},
  runner: {
    skin: ['#4c5342', '#68705a', '#858b70', '#a3a88c'],
    cloth: '#414c3a',
    cloth2: '#566348',
    pants: '#2f342b',
    extra: (g, f) => {
      // 头上缠着褪色布带，布尾在脑后斜飘
      slant(g, 6.6, 4.6, 14.2, 4.2, 1.6, '#7f8a5a');
      slant(g, 14.2, 4.4, 18.0, 5.6, 1.3, '#657048');
      px(g, 17.6, 5.8 + (f % 2), 2.2, 1, '#657048');
    },
  },
  sprinter: {
    skin: ['#6b6449', '#9a9070', '#b8ae8c', '#d0c6a4'],
    cloth: '#6e3b32',
    cloth2: '#8a4a3c',
    eye: '#e0504a',
    pants: '#3a332c',
    extra: (g, f) => {
      // 赤红头带 + 外露肋骨
      slant(g, 6.4, 4.6, 14.0, 4.2, 1.7, '#b23a34');
      slant(g, 14.0, 4.4, 18.4, 6.2 + (f % 2), 1.4, '#b23a34');
      slant(g, 8.2, 23.6, 11.6, 24.4, 1.2, '#d0c6a4');
      slant(g, 8.2, 25.8, 11.0, 26.6, 1.0, '#d0c6a4');
      px(g, 8.6, 24.2, 1, 1, '#f0e4c2');
      px(g, 10.4, 24.8, 1, 1, '#f0e4c2');
    },
  },
  stout: {
    skin: ['#464b3a', '#5d644a', '#78805e', '#959b78'],
    cloth: '#4f4230',
    cloth2: '#68563c',
    pants: '#2f2a22',
    extra: (g) => {
      // 鼓起的肚子（椭圆）+ 斜皮带铜扣
      oval(g, 11.2, 26.6, 6.4, 5.0, '#4a3d2c');
      oval(g, 10.0, 24.8, 3.6, 2.2, '#665440');
      slant(g, 5.4, 30.6, 17.0, 29.6, 1.6, '#2c251c');
      px(g, 10.8, 29.4, 2, 2, '#c9a24a');
      px(g, 8.8, 32.4, 1, 1, '#2b2f28');
    },
  },
  brute: {
    skin: ['#3c4338', '#4f5847', '#69735c', '#858d72'],
    cloth: '#3a2f28',
    cloth2: '#54443a',
    pants: '#2a2420',
    extra: (g) => {
      // 斜切肩甲 + 斜向胸口旧伤
      poly(g, [[5.0, 15.2], [9.4, 15.8], [10.0, 19.2], [5.4, 18.4]], '#3a3f35');
      slant(g, 5.6, 15.6, 9.2, 16.0, 1.2, '#55604c');
      poly(g, [[13.8, 14.0], [18.0, 14.4], [18.4, 18.2], [13.8, 17.0]], '#3a3f35');
      slant(g, 14.4, 14.4, 17.6, 14.8, 1.2, '#55604c');
      slant(g, 9.6, 21.8, 11.6, 25.6, 1.4, '#7a1e27');
      slant(g, 12.2, 23.6, 13.2, 26.6, 1.1, '#7a1e27');
      px(g, 9.4, 21.4, 1, 1, '#9b8f6a');
      px(g, 9.4, 25.0, 1, 1, '#9b8f6a');
    },
  },
  climber: {
    skin: ['#4a5242', '#636d58', '#7f896c', '#9ca486'],
    cloth: '#3f4440',
    cloth2: '#565c56',
    pants: '#2f332c',
    extra: (g, f, climb) => {
      // 斜挎背带、腰侧斜挂绳圈与前爪铁钩
      slant(g, 14.4, 16.2, 8.2, 28.0, 1.5, '#5a5f4a');
      px(g, 15.4, 26.4, 3.2, 1.4, '#8a6a32');
      px(g, 15.8, 28.4, 3.0, 1.3, '#8a6a32');
      px(g, 15.4, 30.4, 2.8, 1.2, '#8a6a32');
      const armSw = climb ? 0 : [1, -1, 1, -1][((f % 4) + 4) % 4];
      const wx = climb ? 2.0 : 1.6 - armSw * 0.6;
      const wy = climb ? 9.2 : 25.4 + armSw * 1.0;
      slant(g, wx - 0.8, wy - 1.0, wx - 2.6, wy - 4.2, 1.1, '#959892');
      px(g, wx - 3.6, wy - 5.0, 2, 1, '#959892');
      px(g, wx - 4.0, wy - 4.2, 1, 2, '#959892');
    },
  },
  spitter: {
    skin: ['#48503a', '#606b4a', '#7e8a5e', '#9daa76'],
    cloth: '#3e4436',
    cloth2: '#565c44',
    eye: '#c8e05a',
    pants: '#2c3026',
    extra: (g, f) => {
      // 背上斜挂的酸囊与嘴角滴落的酸液
      oval(g, 16.6, 18.4, 3.0, 3.4, '#5b6b34');
      oval(g, 16.6, 18.2, 1.8, 1.9, '#a9c24a');
      px(g, 16.2, 17.6, 1, 1, '#d4e27a');
      oval(g, 17.2, 24.4, 2.7, 3.1, '#5b6b34');
      oval(g, 17.2, 24.2, 1.6, 1.7, '#a9c24a');
      px(g, 16.9, 23.8, 1, 1, '#d4e27a');
      px(g, 6.4, 10.8, 1, 1 + (f % 2), '#a9c24a');
    },
  },
};

function zombieStyle(id: string): ZombieStyle {
  return { ...BASE_STYLE, ...(ZOMBIE_STYLES[id] ?? {}) };
}

/**
 * 24×43 站立僵尸（朝左）：用斜向肢体（肩-肘-手、髋-膝-踝、颅顶弧线与斜下颌）
 * 搭出连续骨架；frame 0..3 行走，climb 时双臂斜上举、双腿斜蹬。
 */
function drawZombieBase(g: CanvasRenderingContext2D, frame: number, climb: boolean, st: ZombieStyle): void {
  const S = st.skin;
  const f = ((frame % 4) + 4) % 4;
  const swing = climb ? 0 : [2, 0, -2, 0][f];
  const armSw = climb ? 0 : [1, -1, 1, -1][f];

  // 后臂（在躯干之后，暗一档）
  const shB = [14.9, 16.0];
  const elB = climb ? [12.4, 13.2] : [18.2 + armSw * 0.5, 20.4 - armSw * 0.4];
  const wrB = climb ? [7.4, 9.4] : [19.1 + armSw * 0.6, 24.6 - armSw * 1.2];
  taper(g, shB[0], shB[1], elB[0], elB[1], 3.6, 3.0, S[0]);
  oval(g, elB[0], elB[1], 1.7, 1.7, S[0]);
  taper(g, elB[0], elB[1], wrB[0], wrB[1], 3.0, 2.4, S[0]);
  oval(g, wrB[0], wrB[1], 1.5, 1.5, S[0]);
  px(g, wrB[0] - 1.6, wrB[1] + (climb ? -2.4 : 1.2), 1, 2.2, S[0]);
  px(g, wrB[0] + 0.4, wrB[1] + (climb ? -2.6 : 1.4), 1, 2.2, S[0]);

  // 双腿：髋 → 膝 → 踝，行走时前后斜跨，攀爬时斜蹬
  const hipF = [10.4, 29.2];
  const hipB = [14.2, 29.2];
  const kneeF = climb ? [7.6, 34.2] : [8.0 - swing * 0.45, 34.8];
  const ankleF = climb ? [5.4, 38.6] : [6.0 - swing * 0.95, 40.3];
  const kneeB = climb ? [16.8, 34.2] : [15.7 + swing * 0.45, 35.2];
  const ankleB = climb ? [19.0, 38.6] : [16.5 + swing * 0.95, 40.3];

  taper(g, hipB[0], hipB[1], kneeB[0], kneeB[1], 4.4, 3.6, st.pants);
  oval(g, kneeB[0], kneeB[1], 1.9, 1.9, st.pants);
  taper(g, kneeB[0], kneeB[1], ankleB[0], ankleB[1], 3.6, 2.8, st.pants);
  taper(g, hipF[0], hipF[1], kneeF[0], kneeF[1], 4.6, 3.8, st.pants);
  oval(g, kneeF[0], kneeF[1], 2.0, 2.0, st.pants);
  taper(g, kneeF[0], kneeF[1], ankleF[0], ankleF[1], 3.8, 2.9, st.pants);
  // 前腿大腿高光与膝头
  slant(g, hipF[0] - 1.4, hipF[1] + 0.8, kneeF[0] - 0.8, kneeF[1] - 1.0, 1.0, S[2]);
  px(g, kneeF[0] - 0.6, kneeF[1] - 1.2, 1.4, 1, S[3]);

  // 靴子：斜向脚掌 + 深色鞋底
  const boot = (ax: number, ay: number, climbing: boolean): void => {
    if (climbing) {
      poly(g, [[ax - 2.6, ay - 1.2], [ax + 1.8, ay + 0.2], [ax + 1.4, ay + 2.8], [ax - 2.8, ay + 1.4]], S[0]);
      slant(g, ax - 2.8, ay + 1.4, ax + 1.4, ay + 2.8, 1.0, '#1c1815');
    } else {
      poly(g, [[ax - 3.2, ay + 0.8], [ax + 2.4, ay - 0.2], [ax + 2.8, 42.6], [ax - 3.0, 42.6]], S[0]);
      slant(g, ax - 3.0, 41.6, ax + 2.8, 41.6, 1.4, '#1c1815');
    }
  };
  boot(ankleB[0], ankleB[1], climb);
  boot(ankleF[0], ankleF[1], climb);

  // 颈（斜接肩）与躯干（驼背前倾、肩斜腰收）
  taper(g, 10.2, 11.2, 11.6, 15.8, 3.2, 4.4, S[0]);
  poly(g, [[8.6, 16.4], [14.6, 15.0], [16.4, 22.4], [15.2, 29.6], [9.2, 30.2], [6.6, 24.4], [6.4, 19.4]], S[1]);
  poly(g, [[11.0, 15.4], [14.8, 15.0], [16.2, 21.8], [14.6, 20.0], [12.4, 17.2]], S[2]);
  poly(g, [[14.6, 20.0], [16.2, 22.6], [15.1, 29.4], [9.4, 30.0], [9.6, 27.4], [13.4, 26.6]], S[0]);
  // 肋骨（斜向）
  slant(g, 7.4, 19.4, 10.4, 20.4, 1.2, S[3]);
  slant(g, 7.2, 21.0, 10.2, 21.8, 1.0, S[0]);

  // 破衣：斜下摆与撕口
  poly(g, [[7.0, 22.0], [15.6, 20.8], [15.6, 27.6], [14.2, 30.4], [12.6, 28.0], [11.0, 30.6], [9.4, 28.2], [7.6, 30.2]], st.cloth);
  poly(g, [[7.4, 22.2], [13.8, 21.0], [13.4, 23.0], [8.0, 24.0]], st.cloth2);
  poly(g, [[11.8, 24.5], [13.8, 24.0], [13.6, 26.5], [12.0, 26.0]], S[1]);
  px(g, 9, 26, 1, 2, st.cloth2);

  // 前臂：肩 → 肘 → 腕 两段斜肢
  const shF = [8.6, 17.2];
  const elF = climb ? [4.8, 13.6] : [4.6 - armSw * 0.5, 21.0 - armSw * 0.4];
  const wrF = climb ? [2.0, 9.2] : [1.6 - armSw * 0.6, 25.4 + armSw * 1.0];
  taper(g, shF[0], shF[1], elF[0], elF[1], 3.6, 3.0, S[0]);
  oval(g, elF[0], elF[1], 1.8, 1.8, S[1]);
  taper(g, elF[0], elF[1], wrF[0], wrF[1], 3.0, 2.4, S[1]);
  slant(g, shF[0] - 0.4, shF[1] - 0.2, elF[0] - 0.4, elF[1] - 0.4, 1.2, S[2]);
  oval(g, wrF[0], wrF[1], 1.6, 1.6, S[1]);
  // 手掌与斜向手指
  px(g, wrF[0] - 1.9, wrF[1] + (climb ? -2.6 : 0.6), 1, 2.4, S[3]);
  px(g, wrF[0] + 0.1, wrF[1] + (climb ? -3.0 : 0.8), 1, 2.6, S[1]);
  px(g, wrF[0] + 1.4, wrF[1] + (climb ? -2.2 : 0.6), 1, 1.8, S[1]);

  // 头：卵形颅顶 + 前探下颌（朝左）+ 斜眼窝与斜裂嘴
  oval(g, 10.4, 6.8, 4.3, 4.4, S[0]);
  oval(g, 10.2, 6.6, 3.9, 3.9, S[1]);
  oval(g, 11.0, 5.6, 2.6, 2.2, S[2]);
  poly(g, [[6.2, 8.2], [9.4, 9.0], [9.4, 12.2], [7.2, 11.4]], S[1]);
  slant(g, 12.8, 7.6, 13.6, 10.6, 1.2, S[0]);
  px(g, 11.6, 8.4, 1, 2, S[3]);
  slant(g, 7.2, 6.2, 9.4, 6.8, 1.4, S[0]);
  px(g, 8.0, 6.6, 1, 1, st.eye);
  slant(g, 11.0, 6.4, 13.0, 6.9, 1.2, S[0]);
  px(g, 11.6, 6.8, 1, 1, st.eye);
  slant(g, 7.2, 10.0, 10.8, 10.9, 1.0, '#2a201c');
  px(g, 8.0, 10.2, 1, 1, '#d8d3a8');
  px(g, 9.4, 10.6, 1, 1, '#d8d3a8');
  // 种类配件画在骨架之后、描边之前
  st.extra?.(g, f, climb);
}

function makeZombieSet(w: number, h: number, st: ZombieStyle): ZombieSet {
  const build = (climb: boolean): HTMLCanvasElement[] => {
    const frames: HTMLCanvasElement[] = [];
    for (let f = 0; f < 4; f++) {
      const { c, g } = makeCanvas(w, h);
      g.imageSmoothingEnabled = false;
      const tile = makeCanvas(24, 43);
      drawZombieBase(tile.g, f, climb, st);
      g.drawImage(tile.c, 0, 0, w, h);
      addOutline(c);
      frames.push(c);
    }
    return frames;
  };
  return { walk: build(false), climb: build(true), w, h };
}

function makeBossSet(id: string, w: number, h: number): ZombieSet {
  const build = (climb: boolean): HTMLCanvasElement[] => {
    const frames: HTMLCanvasElement[] = [];
    for (let f = 0; f < 4; f++) {
      const { c, g } = makeCanvas(w, h);
      g.imageSmoothingEnabled = false;
      drawBossBase(id, g, f, climb);
      addOutline(c);
      frames.push(c);
    }
    return frames;
  };
  return { walk: build(false), climb: build(true), w, h };
}

// ---------- 尸山：整具人形尸体精灵（6 种姿态 × 2 变体 × 翻转 × 10 个角度 × 三层明暗） ----------

type Rng = () => number;

/** 可复现的伪随机数（mulberry32），保证每次启动精灵一致 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 3px 粗的斜肢：用锥形条铺出阶梯斜边 */
function limb(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, len: number, color: string): void {
  taper(g, x + 1, y + 1, x + dx * len + 1, y + dy * len + 1, 3.0, 2.8, color);
}

const BODY_W = 44;
const BODY_H = 24;
const BODY_CANVAS = 52;
const BOOT = '#22271f';
const HAIR = '#2c322b';
/** 角度权重：以横躺为主，夹杂斜插与竖倚，避免一眼看上去全是平铺 */
const BODY_ANGLES = [0, 0, 22, -22, 44, -44, 44, -44, 66, -66];

export interface CorpseBank {
  /** 表层（受光） */
  lit: HTMLCanvasElement[];
  /** 次表层 */
  mid: HTMLCanvasElement[];
  /** 深处 */
  dim: HTMLCanvasElement[];
  /** 每张精灵的画布边长（正方形，尸身画在中间） */
  size: number;
}

const ri = (rng: Rng, a: number, b: number): number => a + Math.floor(rng() * (b - a + 1));

/** 9×9 圆角僵尸头：卵形颅骨 + 偏斜下颌，按朝向调整头发、眼与嘴 */
function corpseHead(g: CanvasRenderingContext2D, x: number, y: number, mode: number, rng: Rng): void {
  const cx = x + 4.5;
  const cy = y + 4.4;
  oval(g, cx, cy, 4.4, 4.3, Z[1]);
  oval(g, cx + 0.3, cy - 0.8, 3.2, 2.3, Z[2]);
  // 偏斜下颌
  poly(g, [[x + 0.4, cy + 0.6], [x + 4.4, cy + 1.1], [x + 4.2, y + 8.9], [x + 1.6, y + 7.7]], Z[1]);
  slant(g, x + 0.8, y + 7.0, x + 4.2, y + 7.8, 1.2, Z[0]);
  slant(g, x + 7.8, y + 2.0, x + 8.2, y + 6.4, 1.2, Z[0]);
  // 头发（后脑 / 头顶）
  g.fillStyle = HAIR;
  if (mode === 1) {
    slant(g, x + 0.4, y + 4.6, x + 1.2, y + 1.4, 2.0, HAIR);
    slant(g, x + 1.2, y + 1.2, x + 5.6, y + 1.0, 1.6, HAIR);
  } else if (mode === -1) {
    slant(g, x + 7.6, y + 4.6, x + 6.8, y + 1.4, 2.0, HAIR);
    slant(g, x + 6.8, y + 1.2, x + 2.4, y + 1.0, 1.6, HAIR);
  } else if (mode === 0) {
    oval(g, cx, y + 1.6, 3.2, 1.4, HAIR);
  } else {
    oval(g, cx, y + 2.0, 3.3, 1.9, HAIR);
  }
  // 颧骨与眼窝、嘴
  px(g, x + 2.2, y + 3.2, 1.6, 1, Z[3]);
  if (mode === 2) {
    px(g, x + 5.8, y + 4.8, 2, 1.2, EYE);
    slant(g, x + 4.6, y + 6.8, x + 8.0, y + 7.2, 1.3, pal.blood.dark);
  } else if (mode === 0) {
    slant(g, x + 1.4, y + 4.0, x + 4.0, y + 4.4, 1.4, Z[0]);
    slant(g, x + 4.6, y + 4.4, x + 7.2, y + 4.0, 1.4, Z[0]);
    px(g, x + 2.0, y + 4.2, 1.6, 1.2, EYE);
    px(g, x + 5.2, y + 4.2, 1.6, 1.2, EYE);
    slant(g, x + 2.4, y + 7.0, x + 6.4, y + 7.3, 1.3, pal.blood.dark);
    if (rng() < 0.5) px(g, x + 2.0, y + 5.2, 1, 2, Z[0]);
  } else if (mode === 1) {
    slant(g, x + 4.8, y + 3.6, x + 7.4, y + 3.9, 1.5, Z[0]);
    px(g, x + 5.4, y + 3.8, 1.8, 1.4, EYE);
    slant(g, x + 3.6, y + 6.4, x + 7.0, y + 6.8, 1.3, pal.blood.dark);
  } else {
    slant(g, x + 1.6, y + 3.6, x + 4.4, y + 3.9, 1.5, Z[0]);
    px(g, x + 2.0, y + 3.8, 1.8, 1.4, EYE);
    slant(g, x + 1.8, y + 6.4, x + 5.2, y + 6.8, 1.3, pal.blood.dark);
  }
}

/** 躯干：斜切角多边形 + 破烂上衣（随机撕裂露肉、血污），不再是方盒 */
function corpseTorso(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: Rng, shirt: string): void {
  const c = 2;
  poly(
    g,
    [
      [x + c, y],
      [x + w - c, y],
      [x + w, y + c],
      [x + w, y + h - c],
      [x + w - c, y + h],
      [x + c, y + h],
      [x, y + h - c],
      [x, y + c],
    ],
    Z[1],
  );
  slant(g, x + 1.6, y + 1.4, x + w - 2.4, y + 1.0, 1.8, Z[2]);
  slant(g, x + 1.8, y + h - 1.4, x + w - 2.0, y + h - 1.8, 1.8, Z[0]);
  const sw = Math.max(4, w - 5);
  poly(
    g,
    [
      [x + 2.2, y + 2.2],
      [x + 2.2 + sw, y + 1.8],
      [x + 2.4 + sw, y + h - 3.0],
      [x + 2.0, y + h - 2.6],
    ],
    shirt,
  );
  slant(g, x + 3.0, y + 2.6, x + sw, y + 2.2, 1.4, shirt === CLOTH ? CLOTH2 : CLOTH);
  // 斜向撕裂露肉
  const tx = x + 2 + ri(rng, 0, Math.max(0, sw - 5));
  const ty = y + 3 + ri(rng, 0, Math.max(0, h - 7));
  poly(g, [[tx, ty], [tx + 3.2, ty - 0.6], [tx + 3.6, ty + 2.4], [tx + 0.6, ty + 2.8]], Z[2]);
  // 斜肋骨高光与破洞
  slant(g, x + 4.2, y + 4.2, x + 4.8, y + 6.4, 1.2, Z[3]);
  slant(g, x + 6.4, y + 4.0, x + 7.0, y + 6.2, 1.2, Z[3]);
  slant(g, x + sw - 2.4, y + 5.2, x + sw - 1.6, y + 7.2, 1.2, CLOTH);
  // 血污
  if (rng() < 0.8) {
    const bx = x + 2 + ri(rng, 0, Math.max(0, sw - 3));
    const by = y + 3 + ri(rng, 0, Math.max(0, h - 7));
    slant(g, bx, by, bx + 2.6, by + 1.6, 1.6, rng() < 0.5 ? pal.blood.dark : pal.blood.mid);
  }
}

type Pose = (g: CanvasRenderingContext2D, rng: Rng) => void;

/** 仰躺摊开：四肢散开，头在右 */
const poseSupine: Pose = (g, rng) => {
  g.fillStyle = PANTS;
  g.fillRect(6, 7, 11, 4);
  g.fillRect(9, 14, 8, 4);
  g.fillRect(4, 16, 6, 3);
  g.fillStyle = BOOT;
  g.fillRect(2, 7, 4, 4);
  g.fillRect(1, 6, 3, 2);
  g.fillRect(1, 16, 4, 4);
  corpseTorso(g, 15, 7, 16, 11, rng, CLOTH);
  corpseHead(g, 31, 8, 0, rng);
  limb(g, 29, 5, 0.78, -0.5, 8, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(35, 0, 3, 3);
  limb(g, 29, 16, 0.85, 0.42, 9, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(36, 20, 3, 2);
  g.fillStyle = pal.blood.dark;
  g.fillRect(11, 19, 7, 2);
};

/** 趴伏前伸：面朝下，双臂往右前方够，一条腿屈膝 */
const poseProne: Pose = (g, rng) => {
  g.fillStyle = PANTS;
  g.fillRect(3, 7, 11, 4);
  g.fillRect(8, 14, 9, 4);
  g.fillRect(5, 15, 4, 5);
  g.fillStyle = BOOT;
  g.fillRect(0, 7, 3, 4);
  g.fillRect(3, 18, 4, 3);
  g.fillStyle = Z[1];
  g.fillRect(13, 8, 16, 10);
  g.fillStyle = CLOTH;
  g.fillRect(14, 8, 13, 8);
  g.fillStyle = CLOTH2;
  g.fillRect(15, 9, 9, 1);
  g.fillRect(15, 12, 6, 1);
  g.fillStyle = Z[0];
  g.fillRect(13, 16, 16, 2);
  g.fillStyle = Z[2];
  g.fillRect(18 + ri(rng, 0, 4), 10 + ri(rng, 0, 2), 3, 2);
  if (rng() < 0.7) {
    g.fillStyle = pal.blood.dark;
    g.fillRect(16 + ri(rng, 0, 7), 9 + ri(rng, 0, 3), 3, 2);
  }
  corpseHead(g, 28, 9, 2, rng);
  limb(g, 33, 10, 0.88, -0.4, 8, Z[1]);
  limb(g, 33, 15, 0.88, 0.3, 8, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(40, 5, 3, 3);
  g.fillRect(40, 16, 3, 3);
};

/** 侧蜷：膝盖收向胸口，头往里缩，胳膊抱在头前 */
const poseCurl: Pose = (g, rng) => {
  limb(g, 17, 8, -0.92, -0.28, 9, PANTS);
  limb(g, 9, 5, -0.25, 0.9, 7, PANTS);
  g.fillStyle = BOOT;
  g.fillRect(5, 11, 4, 4);
  g.fillStyle = PANTS;
  g.fillRect(3, 14, 13, 4);
  g.fillStyle = BOOT;
  g.fillRect(0, 14, 3, 4);
  corpseTorso(g, 14, 6, 13, 10, rng, CLOTH2);
  corpseHead(g, 25, 9, 1, rng);
  limb(g, 26, 7, 0.75, -0.5, 7, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(31, 3, 3, 3);
  limb(g, 18, 15, -0.3, 0.85, 5, Z[2]);
  g.fillStyle = Z[3];
  g.fillRect(15, 19, 3, 3);
};

/** 仰面挣扎：一只手朝天抓，两腿岔开 */
const poseReach: Pose = (g, rng) => {
  limb(g, 14, 11, -0.92, -0.2, 10, PANTS);
  limb(g, 14, 14, -0.85, 0.42, 10, PANTS);
  g.fillStyle = PANTS;
  g.fillRect(4, 8, 6, 4);
  g.fillRect(4, 15, 6, 4);
  g.fillStyle = BOOT;
  g.fillRect(0, 7, 4, 4);
  g.fillRect(0, 17, 4, 4);
  corpseTorso(g, 13, 10, 15, 9, rng, CLOTH);
  corpseHead(g, 27, 9, 0, rng);
  limb(g, 22, 10, 0.18, -1, 9, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(21, 1, 3, 2);
  g.fillRect(24, 0, 2, 3);
  limb(g, 16, 15, 0.75, 0.3, 7, Z[2]);
  g.fillStyle = Z[3];
  g.fillRect(22, 17, 3, 3);
};

/** 两具叠压：上面仰躺一具，下面趴着压一具，头各朝一边 */
const posePair: Pose = (g, rng) => {
  // 底下一具（头在左）
  g.fillStyle = PANTS;
  g.fillRect(25, 15, 11, 4);
  g.fillStyle = BOOT;
  g.fillRect(36, 15, 4, 4);
  g.fillStyle = Z[1];
  g.fillRect(12, 13, 13, 7);
  g.fillStyle = CLOTH2;
  g.fillRect(13, 13, 10, 6);
  g.fillStyle = Z[0];
  g.fillRect(12, 18, 13, 2);
  corpseHead(g, 4, 13, -1, rng);
  limb(g, 16, 19, 0.5, 0.7, 4, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(18, 21, 3, 2);
  // 上面一具（头在右）
  g.fillStyle = PANTS;
  g.fillRect(4, 6, 11, 4);
  g.fillStyle = BOOT;
  g.fillRect(0, 6, 4, 4);
  corpseTorso(g, 13, 4, 13, 8, rng, CLOTH);
  corpseHead(g, 26, 3, 0, rng);
  limb(g, 23, 4, 0.7, -0.6, 5, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(27, 0, 3, 3);
  limb(g, 12, 10, -0.6, 0.7, 5, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(7, 13, 3, 3);
};

/** 扭折倒垂：身子横在堆上，头朝右下垂着，一条胳膊垂向地面 */
const poseTwist: Pose = (g, rng) => {
  g.fillStyle = PANTS;
  g.fillRect(3, 5, 11, 4);
  g.fillRect(2, 16, 5, 4);
  g.fillStyle = BOOT;
  g.fillRect(0, 5, 4, 4);
  g.fillRect(0, 18, 4, 3);
  corpseTorso(g, 13, 6, 14, 8, rng, CLOTH2);
  corpseHead(g, 24, 13, 2, rng);
  limb(g, 16, 13, -0.15, 0.92, 8, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(14, 20, 3, 3);
  limb(g, 26, 6, 0.72, -0.6, 5, Z[1]);
  g.fillStyle = Z[3];
  g.fillRect(29, 1, 3, 3);
};

/** 生成整具尸体的精灵库：6 种姿态 × 2 个随机变体 × 左右翻转 × 10 个角度；再派生 mid / dim 两层明暗 */
function makeCorpseBank(): CorpseBank {
  const poses: Pose[] = [poseSupine, poseProne, poseCurl, poseReach, posePair, poseTwist];
  const lit: HTMLCanvasElement[] = [];
  let idx = 0;
  for (const pose of poses) {
    for (let variant = 0; variant < 2; variant++) {
      const rng = mulberry32(0x51a7 + idx * 7919);
      const { c: base, g: bg } = makeCanvas(BODY_W, BODY_H);
      bg.imageSmoothingEnabled = false;
      pose(bg, rng);
      const mirrored = (() => {
        const f = makeCanvas(BODY_W, BODY_H);
        f.g.imageSmoothingEnabled = false;
        f.g.translate(BODY_W, 0);
        f.g.scale(-1, 1);
        f.g.drawImage(base, 0, 0);
        return f.c;
      })();
      for (const b of [base, mirrored]) {
        for (const ang of BODY_ANGLES) {
          const { c, g } = makeCanvas(BODY_CANVAS, BODY_CANVAS);
          g.imageSmoothingEnabled = false;
          g.translate(BODY_CANVAS / 2, BODY_CANVAS / 2);
          g.rotate((ang * Math.PI) / 180);
          g.drawImage(b, -Math.round(BODY_W / 2), -Math.round(BODY_H / 2));
          addOutline(c);
          lit.push(c);
        }
      }
      idx++;
    }
  }
  return {
    lit,
    mid: lit.map((c) => shadeCanvas(c, 0.86)),
    dim: lit.map((c) => shadeCanvas(c, 0.7)),
    size: BODY_CANVAS,
  };
}

/** 把精灵整体压暗（保留透明度），用来区分尸山表层与深处 */
function shadeCanvas(src: HTMLCanvasElement, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] * k);
    d[i + 1] = Math.round(d[i + 1] * k);
    d[i + 2] = Math.round(d[i + 2] * k);
  }
  g.putImageData(im, 0, 0);
  return c;
}

/** 半埋在尸堆里挣动的僵尸：斜肩破衣 + 歪抬的头 + 一条斜向上刨的胳膊，f=0..3 手逐步抬高 */
function drawWriggler(g: CanvasRenderingContext2D, f: number): void {
  // 斜肩躯干（下缘没入尸堆）
  poly(g, [[7, 24], [19, 23], [21, 28], [19, 34], [6, 34], [5, 28]], Z[1]);
  poly(g, [[8, 26], [19, 25], [20, 30.4], [8, 32]], CLOTH);
  slant(g, 9, 26.6, 17.4, 25.9, 1.4, CLOTH2);
  poly(g, [[9.4, 28.6], [12.6, 28.2], [12.8, 31.2], [9.6, 31.4]], CLOTH2);
  poly(g, [[6, 31], [22, 30], [22, 34], [6, 34]], Z[0]);
  slant(g, 19.2, 26, 20.0, 32, 1.8, Z[0]);
  // 斜颈
  taper(g, 13, 21, 13.6, 25.4, 3.4, 4.6, Z[0]);
  // 头：卵形颅骨 + 前探下颌
  const hx = 10 + (f >= 2 ? 1 : 0);
  const hy = 12 - (f >= 1 ? 1 : 0);
  oval(g, hx + 4.3, hy + 4.4, 4.4, 4.4, Z[1]);
  oval(g, hx + 4.0, hy + 3.8, 3.2, 3.0, Z[2]);
  poly(g, [[hx - 0.2, hy + 5.4], [hx + 4.2, hy + 6.2], [hx + 4.0, hy + 9.2], [hx + 1.6, hy + 8.2]], Z[1]);
  slant(g, hx + 1.2, hy + 1.0, hx + 7.4, hy + 0.6, 1.8, HAIR);
  slant(g, hx + 0.6, hy + 1.8, hx + 1.4, hy + 4.2, 1.3, HAIR);
  slant(g, hx + 7.8, hy + 1.8, hx + 8.2, hy + 5.2, 1.2, Z[0]);
  slant(g, hx + 1.4, hy + 4.2, hx + 3.6, hy + 4.6, 1.4, Z[0]);
  slant(g, hx + 4.6, hy + 4.6, hx + 7.0, hy + 4.2, 1.4, Z[0]);
  px(g, hx + 2.0, hy + 4.4, 1.6, 1.3, EYE);
  px(g, hx + 5.2, hy + 4.4, 1.6, 1.3, EYE);
  slant(g, hx + 1.8, hy + 7.0, hx + 6.4, hy + 7.4, 1.4, pal.blood.dark);
  px(g, hx + 4.4, hy + 7.6, 1, 1.6, pal.blood.dark);
  // 右臂斜向上刨
  const handY = [20, 15, 10, 6][f];
  const handX = [23, 24, 24, 25][f];
  taper(g, 19.6, 27.0, handX + 0.4, handY + 0.6, 3.6, 2.8, Z[1]);
  oval(g, handX + 2.0, handY + 1.6, 1.8, 1.7, Z[3]);
  slant(g, handX + 3.0, handY - 0.8, handX + 3.8, handY + 1.6, 1.2, Z[1]);
  // 左臂撑在堆上
  taper(g, 8.4, 28.4, 5.4, 31.4, 3.2, 2.8, Z[0]);
  oval(g, 5.6, 30.8, 1.7, 1.6, Z[1]);
}

/** 第二种：从堆里斜探出半个身子，歪着头只露一只眼，一手斜向左上方扒地 */
function drawWriggler2(g: CanvasRenderingContext2D, f: number): void {
  poly(g, [[9, 25], [21, 23], [22, 30], [21, 34], [8, 34], [7, 28]], Z[1]);
  poly(g, [[10, 24], [20, 23], [21, 30], [10, 31.6]], CLOTH2);
  slant(g, 11, 24.6, 18, 23.8, 1.6, CLOTH);
  poly(g, [[8, 31], [22, 30], [22, 34], [8, 34]], Z[0]);
  // 斜颈
  taper(g, 15.4, 19, 15.8, 24, 3.4, 4.4, Z[0]);
  // 歪着的头
  const hx = 13 + (f === 3 ? 1 : 0);
  const hy = 11 - (f >= 1 ? 1 : 0);
  oval(g, hx + 4.6, hy + 4.2, 4.5, 4.5, Z[1]);
  oval(g, hx + 4.6, hy + 3.6, 3.3, 3.0, Z[2]);
  poly(g, [[hx + 0.2, hy + 5.2], [hx + 4.6, hy + 6.2], [hx + 4.4, hy + 9.2], [hx + 1.8, hy + 8.0]], Z[1]);
  slant(g, hx + 1.4, hy + 1.2, hx + 7.6, hy + 0.4, 1.9, HAIR);
  slant(g, hx + 0.4, hy + 2.2, hx + 1.2, hy + 5.2, 1.3, HAIR);
  slant(g, hx + 8.2, hy + 1.6, hx + 8.4, hy + 4.8, 1.2, HAIR);
  slant(g, hx + 1.4, hy + 4.4, hx + 3.8, hy + 4.8, 1.5, Z[0]);
  px(g, hx + 1.6, hy + 4.6, 2.0, 1.5, EYE);
  slant(g, hx + 2.0, hy + 7.0, hx + 6.2, hy + 7.4, 1.4, pal.blood.dark);
  px(g, hx + 5.4, hy + 3.2, 1.8, 1, Z[3]);
  // 往左上扒地的手
  const handY = [22, 19, 15, 11][f];
  const handX = [6, 5, 5, 4][f];
  taper(g, 10.8, 27.2, handX + 0.6, handY + 0.6, 3.4, 2.8, Z[1]);
  oval(g, handX + 1.6, handY + 1.6, 1.8, 1.7, Z[3]);
  // 另一条胳膊斜垂在身侧
  taper(g, 21.4, 26.8, 22.0, 32.4, 3.2, 2.6, Z[1]);
  oval(g, 22.0, 32.2, 1.7, 1.5, Z[3]);
}

function makeWrigglers(): HTMLCanvasElement[][] {
  return [drawWriggler, drawWriggler2].map((draw) =>
    [0, 1, 2, 3].map((f) => {
      const { c, g } = makeCanvas(28, 34);
      draw(g, f);
      addOutline(c);
      return c;
    }),
  );
}

// ---------- 武器精灵（车身橄榄绿、炮管金属灰、机械件黄铜；96×72 / 重武器 128×96） ----------

const OL = pal.weapon;
const GM = pal.gunmetal;
const BR = pal.brass;
const FL = pal.flash;
const BORE = '#0b0c0a';

function mixHex(a: string, b: string, t: number): string {
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  const m = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
const dk = (c: string, f: number): string => mixHex(c, '#0b0c0a', f);
const lt = (c: string, f: number): string => mixHex(c, '#fff4de', f);

const OL_D = dk(OL[0], 0.45);
const GM_D = dk(GM[0], 0.45);
const BR_D = dk(BR[0], 0.4);
const LtCore = mixHex('#fff4de', '#ffffff', 0.6);

/** 铆钉 / 螺栓：2×2 金属点 */
function bolt(g: CanvasRenderingContext2D, x: number, y: number, c: string = GM[3]): void {
  g.fillStyle = BORE;
  g.fillRect(x, y + 1, 2, 2);
  g.fillStyle = c;
  g.fillRect(x, y, 2, 2);
}

/** 像素圆（用于弹鼓、雷达罩、压力表） */
function pcircle(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    g.fillRect(cx - half, cy + y, half * 2 + 1, 1);
  }
}

function finishWeapon(g: CanvasRenderingContext2D): HTMLCanvasElement {
  const c = g.canvas;
  addOutline(c);
  return c;
}

/** 机枪塔：双联重机枪，带护盾、弹药箱与黄铜弹链 */
function drawMg(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 弹药箱（左侧）
  g.fillStyle = OL[0];
  g.fillRect(13, 42, 15, 20);
  g.fillStyle = OL[1];
  g.fillRect(13, 42, 15, 4);
  g.fillStyle = OL[2];
  g.fillRect(14, 42, 9, 1);
  g.fillStyle = BORE;
  g.fillRect(13, 59, 15, 2);
  bolt(g, 16, 50, BR[1]);
  bolt(g, 24, 50, BR[1]);
  // 弹链：从弹药箱顶弯进攻塔
  for (let i = 0; i < 5; i++) {
    g.fillStyle = BR[i % 2 === 0 ? 1 : 2];
    g.fillRect(20 + i * 3, 39 - i * 2, 3, 3);
    g.fillStyle = BR_D;
    g.fillRect(21 + i * 3, 41 - i * 2, 2, 1);
  }
  // 基座
  g.fillStyle = GM[1];
  g.fillRect(28, 62, 34, 8);
  g.fillStyle = GM[2];
  g.fillRect(28, 62, 34, 2);
  g.fillStyle = GM[0];
  g.fillRect(28, 68, 34, 2);
  bolt(g, 31, 65);
  bolt(g, 56, 65);
  // 回转立柱
  g.fillStyle = GM[1];
  g.fillRect(38, 50, 15, 13);
  g.fillStyle = GM[2];
  g.fillRect(38, 50, 3, 13);
  g.fillStyle = GM[0];
  g.fillRect(50, 50, 3, 13);
  g.fillStyle = BR[0];
  g.fillRect(38, 53, 15, 2);
  // 炮塔装甲盒
  g.fillStyle = OL[1];
  g.fillRect(23, 30, 39, 22);
  g.fillStyle = OL[2];
  g.fillRect(25, 27, 35, 5);
  g.fillStyle = OL[3];
  g.fillRect(27, 27, 25, 2);
  g.fillStyle = OL[0];
  g.fillRect(23, 48, 39, 4);
  g.fillStyle = OL_D;
  g.fillRect(23, 51, 39, 2);
  // 侧面检修盖与散热槽
  g.fillStyle = OL[0];
  g.fillRect(28, 35, 16, 10);
  g.fillStyle = OL[1];
  g.fillRect(29, 36, 14, 8);
  g.fillStyle = OL[0];
  for (let i = 0; i < 3; i++) g.fillRect(31, 38 + i * 2, 10, 1);
  bolt(g, 26, 33, OL_D);
  bolt(g, 46, 33, OL_D);
  // 前脸斜装甲
  g.fillStyle = OL[2];
  g.fillRect(59, 32, 5, 17);
  g.fillStyle = OL[3];
  g.fillRect(59, 32, 2, 17);
  g.fillStyle = OL[0];
  g.fillRect(59, 47, 5, 2);
  // 护盾板（右侧竖板）
  g.fillStyle = OL[1];
  g.fillRect(57, 22, 7, 12);
  g.fillRect(56, 30, 8, 24);
  g.fillStyle = OL[3];
  g.fillRect(57, 22, 2, 32);
  g.fillStyle = OL[0];
  g.fillRect(62, 24, 2, 30);
  g.fillStyle = BORE;
  g.fillRect(57, 36, 3, 3);
  // 双联炮管
  for (const by of [33, 41]) {
    g.fillStyle = GM[1];
    g.fillRect(64, by, 28, 5);
    g.fillStyle = GM[2];
    g.fillRect(64, by, 28, 1);
    g.fillStyle = GM[0];
    g.fillRect(64, by + 4, 28, 1);
    // 散热套环
    g.fillStyle = GM[0];
    for (let x = 68; x < 82; x += 4) g.fillRect(x, by, 1, 5);
    // 枪口制退器
    g.fillStyle = GM[0];
    g.fillRect(84, by - 1, 7, 7);
    g.fillStyle = GM[2];
    g.fillRect(84, by - 1, 7, 1);
    g.fillStyle = BORE;
    g.fillRect(89, by + 1, 3, 3);
    g.fillStyle = BR[1];
    g.fillRect(83, by, 1, 5);
  }
  // 瞄准镜：不用黄色闪点，静态金属高光
  g.fillStyle = GM[0];
  g.fillRect(35, 21, 10, 7);
  g.fillStyle = GM[1];
  g.fillRect(36, 22, 8, 5);
  g.fillStyle = GM[3];
  g.fillRect(40, 23, 3, 2);
  g.fillStyle = BR[0];
  g.fillRect(34, 27, 12, 2);
  // 提把
  g.fillStyle = GM[1];
  g.fillRect(47, 21, 10, 2);
  g.fillRect(47, 23, 2, 4);
  g.fillRect(55, 23, 2, 4);
  g.fillStyle = GM[2];
  g.fillRect(47, 21, 10, 1);
  return finishWeapon(g);
}

/** 霰弹枪塔：三管粗炮加弹鼓、散热护罩与弹壳架 */
function drawShotgun(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 基座
  g.fillStyle = GM[1];
  g.fillRect(28, 62, 38, 8);
  g.fillStyle = GM[2];
  g.fillRect(28, 62, 38, 2);
  g.fillStyle = GM[0];
  g.fillRect(28, 68, 38, 2);
  bolt(g, 32, 65);
  bolt(g, 60, 65);
  // 立柱
  g.fillStyle = GM[1];
  g.fillRect(40, 52, 15, 12);
  g.fillStyle = GM[2];
  g.fillRect(40, 52, 3, 12);
  g.fillStyle = GM[0];
  g.fillRect(52, 52, 3, 12);
  // 弹鼓（主体左前）
  pcircle(g, 31, 52, 12, GM[0]);
  pcircle(g, 31, 52, 11, GM[1]);
  pcircle(g, 29, 49, 7, GM[2]);
  pcircle(g, 31, 52, 4, GM[0]);
  g.fillStyle = BR[1];
  g.fillRect(28, 50, 6, 4);
  pcircle(g, 31, 52, 1, GM[3]);
  // 霰弹壳（底部右侧两根）
  for (const sx of [66, 72]) {
    g.fillStyle = BR[1];
    g.fillRect(sx, 58, 4, 8);
    g.fillStyle = BR[2];
    g.fillRect(sx, 58, 4, 2);
    g.fillStyle = BR[0];
    g.fillRect(sx, 65, 4, 2);
  }
  // 炮身
  g.fillStyle = OL[1];
  g.fillRect(22, 32, 44, 25);
  g.fillStyle = OL[2];
  g.fillRect(24, 29, 40, 5);
  g.fillStyle = OL[3];
  g.fillRect(26, 29, 28, 2);
  g.fillStyle = OL[0];
  g.fillRect(22, 53, 44, 4);
  g.fillStyle = OL_D;
  g.fillRect(22, 56, 44, 2);
  // 侧装甲与铆钉
  g.fillStyle = OL[0];
  g.fillRect(26, 36, 18, 12);
  g.fillStyle = OL[1];
  g.fillRect(27, 37, 16, 10);
  g.fillStyle = BR[1];
  g.fillRect(30, 41, 10, 2);
  bolt(g, 27, 34, OL_D);
  bolt(g, 44, 34, OL_D);
  // 防盾板
  g.fillStyle = OL[1];
  g.fillRect(58, 24, 6, 34);
  g.fillStyle = OL[3];
  g.fillRect(58, 24, 2, 34);
  g.fillStyle = OL[0];
  g.fillRect(63, 26, 1, 32);
  // 三根粗炮管
  for (const by of [35, 43, 51]) {
    g.fillStyle = GM[2];
    g.fillRect(64, by, 26, 6);
    g.fillStyle = GM[3];
    g.fillRect(64, by, 26, 1);
    g.fillStyle = GM[0];
    g.fillRect(64, by + 5, 26, 1);
    // 枪口
    g.fillStyle = GM[1];
    g.fillRect(86, by - 1, 5, 8);
    g.fillStyle = BR[1];
    g.fillRect(85, by, 1, 6);
    g.fillStyle = BORE;
    g.fillRect(88, by + 1, 3, 4);
  }
  // 多孔散热护罩
  g.fillStyle = GM[1];
  g.fillRect(66, 33, 12, 27);
  g.fillStyle = GM[2];
  g.fillRect(66, 33, 12, 2);
  g.fillStyle = GM[0];
  g.fillRect(66, 58, 12, 2);
  g.fillStyle = BORE;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      g.fillRect(68 + c * 5, 37 + r * 5, 3, 3);
    }
  }
  // 顶部装填机构
  g.fillStyle = GM[1];
  g.fillRect(38, 21, 14, 8);
  g.fillStyle = GM[2];
  g.fillRect(38, 21, 14, 2);
  g.fillStyle = BR[1];
  g.fillRect(40, 25, 10, 2);
  return finishWeapon(g);
}

/** 迫击炮塔：大仰角炮管、两脚架、底座与炮弹箱 */
function drawMortar(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 座钣
  g.fillStyle = OL[0];
  g.fillRect(20, 64, 56, 7);
  g.fillStyle = OL[1];
  g.fillRect(20, 64, 56, 2);
  g.fillStyle = OL_D;
  g.fillRect(20, 69, 56, 2);
  bolt(g, 24, 66, GM[2]);
  bolt(g, 70, 66, GM[2]);
  // 炮弹箱（右侧）
  g.fillStyle = OL[1];
  g.fillRect(60, 54, 22, 12);
  g.fillStyle = OL[2];
  g.fillRect(60, 54, 22, 3);
  g.fillStyle = BORE;
  g.fillRect(60, 64, 22, 2);
  g.fillStyle = BR[1];
  g.fillRect(69, 59, 4, 4);
  // 备用炮弹（左侧，三枚）
  for (const sx of [22, 28, 34]) {
    g.fillStyle = BR[1];
    g.fillRect(sx, 50, 4, 12);
    g.fillStyle = BR[2];
    g.fillRect(sx, 50, 2, 3);
    g.fillRect(sx, 50, 4, 1);
    g.fillStyle = BR[0];
    g.fillRect(sx, 60, 4, 2);
  }
  // 两脚架
  const leg = (x0: number, y0: number, x1: number, y1: number): void => {
    let steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      g.fillStyle = GM[1];
      g.fillRect(x, y, 3, 3);
      g.fillStyle = GM[2];
      g.fillRect(x, y, 1, 1);
    }
  };
  leg(46, 40, 30, 64);
  leg(52, 40, 62, 64);
  g.fillStyle = GM[0];
  g.fillRect(28, 63, 8, 3);
  g.fillRect(58, 63, 8, 3);
  // 炮管（自左下向右上倾斜 50° 左右）
  const s0x = 44;
  const s0y = 60;
  const s1x = 74;
  const s1y = 12;
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = s0x + (s1x - s0x) * t;
    const cy = s0y + (s1y - s0y) * t;
    g.fillStyle = GM[1];
    g.fillRect(Math.round(cx - 8), Math.round(cy - 5), 17, 11);
    g.fillStyle = GM[2];
    g.fillRect(Math.round(cx - 7), Math.round(cy - 5), 15, 2);
    g.fillStyle = GM[3];
    g.fillRect(Math.round(cx - 5), Math.round(cy - 5), 10, 1);
    g.fillStyle = GM[0];
    g.fillRect(Math.round(cx - 7), Math.round(cy + 4), 15, 2);
  }
  // 炮口加强箍
  g.fillStyle = BR[1];
  g.fillRect(66, 11, 17, 9);
  g.fillStyle = BR[2];
  g.fillRect(66, 11, 17, 2);
  g.fillStyle = BR[0];
  g.fillRect(68, 12, 13, 6);
  g.fillStyle = BORE;
  g.fillRect(72, 12, 9, 5);
  // 炮尾闭锁
  g.fillStyle = BR[1];
  g.fillRect(35, 55, 18, 9);
  g.fillStyle = BR[2];
  g.fillRect(35, 55, 18, 2);
  g.fillStyle = GM[0];
  g.fillRect(38, 60, 12, 3);
  // 摇架
  g.fillStyle = OL[1];
  g.fillRect(40, 42, 16, 9);
  g.fillStyle = OL[2];
  g.fillRect(40, 42, 16, 2);
  g.fillStyle = OL[0];
  g.fillRect(40, 49, 16, 2);
  // 高低机手轮
  pcircle(g, 58, 53, 5, BR[0]);
  pcircle(g, 58, 53, 4, BR[1]);
  pcircle(g, 58, 53, 1, GM[0]);
  g.fillStyle = BR[2];
  g.fillRect(57, 50, 2, 1);
  // 瞄准镜
  g.fillStyle = GM[0];
  g.fillRect(40, 35, 5, 8);
  g.fillStyle = GM[3];
  g.fillRect(42, 36, 2, 2);
  return finishWeapon(g);
}

/** 激光塔：电容组、散热鳍片、聚焦环与发亮镜片 */
function drawLaser(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 基座
  g.fillStyle = GM[1];
  g.fillRect(28, 63, 36, 7);
  g.fillStyle = GM[2];
  g.fillRect(28, 63, 36, 2);
  g.fillStyle = GM[0];
  g.fillRect(28, 68, 36, 2);
  bolt(g, 32, 66);
  bolt(g, 58, 66);
  // 立柱
  g.fillStyle = GM[1];
  g.fillRect(40, 51, 14, 13);
  g.fillStyle = GM[2];
  g.fillRect(40, 51, 3, 13);
  g.fillStyle = GM[0];
  g.fillRect(51, 51, 3, 13);
  // 尾部散热鳍片
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i % 2 === 0 ? GM[1] : GM[0];
    g.fillRect(12 + i * 3, 33 + i, 3, 20 - i * 2);
    g.fillStyle = GM[2];
    g.fillRect(12 + i * 3, 33 + i, 1, 18 - i * 2);
  }
  // 主体
  g.fillStyle = OL[1];
  g.fillRect(22, 30, 38, 24);
  g.fillStyle = OL[2];
  g.fillRect(24, 27, 34, 5);
  g.fillStyle = OL[3];
  g.fillRect(26, 27, 24, 2);
  g.fillStyle = OL[0];
  g.fillRect(22, 50, 38, 4);
  g.fillStyle = OL_D;
  g.fillRect(22, 53, 38, 2);
  // 警示条与电容铭牌
  g.fillStyle = BR[1];
  for (let i = 0; i < 5; i++) g.fillRect(27 + i * 6, 45, 3, 3);
  g.fillStyle = OL[0];
  g.fillRect(28, 34, 16, 8);
  g.fillStyle = OL[1];
  g.fillRect(29, 35, 14, 6);
  g.fillStyle = GM[3];
  g.fillRect(31, 37, 2, 2);
  g.fillStyle = BR[1];
  g.fillRect(35, 37, 6, 2);
  // 顶部冷却罐
  g.fillStyle = GM[1];
  g.fillRect(24, 17, 11, 11);
  g.fillStyle = GM[2];
  g.fillRect(25, 18, 3, 9);
  g.fillStyle = GM[0];
  g.fillRect(32, 19, 3, 9);
  g.fillStyle = BR[0];
  g.fillRect(24, 22, 11, 2);
  g.fillStyle = BR[2];
  g.fillRect(26, 15, 7, 2);
  // 传感器小天线（金属高光，不用黄色闪点）
  g.fillStyle = GM[1];
  g.fillRect(49, 15, 2, 13);
  g.fillStyle = GM[3];
  g.fillRect(48, 13, 4, 3);
  // 发射管外壳
  g.fillStyle = GM[1];
  g.fillRect(58, 35, 24, 15);
  g.fillStyle = GM[2];
  g.fillRect(58, 35, 24, 2);
  g.fillStyle = GM[0];
  g.fillRect(58, 47, 24, 3);
  // 聚焦铜环
  for (const rx of [63, 72, 80]) {
    g.fillStyle = BR[1];
    g.fillRect(rx, 32, 4, 21);
    g.fillStyle = BR[2];
    g.fillRect(rx, 32, 4, 2);
    g.fillStyle = BR[0];
    g.fillRect(rx + 3, 34, 1, 17);
  }
  // 管身冷却槽
  g.fillStyle = GM_D;
  for (let x = 68; x < 79; x += 3) g.fillRect(x, 40, 1, 5);
  // 发射口与镜片
  g.fillStyle = GM[2];
  g.fillRect(84, 31, 11, 23);
  g.fillStyle = GM[3];
  g.fillRect(84, 31, 11, 2);
  g.fillStyle = GM[0];
  g.fillRect(84, 52, 11, 2);
  g.fillStyle = BR[0];
  g.fillRect(85, 34, 9, 17);
  g.fillStyle = FL;
  g.fillRect(88, 36, 6, 13);
  g.fillStyle = LtCore;
  g.fillRect(89, 38, 4, 9);
  g.fillStyle = GM[2];
  g.fillRect(90, 34, 1, 17);
  g.fillRect(90, 48, 1, 2);
  return finishWeapon(g);
}

/** 导弹发射架：六联装发射箱、雷达、液压臂与警示条 */
function drawMissile(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 底座
  g.fillStyle = GM[1];
  g.fillRect(28, 86, 62, 8);
  g.fillStyle = GM[2];
  g.fillRect(28, 86, 62, 2);
  g.fillStyle = GM[0];
  g.fillRect(28, 92, 62, 2);
  bolt(g, 33, 89);
  bolt(g, 82, 89);
  // 回转支架
  g.fillStyle = GM[1];
  g.fillRect(44, 72, 26, 15);
  g.fillStyle = GM[2];
  g.fillRect(44, 72, 4, 15);
  g.fillStyle = GM[0];
  g.fillRect(65, 72, 5, 15);
  g.fillStyle = BR[1];
  g.fillRect(44, 78, 26, 3);
  // 液压俯仰臂
  let steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(36 + (48 - 36) * t);
    const y = Math.round(86 + (64 - 86) * t);
    g.fillStyle = GM[2];
    g.fillRect(x, y, 5, 4);
    g.fillStyle = GM[3];
    g.fillRect(x, y, 5, 1);
    g.fillStyle = GM[0];
    g.fillRect(x, y + 3, 5, 1);
  }
  pcircle(g, 48, 64, 4, BR[0]);
  pcircle(g, 48, 64, 2, BR[2]);
  // 尾部导流板
  g.fillStyle = OL[0];
  g.fillRect(20, 26, 8, 50);
  g.fillStyle = OL[1];
  g.fillRect(20, 26, 3, 50);
  g.fillStyle = BORE;
  for (let y = 32; y < 72; y += 6) g.fillRect(23, y, 4, 2);
  // 发射箱主体
  g.fillStyle = OL[1];
  g.fillRect(26, 21, 78, 57);
  g.fillStyle = OL[2];
  g.fillRect(26, 18, 78, 6);
  g.fillStyle = OL[3];
  g.fillRect(30, 18, 52, 2);
  g.fillStyle = OL[0];
  g.fillRect(26, 73, 78, 5);
  g.fillStyle = OL_D;
  g.fillRect(26, 76, 78, 2);
  // 前脸侧板
  g.fillStyle = OL[0];
  g.fillRect(102, 24, 5, 50);
  g.fillStyle = OL[1];
  g.fillRect(103, 26, 2, 46);
  // 警示条
  for (let i = 0; i < 11; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : OL_D;
    g.fillRect(30 + i * 6, 68, 4, 4);
  }
  // 六联装发射管
  const tubes: [number, number][] = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) tubes.push([42 + c * 21, 31 + r * 18]);
  for (const [tx, ty] of tubes) {
    // 发射管黄铜口
    g.fillStyle = BR[1];
    g.fillRect(tx, ty, 17, 15);
    g.fillStyle = BR[2];
    g.fillRect(tx, ty, 17, 2);
    g.fillRect(tx, ty, 2, 15);
    g.fillStyle = BR_D;
    g.fillRect(tx, ty + 13, 17, 2);
    g.fillRect(tx + 15, ty, 2, 15);
    // 管内暗腔
    g.fillStyle = GM_D;
    g.fillRect(tx + 2, ty + 2, 13, 11);
    // 弹头
    g.fillStyle = GM[2];
    g.fillRect(tx + 6, ty + 4, 5, 7);
    g.fillStyle = GM[3];
    g.fillRect(tx + 7, ty + 4, 2, 4);
    g.fillStyle = GM[3];
    g.fillRect(tx + 8, ty + 3, 1, 2);
  }
  // 加强筋
  g.fillStyle = OL[0];
  g.fillRect(40, 26, 1, 40);
  g.fillRect(60, 26, 1, 40);
  g.fillRect(82, 26, 1, 40);
  bolt(g, 31, 24, OL_D);
  bolt(g, 96, 24, OL_D);
  bolt(g, 31, 60, OL_D);
  // 顶部制导雷达
  g.fillStyle = GM[0];
  g.fillRect(56, 11, 18, 7);
  g.fillStyle = GM[1];
  g.fillRect(58, 8, 14, 5);
  pcircle(g, 65, 10, 7, GM[1]);
  pcircle(g, 64, 9, 5, GM[2]);
  pcircle(g, 63, 8, 2, GM[3]);
  g.fillStyle = BR[0];
  g.fillRect(61, 13, 8, 2);
  g.fillStyle = GM[3];
  g.fillRect(66, 6, 3, 3);
  // 天线
  g.fillStyle = GM[1];
  g.fillRect(92, 8, 2, 11);
  g.fillStyle = GM[3];
  g.fillRect(91, 6, 4, 3);
  return finishWeapon(g);
}

/** 近防炮：六管转管炮、弹鼓、雷达球与供弹槽 */
function drawCiws(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 基座
  g.fillStyle = GM[1];
  g.fillRect(26, 63, 36, 7);
  g.fillStyle = GM[2];
  g.fillRect(26, 63, 36, 2);
  g.fillStyle = GM[0];
  g.fillRect(26, 68, 36, 2);
  bolt(g, 30, 66);
  bolt(g, 58, 66);
  // 弹鼓（左侧大圆筒）
  g.fillStyle = GM[1];
  g.fillRect(12, 42, 22, 22);
  g.fillRect(14, 40, 18, 26);
  g.fillStyle = GM[2];
  g.fillRect(14, 40, 18, 3);
  g.fillRect(12, 44, 3, 18);
  g.fillStyle = GM[0];
  g.fillRect(30, 43, 4, 20);
  g.fillRect(14, 62, 18, 3);
  g.fillStyle = BR[1];
  g.fillRect(13, 48, 20, 3);
  g.fillRect(13, 56, 20, 3);
  g.fillStyle = BR_D;
  g.fillRect(13, 50, 20, 1);
  g.fillRect(13, 58, 20, 1);
  // 供弹槽（弹鼓 -> 炮身）
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : BR[2];
    g.fillRect(34 + i * 3, 44 - i * 2, 4, 4);
  }
  // 立柱
  g.fillStyle = GM[1];
  g.fillRect(38, 50, 14, 14);
  g.fillStyle = GM[2];
  g.fillRect(38, 50, 3, 14);
  g.fillStyle = GM[0];
  g.fillRect(49, 50, 3, 14);
  // 炮塔
  g.fillStyle = OL[1];
  g.fillRect(30, 27, 36, 24);
  g.fillStyle = OL[2];
  g.fillRect(34, 22, 26, 6);
  g.fillStyle = OL[3];
  g.fillRect(36, 22, 18, 2);
  g.fillStyle = OL[0];
  g.fillRect(30, 47, 36, 4);
  g.fillStyle = OL_D;
  g.fillRect(30, 50, 36, 1);
  // 侧面散热孔
  g.fillStyle = OL[0];
  for (let i = 0; i < 4; i++) g.fillRect(36, 32 + i * 4, 14, 2);
  g.fillStyle = GM[3];
  g.fillRect(54, 31, 3, 3);
  bolt(g, 33, 28, OL_D);
  // 雷达球
  pcircle(g, 28, 21, 9, GM[0]);
  pcircle(g, 28, 21, 8, GM[2]);
  pcircle(g, 26, 18, 5, GM[3]);
  pcircle(g, 30, 24, 4, GM[1]);
  g.fillStyle = GM[0];
  g.fillRect(24, 29, 9, 4);
  g.fillStyle = GM[3];
  g.fillRect(25, 15, 3, 3);
  // 转管炮架
  g.fillStyle = GM[1];
  g.fillRect(62, 31, 10, 20);
  g.fillStyle = GM[2];
  g.fillRect(62, 31, 10, 2);
  g.fillStyle = GM[0];
  g.fillRect(62, 49, 10, 2);
  g.fillStyle = BR[1];
  g.fillRect(64, 34, 2, 14);
  // 炮管束
  const ys = [35, 38, 41, 44, 47];
  for (let i = 0; i < ys.length; i++) {
    g.fillStyle = [GM[2], GM[3], GM[2], GM[1], GM[0]][i];
    g.fillRect(72, ys[i], 22, 2);
  }
  g.fillStyle = GM[0];
  g.fillRect(72, 34, 22, 1);
  g.fillRect(72, 49, 22, 1);
  // 炮箍与口部
  g.fillStyle = GM[0];
  g.fillRect(78, 33, 3, 15);
  g.fillStyle = GM[2];
  g.fillRect(78, 33, 1, 15);
  g.fillStyle = BR[1];
  g.fillRect(86, 33, 3, 15);
  g.fillStyle = BR[2];
  g.fillRect(86, 33, 3, 2);
  g.fillStyle = GM[1];
  g.fillRect(91, 33, 4, 15);
  g.fillStyle = BORE;
  g.fillRect(93, 35, 2, 2);
  g.fillRect(93, 39, 2, 2);
  g.fillRect(93, 43, 2, 2);
  g.fillRect(93, 47, 2, 2);
  return finishWeapon(g);
}

/** 喷火塔：双燃料罐、泵体、输油管与喇叭口喷嘴 */
function drawFlamer(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 基座
  g.fillStyle = GM[1];
  g.fillRect(28, 63, 38, 7);
  g.fillStyle = GM[2];
  g.fillRect(28, 63, 38, 2);
  g.fillStyle = GM[0];
  g.fillRect(28, 68, 38, 2);
  bolt(g, 32, 66);
  bolt(g, 59, 66);
  // 主燃料罐（左侧）
  g.fillStyle = OL[1];
  g.fillRect(15, 28, 20, 33);
  g.fillRect(17, 25, 16, 3);
  g.fillRect(17, 61, 16, 3);
  g.fillStyle = OL[2];
  g.fillRect(17, 28, 4, 33);
  g.fillRect(19, 25, 12, 2);
  g.fillStyle = OL[0];
  g.fillRect(30, 29, 5, 31);
  g.fillStyle = OL_D;
  g.fillRect(17, 64, 16, 2);
  g.fillStyle = BR[1];
  g.fillRect(15, 35, 20, 3);
  g.fillRect(15, 53, 20, 3);
  g.fillStyle = BR[2];
  g.fillRect(16, 35, 12, 1);
  g.fillRect(16, 53, 12, 1);
  // 罐顶阀与压力表
  g.fillStyle = GM[1];
  g.fillRect(22, 20, 6, 5);
  g.fillStyle = BR[1];
  g.fillRect(24, 17, 2, 4);
  pcircle(g, 25, 45, 4, GM[0]);
  pcircle(g, 25, 45, 3, BR[2]);
  g.fillStyle = BORE;
  g.fillRect(25, 44, 1, 2);
  // 副罐（后侧小罐）
  g.fillStyle = GM[1];
  g.fillRect(35, 36, 10, 26);
  g.fillStyle = GM[2];
  g.fillRect(36, 37, 3, 24);
  g.fillStyle = GM[0];
  g.fillRect(42, 38, 3, 22);
  g.fillStyle = BR[1];
  g.fillRect(35, 42, 10, 2);
  g.fillRect(35, 54, 10, 2);
  // 立柱
  g.fillStyle = GM[1];
  g.fillRect(40, 52, 14, 13);
  g.fillStyle = GM[2];
  g.fillRect(40, 52, 3, 13);
  // 泵体
  g.fillStyle = OL[1];
  g.fillRect(40, 34, 25, 21);
  g.fillStyle = OL[2];
  g.fillRect(42, 31, 21, 5);
  g.fillStyle = OL[3];
  g.fillRect(44, 31, 15, 2);
  g.fillStyle = OL[0];
  g.fillRect(40, 51, 25, 4);
  g.fillStyle = OL_D;
  g.fillRect(40, 53, 25, 2);
  // 警示斜条
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : OL_D;
    g.fillRect(43 + i * 5, 45, 4, 4);
  }
  pcircle(g, 52, 39, 5, GM[0]);
  pcircle(g, 52, 39, 4, GM[2]);
  pcircle(g, 52, 39, 1, BR[1]);
  // 输油管（弯向喷嘴）
  const hose: [number, number][] = [
    [30, 61], [36, 63], [44, 63], [52, 61], [58, 56], [62, 52], [66, 49],
  ];
  for (const [hx, hy] of hose) {
    g.fillStyle = GM[0];
    g.fillRect(hx, hy, 5, 4);
    g.fillStyle = GM[2];
    g.fillRect(hx, hy, 5, 1);
  }
  // 喷嘴外壳
  g.fillStyle = GM[1];
  g.fillRect(64, 38, 22, 11);
  g.fillStyle = GM[2];
  g.fillRect(64, 38, 22, 2);
  g.fillStyle = GM[0];
  g.fillRect(64, 47, 22, 2);
  g.fillStyle = BR[1];
  g.fillRect(69, 36, 3, 15);
  g.fillRect(79, 36, 3, 15);
  g.fillStyle = BR[2];
  g.fillRect(69, 36, 3, 2);
  g.fillRect(79, 36, 3, 2);
  // 喇叭口
  g.fillStyle = GM[2];
  g.fillRect(86, 35, 3, 17);
  g.fillRect(89, 34, 2, 19);
  g.fillStyle = GM[3];
  g.fillRect(86, 35, 5, 2);
  g.fillStyle = GM[0];
  g.fillRect(86, 50, 5, 2);
  g.fillStyle = BORE;
  g.fillRect(88, 38, 3, 9);
  // 点火器
  g.fillStyle = GM[0];
  g.fillRect(84, 52, 5, 3);
  g.fillStyle = BR[2];
  g.fillRect(88, 53, 3, 2);
  return finishWeapon(g);
}

/** 金属风暴：后部弹箱与供弹链、加粗机匣、六孔转膛炮口 */
function drawMetalstorm(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 底座
  g.fillStyle = GM[1];
  g.fillRect(26, 86, 64, 8);
  g.fillStyle = GM[2];
  g.fillRect(26, 86, 64, 2);
  g.fillStyle = GM[0];
  g.fillRect(26, 92, 64, 2);
  bolt(g, 31, 89);
  bolt(g, 84, 89);
  // 回转立柱
  g.fillStyle = GM[1];
  g.fillRect(44, 72, 30, 15);
  g.fillStyle = GM[2];
  g.fillRect(44, 72, 4, 15);
  g.fillStyle = GM[0];
  g.fillRect(69, 72, 5, 15);
  g.fillStyle = BR[1];
  g.fillRect(44, 78, 30, 3);
  // 后部弹箱
  g.fillStyle = OL[1];
  g.fillRect(10, 44, 28, 34);
  g.fillStyle = OL[2];
  g.fillRect(12, 41, 24, 5);
  g.fillStyle = OL[3];
  g.fillRect(14, 41, 16, 2);
  g.fillStyle = OL[0];
  g.fillRect(10, 74, 28, 5);
  g.fillStyle = OL_D;
  g.fillRect(10, 77, 28, 2);
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : OL_D;
    g.fillRect(21 + i * 5, 66, 3, 4);
  }
  bolt(g, 21, 47, BR[1]);
  bolt(g, 32, 47, BR[1]);
  // 供弹链：从弹箱顶爬进机匣
  const belt: [number, number][] = [
    [32, 36], [38, 33], [44, 31], [50, 31], [56, 32],
  ];
  for (const [bx, by] of belt) {
    g.fillStyle = GM[1];
    g.fillRect(bx, by, 6, 5);
    g.fillStyle = BR[1];
    g.fillRect(bx + 1, by + 1, 4, 2);
    g.fillStyle = BR[2];
    g.fillRect(bx + 1, by + 1, 2, 1);
  }
  // 机匣主体
  g.fillStyle = OL[1];
  g.fillRect(34, 34, 54, 34);
  g.fillStyle = OL[2];
  g.fillRect(34, 30, 54, 5);
  g.fillStyle = OL[3];
  g.fillRect(38, 30, 34, 2);
  g.fillStyle = OL[0];
  g.fillRect(34, 65, 54, 4);
  g.fillStyle = OL_D;
  g.fillRect(34, 67, 54, 2);
  // 散热槽
  for (let i = 0; i < 5; i++) {
    g.fillStyle = GM[0];
    g.fillRect(42 + i * 8, 44, 5, 11);
    g.fillStyle = GM_D;
    g.fillRect(42 + i * 8, 44, 5, 1);
  }
  // 机匣警示条
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : OL_D;
    g.fillRect(38 + i * 6, 59, 4, 3);
  }
  // 前部炮管座
  g.fillStyle = GM[1];
  g.fillRect(86, 28, 22, 38);
  g.fillStyle = GM[2];
  g.fillRect(86, 28, 22, 3);
  g.fillStyle = GM[0];
  g.fillRect(86, 63, 22, 3);
  g.fillStyle = BR[1];
  g.fillRect(88, 40, 18, 3);
  g.fillRect(88, 52, 18, 3);
  // 炮口面板与六孔
  g.fillStyle = GM[2];
  g.fillRect(105, 29, 8, 36);
  g.fillStyle = GM[3];
  g.fillRect(105, 29, 8, 2);
  g.fillStyle = GM[0];
  g.fillRect(112, 30, 2, 34);
  for (let i = 0; i < 6; i++) {
    const by = 31 + i * 5.5;
    const y = Math.round(by);
    g.fillStyle = BR[1];
    g.fillRect(106, y, 6, 4);
    g.fillStyle = BORE;
    g.fillRect(107, y + 1, 5, 2);
    g.fillStyle = BR[2];
    g.fillRect(106, y, 3, 1);
  }
  // 顶部瞄准器
  g.fillStyle = GM[0];
  g.fillRect(28, 16, 15, 10);
  g.fillStyle = GM[1];
  g.fillRect(30, 13, 11, 4);
  g.fillStyle = GM[2];
  g.fillRect(31, 13, 6, 1);
  g.fillStyle = GM[3];
  g.fillRect(39, 19, 3, 3);
  // 天线
  g.fillStyle = GM[1];
  g.fillRect(94, 16, 2, 12);
  g.fillStyle = GM[3];
  g.fillRect(93, 13, 4, 3);
  return finishWeapon(g);
}

/** 激光炮：尾部双电容、散热鳍片、粗长聚焦炮管与发亮镜片 */
function drawLasercannon(g: CanvasRenderingContext2D): HTMLCanvasElement {
  // 底座
  g.fillStyle = GM[1];
  g.fillRect(26, 86, 64, 8);
  g.fillStyle = GM[2];
  g.fillRect(26, 86, 64, 2);
  g.fillStyle = GM[0];
  g.fillRect(26, 92, 64, 2);
  bolt(g, 31, 89);
  bolt(g, 84, 89);
  // 回转立柱
  g.fillStyle = GM[1];
  g.fillRect(40, 70, 34, 17);
  g.fillStyle = GM[2];
  g.fillRect(40, 70, 4, 17);
  g.fillStyle = GM[0];
  g.fillRect(69, 70, 5, 17);
  g.fillStyle = BR[1];
  g.fillRect(40, 77, 34, 3);
  // 尾部电容组（上下两个圆筒）
  for (const cy of [38, 58]) {
    g.fillStyle = OL[1];
    g.fillRect(8, cy - 8, 21, 16);
    g.fillStyle = OL[2];
    g.fillRect(9, cy - 8, 17, 3);
    g.fillStyle = OL[0];
    g.fillRect(8, cy + 5, 21, 3);
    g.fillStyle = BR[1];
    g.fillRect(8, cy - 2, 21, 3);
    g.fillStyle = BR[2];
    g.fillRect(9, cy - 2, 13, 1);
    g.fillStyle = GM[3];
    g.fillRect(25, cy - 1, 2, 2);
  }
  // 机匣主体
  g.fillStyle = OL[1];
  g.fillRect(28, 34, 56, 30);
  g.fillStyle = OL[2];
  g.fillRect(28, 30, 56, 5);
  g.fillStyle = OL[3];
  g.fillRect(32, 30, 36, 2);
  g.fillStyle = OL[0];
  g.fillRect(28, 60, 56, 5);
  g.fillStyle = OL_D;
  g.fillRect(28, 63, 56, 2);
  // 机匣警示条（让开左侧装填条位置）
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i % 2 === 0 ? BR[1] : OL_D;
    g.fillRect(39 + i * 5, 53, 3, 3);
  }
  // 铭牌
  g.fillStyle = GM[0];
  g.fillRect(40, 39, 16, 9);
  g.fillStyle = GM[1];
  g.fillRect(41, 40, 14, 7);
  g.fillStyle = GM[3];
  g.fillRect(43, 42, 2, 2);
  g.fillStyle = BR[1];
  g.fillRect(47, 43, 6, 2);
  // 顶部散热鳍片
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 === 0 ? GM[1] : GM[0];
    g.fillRect(58 + i * 5, 22, 3, 9);
    g.fillStyle = GM[2];
    g.fillRect(58 + i * 5, 22, 1, 8);
  }
  // 粗长炮管
  g.fillStyle = GM[1];
  g.fillRect(82, 36, 28, 22);
  g.fillStyle = GM[2];
  g.fillRect(82, 36, 28, 3);
  g.fillStyle = GM[3];
  g.fillRect(84, 36, 20, 1);
  g.fillStyle = GM[0];
  g.fillRect(82, 55, 28, 3);
  // 炮箍
  for (const rx of [88, 96, 102]) {
    g.fillStyle = BR[1];
    g.fillRect(rx, 33, 4, 28);
    g.fillStyle = BR[2];
    g.fillRect(rx, 33, 4, 2);
    g.fillStyle = BR[0];
    g.fillRect(rx + 3, 35, 1, 24);
  }
  // 炮口聚焦镜
  g.fillStyle = GM[2];
  g.fillRect(108, 32, 7, 30);
  g.fillStyle = GM[3];
  g.fillRect(108, 32, 7, 2);
  g.fillStyle = GM[0];
  g.fillRect(108, 60, 7, 2);
  g.fillStyle = BR[0];
  g.fillRect(110, 35, 5, 24);
  g.fillStyle = FL;
  g.fillRect(111, 37, 4, 20);
  g.fillStyle = LtCore;
  g.fillRect(112, 40, 2, 14);
  // 炮管上方瞄准传感器
  g.fillStyle = GM[0];
  g.fillRect(94, 16, 14, 10);
  g.fillStyle = GM[1];
  g.fillRect(96, 13, 10, 4);
  g.fillStyle = GM[2];
  g.fillRect(97, 13, 6, 1);
  g.fillStyle = GM[3];
  g.fillRect(104, 19, 3, 3);
  // 天线
  g.fillStyle = GM[1];
  g.fillRect(89, 13, 2, 12);
  g.fillStyle = GM[3];
  g.fillRect(88, 10, 4, 3);
  return finishWeapon(g);
}

export function createSprites(): SpriteBank {
  const drawMap: Record<string, { w: number; h: number; draw: (g: CanvasRenderingContext2D) => HTMLCanvasElement }> = {
    mg: { w: 96, h: 72, draw: drawMg },
    shotgun: { w: 96, h: 72, draw: drawShotgun },
    mortar: { w: 96, h: 72, draw: drawMortar },
    laser: { w: 96, h: 72, draw: drawLaser },
    ciws: { w: 96, h: 72, draw: drawCiws },
    flamer: { w: 96, h: 72, draw: drawFlamer },
    missile: { w: 128, h: 96, draw: drawMissile },
    metalstorm: { w: 128, h: 96, draw: drawMetalstorm },
    lasercannon: { w: 128, h: 96, draw: drawLasercannon },
  };
  const weapons: Record<string, HTMLCanvasElement> = {};
  const weaponsDim: Record<string, HTMLCanvasElement> = {};
  for (const [id, spec] of Object.entries(drawMap)) {
    const { g } = makeCanvas(spec.w, spec.h);
    g.imageSmoothingEnabled = false;
    const lit = spec.draw(g);
    weapons[id] = lit;
    const dim = makeCanvas(spec.w, spec.h);
    dim.g.imageSmoothingEnabled = false;
    dim.g.drawImage(lit, 0, 0);
    dim.g.globalCompositeOperation = 'source-atop';
    dim.g.fillStyle = 'rgba(10,12,10,0.52)';
    dim.g.fillRect(0, 0, spec.w, spec.h);
    weaponsDim[id] = dim.c;
  }
  const zombies: Record<string, ZombieSet> = {};
  for (const [id, d] of Object.entries(enemyDefs)) {
    const w = Math.max(8, Math.round(d.sprite.width * K));
    const h = Math.max(12, Math.round(d.sprite.height * K));
    if (d.tier === 'boss') {
      const vs = d.visualScale ?? 1;
      zombies[id] = makeBossSet(id, Math.round(w * vs), Math.round(h * vs));
    } else {
      zombies[id] = makeZombieSet(w, h, zombieStyle(id));
    }
  }
  return {
    zombies,
    corpses: makeCorpseBank(),
    wrigglers: makeWrigglers(),
    weapons,
    weaponsDim,
  };
}
