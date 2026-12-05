// Her home page, laid out like an old personal site: the shelf and diary fixed in
// the middle, and windows she adds, edits, removes and drags on either side.
// Layout record ('settings' store, id 'home'):
//   { id: 'home', layout: 2, columns: { left, right: [windowId] }, windows: { id: {...} } }

import { get } from './db.js';
import { commit } from './history.js';
import { importFiles, assetURL } from './assets.js';
import { mountShelf } from './shelf.js';
import { diaryBlock } from './diary.js';
import { sitemapBlock } from './pages.js';
import { openSiteShare } from './siteshare.js';
import { openVisitDialog } from './visit.js';
import { WIDGETS } from './widgets.js';
import { trackerWindow } from './tracker.js';
import { h, uid, clone, status } from './util.js';

const MIME = 'application/x-htmljournal-window';
const COLUMNS = ['left', 'right'];
const LINKS = { type: 'links', title: '➳ quick links', links: [] };

export const DEFAULT_HOME = {
  id: 'home',
  layout: 2,
  columns: { left: ['links'], right: ['about', 'hello'] },
  windows: {
    links: LINKS,
    about: { type: 'about', title: '✿ about me', photos: [], name: '', text: 'press ✎ to tell the web about you ♡', mood: '', currently: '' },
    hello: { type: 'text', title: '♡ note', text: 'drag the side windows by their title bar to move them ✿ add more with “+ add window”' },
  },
};

// [field, label, kind]
const TYPES = {
  ...WIDGETS,
  about: { label: '♡ about me', fresh: { title: '✿ about me', photos: [], name: '', text: '', mood: '', currently: '' },
    fields: [['title', 'Window title'], ['photos', 'Picture', 'photo'], ['name', 'Name'], ['text', 'About you', 'long'], ['mood', 'Mood'], ['currently', 'Currently…']] },
  text: { label: '✎ text window', fresh: { title: '♡ note', text: '' },
    fields: [['title', 'Window title'], ['text', 'Words', 'long']] },
  picture: { label: '❀ picture window', fresh: { title: '❀ pictures', photos: [], caption: '' },
    fields: [['title', 'Window title'], ['photos', 'Pictures (several make a slideshow)', 'photos'], ['caption', 'Caption']] },
};

/** There is always exactly one tracker; she can only move it around. */
function withTracker(home) {
  for (const [id, w] of Object.entries(home.windows)) if (w.type === 'tracker' && id !== 'tracker') delete home.windows[id];
  home.windows.tracker = { type: 'tracker', title: '✿ my tracker' };
  const placed = COLUMNS.flatMap(c => home.columns[c] ?? []);
  for (const c of COLUMNS) home.columns[c] = (home.columns[c] ?? []).filter(id => home.windows[id]);
  if (!placed.includes('tracker')) home.columns.left.unshift('tracker');
  return home;
}

async function loadHome() {
  const home = clone((await get('settings', 'home')) ?? DEFAULT_HOME);
  if (home.layout !== 2) {          // the first layout let windows sit in the middle
    const mine = ['left', 'center', 'right'].flatMap(c => home.columns[c] ?? []).filter(id => home.windows[id] && id !== 'links');
    home.windows.links ??= clone(LINKS);
    home.columns = { left: ['links'], right: mine };
    home.layout = 2;
  }
  return withTracker(home);
}

async function slideshow(ids) {
  const img = h('img', { class: 'win-photo', alt: '' });
  let i = 0;
  const show = async (n) => { i = (n + ids.length) % ids.length; img.src = await assetURL(ids[i]); count.textContent = `${i + 1} / ${ids.length}`; };
  const count = h('span', { class: 'tiny' });
  await show(0);
  return h('div', { class: 'slides' }, img, ids.length > 1 && h('div', { class: 'slide-nav' },
    h('button', { class: 'mini', 'aria-label': 'Previous picture', onclick: () => show(i - 1) }, '◀'), count,
    h('button', { class: 'mini', 'aria-label': 'Next picture', onclick: () => show(i + 1) }, '▶')));
}

async function windowBody(w, change) {
  if (w.type === 'tracker') return trackerWindow();
  if (WIDGETS[w.type]) return WIDGETS[w.type].body(w, assetURL, change);
  const photos = w.photos?.length ? await slideshow(w.photos) : null;
  if (w.type === 'about') {
    return [photos, w.name && h('h3', {}, w.name), w.text && h('p', {}, w.text),
      w.mood && h('p', {}, h('strong', {}, 'mood: '), w.mood),
      w.currently && h('p', {}, h('strong', {}, 'currently: '), w.currently)];
  }
  if (w.type === 'picture') return [photos ?? h('p', { class: 'hint' }, 'press ✎ to add pictures'), w.caption && h('p', { class: 'caption' }, w.caption)];
  return [h('p', {}, w.text || h('span', { class: 'hint' }, 'press ✎ to write here'))];
}

/** A little list she can add lines to. */
function rowsField(draft, key, label, parts) {
  const rows = (draft[key] ??= []);
  const list = h('div', { class: 'rows' });
  const draw = () => list.replaceChildren(...rows.map((row, i) => h('div', { class: 'row' },
    parts.map(([part, hint, type]) => h('input', { type, maxlength: 200, placeholder: hint, 'aria-label': hint, value: row[part] ?? '',
      oninput: (e) => { row[part] = e.target.value; } })),
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Remove line', onclick: () => { rows.splice(i, 1); draw(); } }, '×'))));
  const add = () => { rows.push(Object.fromEntries(parts.map(([part]) => [part, '']))); draw(); };
  if (!rows.length) add(); else draw();
  return h('div', {}, h('span', {}, label), list, h('button', { type: 'button', class: 'btn small', onclick: add }, '+ line'));
}

function editDialog(w, onSave) {
  const draft = clone(w);
  const inputs = TYPES[w.type].fields.map(([key, label, kind, parts]) => {
    if (kind === 'rows') return rowsField(draft, key, label, parts);
    if (kind === 'photo' || kind === 'photos') {
      const many = kind === 'photos';
      const info = h('span', { class: 'tiny' });
      draft.photos ??= [];
      const sync = () => { info.textContent = draft.photos.length ? `${draft.photos.length} picture${draft.photos.length === 1 ? '' : 's'}` : 'none yet'; };
      const file = h('input', { type: 'file', accept: 'image/*', multiple: many, onchange: async () => {
        const added = (await importFiles([...file.files], 'ui', 900)).map(a => a.id);
        draft.photos = many ? [...draft.photos, ...added] : added.slice(0, 1);
        file.value = '';
        sync();
      } });
      sync();
      return h('div', {}, h('span', {}, label), file, info,
        h('button', { type: 'button', class: 'btn small', onclick: () => { draft.photos = []; sync(); } }, 'clear'));
    }
    const input = kind === 'long' ? h('textarea', { rows: 5, maxlength: 2000 }) : h('input', { type: 'text', maxlength: 80 });
    input.value = draft[key] ?? '';
    input.addEventListener('input', () => { draft[key] = input.value; });
    return h('label', {}, label, input);
  });
  const dlg = h('dialog', { class: 'window dialog win-edit' },
    h('div', { class: 'titlebar' }, h('span', {}, 'edit window')),
    h('form', { method: 'dialog', class: 'window-body' }, inputs,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close('cancel') }, 'Cancel'),
        h('button', { value: 'ok', class: 'btn primary' }, 'Save ♡'))));
  dlg.addEventListener('close', () => { dlg.remove(); if (dlg.returnValue === 'ok') onSave(draft); });
  document.body.append(dlg);
  dlg.showModal();
}

export async function mountHome(root, { go }) {
  const columns = Object.fromEntries(COLUMNS.map(c => [c, h('div', { class: `column column-${c}`, dataset: { column: c } })]));
  const middle = h('div', { class: 'column column-center' });
  const page = h('main', { class: 'home-view' }, h('div', { class: 'home' }, columns.left, middle, columns.right));
  root.append(page);

  let home = await loadHome();

  async function save(label, fn) {
    const before = (await get('settings', 'home')) ?? null;
    const after = clone(home);
    fn(after);
    await commit(label, [{ store: 'settings', key: 'home', before, after }]);
    home = after;
    status(label);
    await render();
  }

  /** Let a title bar pick up its window. */
  function grip(bar, id) {
    bar.draggable = true;
    bar.classList.add('grip');
    bar.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(MIME, id);
      e.dataTransfer.effectAllowed = 'move';
      const box = bar.closest('[data-window]');
      e.dataTransfer.setDragImage(box, 20, 12);
      box.classList.add('dragging');
    });
    bar.addEventListener('dragend', () => bar.closest('[data-window]')?.classList.remove('dragging'));
  }

  function move(id, column, index) {
    return save('Moved a window', (next) => {
      for (const c of COLUMNS) next.columns[c] = next.columns[c].filter(x => x !== id);
      next.columns[column].splice(index, 0, id);
    });
  }

  const dropIndex = (col, y, id) => {
    const others = [...col.querySelectorAll(':scope > [data-window]')].filter(el => el.dataset.window !== id);
    const i = others.findIndex(el => { const r = el.getBoundingClientRect(); return y < r.top + Math.min(r.height / 2, 120); });
    return i < 0 ? others.length : i;
  };
  for (const col of Object.values(columns)) {
    col.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes(MIME)) return;
      e.preventDefault();
      col.classList.add('drop-here');
    });
    col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop-here'); });
    col.addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData(MIME);
      col.classList.remove('drop-here');
      if (!id) return;
      e.preventDefault();
      move(id, col.dataset.column, dropIndex(col, e.clientY, id));
    });
  }

  // the middle never moves: her pages, then the shelf, then the diary
  const pages = sitemapBlock({ go });
  pages.el.querySelector('.window-body').append(h('div', { class: 'site-actions' },
    h('button', { class: 'btn', onclick: openSiteShare }, '💌 share my site'),
    h('button', { class: 'btn', onclick: () => openVisitDialog({ go }) }, '👀 visit a site')));
  middle.append(pages.el);
  const shelf = await mountShelf(middle, { go });
  const diary = diaryBlock();
  middle.append(diary.el);

  async function userWindow(id) {
    const w = home.windows[id];
    const fixed = w?.type === 'tracker';
    if (!w || (!fixed && !TYPES[w.type])) return null;
    const bar = h('div', { class: 'titlebar' }, h('span', {}, w.title),
      !fixed && h('span', { class: 'win-tools' },
        h('button', { class: 'mini', title: 'Edit window', 'aria-label': `Edit ${w.title}`, onclick: () => editDialog(w, (next) => save('Edited a window', (r) => { r.windows[id] = next; })) }, '✎'),
        h('button', { class: 'mini', title: 'Remove window', 'aria-label': `Remove ${w.title}`, onclick: () => {
          if (!confirm(`Remove the window "${w.title}"? (You can undo with Ctrl+Z.)`)) return;
          save('Removed a window', (next) => {
            delete next.windows[id];
            for (const c of COLUMNS) next.columns[c] = next.columns[c].filter(x => x !== id);
          });
        } }, '×')));
    grip(bar, id);
    const body = h('div', { class: 'window-body' });
    // something ticked or typed inside a window: save it and redraw only that window, so music keeps playing
    async function fill(current) {
      body.replaceChildren(...[await windowBody(current, async (label, fn) => {
        const before = (await get('settings', 'home')) ?? null;
        const after = clone(home);
        if (!after.windows[id]) return;
        fn(after.windows[id]);
        await commit(label, [{ store: 'settings', key: 'home', before, after }]);
        home = after;
        status(label);
        await fill(after.windows[id]);
        return body;
      })].flat().filter(Boolean));
    }
    await fill(w);
    return h('section', { class: `window home-window home-${w.type}`, dataset: { window: id } }, bar, body);
  }

  function adder(column) {
    const sel = h('select', { class: 'add-window', 'aria-label': `Add a window to the ${column} column`, onchange: () => {
      const type = sel.value;
      sel.value = '';
      if (!type) return;
      const id = `w-${uid()}`;
      const w = { type, ...clone(TYPES[type].fresh) };
      editDialog(w, (next) => save('Added a window', (r) => {
        r.windows[id] = next;
        r.columns[column].push(id);
      }));
    } }, h('option', { value: '' }, '+ add window'), Object.entries(TYPES).map(([key, t]) => h('option', { value: key }, t.label)));
    return sel;
  }

  async function render() {
    for (const c of COLUMNS) {
      const parts = await Promise.all(home.columns[c].map(userWindow));
      columns[c].replaceChildren(...parts.filter(Boolean), adder(c));
    }
  }

  await pages.render();
  await diary.render();
  await render();

  return {
    async afterHistory() {
      home = await loadHome();
      await Promise.all([pages.render(), shelf.afterHistory(), diary.render()]);
      await render();
    },
    unmount() {},
  };
}
