// Small home page windows: quick links, dates, favorites & music, blinkies.

import { h } from './util.js';

/** Only ordinary web addresses; "example.com" gets https:// put in front. */
export function webAddress(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** The official player address for a Spotify or YouTube link, or null. */
export function embedFor(text) {
  const url = webAddress(text);
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = (v) => (/^[\w-]+$/.test(v ?? '') ? v : null);
  if (host === 'youtu.be' || host === 'youtube.com') {
    const video = id(host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1]);
    if (video) return { src: `https://www.youtube-nocookie.com/embed/${video}`, height: 170 };
    const list = id(url.searchParams.get('list'));
    return list ? { src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, height: 170 } : null;
  }
  if (host === 'open.spotify.com') {
    const m = url.pathname.match(/^\/(?:intl-[\w-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
    return m ? { src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, height: m[1] === 'track' || m[1] === 'episode' ? 152 : 352 } : null;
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

function favorites(w) {
  const list = filled(w.favorites);
  const player = embedFor(w.music);
  return [
    ...list.map(r => h('p', {}, r.what.trim() && h('strong', {}, `${r.what.trim()}: `), r.favorite)),
    player && h('iframe', { class: 'player', src: player.src, height: player.height, title: 'music player', loading: 'lazy',
      allow: 'encrypted-media; fullscreen; clipboard-write', referrerpolicy: 'strict-origin-when-cross-origin' }),
    w.music?.trim() && !player && hint('that music link is not a Spotify or YouTube one'),
    !list.length && !w.music?.trim() && hint('press ✎ to add favorites and a song'),
  ];
}

async function blinkies(w, assetURL) {
  const made = filled(w.blinkies).map((r, i) => h('span', { class: `blinkie blinkie-${i % 5}` }, h('span', {}, r.text)));
  const own = await Promise.all((w.photos ?? []).map(async (id) => h('img', { class: 'blinkie-img', alt: '', src: await assetURL(id) })));
  return made.length || own.length ? h('div', { class: 'blinkies' }, made, own) : hint('press ✎ to make blinkies');
}

export const WIDGETS = {
  links: { label: '➳ quick links', fresh: { title: '➳ quick links', links: [] }, body: links,
    fields: [['title', 'Window title'], ['links', 'Links', 'rows', [['name', 'name', 'text'], ['address', 'web address', 'text']]]] },
  dates: { label: '☾ calendar & dates', fresh: { title: '☾ dates', dates: [] }, body: dates,
    fields: [['title', 'Window title'], ['dates', 'Special days', 'rows', [['name', 'what is it', 'text'], ['date', 'date', 'date']]]] },
  favorites: { label: '♫ favorites & music', fresh: { title: '♫ favorites', favorites: [], music: '' }, body: favorites,
    fields: [['title', 'Window title'], ['favorites', 'Favorites', 'rows', [['what', 'song, snack…', 'text'], ['favorite', 'your favorite', 'text']]], ['music', 'Spotify or YouTube link']] },
  blinkies: { label: '✧ blinkies', fresh: { title: '✧ blinkies', blinkies: [{ text: 'i ♡ journaling' }], photos: [] }, body: blinkies,
    fields: [['title', 'Window title'], ['blinkies', 'Make blinkies', 'rows', [['text', 'blinkie words', 'text']]], ['photos', 'Your own blinkie pictures or GIFs', 'photos']] },
};
