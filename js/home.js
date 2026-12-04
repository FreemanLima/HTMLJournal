// Her home page: an old-web blog made of windows in three columns. She drags them
// by their title bars, and adds, edits or removes them.
// Layout record ('settings' store, id 'home'):
//   { id: 'home', columns: { left, center, right: [windowId] }, windows: { id: {...} } }
// 'shelf' and 'diary' are built in: movable, never removed.

import { get } from './db.js';
import { commit } from './history.js';
import { importFiles, assetURL } from './assets.js';
import { mountShelf } from './shelf.js';
import { diaryBlock } from './diary.js';
import { h, uid, clone, status } from './util.js';

const MIME = 'application/x-htmljournal-window';
const COLUMNS = ['left', 'center', 'right'];

const DEFAULT_HOME = {
  id: 'home',
  columns: { left: ['about'], center: ['shelf', 'diary'], right: ['hello'] },
  windows: {
    about: { type: 'about', title: '✿ about me', photos: [], name: '', text: 'press ✎ to tell the web about you ♡', mood: '', currently: '' },
    hello: { type: 'text', title: '♡ note', text: 'drag windows by their title bar to move them ✿ add more with “+ add window”' },
  },
};

// [field, label, kind]
const TYPES = {
  about: { label: '♡ about me', fresh: { title: '✿ about me', photos: [], name: '', text: '', mood: '', currently: '' },
    fields: [['title', 'Window title'], ['photos', 'Picture', 'photo'], ['name', 'Name'], ['text', 'About you', 'long'], ['mood', 'Mood'], ['currently', 'Currently…']] },
  text: { label: '✎ text window', fresh: { title: '♡ note', text: '' },
    fields: [['title', 'Window title'], ['text', 'Words', 'long']] },
  picture: { label: '❀ picture window', fresh: { title: '❀ pictures', photos: [], caption: '' },
    fields: [['title', 'Window title'], ['photos', 'Pictures (several make a slideshow)', 'photos'], ['caption', 'Caption']] },
};

async function loadHome() {
  const home = clone((await get('settings', 'home')) ?? DEFAULT_HOME);
  const placed = COLUMNS.flatMap(c => (home.columns[c] ??= []));
  for (const built of ['shelf', 'diary']) if (!placed.includes(built)) home.columns.center.push(built);
  return home;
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

async function windowBody(w) {
  const photos = w.photos?.length ? await slideshow(w.photos) : null;
  if (w.type === 'about') {
    return [photos, w.name && h('h3', {}, w.name), w.text && h('p', {}, w.text),
      w.mood && h('p', {}, h('strong', {}, 'mood: '), w.mood),
      w.currently && h('p', {}, h('strong', {}, 'currently: '), w.currently)];
  }
  if (w.type === 'picture') return [photos ?? h('p', { class: 'hint' }, 'press ✎ to add pictures'), w.caption && h('p', { class: 'caption' }, w.caption)];
  return [h('p', {}, w.text || h('span', { class: 'hint' }, 'press ✎ to write here'))];
}

function editDialog(w, onSave) {
  const draft = clone(w);
  const inputs = TYPES[w.type].fields.map(([key, label, kind]) => {
    if (kind === 'photo' || kind === 'photos') {
      const many = kind === 'photos';
      const info = h('span', { class: 'tiny' });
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
  const page = h('main', { class: 'home-view' }, h('div', { class: 'home' }, COLUMNS.map(c => columns[c])));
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

  // the two built-in blocks are made once and only moved around
  const shelfBox = h('div', { dataset: { window: 'shelf' } });
  const shelf = await mountShelf(shelfBox, { go });
  grip(shelfBox.querySelector('.titlebar'), 'shelf');
  const diary = diaryBlock();
  diary.el.dataset.window = 'diary';
  grip(diary.bar, 'diary');

  async function userWindow(id) {
    const w = home.windows[id];
    if (!w || !TYPES[w.type]) return null;
    const bar = h('div', { class: 'titlebar' }, h('span', {}, w.title),
      h('span', { class: 'win-tools' },
        h('button', { class: 'mini', title: 'Edit window', 'aria-label': `Edit ${w.title}`, onclick: () => editDialog(w, (next) => save('Edited a window', (r) => { r.windows[id] = next; })) }, '✎'),
        h('button', { class: 'mini', title: 'Remove window', 'aria-label': `Remove ${w.title}`, onclick: () => {
          if (!confirm(`Remove the window "${w.title}"? (You can undo with Ctrl+Z.)`)) return;
          save('Removed a window', (next) => {
            delete next.windows[id];
            for (const c of COLUMNS) next.columns[c] = next.columns[c].filter(x => x !== id);
          });
        } }, '×')));
    grip(bar, id);
    return h('section', { class: `window home-window home-${w.type}`, dataset: { window: id } }, bar,
      h('div', { class: 'window-body' }, await windowBody(w)));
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
        const list = r.columns[column];
        const diaryAt = list.indexOf('diary');       // keep new windows above a long diary
        list.splice(diaryAt < 0 ? list.length : diaryAt, 0, id);
      }));
    } }, h('option', { value: '' }, '+ add window'), Object.entries(TYPES).map(([key, t]) => h('option', { value: key }, t.label)));
    return sel;
  }

  async function render() {
    for (const c of COLUMNS) {
      const parts = await Promise.all(home.columns[c].map(id => (id === 'shelf' ? shelfBox : id === 'diary' ? diary.el : userWindow(id))));
      const list = parts.filter(Boolean);
      const at = list.indexOf(diary.el);
      list.splice(at < 0 ? list.length : at, 0, adder(c));
      columns[c].replaceChildren(...list);
    }
  }

  await diary.render();
  await render();

  return {
    async afterHistory() {
      home = await loadHome();
      await Promise.all([shelf.afterHistory(), diary.render()]);
      await render();
    },
    unmount() {},
  };
}
