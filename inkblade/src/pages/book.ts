import { books, getBook } from '../data';
import { bookReaderHtml, createBookReader } from '../components/book-reader';
import { bindImageTriggers, createImageViewer, imageViewerHtml } from '../components/image-viewer';
import { asset, escapeHtml, excerpt } from '../lib/html';
import type { PageResult } from '../router';

// 从字迹页点进来时带 ?p=<页号>，滚到那一行并闪两下。
function highlightPage(focusPage?: string | null): void {
  if (!focusPage) return;
  const no = Number.parseInt(focusPage, 10);
  if (Number.isNaN(no)) return;

  const row = document.querySelector<HTMLElement>(`.page-row[data-no="${no}"]`);
  if (!row) return;

  requestAnimationFrame(() => {
    const top = row.getBoundingClientRect().top + window.scrollY - 140;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
    row.classList.add('is-flash');
    row.addEventListener('animationend', () => row.classList.remove('is-flash'), { once: true });
  });
}

export function bookPage(id: string, focusPage?: string | null): PageResult {
  const book = getBook(id);
  if (!book) {
    return {
      title: '找不到这册 · 影之墨',
      active: 'books',
      html: `<section class="page-head"><p class="eyebrow">阙</p><h1>找不到这册</h1><p class="page-lede">可能链接有误。回到 <a class="text-link" href="#/books">书札总览</a>。</p></section>`,
    };
  }

  const index = books.findIndex((item) => item.id === book.id) + 1;
  const controller = new AbortController();

  return {
    title: `${book.title} · 影之墨`,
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
              <button type="button" class="page-row" data-index="${pageIndex}" data-no="${page.no}">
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

      ${bookReaderHtml}
      ${imageViewerHtml}
    `,
    after: () => {
      const viewer = createImageViewer(controller.signal);
      if (!viewer) return;
      bindImageTriggers(viewer, '.book-hero-page, .page-thumb', controller.signal);
      createBookReader(book, viewer, controller.signal);
      highlightPage(focusPage);
    },
    cleanup: () => controller.abort(),
  };
}
