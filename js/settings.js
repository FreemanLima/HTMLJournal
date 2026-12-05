// Her settings: every word, color, font and decoration of the site.
// Stored as one record ('settings' store, id 'theme'), merged over DEFAULTS.
// Saving goes through history, so theme changes are undoable too.

import { get } from './db.js';
import { commit } from './history.js';
import { assetURL } from './assets.js';
import { fontCSS, loadUploadedFonts } from './fonts.js';
import { CURSORS } from './cursors.js';
import { LOOKS, lookParts } from './looks.js';
import { clone, setIdleStatus, status } from './util.js';

export const DEFAULTS = {
  look: 'webcore',        // a LOOKS key
  saved: {},              // how each other look was when she last left it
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
  colors: {               // "Strawberry milk"
    bg: '#f9b8d0',
    tileInk: '#ffffff',
    titleA: '#ff6fae',
    titleB: '#c9a7ff',
    titleText: '#ffffff',
    window: '#fff0f6',
    ink: '#5a2140',
    accent: '#ff4f9a',
    desk: '#e3a9bd',
  },
  background: {
    tile: 'hearts',         // a TILES key or 'asset:<id>'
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
    colors: ['#ff6fae', '#ffd1e3', '#c9a7ff', '#ffffff'],
    image: null,            // null, 'preset:<key>' (see cursors.js) or an asset id
  },
  defaults: {
    paper: 'cream',
    tilt: 4,
    ink: '#3a2a1a',
    textSize: 44,
    overhang: 40,           // how far pieces may hang off the page before they're cut
  },
};

// ---------- one-click color palettes (all pink-adjacent) ----------
export const PALETTES = [
  { name: 'Strawberry milk', colors: DEFAULTS.colors },
  { name: 'Bubblegum pop', colors: { bg: '#ff8cc6', tileInk: '#fff3a8', titleA: '#ff3d9a', titleB: '#ff9de0', titleText: '#ffffff', window: '#fff5fb', ink: '#4a1235', accent: '#ff1f8e', desk: '#f2a0c4' } },
  { name: 'Cherry blossom', colors: { bg: '#fde2ea', tileInk: '#f59bb8', titleA: '#e97aa0', titleB: '#f7c1d3', titleText: '#ffffff', window: '#fffafb', ink: '#6b3445', accent: '#e0517f', desk: '#d7b2a4' } },
  { name: 'Lavender dream', colors: { bg: '#d9c8f5', tileInk: '#ffffff', titleA: '#b48cf2', titleB: '#f7a8d4', titleText: '#ffffff', window: '#fbf6ff', ink: '#3f2a5c', accent: '#c35bd6', desk: '#c3aad6' } },
  { name: 'Peach sorbet', colors: { bg: '#ffc9b5', tileInk: '#fff6ee', titleA: '#ff8f8f', titleB: '#ffc48c', titleText: '#ffffff', window: '#fff7f2', ink: '#5c2e25', accent: '#f2637a', desk: '#d9a58a' } },
  { name: 'Midnight pink', colors: { bg: '#2d1b33', tileInk: '#ff8cc6', titleA: '#ff4f9a', titleB: '#8a5cf6', titleText: '#ffffff', window: '#fbeff5', ink: '#3a1a2c', accent: '#ff4f9a', desk: '#6e4a5c' } },
];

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
  bubbles: { label: 'Bubbles', make: (c) => svg([[42, 48, 30], [140, 30, 12], [128, 126, 44], [34, 150, 9], [176, 96, 7], [86, 100, 5]].map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${c}' fill-opacity='.16' stroke='${c}' stroke-opacity='.75' stroke-width='1.5'/><ellipse cx='${x - r * .36}' cy='${y - r * .42}' rx='${r * .32}' ry='${r * .2}' fill='${c}' opacity='.9' transform='rotate(-35 ${x - r * .36} ${y - r * .42})'/>`).join(''), 190) },
  metro:   { label: 'Metro swirls', make: (c) => svg(`<g fill='none' stroke='${c}' stroke-opacity='.38'><circle cx='52' cy='56' r='34' stroke-width='9'/><circle cx='52' cy='56' r='17' stroke-width='5'/><path d='M96 196 C150 190 150 120 112 128 C86 136 100 172 124 160' stroke-width='6' stroke-linecap='round'/><path d='M128 -10 C150 50 200 50 250 28' stroke-width='14'/></g><g fill='${c}' opacity='.5'><circle cx='52' cy='56' r='6'/><circle cx='196' cy='170' r='16'/><circle cx='214' cy='206' r='7'/><circle cx='20' cy='196' r='4'/><path d='M182 82l6 15 16 1-12 10 4 16-14-9-14 9 4-16-12-10 16-1z'/></g>`, 240) },
  dreamy:  { label: 'Dreamy', make: (c) => svg(`<g fill='${c}'><g opacity='.75'><circle cx='38' cy='46' r='13'/><circle cx='55' cy='38' r='18'/><circle cx='74' cy='48' r='12'/><rect x='38' y='46' width='36' height='14' rx='7'/></g><path d='M150 40q3 17 20 20-17 3-20 20-3-17-20-20 17-3 20-20z'/><path d='M52 140c-14-20-34-8-26 6 4 8 26 8 26-6zm0 0c14-20 34-8 26 6-4 8-26 8-26-6zm-3 3-12 26 12-6zm6 0 12 26-12-6z' opacity='.85'/><path d='M150 160c-14-10-16-24-6-25 4 0 6 3 6 6 0-3 2-6 6-6 10 1 8 15-6 25z' opacity='.8'/><circle cx='110' cy='104' r='4'/><circle cx='184' cy='116' r='2.5'/><circle cx='104' cy='184' r='3'/></g>`, 200) },
  cybernight: { label: 'Y2K night', make: (c) => svg(`<g fill='${c}'><path d='M44 26q4 22 26 26-22 4-26 26-4-22-26-26 22-4 26-26z' opacity='.55'/><path d='M158 130c-22-34-52-14-34 6-14 18 14 36 34 2 20 34 48 16 34-2 18-20-12-40-34-6z' opacity='.3'/><path d='M168 28l5 12 13 1-10 9 3 13-11-7-11 7 3-13-10-9 13-1z' opacity='.45'/><circle cx='104' cy='60' r='1.6'/><circle cx='20' cy='128' r='1.2'/><circle cx='70' cy='186' r='2'/><circle cx='200' cy='96' r='1.4'/><circle cx='110' cy='206' r='1.2'/></g><g fill='#fff' opacity='.8'><circle cx='86' cy='118' r='1'/><circle cx='132' cy='84' r='1.4'/><circle cx='210' cy='200' r='1'/><circle cx='36' cy='168' r='1.4'/></g>`, 220) },
  invaders: { label: 'Invaders', make: (c) => { const px = (x, y, k, rows) => rows.flatMap((r, j) => [...r].map((on, i) => (on === '#' ? `M${x + i * k} ${y + j * k}h${k}v${k}h-${k}z` : ''))).join('');
    const bug = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
    const ship = ['.....#.....', '....###....', '....###....', '.#########.', '###########', '###########'];
    return svg(`<path fill='${c}' opacity='.4' d='${px(22, 30, 4, bug)}'/><path fill='${c}' opacity='.28' d='${px(126, 128, 4, ship)}'/><g fill='#fff' opacity='.6'><path d='M110 24h3v3h-3zM180 70h3v3h-3zM60 120h3v3h-3zM30 178h3v3h-3zM96 168h3v3h-3zM150 20h2v2h-2z'/></g>`, 200); } },
  orbits:  { label: 'Orbits', make: (c) => svg(`<g fill='none' stroke='${c}' stroke-opacity='.5' stroke-width='1.5'><ellipse cx='70' cy='70' rx='52' ry='18' transform='rotate(-25 70 70)'/><ellipse cx='70' cy='70' rx='52' ry='18' transform='rotate(40 70 70)'/><circle cx='168' cy='160' r='30'/><circle cx='168' cy='160' r='21'/><circle cx='168' cy='160' r='5'/><path d='M0 170h90l20 20h110'/></g><g fill='${c}' opacity='.8'><circle cx='70' cy='70' r='7'/><path d='M170 30q2 14 16 16-14 2-16 16-2-14-16-16 14-2 16-16z'/><circle cx='110' cy='190' r='3'/></g>`, 220) },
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

/** Put the whole site into another look, remembering how she left this one. */
export async function switchLook(name) {
  if (!LOOKS[name] || name === current.look) return;
  const next = clone(current);
  next.saved[next.look] = lookParts(next);
  const preset = lookPreset(name);
  const parts = Object.fromEntries(Object.entries(preset).map(([k, v]) => [k, { ...v, ...next.saved[name]?.[k] }]));
  for (const [key, value] of Object.entries(parts)) Object.assign(next[key], clone(value));
  next.look = name;
  await saveSettings(next, `Switched to ${LOOKS[name].label}`);
}

/** A look as it comes out of the box. */
export const lookPreset = (name) => lookParts(merge(DEFAULTS, LOOKS[name]));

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

  const cur = await cursorCSS(s.cursor.image);
  root.setProperty('--cursor', cur || 'auto');
  root.setProperty('--cursor-pointer', cur ? cur.replace(/auto$/, 'pointer') : 'pointer');

  document.documentElement.dataset.look = s.look;
  const picker = document.getElementById('look-pick');
  if (picker) picker.value = s.look;
  document.title = s.text.siteTitle;
  setIdleStatus(s.text.statusDone);
  const zone = document.querySelector('.statusbar .zone');
  if (zone) zone.textContent = s.text.zone;
  const toggle = document.getElementById('sparkle-toggle');
  if (toggle) toggle.checked = s.cursor.sparkles;
}

/** CSS cursor value for a cursor setting (preset, her picture, or default). */
export async function cursorCSS(value) {
  if (!value) return '';
  if (value.startsWith('preset:')) {
    const c = CURSORS[value.slice(7)];
    return c ? `url("${c.url}") ${c.hot[0]} ${c.hot[1]}, auto` : '';
  }
  const url = await assetURL(value);
  return url ? `url("${url}") 2 2, auto` : '';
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
