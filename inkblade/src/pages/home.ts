import { stats } from '../data';
import { asset, stat } from '../lib/html';
import type { PageResult } from '../router';

export function homePage(): PageResult {
  return {
    title: '影之墨 · 影之刃零书法档案',
    active: 'home',
    html: `
      <section class="hero">
        <div class="hero-bg" style="background-image:url('${asset('game/ui/literature-bg.webp')}')"></div>
        <div class="hero-grain" aria-hidden="true"></div>
        <div class="hero-inner">
          <div class="hero-copy">
            <h1 class="hero-title"><span>影</span><span>之</span><span>墨</span></h1>
            <p class="hero-lede">
              从主标题的刀锋，到村中信札的墨痕；从匾额上的颜体，到石壁间的凿刻。<br />
              这里把散落在游戏里的书写收成一部可翻阅的档案。
            </p>
            <div class="hero-stats">
              ${stat(stats.books, '册书札')}
              ${stat(stats.pages, '页释文')}
              ${stat(stats.places, '处题壁')}
              ${stat(stats.works, '条拓片')}
            </div>
            <div class="hero-actions">
              <a class="button button-primary" href="#/titles">题字</a>
              <a class="button button-primary" href="#/books">书札</a>
              <a class="button button-primary" href="#/places">题壁</a>
              <a class="button button-primary" href="#/hands">字迹</a>
            </div>
          </div>
        </div>
      </section>
    `,
  };
}
