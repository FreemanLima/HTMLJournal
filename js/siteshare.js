// "Share my site": she picks what goes along, and it becomes a read-only copy.
// It travels as a small file, or, when it is little enough, inside the link itself
// (the part after #, which is never sent to any server). Nothing is uploaded.

import { get, getAll } from './db.js';
import { pack, unpack } from './backup.js';
import { listJournals, getSpreads, coverId, collageId, getCover } from './journals.js';
import { listPosts } from './diary.js';
import { listPages } from './pages.js';
import { arrange, plain } from './organize.js';
import { settings } from './settings.js';
import { h, status, clone } from './util.js';
import { play } from './sounds.js';

export const SITE_FORMAT = 'htmljournal-site';
const VERSION = 1;
const LINK_LIMIT = 30000;      // longer links get cut off by chat apps
const PERSONAL = new Set(['todo', 'tracker']);   // left unticked until she says so
const NO_SHARE = new Set(['pomodoro']);

/** Collect what she chose. choice: { title, note, posts, comments, pages, windows, journals } (sets of ids). */
export async function buildSite(choice) {
  const home = (await get('settings', 'home')) ?? (await import('./home.js')).DEFAULT_HOME;
  const posts = (await listPosts()).filter(p => choice.posts.has(p.id)).map(p => (choice.comments ? p : { ...p, comments: [] }));
  const pages = (await listPages()).filter(p => choice.pages.has(p.id));
  const windows = ['left', 'right'].flatMap(c => home.columns[c] ?? []).filter(id => choice.windows.has(id))
    .map(id => (id === 'tracker' ? { id, type: 'tracker', title: '✿ my tracker' } : { id, ...home.windows[id] }));
  const tracker = choice.windows.has('tracker') ? await get('settings', 'tracker') : null;
  const journals = [], spreads = [];
  for (const j of (await listJournals()).filter(j => choice.journals.has(j.id))) {
    const { map, ...journal } = j;
    journals.push(journal);
    spreads.push(await getCover(j), ...await getSpreads(j));
  }
  for (const p of posts) {
    const collage = await get('spreads', collageId(p.id));
    if (collage) spreads.push(collage);
  }
  const { saved, ...theme } = clone(settings());
  // only the pictures and fonts that what she chose really uses
  const used = JSON.stringify([theme, posts, pages, windows, journals, spreads]);
  const assets = (await getAll('assets')).filter(a => used.includes(a.id));
  const fonts = (await getAll('fonts')).filter(f => used.includes(f.id));
  return {
    format: SITE_FORMAT, version: VERSION, savedAt: Date.now(), title: choice.title, note: choice.note,
    theme, posts, pages, windows, tracker, journals, spreads,
    assets: await Promise.all(assets.map(pack)), fonts: await Promise.all(fonts.map(pack)),
  };
}

const list = (v) => (Array.isArray(v) ? v.filter(r => r && typeof r === 'object') : []);

/** Check a shared site that came from somewhere else. Nothing of it is ever saved. */
export async function readSite(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That isn't a shared site."); }
  if (data?.format === 'htmljournal-backup') throw new Error('That is a backup file, not a shared site. Use “restore backup” for it.');
  if (data?.format !== SITE_FORMAT) throw new Error("That isn't a shared site.");
  if (data.version > VERSION) throw new Error('That site was shared from a newer version. Reload this page and try again.');
  const files = async (records, ok) => (await Promise.all(list(records).map(r => unpack(r).catch(() => null))))
    .filter(r => typeof r?.id === 'string' && /^[\w-]+$/.test(r.id) && r.blob instanceof Blob && ok(r.blob));
  return {
    title: String(data.title ?? 'a little site'), note: String(data.note ?? ''), savedAt: Number(data.savedAt) || 0,
    theme: typeof data.theme === 'object' ? data.theme : null,
    posts: list(data.posts).map(p => ({ ...p, comments: list(p.comments) })).sort((a, b) => b.at - a.at),
    pages: list(data.pages), windows: list(data.windows), journals: list(data.journals), spreads: list(data.spreads),
    tracker: data.tracker && typeof data.tracker.days === 'object' ? data.tracker : null,
    // only real pictures: anything else could run code if it were opened by itself
    assets: await files(data.assets, b => /^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(b.type)),
    fonts: await files(data.fonts, () => true),
  };
}

// ---------- links ----------
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const toText = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function packLink(site) {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(site)), new CompressionStream('gzip'));
  return `${location.origin}${location.pathname}#/v/${toText(bytes)}`;
}
export async function unpackLink(code) {
  return new TextDecoder().decode(await pipe(toBytes(code), new DecompressionStream('gzip')));
}

// ---------- the file ----------
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const cuteName = (title) => `✿ ${title} ♡ ${today()}`;
/** Whatever she typed, made safe as a file name. */
export const fileName = (name) => `${name.replace(/\.json$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'my little site'}.json`;

function download(site, name) {
  const file = new Blob([JSON.stringify(site)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: fileName(name) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  status(`Made “${fileName(name)}” (${(file.size / 1e6).toFixed(1)} MB): it's in your downloads ♡`, true);
}

// ---------- the dialog ----------
const check = (label, on, change) => h('label', { class: 'pick-row' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => change(e.target.checked) }), h('span', {}, label));

/** A part of the site with “all / none” and a tick for each thing. */
function section(title, items, chosen, changed) {
  if (!items.length) return null;
  const body = h('div', { class: 'pick-list' });
  const count = h('span', { class: 'tiny' });
  const tell = () => { count.textContent = `${items.filter(i => chosen.has(i.id)).length} of ${items.length}`; changed(); };
  const draw = () => {
    body.replaceChildren(...items.map(i => check(i.label, chosen.has(i.id), (on) => { chosen[on ? 'add' : 'delete'](i.id); tell(); })));
    tell();
  };
  const all = (on) => { for (const i of items) chosen[on ? 'add' : 'delete'](i.id); draw(); };
  const el = h('details', { class: 'pick' }, h('summary', {}, h('strong', {}, title), ' ', count),
    h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => all(true) }, 'all'), h('button', { type: 'button', class: 'btn small', onclick: () => all(false) }, 'none')),
    body);
  draw();
  return el;
}

/** Diary entries: all, some or none; "some" can be picked by folder, month, mood or search. */
function diarySection(posts, chosen, changed) {
  if (!posts.length) return null;
  let how = 'none', group = 'month';
  const count = h('span', { class: 'tiny' });
  const tell = () => { count.textContent = `${chosen.size} of ${posts.length}`; changed(); };
  const some = h('div', { class: 'pick-some', hidden: true });
  const listing = h('div', { class: 'pick-list' });
  const find = h('input', { type: 'search', placeholder: '⌕ search…', 'aria-label': 'Search entries', oninput: () => draw() });
  const by = h('select', { 'aria-label': 'Group entries', onchange: () => { group = by.value; draw(); } },
    [['month', 'by month'], ['folder', 'by folder'], ['mood', 'by mood']].map(([v, t]) => h('option', { value: v }, t)));
  function draw() {
    const groups = arrange(posts, { find: find.value, group, sort: 'new' });
    listing.replaceChildren(...(groups.length ? groups.flatMap(([name, members]) => {
      const whole = check(h('strong', {}, `${name} (${members.length})`), members.every(p => chosen.has(p.id)), (on) => {
        for (const p of members) chosen[on ? 'add' : 'delete'](p.id);
        draw();
      });
      return [whole, ...members.map(p => {
        const row = check(p.title || 'untitled ♡', chosen.has(p.id), (on) => { chosen[on ? 'add' : 'delete'](p.id); draw(); });
        row.classList.add('indent');
        return row;
      })];
    }) : [h('p', { class: 'hint' }, `nothing matches “${plain(find.value)}”`)]));
    tell();
  }
  function set(value) {
    how = value;
    if (how === 'all') for (const p of posts) chosen.add(p.id);
    if (how === 'none') chosen.clear();
    some.hidden = how !== 'some';
    draw();
  }
  some.append(h('div', { class: 'org-tools' }, find, by), listing);
  const radio = (value, label) => h('label', { class: 'pick-row' }, h('input', { type: 'radio', name: 'diary-share', value, checked: how === value, onchange: () => set(value) }), h('span', {}, label));
  const el = h('details', { class: 'pick', open: true }, h('summary', {}, h('strong', {}, '✎ diary entries'), ' ', count),
    h('div', { class: 'pick-how' }, radio('all', 'all'), radio('some', 'some'), radio('none', 'none')), some);
  draw();
  return el;
}

export async function openSiteShare() {
  if (document.querySelector('.site-dialog')) return;
  const [posts, pages, journals] = [await listPosts(), await listPages(), await listJournals()];
  const home = (await get('settings', 'home')) ?? (await import('./home.js')).DEFAULT_HOME;
  const windows = ['left', 'right'].flatMap(c => home.columns[c] ?? [])
    .map(id => ({ id, w: id === 'tracker' ? { type: 'tracker', title: '✿ my tracker' } : home.windows[id] }))
    .filter(x => x.w && !NO_SHARE.has(x.w.type));
  if (!windows.some(x => x.id === 'tracker')) windows.push({ id: 'tracker', w: { type: 'tracker', title: '✿ my tracker' } });

  const choice = {
    posts: new Set(), comments: false,
    pages: new Set(pages.map(p => p.id)),
    windows: new Set(windows.filter(x => !PERSONAL.has(x.w.type)).map(x => x.id)),
    journals: new Set(),
  };

  const title = h('input', { type: 'text', maxlength: 40, value: 'my little corner', 'aria-label': 'Name of the shared site' });
  const note = h('textarea', { rows: 2, maxlength: 300, placeholder: 'come look around ♡' });
  const name = h('input', { type: 'text', maxlength: 80, value: cuteName(title.value), 'aria-label': 'File name' });
  let named = false;
  name.addEventListener('input', () => { named = true; });
  title.addEventListener('input', () => { if (!named) name.value = cuteName(title.value.trim() || 'my little corner'); });
  const link = h('input', { type: 'text', readonly: true, hidden: true, 'aria-label': 'The link', onfocus: (e) => e.target.select() });
  const message = h('p', { class: 'gift-error', role: 'alert' });
  const changed = () => { link.hidden = true; message.textContent = ''; };

  const collect = () => buildSite({ ...choice, title: title.value.trim() || 'my little corner', note: note.value.trim() });
  const empty = () => !(choice.posts.size + choice.pages.size + choice.windows.size + choice.journals.size);
  async function run(work) {
    if (empty()) { message.textContent = 'Tick at least one thing to share ♡'; return; }
    const buttons = dlg.querySelectorAll('.dialog-buttons button');
    for (const b of buttons) b.disabled = true;
    message.textContent = 'gluing it all together…';
    try {
      await work(await collect());
    } catch (err) {
      console.error(err);
      message.textContent = 'Could not make it ♡ try again';
    }
    for (const b of buttons) b.disabled = false;
  }

  const saveFile = () => run((site) => { download(site, name.value); play('chime'); message.textContent = 'Saved! Send that file; your friend opens it with “visit a site”.'; });
  const makeLink = () => run(async (site) => {
    const url = await packLink(site);
    if (url.length > LINK_LIMIT) {
      link.hidden = true;
      message.textContent = `Too big for a link (${Math.ceil(url.length / 1000)}k letters, the most is ${LINK_LIMIT / 1000}k). Pictures are what make it big: tick less, or save a file instead.`;
      return;
    }
    link.value = url;
    link.hidden = false;
    link.select();
    let copied = false;
    try { await navigator.clipboard.writeText(url); copied = true; } catch { /* she can copy it by hand */ }
    play('chime');
    message.textContent = copied ? 'Link copied ♡ paste it to your friend' : 'Copy this link and send it ♡';
  });

  const dlg = h('dialog', { class: 'window dialog site-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '💌 share my site')),
    h('div', { class: 'window-body' },
      h('p', { class: 'hint' }, 'Your friend gets a read-only copy of only what you tick, as it is right now. Anyone with the file or link can see it.'),
      h('label', {}, 'Name of your site', title),
      h('label', {}, 'A little hello (optional)', note),
      diarySection(posts, choice.posts, changed),
      posts.length > 0 && check('include the comments on those entries', false, (on) => { choice.comments = on; changed(); }),
      section('✧ pages', pages.map(p => ({ id: p.id, label: `${p.icon} ${p.title}` })), choice.pages, changed),
      section('❐ side windows', windows.map(x => ({ id: x.id, label: x.w.title })), choice.windows, changed),
      section('❀ journals', journals.map(j => ({ id: j.id, label: j.title })), choice.journals, changed),
      h('label', {}, 'File name', name),
      link, message,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'),
        h('button', { type: 'button', class: 'btn', onclick: makeLink }, '🔗 make a link'),
        h('button', { type: 'button', class: 'btn primary', onclick: saveFile }, '💾 save a file'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
