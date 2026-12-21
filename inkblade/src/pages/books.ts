import { books, stats } from '../data';
import { asset, escapeHtml, excerpt, seal, verticalChars } from '../lib/html';
import type { PageResult } from '../router';

export function booksPage(query: URLSearchParams): PageResult {
  const initialQuery = query.get('q') ?? '';

  return {
    title: '书札 · 影之墨',
    active: 'books',
    html: `
      <section class="page-head page-head-books">
        <h1>江湖故事</h1>
        <p class="page-lede">
          信、案卷、药典、发愿文，都是有人一笔一笔写下的。<br />
          字迹各不一样，说话的口气也不肯统一；这里按册收着，缺的页先空着。
        </p>
        <div class="page-stats">
          <span><strong>${stats.translated}</strong> 页已释文</span>
          <span><strong>${stats.pages - stats.translated}</strong> 页待补</span>
          <span><strong>${stats.books}</strong> 册</span>
        </div>
      </section>

      <section class="catalog">
        <div class="catalog-tools catalog-tools-search">
          <label class="search">
            <span>检索</span>
            <input id="book-search" type="search" value="${escapeHtml(initialQuery)}" placeholder="册名、页名、字迹……" autocomplete="off" />
          </label>
          <p class="catalog-meta inline" id="book-count">${stats.books} 册</p>
        </div>

        <div class="book-grid" id="book-grid">
          ${books.map(bookCard).join('')}
        </div>

        <p class="empty" id="book-empty" hidden>没有匹配的册。换个词试试。</p>
      </section>
    `,
    after: () => {
      const grid = document.querySelector<HTMLElement>('#book-grid');
      const search = document.querySelector<HTMLInputElement>('#book-search');
      const count = document.querySelector<HTMLElement>('#book-count');
      const empty = document.querySelector<HTMLElement>('#book-empty');
      if (!grid || !search || !count || !empty) return;

      const apply = () => {
        const term = search.value.trim().toLowerCase();
        let visible = 0;
        for (const card of grid.querySelectorAll<HTMLElement>('.book-card')) {
          const matches = !term || (card.dataset.search ?? '').includes(term);
          card.hidden = !matches;
          if (matches) visible += 1;
        }
        count.textContent = `${visible} 册`;
        empty.hidden = visible !== 0;
        const suffix = term ? `?q=${encodeURIComponent(term)}` : '';
        history.replaceState(null, '', `#/books${suffix}`);
      };

      search.addEventListener('input', apply);
      apply();
    },
  };
}

function bookCard(book: (typeof books)[number]): string {
  const search = [
    book.title,
    book.category,
    book.hand,
    book.script ?? '',
    ...book.pages.map((page) => page.title),
    ...book.regions,
  ]
    .join(' ')
    .toLowerCase();
  return `
    <a class="book-card book-card-large"
       href="#/books/${book.id}"
       data-search="${escapeHtml(search)}">
      ${seal(book.seal)}
      <span class="book-card-index">${String(books.indexOf(book) + 1).padStart(2, '0')}</span>
      ${book.coverImage ? `<img class="book-card-art" src="${asset(book.coverImage)}" alt="" loading="lazy" />` : ''}
      <h3 class="vertical-title-small">${verticalChars(book.title)}</h3>
      <div class="book-card-body">
        <p class="book-card-meta">${escapeHtml(book.category)} · ${book.pageCount} 页</p>
        <p class="book-card-excerpt">${escapeHtml(excerpt(book.pages.find((page) => page.body)?.body ?? book.summary, 58))}</p>
        <p class="book-card-hand">${escapeHtml(book.hand)} · ${escapeHtml(book.script ?? '书体待考')}</p>
      </div>
      <span class="book-card-more">展册 →</span>
    </a>
  `;
}
