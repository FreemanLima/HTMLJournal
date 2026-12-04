import { openDB } from './db.js';
import { undo, redo } from './history.js';
import { status, isTyping } from './util.js';
import { mountHome } from './home.js';
import { mountEditor } from './editor.js';
import { mountMap } from './map.js';
import { initSparkles } from './sparkle.js';
import { loadSettings, reloadSettings, onSettingsChange } from './settings.js';
import { openCustomize } from './customize.js';
import { initJunkBridge } from './junk.js';
import { initSounds } from './sounds.js';
import { pendingGift, showUnwrap } from './gift.js';

const app = document.getElementById('app');
let view = null;

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'c' && parts[1]) return { name: 'editor', journalId: 'diary', postId: parts[1], spread: 1 };
  if (parts[0] === 'j' && parts[1]) {
    if (parts[2] === 'map') return { name: 'map', journalId: parts[1] };
    return { name: 'editor', journalId: parts[1], cover: parts[2] === 'cover', spread: Math.max(1, parseInt(parts[2], 10) || 1) };
  }
  return { name: 'shelf' };
}

export function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

async function route(force = false) {
  const r = parseRoute();
  // Same journal, different spread: let the editor flip pages without remounting.
  if (!force && view?.route?.name === 'editor' && r.name === 'editor' && view.route.journalId === r.journalId && view.route.cover === r.cover && view.route.postId === r.postId) {
    view.route = r;
    await view.showSpread?.(r.spread - 1);
    return;
  }
  view?.unmount?.();
  app.replaceChildren();
  const mount = { editor: () => mountEditor(app, r, { go }), map: () => mountMap(app, r, { go }), shelf: () => mountHome(app, { go }) };
  view = await mount[r.name]();
  if (view) view.route = r;
}

async function doHistory(fn, verb) {
  const entry = await fn();
  if (!entry) { status(`Nothing to ${verb.toLowerCase()}`); return; }
  status(`${verb}: ${entry.label}`);
  const isTheme = (c) => c.store === 'settings' && c.key === 'theme';
  if (entry.changes.some(isTheme)) {
    await reloadSettings();          // listeners below remount the view
    if (entry.changes.every(isTheme)) return;
  }
  await view?.afterHistory?.(entry);
}

document.addEventListener('keydown', (e) => {
  if (isTyping(e)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); doHistory(undo, 'Undo'); }
  else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
    e.preventDefault(); doHistory(redo, 'Redo');
  }
});

// Views can call these for their toolbar buttons.
window.addEventListener('journal:undo', () => doHistory(undo, 'Undo'));
window.addEventListener('journal:redo', () => doHistory(redo, 'Redo'));

window.addEventListener('hashchange', () => route());

// Her settings changed: redraw the current screen with the new words/fonts/defaults.
let remountQueued = false;
onSettingsChange(() => {
  if (remountQueued) return;
  remountQueued = true;
  queueMicrotask(async () => {
    remountQueued = false;
    if (view?.refreshSettings) await view.refreshSettings();   // editor keeps its place
    else await route(true);
  });
});

navigator.serviceWorker?.register('sw.js').catch((err) => console.warn('No update helper', err));

(async () => {
  try {
    await openDB();
  } catch (err) {
    app.textContent = 'Could not open the journal storage. Private windows and some privacy settings block it.';
    console.error(err);
    return;
  }
  await loadSettings();
  initSparkles(document.getElementById('sparkle-toggle'));
  initSounds(document.getElementById('sound-toggle'));
  document.getElementById('customize-open').addEventListener('click', openCustomize);
  initJunkBridge();
  await route();
  const gift = await pendingGift();
  if (gift) showUnwrap(gift, { go });
})();
