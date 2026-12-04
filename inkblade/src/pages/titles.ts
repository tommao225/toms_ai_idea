import titles from '../../data/titles.json';
import { asset, escapeHtml } from '../lib/html';
import type { PageResult } from '../router';

export function titlesPage(): PageResult {
  const controller = new AbortController();
  return {
    title: '题字 · 影墨',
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

      <div class="image-viewer" id="titles-image-viewer" hidden>
        <div class="image-viewer-scrim" data-viewer-close></div>
        <figure class="image-viewer-panel" role="dialog" aria-modal="true" aria-label="图片预览">
          <img id="titles-viewer-img" alt="" />
        </figure>
      </div>
    `,
    after: () => {
      const viewer = document.querySelector<HTMLElement>('#titles-image-viewer');
      const viewerImage = document.querySelector<HTMLImageElement>('#titles-viewer-img');
      if (!viewer || !viewerImage) return;

      const close = () => {
        viewer.hidden = true;
        viewerImage.removeAttribute('src');
        document.body.classList.remove('viewer-open');
      };

      document.querySelectorAll<HTMLElement>('.calligraphy-card, .ending-card').forEach((card) => {
        card.addEventListener('click', () => {
          const image = card.querySelector<HTMLImageElement>('img');
          const source = image?.currentSrc || image?.src;
          if (!source) return;
          viewerImage.src = source;
          viewerImage.alt = image?.alt ?? '';
          viewer.hidden = false;
          document.body.classList.add('viewer-open');
        });
      });
      document.querySelectorAll<HTMLElement>('[data-viewer-close]').forEach((element) => {
        element.addEventListener('click', close);
      });
      document.addEventListener(
        'keydown',
        (event) => {
          if (!viewer.hidden && event.key === 'Escape') close();
        },
        { signal: controller.signal },
      );
    },
    cleanup: () => controller.abort(),
  };
}


