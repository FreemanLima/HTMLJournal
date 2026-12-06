# Development notes

Plain HTML/CSS/ES modules with no build step, served by GitHub Pages from `main`. Data lives in IndexedDB. Run locally with `python tools/serve.py`.

## Code map

| File | What it does |
|---|---|
| `index.html`, `css/app.css` | Page shell and the old-web skin (windows, bevels, papers, shelf, editor). |
| `js/main.js` | Routing (`#/` shelf, `#/j/<id>/<spread>` editor) and global Ctrl+Z / Ctrl+Y. |
| `js/db.js` | IndexedDB wrapper: `journals`, `spreads`, `assets` stores. |
| `js/history.js` | Undo/redo: every action is a list of record changes (before/after). |
| `js/journals.js` | Journal and spread data model and operations. |
| `js/merge.js` | Puts two tabs' changes together, so neither overwrites the other. |
| `js/assets.js` | Importing images into the scrap box (downscaled, stored as blobs). |
| `js/help.js` | The “? help” guide. |
| `js/home.js` | Home page: centered layout and the side windows. |
| `js/sides.js` | The side windows (add, edit, remove, drag), on home and on blog pages. |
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
| `extension/` | **Junk Jar**, the Firefox add-on for snipping from any page. See [extension/README.md](../extension/README.md). |
| `js/cursors.js` | Built-in cute cursors (hand, star, bear, heart, wand, paw) as SVGs. |
| `js/sparkle.js` | Sparkle cursor trail (shapes/colors from settings). |
| `js/pages.js`, `js/mindmap.js` | Her own blog pages, entries pages (`type: 'entries'`, `entries: [{id,title,at,html}]`; `type: 'gallery'` with `photos: [{id,asset,caption}]`; `type: 'cards'` with `cards: [{id,title,text,color,icon}]`) and mind maps, and the icon sitemap. |
| `js/pagesearch.js` | The "find a page" screen (`#/pages`): search, filter and snippets over all pages. |
| `js/siteshare.js`, `js/visit.js` | Sharing the whole site (file or link) and looking at one, read only. |
| `js/physics.js`, `js/dump.js` | The toy box: a small rigid-body engine, and the screen where copies of her things fall. |
| `js/phones.js` | The old phone windows and their pixel screens. |
| `js/pets.js`, `js/petart.js` | The wandering pets and their pixel art. |
| `js/snow.js` | Snow that settles on windows and can be brushed off. |
| `js/share.js` | Share a journal as a self-contained flipbook file, or print it to PDF. |
| `js/looks.js` | The switchable whole-site looks. |
| `js/organize.js` | The diary organizer: search, groups, sorting and folders. |
| `js/tracker.js` | The one tracker window (mood, focus, fitness) and its wrapped recap. |
| `js/pomodoro.js` | The pomodoro timer window. |
| `js/glide.js` | Smooth zooming for the editor and the map. |
| `js/trash.js` | The trash bin for deleted journals, spreads and diary entries. |
| `js/opening.js` | The closed cover shown the first time a journal is opened. |
