import { Game } from './app/game';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) throw new Error('找不到 #game 画布');
const game = new Game(canvas);
// 调试与冒烟测试用句柄
(window as unknown as { __bloodwall?: Game }).__bloodwall = game;

// ── 移动端横屏页面的浏览器手势收口 ──
// 长按菜单、双击放大、iOS 捏合手势都不应打断操作（按钮点击仍走 pointer 事件）
const swallow = (e: Event): void => {
  e.preventDefault();
};
canvas.addEventListener('contextmenu', swallow);
canvas.addEventListener('dblclick', swallow);
canvas.addEventListener('gesturestart', swallow as EventListener);
document.addEventListener('contextmenu', swallow);
document.addEventListener('gesturestart', swallow as EventListener);
document.addEventListener('selectstart', swallow);

// 竖屏引导页的「进入全屏」：支持时请求全屏并尝试锁定横屏；浏览器不允许全屏（如 iPhone Safari）则按钮改为直接提示手动横放
const rotateBtn = document.getElementById('rotate-btn') as HTMLButtonElement | null;
rotateBtn?.addEventListener('click', () => {
  void (async () => {
    let full = !!document.fullscreenElement;
    try {
      if (!full) {
        const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
        if (root.requestFullscreen) await root.requestFullscreen();
        else root.webkitRequestFullscreen?.();
        full = !!document.fullscreenElement;
      }
    } catch {
      full = false;
    }
    if (!full) {
      rotateBtn.textContent = '请直接横放设备';
      rotateBtn.disabled = true;
      rotateBtn.style.opacity = '0.7';
      return;
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      await orientation?.lock?.('landscape');
    } catch {
      /* 不支持方向锁定时忽略：已全屏，横放设备即可 */
    }
  })();
});
