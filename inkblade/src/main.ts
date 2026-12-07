import './styles/index.css';
import brushUrl from './assets/fonts/DuiJiuDangGeXingShu-subset.woff2?url';
import textUrl from './assets/fonts/MaShanZheng-subset.woff2?url';
import { asset } from './lib/html';
import { startRouter } from './router';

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
`;
document.head.append(fontStyle);
const paperUrl = new URL(asset('game/ui/paper.webp'), document.baseURI).href;
document.documentElement.style.setProperty('--paper-image', `url("${paperUrl}")`);

startRouter();
