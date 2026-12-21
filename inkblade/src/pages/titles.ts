import titles from '../../data/titles.json';
import { bindImageTriggers, createImageViewer, imageViewerHtml } from '../components/image-viewer';
import { asset, escapeHtml } from '../lib/html';
import type { PageResult } from '../router';

export function titlesPage(): PageResult {
  const controller = new AbortController();
  return {
    title: '题字 · 影之墨',
    active: 'titles',
    html: `
      <section class="titles-logo">
        <img src="${asset('game/titles/logo/logo-yingzhirenling-hi.webp')}" alt="影之刃零" />
      </section>

      <section class="section titles-gallery">
        <div class="calligraphy-grid">
          ${titles.works
            .map(
              (work) => `
            <figure class="calligraphy-card">
              <img src="${asset(`game/titles/calligraphy/chaptername-${work.id}.webp`)}" alt="${escapeHtml(work.name)}" loading="lazy" />
              <figcaption>
                <strong>${escapeHtml(work.name)}</strong>
              </figcaption>
            </figure>`,
            )
            .join('')}
        </div>
      </section>

      <section class="section titles-moments">
        <div class="section-head">
          <h2>一瞬</h2>
        </div>
        <div class="moment-row">
          ${titles.moments
            .map(
              (moment) => `
            <figure class="calligraphy-card">
              <img src="${asset(`game/titles/moments/moment-${moment.id}.webp`)}" alt="${escapeHtml(moment.name)}" loading="lazy" />
            </figure>`,
            )
            .join('')}
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>落笔即定局</h2>
        </div>
        <div class="ending-row">
          ${titles.endings
            .map(
              (ending) => `
            <figure class="ending-card">
              <img src="${asset(`game/titles/endings/ending-${ending.id}.webp`)}" alt="${escapeHtml(ending.name)}" loading="lazy" />
            </figure>`,
            )
            .join('')}
        </div>
      </section>

      ${imageViewerHtml}
    `,
    after: () => {
      const viewer = createImageViewer(controller.signal);
      if (!viewer) return;
      bindImageTriggers(viewer, '.calligraphy-card, .ending-card', controller.signal);
    },
    cleanup: () => controller.abort(),
  };
}


