// Selection shapes shared by the snip overlay (same shapes as the journal's Cut tool).
// Injected into pages, so it only defines one global and is safe to inject twice.

window.__junkShapes = window.__junkShapes || (() => {
  const SHAPES = [
    { key: 'rect', label: '▭', title: 'Rectangle (Shift: square)' },
    { key: 'oval', label: '◯', title: 'Oval (Shift: circle)' },
    { key: 'heart', label: '♡', title: 'Heart' },
    { key: 'lasso', label: '✎', title: 'Lasso: draw around it' },
  ];

  function tracePath(ctx, sel, k = 1) {
    if (sel.shape === 'lasso') {
      sel.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.closePath();
      return;
    }
    const x = sel.x * k, y = sel.y * k, w = sel.w * k, h = sel.h * k;
    if (sel.shape === 'rect') ctx.rect(x, y, w, h);
    else if (sel.shape === 'oval') { ctx.moveTo(x + w, y + h / 2); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); }
    else {
      ctx.moveTo(x + w / 2, y + h * 0.28);
      ctx.bezierCurveTo(x + w / 2, y, x, y, x, y + h * 0.3);
      ctx.bezierCurveTo(x, y + h * 0.6, x + w / 2, y + h * 0.8, x + w / 2, y + h);
      ctx.bezierCurveTo(x + w / 2, y + h * 0.8, x + w, y + h * 0.6, x + w, y + h * 0.3);
      ctx.bezierCurveTo(x + w, y, x + w / 2, y, x + w / 2, y + h * 0.28);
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

  return { SHAPES, tracePath, bounds, usable };
})();
