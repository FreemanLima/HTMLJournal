// Formatted writing: a cleaner for stored HTML and a small toolbar editor.
// Everything shown on the page goes through sanitize(), so a restored backup or a
// pasted snippet can never run code or load things from elsewhere.

import { importFiles, assetURL, skippedNote } from './assets.js';
import { allFonts } from './fonts.js';
import { h, status } from './util.js';
import { EFFECTS, applyEffect, symbolPicker } from './textfx.js';
import { embedFor, webAddress } from './widgets.js';

const TAGS = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'span', 'font', 'mark', 'h3', 'ul', 'ol', 'li', 'blockquote', 'img', 'a', 'hr']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'svg', 'math', 'noscript', 'title', 'head']);
const STYLES = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align'];

/** A song or video in an entry. Only the link is kept; the player is made when the entry is shown. */
function embedBlock(address) {
  if (!embedFor(address)) return null;
  const url = webAddress(address);
  const el = document.createElement('div');
  el.className = 'embed';
  el.dataset.embed = url.href;
  el.contentEditable = 'false';
  el.textContent = `♫ ${url.hostname.replace(/^www\./, '')}${url.pathname}${url.search}`;
  return el;
}

function copyClean(from, to) {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) { to.append(node.textContent); continue; }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.localName;
    if (DROP.has(tag)) continue;
    if (node.hasAttribute('data-embed')) {
      const block = embedBlock(node.getAttribute('data-embed'));
      if (block) to.append(block);
      continue;
    }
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

/**
 * Put stored writing into an element, with her pictures filled in.
 * embeds: 'play' makes the real players, 'link' plain links (shared files), otherwise a label.
 */
export async function renderRich(el, html, { embeds } = {}) {
  el.replaceChildren(...cleanFragment(html).childNodes);
  for (const block of el.querySelectorAll('.embed')) {
    const address = block.dataset.embed;
    if (embeds === 'play') {
      const player = embedFor(address);
      block.replaceChildren(h('iframe', { class: `player${player.video ? ' video' : ''}`, src: player.src, height: player.height, title: 'music or video', loading: 'lazy',
        allow: 'encrypted-media; fullscreen; picture-in-picture; clipboard-write', referrerpolicy: 'strict-origin-when-cross-origin' }));
      block.classList.add('playing');
    } else if (embeds === 'link') {
      block.replaceChildren(h('a', { href: address, target: '_blank', rel: 'noopener noreferrer' }, `▶ listen or watch: ${block.textContent.slice(2)}`));
    }
  }
  await Promise.all([...el.querySelectorAll('img[data-asset]')].map(async (img) => {
    const url = await assetURL(img.dataset.asset);
    if (url) img.src = url;
    else img.remove();
  }));
}

/** A writing box with its toolbar. Returns { el, area, html() }. */
export async function richEditor(initial = '', { blocks = false } = {}) {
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
    if (assets.length) status(assets.skipped.length ? `Added ${assets.length} · ${skippedNote(assets.skipped)}` : 'Added a picture to your entry ✿', !!assets.skipped.length);
  }

  /** Put a player under the line she is on, with a fresh line after it. */
  function addEmbed(address) {
    const block = embedBlock(address);
    if (!block) return false;
    let line = saved && area.contains(saved.startContainer) && saved.startContainer !== area ? saved.startContainer : null;
    while (line && line.parentNode !== area) line = line.parentNode;
    const after = h('div', {}, h('br'));
    if (line) line.after(block, after); else area.append(block, after);
    area.focus();
    getSelection().collapse(after, 0);
    remember();
    status('Added it ♫ the player shows once you post');
    return true;
  }
  const askEmbed = () => {
    remember();
    const address = prompt('Paste a YouTube, Spotify or SoundCloud link:')?.trim();
    if (address && !addEmbed(address)) status('That is not a YouTube, Spotify or SoundCloud link ♡', true);
  };
  area.addEventListener('click', (e) => { const block = e.target.closest('.embed'); if (block) { block.remove(); status('Took the player out'); } });

  // pasting: plain words only, a copied picture, or a song link on its own
  area.addEventListener('paste', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const files = [...e.clipboardData.files];
    if (files.length) { remember(); addPictures(files); return; }
    const text = e.clipboardData.getData('text/plain');
    if (/^\s*https?:\/\/\S+\s*$/.test(text)) { remember(); if (addEmbed(text.trim())) return; }
    document.execCommand('insertText', false, text);
  });
  area.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) addPictures([...e.dataTransfer.files]);
  });

  // extras for whole pages: headings, quotes, dividers, links
  const block = (tag) => {
    remember();
    run('formatBlock', document.queryCommandValue('formatBlock') === tag ? 'div' : tag);
  };
  const quiet = (label, title, onclick) => h('button', { type: 'button', class: 'btn small', title, onmousedown: (e) => e.preventDefault(), onclick }, label);
  const addLink = () => {
    remember();
    const words = saved && !saved.collapsed;
    const url = webAddress(prompt('Paste the web address:') ?? '');
    if (!url) return;
    if (words) { run('createLink', url.href); return; }
    const a = h('a', { href: url.href }, url.hostname.replace(/^www\./, ''));
    run('insertHTML', `${a.outerHTML}&nbsp;`);
  };
  const extras = blocks ? [
    quiet('H heading', 'Make this line a heading (press again to undo)', () => block('h3')),
    quiet('❝ quote', 'Make this line a quote', () => block('blockquote')),
    quiet('┄ divider', 'A line across the page', () => { remember(); run('insertHorizontalRule'); }),
    quiet('☑ checklist line', 'A line with a little box', () => { remember(); run('insertText', '☐ '); }),
    quiet('➳ web link', 'Link some words to a web address', addLink),
    quiet('☾ today', 'Write today’s date', () => { remember(); run('insertText', new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })); }),
  ] : [];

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
    h('button', { type: 'button', class: 'btn small', title: 'A YouTube, Spotify or SoundCloud player', onmousedown: (e) => e.preventDefault(), onclick: askEmbed }, '♫ music / video'),
    extras,
    picker);

  return { el: h('div', { class: 'rich-editor' }, toolbar, symbols, area), area, html: () => sanitize(area.innerHTML) };
}
