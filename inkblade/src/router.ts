import { layout } from './components/layout';
import { aboutPage } from './pages/about';
import { bookPage } from './pages/book';
import { booksPage } from './pages/books';
import { handsPage } from './pages/hands';
import { homePage } from './pages/home';
import { placePage } from './pages/place';
import { placesPage } from './pages/places';
import { titlesPage } from './pages/titles';

export interface PageResult {
  html: string;
  title: string;
  active: string;
  after?: () => void;
  cleanup?: () => void;
}

let cleanup: (() => void) | undefined;

export function parseHash(): { path: string; query: URLSearchParams } {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  return {
    path: pathPart.startsWith('/') ? pathPart : `/${pathPart}`,
    query: new URLSearchParams(queryPart),
  };
}

export function startRouter(): void {
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
}

function renderRoute(): void {
  cleanup?.();
  cleanup = undefined;

  const { path, query } = parseHash();
  const result = route(path, query);
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) return;

  root.innerHTML = layout(result.html, result.active);
  document.title = result.title;
  result.after?.();
  cleanup = result.cleanup;

  initHeader();
  window.scrollTo(0, 0);
}

function route(path: string, query: URLSearchParams): PageResult {
  if (path === '/' || path === '') return homePage();
  if (path === '/titles') return titlesPage();
  if (path === '/books') return booksPage(query);
  if (path === '/places') return placesPage();
  if (path === '/hands') return handsPage();
  if (path === '/about') return aboutPage();

  const book = path.match(/^\/books\/([^/]+)$/);
  if (book) return bookPage(decodeURIComponent(book[1]), query.get('p'));

  const place = path.match(/^\/places\/([^/]+)$/);
  if (place) return placePage(decodeURIComponent(place[1]));

  return notFound();
}

function notFound(): PageResult {
  return {
    title: '迷路 · 影之墨',
    active: '',
    html: `
      <section class="page-head not-found">
        <p class="eyebrow">404</p>
        <h1>这一页没有字</h1>
        <p class="page-lede">也许是链接旧了，也许这一册还没轮到被收进来。</p>
        <p><a class="button button-primary" href="#/">回到卷首</a></p>
      </section>
    `,
  };
}

function initHeader(): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  const button = document.querySelector<HTMLButtonElement>('.menu-toggle');
  if (!header || !button) return;

  button.addEventListener('click', () => {
    const open = header.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
  });

  document.querySelectorAll<HTMLElement>('.site-nav a').forEach((link) => {
    link.addEventListener('click', () => {
      header.classList.remove('is-open');
      button.setAttribute('aria-expanded', 'false');
    });
  });
}

