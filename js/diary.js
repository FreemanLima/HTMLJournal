// The diary: blog entries under the shelf, newest first, each with comments.
// An entry is a record in the 'settings' store:
//   { id: 'post-…', kind: 'post', title, mood, at, html, comments: [{ id, name, text, at }] }

import { get, getAll } from './db.js';
import { commit } from './history.js';
import { trashChange } from './trash.js';
import { richEditor, renderRich } from './rich.js';
import { shareDiaryDialog } from './share.js';
import { animate } from './textfx.js';
import { collageId } from './journals.js';
import { spreadThumbnail } from './spreadview.js';
import { h, uid, clone, status } from './util.js';
import { play } from './sounds.js';

const MOODS = ['happy ♡', 'sleepy ☾', 'cozy ❀', 'excited ✦', 'in love ♥', 'silly :P', 'sad ☂', 'inspired ✿'];

export const listPosts = async () => (await getAll('settings')).filter(r => r.kind === 'post').sort((a, b) => b.at - a.at);

async function savePost(id, after, label) {
  const before = (await get('settings', id)) ?? null;
  const changes = [{ store: 'settings', key: id, before, after }];
  const page = after ? null : await get('spreads', collageId(id));    // deleting takes its collage too
  if (page) changes.push({ store: 'spreads', key: page.id, before: page, after: null });
  if (!after && before) {
    changes.push(trashChange('post', before.title || 'untitled ♡', [{ store: 'settings', record: before }, ...(page ? [{ store: 'spreads', record: page }] : [])]));
  }
  await commit(label, changes);
}

const when = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });

async function writeDialog(post, done) {
  const draft = post ? clone(post) : { id: `post-${uid()}`, kind: 'post', title: '', mood: '', at: Date.now(), html: '', comments: [] };
  const title = h('input', { type: 'text', maxlength: 80, value: draft.title, placeholder: 'title of this entry', 'aria-label': 'Title' });
  const mood = h('input', { type: 'text', maxlength: 30, value: draft.mood, placeholder: 'mood', 'aria-label': 'Mood', list: 'moods' });
  const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const date = h('input', { type: 'date', value: day(draft.at), 'aria-label': 'Date of this entry', title: 'Date of this entry' });
  /** The chosen day, keeping the time of day so entries from one day stay in order. */
  const chosen = () => {
    if (!date.value || date.value === day(draft.at)) return draft.at;
    const [y, m, d] = date.value.split('-').map(Number);
    const at = new Date(draft.at);
    at.setFullYear(y, m - 1, d);
    return at.getTime();
  };
  const editor = await richEditor(draft.html);
  const start = editor.html();
  const dirty = () => editor.html() !== start || title.value !== draft.title || mood.value !== draft.mood || chosen() !== draft.at;
  const leave = () => { if (!dirty() || confirm('Throw away what you just wrote?')) dlg.close(); };
  const dlg = h('dialog', { class: 'window dialog write-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, post ? '✎ edit entry' : '✎ dear diary…')),
    h('div', { class: 'window-body' },
      h('div', { class: 'write-head' }, title, date, mood, h('datalist', { id: 'moods' }, MOODS.map(m => h('option', { value: m })))),
      editor.el,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: leave }, 'Cancel'),
        h('button', { type: 'button', class: 'btn primary', onclick: async () => {
          const html = editor.html();
          if (!title.value.trim() && !editor.area.textContent.trim() && !html.includes('<img')) { editor.area.focus(); return; }
          await savePost(draft.id, { ...draft, at: chosen(), title: title.value.trim(), mood: mood.value.trim(), html }, post ? 'Edited a diary entry' : 'Wrote a diary entry');
          dlg.close();
          play('page');
          status(post ? 'Saved your entry ✿' : 'Posted to your diary ✿');
          done();
        } }, post ? 'save ♡' : 'post ♡'))));
  // Escape asks first (caught at keydown: some browsers ignore a second blocked "cancel")
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); leave(); } });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  const warn = (e) => { if (dirty()) e.preventDefault(); };      // closing or reloading the tab
  addEventListener('beforeunload', warn);
  dlg.addEventListener('close', () => { removeEventListener('beforeunload', warn); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
}

function comments(post, redraw) {
  const name = h('input', { type: 'text', maxlength: 30, placeholder: 'name', 'aria-label': 'Your name' });
  const text = h('input', { type: 'text', maxlength: 300, placeholder: 'leave a comment…', 'aria-label': 'Comment' });
  const change = async (label, list) => { await savePost(post.id, { ...post, comments: list }, label); redraw(); };
  return h('details', { class: 'comments', dataset: { post: post.id } },
    h('summary', {}, `♡ ${post.comments.length} comment${post.comments.length === 1 ? '' : 's'}`),
    post.comments.map(c => h('div', { class: 'comment' },
      h('p', {}, h('strong', {}, `${c.name}: `), c.text),
      h('button', { type: 'button', class: 'mini', title: 'Remove comment', 'aria-label': 'Remove comment',
        onclick: () => change('Removed a comment', post.comments.filter(x => x.id !== c.id)) }, '×'))),
    h('form', { class: 'comment-form', onsubmit: (e) => {
      e.preventDefault();
      if (!text.value.trim()) return;
      play('pop');
      change('Left a comment', [...post.comments, { id: uid(), name: name.value.trim() || 'me', text: text.value.trim(), at: Date.now() }]);
    } }, name, text, h('button', { class: 'btn small' }, 'send')));
}

/** The diary block. Returns { el, render }. */
export function diaryBlock() {
  const feed = h('div', { class: 'feed' });
  const bar = h('div', { class: 'titlebar' }, h('span', {}, '✎ dear diary'));
  const el = h('section', { class: 'diary' },
    h('div', { class: 'window diary-head' }, bar,
      h('div', { class: 'window-body' }, h('button', { class: 'btn primary', onclick: () => writeDialog(null, render) }, '✎ write a new entry'),
        h('button', { class: 'btn', onclick: async () => {
          const posts = await listPosts();
          if (posts.length) shareDiaryDialog(posts, 'my diary');
          else status('Write an entry first ♡');
        } }, '💌 share diary'))),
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
        await commit('Removed a collage', [{ store: 'spreads', key: page.id, before: page, after: null }]);
        play('crumple');
        render();
      } }, '× remove collage')));
  }

  async function entry(post) {
    const body = h('div', { class: 'rich post-body' });
    await renderRich(body, post.html);
    animate(body);
    return h('article', { class: 'window post' },
      h('div', { class: 'titlebar' }, h('span', {}, post.title || 'untitled ♡'),
        h('span', { class: 'win-tools' },
          h('button', { class: 'mini', title: 'Share this entry', 'aria-label': 'Share this entry', onclick: () => shareDiaryDialog([post], post.title || 'a diary entry') }, '💌'),
          h('button', { class: 'mini', title: 'Edit entry', 'aria-label': 'Edit entry', onclick: () => writeDialog(post, render) }, '✎'),
          h('button', { class: 'mini', title: 'Delete entry', 'aria-label': 'Delete entry', onclick: async () => {
            if (!confirm(`Delete "${post.title || 'this entry'}"? (It waits in the trash.)`)) return;
            await savePost(post.id, null, 'Deleted a diary entry');
            play('crumple');
            render();
          } }, '×'))),
      h('div', { class: 'window-body' },
        h('p', { class: 'post-meta' }, when(post.at), post.mood && ` · mood: ${post.mood}`),
        body,
        await collage(post),
        comments(post, render)));
  }

  async function render() {
    const open = new Set([...feed.querySelectorAll('details[open]')].map(d => d.dataset.post));
    const posts = await listPosts();
    feed.replaceChildren(...(posts.length ? await Promise.all(posts.map(entry))
      : [h('p', { class: 'window window-body hint' }, 'no entries yet ♡ your first page of thoughts goes here')]));
    for (const d of feed.querySelectorAll('details')) d.open = open.has(d.dataset.post);
  }

  return { el, render };
}
