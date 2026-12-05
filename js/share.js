// Sharing a journal with a friend. Both ways start from the same page: one
// self-contained HTML file with the pictures and fonts inside it.
//  - flipbook: an envelope, a closed cover, pages to flip, flaps and envelopes to open
//  - PDF: the same file handed to the browser's print window ("Save to PDF")
// Nothing is uploaded anywhere.

import { getCover, getSpreads, collageId, PAGE_W, SPINE_W, SPREAD_W, SPREAD_H } from './journals.js';
import { spreadSkeleton, fillSpread, itemElement, spreadThumbnail, overhang } from './spreadview.js';
import { renderRich } from './rich.js';
import { animate } from './textfx.js';
import { uploadedFonts } from './fonts.js';
import { toDataURL } from './backup.js';
import { get } from './db.js';
import { h, status } from './util.js';
import { play } from './sounds.js';

const PAD = 40;      // room around a page for pieces hanging off it

/** One screen/printed page: a whole spread, or (from/width) one face of the cover. */
async function sheet(doc, spread, index, { from = 0, width = SPREAD_W, color } = {}) {
  const sk = spreadSkeleton(spread.kind);
  if (color) sk.el.style.setProperty('--cover', color);
  await fillSpread(sk, spread, index);
  sk.el.classList.add('thumb');
  Object.assign(sk.el.style, { position: 'absolute', left: `${-from}px`, top: '0' });
  // what is tucked inside each envelope travels along, out of sight
  for (const item of spread.items.filter(i => i.type === 'pocket' && i.contents.length)) {
    const inside = h('div', { class: 'inside', hidden: true });
    for (const piece of item.contents) {
      const el = await itemElement({ ...piece, flap: undefined });
      el.style.transform = 'none';
      el.style.zoom = Math.min(1.4, 300 / Math.max(piece.w, piece.h ?? 0));
      inside.append(el);
    }
    sk.itemsLayer.querySelector(`[data-id="${CSS.escape(item.id)}"]`)?.append(inside);
  }
  for (const grain of sk.el.querySelectorAll('.grain[hidden]')) grain.remove();   // would double every picture
  const cropped = width !== SPREAD_W;
  const body = h('div', { class: cropped ? 'crop' : 'whole', style: { left: `${PAD}px`, top: `${PAD}px`, width: `${width}px`, height: `${SPREAD_H}px` } }, sk.el);
  const frame = h('div', { class: 'frame', style: { width: `${width + PAD * 2}px`, height: `${SPREAD_H + PAD * 2}px` } }, body);
  const el = h('section', { class: 'sheet', style: { '--w': width + PAD * 2, '--over': overhang() } }, h('div', { class: 'fit' }, frame));
  return doc.importNode(el, true);
}

async function googleFonts() {
  const href = document.querySelector('link[href*="fonts.googleapis.com/css"]')?.href;
  if (!href) return '';
  try {
    const css = await (await fetch(href)).text();
    const faces = [...css.matchAll(/\/\* latin(?:-ext)? \*\/\s*(@font-face\s*{[^}]*})/g)].map(m => m[1]);
    return (await Promise.all(faces.map(async (face) => {
      const url = face.match(/url\((https:[^)]+)\)/)?.[1];
      return url ? face.replace(url, await toDataURL(await (await fetch(url)).blob())) : '';
    }))).join('\n');
  } catch {
    return `@import url("${href}");`;     // offline: the friend's browser fetches them
  }
}

async function myFonts(html) {
  const used = uploadedFonts().filter(f => html.includes(`hj-font-${f.id}`));
  return (await Promise.all(used.map(async (f) => {
    const rec = await get('fonts', f.id);
    return rec ? `@font-face { font-family: 'hj-font-${f.id}'; src: url(${await toDataURL(rec.blob)}); }` : '';
  }))).join('\n');
}

/** Swap this browser's private blob: addresses for the pictures themselves. */
async function inline(text) {
  const mine = new RegExp(`blob:${location.origin.replace(/[.]/g, '\\.')}/[0-9a-f-]+`, 'g');   // only real addresses, not words she wrote
  const urls = [...new Set(text.match(mine) ?? [])];
  const data = new Map(await Promise.all(urls.map(async u => [u, await toDataURL(await (await fetch(u)).blob())])));
  return text.replace(mine, u => data.get(u));
}

const PAGE_CSS = `
html, body { height: auto !important; min-height: 100% !important; margin: 0 !important; overflow: auto !important; }
body { display: block !important; text-align: center; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { --k: 1; display: none; }
.sheet.on { display: block; animation: arrive .45s ease-out; }
.fit { position: relative; margin: 0 auto; width: calc(var(--w) * var(--k) * 1px); height: calc(900px * var(--k)); }
.frame { position: absolute; left: 0; top: 0; transform: scale(var(--k)); transform-origin: 0 0; }
.whole, .crop { position: absolute; }
.crop { overflow: hidden; border-radius: 3px 12px 12px 3px; box-shadow: 0 14px 34px rgba(40,10,30,.45); }
.item { cursor: default; }
.item[data-flap], .item-pocket { cursor: pointer; }
.top { padding: 10px 8px 0; font: 700 22px var(--journal-font, cursive); color: #fff; text-shadow: 0 1px 3px rgba(60,20,40,.7); }
.nav { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 6px 0 18px; }
.nav span { min-width: 90px; color: #fff; font-weight: bold; text-shadow: 0 1px 3px rgba(60,20,40,.7); }
.gate { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; background: radial-gradient(circle at 50% 40%, #7a2f5c, #3c142d 75%); color: #fff; font: 700 26px var(--journal-font, cursive); cursor: pointer; border: 0; width: 100%; }
.gate .mail { font-size: 120px; line-height: 1; animation: wobble 2.4s ease-in-out infinite; }
.gate .note { max-width: 460px; padding: 14px 20px; background: #fffaf0; color: #5a2140; transform: rotate(-1.5deg); white-space: pre-wrap; box-shadow: 0 6px 20px rgba(0,0,0,.35); }
.gate[hidden], .peek[hidden] { display: none; }
.peek { position: fixed; inset: 0; z-index: 60; display: flex; flex-wrap: wrap; align-content: center; justify-content: center; align-items: center; gap: 20px; padding: 30px; overflow: auto; background: rgba(50,15,40,.88); cursor: pointer; }
.peek .item { position: static; }
.love { position: fixed; z-index: 40; pointer-events: none; font-size: 28px; color: #ff4f9a; animation: float 1.2s ease-out forwards; }
@keyframes arrive { from { opacity: 0; transform: translateY(14px) rotate(.6deg); } }
@keyframes wobble { 0%, 70%, 100% { transform: none; } 78% { transform: rotate(-9deg); } 86% { transform: rotate(8deg) translateY(-8px); } }
@keyframes float { to { transform: translateY(-90px) scale(1.7); opacity: 0; } }
@page { size: landscape; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .gate, .peek, .nav, .top, .love, body::before, body::after { display: none !important; }
  .page::after, .grain { display: none !important; }      /* paper grain and soft shadows print as huge bitmaps */
  .item-image img { filter: var(--fx, none) !important; }
  .item, .item *, .crop, .spread, .page { box-shadow: none !important; text-shadow: none !important; }
  .page, .crop { outline: 1px solid rgba(60,20,40,.12); }
  .sheet { --k: .8; display: flex !important; align-items: center; justify-content: center; height: 98vh; break-after: page; break-inside: avoid; animation: none !important; }
  .sheet:last-of-type { break-after: auto; }
}`;

// Runs inside the shared file.
const PLAYER = `
const sheets = [...document.querySelectorAll('.sheet')];
const gate = document.querySelector('.gate'), peek = document.querySelector('.peek');
let at = 0;
function fit() { for (const s of sheets) s.style.setProperty('--k', Math.min(1.1, (innerWidth - 16) / parseFloat(s.style.getPropertyValue('--w')), (innerHeight - 110) / 900)); }
function show(i) {
  at = Math.max(0, Math.min(sheets.length - 1, i));
  sheets.forEach((s, n) => s.classList.toggle('on', n === at));
  document.getElementById('where').textContent = at === 0 ? 'cover' : at === sheets.length - 1 ? 'the end \\u2661' : 'pages ' + (at * 2 - 1) + '-' + at * 2;
}
document.getElementById('prev').onclick = () => show(at - 1);
document.getElementById('next').onclick = () => show(at + 1);
document.getElementById('print').onclick = () => print();
gate.onclick = () => { gate.hidden = true; };
peek.onclick = () => { peek.hidden = true; };
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') show(at + 1);
  if (e.key === 'ArrowLeft') show(at - 1);
  if (e.key === 'Escape') peek.hidden = true;
});
addEventListener('click', (e) => {
  if (!e.target.closest('.sheet')) return;
  const flap = e.target.closest('.item[data-flap]');
  if (flap) { flap.classList.toggle('open'); return; }
  const inside = e.target.closest('.item-pocket')?.querySelector('.inside');
  if (inside) { peek.replaceChildren(...[...inside.children].map(c => c.cloneNode(true))); peek.hidden = false; return; }
  if (at === 0) { show(1); return; }
  const love = document.createElement('span');
  love.className = 'love'; love.textContent = '\\u2665';
  love.style.left = e.clientX - 10 + 'px'; love.style.top = e.clientY - 20 + 'px';
  document.body.append(love);
  setTimeout(() => love.remove(), 1300);
});
addEventListener('resize', fit);
fit(); show(0);`;

/** The whole journal as the text of one HTML file. */
export async function buildShare(journal, { note = '' } = {}) {
  const doc = document.implementation.createHTMLDocument(journal.title);
  const el = (tag, attrs, ...children) => doc.importNode(h(tag, attrs, ...children), true);
  const cover = await getCover(journal);
  const spreads = await getSpreads(journal);
  const sheets = [await sheet(doc, cover, 0, { from: PAGE_W + SPINE_W, width: PAGE_W, color: journal.cover })];
  for (const [i, s] of spreads.entries()) sheets.push(await sheet(doc, s, i));
  sheets.push(await sheet(doc, cover, 0, { from: 0, width: PAGE_W, color: journal.cover }));

  doc.documentElement.setAttribute('style', document.documentElement.getAttribute('style') ?? '');
  doc.documentElement.dataset.look = document.documentElement.dataset.look ?? '';
  doc.body.append(
    el('button', { class: 'gate', type: 'button' }, el('span', { class: 'mail' }, '💌'),
      el('span', {}, `someone shared “${journal.title}” with you`),
      note && el('span', { class: 'note' }, note),
      el('span', {}, 'click to open ♡')),
    el('div', { class: 'top' }, journal.title),
    ...sheets,
    el('nav', { class: 'nav' },
      el('button', { class: 'btn', id: 'prev', type: 'button' }, '◀'), el('span', { id: 'where' }),
      el('button', { class: 'btn', id: 'next', type: 'button' }, '▶'),
      el('button', { class: 'btn', id: 'print', type: 'button' }, '⎙ print / PDF')),
    el('div', { class: 'peek', hidden: true }),
  );

  return finish(doc, PAGE_CSS, PLAYER);
}

/** Add styles, fonts and an optional script, then swap in the pictures. */
async function finish(doc, css, code) {
  const el = (tag, attrs) => doc.importNode(h(tag, attrs), true);
  const appCSS = await (await fetch('css/app.css')).text();
  const used = doc.documentElement.outerHTML;
  const fonts = `${await googleFonts()}\n${await myFonts(used)}`;
  const style = doc.createElement('style');
  style.textContent = `${fonts}\n${appCSS}\n${css}`;
  doc.head.prepend(el('meta', { charset: 'utf-8' }), el('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }));
  doc.head.append(style);
  if (code) {
    const script = doc.createElement('script');
    script.textContent = code;
    doc.body.append(script);
  }
  return inline(`<!DOCTYPE html>\n${doc.documentElement.outerHTML}`);
}

const DIARY_CSS = `
html, body { height: auto !important; min-height: 100% !important; margin: 0 !important; overflow: auto !important; }
body { display: block !important; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
main { max-width: 700px; margin: 0 auto; padding: 18px 12px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
.note { padding: 12px; white-space: pre-wrap; text-align: center; }
.post-body img { max-width: 100%; }
.comment { display: block; }
.comment strong { margin-right: 6px; }
.collage-thumb { cursor: default; }
@media screen and (max-width: 660px) { .collage-thumb { zoom: .5; max-width: none; } }
@media print {
  html, body { background: #fff !important; }
  body::before, body::after { display: none !important; }
  .window { box-shadow: none !important; border: 1px solid #ccc !important; backdrop-filter: none !important; }
  .post { break-inside: avoid; }
  .page::after, .grain { display: none !important; }
}`;

/** Diary entries (all, or one) as a single page to send or print. */
export async function buildDiaryShare(posts, title, { note = '' } = {}) {
  const doc = document.implementation.createHTMLDocument(title);
  const main = h('main', {},
    h('div', { class: 'window' }, h('div', { class: 'titlebar' }, h('span', {}, `\u270e ${title}`)), note && h('div', { class: 'window-body note' }, note)));
  for (const post of posts) {
    const body = h('div', { class: 'rich post-body' });
    await renderRich(body, post.html, { embeds: 'link' });
    animate(body);
    const page = await get('spreads', collageId(post.id));
    let collage = null;
    if (page) {
      collage = await spreadThumbnail(page, 0, 600);
      collage.classList.add('collage-thumb');
    }
    main.append(h('article', { class: 'window post' },
      h('div', { class: 'titlebar' }, h('span', {}, post.title || 'untitled \u2661')),
      h('div', { class: 'window-body' },
        h('p', { class: 'post-meta' }, new Date(post.at).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' }), post.mood && ` \u00b7 mood: ${post.mood}`),
        body, collage,
        post.comments.map(c => h('p', { class: 'comment' }, h('strong', {}, `${c.name}: `), c.text)))));
  }
  doc.documentElement.setAttribute('style', document.documentElement.getAttribute('style') ?? '');
  doc.documentElement.dataset.look = document.documentElement.dataset.look ?? '';
  doc.body.append(doc.importNode(main, true));
  return finish(doc, DIARY_CSS);
}

const fileName = (title) => `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'journal'}.html`;

function download(html, title) {
  const file = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: fileName(title) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  status(`Made ${fileName(title)} (${(file.size / 1e6).toFixed(1)} MB): it's in your downloads \u2661`, true);
}

/** Opens the print window on a built page. */
async function printHTML(html, title) {
  document.querySelector('.print-frame')?.remove();
  const frame = h('iframe', { class: 'print-frame', title: 'pages to print', 'aria-hidden': 'true', tabindex: -1 });
  const loaded = new Promise(r => frame.addEventListener('load', r, { once: true }));
  frame.srcdoc = html;
  document.body.append(frame);
  await loaded;
  const inner = frame.contentDocument;
  await inner.fonts.ready;
  await Promise.all([...inner.images].map(i => i.decode().catch(() => {})));
  inner.title = title;                      // the suggested PDF name
  frame.contentWindow.focus();
  frame.contentWindow.print();
}

export const printJournal = async (journal) => printHTML(await buildShare(journal), journal.title);

function dialog({ title, about, make, build }) {
  const note = h('textarea', { rows: 3, maxlength: 300, placeholder: 'look what I made!! ♡' });
  const error = h('p', { class: 'gift-error', role: 'alert' });
  const run = async (button, work) => {
    const buttons = dlg.querySelectorAll('button');
    for (const b of buttons) b.disabled = true;
    error.textContent = 'gluing it all together…';
    try {
      await work();
      play('chime');
      dlg.close();
    } catch (err) {
      console.error(err);
      error.textContent = 'Could not make it ♡ try again';
      for (const b of buttons) b.disabled = false;
    }
  };
  const dlg = h('dialog', { class: 'window dialog share-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '💌 share with a friend')),
    h('div', { class: 'window-body' },
      h('p', {}, h('strong', {}, `"${title}"`)),
      h('label', {}, 'A little note on the envelope (optional)', note),
      h('p', { class: 'hint' }, about),
      h('p', { class: 'hint' }, 'For a PDF, pick "Save to PDF" in the print window.'),
      error,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Cancel'),
        h('button', { type: 'button', class: 'btn', onclick: (e) => run(e.target, async () => printHTML(await build(), title)) }, '⎙ print / PDF'),
        h('button', { type: 'button', class: 'btn primary', onclick: (e) => run(e.target, async () => download(await build({ note: note.value.trim() }), title)) }, make))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

export const shareDialog = (journal) => dialog({
  title: journal.title, make: '\ud83d\udc8c make a flipbook',
  about: 'The flipbook is one file. Send it to your friend; they open it in their browser and flip through. Anyone who has the file can read it.',
  build: (options) => buildShare(journal, options),
});

export const shareDiaryDialog = (posts, title) => dialog({
  title, make: '\ud83d\udc8c make a page',
  about: 'Saves one file with the writing, pictures, collages and comments. Anyone who has the file can read it.',
  build: (options) => buildDiaryShare(posts, title, options),
});
