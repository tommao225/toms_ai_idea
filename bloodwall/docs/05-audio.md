# 音效系统与素材

> 项目现在的事实。素材放在 `public/audio/`（随 Vite 构建原样拷进 `dist/audio/`），播放实现只有 `src/audio/sfx.ts`，触发点在 `src/app/game.ts`。取舍见 [`ADR-0048`](../../docs/bloodwall/adr/0048-音效系统与CC0素材.md)。

## 1. 素材来源与许可

- 全部音效来自 **Kenney** 的免费音频包，许可 **CC0 1.0（公有领域）**：可商用、可修改、无需署名（标注作者是礼貌，不是义务）。
  - Sci-fi Sounds、Interface Sounds、Impact Sounds、UI Audio、Digital Audio、RPG Audio — 见 `https://kenney.nl/assets/` 对应页面；本次经 HydeCo 的 EZ-CC0 镜像包（`hydecogames.com/art/sounds`）下载原始 OGG。
- 落盘为 **单声道 44.1 kHz、48 kbps MP3**（`libmp3lame`），34 个文件共约 **124 KB**；长循环素材裁到 0.8–1.2 秒并加短淡出。原始文件名 → 现用文件名的映射与许可说明完整写在 `public/audio/LICENSE.txt`。
- 没有背景音乐；不引入任何外部音频库或在线流媒体。

## 2. 实现（`src/audio/sfx.ts`）

- `Sfx` 类：`preload()` 在页面加载时用 `fetch` 预取全部 `./audio/*.mp3` 为 `ArrayBuffer`；`unlock()` 在**首次用户手势**（`pointerdown` / `keydown`，Game 里用 capture 监听）创建或恢复 `AudioContext`，随后 `decodeAudioData`；`play(name, { volume, rate, pan })` 创建一次性 `AudioBufferSourceNode → (StereoPanner) → Gain → master(0.85) → destination`。
- 自动播放策略：未发生用户手势前不创建 `AudioContext`，因此不会有声音；点击开始游戏或任意按键后解锁。解码完成前点击不会报错（缺 buffer 就跳过）。
- 每个音效一个 `SoundDef`：`files`（多变体轮流取）、`volume`、`rate`、`jitter`（速率随机 ±）、`throttle`（同类最小间隔秒数）。节流是性能与听感的第一道闸：机枪 45 ms、击杀 45 ms、命中 60 ms、激光/火焰持续声 0.3–0.45 s、警报 0.95 s。
- 空间感：`pan` 由事件的世界坐标 `x` 线性映射到 `-0.6…+0.6`；主武器的持续声与爆炸按各自位置声像。
- 静音：`muted` 读 `localStorage['bloodwall_sfx_muted']`（`'1'` 为静音），`toggleMute()` 写回；**开始页左下「音效：开/关」按钮**（`toggleSound`）与**键盘 M** 都可切换，任何页面都生效。静音时 `play()` 直接返回，零开销。
- 声音只在 `mode === 'run'` 的真实战斗与页面操作里触发；标题页的后台 demo 世界不出声。

## 3. 触发映射

| 场景 | 触发方式 | 音效（`play` 名 → 文件） |
|---|---|---|
| 点击按钮 / 选卡 / 摆位 / 加减契约 | `handleAction` 成功分支 | `uiClick`(ui_click)、`uiTick`(ui_tick)、`uiOpen`/`uiClose`(ui_open/ui_close)、`uiBack`(ui_back) |
| 开始游戏 / 迎战 / 战利品确认 / 放位成功 | 同上 | `uiStart`(ui_start)、`uiConfirm`(ui_confirm) |
| 购买（局外 / 商店）、升级、超频、重抽 / 刷新 | 同上（成功才响，失败 `uiError`） | `uiCoin`(ui_coin)、`uiUpgrade`(ui_upgrade)、`uiOverclock`(ui_overclock)、`uiReroll`(ui_reroll)、`uiError`(ui_error) |
| 首领战利品出现 / 波次清空进军需 | `onWaveDone` | `uiLoot`(ui_loot)、`uiWaveClear`(ui_wave_clear) |
| 胜利 / 失守结算 | `finishRun` | `uiVictory`(ui_victory)、`uiDefeat`(ui_defeat) |
| 机枪 / 近防炮 / 霰弹 / 迫击炮开火 | 世界事件 `fire`（`weapons.ts` 每次发射推一条） | `shotMg`(shot_mg_1/2)、`shotCiws`(shot_ciws)、`shotShotgun`(shot_shotgun)、`shotMortar`(shot_mortar) |
| 导弹 / 金属风暴 / 激光炮触发 | 世界事件 `fire`（`heavy: true`，`fireHeavyWith` 推） | `heavyMissile`(heavy_missile)、`heavyMetalstorm`(heavy_metalstorm)、`heavyLasercannon`(heavy_lasercannon) |
| 金属风暴弹幕 / 激光炮 / 激光塔 / 喷火塔持续期间 | `updateLoopSfx` 按 `heavyStrikes` / `weapon.beamOn` 每帧尝试，节流 | 金属风暴复用 `shotMg`（更快更轻）；`laserHum`(laser_hum)；`shotFlamer`(shot_flamer) |
| 爆炸（迫击炮 / 导弹 / 绝境武器） | `explode` 世界事件 | 普通：`mortarBoom`(mortar_boom)；绝境：`heavyExplode`(heavy_explode) + `heavyExplodeLow`(heavy_explode_low) |
| 击杀僵尸 / 普通命中 / 打到尸山 | `hit` 世界事件（`kill` / `zombie` / `pile`） | `killZombie`(kill_zombie_1/2)、`hitZombie`(hit_zombie)、`pileHit`(pile_hit) |
| 墙内僵尸达到失守阈值 | `updateLoopSfx` | `uiAlarm`(ui_alarm) |

## 4. 验收

| 项 | 怎么查 | 通过标准 |
|---|---|---|
| 素材完整性 | `node scripts/check-data.mjs` | `sfx.ts` 里出现的每个 mp3 都在 `public/audio/` 且非空，`LICENSE.txt` 存在并声明 CC0；当前 34 个 mp3 |
| 加载与解锁 | `bw-audio-test.mjs` | 34 个音频请求全部 200；首屏不创建 AudioContext；真实点击后 `ctx.state === 'running'` 且 34 个 buffer 解码完成 |
| 触发 | `bw-audio-test.mjs` / 实战 | 开火、爆炸、击杀、界面动作进入对应 `play`；持续武器只按节流频率调用；无 `pageerror` |
| 静音 | `bw-audio-test.mjs` | 点开始页「音效」按钮或按 M：`muted` 翻转并写入 `bloodwall_sfx_muted`；静音时 `play` 直接返回 |
| 听感 | 实机（桌面 + 手机） | 各武器/爆炸/击杀音量相对平衡、机枪连发不刺耳、静音后完全无声明式的播放；headless 只能验证到调用与解码，音量需实机微调 `SoundDef.volume` |

## 5. 不做

- 不做背景音乐 / 环境循环音乐（竞技与篇幅都优先留给操作反馈）。
- 不自动播放未经用户手势解锁的声音；不使用在线音频 CDN（离线/弱网也能出声，素材随构建发布）。
- 不引入 howler 等音频库；Web Audio 原生够用且可精确节流/声像。
