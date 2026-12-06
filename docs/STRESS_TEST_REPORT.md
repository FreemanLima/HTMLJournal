# HTMLJournal stress test report

Run on 2026-12-05 against the local copy (`tools/serve.py`, commit `5a70658`), in the Claude desktop built-in browser (Chromium), using a fresh empty origin (`stress.localhost:8765`) so no existing journals were touched. Most actions were driven by script (synthetic clicks, keys and drops), not a real mouse. Nothing in the app was changed.

## Update, 2026-12-06: data-loss fixes

Re-checked against commit `ffef759` (diary written in place, side windows on blog pages), then fixed.

| Bug | Now |
|---|---|
| 1. Second tab overwrites a blog page | Fixed. If both tabs have unsaved words, both versions are kept with a line between them. |
| 2. Second tab wipes journal pieces | Fixed. Page saves are laid over what is stored, piece by piece. |
| 3. Unsaved blog page looks saved | Fixed. A warning shows, writing stays open, and leaving asks first. |
| 4. Diary edit deletes comments | The in-page diary already kept comments. Fixed what remained: two tabs editing one entry, and a failed save closing the entry. |
| 6. Deleted journal still editable | Fixed. The change is refused with a message. |
| 11. Bubble text cut silently | Fixed. A message appears at 200 letters. |

Also: Ctrl+Z no longer reverts a record that another tab has changed since; it says so instead. A screen with a box open now catches up after the box closes.

Checked with two tabs in the built-in browser, with scripted input. A full disk was simulated.

## Update, 2026-12-06: the rest of the list

Also fixed.

| Bug | Now |
|---|---|
| 5. Present packs every page | Fixed. Pages go in only if “also pack my pages” is ticked (off by default). |
| 7. Big mind maps pile up | Fixed. A 121-bubble chain tidies with every bubble on its own spot. |
| 8. “see all” misses bubbles | Fixed. All 121 were in view. |
| 9. Sideways scroll on phones | Fixed. Home, blog page, mind map and journal are 375 wide in all eight looks. On a phone the scrap box now sits under the page. |
| 10. No keyboard use | Fixed. Arrows pick a first bubble, Shift+arrows move between bubbles, and Tab walks the pieces on a journal page. |
| 12. Words accepted as links | Fixed. |
| 13. Failed imports are silent | Fixed. The files are named. |
| 14. Damaged backup blanks the shelf | Fixed. The file is refused, and one bad journal no longer hides the others. |
| 15. Damaged shared mind map | Fixed. Bad bubbles are skipped. |
| 16. Backup stops after a wrong clock | Fixed. |
| 17. Help out of date | Fixed. |

Improvements done: a drop of many photos is one undo step and lands in rows; a blog page stays in writing mode when the look changes; the restore box gives an example of what stays; the default shelf tip no longer says Ctrl+Z undoes anything (a tip you wrote yourself is unchanged); emptying a bubble says the old words were kept; writing taller than the page gets a warning; the diary search reads each entry once; a journal renamed in another tab shows its new name.

Two tabs, also checked now: the same writing edited in both (both kept), a spread deleted under someone typing on it (refused with a message), a rename plus two map moves made from a stale screen (all kept).

Not checked: a real phone, real touch or mouse dragging, a screen reader, the diary search speed, and everything under “Not covered” at the end.

## A. Summary

Okay bestie (｡•̀ᴗ-)✧ your little journal is SO cute and tougher than it looks: undo took 51 glued photos away and put every one back exactly, nasty pasted HTML did nothing, and the present stayed locked. BUT. The worst thing I found made my bows fall off: with the same blog page open in two tabs, **I typed one single letter in the second tab and the whole love letter from the first tab was gone**, with a cheerful "Saved your page ✿" on top. Journals and diary comments get eaten the same way, and when storage is full a blog page pretends it saved. Fix those before anything sparkly. (ง •̀_•́)ง

## B. Bugs, worst first

### 1. A second tab overwrites a blog page
- **Severity:** data loss. **Area:** 13, My pages.
- **Steps:** 1. Open one blog page in tab A and tab B. 2. Press "✎ write" in B and leave the cursor on the paper. 3. In A press "✎ write", type `LOVE LETTER FROM TAB A ` 20 times, press "✓ done". 4. In B type `b` and wait 2 seconds.
- **Expected:** B shows A's words, or refuses to save over them.
- **Actual:** B shows "⚠ This journal changed in another tab: reload before editing further", then saves anyway. The stored page is just `b`. Status: "Saved your page ✿".

### 2. A second tab wipes pieces off a journal page
- **Severity:** data loss. **Area:** 1, Journals.
- **Steps:** 1. Open the same journal in tabs A and B. 2. In B open "? help". 3. In A press "❏ flap" three times. 4. In B close help. The page still shows 0 pieces. 5. In B press "✉ pocket".
- **Expected:** B catches up after the box closes.
- **Actual:** The stored page holds only the envelope. All three flaps are gone. Any open dialog in B triggers this; text being edited takes the same code path (not run).

### 3. A blog page that could not be saved looks saved
- **Severity:** data loss. **Area:** 11, Storage.
- **Steps:** 1. Press "✎ write" on a blog page. 2. Make every database write throw `QuotaExceededError` (I simulated this by replacing `IDBObjectStore.prototype.put`; I did not really fill the disk). 3. Type `SECOND UNSAVEABLE MASTERPIECE`, wait 3 seconds, press "✓ done". 4. Reload or reopen the page.
- **Expected:** A clear "not saved" warning, and a prompt before leaving.
- **Actual:** No status message, no leave-page warning, and "done" shows the new words. The stored page still holds the old text.
- Mind map saves go through the same function, so they are probably silent too (not run).

### 4. Saving a diary edit deletes comments made meanwhile
- **Severity:** data loss. **Area:** 4, Diary.
- **Steps:** 1. In tab A press ✎ on an entry. 2. In tab B add the comment `precious comment from tab B ♡` to it. 3. In A press "save ♡".
- **Expected:** The comment stays.
- **Actual:** The entry has 0 comments. Status: "Saved your entry ✿".

### 5. Wrapping a present packs every page, without saying so
- **Severity:** broken (privacy). **Area:** 9, Presents.
- **Steps:** 1. Make a blog page called `SECRET PAGE`. 2. Wrap any journal as a present. 3. Unlock the file and look inside.
- **Expected:** Only what the dialog lists: the journal, its pictures, the look, home page, diary and guestbook.
- **Actual:** All blog pages and mind maps are inside too (3 of 3 here). The recipient gets them.

### 6. A deleted journal can still be edited in another tab
- **Severity:** broken. **Area:** 1, Journals.
- **Steps:** 1. Open a journal in tab B and open "? help". 2. Delete that journal in tab A. 3. In B close help and press "❏ flap".
- **Expected:** B goes back to the shelf.
- **Actual:** "Added a flap". A page record is written for a journal that no longer exists.

### 7. Big mind maps pile bubbles on top of each other
- **Severity:** broken. **Area:** 14, Mind maps.
- **Steps:** 1. New mind map, click the first bubble. 2. Press Tab, type a word, and repeat until there are 90 children in one chain. 3. Press "✦ tidy".
- **Expected:** A long, readable chain.
- **Actual:** 4 bubbles were already stacked at x = 20000 before tidy. After tidy, positions up to x = 22500 are stored but 11 bubbles are drawn on one spot at x = 20000.

### 8. "◎ see all" does not show all
- **Severity:** broken. **Area:** 14.
- **Steps:** With the 91-bubble map above, press "◎ see all" on a 1004 × 590 desk.
- **Expected:** Every bubble in view.
- **Actual:** 31 of 91 are visible. Zoom stops at 20%.

### 9. Every screen scrolls sideways on a phone
- **Severity:** visual. **Area:** 12, Touch and phone width.
- **Steps:** Set the window to 375 × 812 and open home, a blog page, a mind map or a journal.
- **Expected:** No sideways scroll.
- **Actual:** Everything is 536 px wide (161 px too wide). The bottom status bar will not wrap and stretches the whole page. Hiding it brings the width back to 375.

### 10. A mind map cannot be used with the keyboard alone
- **Severity:** broken. **Area:** 12 and 14.
- **Steps:** 1. Open a mind map. 2. Without the mouse, try to pick a bubble. 3. Or pick one, then press Escape, and try to get it back.
- **Expected:** Some key picks and moves between bubbles.
- **Actual:** No bubble can be focused, and nothing selects one. Tab, Enter, Delete and the arrows only work after a click. Journal pieces cannot be picked one at a time by keyboard either (Ctrl+A picks them all).

### 11. Bubble writing is cut at 200 letters without a word
- **Severity:** data loss (small). **Area:** 14.
- **Steps:** Write 2,000 `x` in a bubble and press Enter.
- **Expected:** A limit you can see while typing.
- **Actual:** 200 are kept. Status says "Wrote in a bubble".

### 12. Ordinary words are accepted as a web link
- **Severity:** broken. **Area:** 14.
- **Steps:** Press "🔗 link" and enter `just text`.
- **Expected:** "That doesn't look like a web address ♡".
- **Actual:** The bubble links to `https://just%20text/`. (`javascript:alert(1)` and `data:` addresses are correctly refused.)

### 13. Files that fail to import disappear silently
- **Severity:** broken. **Area:** 2, Page editor.
- **Steps:** Drop 54 files at once: 51 good PNGs (one is 34.7 MB), a text file renamed `fake.jpg`, a corrupt PNG and `notes.txt`.
- **Expected:** A note saying 3 files could not be added.
- **Actual:** "Added 51 to your scrap box ✿", then "Glued a photo". Nothing mentions the 3.

### 14. A damaged backup can blank the shelf
- **Severity:** broken (needs a damaged or hand-edited file). **Area:** 8, Backup.
- **Steps:** A backup whose journal list is `[{"id":"evil"}]` passes the file check. I then wrote that record into storage directly (not through the restore button) and opened home.
- **Expected:** The file is refused.
- **Actual:** No books and no "new journal" button. Status: "Could not fill the shelf ♡ reload the page". Console: `TypeError: Cannot read properties of undefined (reading 'slice')` at `inkOn (js/journals.js:27)`.
- Also accepted: a backup with no `stores`, and one with `"version":"abc"`.

### 15. A damaged shared site breaks a mind map for the visitor
- **Severity:** broken (needs a hand-edited file). **Area:** 7, Sharing.
- **Steps:** Visit a site file with a map page whose `nodes` is `[null]`, then open it.
- **Actual:** Empty page, "⚠ Something went wrong, the last change may not be saved". Console: `TypeError: Cannot read properties of null (reading 'id')` at `clean (js/mindmap.js:22)`.

### 16. Weekly backup stops if the clock was ever ahead
- **Severity:** broken (rare). **Area:** 8.
- **Steps:** Tick "weekly by itself" with the last backup time 400 days in the future (clock set forward, then back).
- **Expected:** A backup becomes due.
- **Actual:** Not due until real time catches up, and the shelf says "last backup: today ♡".

### 17. Help is out of date
- **Severity:** cosmetic. **Area:** 15, Help.
- "make it yours" lists 5 looks. There are 8 (pixel arcade, y2k chrome and skate zine are missing).
- The mind map tips mention Tab and Shift+Enter, but not Enter to write, Escape, Delete or the arrow keys.
- The trash tip leaves out blog pages and mind maps.

## C. Stress limits

| What | Amount tried | Result |
|---|---|---|
| Photos in one drop | 51 good, one of 34.7 MB | All glued in 4.2 s. 24 ended up stacked on the same bottom-right spot. |
| Undo and redo | 60 undos, 80 redos | Page restored exactly. |
| Journals | 30 | Shelf redrew quickly, no errors. |
| Diary entries | 203 | Home showed 10 entries in about 70 ms. Organizer search takes about 100 ms per keystroke. |
| Text piece on a journal page | 10,568 characters | Piece becomes 25,554 units tall on an 820 page, so most of it hangs off both ends and is cut off. |
| Blog paste | 10,000 characters, no spaces | 14 ms, wraps fine. |
| Mind map | 91 bubbles in one chain | Breaks at about depth 80 (bugs 7 and 8). |
| Flipbook file | 51 pieces | 15.1 MB, built in under 0.5 s, all pictures present. |
| Tracker | 365 full days; 20 presses at once | Recap correct; all 20 counted. |

## D. Improvements

- **Dropping many photos** makes one undo step per photo (51 presses to take back one drop). Make a drop one step, and wrap the pile into rows instead of stacking it in the corner.
- **Switching looks while writing** a blog page drops back to reading mode. The words are kept; keep writing mode too.
- **Restoring a backup** leaves things made afterwards (new diary entries, tracker days). The confirm box says "Anything else stays", but it is easy to read as a full rewind. Name an example.
- **Ctrl+Z and the tracker:** the shelf tip says "Ctrl+Z undoes anything", but tracker logging cannot be undone, so Ctrl+Z after a wrong mood takes back something else instead.
- **Emptying a bubble's words** quietly puts the old words back. Say so, or allow a blank bubble.
- **Long text pieces:** warn, or shrink the writing, when a piece grows taller than the page.

## E. Suggested fixes

| Bug | Suggestion | Confidence |
|---|---|---|
| 1, 2, 6 | In `onOtherTab` (`js/main.js`), don't just warn while busy: remember that the screen is stale, refresh when the box or text edit closes, and block saves until then. | sure |
| 1, 2 | Give each record a revision number and have `commit` (`js/history.js`) refuse a write whose `before` no longer matches storage. | likely |
| 3 | `save()` in `js/pages.js` handles the failure with `queue = job.catch(...)`, so the global warning never fires. Show the message there, and set `writing.saved` only after a successful save so `dirty()` stays true. | sure |
| 4 | In `writeDialog` (`js/diary.js`), re-read the entry before saving and keep its current `comments`. Do the same in `comments()`. | sure |
| 5 | In `collect()` (`js/gift.js`) either drop `listPages()` or name pages in the wrap dialog, ideally with a tickbox. | sure |
| 7 | Raise or remove the ±20000 clamp in `num()` (`js/mindmap.js`), or have `tidyLayout` fold deep branches. | sure |
| 8 | Lower the 0.2 minimum zoom in `fit()` and `zoom()`. | sure |
| 9 | `css/app.css`: add `flex-wrap: wrap` to `.statusbar` and `.statusbar-right`, and `grid-template-columns: minmax(0, 1fr)` to `body`. | likely |
| 10 | Make bubbles focusable, or let Tab/arrows pick one when none is picked and add a key to move between linked bubbles. | likely |
| 11 | Show a counter or stop typing at 200 (`finish()` in `js/mindmap.js`). | sure |
| 12 | In `setLink`, refuse text with spaces or without a dot unless it starts with `http`. | likely |
| 13 | Have `importFiles` (`js/assets.js`) return the skipped names and let `doImport` report them. | sure |
| 14 | In `readBackup` (`js/backup.js`), require a numeric `version`, a `stores` object, and `title`, `cover` and `spreadIds` on journals. Skip a bad book in `bookEl` rather than failing the shelf. | sure |
| 15 | Filter non-objects out of `nodes` in `show()` (`js/mindmap.js`). | sure |
| 16 | In `autoBackupDue`, treat a last-backup time in the future as due. | sure |
| 17 | Update `TOPICS` in `js/help.js`. | sure |

## F. What held up

- Undo and redo across a big page, including tidy on a mind map.
- Pasted `<script>` and `<img onerror>` in a text piece stayed plain text.
- `javascript:` and `data:` links are refused.
- The present: wrong phrase refused, capitals and extra spaces forgiven, phrase not readable in the file.
- Half-downloaded, `{}` and newer-version backups are refused with clear messages.
- Made-up and deleted addresses go home. A broken share link says so.
- A deleted blog page came back from the trash with all 10,000 characters.
- Renaming from the heading and pressing Back right away kept the new name.
- Pomodoro finished correctly across a reload an hour late, and counted one round.
- Opening cover, map and pages repeatedly changed nothing.
- YouTube lookalike domains and empty links are not turned into players.

## Not covered

These need a person, a real device or another browser: cut shapes and lasso, doodles, putting things into envelopes, real mouse dragging and Ctrl+scroll, sounds and page-turn animations, pasting a picture from another site, PDF printing, opening share files in another browser or private window, share links right at the size limit, real video playback (including private videos), extreme customizing through the menu, a contrast check of each of the eight looks, removing a present from the shelf, emptying the trash during a restore, reloading in the middle of a drag or backup, and really filling the browser's storage.
