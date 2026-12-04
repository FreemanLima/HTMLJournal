// Doodle pen: strokes drawn straight on the page. One pen session makes one piece
// that can then be moved, resized and layered like anything else.
//
// doodle item: { id, type: 'doodle', x, y, w, h, vw, vh, rot, opacity,
//                strokes: [{ pen, color, size, pts: [[x, y], ...] }] }
// Points are relative to the piece's top-left in a vw × vh box; resizing the
// piece (w, h) stretches the drawing.

import { uid } from './util.js';

export const PENS = {
  pen:    { label: '✒ pen',         width: 1,   opacity: 1 },
  marker: { label: '▍ highlighter', width: 3.5, opacity: .45, blend: true },
  stitch: { label: '┅ stitches',    width: 1,   opacity: 1, dash: (s) => `${s * 2.2} ${s * 2}` },
  dots:   { label: '⁘ dots',        width: 1.6, opacity: 1, dash: (s) => `0.1 ${s * 2.8}` },
};

export const INKS = ['#3a2a1a', '#ff4f9a', '#ff9ec7', '#c9a7ff', '#7cc6f2', '#8fd1a0', '#ffe066', '#ff4f6d', '#ffffff'];

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const r1 = (v) => Math.round(v * 10) / 10;
const widthOf = (s) => s.size * (PENS[s.pen] ?? PENS.pen).width;

/** A smooth line through the points (a single point becomes a dot). */
function pathData(pts) {
  const [first, ...rest] = pts;
  if (!rest.length) return `M${first[0]} ${first[1]}l0.01 0`;
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i], [nx, ny] = rest[i + 1];
    d += `Q${x} ${y} ${r1((x + nx) / 2)} ${r1((y + ny) / 2)}`;
  }
  const last = rest.at(-1);
  return `${d}L${last[0]} ${last[1]}`;
}

function strokeNodes(s) {
  const pen = PENS[s.pen] ?? PENS.pen;
  const d = pathData(s.pts), width = widthOf(s);
  const line = svgEl('path', { d, class: 'ink', stroke: s.color, 'stroke-width': width, 'stroke-opacity': pen.opacity });
  if (pen.dash) line.setAttribute('stroke-dasharray', pen.dash(s.size));
  if (pen.blend) line.style.mixBlendMode = 'multiply';
  // invisible, wider copy so thin lines are still easy to click
  return [line, svgEl('path', { d, class: 'hit', stroke: 'transparent', 'stroke-width': Math.max(width, 18) })];
}

export function doodleSVG(item) {
  const svg = svgEl('svg', { viewBox: `0 0 ${item.vw} ${item.vh}`, preserveAspectRatio: 'none', class: 'doodle' });
  for (const s of item.strokes) svg.append(...strokeNodes(s));
  return svg;
}

/** The piece's strokes in spread coordinates (only valid while it's unrotated and unresized). */
export const canExtend = (item) => item.rot === 0 && item.w === item.vw && item.h === item.vh;
export function spreadStrokes(item) {
  const left = item.x - item.w / 2, top = item.y - item.h / 2;
  return item.strokes.map(s => ({ ...s, pts: s.pts.map(([x, y]) => [x + left, y + top]) }));
}

/** Wrap strokes given in spread coordinates into a piece that fits them snugly. */
export function doodleFrom(strokes, id = uid()) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) {
    const pad = widthOf(s) / 2 + 2;
    for (const [x, y] of s.pts) {
      x0 = Math.min(x0, x - pad); y0 = Math.min(y0, y - pad);
      x1 = Math.max(x1, x + pad); y1 = Math.max(y1, y + pad);
    }
  }
  const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
  return {
    id, type: 'doodle', x: x0 + w / 2, y: y0 + h / 2, w, h, vw: w, vh: h, rot: 0, opacity: 1,
    strokes: strokes.map(s => ({ ...s, pts: s.pts.map(([x, y]) => [r1(x - x0), r1(y - y0)]) })),
  };
}

/** A live preview of the stroke being drawn, laid over the whole sheet. */
export function ghostStroke(stroke, width, height) {
  const svg = svgEl('svg', { class: 'doodle ghost-ink', width, height });
  svg.append(strokeNodes(stroke)[0]);
  return svg;
}
