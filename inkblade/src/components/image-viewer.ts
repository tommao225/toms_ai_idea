import { lockScroll, unlockScroll } from './scroll-lock';

const OWNER = 'image-viewer';
const SWIPE_CLOSE_PX = 70;

export const imageViewerHtml = `
  <div class="image-viewer" id="image-viewer" hidden>
    <div class="image-viewer-scrim" data-viewer-close></div>
    <figure class="image-viewer-panel" role="dialog" aria-modal="true" aria-label="图片预览">
      <img id="image-viewer-img" alt="" />
    </figure>
  </div>
`;

export interface ImageViewer {
  open(source: string, alt?: string): void;
  close(): void;
  isOpen(): boolean;
}

/** 绑定当前页面唯一的图片预览层；点空白或 Esc 关闭。 */
export function createImageViewer(signal: AbortSignal): ImageViewer | undefined {
  const viewer = document.querySelector<HTMLElement>('#image-viewer');
  const image = document.querySelector<HTMLImageElement>('#image-viewer-img');
  if (!viewer || !image) return undefined;

  const close = () => {
    viewer.hidden = true;
    image.removeAttribute('src');
    unlockScroll(OWNER);
  };

  const open = (source: string, alt = '') => {
    image.src = source;
    image.alt = alt;
    viewer.hidden = false;
    lockScroll(OWNER);
  };

  // 手机上没有关闭按钮，下滑或上滑一段距离也能退出预览。
  let touchStartY: number | null = null;
  viewer.addEventListener(
    'touchstart',
    (event) => {
      touchStartY = event.touches.length === 1 ? event.touches[0].clientY : null;
    },
    { signal, passive: true },
  );
  viewer.addEventListener(
    'touchend',
    (event) => {
      if (touchStartY === null) return;
      const endY = event.changedTouches[0]?.clientY ?? touchStartY;
      const distance = endY - touchStartY;
      touchStartY = null;
      if (Math.abs(distance) >= SWIPE_CLOSE_PX) close();
    },
    { signal, passive: true },
  );
  viewer.addEventListener(
    'touchcancel',
    () => {
      touchStartY = null;
    },
    { signal, passive: true },
  );

  document.querySelectorAll<HTMLElement>('[data-viewer-close]').forEach((element) => {
    element.addEventListener('click', close, { signal });
  });

  document.addEventListener(
    'keydown',
    (event) => {
      if (viewer.hidden || event.key !== 'Escape') return;
      close();
      event.stopImmediatePropagation();
    },
    { signal },
  );

  return { open, close, isOpen: () => !viewer.hidden };
}

/** 让匹配的图片或卡片打开预览；卡片内部的点击不会触发外层按钮。 */
export function bindImageTriggers(viewer: ImageViewer, selector: string, signal: AbortSignal): void {
  document.querySelectorAll<HTMLElement>(selector).forEach((element) => {
    element.addEventListener(
      'click',
      (event) => {
        const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
        const source = image?.currentSrc || image?.src;
        if (!source) return;
        event.preventDefault();
        event.stopPropagation();
        viewer.open(source, image?.alt ?? '');
      },
      { signal },
    );
  });
}
