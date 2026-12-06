// Backup: everything she made (journals, pages, pictures, settings, fonts) as one
// file, and back again. Pictures and fonts travel inside it as data URLs.

import { STORES, getAll, applyChanges } from './db.js';

const FORMAT = 'htmljournal-backup';
const VERSION = 1;
const LAST_KEY = 'htmljournal-last-backup';
const SINCE_KEY = 'htmljournal-first-visit';
const LATER_KEY = 'htmljournal-backup-later';
const NUDGE_DAYS = 14, LATER_DAYS = 3;

export const toDataURL = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

export async function pack(record) {
  const out = {};
  for (const [k, v] of Object.entries(record)) out[k] = v instanceof Blob ? { $blob: await toDataURL(v) } : v;
  return out;
}

export async function unpack(record) {
  const out = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v?.$blob !== 'string') { out[k] = v; continue; }
    if (!v.$blob.startsWith('data:')) throw new Error('damaged picture in backup');
    out[k] = await (await fetch(v.$blob)).blob();
  }
  return out;
}

/** The whole journal collection as a Blob. Built piece by piece so big scrap boxes fit. */
export async function buildBackup() {
  const parts = [`{"format":"${FORMAT}","version":${VERSION},"savedAt":${Date.now()},"stores":{`];
  for (const [i, store] of STORES.entries()) {
    parts.push(`${i ? ',' : ''}"${store}":[`);
    const records = await getAll(store);
    for (const [n, rec] of records.entries()) parts.push(`${n ? ',' : ''}${JSON.stringify(await pack(rec))}`);
    parts.push(']');
  }
  parts.push('}}');
  return new Blob(parts, { type: 'application/json' });
}

// what the shelf and the pages cannot do without
const SHAPE = {
  journals: (j) => typeof j.title === 'string' && typeof j.cover === 'string' && Array.isArray(j.spreadIds),
  spreads: (s) => Array.isArray(s.items) && !!s.papers && typeof s.papers === 'object',
};

/** Read and check a backup file. Throws a readable message; writes nothing. */
export async function readBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error("That file isn't a journal backup."); }
  if (data?.format !== FORMAT) throw new Error("That file isn't a journal backup.");
  if (data.version > VERSION) throw new Error('That backup is from a newer version of the journal.');
  const damaged = () => new Error('That backup is damaged.');
  if (!Number.isInteger(data.version) || !data.stores || typeof data.stores !== 'object' || Array.isArray(data.stores)) throw damaged();
  const stores = {};
  for (const store of STORES) {
    const list = data.stores?.[store] ?? [];
    if (!Array.isArray(list) || list.some(r => typeof r?.id !== 'string' || !(SHAPE[store]?.(r) ?? true))) throw damaged();
    stores[store] = await Promise.all(list.map(unpack));
  }
  return { savedAt: data.savedAt, stores };
}

/**
 * Put a backup's contents back, all at once. Journals in the backup return to how
 * they were then; journals and pictures made since are left alone.
 */
export async function applyBackup({ stores }) {
  const changes = [];
  const restored = new Set(stores.journals.map(j => j.id));
  const kept = new Set(stores.spreads.map(s => s.id));
  for (const s of await getAll('spreads')) {
    if (restored.has(s.journalId) && !kept.has(s.id)) changes.push({ store: 'spreads', key: s.id, after: null });
  }
  for (const store of STORES) {
    for (const rec of stores[store]) changes.push({ store, key: rec.id, after: rec });
  }
  if (changes.length) await applyChanges(changes, 'after');
}

export const backupName = (when = new Date()) =>
  `my-journals-${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}.journalbackup.json`;

export async function downloadBackup() {
  const url = URL.createObjectURL(await buildBackup());
  const a = document.createElement('a');
  a.href = url;
  a.download = backupName();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch { /* reminder only */ }
}

// "Save one by itself": a download once a week, if she ticks the box.
const AUTO_KEY = 'htmljournal-auto-backup';
const AUTO_DAYS = 7;
const DAY = 86_400_000;
/** Dated well after now: the clock was ahead when it was saved, so it tells nothing. */
const ahead = (t, now) => t - now > DAY;
export const autoBackupOn = () => { try { return localStorage.getItem(AUTO_KEY) === 'on'; } catch { return false; } };
export function setAutoBackup(on) { try { localStorage.setItem(AUTO_KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ } }
export function autoBackupDue(now = Date.now()) {
  if (!autoBackupOn()) return false;
  try {
    const last = Number(localStorage.getItem(LAST_KEY)) || 0;
    return ahead(last, now) || now - last >= AUTO_DAYS * DAY;
  } catch { return false; }
}

/** A gentle reminder when it has been a while, or null. */
export function backupNudge(now = Date.now()) {
  try {
    const last = Number(localStorage.getItem(LAST_KEY)) || 0;
    let since = last || Number(localStorage.getItem(SINCE_KEY)) || 0;
    if (!since || (!last && ahead(since, now))) localStorage.setItem(SINCE_KEY, String(since = now));
    if (ahead(last, now)) return now < (Number(localStorage.getItem(LATER_KEY)) || 0) ? null : 'your last backup has a date in the future: save a fresh one ♡';
    const days = Math.floor((now - since) / 86_400_000);
    if (days < NUDGE_DAYS || now < (Number(localStorage.getItem(LATER_KEY)) || 0)) return null;
    return last ? `it's been ${days} days since your last backup ♡` : "you haven't saved a backup yet ♡";
  } catch {
    return null;
  }
}

export function snoozeNudge() {
  try { localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 86_400_000)); } catch { /* reminder only */ }
}

/** "last backup: …" for the shelf. */
export function lastBackupText() {
  let t = 0;
  try { t = Number(localStorage.getItem(LAST_KEY)) || 0; } catch { /* storage blocked */ }
  if (!t) return 'no backup saved yet';
  if (ahead(t, Date.now())) return 'last backup: dated in the future (was the clock wrong?)';
  const days = Math.floor((Date.now() - t) / 86_400_000);
  return days < 1 ? 'last backup: today ♡' : `last backup: ${days} day${days === 1 ? '' : 's'} ago`;
}
