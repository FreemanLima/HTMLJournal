// Home screen: a shelf of journals.

import { listJournals, createJournal, deleteJournal, updateJournal } from './journals.js';
import { COVER_COLORS } from './papers.js';
import { h, status, clone } from './util.js';

export async function mountShelf(root, { go }) {
  const shelf = h('div', { class: 'shelf' });

  const win = h('section', { class: 'window shelf-window' },
    h('div', { class: 'titlebar' },
      h('span', {}, '✿ my journal shelf ✿'),
      h('span', { class: 'titlebar-buttons' }, h('i', {}, '_'), h('i', {}, '□'), h('i', {}, '×')),
    ),
    h('div', { class: 'window-body' },
      h('div', { class: 'marquee' }, h('span', {}, '~*~ welcome to my little corner of the web ~*~ pick a journal or start a new one ~*~')),
      shelf,
      h('p', { class: 'hint' }, 'tip: Ctrl+Z undoes anything, even deleting a journal ♡'),
    ),
  );
  root.append(h('main', { class: 'shelf-view' }, win));

  async function render() {
    const journals = await listJournals();
    shelf.replaceChildren(
      ...journals.map(bookEl),
      h('button', { class: 'book book-new', title: 'Start a new journal', onclick: () => journalDialog() },
        h('span', {}, '+'), h('small', {}, 'new journal')),
    );
  }

  function bookEl(j) {
    return h('div', { class: 'book', style: { '--cover': j.cover }, tabindex: 0, role: 'button',
      'aria-label': `Open ${j.title}`,
      onclick: () => go(`#/j/${j.id}`),
      onkeydown: (e) => { if (e.key === 'Enter') go(`#/j/${j.id}`); } },
      h('span', { class: 'book-label' }, j.title),
      h('span', { class: 'book-count' }, `${j.spreadIds.length} spread${j.spreadIds.length === 1 ? '' : 's'}`),
      h('span', { class: 'book-actions' },
        h('button', { class: 'mini', title: 'Rename / recolor', onclick: (e) => { e.stopPropagation(); journalDialog(j); } }, '✎'),
        h('button', { class: 'mini', title: 'Delete journal', onclick: async (e) => {
          e.stopPropagation();
          if (!confirm(`Delete "${j.title}"? (You can undo with Ctrl+Z.)`)) return;
          await deleteJournal(j);
          status(`Deleted "${j.title}" (Ctrl+Z to undo)`);
          render();
        } }, '×'),
      ),
    );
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

  await render();
  return { afterHistory: render, unmount() {} };
}
