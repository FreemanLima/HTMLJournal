// Her own pages: blog pages and mind maps, listed as cute icons on the home page.
// A page is a record in the 'settings' store:
//   { id: 'page-…', kind: 'page', type: 'blog', icon, title, at, html }
//   { id: 'page-…', kind: 'page', type: 'map',  icon, title, at, nodes: [{ id, x, y, text, color }], links: [[a, b]] }

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { trashChange } from './trash.js';
import { richEditor, renderRich } from './rich.js';
import { mapBoard } from './mindmap.js';
import { animate } from './textfx.js';
import { h, uid, clone, status } from './util.js';
import { play } from './sounds.js';

export const ICONS = ['✿', '♡', '★', '☾', '🌸', '🎀', '🍓', '🐰', '🐱', '🦋', '🍄', '🌙', '⭐', '🧸', '🍰', '☕', '📚', '🎵', '🎮', '📷', '✈️', '🌿', '💌', '🔮', '🧠', '💡', '🛹', '👾'];
const KINDS = { blog: '✎ blog page', map: '☁ mind map' };

export const listPages = async () => (await getAll('settings')).filter(r => r.kind === 'page').sort((a, b) => a.at - b.at);

const fresh = (type) => ({
  id: `page-${uid()}`, kind: 'page', type, icon: type === 'map' ? '🧠' : '🌸', title: '', at: Date.now(),
  ...(type === 'map' ? { nodes: [{ id: uid(), x: 0, y: 0, text: 'big idea ♡', color: 0 }], links: [] } : { html: '' }),
});

/** Name, icon and (for a new page) what sort of page it is. */
function aboutDialog(page, onSave) {
  const isNew = !page;
  let type = page?.type ?? 'blog', icon = page?.icon ?? '🌸';
  const title = h('input', { type: 'text', maxlength: 40, value: page?.title ?? '', placeholder: 'name of the page', 'aria-label': 'Name of the page' });
  const pick = (row, button) => row.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === button); b.setAttribute('aria-pressed', String(b === button)); });
  const choice = (label, on, fn, cls) => h('button', { type: 'button', class: `${cls}${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: (e) => { fn(); pick(e.currentTarget.parentNode, e.currentTarget); } }, label);
  let chosen = !isNew;       // until she picks an icon, it follows the sort of page
  const own = h('input', { type: 'text', maxlength: 8, class: 'icon-own', placeholder: 'or type one', 'aria-label': 'Your own icon', value: ICONS.includes(icon) ? '' : icon });
  const dlg = h('dialog', { class: 'window dialog page-about' },
    h('div', { class: 'titlebar' }, h('span', {}, isNew ? '✿ new page' : 'page name & icon')),
    h('form', { method: 'dialog', class: 'window-body' },
      isNew && h('div', { class: 'page-kinds' }, Object.entries(KINDS).map(([key, label]) => choice(label, key === type, () => {
        type = key;
        if (chosen || own.value) return;
        icon = key === 'map' ? '🧠' : '🌸';
        const grid = dlg.querySelector('.icon-grid');
        pick(grid, [...grid.children].find(b => b.textContent === icon));
      }, 'btn'))),
      h('label', {}, 'Name', title),
      h('div', {}, 'Icon'),
      h('div', { class: 'icon-grid' }, ICONS.map(i => choice(i, i === icon, () => { icon = i; own.value = ''; chosen = true; }, 'icon-pick'))),
      own,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close('cancel') }, 'Cancel'),
        h('button', { value: 'ok', class: 'btn primary' }, isNew ? 'Make it ✿' : 'Save ♡'))));
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (dlg.returnValue !== 'ok') return;
    onSave({ ...(page ?? fresh(type)), icon: own.value.trim() || icon, title: title.value.trim() || (type === 'map' ? 'my mind map' : 'my page') });
  });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
}

/** The icons themselves; also used when looking at a shared site. */
export const pageIcon = (page, open) => h('button', { type: 'button', class: 'site-icon', onclick: open, title: `${page.title} (${KINDS[page.type] ?? ''})` },
  h('span', { class: 'site-glyph', 'aria-hidden': 'true' }, page.icon), h('span', { class: 'site-name' }, page.title));

/** The sitemap window on the home page. */
export function sitemapBlock({ go }) {
  const grid = h('div', { class: 'sitemap' });
  const el = h('section', { class: 'window sitemap-window' },
    h('div', { class: 'titlebar' }, h('span', {}, '✧ my pages ✧')),
    h('div', { class: 'window-body' }, grid));
  const add = () => aboutDialog(null, async (page) => {
    await commit(`Made the page "${page.title}"`, [{ store: 'settings', key: page.id, before: null, after: page }]);
    play('pop');
    go(`#/p/${page.id}`);
  });
  async function render() {
    grid.replaceChildren(...(await listPages()).map(p => pageIcon(p, () => go(`#/p/${p.id}`))),
      h('button', { type: 'button', class: 'site-icon site-new', onclick: add }, h('span', { class: 'site-glyph', 'aria-hidden': 'true' }, '+'), h('span', { class: 'site-name' }, 'new page')));
  }
  return { el, render };
}

function writePage(page, save) {
  richEditor(page.html).then((editor) => {
    const start = editor.html();
    const leave = () => { if (editor.html() === start || confirm('Throw away your changes?')) dlg.close(); };
    const warn = (e) => { if (editor.html() !== start) e.preventDefault(); };
    const dlg = h('dialog', { class: 'window dialog write-dialog' },
      h('div', { class: 'titlebar' }, h('span', {}, `✎ ${page.title}`)),
      h('div', { class: 'window-body' }, editor.el,
        h('div', { class: 'dialog-buttons' },
          h('button', { type: 'button', class: 'btn', onclick: leave }, 'Cancel'),
          h('button', { type: 'button', class: 'btn primary', onclick: async () => {
            await save({ html: editor.html() }, 'Wrote on a page');
            dlg.close();
            play('page');
          } }, 'save ♡'))));
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); leave(); } });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
    addEventListener('beforeunload', warn);
    dlg.addEventListener('close', () => { removeEventListener('beforeunload', warn); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    editor.area.focus();
  });
}

export async function mountPage(root, route, { go }) {
  let page = await get('settings', route.pageId);
  if (page?.kind !== 'page') { go('#/'); return null; }

  async function save(fields, label) {
    const before = await get('settings', page.id);
    if (!before) return;
    const after = { ...clone(before), ...fields };
    await commit(label, [{ store: 'settings', key: page.id, before, after }]);
    page = after;
    status(label);
    await draw();
  }

  async function remove() {
    if (!confirm(`Delete the page "${page.title}"? (It waits in the trash.)`)) return;
    await commit('Deleted a page', [{ store: 'settings', key: page.id, before: page, after: null },
      trashChange('page', page.title, [{ store: 'settings', record: page }])]);
    play('crumple');
    go('#/');
  }

  const name = h('strong', { class: 'page-title' });
  const write = page.type === 'blog' && h('button', { class: 'btn primary', onclick: () => writePage(page, save) }, '✎ write');
  const stage = h('div', { class: 'page-stage' });
  const view = h('main', { class: `page-view page-${page.type === 'map' ? 'map' : 'blog'}` },
    h('header', { class: 'toolbar window' }, h('div', { class: 'toolbar-row' },
      h('button', { class: 'btn', onclick: () => go('#/') }, '⌂ home'), name, write,
      h('button', { class: 'btn', onclick: () => aboutDialog(page, (next) => save({ title: next.title, icon: next.icon }, 'Renamed a page')) }, '❀ name & icon'),
      h('button', { class: 'btn', onclick: remove }, '× delete page'))),
    stage);
  root.append(view);

  const board = page.type === 'map' ? mapBoard({ change: (fields, label) => save(fields, label) }) : null;
  if (board) stage.append(board.el);

  async function draw() {
    name.textContent = `${page.icon} ${page.title}`;
    if (board) { board.show(page); return; }
    const body = h('div', { class: 'rich post-body' });
    await renderRich(body, page.html, { embeds: 'play' });
    animate(body);
    stage.replaceChildren(h('article', { class: 'window page-paper' }, h('div', { class: 'window-body' },
      page.html ? body : h('p', { class: 'hint' }, 'a blank page ♡ press “✎ write” to fill it'))));
  }
  await draw();
  board?.fit();

  return {
    async afterHistory() {
      const next = await get('settings', page.id);
      if (!next) { go('#/'); return; }
      page = next;
      await draw();
    },
    unmount() {},
  };
}
