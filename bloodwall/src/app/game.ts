import { OUT_H, OUT_W, geo } from '../world/config';
import type { Weapon } from '../world/types';
import { World } from '../world/world';
import { buildBackground } from '../render/background';
import { BloodSystem } from '../render/blood';
import { pal } from '../render/palette';
import { createSprites, type SpriteBank } from '../render/sprites';
import { PileView } from '../render/pileView';
import { drawScene } from '../render/scene';
import { arrangeBtn, drawHud, exitBtn, heavyBtns, inRect } from '../ui/hud';
import { renderTitle } from '../ui/title';
import { renderMetaScreen } from '../ui/meta';
import { renderDeployOverlay } from '../ui/deploy';
import { renderQuartermaster } from '../ui/quartermaster';
import { renderDraftModal, renderLoot } from '../ui/loot';
import { renderSettlement } from '../ui/settlement';
import type { Hit, MetaTab, QmTab, UiView } from '../ui/widgets';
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
  refreshShop,
  rerollDraft,
  selectLoot,
  toggleArrange,
  type RunState,
} from './run';
import { ruleForWave, WAVE_COUNT } from '../world/waves';
import { Sfx } from '../audio/sfx';
import { overclockCost, upgradeCost } from '../world/progression';

const STEP = 1 / 60;

type Screen = 'title' | 'meta' | 'playing' | 'quartermaster' | 'loot' | 'draft' | 'settlement';

export class Game {
  private ctx: CanvasRenderingContext2D;
  private world: World;
  private blood = new BloodSystem();
  private sfx = new Sfx();
  private pileView = new PileView();
  private bg: HTMLCanvasElement;
  private sprites: SpriteBank;

  private meta: MetaSave = loadMeta();
  private run: RunState | null = null;
  private settle: SettlementResult | null = null;
  private result: { victory: boolean; clearedWave: number } | null = null;
  private screen: Screen = 'title';
  private hits: Hit[] = [];
  private metaTab: MetaTab = 'blueprint';
  private qmTab: QmTab = 'shop';

  private paused = false;
  private hitstop = 0;
  private flash = 0;
  private shake = 0;
  private acc = 0;
  private last = 0;
  private realT = 0;
  private hoverX = -1;
  private hoverY = -1;
  /** 触屏点选查看射程的武器实例 uid（再点任意位置清除） */
  private inspectUid: string | null = null;
  /** 当前画布缩放（输出宽 / 逻辑 1920），触屏热区容错按它换算 */
  private viewScale = 1;
  /** 画布未旋转时的 CSS 宽高（竖屏旋转 90° 时用于触控坐标逆变换） */
  private cssW = OUT_W;
  private cssH = OUT_H;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.bg = buildBackground();
    this.sprites = createSprites();
    this.world = new World();
    this.fit();
    window.addEventListener('resize', () => this.fit());
    window.addEventListener('orientationchange', () => this.scheduleFit());
    window.matchMedia('(orientation: portrait)').addEventListener('change', () => this.scheduleFit());
    window.visualViewport?.addEventListener('resize', () => this.fit());
    document.addEventListener('fullscreenchange', () => this.scheduleFit());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.last = performance.now();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    // 首次用户手势时解锁 AudioContext（浏览器自动播放策略）
    window.addEventListener('pointerdown', () => this.sfx.unlock(), { capture: true, passive: true });
    window.addEventListener('keydown', () => this.sfx.unlock(), { capture: true });
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerleave', () => {
      this.hoverX = -1;
      this.hoverY = -1;
    });
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  /** 横竖屏切换 / 全屏切换时，部分浏览器延迟更新视口尺寸，多补几次 fit */
  private scheduleFit(): void {
    this.fit();
    window.setTimeout(() => this.fit(), 120);
    window.setTimeout(() => this.fit(), 420);
  }

  /**
   * 画布适配 #stage 的内容区：保持 16:9、在安全区（刘海/圆角）内居中缩放。
   * 横屏手机、平板与桌面窗口走同一套逻辑；不改变逻辑坐标 1920×1080。
   */
  private fit(): void {
    const host = this.canvas.parentElement ?? document.body;
    const cs = getComputedStyle(host);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = Math.max(1, host.clientWidth - padX);
    const availH = Math.max(1, host.clientHeight - padY);
    const scale = Math.max(0.05, Math.min(availW / OUT_W, availH / OUT_H));
    this.viewScale = scale;
    this.cssW = Math.floor(OUT_W * scale);
    this.cssH = Math.floor(OUT_H * scale);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
  }

  /** keepBlood：波次之间只清手柄反馈，保留墙上的血迹（血迹整局累计，直到开新局才清空） */
  private resetFx(keepBlood = false): void {
    if (!keepBlood) this.blood.reset();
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
    this.inspectUid = null;
    this.resetFx();
  }

  startRun(): void {
    const opts = {
      mode: 'run' as const,
      rule: ruleForWave(1),
      loadout: economy.startingLoadout.map((id) => ({ id, level: 1, mods: [] })),
      perks: this.meta.perks.slice(),
      startScrap: getBuff(this.meta, 'startingScrap'),
      breachHoldBonusSec: getBuff(this.meta, 'breachHoldBonusSec'),
      contractLevel: this.meta.contractLevel,
      bossHpMult: 1 + 0.15 * this.meta.contractLevel,
    };
    this.run = newRun();
    this.world = new World(opts);
    this.world.startWave(1);
    this.screen = 'playing';
    this.hits = [];
    this.inspectUid = null;
    this.resetFx();
  }

  /** 回标题页：清空本局状态（中途退出不结算），停掉战场音效与血迹 */
  private goTitle(): void {
    this.run = null;
    this.settle = null;
    this.result = null;
    this.paused = false;
    this.inspectUid = null;
    this.world = new World();
    this.resetFx();
    this.screen = 'title';
    saveMeta(this.meta);
  }

  /** 波次结束（或首领战利品确认后）：准备下一波军需，先进入波次奖励弹窗 */
  private enterQuartermaster(): void {
    if (!this.run) return;
    this.run.nextWave = this.world.wave + 1;
    prepareQuartermaster(this.run, this.world, this.meta);
    this.qmTab = 'shop';
    this.screen = 'draft';
  }

  private finishRun(victory: boolean): void {
    if (!this.run) {
      this.restart();
      return;
    }
    const clearedWave = victory ? WAVE_COUNT : Math.max(0, this.world.wave - 1);
    const s = settleRun(this.meta, {
      clearedWave,
      victory,
      kills: this.world.kills,
      bossKills: this.world.bossKills,
    });
    this.settle = s;
    this.result = { victory, clearedWave };
    this.screen = 'settlement';
    this.hits = [];
    this.inspectUid = null;
    this.sfx.play(victory ? 'uiVictory' : 'uiDefeat');
  }

  private onWaveDone(): void {
    const completed = this.world.wave;
    if (completed >= WAVE_COUNT) {
      this.world.status = 'victory';
      this.finishRun(true);
      return;
    }
    const lootWaves = (economy.rarity.bossLoot.waves as number[]) ?? [];
    if (lootWaves.includes(completed) && this.run) {
      prepareLoot(this.run, this.world, this.meta);
      this.screen = 'loot';
      this.sfx.play('uiLoot');
      return;
    }
    this.sfx.play('uiWaveClear');
    this.enterQuartermaster();
  }

  private view(): UiView {
    return {
      meta: this.meta,
      world: this.world,
      run: this.run,
      settle: this.settle,
      result: this.result,
      screen: this.screen,
      muted: this.sfx.muted,
      metaTab: this.metaTab,
      qmTab: this.qmTab,
    };
  }

  private handleAction(act: string, arg?: unknown): void {
    const w = this.world;
    switch (act) {
      case 'start':
        this.startRun();
        this.sfx.play('uiStart');
        break;
      case 'meta':
        this.metaTab = 'blueprint';
        this.screen = 'meta';
        this.sfx.play('uiClick');
        break;
      case 'metaTab':
        this.metaTab = arg as MetaTab;
        this.sfx.play('uiClick');
        break;
      case 'qmTab':
        this.qmTab = arg as QmTab;
        this.sfx.play('uiClick');
        break;
      case 'title':
        this.goTitle();
        this.sfx.play('uiBack');
        break;
      case 'exit':
        if (this.run) {
          this.goTitle();
          this.sfx.play('uiBack');
        }
        break;
      case 'contract+':
        if (contractUnlocked(this.meta)) {
          setContractLevel(this.meta, this.meta.contractLevel + 1);
          this.sfx.play('uiTick');
        }
        break;
      case 'contract-':
        if (contractUnlocked(this.meta)) {
          setContractLevel(this.meta, this.meta.contractLevel - 1);
          this.sfx.play('uiTick');
        }
        break;
      case 'buy': {
        const p = arg as Purchase;
        if (buyMeta(this.meta, p)) {
          this.flash = 0.08;
          this.sfx.play('uiCoin');
        } else this.sfx.play('uiError');
        break;
      }
      case 'pick':
        if (this.run && pickDraft(this.run, w, Number(arg))) this.sfx.play('uiTick');
        break;
      case 'reroll':
        if (this.run && rerollDraft(this.run, w, this.meta)) this.sfx.play('uiReroll');
        else this.sfx.play('uiError');
        break;
      case 'buyShop':
        if (this.run && buyShop(this.run, w, Number(arg))) this.sfx.play('uiCoin');
        else this.sfx.play('uiError');
        break;
      case 'arrange':
        if (this.run && this.screen === 'quartermaster') {
          toggleArrange(this.run);
          this.sfx.play(this.run.arrangeOpen ? 'uiOpen' : 'uiClose');
        } else if (this.run && this.screen === 'playing' && w.status === 'playing') {
          this.inspectUid = null;
          toggleArrange(this.run);
          this.paused = this.run.arrangeOpen;
          this.sfx.play(this.run.arrangeOpen ? 'uiOpen' : 'uiClose');
        }
        break;
      case 'arrangeClose':
        if (this.run) {
          closeArrange(this.run);
          if (this.screen === 'playing') this.paused = false;
          this.sfx.play('uiClose');
        }
        break;
      case 'deployCancel':
        if (this.run) {
          cancelDeploy(this.run);
          this.sfx.play('uiBack');
        }
        break;
      case 'slot':
        if (this.run) {
          if (this.run.deploy) {
            if (deploySlot(this.run, w, String(arg))) {
              this.flash = 0.08;
              this.sfx.play('uiConfirm');
            } else this.sfx.play('uiError');
          } else if (this.run.arrangeOpen) {
            if (arrangeSlot(this.run, w, String(arg))) this.sfx.play('uiTick');
            else this.sfx.play('uiError');
          }
        }
        break;
      case 'upgrade': {
        const id = String(arg);
        const cost = upgradeCost(w, id);
        if (cost !== null && w.scrap >= cost) {
          w.scrap -= cost;
          w.upgradeWeapon(id);
          this.sfx.play('uiUpgrade');
        } else this.sfx.play('uiError');
        break;
      }
      case 'overclock': {
        const id = String(arg);
        const cost = overclockCost(w, id);
        if (cost !== null && w.scrap >= cost) {
          w.scrap -= cost;
          w.overclockWeapon(id);
          this.sfx.play('uiOverclock');
        } else this.sfx.play('uiError');
        break;
      }
      case 'shopReroll':
        if (this.run && refreshShop(this.run, w, this.meta)) this.sfx.play('uiReroll');
        else this.sfx.play('uiError');
        break;
      case 'draftConfirm':
        if (this.run && this.screen === 'draft' && !this.run.deploy && draftReady(this.run)) {
          const idx = this.run.draftChosen;
          if (!commitDraft(this.run, w)) {
            // 选中的槽位在确认时已不可用（例如重新摆位占用）：回到选位面板重选
            const failed = idx !== null ? this.run.draft[idx] : undefined;
            if (failed?.kind === 'weapon' && idx !== null) {
              this.run.draftChosen = idx;
              this.run.draftSlot = null;
              this.run.deploy = { source: 'draft', cardIdx: idx, card: failed };
            }
            this.sfx.play('uiError');
            break;
          }
          this.screen = 'quartermaster';
          this.sfx.play('uiConfirm');
        }
        break;
      case 'advance':
        if (this.run && !this.run.deploy && !this.run.arrangeOpen) {
          w.startWave(this.run.nextWave);
          this.screen = 'playing';
          this.inspectUid = null;
          this.resetFx(true);
          this.sfx.play('uiConfirm');
        }
        break;
      case 'loot':
        if (this.run && selectLoot(this.run, Number(arg))) this.sfx.play('uiTick');
        break;
      case 'lootConfirm':
        if (this.run && confirmLoot(this.run, w)) {
          this.run.loot = null;
          this.enterQuartermaster();
          this.sfx.play('uiConfirm');
        }
        break;
      case 'toggleSound':
        this.sfx.toggleMute();
        if (!this.sfx.muted) this.sfx.play('uiClick');
        break;
      default:
        break;
    }
  }

  /** 竖屏时 index.html 把 #stage 顺时针转了 90°（即使设备锁定了方向也能横放游玩） */
  private isPortrait(): boolean {
    return window.matchMedia('(orientation: portrait)').matches;
  }

  private toLogical(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    if (this.isPortrait()) {
      // 顺时针 90° 的逆变换：本地 x 沿屏幕向下，本地 y 沿屏幕向左
      const lx = e.clientY - r.top;
      const ly = this.cssH - (e.clientX - r.left);
      return {
        x: Math.max(0, Math.min(OUT_W, (lx / Math.max(1, this.cssW)) * OUT_W)),
        y: Math.max(0, Math.min(OUT_H, (ly / Math.max(1, this.cssH)) * OUT_H)),
      };
    }
    return {
      x: Math.max(0, Math.min(OUT_W, ((e.clientX - r.left) / Math.max(1, r.width)) * OUT_W)),
      y: Math.max(0, Math.min(OUT_H, ((e.clientY - r.top) / Math.max(1, r.height)) * OUT_H)),
    };
  }

  private onMove(e: PointerEvent): void {
    // 只有鼠标悬停才显示射程与准星；手指拖动不产生悬停态
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (this.inspectUid) this.inspectUid = null; // 鼠标开始悬停时交还给 hover
    const p = this.toLogical(e);
    this.hoverX = p.x;
    this.hoverY = p.y;
  }

  /** 命中查找：先精确命中；触屏时再在按钮外扩 slop 的范围内取最近的一个，避免小按钮难按 */
  private hitAt(x: number, y: number, slop: number): Hit | undefined {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      if (inRect(this.hits[i], x, y)) return this.hits[i];
    }
    if (slop <= 0) return undefined;
    let best: Hit | undefined;
    let bestD = Infinity;
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      const dx = Math.max(0, Math.abs(x - (h.x + h.w / 2)) - h.w / 2);
      const dy = Math.max(0, Math.abs(y - (h.y + h.h / 2)) - h.h / 2);
      const d = Math.hypot(dx, dy);
      if (d <= slop && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }

  private rectHit(r: { x: number; y: number; w: number; h: number }, x: number, y: number, slop: number): boolean {
    return x >= r.x - slop && x <= r.x + r.w + slop && y >= r.y - slop && y <= r.y + r.h + slop;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.code === 'KeyM') {
      this.sfx.toggleMute();
      return;
    }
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
    if (this.screen === 'draft') {
      if (this.run?.deploy) {
        if (e.code === 'Escape') this.handleAction('deployCancel');
        return;
      }
      if (e.code === 'Digit1') this.handleAction('pick', 0);
      else if (e.code === 'Digit2') this.handleAction('pick', 1);
      else if (e.code === 'Digit3') this.handleAction('pick', 2);
      else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handleAction('draftConfirm');
      } else if (e.code === 'Escape') this.handleAction('reroll');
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
      if (e.code === 'Digit1') this.handleAction('qmTab', 'shop');
      else if (e.code === 'Digit2') this.handleAction('qmTab', 'upgrade');
      else if (e.code === 'Digit3') this.handleAction('qmTab', 'intel');
      else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handleAction('advance');
      }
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
      else if (e.code === 'Digit1') this.handleAction('metaTab', 'blueprint');
      else if (e.code === 'Digit2') this.handleAction('metaTab', 'perk');
      else if (e.code === 'Digit3') this.handleAction('metaTab', 'buff');
      return;
    }
    if (e.code === 'KeyB' && this.run && this.world.status === 'playing') {
      if (this.run.arrangeOpen) this.handleAction('arrangeClose');
      else if (!this.paused) this.handleAction('arrange');
      return;
    }
    if (e.code === 'KeyR') {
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

  private chooseHeavy(id: string): void {
    if (this.world.status !== 'playing' || this.paused) return;
    if (!this.world.hasWeapon(id)) {
      if (this.world.mode !== 'demo') return;
      this.world.mountHeavy(id);
    }
    this.world.selectHeavy(id);
    this.shake = Math.max(this.shake, 3);
  }

  private fireAt(x: number, y: number): void {
    if (this.world.status !== 'playing' || this.paused) return;
    const ok = this.world.fireHeavy(x, y);
    if (ok) this.shake = Math.max(this.shake, 5);
  }

  /** 顶部第 i 个重器按钮：只切换当前选中的绝境武器（不释放）；切换后点击战场才释放 */
  private selectHeavySlot(i: number): void {
    if (this.world.status !== 'playing' || this.paused) return;
    const heavies = this.world.weapons.filter((x) => x.heavy).sort((a, b) => a.x - b.x);
    const heavy = heavies[i];
    if (!heavy) return;
    this.inspectUid = null;
    if (this.world.selectHeavy(heavy.id)) this.sfx.play('uiTick');
  }

  private onPointer(e: PointerEvent): void {
    e.preventDefault();
    // 多指触摸时只认第一根手指，避免双指同时触发两个操作
    if (!e.isPrimary) return;
    const touch = e.pointerType !== 'mouse' && e.pointerType !== '';
    if (touch) {
      this.hoverX = -1;
      this.hoverY = -1;
    }
    const p = this.toLogical(e);
    // 触屏热区容错：手机横屏缩放到 0.36 左右时按钮只有十几 CSS 像素高，向外放宽约 16 CSS 像素就近命中
    const slop = touch ? 16 / Math.max(0.2, this.viewScale) : 0;
    if (this.screen !== 'playing') {
      const h = this.hitAt(p.x, p.y, slop);
      if (h) this.handleAction(h.act, h.arg);
      return;
    }
    if (this.world.status === 'defeat') {
      this.restart();
      return;
    }
    if (this.run?.arrangeOpen) {
      const h = this.hitAt(p.x, p.y, slop);
      if (h) this.handleAction(h.act, h.arg);
      return;
    }
    if (this.paused) {
      this.paused = false;
      return;
    }
    if (touch) {
      // 触屏看射程：射程已打开时点任意位置只负责关闭；否则先判是否点到武器（点到武器=查看射程，不触发开火）
      if (this.inspectUid) {
        this.inspectUid = null;
        return;
      }
      const hitWp = this.weaponAt(p.x, p.y, slop * 0.5);
      if (hitWp) {
        this.inspectUid = hitWp.uid;
        return;
      }
    }
    // 顶栏按钮（阵型 + 三个绝境武器）：按到矩形边界的距离取最近；精确命中（距离 0）优先，触屏再外扩 slop
    let bar = '';
    let barIdx = -1;
    let barD = Infinity;
    const consider = (r: { x: number; y: number; w: number; h: number }, kind: string, idx: number): void => {
      const dx = Math.max(0, r.x - p.x, p.x - (r.x + r.w));
      const dy = Math.max(0, r.y - p.y, p.y - (r.y + r.h));
      const d = Math.hypot(dx, dy);
      if (d <= slop && d < barD) {
        barD = d;
        bar = kind;
        barIdx = idx;
      }
    };
    if (this.run) consider(arrangeBtn, 'arrange', 0);
    if (this.run) consider(exitBtn, 'exit', 0);
    for (let i = 0; i < heavyBtns.length; i++) consider(heavyBtns[i], 'heavy', i);
    if (bar === 'arrange') {
      this.handleAction('arrange');
      return;
    }
    if (bar === 'exit') {
      this.handleAction('exit');
      return;
    }
    if (bar === 'heavy') {
      this.selectHeavySlot(barIdx);
      return;
    }
    if (p.y > geo.groundY + 12 || p.y < 84) return;
    this.fireAt(p.x, p.y);
  }

  /** 画面 x 坐标 → 立体声左右声像（-0.6 左 … +0.6 右） */
  private panFor(x: number): number {
    return Math.max(-0.6, Math.min(0.6, (x / geo.W - 0.5) * 1.1));
  }

  private handleEvents(): void {
    for (const ev of this.world.consumeEvents()) {
      this.blood.onEvent(ev);
      if (ev.type === 'fire') {
        const pan = this.panFor(ev.x);
        if (ev.weapon === 'mg') this.sfx.play('shotMg', { pan });
        else if (ev.weapon === 'ciws') this.sfx.play('shotCiws', { pan });
        else if (ev.weapon === 'shotgun') this.sfx.play('shotShotgun', { pan });
        else if (ev.weapon === 'mortar') this.sfx.play('shotMortar', { pan });
        else if (ev.weapon === 'missile') this.sfx.play('heavyMissile', { pan });
        else if (ev.weapon === 'metalstorm') this.sfx.play('heavyMetalstorm', { pan });
        else if (ev.weapon === 'lasercannon') this.sfx.play('heavyLasercannon', { pan });
        continue;
      }
      if (ev.type === 'explode') {
        const pan = this.panFor(ev.x);
        const total = ev.cells + ev.zombieKills;
        if (ev.heavy) {
          this.sfx.play('heavyExplode', { pan });
          this.sfx.play('heavyExplodeLow', { pan });
          this.flash = Math.max(this.flash, 0.28);
          this.shake = Math.max(this.shake, 15);
          if (total >= 8) this.hitstop = Math.max(this.hitstop, 0.032 + Math.min(0.03, total * 0.0007));
        } else {
          if (total > 0) this.sfx.play('mortarBoom', { pan });
          // 小规模爆炸（持续武器汇总的 1–2 只）只给轻微反馈，避免连续顿帧拖慢节奏
          const k = Math.min(1, total / 14);
          this.flash = Math.max(this.flash, 0.09 + k * 0.13);
          this.shake = Math.max(this.shake, 2.5 + k * 9);
          if (total >= 6) this.hitstop = Math.max(this.hitstop, 0.02 + Math.min(0.045, total * 0.0012));
        }
      } else if (ev.type === 'hit') {
        const pan = this.panFor(ev.x);
        if (ev.kind === 'kill') {
          this.sfx.play('killZombie', { pan });
          this.shake = Math.max(this.shake, 1.5);
        } else if (ev.kind === 'zombie') {
          this.sfx.play('hitZombie', { pan });
        } else {
          this.sfx.play('pileHit', { pan });
        }
      } else if (ev.type === 'defeat') {
        this.flash = Math.max(this.flash, 0.5);
        this.shake = Math.max(this.shake, 10);
      }
    }
  }

  /** 持续武器与失守警报：按帧状态驱动（有节流），不逐 tick 发世界事件 */
  private updateLoopSfx(): void {
    if (this.screen !== 'playing' || this.paused) return;
    const w = this.world;
    for (const wp of w.weapons) {
      if (!wp.beamOn) continue;
      const pan = this.panFor(wp.x);
      if (wp.id === 'flamer') this.sfx.play('shotFlamer', { pan });
      else if (wp.id === 'laser') this.sfx.play('laserHum', { pan });
    }
    for (const st of w.heavyStrikes) {
      const pan = this.panFor(st.aimX);
      if (st.kind === 'metalstorm') this.sfx.play('shotMg', { pan, volume: 0.85, rate: 1.15 });
      else if (st.kind === 'lasercannon') this.sfx.play('laserHum', { pan });
    }
    if (w.mode === 'run' && w.insideCount >= w.breachLimit) this.sfx.play('uiAlarm');
  }

  private update(dt: number): void {
    this.realT += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    // 只有战斗页才推进世界：标题、整备、奖励与结算页都静止，不会在后台开火/出声
    if (this.screen !== 'playing') return;
    if (this.paused) return;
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
      this.updateLoopSfx();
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

  /** 命中测试：逻辑坐标 (x,y) 下最近的一座武器（pad 可向外扩热区，触屏用） */
  private weaponAt(x: number, y: number, pad = 0): Weapon | null {
    let best: Weapon | null = null;
    let bestD = Infinity;
    for (const wp of this.world.weapons) {
      const sp = this.sprites.weapons[wp.id];
      if (!sp) continue;
      const l = wp.x - sp.width / 2;
      const t = wp.y - sp.height;
      if (x < l - pad || x > l + sp.width + pad || y < t - pad || y > wp.y + pad) continue;
      const d = Math.abs(x - wp.x) + Math.abs(y - (t + sp.height * 0.55));
      if (d < bestD) {
        bestD = d;
        best = wp;
      }
    }
    return best;
  }

  private hoverWeapon(): Weapon | null {
    if (this.paused || this.world.status !== 'playing') return null;
    const { hoverX: x, hoverY: y } = this;
    if (x < 0 || y < 0) return null;
    return this.weaponAt(x, y);
  }

  /** 当前要显示射程的武器：触屏点选的优先，否则取鼠标悬停 */
  private activeWeapon(): Weapon | null {
    if (this.paused || this.world.status !== 'playing') return null;
    if (this.inspectUid) {
      const wp = this.world.weaponByUid(this.inspectUid);
      if (wp) return wp;
    }
    return this.hoverWeapon();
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
    const hover = this.screen === 'playing' ? this.activeWeapon() : null;
    drawScene(ctx, this.world, { bg: this.bg, sprites: this.sprites, blood: this.blood, pileView: this.pileView }, sx, sy, this.flash, this.realT, hover);
    if (this.screen === 'quartermaster') {
      this.hits = renderQuartermaster(ctx, this.view());
      return;
    }
    if (this.screen === 'draft') {
      this.hits = this.run?.deploy ? renderDeployOverlay(ctx, this.view()) : renderDraftModal(ctx, this.view());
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
