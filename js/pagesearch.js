// A little "search engine" for her own site: every blog page, entries page and
// mind map in one list, with a search box, a filter for the sort of page, and
// snippets of the words that matched.

import { listPages, KINDS, newestFirst } from './pages.js';
import { plain, words } from './organize.js';
import { h } from './util.js';

const KEY = 'htmljournal-pagesearch';
const SORTS = { new: 'newest first', old: 'oldest first', name: 'A to Z' };
const FILTERS = { all: 'everything', blog: KINDS.blog, entries: KINDS.entries, gallery: KINDS.gallery, cards: KINDS.cards, map: KINDS.map };

/** All the words on a page, as plain text. */
function pageText(page) {
  if (page.type === 'map') return (page.nodes ?? []).map(n => n?.text ?? '').join(' · ');
  if (page.type === 'entries') return newestFirst(page).map(e => `${e.title ?? ''}. ${words(e.html ?? '')}`).join('  ');
  if (page.type === 'gallery') return (page.photos ?? []).map(p => p?.caption ?? '').filter(Boolean).join(' · ');
  if (page.type === 'cards') return (page.cards ?? []).map(c => `${c?.title ?? ''}: ${c?.text ?? ''}`).join(' · ');
  return words(page.html ?? '');
}

/** Lower-cased text plus, for every letter of it, where that letter was in the original. */
function folded(text) {
  let norm = '';
  const at = [];
  for (let i = 0; i < text.length; i++) {
    const p = plain(text[i]);
    norm += p;
    for (let k = 0; k < p.length; k++) at.push(i);
  }
  return { norm, at };
}

/** A short piece of the text around the first match, with every match in <mark>. */
function snippet(text, wanted) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  const { norm, at } = folded(flat);
  const hits = wanted.map(w => norm.indexOf(w)).filter(i => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const from = Math.max(0, (at[first] ?? 0) - 40);
  const piece = flat.slice(from, from + 170);
  const { norm: n2, at: a2 } = folded(piece);
  const marks = [];
  for (const w of wanted) for (let i = n2.indexOf(w); i >= 0; i = n2.indexOf(w, i + w.length)) marks.push([a2[i], a2[i + w.length - 1] + 1]);
  marks.sort((a, b) => a[0] - b[0]);
  const out = [from > 0 ? '… ' : ''];
  let pos = 0;
  for (const [a, b] of marks) {
    if (a < pos) continue;
    out.push(piece.slice(pos, a), h('mark', {}, piece.slice(a, b)));
    pos = b;
  }
  out.push(piece.slice(pos), from + 170 < flat.length ? ' …' : '');
  return out;
}

export async function mountPageSearch(root, route, { go }) {
  let how = { sort: 'new', filter: 'all' };
  try { how = { ...how, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* the usual way */ }
  const pages = (await listPages()).map(p => ({ page: p, title: plain(p.title), text: pageText(p) }));
  for (const p of pages) p.all = plain(`${p.page.title} ${p.text}`);

  const find = h('input', { type: 'search', class: 'ps-find', placeholder: '⌕ search your pages and mind maps…', 'aria-label': 'Search your pages', oninput: () => draw() });
  const choose = (key, title, options) => {
    const sel = h('select', { title, 'aria-label': title, onchange: () => {
      how[key] = sel.value;
      try { localStorage.setItem(KEY, JSON.stringify(how)); } catch { /* fine */ }
      draw();
    } }, Object.entries(options).map(([value, text]) => h('option', { value, selected: how[key] === value }, text)));
    return sel;
  };
  const list = h('div', { class: 'ps-list' });

  function draw() {
    const wanted = plain(find.value).split(/\s+/).filter(Boolean);
    const found = pages.filter(p => (how.filter === 'all' || p.page.type === how.filter || (how.filter === 'blog' && !['entries', 'map', 'gallery', 'cards'].includes(p.page.type)))
      && wanted.every(w => p.all.includes(w)));
    const order = how.sort === 'name' ? (a, b) => a.page.title.localeCompare(b.page.title) : how.sort === 'old' ? (a, b) => a.page.at - b.page.at : (a, b) => b.page.at - a.page.at;
    const score = (p) => wanted.length && wanted.every(w => p.title.includes(w)) ? 1 : 0;       // a name that matches comes first
    found.sort((a, b) => score(b) - score(a) || order(a, b));
    list.replaceChildren(
      h('p', { class: 'hint' }, wanted.length ? `${found.length} found` : `${found.length} page${found.length === 1 ? '' : 's'}`),
      ...found.map(({ page, text }) => h('a', { class: 'ps-result', href: `#/p/${page.id}`, onclick: (e) => { e.preventDefault(); go(`#/p/${page.id}`); } },
        h('span', { class: 'site-glyph', 'aria-hidden': 'true' }, page.icon),
        h('span', { class: 'ps-main' },
          h('strong', { class: 'ps-title' }, page.title),
          h('small', {}, [KINDS[page.type] ?? KINDS.blog, new Date(page.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }),
            page.type === 'entries' && `${(page.entries ?? []).length} entries`,
            page.type === 'gallery' && `${(page.photos ?? []).length} photos`, page.type === 'cards' && `${(page.cards ?? []).length} cards`].filter(Boolean).join(' · ')),
          (wanted.length || text) && h('span', { class: 'ps-snippet' }, snippet(text, wanted) ?? '')))),
      ...(found.length ? [] : [h('p', { class: 'hint ps-none' }, wanted.length ? 'nothing matches that ♡ try other words' : 'no pages yet ♡ make one from the home page')]));
  }

  const view = h('main', { class: 'page-view page-search' },
    h('header', { class: 'toolbar window' }, h('div', { class: 'toolbar-row' },
      h('button', { class: 'btn', onclick: () => go('#/') }, '⌂ home'), h('strong', { class: 'page-title' }, '🔍 find a page'))),
    h('div', { class: 'page-stage' }, h('div', { class: 'window ps-box' },
      h('div', { class: 'titlebar' }, h('span', {}, '✧ search my pages ✧')),
      h('div', { class: 'window-body' }, h('div', { class: 'ps-tools' }, find, choose('filter', 'Show', FILTERS), choose('sort', 'Order', SORTS)), list))));
  root.append(view);
  draw();
  find.focus();
  return {};
}
