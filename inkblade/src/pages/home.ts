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
              匾额、告示、信札，还有纸船里那几行歪歪扭扭的字。<br />
              游戏里总是匆匆走过，这里替它们停一停。
            </p>
            <div class="hero-stats">
              ${stat(stats.books, '册书札')}
              ${stat(stats.pages, '页释文')}
              ${stat(stats.places, '处题壁')}
              ${stat(stats.works, '条题刻')}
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
