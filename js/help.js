// "How do I…?" A short guide that is always one button away.

import { h } from './util.js';

const TOPICS = [
  ['✿ your home page', [
    'Side windows: “+ add window” makes a new one, ✎ changes it, × removes it.',
    'Drag a side window by its title bar to move it. The shelf and diary stay in the middle.',
  ]],
  ['✎ your diary', [
    '“write a new entry” opens a page with bold, fonts, colors, pictures, moving effects and little symbols.',
    'You write right there in the diary and it saves by itself; “✓ done” finishes.',
    'Highlight words first, then pick an effect. You can give an entry any date.',
    'Under an entry you can add a collage page, or leave a comment.',
  ]],
  ['❀ your journals', [
    'Click a book to open it. Hover over it to decorate the cover, see the map, rename or delete it.',
    'In a journal, drag pictures from the scrap box. Corners resize, side bars make a piece wider or taller, ↻ rotates.',
    'Drag across empty paper (or use “⬚ select”) to pick up several pieces at once.',
    'By keyboard: Tab walks from piece to piece, arrows nudge it (Shift for bigger steps), Delete unsticks, [ and ] restack, Enter edits writing.',
    'The × on a scrap removes it from your scrap box, built-in stickers and tapes too.',
    'Copied a picture on another site? Press Ctrl+V inside a journal.',
  ]],
  ['✧ your pages', [
    '“my pages” at the top of home: “new page” makes a blog page, an entries page or a mind map, with its own icon.',
    'A photo gallery shows her pictures in a grid (click one to see it big; caption, move or remove with the little buttons), and a card board is a wall of coloured note cards.',
    'An entries page keeps separate dated entries, newest first: “new entry” writes one, “edit” on an entry changes it, and you can change its date.',
    'Pin things: the 📌 on a page tile (or “pin” on the page), or the 📌 on a diary entry, puts it on the pinned shelf at the top of “my pages”. Click a pinned entry there to jump to it.',
    '“🔍 find a page” (under my pages) searches the words on all your pages and mind maps, and can show just one sort.',
    'On a blog page, click the paper and write right on it. It saves by itself; pick the paper, width and a banner picture.',
    'Blog pages have their own side windows: add, edit, remove and drag them like on home.',
    'In a mind map, double-click empty space for a bubble, or a bubble to write in it. Tab makes a branch, Shift+Enter a neighbor.',
    'Mind map keys: arrows pick a first bubble, then move it; Shift+arrows jump to the next bubble that way. Enter writes, Escape stops, Delete removes.',
    'Click a bubble for colors, shapes, sizes, a picture or a web link. “tidy” lines everything up.',
  ]],
  ['🐾 pets', [
    '“🐾 pets” at the bottom: add cats, bunnies and puppies, name them, choose their colour and what they wear.',
    'Rub one to pet it, or pick it up and drop it. Throw them yarn, a carrot or a ball from the same box.',
    'They hop between windows, pounce at the pointer, leave pawprints and sometimes bring a present: click it. They sleep at night and during pomodoro focus.',
    'They stay out of the way while you drag, draw or type. Untick “pets out” to send them to bed.',
  ]],
  ['📱 old phones', [
    '“+ add window” → “old phone”: the pink flip with friends, the pink keyboard phone or the Nokia brick.',
    'It floats: drag it anywhere. ⇲ puts it in a side column, ⇱ lets it loose again. ✎ changes the phone, its message and picture.',
    'The buttons in the picture work: the pair by the screen (or ◀ ▶) change it, 2 4 6 8 or the arrow keys play snake.',
    'Nokia 3310 photo by smial (Free Art License), from Wikimedia Commons.',
  ]],
  ['🧸 toys', [
    '“dump everything” (under my pages) tips copies of your windows, journals, entries and pages onto an empty screen.',
    'Drag and throw them, click empty space to blast, change the gravity, make them bouncy, or shake. Nothing real moves.',
    'Tick “snow” at the bottom: it piles up on things, and wiping the pointer through a pile brushes it off.',
  ]],
  ['👀 share your whole site', [
    '“share my site” lets you tick what goes along. Your friend gets a read-only copy as it is right now.',
    '“save a file” always works. “make a link” works when there is little in it, mostly words.',
    'To see someone else’s, press “visit a site” and pick their file or paste their link.',
  ]],
  ['💌 sharing', [
    'Hover a book and press 💌 (or “share” on its map).',
    '“make a flipbook” saves one file you can send to a friend. “print / PDF” lets you save it as a PDF.',
  ]],
  ['♫ music & video in entries', [
    'While writing, press “music / video” or just paste a YouTube, Spotify or SoundCloud link.',
    'The player appears once the entry is posted. In shared files it becomes a link.',
  ]],
  ['🗂 organize the diary', [
    '“organize” shows every entry as a short list: search it, group it by month, folder or mood, and sort it.',
    'Tick entries to move them into a folder, share them or delete them. Click one to read it.',
  ]],
  ['❀ tracker & to-do', [
    'The tracker keeps each day’s mood, focus rounds and fitness. Drag its title bar to move it.',
    '“my wrapped” turns a month or a year into little recap cards.',
    'Add a to-do window with “+ add window” and tick things off right there.',
  ]],
  ['🍅 timer & music', [
    'Add the pomodoro window with “+ add window”. It keeps counting while you journal.',
    'In favorites & music you can add several songs and switch between them.',
  ]],
  ['⛶ zoom & focus', [
    'Ctrl + scroll (or pinch) zooms into the pages; scroll to move around. Ctrl+0 shows the whole page again.',
    '“focus” in the corner of the desk hides everything but your pages. Esc brings it back.',
  ]],
  ['🗑 trash & backups', [
    'Deleted journals, journal pages with things on them, blog pages, mind maps and diary entries wait in the trash under the shelf.',
    'A wrapped present leaves your blog pages and mind maps out unless you tick “also pack my pages”.',
    'Tick “weekly by itself” and a backup lands in your downloads once a week when you visit.',
    '“share diary” (or 💌 on an entry) saves your writing as a file or PDF.',
  ]],
  ['↶ oops', [
    'Ctrl+Z undoes and Ctrl+Y redoes, until you close or reload the page. Tracker presses are not part of it.',
  ]],
  ['⇩ keeping it safe', [
    'Everything lives in this browser, on this computer. Another browser starts empty.',
    'Press “save backup” on the shelf now and then, and keep the file somewhere safe.',
    '“restore backup” brings it all back, here or in another browser.',
    'Don’t let the browser delete site data when it closes, and don’t use a private window.',
  ]],
  ['✧ make it yours', [
    'The “look” list at the bottom switches the whole site between pink old web, frutiger aero, frutiger metro, dreamy kawaii, dark y2k, pixel arcade, y2k chrome and skate zine.',
    '“customize” at the bottom changes words, colors, fonts, background and cursor.',
  ]],
];

export function openHelp() {
  if (document.querySelector('.help-dialog')) return;
  const dlg = h('dialog', { class: 'window dialog help-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '✿ how do i…? ✿')),
    h('div', { class: 'window-body' },
      h('div', { class: 'help-list' }, TOPICS.map(([title, lines], i) =>
        h('details', { open: i === 0 }, h('summary', {}, title), h('ul', {}, lines.map(l => h('li', {}, l)))))),
      h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'got it ♡'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
