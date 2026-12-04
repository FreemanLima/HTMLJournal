// The guestbook: the old-web classic. Kept with her settings, so it's in backups
// and travels inside a wrapped present.

import { get } from './db.js';
import { commit } from './history.js';
import { h, uid, status } from './util.js';
import { play } from './sounds.js';

const STAMPS = ['♡', '✿', '★', '☾', '❄', '🎀', '🍓', '🐻'];

const load = async () => (await get('settings', 'guestbook')) ?? null;

async function change(label, fn) {
  const before = await load();
  const after = { id: 'guestbook', entries: fn(before?.entries ?? []) };
  await commit(label, [{ store: 'settings', key: 'guestbook', before, after }]);
}

export async function openGuestbook() {
  if (document.querySelector('.guestbook')) return;
  const list = h('div', { class: 'guest-list' });
  const name = h('input', { type: 'text', maxlength: 30, placeholder: 'your name', 'aria-label': 'Your name' });
  const message = h('textarea', { rows: 3, maxlength: 500, placeholder: 'leave a little note…', 'aria-label': 'Your note' });
  let stamp = STAMPS[0];
  const stamps = h('div', { class: 'guest-stamps' }, STAMPS.map((s) => h('button', {
    type: 'button', class: `mini${s === stamp ? ' on' : ''}`, 'aria-label': `Stamp ${s}`,
    onclick: (e) => {
      stamp = s;
      for (const b of stamps.children) b.classList.toggle('on', b === e.currentTarget);
    } }, s)));
  const form = h('form', { class: 'guest-form' }, name, message, stamps, h('button', { class: 'btn primary' }, 'sign ✎'));
  const dlg = h('dialog', { class: 'window dialog guestbook' },
    h('div', { class: 'titlebar' }, h('span', {}, '✿ guestbook ✿')),
    h('div', { class: 'window-body' }, list, form,
      h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'))));

  async function render() {
    const entries = (await load())?.entries ?? [];
    list.replaceChildren(...(entries.length ? [...entries].reverse().map((en) => h('article', { class: 'guest-entry' },
      h('span', { class: 'guest-stamp', 'aria-hidden': 'true' }, en.stamp),
      h('div', {},
        h('strong', {}, en.name), h('small', {}, new Date(en.at).toLocaleDateString()),
        h('p', {}, en.message)),
      h('button', { type: 'button', class: 'mini', title: 'Remove', 'aria-label': 'Remove entry', onclick: async () => {
        if (!confirm(`Remove ${en.name}'s note?`)) return;
        await change('Removed a guestbook note', (list) => list.filter(x => x.id !== en.id));
        render();
      } }, '×')))
      : [h('p', { class: 'hint' }, 'nobody has signed yet ♡ be the first')]));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = message.value.trim();
    if (!text) { message.focus(); return; }
    const entry = { id: uid(), name: name.value.trim() || 'a friend', message: text, stamp, at: Date.now() };
    await change('Signed the guestbook', (entries) => [...entries, entry]);
    message.value = '';
    play('pop');
    status('Signed the guestbook ✿');
    render();
  });

  dlg.addEventListener('close', () => dlg.remove());
  await render();
  document.body.append(dlg);
  dlg.showModal();
  name.focus();
}
