// The tracker window: focus rounds, mood and movement for every day, and a
// "wrapped" recap of a month or a year. There is only ever one.
// Stored in the 'settings' store: { id: 'tracker', kind: 'tracker',
//   days: { 'YYYY-MM-DD': { focus, focusMin, mood, fitMin, fitWhat } } }
// Logging is saved directly, so Ctrl+Z on a journal never takes a day back.

import { get, put, getAll } from './db.js';
import { h, status } from './util.js';
import { play } from './sounds.js';

export const MOODS = [['🥰', 'loved'], ['😊', 'happy'], ['✨', 'sparkly'], ['😌', 'calm'], ['😴', 'sleepy'], ['😐', 'meh'], ['🥺', 'sad'], ['😤', 'grumpy']];
const moodName = (m) => MOODS.find(x => x[0] === m)?.[1] ?? '';

const two = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dateOf = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };

const load = async () => (await get('settings', 'tracker')) ?? { id: 'tracker', kind: 'tracker', days: {} };

// one change at a time, so two quick presses both count
let queue = Promise.resolve();
export function logDay(key, fn) {
  queue = queue.then(async () => {
    const data = await load();
    const day = { ...data.days[key] };
    fn(day);
    data.days[key] = day;
    await put('settings', data);
    dispatchEvent(new Event('tracker:changed'));
  }).catch((err) => { console.error(err); status('⚠ The tracker could not save that', true); });
  return queue;
}

export const logFocus = (minutes, when = Date.now()) => logDay(dayKey(new Date(when)), (d) => {
  d.focus = (d.focus ?? 0) + 1;
  d.focusMin = (d.focusMin ?? 0) + Math.round(minutes);
});

const something = (d) => Boolean(d && (d.focus || d.mood || d.fitMin));

/** Days in a row with something logged, ending today (or yesterday, if today is still empty). */
function streak(days) {
  const at = new Date();
  if (!something(days[dayKey(at)])) at.setDate(at.getDate() - 1);
  let n = 0;
  while (something(days[dayKey(at)])) { n++; at.setDate(at.getDate() - 1); }
  return n;
}

export function trackerWindow() {
  const el = h('div', { class: 'tracker' });
  let picked = null;                               // a day she clicked; null follows today
  let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let shown = false;

  async function draw() {
    const { days } = await load();
    const today = dayKey();
    const key = picked ?? today;
    const day = days[key] ?? {};
    const what = h('input', { type: 'text', maxlength: 40, placeholder: 'walk, dance, yoga…', 'aria-label': 'What kind of movement', value: day.fitWhat ?? '',
      onchange: () => logDay(key, (d) => { d.fitWhat = what.value.trim(); }) });
    const move = (n) => { play('pop'); logDay(key, (d) => { d.fitMin = Math.max(0, (d.fitMin ?? 0) + n); if (what.value.trim()) d.fitWhat = what.value.trim(); }); };

    const y = month.getFullYear(), m = month.getMonth();
    const cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => h('b', {}, x));
    for (let i = 0; i < month.getDay(); i++) cells.push(h('span', {}));
    for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
      const k = dayKey(new Date(y, m, n));
      const d = days[k] ?? {};
      const about = [k, d.mood && moodName(d.mood), d.focus && `${d.focus} focus`, d.fitMin && `${d.fitMin} min moving`].filter(Boolean).join(' · ');
      cells.push(h('button', { type: 'button', class: `track-day${k === today ? ' today' : ''}${k === key ? ' on' : ''}${something(d) ? ' filled' : ''}`, title: about, 'aria-label': about,
        disabled: k > today, onclick: () => { picked = k === today ? null : k; draw(); } },
        h('span', {}, d.mood ?? String(n)),
        h('small', {}, `${d.focus ? '●' : ''}${d.fitMin ? '♥' : ''}`)));
    }
    const turn = (n) => { month = new Date(y, m + n, 1); draw(); };
    const run = streak(days);

    el.replaceChildren(
      h('p', { class: 'track-when' }, key === today ? 'today' : dateOf(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        run > 1 && h('span', {}, ` · 🔥 ${run} days in a row`)),
      h('div', { class: 'track-moods', role: 'group', 'aria-label': 'Mood' }, MOODS.map(([face, name]) => h('button', { type: 'button', class: `mood${day.mood === face ? ' on' : ''}`, title: name, 'aria-label': name, 'aria-pressed': String(day.mood === face),
        onclick: () => { play('pop'); logDay(key, (d) => { if (d.mood === face) delete d.mood; else d.mood = face; }); } }, face))),
      h('p', { class: 'track-line' }, h('strong', {}, '🍅 focus: '), `${day.focus ?? 0} round${day.focus === 1 ? '' : 's'} · ${day.focusMin ?? 0} min`),
      h('p', { class: 'track-line' }, h('strong', {}, '🏃 fitness: '), `${day.fitMin ?? 0} min`),
      what,
      h('div', { class: 'track-buttons' },
        [10, 20, 30].map(n => h('button', { type: 'button', class: 'btn small', onclick: () => move(n) }, `+${n}`)),
        h('button', { type: 'button', class: 'btn small', title: 'Take 10 minutes off', onclick: () => move(-10) }, '−10')),
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', class: 'mini', 'aria-label': 'Previous month', onclick: () => turn(-1) }, '◀'),
        h('strong', {}, month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
        h('button', { type: 'button', class: 'mini', 'aria-label': 'Next month', onclick: () => turn(1) }, '▶')),
      h('div', { class: 'cal-grid' }, cells),
      h('p', { class: 'hint' }, '● focus · ♥ fitness · click a day to fill it in'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => openWrapped(month) }, '🎁 my wrapped'));
  }

  const changed = () => {
    if (el.isConnected) { shown = true; draw(); }
    else if (shown) removeEventListener('tracker:changed', changed);
  };
  addEventListener('tracker:changed', changed);
  return draw().then(() => el);
}

// ---------- wrapped ----------
const top = (list) => {
  const count = new Map();
  for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]);
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The cards for every day whose key starts with prefix ('2026' or '2026-12'). */
export function recap(days, posts, prefix) {
  const mine = Object.entries(days).filter(([k, d]) => k.startsWith(prefix) && something(d)).sort(([a], [b]) => a.localeCompare(b));
  const entries = posts.filter(p => dayKey(new Date(p.at)).startsWith(prefix));
  const sum = (f) => mine.reduce((t, [, d]) => t + (d[f] ?? 0), 0);
  const best = (f) => mine.filter(([, d]) => d[f]).sort((a, b) => b[1][f] - a[1][f])[0];
  const nice = (k) => dateOf(k).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  let longest = 0, run = 0, before = null;
  for (const [k] of mine) {
    const next = before && dateOf(before); next?.setDate(next.getDate() + 1);
    run = next && dayKey(next) === k ? run + 1 : 1;
    longest = Math.max(longest, run);
    before = k;
  }
  const cards = [];
  const focus = sum('focus'), minutes = sum('focusMin');
  if (focus) {
    const b = best('focus');
    cards.push({ icon: '🍅', big: plural(focus, 'focus round'), small: `${minutes >= 60 ? `${(minutes / 60).toFixed(1)} hours` : `${minutes} minutes`} of concentrating. Your best day was ${nice(b[0])} with ${b[1].focus}.` });
  }
  const moods = top(mine.map(([, d]) => d.mood).filter(Boolean));
  if (moods.length) {
    cards.push({ icon: moods[0][0], big: `mostly ${moodName(moods[0][0])}`, small: moods.map(([face, n]) => `${face} ${n}`).join('   ') });
  }
  const fit = sum('fitMin');
  if (fit) {
    const kinds = top(mine.filter(([, d]) => d.fitMin && d.fitWhat).map(([, d]) => d.fitWhat.toLowerCase()));
    cards.push({ icon: '🏃', big: `${fit} minutes moving`, small: `${plural(mine.filter(([, d]) => d.fitMin).length, 'active day')}.${kinds.length ? ` Favorite: ${kinds[0][0]}.` : ''}` });
  }
  if (entries.length) cards.push({ icon: '✎', big: entries.length === 1 ? '1 diary entry' : `${entries.length} diary entries`, small: `Latest: “${[...entries].sort((a, b) => b.at - a.at)[0].title || 'untitled ♡'}”` });
  if (mine.length) cards.push({ icon: '🔥', big: `${plural(longest, 'day')} in a row`, small: `That was your longest streak. You showed up on ${plural(mine.length, 'day')}.` });
  return cards;
}

async function openWrapped(month) {
  if (document.querySelector('.wrapped')) return;
  const { days } = await load();
  const posts = (await getAll('settings')).filter(r => r.kind === 'post');
  const monthKey = dayKey(month).slice(0, 7);
  let whole = false, i = 0, cards = [];
  const stage = h('div', { class: 'wrap-card', 'aria-live': 'polite' });
  const dots = h('div', { class: 'wrap-dots' });
  const span = h('select', { 'aria-label': 'How long', onchange: () => { whole = span.value === 'year'; start(); } },
    h('option', { value: 'month' }, month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
    h('option', { value: 'year' }, `all of ${month.getFullYear()}`));
  const step = (n) => { i = Math.max(0, Math.min(cards.length - 1, i + n)); show(); };
  const prev = h('button', { type: 'button', class: 'btn', onclick: () => step(-1) }, '◀');
  const next = h('button', { type: 'button', class: 'btn', onclick: () => step(1) }, '▶');
  function show() {
    const c = cards[i];
    stage.dataset.color = i % 5;
    stage.replaceChildren(h('div', { class: 'wrap-inside' }, h('span', { class: 'wrap-icon' }, c.icon), h('strong', {}, c.big), h('p', {}, c.small)));
    dots.textContent = cards.map((_, n) => (n === i ? '●' : '○')).join(' ');
    prev.disabled = i === 0;
    next.disabled = i === cards.length - 1;
    play('page');
  }
  function start() {
    const found = recap(days, posts, whole ? monthKey.slice(0, 4) : monthKey);
    cards = [{ icon: '🎁', big: whole ? `your ${month.getFullYear()}, wrapped` : `your ${month.toLocaleDateString(undefined, { month: 'long' })}, wrapped`,
      small: found.length ? 'press ▶ to unwrap it ♡' : 'Nothing logged here yet. Pick a mood or finish a focus round ♡' }, ...found];
    i = 0;
    show();
  }
  const dlg = h('dialog', { class: 'window dialog wrapped' },
    h('div', { class: 'titlebar' }, h('span', {}, '🎁 wrapped')),
    h('div', { class: 'window-body' }, span, stage, dots,
      h('div', { class: 'dialog-buttons' }, prev, next, h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'))));
  dlg.addEventListener('keydown', (e) => { if (e.target !== span && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  start();
  dlg.showModal();
}
