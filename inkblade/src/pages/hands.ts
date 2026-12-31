import { getBook, hands } from '../data';
import { bindImageTriggers, createImageViewer, imageViewerHtml } from '../components/image-viewer';
import { asset, escapeHtml } from '../lib/html';
import type { Hand } from '../types';
import type { PageResult } from '../router';

function handFontKeys(hand: Hand): string[] {
  return Array.isArray(hand.font) ? hand.font : [hand.font];
}

// 一张卡一套字体；庞镇那张给了两套，按句交替，用来表现「同一册里几个人各写各的」。
function sampleHtml(hand: Hand): string {
  const keys = handFontKeys(hand);

  if (keys.length === 1) {
    return `<blockquote data-hand="${keys[0]}">${escapeHtml(hand.sample)}</blockquote>`;
  }

  const parts = hand.sample.match(/[^。！？]*[。！？]?/g)?.filter((part) => part.trim()) ?? [hand.sample];
  const spans = parts
    .map((part, index) => `<span style="--hand:'Hand-${keys[index % keys.length]}'">${escapeHtml(part)}</span>`)
    .join('');
  return `<blockquote data-hand="${keys.join(' ')}">${spans}</blockquote>`;
}

/** 字迹样本对应的游戏内书页；找不到时退回文字卡。 */
function handImage(hand: Hand): string | undefined {
  const page = getBook(hand.bookId)?.pages.find((item) => item.no === hand.page);
  return page?.image;
}

export function handsPage(): PageResult {
  const controller = new AbortController();

  return {
    title: '字迹谱 · 影之墨',
    active: 'hands',
    html: `
      <section class="page-head page-head-hands">
        <h1>字里见人</h1>
        <p class="page-lede">
          同是提笔：文人收锋，武人重墨，媒婆写得圆熟，药典抄手一笔不肯苟且。<br />
          字样按释文重排，看的是字背后各人的脾气。
        </p>
      </section>

      <section class="hands-grid">
        ${hands
          .map((hand, index) => {
            const image = handImage(hand);
            return `
          <article class="hand-card" style="--hand:'Hand-${handFontKeys(hand)[0]}'">
            ${
              image
                ? `<figure class="hand-visual">
                     <img src="${asset(image)}" alt="${escapeHtml(hand.name)}的字迹" loading="lazy" />
                   </figure>`
                : ''
            }
            <div class="hand-copy">
              <span class="hand-index">${String(index + 1).padStart(2, '0')}</span>
              <p class="eyebrow">${escapeHtml(hand.script)}</p>
              ${sampleHtml(hand)}
              <h2>${escapeHtml(hand.name)}</h2>
              <p class="hand-role">${escapeHtml(hand.role)}</p>
              <a class="text-link" href="#/books/${hand.bookId}?p=${hand.page}">看所属书册</a>
            </div>
          </article>`;
          })
          .join('')}
      </section>

      ${imageViewerHtml}
    `,
    after: () => {
      const viewer = createImageViewer(controller.signal);
      if (!viewer) return;
      bindImageTriggers(viewer, '.hand-visual', controller.signal);
    },
    cleanup: () => controller.abort(),
  };
}
