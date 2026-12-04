// Pockets and flaps.
//
// pocket item: { type: 'pocket', color, w, h, contents: [item, ...] } an envelope
//              that keeps other pieces inside until it's opened.
// card item:   { type: 'card', color, label, w, h } a plain piece of paper.
// Any piece but a pocket can also be a flap (item.flap = the hinge edge): a tap
// swings it open to show whatever is glued underneath.

import { uid, h } from './util.js';

export const PAPER_PINK = '#ffb9d5';
export const HINGES = {
  left: 'opens like a door ←',
  right: 'opens like a door →',
  top: 'lifts up ↑',
  bottom: 'folds down ↓',
};

export const newPocket = (x, y, rot = 0) => ({ id: uid(), type: 'pocket', x, y, w: 300, h: 200, rot, color: PAPER_PINK, contents: [] });
export const newCard = (x, y, rot = 0) => ({ id: uid(), type: 'card', x, y, w: 220, h: 240, rot, color: '#fff3c9', label: 'lift me ♡', flap: 'left' });

const NS = 'http://www.w3.org/2000/svg';

/** The envelope drawing; paper slips peek out when something is inside. */
export function pocketSVG(item) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 300 200');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'envelope');
  const slips = Math.min(3, item.contents.length);
  const slip = (i) => `<rect x='${44 + i * 22}' y='${4 + i * 9}' width='${190 - i * 16}' height='80' rx='3' transform='rotate(${[-4, 3, -1][i]} 150 50)' fill='${['#fffdf6', '#ffeef6', '#f1eaff'][i]}' stroke='#d9b8c6'/>`;
  svg.innerHTML = `
    <rect class='paper' y='30' width='300' height='170' rx='8'/>
    <rect y='30' width='300' height='170' rx='8' fill='#000' opacity='.16'/>
    ${Array.from({ length: slips }, (_, i) => slip(i)).join('')}
    <path class='paper' d='M0 52 L150 140 L300 52 V192 Q300 200 292 200 H8 Q0 200 0 192Z'/>
    <path d='M0 196 L128 126 M300 196 L172 126 M0 52 L150 140 L300 52' fill='none' stroke='#7a2b52' stroke-opacity='.25' stroke-width='2'/>
    <text x='150' y='158' font-size='36' text-anchor='middle' fill='#e0357f'>♥</text>`;
  return svg;
}

/** Is the piece's middle over this envelope? */
export function isOver(pocket, item) {
  const a = -pocket.rot * Math.PI / 180, dx = item.x - pocket.x, dy = item.y - pocket.y;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < pocket.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < pocket.h / 2;
}

/** Slide everything out of an envelope. onTake(index) puts a piece back on the page. */
export async function openPocket(pocket, { itemElement, onTake }) {
  const tray = h('div', { class: 'tray' });
  const dlg = h('dialog', { class: 'window dialog pocket-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '✉ inside the envelope')),
    h('div', { class: 'window-body' }, tray,
      h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'close ♡'))));
  const pieces = await Promise.all(pocket.contents.map(async (item) => {
    const el = await itemElement({ ...item, flap: undefined });
    el.style.transform = 'none';
    el.style.zoom = Math.min(1.2, 260 / Math.max(item.w, item.h ?? 0));
    return el;
  }));
  tray.append(...(pieces.length
    ? pieces.map((el, i) => h('figure', { style: { '--i': i, '--tilt': `${((i * 53) % 7) - 3}deg` } }, el,
      h('button', { type: 'button', class: 'btn small', onclick: () => { dlg.close(); onTake(i); } }, 'take out')))
    : [h('p', { class: 'hint' }, 'empty! put a piece on top of the envelope, select it and press ✉ tuck in')]));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
