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
| Hosting | **GitHub Pages** from this repo | She opens a link, nothing to install. Pages on a *private* repo needs GitHub Pro; otherwise make the repo public (only code lives here, never her journals). The Pages site itself is public to anyone with the link. |
| Main browser | **Firefox** | Everything is built and tested in Firefox first. |
| Saving | **IndexedDB in her browser + backup file** | Data lives in that browser on that laptop; it does not sync and is not shared with Chrome. The app asks for persistent storage (Firefox shows an "Allow" prompt: she should allow it). Backup file download/load is the safety net and the way to move journals. |
| Folder auto-save | **Not in the Christmas build** | Saving straight into a OneDrive/Drive folder only works in Chrome/Edge. Possible later as a Chrome-only extra. |
| Site address | **Fix the final URL before she starts** | Browser storage is tied to the site address; moving the app later means moving journals via a backup file. |

Firefox checklist for her laptop: don't journal in a private window, and make sure Firefox isn't set to "Delete cookies and site data when Firefox is closed" (or add an exception for the journal site).

### Still open

- Name of the app (is "HTMLJournal" the name she sees?)
- Cover design: built from the same editor, or a few cover templates?
- Guestbook: on the shelf (app-wide) or inside each journal?

## Roadmap

### Christmas build (gift, due 2026-12-24)

1. **Shelf:** several journals, with covers.
2. **Spread editor:** two pages, paper backgrounds, drag/rotate/scale/layer, small random tilt on drop, text.
3. **Full undo/redo.**
4. **Library:** import photos and textures, stored in IndexedDB.
5. **Washi tape:** preset patterns + tape from her images (tiled, torn ends, translucent).
6. **Stickers:** preset sheet + die-cut stickers from her images.
7. **Map view:** all spreads on a desk, freely arrangeable, click to open.
8. **Backup:** export/import a journal as one file.
9. **Old-web UI skin** across the whole app.
10. **Presets:** hearts/stars/sparkles, Christmas/winter, paper & tape basics.
11. **Guestbook.**

### Gift updates (January 2027 onward)

- Photo filters (sepia, faded, grain, halftone)
- Crop and torn edges
- Pen / doodle tool
- Export a journal as a static web page (Neocities-ready)
- Map connections: strings, pins, notes
- Pockets & flaps
- Tablet / touch support
