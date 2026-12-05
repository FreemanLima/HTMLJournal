// The pomodoro window: focus, short break, and a long break after every fourth round.
// One timer for the whole site. It keeps its end time, so it carries on while she
// journals, and after a reload.

import { h, status } from './util.js';
import { play } from './sounds.js';
import { logFocus } from './tracker.js';

const KEY = 'htmljournal-pomodoro';
const NAMES = { focus: '🍅 focus', short: '☕ short break', long: '🌙 long break' };
const DEFAULT_MINUTES = { focus: 25, short: 5, long: 15 };
const title = document.title;

let state = { phase: 'focus', endsAt: null, left: null, rounds: 0, minutes: DEFAULT_MINUTES };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* a fresh timer */ }

const views = new Set();
let ticker = 0;

const minutesOf = (w) => Object.fromEntries(Object.entries(DEFAULT_MINUTES).map(([k, d]) => {
  const n = Number(String(w[k] ?? '').replace(',', '.'));
  return [k, n > 0 && n <= 600 ? n : d];
}));
const length = (phase = state.phase) => state.minutes[phase] * 60_000;
const remaining = () => (state.endsAt ? Math.max(0, state.endsAt - Date.now()) : state.left ?? length());
const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function set(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* only for this visit */ }
  clearInterval(ticker);
  ticker = state.endsAt ? setInterval(tick, 250) : 0;
  paint();
}

/** On to the next part. A finished focus counts as a round; skipping doesn't. */
function next(finished) {
  const rounds = state.rounds + (finished && state.phase === 'focus' ? 1 : 0);
  const phase = state.phase !== 'focus' ? 'focus' : finished && rounds % 4 === 0 ? 'long' : 'short';
  set({ phase, rounds, endsAt: null, left: null });
}

function tick() {
  if (state.endsAt && Date.now() >= state.endsAt) {
    // another tab may have counted this one already
    try { const kept = JSON.parse(localStorage.getItem(KEY)); if (kept && kept.endsAt !== state.endsAt) { set(kept); return; } } catch { /* carry on */ }
    const was = state.phase;
    if (was === 'focus') logFocus(state.minutes.focus, state.endsAt);
    next(true);
    play('chime');
    status(was === 'focus' ? '🍅 Focus done! Time for a break ♡' : '☕ Break over, ready when you are ♡', true);
  } else paint();
}

function paint() {
  document.title = state.endsAt ? `${clock(remaining())} ${NAMES[state.phase]}` : title;
  for (const v of views) {
    if (v.el.isConnected) { v.shown = true; v.draw(); }
    else if (v.shown) views.delete(v);
    else v.draw();
  }
}

export function pomodoro(w) {
  const minutes = minutesOf(w);
  // new lengths apply at once, unless a part is under way
  if (!state.endsAt && state.left == null) state.minutes = minutes;
  const phase = h('p', { class: 'pomo-phase' });
  const time = h('p', { class: 'pomo-time', role: 'timer' });
  const bar = h('span', {});
  const tomatoes = h('p', { class: 'pomo-rounds', title: 'rounds finished' });
  const go = h('button', { type: 'button', class: 'btn primary', onclick: () => {
    if (state.endsAt) set({ endsAt: null, left: remaining() });
    else {
      const fresh = state.left == null ? minutes : state.minutes;
      set({ minutes: fresh, endsAt: Date.now() + (state.left ?? fresh[state.phase] * 60_000), left: null });
      play('pop');
    }
  } });
  const el = h('div', { class: 'pomo' }, phase, time, h('div', { class: 'pomo-bar' }, bar),
    h('div', { class: 'pomo-buttons' }, go,
      h('button', { type: 'button', class: 'btn small', title: 'Start this part again', onclick: () => set({ endsAt: null, left: null, minutes }) }, '↺'),
      h('button', { type: 'button', class: 'btn small', title: 'Skip to the next part', onclick: () => next(false) }, '⏭')),
    tomatoes);
  const draw = () => {
    el.dataset.phase = state.phase;
    phase.textContent = NAMES[state.phase];
    time.textContent = clock(remaining());
    bar.style.width = `${100 - Math.min(100, remaining() / length() * 100)}%`;
    go.textContent = state.endsAt ? '❚❚ pause' : state.left != null ? '▶ carry on' : '▶ start';
    const lit = state.rounds % 4 || (state.phase === 'long' ? 4 : 0);
    tomatoes.textContent = `${'●'.repeat(lit)}${'○'.repeat(4 - lit)}  ${state.rounds} done`;
  };
  views.add({ el, draw, shown: false });
  draw();
  return el;
}

if (state.endsAt) { ticker = setInterval(tick, 250); }
