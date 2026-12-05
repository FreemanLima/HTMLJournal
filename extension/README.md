# Junk Jar (Firefox add-on)

A little companion add-on for HTMLJournal. Collect "web junk" from any page without taking screenshots:

1. Click the **jar button** in the toolbar (or press **Alt+Shift+J**). The page freezes and turns a little dim.
2. Pick a shape (▭ rectangle, ◯ oval, ♡ heart, ✎ lasso) and select what you want.
3. The piece goes into the **Junk Jar sidebar**, which stays open beside the page.
4. **Drag** a piece from the sidebar onto a journal page. It also shows up by itself in the journal's **"web junk"** tab in the scrap box.

Without the add-on, the journal still takes web junk: right-click an image on any site → *Copy Image* → **Ctrl+V** in the journal.

## Files

| File | What it does |
|---|---|
| `manifest.json` | Add-on definition (Manifest V2, Firefox 115+). |
| `background.js` | Toolbar button and shortcut, takes the screenshot, stores pieces in `browser.storage.local`. |
| `shapes.js` + `snip.js` | Injected into the page: the frozen-page overlay where she cuts a shape. |
| `sidebar/` | The jar: a grid of pieces she can drag out or delete. |
| `bridge.js` | Runs only on the journal's address; hands new pieces to the journal, which saves them in its scrap box. |

The journal side is in [`js/junk.js`](../js/junk.js).

## Install

The signed version is on the releases page: [junk-jar-0.1.0.xpi](https://github.com/FreemanLima/HTMLJournal/releases/download/junk-jar-v0.1.0/junk-jar-0.1.0.xpi). Open it in Firefox and click **Add**.

## Try it (temporary, until Firefox restarts)

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. **Load Temporary Add-on…** → choose `extension/manifest.json`.
3. Open the journal (locally: `python tools/serve.py`, then http://127.0.0.1:8765).

## Install it for real (signed, stays installed)

Normal Firefox only keeps add-ons that Mozilla has signed. For a private add-on you sign it as **unlisted**: it is not published in the store, Mozilla's robots check it, and you get an `.xpi` file to install. It's free.

1. Make a developer account at https://addons.mozilla.org/developers/ (a Firefox/Mozilla account).
2. Create API credentials at https://addons.mozilla.org/developers/addon/api/key/ (keep them secret, never commit them).
3. From the repo folder:

   ```powershell
   npx web-ext sign --source-dir extension --channel unlisted --api-key YOUR_KEY --api-secret YOUR_SECRET
   ```

   Or upload by hand. Build the zip with:

   ```powershell
   python tools/pack-extension.py
   ```

   Then upload `web-ext-artifacts/junk-jar-<version>.zip` at addons.mozilla.org → *Submit a New Add-on* → *On your own*. Don't zip the `extension` folder itself: `manifest.json` must be at the top of the zip.
4. The signed file lands in `web-ext-artifacts/`. Open it in her Firefox (drag it into the window) and click **Add**.
5. For a new version: bump `version` in `manifest.json` and sign again.

## Things to know

- **The journal's address must match.** `bridge.js` only runs on the addresses listed under `content_scripts.matches` in `manifest.json` (GitHub Pages under `/HTMLJournal/`, plus localhost for testing). If the journal moves to another address, add it there and re-sign.
- **Some pages can't be snipped:** Firefox blocks add-ons on its own pages (`about:` pages, settings, the add-on store), the PDF viewer and reader view. The sidebar says so when that happens.
- **Snips are what's on screen.** Scroll to what you want first; the overlay captures the visible part of the page.
- **Permissions:** it asks to "access your data for all websites" because it has to take a picture of whatever page she's on. It sends nothing anywhere; pieces stay in Firefox until they're dropped into the journal.
- The shortcut can be changed at `about:addons` → ⚙ → *Manage Extension Shortcuts*.
