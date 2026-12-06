// The library ("scrap box"): imported photos and textures stored as blobs.

import { getAll, put, get, requestPersistence } from './db.js';
import { commit } from './history.js';
import { uid, status } from './util.js';

const MAX_SIDE = 2000;          // downscale big photos to save space
const urlCache = new Map();     // assetId -> object URL

async function downscale(file, maxSide = MAX_SIDE) {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  // Keep small images and GIFs untouched (GIFs would lose animation).
  if (scale === 1 || file.type === 'image/gif') {
    bitmap.close?.();
    return { blob: file, w: width, h: height };
  }
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  // PNG keeps transparency (stickers!), JPEG is smaller for photos.
  const type = file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise(r => canvas.toBlob(r, type, 0.9));
  return { blob, w, h };
}

/**
 * Import image files. kind: 'photo' | 'texture' (scrap box) or 'ui' (her theme images,
 * hidden from the scrap box). maxSide caps the longest side in pixels.
 */
export async function importFiles(files, kind = 'photo', maxSide = MAX_SIDE) {
  requestPersistence();
  const out = [];
  out.skipped = [];             // names of the files that were not pictures after all
  for (const file of files) {
    if (!file.type.startsWith('image/')) { out.skipped.push(file.name); continue; }
    try {
      const { blob, w, h } = await downscale(file, maxSide);
      const asset = { id: uid(), kind, name: file.name, blob, w, h, createdAt: Date.now() };
      await put('assets', asset);
      out.push(asset);
    } catch (err) {
      if (err?.name === 'QuotaExceededError') throw err;      // the status bar says the browser is full
      console.warn('Could not import', file.name, err);
      out.skipped.push(file.name);
    }
  }
  if (out.skipped.length) status(skippedNote(out.skipped), true);
  return out;
}

/** "Couldn't add 2 files: a.txt, b.jpg": for callers whose own message would hide it. */
export function skippedNote(names) {
  const some = names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');
  return `Couldn’t add ${names.length === 1 ? 'a file' : `${names.length} files`} (not a readable picture): ${some}`;
}

export async function listAssets(kind) {
  const all = await getAll('assets');
  return all.filter(a => !a.removed && (!kind || a.kind === kind)).sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Take a picture out of the scrap box. If a page still uses it, the page keeps it
 * and it is only hidden from the box.
 */
export async function removeAsset(asset) {
  const used = JSON.stringify(await Promise.all(['spreads', 'settings', 'journals'].map(getAll))).includes(asset.id);
  await commit('Removed from the scrap box', [{ store: 'assets', key: asset.id, before: asset, after: used ? { ...asset, removed: true } : null }]);
}

// Built-in stickers and tapes she doesn't want: { id: 'hidden-presets', sticker: [], tape: [] }
export const hiddenPresets = async () => ({ sticker: [], tape: [], ...(await get('settings', 'hidden-presets')) });

export async function setPresetHidden(kind, keys, label) {
  const before = (await get('settings', 'hidden-presets')) ?? null;
  await commit(label, [{ store: 'settings', key: 'hidden-presets', before, after: { ...(await hiddenPresets()), id: 'hidden-presets', [kind]: keys } }]);
}

export async function getAsset(id) {
  return get('assets', id);
}

export async function setAssetKind(asset, kind) {
  await put('assets', { ...asset, kind });
}

/** Object URL for an asset (cached). Accepts the asset or its id. */
export async function assetURL(assetOrId) {
  const id = typeof assetOrId === 'string' ? assetOrId : assetOrId.id;
  if (urlCache.has(id)) return urlCache.get(id);
  const asset = typeof assetOrId === 'string' ? await get('assets', id) : assetOrId;
  if (!asset) return '';
  const url = URL.createObjectURL(asset.blob);
  urlCache.set(id, url);
  return url;
}

/** Show a picture that isn't saved here (a visited site). Returns a function that forgets it. */
export function lendAsset(record) {
  if (urlCache.has(record.id)) return null;
  const url = URL.createObjectURL(record.blob);
  urlCache.set(record.id, url);
  return () => { urlCache.delete(record.id); URL.revokeObjectURL(url); };
}

/** Save an already-prepared image blob (e.g. a cut-out) as a new asset. */
export async function saveBlobAsset(blob, { kind = 'photo', name = 'cut-out', w, h, source = null, junkId, presetKey } = {}) {
  requestPersistence();
  const asset = { id: uid(), kind, name, blob, w, h, source, createdAt: Date.now() };
  if (junkId) asset.junkId = junkId;
  if (presetKey) asset.presetKey = presetKey;
  await put('assets', asset);
  return asset;
}
