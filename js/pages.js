// Her own pages: blog pages and mind maps, listed as cute icons on the home page.
// A page is a record in the 'settings' store:
//   { id: 'page-…', kind: 'page', type: 'blog', icon, title, at, html, paper?, width?, banner? }
//   { id: 'page-…', kind: 'page', type: 'map',  icon, title, at, nodes, links, backdrop?, line? }  (see mindmap.js)

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { trashChange } from './trash.js';
import { richEditor, renderRich } from './rich.js';
import { mapBoard } from './mindmap.js';
import { sideColumns, COLUMNS } from './sides.js';
import { importFiles, assetURL } from './assets.js';
import { animate } from './textfx.js';
import { h, uid, clone, status } from './util.js';
import { bothWritings } from './merge.js';
import { play } from './sounds.js';

export const ICONS = ['✿', '♡', '★', '☾', '🌸', '🎀', '🍓', '🐰', '🐱', '🦋', '🍄', '🌙', '⭐', '🧸', '🍰', '☕', '📚', '🎵', '🎮', '📷', '✈️', '🌿', '💌', '🔮', '🧠', '💡', '🛹', '👾'];
const KINDS = { blog: '✎ blog page', map: '☁ mind map' };
const PAPERS = { plain: 'plain', lined: 'lined', grid: 'grid', dots: 'dotted', pink: 'gingham', kraft: 'kraft', night: 'night sky' };
const WIDTHS = { narrow: 'narrow', normal: 'normal width', wide: 'wide' };

export const listPages = async () => (await getAll('settings')).filter(r => r.kind === 'page').sort((a, b) => a.at - b.at);

const fresh = (type) => ({
  id: `page-${uid()}`, kind: 'page', type, icon: type === 'map' ? '🧠' : '🌸', title: '', at: Date.now(),
  ...(type === 'map' ? { nodes: [{ id: uid(), x: 0, y: 0, text: 'big idea ♡', color: 0, size: 2 }], links: [] } : { html: '' }),
});

/** Name, icon and (for a new page) what sort of page it is. */
function aboutDialog(page, onSave) {
  const isNew = !page;
  let type = page?.type ?? 'blog', icon = page?.icon ?? '🌸';
  const title = h('input', { type: 'text', maxlength: 40, value: page?.title ?? '', placeholder: 'name of the page', 'aria-label': 'Name of the page' });
  const pick = (row, button) => row.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === button); b.setAttribute('aria-pressed', String(b === button)); });
  const choice = (label, on, fn, cls) => h('button', { type: 'button', class: `${cls}${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: (e) => { const b = e.currentTarget; fn(); pick(b.parentNode, b); } }, label);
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

/** The classes a blog page's paper wears. */
const paperClass = (page) => `window page-paper paper-style-${Object.hasOwn(PAPERS, page.paper) ? page.paper : 'plain'} width-${Object.hasOwn(WIDTHS, page.width) ? page.width : 'normal'}`;

async function bannerImage(page) {
  const url = page.banner && await assetURL(page.banner);
  return url ? h('img', { class: 'page-banner', src: url, alt: '' }) : null;
}

/** A blog page as it is read; also used when looking at a shared site. */
export async function blogArticle(page, empty) {
  const body = h('div', { class: 'rich post-body' });
  await renderRich(body, page.html, { embeds: 'play' });
  animate(body);
  return h('article', { class: paperClass(page) }, await bannerImage(page),
    h('div', { class: 'window-body' }, h('h1', { class: 'page-heading' }, `${page.icon} ${page.title}`),
      page.html ? body : empty && h('p', { class: 'hint' }, empty)));
}

export async function mountPage(root, route, { go }) {
  let page = await get('settings', route.pageId);
  if (page?.kind !== 'page') { go('#/'); return null; }

  let queue = Promise.resolve();          // one save at a time, so quick changes never step on each other
  let pending = 0;
  // resolves false if the browser would not save; revive: bring back a page deleted elsewhere
  function save(fields, label, { redraw = true, revive = false } = {}) {
    pending++;
    const job = queue.then(async () => {
      const before = (await get('settings', page.id)) ?? null;
      if (!before && !revive) return true;
      const from = clone(before ?? page);
      const after = typeof fields === 'function' ? fields(from) : { ...from, ...fields };
      const changed = await commit(label, [{ store: 'settings', key: after.id, before, after }]);
      page = after;
      if (!changed) return true;
      status(label);
      if (redraw && pending === 1) await draw();      // an older save must not redraw over newer changes
      return true;
    }).catch((err) => {
      console.error(err);
      status(err?.name === 'QuotaExceededError' ? '⚠ Not saved: this browser is out of space. Save a backup, then remove some big pictures.' : '⚠ Not saved: something went wrong', true);
      return false;
    }).finally(() => { pending--; });
    queue = job;
    return job;
  }

  // ---------- windows at the sides, as on the home page ----------
  const withSides = (r) => ({ ...r, columns: Object.fromEntries(COLUMNS.map(c => [c, [...(r.columns?.[c] ?? [])]])), windows: { ...r.windows } });
  const sides = page.type !== 'map' && sideColumns({
    record: () => withSides(page),
    change: (label, fn) => save((before) => { const next = clone(withSides(before)); fn(next); return next; }, label, { redraw: false }),
  });
  const sidesNow = () => JSON.stringify([page.columns, page.windows]);
  let sidesDrawn = '';
  async function drawSides() {
    if (!sides || sidesDrawn === sidesNow()) return;
    sidesDrawn = sidesNow();
    await sides.render();
  }

  // ---------- writing straight onto the page ----------
  // { editor, shown (the paper as last saved), seen (the stored words), timer, watch }
  let writing = null;
  const dirty = () => !!writing && writing.editor.html() !== writing.shown;
  /** Save what is on the paper. Resolves false if it could not be saved. */
  function flush() {
    const w = writing;
    if (!w) return queue.then(() => true);
    clearTimeout(w.timer);
    if (!dirty()) return queue.then(() => !dirty());
    let sent, both = false;
    return save((before) => {
      const mine = w.editor.html();
      let html = mine;
      if (before.html !== w.seen && before.html !== mine) {      // also written elsewhere
        html = mine === w.shown ? before.html : bothWritings(before.html, mine);
        both = html !== before.html;
        renderRich(w.editor.area, html);
      }
      sent = { seen: html, shown: w.editor.html() };
      return { ...before, html };
    }, 'Saved your page ✿', { redraw: false, revive: true }).then((ok) => {
      if (ok && sent) Object.assign(w, sent);
      if (ok && both) status('This page also changed in another tab: both are kept ♡', true);
      return ok;
    });
  }
  function stopWriting() {
    if (!writing) return;
    clearTimeout(writing.timer);
    writing.watch.disconnect();
    writing = null;
  }
  async function startWriting(point) {
    if (writing) return;
    const editor = await richEditor(page.html, { blocks: true });
    const state = { editor, shown: editor.html(), seen: page.html, timer: 0 };
    const later = () => { clearTimeout(state.timer); state.timer = setTimeout(flush, 1200); };
    state.watch = new MutationObserver(later);
    state.watch.observe(editor.area, { subtree: true, childList: true, characterData: true, attributes: true });
    writing = state;

    const heading = h('input', { type: 'text', class: 'page-heading', maxlength: 40, value: page.title, 'aria-label': 'Name of the page',
      onchange: () => { const title = heading.value.trim() || page.title; heading.value = title; save({ title }, 'Renamed a page', { redraw: false }).then(label); } });
    const choose = (key, title, options, fallback) => {
      const sel = h('select', { title, 'aria-label': title, onchange: () => save({ [key]: sel.value }, 'Changed the page', { redraw: false }).then(() => { article.className = `${paperClass(page)} writing`; }) },
        Object.entries(options).map(([value, text]) => h('option', { value, selected: (page[key] ?? fallback) === value }, text)));
      return sel;
    };
    const banner = h('div', { class: 'banner-slot' });
    const drawBanner = async () => banner.replaceChildren(...[await bannerImage(page)].filter(Boolean));
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const [asset] = await importFiles([...file.files], 'ui', 1600);
      file.value = '';
      if (!asset) return;
      await save({ banner: asset.id }, 'Put up a banner', { redraw: false });
      drawBanner();
    } });
    const decor = h('div', { class: 'page-decor' },
      choose('paper', 'Paper', PAPERS, 'plain'), choose('width', 'Width', WIDTHS, 'normal'),
      h('button', { type: 'button', class: 'btn small', onclick: () => file.click() }, '▭ banner picture'),
      h('button', { type: 'button', class: 'btn small', onclick: async () => { await save({ banner: '' }, 'Took the banner down', { redraw: false }); drawBanner(); } }, '× banner'),
      file);

    // the toolbar stays at the top of the screen; the words sit on the paper itself
    const tools = h('div', { class: 'window page-tools' }, editor.el.querySelector('.rich-toolbar'), editor.el.querySelector('.symbols'), decor);
    const article = h('article', { class: `${paperClass(page)} writing` }, banner, h('div', { class: 'window-body' }, heading, editor.el));
    await drawBanner();
    middle.replaceChildren(tools, article);
    label();
    editor.area.focus();
    const spot = point && document.caretPositionFromPoint?.(point.x, point.y);
    if (spot && editor.area.contains(spot.offsetNode)) getSelection().collapse(spot.offsetNode, spot.offset);
    else { getSelection().selectAllChildren(editor.area); getSelection().collapseToEnd(); }
    count();
    editor.area.addEventListener('input', count);
    function count() {
      const words = editor.area.innerText.trim().split(/\s+/).filter(Boolean).length;
      tally.textContent = `${words} word${words === 1 ? '' : 's'} · saves by itself`;
    }
  }
  async function doneWriting() {
    if (!await flush()) return;               // keep the words in front of her
    stopWriting();
    play('page');
    await draw();
  }

  async function remove() {
    if (!confirm(`Delete the page "${page.title}"? (It waits in the trash.)`)) return;
    await flush();
    stopWriting();
    page = (await get('settings', page.id)) ?? page;      // the trash gets it as saved now
    await commit('Deleted a page', [{ store: 'settings', key: page.id, before: page, after: null },
      trashChange('page', page.title, [{ store: 'settings', record: page }])]);
    play('crumple');
    go('#/');
  }

  const isMap = page.type === 'map';
  const name = h('strong', { class: 'page-title' });
  const tally = h('span', { class: 'hint' });
  const write = !isMap && h('button', { class: 'btn primary', onclick: () => (writing ? doneWriting() : startWriting()) });
  function label() {
    name.textContent = `${page.icon} ${page.title}`;
    if (write) write.textContent = writing ? '✓ done' : '✎ write';
    if (!writing) tally.textContent = isMap ? '' : 'click the page to write on it';
  }
  const stage = h('div', { class: 'page-stage' });
  const middle = h('div', { class: 'column column-center' });
  if (sides) stage.append(h('div', { class: 'home page-home' }, sides.columns.left, middle, sides.columns.right));
  const view = h('main', { class: `page-view page-${isMap ? 'map' : 'blog'}` },
    h('header', { class: 'toolbar window' }, h('div', { class: 'toolbar-row' },
      h('button', { class: 'btn', onclick: () => go('#/') }, '⌂ home'), name, write,
      h('button', { class: 'btn', onclick: () => aboutDialog(page, async (next) => {
        await flush();
        const was = writing;
        await save({ title: next.title, icon: next.icon }, 'Renamed a page', { redraw: !was });
        if (was) { const field = middle.querySelector('input.page-heading'); if (field) field.value = page.title; label(); }
      }) }, '❀ name & icon'),
      h('button', { class: 'btn', onclick: remove }, '× delete page'), tally)),
    stage);
  root.append(view);

  const board = isMap ? mapBoard({ change: (fields, text) => save(fields, text) }) : null;
  if (board) stage.append(board.el);

  async function draw() {
    label();
    if (board) { board.show(page); return; }
    await drawSides();
    if (writing) return;
    const article = await blogArticle(page, 'a blank page ♡ click here and start writing');
    article.addEventListener('click', (e) => {
      if (e.target.closest('a, iframe, button') || !getSelection().isCollapsed) return;
      startWriting({ x: e.clientX, y: e.clientY });
    });
    middle.replaceChildren(article);
  }
  await draw();
  board?.fit();

  const warn = (e) => { if (dirty()) { flush(); e.preventDefault(); } };
  addEventListener('beforeunload', warn);

  return {
    takesChangesWhileWriting: true,
    async refreshSettings() {                       // a new look: she keeps writing
      if (writing) return;
      sidesDrawn = '';
      await draw();
    },
    async canLeave() {
      return !dirty() || await flush() || confirm('What you just wrote could not be saved. Leave anyway and lose it?');
    },
    async afterHistory(entry) {
      const next = await get('settings', page.id);
      const unsaved = dirty() && !entry?.label;      // another tab, while she has words not yet saved
      if (!next) {
        if (unsaved) { await flush(); return; }
        stopWriting(); go('#/'); return;
      }
      page = next;
      if (writing && next.html !== writing.seen) {
        if (unsaved) await flush();                  // puts the two together
        else stopWriting();                          // undone or changed elsewhere
      }
      await draw();
    },
    unmount() {
      removeEventListener('beforeunload', warn);
      flush();
      stopWriting();
      board?.close();
    },
  };
}
