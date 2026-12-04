# HTMLJournal: Core Idea & Objective

## One-line pitch

A digital junk journal with an old-web soul: import your pictures and textures, glue them onto pages with washi tape and stickers, and see the whole journal spread out as one big map.

## Who it's for

One person: a junk journaler who loves the old web / indie web / webcore look (Geocities pages, scrapbook Carrd layouts, Neocities sites). It's a gift-sized app, made for her, so it should feel personal and a little handmade, not like a productivity tool.

## Objective

Make the act of digital journaling feel like the physical one: picking scraps, arranging, gluing, taping over edges, slapping on a sticker. The result should look like an indie web page you'd stumble onto in 2004, and the process should feel like sitting at a desk with a glue stick.

**Success looks like:** she makes a page for fun without being asked, and wants to show someone the map view.

## Core concepts

| Concept | What it is |
|---|---|
| **Journal** | A collection of pages, with a cover. Possibly more than one journal. |
| **Page** | A fixed-size sheet with a background (paper texture, color, tiled pattern) and items glued onto it. |
| **Item** | Anything placed on a page: photo, texture scrap, text, sticker, tape. Has position, rotation, scale, layer order. |
| **Library** | Everything she has imported, reusable across pages: her "scrap box". |
| **Washi tape** | A strip (pattern + width + length + torn ends) that sits above other items. |
| **Sticker** | An image with a die-cut white outline and slight shadow. Presets + made-from-her-images. |
| **Map view** | A zoomed-out canvas with every page laid out, pannable and zoomable, click a page to open it. |

## Core loop

1. Open the journal → pick or add a page.
2. Pull things from the library (or import new ones).
3. Drag them onto the page, rotate, resize, layer.
4. Tape them down, add stickers, write something.
5. Flip to the next page, or zoom out to the map to see everything.

## Proposed defaults (partly superseded: see Decisions)

These are my starting assumptions so we have something concrete to argue with:

- **Tech:** a static site, vanilla HTML/CSS/JS (ES modules), no build step, no backend. Hosted on GitHub Pages.
- **Storage:** IndexedDB in the browser for images and pages, plus **export/import as a single file** so nothing is lost if browser data is cleared.
- **Device:** desktop/laptop first (mouse + keyboard), tablet later.
- **Page:** fixed portrait size (roughly A5 proportions), not an infinite canvas.
- **Map layout:** pages in a grid/row in order, with a cork-board or desk background.
- **Placement feel:** free placement, items get a tiny random tilt when dropped, soft paper shadows.
- **Out of scope for v1:** accounts, cloud sync, sharing/publishing online, collaboration, background removal AI.

## Open questions (grill-me list)

Answers get moved into **Decisions** below as we go.

### Platform & storage
1. Where will she use it most: laptop, iPad, phone?
2. Is "it lives in this browser + export a backup file" OK, or does it need to sync between devices?
3. Will she ever want to publish a page online (e.g. Neocities), or is this private?

### Pages
4. Fixed-size pages, or an infinite canvas per page?
5. Single pages or two-page spreads (like an open notebook)?
6. Can pages have pockets, flaps, or tuck-ins (a big part of junk journaling)?
7. One journal or many (with covers)?

### Gluing & items
8. Should photos be croppable / cut with scissors (freehand, shapes, torn-edge)?
9. Image filters (faded, sepia, grain, halftone) to make photos feel like printed ephemera?
10. Text: typed with cute fonts, or also drawing/handwriting with a pen tool?
11. Undo/redo depth: important?

### Washi tape & stickers
12. How does she make tape from an image: tile it along the strip, or stretch?
13. Torn ends on tape, semi-transparent like real washi?
14. Custom stickers: automatic die-cut outline around the image shape (needs transparent PNGs or background removal), or simple rounded-rect sticker?
15. Which preset packs ship: hearts, stars, pixel art, old-web buttons (88x31), Y2K sparkles?

### Map view
16. Map layout: ordered grid, a winding path, or free arrangement she can move pages around on?
17. Is the map just for viewing, or can she edit/connect pages there (strings, arrows, notes)?

### Old-web flavor
18. How far into the aesthetic: should the app's own UI look old-web (beveled buttons, tiled backgrounds, cursor trails, marquee), or a clean UI around old-web pages?
19. Fun extras: visitor counter, guestbook, "under construction" GIFs, music player?

### Scope
20. What's the smallest version she would actually enjoy? (Candidate: one journal, import photos, glue + rotate, one tape style, a few stickers, map view.)
21. Is there a deadline (birthday, anniversary)?

## Decisions

### Grill round 1 (2026-12-04)

| # | Question | Decision | Consequence |
|---|---|---|---|
| 1 | Main device | **Laptop/desktop** | Mouse + keyboard first (drag, scroll-to-scale, shortcuts). Touch is a later nice-to-have. |
| 2 | Storage | **Local in browser + backup file** | IndexedDB, no server, no login. Needs a clear "Download backup" / "Load backup" and a gentle reminder to back up. |
| 5 | Page shape | **Two-page spreads** | The unit of editing and of the map is a *spread* (left + right page with a spine). Items may cross the spine. |
| 18 | App UI style | **Full old-web UI** | The tool itself looks like a 2004 personal site: beveled buttons, tiled backgrounds, pixel fonts, sparkle cursor. |

### Grill round 2 (2026-12-04)

| # | Question | Decision | Consequence |
|---|---|---|---|
| 14 | Custom stickers | **Die-cut around shape** | Outline follows alpha of transparent PNGs; regular photos fall back to a rounded-rect sticker. |
| 12-13 | Custom washi tape | **Tiled, torn ends, translucent** | Pattern repeats along the strip, irregular torn ends, ~80-90% opacity so things show through. |
| 16 | Map layout | **Free arrangement** | Spreads start in order on a desk/cork board; she can drag, cluster and pin them. Map positions are saved. |
| 8-10, 6, 20 | v1 extras | **Photo filters, crop/torn edges, pen/doodle tool** in v1. **Pockets & flaps deferred.** | v1 is bigger than the minimal candidate; plan milestones so a usable build comes before the extras. |

### Grill round 3 (2026-12-04)

| # | Question | Decision | Consequence |
|---|---|---|---|
| 7 | Journals | **Several, with covers** | A "shelf" home screen; each journal has a decoratable cover and its own map. |
| 3 | Publishing | **Export as a web page** | Generate a static HTML site of a journal she can upload to Neocities / GitHub Pages. Fits the indie-web theme. Post-Christmas. |
| 17 | Map connections | **Later, not v1** | v1 map = arrange, view, open. Strings, pins, notes on the map come later. |
| 21 | Deadline | **Christmas 2026** (~3 weeks from 2026-12-04) | Scope is cut into a Christmas build + "gift updates" (see Roadmap). |
| 11 | Undo | **Full undo/redo** | Every action goes through a command history (Ctrl+Z / Ctrl+Y). Must be in the architecture from day one. |
| 15 | Preset packs | **Hearts/stars/sparkles, Christmas/winter, paper & tape basics** | Pixel art / 88x31 buttons not in the first set. |
| 19 | Fun extras | **Guestbook** only | A local guestbook page (a place for love notes). No counter, music player or construction GIFs for now. |

### Hosting & browser (2026-12-04)

| Topic | Decision | Consequence |
|---|---|---|
| Hosting | **GitHub Pages** from this repo | She opens a link, nothing to install. Live since 2026-12-04 at https://freemanlima.github.io/HTMLJournal/, published from `main`. The repo is public (only code and notes live here, never her journals). |
| Main browser | **Firefox** | Everything is built and tested in Firefox first. |
| Saving | **IndexedDB in her browser + backup file** | Data lives in that browser on that laptop; it does not sync and is not shared with Chrome. The app asks for persistent storage (Firefox shows an "Allow" prompt: she should allow it). Backup file download/load is the safety net and the way to move journals. |
| Folder auto-save | **Not in the Christmas build** | Saving straight into a OneDrive/Drive folder only works in Chrome/Edge. Possible later as a Chrome-only extra. |
| Site address | **Fix the final URL before she starts** | Browser storage is tied to the site address; moving the app later means moving journals via a backup file. |

Firefox checklist for her laptop: don't journal in a private window, and make sure Firefox isn't set to "Delete cookies and site data when Firefox is closed" (or add an exception for the journal site).

### Customization & web junk (2026-12-04)

**Everything is hers to change.** The site should feel like *her* site, so she edits it herself through simple menus, no code. The core is built around this:

- All user-facing text, colors, fonts and decorations come from a **settings/theme record** stored in IndexedDB (and included in the backup file), not from hard-coded HTML/CSS.
- The CSS is driven by **CSS variables** that the settings fill in; changes preview live.
- Theme changes go through **undo/redo** like everything else, plus a "reset to default" per section.
- A **"✿ customize" window** (old-web style, tabbed) is the one place to change it all.

Customize menu, first draft of what she can change:

| Area | Settings |
|---|---|
| Words | Site title, welcome marquee text, shelf name, empty-page hint, status bar "Done" text, tip line |
| Colors | Title bar gradient, window color, accent, desk color, page-background tile |
| Background | Built-in tiles (stars, hearts, checker, clouds…) or **her own image as a tiled background** |
| Fonts | UI font, title font, default journal font, the font list in the editor; **upload her own fonts** (.ttf/.otf/.woff, loaded with the FontFace API and stored locally) |
| Cursor | Sparkles on/off, sparkle glyphs and colors, custom cursor image |
| Defaults | Default paper, default photo tilt range, default text color |

**Collect junk from the web.** She can grab images (or any part of a web page) and glue them in, without saving screenshots to disk first. Three ways in, one shared tool after:

1. **Paste:** right-click an image on any site → *Copy Image* → Ctrl+V in the journal. Works in Firefox and Chrome, no permissions. Most reliable path.
2. **Drag in:** drag an image from another browser window straight onto the journal (works for many sites; some only give a link, which may be blocked from loading).
3. **Snip:** a "✂ snip from screen" button uses the browser's screen-sharing picker (`getDisplayMedia`). She shares the window (or screen) showing what she wants, the app freezes a frame, then she cuts. In Firefox, sharing a single *tab* isn't available by default (only window/screen), so the flow is: open the source in its own window → snip → pick that window. Chrome can share a tab directly.

All three open the **Cut tool**: rectangle select or **lasso** (freehand) on the image, producing a PNG with transparency → saved to the scrap box as a "found junk" item (with the source page noted when known). Lasso cuts get transparent edges, so they work directly as die-cut stickers.

The Cut tool is the same tool as the "crop / torn edges" item on the roadmap, so it moves into the Christmas build.

Update: we did build it as a browser extension after all (Junk Jar), with a bridge script that hands pieces to the journal page so it can save them itself.

### Still open

- Name of the app (is "HTMLJournal" the name she sees?)
- Cover design: built from the same editor, or a few cover templates?
- Guestbook: on the shelf (app-wide) or inside each journal?

## Roadmap

### Christmas build (gift, due 2026-12-24)

Done (first slice, 2026-12-04): shelf with covers, spread editor (papers, glue, move/rotate/resize/layer, text), scrap box import, full undo/redo, old-web skin.

Done (2026-12-04): **customization core**: settings record, CSS variables, "✿ customize" window (words, colors, background pattern or her picture, fonts incl. uploading her own, sparkle cursor and cursor picture, defaults), live preview, undoable.

Done (2026-12-04): **pink look**: pink "Strawberry milk" default plus 5 pink-adjacent one-click palettes; **cute cursors** (hand, star, bear, heart, wand, paw, or her own picture). **Cut tool**: rectangle, oval, heart and lasso cuts with transparent edges, from the scrap box or straight on a glued photo (replaces it in place, undoable).

Done (2026-12-04): **web junk collector** as a Firefox add-on, **Junk Jar** (`extension/`): toolbar button / Alt+Shift+J freezes the page, she cuts a rectangle/oval/heart/lasso, pieces collect in a sidebar she drags from, and they sync into the scrap box's "web junk" tab. Fallbacks in the journal: Ctrl+V paste of copied images, and drag-in of images/links. This replaces the in-app "snip from screen" idea. Needs Mozilla signing (unlisted) to stay installed; see extension/README.md.

Done (2026-12-04): **edges with volume**: pieces can hang off the page by an "overhang" margin (default 40, adjustable in customize → defaults) and are cut off past it; dragging something further out makes it bounce back to the edge. Previews use the same drawing code, so overhanging pieces show there too.

Done (2026-12-04): **stickers**: "stickers" tab with a built-in sheet (13 cute + 10 winter, drawn as SVG, baked with a white die-cut border on first use) and her own stickers; sticker maker window (border 0–40, border color) from any scrap-box picture (✿), from a photo on the page (✿ sticker, converts in place), from import on the stickers tab, or chained after the Cut tool ("make it a sticker").

Done (2026-12-04): **washi tape**: "tape" tab with 13 patterns (pink basics + winter) and tape from her own pictures (import, or ▤ on any picture). Pick a tape and drag on the page to lay a strip (Shift keeps it straight, click for a short piece), or drag it over. Torn ends, translucent; width, see-through, re-tear, and corner handle for length/width.

Done (2026-12-04): **tape dispenser**: on the tape tab, pick end shape (torn, straight, zigzag, scallop, wave, ribbon, pointed, round, ticket, heart bites), pattern (16 incl. glitter, linen, holographic), width and opacity, with a live preview; selecting a strip edits it with the same panel. Stickers and photos have an opacity slider.

Done (2026-12-04): **map view** (cover and spreads on a desk, drag to arrange with saved and undoable positions, scroll to zoom, click to open, tidy up) and **covers with depth**: back, spine and front are one decorable sheet (papers, any color, textures, anything from the scrap box), shown as 3D books on the shelf that can be turned around.

Done (2026-12-04): **backup**: one file with every journal, picture, font and setting; restoring returns the journals in it (and the look) to how they were, and leaves newer journals alone. The shelf shows how long ago the last backup was saved.

Done (2026-12-04): **easier editing**: four large corner handles and a bigger rotate knob (clicks level near square angles), and a menu beside the selected piece with its actions and settings.

Done (2026-12-04): **gift unwrap**: "wrap as a present" on a journal saves a file locked with a secret phrase; placed in `gift/` it greets visitors with a present to unwrap.

Done (2026-12-04): **doodle pen**: pen, highlighter, stitches and dots in pink inks or any color; one pen session makes one piece that moves, resizes and layers like the rest.

Done (2026-12-04): **photo effects**: polaroid, white edge, torn paper and postage stamp frames; sepia, faded, black and white, rosy and grainy film looks.

Done (2026-12-04): **pockets and flaps**: envelopes that keep tucked-in pieces and slide them out when opened; paper flaps, and any piece can be made a flap that swings open on a tap.

Done (2026-12-04): **page turn** between spreads and **little sounds** (synthesized, with a mute switch).

Done (2026-12-04): **more papers** (11 new, including Christmas ones) and the **guestbook** (in backups and the wrapped present).

Before December 24: rehearse in Firefox (editing, backup, present unwrap on the live site) and decorate her journal.

### Personal blog home (grill round 5, 2026-12-04)

The home page becomes her own old-web site, in the same pink window style.

| Topic | Decision |
|---|---|
| Place | The home page: journal shelf as the center window, side columns around it, diary below. |
| Layout | Three columns that snap. Drag a window by its title bar; add or remove any window. |
| Windows | About me; pictures and blinkies; dates (mini calendar, countdowns); favorites and music; blank text; blank picture. |
| Music | Paste a Spotify or YouTube link to show their player. |
| Writing | Toolbar editor, with the option to attach a journal-style collage page. |
| Text effects | Basics (bold, italic, fonts, colors, sizes, alignment, highlighter); animated (glitter, rainbow, wavy, blinking, shaking, scrolling); symbol and kaomoji picker. Pictures can be put in entries. |
| Diary | Blog feed, newest first, each entry a window with date and mood; comments under entries. |
| First visit | Decorated by the giver; travels inside the wrapped present. |

Build order:

1. Columns and windows: add, remove, drag; about me, text and picture windows.
2. Diary: toolbar editor, pictures, feed, comments.
3. Text effects and symbol picker.
4. Dates, favorites and music, blinkies.
5. Collage entries.
6. Blog in backups and the wrapped present (check at every step).

Built 2026-12-04: step 1 (columns and windows) and step 2 (diary), both included in backups and the present. Step 3 (text effects and symbol picker) built too. Step 4 (dates, favorites & music, blinkies) built too. Layout changed on request: shelf and diary are fixed in the center, quick links start on the left, about me on the right; only side windows move. Step 5 (collage entries) built too, and step 6 (blog in backups and the present) is covered.

### Gift updates (January 2027 onward)

- Halftone photo filter
- Export a journal as a static web page (Neocities-ready)
- Map connections: strings, pins, notes
- Tablet / touch support
