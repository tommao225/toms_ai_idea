import { hands } from '../data';
import { escapeHtml } from '../lib/html';
import type { PageResult } from '../router';

const FONT_CLASS: Record<string, string> = {
  brush: 'hand-brush',
  cursive: 'hand-cursive',
  serif: 'hand-serif',
  kai: 'hand-kai',
};

export function handsPage(): PageResult {
  return {
    title: '字迹谱 · 影墨',
    active: 'hands',
    html: `
      <section class="page-head page-head-hands">
        <h1>字是人的第二张脸</h1>
        <p class="page-lede">
          游戏没有用一套字体糊弄所有信。文人的小楷、武人的粗笔、媒婆的俗体、药典抄手的隶书，
          各写各的。下面这些字样是按释文重排的示意，不是游戏原迹；看的是差异，不是笔迹鉴定。
        </p>
      </section>

      <section class="hands-grid">
        ${hands
          .map(
            (hand, index) => `
          <article class="hand-card">
            <span class="hand-index">${String(index + 1).padStart(2, '0')}</span>
            <p class="eyebrow">${escapeHtml(hand.script)} · ${hand.confidence === 'documented' ? '有据' : '待考'}</p>
            <blockquote class="${FONT_CLASS[hand.font] ?? 'hand-serif'}">${escapeHtml(hand.sample)}</blockquote>
            <h2>${escapeHtml(hand.name)}</h2>
            <p class="hand-role">${escapeHtml(hand.role)}</p>
            <p class="hand-note">${escapeHtml(hand.note)}</p>
            <a class="text-link" href="#/books/${hand.bookId}">看所属书册 →</a>
          </article>
        `,
          )
          .join('')}
      </section>

      <section class="method-strip">
        <div>
          <p class="eyebrow">读法</p>
          <h2>先看行距，再看收锋</h2>
        </div>
        <p>
          字迹的差别不只在“好看不好看”。写得急的人，行距会挤、墨会重；写惯公文的人，字与字之间留得匀；
          常年抄经的人，起笔稳、收笔轻。把这些放回人物处境里看，字才不只是装饰。
        </p>
      </section>
    `,
  };
}
