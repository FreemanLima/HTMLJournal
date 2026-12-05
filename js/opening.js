// The first time a journal is opened in this browser, it arrives closed: she sees
// the cover, and a click swings it open onto the first pages.

import { getCover, PAGE_W, SPREAD_H } from './journals.js';
import { coverFace } from './spreadview.js';
import { h } from './util.js';
import { play } from './sounds.js';

const KEY = 'htmljournal-covers-opened';
const opened = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { return null; } };

export async function showClosedCover(journal) {
  const seen = opened();
  if (!seen || seen.includes(journal.id)) return;      // storage blocked: don't nag every time
  const height = Math.round(Math.min(600, innerHeight * 0.72, (innerWidth - 40) * SPREAD_H / PAGE_W));
  const where = location.hash;
  const front = await coverFace(await getCover(journal), journal.cover, 'front', height);
  if (location.hash !== where) return;                  // she already went somewhere else
  const leaf = h('div', { class: 'opening-leaf' }, front);
  const book = h('button', { type: 'button', class: 'opening-book', 'aria-label': `Open ${journal.title}`,
    style: { width: `${height * PAGE_W / SPREAD_H}px`, height: `${height}px`, '--cover': journal.cover } },
    h('div', { class: 'opening-page' }), leaf);
  const dlg = h('dialog', { class: 'opening' }, book, h('p', { class: 'opening-hint' }, 'click to open ♡'));

  const leave = () => dlg.close();                      // she went somewhere else
  addEventListener('hashchange', leave);
  dlg.addEventListener('close', () => { removeEventListener('hashchange', leave); dlg.remove(); });
  book.addEventListener('click', () => {
    if (dlg.classList.contains('swinging')) return;
    try { localStorage.setItem(KEY, JSON.stringify([...opened(), journal.id])); } catch { /* shows again next time */ }
    dlg.classList.add('swinging');
    play('page');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => dlg.close(), still ? 0 : 1300);
  });
  document.body.append(dlg);
  dlg.showModal();
  book.focus();
}
