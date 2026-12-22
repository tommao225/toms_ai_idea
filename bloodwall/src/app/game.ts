import { OUT_H, OUT_W, geo } from '../world/config';
import type { Weapon } from '../world/types';
import { World } from '../world/world';
import { buildBackground } from '../render/background';
import { BloodSystem } from '../render/blood';
import { pal } from '../render/palette';
import { createSprites, type SpriteBank } from '../render/sprites';
import { PileView } from '../render/pileView';
import { drawScene } from '../render/scene';
import { clearBtn, drawHud, heavyBtns, inRect } from '../ui/hud';

const STEP = 1 / 60;

export class Game {
  private ctx: CanvasRenderingContext2D;
  private world: World;
  private blood = new BloodSystem();
  private pileView = new PileView();
  private bg: HTMLCanvasElement;
  private sprites: SpriteBank;

  private paused = false;
  private hitstop = 0;
  private flash = 0;
  private shake = 0;
  private acc = 0;
  private last = 0;
  private realT = 0;
  private hoverX = -1;
  private hoverY = -1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.bg = buildBackground();
    this.sprites = createSprites();
    this.world = new World();
    this.fit();
    window.addEventListener('resize', () => this.fit());
    window.addEventListener('keydown', (e) => this.onKey(e));
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerleave', () => {
      this.hoverX = -1;
      this.hoverY = -1;
    });
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  private fit(): void {
    const scale = Math.min(window.innerWidth / OUT_W, window.innerHeight / OUT_H);
    this.canvas.style.width = `${Math.floor(OUT_W * scale)}px`;
    this.canvas.style.height = `${Math.floor(OUT_H * scale)}px`;
  }

  private restart(): void {
    this.world = new World();
    this.blood.reset();
    this.paused = false;
    this.hitstop = 0;
    this.flash = 0;
    this.shake = 0;
    this.acc = 0;
  }

  private toLogical(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * OUT_W,
      y: ((e.clientY - r.top) / r.height) * OUT_H,
    };
  }

  private onMove(e: PointerEvent): void {
    const p = this.toLogical(e);
    this.hoverX = p.x;
    this.hoverY = p.y;
  }

  private fireAt(x: number, y: number): void {
    if (this.world.status !== 'playing' || this.paused) return;
    const ok = this.world.fireHeavy(x, y);
    if (ok) {
      this.shake = Math.max(this.shake, 5);
    }
  }

  private onPointer(e: PointerEvent): void {
    e.preventDefault();
    const p = this.toLogical(e);
    if (this.world.status === 'defeat') {
      this.restart();
      return;
    }
    if (this.paused) {
      this.paused = false;
      return;
    }
    if (inRect(clearBtn, p.x, p.y)) {
      this.doClear();
      return;
    }
    for (let i = 0; i < heavyBtns.length; i++) {
      if (!inRect(heavyBtns[i], p.x, p.y)) continue;
      // 按钮只触发对应特殊位的大杀器，不改“当前选中”（选中由 1/2/3 控制，左键战场按选中开火）
      // 有尸山时打尸山暴露坡面的中段：从屋顶射出的光束/弹幕能真正穿过山体，而不是擦过山顶飞过去
      const pile = this.world.pile;
      let tx = Math.round(geo.W * 0.62);
      let ty = Math.round(geo.groundY - 320);
      if (pile.volume > 0) {
        const base = pile.baseCols();
        let col = Math.max(0, Math.min(geo.maxCols - 1, Math.round((base - 1) * 0.55)));
        if (pile.heights[col] <= 0) {
          let best = -1;
          let bestD = Infinity;
          for (let c = 0; c < base; c++) {
            if (pile.heights[c] <= 0) continue;
            const d = Math.abs(c - col);
            if (d < bestD) {
              bestD = d;
              best = c;
            }
          }
          col = best;
        }
        if (col >= 0 && pile.heights[col] > 0) {
          tx = pile.columnX(col);
          ty = pile.topY(col) + 6;
        }
      }
      if (this.world.status === 'playing' && !this.paused) {
        const ok = this.world.fireHeavyAtSlot(i, tx, ty);
        if (ok) this.shake = Math.max(this.shake, 5);
      }
      return;
    }
    // 大杀器射程全屏：战场内任意位置都可以作为瞄准点（杀伤按武器形状局部结算）
    if (p.y > geo.groundY + 12 || p.y < 84) return;
    this.fireAt(p.x, p.y);
  }

  private doClear(): void {
    if (this.paused || this.world.status !== 'playing') return;
    this.world.tryClear();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.world.status === 'defeat') {
        this.restart();
        return;
      }
      this.doClear();
    } else if (e.code === 'KeyR') {
      this.restart();
    } else if (e.code === 'Digit1') {
      this.chooseHeavy('lasercannon');
    } else if (e.code === 'Digit2') {
      this.chooseHeavy('metalstorm');
    } else if (e.code === 'Digit3') {
      this.chooseHeavy('missile');
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.world.status === 'playing') this.paused = !this.paused;
    }
  }

  /**
   * demo 选武器：换装（若不在屋顶）与选中是两个独立动作，这里按需分别调用。
   * 1 激光炮 / 2 金属风暴 / 3 导弹（3 会把第 2 特殊位换成导弹）。
   */
  private chooseHeavy(id: string): void {
    if (this.world.status !== 'playing' || this.paused) return;
    this.world.mountHeavy(id);
    this.world.selectHeavy(id);
    this.shake = Math.max(this.shake, 3);
  }

  private handleEvents(): void {
    for (const ev of this.world.consumeEvents()) {
      this.blood.onEvent(ev);
      if (ev.type === 'clear') {
        this.hitstop = Math.max(this.hitstop, 0.11);
        this.flash = 1;
        this.shake = Math.max(this.shake, 18);
      } else if (ev.type === 'explode') {
        if (ev.heavy) {
          this.flash = Math.max(this.flash, 0.2);
          this.shake = Math.max(this.shake, 8);
          if (ev.cells >= 6) this.hitstop = Math.max(this.hitstop, 0.03);
        } else {
          // 迫击炮 / 大杀器持续伤害的血效爆点：给一点轻震与短促顿帧，不能抢大杀器的风头
          this.flash = Math.max(this.flash, 0.1);
          this.shake = Math.max(this.shake, 3);
          if (ev.cells + ev.zombieKills >= 5) this.hitstop = Math.max(this.hitstop, 0.02);
        }
      } else if (ev.type === 'defeat') {
        this.flash = Math.max(this.flash, 0.5);
        this.shake = Math.max(this.shake, 10);
      }
    }
  }

  private update(dt: number): void {
    this.realT += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    if (this.paused) return;
    if (this.world.status === 'defeat') {
      this.shake = Math.max(0, this.shake - 40 * dt);
      return;
    }
    this.acc += dt;
    let guard = 0;
    while (this.acc >= STEP && guard++ < 6) {
      this.acc -= STEP;
      if (this.hitstop > 0) {
        this.hitstop -= STEP;
        if (this.hitstop > 0) continue;
      }
      this.world.update(STEP);
      this.handleEvents();
      this.blood.update(STEP);
    }
    if (this.hitstop <= 0) {
      this.shake = Math.max(0, this.shake - 55 * dt);
    }
  }

  /** 指针悬停到的武器：按精灵矩形判定，多个重叠时取离中心最近的 */
  private hoverWeapon(): Weapon | null {
    if (this.paused || this.world.status !== 'playing') return null;
    const { hoverX: x, hoverY: y } = this;
    if (x < 0 || y < 0) return null;
    let best: Weapon | null = null;
    let bestD = Infinity;
    for (const wp of this.world.weapons) {
      const sp = this.sprites.weapons[wp.id];
      if (!sp) continue;
      const l = wp.x - sp.width / 2;
      const t = wp.y - sp.height;
      if (x < l || x > l + sp.width || y < t || y > wp.y) continue;
      const d = Math.abs(x - wp.x) + Math.abs(y - (t + sp.height * 0.55));
      if (d < bestD) {
        bestD = d;
        best = wp;
      }
    }
    return best;
  }

  private drawReticle(hover: Weapon | null): void {
    if (hover) return;
    const heavy = this.world.heavyWeapon;
    if (!heavy || heavy.cd > 0 || this.world.status !== 'playing' || this.paused) return;
    const x = Math.round(this.hoverX);
    const y = Math.round(this.hoverY);
    if (y < 84 || y > geo.groundY) return;
    const ctx = this.ctx;
    ctx.strokeStyle = pal.ui.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 16, y - 16, 32, 32);
    ctx.fillStyle = pal.ui.accent;
    ctx.fillRect(x - 1, y - 24, 2, 10);
    ctx.fillRect(x - 1, y + 14, 2, 10);
    ctx.fillRect(x - 24, y - 1, 10, 2);
    ctx.fillRect(x + 14, y - 1, 10, 2);
  }

  private render(): void {
    const ctx = this.ctx;
    const sh = this.shake;
    const sx = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const sy = sh > 0 ? (Math.random() - 0.5) * sh * 0.7 : 0;
    const hover = this.hoverWeapon();
    drawScene(
      ctx,
      this.world,
      { bg: this.bg, sprites: this.sprites, blood: this.blood, pileView: this.pileView },
      sx,
      sy,
      this.flash,
      this.realT,
      hover,
    );
    this.drawReticle(hover);
    drawHud(ctx, this.world, this.paused, this.realT);
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.1, Math.max(0, (ts - this.last) / 1000));
    this.last = ts;
    this.update(dt);
    this.render();
    requestAnimationFrame(this.loop);
  };
}
