// Drawing a spread: papers, glued items, and the overhang zone.
// Shared by the editor and any preview (map view, thumbnails), so a piece that
// hangs off the page edge looks the same everywhere.
//
// Overhang: items may stick out past the page edge by `overhang` spread units;
// anything further out is cut off, like paper hanging off a real journal.

import { SPREAD_W, SPREAD_H } from './journals.js';
import { assetURL } from './assets.js';
import { fontCSS } from './fonts.js';
import { isAssetPaper } from './papers.js';
import { settings } from './settings.js';
import { styleTape, setTapeImage } from './tape.js';
import { h, clamp } from './util.js';

export const overhang = () => settings().defaults.overhang ?? 40;

/** Keep an item's center within the spread plus the overhang zone. Returns true if it moved. */
export function clampToSpread(item) {
  const ov = overhang();
  const x = clamp(item.x, -ov, SPREAD_W + ov);
  const y = clamp(item.y, -ov, SPREAD_H + ov);
  const moved = x !== item.x || y !== item.y;
  item.x = x; item.y = y;
  return moved;
}

/** Give a page element its paper (preset class or her texture). */
export async function paperize(pageEl, side, paper) {
  pageEl.className = `page ${side}`;
  pageEl.style.backgroundImage = '';
  if (isAssetPaper(paper)) {
    pageEl.classList.add('paper-asset');
    pageEl.style.backgroundImage = `url("${await assetURL(paper.slice(6))}")`;
  } else {
    pageEl.classList.add(`paper-${paper}`);
  }
}

export function placeItem(el, item) {
  el.style.transform = `translate(${item.x}px, ${item.y}px) translate(-50%, -50%) rotate(${item.rot}deg)`;
  el.style.width = `${item.w}px`;
  if (item.type === 'image') {
    el.style.height = `${item.h}px`;
    el.firstElementChild.style.opacity = item.opacity ?? 1;
  } else if (item.type === 'tape') {
    el.style.height = `${item.h}px`;
    styleTape(el.firstElementChild, item);
  } else {
    el.style.fontSize = `${item.size}px`;
    el.style.fontFamily = fontCSS(item.font);
    el.style.color = item.color;
  }
}

export async function itemElement(item) {
  const el = h('div', { class: `item item-${item.type}${item.sticker ? ' sticker' : ''}`, dataset: { id: item.id } });
  if (item.type === 'image') el.append(h('img', { src: await assetURL(item.assetId), alt: '', draggable: 'false' }));
  else if (item.type === 'tape') {
    const body = h('div', { class: 'tape-body' });
    await setTapeImage(body, item.pattern);
    el.append(body);
  } else el.append(h('div', { class: 'text-body' }, item.text));
  placeItem(el, item);
  return el;
}

/** Build the bare spread DOM (no editing UI). */
export function spreadSkeleton() {
  const pageL = h('div', { class: 'page left' }, h('span', { class: 'page-num' }));
  const pageR = h('div', { class: 'page right' }, h('span', { class: 'page-num' }));
  const itemsLayer = h('div', { class: 'items' });
  const el = h('div', { class: 'spread', style: { width: `${SPREAD_W}px`, height: `${SPREAD_H}px` } },
    pageL, pageR, h('div', { class: 'spine' }), itemsLayer);
  return { el, pageL, pageR, itemsLayer };
}

/** Fill a skeleton with a spread's papers and items. */
export async function fillSpread(sk, spread, index = 0) {
  sk.el.style.setProperty('--overhang', overhang());
  await Promise.all([paperize(sk.pageL, 'left', spread.papers.left), paperize(sk.pageR, 'right', spread.papers.right)]);
  sk.pageL.querySelector('.page-num').textContent = index * 2 + 1;
  sk.pageR.querySelector('.page-num').textContent = index * 2 + 2;
  sk.itemsLayer.replaceChildren(...await Promise.all(spread.items.map(itemElement)));
}

/**
 * A small, non-interactive picture of a spread, `width` px wide, with room around it
 * so pieces hanging off the edge show up.
 */
export async function spreadThumbnail(spread, index = 0, width = 240) {
  const ov = overhang();
  const k = width / (SPREAD_W + ov * 2);
  const sk = spreadSkeleton();
  await fillSpread(sk, spread, index);
  sk.el.classList.add('thumb');
  Object.assign(sk.el.style, { position: 'absolute', left: `${ov * k}px`, top: `${ov * k}px`, transform: `scale(${k})`, transformOrigin: '0 0' });
  return h('div', { class: 'spread-thumb', style: { width: `${width}px`, height: `${(SPREAD_H + ov * 2) * k}px` } }, sk.el);
}
