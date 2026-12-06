// Spread editor: two pages, a library of scraps, and glue.

import { glider, wheelFactor, wheelPixels } from './glide.js';
import {
  getJournal, getSpreads, getCollage, collageId, addSpread, deleteSpread, saveSpread,
  SPREAD_W, SPREAD_H, PAGE_W, SPINE_W, getCover, sheetWidth, inkOn,
} from './journals.js';
import { importFiles, listAssets, assetURL, getAsset, removeAsset, hiddenPresets, setPresetHidden, skippedNote } from './assets.js';
import { EFFECTS as TEXT_FX, symbolPicker } from './textfx.js';
import { get } from './db.js';
import { PAPERS, isAssetPaper } from './papers.js';
import { canUndo, canRedo, nextUndoLabel, nextRedoLabel, onHistoryChange } from './history.js';
import { h, uid, clone, rand, clamp, status, isTyping } from './util.js';
import { settings } from './settings.js';
import { allFonts, fontCSS } from './fonts.js';
import { openCutTool } from './cut.js';
import { TAPES, TAPE_WIDTH, TAPE_LENGTH, TAPE_OPACITY, ENDS, newTape, tapeSource, styleTape, tapeClip } from './tape.js';
import { STICKER_SHEETS, presetURL, presetAsset, openStickerMaker } from './stickers.js';
import { PENS, INKS, canExtend, spreadStrokes, doodleFrom, ghostStroke } from './doodle.js';
import { FRAMES, EFFECTS, bareSize, setFrame } from './effects.js';
import { HINGES, newPocket, newCard, isOver, openPocket } from './pockets.js';
import { turnPage } from './turn.js';
import { showClosedCover } from './opening.js';
import { play, playFor } from './sounds.js';
import { spreadSkeleton, paperSheet, placeItem, itemElement, clampToSpread, overhang } from './spreadview.js';
import { JUNK_MIME, assetFromDrop, assetFromPaste, hasJar } from './junk.js';

const ASSET_MIME = 'application/x-journal-asset';
const GLUE_SIZE = 320;   // longest side of a freshly glued photo, in spread units
const STICKER_SIZE = 170;
const PRESET_MIME = 'application/x-journal-sticker';
const TAPE_MIME = 'application/x-journal-tape';
const isStickerKind = (kind) => kind === 'sticker' || kind === 'sticker-preset';

// What the next strip of tape will look like (kept while the app is open).
const tapeStyle = { pattern: 'preset:gingham', end: 'torn', h: TAPE_WIDTH, opacity: TAPE_OPACITY };

const tilt = () => { const t = settings().defaults.tilt; return rand(-t, t); };

export async function mountEditor(root, route, { go }) {
  const isCollage = !!route.postId;          // the collage page of a diary entry
  const post = isCollage ? await get('settings', route.postId) : null;
  let journal = isCollage
    ? post && { id: 'diary', title: post.title || 'diary collage', cover: '#ff8fbf', spreadIds: [collageId(post.id)] }
    : await getJournal(route.journalId);
  if (!journal) { go('#/'); return null; }
  const isCover = !!route.cover;
  const isSingle = isCover || isCollage;     // one sheet: nothing to flip, add or delete
  if (!isSingle) await showClosedCover(journal).catch(err => console.warn('Could not show the cover', err));   // up first, so the pages never peek out before it opens
  const loadSheets = async () => (isCover ? [await getCover(journal)] : isCollage ? [await getCollage(post.id)] : getSpreads(journal));
  let spreads = await loadSheets();
  const sheetW = sheetWidth(spreads[0]);
  let idx = 0;
  let spread = null;          // working copy of the current spread
  let selectedId = null;
  const group = new Set();    // several pieces picked up with the rectangle
  let selecting = false;      // the select tool is out
  let scale = 1;
  const cam = { z: 1, x: 0, y: 0 };   // her zoom and pan on top of the fitted size
  let libraryKind = 'photo';
  let armedTape = null;       // pattern she is laying down by dragging
  let doodling = false;       // the pen is out
  const openFlaps = new Set(); // flaps currently swung open (not saved)
  let doodleId = null;        // the piece this pen session is adding to
  const pen = { pen: 'pen', color: '#ff4f9a', size: 5 };

  // ---------- DOM ----------
  const sk = spreadSkeleton(isCover ? 'cover' : undefined);
  sk.el.style.setProperty('--cover', journal.cover);
  const { pageL, pageR, itemsLayer } = sk;
  const spreadEl = sk.el;
  if (isCollage) spreadEl.classList.add('collage');
  const emptyHint = h('div', { class: 'empty-hint' }, settings().text.emptyHint);
  itemsLayer.before(emptyHint);
  // Selection box + handles live above the items, outside their clip, so they're
  // always grabbable even when a piece hangs off the page.
  const selBox = h('div', { class: 'selbox', hidden: true },
    h('span', { class: 'handle handle-rot', title: 'Drag to rotate (Shift snaps)' }, '↻'),
    ['tl', 'tr', 'bl', 'br'].map(c => h('span', { class: `handle handle-scale handle-${c}`, title: 'Drag to resize' })),
    ['l', 'r', 't', 'b'].map(c => h('span', { class: `handle handle-side handle-${c}`, dataset: { side: c }, title: c === 'l' || c === 'r' ? 'Drag to make wider or narrower' : 'Drag to make taller or shorter' })));
  const selLayer = h('div', { class: 'sel-layer' }, selBox);
  spreadEl.append(selLayer);
  const menu = h('div', { class: 'float-menu window', hidden: true, role: 'toolbar', 'aria-label': 'Selected piece' });
  const zoomLabel = h('button', { class: 'btn small zoom-level', title: 'Back to the whole page (Ctrl+0)', onclick: () => zoomTo(1) }, '100%');
  const focusBtn = h('button', { class: 'btn small focus-toggle', title: 'Just you and the pages', onclick: () => setFocus(!focused()) }, '⛶ focus');
  const zoomBar = h('div', { class: 'zoom-bar window', role: 'toolbar', 'aria-label': 'Zoom and focus' },
    h('span', { class: 'focus-only' },
      !isSingle && [h('button', { class: 'btn small', title: 'Previous spread', onclick: () => flip(-1) }, '◀'),
        h('button', { class: 'btn small', title: 'Next spread', onclick: () => flip(1) }, '▶')],
      h('button', { class: 'btn small', onclick: () => addText() }, '✎ text'),
      h('button', { class: 'btn small', onclick: () => setDoodling(!doodling) }, '🖊 doodle'),
      h('button', { class: 'btn small', title: 'Undo', onclick: () => dispatchEvent(new Event('journal:undo')) }, '↶')),
    h('button', { class: 'btn small', title: 'Zoom out (Ctrl + scroll)', 'aria-label': 'Zoom out', onclick: () => zoomBy(1 / 1.25) }, '−'),
    zoomLabel,
    h('button', { class: 'btn small', title: 'Zoom in (Ctrl + scroll)', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.25) }, '+'),
    focusBtn);
  // pressing a writing tool must not take the cursor out of the words
  menu.addEventListener('mousedown', (e) => { if (menu.classList.contains('writing') && !e.target.closest('select, input')) e.preventDefault(); });
  const stage = h('div', { class: 'stage' }, spreadEl, menu, zoomBar);

  const navLabel = h('span', { class: 'nav-label' });
  const prevBtn = h('button', { class: 'btn', title: 'Previous spread (←)', onclick: () => flip(-1) }, '◀');
  const nextBtn = h('button', { class: 'btn', title: 'Next spread (→)', onclick: () => flip(1) }, '▶');
  const undoBtn = h('button', { class: 'btn', onclick: () => dispatchEvent(new Event('journal:undo')) }, '↶ undo');
  const redoBtn = h('button', { class: 'btn', onclick: () => dispatchEvent(new Event('journal:redo')) }, '↷ redo');

  const paperSelect = (side, name = `${side} page`) => {
    const sel = h('select', { title: `${name} paper`, onchange: () => setPaper(side, sel.value) },
      isCover && h('option', { value: 'cover' }, 'cover color'),
      h('option', { value: '__color', disabled: true, hidden: true }, 'my color'),
      PAPERS.map(p => h('option', { value: p.key }, p.label)),
      h('option', { value: '__asset', disabled: true, hidden: true }, 'my texture'));
    return sel;
  };
  const paperL = paperSelect('left', isCover ? 'back cover' : undefined);
  const paperR = paperSelect('right', isCover ? 'front cover' : undefined);
  const paperS = isCover ? paperSelect('spine', 'spine') : null;
  const partPick = (label, side, sel) => h('label', { class: 'paper-pick' }, label, sel,
    h('input', { type: 'color', value: journal.cover, title: `${label}: any color`, onchange: (e) => setPaper(side, `color:${e.target.value}`) }));

  const selTools = h('div', { class: 'sel-tools' });

  const toolbar = h('header', { class: 'toolbar window' },
    h('div', { class: 'toolbar-row' },
      h('button', { class: 'btn', onclick: () => go('#/') }, isCollage ? '⌂ back to diary' : '⌂ shelf'),
      h('strong', { class: 'journal-title', style: { '--cover': journal.cover } }, journal.title),
      !isCollage && [h('button', { class: 'btn', title: 'See every page at once', onclick: () => go(`#/j/${journal.id}/map`) }, '❖ map'),
        h('button', { class: 'btn', onclick: () => go(isCover ? `#/j/${journal.id}` : `#/j/${journal.id}/cover`) }, isCover ? '✎ pages' : '♡ cover')],
      h('span', { class: 'sep' }),
      !isSingle && [prevBtn, navLabel, nextBtn,
        h('button', { class: 'btn', title: 'Add a spread after this one', onclick: onAddSpread }, '+ spread'),
        h('button', { class: 'btn', title: 'Delete this spread', onclick: onDeleteSpread }, '✂ spread')],
      isCover && h('span', { class: 'nav-label' }, 'back · spine · front'),
      h('span', { class: 'sep' }),
      undoBtn, redoBtn,
      h('span', { class: 'sep' }),
      h('button', { class: 'btn select-tool', title: 'Drag a rectangle around pieces to move them together', onclick: () => setSelecting(!selecting) }, '⬚ select'),
      h('button', { class: 'btn', onclick: addText }, '✎ text'),
      h('button', { class: 'btn', title: 'Draw on the page', onclick: () => setDoodling(!doodling) }, '🖊 doodle'),
      h('button', { class: 'btn', title: 'An envelope that keeps pieces inside', onclick: () => addPiece(newPocket, 'Added an envelope') }, '✉ pocket'),
      h('button', { class: 'btn', title: 'A paper flap that lifts to show what is underneath', onclick: () => addPiece(newCard, 'Added a flap') }, '❏ flap'),
      isCover ? [partPick('back', 'left', paperL), partPick('spine', 'spine', paperS), partPick('front', 'right', paperR)]
        : h('label', { class: 'paper-pick' }, 'paper', paperL, paperR),
    ),
    selTools,
  );

  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true,
    onchange: async () => {
      const files = [...fileInput.files];
      fileInput.value = '';
      if (libraryKind === 'tape') {
        const added = await importFiles(files, 'tape', 600);
        sayAdded(`Made ${added.length} new tape${added.length === 1 ? '' : 's'} ✿`, added);
        renderLibrary();
        return;
      }
      if (libraryKind !== 'sticker') { await doImport(files, libraryKind); return; }
      // Stickers tab: import the picture, then turn it into a sticker straight away.
      for (const a of await doImport(files, 'photo')) await openStickerMaker(a);
      renderLibrary();
    } });
  const libGrid = h('div', { class: 'lib-grid' });
  const tabBtn = (kind, label) => h('button', { class: 'tab', dataset: { kind }, onclick: () => { libraryKind = kind; renderLibrary(); } }, label);
  const dispenser = buildDispenser();
  const library = h('aside', { class: 'library window' },
    h('div', { class: 'titlebar' }, h('span', { class: 'lib-title' }, settings().text.libraryTitle)),
    h('div', { class: 'window-body' },
      h('div', { class: 'tabs' }, tabBtn('photo', 'photos'), tabBtn('texture', 'textures'), tabBtn('junk', 'web junk'), tabBtn('sticker', 'stickers'), tabBtn('tape', 'tape')),
      h('button', { class: 'btn import-btn', onclick: () => fileInput.click() }, '⇪ import…'),
      fileInput,
      dispenser.el,
      libGrid,
      h('p', { class: 'hint lib-hint' }),
    ),
  );

  const view = h('main', { class: 'editor-view' }, toolbar, library, stage);
  root.append(view);

  const dropX = () => (isCover ? PAGE_W + SPINE_W + PAGE_W / 2 : SPREAD_W / 2);

  // ---------- layout / scaling ----------
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  function fit() {
    const pad = 36;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const ov = overhang();   // leave room for pieces hanging off the edge
    scale = fitScale() * cam.z;
    // she can pan only as far as the page sticks out
    const room = (size, space) => (size > space ? (size - space) / 2 + pad : 0);
    const rx = room(sheetW * scale, sw), ry = room(SPREAD_H * scale, sh);
    cam.x = clamp(cam.x, -rx, rx);
    cam.y = clamp(cam.y, -ry, ry);
    spreadEl.style.transform = `scale(${scale})`;
    spreadEl.style.left = `${(sw - sheetW * scale) / 2 + cam.x}px`;
    spreadEl.style.top = `${(sh - SPREAD_H * scale) / 2 + cam.y}px`;
    zoomLabel.textContent = `${Math.round(cam.z * 100)}%`;
    spreadEl.style.setProperty('--inv', 1 / scale);
    if (spread) positionMenu();
  }

  function fitScale() {
    const pad = focused() ? 14 : 36;
    const ov = overhang();
    return Math.max(0.1, Math.min((stage.clientWidth - pad * 2) / (sheetW + ov * 2), (stage.clientHeight - pad * 2) / (SPREAD_H + ov * 2)));
  }

  // ---------- zoom & focus ----------
  let goal = null;
  const glide = glider((part) => {
    if (!goal) return false;
    const done = part === 1 || Math.abs(Math.log(goal.z / cam.z)) < 0.002;
    const z = done ? goal.z : cam.z * (goal.z / cam.z) ** part;
    const k = z / cam.z;                       // the spot under the pointer stays put
    cam.x = goal.x - (goal.x - cam.x) * k;
    cam.y = goal.y - (goal.y - cam.y) * k;
    cam.z = z;
    fit();
    if (done) goal = null;
    return !done;
  });
  /** x, y: the spot to zoom around, measured from the middle of the desk. */
  function zoomTo(z, x = 0, y = 0) { goal = { z: clamp(z, 1, 5), x, y }; glide.start(); }
  const zoomBy = (f, x, y) => zoomTo((goal?.z ?? cam.z) * f, x, y);

  const focused = () => document.body.classList.contains('focusing');
  function setFocus(on) {
    const before = scale;
    document.body.classList.toggle('focusing', on);
    focusBtn.textContent = on ? '✕ leave focus' : '⛶ focus';
    cam.x = cam.y = 0;
    cam.z = before / fitScale();               // start from the size she was seeing, then glide
    fit();
    goal = { z: 1, x: 0, y: 0 };
    glide.start();
  }

  function toSpread(clientX, clientY) {
    const r = spreadEl.getBoundingClientRect();
    return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
  }

  // ---------- spreads ----------
  async function showSpread(i) {
    await endEditing?.();
    const next = clamp(i, 0, spreads.length - 1);
    // turn the page only when moving between two spreads that are already showing
    const dir = spread && !isSingle && spreads[next].id !== spread.id ? Math.sign(next - idx) || 1 : 0;
    idx = next;
    spread = clone(spreads[idx]);
    selectedId = null;
    group.clear();
    doodleId = null;
    openFlaps.clear();
    if (dir) { play('page'); await turnPage(spreadEl, dir, renderSpread); }
    else await renderSpread();
    updateNav();
  }

  function setHashFor(i) {
    if (isSingle) { showSpread(0); return; }
    const hash = `#/j/${journal.id}/${i + 1}`;
    if (location.hash === hash) showSpread(i);
    else location.hash = hash;
  }

  function flip(d) {
    const i = idx + d;
    if (i < 0 || i >= spreads.length) return;
    setHashFor(i);
  }

  function updateNav() {
    navLabel.textContent = `spread ${idx + 1} / ${spreads.length}`;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === spreads.length - 1;
    undoBtn.disabled = !canUndo();
    redoBtn.disabled = !canRedo();
    undoBtn.title = canUndo() ? `Undo: ${nextUndoLabel()} (Ctrl+Z)` : 'Nothing to undo';
    redoBtn.title = canRedo() ? `Redo: ${nextRedoLabel()} (Ctrl+Y)` : 'Nothing to redo';
  }
  const offHistory = onHistoryChange(updateNav);

  async function onAddSpread() {
    const res = await addSpread(journal, idx);
    if (!res) { go('#/'); return; }
    journal = res.journal;
    spreads = await loadSheets();
    status('Added a new spread ✿');
    setHashFor(journal.spreadIds.indexOf(res.spread.id));
  }

  async function onDeleteSpread() {
    if (spreads.length === 1) { status('A journal needs at least one spread'); return; }
    if (spread.items.length && !confirm('Delete this spread and everything glued on it? (It waits in the trash.)')) return;
    const after = await deleteSpread(journal, spreads[idx]);
    if (!after) { go('#/'); return; }
    journal = after;
    spreads = await loadSheets();
    status('Deleted the spread (Ctrl+Z to undo)');
    setHashFor(Math.min(idx, spreads.length - 1));
  }

  /** Save the working spread as one undoable step. */
  async function persist(before, label) {
    playFor(label);
    const mine = clone(spread);
    const res = await saveSpread(before, mine, label);
    if (res.gone) {
      status('⚠ This page was deleted in another tab, so that change was not saved', true);
      afterHistory({ changes: [] });
      return;
    }
    const n = spreads.findIndex(s => s.id === res.spread.id);
    if (n >= 0) spreads[n] = clone(res.spread);
    // work from another tab came in with the save: show it, unless she has moved on
    if (JSON.stringify(res.spread) !== JSON.stringify(mine) && JSON.stringify(spread) === JSON.stringify(mine)) {
      spread = clone(res.spread);
      await renderSpread();
    }
    if (res.saved) status(label);
  }

  /** Run a mutation on the working spread and save it. */
  async function mutate(label, fn) {
    const before = clone(spread);
    fn(spread);
    await renderSpread();
    await persist(before, label);
  }

  // ---------- papers ----------
  async function applyPapers() {
    await paperSheet(sk, spread);
    for (const [sel, side] of [[paperL, 'left'], [paperR, 'right'], [paperS, 'spine']]) {
      const paper = spread.papers[side];
      if (sel) sel.value = isAssetPaper(paper) ? '__asset' : paper.startsWith('color:') ? '__color' : paper;
    }
  }

  function setPaper(side, paper) {
    return mutate(`Changed ${side} paper`, s => { s.papers[side] = paper; });
  }

  // ---------- rendering ----------
  async function renderSpread() {
    await applyPapers();
    if (!isCover) {
      pageL.querySelector('.page-num').textContent = idx * 2 + 1;
      pageR.querySelector('.page-num').textContent = idx * 2 + 2;
    }
    emptyHint.hidden = isCover || spread.items.length > 0;
    spreadEl.style.setProperty('--overhang', overhang());
    const els = await Promise.all(spread.items.map(itemEl));
    for (const el of els) el.classList.toggle('open', openFlaps.has(el.dataset.id));
    els.forEach((el, i) => reachable(el, spread.items[i]));
    const active = document.activeElement;
    const had = active?.parentNode === itemsLayer ? active.dataset.id : null;
    itemsLayer.replaceChildren(...els);
    renderSelection();
    if (had) {                         // the keyboard stays on the piece it was on
      restoring = true;
      elFor(selectedId ?? had)?.focus({ preventScroll: true });
      restoring = false;
    }
  }

  /** Let Tab walk from piece to piece: arriving on one picks it up. */
  let restoring = false;
  function reachable(el, item) {
    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', item.type === 'text' ? `writing: ${item.text.slice(0, 60)}`
      : { image: item.sticker ? 'sticker' : 'photo', tape: 'tape', pocket: 'envelope', card: 'flap', doodle: 'doodle' }[item.type] ?? 'piece');
    el.addEventListener('focus', () => {
      if (!restoring && el.matches(':focus-visible') && selectedId !== item.id && !group.has(item.id)) select(item.id);
    });
  }

  function place(el, item) {
    if (el) placeItem(el, item);
    if (item.id === selectedId) placeSelBox(item, el);
  }

  /** Match the selection box to an item (same center, size and rotation). */
  function placeSelBox(item, el = elFor(item.id)) {
    if (!el) return;
    selBox.style.transform = el.style.transform;
    selBox.style.width = `${el.offsetWidth}px`;
    selBox.style.height = `${el.offsetHeight}px`;
    selBox.dataset.type = item.type;
    positionMenu();
  }

  const itemEl = itemElement;

  const elFor = (id) => itemsLayer.querySelector(`.item[data-id="${CSS.escape(id)}"]`);
  const findItem = (id) => spread.items.find(i => i.id === id);
  const selected = () => (selectedId ? findItem(selectedId) : null);

  function select(id) {
    selectedId = id;
    group.clear();
    renderSelection();
    if (id && findItem(id)?.type === 'tape' && libraryKind !== 'tape') { libraryKind = 'tape'; renderLibrary(); }
  }

  function renderSelection() {
    if (selectedId) group.clear();
    for (const id of group) if (!findItem(id)) group.delete(id);
    for (const el of itemsLayer.children) {
      el.classList.toggle('selected', el.dataset.id === selectedId);
      el.classList.toggle('grouped', group.has(el.dataset.id));
    }
    const item = selected();
    selBox.hidden = !item;
    if (item) placeSelBox(item);
    dispenser.sync();
    menu.hidden = !item || !!armedTape || doodling;
    if (armedTape) { selTools.replaceChildren(...tapingTools()); return; }
    if (doodling) { selTools.replaceChildren(...penTools()); return; }
    if (!item && group.size) { renderGroupMenu(); return; }
    if (!item) {
      selTools.replaceChildren(h('span', { class: 'hint' }, selecting ? 'drag a rectangle around the pieces you want · Esc to put the tool away' : 'click a piece to pick it up · drag across empty paper to pick up several'));
      return;
    }
    selTools.replaceChildren(h('span', { class: 'hint' }, 'drag to move · corners resize · ↻ rotates · scroll resizes, Shift+scroll rotates'));
    const act = (icon, label, title, onclick) => h('button', { class: 'btn small', title, onclick }, h('b', {}, icon), label);
    const pocket = item.type !== 'pocket' && [...spread.items].reverse().find(p => p.type === 'pocket' && isOver(p, item));
    const actions = [
      pocket && act('✉', 'tuck in', 'Slip it into the envelope', () => tuckIn(item, pocket)),
      item.type === 'pocket' && act('✉', 'open', 'Look inside', () => lookInside(item)),
      item.flap && act('↺', openFlaps.has(item.id) ? 'close' : 'lift', 'Open or close the flap (or just click it)', () => toggleFlap(item.id)),
      item.type === 'text' && act('✎', 'edit', 'Change the words', () => editText(item.id)),
      item.type === 'image' && act('✂', 'cut', 'Cut a shape out of this photo', () => cutItem(item)),
      item.type === 'image' && !item.sticker && act('✿', 'sticker', 'Turn it into a sticker with a die-cut border', () => stickerItem(item)),
      item.type === 'tape' && (item.end ?? 'torn') === 'torn' && act('⌇', 're-tear', 'Tear the ends again', () => mutate('Tore new ends', () => { item.seed += 1; })),
      act('⬆', 'front', 'Bring forward (])', () => layer(1)),
      act('⬇', 'back', 'Send backward ([)', () => layer(-1)),
      act('⧉', 'copy', 'Duplicate (Ctrl+D)', duplicate),
      act('⟂', 'straight', 'Straighten', () => mutate('Straightened', () => { item.rot = 0; })),
      act('✕', 'unstick', 'Unstick (Delete)', removeSelected),
    ];
    const extras = [];
    if (item.type === 'pocket' || item.type === 'card') {
      const color = h('input', { type: 'color', value: item.color, title: 'Paper color',
        onchange: () => mutate('Changed paper color', () => { item.color = color.value; }) });
      extras.push(color);
    }
    if (item.type === 'card') {
      const label = h('input', { type: 'text', value: item.label, maxlength: 40, title: 'Writing on the flap', placeholder: 'writing on the flap',
        onchange: () => mutate('Wrote on a flap', () => { item.label = label.value; }) });
      extras.push(label);
    }
    if (item.type !== 'pocket') {
      const hinge = h('select', { title: 'Flap', 'aria-label': 'Flap', onchange: () => mutate('Changed flap', () => {
        openFlaps.delete(item.id);
        if (hinge.value) item.flap = hinge.value; else delete item.flap;
      }) }, h('option', { value: '' }, 'not a flap'),
        Object.entries(HINGES).map(([key, text]) => h('option', { value: key, selected: key === item.flap }, text)));
      extras.push(hinge);
    }
    if (item.type === 'image') {
      const choose = (title, none, options, value, apply) => {
        const sel = h('select', { title, 'aria-label': title, onchange: () => apply(sel.value) },
          h('option', { value: '' }, none),
          Object.entries(options).map(([key, o]) => h('option', { value: key, selected: key === value }, o.label)));
        return sel;
      };
      if (!item.sticker) extras.push(choose('Frame', 'no frame', FRAMES, item.frame, (v) => mutate('Changed frame', () => { setFrame(item, v); })));
      extras.push(choose('Photo effect', 'no effect', EFFECTS, item.effect, (v) => mutate('Changed effect', () => {
        if (v) item.effect = v; else delete item.effect;
      })));
    }
    if (item.type === 'text') {
      const fontSel = h('select', { title: 'Font', onchange: () => mutate('Changed font', () => { item.font = fontSel.value; }) },
        allFonts().map(f => h('option', { value: f.key, selected: f.key === item.font, style: { fontFamily: f.css } }, f.label)));
      const color = h('input', { type: 'color', value: item.color, title: 'Ink color',
        onchange: () => mutate('Changed ink color', () => { item.color = color.value; }) });
      extras.push(fontSel, color,
        slider('size', 12, 200, Math.round(item.size), (v) => { item.size = v; place(elFor(item.id), item); }, 'Changed text size'));
    }
    if (item.type === 'image' || item.type === 'doodle') {
      extras.push(slider('see-through', 10, 100, Math.round((item.opacity ?? 1) * 100), (v) => { item.opacity = v / 100; place(elFor(item.id), item); }, 'Changed opacity'));
    }
    if (item.type === 'tape') extras.push(h('span', { class: 'hint' }, 'ends, pattern & width: tape tab ←'));
    menu.replaceChildren(
      h('div', { class: 'float-row' }, actions.filter(Boolean)),
      extras.length ? h('div', { class: 'float-row' }, extras) : '',
      item.type === 'text' ? h('div', { class: 'float-row' }, textStyles(item)) : '');
    positionMenu();
  }

  /** Bold, alignment, background, edges, moving effects and symbols for a text piece. */
  function textStyles(item) {
    const change = (label, fn) => mutate(label, fn);
    const toggle = (key, face, title) => h('button', { type: 'button', class: `btn small${item[key] ? ' on' : ''}`, title, 'aria-label': title,
      onclick: () => change(`Changed ${title.toLowerCase()}`, () => { if (item[key]) delete item[key]; else item[key] = true; }) }, face);
    const choose = (key, title, none, options) => h('select', { title, 'aria-label': title,
      onchange: (e) => change(`Changed ${title.toLowerCase()}`, () => { if (e.target.value) item[key] = e.target.value; else delete item[key]; }) },
      h('option', { value: '' }, none), options.map(([value, text]) => h('option', { value, selected: String(item[key] ?? '') === value }, text)));
    const bg = h('input', { type: 'color', value: item.bg ?? '#fff3a8', title: 'Background color', 'aria-label': 'Background color',
      onchange: () => change('Changed text background', () => { item.bg = bg.value; }) });
    return [
      toggle('bold', h('b', {}, 'B'), 'Bold'), toggle('italic', h('i', {}, 'I'), 'Italic'), toggle('underline', h('u', {}, 'U'), 'Underline'),
      choose('align', 'Alignment', 'left', [['center', 'center'], ['right', 'right']]),
      choose('spacing', 'Line spacing', 'normal lines', [['0.9', 'tight'], ['1.5', 'roomy'], ['2', 'double']]),
      choose('edge', 'Edge', 'no edge', [['outline', 'white outline'], ['shadow', 'shadow']]),
      choose('fx', 'Effect', 'no effect', TEXT_FX),
      h('label', { class: 'text-bg' }, 'back', bg),
      item.bg && h('button', { type: 'button', class: 'btn small', onclick: () => change('Removed text background', () => { delete item.bg; }) }, 'clear back'),
      h('button', { type: 'button', class: 'btn small', onclick: () => symbolDialog(item) }, '♡ symbols'),
    ];
  }

  function symbolDialog(item) {
    const picker = symbolPicker((s) => { dlg.close(); mutate('Added a symbol', () => { item.text += ` ${s}`; delete item.bind; }); });
    picker.hidden = false;
    const dlg = h('dialog', { class: 'window dialog symbol-dialog' },
      h('div', { class: 'titlebar' }, h('span', {}, '♡ add a symbol')),
      h('div', { class: 'window-body' }, picker, h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'close'))));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  // ---------- several pieces at once ----------
  const groupItems = () => spread.items.filter(i => group.has(i.id));

  function renderGroupMenu() {
    selTools.replaceChildren(h('span', { class: 'hint' }, `${group.size} pieces picked up · drag any of them to move them all · arrows nudge`));
    const act = (icon, label, onclick) => h('button', { class: 'btn small', onclick }, h('b', {}, icon), label);
    menu.hidden = false;
    menu.replaceChildren(h('div', { class: 'float-row' },
      act('⬆', 'front', () => restack(true)), act('⬇', 'back', () => restack(false)),
      act('⧉', 'copy', duplicateGroup), act('✕', 'unstick', removeGroup), act('✓', 'done', () => select(null))));
    positionMenu();
  }

  function restack(front) {
    return mutate(front ? 'Brought forward' : 'Sent backward', s => {
      const picked = s.items.filter(i => group.has(i.id)), rest = s.items.filter(i => !group.has(i.id));
      s.items = front ? [...rest, ...picked] : [...picked, ...rest];
    });
  }

  function duplicateGroup() {
    const copies = groupItems().map(i => ({ ...clone(i), id: uid(), x: i.x + 28, y: i.y + 28 }));
    group.clear();
    for (const c of copies) group.add(c.id);
    return mutate('Duplicated', s => { s.items.push(...copies); });
  }

  function removeGroup() {
    const ids = new Set(group);
    group.clear();
    return mutate('Unstuck several pieces', s => { s.items = s.items.filter(i => !ids.has(i.id)); });
  }

  function setSelecting(on) {
    if (on && armedTape) armTape(null);
    if (on) setDoodling(false);
    selecting = on;
    stage.classList.toggle('selecting', on);
    toolbar.querySelector('.select-tool').classList.toggle('on', on);
    if (!on) group.clear();
    renderSelection();
  }

  let band = null;    // the rectangle being dragged
  function startBand(e) {
    const box = h('div', { class: 'rubber' });
    band = { x: e.clientX, y: e.clientY, box, moved: false, add: e.shiftKey ? [...group] : [] };
    try { stage.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  }
  function moveBand(e) {
    if (!band) return;
    if (!band.moved && Math.hypot(e.clientX - band.x, e.clientY - band.y) < 4) return;
    if (!band.moved) { band.moved = true; stage.append(band.box); }
    const s = stage.getBoundingClientRect();
    const r = { left: Math.min(band.x, e.clientX), top: Math.min(band.y, e.clientY), right: Math.max(band.x, e.clientX), bottom: Math.max(band.y, e.clientY) };
    Object.assign(band.box.style, { left: `${r.left - s.left}px`, top: `${r.top - s.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` });
    selectedId = null;
    group.clear();
    for (const id of band.add) group.add(id);
    for (const el of itemsLayer.querySelectorAll('.item')) {
      const b = el.getBoundingClientRect();
      if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) group.add(el.dataset.id);
    }
    for (const el of itemsLayer.children) {
      el.classList.remove('selected');
      el.classList.toggle('grouped', group.has(el.dataset.id));
    }
    selBox.hidden = true;
    menu.hidden = true;
  }
  function endBand() {
    if (!band) return;
    const { moved, box } = band;
    band = null;
    box.remove();
    if (!moved) { select(null); return; }
    if (group.size === 1) select([...group][0]);
    else renderSelection();
  }

  /** Keep the little menu beside the selected piece: under it, or above if there's no room. */
  function positionMenu() {
    const els = selectedId ? [elFor(selectedId)] : [...group].map(elFor);
    if (!els.length || !els.every(Boolean) || menu.hidden) return;
    const rects = els.map(el => el.getBoundingClientRect());
    const left = Math.min(...rects.map(b => b.left)), right = Math.max(...rects.map(b => b.right));
    const r = { left, width: right - left, top: Math.min(...rects.map(b => b.top)), bottom: Math.max(...rects.map(b => b.bottom)) };
    const s = stage.getBoundingClientRect();
    const w = menu.offsetWidth, hh = menu.offsetHeight;
    let top = r.bottom - s.top + 24;
    if (top + hh > s.height - 6) top = r.top - s.top - hh - 58;     // clear of the rotate knob
    let side = r.left - s.left + r.width / 2 - w / 2;
    if (top < 6 && menu.classList.contains('writing')) {            // no room above or below: sit beside the words
      const after = r.left - s.left + r.width + 12;
      side = after + w < s.width - 6 ? after : r.left - s.left - w - 12;
    }
    menu.style.left = `${clamp(side, 6, Math.max(6, s.width - w - 6))}px`;
    menu.style.top = `${clamp(top, 6, Math.max(6, s.height - hh - 6))}px`;
  }

  /** Toolbar slider that previews while dragging and saves one undo step on release. */
  function slider(label, min, max, value, apply, undoLabel) {
    const input = h('input', { type: 'range', min, max, value, class: 'mini-range' });
    let before = null;
    input.addEventListener('input', () => {
      before ??= clone(spread);
      apply(Number(input.value));
    });
    input.addEventListener('change', async () => {
      const b = before; before = null;
      if (b) await persist(b, undoLabel);
      input.blur();
    });
    return h('label', { class: 'tool-range' }, label, input);
  }

  // ---------- tape dispenser: ends, width, opacity (patterns are listed below it) ----------
  // With a strip selected it edits that strip; otherwise it sets up the next one.
  function buildDispenser() {
    const title = h('div', { class: 'disp-title' });
    const body = h('div', { class: 'tape-body' });
    const preview = h('div', { class: 'disp-preview' }, body);
    const endBtns = Object.entries(ENDS).map(([key, e]) => {
      const chip = h('span', { class: 'end-chip' });
      chip.style.clipPath = tapeClip(34, 16, key, 7);
      return h('button', { type: 'button', class: 'end-btn', title: e.label, 'aria-label': `${e.label} ends`, dataset: { end: key },
        onclick: () => change('end', key, 'Changed tape ends') }, chip);
    });
    const range = (label, key, min, max, unit, toValue, undoLabel) => {
      const input = h('input', { type: 'range', min, max });
      const out = h('output');
      let before = null;
      input.addEventListener('input', () => {
        const item = editing();
        tapeStyle[key] = toValue(Number(input.value));
        out.textContent = `${input.value}${unit}`;
        if (item) { before ??= clone(spread); item[key] = tapeStyle[key]; place(elFor(item.id), item); }
        drawPreview();
      });
      input.addEventListener('change', async () => {
        const b = before; before = null;
        if (b) await persist(b, undoLabel);
        input.blur();
      });
      return { input, out, unit, el: h('label', { class: 'disp-row' }, h('span', {}, label), input, out) };
    };
    const width = range('width', 'h', 14, 160, '', (v) => v, 'Changed tape width');
    const opacity = range('opacity', 'opacity', 10, 100, '%', (v) => v / 100, 'Changed tape opacity');

    const el = h('div', { class: 'dispenser', hidden: true },
      title, preview,
      h('div', { class: 'disp-label' }, 'end shape'),
      h('div', { class: 'end-grid' }, endBtns),
      width.el, opacity.el,
      h('div', { class: 'disp-label' }, 'pattern'));

    function editing() {
      const item = selectedId && spread ? findItem(selectedId) : null;
      return item?.type === 'tape' ? item : null;
    }
    const current = () => {
      const item = editing();
      return item ? { pattern: item.pattern, end: item.end ?? 'torn', h: item.h, opacity: item.opacity } : tapeStyle;
    };
    async function change(key, value, label) {
      tapeStyle[key] = value;
      const item = editing();
      if (item) await mutate(label, () => { item[key] = value; });
      else sync();
    }
    let drawn = 0;
    async function drawPreview() {
      const turn = ++drawn;
      const c = current();
      const src = await tapeSource(c.pattern);
      if (turn !== drawn || !src) return;
      body.style.backgroundImage = `url("${src.url}")`;
      const hh = Math.min(c.h, 52);
      body.style.width = '150px';
      body.style.height = `${hh}px`;
      styleTape(body, { w: 150, h: hh, aspect: src.aspect, end: c.end, seed: 7, opacity: c.opacity });
    }
    function sync() {
      const c = current();
      title.textContent = editing() ? '✎ editing this strip' : '✿ new tape';
      for (const b of endBtns) b.classList.toggle('on', b.dataset.end === c.end);
      width.input.value = c.h; width.out.textContent = `${c.h}`;
      opacity.input.value = Math.round(c.opacity * 100); opacity.out.textContent = `${opacity.input.value}%`;
      drawPreview();
      markPattern();
    }
    return { el, sync, change };
  }

  // ---------- taping ----------
  function armTape(pattern) {
    armedTape = pattern;
    if (pattern) { tapeStyle.pattern = pattern; selectedId = null; if (selecting) setSelecting(false); setDoodling(false); }
    stage.classList.toggle('taping', !!pattern);
    renderSelection();
  }

  /** Clicking a pattern restyles the selected strip, or picks up that tape. */
  function pickPattern(pattern) {
    const item = selected();
    if (item?.type === 'tape') {
      tapeSource(pattern).then((src) => src && mutate('Changed tape pattern', () => {
        tapeStyle.pattern = pattern;
        item.pattern = pattern;
        item.aspect = src.aspect;
      }));
      return;
    }
    armTape(pattern === armedTape ? null : pattern);
  }

  function markPattern() {
    const item = selectedId && spread ? findItem(selectedId) : null;
    const on = item?.type === 'tape' ? item.pattern : armedTape;
    for (const t of libGrid.querySelectorAll('.tape-tile')) t.classList.toggle('on', t.dataset.pattern === on);
  }

  function tapingTools() {
    return [
      h('span', { class: 'hint' }, 'taping: drag on the page to lay a strip · Shift keeps it straight · click for a short piece'),
      h('button', { class: 'btn small primary', onclick: () => armTape(null) }, '✓ done taping (Esc)'),
    ];
  }

  async function glueTape(pattern, at, opts = {}) {
    const item = await newTape(pattern, {
      x: at?.x ?? dropX() + rand(-120, 120), y: at?.y ?? SPREAD_H / 2 + rand(-80, 80),
      h: tapeStyle.h, end: tapeStyle.end, opacity: tapeStyle.opacity, rot: tilt() * 2, ...opts,
    });
    if (!item) return;
    item.id = uid();
    clampToSpread(item, sheetW);
    if (!armedTape) selectedId = item.id;
    await mutate('Taped it down', s => { s.items.push(item); });
  }

  // While a tape is armed, dragging on the stage lays a strip from start to end.
  let laying = null;
  function stripBetween(a, b, shift) {
    let angle = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (shift) angle = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
    return {
      len,
      x: a.x + Math.cos(angle) * len / 2, y: a.y + Math.sin(angle) * len / 2,
      rot: Math.round(angle * 1800 / Math.PI) / 10,
    };
  }
  stage.addEventListener('pointerdown', async (e) => {
    if (!armedTape || e.button !== 0 || e.target.closest('.zoom-bar')) return;
    e.preventDefault();
    e.stopPropagation();
    try { stage.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    const ghost = h('div', { class: 'item item-tape ghost' }, h('div', { class: 'tape-body' }));
    laying = { start: toSpread(e.clientX, e.clientY), end: toSpread(e.clientX, e.clientY), shift: e.shiftKey, ghost };
    const src = await tapeSource(armedTape);
    if (!src || !laying) return;
    laying.aspect = src.aspect;
    ghost.firstElementChild.style.backgroundImage = `url("${src.url}")`;
    itemsLayer.append(ghost);
    drawGhost();
  }, true);
  function drawGhost() {
    if (!laying?.ghost.isConnected) return;
    const s = stripBetween(laying.start, laying.end, laying.shift);
    placeItem(laying.ghost, { type: 'tape', x: s.x, y: s.y, w: Math.max(1, s.len), h: tapeStyle.h, rot: s.rot, aspect: laying.aspect, opacity: tapeStyle.opacity, end: tapeStyle.end, seed: 1 });
  }
  stage.addEventListener('pointermove', (e) => {
    if (!laying) return;
    laying.end = toSpread(e.clientX, e.clientY);
    laying.shift = e.shiftKey;
    drawGhost();
  });
  const endLaying = async (e) => {
    if (!laying) return;
    const l = laying; laying = null;
    l.ghost.remove();
    if (e.type === 'pointercancel') return;
    const s = stripBetween(l.start, toSpread(e.clientX, e.clientY), e.shiftKey);
    if (s.len < 20) await glueTape(armedTape, l.start);
    else await glueTape(armedTape, s, { w: s.len, rot: s.rot });
  };
  stage.addEventListener('pointerup', endLaying);
  stage.addEventListener('pointercancel', endLaying);

  // ---------- pockets & flaps ----------
  async function addPiece(make, label) {
    setDoodling(false);
    if (armedTape) armTape(null);
    const item = make(dropX() + rand(-80, 80), SPREAD_H / 2 + rand(-60, 60), tilt());
    selectedId = item.id;
    await mutate(label, s => { s.items.push(item); });
  }

  function toggleFlap(id) {
    if (!openFlaps.delete(id)) openFlaps.add(id);
    play('flap');
    elFor(id)?.classList.toggle('open', openFlaps.has(id));
    renderSelection();
  }

  async function tuckIn(item, pocket) {
    const { flap, ...piece } = item;
    openFlaps.delete(item.id);
    selectedId = pocket.id;
    await mutate('Tucked it into the envelope', s => {
      s.items = s.items.filter(i => i.id !== item.id);
      s.items.find(i => i.id === pocket.id).contents.push(piece);
    });
    status('Tucked in ♡ click the envelope again to look inside');
  }

  function lookInside(pocket) {
    play('flap');
    return openPocket(pocket, { itemElement, onTake: async (n) => {
      const piece = { ...clone(pocket.contents[n]), x: pocket.x + rand(-40, 40), y: pocket.y - pocket.h / 2 - 30 };
      clampToSpread(piece, sheetW);
      selectedId = piece.id;
      await mutate('Took it out of the envelope', s => {
        s.items.find(i => i.id === pocket.id).contents.splice(n, 1);
        s.items.push(piece);
      });
    } });
  }

  // ---------- doodling ----------
  function setDoodling(on) {
    if (on === doodling) return;
    if (on && armedTape) armTape(null);
    if (on && selecting) setSelecting(false);
    doodling = on;
    doodleId = null;
    if (on) selectedId = null;
    stage.classList.toggle('doodling', on);
    renderSelection();
  }

  function penTools() {
    const pick = (change) => { Object.assign(pen, change); renderSelection(); };
    const size = h('input', { type: 'range', min: 1, max: 24, value: pen.size, class: 'mini-range',
      oninput: () => { pen.size = Number(size.value); } });
    return [
      ...Object.entries(PENS).map(([key, p]) => h('button', { class: `btn small${key === pen.pen ? ' on' : ''}`, onclick: () => pick({ pen: key }) }, p.label)),
      h('span', { class: 'sep' }),
      ...INKS.map(c => h('button', { class: `swatch ink-swatch${c === pen.color ? ' on' : ''}`, style: { background: c }, title: c, 'aria-label': `Ink ${c}`, onclick: () => pick({ color: c }) })),
      h('input', { type: 'color', value: pen.color, title: 'Any color', onchange: (e) => pick({ color: e.target.value }) }),
      h('label', { class: 'tool-range' }, 'thickness', size),
      h('button', { class: 'btn small primary', onclick: () => setDoodling(false) }, '✓ done (Esc)'),
    ];
  }

  let drawing = null;
  let strokeQueue = Promise.resolve();     // quick handwriting: save strokes one at a time
  stage.addEventListener('pointerdown', (e) => {
    if (!doodling || e.button !== 0 || e.target.closest('.zoom-bar')) return;
    e.preventDefault();
    e.stopPropagation();
    try { stage.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    const p = toSpread(e.clientX, e.clientY);
    drawing = { stroke: { ...pen, pts: [[p.x, p.y]] }, ghost: null };
    drawLive();
  }, true);
  function drawLive() {
    const ghost = ghostStroke(drawing.stroke, sheetW, SPREAD_H);
    drawing.ghost?.remove();
    drawing.ghost = ghost;
    itemsLayer.append(ghost);
  }
  stage.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const ov = overhang();
    const p = toSpread(e.clientX, e.clientY);
    const x = clamp(p.x, -ov, sheetW + ov), y = clamp(p.y, -ov, SPREAD_H + ov);
    const [lx, ly] = drawing.stroke.pts.at(-1);
    if (Math.hypot(x - lx, y - ly) < 2.5) return;
    drawing.stroke.pts.push([x, y]);
    drawLive();
  });
  const endStroke = () => {
    if (!drawing) return;
    const { stroke, ghost } = drawing;
    drawing = null;
    strokeQueue = strokeQueue.then(async () => {
      const old = doodleId ? findItem(doodleId) : null;
      const grow = old && canExtend(old);
      const item = doodleFrom([...(grow ? spreadStrokes(old) : []), stroke], grow ? old.id : uid());
      if (grow) item.opacity = old.opacity;
      doodleId = item.id;
      await mutate('Doodled', s => {
        if (grow) s.items[s.items.findIndex(i => i.id === item.id)] = item;
        else s.items.push(item);
      });
      ghost.remove();
    }).catch((err) => { console.error(err); ghost.remove(); });
  };
  stage.addEventListener('pointerup', endStroke);
  stage.addEventListener('pointercancel', endStroke);

  // ---------- item actions ----------
  function layer(d) {
    const i = spread.items.findIndex(x => x.id === selectedId);
    const j = i + d;
    if (i < 0 || j < 0 || j >= spread.items.length) return;
    return mutate(d > 0 ? 'Brought forward' : 'Sent backward', s => {
      [s.items[i], s.items[j]] = [s.items[j], s.items[i]];
    });
  }

  function duplicate() {
    const item = selected();
    if (!item) return;
    const copy = { ...clone(item), id: uid(), x: item.x + 24, y: item.y + 24, rot: item.rot + rand(-3, 3) };
    selectedId = copy.id;
    return mutate('Duplicated', s => { s.items.push(copy); });
  }

  function removeSelected() {
    const id = selectedId;
    if (!id) return;
    selectedId = null;
    return mutate('Unstuck an item', s => { s.items = s.items.filter(i => i.id !== id); });
  }

  function imageItem(asset, at, most) {
    const sticker = isStickerKind(asset.kind);
    const k = Math.min(most ?? Infinity, sticker ? STICKER_SIZE : GLUE_SIZE) / Math.max(asset.w, asset.h);
    const item = {
      id: uid(), type: 'image', assetId: asset.id, ...(sticker && { sticker: true }),
      x: at?.x ?? dropX() + rand(-120, 120),
      y: at?.y ?? SPREAD_H / 2 + rand(-80, 80),
      w: Math.round(asset.w * k), h: Math.round(asset.h * k),
      rot: tilt(),
    };
    clampToSpread(item, sheetW);
    return item;
  }

  async function glueAsset(assetId, at) {
    const asset = await getAsset(assetId);
    if (!asset) return;
    const item = imageItem(asset, at);
    selectedId = item.id;
    await mutate(item.sticker ? 'Stuck a sticker' : asset.kind === 'texture' ? 'Glued a scrap' : 'Glued a photo', s => { s.items.push(item); });
  }

  /** A whole drop at once: laid out in rows from where it landed, and one step to undo. */
  async function glueMany(assets, at) {
    const n = assets.length, step = 210;
    const cols = Math.max(1, Math.min(Math.ceil(Math.sqrt(n * 1.6)), Math.floor(sheetW / step)));
    const rows = Math.ceil(n / cols);
    const down = rows > 1 ? Math.min(step, (SPREAD_H - step) / (rows - 1)) : 0;
    const x0 = clamp(at.x, step / 2, sheetW - (cols - 0.5) * step);
    const y0 = clamp(at.y, step / 2, SPREAD_H - step / 2 - (rows - 1) * down);
    const items = assets.map((a, i) => imageItem(a, { x: x0 + (i % cols) * step, y: y0 + Math.floor(i / cols) * down }, step));
    selectedId = null;
    await mutate(`Glued ${n} pictures`, s => { s.items.push(...items); });
  }

  async function addText() {
    const item = {
      id: uid(), type: 'text', text: 'write something…',
      x: dropX() + rand(-80, 80), y: SPREAD_H / 2 + rand(-60, 60),
      w: Math.round(settings().defaults.textSize * 7), size: settings().defaults.textSize,
      font: settings().fonts.journal, color: isCover ? inkOn(journal.cover) : settings().defaults.ink, rot: tilt() * 0.75,
    };
    selectedId = item.id;
    await mutate('Added text', s => { s.items.push(item); });
    editText(item.id, true);
  }

  let endEditing = null;      // finishes the writing that's going on

  function editText(id, selectAll = true) {
    endEditing?.();
    if (selectedId !== id) select(id);
    const el = elFor(id);
    const item = findItem(id);
    if (!el || !item) return;
    const body = el.querySelector('.text-body');
    const before = clone(spread);
    body.textContent = item.text;             // edit the plain words, without effect spans
    el.classList.add('editing');
    selLayer.classList.add('editing');
    body.contentEditable = 'plaintext-only';
    if (body.contentEditable !== 'plaintext-only') body.contentEditable = 'true';
    body.focus();
    if (selectAll) document.getSelection().selectAllChildren(body);

    // her cursor, remembered so the writing tools can hand it back
    let caret = null;
    const remember = () => {
      const sel = document.getSelection();
      if (sel.rangeCount && body.contains(sel.anchorNode)) caret = sel.getRangeAt(0).cloneRange();
    };
    const back = () => {
      body.focus();
      if (!caret) return;
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(caret);
    };
    remember();
    writingTools(item, el, back, () => finish());

    const outside = (node) => !el.contains(node) && !menu.contains(node);
    const onPress = (e) => { if (outside(e.target)) finish(); };
    const onLeave = (e) => { if (e.relatedTarget && outside(e.relatedTarget)) finish(); };
    const onKeys = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(); }
      e.stopPropagation();
    };
    const finish = async () => {
      if (!endEditing) return;
      endEditing = null;
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('selectionchange', remember);
      for (const x of [el, menu]) { x.removeEventListener('focusout', onLeave); x.removeEventListener('keydown', onKeys); }
      body.removeEventListener('input', positionMenu);
      const text = body.innerText.replace(/\n$/, '');
      body.blur();
      body.contentEditable = 'false';
      el.classList.remove('editing');
      selLayer.classList.remove('editing');
      menu.classList.remove('writing');
      if (text.trim() === '') {
        spread.items = spread.items.filter(i => i.id !== id);
        if (selectedId === id) selectedId = null;
        await renderSpread();
        await persist(before, 'Removed empty text');
        return;
      }
      if (text !== item.text) delete item.bind;   // her own words now
      item.text = text;
      body.textContent = text;
      const saving = persist(before, 'Wrote text');
      if (item.fx) await renderSpread(); else renderSelection();
      await saving;
      if ((elFor(id)?.offsetHeight ?? 0) > SPREAD_H) status('That writing is taller than the page ♡ make it smaller, or split it over two pieces', true);
    };
    endEditing = finish;
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('selectionchange', remember);
    for (const x of [el, menu]) { x.addEventListener('focusout', onLeave); x.addEventListener('keydown', onKeys); }
    body.addEventListener('input', positionMenu);
  }

  /** The little menu while she writes: changes show at once and the cursor stays put. */
  function writingTools(item, el, back, done) {
    let symbolsOpen = false;
    const apply = (fn) => { fn(); placeItem(el, item); draw(); back(); };
    const button = (face, title, onclick, on) => h('button', { type: 'button', class: `btn small${on ? ' on' : ''}`, title, 'aria-label': title, onclick }, face);
    const toggle = (key, face, title) => button(face, title, () => apply(() => { if (item[key]) delete item[key]; else item[key] = true; }), item[key]);
    const resize = (f) => apply(() => {
      const size = clamp(Math.round(item.size * f), 12, 200);
      item.w = Math.round(item.w * size / item.size);
      item.size = size;
    });
    const picker = symbolPicker((s) => { back(); document.execCommand('insertText', false, s); });
    function draw() {
      const font = h('select', { title: 'Font', 'aria-label': 'Font', onchange: () => apply(() => { item.font = font.value; }) },
        allFonts().map(f => h('option', { value: f.key, selected: f.key === item.font, style: { fontFamily: f.css } }, f.label)));
      const ink = h('input', { type: 'color', value: item.color, title: 'Ink color', 'aria-label': 'Ink color', onchange: () => apply(() => { item.color = ink.value; }) });
      const paper = h('input', { type: 'color', value: item.bg ?? '#fff3a8', title: 'Background color', 'aria-label': 'Background color', onchange: () => apply(() => { item.bg = paper.value; }) });
      const align = item.align ?? 'left';
      picker.hidden = !symbolsOpen;
      menu.replaceChildren(
        h('div', { class: 'float-row' }, font, ink,
          button('A\u2212', 'Smaller', () => resize(1 / 1.15)), button('A+', 'Bigger', () => resize(1.15))),
        h('div', { class: 'float-row' },
          toggle('bold', h('b', {}, 'B'), 'Bold'), toggle('italic', h('i', {}, 'I'), 'Italic'), toggle('underline', h('u', {}, 'U'), 'Underline'),
          button(`\u2261 ${align}`, 'Alignment', () => apply(() => {
            const next = { left: 'center', center: 'right', right: '' }[align];
            if (next) item.align = next; else delete item.align;
          })),
          h('label', { class: 'text-bg' }, 'back', paper),
          item.bg && button('clear', 'Remove background', () => apply(() => { delete item.bg; })),
          button('\u2661 cute faces', 'Symbols and faces', () => { symbolsOpen = !symbolsOpen; draw(); back(); }, symbolsOpen),
          button('\u2713 done', 'Finish writing (Esc)', done)),
        picker);
      menu.hidden = false;
      menu.classList.add('writing');
      positionMenu();
    }
    draw();
  }

  // ---------- pointer: move / rotate / scale ----------
  let gesture = null;

  spreadEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const handle = e.target.closest('.handle');
    const el = handle ? elFor(selectedId) : e.target.closest('.item');
    if (!el || el.classList.contains('editing')) return;
    const item = findItem(el.dataset.id);
    if (!item) return;
    e.preventDefault();
    if (!handle && e.shiftKey) {          // Shift+click adds or drops a piece
      if (selectedId) { group.add(selectedId); selectedId = null; }
      if (!group.delete(item.id)) group.add(item.id);
      if (group.size === 1) select([...group][0]); else renderSelection();
      return;
    }
    if (!handle && group.has(item.id)) {
      gesture = { mode: 'group', el, item, before: clone(spread), start: toSpread(e.clientX, e.clientY), moved: false,
        from: groupItems().map(i => ({ i, x: i.x, y: i.y })) };
      try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
      return;
    }
    const wasSelected = selectedId === item.id;
    if (!wasSelected) select(item.id);
    const p = toSpread(e.clientX, e.clientY);
    const mode = handle?.classList.contains('handle-rot') ? 'rotate'
      : handle?.classList.contains('handle-scale') ? 'scale' : handle?.classList.contains('handle-side') ? 'side' : 'move';
    gesture = {
      mode, el, item, wasSelected, before: clone(spread), start: p, moved: false, side: handle?.dataset.side,
      x0: item.x, y0: item.y, rot0: item.rot, w0: item.w, h0: item.h, size0: item.size,
      a0: Math.atan2(p.y - item.y, p.x - item.x),
      d0: Math.max(1, Math.hypot(p.x - item.x, p.y - item.y)),
    };
    try { (handle ?? el).setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    el.classList.add('grabbing');
  });

  spreadEl.addEventListener('pointermove', (e) => {
    if (!gesture) return;
    const g = gesture, it = g.item;
    const p = toSpread(e.clientX, e.clientY);
    if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 2) return;
    g.moved = true;
    menu.classList.add('away');
    if (g.mode === 'group') {
      for (const { i, x, y } of g.from) {
        i.x = x + (p.x - g.start.x);
        i.y = y + (p.y - g.start.y);
        place(elFor(i.id), i);
      }
      return;
    }
    if (g.mode === 'side') { stretch(it, g, p); place(g.el, it); return; }
    if (g.mode === 'move') {
      it.x = g.x0 + (p.x - g.start.x);
      it.y = g.y0 + (p.y - g.start.y);
    } else if (g.mode === 'rotate') {
      let rot = g.rot0 + (Math.atan2(p.y - it.y, p.x - it.x) - g.a0) * 180 / Math.PI;
      if (e.shiftKey) rot = Math.round(rot / 15) * 15;
      else if (Math.abs(rot - Math.round(rot / 90) * 90) < 3) rot = Math.round(rot / 90) * 90;   // clicks level
      it.rot = Math.round(rot * 10) / 10;
    } else if (it.type === 'tape') {
      // The corner handle stretches length and width separately, along the strip.
      const a = -it.rot * Math.PI / 180, dx = p.x - it.x, dy = p.y - it.y;
      it.w = Math.round(Math.max(30, 2 * Math.abs(dx * Math.cos(a) - dy * Math.sin(a))));
      if (!e.shiftKey) it.h = Math.round(clamp(2 * Math.abs(dx * Math.sin(a) + dy * Math.cos(a)), 14, 160));
    } else {
      resizeBy(it, g, Math.hypot(p.x - it.x, p.y - it.y) / g.d0);
    }
    place(g.el, it);
  });

  const endGesture = async () => {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    menu.classList.remove('away');
    g.el.classList.remove('grabbing');
    positionMenu();
    if (g.mode === 'group') {
      if (!g.moved) { select(g.item.id); return; }
      for (const { i } of g.from) { clampToSpread(i, sheetW); place(elFor(i.id), i); }
      await persist(g.before, 'Moved several pieces');
      positionMenu();
      return;
    }
    if (!g.moved) {
      if (g.mode !== 'move') return;
      if (g.item.flap) toggleFlap(g.item.id);
      else if (g.item.type === 'text' && g.wasSelected) editText(g.item.id, false);
      else if (g.item.type === 'pocket' && g.wasSelected) lookInside(g.item);
      return;
    }
    // Dragged too far off the page? It slides back until it just hangs off the edge.
    const caught = g.mode === 'move' && clampToSpread(g.item, sheetW);
    if (caught) { settle(g.el); place(g.el, g.item); }
    const label = { move: 'Moved', rotate: 'Rotated', scale: 'Resized', side: 'Reshaped' }[g.mode];
    await persist(g.before, `${label} ${{ image: 'a photo', text: 'text', tape: 'tape', doodle: 'a doodle', pocket: 'an envelope', card: 'a flap' }[g.item.type]}`);
    renderSelection();   // the menu depends on where the piece ended up (e.g. over an envelope)
    if (caught) status('Whoops, it almost fell off the journal ♡');
  };
  spreadEl.addEventListener('pointerup', endGesture);
  spreadEl.addEventListener('pointercancel', endGesture);

  /** Animate the next placement with a little bounce. */
  function settle(el) {
    for (const x of [el, selBox]) {
      x.classList.add('settling');
      setTimeout(() => { x.classList.remove('settling'); positionMenu(); }, 450);
    }
  }

  itemsLayer.addEventListener('dblclick', (e) => {
    const el = e.target.closest('.item-text');
    if (el) editText(el.dataset.id);
  });

  /** Pull one side: only the width or the height changes, and the opposite side stays put. */
  function stretch(it, g, p) {
    const a = g.rot0 * Math.PI / 180;
    const across = g.side === 'l' || g.side === 'r';
    const sign = g.side === 'r' || g.side === 'b' ? 1 : -1;
    const dx = sign * (across ? Math.cos(a) : -Math.sin(a)), dy = sign * (across ? Math.sin(a) : Math.cos(a));
    const was = across ? g.w0 : g.h0;
    let size = Math.max(across && it.type === 'text' ? 60 : 24, was + (p.x - g.start.x) * dx + (p.y - g.start.y) * dy);
    if (it.type === 'tape') size = across ? Math.max(30, size) : clamp(size, 14, 160);
    size = Math.round(size);
    if (across) it.w = size; else it.h = size;
    it.x = g.x0 + dx * (size - was) / 2;
    it.y = g.y0 + dy * (size - was) / 2;
    if (it.type === 'image') it.stretch = true;
  }

  function resizeBy(it, base, ratio) {
    const minSide = 24;
    if (it.type === 'tape') {          // scrolling changes the length, not the width
      it.w = Math.round(Math.max(30, base.w0 * ratio));
      return;
    }
    if (['image', 'doodle', 'pocket', 'card'].includes(it.type)) {
      ratio = Math.max(ratio, minSide / Math.min(base.w0, base.h0));
      it.w = Math.round(base.w0 * ratio);
      it.h = Math.round(base.h0 * ratio);
    } else {
      ratio = Math.max(ratio, 10 / base.size0);
      it.w = Math.round(base.w0 * ratio);
      it.size = Math.round(base.size0 * ratio * 10) / 10;
    }
  }

  // The select tool starts a rectangle anywhere; otherwise dragging empty paper does.
  stage.addEventListener('pointerdown', (e) => {
    if (!selecting || e.button !== 0 || e.target.closest('.float-menu, .zoom-bar, .item.grouped')) return;
    e.preventDefault();
    e.stopPropagation();
    startBand(e);
  }, true);
  stage.addEventListener('pointerdown', (e) => {
    if (armedTape || doodling || band || e.button !== 0 || e.target.closest('.item, .handle, .float-menu, .zoom-bar')) return;
    e.preventDefault();
    startBand(e);
  });
  stage.addEventListener('pointermove', moveBand);
  stage.addEventListener('pointerup', endBand);
  stage.addEventListener('pointercancel', endBand);

  // Ctrl + scroll or a pinch zooms the pages (not the whole browser); scrolling then moves around.
  function onZoomWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const s = stage.getBoundingClientRect();
      const over = stage.contains(e.target);
      zoomBy(wheelFactor(e), over ? e.clientX - s.left - s.width / 2 : 0, over ? e.clientY - s.top - s.height / 2 : 0);
    } else if (cam.z > 1 && stage.contains(e.target) && !e.target.closest('.item.selected, .float-menu')) {
      e.preventDefault();
      goal = null;
      const dx = wheelPixels(e, e.deltaX), dy = wheelPixels(e);
      cam.x -= e.shiftKey && !dx ? dy : dx;
      cam.y -= e.shiftKey && !dx ? 0 : dy;
      fit();
    }
  }
  view.addEventListener('wheel', onZoomWheel, { passive: false });

  // Scroll over the selected item: resize; Shift+scroll: rotate. One undo step per burst.
  let wheel = null;
  stage.addEventListener('wheel', (e) => {
    const item = selected();
    if (e.ctrlKey || e.metaKey || !item || !e.target.closest('.item.selected')) return;
    e.preventDefault();
    if (!wheel) wheel = { before: clone(spread), w0: item.w, h0: item.h, size0: item.size, ratio: 1, rotated: false };
    const delta = e.deltaY || e.deltaX;
    if (e.shiftKey) {
      item.rot = Math.round((item.rot + Math.sign(delta) * 2) * 10) / 10;
      wheel.rotated = true;
    } else {
      wheel.ratio *= delta > 0 ? 0.95 : 1.05;
      resizeBy(item, wheel, wheel.ratio);
    }
    place(elFor(item.id), item);
    clearTimeout(wheel.timer);
    wheel.timer = setTimeout(() => {
      const w = wheel; wheel = null;
      persist(w.before, w.rotated ? 'Rotated' : 'Resized');
    }, 400);
  }, { passive: false });

  // ---------- drag & drop from library or desktop ----------
  const DROP_TYPES = [ASSET_MIME, PRESET_MIME, TAPE_MIME, JUNK_MIME, 'Files', 'text/uri-list', 'text/plain'];
  stage.addEventListener('dragover', (e) => {
    if (DROP_TYPES.some(t => e.dataTransfer.types.includes(t))) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      stage.classList.add('drop-target');
    }
  });
  stage.addEventListener('dragleave', (e) => { if (e.target === stage) stage.classList.remove('drop-target'); });
  stage.addEventListener('drop', async (e) => {
    e.preventDefault();
    stage.classList.remove('drop-target');
    const at = toSpread(e.clientX, e.clientY);
    const dt = e.dataTransfer;
    const assetId = dt.getData(ASSET_MIME);
    if (assetId) { await glueAsset(assetId, at); return; }
    const pattern = dt.getData(TAPE_MIME);
    if (pattern) { await glueTape(pattern, at); return; }
    const presetKey = dt.getData(PRESET_MIME);
    if (presetKey) { const a = await presetAsset(presetKey); if (a) await glueAsset(a.id, at); return; }
    // From the Junk Jar sidebar, or an image link dragged from another site.
    if (dt.types.includes(JUNK_MIME) || dt.getData('text/plain').startsWith('junkjar:') ||
        (!dt.files.length && dt.types.includes('text/uri-list'))) {
      const asset = await assetFromDrop(dt);
      if (asset) { await glueAsset(asset.id, at); if (libraryKind === 'junk') renderLibrary(); }
      return;
    }
    // Image files from her computer.
    const files = [...dt.files];
    const assets = await doImport(files, 'photo');
    if (assets.length === 1) await glueAsset(assets[0].id, at);
    else if (assets.length) await glueMany(assets, at);
    if (assets.skipped?.length) status(skippedNote(assets.skipped), true);
  });

  // Paste: right-click → Copy Image on any site, then Ctrl+V here.
  async function onPaste(e) {
    if (isTyping(e) || document.querySelector('dialog[open]')) return;
    const asset = await assetFromPaste(e);
    if (!asset) return;
    e.preventDefault();
    await glueAsset(asset.id);
    status('Pasted a piece of web junk ✿ (use ✂ cut out to trim it)');
    if (libraryKind === 'junk') renderLibrary();
  }
  document.addEventListener('paste', onPaste);

  const onJunkAdded = () => { if (libraryKind === 'junk') renderLibrary(); };
  window.addEventListener('junk:added', onJunkAdded);

  // ---------- library ----------
  /** The good news, and in the same breath anything that could not be added. */
  const sayAdded = (message, added) => (added.skipped.length ? status(`${message} · ${skippedNote(added.skipped)}`, true) : status(message));

  async function doImport(files, kind) {
    if (!files.length) return [];
    status(`Importing ${files.length} image${files.length === 1 ? '' : 's'}…`, true);
    const assets = await importFiles(files, kind);
    sayAdded(`Added ${assets.length} to your scrap box ✿`, assets);
    if (kind === libraryKind) renderLibrary();
    return assets;
  }

  async function renderLibrary() {
    for (const t of library.querySelectorAll('.tab')) t.classList.toggle('on', t.dataset.kind === libraryKind);
    if (armedTape && libraryKind !== 'tape') armTape(null);   // leaving the tape tab ends taping
    library.querySelector('.lib-hint').textContent = {
      photo: 'drag a photo onto the page, or click it to glue it in the middle',
      texture: 'textures: glue them as scraps, or use ◧ ◨ to make one a page background',
      sticker: 'click or drag a sticker onto the page · “import” turns any picture into a sticker · ✿ on a photo does too',
      tape: 'click a tape, then drag on the page to lay it · or drag it over for one strip · “import” makes tape from your picture',
      junk: hasJar()
        ? 'snips from your Junk Jar land here ✿ or copy an image on any site and press Ctrl+V'
        : 'copy an image on any site (right-click → Copy Image) and press Ctrl+V here ✿',
    }[libraryKind];
    library.querySelector('.import-btn').hidden = libraryKind === 'junk';
    const assets = await listAssets(libraryKind);
    const hidden = await hiddenPresets();
    hiddenCount = { sticker: hidden.sticker.length, tape: hidden.tape.length };
    const tiles = await Promise.all(assets.map(async (a) => {
      const img = h('img', { src: await assetURL(a), alt: a.name, title: a.name, draggable: 'true', loading: 'lazy' });
      img.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData(ASSET_MIME, a.id);
        e.dataTransfer.effectAllowed = 'copy';
      });
      if (a.source) img.title = `${a.name}
from ${a.source}`;
      const tile = h('div', { class: 'lib-tile' }, img);
      img.addEventListener('click', () => glueAsset(a.id));
      tile.append(removeButton(a.name, () => dropAsset(a)));
      tile.append(h('div', { class: 'tile-actions' },
        h('button', { class: 'mini', title: 'Cut a piece out (keeps the original)', onclick: () => cutAsset(a) }, '✂'),
        h('button', { class: 'mini', title: 'Make washi tape from this', onclick: () => tapeFrom(a) }, '▤'),
        a.kind !== 'sticker' && h('button', { class: 'mini', title: 'Make a sticker from this', onclick: async () => { if (await openStickerMaker(a)) renderLibrary(); } }, '✿'),
        a.kind === 'texture' && h('button', { class: 'mini', title: 'Use as left page', onclick: () => setPaper('left', `asset:${a.id}`) }, '◧'),
        a.kind === 'texture' && h('button', { class: 'mini', title: 'Use as right page', onclick: () => setPaper('right', `asset:${a.id}`) }, '◨'),
        a.kind === 'texture' && isCover && h('button', { class: 'mini', title: 'Use on the spine', onclick: () => setPaper('spine', `asset:${a.id}`) }, '▌')));
      return tile;
    }));
    libGrid.classList.toggle('tapes', libraryKind === 'tape');
    dispenser.el.hidden = libraryKind !== 'tape';
    if (libraryKind === 'tape') {
      libGrid.replaceChildren(
        h('p', { class: 'lib-section' }, 'my tapes'),
        ...(assets.length ? await Promise.all(assets.map(async a => removable(await tapeTile(`asset:${a.id}`, a.name), a.name, () => dropAsset(a))))
          : [h('p', { class: 'hint lib-section-hint' }, 'none yet ✿ import a picture, or use ▤ on any photo')]),
        h('p', { class: 'lib-section' }, 'washi tape'),
        ...await Promise.all(Object.entries(TAPES).filter(([key]) => !hidden.tape.includes(key))
          .map(async ([key, t]) => removable(await tapeTile(`preset:${key}`, t.label), t.label, () => hidePreset('tape', key)))),
        ...bringBack('tape'));
      dispenser.sync();
      return;
    }
    if (libraryKind === 'sticker') {
      libGrid.replaceChildren(
        h('p', { class: 'lib-section' }, 'my stickers'),
        ...(tiles.length ? tiles : [h('p', { class: 'hint lib-section-hint' }, 'none yet ✿ use ✿ on any picture')]),
        ...STICKER_SHEETS.flatMap(sheet => [
          h('p', { class: 'lib-section' }, sheet.label),
          ...Object.entries(sheet.stickers).filter(([key]) => !hidden.sticker.includes(key))
            .map(([key, svgText]) => removable(presetTile(key, svgText), `${key} sticker`, () => hidePreset('sticker', key))),
        ]),
        ...bringBack('sticker'));
      return;
    }
    libGrid.replaceChildren(...(tiles.length ? tiles : [h('p', { class: 'hint' }, 'empty! import some images ✿')]));
  }

  function removeButton(name, onclick) {
    return h('button', { type: 'button', class: 'mini tile-remove', title: `Remove ${name}`, 'aria-label': `Remove ${name}`,
      onclick: (e) => { e.stopPropagation(); onclick(); } }, '×');
  }
  /** Give a tile its × button. */
  function removable(tile, name, onclick) {
    if (tile.classList.contains('lib-tile')) { tile.append(removeButton(name, onclick)); return tile; }
    return h('div', { class: 'tape-wrap' }, tile, removeButton(name, onclick));
  }

  async function dropAsset(asset) {
    if (!confirm('Remove this from your scrap box? Pages that already use it keep it.')) return;
    await removeAsset(asset);
    status('Removed (Ctrl+Z brings it back)');
    await renderLibrary();
  }

  async function hidePreset(kind, key) {
    const hidden = await hiddenPresets();
    await setPresetHidden(kind, [...hidden[kind], key], `Removed a built-in ${kind}`);
    if (kind === 'tape' && armedTape === `preset:${key}`) armTape(null);
    await renderLibrary();
  }

  let hiddenCount = { sticker: 0, tape: 0 };
  function bringBack(kind) {
    return hiddenCount[kind] ? [h('button', { type: 'button', class: 'btn small bring-back',
      onclick: async () => { await setPresetHidden(kind, [], `Brought back the built-in ${kind}s`); await renderLibrary(); } },
      `↺ bring back ${hiddenCount[kind]} removed`)] : [];
  }

  async function tapeTile(pattern, name) {
    const src = await tapeSource(pattern);
    const strip = h('div', { class: 'tape-strip' });
    strip.style.backgroundImage = `url("${src.url}")`;
    strip.style.backgroundSize = `${30 * src.aspect}px 30px`;
    strip.style.clipPath = tapeClip(140, 30, 'torn', name.length * 97);
    return h('button', { type: 'button', class: 'tape-tile', title: name, draggable: 'true', dataset: { pattern },
      onclick: () => pickPattern(pattern),
      ondragstart: (e) => { e.dataTransfer.setData(TAPE_MIME, pattern); e.dataTransfer.effectAllowed = 'copy'; } },
      strip);
  }

  /** Copy a picture into her tapes. */
  async function tapeFrom(asset) {
    await importFiles([new File([asset.blob], asset.name, { type: asset.blob.type })], 'tape', 600);
    libraryKind = 'tape';
    await renderLibrary();
    status('Made a tape from your picture ✿ click it, then drag on the page');
  }

  function presetTile(key, svgText) {
    const img = h('img', { src: presetURL(svgText), alt: `${key} sticker`, title: `${key} sticker`, draggable: 'true' });
    img.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(PRESET_MIME, key);
      e.dataTransfer.effectAllowed = 'copy';
    });
    img.addEventListener('click', async () => {
      const a = await presetAsset(key);
      if (a) glueAsset(a.id);
    });
    return h('div', { class: 'lib-tile preset' }, img);
  }

  // ---------- stickers ----------
  /** Turn a glued picture into a sticker, in place (same center, same picture size). */
  async function stickerItem(item, { replace = null } = {}) {
    const source = await getAsset(item.assetId);
    if (!source) return;
    const res = await openStickerMaker(source, { replaceLabel: 'stick it on the page' });
    if (!res) return;
    renderLibrary();
    if (!(replace ?? res.replace)) return;
    const f = bareSize(item).w / (source.w * res.k);   // page units per baked pixel
    await mutate('Made it a sticker', () => {
      delete item.frame;                    // a sticker has its own border
      item.assetId = res.asset.id;
      item.sticker = true;
      item.w = Math.round(res.asset.w * f);
      item.h = Math.round(res.asset.h * f);
    });
  }

  // ---------- cut tool ----------
  async function cutAsset(asset) {
    const res = await openCutTool(asset);
    if (!res) return;
    if (res.sticker) await openStickerMaker(res.asset);
    renderLibrary();
  }

  /** Cut a glued photo: the piece replaces it on the page, in the same spot. */
  async function cutItem(item) {
    const source = await getAsset(item.assetId);
    if (!source) return;
    const res = await openCutTool(source, { replaceLabel: 'replace on page' });
    if (!res) return;
    renderLibrary();
    if (!res.replace) {
      if (res.sticker) { await openStickerMaker(res.asset); renderLibrary(); }
      return;
    }
    const { box, srcW, srcH } = res;
    const bare = bareSize(item);
    const sx = bare.w / srcW, sy = bare.h / srcH;
    // offset of the piece's center from the photo's center, rotated with the photo
    const dx = (box.x + box.w / 2 - srcW / 2) * sx;
    const dy = (box.y + box.h / 2 - srcH / 2) * sy;
    const a = item.rot * Math.PI / 180;
    await mutate('Cut out a piece', () => {
      delete item.frame;
      item.assetId = res.asset.id;
      item.x += dx * Math.cos(a) - dy * Math.sin(a);
      item.y += dx * Math.sin(a) + dy * Math.cos(a);
      item.w = Math.max(8, Math.round(box.w * sx));
      item.h = Math.max(8, Math.round(box.h * sy));
    });
    if (res.sticker) await stickerItem(item);
  }

  // ---------- keyboard ----------
  function onKey(e) {
    if (isTyping(e) || document.querySelector('dialog[open]')) return;
    if (armedTape && e.key === 'Escape') { armTape(null); return; }
    if (doodling && e.key === 'Escape') { setDoodling(false); return; }
    const item = selected();
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      selectedId = null;
      for (const i of spread.items) group.add(i.id);
      renderSelection();
      return;
    }
    if (mod && ['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault();
      if (e.key === '0') zoomTo(1);
      else zoomBy(e.key === '-' ? 1 / 1.25 : 1.25);
      return;
    }
    if (e.key === 'Escape' && focused() && !item && !group.size && !selecting) { setFocus(false); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (group.size) duplicateGroup(); else duplicate(); return; }
    if (mod) return;
    if (e.key === 'Escape' && selecting) { setSelecting(false); return; }
    if (group.size) {
      const step = e.shiftKey ? 10 : 1;
      const nudge = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (nudge) { e.preventDefault(); mutate('Nudged', () => { for (const i of groupItems()) { i.x += nudge[0]; i.y += nudge[1]; clampToSpread(i, sheetW); } }); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeGroup(); }
      else if (e.key === 'Escape') select(null);
      return;
    }
    if (item) {
      const step = e.shiftKey ? 10 : 1;
      const nudge = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (nudge) { e.preventDefault(); mutate('Nudged', () => { item.x += nudge[0]; item.y += nudge[1]; clampToSpread(item, sheetW); }); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); return; }
      if (e.key === ']') { layer(1); return; }
      if (e.key === '[') { layer(-1); return; }
      if (e.key === 'Escape') { select(null); return; }
      if (e.key === 'Enter' && item.type === 'text') { e.preventDefault(); editText(item.id); return; }
    } else {
      if (isSingle) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') flip(-1);
      if (e.key === 'ArrowRight' || e.key === 'PageDown') flip(1);
    }
  }
  document.addEventListener('keydown', onKey);

  // ---------- after undo/redo ----------
  async function afterHistory(entry) {
    const j = isCollage ? (await get('settings', post.id)) && journal : await getJournal(journal.id);
    if (!j) { go('#/'); return; }
    journal = j;
    sk.el.style.setProperty('--cover', journal.cover);
    const shownTitle = view.querySelector('.journal-title');       // renamed or recolored elsewhere
    if (shownTitle && !isCollage) { shownTitle.textContent = journal.title; shownTitle.style.setProperty('--cover', journal.cover); }
    spreads = await loadSheets();
    if (!spreads.length) { go('#/'); return; }
    const keepSel = selectedId;
    const target = !isSingle && entry.focus?.spreadId ? journal.spreadIds.indexOf(entry.focus.spreadId) : -1;
    const i = target >= 0 ? target : Math.min(idx, spreads.length - 1);
    if (i !== idx) { setHashFor(i); return; }
    await showSpread(i);
    if (keepSel && findItem(keepSel)) select(keepSel);
    await renderLibrary();       // undo may have brought back (or removed) a scrap
  }

  // ---------- go ----------
  fit();
  await renderLibrary();
  await showSpread(route.spread - 1);

  // Her settings changed: update words and redraw, keeping the current spread and selection.
  async function refreshSettings() {
    emptyHint.textContent = settings().text.emptyHint;
    library.querySelector('.lib-title').textContent = settings().text.libraryTitle;
    const keep = selectedId;
    fit();
    await renderSpread();
    if (keep && findItem(keep)) select(keep);
  }

  return {
    showSpread,
    afterHistory,
    refreshSettings,
    unmount() {
      endEditing?.();
      ro.disconnect();
      glide.stop();
      document.body.classList.remove('focusing');
      offHistory();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('paste', onPaste);
      window.removeEventListener('junk:added', onJunkAdded);
    },
  };
}
