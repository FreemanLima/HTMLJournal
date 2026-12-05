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
  glitter:   { label: 'pink glitter', url: tile('#ff9ecb', Array.from({ length: 70 }, (_, i) => `<circle cx='${(i * 37) % 64}' cy='${(i * 23 + (i % 7) * 5) % 64}' r='${1 + (i % 3) * 0.6}' fill='${['#fff', '#ffd6ec', '#ff5fa8', '#ffe9a8'][i % 4]}'/>`).join('')) },
  linen:     { label: 'linen', url: tile('#f3e3d8', Array.from({ length: 16 }, (_, i) => `<path d='M0 ${i * 4 + 1}H64' stroke='#d9bfb0' stroke-width='${i % 3 ? 0.8 : 1.6}'/><path d='M${i * 4 + 2} 0V64' stroke='#fff' stroke-opacity='.7' stroke-width='${i % 2 ? 0.7 : 1.4}'/>`).join('')) },
  holo:      { label: 'holographic', url: tile('#e6d6ff', `<path d='M0 64L64 0V22L22 64Z' fill='#bff3ff'/><path d='M0 22L22 0H44L0 44Z' fill='#ffd1ec'/><path d='M44 64L64 44V64Z' fill='#fff3b8'/>`) },
  ribbons:   { label: 'ribbons ✧', url: tile('#ffe3f6', `<g fill='#ff8fd0'><path d='M30 30C18 14 6 24 16 32C8 44 24 46 30 32ZM34 30C46 14 58 24 48 32C56 44 40 46 34 32ZM30 33l-6 18 8-6zM34 33l6 18-8-6z'/><circle cx='32' cy='31' r='4' fill='#fff'/></g>`) },
  jelly:     { label: 'jelly dots ✧', url: tile('#c9d8ff', `<g fill='#ff9fe0'><circle cx='16' cy='18' r='10'/><circle cx='48' cy='46' r='12'/></g><g fill='#fff'><circle cx='13' cy='14' r='3'/><circle cx='44' cy='41' r='3.5'/><circle cx='50' cy='12' r='3'/></g>`) },
  zebra:     { label: 'pink zebra ✧', url: tile('#ff52c0', `<g fill='#1a0a22'><path d='M0 4Q22 14 44 2Q28 22 0 14ZM64 20Q42 30 18 24Q40 44 64 34ZM0 42Q20 40 40 54Q18 54 0 52ZM30 64Q46 50 64 54V64Z'/></g>`) },
  neon:      { label: 'neon stars ✧', url: tile('#1c0b2b', `<text x='8' y='28' font-size='24' fill='#ff52c0'>★</text><text x='36' y='56' font-size='20' fill='#6ff6ff'>✦</text><text x='44' y='20' font-size='12' fill='#b06cff'>♥</text>`) },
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

export async function newTape(pattern, { x, y, w = TAPE_LENGTH, h = TAPE_WIDTH, rot = 0, opacity = TAPE_OPACITY, end = 'torn' } = {}) {
  const src = await tapeSource(pattern);
  if (!src) return null;
  return { type: 'tape', pattern, aspect: src.aspect, x, y, w: Math.round(w), h: Math.round(h), rot, opacity, end, seed: Math.floor(rand(1, 1e9)) };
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

// How the two short ends are cut. depth(t, D, h): how far the edge sits in from
// the end, at height fraction t (0 top .. 1 bottom).
const frac = (v) => v - Math.floor(v);
const teethFor = (h, size) => Math.max(2, Math.round(h / size));
export const ENDS = {
  torn:     { label: 'torn' },
  straight: { label: 'straight', depth: () => 0 },
  pinked:   { label: 'zigzag', depth: (t, D, h) => D * 0.6 * Math.abs(2 * frac(t * teethFor(h, 13)) - 1) },
  scallop:  { label: 'scallop', depth: (t, D, h) => D * 0.7 * (1 - Math.sin(Math.PI * frac(Math.min(t, 0.9999) * teethFor(h, 18)))) },
  wave:     { label: 'wave', depth: (t, D) => D * 0.35 * (1 + Math.sin(t * Math.PI * 3)) },
  ribbon:   { label: 'ribbon', depth: (t, D) => D * 1.5 * (1 - Math.abs(2 * t - 1)) },
  arrow:    { label: 'pointed', depth: (t, D) => D * 1.5 * Math.abs(2 * t - 1) },
  round:    { label: 'round', depth: (t, D) => D * 1.4 * (1 - Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))) },
  ticket:   { label: 'ticket', depth: (t, D) => D * Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.3) ** 2)) },
  heart:    { label: 'heart bites', depth: (t, D) => D * 1.2 * (1 - Math.abs(Math.sin(t * Math.PI * 2)) ** 0.5) },
};

/** CSS clip-path for a strip with the chosen end shape; a seed always tears the same way. */
export function tapeClip(w, h, end = 'torn', seed = 1) {
  const D = Math.min(h * 0.35, w / 6);
  let edge;
  if (!ENDS[end]?.depth) {
    const r = rng(seed);
    const teeth = Math.max(4, Math.round(h / 7));
    const depth = Math.min(9, w / 6);
    edge = () => Array.from({ length: teeth + 1 }, (_, i) => [r() * depth, (i / teeth) * h]);
  } else {
    edge = () => Array.from({ length: 61 }, (_, i) => [ENDS[end].depth(i / 60, D, h), (i / 60) * h]);
  }
  const left = edge(), right = edge();
  const pts = [...right.map(([d, y]) => [w - d, y]), ...left.reverse()];
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
}

/** Apply a tape item's geometry and look to its strip element. */
export function styleTape(body, item) {
  body.style.backgroundSize = `${item.h * (item.aspect || 1)}px ${item.h}px`;
  body.style.clipPath = tapeClip(item.w, item.h, item.end, item.seed);
  body.style.opacity = item.opacity;
}

export async function setTapeImage(body, pattern) {
  const src = await tapeSource(pattern);
  body.style.backgroundImage = src ? `url("${src.url}")` : 'none';
  body.style.backgroundColor = src ? '' : '#f7a1c4';   // picture deleted: plain pink strip
}
