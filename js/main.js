import { openDB } from './db.js';
import { undo, redo, onOtherTab } from './history.js';
import { status, isTyping } from './util.js';
import { mountHome } from './home.js';
import { mountEditor } from './editor.js';
import { mountMap } from './map.js';
import { mountPage } from './pages.js';
import { mountPageSearch } from './pagesearch.js';
import { mountVisit } from './visit.js';
import { mountDump } from './dump.js';
import { initSnow } from './snow.js';
import { initPets } from './pets.js';
import { initSparkles } from './sparkle.js';
import { loadSettings, reloadSettings, onSettingsChange, settings, switchLook } from './settings.js';
import { LOOKS } from './looks.js';
import { openCustomize } from './customize.js';
import { openHelp } from './help.js';
import { initJunkBridge } from './junk.js';
import { initSounds } from './sounds.js';

const app = document.getElementById('app');
let view = null;

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'c' && parts[1]) return { name: 'editor', journalId: 'diary', postId: parts[1], spread: 1 };
  if (parts[0] === 'j' && parts[1]) {
    if (parts[2] === 'map') return { name: 'map', journalId: parts[1] };
    return { name: 'editor', journalId: parts[1], cover: parts[2] === 'cover', spread: Math.max(1, parseInt(parts[2], 10) || 1) };
  }
  if (parts[0] === 'p' && parts[1]) return { name: 'page', pageId: parts[1], entryId: parts[2] };
  if (parts[0] === 'v' && parts[1]) return { name: 'visit', code: parts[1] };
  if (parts[0] === 'visit') return { name: 'visit' };
  if (parts[0] === 'dump') return { name: 'dump' };
  if (parts[0] === 'pages') return { name: 'pages' };
  return { name: 'shelf' };
}

// Screen changes and undo/redo run one at a time: two at once could draw a page twice.
let queue = Promise.resolve();
function inTurn(fn) {
  queue = queue.then(fn).catch((err) => {
    console.error(err);
    status('Something went wrong ♡ reload the page and try again', true);
  });
  return queue;
}

export function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

const route = (force = false) => inTurn(() => showRoute(force));

async function showRoute(force) {
  const r = parseRoute();
  // Same journal, different spread: let the editor flip pages without remounting.
  if (!force && view?.route?.name === 'editor' && r.name === 'editor' && view.route.journalId === r.journalId && view.route.cover === r.cover && view.route.postId === r.postId) {
    Object.assign(view, { route: r, hash: location.hash });
    await view.showSpread?.(r.spread - 1);
    return;
  }
  if (view?.canLeave && !await view.canLeave()) {      // words that couldn't be saved
    history.replaceState(null, '', view.hash);
    return;
  }
  view?.unmount?.();
  view = null;
  app.replaceChildren();
  const mount = { editor: () => mountEditor(app, r, { go }), map: () => mountMap(app, r, { go }), page: () => mountPage(app, r, { go }), pages: () => mountPageSearch(app, r, { go }), visit: () => mountVisit(app, r, { go }), dump: () => mountDump(app, r, { go }), shelf: () => mountHome(app, { go }) };
  view = await mount[r.name]();
  if (view) Object.assign(view, { route: r, hash: location.hash });
}

const doHistory = (fn, verb) => inTurn(() => stepHistory(fn, verb));

async function stepHistory(fn, verb) {
  const entry = await fn();
  if (!entry) { status(`Nothing to ${verb.toLowerCase()}`); return; }
  if (entry.refused) { status(`Can’t ${verb.toLowerCase()} “${entry.label}”: it has changed in another tab since ♡`, true); return; }
  status(`${verb}: ${entry.label}`);
  const isTheme = (c) => c.store === 'settings' && c.key === 'theme';
  if (entry.changes.some(isTheme)) {
    await reloadSettings();          // listeners below remount the view
    if (entry.changes.every(isTheme)) return;
  }
  await view?.afterHistory?.(entry);
}

document.addEventListener('keydown', (e) => {
  if (isTyping(e) || document.querySelector('dialog:modal') || ['visit', 'dump'].includes(view?.route?.name)) return;   // not behind an open box, nor while visiting or playing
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

// Something was saved in another tab: show it here too. While a box is open or she is
// writing on a journal page, that waits until she is done.
let missed = [], retry = 0;
function catchUp() {
  clearTimeout(retry);
  return inTurn(async () => {
    if (!missed.length) return;
    if (view?.route?.name === 'visit') { missed = []; return; }
    // the diary and blog pages can take changes in while she writes: they merge them
    const writing = document.activeElement?.isContentEditable && !view?.takesChangesWhileWriting;
    if (writing || document.querySelector('dialog[open]')) { retry = setTimeout(catchUp, 400); return; }
    const changes = missed;
    missed = [];
    if (changes.some(c => c.store === 'settings' && c.key === 'theme')) await reloadSettings();
    if (view?.afterHistory) await view.afterHistory({ changes });
    else await showRoute(true);
  });
}
onOtherTab((changes) => { missed.push(...changes); catchUp(); });

// A save the browser refused must never pass silently.
window.addEventListener('unhandledrejection', (e) => {
  const full = e.reason?.name === 'QuotaExceededError';
  status(full ? '⚠ Not saved: this browser is out of space. Save a backup, then remove some big pictures.'
    : '⚠ Something went wrong, the last change may not be saved', true);
});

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

// Once the helper is running, fetch every web font so they are all kept for offline days.
navigator.serviceWorker?.ready.then(async () => {
  if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  const sheet = document.querySelector('link[href*="fonts.googleapis.com/css"]');
  if (!sheet) return;
  await fetch(sheet.href);
  await Promise.all(['Caveat', 'Patrick Hand', 'Pixelify Sans', 'Special Elite'].map(f => document.fonts.load(`16px "${f}"`)));
}).catch(() => {});

(async () => {
  try {
    await openDB();
  } catch (err) {
    app.textContent = 'Could not open the journal storage. Private windows and some privacy settings block it.';
    console.error(err);
    return;
  }
  const picker = document.getElementById('look-pick');
  picker.append(...Object.entries(LOOKS).map(([key, look]) => new Option(look.label, key)));
  await loadSettings();
  picker.value = settings().look;
  picker.addEventListener('change', () => { picker.blur(); inTurn(() => switchLook(picker.value)); });
  initSparkles(document.getElementById('sparkle-toggle'));
  initSounds(document.getElementById('sound-toggle'));
  initSnow(document.getElementById('snow-toggle'));
  document.getElementById('customize-open').addEventListener('click', openCustomize);
  document.getElementById('help-open').addEventListener('click', openHelp);
  initJunkBridge();
  await route();
  await initPets({ button: document.getElementById('pets-open'), checkbox: document.getElementById('pets-toggle') });
})();
