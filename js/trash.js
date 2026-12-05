// The trash bin. Deleted journals, spreads and diary entries wait here until she
// brings them back or empties it, even after a reload (Ctrl+Z forgets, this doesn't).
// A bag is a record in the 'settings' store:
//   { id: 'trash-…', kind: 'trash', what: 'journal'|'spread'|'post'|'page', title, at,
//     records: [{ store, record }], journalId?, index? }

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { h, uid, status, clone } from './util.js';
import { play } from './sounds.js';

const ICONS = { journal: '❀ journal', spread: '✂ spread', post: '✎ diary entry', page: '✧ page' };

/** The change that puts something in the trash; commit it together with the deletion. */
export function trashChange(what, title, records, extra = {}) {
  const id = `trash-${uid()}`;
  return { store: 'settings', key: id, before: null, after: { id, kind: 'trash', what, title, at: Date.now(), records, ...extra } };
}

export const listTrash = async () => (await getAll('settings')).filter(r => r.kind === 'trash').sort((a, b) => b.at - a.at);

export async function restoreTrash(bag) {
  const changes = [{ store: 'settings', key: bag.id, before: bag, after: null }];
  for (const { store, record } of bag.records) {
    changes.push({ store, key: record.id, before: (await get(store, record.id)) ?? null, after: record });
  }
  if (bag.what === 'spread') {          // slide it back where it was
    const journal = await get('journals', bag.journalId);
    if (!journal) throw new Error('Bring its journal back first ♡');
    const after = clone(journal);
    const id = bag.records[0].record.id;
    if (!after.spreadIds.includes(id)) after.spreadIds.splice(Math.min(bag.index, after.spreadIds.length), 0, id);
    changes.push({ store: 'journals', key: journal.id, before: journal, after });
  }
  await commit(`Brought back "${bag.title}"`, changes);
}

const emptyTrash = async (bags) => commit(bags.length === 1 ? 'Threw one thing away for good' : 'Emptied the trash',
  bags.map(b => ({ store: 'settings', key: b.id, before: b, after: null })));

export async function openTrash({ onClose } = {}) {
  if (document.querySelector('.trash-dialog')) return;
  const list = h('div', { class: 'trash-list' });
  const empty = h('button', { type: 'button', class: 'btn', onclick: async () => {
    if (!confirm('Empty the trash? Everything in it is thrown away.')) return;
    await emptyTrash(await listTrash());
    play('crumple');
    render();
  } }, 'empty the trash');
  const dlg = h('dialog', { class: 'window dialog trash-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '🗑 trash')),
    h('div', { class: 'window-body' }, list,
      h('div', { class: 'dialog-buttons' }, empty, h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'close'))));

  async function render() {
    const bags = await listTrash();
    empty.disabled = !bags.length;
    list.replaceChildren(...(bags.length ? bags.map(bag => h('div', { class: 'trash-row' },
      h('span', {}, h('strong', {}, bag.title), h('small', {}, ` ${ICONS[bag.what]} · ${new Date(bag.at).toLocaleDateString()}`)),
      h('button', { type: 'button', class: 'btn small primary', onclick: async () => {
        try { await restoreTrash(bag); play('pop'); status(`Brought back "${bag.title}" ♡`); }
        catch (err) { status(err.message, true); alert(err.message); }
        render();
      } }, '↺ bring back'),
      h('button', { type: 'button', class: 'mini', title: 'Throw away for good', 'aria-label': `Throw away ${bag.title} for good`, onclick: async () => {
        if (!confirm(`Throw "${bag.title}" away for good?`)) return;
        await emptyTrash([bag]);
        render();
      } }, '×')))
      : [h('p', { class: 'hint' }, 'the trash is empty ♡')]));
  }

  dlg.addEventListener('close', () => { dlg.remove(); onClose?.(); });
  await render();
  document.body.append(dlg);
  dlg.showModal();
}
