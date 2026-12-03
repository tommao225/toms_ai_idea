import { getPlace, kindLabels, statusLabels } from '../data';
import { asset, escapeHtml, seal } from '../lib/html';
import type { PlaceWork } from '../types';
import type { PageResult } from '../router';

export function placePage(id: string): PageResult {
  const place = getPlace(id);
  if (!place) {
    return {
      title: '找不到这处 · 影墨',
      active: 'places',
      html: `<section class="page-head"><p class="eyebrow">阙</p><h1>找不到这处</h1><p class="page-lede">回到 <a class="text-link" href="#/places">题壁总览</a>。</p></section>`,
    };
  }

  const kinds = [...new Set(place.works.map((work) => work.kind))];

  return {
    title: `${place.name} · 题壁 · 影墨`,
    active: 'places',
    html: `
      <section class="place-hero">
        <div class="place-hero-art">
          <img src="${asset(`game/titles/chapters/chapter-${place.id}.webp`)}" alt="" />
        </div>
        <div class="place-hero-copy">
          <p class="eyebrow"><a href="#/places">题壁</a> / 地域</p>
          <h1>${escapeHtml(place.name)}</h1>
          <p class="page-lede">${escapeHtml(place.summary)}</p>
          <div class="place-tally">
            ${kinds
              .map((kind) => {
                const count = place.works.filter((work) => work.kind === kind).length;
                return `<span><strong>${count}</strong>${escapeHtml(kindLabels[kind] ?? kind)}</span>`;
              })
              .join('')}
            <span><strong>${place.works.length}</strong>合计</span>
          </div>
        </div>
      </section>

      <section class="catalog">
        <div class="catalog-tools">
          <div class="filter-group" id="work-filter" aria-label="按类型筛选">
            <button type="button" class="chip is-active" data-kind="全部">全部</button>
            ${kinds
              .map(
                (kind) =>
                  `<button type="button" class="chip" data-kind="${escapeHtml(kind)}">${escapeHtml(kindLabels[kind] ?? kind)}</button>`,
              )
              .join('')}
          </div>
          <p class="catalog-meta inline" id="work-count">${place.works.length} 条</p>
        </div>

        <div class="work-list" id="work-list">
          ${place.works.map(workCard).join('')}
        </div>
        <p class="empty" id="work-empty" hidden>这一类还没有记录。</p>
      </section>
    `,
    after: () => {
      const list = document.querySelector<HTMLElement>('#work-list');
      const count = document.querySelector<HTMLElement>('#work-count');
      const empty = document.querySelector<HTMLElement>('#work-empty');
      const chips = [...document.querySelectorAll<HTMLButtonElement>('#work-filter .chip')];
      if (!list || !count || !empty) return;
      chips.forEach((chip) => {
        chip.addEventListener('click', () => {
          const kind = chip.dataset.kind ?? '全部';
          chips.forEach((item) => item.classList.toggle('is-active', item === chip));
          let visible = 0;
          for (const card of list.querySelectorAll<HTMLElement>('.work-card')) {
            const matches = kind === '全部' || card.dataset.kind === kind;
            card.hidden = !matches;
            if (matches) visible += 1;
          }
          count.textContent = `${visible} 条`;
          empty.hidden = visible !== 0;
        });
      });
    },
  };
}

function workCard(work: PlaceWork): string {
  const status = statusLabels[work.transcriptionStatus] ?? work.transcriptionStatus;
  const kind = kindLabels[work.kind] ?? work.kind;
  const lines = (work.transcription ?? '').split('\n').filter(Boolean);
  const longest = Math.max(0, ...lines.map((line) => [...line.trim()].length));
  const textSize = longest ? Math.max(13, Math.min(19, Math.floor(500 / longest))) : 19;
  return `
    <article class="work-card ${work.image ? 'has-image' : 'is-text-only'}" data-kind="${escapeHtml(work.kind)}">
      ${
        work.image
          ? `<div class="work-visual"><img src="${asset(work.image)}" alt="${escapeHtml(work.title)}" loading="lazy" /></div>`
          : ''
      }
      <div class="work-copy">
        <p class="eyebrow">${escapeHtml(kind)} · ${escapeHtml(status)}</p>
        <h2>${escapeHtml(work.title)}</h2>
        <p class="work-location">${escapeHtml(work.location)} · ${escapeHtml(work.carrier)}${
          work.instances ? ` · 同文 ${work.instances} 处` : ''
        }</p>
        <blockquote class="work-text" style="font-size:${textSize}px">${
          work.transcription
            ? escapeHtml(work.transcription)
            : work.transcriptionStatus === 'pending'
              ? '联文待录。'
              : '释文待补。'
        }</blockquote>
        <p class="work-note">${escapeHtml(work.note)}</p>
      </div>
    </article>
  `;
}
