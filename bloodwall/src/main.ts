import { Game } from './app/game';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) throw new Error('找不到 #game 画布');
const game = new Game(canvas);
// 调试与冒烟测试用句柄
(window as unknown as { __bloodwall?: Game }).__bloodwall = game;
