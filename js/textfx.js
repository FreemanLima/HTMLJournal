// Funny writing: moving text effects and a box of little symbols.
// An effect is stored as <span class="fx-name">. The extra spans that some
// animations need are made only when an entry is shown, never saved.

import { h } from './util.js';

export const EFFECTS = [['glitter', '✨ glitter'], ['rainbow', '🌈 rainbow'], ['wavy', '〰 wavy'], ['blink', '☆ blinking'], ['shake', '⚡ shaking'], ['scroll', '➳ scrolling']];

const textNodes = (root) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  while (walker.nextNode()) list.push(walker.currentNode);
  return list;
};

const unwrap = (el) => el.replaceWith(...el.childNodes);

/** Put an effect on the selected words ('' takes effects off). False if nothing is selected. */
export function applyEffect(area, range, name) {
  if (!range || range.collapsed) return false;
  const parts = textNodes(area).filter(n => range.intersectsNode(n)).map(n => ({
    node: n, from: n === range.startContainer ? range.startOffset : 0, to: n === range.endContainer ? range.endOffset : n.length,
  })).filter(p => p.node.textContent.slice(p.from, p.to).trim());
  if (!parts.length) return false;
  const wrapped = parts.map(({ node, from, to }) => {
    if (to < node.length) node.splitText(to);
    const mid = from > 0 ? node.splitText(from) : node;
    // take off any effect already around these words, keeping it on the neighbours
    for (let old = mid.parentElement.closest('[class^="fx-"]'); old && area.contains(old); old = mid.parentElement.closest('[class^="fx-"]')) {
      for (const sib of textNodes(old)) {
        if (sib === mid || !sib.length) continue;
        const keep = h('span', { class: old.className });
        sib.replaceWith(keep);
        keep.append(sib);
      }
      unwrap(old);
    }
    if (!name) return mid;
    const span = h('span', { class: `fx-${name}` });
    mid.replaceWith(span);
    span.append(mid);
    return span;
  });
  const all = document.createRange();
  all.setStartBefore(wrapped[0]);
  all.setEndAfter(wrapped.at(-1));
  getSelection().removeAllRanges();
  getSelection().addRange(all);
  return true;
}

/** Prepare shown (not edited) writing for the animations that move piece by piece. */
export function animate(root) {
  const letters = new Intl.Segmenter();
  for (const el of root.querySelectorAll('.fx-wavy')) {
    let i = 0;
    for (const node of textNodes(el)) {
      node.replaceWith(...node.textContent.split(/(\s+)/).filter(Boolean).map(word => (/^\s+$/.test(word) ? word
        : h('span', { class: 'word' }, [...letters.segment(word)].map(s => h('span', { class: 'letter', style: { animationDelay: `${(i++ % 12) * -0.1}s` } }, s.segment))))));
    }
  }
  for (const el of root.querySelectorAll('.fx-scroll')) {
    const inner = h('span', { class: 'runner' });
    inner.append(...el.childNodes);
    el.append(inner);
  }
}

const SYMBOLS = {
  hearts: ['♡', '♥', '❤', '❥', 'ღ', '💗', '💖', '💘', '🎀'],
  sparkles: ['✦', '✧', '⋆', '˚', '｡', '☆', '★', '✨', '⊹', '₊', '☾', '☼'],
  cute: ['✿', '❀', '🌸', '🌷', '🍓', '🍒', '🦋', '🐇', '🧸', '☁', '❄', '☂', '♫', '✎', '✉', '➳'],
  faces: ['(◕‿◕✿)', '(｡♥‿♥｡)', '(っ◔◡◔)っ ♥', '(´｡• ᵕ •｡`)', 'ฅ^•ﻌ•^ฅ', 'ʕ•ᴥ•ʔ', '(≧◡≦)', '(╥﹏╥)', '(¬‿¬)', '(づ｡◕‿‿◕｡)づ', '(－_－) zzZ', '☆*:.｡.o(≧▽≦)o.｡.:*☆'],
  dividers: ['⋆｡°✩⋆｡°✩⋆', '♡₊˚ ⊹ ♡₊˚ ⊹ ♡', '✿ ❀ ✿ ❀ ✿ ❀ ✿', '┈┈┈┈ ⋆ ☾ ⋆ ┈┈┈┈', '.・゜゜・． ★ .・゜゜・．'],
};

/** The symbol box. insert(text) puts one into the writing. */
export function symbolPicker(insert) {
  return h('div', { class: 'symbols', hidden: true }, Object.entries(SYMBOLS).map(([title, list]) =>
    h('div', { class: 'symbol-row' }, h('span', { class: 'tiny' }, title),
      list.map(s => h('button', { type: 'button', class: 'mini', onmousedown: (e) => e.preventDefault(), onclick: () => insert(s) }, s)))));
}
