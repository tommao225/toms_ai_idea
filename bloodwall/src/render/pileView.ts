import { geo } from '../world/config';
import type { Pile } from '../world/pile';
import type { World } from '../world/world';
import { makeCanvas } from './sprites';
import type { CorpseBank, SpriteBank } from './sprites';

/** 稳定哈希：同一格 (col,row) 永远得到同样的尸体与抖动，尸山变化时不会闪跳 */
function hash(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return h >>> 0;
}

interface Wriggler {
  col: number;
  seed: number;
}

/**
 * 尸山渲染：
 * - 静态层：尸山每变一次（入堆 / 被削 / 炸塌 / 毁灭）才重画一次到离屏画布上。
 *   先按堆形垫一层边缘参差的暗底堵住缝隙，再把整具人形尸体一具具叠上去：
 *   自下而上逐行，每格一具主尸（±7px 随机位移、随机姿态与角度），约四成格子再压一具，
 *   表层用受光色、深处压暗，叠出有前后层次的乱葬堆。
 * - 动态层：表层一部分格子放「半埋挣扎」的僵尸精灵，按各自相位摇摆、间歇抬手往上刨。
 */
export class PileView {
  private layer: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private pile: Pile | null = null;
  private version = -1;
  private wrigglers: Wriggler[] = [];

  constructor() {
    const { c, g } = makeCanvas(geo.W, geo.H);
    this.layer = c;
    this.g = g;
  }

  private rebuild(pile: Pile, bank: CorpseBank): void {
    const g = this.g;
    g.clearRect(0, 0, geo.W, geo.H);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 1;
    this.wrigglers = [];

    const cols = geo.maxCols;
    let maxH = 0;
    for (let c = 0; c < cols; c++) if (pile.heights[c] > maxH) maxH = pile.heights[c];

    // 1) 暗底：沿堆形一列列垫不规则暗块，宽度与偏移随哈希抖动，只用来堵住尸体之间的缝
    for (let col = 0; col < cols; col++) {
      const h = pile.heights[col];
      if (!h) continue;
      const cx = geo.wallOuterX + col * geo.cell + geo.cell / 2;
      const topY = geo.groundY - h * geo.cell;
      for (let y = geo.groundY; y > topY; y -= 6) {
        const hs = hash(col * 53 + 11, Math.ceil(y / 6) * 29 + 5);
        const narrow = y - 6 <= topY + 2;
        const w = narrow ? 10 + (hs % 9) : 15 + (hs % 10);
        const dx = ((hs >>> 6) % 9) - 4;
        const y0 = narrow ? topY + ((hs >>> 3) % 6) - 2 : Math.max(topY, y - 6);
        g.fillStyle = (hs >>> 12) & 1 ? '#141911' : '#181e15';
        g.fillRect(Math.round(cx - w / 2 + dx), y0, Math.round(w), y - y0 + 1);
      }
      // 贴地一层浸血的暗边
      g.fillStyle = '#1c1315';
      g.fillRect(Math.round(cx - 8), geo.groundY - 6, 17, 6);
    }

    // 2) 整具人形尸体自下而上叠放
    for (let row = 0; row < maxH; row++) {
      for (let col = 0; col < cols; col++) {
        const h = pile.heights[col];
        if (row >= h) continue;
        const depth = h - 1 - row;
        const baseSeed = hash(col * 31 + 7, row * 17 + 3);
        const bx = geo.wallOuterX + col * geo.cell + geo.cell / 2;
        const by = geo.groundY - (row + 0.5) * geo.cell;
        this.placeBody(g, bx, by, depth, baseSeed, row === 0, false, bank);
        if ((baseSeed >>> 19) % 100 < 32) {
          this.placeBody(g, bx, by, depth, hash(baseSeed ^ 0x5bd1e995, col * 13 + row * 7 + 1), row === 0, true, bank);
        }
      }
    }

    // 3) 表层蠕动：每列顶格按哈希抽约七成
    for (let col = 0; col < cols; col++) {
      if (pile.heights[col] <= 0) continue;
      const seed = hash(col * 13 + 5, 7);
      if (seed % 100 < 55) this.wrigglers.push({ col, seed });
    }
  }

  /** 在某一格附近放一具尸体：随机位移、随机姿态角度，按埋深选明暗 */
  private placeBody(
    g: CanvasRenderingContext2D,
    bx: number,
    by: number,
    depth: number,
    seed: number,
    ground: boolean,
    extra: boolean,
    bank: CorpseBank,
  ): void {
    const s = hash(seed, extra ? 97 : 13);
    const arr = depth === 0 ? (extra ? bank.mid : bank.lit) : depth === 1 ? (extra ? bank.dim : bank.mid) : bank.dim;
    const jx = extra ? ((s >>> 2) % 21) - 10 : ((s >>> 2) % 15) - 7;
    let jy = extra ? ((s >>> 9) % 15) - 7 : ((s >>> 7) % 13) - 6;
    if (ground) jy = Math.min(jy, 3);
    const img = arr[(s >>> 3) % arr.length];
    g.drawImage(img, Math.round(bx + jx - bank.size / 2), Math.round(by + jy - bank.size / 2));
  }

  draw(ctx: CanvasRenderingContext2D, world: World, sprites: SpriteBank, t: number): void {
    const pile = world.pile;
    if (pile !== this.pile || pile.version !== this.version) {
      this.rebuild(pile, sprites.corpses);
      this.pile = pile;
      this.version = pile.version;
    }
    if (pile.volume <= 0) return;
    ctx.drawImage(this.layer, 0, 0);

    const fams = sprites.wrigglers;
    for (const w of this.wrigglers) {
      const h = pile.heights[w.col];
      if (h <= 0) continue;
      const s = w.seed;
      const fam = fams[s % fams.length];
      const topY = geo.groundY - h * geo.cell;
      const cx = geo.wallOuterX + w.col * geo.cell + geo.cell / 2 + (((s >>> 3) % 9) - 4);
      const speed = 1.25 + ((s >>> 7) % 9) * 0.17;
      const ph = (s % 628) / 100;
      const act = Math.max(0, Math.sin(t * speed + ph));
      const f = act < 0.3 ? 0 : act < 0.58 ? 1 : act < 0.84 ? 2 : 3;
      const sway = Math.round(Math.sin(t * speed * 0.5 + ph) * 2.2);
      const img = fam[f];
      ctx.drawImage(img, Math.round(cx - img.width / 2 + sway), Math.round(topY + 19 - img.height - act * 3));
    }
  }
}
