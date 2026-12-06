// The side windows: adding, editing, removing and dragging them. Used by the home
// page and by her blog pages. They work on a record holding
//   { columns: { left: [windowId], right: [windowId] }, windows: { id: {...} } }

import { importFiles, assetURL } from './assets.js';
import { WIDGETS } from './widgets.js';
import { trackerWindow } from './tracker.js';
import { h, uid, clone } from './util.js';

const MIME = 'application/x-htmljournal-window';
export const COLUMNS = ['left', 'right'];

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

export async function windowBody(w, change) {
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
    if (kind === 'select') {
      const sel = h('select', { onchange: () => { draft[key] = sel.value; } }, parts.map(([v, t]) => h('option', { value: v }, t)));
      sel.value = draft[key] ?? parts[0][0];
      return h('label', {}, label, sel);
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

/**
 * Two columns of windows. record() gives the current record;
 * change(label, fn) saves it after fn has altered a copy.
 * Returns { columns: { left, right }, render }.
 */
export function sideColumns({ record, change }) {
  const columns = Object.fromEntries(COLUMNS.map(c => [c, h('div', { class: `column column-${c}`, dataset: { column: c } })]));

  async function save(label, fn) {
    await change(label, fn);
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
      if (!id || !record().windows[id]) return;
      e.preventDefault();
      move(id, col.dataset.column, dropIndex(col, e.clientY, id));
    });
  }

  /** A floating window sits wherever she puts it; x and y are shares of the free room. */
  function float(el, bar, id, at) {
    const clamp = (n) => Math.max(0, Math.min(1, Number(n) || 0));
    let spot = { x: clamp(at.x), y: clamp(at.y) };
    const place = () => { el.style.setProperty('--fx', spot.x); el.style.setProperty('--fy', spot.y); };
    el.classList.add('floating');
    place();
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, select, a, canvas')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, was = spot;
      try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
      el.classList.add('held');
      const moved = (ev) => {
        spot = { x: clamp((ev.clientX - dx) / Math.max(1, innerWidth - el.offsetWidth)), y: clamp((ev.clientY - dy) / Math.max(1, innerHeight - 90)) };
        place();
      };
      const done = () => {
        el.removeEventListener('pointermove', moved);
        el.removeEventListener('pointerup', done);
        el.removeEventListener('pointercancel', done);
        el.classList.remove('held');
        if (spot !== was && record().windows[id]) change('Moved a phone', (next) => { if (next.windows[id]) next.windows[id].float = spot; });
      };
      el.addEventListener('pointermove', moved);
      el.addEventListener('pointerup', done);
      el.addEventListener('pointercancel', done);
    });
  }

  async function userWindow(id) {
    const w = record().windows[id];
    const fixed = w?.type === 'tracker';
    if (!w || (!fixed && !TYPES[w.type])) return null;
    const bar = h('div', { class: 'titlebar' }, h('span', {}, w.title),
      !fixed && h('span', { class: 'win-tools' },
        w.type === 'phone' && h('button', { class: 'mini', title: w.float ? 'Put it back in the column' : 'Let it float', 'aria-label': w.float ? `Dock ${w.title}` : `Float ${w.title}`,
          onclick: () => save(w.float ? 'Docked a phone' : 'Floated a phone', (next) => { next.windows[id].float = w.float ? null : { x: 0.82, y: 0.3 }; }) }, w.float ? '⇲' : '⇱'),
        h('button', { class: 'mini', title: 'Edit window', 'aria-label': `Edit ${w.title}`, onclick: () => editDialog(record().windows[id], (next) => save('Edited a window', (r) => { r.windows[id] = next; })) }, '✎'),
        h('button', { class: 'mini', title: 'Remove window', 'aria-label': `Remove ${w.title}`, onclick: () => {
          if (!confirm(`Remove the window "${w.title}"? (You can undo with Ctrl+Z.)`)) return;
          save('Removed a window', (next) => {
            delete next.windows[id];
            for (const c of COLUMNS) next.columns[c] = next.columns[c].filter(x => x !== id);
          });
        } }, '×')));
    if (!w.float) grip(bar, id);
    const body = h('div', { class: 'window-body' });
    // something ticked or typed inside a window: save it and redraw only that window, so music keeps playing
    async function fill(current) {
      body.replaceChildren(...[await windowBody(current, async (label, fn) => {
        if (!record().windows[id]) return;
        await change(label, (next) => { if (next.windows[id]) fn(next.windows[id]); });
        await fill(record().windows[id]);
        return body;
      })].flat().filter(Boolean));
    }
    await fill(w);
    const el = h('section', { class: `window home-window home-${w.type}`, dataset: { window: id } }, bar, body);
    if (w.float) float(el, bar, id, w.float);
    return el;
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
      const windows = await Promise.all((record().columns[c] ?? []).map(userWindow));
      columns[c].replaceChildren(...windows.filter(Boolean), adder(c));
    }
  }

  return { columns, render };
}
