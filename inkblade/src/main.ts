import './styles/index.css';
import brushUrl from './assets/fonts/DuiJiuDangGeXingShu-subset.woff2?url';
import textUrl from './assets/fonts/MaShanZheng-subset.woff2?url';
import steleUrl from './assets/fonts/HYXingKaiJian.ttf?url';
import handSongfu from './assets/fonts/hand-songfu.woff2?url';
import handAhui from './assets/fonts/hand-ahui.woff2?url';
import handMatchmaker from './assets/fonts/hand-matchmaker.woff2?url';
import handPengmeng from './assets/fonts/hand-pengmeng.woff2?url';
import handMojizi from './assets/fonts/hand-mojizi.woff2?url';
import handQixiao from './assets/fonts/hand-qixiao.woff2?url';
import handChenhutou from './assets/fonts/hand-chenhutou.woff2?url';
import handPangzhenA from './assets/fonts/hand-pangzhen-a.woff2?url';
import handPangzhenB from './assets/fonts/hand-pangzhen-b.woff2?url';
import { asset } from './lib/html';
import { startRouter } from './router';

// 字迹页一张卡一套字体，家族名统一 Hand-<key>，和数据里的 font 字段对应。
const handFaces: Array<[string, string]> = [
  ['Hand-songfu', handSongfu],
  ['Hand-ahui', handAhui],
  ['Hand-matchmaker', handMatchmaker],
  ['Hand-pengmeng', handPengmeng],
  ['Hand-mojizi', handMojizi],
  ['Hand-qixiao', handQixiao],
  ['Hand-chenhutou', handChenhutou],
  ['Hand-pangzhen-a', handPangzhenA],
  ['Hand-pangzhen-b', handPangzhenB],
];

const handFaceCss = handFaces
  .map(
    ([family, url]) =>
      `@font-face { font-family: '${family}'; src: url('${url}') format('woff2'); font-display: swap; font-weight: 400; }`,
  )
  .join('\n');

const fontStyle = document.createElement('style');
fontStyle.textContent = `
  @font-face {
    font-family: 'DuiJiuDangGeXingShu';
    src: url('${brushUrl}') format('woff2');
    font-display: swap;
    font-weight: 400;
  }
  @font-face {
    font-family: 'Ma Shan Zheng';
    src: url('${textUrl}') format('woff2');
    font-display: swap;
    font-weight: 400;
  }
  @font-face {
    font-family: 'HYXingKaiJian';
    src: url('${steleUrl}') format('truetype');
    font-display: swap;
    font-weight: 400;
  }
  ${handFaceCss}
`;
document.head.append(fontStyle);
const paperUrl = new URL(asset('game/ui/paper.webp'), document.baseURI).href;
document.documentElement.style.setProperty('--paper-image', `url("${paperUrl}")`);

startRouter();
