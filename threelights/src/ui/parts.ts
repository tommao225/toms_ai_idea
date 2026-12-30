import type { GameData, Lift } from '../world/types.ts';
import type { FlightEntry } from '../world/timeline.ts';

export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export function btn(action: string, label: string, opts: { value?: string | number; cls?: string; disabled?: boolean } = {}): string {
  const cls = opts.cls ? ` ${opts.cls}` : '';
  const value = opts.value === undefined ? '' : ` data-value="${esc(opts.value)}"`;
  return `<button class="btn${cls}" data-action="${action}"${value}${opts.disabled ? ' disabled' : ''}>${label}</button>`;
}

export function choice(action: string, label: string, value: string, on: boolean): string {
  return `<button class="choice${on ? ' on' : ''}" data-action="${action}" data-value="${esc(value)}">${label}</button>`;
}

export function meter(label: string, value: number, cls = '', suffix = ''): string {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return `<div class="bar-label"><span>${esc(label)}</span><span>${pct}%${suffix ? ' · ' + esc(suffix) : ''}</span></div>
    <div class="bar ${cls}"><i style="width:${pct}%"></i></div>`;
}

export function lamps(lights: boolean[] | null, step: number): string {
  return `<div class="lights">${[0, 1, 2].map((i) => {
    const lit = lights && i < step ? (lights[i] ? ' white' : ' red') : '';
    return `<div class="lamp${lit}"></div>`;
  }).join('')}</div>`;
}

export function kv(label: string, value: unknown): string {
  return `<div class="kv"><span>${esc(label)}</span><span>${esc(value)}</span></div>`;
}

export function panel(title: string, body: string): string {
  return `<div class="panel">${title ? `<h3 style="margin-bottom:6px">${esc(title)}</h3>` : ''}${body}</div>`;
}

export function attemptTable(data: GameData, flight: FlightEntry[], lift: Lift, number: number): string {
  const rows = flight.slice().sort((a, b) => a.weights[lift][number - 1] - b.weights[lift][number - 1]).map((e) => {
    const w = e.weights[lift][number - 1];
    const label = e.isPlayer ? '你 · ' + e.name : (e.legend ? '★ ' : '') + e.name;
    return `<tr class="${e.isPlayer ? 'me' : ''}"><td>${esc(label)}</td><td>${w}kg</td><td>${e.best[lift] ? e.best[lift] + 'kg' : '—'}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>选手</th><th>${esc(data.meet.liftNames[lift])}第${number}把</th><th>最好</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function logList(logs: { text: string; barSpeed: string; feel: string; event: string | null }[]): string {
  return logs.slice(-8).map((l) => `<div class="logline"><b>${esc(l.text)}</b><span>${esc(l.barSpeed)}</span></div>`).join('')
    + logs.slice(-8).filter((l) => l.event).map((l) => `<div class="event">${esc(l.event)}</div>`).join('');
}
