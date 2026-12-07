import { escapeHtml } from '../lib/html';

const NAV = [
  { href: '#/', label: '卷首', key: 'home' },
  { href: '#/titles', label: '题字', key: 'titles' },
  { href: '#/books', label: '书札', key: 'books' },
  { href: '#/places', label: '题壁', key: 'places' },
  { href: '#/hands', label: '字迹', key: 'hands' },
];

export function layout(content: string, active: string): string {
  return `
    ${header(active)}
    <main id="main">${content}</main>
    ${footer()}
  `;
}

export function header(active: string): string {
  const links = NAV.map(
    (item) => `
      <a class="nav-link ${item.key === active ? 'is-active' : ''}" href="${item.href}">
        ${escapeHtml(item.label)}
      </a>`,
  ).join('');

  return `
    <header class="site-header">
      <a class="brand" href="#/" aria-label="影之墨，回到卷首">
        <span class="seal brand-seal" aria-hidden="true">影</span>
        <span class="brand-text">
          <strong>影之墨</strong>
          <small>影之刃零 · 书法档案</small>
        </span>
      </a>
      <nav class="site-nav" aria-label="主导航">${links}</nav>
      <div class="header-meta">
        <span class="header-tag">非官方</span>
        <button class="menu-toggle" type="button" aria-label="展开导航" aria-expanded="false">
          <span></span><span></span>
        </button>
      </div>
    </header>
  `;
}

export function footer(): string {
  return `
    <footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-note">
          <p>非官方粉丝项目，非商业用途；详见<a class="text-link" href="#/about">考据与版权</a>。游戏素材版权归灵游坊所有，本站只使用低清局部，收到通知即下架。</p>
          <p>《影之刃零》Phantom Blade Zero © S-GAME. 本站与灵游坊无关联。</p>
        </div>
      </div>
    </footer>
  `;
}
