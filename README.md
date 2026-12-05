# HTMLJournal

> A junk journal that lives in a web page. Cut, glue, tape and sticker your photos onto paper pages, then step back and see the whole journal laid out like a map.

HTMLJournal is a small, personal web app inspired by **junk journaling** and the **old web / indie web / webcore** aesthetic: Geocities-era personal pages, scrapbook-style Carrd layouts, tiled backgrounds, pixel stickers, visitor-counter energy. It's built for one person to make something by hand, not for followers or feeds.

## What it does (planned)

- **Import** photos and textures (paper, fabric, ephemera scans) from your device.
- **Glue** them onto journal pages: drag, rotate, scale, layer, tilt slightly off-straight like real paper.
- **Washi tape**: tape strips that stick over pieces, from built-in patterns or your own images.
- **Stickers**: a sticker sheet of cute presets, plus "make a sticker from any image" (with a white die-cut border).
- **Write**: handwritten-style text, labels, little notes.
- **Map view**: zoom out and see every page of the journal at once, laid out on a big canvas you can pan around.

See [docs/VISION.md](docs/VISION.md) for the core idea, goals, and the open design questions.

## Principles

- **Lightweight.** Plain HTML/CSS/JS, opens in a browser, no account needed.
- **Tactile over tidy.** Things should feel glued, taped and a bit crooked, not snapped to a grid.
- **Her stuff stays hers.** Images and journals are stored locally on her device unless she chooses to export.

## Status

First slice works: shelf of journals, spread editor with importing, gluing, moving/rotating/resizing, text, papers, full undo/redo, a customize menu where she can change every word, color, font, background and cursor (pink palettes and cute cursors built in), a Cut tool (rectangle, oval, heart, lasso), and web junk collecting (Junk Jar add-on + Ctrl+V paste). Stickers (die-cut, built-in cute and winter sheets) are in too. Washi tape too (drag to lay it). The map view (every spread on a desk: drag to arrange, scroll to zoom, click to open), a decorable cover, spine and back, and 3D books on the shelf are in. Backup is in too: "save backup" on the shelf puts every journal, picture, font and setting into one file, and "restore backup" brings it back. A journal can be wrapped up as a locked present that greets the first visit (see [gift/README.md](gift/README.md)). A doodle pen (pen, highlighter, stitches, dots) is in. Photo frames (polaroid, torn, stamp) and film effects are in. Envelope pockets and fold-out flaps are in. Pages turn when flipped and paper sounds play (there is a "sounds" switch). There are 19 papers and a guestbook. After the first couple of visits the site also opens without internet. Diary entries can be given any date, a “? help” button explains the basics, the shelf reminds her to back up after two weeks, and the present is one and done. In journals she can pick up several pieces with a rectangle, make pieces wider or taller with side bars, style text (bold, italic, background, edges, effects, symbols) and remove scraps, built-in stickers and tapes included. A journal opened for the first time arrives closed, and the cover swings open on a click. The home page is a personal blog laid out like an old site: the shelf and diary (formatted entries, pictures, an optional collage page edited like a journal spread, comments) are fixed in the middle, with windows on each side that she can add, edit, remove and drag: quick links, about me, text, pictures, calendar and countdowns, favorites with a Spotify/YouTube player, and blinkies. Writing has moving effects (glitter, rainbow, wavy, blinking, shaking, scrolling) and a box of symbols and kaomoji. The Christmas list is complete; what remains is trying it in Firefox and decorating the present. The first build targets Christmas 2026; see the roadmap in [docs/VISION.md](docs/VISION.md#roadmap).

## Where it runs

- Hosted on **GitHub Pages** from this repo: just a link, nothing to install. Live at https://freemanlima.github.io/HTMLJournal/ (published from `main`, so every push updates it).
- Built for **Firefox on a laptop** (works in Chrome too).
- Journals are saved **in the browser** (IndexedDB) on that device. Use the backup file to keep a safe copy or move journals to another browser/device.

## Running locally

The app uses ES modules, so it needs to be served over http (opening `index.html` directly won't work):

```powershell
python tools/serve.py
```

Then open http://127.0.0.1:8765 in Firefox. The dev server turns off caching so edits show up on reload.

## Code map

| File | What it does |
|---|---|
| `index.html`, `css/app.css` | Page shell and the old-web skin (windows, bevels, papers, shelf, editor). |
| `js/main.js` | Routing (`#/` shelf, `#/j/<id>/<spread>` editor) and global Ctrl+Z / Ctrl+Y. |
| `js/db.js` | IndexedDB wrapper: `journals`, `spreads`, `assets` stores. |
| `js/history.js` | Undo/redo: every action is a list of record changes (before/after). |
| `js/journals.js` | Journal and spread data model and operations. |
| `js/assets.js` | Importing images into the scrap box (downscaled, stored as blobs). |
| `js/help.js` | The “? help” guide. |
| `js/home.js` | Home page: centered layout and the side windows. |
| `js/widgets.js` | Quick links, calendar, favorites & music, blinkies. |
| `js/diary.js` | Diary entries, feed and comments. |
| `js/rich.js` | Writing toolbar and the cleaner for formatted text. |
| `js/textfx.js` | Moving text effects and the symbol box. |
| `js/shelf.js` | The shelf window: journals, new/rename/delete. |
| `js/spreadview.js` | Draws a spread or cover wrap (papers, items, overhang clip) for the editor and previews; `spreadThumbnail()`, `coverFace()`. |
| `js/map.js` | Map view: cover and spreads laid out on a desk. |
| `js/backup.js` | Save everything to one file, and restore it. |
| `js/gift.js` | Wrap a journal as an encrypted present, and the unwrap screen. |
| `js/doodle.js` | Pens and drawn strokes. |
| `js/effects.js` | Photo frames and film effects. |
| `js/pockets.js` | Envelope pockets, paper flaps and the "inside the envelope" tray. |
| `js/turn.js`, `js/sounds.js` | Page-turn animation and little synthesized sounds. |
| `sw.js` | Makes browsers check for new files, so updates show up right away. |
| `js/guestbook.js` | The guestbook. |
| `js/editor.js` | Spread editor: library, glue, move/rotate/resize, text, papers. |
| `js/settings.js` | Her settings: every word, color, font, background and default. Defaults, live preview, undoable saves, CSS variables. |
| `js/customize.js` | The "✿ customize" window (words, colors, background, fonts, cursor, defaults). |
| `js/fonts.js` | Built-in fonts + fonts she uploads (stored locally, loaded with FontFace). |
| `js/tape.js` | Washi tape: preset patterns, tape from her pictures, torn ends. |
| `js/stickers.js` | Stickers: die-cut border baking, the built-in sticker sheet (cute + winter), and the sticker maker window. |
| `js/cut.js` | The Cut tool: rectangle, oval, heart or lasso cut-outs with transparent edges. |
| `js/junk.js` | Web junk: receives pieces from the Junk Jar add-on, plus drop-in and Ctrl+V paste, into the scrap box's "web junk" tab. |
| `extension/` | **Junk Jar**, the Firefox add-on for snipping from any page. See [extension/README.md](extension/README.md). |
| `js/cursors.js` | Built-in cute cursors (hand, star, bear, heart, wand, paw) as SVGs. |
| `js/sparkle.js` | Sparkle cursor trail (shapes/colors from settings). |
