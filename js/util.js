export const uid = () =>
  (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2));

export const clone = (v) => (v == null ? v : structuredClone(v));

export const rand = (min, max) => min + Math.random() * (max - min);

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Create an element: h('div', { class: 'x', onclick }, child, 'text') */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val);
        else el.style[prop] = val;
      }
    }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

let statusTimer;
let idleText = 'Done';
let showingIdle = true;

/** The text the status bar rests on (her "Done" message). */
export function setIdleStatus(text) {
  idleText = text;
  const el = document.getElementById('status');
  if (el && showingIdle) el.textContent = idleText;
}

export function status(msg, sticky = false) {
  const el = document.getElementById('status');
  if (!el) return;
  el.textContent = msg;
  showingIdle = false;
  clearTimeout(statusTimer);
  if (!sticky) statusTimer = setTimeout(() => { el.textContent = idleText; showingIdle = true; }, 4000);
}

export const isTyping = (e) =>
  e.target instanceof HTMLInputElement ||
  e.target instanceof HTMLTextAreaElement ||
  e.target instanceof HTMLSelectElement ||
  e.target?.isContentEditable;
