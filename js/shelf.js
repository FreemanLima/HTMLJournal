// Home screen: a shelf of journals.

import { listJournals, createJournal, deleteJournal, updateJournal, getCover } from './journals.js';
import { coverFace } from './spreadview.js';
import { openGuestbook } from './guestbook.js';
import { shareDialog } from './share.js';
import { openTrash } from './trash.js';
import { wrapDialog, pendingGift, showUnwrap, giftUsed, giftRemoved, restoreGift } from './gift.js';
import { downloadBackup, readBackup, applyBackup, lastBackupText, backupNudge, snoozeNudge, autoBackupOn, setAutoBackup, autoBackupDue } from './backup.js';
import { COVER_COLORS } from './papers.js';
import { h, status, clone } from './util.js';
import { settings } from './settings.js';

const BOOK_H = 205;

export async function mountShelf(root, { go }) {
  const shelf = h('div', { class: 'shelf' });
  const t = settings().text;

  const lastBackup = h('span', { class: 'hint' }, lastBackupText());
  const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => restore() });
  const backupBar = h('div', { class: 'backup-bar' },
    h('button', { class: 'btn small', title: 'Save every journal, picture and setting into one file', onclick: () => save() }, '⇩ save backup'),
    h('button', { class: 'btn small', title: 'Bring journals back from a backup file', onclick: () => picker.click() }, '⇧ restore backup'),
    lastBackup, picker,
    h('label', { class: 'tiny', title: 'A backup file lands in your downloads once a week, when you visit' },
      h('input', { type: 'checkbox', checked: autoBackupOn(), onchange: (e) => { setAutoBackup(e.target.checked); if (autoBackupDue()) save(); } }), ' weekly by itself'),
    h('button', { class: 'btn small', onclick: () => openTrash({ onClose: () => go('#/') }) }, '🗑 trash'),
    h('button', { class: 'btn small guest-open', onclick: () => openGuestbook() }, '✎ guestbook'));

  const reminder = backupNudge();
  const nudge = reminder && h('div', { class: 'backup-nudge', role: 'status' }, h('span', {}, reminder),
    h('button', { class: 'btn small primary', onclick: () => save() }, '⇩ save one now'),
    h('button', { class: 'btn small', onclick: () => { snoozeNudge(); nudge.remove(); } }, 'later'));

  async function save() {
    status('Packing up your journals…');
    try {
      await downloadBackup();
      lastBackup.textContent = lastBackupText();
      if (nudge) nudge.remove();
      status('Backup saved to your downloads ✿');
    } catch (err) {
      console.error(err);
      status('Could not make the backup');
    }
  }

  // after the page settles; never on top of an open box
  if (autoBackupDue()) setTimeout(() => { if (autoBackupDue() && !document.querySelector('dialog[open]')) save(); }, 2500);

  async function restore() {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    try {
      status('Opening the backup…');
      const backup = await readBackup(file);
      const names = backup.stores.journals.map(j => `"${j.title}"`).join(', ') || 'no journals';
      const when = new Date(backup.savedAt).toLocaleString();
      if (!confirm(`Restore the backup from ${when}?\n\nIt holds ${names}. Those journals, your home page, diary and look go back to how they were then. Anything made since stays: a diary entry written after this backup will still be there.\n\nThis can't be undone.`)) { status('Nothing restored'); return; }
      await applyBackup(backup);
      location.reload();   // fresh start: fonts, pictures, settings and undo history
    } catch (err) {
      console.error(err);
      alert(err.message || 'Could not restore that file.');
      status('Nothing restored');
    }
  }

  const win = h('section', { class: 'window shelf-window' },
    h('div', { class: 'titlebar' },
      h('span', {}, t.shelfTitle),
      h('span', { class: 'titlebar-buttons' }, h('i', {}, '_'), h('i', {}, '□'), h('i', {}, '×')),
    ),
    h('div', { class: 'window-body' },
      t.marquee && h('div', { class: 'marquee' }, h('span', {}, t.marquee)),
      shelf,
      nudge,
      t.tip && h('p', { class: 'hint' }, t.tip),
      backupBar,
    ),
  );
  root.append(win);

  let drawn = 0;
  async function render() {
    const turn = ++drawn;
    const used = await giftUsed();
    // a big present takes a moment to arrive; no book shows before we know which one is wrapped
    const waiting = setTimeout(() => { if (!shelf.childElementCount) shelf.append(h('p', { class: 'hint shelf-wait' }, 'dusting the shelf…')); }, 300);
    const gift = await pendingGift();
    const journals = (await listJournals()).filter(j => j.id !== gift?.journalId);
    // one damaged journal must not take the whole shelf with it
    const drawnBooks = await Promise.all(journals.map(j => bookEl(j, used).catch((err) => { console.error('Could not draw a journal', j.id, err); return null; })));
    const books = drawnBooks.filter(Boolean);
    if (books.length < drawnBooks.length) status('⚠ A damaged journal could not be shown ♡', true);
    const removed = await giftRemoved();
    clearTimeout(waiting);
    if (turn !== drawn) return;
    shelf.replaceChildren(
      ...(gift ? [presentEl(gift)] : []),
      ...books,
      h('button', { class: 'book book-new', title: 'Start a new journal', onclick: () => journalDialog() },
        h('span', {}, '+'), h('small', {}, 'new journal')),
      ...(removed ? [h('button', { class: 'gift-remove shelf-wait', onclick: () => { restoreGift(); render(); } }, 'bring back the removed present')] : []),
    );
  }

  /** A journal still in its wrapping paper, standing on the shelf like a book. */
  function presentEl(gift) {
    const open = () => showUnwrap(gift, { go, onRemove: render });
    const face = (side, ...extra) => h('div', { class: `face wrap-paper ${side}` }, ...extra);
    return h('div', { class: 'book-slot present-slot', tabindex: 0, role: 'button', 'aria-label': 'Unwrap your present', title: 'a present for you ♡',
      onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } },
      h('div', { class: 'book-scene' }, h('div', { class: 'book3d gift3d', style: { '--h': `${BOOK_H}px` } },
        face('f-front', h('span', { class: 'gift-tag' }, 'for you ♡')), face('f-back'), face('f-spine'), face('f-pages'), face('f-top'),
        h('span', { class: 'gift-bow', 'aria-hidden': 'true' }, '🎀'))),
      h('span', { class: 'book-count' }, 'a present ♡'));
  }

  async function bookEl(j, used) {
    const cover = await getCover(j);
    const [front, spine, back] = await Promise.all(['front', 'spine', 'back'].map(p => coverFace(cover, j.cover, p, BOOK_H)));
    const box = h('div', { class: 'book3d', style: { '--cover': j.cover, '--h': `${BOOK_H}px` } },
      h('div', { class: 'face f-front' }, front), h('div', { class: 'face f-back' }, back),
      h('div', { class: 'face f-spine' }, spine), h('div', { class: 'face f-pages' }),
      h('div', { class: 'face f-top' }));
    const act = (label, title, fn) => h('button', { class: 'mini', title, 'aria-label': title,
      onclick: (e) => { e.stopPropagation(); fn(); }, onkeydown: (e) => e.stopPropagation() }, label);
    const slot = h('div', { class: 'book-slot', tabindex: 0, role: 'button', 'aria-label': `Open ${j.title}`, title: j.title,
      onclick: () => go(`#/j/${j.id}`),
      onkeydown: (e) => { if (e.key === 'Enter') go(`#/j/${j.id}`); } },
      h('div', { class: 'book-scene' }, box),
      h('span', { class: 'book-count' }, `${j.spreadIds.length} spread${j.spreadIds.length === 1 ? '' : 's'}`),
      h('span', { class: 'book-actions' },
        act('♡', 'Decorate cover, spine and back', () => go(`#/j/${j.id}/cover`)),
        act('❖', 'Map of every page', () => go(`#/j/${j.id}/map`)),
        act('↻', 'Turn the book around', () => slot.classList.toggle('flipped')),
        act('✎', 'Rename / recolor', () => journalDialog(j)),
        act('💌', 'Share with a friend, or save as PDF', () => shareDialog(j)),
        !used && act('🎁', 'Wrap as a present', () => wrapDialog(j)),
        act('×', 'Delete journal', async () => {
          if (!confirm(`Delete "${j.title}"? (It waits in the trash.)`)) return;
          await deleteJournal(j);
          status(`Deleted "${j.title}" (Ctrl+Z to undo)`);
          render();
        })));
    return slot;
  }

  function journalDialog(existing = null) {
    let cover = existing?.cover ?? COVER_COLORS[(Math.random() * COVER_COLORS.length) | 0];
    const input = h('input', { type: 'text', maxlength: 40, value: existing?.title ?? '', placeholder: 'my winter journal' });
    const swatches = h('div', { class: 'swatches' }, COVER_COLORS.map(c =>
      h('button', { type: 'button', class: `swatch${c === cover ? ' on' : ''}`, style: { background: c }, title: c,
        onclick: (e) => {
          cover = c;
          swatches.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s === e.currentTarget));
        } })));
    const dlg = h('dialog', { class: 'window dialog' },
      h('div', { class: 'titlebar' }, h('span', {}, existing ? 'edit journal' : 'new journal')),
      h('form', { method: 'dialog', class: 'window-body' },
        h('label', {}, 'Title', input),
        h('div', {}, 'Cover color'), swatches,
        h('div', { class: 'dialog-buttons' },
          h('button', { type: 'button', class: 'btn', onclick: () => dlg.close('cancel') }, 'Cancel'),
          h('button', { value: 'ok', class: 'btn primary' }, existing ? 'Save' : 'Create ✿')),
      ),
    );
    dlg.addEventListener('close', async () => {
      dlg.remove();
      if (dlg.returnValue !== 'ok') return;
      const title = input.value.trim() || 'untitled journal';
      if (existing) {
        await updateJournal(existing, { ...clone(existing), title, cover }, `Edited "${title}"`);
      } else {
        const j = await createJournal(title, cover);
        status(`Made "${title}" ✿`);
        go(`#/j/${j.id}`);
        return;
      }
      render();
    });
    document.body.append(dlg);
    dlg.showModal();
    input.focus();
  }

  render().catch((err) => { console.error(err); status('Could not fill the shelf ♡ reload the page', true); });
  return { afterHistory: render, unmount() {} };
}
