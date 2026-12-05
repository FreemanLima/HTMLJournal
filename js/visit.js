// Looking at someone's shared site. Everything is drawn from the file or link in
// memory: nothing is saved here, and nothing of yours can be changed from it.

import { lendAsset, assetURL } from './assets.js';
import { lendFont } from './fonts.js';
import { applyTheme, previewSettings, settings } from './settings.js';
import { readSite, unpackLink } from './siteshare.js';
import { fillSpread, spreadSkeleton, spreadThumbnail, itemElement, coverFace } from './spreadview.js';
import { sheetWidth, SPREAD_H, PAGE_W, SPINE_W } from './journals.js';
import { openPocket } from './pockets.js';
import { pageIcon, blogArticle } from './pages.js';
import { mapBoard } from './mindmap.js';
import { renderRich } from './rich.js';
import { animate } from './textfx.js';
import { WIDGETS, webAddress } from './widgets.js';
import { MOODS } from './tracker.js';
import { h, status } from './util.js';

let current = null;        // the site being visited (kept while moving around in it)

export async function openSiteText(text, go) {
  current = await readSite(text);
  go('#/visit');
}

/** The “visit a site” box: pick a file, or paste a link. */
export function openVisitDialog({ go }) {
  const message = h('p', { class: 'gift-error', role: 'alert' });
  const link = h('input', { type: 'text', placeholder: 'paste a link…', 'aria-label': 'Link to a shared site' });
  const attempt = async (work) => {
    message.textContent = 'opening…';
    try { await work(); dlg.close(); }
    catch (err) { console.error(err); message.textContent = err.message?.startsWith('That') ? err.message : 'Could not open that ♡ check the file or link'; }
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'A shared site file', onchange: () => {
    const picked = file.files[0];
    if (picked) attempt(async () => openSiteText(await picked.text(), go));
    file.value = '';
  } });
  const follow = () => attempt(async () => {
    const text = link.value.trim();
    const code = text.match(/#\/v\/([\w-]+)/)?.[1];
    if (code) { await openSiteText(await unpackLink(code), go); return; }
    const url = webAddress(text);
    if (!url) throw new Error("That doesn't look like a link.");
    const res = await fetch(url.href, { credentials: 'omit' }).catch(() => null);
    if (!res?.ok) throw new Error("That address wouldn't hand over the file. Download it and pick it above instead.");
    await openSiteText(await res.text(), go);
  });
  const dlg = h('dialog', { class: 'window dialog visit-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '👀 visit a site')),
    h('form', { class: 'window-body', onsubmit: (e) => { e.preventDefault(); if (link.value.trim()) follow(); } },
      h('label', {}, 'A site file a friend sent you', file),
      h('label', {}, 'Or a link', link),
      h('p', { class: 'hint' }, 'You only look around. Your own journals stay as they are.'),
      message,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'),
        h('button', { class: 'btn primary' }, 'open link'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- side windows, read only ----------
async function picture(ids) {
  const urls = (await Promise.all((ids ?? []).map(assetURL))).filter(Boolean);
  if (!urls.length) return null;
  const img = h('img', { class: 'win-photo', alt: '', src: urls[0] });
  let i = 0;
  const show = (n) => { i = (n + urls.length) % urls.length; img.src = urls[i]; };
  return h('div', { class: 'slides' }, img, urls.length > 1 && h('div', { class: 'slide-nav' },
    h('button', { class: 'mini', 'aria-label': 'Previous picture', onclick: () => show(i - 1) }, '◀'),
    h('button', { class: 'mini', 'aria-label': 'Next picture', onclick: () => show(i + 1) }, '▶')));
}

function trackerSummary(data) {
  const days = Object.entries(data?.days ?? {}).filter(([k]) => /^\d{4}-\d\d-\d\d$/.test(k)).sort(([a], [b]) => b.localeCompare(a));
  const total = (key) => days.reduce((n, [, d]) => n + (Number(d?.[key]) || 0), 0);
  const faces = days.filter(([, d]) => MOODS.some(m => m[0] === d?.mood)).slice(0, 28).reverse();
  if (!days.length) return h('p', { class: 'hint' }, 'nothing tracked yet');
  return [h('p', {}, h('strong', {}, '🍅 focus rounds: '), total('focus')),
    h('p', {}, h('strong', {}, '🏃 minutes moving: '), total('fitMin')),
    faces.length > 0 && h('div', { class: 'visit-moods' }, faces.map(([k, d]) => h('span', { title: k }, d.mood)))];
}

async function windowBody(w, tracker) {
  if (w.type === 'tracker') return trackerSummary(tracker);
  if (w.type === 'todo') {
    return h('ul', { class: 'todo' }, (w.items ?? []).map(i => h('li', { class: i.done ? 'done' : '' },
      h('label', {}, h('input', { type: 'checkbox', checked: !!i.done, disabled: true }), h('span', {}, i.text)))));
  }
  if (Object.hasOwn(WIDGETS, w.type) && w.type !== 'pomodoro') return WIDGETS[w.type].body(w, assetURL);
  const photos = await picture(w.photos);
  return [photos, w.name && h('h3', {}, w.name), w.text && h('p', {}, w.text),
    w.mood && h('p', {}, h('strong', {}, 'mood: '), w.mood),
    w.currently && h('p', {}, h('strong', {}, 'currently: '), w.currently),
    w.caption && h('p', { class: 'caption' }, w.caption)];
}

const windowEl = (title, ...body) => h('section', { class: 'window home-window' },
  h('div', { class: 'titlebar' }, h('span', {}, title)), h('div', { class: 'window-body' }, body.flat().filter(Boolean)));

async function visitWindow(w, tracker) {
  try { return windowEl(String(w.title ?? ''), await windowBody(w, tracker)); }
  catch (err) { console.warn('Could not show a window', err); return null; }
}

// ---------- journals ----------
async function readJournal(journal, spreads) {
  const mine = spreads.filter(s => s.journalId === journal.id);
  const cover = mine.find(s => s.kind === 'cover');
  const inside = (journal.spreadIds ?? []).map(id => mine.find(s => s.id === id)).filter(Boolean);
  const sheets = [...(cover ? [cover] : []), ...inside];
  if (!sheets.length) return;
  let at = 0;
  const stage = h('div', { class: 'reader-stage' });
  const where = h('span', {});
  async function draw() {
    const sheet = sheets[at];
    const isCover = sheet.kind === 'cover';
    const sk = spreadSkeleton(sheet.kind);
    if (isCover) sk.el.style.setProperty('--cover', journal.cover);
    await fillSpread(sk, sheet, at - (cover ? 1 : 0));
    sk.el.classList.add('thumb', 'readable');
    const from = isCover ? PAGE_W + SPINE_W : 0, width = isCover ? PAGE_W : sheetWidth(sheet);
    const k = Math.min((innerWidth - 80) / (width + 80), (innerHeight - 190) / (SPREAD_H + 80), 1);
    Object.assign(sk.el.style, { position: 'absolute', left: `${(40 - from) * k}px`, top: `${40 * k}px`, transform: `scale(${k})`, transformOrigin: '0 0' });
    sk.el.addEventListener('click', (e) => {
      const target = e.target.closest('.item');
      if (!target) return;
      const item = sheet.items.find(i => i.id === target.dataset.id);
      if (item?.flap) target.classList.toggle('open');
      else if (item?.type === 'pocket' && item.contents?.length) openPocket(item, { itemElement, onTake: () => {} }).then(() => {
        for (const b of document.querySelectorAll('.pocket-dialog figure .btn')) b.remove();
      });
    });
    stage.style.width = `${(width + 80) * k}px`;
    stage.style.height = `${(SPREAD_H + 80) * k}px`;
    stage.classList.toggle('closed', isCover);
    stage.replaceChildren(sk.el);
    where.textContent = isCover ? 'cover' : `pages ${(at - (cover ? 1 : 0)) * 2 + 1}–${(at - (cover ? 1 : 0)) * 2 + 2}`;
  }
  const turn = (n) => { const next = Math.max(0, Math.min(sheets.length - 1, at + n)); if (next !== at) { at = next; draw(); } };
  const dlg = h('dialog', { class: 'window dialog reader', onkeydown: (e) => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); } },
    h('div', { class: 'titlebar' }, h('span', {}, journal.title)),
    h('div', { class: 'window-body' }, stage,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => turn(-1) }, '◀'), where,
        h('button', { type: 'button', class: 'btn', onclick: () => turn(1) }, '▶'),
        h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'close'))));
  dlg.addEventListener('close', () => dlg.remove());
  await draw();
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- the site ----------
export async function mountVisit(root, route, { go }) {
  if (route.code) {
    try { current = await readSite(await unpackLink(route.code)); }
    catch (err) { console.error(err); alert('That link is broken or was cut short ♡'); go('#/'); return null; }
  }
  if (!current) { go('#/'); return null; }
  const site = current;
  const takeBack = site.assets.map(lendAsset);
  for (const font of site.fonts) takeBack.push(await lendFont(font));
  document.body.classList.add('visiting');
  try { if (site.theme) await previewSettings(site.theme); }
  catch (err) { console.warn('Could not wear their look', err); await applyTheme(settings()); }
  document.title = `${site.title} ♡ visiting`;

  const view = h('main', { class: 'home-view visit-view' });
  root.append(view);
  let open = route.page ?? null;
  const POSTS = 10;
  let count = POSTS;

  async function article(title, meta, html, ...extra) {
    const body = h('div', { class: 'rich post-body' });
    await renderRich(body, html, { embeds: 'play' });
    animate(body);
    return h('article', { class: 'window post' }, h('div', { class: 'titlebar' }, h('span', {}, title)),
      h('div', { class: 'window-body' }, meta && h('p', { class: 'post-meta' }, meta), body, extra.flat()));
  }

  async function post(p) {
    const collage = site.spreads.find(s => s.id === `collage-${p.id}`);
    let thumb = null;
    if (collage) { thumb = await spreadThumbnail(collage, 0, Math.max(240, Math.min(640, view.clientWidth - 70))); thumb.classList.add('collage-thumb'); }
    const date = new Date(p.at).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });
    return article(p.title || 'untitled ♡', `${date}${p.mood ? ` · mood: ${p.mood}` : ''}`, p.html, thumb,
      p.comments.map(c => h('p', { class: 'comment' }, h('strong', {}, `${c.name}: `), c.text)));
  }

  async function draw() {
    const bar = h('header', { class: 'window visit-bar' }, h('div', { class: 'titlebar' }, h('span', {}, `👀 visiting “${site.title}”`)),
      h('div', { class: 'window-body' },
        site.note && h('p', { class: 'visit-note' }, site.note),
        h('p', { class: 'hint' }, `read only${site.savedAt ? ` · shared ${new Date(site.savedAt).toLocaleDateString()}` : ''}`),
        open && h('button', { class: 'btn', onclick: () => { open = null; draw(); } }, '◀ back to their home'),
        h('button', { class: 'btn primary', onclick: () => go('#/') }, '⌂ back to my own')));
    const page = open && site.pages.find(p => p.id === open);
    if (page) {
      if (page.type === 'map') {
        const board = mapBoard();
        view.replaceChildren(bar, h('div', { class: 'visit-map' }, h('h2', {}, `${page.icon} ${page.title}`), board.el));
        board.show(page);
        board.fit();
      } else {
        const side = async (c) => h('div', { class: `column column-${c}` }, (await Promise.all((Array.isArray(page.columns?.[c]) ? page.columns[c] : [])
          .map(id => page.windows?.[id]).filter(Boolean).map(w => visitWindow(w, null)))));
        view.replaceChildren(bar, h('div', { class: 'home page-home' }, await side('left'), h('div', { class: 'column column-center' }, await blogArticle(page)), await side('right')));
      }
      view.scrollTop = 0;
      return;
    }
    const middle = [];
    if (site.pages.length) middle.push(windowEl('✧ pages ✧', h('div', { class: 'sitemap' }, site.pages.map(p => pageIcon(p, () => { open = p.id; draw(); })))));
    if (site.journals.length) {
      const books = await Promise.all(site.journals.map(async (j) => {
        const cover = site.spreads.find(s => s.journalId === j.id && s.kind === 'cover');
        const face = cover && await coverFace(cover, j.cover, 'front', 190);
        return h('button', { type: 'button', class: 'visit-book', onclick: () => readJournal(j, site.spreads) }, face, h('span', {}, j.title));
      }));
      middle.push(windowEl('❀ journals', h('div', { class: 'visit-books' }, books)));
    }
    middle.push(...await Promise.all(site.posts.slice(0, count).map(post)));
    if (site.posts.length > count) middle.push(h('p', { class: 'org-back' }, h('button', { class: 'btn', onclick: () => { count += POSTS; const top = view.scrollTop; draw().then(() => { view.scrollTop = top; }); } }, 'show older entries')));
    const sides = await Promise.all(site.windows.map(w => visitWindow(w, site.tracker)));
    const half = Math.ceil(sides.length / 2);
    view.replaceChildren(bar, h('div', { class: 'home' },
      h('div', { class: 'column' }, sides.slice(0, half)), h('div', { class: 'column column-center' }, middle), h('div', { class: 'column' }, sides.slice(half))));
  }
  await draw();

  return {
    async afterHistory() {},
    async refreshSettings() {},
    unmount() {
      document.body.classList.remove('visiting');
      for (const dlg of document.querySelectorAll('dialog.reader, dialog.pocket-dialog')) dlg.remove();
      for (const undo of takeBack) undo?.();
      applyTheme(settings());
    },
  };
}
