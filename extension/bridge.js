// Runs on the journal site. Hands new junk from the jar to the journal page,
// which saves it into the scrap box's "web junk" tab and acknowledges it.
//
// Messages (window.postMessage, same origin only):
//   jar -> page: { source: 'junkjar', type: 'present' | 'items' | 'item', ... }
//   page -> jar: { source: 'journal', type: 'hello' | 'ack' | 'get', ... }

const post = (msg) => window.postMessage({ source: 'junkjar', ...msg }, location.origin);

async function unsynced() {
  const all = await browser.storage.local.get(null);
  return Object.entries(all)
    .filter(([k, v]) => k.startsWith('junk:') && !v.synced)
    .map(([, v]) => v);
}

async function sendUnsynced() {
  const items = await unsynced();
  if (items.length) post({ type: 'items', items });
}

window.addEventListener('message', async (e) => {
  if (e.source !== window || e.origin !== location.origin) return;
  const msg = e.data;
  if (!msg || msg.source !== 'journal') return;

  if (msg.type === 'hello') {
    post({ type: 'present' });
    sendUnsynced();
  } else if (msg.type === 'ack' && Array.isArray(msg.ids)) {
    const keys = msg.ids.map(id => `junk:${id}`);
    const got = await browser.storage.local.get(keys);
    const updates = {};
    for (const [k, v] of Object.entries(got)) updates[k] = { ...v, synced: true };
    if (Object.keys(updates).length) await browser.storage.local.set(updates);
  } else if (msg.type === 'get' && typeof msg.id === 'string') {
    const key = `junk:${msg.id}`;
    const { [key]: item } = await browser.storage.local.get(key);
    post({ type: 'item', requestId: msg.requestId, item: item ?? null });
  }
});

browser.storage.onChanged.addListener((changes) => {
  if (Object.keys(changes).some(k => k.startsWith('junk:'))) sendUnsynced();
});

// Say hi in case the journal loaded before us.
post({ type: 'present' });
sendUnsynced();
