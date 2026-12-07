// Her own pages: blog pages and mind maps, listed as cute icons on the home page.
// A page is a record in the 'settings' store:
//   { id: 'page-…', kind: 'page', type: 'blog', icon, title, at, html, paper?, width?, banner? }
//   { id: 'page-…', kind: 'page', type: 'entries', icon, title, at, html: '', entries: [{ id, title, at, html }], paper?, width?, banner? }
//   gallery: photos: [{ id, asset, caption }]   cards: cards: [{ id, title, text, color, icon }]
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
import { togglePin } from './pins.js';
import { listPosts } from './diary.js';
import { plain } from './organize.js';

export const ICONS = ['✿', '♡', '★', '☾', '🌸', '🎀', '🍓', '🐰', '🐱', '🦋', '🍄', '🌙', '⭐', '🧸', '🍰', '☕', '📚', '🎵', '🎮', '📷', '✈️', '🌿', '💌', '🔮', '🧠', '💡', '🛹', '👾', '📖', '📝'];
export const KINDS = { blog: '✎ blog page', entries: '📖 entries page', gallery: '🖼 photo gallery', cards: '🗂 card board', map: '☁ mind map' };
const STARTS = { blog: ['🌸', 'my page'], entries: ['📖', 'my entries'], gallery: ['🖼', 'my photos'], cards: ['🗂', 'my cards'], map: ['🧠', 'my mind map'] };
const PAPERS = { plain: 'plain', lined: 'lined', grid: 'grid', dots: 'dotted', pink: 'gingham', kraft: 'kraft', night: 'night sky' };
const WIDTHS = { narrow: 'narrow', normal: 'normal width', wide: 'wide' };

export const listPages = async () => (await getAll('settings')).filter(r => r.kind === 'page').sort((a, b) => a.at - b.at);

const fresh = (type) => ({
  id: `page-${uid()}`, kind: 'page', type, icon: STARTS[type][0], title: '', at: Date.now(),
  ...(type === 'map' ? { nodes: [{ id: uid(), x: 0, y: 0, text: 'big idea ♡', color: 0, size: 2 }], links: [] } : type === 'entries' ? { html: '', entries: [] } : type === 'gallery' ? { html: '', photos: [] } : type === 'cards' ? { html: '', cards: [] } : { html: '' }),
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
        icon = STARTS[key][0];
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
    onSave({ ...(page ?? fresh(type)), icon: own.value.trim() || icon, title: title.value.trim() || STARTS[type][1] });
  });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
}

/** The icons themselves; also used when looking at a shared site. */
export const pageIcon = (page, open) => h('button', { type: 'button', class: 'site-icon', onclick: open, title: `${page.title} (${KINDS[page.type] ?? ''})` },
  h('span', { class: 'site-glyph', 'aria-hidden': 'true' }, page.icon), h('span', { class: 'site-name' }, page.title));

/** The sitemap window on the home page. */
export function sitemapBlock({ go, openPost }) {
  const shelf = h('div', { class: 'pin-shelf', hidden: true });
  const filter = h('input', { type: 'search', class: 'site-filter', placeholder: '⌕ filter my pages…', 'aria-label': 'Filter my pages', hidden: true, oninput: () => paint() });
  const grid = h('div', { class: 'sitemap' });
  let all = [];
  const el = h('section', { class: 'window sitemap-window' },
    h('div', { class: 'titlebar' }, h('span', {}, '✧ my pages ✧')),
    h('div', { class: 'window-body' }, shelf,
      h('div', { class: 'site-bar' }, filter, h('button', { type: 'button', class: 'btn small', onclick: () => add() }, '＋ new page')), grid));
  const add = () => aboutDialog(null, async (page) => {
    await commit(`Made the page "${page.title}"`, [{ store: 'settings', key: page.id, before: null, after: page }]);
    play('pop');
    go(`#/p/${page.id}`);
  });
  const pin = async (p) => { await togglePin(p.id); play('pop'); await render(); };
  const tile = (p) => h('div', { class: `site-tile${p.pinned ? ' pinned' : ''}` }, pageIcon(p, () => go(`#/p/${p.id}`)),
    h('button', { type: 'button', class: 'tile-pin', title: p.pinned ? 'Unpin' : 'Pin to the top', 'aria-label': `${p.pinned ? 'Unpin' : 'Pin'} ${p.title}`, 'aria-pressed': String(Boolean(p.pinned)), onclick: () => pin(p) }, '📌'));
  function paint() {
    const wanted = plain(filter.value).trim();
    const shown = all.filter(p => !wanted || plain(p.title).includes(wanted));
    grid.replaceChildren(...(shown.length ? shown.map(tile) : [h('p', { class: 'hint' }, all.length ? 'no page has that name ♡' : 'no pages yet ♡ press “new page”')]));
  }
  async function render() {
    all = await listPages();
    const chips = [
      ...all.filter(p => p.pinned).map(p => ({ at: p.pinAt, glyph: p.icon, name: p.title, open: () => go(`#/p/${p.id}`) })),
      ...all.flatMap(pg => (pg.entries ?? []).filter(e => e?.pinned).map(e => ({ at: e.pinAt, glyph: pg.icon, name: `${e.title || 'untitled ♡'} · ${pg.title}`, note: 'an entry on an entries page', open: () => go(`#/p/${pg.id}/${e.id}`) }))),
      ...(await listPosts()).filter(p => p.pinned).map(p => ({ at: p.pinAt, glyph: '✎', name: p.title || 'untitled ♡', note: 'a diary entry', open: () => (openPost ? openPost(p.id) : go('#/')) })),
    ].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    shelf.hidden = !chips.length;
    shelf.replaceChildren(h('span', { class: 'pin-label' }, '📌 pinned'),
      ...chips.map(c => h('button', { type: 'button', class: 'pin-chip', title: c.note ?? c.name, onclick: c.open }, h('span', { 'aria-hidden': 'true' }, c.glyph), c.name)));
    filter.hidden = all.length <= 8;
    paint();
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
/** One dated entry on an entries page. */
async function entryCard(entry) {
  const body = h('div', { class: 'rich post-body' });
  await renderRich(body, entry.html, { embeds: 'play' });
  animate(body);
  return h('section', { class: 'entry-card', dataset: { entry: entry.id } },
    h('div', { class: 'entry-head' }, h('h2', { class: 'entry-title' }, entry.title || 'untitled ♡'),
      h('time', { class: 'entry-date' }, new Date(entry.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))),
    body);
}
export const newestFirst = (page) => [...(page.entries ?? [])].filter(Boolean).sort((a, b) => b.at - a.at);

const CARD_COLOURS = 6;
const zoom = (url, caption) => {
  const dlg = h('dialog', { class: 'window dialog gal-zoom' }, h('img', { src: url, alt: caption || '' }), caption && h('p', {}, caption),
    h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
};

/** Make or change a card: words, a little icon and a colour. */
function cardDialog(card, onSave) {
  let colour = card?.color ?? 0;
  const title = h('input', { type: 'text', maxlength: 40, value: card?.title ?? '', placeholder: 'title', 'aria-label': 'Title of the card' });
  const text = h('textarea', { rows: 5, maxlength: 600, placeholder: 'what is on this card?', 'aria-label': 'Words on the card' }, card?.text ?? '');
  const icon = h('input', { type: 'text', maxlength: 8, class: 'icon-own', value: card?.icon ?? '', placeholder: 'icon', 'aria-label': 'Icon' });
  const swatches = h('div', { class: 'card-swatches' }, Array.from({ length: CARD_COLOURS }, (_, i) =>
    h('button', { type: 'button', class: `card-note card-c${i}${i === colour ? ' on' : ''}`, 'aria-label': `Colour ${i + 1}`, 'aria-pressed': String(i === colour),
      onclick: () => { colour = i; swatches.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-pressed', String(k === i)); }); } })));
  const dlg = h('dialog', { class: 'window dialog page-about' },
    h('div', { class: 'titlebar' }, h('span', {}, card ? 'change the card' : '✿ new card')),
    h('form', { method: 'dialog', class: 'window-body' }, h('label', {}, 'Title', title), h('label', {}, 'Words', text), h('label', {}, 'Icon', icon), swatches,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close('cancel') }, 'Cancel'),
        h('button', { value: 'ok', class: 'btn primary' }, 'Save ♡'))));
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (dlg.returnValue === 'ok') onSave({ id: card?.id ?? uid(), title: title.value.trim(), text: text.value, color: colour, icon: icon.value.trim() });
  });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
}

export async function blogArticle(page, empty, { onEdit, onPin, tools } = {}) {
  if (page.type === 'gallery' || page.type === 'cards') {
    const items = page.type === 'gallery' ? page.photos ?? [] : page.cards ?? [];
    const nodes = [];
    for (const [i, item] of items.filter(Boolean).entries()) {
      let node;
      if (page.type === 'gallery') {
        const url = await assetURL(item.asset);
        if (!url) continue;
        node = h('figure', { class: 'gal-photo' }, h('img', { src: url, alt: item.caption || '', loading: 'lazy', onclick: () => zoom(url, item.caption) }), item.caption && h('figcaption', {}, item.caption));
      } else {
        node = h('section', { class: `card-note card-c${Math.abs(item.color | 0) % CARD_COLOURS}` },
          h('h3', {}, [item.icon, item.title].filter(Boolean).join(' ') || 'untitled ♡'), item.text && h('p', { class: 'card-text' }, item.text));
      }
      if (tools) node.append(h('div', { class: 'item-tools' }, tools(item, i, items.length)));
      nodes.push(node);
    }
    return h('article', { class: paperClass(page) }, await bannerImage(page),
      h('div', { class: 'window-body' }, h('h1', { class: 'page-heading' }, `${page.icon} ${page.title}`),
        nodes.length ? h('div', { class: page.type === 'gallery' ? 'gal-grid' : 'card-grid' }, nodes) : empty && h('p', { class: 'hint' }, empty)));
  }
  if (page.type === 'entries') {
    const cards = [];
    for (const entry of newestFirst(page).sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned))) {      // pinned ones rise to the top
      const card = await entryCard(entry);
      if (entry.pinned) card.classList.add('pinned');
      if (onPin) card.querySelector('.entry-head').append(h('button', { type: 'button', class: `btn small pin-mini${entry.pinned ? ' on' : ''}`, title: entry.pinned ? 'Unpin this entry' : 'Pin this entry to the top of my pages', 'aria-label': entry.pinned ? 'Unpin this entry' : 'Pin this entry', 'aria-pressed': String(Boolean(entry.pinned)), onclick: () => onPin(entry) }, '📌'));
      if (onEdit) card.querySelector('.entry-head').append(h('button', { type: 'button', class: 'btn small', onclick: () => onEdit(entry) }, '✎ edit'));
      cards.push(card);
    }
    return h('article', { class: paperClass(page) }, await bannerImage(page),
      h('div', { class: 'window-body' }, h('h1', { class: 'page-heading' }, `${page.icon} ${page.title}`),
        h('div', { class: 'entry-list' }, cards.length ? cards : empty && h('p', { class: 'hint' }, empty))));
  }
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

  // ---------- an entries page: one dated entry at a time ----------
  // { id, editor, title, at, shownAt, shownHtml, shownTitle, seen, stored, timer, watch }
  let editing = null;
  const entryDirty = () => !!editing && (editing.editor.html() !== editing.shownHtml || editing.title.value !== editing.shownTitle || editing.at !== editing.shownAt);
  function flushEntry() {
    const w = editing;
    if (!w) return queue.then(() => true);
    clearTimeout(w.timer);
    if (!entryDirty()) return queue.then(() => !entryDirty());
    let sent, both = false;
    return save((before) => {
      const html0 = w.editor.html(), list = [...(before.entries ?? [])];
      const i = list.findIndex(e => e.id === w.id);
      let html = html0;
      if (i >= 0 && list[i].html !== w.seen && list[i].html !== html0) {      // also written elsewhere
        html = html0 === w.shownHtml ? list[i].html : bothWritings(list[i].html, html0);
        both = html !== list[i].html;
        renderRich(w.editor.area, html);
      }
      const next = { id: w.id, title: w.title.value.trim(), at: w.at, html };
      if (i >= 0) list[i] = next; else list.push(next);
      sent = { seen: html, shownHtml: w.editor.html(), shownTitle: w.title.value, shownAt: w.at, stored: true };
      return { ...before, entries: list };
    }, 'Saved an entry ✿', { redraw: false, revive: true }).then((ok) => {
      if (ok && sent) Object.assign(w, sent);
      if (ok && both) status('This entry also changed in another tab: both are kept ♡', true);
      return ok;
    });
  }
  function stopEntry() {
    if (!editing) return;
    clearTimeout(editing.timer);
    editing.watch.disconnect();
    editing = null;
  }
  const ymd = (at) => { const d = new Date(at), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  async function startEntry(existing) {
    if (editing) { if (!await flushEntry()) return; stopEntry(); await draw(); }
    const data = existing ?? { id: uid(), title: '', at: Date.now(), html: '' };
    const editor = await richEditor(data.html, { blocks: true });
    const title = h('input', { type: 'text', class: 'entry-title-input', maxlength: 60, value: data.title, placeholder: 'title of this entry', 'aria-label': 'Title of the entry' });
    const w = { id: data.id, editor, title, at: data.at, shownAt: data.at, shownHtml: editor.html(), shownTitle: title.value, seen: data.html, stored: Boolean(existing), timer: 0 };
    const later = () => { clearTimeout(w.timer); w.timer = setTimeout(flushEntry, 1200); };
    const date = h('input', { type: 'date', value: ymd(data.at), 'aria-label': 'Date of the entry', onchange: () => {
      const [y, m, d] = date.value.split('-').map(Number);
      if (!y) { date.value = ymd(w.at); return; }
      const t = new Date(w.at); t.setFullYear(y, m - 1, d);
      w.at = t.getTime();
      later();
    } });
    title.addEventListener('input', later);
    w.watch = new MutationObserver(later);
    w.watch.observe(editor.area, { subtree: true, childList: true, characterData: true, attributes: true });
    editing = w;
    const card = h('section', { class: 'entry-card writing', dataset: { entry: data.id } },
      h('div', { class: 'entry-head' }, title, date), editor.el,
      h('div', { class: 'entry-buttons' },
        h('button', { type: 'button', class: 'btn primary', onclick: doneEntry }, '✓ done'),
        h('button', { type: 'button', class: 'btn', onclick: deleteEntry }, '× delete entry')));
    const old = [...middle.querySelectorAll('.entry-card')].find(c => c.dataset.entry === data.id);
    const list = middle.querySelector('.entry-list');
    if (old) old.replaceWith(card);
    else if (list) { list.querySelector('.hint')?.remove(); list.prepend(card); }
    tally.textContent = 'saves by itself';
    (existing ? editor.area : title).focus();
  }
  const pinEntry = (entry) => save((b) => ({ ...b, entries: (b.entries ?? []).map(e => {
    if (e.id !== entry.id) return e;
    const next = { ...e };
    if (e.pinned) { delete next.pinned; delete next.pinAt; } else { next.pinned = true; next.pinAt = Date.now(); }
    return next;
  }) }), entry.pinned ? 'Unpinned an entry' : 'Pinned an entry');
  async function doneEntry() {
    if (!await flushEntry()) return;
    stopEntry();
    play('page');
    await draw();
  }
  async function deleteEntry() {
    if (!confirm('Delete this entry? (Undo brings it back.)')) return;
    const id = editing.id;
    clearTimeout(editing.timer);
    await queue;
    stopEntry();
    await save((before) => ({ ...before, entries: (before.entries ?? []).filter(e => e.id !== id) }), 'Deleted an entry', { redraw: false });
    await draw();
  }
  const entryTools = () => {
    const choose = (key, title, options, fallback) => {
      const sel = h('select', { title, 'aria-label': title, onchange: () => save({ [key]: sel.value }, 'Changed the page') },
        Object.entries(options).map(([value, text]) => h('option', { value, selected: (page[key] ?? fallback) === value }, text)));
      return sel;
    };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const [asset] = await importFiles([...file.files], 'ui', 1600);
      file.value = '';
      if (asset) save({ banner: asset.id }, 'Put up a banner');
    } });
    return h('div', { class: 'window page-tools entry-tools' }, h('div', { class: 'page-decor' },
      choose('paper', 'Paper', PAPERS, 'plain'), choose('width', 'Width', WIDTHS, 'normal'),
      h('button', { type: 'button', class: 'btn small', onclick: () => file.click() }, '▭ banner picture'),
      h('button', { type: 'button', class: 'btn small', onclick: () => save({ banner: '' }, 'Took the banner down') }, '× banner'),
      file));
  };

  async function remove() {
    if (!confirm(`Delete the page "${page.title}"? (It waits in the trash.)`)) return;
    await flush();
    await flushEntry();
    stopWriting();
    stopEntry();
    page = (await get('settings', page.id)) ?? page;      // the trash gets it as saved now
    await commit('Deleted a page', [{ store: 'settings', key: page.id, before: page, after: null },
      trashChange('page', page.title, [{ store: 'settings', record: page }])]);
    play('crumple');
    go('#/');
  }

  const isMap = page.type === 'map', isEntries = page.type === 'entries', isGallery = page.type === 'gallery', isCards = page.type === 'cards', isItems = isGallery || isCards;
  const listKey = isGallery ? 'photos' : 'cards';
  const photoFile = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    const assets = await importFiles([...photoFile.files], 'ui', 1600);
    photoFile.value = '';
    if (assets.length) save((b) => ({ ...b, photos: [...(b.photos ?? []), ...assets.map(a => ({ id: uid(), asset: a.id, caption: '' }))] }), 'Added photos');
  } });
  const newCard = () => cardDialog(null, (card) => save((b) => ({ ...b, cards: [...(b.cards ?? []), card] }), 'Added a card'));
  const itemTools = (item, i, n) => {
    const move = (d) => save((b) => { const a = [...(b[listKey] ?? [])], j = i + d; if (j < 0 || j >= a.length) return b; [a[i], a[j]] = [a[j], a[i]]; return { ...b, [listKey]: a }; }, 'Moved it');
    const change = () => isGallery
      ? (() => { const c = prompt('A caption for this photo:', item.caption ?? ''); if (c !== null) save((b) => ({ ...b, photos: b.photos.map(p => p.id === item.id ? { ...p, caption: c.trim().slice(0, 120) } : p) }), 'Changed a caption'); })()
      : cardDialog(item, (card) => save((b) => ({ ...b, cards: b.cards.map(c => c.id === item.id ? card : c) }), 'Changed a card'));
    return [
      h('button', { type: 'button', class: 'mini', title: 'Move earlier', 'aria-label': 'Move earlier', disabled: i === 0, onclick: () => move(-1) }, '◀'),
      h('button', { type: 'button', class: 'mini', title: 'Move later', 'aria-label': 'Move later', disabled: i === n - 1, onclick: () => move(1) }, '▶'),
      h('button', { type: 'button', class: 'mini', title: isGallery ? 'Caption' : 'Change', 'aria-label': isGallery ? 'Change the caption' : 'Change the card', onclick: change }, '✎'),
      h('button', { type: 'button', class: 'mini', title: 'Remove', 'aria-label': 'Remove', onclick: () => save((b) => ({ ...b, [listKey]: b[listKey].filter(x => x.id !== item.id) }), 'Removed it') }, '×')];
  };
  const name = h('strong', { class: 'page-title' });
  const tally = h('span', { class: 'hint' });
  const pinButton = h('button', { class: 'btn', onclick: async () => {
    const next = await togglePin(page.id);
    if (next) { page = { ...page, pinned: next.pinned, pinAt: next.pinAt }; if (!next.pinned) { delete page.pinned; delete page.pinAt; } label(); }
  } });
  const write = !isMap && h('button', { class: 'btn primary', onclick: () => (isEntries ? startEntry() : isGallery ? photoFile.click() : isCards ? newCard() : writing ? doneWriting() : startWriting()) });
  function label() {
    name.textContent = `${page.icon} ${page.title}`;
    pinButton.textContent = page.pinned ? '📌 pinned' : '📍 pin';
    pinButton.title = page.pinned ? 'Unpin this page' : 'Pin this page to the top of my pages';
    if (write) write.textContent = isEntries ? '✎ new entry' : isGallery ? '＋ add photos' : isCards ? '＋ new card' : writing ? '✓ done' : '✎ write';
    if (!writing && !editing) tally.textContent = isMap ? '' : isEntries ? 'newest entries first' : isItems ? 'use the little buttons on each one' : 'click the page to write on it';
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
      pinButton, h('button', { class: 'btn', onclick: remove }, '× delete page'), tally)),
    stage);
  root.append(view, photoFile);

  const board = isMap ? mapBoard({ change: (fields, text) => save(fields, text) }) : null;
  if (board) stage.append(board.el);

  async function draw() {
    label();
    if (board) { board.show(page); return; }
    await drawSides();
    if (isEntries) {
      if (editing) { const paper = middle.querySelector('article.page-paper'); if (paper) paper.className = paperClass(page); return; }
      middle.replaceChildren(entryTools(), await blogArticle(page, 'no entries yet ♡ press “new entry” to write the first one', { onEdit: startEntry, onPin: pinEntry }));
      return;
    }
    if (isItems) {
      middle.replaceChildren(entryTools(), await blogArticle(page, isGallery ? 'no photos yet ♡ press “add photos”' : 'no cards yet ♡ press “new card”', { tools: itemTools }));
      return;
    }
    if (writing) return;
    const article = await blogArticle(page, 'a blank page ♡ click here and start writing');
    article.addEventListener('click', (e) => {
      if (e.target.closest('a, iframe, button') || !getSelection().isCollapsed) return;
      startWriting({ x: e.clientX, y: e.clientY });
    });
    middle.replaceChildren(article);
  }
  await draw();
  if (route.entryId) [...middle.querySelectorAll('.entry-card')].find(c => c.dataset.entry === route.entryId)?.scrollIntoView({ block: 'start' });
  board?.fit();

  const warn = (e) => { if (dirty() || entryDirty()) { flush(); flushEntry(); e.preventDefault(); } };
  addEventListener('beforeunload', warn);

  return {
    takesChangesWhileWriting: true,
    async refreshSettings() {                       // a new look: she keeps writing
      if (writing || editing) return;
      sidesDrawn = '';
      await draw();
    },
    async canLeave() {
      return (await flush() && await flushEntry()) || confirm('What you just wrote could not be saved. Leave anyway and lose it?');
    },
    async afterHistory(entry) {
      const next = await get('settings', page.id);
      const unsaved = dirty() && !entry?.label;      // another tab, while she has words not yet saved
      if (!next) {
        if (unsaved) { await flush(); return; }
        stopWriting(); stopEntry(); go('#/'); return;
      }
      page = next;
      if (writing && next.html !== writing.seen) {
        if (unsaved) await flush();                  // puts the two together
        else stopWriting();                          // undone or changed elsewhere
      }
      if (editing) {
        const cur = next.entries?.find(e => e.id === editing.id);
        if (cur ? cur.html !== editing.seen : editing.stored) {
          if (entryDirty() && !entry?.label) await flushEntry();
          else stopEntry();
        }
      }
      await draw();
    },
    unmount() {
      removeEventListener('beforeunload', warn);
      flush();
      flushEntry();
      stopWriting();
      stopEntry();
      board?.close();
    },
  };
}
