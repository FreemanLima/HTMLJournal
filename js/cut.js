// The Cut tool: cut a piece out of an image with a rectangle, oval, heart or lasso.
// The result is a PNG with transparent edges, saved to the scrap box.
//
//   const asset = await openCutTool(sourceAsset, { replaceLabel: 'replace on page' });
//   -> { asset, replace, box, srcW, srcH } or null if she cancels.

import { assetURL, saveBlobAsset } from './assets.js';
import { h, status } from './util.js';

const SHAPES = [
  { key: 'rect',  label: '▭ rectangle', hint: 'drag a box · Shift for a square' },
  { key: 'oval',  label: '◯ oval',      hint: 'drag an oval · Shift for a circle' },
  { key: 'heart', label: '♡ heart',     hint: 'drag a heart · Shift keeps it round' },
  { key: 'lasso', label: '✎ lasso',     hint: 'draw around the piece you want, let go to close it' },
];

const VIEW_W = 760, VIEW_H = 500;

/** Add the selection outline to ctx's current path, in image pixels times `k`. */
function tracePath(ctx, sel, k = 1) {
  if (sel.shape === 'lasso') {
    sel.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
    ctx.closePath();
    return;
  }
  const x = sel.x * k, y = sel.y * k, w = sel.w * k, hh = sel.h * k;
  if (sel.shape === 'rect') ctx.rect(x, y, w, hh);
  else if (sel.shape === 'oval') { ctx.moveTo(x + w, y + hh / 2); ctx.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, Math.PI * 2); }
  else {
    ctx.moveTo(x + w / 2, y + hh * 0.28);
    ctx.bezierCurveTo(x + w / 2, y, x, y, x, y + hh * 0.3);
    ctx.bezierCurveTo(x, y + hh * 0.6, x + w / 2, y + hh * 0.8, x + w / 2, y + hh);
    ctx.bezierCurveTo(x + w / 2, y + hh * 0.8, x + w, y + hh * 0.6, x + w, y + hh * 0.3);
    ctx.bezierCurveTo(x + w, y, x + w / 2, y, x + w / 2, y + hh * 0.28);
    ctx.closePath();
  }
}

function bounds(sel, W, H) {
  let x0, y0, x1, y1;
  if (sel.shape === 'lasso') {
    const xs = sel.points.map(p => p[0]), ys = sel.points.map(p => p[1]);
    [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  } else {
    [x0, y0, x1, y1] = [sel.x, sel.y, sel.x + sel.w, sel.y + sel.h];
  }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const usable = (sel) => sel && (sel.shape === 'lasso' ? sel.points.length > 4 : sel.w > 4 && sel.h > 4);

export async function openCutTool(source, { replaceLabel = null } = {}) {
  const img = new Image();
  img.src = await assetURL(source);
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const k = Math.min(VIEW_W / W, VIEW_H / H, 1.5);   // image px -> screen px
  const canvas = h('canvas', { class: 'cut-canvas', width: Math.round(W * k), height: Math.round(H * k) });
  const ctx = canvas.getContext('2d');

  let shape = 'lasso';
  let sel = null;
  let drag = null;

  const hint = h('span', { class: 'hint' });
  const shapeBar = h('div', { class: 'cut-shapes' }, SHAPES.map(s =>
    h('button', { type: 'button', class: 'btn small', dataset: { shape: s.key }, onclick: () => setShape(s.key) }, s.label)));
  const stickerBox = h('input', { type: 'checkbox' });
  const saveBtn = h('button', { type: 'button', class: 'btn primary', disabled: true, onclick: () => finish(false) }, '✿ save to scrap box');
  const replaceBtn = replaceLabel && h('button', { type: 'button', class: 'btn primary', disabled: true, onclick: () => finish(true) }, `✂ ${replaceLabel}`);

  const dlg = h('dialog', { class: 'window dialog cut-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '✂ cut out')),
    h('div', { class: 'window-body' },
      h('div', { class: 'cut-bar' }, shapeBar, h('button', { type: 'button', class: 'btn small', onclick: () => { sel = null; draw(); } }, '↺ start over')),
      h('div', { class: 'cut-stage' }, canvas),
      h('div', { class: 'cut-bar' }, hint,
        h('span', { class: 'dialog-buttons' },
          h('label', { class: 'tiny cut-sticker', title: 'After cutting, give it a die-cut sticker border' }, stickerBox, ' ✿ make it a sticker'),
          h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Cancel'),
          replaceBtn, saveBtn))));

  function setShape(key) {
    shape = key;
    sel = null;
    for (const b of shapeBar.children) b.classList.toggle('on', b.dataset.shape === key);
    hint.textContent = SHAPES.find(s => s.key === key).hint;
    draw();
  }

  let ants = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const ok = usable(sel);
    saveBtn.disabled = !ok;
    if (replaceBtn) replaceBtn.disabled = !ok;
    if (!sel) return;
    // dim everything outside the selection
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    tracePath(ctx, sel, k);
    ctx.fillStyle = 'rgba(60, 10, 40, .55)';
    ctx.fill('evenodd');
    // pink marching ants
    ctx.beginPath();
    tracePath(ctx, sel, k);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.strokeStyle = '#ff4f9a';
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -ants;
    ctx.stroke();
    ctx.restore();
  }
  const antTimer = setInterval(() => { ants = (ants + 1) % 20; if (sel) draw(); }, 80);

  const toImage = (e) => {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(W, (e.clientX - r.left) * (canvas.width / r.width) / k)),
      Math.max(0, Math.min(H, (e.clientY - r.top) * (canvas.height / r.height) / k)),
    ];
  };

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    const p = toImage(e);
    drag = { start: p };
    sel = shape === 'lasso' ? { shape, points: [p] } : { shape, x: p[0], y: p[1], w: 0, h: 0 };
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = toImage(e);
    if (shape === 'lasso') {
      const last = sel.points.at(-1);
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) * k > 2) sel.points.push(p);
    } else {
      let dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
      if (e.shiftKey) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
      sel = { shape, x: Math.min(drag.start[0], drag.start[0] + dx), y: Math.min(drag.start[1], drag.start[1] + dy), w: Math.abs(dx), h: Math.abs(dy) };
    }
    draw();
  });
  const up = () => { if (drag) { drag = null; if (!usable(sel)) sel = null; draw(); } };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  let result = null;
  async function finish(replace) {
    if (!usable(sel)) return;
    const b = bounds(sel, W, H);
    if (b.w < 2 || b.h < 2) return;
    const out = document.createElement('canvas');
    out.width = b.w; out.height = b.h;
    const o = out.getContext('2d');
    o.translate(-b.x, -b.y);
    o.beginPath();
    tracePath(o, sel, 1);
    o.clip();
    o.drawImage(img, 0, 0);
    const blob = await new Promise(r => out.toBlob(r, 'image/png'));
    const asset = await saveBlobAsset(blob, {
      kind: ['texture', 'junk', 'tape'].includes(source.kind) ? source.kind : 'photo',
      name: `cut from ${source.name ?? 'image'}`,
      w: b.w, h: b.h, source: source.source ?? null,
    });
    status('Cut out a piece ✂ it\'s in your scrap box');
    result = { asset, replace, box: b, srcW: W, srcH: H, sticker: stickerBox.checked };
    dlg.close();
  }

  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      clearInterval(antTimer);
      dlg.remove();
      resolve(result);
    });
    document.body.append(dlg);
    setShape('lasso');
    dlg.showModal();
  });
}
