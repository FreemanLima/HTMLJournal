// Formatted writing: a cleaner for stored HTML and a small toolbar editor.
// Everything shown on the page goes through sanitize(), so a restored backup or a
// pasted snippet can never run code or load things from elsewhere.

import { importFiles, assetURL } from './assets.js';
import { allFonts } from './fonts.js';
import { h, status } from './util.js';
import { EFFECTS, applyEffect, symbolPicker } from './textfx.js';

const TAGS = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'span', 'font', 'mark', 'h3', 'ul', 'ol', 'li', 'blockquote', 'img', 'a', 'hr']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'svg', 'math', 'noscript', 'title', 'head']);
const STYLES = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align'];

function copyClean(from, to) {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) { to.append(node.textContent); continue; }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.localName;
    if (DROP.has(tag)) continue;
    if (!TAGS.has(tag)) { copyClean(node, to); continue; }
    const el = document.createElement(tag);
    if (tag === 'img') {
      const id = node.getAttribute('data-asset') ?? '';
      if (!/^[\w-]+$/.test(id)) continue;       // only her own imported pictures
      el.dataset.asset = id;
      el.alt = '';
    }
    for (const prop of STYLES) {
      const v = node.style?.getPropertyValue(prop);
      if (v && !/url\(|expression/i.test(v)) el.style.setProperty(prop, v);
    }
    const align = node.getAttribute('align');
    if (['left', 'center', 'right'].includes(align)) el.style.textAlign = align;
    if (tag === 'font') {
      for (const a of ['color', 'face', 'size']) if (node.hasAttribute(a)) el.setAttribute(a, node.getAttribute(a));
    }
    if (tag === 'a') {
      const href = node.getAttribute('href') ?? '';
      if (/^https?:\/\//i.test(href)) Object.assign(el, { href, target: '_blank', rel: 'noopener noreferrer' });
    }
    const fx = [...node.classList].filter(c => /^fx-[a-z]+$/.test(c));
    if (fx.length) el.className = fx.join(' ');
    copyClean(node, el);
    to.append(el);
  }
}

function cleanFragment(html) {
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');   // inert: nothing runs or loads
  const box = document.createElement('div');
  copyClean(doc.body, box);
  return box;
}

export const sanitize = (html) => cleanFragment(html).innerHTML;

/** Put stored writing into an element, with her pictures filled in. */
export async function renderRich(el, html) {
  el.replaceChildren(...cleanFragment(html).childNodes);
  await Promise.all([...el.querySelectorAll('img[data-asset]')].map(async (img) => {
    const url = await assetURL(img.dataset.asset);
    if (url) img.src = url;
    else img.remove();
  }));
}

/** A writing box with its toolbar. Returns { el, area, html() }. */
export async function richEditor(initial = '') {
  const area = h('div', { class: 'rich rich-area', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your writing' });
  await renderRich(area, initial);

  // remember the selection: menus and color pickers steal it
  let saved = null;
  const remember = () => {
    const sel = getSelection();
    if (sel.rangeCount && area.contains(sel.anchorNode)) saved = sel.getRangeAt(0).cloneRange();
  };
  area.addEventListener('keyup', remember);
  area.addEventListener('pointerup', remember);
  area.addEventListener('blur', remember);
  function run(command, value = null, css = false) {
    area.focus();
    if (saved) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(saved); }
    document.execCommand('styleWithCSS', false, css);
    document.execCommand(command, false, value);
    remember();
  }

  const button = (label, title, command, value) => h('button', { type: 'button', class: 'btn small', title, 'aria-label': title,
    onmousedown: (e) => e.preventDefault(), onclick: () => { remember(); run(command, value); } }, label);
  const menu = (title, options, apply) => {
    const sel = h('select', { title, 'aria-label': title, onchange: () => { if (sel.value) apply(sel.value); sel.value = ''; } },
      h('option', { value: '' }, title), options.map(([value, text]) => h('option', { value }, text)));
    return sel;
  };
  const colour = (title, value, apply) => h('label', { class: 'rich-color', title }, title,
    h('input', { type: 'color', value, onchange: (e) => apply(e.target.value) }));

  function effect(name) {
    area.focus();
    if (saved) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(saved); }
    if (applyEffect(area, saved, name)) remember();
    else if (name) status('Highlight some words first, then pick an effect ✿');
  }
  const symbols = symbolPicker((s) => { remember(); run('insertText', s); });

  const picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    const files = [...picker.files];
    picker.value = '';
    await addPictures(files);
  } });
  async function addPictures(files) {
    const assets = await importFiles(files, 'ui', 1200);
    for (const a of assets) {
      run('insertHTML', `<img data-asset="${a.id}" alt=""><br>`);
      const img = area.querySelector(`img[data-asset="${a.id}"]`);
      if (img) img.src = await assetURL(a);
    }
    if (assets.length) status('Added a picture to your entry ✿');
  }

  // pasting: plain words only, or a copied picture
  area.addEventListener('paste', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const files = [...e.clipboardData.files];
    if (files.length) { remember(); addPictures(files); return; }
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  area.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) addPictures([...e.dataTransfer.files]);
  });

  const toolbar = h('div', { class: 'rich-toolbar' },
    button(h('b', {}, 'B'), 'Bold', 'bold'),
    button(h('i', {}, 'I'), 'Italic', 'italic'),
    button(h('u', {}, 'U'), 'Underline', 'underline'),
    button(h('s', {}, 'S'), 'Strike through', 'strikeThrough'),
    menu('font', allFonts().map(f => [f.css, f.label]), (v) => run('fontName', v)),
    menu('size', [['2', 'tiny'], ['3', 'normal'], ['5', 'big'], ['6', 'bigger'], ['7', 'HUGE']], (v) => run('fontSize', v)),
    menu('effects', [...EFFECTS, ['none', '× no effect']], (v) => effect(v === 'none' ? '' : v)),
    colour('ink', '#ff4f9a', (v) => run('foreColor', v)),
    colour('highlight', '#fff3a8', (v) => run('hiliteColor', v, true)),
    button('⇤', 'Align left', 'justifyLeft'),
    button('↔', 'Center', 'justifyCenter'),
    button('⇥', 'Align right', 'justifyRight'),
    button('• list', 'List', 'insertUnorderedList'),
    h('button', { type: 'button', class: 'btn small', title: 'Remove formatting', onmousedown: (e) => e.preventDefault(), onclick: () => { remember(); effect(''); run('removeFormat'); } }, '✁ plain'),
    h('button', { type: 'button', class: 'btn small', onmousedown: (e) => e.preventDefault(), onclick: () => { symbols.hidden = !symbols.hidden; } }, '♡ symbols'),
    h('button', { type: 'button', class: 'btn small', onmousedown: (e) => e.preventDefault(), onclick: () => { remember(); picker.click(); } }, '❀ picture'),
    picker);

  return { el: h('div', { class: 'rich-editor' }, toolbar, symbols, area), area, html: () => sanitize(area.innerHTML) };
}
