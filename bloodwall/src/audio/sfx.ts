/**
 * 音效系统：Web Audio 播放 public/audio 下的 CC0 音效（Kenney，见 public/audio/LICENSE.txt）。
 * - 所有素材在启动时预取，首次用户手势时创建/恢复 AudioContext 并解码；
 * - 每类音效有独立节流与随机变调，避免同帧叠爆或机关枪式机械重复；
 * - 静音偏好写入 localStorage（key: bloodwall_sfx_muted）。
 */

export interface PlayOpts {
  volume?: number;
  rate?: number;
  pan?: number;
}

interface SoundDef {
  files: string[];
  volume: number;
  rate?: number;
  /** 播放速率随机抖动幅度（±），默认 0.04 */
  jitter?: number;
  /** 同类音效最小间隔（秒） */
  throttle: number;
}

const MUTE_KEY = 'bloodwall_sfx_muted';
const AUDIO_DIR = './audio/';

const DEFS: Record<string, SoundDef> = {
  // UI
  uiClick: { files: ['ui_click.mp3'], volume: 0.5, throttle: 0.03 },
  uiTick: { files: ['ui_tick.mp3'], volume: 0.42, throttle: 0.04 },
  uiConfirm: { files: ['ui_confirm.mp3'], volume: 0.55, throttle: 0.08 },
  uiStart: { files: ['ui_start.mp3'], volume: 0.65, throttle: 0.15 },
  uiBack: { files: ['ui_back.mp3'], volume: 0.45, throttle: 0.06 },
  uiOpen: { files: ['ui_open.mp3'], volume: 0.45, throttle: 0.08 },
  uiClose: { files: ['ui_close.mp3'], volume: 0.45, throttle: 0.08 },
  uiError: { files: ['ui_error.mp3'], volume: 0.4, throttle: 0.12 },
  uiCoin: { files: ['ui_coin.mp3'], volume: 0.5, throttle: 0.08 },
  uiUpgrade: { files: ['ui_upgrade.mp3'], volume: 0.55, throttle: 0.08 },
  uiOverclock: { files: ['ui_overclock.mp3'], volume: 0.55, throttle: 0.08 },
  uiReroll: { files: ['ui_reroll.mp3'], volume: 0.45, throttle: 0.08 },
  uiLoot: { files: ['ui_loot.mp3'], volume: 0.6, throttle: 0.2 },
  uiWaveClear: { files: ['ui_wave_clear.mp3'], volume: 0.55, throttle: 0.3 },
  uiVictory: { files: ['ui_victory.mp3'], volume: 0.72, throttle: 1 },
  uiDefeat: { files: ['ui_defeat.mp3'], volume: 0.75, throttle: 1 },
  uiAlarm: { files: ['ui_alarm.mp3'], volume: 0.3, rate: 0.9, throttle: 0.95 },

  // 武器开火
  shotMg: { files: ['shot_mg_1.mp3', 'shot_mg_2.mp3'], volume: 0.2, throttle: 0.045, jitter: 0.08 },
  shotCiws: { files: ['shot_ciws.mp3'], volume: 0.15, rate: 1.15, throttle: 0.045, jitter: 0.06 },
  shotShotgun: { files: ['shot_shotgun.mp3'], volume: 0.36, rate: 1.25, throttle: 0.12, jitter: 0.05 },
  shotMortar: { files: ['shot_mortar.mp3'], volume: 0.42, rate: 0.78, throttle: 0.15, jitter: 0.05 },
  mortarBoom: { files: ['mortar_boom.mp3'], volume: 0.4, rate: 1.02, throttle: 0.09, jitter: 0.1 },
  shotFlamer: { files: ['shot_flamer.mp3'], volume: 0.26, rate: 1.0, throttle: 0.3, jitter: 0.08 },
  laserHum: { files: ['laser_hum.mp3'], volume: 0.16, rate: 1.0, throttle: 0.45, jitter: 0.05 },

  // 绝境武器
  heavyMissile: { files: ['heavy_missile.mp3'], volume: 0.5, rate: 1.0, throttle: 0.25 },
  heavyMetalstorm: { files: ['heavy_metalstorm.mp3'], volume: 0.48, rate: 1.0, throttle: 0.25 },
  heavyLasercannon: { files: ['heavy_lasercannon.mp3'], volume: 0.58, rate: 1.0, throttle: 0.25 },
  heavyExplode: { files: ['heavy_explode.mp3'], volume: 0.55, rate: 0.95, throttle: 0.09, jitter: 0.08 },
  heavyExplodeLow: { files: ['heavy_explode_low.mp3'], volume: 0.5, throttle: 0.12 },
  // 命中与击杀
  hitZombie: { files: ['hit_zombie.mp3'], volume: 0.09, rate: 1.25, throttle: 0.06, jitter: 0.15 },
  killZombie: { files: ['kill_zombie_1.mp3', 'kill_zombie_2.mp3'], volume: 0.24, rate: 1.0, throttle: 0.045, jitter: 0.18 },
  pileHit: { files: ['pile_hit.mp3'], volume: 0.1, rate: 1.1, throttle: 0.07, jitter: 0.15 },
};

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private raw = new Map<string, Promise<ArrayBuffer | null>>();
  private buffers = new Map<string, AudioBuffer>();
  private cursors = new Map<string, number>();
  private lastPlay = new Map<string, number>();
  private decoding = false;
  private _muted = false;

  constructor() {
    try {
      this._muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this._muted = false;
    }
    this.preload();
  }

  get muted(): boolean {
    return this._muted;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    try {
      localStorage.setItem(MUTE_KEY, this._muted ? '1' : '0');
    } catch {
      /* 本地存储不可用时只在本次会话生效 */
    }
    return this._muted;
  }

  /** 预取所有音效原始字节（不依赖用户手势）；解码在 unlock 创建 AudioContext 后进行 */
  private preload(): void {
    const files = new Set<string>();
    for (const def of Object.values(DEFS)) for (const f of def.files) files.add(f);
    for (const f of files) {
      const p = fetch(`${AUDIO_DIR}${f}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      this.raw.set(f, p);
    }
  }

  /** 首次用户手势调用：创建/恢复 AudioContext 并开始解码（浏览器自动播放策略所需） */
  unlock(): void {
    if (!this.ctx) {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const AC = w.AudioContext ?? w.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        this.ctx = null;
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      void this.decodeAll();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async decodeAll(): Promise<void> {
    if (this.decoding || !this.ctx) return;
    this.decoding = true;
    const ctx = this.ctx;
    for (const [file, promise] of this.raw) {
      if (this.buffers.has(file)) continue;
      const ab = await promise;
      if (!ab) continue;
      try {
        const buf = await ctx.decodeAudioData(ab.slice(0));
        this.buffers.set(file, buf);
      } catch {
        /* 单个文件解码失败就跳过它，不影响其它音效 */
      }
    }
    this.decoding = false;
  }

  play(name: string, opts: PlayOpts = {}): void {
    if (this._muted) return;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const def = DEFS[name];
    if (!def) return;
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    if (now - last < def.throttle * 1000) return;

    // 多文件变体轮流取；只取已解码的
    let buf: AudioBuffer | undefined;
    const startAt = this.cursors.get(name) ?? 0;
    for (let i = 0; i < def.files.length; i++) {
      const idx = (startAt + i) % def.files.length;
      const b = this.buffers.get(def.files[idx]);
      if (b) {
        buf = b;
        this.cursors.set(name, idx + 1);
        break;
      }
    }
    if (!buf) return;
    this.lastPlay.set(name, now);

    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const jitter = def.jitter ?? 0.04;
    const rate = (def.rate ?? 1) * (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
    src.playbackRate.value = Math.max(0.35, Math.min(3, rate));
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, def.volume * (opts.volume ?? 1)));
    if (opts.pan !== undefined && opts.pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.8, Math.min(0.8, opts.pan));
      src.connect(panner);
      panner.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(master);
    src.start();
  }
}
