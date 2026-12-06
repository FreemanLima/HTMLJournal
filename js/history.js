// Undo/redo over database record changes.
// Every user action becomes one entry: a list of { store, key, before, after }.

import { get, applyChanges, requestPersistence } from './db.js';

const MAX_ENTRIES = 300;
const undoStack = [];
const redoStack = [];
const listeners = new Set();

export function onHistoryChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() { for (const fn of listeners) fn(); }

// Other tabs of the journal are told when something is saved, so they don't keep showing old pages.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('htmljournal') : null;
const announce = (changes) => tabs?.postMessage(changes.map(c => ({ store: c.store, key: c.key })));
export function onOtherTab(fn) { tabs?.addEventListener('message', (e) => fn(e.data)); }

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Save changes and record them for undo.
 * @param {string} label   shown in the status bar ("Moved photo")
 * @param {Array} changes  [{ store, key, before, after }]
 * @param {object} [focus] where to go when undoing, e.g. { journalId, spreadId }
 */
export async function commit(label, changes, focus = null) {
  const real = changes.filter(c => !same(c.before, c.after));
  if (!real.length) return false;
  requestPersistence();   // writing counts too, not only imported pictures
  await applyChanges(real, 'after');
  announce(real);
  undoStack.push({ label, changes: structuredClone(real), focus });
  if (undoStack.length > MAX_ENTRIES) undoStack.shift();
  redoStack.length = 0;
  emit();
  return true;
}

/** Is every record still the way this tab left it? */
async function untouched(changes, which) {
  for (const c of changes) {
    if (!same((await get(c.store, c.key)) ?? null, c[which] ?? null)) return false;
  }
  return true;
}

// A step whose records have changed since (in another tab) is dropped, not forced.
function dropped(entry) {
  emit();
  return { label: entry.label, changes: [], refused: true };
}

export async function undo() {
  const entry = undoStack.pop();
  if (!entry) return null;
  if (!await untouched(entry.changes, 'after')) return dropped(entry);
  await applyChanges(entry.changes, 'before');
  announce(entry.changes);
  redoStack.push(entry);
  emit();
  return entry;
}

export async function redo() {
  const entry = redoStack.pop();
  if (!entry) return null;
  if (!await untouched(entry.changes, 'before')) return dropped(entry);
  await applyChanges(entry.changes, 'after');
  announce(entry.changes);
  undoStack.push(entry);
  emit();
  return entry;
}

export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;
export const nextUndoLabel = () => undoStack.at(-1)?.label;
export const nextRedoLabel = () => redoStack.at(-1)?.label;
