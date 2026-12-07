// The diary: blog entries under the shelf, newest first, each with comments.
// An entry is a record in the 'settings' store:
//   { id: 'post-…', kind: 'post', title, mood, folder?, at, html, comments: [{ id, name, text, at }] }

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { trashChange } from './trash.js';
import { organizer, folderNames } from './organize.js';
import { richEditor, renderRich } from './rich.js';
import { shareDiaryDialog } from './share.js';
import { animate } from './textfx.js';
import { collageId } from './journals.js';
import { bothWritings } from './merge.js';
import { spreadThumbnail } from './spreadview.js';
import { h, uid, clone, status } from './util.js';
import { play } from './sounds.js';
import { togglePin } from './pins.js';

const MOODS = ['happy ♡', 'sleepy ☾', 'cozy ❀', 'excited ✦', 'in love ♥', 'silly :P', 'sad ☂', 'inspired ✿'];

export const listPosts = async () => (await getAll('settings')).filter(r => r.kind === 'post').sort((a, b) => b.at - a.at);

async function postChanges(id, after) {
  const before = (await get('settings', id)) ?? null;
  const changes = [{ store: 'settings', key: id, before, after }];
  const page = after ? null : await get('spreads', collageId(id));    // deleting takes its collage too
  if (page) changes.push({ store: 'spreads', key: page.id, before: page, after: null });
  if (!after && before) {
    changes.push(trashChange('post', before.title || 'untitled ♡', [{ store: 'settings', record: before }, ...(page ? [{ store: 'spreads', record: page }] : [])]));
  }
  return changes;
}

const savePost = async (id, after, label) => commit(label, await postChanges(id, after));

const when = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });

const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const freshPost = () => ({ id: `post-${uid()}`, kind: 'post', title: '', mood: '', at: Date.now(), html: '', comments: [] });

/**
 * An entry being written, right where it sits in the diary. It saves by itself.
 * Returns { id, el, focus, flush, throwAway, saved(), stop }.
 */
async function writingCard(post, isNew, { done }) {
  const original = isNew ? null : clone(post);
  let seen = isNew ? null : clone(post);      // the entry as last saved or read
  const title = h('input', { type: 'text', class: 'entry-title', maxlength: 80, value: post.title, placeholder: 'title of this entry', 'aria-label': 'Title' });
  const mood = h('input', { type: 'text', maxlength: 30, value: post.mood, placeholder: 'mood', 'aria-label': 'Mood', list: 'moods' });
  const date = h('input', { type: 'date', value: day(post.at), 'aria-label': 'Date of this entry', title: 'Date of this entry' });
  /** The chosen day, keeping the time of day so entries from one day stay in order. */
  const chosen = () => {
    if (!date.value || date.value === day(post.at)) return post.at;
    const [y, m, d] = date.value.split('-').map(Number);
    const at = new Date(post.at);
    at.setFullYear(y, m - 1, d);
    return at.getTime();
  };
  const folder = h('input', { type: 'text', maxlength: 30, value: post.folder ?? '', placeholder: 'folder (optional)', 'aria-label': 'Folder', list: 'folders' });
  const folders = folderNames(await listPosts());
  const editor = await richEditor(post.html, { blocks: true });
  const read = () => ({ title: title.value.trim(), mood: mood.value.trim(), folder: folder.value.trim(), at: chosen(), html: editor.html() });
  let shown = read();                         // the boxes as last saved
  const first = JSON.stringify(shown);
  let stored = !isNew, stopped = false, timer = 0, queue = Promise.resolve();
  const note = h('span', { class: 'hint' }, 'saves by itself');
  const empty = () => !title.value.trim() && !editor.area.textContent.trim() && !editor.html().includes('<img') && !editor.html().includes('data-embed');
  const dirty = () => !stopped && JSON.stringify(read()) !== JSON.stringify(shown) && !(!stored && empty());

  /** What to save over the entry as it is now: another tab may have changed it. */
  function together(before) {
    const mine = read(), out = { ...mine };
    if (!before || !seen) return out;
    for (const key of Object.keys(mine)) {
      if (before[key] === seen[key] || before[key] === undefined) continue;     // not changed elsewhere
      if (mine[key] === shown[key]) out[key] = before[key];
      else if (key === 'html' && before.html !== mine.html) out.html = bothWritings(before.html, mine.html);
    }
    return out;
  }
  /** Put merged words into the boxes. */
  function fill(fields) {
    const mine = read();
    if (fields.title !== mine.title) title.value = fields.title;
    if (fields.mood !== mine.mood) mood.value = fields.mood;
    if (fields.folder !== mine.folder) folder.value = fields.folder;
    if (fields.at !== mine.at) { post = { ...post, at: fields.at }; date.value = day(fields.at); }
    if (fields.html !== mine.html) {
      renderRich(editor.area, fields.html);
      status('This entry also changed in another tab: both are kept ♡', true);
    }
  }

  function flush() {
    clearTimeout(timer);
    if (!dirty()) return queue;
    queue = queue.then(async () => {
      if (!dirty()) return;
      const before = await get('settings', post.id);
      fill(together(before));
      const sent = read();
      const next = { ...(before ?? post), ...sent };
      await savePost(post.id, next, before ? 'Edited a diary entry' : 'Wrote a diary entry');
      [seen, shown, stored] = [next, sent, true];
      note.textContent = 'saved ♡';
    }).catch((err) => {
      console.error(err);
      note.textContent = 'not saved!';
      status(err?.name === 'QuotaExceededError' ? '⚠ Not saved: this browser is out of space. Free some up, then press ✓ done' : '⚠ The entry could not be saved', true);
    });
    return queue;
  }
  const later = () => { note.textContent = 'writing…'; clearTimeout(timer); timer = setTimeout(flush, 1200); };
  for (const input of [title, mood, date, folder]) input.addEventListener('input', later);
  const watch = new MutationObserver(later);
  watch.observe(editor.area, { subtree: true, childList: true, characterData: true, attributes: true });
  const warn = (e) => { if (dirty()) { flush(); e.preventDefault(); } };
  addEventListener('beforeunload', warn);

  function stop() {
    stopped = true;
    clearTimeout(timer);
    watch.disconnect();
    removeEventListener('beforeunload', warn);
  }

  const el = h('article', { class: 'window post writing' },
    h('div', { class: 'titlebar' }, h('span', {}, isNew ? '✎ dear diary…' : '✎ writing')),
    h('div', { class: 'window-body' },
      title, h('div', { class: 'write-head' }, date, mood, folder, h('datalist', { id: 'moods' }, MOODS.map(m => h('option', { value: m }))), h('datalist', { id: 'folders' }, folders.map(f => h('option', { value: f })))),
      editor.el,
      h('div', { class: 'entry-buttons' }, note,
        h('button', { type: 'button', class: 'btn', onclick: () => done(false) }, isNew ? '× throw away' : '↺ undo my changes'),
        h('button', { type: 'button', class: 'btn primary', onclick: () => done(true) }, '✓ done'))));

  return {
    id: post.id, el, flush, stop,
    focus: () => (isNew ? title : editor.area).focus(),
    /** Has the saved entry been changed from outside (undo, another tab)? */
    changed: (found) => stored && !dirty() && (!found || ['title', 'mood', 'folder', 'at', 'html'].some(key => found[key] !== seen?.[key])),
    /** Back to how it was before she started. Returns false if she says no. */
    async throwAway() {
      if ((dirty() || JSON.stringify(shown) !== first) && !confirm(isNew ? 'Throw away what you just wrote?' : 'Put this entry back how it was?')) return false;
      stop();
      await queue;
      const before = await get('settings', post.id);
      if (before) await commit(isNew ? 'Threw an entry away' : 'Put an entry back', [{ store: 'settings', key: post.id, before, after: original && { ...original, comments: before.comments } }]);
      return true;
    },
    /** Save whatever is left. False if it could not be saved. */
    async save() {
      await flush();
      return !dirty();
    },
    /** Save whatever is left and finish. Returns false (and stays open) if saving failed. */
    async finish() {
      await flush();
      if (dirty()) return false;
      stop();
      return true;
    },
    get stored() { return stored; },
  };
}

function comments(post, redraw) {
  const name = h('input', { type: 'text', maxlength: 30, placeholder: 'name', 'aria-label': 'Your name' });
  const text = h('input', { type: 'text', maxlength: 300, placeholder: 'leave a comment…', 'aria-label': 'Comment' });
  // always add to the entry as saved now, so nothing written meanwhile is lost
  const change = async (label, edit) => {
    const latest = await get('settings', post.id);
    if (!latest) status('That entry is gone ♡', true);
    else await savePost(post.id, { ...latest, comments: edit(latest.comments) }, label);
    redraw();
  };
  return h('details', { class: 'comments', dataset: { post: post.id } },
    h('summary', {}, `♡ ${post.comments.length} comment${post.comments.length === 1 ? '' : 's'}`),
    post.comments.map(c => h('div', { class: 'comment' },
      h('p', {}, h('strong', {}, `${c.name}: `), c.text),
      h('button', { type: 'button', class: 'mini', title: 'Remove comment', 'aria-label': 'Remove comment',
        onclick: () => change('Removed a comment', list => list.filter(x => x.id !== c.id)) }, '×'))),
    h('form', { class: 'comment-form', onsubmit: (e) => {
      e.preventDefault();
      if (!text.value.trim()) return;
      play('pop');
      const added = { id: uid(), name: name.value.trim() || 'me', text: text.value.trim(), at: Date.now() };
      change('Left a comment', list => [...list, added]);
    } }, name, text, h('button', { class: 'btn small' }, 'send')));
}

/** The diary block. Returns { el, render }. */
export function diaryBlock({ onPin } = {}) {
  const feed = h('div', { class: 'feed' });
  const bar = h('div', { class: 'titlebar' }, h('span', {}, '✎ dear diary'));
  const PAGE = 10;
  let sorting = false, only = null, count = PAGE;    // organizer showing / the one entry picked there
  let writing = null;                                // the entry being written, if any

  /** False if what she is writing could not be saved, so it must stay open. */
  async function closeWriting() {
    if (!writing) return true;
    const card = writing;
    if (!await card.finish()) return false;
    if (writing === card) writing = null;
    return true;
  }
  async function write(post) {
    if (!await closeWriting()) return;
    sorting = false;
    const card = await writingCard(post ?? freshPost(), !post, {
      async done(keep) {
        if (keep) {
          if (!await card.finish()) return;
          if (card.stored) { play('page'); status(post ? 'Saved your entry ✿' : 'Posted to your diary ✿'); }
        } else if (!await card.throwAway()) return;
        if (writing === card) writing = null;
        card.el.remove();
        await render();
      },
    });
    writing = card;
    // it takes the old entry's place, or sits on top while new
    const old = post && feed.querySelector(`[data-entry="${CSS.escape(post.id)}"]`);
    if (old) old.replaceWith(card.el); else feed.prepend(card.el);
    await render();
    card.el.scrollIntoView({ block: 'nearest' });
    card.focus();
  }
  const tidy = organizer({
    open: async (post) => { if (!await closeWriting()) return; only = post.id; sorting = false; render().then(() => el.scrollIntoView({ block: 'start' })); },
    move: async (ids, name) => {
      const changes = [];
      for (const id of ids) {
        const before = await get('settings', id);
        if (before) changes.push({ store: 'settings', key: id, before, after: { ...before, folder: name } });
      }
      await commit(name ? `Moved to “${name}”` : 'Took out of folders', changes);
      status(name ? `Moved to “${name}” (Ctrl+Z to undo)` : 'Taken out of folders');
      render();
    },
    share: (posts) => shareDiaryDialog(posts, 'my diary'),
    remove: async (ids) => {
      if (!await closeWriting()) return;
      const changes = [];
      for (const id of ids) changes.push(...await postChanges(id, null));
      await commit(ids.length === 1 ? 'Deleted a diary entry' : `Deleted ${ids.length} diary entries`, changes);
      play('crumple');
      render();
    },
  });
  const organize = h('button', { class: 'btn organize-toggle', 'aria-pressed': 'false', onclick: async () => { if (!await closeWriting()) return; sorting = !sorting; only = null; render(); } }, '🗂 organize');
  const el = h('section', { class: 'diary' },
    h('div', { class: 'window diary-head' }, bar,
      h('div', { class: 'window-body' }, h('button', { class: 'btn primary', onclick: () => (writing ? writing.focus() : write(null)) }, '✎ write a new entry'),
        h('button', { class: 'btn', onclick: async () => {
          const posts = await listPosts();
          if (posts.length) shareDiaryDialog(posts, 'my diary');
          else status('Write an entry first ♡');
        } }, '💌 share diary'),
        organize)),
    feed);

  async function collage(post) {
    const page = await get('spreads', collageId(post.id));
    const open = () => { location.hash = `#/c/${post.id}`; };
    if (!page) return h('p', { class: 'collage-bar' }, h('button', { class: 'btn small', onclick: open }, '✂ add a collage page'));
    const width = Math.max(240, Math.min(660, feed.clientWidth - 40));
    const thumb = await spreadThumbnail(page, 0, width);
    thumb.classList.add('collage-thumb');
    Object.assign(thumb, { tabIndex: 0, title: 'Open this collage', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } });
    thumb.setAttribute('role', 'button');
    return h('div', {}, thumb, h('p', { class: 'collage-bar' },
      h('button', { class: 'btn small', onclick: open }, '✂ edit collage'),
      h('button', { class: 'btn small', onclick: async () => {
        if (!confirm('Take the collage off this entry? (You can undo with Ctrl+Z.)')) return;
        const latest = await get('spreads', page.id);
        if (latest) await commit('Removed a collage', [{ store: 'spreads', key: page.id, before: latest, after: null }]);
        play('crumple');
        render();
      } }, '× remove collage')));
  }

  async function entry(post) {
    const body = h('div', { class: 'rich post-body' });
    await renderRich(body, post.html, { embeds: 'play' });
    animate(body);
    return h('article', { class: 'window post', dataset: { entry: post.id } },
      h('div', { class: 'titlebar' }, h('span', {}, post.title || 'untitled ♡'),
        h('span', { class: 'win-tools' },
          h('button', { class: `mini pin-mini${post.pinned ? ' on' : ''}`, title: post.pinned ? 'Unpin this entry' : 'Pin this entry to the top of my pages', 'aria-label': post.pinned ? 'Unpin this entry' : 'Pin this entry', 'aria-pressed': String(Boolean(post.pinned)),
            onclick: async () => { if (await togglePin(post.id)) { play('pop'); await render(); onPin?.(); } } }, '📌'),
          h('button', { class: 'mini', title: 'Share this entry', 'aria-label': 'Share this entry', onclick: () => shareDiaryDialog([post], post.title || 'a diary entry') }, '💌'),
          h('button', { class: 'mini', title: 'Edit entry', 'aria-label': 'Edit entry', onclick: () => write(post) }, '✎'),
          h('button', { class: 'mini', title: 'Delete entry', 'aria-label': 'Delete entry', onclick: async () => {
            if (!confirm(`Delete "${post.title || 'this entry'}"? (It waits in the trash.)`)) return;
            post = (await get('settings', post.id)) ?? post;
            await savePost(post.id, null, 'Deleted a diary entry');
            play('crumple');
            render();
          } }, '×'))),
      h('div', { class: 'window-body' },
        h('p', { class: 'post-meta' }, when(post.at), post.mood && ` · mood: ${post.mood}`, post.folder && ` · 📁 ${post.folder}`),
        body,
        await collage(post),
        comments(post, render)));
  }

  async function render() {
    const open = new Set([...feed.querySelectorAll('details.comments[open]')].map(d => d.dataset.post));
    const posts = (await listPosts()).sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned));      // pinned ones rise to the top
    organize.textContent = sorting ? '✎ back to reading' : '🗂 organize';
    organize.setAttribute('aria-pressed', String(sorting));
    if (sorting) {
      if (feed.firstChild !== tidy.el) feed.replaceChildren(tidy.el);
      tidy.show(posts);
      return;
    }
    if (writing?.changed(posts.find(p => p.id === writing.id))) { writing.stop(); writing.el.remove(); writing = null; }
    if (only && !posts.some(p => p.id === only)) only = null;
    const shown = only ? posts.filter(p => p.id === only) : posts.slice(0, count);
    const parts = shown.length || writing ? await Promise.all(shown.map(p => (p.id === writing?.id ? writing.el : entry(p))))
      : [h('p', { class: 'window window-body hint' }, 'no entries yet ♡ your first page of thoughts goes here')];
    if (only) {
      parts.unshift(h('p', { class: 'org-back' },
        h('button', { class: 'btn', onclick: () => { only = null; sorting = true; render(); } }, '◀ back to the list'),
        h('button', { class: 'btn', onclick: () => { only = null; render(); } }, 'show all entries')));
    } else if (posts.length > count) {
      parts.push(h('p', { class: 'org-back' }, h('button', { class: 'btn', onclick: () => { count += PAGE; render(); } }, `show older entries (${posts.length - count} more)`)));
    }
    if (writing && !parts.includes(writing.el)) parts.unshift(writing.el);
    if (writing && writing.el.parentNode === feed) {
      // the card she is typing in is never moved, or the cursor would be lost
      for (const child of [...feed.children]) if (child !== writing.el) child.remove();
      const at = parts.indexOf(writing.el);
      writing.el.before(...parts.slice(0, at));
      feed.append(...parts.slice(at + 1));
    } else feed.replaceChildren(...parts);
    for (const d of feed.querySelectorAll('details.comments')) d.open = open.has(d.dataset.post);
  }

  async function canLeave() {
    return !writing || await writing.save() || confirm('What you just wrote could not be saved. Leave anyway and lose it?');
  }

  /** Show just this one entry (from the pinned shelf). */
  async function show(id) {
    if (!await closeWriting()) return;
    only = id; sorting = false;
    await render();
    el.scrollIntoView({ block: 'start' });
  }

  return { el, render, canLeave, show, close() { writing?.finish(); writing?.stop(); writing = null; } };
}
