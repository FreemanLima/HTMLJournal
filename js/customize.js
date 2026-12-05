// The "✿ customize" window: one place where she changes every word, color, font
// and decoration. Changes preview live and save as undoable steps.

import {
  settings, saveSettings, previewSettings, onSettingsChange,
  lookPreset, DEFAULTS, TILES, PALETTES, tileImage, getPath, setPath,
} from './settings.js';
import { CURSORS } from './cursors.js';
import { allFonts, uploadedFonts, addFontFile, removeFont } from './fonts.js';
import { importFiles, assetURL } from './assets.js';
import { PAPERS } from './papers.js';
import { h, clone, status } from './util.js';

// Each tab: [path, label, type, ...options]
const TABS = [
  { key: 'text', label: 'words', fields: [
    ['text.siteTitle', 'Site title (browser tab)', 'text'],
    ['text.shelfTitle', 'Shelf window title', 'text'],
    ['text.marquee', 'Scrolling welcome message', 'textarea'],
    ['text.tip', 'Shelf tip line', 'text'],
    ['text.libraryTitle', 'Scrap box title', 'text'],
    ['text.emptyHint', 'Empty page message', 'text'],
    ['text.statusDone', 'Status bar resting text', 'text'],
    ['text.zone', 'Status bar corner', 'text'],
  ] },
  { key: 'colors', label: 'colors', fields: [
    ['colors', 'Quick palettes', 'palettes'],
    ['colors.bg', 'Background', 'color'],
    ['colors.tileInk', 'Background pattern', 'color'],
    ['colors.titleA', 'Title bar (left)', 'color'],
    ['colors.titleB', 'Title bar (right)', 'color'],
    ['colors.titleText', 'Title bar text', 'color'],
    ['colors.window', 'Windows & buttons', 'color'],
    ['colors.ink', 'Menu text', 'color'],
    ['colors.accent', 'Accent (selection, links)', 'color'],
    ['colors.desk', 'Desk under the journal', 'color'],
  ] },
  { key: 'background', label: 'background', fields: [
    ['background.tile', 'Pattern', 'tile'],
    ['background.tileSize', 'Pattern size', 'range', 16, 256, 'px'],
  ] },
  { key: 'fonts', label: 'fonts', fields: [
    ['fonts.ui', 'Menus & buttons', 'font'],
    ['fonts.uiSize', 'Menu text size', 'range', 10, 18, 'px'],
    ['fonts.title', 'Titles', 'font'],
    ['fonts.journal', 'Journal writing (new text)', 'font'],
    [null, 'My fonts', 'myfonts'],
  ] },
  { key: 'cursor', label: 'cursor', fields: [
    ['cursor.sparkles', 'Sparkle trail', 'checkbox'],
    ['cursor.glyphs', 'Sparkle shapes (any symbols or emoji)', 'text'],
    ['cursor.colors.0', 'Sparkle color 1', 'color'],
    ['cursor.colors.1', 'Sparkle color 2', 'color'],
    ['cursor.colors.2', 'Sparkle color 3', 'color'],
    ['cursor.colors.3', 'Sparkle color 4', 'color'],
    ['cursor.image', 'Cursor', 'cursorpick'],
  ] },
  { key: 'defaults', label: 'defaults', fields: [
    ['defaults.paper', 'Paper for new spreads', 'paper'],
    ['defaults.tilt', 'How crooked photos land', 'range', 0, 15, '°'],
    ['defaults.ink', 'Ink color for new text', 'color'],
    ['defaults.textSize', 'Size of new text', 'range', 16, 96, 'px'],
    ['defaults.overhang', 'How far things can hang off the page', 'range', 0, 160, 'px'],
  ] },
];

let win = null;

export function openCustomize() {
  if (win) { win.querySelector('.cz-tab.on')?.focus(); return; }
  let tab = TABS[0].key;

  const body = h('div', { class: 'cz-body' });
  const tabs = h('div', { class: 'tabs cz-tabs' }, TABS.map(t =>
    h('button', { class: 'tab cz-tab', dataset: { key: t.key }, onclick: () => { tab = t.key; render(); } }, t.label)));

  const close = () => { off(); win.remove(); win = null; };
  const titlebar = h('div', { class: 'titlebar' },
    h('span', {}, '✿ customize'),
    h('span', { class: 'titlebar-buttons' }, h('button', { class: 'tb-close', title: 'Close', onclick: close }, '×')));

  win = h('section', { class: 'window customize', role: 'dialog', 'aria-label': 'Customize' },
    titlebar,
    h('div', { class: 'window-body' },
      tabs, body,
      h('div', { class: 'cz-foot' },
        h('button', { class: 'btn small', onclick: resetTab }, '↺ reset this tab'),
        h('span', { class: 'hint' }, 'saves by itself · Ctrl+Z undoes'))));
  document.body.append(win);
  makeDraggable(win, titlebar);

  const off = onSettingsChange(() => {
    // Don't yank the field she's typing in.
    if (!win?.contains(document.activeElement) || document.activeElement.type !== 'text') render();
  });

  function resetTab() {
    const next = clone(settings());
    const preset = lookPreset(next.look)[tab];      // "reset" means this look's own
    next[tab] = { ...clone(DEFAULTS[tab]), ...clone(preset ?? {}) };
    saveSettings(next, `Reset ${TABS.find(t => t.key === tab).label}`);
  }

  function render() {
    for (const b of tabs.children) b.classList.toggle('on', b.dataset.key === tab);
    const def = TABS.find(t => t.key === tab);
    body.replaceChildren(...def.fields.map(f => field(...f)));
  }

  render();
}

// ---------- fields ----------
function draftWith(path, value) {
  return setPath(clone(settings()), path, value);
}
const live = (path, value) => previewSettings(draftWith(path, value));
const save = (path, value, label) => saveSettings(draftWith(path, value), `Changed ${label.toLowerCase()}`);

function row(label, ...controls) {
  return h('label', { class: 'cz-row' }, h('span', { class: 'cz-label' }, label), h('span', { class: 'cz-ctl' }, ...controls));
}

function field(path, label, type, ...opts) {
  const value = path ? getPath(settings(), path) : null;
  switch (type) {
    case 'text':
    case 'textarea': {
      const el = h(type === 'text' ? 'input' : 'textarea', { type: 'text', rows: 2 });
      el.value = value;
      el.addEventListener('change', () => save(path, el.value, label));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && type === 'text') el.blur(); });
      return row(label, el);
    }
    case 'color': {
      const el = h('input', { type: 'color', value });
      el.addEventListener('input', () => live(path, el.value));
      el.addEventListener('change', () => save(path, el.value, label));
      return row(label, el);
    }
    case 'range': {
      const [min, max, unit] = opts;
      const out = h('output', {}, `${value}${unit}`);
      const el = h('input', { type: 'range', min, max, value });
      el.addEventListener('input', () => { out.textContent = `${el.value}${unit}`; live(path, +el.value); });
      el.addEventListener('change', () => save(path, +el.value, label));
      return row(label, el, out);
    }
    case 'checkbox': {
      const el = h('input', { type: 'checkbox', checked: value });
      el.addEventListener('change', () => save(path, el.checked, label));
      return row(label, el);
    }
    case 'font': {
      const el = h('select', {}, allFonts().map(f => h('option', { value: f.key, selected: f.key === value, style: { fontFamily: f.css } }, f.label)));
      el.addEventListener('change', () => save(path, el.value, label));
      return row(label, el);
    }
    case 'paper': {
      const el = h('select', {}, PAPERS.map(p => h('option', { value: p.key, selected: p.key === value }, p.label)));
      el.addEventListener('change', () => save(path, el.value, label));
      return row(label, el);
    }
    case 'tile': return tilePicker(path, label, value);
    case 'myfonts': return myFonts(label);
    case 'cursorpick': return cursorPicker(path, label, value);
    case 'palettes': return palettePicker(label);
    default: return h('span');
  }
}

function tilePicker(path, label, value) {
  const ink = settings().colors.tileInk;
  const grid = h('div', { class: 'cz-tiles' });
  const pick = (v) => save(path, v, label);
  (async () => {
    const buttons = await Promise.all(Object.entries(TILES).map(async ([key, t]) =>
      h('button', { type: 'button', class: `cz-tile${key === value ? ' on' : ''}`, title: t.label,
        style: { backgroundColor: settings().colors.bg, backgroundImage: await tileImage(key, ink) },
        onclick: () => pick(key) }, h('span', {}, t.label))));
    const mine = typeof value === 'string' && value.startsWith('asset:');
    const upload = fileButton('image/*', async (file) => {
      const [asset] = await importFiles([file], 'ui', 512);
      if (asset) pick(`asset:${asset.id}`);
    });
    const myTile = h('button', { type: 'button', class: `cz-tile${mine ? ' on' : ''}`, title: 'Use my own picture',
      style: mine ? { backgroundImage: await tileImage(value) } : {},
      onclick: () => upload.click() }, h('span', {}, mine ? 'mine ✎' : '+ my picture'));
    grid.replaceChildren(...buttons, myTile, upload);
  })();
  return h('div', { class: 'cz-block' }, h('div', { class: 'cz-label' }, label), grid);
}

function palettePicker(label) {
  const current = JSON.stringify(settings().colors);
  return h('div', { class: 'cz-block' },
    h('div', { class: 'cz-label' }, label),
    h('div', { class: 'cz-palettes' }, PALETTES.map(p => {
      const c = p.colors;
      return h('button', { type: 'button', class: `cz-palette${JSON.stringify(c) === current ? ' on' : ''}`,
        title: p.name, onclick: () => saveSettings({ ...clone(settings()), colors: clone(c) }, `Palette: ${p.name}`) },
        h('span', { class: 'cz-chips' }, [c.bg, c.titleA, c.titleB, c.window, c.accent].map(col =>
          h('i', { style: { background: col } }))),
        h('span', {}, p.name));
    })));
}

function cursorPicker(path, label, value) {
  const mine = value && !value.startsWith('preset:');
  const input = fileButton('image/*', async (file) => {
    const [asset] = await importFiles([file], 'ui', 32);
    if (asset) save(path, asset.id, label);
  });
  const choice = (val, title, content) => h('button', {
    type: 'button', class: `cz-cursor${(value ?? null) === val ? ' on' : ''}`, title,
    onclick: () => save(path, val, label) }, content);
  const myBtn = h('button', { type: 'button', class: `cz-cursor${mine ? ' on' : ''}`, title: 'Use my own tiny picture',
    onclick: () => input.click() }, mine ? h('img', { alt: '' }) : h('span', {}, '+ mine'));
  if (mine) assetURL(value).then(u => { myBtn.querySelector('img').src = u; });
  return h('div', { class: 'cz-block' },
    h('div', { class: 'cz-label' }, label),
    h('div', { class: 'cz-cursors' },
      choice(null, 'Normal arrow', h('span', {}, 'normal')),
      Object.entries(CURSORS).map(([key, c]) => choice(`preset:${key}`, c.label, h('img', { src: c.url, alt: c.label }))),
      myBtn, input),
    h('p', { class: 'hint' }, 'hover a button to try it · your own picture gets shrunk to 32px'));
}

function myFonts(label) {
  const list = h('ul', { class: 'cz-fonts' }, uploadedFonts().map(f =>
    h('li', {}, h('span', { style: { fontFamily: f.css, fontSize: '18px' } }, f.label.replace(' (mine)', '')),
      h('button', { type: 'button', class: 'mini', title: 'Remove font', onclick: async () => {
        if (!confirm(`Remove the font "${f.label}"? Text using it falls back to the default.`)) return;
        await removeFont(f.key);
        await saveSettings(clone(settings()), 'Removed a font');
      } }, '×'))));
  const input = fileButton('.ttf,.otf,.woff,.woff2,font/*', async (file) => {
    try {
      const font = await addFontFile(file);
      status(`Added the font "${font.label}" ✿`);
      await saveSettings(clone(settings()), 'Added a font');   // refreshes every font menu
    } catch {
      status(`Couldn't read "${file.name}" as a font`);
    }
  });
  return h('div', { class: 'cz-block' },
    h('div', { class: 'cz-label' }, label),
    uploadedFonts().length ? list : h('p', { class: 'hint' }, 'none yet: add .ttf, .otf or .woff files (free fonts from dafont.com, Google Fonts…)'),
    h('button', { type: 'button', class: 'btn small', onclick: () => input.click() }, '+ add a font file'),
    input);
}

function fileButton(accept, onFile) {
  const input = h('input', { type: 'file', accept, hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (file) await onFile(file);
  });
  return input;
}

function makeDraggable(el, handle) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => {
      el.style.left = `${Math.max(0, Math.min(innerWidth - 60, ev.clientX - dx))}px`;
      el.style.top = `${Math.max(0, Math.min(innerHeight - 30, ev.clientY - dy))}px`;
      el.style.right = 'auto';
    };
    const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
}
