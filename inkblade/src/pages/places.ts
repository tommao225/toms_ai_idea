import { places, stats, kindLabels } from '../data';
import { asset, escapeHtml, excerpt } from '../lib/html';
import type { PageResult } from '../router';

export function placesPage(): PageResult {
  return {
    title: '题壁 · 影之墨',
    active: 'places',
    html: `
      <section class="page-head page-head-places">
        <h1>题壁</h1>
        <p class="page-lede">
          门楣上、戏台前、山道旁的石壁上，字比人待得久。<br />
          有些已经释出，有些还空着一方位置。
        </p>
        <div class="page-stats">
          <span><strong>${stats.places}</strong> 处地域</span>
          <span><strong>${stats.works}</strong> 条记录</span>
          <span><strong>${stats.recordedWorks}</strong> 条已释读</span>
        </div>
      </section>

      <section class="catalog">
        <div class="place-grid place-grid-large">
          ${places.map(placeCard).join('')}
        </div>

        <div class="pending-table">
          <div class="pending-head">
            <span>地域</span><span>对联</span><span>匾额</span><span>石刻</span><span>合计</span><span>操作</span>
          </div>
          ${places
            .map((place) => {
              const count = (kind: string) => place.works.filter((work) => work.kind === kind).length;
              const other = place.works.length - count('couplet') - count('plaque');
              return `
                <a class="pending-row" href="#/places/${place.id}">
                  <span>${escapeHtml(place.name)}</span>
                  <span>${count('couplet')}</span>
                  <span>${count('plaque')}</span>
                  <span>${other}</span>
                  <span>${place.works.length}</span>
                  <span>进入</span>
                </a>`;
            })
            .join('')}
        </div>
      </section>
    `,
  };
}

function placeCard(place: (typeof places)[number]): string {
  const kinds = Object.entries(place.works.reduce<Record<string, number>>((map, work) => {
    map[work.kind] = (map[work.kind] ?? 0) + 1;
    return map;
  }, {}));
  return `
    <a class="place-card place-card-large" href="#/places/${place.id}">
      <div class="place-art-wrap">
        <img class="place-art" src="${asset(`game/titles/chapters/chapter-${place.id}.webp`)}" alt="" loading="lazy" />
      </div>
      <div class="place-copy">
        <h2>${escapeHtml(place.name)}</h2>
        <p>${escapeHtml(excerpt(place.summary, 80))}</p>
        <p class="place-counts">
          ${kinds.map(([kind, count]) => `${escapeHtml(kindLabels[kind] ?? kind)} ${count}`).join(' · ')}
        </p>
        <span class="place-more">进入 ${escapeHtml(place.name)}</span>
      </div>
    </a>
  `;
}
