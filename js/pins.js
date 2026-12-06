// Pins: a page or a diary entry can be pinned, and then waits at the top of "my pages".
// A pinned record is just an ordinary one with { pinned: true, pinAt }.

import { get } from './db.js';
import { commit } from './history.js';

/** Pin or unpin the stored record with this id. Returns it as now saved, or null if it is gone. */
export async function togglePin(id) {
  const before = await get('settings', id);
  if (!before) return null;
  let after;
  if (before.pinned) { after = { ...before }; delete after.pinned; delete after.pinAt; }
  else after = { ...before, pinned: true, pinAt: Date.now() };
  const name = before.title || 'untitled ♡';
  await commit(after.pinned ? `Pinned “${name}”` : `Unpinned “${name}”`, [{ store: 'settings', key: id, before, after }]);
  return after;
}
