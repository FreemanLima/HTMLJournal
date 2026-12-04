// Washi tape: a repeating pattern strip with torn ends, slightly see-through.
//
// tape item: { id, type: 'tape', pattern: 'preset:<key>' | 'asset:<id>', aspect,
//              x, y, w (length), h (width), rot, opacity, seed }

import { assetURL, getAsset } from './assets.js';
import { rand } from './util.js';

export const TAPE_WIDTH = 54;
export const TAPE_LENGTH = 230;
export const TAPE_OPACITY = 0.85;

// ---------- preset patterns (square tiles) ----------
const tile = (bg, body = '') =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'><rect width='64' height='64' fill='${bg}'/>${body}</svg>`)}`;
const flower = (x, y, r, petal, middle) =>
  [0, 72, 144, 216, 288].map(a => `<circle cx='${x + Math.cos(a * Math.PI / 180) * r}' cy='${y + Math.sin(a * Math.PI / 180) * r}' r='${r * 0.75}' fill='${petal}'/>`).join('') +
  `<circle cx='${x}' cy='${y}' r='${r * 0.65}' fill='${middle}'/>`;
const heart = (x, y, s, fill) => `<text x='${x}' y='${y}' font-size='${s}' text-anchor='middle' fill='${fill}'>♥</text>`;

export const TAPES = {
  gingham:   { label: 'pink gingham', url: tile('#fff2f7', `<rect width='32' height='64' fill='#ff8cc0' opacity='.5'/><rect width='64' height='32' fill='#ff8cc0' opacity='.5'/>`) },
  polka:     { label: 'polka dots', url: tile('#ff8cc0', `<circle cx='16' cy='16' r='7' fill='#fff'/><circle cx='48' cy='48' r='7' fill='#fff'/>`) },
  stripes:   { label: 'candy stripes', url: tile('#ffe1ee', `<path d='M-16 16 L16 -16 M0 64 L64 0 M48 80 L80 48' stroke='#ff6fae' stroke-width='16'/>`) },
  hearts:    { label: 'hearts', url: tile('#ffe6f1', heart(16, 26, 24, '#ff4f9a') + heart(48, 56, 20, '#ff9ec7')) },
  floral:    { label: 'floral', url: tile('#c9b6f5', flower(17, 18, 8, '#fff', '#ffe066') + flower(47, 46, 9, '#ffc4dd', '#fff')) },
  stars:     { label: 'starry night', url: tile('#4a2a5e', `<text x='8' y='26' font-size='20' fill='#ffe066'>★</text><text x='38' y='54' font-size='14' fill='#ffd1e3'>✦</text><circle cx='48' cy='14' r='2' fill='#fff'/>`) },
  grid:      { label: 'grid paper', url: tile('#fff9ee', `<path d='M0 0H64 M0 32H64 M0 0V64 M32 0V64' stroke='#e7a9bd' stroke-width='2' fill='none'/>`) },
  lace:      { label: 'lace', url: tile('#ffd9e8', `<g fill='#fff'><circle cx='16' cy='6' r='9'/><circle cx='48' cy='6' r='9'/><circle cx='16' cy='58' r='9'/><circle cx='48' cy='58' r='9'/></g><g fill='#ff9ec7'><circle cx='16' cy='8' r='2.5'/><circle cx='48' cy='8' r='2.5'/><circle cx='16' cy='56' r='2.5'/><circle cx='48' cy='56' r='2.5'/><circle cx='32' cy='32' r='4'/></g>`) },
  kraft:     { label: 'kraft', url: tile('#caa37c', `<g stroke='#a87f58' stroke-width='1' opacity='.6'><path d='M3 9l7 1M30 20l9-1M50 40l8 2M12 48l6-1M40 58l7 1M22 34l5 2'/></g>`) },
  mint:      { label: 'mint check', url: tile('#e9fbf4', `<rect width='32' height='32' fill='#9fd8cb' opacity='.7'/><rect x='32' y='32' width='32' height='32' fill='#9fd8cb' opacity='.7'/>`) },
  candycane: { label: 'candy cane ❄', url: tile('#ffffff', `<path d='M-16 16 L16 -16 M0 64 L64 0 M48 80 L80 48' stroke='#ff4f6d' stroke-width='20'/>`) },
  snow:      { label: 'snowfall ❄', url: tile('#a9d4f2', `<text x='6' y='28' font-size='26' fill='#fff'>❄</text><text x='38' y='56' font-size='18' fill='#fff' opacity='.85'>❅</text><circle cx='50' cy='14' r='2.5' fill='#fff'/>`) },
  holly:     { label: 'holly ❄', url: tile('#2f7a5a', `<g fill='#8fd1a0'><ellipse cx='17' cy='26' rx='12' ry='6' transform='rotate(-30 17 26)'/><ellipse cx='36' cy='26' rx='12' ry='6' transform='rotate(30 36 26)'/></g><g fill='#ff4f6d'><circle cx='26' cy='32' r='5'/><circle cx='33' cy='37' r='4'/><circle cx='49' cy='52' r='3'/></g>`) },
};

/** { url, aspect } for a tape pattern ('preset:<key>' or 'asset:<id>'), or null. */
export async function tapeSource(pattern) {
  if (pattern.startsWith('preset:')) {
    const t = TAPES[pattern.slice(7)];
    return t ? { url: t.url, aspect: 1 } : null;
  }
  const asset = await getAsset(pattern.slice(6));
  if (!asset) return null;
  return { url: await assetURL(asset), aspect: asset.w / asset.h };
}

export async function newTape(pattern, { x, y, w = TAPE_LENGTH, h = TAPE_WIDTH, rot = 0, opacity = TAPE_OPACITY } = {}) {
  const src = await tapeSource(pattern);
  if (!src) return null;
  return { type: 'tape', pattern, aspect: src.aspect, x, y, w: Math.round(w), h: Math.round(h), rot, opacity, seed: Math.floor(rand(1, 1e9)) };
}

// ---------- torn ends ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** CSS clip-path with jagged short ends; the same seed always tears the same way. */
export function tornClip(w, h, seed) {
  const r = rng(seed);
  const teeth = Math.max(4, Math.round(h / 7));
  const depth = Math.min(9, w / 6);
  const edge = () => Array.from({ length: teeth + 1 }, (_, i) => [r() * depth, (i / teeth) * h]);
  const left = edge(), right = edge();
  const pts = [
    ...right.map(([d, y]) => [w - d, y]),
    ...left.reverse(),
  ];
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
}

/** Apply a tape item's geometry and look to its strip element. */
export function styleTape(body, item) {
  body.style.backgroundSize = `${item.h * (item.aspect || 1)}px ${item.h}px`;
  body.style.clipPath = tornClip(item.w, item.h, item.seed);
  body.style.opacity = item.opacity;
}

export async function setTapeImage(body, pattern) {
  const src = await tapeSource(pattern);
  body.style.backgroundImage = src ? `url("${src.url}")` : 'none';
  body.style.backgroundColor = src ? '' : '#f7a1c4';   // picture deleted: plain pink strip
}
