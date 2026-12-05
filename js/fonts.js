// Font registry: built-in fonts + fonts she uploads (stored locally, loaded with FontFace).

import { getAll, put, del, requestPersistence } from './db.js';
import { uid } from './util.js';

export const BUILTIN_FONTS = [
  { key: 'caveat',    label: 'Caveat (handwriting)', css: "'Caveat', cursive" },
  { key: 'special',   label: 'Special Elite (typewriter)', css: "'Special Elite', 'Courier New', monospace" },
  { key: 'gaegu',     label: 'Patrick Hand (cute)', css: "'Patrick Hand', cursive" },
  { key: 'pixel',     label: 'Pixelify (pixel)', css: "'Pixelify Sans', monospace" },
  { key: 'comic',     label: 'Comic Sans', css: "'Comic Sans MS', 'Comic Neue', cursive" },
  { key: 'times',     label: 'Times', css: "'Times New Roman', Times, serif" },
  { key: 'georgia',   label: 'Georgia', css: "Georgia, serif" },
  { key: 'verdana',   label: 'Verdana', css: "Verdana, Tahoma, Geneva, sans-serif" },
  { key: 'trebuchet', label: 'Trebuchet', css: "'Trebuchet MS', sans-serif" },
  { key: 'segoe',     label: 'Segoe (glossy)', css: "'Segoe UI', Frutiger, 'Open Sans', 'Helvetica Neue', sans-serif" },
  { key: 'courier',   label: 'Courier', css: "'Courier New', Courier, monospace" },
];

let uploaded = [];   // { key, label, css, id }

const familyFor = (id) => `hj-font-${id}`;

async function loadFace(rec) {
  const face = new FontFace(familyFor(rec.id), await rec.blob.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  return { key: `u:${rec.id}`, id: rec.id, label: `${rec.name} (mine)`, css: `'${familyFor(rec.id)}', cursive` };
}

/** Load all uploaded fonts into the document. Broken files are skipped. */
export async function loadUploadedFonts() {
  const recs = (await getAll('fonts')).sort((a, b) => a.createdAt - b.createdAt);
  const loaded = await Promise.all(recs.map(r => loadFace(r).catch(err => {
    console.warn('Could not load font', r.name, err);
    return null;
  })));
  uploaded = loaded.filter(Boolean);
}

export async function addFontFile(file) {
  requestPersistence();
  const rec = { id: uid(), name: file.name.replace(/\.(ttf|otf|woff2?)$/i, ''), blob: file, createdAt: Date.now() };
  const font = await loadFace(rec);   // throws if the file isn't a usable font
  await put('fonts', rec);
  uploaded.push(font);
  return font;
}

export async function removeFont(key) {
  const id = key.slice(2);
  await del('fonts', id);
  uploaded = uploaded.filter(f => f.id !== id);
}

let lent = [];           // a visited site's fonts: used to draw it, never listed or saved

export async function lendFont(rec) {
  try {
    const font = await loadFace(rec);
    lent.push(font);
    return () => { lent = lent.filter(f => f !== font); };
  } catch (err) {
    console.warn('Could not load a shared font', err);
    return null;
  }
}

export const allFonts = () => [...BUILTIN_FONTS, ...uploaded];
export const uploadedFonts = () => [...uploaded];

/** CSS font-family for a font key (falls back to the first built-in). */
export function fontCSS(key) {
  return ([...allFonts(), ...lent].find(f => f.key === key) ?? BUILTIN_FONTS[0]).css;
}
