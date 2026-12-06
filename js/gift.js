// A journal wrapped up as a present. It travels as gift/present.json next to the
// site. The site is public, so everything inside is encrypted with a secret phrase
// (PBKDF2 + AES-GCM); only the optional hint can be read without it.

import { get, getAll, applyChanges } from './db.js';
import { toDataURL, pack, unpack } from './backup.js';
import { getSpreads, coverId, collageId } from './journals.js';
import { listPosts } from './diary.js';
import { listPages } from './pages.js';
import { DEFAULT_HOME } from './home.js';
import { reloadSettings } from './settings.js';
import { h, status, uid } from './util.js';
import { play } from './sounds.js';

const GIFT_URL = 'gift/present.json';
const FORMAT = 'htmljournal-gift';
const ITERATIONS = 600_000;
export const MIN_SECRET = 12;

/** Capitals and extra spaces don't matter when she types it. */
const tidySecret = (s) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

async function deriveKey(secret, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(tidySecret(secret)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const toBase64 = async (bytes) => (await toDataURL(new Blob([bytes]))).split(',')[1];
const fromBase64 = async (text) => new Uint8Array(await (await fetch(`data:application/octet-stream;base64,${text}`)).arrayBuffer());

/** One journal with only the pictures and fonts it (and the look) actually uses. */
async function collect(journal, withPages) {
  const cover = await get('spreads', coverId(journal.id));
  const posts = await listPosts();
  const collages = (await Promise.all(posts.map(p => get('spreads', collageId(p.id))))).filter(Boolean);
  const spreads = [...await getSpreads(journal), ...(cover ? [cover] : []), ...collages];
  const theme = await get('settings', 'theme');
  const guestbook = await get('settings', 'guestbook');
  const blog = [await get('settings', 'home'), await get('settings', 'hidden-presets'), ...posts, ...(withPages ? await listPages() : [])];
  const used = JSON.stringify([journal, spreads, theme, blog]);
  return {
    journals: [journal],
    spreads,
    assets: (await getAll('assets')).filter(a => used.includes(a.id)),
    fonts: (await getAll('fonts')).filter(f => used.includes(f.id)),
    settings: [theme, guestbook, ...blog].filter(Boolean),
  };
}

export async function buildGift(journal, { secret, note = '', hint = '', pages = false }) {
  const stores = {};
  for (const [name, records] of Object.entries(await collect(journal, pages))) stores[name] = await Promise.all(records.map(pack));
  const plain = new TextEncoder().encode(JSON.stringify({ note, journalId: journal.id, stores }));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret, salt, ITERATIONS);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return {
    format: FORMAT, version: 1, id: uid(), hint,
    journalId: journal.id,             // a random id: lets the shelf keep that book wrapped
    iterations: ITERATIONS, salt: await toBase64(salt), iv: await toBase64(iv), data: await toBase64(data),
  };
}

/**
 * The site-wide records she may already have if she looked around before opening.
 * The present's version wins, and what she added herself is kept alongside it.
 * Returns null to leave hers as it is.
 */
function unite(mine, theirs) {
  if (theirs.id === 'theme') return theirs;
  if (theirs.id === 'guestbook') {
    const known = new Set(theirs.entries.map(e => e.id));
    return { ...theirs, entries: [...theirs.entries, ...mine.entries.filter(e => !known.has(e.id))].sort((a, b) => a.at - b.at) };
  }
  if (theirs.id === 'home' && theirs.layout === 2 && mine.layout === 2) {
    const out = structuredClone(theirs);
    for (const side of ['left', 'right']) {
      for (const id of mine.columns[side] ?? []) {
        const win = mine.windows[id];
        if (!win || JSON.stringify(win) === JSON.stringify(out.windows[id])) continue;
        // built-in windows exist on both sides: hers is only worth keeping if she changed it
        if (JSON.stringify(win) === JSON.stringify(DEFAULT_HOME.windows[id])) continue;
        const key = out.windows[id] ? `${id}-mine` : id;
        out.windows[key] = win;
        out.columns[side].push(key);
      }
    }
    return out;
  }
  return null;
}

/** Decrypt and add the present. Her journals, entries and pictures are never overwritten. */
export async function openGift(gift, secret) {
  const key = await deriveKey(secret, await fromBase64(gift.salt), gift.iterations);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await fromBase64(gift.iv) }, key, await fromBase64(gift.data));
  } catch {
    throw new Error("Hmm, that's not the secret ♡");
  }
  const { note, journalId, stores } = JSON.parse(new TextDecoder().decode(plain));
  const changes = [];
  for (const [store, records] of Object.entries(stores)) {
    for (const rec of await Promise.all(records.map(unpack))) {
      const mine = await get(store, rec.id);
      if (!mine) changes.push({ store, key: rec.id, after: rec });
      else if (store === 'settings') {
        const after = unite(mine, rec);
        if (after) changes.push({ store, key: rec.id, after });
      }
    }
  }
  changes.push({ store: 'settings', key: 'gift-opened', after: { id: 'gift-opened', giftId: gift.id } });
  await applyChanges(changes, 'after');
  return { note, journalId };
}

/** A present is one and done: once opened here, wrapping and unwrapping are gone for good. */
export const giftUsed = async () => !!(await get('settings', 'gift-opened'));

// Presents wrapped in this browser: the giver doesn't get their own present.
const MINE_KEY = 'htmljournal-wrapped-here';
const wrappedHere = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) ?? []; } catch { return []; } };
function rememberWrapped(id) {
  try { localStorage.setItem(MINE_KEY, JSON.stringify([...wrappedHere(), id])); } catch { /* storage blocked */ }
}

let download = null;     // the present can be big: fetch it once per visit
async function fetchGift() {
  try {
    const res = await fetch(GIFT_URL, { cache: 'no-cache' });
    if (!res.ok) return null;
    const gift = await res.json();
    return gift?.format === FORMAT ? gift : null;
  } catch {
    download = null;     // no connection: look again next time
    return null;
  }
}

// A visitor the present isn't meant for can clear it off their shelf. The file
// stays on the site, so it can always be brought back.
const HIDDEN_KEY = 'htmljournal-gift-removed';
const removedId = () => { try { return localStorage.getItem(HIDDEN_KEY); } catch { return null; } };
export function removeGift(gift) {
  try { localStorage.setItem(HIDDEN_KEY, gift.id); } catch { /* storage blocked: it stays */ }
}
export function restoreGift() {
  try { localStorage.removeItem(HIDDEN_KEY); } catch { /* nothing was stored */ }
}

async function waitingGift() {
  if (await giftUsed()) return null;
  const gift = await (download ??= fetchGift());
  return gift && !wrappedHere().includes(gift.id) ? gift : null;
}

/** The present standing on this browser's shelf, or null. */
export async function pendingGift() {
  const gift = await waitingGift();
  return gift && removedId() !== gift.id ? gift : null;
}

/** True when there is a present here that was removed from the shelf. */
export async function giftRemoved() {
  const gift = await waitingGift();
  return !!gift && removedId() === gift.id;
}

// ---------- her side: the unwrap screen ----------
export function showUnwrap(gift, { go, onRemove }) {
  if (document.querySelector('.gift-dialog')) return;
  const input = h('input', { type: 'password', placeholder: 'our secret', autocomplete: 'off', 'aria-label': 'Secret' });
  const peek = h('input', { type: 'checkbox', onchange: () => { input.type = peek.checked ? 'text' : 'password'; } });
  const error = h('p', { class: 'gift-error', role: 'alert' });
  const button = h('button', { class: 'btn primary' }, 'unwrap ✿');
  const box = h('div', { class: 'present', 'aria-hidden': 'true' }, h('i', { class: 'lid' }), h('i', { class: 'base' }));
  const form = h('form', { class: 'gift-form' },
    h('h2', {}, "it's locked ♡ what's the secret?"),
    gift.hint && h('p', { class: 'hint' }, `hint: ${gift.hint}`),
    input,
    h('label', { class: 'tiny' }, peek, 'show what I type'),
    error,
    h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'later'), button));
  const remove = () => {
    if (!confirm('Is this present not meant for you?\n\nOK takes it off your shelf. If it is yours, press Cancel!')) return;
    removeGift(gift);
    dlg.close();
    onRemove?.();
  };
  form.append(h('button', { type: 'button', class: 'gift-remove', onclick: remove }, 'not for you? remove this present'));
  const body = h('div', { class: 'window-body' }, box, form);
  const dlg = h('dialog', { class: 'window dialog gift-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '✿ a present for you ✿')), body);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    button.disabled = true;
    error.textContent = 'untying the ribbon…';
    try {
      const { note, journalId } = await openGift(gift, input.value);
      box.classList.add('open');
      dlg.querySelector('h2')?.remove();
      play('chime');
      await reloadSettings();
      const open = h('button', { class: 'btn primary', onclick: () => { dlg.close(); go(`#/j/${journalId}`); } }, 'open my journal ✿');
      form.replaceWith(h('div', { class: 'gift-note' }, note && h('p', {}, note), open));
      open.focus();
    } catch (err) {
      console.warn(err);
      error.textContent = err.name === 'QuotaExceededError' ? 'This browser is out of space for the present ♡ free some up and try again' : err.message || "Couldn't open it.";
      button.disabled = false;
      box.classList.remove('wiggle');
      void box.offsetWidth;               // restart the animation
      box.classList.add('wiggle');
      input.select();
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  input.focus();
}

// ---------- your side: wrapping ----------
export function wrapDialog(journal) {
  const note = h('textarea', { rows: 4, maxlength: 600, placeholder: 'Merry Christmas, love…' });
  const field = () => h('input', { type: 'password', autocomplete: 'new-password' });
  const secret = field(), again = field();
  const peek = h('input', { type: 'checkbox', onchange: () => { for (const i of [secret, again]) i.type = peek.checked ? 'text' : 'password'; } });
  const hint = h('input', { type: 'text', maxlength: 80 });
  const pages = h('input', { type: 'checkbox' });
  const error = h('p', { class: 'gift-error', role: 'alert' });
  const button = h('button', { class: 'btn primary' }, '🎁 wrap it');
  const form = h('form', { class: 'window-body' },
    h('p', { class: 'hint' }, `Packs "${journal.title}", the pictures on it, your current look, the home page, diary and guestbook into a locked file.`),
    h('label', { class: 'tiny' }, pages, 'also pack my pages (blog pages and mind maps)'),
    h('label', {}, 'Note she reads after unwrapping', note),
    h('label', {}, `Secret phrase (at least ${MIN_SECRET} characters)`, secret),
    h('label', {}, 'Secret phrase again', again),
    h('label', { class: 'tiny' }, peek, 'show what I type'),
    h('label', {}, 'Hint (optional, anyone can read it)', hint),
    error,
    h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Cancel'), button));
  const dlg = h('dialog', { class: 'window dialog gift-wrap' },
    h('div', { class: 'titlebar' }, h('span', {}, 'wrap as a present')), form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (tidySecret(secret.value).length < MIN_SECRET) { error.textContent = 'Make the secret longer: a whole little phrase is best.'; return; }
    if (tidySecret(secret.value) !== tidySecret(again.value)) { error.textContent = "The two secrets don't match."; return; }
    button.disabled = true;
    error.textContent = 'Wrapping…';
    try {
      const gift = await buildGift(journal, { secret: secret.value, note: note.value.trim(), hint: hint.value.trim(), pages: pages.checked });
      const file = new Blob([JSON.stringify(gift)], { type: 'application/json' });
      const mb = file.size / 1e6;
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: 'present.json' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      rememberWrapped(gift.id);
      dlg.close();
      status(`Wrapped ✿ present.json (${mb.toFixed(1)} MB) is in your downloads: put it in the gift folder`, true);
      if (mb > 95) alert(`This present is ${Math.round(mb)} MB. GitHub refuses files over 100 MB, so use fewer or smaller pictures, or give her a backup file instead.`);
      else if (mb > 24) alert(`This present is ${Math.round(mb)} MB. Add it with git push: the GitHub website only accepts uploads up to 25 MB.`);
    } catch (err) {
      console.error(err);
      error.textContent = 'Could not wrap it.';
      button.disabled = false;
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  note.focus();
}
