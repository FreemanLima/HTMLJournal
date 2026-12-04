// The page-turn: a leaf swings over the spine while the new spread appears.

import { SPREAD_W, PAGE_W } from './journals.js';
import { overhang } from './spreadview.js';
import { h } from './util.js';

const DURATION = 620;
let finish = null;          // ends the turn that's in progress

/** A still copy of one half (0 left, 1 right) of the spread as it looks right now. */
function half(spreadEl, side) {
  const copy = spreadEl.cloneNode(false);
  copy.append(...[...spreadEl.children].filter(c => !c.matches('.sel-layer, .turn-part')).map(c => c.cloneNode(true)));
  copy.classList.add('thumb', 'turn-copy');
  Object.assign(copy.style, { transform: 'none', left: `${-side * PAGE_W}px`, top: '0' });
  for (const el of copy.querySelectorAll('.item.selected')) el.classList.remove('selected');
  const ov = overhang();    // keep what hangs off the outer edges, cut at the spine
  copy.style.clipPath = side === 0
    ? `inset(${-ov}px ${SPREAD_W - PAGE_W}px ${-ov}px ${-ov}px)`
    : `inset(${-ov}px ${-ov}px ${-ov}px ${PAGE_W}px)`;
  return h('div', { class: 'turn-part turn-face' }, copy);
}

const place = (part, side) => { part.style.left = `${side * PAGE_W}px`; return part; };

/**
 * Redraw the spread with a turning page. dir: 1 forwards, -1 backwards.
 * `render` swaps the real spread's contents.
 */
export async function turnPage(spreadEl, dir, render) {
  finish?.();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return render();
  const from = dir > 0 ? 1 : 0;        // the side the leaf lifts from
  const other = 1 - from;
  const lifting = place(half(spreadEl, from), from);
  const staying = place(half(spreadEl, other), other);
  spreadEl.append(staying, lifting);   // hold the old picture while the new one draws
  await render();
  if (!staying.isConnected) return;    // another turn took over
  const back = half(spreadEl, other);
  back.classList.add('turn-back');
  lifting.classList.remove('turn-part');
  lifting.className = 'turn-face';
  const leaf = place(h('div', { class: 'turn-part turn-leaf' }, lifting, back), from);
  lifting.style.left = '0';
  leaf.style.transformOrigin = dir > 0 ? '0 50%' : '100% 50%';
  spreadEl.append(leaf);
  const anim = leaf.animate(
    [{ transform: 'perspective(2600px) rotateY(0deg)' }, { transform: `perspective(2600px) rotateY(${-180 * dir}deg)` }],
    { duration: DURATION, easing: 'cubic-bezier(.45, .05, .35, 1)', fill: 'forwards' });
  const done = () => {
    staying.remove();
    leaf.remove();
    if (finish === done) finish = null;
  };
  finish = done;
  anim.finished.then(done, done);
}
