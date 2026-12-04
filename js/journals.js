// Journal & spread operations. Every change goes through history (undoable).
//
// journal: { id, title, cover, createdAt, spreadIds: [] }
// spread:  { id, journalId, papers: { left, right }, items: [], createdAt }
// item:    { id, type: 'image' | 'text', x, y, w, h, rot, ...type-specific }
//          x/y are the item's center in spread coordinates (SPREAD_W x SPREAD_H).

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { uid, clone } from './util.js';
import { settings } from './settings.js';

export const PAGE_W = 600;
export const PAGE_H = 820;
export const SPREAD_W = PAGE_W * 2;
export const SPREAD_H = PAGE_H;

export function newSpread(journalId) {
  return {
    id: uid(),
    journalId,
    papers: { left: settings().defaults.paper, right: settings().defaults.paper },
    items: [],
    createdAt: Date.now(),
  };
}

export async function listJournals() {
  const all = await getAll('journals');
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export const getJournal = (id) => get('journals', id);
export const getSpread = (id) => get('spreads', id);

export async function getSpreads(journal) {
  const spreads = await Promise.all(journal.spreadIds.map(id => get('spreads', id)));
  return spreads.filter(Boolean);
}

export async function createJournal(title, cover) {
  const journal = { id: uid(), title, cover, createdAt: Date.now(), spreadIds: [] };
  const spread = newSpread(journal.id);
  journal.spreadIds.push(spread.id);
  await commit(`New journal "${title}"`, [
    { store: 'journals', key: journal.id, before: null, after: journal },
    { store: 'spreads', key: spread.id, before: null, after: spread },
  ]);
  return journal;
}

export async function updateJournal(before, after, label = 'Edited journal') {
  await commit(label, [{ store: 'journals', key: after.id, before, after }]);
}

export async function deleteJournal(journal) {
  const spreads = await getSpreads(journal);
  await commit(`Deleted journal "${journal.title}"`, [
    { store: 'journals', key: journal.id, before: journal, after: null },
    ...spreads.map(s => ({ store: 'spreads', key: s.id, before: s, after: null })),
  ]);
}

/** Insert a new blank spread after `index`. Returns the new spread. */
export async function addSpread(journal, index) {
  const spread = newSpread(journal.id);
  const after = clone(journal);
  after.spreadIds.splice(index + 1, 0, spread.id);
  await commit('Added a spread', [
    { store: 'spreads', key: spread.id, before: null, after: spread },
    { store: 'journals', key: journal.id, before: journal, after },
  ], { journalId: journal.id, spreadId: spread.id });
  return { journal: after, spread };
}

export async function deleteSpread(journal, spread) {
  const after = clone(journal);
  after.spreadIds = after.spreadIds.filter(id => id !== spread.id);
  await commit('Deleted a spread', [
    { store: 'spreads', key: spread.id, before: spread, after: null },
    { store: 'journals', key: journal.id, before: journal, after },
  ], { journalId: journal.id, spreadId: spread.id });
  return after;
}

export async function saveSpread(before, after, label) {
  return commit(label, [{ store: 'spreads', key: after.id, before, after }],
    { journalId: after.journalId, spreadId: after.id });
}
