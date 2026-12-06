// The diary organizer: every entry on one short list, to search, group, sort and
// tidy into folders. A folder is just the entry's `folder` word.

import { h } from './util.js';

const KEY = 'htmljournal-organize';
const GROUPS = { month: 'by month', folder: 'by folder', mood: 'by mood', none: 'no groups' };
const SORTS = { new: 'newest first', old: 'oldest first', name: 'A to Z' };

/** Lower case without accents, so "coracao" finds "coração". */
export const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// reading the words out of every entry on each keystroke is slow, so each is read once
const read = new Map();
export function words(html) {
  let text = read.get(html);
  if (text === undefined) {
    if (read.size > 2000) read.clear();
    read.set(html, text = new DOMParser().parseFromString(html, 'text/html').body.textContent);
  }
  return text;
}
export const folderNames = (posts) => [...new Set(posts.map(p => p.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function arrange(posts, { find = '', group = 'month', sort = 'new' }) {
  const wanted = plain(find).split(/\s+/).filter(Boolean);
  const found = posts.filter(p => {
    const all = plain(`${p.title} ${p.mood} ${p.folder ?? ''} ${words(p.html)}`);
    return wanted.every(w => all.includes(w));
  });
  found.sort(sort === 'name' ? (a, b) => (a.title || '').localeCompare(b.title || '') : sort === 'old' ? (a, b) => a.at - b.at : (a, b) => b.at - a.at);
  const label = (p) => ({
    month: () => new Date(p.at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    folder: () => p.folder || 'not in a folder',
    mood: () => p.mood || 'no mood',
    none: () => '',
  })[group]();
  const groups = new Map();
  for (const p of found) {
    const k = label(p);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const list = [...groups];
  if (group === 'folder' || group === 'mood') list.sort(([a], [b]) => /^(not in|no mood)/.test(a) - /^(not in|no mood)/.test(b) || a.localeCompare(b));
  if (group === 'month') {                   // months stay in time order, even when the names inside go A to Z
    const month = ([, [p]]) => new Date(p.at).getFullYear() * 12 + new Date(p.at).getMonth();
    list.sort((a, b) => (sort === 'old' ? month(a) - month(b) : month(b) - month(a)));
  }
  return list;
}

/** actions: open(post), move(ids, folder), share(posts), remove(ids). */
export function organizer(actions) {
  let how = { group: 'month', sort: 'new' };
  try { how = { ...how, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* the usual way */ }
  let posts = [];
  const picked = new Set(), shut = new Set();

  const find = h('input', { type: 'search', placeholder: '⌕ search your entries…', 'aria-label': 'Search entries', oninput: () => draw() });
  const choose = (key, title, options) => {
    const sel = h('select', { title, 'aria-label': title, onchange: () => {
      how[key] = sel.value;
      shut.clear();
      try { localStorage.setItem(KEY, JSON.stringify(how)); } catch { /* fine */ }
      draw();
    } }, Object.entries(options).map(([value, text]) => h('option', { value, selected: how[key] === value }, text)));
    return sel;
  };
  const bulk = h('div', { class: 'org-bulk', hidden: true });
  const list = h('div', { class: 'org-list' });
  const el = h('div', { class: 'window organizer' }, h('div', { class: 'window-body' },
    h('div', { class: 'org-tools' }, find, choose('group', 'Group', GROUPS), choose('sort', 'Order', SORTS)),
    bulk, list));

  function drawBulk() {
    bulk.hidden = !picked.size;
    if (!picked.size) return;
    const ids = [...picked];
    const move = h('select', { 'aria-label': 'Move to a folder', onchange: () => {
      let name = move.value;
      move.value = '';
      if (name === '+') name = prompt('Name of the new folder:')?.trim().slice(0, 30);
      else if (name === '-') name = '';
      else name = name.slice(1);
      if (name === undefined || name === null) return;
      picked.clear();
      actions.move(ids, name);
    } }, h('option', { value: '' }, '📁 move to…'), h('option', { value: '+' }, '+ new folder…'),
      folderNames(posts).map(f => h('option', { value: `=${f}` }, f)), h('option', { value: '-' }, 'take out of its folder'));
    bulk.replaceChildren(h('strong', {}, `${picked.size} ticked`), move,
      h('button', { type: 'button', class: 'btn small', onclick: () => actions.share(posts.filter(p => picked.has(p.id))) }, '💌 share'),
      h('button', { type: 'button', class: 'btn small', onclick: () => { if (confirm(`Delete ${ids.length === 1 ? 'this entry' : `these ${ids.length} entries`}? (They wait in the trash.)`)) { picked.clear(); actions.remove(ids); } } }, '🗑 delete'),
      h('button', { type: 'button', class: 'btn small', onclick: () => { picked.clear(); draw(); } }, 'untick'));
  }

  const row = (p) => h('li', {},
    h('input', { type: 'checkbox', checked: picked.has(p.id), 'aria-label': `Tick ${p.title || 'untitled'}`, dataset: { id: p.id }, onchange: (e) => {
      if (e.target.checked) picked.add(p.id); else picked.delete(p.id);
      draw();
    } }),
    h('button', { type: 'button', class: 'org-open', onclick: () => actions.open(p) },
      h('span', { class: 'org-title' }, p.title || 'untitled ♡'),
      h('small', {}, [new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), p.mood, p.folder && `📁 ${p.folder}`].filter(Boolean).join(' · '))));

  function draw() {
    const groups = arrange(posts, { ...how, find: find.value });
    const total = groups.reduce((n, [, all]) => n + all.length, 0);
    list.replaceChildren(h('p', { class: 'hint' }, find.value ? `${total} found` : `${total} entr${total === 1 ? 'y' : 'ies'} · tick some to move, share or delete them`),
      ...groups.map(([name, all]) => {
        const rows = h('ul', {}, all.map(row));
        if (!name) return rows;
        const every = all.every(p => picked.has(p.id));
        const box = h('details', { class: 'org-group', open: Boolean(find.value) || !shut.has(name) },
          h('summary', {}, h('strong', {}, name), ` (${all.length})`),
          h('button', { type: 'button', class: 'btn small', onclick: () => { for (const p of all) if (every) picked.delete(p.id); else picked.add(p.id); draw(); } }, every ? 'untick these' : 'tick all'),
          rows);
        box.addEventListener('toggle', () => { if (box.open) shut.delete(name); else shut.add(name); });
        return box;
      }));
    drawBulk();
  }

  return {
    el,
    show(all) {
      posts = all;
      for (const id of picked) if (!posts.some(p => p.id === id)) picked.delete(id);
      draw();
    },
  };
}
