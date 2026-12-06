// Small home page windows: quick links, dates, favorites & music, blinkies.

import { h, uid } from './util.js';
import { play } from './sounds.js';
import { pomodoro } from './pomodoro.js';
import { phone, PHONE_FIELDS } from './phones.js';

/** Only ordinary web addresses; "example.com" gets https:// put in front. */
export function webAddress(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const bare = !/^[a-z][\w+.-]*:/i.test(t) || /^[^\s/?#:]+:\d+([/?#]|$)/.test(t);   // site:port is no scheme
  // without http in front, it has to look like a site: no spaces, and a dot in the name
  if (bare && !/^(localhost|\[[\da-f:.]+\]|[^\s/?#]+\.[^\s/?#]+)([:/?#]|$)/i.test(t)) return null;
  try {
    const url = new URL(bare ? `https://${t}` : t);
    return /^https?:$/.test(url.protocol) && !url.hostname.includes('%') ? url : null;
  } catch {
    return null;
  }
}

/** The official player address for a Spotify, YouTube or SoundCloud link, or null. */
export function embedFor(text) {
  const url = webAddress(text);
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = (v) => (/^[\w-]+$/.test(v ?? '') ? v : null);
  if (host === 'youtu.be' || host === 'youtube.com') {
    const video = id(host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1]);
    const list = id(url.searchParams.get('list'));
    if (video) return { src: `https://www.youtube-nocookie.com/embed/${video}${list ? `?list=${list}` : ''}`, video: true };
    return list ? { src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, video: true } : null;
  }
  if (host === 'open.spotify.com') {
    const m = url.pathname.match(/^\/(?:intl-[\w-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
    return m ? { src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, height: m[1] === 'track' || m[1] === 'episode' ? 152 : 352 } : null;
  }
  if (host === 'soundcloud.com' && url.pathname.length > 1) {
    return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${url.pathname}`)}&visual=false`, height: 166 };
  }
  return null;
}

const filled = (rows) => (rows ?? []).filter(r => Object.values(r).some(v => String(v).trim()));
const hint = (text) => h('p', { class: 'hint' }, text);

function links(w) {
  const list = filled(w.links).map(r => ({ r, url: webAddress(r.address) })).filter(x => x.url);
  if (!list.length) return hint('press ✎ to add your favorite places');
  return h('ul', { class: 'quick-links' }, list.map(({ r, url }) =>
    h('li', {}, h('a', { href: url.href, target: '_blank', rel: 'noopener noreferrer' }, r.name.trim() || url.hostname.replace(/^www\./, '')))));
}

const DAY = 86400000;
const dayNumber = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY);

function dates(w) {
  const now = new Date();
  const today = dayNumber(now.getFullYear(), now.getMonth(), now.getDate());
  const list = filled(w.dates).filter(r => /^\d{4}-\d\d-\d\d$/.test(r.date)).map(r => {
    const [y, m, d] = r.date.split('-').map(Number);
    return { name: r.name.trim() || r.date, y, m: m - 1, d, away: dayNumber(y, m - 1, d) - today };
  });
  const calendar = h('div', { class: 'calendar' });
  let shown = new Date(now.getFullYear(), now.getMonth(), 1);
  const turn = (n) => { shown = new Date(shown.getFullYear(), shown.getMonth() + n, 1); draw(); };
  function draw() {
    const y = shown.getFullYear(), m = shown.getMonth();
    const cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => h('b', {}, x));
    for (let i = 0; i < shown.getDay(); i++) cells.push(h('span', {}));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const marked = list.filter(x => x.y === y && x.m === m && x.d === d);
      const isToday = dayNumber(y, m, d) === today;
      cells.push(h('span', { class: `day${isToday ? ' today' : ''}${marked.length ? ' marked' : ''}`, title: marked.map(x => x.name).join(', ') }, marked.length ? '♥' : String(d)));
    }
    calendar.replaceChildren(
      h('div', { class: 'cal-nav' },
        h('button', { class: 'mini', 'aria-label': 'Previous month', onclick: () => turn(-1) }, '◀'),
        h('strong', {}, shown.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
        h('button', { class: 'mini', 'aria-label': 'Next month', onclick: () => turn(1) }, '▶')),
      h('div', { class: 'cal-grid' }, cells));
  }
  draw();
  const count = (n) => (n === 0 ? 'today ♡' : n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : `${-n} day${n === -1 ? '' : 's'} since`);
  return [calendar, ...list.sort((a, b) => a.away - b.away).map(x => h('p', { class: 'countdown' }, h('strong', {}, x.name), ' · ', count(x.away)))];
}

const PLAYED = 'htmljournal-last-song';

/** Her mixtape: one player, and a button for every song she added. */
function mixtape(w) {
  const tracks = [{ name: w.songs?.some(r => r.link?.trim()) ? 'song 1' : '', link: w.music }, ...(w.songs ?? [])]
    .filter(t => t.link?.trim())
    .map((t, i) => ({ name: t.name?.trim() || `song ${i + 1}`, link: t.link.trim(), player: embedFor(t.link) }));
  const good = tracks.filter(t => t.player);
  const wrong = tracks.length > good.length && hint('one of the music links is not a Spotify, YouTube or SoundCloud one');
  if (!good.length) return wrong;
  let last = null;
  try { last = localStorage.getItem(PLAYED); } catch { /* start at the top */ }
  const screen = h('div', { class: 'tape-screen' });
  const now = h('span', { class: 'tape-name' });
  const open = h('a', { target: '_blank', rel: 'noopener noreferrer', title: 'Open it on its own site' }, '↗');
  const buttons = good.map((t, i) => h('button', { type: 'button', class: 'btn small', onclick: () => load(i) }, t.name));
  function load(i) {
    const t = good[i];
    screen.replaceChildren(h('iframe', { class: `player${t.player.video ? ' video' : ''}`, src: t.player.src, height: t.player.height, title: t.name, loading: 'lazy',
      allow: 'encrypted-media; fullscreen; picture-in-picture; clipboard-write', referrerpolicy: 'strict-origin-when-cross-origin' }));
    now.textContent = t.name;
    open.href = webAddress(t.link).href;
    buttons.forEach((b, n) => b.classList.toggle('on', n === i));
    try { localStorage.setItem(PLAYED, t.link); } catch { /* fine */ }
  }
  load(Math.max(0, good.findIndex(t => t.link === last)));
  return [h('div', { class: 'mixtape' },
    h('div', { class: 'tape-label' }, h('span', { class: 'reel', 'aria-hidden': 'true' }, '✇'), now, open),
    screen,
    good.length > 1 && h('div', { class: 'tape-list' }, buttons)), wrong];
}

function favorites(w) {
  const list = filled(w.favorites);
  const tape = mixtape(w);
  return [
    ...list.map(r => h('p', {}, r.what.trim() && h('strong', {}, `${r.what.trim()}: `), r.favorite)),
    tape,
    !list.length && !tape && hint('press ✎ to add favorites and a song'),
  ].flat();
}

async function blinkies(w, assetURL) {
  const made = filled(w.blinkies).map((r, i) => h('span', { class: `blinkie blinkie-${i % 5}` }, h('span', {}, r.text)));
  const own = await Promise.all((w.photos ?? []).map(async (id) => h('img', { class: 'blinkie-img', alt: '', src: await assetURL(id) })));
  return made.length || own.length ? h('div', { class: 'blinkies' }, made, own) : hint('press ✎ to make blinkies');
}

/** A list she ticks off right in the window. */
function todo(w, _assetURL, change) {
  const items = w.items ?? [];
  const input = h('input', { type: 'text', maxlength: 120, placeholder: 'add a thing to do…', 'aria-label': 'New thing to do' });
  const form = h('form', { class: 'todo-add', onsubmit: async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    const body = await change('Added a to-do', (next) => { next.items = [...(next.items ?? []), { id: uid(), text, done: false }]; });
    body?.querySelector('.todo-add input').focus();
  } }, input, h('button', { class: 'btn small', 'aria-label': 'Add' }, '+'));
  const set = (label, fn) => change(label, (next) => { next.items = fn(next.items ?? []); });
  const done = items.filter(i => i.done).length;
  return [
    h('ul', { class: 'todo' }, items.map(item => h('li', { class: item.done ? 'done' : '' },
      h('label', {}, h('input', { type: 'checkbox', checked: item.done, onchange: () => {
        if (!item.done) { play('pop'); dispatchEvent(new Event('pets:cheer')); }
        set(item.done ? 'Unticked a to-do' : 'Ticked off a to-do', list => list.map(x => (x.id === item.id ? { ...x, done: !item.done } : x)));
      } }), h('span', {}, item.text)),
      h('button', { type: 'button', class: 'mini', 'aria-label': `Remove ${item.text}`, onclick: () => set('Removed a to-do', list => list.filter(x => x.id !== item.id)) }, '×')))),
    form,
    items.length ? h('p', { class: 'hint' }, done === items.length ? 'all done!! ٩(◕‿◕｡)۶' : `${done} of ${items.length} done`) : hint('nothing to do ♡ yet'),
    done > 0 && h('button', { type: 'button', class: 'btn small', onclick: () => set('Cleared finished to-dos', list => list.filter(x => !x.done)) }, 'clear finished'),
  ];
}

export const WIDGETS = {
  todo: { label: '☑ to-do list', fresh: { title: '☑ to do', items: [] }, body: todo, fields: [['title', 'Window title']] },
  links: { label: '➳ quick links', fresh: { title: '➳ quick links', links: [] }, body: links,
    fields: [['title', 'Window title'], ['links', 'Links', 'rows', [['name', 'name', 'text'], ['address', 'web address', 'text']]]] },
  dates: { label: '☾ calendar & dates', fresh: { title: '☾ dates', dates: [] }, body: dates,
    fields: [['title', 'Window title'], ['dates', 'Special days', 'rows', [['name', 'what is it', 'text'], ['date', 'date', 'date']]]] },
  favorites: { label: '♫ favorites & music', fresh: { title: '♫ favorites', favorites: [], music: '' }, body: favorites,
    fields: [['title', 'Window title'], ['favorites', 'Favorites', 'rows', [['what', 'song, snack…', 'text'], ['favorite', 'your favorite', 'text']]], ['music', 'A song: Spotify, YouTube or SoundCloud link'], ['songs', 'More songs for the mixtape', 'rows', [['name', 'name', 'text'], ['link', 'link', 'text']]]] },
  pomodoro: { label: '🍅 pomodoro timer', fresh: { title: '🍅 pomodoro', focus: '25', short: '5', long: '15' }, body: pomodoro,
    fields: [['title', 'Window title'], ['focus', 'Focus minutes'], ['short', 'Short break minutes'], ['long', 'Long break minutes (every 4th round)']] },
  phone: { label: '📱 old phone', fresh: { title: '📱 my phone', model: 'pink', screen: 'wall', message: '', photos: [], float: { x: 0.82, y: 0.3 } }, body: phone, fields: PHONE_FIELDS },
  blinkies: { label: '✧ blinkies', fresh: { title: '✧ blinkies', blinkies: [{ text: 'i ♡ journaling' }], photos: [] }, body: blinkies,
    fields: [['title', 'Window title'], ['blinkies', 'Make blinkies', 'rows', [['text', 'blinkie words', 'text']]], ['photos', 'Your own blinkie pictures or GIFs', 'photos']] },
};
