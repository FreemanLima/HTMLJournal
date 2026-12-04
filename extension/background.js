// Junk Jar background: starts snipping, takes the screenshot, stores the pieces.
//
// Storage (browser.storage.local):
//   'junk:<id>' -> { id, dataUrl, w, h, name, source, createdAt, synced }
//   'shape'     -> last used selection shape

async function startSnip(tab) {
  if (!tab?.id) return;
  try {
    await browser.tabs.executeScript(tab.id, { file: '/shapes.js' });
    await browser.tabs.executeScript(tab.id, { file: '/snip.js' });
  } catch (err) {
    // about:, addons.mozilla.org, the PDF viewer and reader view don't allow it.
    browser.runtime.sendMessage({ type: 'snip-failed', reason: String(err?.message ?? err) }).catch(() => {});
  }
}

async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

browser.browserAction.onClicked.addListener((tab) => {
  browser.sidebarAction.open();   // must be called straight from the click
  startSnip(tab);
});

browser.commands.onCommand.addListener(async (name) => {
  if (name === 'snip') startSnip(await activeTab());
});

browser.runtime.onMessage.addListener((msg, sender) => {
  switch (msg?.type) {
    case 'capture':
      return browser.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' });
    case 'save': {
      const item = { ...msg.item, synced: false };
      return browser.storage.local.set({ [`junk:${item.id}`]: item }).then(() => true);
    }
    case 'snip-active':
      return activeTab().then(startSnip);
    default:
      return undefined;
  }
});
