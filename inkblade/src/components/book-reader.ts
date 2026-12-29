import { asset, paragraphs } from '../lib/html';
import type { Book } from '../types';
import type { ImageViewer } from './image-viewer';
import { lockScroll, unlockScroll } from './scroll-lock';

const OWNER = 'book-reader';

export const bookReaderHtml = `
  <div class="reader" id="reader" hidden>
    <div class="reader-scrim" data-close></div>
    <article class="reader-panel" role="dialog" aria-modal="true" aria-labelledby="reader-title">
      <header class="reader-bar">
        <span class="reader-count" id="reader-count"></span>
        <div class="reader-tools">
          <button type="button" class="reader-close" data-close aria-label="合上">合上</button>
        </div>
      </header>
      <div class="reader-body" id="reader-body">
        <p class="reader-kicker" id="reader-region"></p>
        <h2 id="reader-title"></h2>
        <div class="reader-content">
          <figure class="reader-page-image" id="reader-image-wrap" hidden>
            <img id="reader-image" alt="" />
          </figure>
          <div class="reader-text" id="reader-text"></div>
        </div>
      </div>
      <nav class="reader-nav" aria-label="翻页">
        <button type="button" id="reader-prev">← 上一页</button>
        <span id="reader-page"></span>
        <button type="button" id="reader-next">下一页 →</button>
      </nav>
    </article>
  </div>
`;

/** 绑定当前册的阅读器；页面结构由 bookReaderHtml 提供。 */
export function createBookReader(book: Book, viewer: ImageViewer, signal: AbortSignal): (() => void) | undefined {
  const reader = document.querySelector<HTMLElement>('#reader');
  const title = document.querySelector<HTMLElement>('#reader-title');
  const text = document.querySelector<HTMLElement>('#reader-text');
  const region = document.querySelector<HTMLElement>('#reader-region');
  const count = document.querySelector<HTMLElement>('#reader-count');
  const pageLabel = document.querySelector<HTMLElement>('#reader-page');
  const imageWrap = document.querySelector<HTMLElement>('#reader-image-wrap');
  const image = document.querySelector<HTMLImageElement>('#reader-image');
  if (!reader || !title || !text || !region || !count || !pageLabel || !imageWrap || !image) {
    return undefined;
  }

  let current = 0;
  let body = '';

  const close = () => {
    reader.hidden = true;
    unlockScroll(OWNER);
    viewer.close();
  };

  const renderText = () => {
    text.innerHTML = body
      ? paragraphs(body)
      : '<p class="reader-empty">这一页的正文尚未补入。</p>';
  };

  const showImage = (source: string | null | undefined, pageTitle: string) => {
    if (!source) {
      image.removeAttribute('src');
      image.alt = '';
      imageWrap.hidden = true;
      return;
    }
    image.src = asset(source);
    image.alt = pageTitle;
    imageWrap.hidden = false;
  };

  const open = (index: number) => {
    current = (index + book.pages.length) % book.pages.length;
    const page = book.pages[current];
    title.textContent = page.title;
    region.textContent = `${page.region} · 第 ${page.no} 页`;
    count.textContent = `${book.title} · ${current + 1} / ${book.pages.length}`;
    pageLabel.textContent = `${current + 1} / ${book.pages.length}`;
    body = page.body ?? '';
    showImage(page.image ?? book.coverImage, `${page.title}书页`);
    renderText();
    reader.hidden = false;
    lockScroll(OWNER);
    document.querySelector<HTMLButtonElement>('.reader-close')?.focus();
  };

  document.querySelectorAll<HTMLButtonElement>('.page-row').forEach((button) => {
    button.addEventListener('click', () => open(Number(button.dataset.index ?? 0)), { signal });
  });
  document.querySelectorAll<HTMLElement>('[data-close]').forEach((element) => {
    element.addEventListener('click', close, { signal });
  });
  image.addEventListener(
    'click',
    () => {
      const source = image.currentSrc || image.src;
      if (source) viewer.open(source, image.alt);
    },
    { signal },
  );
  document.querySelector('#reader-prev')?.addEventListener('click', () => open(current - 1), { signal });
  document.querySelector('#reader-next')?.addEventListener('click', () => open(current + 1), { signal });
  document.addEventListener(
    'keydown',
    (event) => {
      if (reader.hidden) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') open(current - 1);
      if (event.key === 'ArrowRight') open(current + 1);
    },
    { signal },
  );

  return close;
}

