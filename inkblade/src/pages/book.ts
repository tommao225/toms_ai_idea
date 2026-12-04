import { books, getBook } from '../data';
import { asset, escapeHtml, excerpt, paragraphs } from '../lib/html';
import type { PageResult } from '../router';

export function bookPage(id: string): PageResult {
  const book = getBook(id);
  if (!book) {
    return {
      title: '找不到这册 · 影墨',
      active: 'books',
      html: `<section class="page-head"><p class="eyebrow">阙</p><h1>找不到这册</h1><p class="page-lede">可能链接有误。回到 <a class="text-link" href="#/books">书札总览</a>。</p></section>`,
    };
  }

  const index = books.findIndex((item) => item.id === book.id) + 1;
  const controller = new AbortController();

  return {
    title: `${book.title} · 影墨`,
    active: 'books',
    html: `
      <section class="book-hero">
        <div class="book-hero-art">
          ${book.coverImage ? `<img class="book-hero-page" src="${asset(book.coverImage)}" alt="${escapeHtml(book.title)}${book.coverKind === 'book' ? '书册图样' : '书页'}" />` : '<div class="book-hero-fallback" aria-hidden="true"></div>'}
          <span class="book-hero-index">第 ${String(index).padStart(2, '0')} 册</span>
        </div>
        <div class="book-hero-copy">
          <h1>${escapeHtml(book.title)}</h1>
          <p class="book-sub">${escapeHtml(book.summary)}</p>
          ${book.gameDescription ? `<p class="game-desc">${escapeHtml(book.gameDescription)}</p>` : ''}
        </div>
      </section>

      <section class="pages-section">
        <div class="section-head section-head-row">
          <div>
            <h2>${book.pageCount} 页</h2>
          </div>
        </div>
        <ol class="page-list">
          ${book.pages
            .map(
              (page, pageIndex) => `
            <li>
              <button type="button" class="page-row" data-index="${pageIndex}">
                <span class="page-no">${String(page.no).padStart(2, '0')}</span>
                <span class="page-main">
                  ${page.image ? `<img class="page-thumb" src="${asset(page.image)}" alt="" loading="lazy" />` : ''}
                  <span class="page-main-text">
                    <strong>${escapeHtml(page.title)}</strong>
                    <span>${escapeHtml(page.region)}${page.body ? '' : ' · 正文待补'}</span>
                  </span>
                </span>
                <span class="page-excerpt">${escapeHtml(excerpt(page.body, 40) || '—')}</span>
                <span class="page-read">阅读</span>
              </button>
            </li>`,
            )
            .join('')}
        </ol>
      </section>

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

      <div class="image-viewer" id="image-viewer" hidden>
        <div class="image-viewer-scrim" data-viewer-close></div>
        <figure class="image-viewer-panel" role="dialog" aria-modal="true" aria-label="图片预览">
          <img id="image-viewer-img" alt="" />
        </figure>
      </div>
    `,
    after: () => {
      const reader = document.querySelector<HTMLElement>('#reader');
      const title = document.querySelector<HTMLElement>('#reader-title');
      const text = document.querySelector<HTMLElement>('#reader-text');
      const region = document.querySelector<HTMLElement>('#reader-region');
      const count = document.querySelector<HTMLElement>('#reader-count');
      const pageLabel = document.querySelector<HTMLElement>('#reader-page');
      const imageWrap = document.querySelector<HTMLElement>('#reader-image-wrap');
      const image = document.querySelector<HTMLImageElement>('#reader-image');
      const viewer = document.querySelector<HTMLElement>('#image-viewer');
      const viewerImage = document.querySelector<HTMLImageElement>('#image-viewer-img');
      if (!reader || !title || !text || !region || !count || !pageLabel || !imageWrap || !image || !viewer || !viewerImage) {
        return;
      }

      const openViewer = (source: string, alt: string) => {
        viewerImage.src = source;
        viewerImage.alt = alt;
        viewer.hidden = false;
        document.body.classList.add('viewer-open');
      };

      const closeViewer = () => {
        viewer.hidden = true;
        viewerImage.removeAttribute('src');
        document.body.classList.remove('viewer-open');
      };

      let current = 0;
      let body = '';

      const renderText = () => {
        text.innerHTML = body
          ? paragraphs(body)
          : '<p class="reader-empty">这一页的正文尚未补入。可以先看页名与地域，或到考据页查看补录方法。</p>';
      };

      const open = (index: number) => {
        current = (index + book.pages.length) % book.pages.length;
        const page = book.pages[current];
        title.textContent = page.title;
        region.textContent = `${page.region} · 第 ${page.no} 页`;
        count.textContent = `${book.title} · ${current + 1} / ${book.pages.length}`;
        pageLabel.textContent = `${current + 1} / ${book.pages.length}`;
        body = page.body ?? '';
        const imageSource = page.image ?? book.coverImage;
        if (imageSource) {
          image.src = asset(imageSource);
          image.alt = page.image ? `${page.title}书页` : `${book.title}书册封面`;
          imageWrap.hidden = false;
        } else {
          image.removeAttribute('src');
          image.alt = '';
          imageWrap.hidden = true;
        }
        renderText();
        reader.hidden = false;
        document.body.classList.add('reader-open');
        document.querySelector<HTMLButtonElement>('.reader-close')?.focus();
      };

      const close = () => {
        reader.hidden = true;
        document.body.classList.remove('reader-open');
        closeViewer();
      };

      document.querySelectorAll<HTMLButtonElement>('.page-row').forEach((button) => {
        button.addEventListener('click', () => open(Number(button.dataset.index ?? 0)));
      });
      document.querySelectorAll<HTMLElement>('[data-close]').forEach((element) => {
        element.addEventListener('click', close);
      });
      document.querySelectorAll<HTMLElement>('[data-viewer-close]').forEach((element) => {
        element.addEventListener('click', closeViewer);
      });
      document.querySelectorAll<HTMLImageElement>('.book-hero-page, .page-thumb').forEach((thumb) => {
        thumb.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          const source = thumb.currentSrc || thumb.src;
          if (source) openViewer(source, thumb.alt || '书页大图');
        });
      });
      image.addEventListener('click', () => {
        const source = image.currentSrc || image.src;
        if (source) openViewer(source, image.alt || '书页大图');
      });
      document.querySelector('#reader-prev')?.addEventListener('click', () => open(current - 1));
      document.querySelector('#reader-next')?.addEventListener('click', () => open(current + 1));
      document.addEventListener(
        'keydown',
        (event) => {
          if (!viewer.hidden && event.key === 'Escape') {
            closeViewer();
            return;
          }
          if (reader.hidden) return;
          if (event.key === 'Escape') close();
          if (event.key === 'ArrowLeft') open(current - 1);
          if (event.key === 'ArrowRight') open(current + 1);
        },
        { signal: controller.signal },
      );
    },
    cleanup: () => controller.abort(),
  };
}


