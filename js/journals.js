// Journal & spread operations. Every change goes through history (undoable).
//
// journal: { id, title, cover, createdAt, spreadIds: [] }
// spread:  { id, journalId, papers: { left, right }, items: [], createdAt }
// item:    { id, type: 'image' | 'text', x, y, w, h, rot, ...type-specific }
//          x/y are the item's center in spread coordinates (SPREAD_W x SPREAD_H).

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { trashChange } from './trash.js';
import { uid, clone } from './util.js';
import { settings } from './settings.js';

export const PAGE_W = 600;
export const PAGE_H = 820;
export const SPREAD_W = PAGE_W * 2;
export const SPREAD_H = PAGE_H;

// The cover is one wrap-around sheet: back | spine | front. It lives in the
// 'spreads' store under a fixed id and is only written once she edits it.
export const SPINE_W = 110;
export const COVER_W = PAGE_W * 2 + SPINE_W;
export const coverId = (journalId) => `cover-${journalId}`;
export const sheetWidth = (spread) => (spread.kind === 'cover' ? COVER_W : SPREAD_W);

export const inkOn = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 165 ? '#5a2140' : '#ffffff';
};

function defaultCover(journal) {
  const text = (id, extra) => ({ id, type: 'text', bind: 'title', align: 'center', text: journal.title, font: settings().fonts.journal, color: inkOn(journal.cover), rot: 0, ...extra });
  return {
    id: coverId(journal.id), journalId: journal.id, kind: 'cover',
    papers: { left: 'cover', spine: 'cover', right: 'cover' },
    items: [
      text('title', { x: PAGE_W + SPINE_W + PAGE_W / 2, y: 280, w: 460, size: 88 }),
      text('spine-title', { x: PAGE_W + SPINE_W / 2, y: PAGE_H / 2, w: 640, size: 52, rot: 90 }),
    ],
    createdAt: journal.createdAt,
  };
}

/** Her cover (or the plain default). Untouched title labels follow the journal's name. */
export async function getCover(journal) {
  const cover = clone((await get('spreads', coverId(journal.id))) ?? defaultCover(journal));
  for (const it of cover.items) if (it.bind === 'title') it.text = journal.title;
  return cover;
}

export function newSpread(journalId) {
  return {
    id: uid(),
    journalId,
    papers: { left: settings().defaults.paper, right: settings().defaults.paper },
    items: [],
    createdAt: Date.now(),
  };
}

// A diary entry can carry one collage page: an ordinary spread under a fixed id,
// written only once she puts something on it.
export const collageId = (postId) => `collage-${postId}`;
export async function getCollage(postId) {
  return (await get('spreads', collageId(postId))) ?? { ...newSpread('diary'), id: collageId(postId), createdAt: 0 };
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
  const cover = await get('spreads', coverId(journal.id));
  if (cover) spreads.push(cover);
  await commit(`Deleted journal "${journal.title}"`, [
    { store: 'journals', key: journal.id, before: journal, after: null },
    ...spreads.map(s => ({ store: 'spreads', key: s.id, before: s, after: null })),
    trashChange('journal', journal.title, [{ store: 'journals', record: journal }, ...spreads.map(record => ({ store: 'spreads', record }))]),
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
    ...(spread.items.length ? [trashChange('spread', `a page from ${journal.title}`, [{ store: 'spreads', record: spread }],
      { journalId: journal.id, index: journal.spreadIds.indexOf(spread.id) })] : []),
  ], { journalId: journal.id, spreadId: spread.id });
  return after;
}

export async function saveSpread(before, after, label) {
  return commit(label, [{ store: 'spreads', key: after.id, before, after }],
    { journalId: after.journalId, spreadId: after.id });
}
