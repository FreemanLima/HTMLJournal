// Junk Jar sidebar: shows everything she snipped; drag a piece onto a journal page.

const grid = document.getElementById('grid');
const note = document.getElementById('note');
const count = document.getElementById('count');
const defaultNote = note.textContent;

async function items() {
  const all = await browser.storage.local.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith('junk:'))
    .map(([, v]) => v)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

async function render() {
  const list = await items();
  count.textContent = `${list.length} piece${list.length === 1 ? '' : 's'} of junk`;
  if (!list.length) {
    grid.replaceChildren(el('div', { class: 'empty' }, 'your jar is empty ♡', el('br'), 'press “snip this page” to start collecting'));
    return;
  }
  grid.replaceChildren(...list.map(item => {
    const img = el('img', { src: item.dataUrl, alt: item.name, title: `${item.name}\n${item.source}`, draggable: 'true' });
    img.addEventListener('dragstart', (e) => {
      // The journal reads the custom type; the text one is a fallback it can look up by id.
      e.dataTransfer.setData('application/x-junk-jar', JSON.stringify(item));
      e.dataTransfer.setData('text/plain', `junkjar:${item.id}`);
      e.dataTransfer.effectAllowed = 'copy';
    });
    return el('div', { class: 'junk' },
      img,
      el('button', { class: 'del', title: 'Take out of the jar', onclick: () => browser.storage.local.remove(`junk:${item.id}`) }, '×'),
      item.synced ? el('span', { class: 'synced', title: 'Also in your journal’s web junk tab' }, '✿ in journal') : '');
  }));
}

document.getElementById('snip').addEventListener('click', () => {
  note.textContent = defaultNote;
  note.classList.remove('warn');
  browser.runtime.sendMessage({ type: 'snip-active' });
});

document.getElementById('clear').addEventListener('click', async () => {
  const list = await items();
  if (!list.length || !confirm(`Empty the jar? (${list.length} pieces. Ones already in your journal stay there.)`)) return;
  await browser.storage.local.remove(list.map(i => `junk:${i.id}`));
});

browser.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'snip-failed') {
    note.textContent = 'Firefox doesn’t let add-ons snip this page (settings pages, add-on store, PDFs…). Try another tab ♡';
    note.classList.add('warn');
  }
});

browser.storage.onChanged.addListener(render);
render();
