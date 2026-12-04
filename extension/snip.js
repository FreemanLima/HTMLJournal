// Snip overlay, injected into the page when she clicks the Junk Jar button.
// Freezes a screenshot of the visible page, lets her cut a shape, saves it to the jar.

(async () => {
  if (window.__junkJarActive) return;
  window.__junkJarActive = true;
  const { SHAPES, tracePath, bounds, usable } = window.__junkShapes;

  let shot;
  try {
    shot = await browser.runtime.sendMessage({ type: 'capture' });   // before drawing anything
  } catch {
    window.__junkJarActive = false;
    return;
  }
  const img = new Image();
  img.src = shot;
  await img.decode();

  const VW = window.innerWidth, VH = window.innerHeight;
  const s = img.naturalWidth / VW;          // screenshot pixels per CSS pixel
  let { shape = 'lasso' } = await browser.storage.local.get('shape');

  // ---------- DOM (in a closed shadow root so the page's CSS can't touch it) ----------
  const host = document.createElement('div');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      canvas { position: fixed; inset: 0; width: ${VW}px; height: ${VH}px; cursor: crosshair; touch-action: none; }
      .bar {
        position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
        display: flex; gap: 6px; align-items: center; padding: 6px 10px;
        font: 13px Verdana, sans-serif; color: #5a2140;
        background: #fff0f6; border: 2px solid #ff6fae; border-radius: 14px;
        box-shadow: 0 4px 14px rgba(90, 33, 64, .3);
      }
      .bar b { font-family: 'Comic Sans MS', cursive; color: #ff4f9a; white-space: nowrap; }
      button {
        font: 16px/1 Verdana, sans-serif; width: 32px; height: 30px; cursor: pointer;
        color: #5a2140; background: #fff; border: 2px solid #f7a1c4; border-radius: 8px;
      }
      button.on { background: #ff6fae; color: #fff; border-color: #ff4f9a; }
      button.x { width: auto; padding: 0 10px; font-size: 13px; }
      .hint { opacity: .8; }
      .toast {
        position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
        padding: 14px 22px; font: bold 18px 'Comic Sans MS', cursive; color: #fff;
        background: #ff6fae; border-radius: 18px; box-shadow: 0 6px 20px rgba(0,0,0,.3);
        display: none;
      }
    </style>
    <canvas width="${img.naturalWidth}" height="${img.naturalHeight}"></canvas>
    <div class="bar">
      <b>✿ junk jar</b>
      ${SHAPES.map(x => `<button data-shape="${x.key}" title="${x.title}">${x.label}</button>`).join('')}
      <span class="hint">select something · Esc to cancel</span>
      <button class="x" data-cancel>cancel</button>
    </div>
    <div class="toast">✿ saved to your junk jar!</div>`;
  document.documentElement.append(host);

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const bar = root.querySelector('.bar');

  let sel = null, drag = null, ants = 0;

  function setShape(key) {
    shape = key;
    browser.storage.local.set({ shape });
    for (const b of bar.querySelectorAll('[data-shape]')) b.classList.toggle('on', b.dataset.shape === key);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    if (sel) tracePath(ctx, sel, s);
    ctx.fillStyle = 'rgba(90, 20, 60, .45)';
    ctx.fill('evenodd');
    if (sel) {
      ctx.beginPath();
      tracePath(ctx, sel, s);
      ctx.lineWidth = 2 * s;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.strokeStyle = '#ff4f9a';
      ctx.setLineDash([6 * s, 4 * s]);
      ctx.lineDashOffset = -ants * s;
      ctx.stroke();
    }
    ctx.restore();
  }
  const antTimer = setInterval(() => { ants = (ants + 1) % 20; if (sel) draw(); }, 80);

  function close() {
    clearInterval(antTimer);
    host.remove();
    document.removeEventListener('keydown', onKey, true);
    window.__junkJarActive = false;
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  }
  document.addEventListener('keydown', onKey, true);

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cancel !== undefined) close();
    else if (b.dataset.shape) { setShape(b.dataset.shape); sel = null; draw(); }
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    const p = [e.clientX, e.clientY];
    drag = { start: p };
    sel = shape === 'lasso' ? { shape, points: [p] } : { shape, x: p[0], y: p[1], w: 0, h: 0 };
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = [Math.max(0, Math.min(VW, e.clientX)), Math.max(0, Math.min(VH, e.clientY))];
    if (shape === 'lasso') {
      const last = sel.points.at(-1);
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 2) sel.points.push(p);
    } else {
      let dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
      if (e.shiftKey) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
      sel = { shape, x: Math.min(drag.start[0], drag.start[0] + dx), y: Math.min(drag.start[1], drag.start[1] + dy), w: Math.abs(dx), h: Math.abs(dy) };
    }
    draw();
  });
  canvas.addEventListener('pointerup', async () => {
    if (!drag) return;
    drag = null;
    if (!usable(sel)) { sel = null; draw(); return; }
    await save();
  });

  async function save() {
    // Selection is in CSS px; the screenshot is in device px.
    const b = bounds(sel, VW, VH);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(b.w * s));
    out.height = Math.max(1, Math.round(b.h * s));
    const o = out.getContext('2d');
    o.scale(s, s);
    o.translate(-b.x, -b.y);
    o.beginPath();
    tracePath(o, sel, 1);
    o.clip();
    o.drawImage(img, 0, 0, VW, VH);
    const item = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      dataUrl: out.toDataURL('image/png'),
      w: out.width, h: out.height,
      name: document.title || location.hostname,
      source: location.href,
      createdAt: Date.now(),
    };
    await browser.runtime.sendMessage({ type: 'save', item });
    canvas.style.display = 'none';
    bar.style.display = 'none';
    root.querySelector('.toast').style.display = 'block';
    setTimeout(close, 700);
  }

  setShape(shape);
  draw();
})();
