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
    document.body.classList.remove('viewer-open');
  };

  const open = (source: string, alt = '') => {
    image.src = source;
    image.alt = alt;
    viewer.hidden = false;
    document.body.classList.add('viewer-open');
  };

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
