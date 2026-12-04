// Drawing a spread: papers, glued items, and the overhang zone.
// Shared by the editor and any preview (map view, thumbnails), so a piece that
// hangs off the page edge looks the same everywhere.
//
// Overhang: items may stick out past the page edge by `overhang` spread units;
// anything further out is cut off, like paper hanging off a real journal.

import { SPREAD_W, SPREAD_H, PAGE_W, SPINE_W, COVER_W, sheetWidth } from './journals.js';
import { assetURL } from './assets.js';
import { fontCSS } from './fonts.js';
import { isAssetPaper } from './papers.js';
import { settings } from './settings.js';
import { styleTape, setTapeImage } from './tape.js';
import { doodleSVG } from './doodle.js';
import { styleImage } from './effects.js';
import { pocketSVG } from './pockets.js';
import { h, clamp } from './util.js';
import { animate } from './textfx.js';

export const overhang = () => settings().defaults.overhang ?? 40;

/** Keep an item's center within the spread plus the overhang zone. Returns true if it moved. */
export function clampToSpread(item, width = SPREAD_W) {
  const ov = overhang();
  const x = clamp(item.x, -ov, width + ov);
  const y = clamp(item.y, -ov, SPREAD_H + ov);
  const moved = x !== item.x || y !== item.y;
  item.x = x; item.y = y;
  return moved;
}

/** Give a page element its paper (preset class or her texture). */
export async function paperize(pageEl, side, paper) {
  pageEl.className = `page ${side}`;
  pageEl.style.backgroundImage = '';
  pageEl.style.backgroundColor = '';
  if (isAssetPaper(paper)) {
    pageEl.classList.add('paper-asset');
    pageEl.style.backgroundImage = `url("${await assetURL(paper.slice(6))}")`;
  } else if (paper?.startsWith('color:')) {
    pageEl.style.backgroundColor = paper.slice(6);
  } else {
    pageEl.classList.add(`paper-${paper}`);
  }
}

export function placeItem(el, item) {
  if (item.flap) el.dataset.flap = item.flap;
  else delete el.dataset.flap;
  el.style.transform = `translate(${item.x}px, ${item.y}px) translate(-50%, -50%) rotate(${item.rot}deg)`;
  el.style.width = `${item.w}px`;
  if (item.type === 'image') {
    el.style.height = `${item.h}px`;
    el.classList.toggle('stretched', !!item.stretch);
    styleImage(el, item);
  } else if (item.type === 'pocket' || item.type === 'card') {
    el.style.height = `${item.h}px`;
    el.style.setProperty('--paper', item.color);
    if (item.type === 'card') el.firstElementChild.style.fontSize = `${Math.round(item.w * .14)}px`;
  } else if (item.type === 'doodle') {
    el.style.height = `${item.h}px`;
    el.firstElementChild.style.opacity = item.opacity ?? 1;
  } else if (item.type === 'tape') {
    el.style.height = `${item.h}px`;
    styleTape(el.firstElementChild, item);
  } else {
    el.style.fontSize = `${item.size}px`;
    el.style.fontFamily = fontCSS(item.font);
    el.style.color = item.color;
    el.style.textAlign = item.align ?? '';
    el.style.fontWeight = item.bold ? 'bold' : '';
    el.style.fontStyle = item.italic ? 'italic' : '';
    el.style.lineHeight = item.spacing ?? '';
    const body = el.firstElementChild;
    body.style.textDecoration = item.underline ? 'underline' : '';
    body.style.lineHeight = item.spacing ? 'inherit' : '';
    body.style.backgroundColor = item.bg ?? '';
    el.classList.toggle('outlined', item.edge === 'outline');
    el.classList.toggle('shadowed', item.edge === 'shadow');
  }
}

export async function itemElement(item) {
  const el = h('div', { class: `item item-${item.type}${item.sticker ? ' sticker' : ''}`, dataset: { id: item.id } });
  if (item.type === 'image') {
    const url = await assetURL(item.assetId);
    const grain = h('span', { class: 'grain', hidden: true });
    grain.style.maskImage = `url("${url}")`;    // grain only where the picture is, not its cut-away parts
    el.append(h('div', { class: 'photo' }, h('img', { src: url, alt: '', draggable: 'false' }), grain));
  }
  else if (item.type === 'doodle') el.append(doodleSVG(item));
  else if (item.type === 'pocket') el.append(pocketSVG(item));
  else if (item.type === 'card') el.append(h('div', { class: 'card-body' }, item.label));
  else if (item.type === 'tape') {
    const body = h('div', { class: 'tape-body' });
    await setTapeImage(body, item.pattern);
    el.append(body);
  } else {
    const body = h('div', { class: 'text-body' }, item.fx ? h('span', { class: `fx-${item.fx}` }, item.text) : item.text);
    if (item.fx) animate(body);
    el.append(body);
  }
  placeItem(el, item);
  return el;
}

/** Build the bare spread DOM (no editing UI). */
export function spreadSkeleton(kind) {
  if (kind === 'cover') {
    const page = (cls, left, width) => h('div', { class: `page ${cls}`, style: { left: `${left}px`, width: `${width}px` } });
    const pageL = page('cover-back', 0, PAGE_W);
    const spineEl = page('cover-spine', PAGE_W, SPINE_W);
    const pageR = page('cover-front', PAGE_W + SPINE_W, PAGE_W);
    const itemsLayer = h('div', { class: 'items' });
    const el = h('div', { class: 'spread cover-wrap', style: { width: `${COVER_W}px`, height: `${SPREAD_H}px` } }, pageL, spineEl, pageR, itemsLayer);
    return { el, pageL, spineEl, pageR, itemsLayer };
  }
  const pageL = h('div', { class: 'page left' }, h('span', { class: 'page-num' }));
  const pageR = h('div', { class: 'page right' }, h('span', { class: 'page-num' }));
  const itemsLayer = h('div', { class: 'items' });
  const el = h('div', { class: 'spread', style: { width: `${SPREAD_W}px`, height: `${SPREAD_H}px` } },
    pageL, pageR, h('div', { class: 'spine' }), itemsLayer);
  return { el, pageL, pageR, itemsLayer };
}

export function paperSheet(sk, spread) {
  const cover = spread.kind === 'cover';
  return Promise.all([
    paperize(sk.pageL, cover ? 'cover-back' : 'left', spread.papers.left),
    paperize(sk.pageR, cover ? 'cover-front' : 'right', spread.papers.right),
    cover && paperize(sk.spineEl, 'cover-spine', spread.papers.spine),
  ]);
}

/** Fill a skeleton with a spread's papers and items. */
export async function fillSpread(sk, spread, index = 0) {
  sk.el.style.setProperty('--overhang', overhang());
  await paperSheet(sk, spread);
  if (spread.kind !== 'cover') {
    sk.pageL.querySelector('.page-num').textContent = index * 2 + 1;
    sk.pageR.querySelector('.page-num').textContent = index * 2 + 2;
  }
  sk.itemsLayer.replaceChildren(...await Promise.all(spread.items.map(itemElement)));
}

/**
 * A small, non-interactive picture of a spread, `width` px wide, with room around it
 * so pieces hanging off the edge show up.
 */
export async function spreadThumbnail(spread, index = 0, width = 240) {
  const ov = overhang();
  const k = width / (sheetWidth(spread) + ov * 2);
  const sk = spreadSkeleton(spread.kind);
  await fillSpread(sk, spread, index);
  sk.el.classList.add('thumb');
  Object.assign(sk.el.style, { position: 'absolute', left: `${ov * k}px`, top: `${ov * k}px`, transform: `scale(${k})`, transformOrigin: '0 0' });
  return h('div', { class: 'spread-thumb', style: { width: `${width}px`, height: `${(SPREAD_H + ov * 2) * k}px` } }, sk.el);
}

/** One face of the cover ('front' | 'spine' | 'back') at `height` px, for the 3D books. */
export async function coverFace(cover, color, part, height) {
  const k = height / SPREAD_H;
  const [from, width] = { back: [0, PAGE_W], spine: [PAGE_W, SPINE_W], front: [PAGE_W + SPINE_W, PAGE_W] }[part];
  const sk = spreadSkeleton('cover');
  sk.el.style.setProperty('--cover', color);
  await fillSpread(sk, cover);
  sk.el.classList.add('thumb');
  Object.assign(sk.el.style, { position: 'absolute', left: `${-from * k}px`, top: '0', transform: `scale(${k})`, transformOrigin: '0 0' });
  return h('div', { class: 'cover-face', style: { width: `${width * k}px`, height: `${height}px` } }, sk.el);
}
