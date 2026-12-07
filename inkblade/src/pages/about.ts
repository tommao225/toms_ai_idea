import { escapeHtml } from '../lib/html';
import type { PageResult } from '../router';

const SOURCES = [
  {
    label: '影之刃零书籍全收集：22 册 218 页',
    url: 'https://www.phantombladezero.space/zh/books',
  },
  {
    label: '《影之刃零》四个字是怎么写出来的？',
    url: 'https://mp.weixin.qq.com/s/_8bc6wP7wI4Mv2YXKk-02A',
  },
  {
    label: '把书法做成叙事（下篇）',
    url: 'https://mp.weixin.qq.com/s/_F5ta-2F6HYV7Ozabl3Icw',
  },
  {
    label: '央美团队为《影之刃零》创作九幅山水舆图',
    url: 'https://dzrb.dzng.com/general/1/DZHN904094QDTIZELENT',
  },
  {
    label: 'NGA：影之刃零这个书法好像有点东西',
    url: 'https://ngabbs.com/read.php?tid=47864756',
  },
];

export function aboutPage(): PageResult {
  return {
    title: '版权与参考 · 影之墨',
    active: 'about',
    html: `
      <section class="page-head page-head-about">
        <h1>版权说明</h1>
      </section>

      <section class="about-grid">
        <div class="about-block about-wide">
          <p>《影之刃零》及其游戏素材版权归灵游坊（S-GAME）所有。本站为非商业粉丝项目，与官方无关联；只使用低分辨率局部，不提供原图下载。</p>
          <p>收到权利人通知即下架相关素材。权利人可通过项目仓库的 issue 联系。</p>
        </div>
      </section>

      <section class="sources">
        <div class="section-head">
          <h2>主要参考</h2>
        </div>
        <ol class="source-list">
          ${SOURCES.map(
            (source) => `
            <li>
              <a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)}</a>
            </li>`,
          ).join('')}
        </ol>
      </section>
    `,
  };
}
