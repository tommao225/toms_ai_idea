// 全屏阅读层与图片预览共用的页面滚动锁。
// 用 body 固定定位而不是单改 overflow，兼容 iOS Safari 的滚动锁。
const owners = new Set<string>();
let savedScrollY = 0;

/** 锁定页面滚动；允许叠层（阅读器上再开图片预览），只在第一层加锁。 */
export function lockScroll(owner: string): void {
  if (owners.has(owner)) return;
  owners.add(owner);
  if (owners.size > 1) return;
  savedScrollY = Math.max(0, window.scrollY);
  document.documentElement.classList.add('scroll-locked');
  document.body.classList.add('scroll-locked');
  document.body.style.top = `-${savedScrollY}px`;
}

/** 解除一层的锁；最后一层关闭时滚回原来的位置。 */
export function unlockScroll(owner: string): void {
  if (!owners.delete(owner)) return;
  if (owners.size > 0) return;
  const top = savedScrollY;
  resetLock();
  window.scrollTo({ top, left: 0, behavior: 'instant' });
}

/** 路由切换时清掉残留的锁，旧滚动位置不再恢复（紧接着会回到页首）。 */
export function resetScrollLock(): void {
  owners.clear();
  resetLock();
}

function resetLock(): void {
  savedScrollY = 0;
  document.documentElement.classList.remove('scroll-locked');
  document.body.classList.remove('scroll-locked');
  document.body.style.top = '';
}
