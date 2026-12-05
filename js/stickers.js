// Stickers: images with a die-cut border baked in (white by default).
// - The border follows the image's shape (transparent PNGs, lasso cuts, presets);
//   ordinary photos get a rounded-corner border.
// - Built-in sticker sheets (cute, winter, y2k), drawn as SVG and baked on first use.
// - Sticker maker window: border thickness and color, live preview.

import { getAll } from './db.js';
import { assetURL, saveBlobAsset } from './assets.js';
import { h, status } from './util.js';

// ---------- baking ----------
async function loadImage(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/**
 * Draw `img` with a die-cut border into a new canvas.
 * Returns { canvas, pad, k } where k is the scale applied to the source.
 */
export function bake(img, { border = 14, color = '#ffffff', maxSide = 600 } = {}) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, maxSide / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * k)), hh = Math.max(1, Math.round(ih * k));
  const pad = Math.ceil(border) + 4;
  const out = document.createElement('canvas');
  out.width = w + pad * 2;
  out.height = hh + pad * 2;
  const o = out.getContext('2d');
  if (border > 0) {
    // A solid silhouette of the image in the border color...
    const sil = document.createElement('canvas');
    sil.width = w; sil.height = hh;
    const s = sil.getContext('2d');
    s.drawImage(img, 0, 0, w, hh);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = color;
    s.fillRect(0, 0, w, hh);
    // ...stamped in rings around the image grows it outwards (a "dilation").
    for (const r of [border, border * 0.75, border * 0.5, border * 0.25]) {
      const steps = Math.max(12, Math.ceil(r * 2.2));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        o.drawImage(sil, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
      }
    }
    o.drawImage(sil, pad, pad);
  }
  o.drawImage(img, pad, pad, w, hh);
  return { canvas: out, pad, k };
}

const toBlob = (canvas) => new Promise(r => canvas.toBlob(r, 'image/png'));

/** Bake an asset into a new sticker asset. */
export async function makeStickerAsset(source, opts) {
  const img = await loadImage(await assetURL(source));
  const { canvas, pad, k } = bake(img, opts);
  const asset = await saveBlobAsset(await toBlob(canvas), {
    kind: 'sticker', name: `sticker of ${source.name ?? 'image'}`, w: canvas.width, h: canvas.height, source: source.source ?? null,
  });
  return { asset, pad, k };
}

// ---------- preset sticker sheet ----------
const O = '#5a2140';
const svg = (body) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' width='256' height='256'>${body}</svg>`;
const star = (cx, cy, R, r, n = 5, rot = -90) => Array.from({ length: n * 2 }, (_, i) => {
  const a = (rot + (i * 180) / n) * Math.PI / 180;
  const d = i % 2 ? r : R;
  return `${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`;
}).join(' ');
const face = (x, y, s = 1) => `
  <circle cx='${x - 7 * s}' cy='${y}' r='${2.6 * s}' fill='${O}'/><circle cx='${x + 7 * s}' cy='${y}' r='${2.6 * s}' fill='${O}'/>
  <path d='M${x - 4 * s} ${y + 5 * s} Q${x} ${y + 9 * s} ${x + 4 * s} ${y + 5 * s}' fill='none' stroke='${O}' stroke-width='${2 * s}' stroke-linecap='round'/>
  <circle cx='${x - 12 * s}' cy='${y + 5 * s}' r='${3 * s}' fill='#ff9ec7' opacity='.8'/><circle cx='${x + 12 * s}' cy='${y + 5 * s}' r='${3 * s}' fill='#ff9ec7' opacity='.8'/>`;
const label = (text, fill, ink = '#ffffff') => svg(`
  <rect x='6' y='28' width='88' height='44' rx='22' fill='${fill}' stroke='${O}' stroke-width='3.5'/>
  <text x='50' y='59' text-anchor='middle' font-family='Comic Sans MS, Comic Neue, cursive' font-weight='bold' font-size='${[...text].length > 6 ? 19 : 26}' fill='${ink}'>${text}</text>`);

export const STICKER_SHEETS = [
  { key: 'cute', label: 'cute', stickers: {
    heart: svg(`<path d='M50 88 C25 70 8 55 8 33 C8 18 20 10 31 10 C40 10 46 16 50 23 C54 16 60 10 69 10 C80 10 92 18 92 33 C92 55 75 70 50 88Z' fill='#ff6fae' stroke='${O}' stroke-width='4' stroke-linejoin='round'/><path d='M20 30 Q22 20 31 19' fill='none' stroke='#fff' stroke-width='5' stroke-linecap='round'/>`),
    star: svg(`<polygon points='${star(50, 54, 46, 21)}' fill='#ffe066' stroke='${O}' stroke-width='4' stroke-linejoin='round'/>${face(50, 54, 1)}`),
    sparkle: svg(`<path d='M50 4 Q56 44 96 50 Q56 56 50 96 Q44 56 4 50 Q44 44 50 4Z' fill='#c9a7ff' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'/><path d='M80 10 Q82 18 90 20 Q82 22 80 30 Q78 22 70 20 Q78 18 80 10Z' fill='#ffe066' stroke='${O}' stroke-width='2'/>`),
    bow: svg(`<g fill='#ff8cc6' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'>
      <path d='M44 58 L32 92 L42 86 L48 94 L52 60Z'/><path d='M56 58 L68 92 L58 86 L52 94 L48 60Z'/>
      <path d='M50 48 C30 18 4 26 8 48 C4 70 30 78 50 52Z'/><path d='M50 48 C70 18 96 26 92 48 C96 70 70 78 50 52Z'/>
      <rect x='41' y='40' width='18' height='20' rx='7' fill='#ff6fae'/></g>`),
    cherry: svg(`<path d='M34 62 Q40 32 64 12 M68 56 Q64 34 64 12' fill='none' stroke='#5f8f4e' stroke-width='4' stroke-linecap='round'/>
      <path d='M64 14 Q80 6 88 20 Q74 26 64 14Z' fill='#8fd17a' stroke='${O}' stroke-width='2.5'/>
      <circle cx='32' cy='70' r='17' fill='#ff4f7a' stroke='${O}' stroke-width='3.5'/><circle cx='68' cy='66' r='17' fill='#ff4f7a' stroke='${O}' stroke-width='3.5'/>
      <circle cx='26' cy='63' r='4' fill='#fff' opacity='.8'/><circle cx='62' cy='59' r='4' fill='#fff' opacity='.8'/>`),
    strawberry: svg(`<path d='M50 94 C24 82 12 58 18 38 C30 28 70 28 82 38 C88 58 76 82 50 94Z' fill='#ff5a7a' stroke='${O}' stroke-width='3.5'/>
      <polygon points='${star(50, 30, 22, 9, 6)}' fill='#7cc46a' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>
      <g fill='#ffe9a8'>${[[34, 50], [50, 46], [66, 50], [40, 64], [58, 64], [48, 78], [30, 40], [70, 40]].map(([x, y]) => `<ellipse cx='${x}' cy='${y}' rx='2.2' ry='3.2'/>`).join('')}</g>`),
    flower: svg(`<g fill='#ffd1e3' stroke='${O}' stroke-width='3.5'>${[0, 72, 144, 216, 288].map(a => `<circle cx='${50 + Math.cos((a - 90) * Math.PI / 180) * 25}' cy='${50 + Math.sin((a - 90) * Math.PI / 180) * 25}' r='19'/>`).join('')}</g><circle cx='50' cy='50' r='15' fill='#ffe066' stroke='${O}' stroke-width='3.5'/>${face(50, 49, 0.55)}`),
    cloud: svg(`<g fill='#ffffff' stroke='${O}' stroke-width='3.5'><path d='M22 76 C6 76 6 52 22 52 C20 34 44 28 52 42 C58 26 86 30 82 52 C96 54 96 76 80 76Z'/></g>${face(50, 60, 0.9)}`),
    rainbow: svg(`<g fill='none' stroke-width='9'><path d='M14 74 A36 36 0 0 1 86 74' stroke='#ff6f91'/><path d='M23 74 A27 27 0 0 1 77 74' stroke='#ffc46b'/><path d='M32 74 A18 18 0 0 1 68 74' stroke='#9be3a6'/></g>
      <path d='M5 78 C2 66 16 62 20 70 C26 62 38 68 34 78Z' fill='#fff' stroke='${O}' stroke-width='3'/><path d='M66 78 C62 68 74 62 80 70 C86 62 98 68 95 78Z' fill='#fff' stroke='${O}' stroke-width='3'/>`),
    butterfly: svg(`<g stroke='${O}' stroke-width='3.5' stroke-linejoin='round'>
      <path d='M48 46 C30 10 4 18 10 40 C14 54 34 54 48 50Z' fill='#c9a7ff'/><path d='M52 46 C70 10 96 18 90 40 C86 54 66 54 52 50Z' fill='#c9a7ff'/>
      <path d='M48 52 C30 56 16 76 28 84 C38 90 46 72 48 58Z' fill='#ffb3d6'/><path d='M52 52 C70 56 84 76 72 84 C62 90 54 72 52 58Z' fill='#ffb3d6'/>
      <rect x='45' y='36' width='10' height='44' rx='5' fill='${O}'/></g>
      <path d='M48 38 Q42 24 36 22 M52 38 Q58 24 64 22' fill='none' stroke='${O}' stroke-width='2.5' stroke-linecap='round'/>`),
    xoxo: label('xoxo', '#ff6fae'),
    love: label('love ♡', '#ffd1e3', '#ff4f9a'),
    cute: label('so cute!', '#c9a7ff'),
  } },
  { key: 'winter', label: 'winter ❄', stickers: {
    snowflake: svg(`<g stroke='#7fb8e6' stroke-width='6' stroke-linecap='round'>${[0, 60, 120].map(a => `<g transform='rotate(${a} 50 50)'><line x1='50' y1='8' x2='50' y2='92'/><path d='M40 18 L50 28 L60 18 M40 82 L50 72 L60 82' fill='none'/></g>`).join('')}</g><circle cx='50' cy='50' r='7' fill='#ffffff' stroke='#7fb8e6' stroke-width='3'/>`),
    candycane: svg(`<path d='M62 92 L62 34 A16 16 0 0 0 30 34' fill='none' stroke='${O}' stroke-width='18' stroke-linecap='round'/><path d='M62 92 L62 34 A16 16 0 0 0 30 34' fill='none' stroke='#fff' stroke-width='12' stroke-linecap='round'/><path d='M62 92 L62 34 A16 16 0 0 0 30 34' fill='none' stroke='#ff4f6d' stroke-width='12' stroke-dasharray='7 7' stroke-linecap='butt'/>`),
    gift: svg(`<rect x='14' y='40' width='72' height='52' rx='4' fill='#ff6fae' stroke='${O}' stroke-width='3.5'/><rect x='10' y='30' width='80' height='16' rx='4' fill='#ff8cc6' stroke='${O}' stroke-width='3.5'/>
      <rect x='44' y='30' width='12' height='62' fill='#ffe066' stroke='${O}' stroke-width='3'/>
      <path d='M50 30 C38 8 18 16 30 28Z M50 30 C62 8 82 16 70 28Z' fill='#ffe066' stroke='${O}' stroke-width='3' stroke-linejoin='round'/>`),
    tree: svg(`<rect x='43' y='80' width='14' height='14' fill='#a86b4c' stroke='${O}' stroke-width='3'/>
      <g fill='#5fbf7a' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'><path d='M50 16 L78 58 L22 58Z'/><path d='M50 34 L86 84 L14 84Z'/></g>
      <g>${[[38, 70, '#ff6fae'], [60, 64, '#ffe066'], [50, 50, '#c9a7ff'], [68, 78, '#9be7ff'], [30, 80, '#ffe066']].map(([x, y, c]) => `<circle cx='${x}' cy='${y}' r='4' fill='${c}' stroke='${O}' stroke-width='1.5'/>`).join('')}</g>
      <polygon points='${star(50, 14, 11, 5)}' fill='#ffe066' stroke='${O}' stroke-width='2.5' stroke-linejoin='round'/>`),
    mitten: svg(`<path d='M30 84 L30 40 C30 18 64 14 66 38 L66 46 C74 38 88 42 82 56 L70 74 L70 84Z' fill='#ff8cc6' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'/>
      <rect x='26' y='78' width='48' height='16' rx='6' fill='#ffffff' stroke='${O}' stroke-width='3.5'/><g fill='#fff'><circle cx='42' cy='40' r='3'/><circle cx='54' cy='52' r='3'/><circle cx='40' cy='62' r='3'/></g>`),
    snowman: svg(`<circle cx='50' cy='70' r='24' fill='#fff' stroke='${O}' stroke-width='3.5'/><circle cx='50' cy='34' r='18' fill='#fff' stroke='${O}' stroke-width='3.5'/>
      ${face(50, 32, 0.8)}<path d='M50 37 L62 39 L50 41Z' fill='#ff9f43'/>
      <path d='M32 48 Q50 56 68 48 L70 56 Q50 64 30 56Z' fill='#ff6fae' stroke='${O}' stroke-width='2.5'/>
      <g fill='${O}'><circle cx='50' cy='66' r='2.5'/><circle cx='50' cy='76' r='2.5'/></g>`),
    gingerbread: svg(`<path d='M50 8 C62 8 68 18 64 28 L84 34 C92 36 90 48 82 48 L66 46 L74 84 C76 92 64 96 60 88 L50 70 L40 88 C36 96 24 92 26 84 L34 46 L18 48 C10 48 8 36 16 34 L36 28 C32 18 38 8 50 8Z' fill='#c98b5b' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'/>
      <g fill='none' stroke='#fff' stroke-width='3' stroke-linecap='round'><path d='M20 41 L28 41 M72 41 L80 41 M30 86 L36 80 M64 80 L70 86'/></g>
      <g fill='${O}'><circle cx='45' cy='19' r='2.5'/><circle cx='55' cy='19' r='2.5'/></g><path d='M45 25 Q50 29 55 25' fill='none' stroke='${O}' stroke-width='2'/>
      <g fill='#ff6fae'><circle cx='50' cy='42' r='3.5'/><circle cx='50' cy='54' r='3.5'/></g>`),
    cocoa: svg(`<path d='M44 14 Q38 22 44 28 Q50 34 44 40 M58 14 Q52 22 58 28 Q64 34 58 40' fill='none' stroke='#c9a7ff' stroke-width='3' stroke-linecap='round' opacity='.8'/>
      <path d='M72 52 C90 50 90 76 70 74' fill='none' stroke='${O}' stroke-width='9'/><path d='M72 52 C90 50 90 76 70 74' fill='none' stroke='#ff8cc6' stroke-width='5'/>
      <path d='M18 44 L76 44 L70 88 Q68 94 62 94 L32 94 Q26 94 24 88Z' fill='#ff8cc6' stroke='${O}' stroke-width='3.5' stroke-linejoin='round'/>
      <ellipse cx='47' cy='44' rx='29' ry='6' fill='#8a5a44' stroke='${O}' stroke-width='3'/><g fill='#fff' stroke='${O}' stroke-width='1.5'><rect x='36' y='38' width='9' height='8' rx='2'/><rect x='50' y='37' width='9' height='8' rx='2' transform='rotate(15 54 41)'/></g>
      <path d='M40 66 C34 60 38 54 43 58 C48 54 52 60 46 66 L43 69Z' fill='#fff'/>`),
    joy: label('cozy ♡', '#ffffff', '#ff4f6d'),
  } },
  { key: 'y2k', label: 'y2k ✧', stickers: {
    flutter: svg(`<g stroke='${O}' stroke-width='3.5' stroke-linejoin='round'><path d='M48 48C30 6 0 14 8 34C0 52 28 62 48 52Z' fill='#ff8fd0'/><path d='M52 48C70 6 100 14 92 34C100 52 72 62 52 52Z' fill='#ff8fd0'/><path d='M48 54C24 54 12 76 28 86C40 94 48 74 49 58Z' fill='#a9c8ff'/><path d='M52 54C76 54 88 76 72 86C60 94 52 74 51 58Z' fill='#a9c8ff'/></g><rect x='46' y='34' width='8' height='44' rx='4' fill='${O}'/><path d='M48 36Q40 18 32 18M52 36Q60 18 68 18' fill='none' stroke='${O}' stroke-width='3' stroke-linecap='round'/>`),
    flipphone: svg(`<g stroke='${O}' stroke-width='3.5'><rect x='30' y='6' width='40' height='44' rx='9' fill='#ff6fae'/><rect x='36' y='13' width='28' height='28' rx='3' fill='#bfe9ff'/><rect x='30' y='52' width='40' height='43' rx='9' fill='#ff6fae'/></g><path d='M50 34c-9-6-10-14-4-15 2 0 4 2 4 4 0-2 2-4 4-4 6 1 5 9-4 15z' fill='#ff4f9a'/><g fill='#fff'>${[62, 72, 82].map(y => [40, 50, 60].map(x => `<circle cx='${x}' cy='${y}' r='3.2'/>`).join('')).join('')}</g>`),
    disc: svg(`<circle cx='50' cy='50' r='44' fill='#dfe4f5' stroke='${O}' stroke-width='3.5'/><path d='M50 50L22 16A44 44 0 0 1 62 8Z' fill='#ffb3e2'/><path d='M50 50L78 84A44 44 0 0 1 38 92Z' fill='#b3f0ff'/><path d='M50 50L90 32A44 44 0 0 1 94 56Z' fill='#fff2a8'/><circle cx='50' cy='50' r='13' fill='#fff' stroke='${O}' stroke-width='3'/><circle cx='50' cy='50' r='5' fill='${O}'/>`),
    starburst: svg(`<polygon points='${star(50, 50, 46, 22, 8)}' fill='#ff4fc3' stroke='${O}' stroke-width='3' stroke-linejoin='round'/><polygon points='${star(50, 50, 24, 9, 4)}' fill='#fff'/>`),
    jellyheart: svg(`<path d='M50 90C24 70 8 54 8 33C8 18 20 10 31 10C40 10 46 16 50 23C54 16 60 10 69 10C80 10 92 18 92 33C92 54 76 70 50 90Z' fill='#ff9fe0' stroke='#b13b9a' stroke-width='3.5'/><ellipse cx='29' cy='28' rx='13' ry='9' fill='#fff' opacity='.85' transform='rotate(-35 29 28)'/><path d='M34 66Q50 82 70 62' fill='none' stroke='#fff' stroke-width='5' stroke-linecap='round' opacity='.5'/>`),
    skullbow: svg(`<g stroke='${O}' stroke-width='3.5' stroke-linejoin='round'><path d='M50 18C24 18 14 36 16 52C17 64 26 68 30 72L32 86H68L70 72C74 68 83 64 84 52C86 36 76 18 50 18Z' fill='#fff'/><path d='M62 22C54 4 36 10 46 22C38 34 56 38 62 22ZM62 22C68 4 90 10 78 22C90 34 68 38 62 22Z' fill='#ff4fc3'/></g><g fill='${O}'><ellipse cx='36' cy='50' rx='9' ry='10'/><ellipse cx='64' cy='50' rx='9' ry='10'/><path d='M50 62l-4 8h8z'/></g><path d='M42 76v10M50 76v10M58 76v10' stroke='${O}' stroke-width='2.5'/>`),
    omg: label('omg ♡', '#ff4fc3'),
    xo: label('cute ✧', '#a9c8ff', '#6a2a6e'),
  } },
];

export const presetURL = (svgText) => `data:image/svg+xml,${encodeURIComponent(svgText)}`;

function findPreset(key) {
  for (const sheet of STICKER_SHEETS) if (sheet.stickers[key]) return sheet.stickers[key];
  return null;
}

/** The sticker asset for a preset, baking and saving it the first time. */
export async function presetAsset(key) {
  const existing = (await getAll('assets')).find(a => a.presetKey === key);
  if (existing) return existing;
  const svgText = findPreset(key);
  if (!svgText) return null;
  const { canvas } = bake(await loadImage(presetURL(svgText)), { border: 10 });
  return saveBlobAsset(await toBlob(canvas), { kind: 'sticker-preset', name: `${key} sticker`, w: canvas.width, h: canvas.height, presetKey: key });
}

// ---------- sticker maker window ----------
const BORDER_COLORS = ['#ffffff', '#ffd1e3', '#ff6fae', '#c9a7ff', '#ffe066', '#9fd8cb', '#2b2b2b'];

/**
 * Let her turn an asset into a sticker.
 * Resolves { asset, replace, pad, k } or null if cancelled.
 */
export async function openStickerMaker(source, { replaceLabel = null } = {}) {
  const img = await loadImage(await assetURL(source));
  let border = 14, color = '#ffffff';

  const preview = h('div', { class: 'sticker-preview' });
  const out = h('output', {}, `${border}`);
  const slider = h('input', { type: 'range', min: 0, max: 40, value: border });
  const swatches = h('div', { class: 'swatches' }, BORDER_COLORS.map(c =>
    h('button', { type: 'button', class: `swatch${c === color ? ' on' : ''}`, style: { background: c }, title: c, onclick: (e) => {
      color = c;
      swatches.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s === e.currentTarget));
      draw();
    } })));
  const custom = h('input', { type: 'color', value: color, title: 'Any color', oninput: () => { color = custom.value; swatches.querySelectorAll('.swatch').forEach(s => s.classList.remove('on')); draw(); } });

  let result = null;
  const finish = async (replace) => {
    const res = await makeStickerAsset(source, { border, color });
    status('Made a sticker ✿ it’s in your stickers tab');
    result = { ...res, replace };
    dlg.close();
  };

  const dlg = h('dialog', { class: 'window dialog sticker-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '✿ make a sticker')),
    h('div', { class: 'window-body' },
      preview,
      h('label', { class: 'cz-row' }, h('span', { class: 'cz-label' }, 'Border'), h('span', { class: 'cz-ctl' }, slider, out)),
      h('div', { class: 'cz-row' }, h('span', { class: 'cz-label' }, 'Border color'), h('span', { class: 'cz-ctl' }, swatches, custom)),
      h('p', { class: 'hint' }, 'the border follows the shape of see-through pictures (lasso cuts, PNGs); photos get rounded corners'),
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Cancel'),
        replaceLabel && h('button', { type: 'button', class: 'btn primary', onclick: () => finish(true) }, `✿ ${replaceLabel}`),
        h('button', { type: 'button', class: 'btn primary', onclick: () => finish(false) }, '✿ save sticker'))));

  let raf = 0;
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const { canvas } = bake(img, { border, color });   // same size as the saved one, shrunk by CSS
      canvas.className = 'sticker-canvas';
      preview.replaceChildren(canvas);
    });
  }
  slider.addEventListener('input', () => { border = +slider.value; out.textContent = border; draw(); });

  return new Promise((resolve) => {
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    draw();
    dlg.showModal();
  });
}
