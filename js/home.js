// Her home page, laid out like an old personal site: the shelf and diary fixed in
// the middle, and windows she adds, edits, removes and drags on either side.
// Layout record ('settings' store, id 'home'):
//   { id: 'home', layout: 2, columns: { left, right: [windowId] }, windows: { id: {...} } }

import { get } from './db.js';
import { commit } from './history.js';
import { mountShelf } from './shelf.js';
import { diaryBlock } from './diary.js';
import { sitemapBlock } from './pages.js';
import { openSiteShare } from './siteshare.js';
import { openVisitDialog } from './visit.js';
import { sideColumns, COLUMNS } from './sides.js';
import { h, clone, status } from './util.js';

const LINKS = { type: 'links', title: '➳ quick links', links: [] };

export const DEFAULT_HOME = {
  id: 'home',
  layout: 2,
  columns: { left: ['links'], right: ['about', 'hello'] },
  windows: {
    links: LINKS,
    about: { type: 'about', title: '✿ about me', photos: [], name: '', text: 'press ✎ to tell the web about you ♡', mood: '', currently: '' },
    hello: { type: 'text', title: '♡ note', text: 'drag the side windows by their title bar to move them ✿ add more with “+ add window”' },
  },
};

/** There is always exactly one tracker; she can only move it around. */
function withTracker(home) {
  for (const [id, w] of Object.entries(home.windows)) if (w.type === 'tracker' && id !== 'tracker') delete home.windows[id];
  home.windows.tracker = { type: 'tracker', title: '✿ my tracker' };
  const placed = COLUMNS.flatMap(c => home.columns[c] ?? []);
  for (const c of COLUMNS) home.columns[c] = (home.columns[c] ?? []).filter(id => home.windows[id]);
  if (!placed.includes('tracker')) home.columns.left.unshift('tracker');
  return home;
}

const loadHome = async () => tidyHome((await get('settings', 'home')) ?? DEFAULT_HOME);

function tidyHome(record) {
  const home = clone(record);
  if (home.layout !== 2) {          // the first layout let windows sit in the middle
    const mine = ['left', 'center', 'right'].flatMap(c => home.columns[c] ?? []).filter(id => home.windows[id] && id !== 'links');
    home.windows.links ??= clone(LINKS);
    home.columns = { left: ['links'], right: mine };
    home.layout = 2;
  }
  return withTracker(home);
}

export async function mountHome(root, { go }) {
  let home = await loadHome();
  const sides = sideColumns({
    record: () => home,
    async change(label, fn) {
      const before = (await get('settings', 'home')) ?? null;
      const after = tidyHome(before ?? home);
      fn(after);
      await commit(label, [{ store: 'settings', key: 'home', before, after }]);
      home = after;
      status(label);
    },
  });
  const middle = h('div', { class: 'column column-center' });
  const page = h('main', { class: 'home-view' }, h('div', { class: 'home' }, sides.columns.left, middle, sides.columns.right));
  root.append(page);

  // the middle never moves: her pages, then the shelf, then the diary
  let diary;
  const pages = sitemapBlock({ go, openPost: (id) => diary.show(id) });
  pages.el.querySelector('.window-body').append(h('div', { class: 'site-actions' },
    h('button', { class: 'btn', title: 'Search all your blog pages and mind maps', onclick: () => go('#/pages') }, '🔍 find a page'),
    h('button', { class: 'btn', onclick: openSiteShare }, '💌 share my site'),
    h('button', { class: 'btn', onclick: () => openVisitDialog({ go }) }, '👀 visit a site'),
    h('button', { class: 'btn', title: 'Tip copies of all your things onto an empty screen and play with them', onclick: () => go('#/dump') }, '🧸 dump everything')));
  middle.append(pages.el);
  const shelf = await mountShelf(middle, { go });
  diary = diaryBlock({ onPin: () => pages.render() });
  middle.append(diary.el);

  await pages.render();
  await diary.render();
  await sides.render();

  return {
    takesChangesWhileWriting: true,
    canLeave: () => diary.canLeave(),
    async afterHistory() {
      home = await loadHome();
      await Promise.all([pages.render(), shelf.afterHistory(), diary.render()]);
      await sides.render();
    },
    unmount() { diary.close(); },
  };
}
