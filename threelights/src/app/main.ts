import type { GameData, GameState, Lift, Ratios } from '../world/types.ts';
import type { Session } from './session.ts';
import type { ArenaScene } from '../render/arena.ts';
import { Arena } from '../render/arena.ts';
import { loadData } from './loader.ts';
import { createSession } from './session.ts';
import { renderScreen } from '../ui/screens.ts';
import { handleOutside } from './flow.ts';
import { beginHold, endHold, handleMeet } from './meet-flow.ts';
import { createAthlete, createGameState, tierById } from '../world/career.ts';
import { initialBodyWeight } from '../world/model.ts';
import { loadGame, saveGame } from '../world/save.ts';
import { makeRng } from '../world/rng.ts';

export interface App {
  data: GameData;
  state: GameState;
  session: Session;
  hasSave: boolean;
  arena: Arena;
  rng: () => number;
  el: { top: HTMLElement; bottom: HTMLElement; toast: HTMLElement };
  render(): void;
  toast(msg: string): void;
  persist(): void;
  schedule(fn: () => void, ms: number): void;
  cancelSchedule(): void;
}

function need<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id) as T | null;
  if (!node) throw new Error(`缺少节点 ${id}`);
  return node;
}

const data = loadData();
const arena = new Arena(need<HTMLCanvasElement>('arena'));
const el = { top: need('top'), bottom: need('bottom'), toast: need('toast') };
const placeholder = createAthlete(data, {
  name: '', height: data.anthropometry.height.default,
  ratios: { ...data.anthropometry.defaultRatios } as Ratios,
  appearance: { skin: 0, hair: 0, kit: 0 },
});
const initial = createGameState(data, placeholder, 1);
initial.phase = 'title';
let timer: number | undefined;
let toastTimer: number | undefined;

const app: App = {
  data,
  state: initial,
  session: createSession(data, initial),
  hasSave: !!loadGame(localStorage, data),
  arena,
  rng: makeRng(1),
  el,
  render() {
    const parts = renderScreen({ data, state: app.state, session: app.session, hasSave: app.hasSave });
    el.top.innerHTML = parts.top;
    el.bottom.innerHTML = parts.bottom;
    updateArena(app);
  },
  toast(msg: string) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), 2300);
  },
  persist() {
    const saved = app.state.phase === 'meet' ? { ...app.state, phase: 'pre' as const } : app.state;
    saveGame(localStorage, saved);
    app.hasSave = true;
  },
  schedule(fn, ms) {
    app.cancelSchedule();
    timer = window.setTimeout(() => { timer = undefined; fn(); app.render(); }, ms);
  },
  cancelSchedule() {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  },
};

function updateArena(a: App): void {
  const { data: d, state: s, session: ses } = a;
  const tier = tierById(d, s.tierId);
  const base: Partial<ArenaScene> = {
    venue: tier.venue, crowd: tier.crowd, tierName: tier.name, banner: '',
    lights: null, lightStep: 0, bend: 0, tremble: 0, flash: 0, failed: false, opp: false, oppOk: true,
    ratios: s.athlete.ratios, height: s.athlete.height, appearance: s.athlete.appearance,
    bodyWeight: s.athlete.bodyWeight, muscle: s.athlete.muscle, name: s.athlete.name,
  };
  if (s.phase === 'title') { a.arena.setScene({ ...base, mode: 'title', phase: 'idle', weight: 0 }); return; }
  if (s.phase === 'create') {
    a.arena.setScene({
      ...base, mode: 'create', phase: 'idle', weight: 0, name: '',
      ratios: ses.create.ratios, height: ses.create.height, appearance: ses.create.appearance,
      bodyWeight: initialBodyWeight(d, ses.create.height),
    });
    return;
  }
  const m = ses.meet;
  if (s.phase === 'meet' && m) {
    const lift = d.meet.lifts[m.liftIdx] as Lift;
    const opp = m.step === 'opponent';
    const h = opp ? hash(m.opponentNote) : 0;
    const phase: ArenaScene['phase'] = opp || m.step === 'lift' ? 'load'
      : m.step === 'grind' ? 'grind'
        : (m.step === 'lights' || m.step === 'attemptResult') ? 'locked' : 'idle';
    a.arena.setScene({
      ...base, mode: 'arena', lift, phase,
      weight: opp ? Number((m.opponentNote.match(/(\d+(?:\.\d+)?)kg/) ?? [0, 0])[1]) : m.weight,
      opp, oppOk: !opp || m.opponentNote.includes('白灯'),
      appearance: opp ? { skin: h % 4, hair: (h >>> 3) % 4, kit: (h >>> 6) % 6 } : s.athlete.appearance,
      bodyWeight: opp ? 82 + (h >>> 9) % 42 : s.athlete.bodyWeight,
      muscle: opp ? 45 + (h >>> 13) % 45 : s.athlete.muscle,
      height: opp ? 166 + (h >>> 5) % 26 : s.athlete.height,
      name: opp ? m.opponentNote.split(' ')[0].replace('★ ', '') : s.athlete.name,
      banner: `${tier.name} · ${d.meet.liftNames[lift]} 第 ${m.number} 把`,
      lights: m.result && (m.step === 'lights' || m.step === 'attemptResult') ? m.result.lights : null,
      lightStep: m.lightStep,
      failed: !!m.result && !m.result.success,
      bend: m.stage ? Math.min(1, m.stage.relativeLoad) * 0.8 : 0.35,
      tremble: m.step === 'grind' ? 0.8 : m.step === 'lift' ? 0.35 : 0,
      flash: m.step === 'attemptResult' && m.result?.success ? 0.8 : 0,
    });
    return;
  }
  a.arena.setScene({
    ...base, mode: s.phase === 'result' ? 'result' : 'arena', phase: 'idle', weight: 0,
    banner: s.phase === 'result' && s.champion ? '谢菲尔德冠军 · 三盏白灯' : '',
    flash: s.phase === 'result' && s.champion ? 0.8 : 0,
  });
}

function hash(text: string): number {
  let h = 7;
  for (const ch of text) h = ((h * 31 + ch.charCodeAt(0)) >>> 0) % 1000003;
  return h;
}

document.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
  if (!target) return;
  const action = target.dataset.action ?? '';
  const value = target.dataset.value ?? '';
  if (handleOutside(app, action, value) || handleMeet(app, action, value)) app.render();
});

document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.input === 'name') { app.session.create.name = t.value; return; }
  const key = t.dataset.slider;
  if (!key) return;
  const c = app.session.create;
  if (key === 'height') c.height = Number(t.value);
  else (c.ratios as any)[key] = Number(t.value);
  el.top.innerHTML = renderScreen({ data, state: app.state, session: app.session, hasSave: app.hasSave }).top;
  const label = t.closest('.slider-row')?.querySelector('b');
  if (label) {
    label.textContent = key === 'height'
      ? `${c.height}cm`
      : `${(c.ratios as any)[key].toFixed(2)} · ${Math.round(c.height * (c.ratios as any)[key])}cm`;
  }
  app.arena.setScene({ mode: 'create', ratios: c.ratios, height: c.height, appearance: c.appearance, bodyWeight: initialBodyWeight(data, c.height) });
});

let holdTimer: number | undefined;
document.addEventListener('pointerdown', (e) => {
  const target = (e.target as HTMLElement).closest('[data-action="grind-hold"]');
  if (!target) return;
  e.preventDefault();
  beginHold(app);
  const m = app.session.meet;
  if (!m) return;
  const max = app.data.meet.grind.maxTicks;
  holdTimer = window.setInterval(() => {
    if (!m.holding) return;
    m.grindTicks = Math.min(max, m.grindTicks + 1);
    const pct = `${(m.grindTicks / max) * 100}%`;
    const fill = el.bottom.querySelector('.grind-fill') as HTMLElement | null;
    const cursor = el.bottom.querySelector('.grind-cursor') as HTMLElement | null;
    if (fill) fill.style.width = pct;
    if (cursor) cursor.style.left = pct;
    if (m.grindTicks >= max) {
      clearInterval(holdTimer); holdTimer = undefined;
      endHold(app); app.render();
    }
  }, app.data.meet.grind.tickMs);
});
document.addEventListener('pointerup', () => {
  if (holdTimer === undefined) return;
  clearInterval(holdTimer); holdTimer = undefined;
  endHold(app);
  app.render();
});

app.render();
if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __arena: Arena }).__arena = arena;
