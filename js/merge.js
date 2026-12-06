// Putting two tabs' work together: what this tab changed (base → mine) is laid over
// what is saved now (theirs), so neither one wipes out the other.

import { uid, clone } from './util.js';

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** One record, field by field: a field she changed here wins, the rest stay as saved. */
export function mergeFields(base, mine, theirs) {
  const out = clone(theirs);
  for (const key of new Set([...Object.keys(base), ...Object.keys(mine)])) {
    if (same(base[key], mine[key])) continue;
    if (mine[key] === undefined) delete out[key];
    else out[key] = clone(mine[key]);
  }
  return out;
}

/** Pieces on a page (or in an envelope), matched by id. */
function mergeItems(base, mine, theirs) {
  const was = new Map(base.map(i => [i.id, i]));
  const now = new Map(mine.map(i => [i.id, i]));
  const out = [];
  for (const item of theirs) {
    const old = was.get(item.id), ours = now.get(item.id);
    if (old && !ours) continue;                              // she took it off here
    if (!old || !ours || same(old, ours)) { out.push(item); continue; }
    const both = mergeFields(old, ours, item);
    if (ours.contents && item.contents) both.contents = mergeItems(old.contents ?? [], ours.contents, item.contents);
    out.push(both);
    // the same words rewritten in both places: keep the other writing beside hers
    if (typeof old.text === 'string' && item.text !== old.text && ours.text !== old.text && item.text !== ours.text) {
      out.push({ ...clone(item), id: uid(), x: item.x + 30, y: item.y + 30 });
    }
  }
  // new here, or changed here after being taken off elsewhere
  for (const item of mine) {
    if (!out.some(i => i.id === item.id) && !same(item, was.get(item.id))) out.push(item);
  }
  // if she restacked the pieces here, keep her order
  const kept = (list) => list.map(i => i.id).filter(id => was.has(id) && now.has(id));
  if (!same(kept(base), kept(mine))) {
    const byId = new Map(out.map(i => [i.id, i]));
    const order = mine.map(i => i.id).filter(id => byId.has(id));
    let n = 0;
    return out.map(i => (now.has(i.id) ? byId.get(order[n++]) : i));
  }
  return out;
}

export function mergeSpread(base, mine, theirs) {
  if (same(base, theirs)) return clone(mine);
  return {
    ...mergeFields(base, mine, theirs),
    papers: mergeFields(base.papers, mine.papers, theirs.papers),
    items: clone(mergeItems(base.items, mine.items, theirs.items)),
  };
}

/** Writing changed in two places: both versions, with a line between them. */
export const bothWritings = (theirs, mine) => `${theirs}<hr>${mine}`;
