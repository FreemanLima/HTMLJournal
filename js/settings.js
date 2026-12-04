// Her settings: every word, color, font and decoration of the site.
// Stored as one record ('settings' store, id 'theme'), merged over DEFAULTS.
// Saving goes through history, so theme changes are undoable too.

import { get } from './db.js';
import { commit } from './history.js';
import { assetURL } from './assets.js';
import { fontCSS, loadUploadedFonts } from './fonts.js';
import { clone, setIdleStatus, status } from './util.js';

export const DEFAULTS = {
  text: {
    siteTitle: 'HTMLJournal',
    shelfTitle: '✿ my journal shelf ✿',
    marquee: '~*~ welcome to my little corner of the web ~*~ pick a journal or start a new one ~*~',
    tip: 'tip: Ctrl+Z undoes anything, even deleting a journal ♡',
    libraryTitle: '✂ scrap box',
    emptyHint: 'drag photos here ✿ or click one in your scrap box',
    statusDone: 'Done',
    zone: '✿ My Computer',
  },
  colors: {
    bg: '#2a1f4a',
    tileInk: '#ffd6ec',
    titleA: '#ff8fc4',
    titleB: '#b388ff',
    titleText: '#ffffff',
    window: '#f4eee2',
    ink: '#2b1d14',
    accent: '#e0518f',
    desk: '#b98a5c',
  },
  background: {
    tile: 'stars',          // a TILES key or 'asset:<id>'
    tileSize: 64,
  },
  fonts: {
    ui: 'verdana',
    title: 'pixel',
    journal: 'caveat',
    uiSize: 12,
  },
  cursor: {
    sparkles: true,
    glyphs: '✦✧⋆✩♡',
    colors: ['#ff7eb6', '#ffd166', '#9be7ff', '#c3a6ff'],
    image: null,            // asset id of a small cursor image
  },
  defaults: {
    paper: 'cream',
    tilt: 4,
    ink: '#3a2a1a',
    textSize: 44,
  },
};

// ---------- background tiles ----------
const svg = (body, size = 64) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`)}")`;

export const TILES = {
  stars:   { label: 'Stars',   make: (c) => svg(`<text x='8' y='20' font-size='12' fill='${c}'>✦</text><text x='40' y='52' font-size='9' fill='${c}' opacity='.7'>✧</text><text x='44' y='18' font-size='6' fill='${c}' opacity='.9'>⋆</text>`) },
  hearts:  { label: 'Hearts',  make: (c) => svg(`<text x='6' y='22' font-size='14' fill='${c}'>♥</text><text x='38' y='54' font-size='10' fill='${c}' opacity='.7'>♡</text>`) },
  checker: { label: 'Checker', make: (c) => svg(`<rect width='32' height='32' fill='${c}' opacity='.35'/><rect x='32' y='32' width='32' height='32' fill='${c}' opacity='.35'/>`) },
  dots:    { label: 'Dots',    make: (c) => svg(`<circle cx='16' cy='16' r='4' fill='${c}'/><circle cx='48' cy='48' r='4' fill='${c}'/>`) },
  flowers: { label: 'Flowers', make: (c) => svg(`<text x='6' y='24' font-size='16' fill='${c}'>✿</text><text x='38' y='56' font-size='12' fill='${c}' opacity='.7'>❀</text>`) },
  clouds:  { label: 'Clouds',  make: (c) => svg(`<g fill='${c}' opacity='.8'><circle cx='16' cy='22' r='7'/><circle cx='25' cy='18' r='9'/><circle cx='34' cy='23' r='6'/><rect x='16' y='22' width='18' height='7'/></g>`) },
  snow:    { label: 'Snow',    make: (c) => svg(`<text x='8' y='20' font-size='12' fill='${c}'>❄</text><text x='40' y='50' font-size='8' fill='${c}' opacity='.7'>❅</text><circle cx='50' cy='14' r='1.5' fill='${c}'/><circle cx='18' cy='48' r='1.5' fill='${c}'/>`) },
  plain:   { label: 'Plain',   make: () => 'none' },
};

// ---------- state ----------
let current = clone(DEFAULTS);
const listeners = new Set();

export const settings = () => current;
export const onSettingsChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function merge(base, over) {
  const out = clone(base);
  for (const [k, v] of Object.entries(over || {})) {
    if (k === 'id') continue;
    out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : clone(v);
  }
  return out;
}

export async function loadSettings() {
  await loadUploadedFonts();
  current = merge(DEFAULTS, await get('settings', 'theme'));
  await applyTheme(current);
  return current;
}

/** Re-read from the database (after undo/redo) and tell everyone. */
export async function reloadSettings() {
  await loadSettings();
  for (const fn of listeners) fn(current);
}

/** Save a full settings object as one undoable step. */
export async function saveSettings(next, label = 'Changed the look') {
  const before = (await get('settings', 'theme')) ?? null;
  const after = { ...clone(next), id: 'theme' };
  if (await commit(label, [{ store: 'settings', key: 'theme', before, after }])) status(`${label} ✿`);
  current = merge(DEFAULTS, after);
  await applyTheme(current);
  for (const fn of listeners) fn(current);
}

/** Show settings live without saving (while dragging a color picker etc). */
export function previewSettings(next) {
  return applyTheme(merge(DEFAULTS, next));
}

// ---------- applying ----------
export async function tileImage(tile, ink) {
  if (typeof tile === 'string' && tile.startsWith('asset:')) {
    const url = await assetURL(tile.slice(6));
    return url ? `url("${url}")` : 'none';
  }
  return (TILES[tile] ?? TILES.stars).make(ink);
}

export async function applyTheme(s) {
  const root = document.documentElement.style;
  const c = s.colors;
  root.setProperty('--bg', c.bg);
  root.setProperty('--title-a', c.titleA);
  root.setProperty('--title-b', c.titleB);
  root.setProperty('--title-text', c.titleText);
  root.setProperty('--win', c.window);
  root.setProperty('--ink', c.ink);
  root.setProperty('--accent', c.accent);
  root.setProperty('--desk', c.desk);
  root.setProperty('--bg-tile', await tileImage(s.background.tile, c.tileInk));
  root.setProperty('--bg-tile-size', `${s.background.tileSize}px`);
  root.setProperty('--ui-font', fontCSS(s.fonts.ui));
  root.setProperty('--title-font', fontCSS(s.fonts.title));
  root.setProperty('--journal-font', fontCSS(s.fonts.journal));
  root.setProperty('--ui-size', `${s.fonts.uiSize}px`);

  const cursorURL = s.cursor.image ? await assetURL(s.cursor.image) : '';
  document.body.style.cursor = cursorURL ? `url("${cursorURL}") 2 2, auto` : '';

  document.title = s.text.siteTitle;
  setIdleStatus(s.text.statusDone);
  const zone = document.querySelector('.statusbar .zone');
  if (zone) zone.textContent = s.text.zone;
  const toggle = document.getElementById('sparkle-toggle');
  if (toggle) toggle.checked = s.cursor.sparkles;
}

// ---------- path helpers for the customize menu ----------
export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}
export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
  return obj;
}
