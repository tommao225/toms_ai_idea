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
import { renderTitle } from '../ui/title';
import { renderMetaScreen } from '../ui/meta';
import { renderDeployOverlay, renderQuartermaster } from '../ui/quartermaster';
import { renderLoot } from '../ui/loot';
import { renderSettlement } from '../ui/settlement';
import type { Hit, UiView } from '../ui/widgets';
import economy from '../../data/economy.json';
import {
  buyMeta,
  contractUnlocked,
  getBuff,
  loadMeta,
  saveMeta,
  setContractLevel,
  settleRun,
  type MetaSave,
  type Purchase,
  type SettlementResult,
} from '../world/meta';
import {
  arrangeSlot,
  buyShop,
  cancelDeploy,
  closeArrange,
  commitDraft,
  deploySlot,
  draftReady,
  newRun,
  pickDraft,
  confirmLoot,
  prepareLoot,
  prepareQuartermaster,
  rerollDraft,
  selectLoot,
  toggleArrange,
  type RunState,
} from './run';
import { ruleForWave } from '../world/waves';
import { upgradeCost } from '../world/progression';

const STEP = 1 / 60;

type Screen = 'title' | 'meta' | 'playing' | 'quartermaster' | 'loot' | 'settlement';

export class Game {
  private ctx: CanvasRenderingContext2D;
  private world: World;
  private blood = new BloodSystem();
  private pileView = new PileView();
  private bg: HTMLCanvasElement;
  private sprites: SpriteBank;

  private meta: MetaSave = loadMeta();
  private run: RunState | null = null;
  private carrySealed = false;
  private settle: SettlementResult | null = null;
  private result: { victory: boolean; clearedWave: number; carriedSealed: boolean } | null = null;
  private screen: Screen = 'title';
  private hits: Hit[] = [];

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

  private resetFx(): void {
    this.blood.reset();
    this.paused = false;
    this.hitstop = 0;
    this.flash = 0;
    this.shake = 0;
    this.acc = 0;
  }

  /** 兼容旧测试脚本：重置为演示世界（不进入新流程） */
  private restart(): void {
    this.world = new World();
    this.run = null;
    this.screen = 'playing';
    this.resetFx();
  }

  startRun(): void {
    const carried = this.carrySealed && this.meta.sealedClear > 0;
    if (carried) {
      this.meta.sealedClear = Math.max(0, this.meta.sealedClear - 1);
      saveMeta(this.meta);
    }
    this.carrySealed = false;
    const opts = {
      mode: 'run' as const,
      rule: ruleForWave(1),
      loadout: economy.startingLoadout.map((id) => ({ id, level: 1, mods: [] })),
      systemMods: [],
      perks: this.meta.perks.slice(),
      startScrap: getBuff(this.meta, 'startingScrap'),
      startChargeKills: getBuff(this.meta, 'startingChargeKills'),
      startCharges: carried ? 1 : 0,
      breachHoldBonusSec: getBuff(this.meta, 'breachHoldBonusSec'),
      contractLevel: this.meta.contractLevel,
      bossHpMult: 1 + 0.15 * this.meta.contractLevel,
    };
    this.run = newRun(carried);
    this.world = new World(opts);
    this.world.startWave(1);
    this.screen = 'playing';
    this.hits = [];
    this.resetFx();
  }

  private enterQuartermaster(): void {
    if (!this.run) return;
    this.run.nextWave = this.world.wave + 1;
    prepareQuartermaster(this.run, this.world, this.meta);
    this.screen = 'quartermaster';
  }

  private finishRun(victory: boolean): void {
    if (!this.run) {
      this.restart();
      return;
    }
    const clearedWave = victory ? 12 : Math.max(0, this.world.wave - 1);
    const s = settleRun(this.meta, {
      clearedWave,
      victory,
      kills: this.world.kills,
      maxClear: this.world.maxClear,
      bossKills: this.world.bossKills,
      clears: this.world.clears,
      charges: this.world.charges,
      carriedSealed: this.run.carriedSealed,
    });
    this.settle = s;
    this.result = { victory, clearedWave, carriedSealed: this.run.carriedSealed };
    this.screen = 'settlement';
    this.hits = [];
  }

  private onWaveDone(): void {
    const completed = this.world.wave;
    if (completed >= 12) {
      this.world.status = 'victory';
      this.finishRun(true);
      return;
    }
    if ((completed === 4 || completed === 8) && this.run) {
      prepareLoot(this.run, this.world, this.meta);
      this.screen = 'loot';
      return;
    }
    this.enterQuartermaster();
  }

  private view(): UiView {
    return {
      meta: this.meta,
      world: this.world,
      run: this.run,
      carrySealed: this.carrySealed,
      settle: this.settle,
      result: this.result,
      screen: this.screen,
    };
  }

  private handleAction(act: string, arg?: unknown): void {
    const w = this.world;
    switch (act) {
      case 'start':
        this.startRun();
        break;
      case 'meta':
        this.screen = 'meta';
        break;
      case 'title':
        this.screen = 'title';
        this.settle = null;
        this.result = null;
        saveMeta(this.meta);
        break;
      case 'carry':
        if (this.meta.sealedClear > 0) this.carrySealed = !this.carrySealed;
        break;
      case 'contract+':
        if (contractUnlocked(this.meta)) setContractLevel(this.meta, this.meta.contractLevel + 1);
        break;
      case 'contract-':
        if (contractUnlocked(this.meta)) setContractLevel(this.meta, this.meta.contractLevel - 1);
        break;
      case 'buy': {
        const p = arg as Purchase;
        if (buyMeta(this.meta, p)) this.flash = 0.08;
        break;
      }
      case 'pick':
        if (this.run) pickDraft(this.run, w, Number(arg));
        break;
      case 'reroll':
        if (this.run) rerollDraft(this.run, w, this.meta);
        break;
      case 'buyShop':
        if (this.run) buyShop(this.run, w, Number(arg));
        break;
      case 'arrange':
        if (this.run && this.screen === 'quartermaster') toggleArrange(this.run);
        else if (this.run && this.screen === 'playing' && w.status === 'playing') {
          toggleArrange(this.run);
          this.paused = this.run.arrangeOpen;
        }
        break;
      case 'arrangeClose':
        if (this.run) {
          closeArrange(this.run);
          if (this.screen === 'playing') this.paused = false;
        }
        break;
      case 'deployCancel':
        if (this.run) cancelDeploy(this.run);
        break;
      case 'slot':
        if (this.run) {
          if (this.run.deploy) {
            if (deploySlot(this.run, w, String(arg))) this.flash = 0.08;
          } else if (this.run.arrangeOpen) {
            arrangeSlot(this.run, w, String(arg));
          }
        }
        break;
      case 'upgrade': {
        const id = String(arg);
        const cost = upgradeCost(w, id);
        if (cost !== null && w.scrap >= cost) {
          w.scrap -= cost;
          w.upgradeWeapon(id);
        }
        break;
      }
      case 'advance':
        if (this.run && draftReady(this.run) && !this.run.deploy && !this.run.arrangeOpen) {
          const idx = this.run.draftChosen;
          if (!commitDraft(this.run, w)) {
            // 选中的槽位在确认时已不可用（例如重新摆位占用）：回到选位面板重选
            const failed = idx !== null ? this.run.draft[idx] : undefined;
            if (failed?.kind === 'weapon' && idx !== null) {
              this.run.draftChosen = idx;
              this.run.draftSlot = null;
              this.run.deploy = { source: 'draft', cardIdx: idx, card: failed };
            }
            break;
          }
          w.startWave(this.run.nextWave);
          this.screen = 'playing';
          this.resetFx();
        }
        break;
      case 'loot':
        if (this.run) selectLoot(this.run, Number(arg));
        break;
      case 'lootConfirm':
        if (this.run && confirmLoot(this.run, w)) {
          this.run.loot = null;
          this.enterQuartermaster();
        }
        break;
      default:
        break;
    }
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

  private onKey(e: KeyboardEvent): void {
    if (this.screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startRun();
      }
      return;
    }
    if (this.screen === 'settlement') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handleAction('title');
      }
      return;
    }
    if (this.screen === 'quartermaster') {
      if (this.run?.deploy) {
        if (e.code === 'Escape') this.handleAction('deployCancel');
        return;
      }
      if (this.run?.arrangeOpen) {
        if (e.code === 'Escape') this.handleAction('arrangeClose');
        return;
      }
      if (e.code === 'Digit1') this.handleAction('pick', 0);
      else if (e.code === 'Digit2') this.handleAction('pick', 1);
      else if (e.code === 'Digit3') this.handleAction('pick', 2);
      else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handleAction('advance');
      } else if (e.code === 'Escape') this.handleAction('reroll');
      return;
    }
    if (this.screen === 'loot') {
      if (e.code === 'Digit1') this.handleAction('loot', 0);
      else if (e.code === 'Digit2') this.handleAction('loot', 1);
      else if (e.code === 'Digit3') this.handleAction('loot', 2);
      else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handleAction('lootConfirm');
      }
      return;
    }
    if (this.screen === 'meta') {
      if (e.code === 'Escape') this.handleAction('title');
      return;
    }
    if (e.code === 'KeyB' && this.run && this.world.status === 'playing') {
      if (this.run.arrangeOpen) this.handleAction('arrangeClose');
      else if (!this.paused) this.handleAction('arrange');
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.world.status === 'defeat') {
        this.restart();
        return;
      }
      this.doClear();
    } else if (e.code === 'KeyR') {
      if (this.run) this.startRun();
      else this.restart();
    } else if (e.code === 'Digit1') {
      this.chooseHeavy('lasercannon');
    } else if (e.code === 'Digit2') {
      this.chooseHeavy('metalstorm');
    } else if (e.code === 'Digit3') {
      this.chooseHeavy('missile');
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.world.status === 'playing') {
        if (this.run?.arrangeOpen) this.handleAction('arrangeClose');
        else this.paused = !this.paused;
      }
    }
  }

  private doClear(): void {
    if (this.paused || this.world.status !== 'playing') return;
    this.world.tryClear();
  }

  private chooseHeavy(id: string): void {
    if (this.world.status !== 'playing' || this.paused) return;
    this.world.mountHeavy(id);
    this.world.selectHeavy(id);
    this.shake = Math.max(this.shake, 3);
  }

  private fireAt(x: number, y: number): void {
    if (this.world.status !== 'playing' || this.paused) return;
    const ok = this.world.fireHeavy(x, y);
    if (ok) this.shake = Math.max(this.shake, 5);
  }

  private onPointer(e: PointerEvent): void {
    e.preventDefault();
    const p = this.toLogical(e);
    if (this.screen !== 'playing') {
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const h = this.hits[i];
        if (inRect(h, p.x, p.y)) {
          this.handleAction(h.act, h.arg);
          return;
        }
      }
      return;
    }
    if (this.world.status === 'defeat') {
      this.restart();
      return;
    }
    if (this.run?.arrangeOpen) {
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const h = this.hits[i];
        if (inRect(h, p.x, p.y)) {
          this.handleAction(h.act, h.arg);
          return;
        }
      }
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
    if (p.y > geo.groundY + 12 || p.y < 84) return;
    this.fireAt(p.x, p.y);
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
    // 兼容旧演示脚本：停在标题页时后台仍推进无波次的 demo 世界（正式流程走 startRun）
    const legacyDemo = this.screen === 'title' && this.run === null && this.world.mode === 'demo';
    if (this.screen !== 'playing' && !legacyDemo) return;
    if (this.paused && !legacyDemo) return;
    if ((this.world.status as string) === 'defeat') {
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
      if (this.screen !== 'playing') break;
      if ((this.world.status as string) === 'defeat') {
        if (this.run) this.finishRun(false);
        break;
      }
      if (this.world.waveDone) {
        this.onWaveDone();
        break;
      }
    }
    if (this.hitstop <= 0) {
      this.shake = Math.max(0, this.shake - 55 * dt);
    }
  }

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
    if (this.screen === 'title') {
      this.hits = renderTitle(ctx, this.view());
      return;
    }
    if (this.screen === 'meta') {
      this.hits = renderMetaScreen(ctx, this.view());
      return;
    }
    if (this.screen === 'settlement') {
      this.hits = renderSettlement(ctx, this.view());
      return;
    }
    const sh = this.shake;
    const sx = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const sy = sh > 0 ? (Math.random() - 0.5) * sh * 0.7 : 0;
    const hover = this.screen === 'playing' ? this.hoverWeapon() : null;
    drawScene(ctx, this.world, { bg: this.bg, sprites: this.sprites, blood: this.blood, pileView: this.pileView }, sx, sy, this.flash, this.realT, hover);
    if (this.screen === 'quartermaster') {
      this.hits = renderQuartermaster(ctx, this.view());
      return;
    }
    if (this.screen === 'playing' && this.run?.arrangeOpen) {
      this.hits = renderDeployOverlay(ctx, this.view());
      return;
    }
    if (this.screen === 'loot') {
      this.hits = renderLoot(ctx, this.view());
      return;
    }
    this.hits = [];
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
