// Web junk: pieces she collects from the web, via the Junk Jar extension, paste, or drag-in.
// They live in the scrap box as assets of kind 'junk'.
//
// Talks to the extension's bridge.js with window.postMessage (see extension/bridge.js).

import { getAll, put } from './db.js';
import { saveBlobAsset, importFiles } from './assets.js';
import { status } from './util.js';

export const JUNK_MIME = 'application/x-junk-jar';
let jarPresent = false;
const pending = new Map();   // requestId -> resolve

const post = (msg) => window.postMessage({ source: 'journal', ...msg }, location.origin);

export const hasJar = () => jarPresent;

// Imports run one at a time so the same piece arriving twice isn't saved twice.
let queue = Promise.resolve();

/** Save jar items into the scrap box (skipping ones already there). Returns new + existing assets by jar id. */
export function importJunkItems(items) {
  const run = queue.then(() => importNow(items));
  queue = run.catch(() => {});
  return run;
}

async function importNow(items) {
  const existing = new Map((await getAll('assets')).filter(a => a.junkId).map(a => [a.junkId, a]));
  const added = [];
  const byId = new Map();
  for (const it of items) {
    if (!it?.id || typeof it.dataUrl !== 'string' || !it.dataUrl.startsWith('data:image/')) continue;
    let asset = existing.get(it.id);
    if (asset?.removed) {                      // collected again: back into the box
      delete asset.removed;
      await put('assets', asset);
    }
    if (!asset) {
      const blob = await (await fetch(it.dataUrl)).blob();
      asset = await saveBlobAsset(blob, {
        kind: 'junk', name: String(it.name ?? 'web junk').slice(0, 120),
        w: it.w, h: it.h, source: typeof it.source === 'string' ? it.source : null, junkId: it.id,
      });
      existing.set(it.id, asset);
      added.push(asset);
    }
    byId.set(it.id, asset);
  }
  if (added.length) {
    status(`✿ ${added.length} new piece${added.length === 1 ? '' : 's'} of web junk in your scrap box`);
    window.dispatchEvent(new CustomEvent('junk:added', { detail: added }));
  }
  return byId;
}

function askJar(id) {
  if (!jarPresent) return Promise.resolve(null);
  const requestId = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    pending.set(requestId, resolve);
    post({ type: 'get', id, requestId });
    setTimeout(() => { if (pending.delete(requestId)) resolve(null); }, 3000);
  });
}

/**
 * Turn something dropped on the journal into a scrap-box asset, if it's web junk:
 * a piece from the jar, an image file, or an image link from another site.
 * Returns the asset, or null if the drop wasn't an image.
 */
export async function assetFromDrop(dt) {
  const raw = dt.getData(JUNK_MIME);
  if (raw) {
    try {
      const item = JSON.parse(raw);
      return (await importJunkItems([item])).get(item.id) ?? null;
    } catch { /* fall through */ }
  }
  const text = dt.getData('text/plain');
  if (text?.startsWith('junkjar:')) {
    const item = await askJar(text.slice(8));
    if (item) return (await importJunkItems([item])).get(item.id) ?? null;
  }
  const files = [...dt.files].filter(f => f.type.startsWith('image/'));
  if (files.length) return (await importFiles(files, 'junk'))[0] ?? null;

  const url = (dt.getData('text/uri-list') || '').split('\n').find(l => l && !l.startsWith('#'));
  if (url && /^https?:/.test(url)) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) return null;
      const file = new File([blob], url.split('/').pop().split('?')[0] || 'web junk', { type: blob.type });
      return (await importFiles([file], 'junk'))[0] ?? null;
    } catch {
      status('That site won’t share its picture ♡ try right-click → Copy Image, then Ctrl+V');
      return null;
    }
  }
  return null;
}

/** Image from a paste event (right-click → Copy Image, then Ctrl+V). */
export async function assetFromPaste(e) {
  const files = [...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/'));
  if (!files.length) return null;
  const named = files.map(f => new File([f], f.name && f.name !== 'image.png' ? f.name : 'pasted junk.png', { type: f.type }));
  return (await importFiles(named, 'junk'))[0] ?? null;
}

/** Listen for the Junk Jar extension and pull in anything new. */
export function initJunkBridge() {
  window.addEventListener('message', async (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const msg = e.data;
    if (!msg || msg.source !== 'junkjar') return;
    if (msg.type === 'present') {
      jarPresent = true;
    } else if (msg.type === 'items' && Array.isArray(msg.items)) {
      jarPresent = true;
      const byId = await importJunkItems(msg.items);
      post({ type: 'ack', ids: [...byId.keys()] });
    } else if (msg.type === 'item') {
      pending.get(msg.requestId)?.(msg.item);
      pending.delete(msg.requestId);
    }
  });
  post({ type: 'hello' });
}
