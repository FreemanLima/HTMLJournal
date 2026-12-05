// Built-in cute cursors, drawn as 32x32 SVGs. `hot` is the click point.
// Each has a dark-ish outline so it stays visible on pink and on white paper.

const O = '#5a2140';   // outline (plum)

const svg = (body) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>${body}</svg>`)}`;

export const CURSORS = {
  ribbon: {
    label: 'Ribbon wand',
    hot: [3, 3],
    url: svg(`
      <path d='M3 3 L19 19' stroke='${O}' stroke-width='6' stroke-linecap='round'/><path d='M3 3 L19 19' stroke='#fff' stroke-width='3' stroke-linecap='round'/>
      <g fill='#ff8fd0' stroke='${O}' stroke-width='1.4' stroke-linejoin='round'><path d='M20 20 C13 10 6 16 11 21 C8 27 16 28 20 20Z'/><path d='M20 20 C30 13 24 6 19 11 C13 8 12 16 20 20Z'/><path d='M21 21 L22 31 L25 27 L30 29Z'/></g>
      <circle cx='20' cy='20' r='3' fill='#fff2a8' stroke='${O}' stroke-width='1.2'/>`),
  },
  neonstar: {
    label: 'Neon arrow',
    hot: [3, 2],
    url: svg(`
      <path d='M3 2 L3 24 L9 19 L13 28 L18 26 L14 17 L22 17 Z' fill='#ff52c0' stroke='#fff' stroke-width='1.8' stroke-linejoin='round'/>
      <path d='M25 18 Q26 24 31 25 Q26 26 25 31 Q24 26 19 25 Q24 24 25 18Z' fill='#6ff6ff' stroke='#2a0d3a' stroke-width='1'/>`),
  },
  hand: {
    label: 'Cartoon hand',
    hot: [9, 1],
    url: svg(`
      <g stroke='${O}' stroke-width='1.6' stroke-linejoin='round' fill='#ffffff'>
        <rect x='6' y='1' width='6' height='16' rx='3'/>
        <path d='M6 14 Q3 14 3 18 L4 24 Q6 30 13 30 L19 30 Q25 30 25 23 L25 15 Q25 12 22 12 Q20 12 20 14 Q20 11 17 11 Q15 11 15 13.5 Q15 11 12 11'/>
        <path d='M15 13.5 L15 17 M20 14 L20 17.5' fill='none'/>
      </g>
      <rect x='8' y='26.5' width='15' height='3.5' rx='1.5' fill='#ff6fae' stroke='${O}' stroke-width='1.2'/>
      <circle cx='9' cy='4' r='1' fill='#ffd1e3'/>`),
  },
  star: {
    label: 'Happy star',
    hot: [16, 2],
    url: svg(`
      <path d='M16 1.5 L20 11 L30.5 11.8 L22.5 18.5 L25 29 L16 23.3 L7 29 L9.5 18.5 L1.5 11.8 L12 11 Z'
        fill='#ffe066' stroke='${O}' stroke-width='1.6' stroke-linejoin='round'/>
      <circle cx='13' cy='15.5' r='1.3' fill='${O}'/><circle cx='19' cy='15.5' r='1.3' fill='${O}'/>
      <path d='M13.5 19 Q16 21.2 18.5 19' fill='none' stroke='${O}' stroke-width='1.3' stroke-linecap='round'/>
      <circle cx='11' cy='18.3' r='1.4' fill='#ff9ec7'/><circle cx='21' cy='18.3' r='1.4' fill='#ff9ec7'/>`),
  },
  bear: {
    label: 'Little bear',
    hot: [16, 16],
    url: svg(`
      <g stroke='${O}' stroke-width='1.5'>
        <circle cx='7' cy='8' r='5' fill='#c98b6b'/><circle cx='25' cy='8' r='5' fill='#c98b6b'/>
        <circle cx='16' cy='18' r='12' fill='#d9a07f'/>
        <ellipse cx='16' cy='22' rx='5.5' ry='4' fill='#f6dccb'/>
      </g>
      <circle cx='7' cy='8' r='2.4' fill='#ffb3cf'/><circle cx='25' cy='8' r='2.4' fill='#ffb3cf'/>
      <circle cx='11.5' cy='16.5' r='1.6' fill='${O}'/><circle cx='20.5' cy='16.5' r='1.6' fill='${O}'/>
      <ellipse cx='16' cy='20.5' rx='2' ry='1.4' fill='${O}'/>
      <path d='M14 23.5 Q16 25 18 23.5' fill='none' stroke='${O}' stroke-width='1.2' stroke-linecap='round'/>
      <circle cx='8.5' cy='21' r='1.8' fill='#ff9ec7' opacity='.8'/><circle cx='23.5' cy='21' r='1.8' fill='#ff9ec7' opacity='.8'/>`),
  },
  heart: {
    label: 'Heart',
    hot: [5, 4],
    url: svg(`
      <path d='M16 29 C8 23 2 18 2 11 C2 6 6 3 10 3 C13 3 15 5 16 7 C17 5 19 3 22 3 C26 3 30 6 30 11 C30 18 24 23 16 29 Z'
        fill='#ff6fae' stroke='${O}' stroke-width='1.6' stroke-linejoin='round'/>
      <path d='M7 9 Q8 6 11 6' fill='none' stroke='#ffffff' stroke-width='2' stroke-linecap='round'/>`),
  },
  wand: {
    label: 'Magic wand',
    hot: [8, 8],
    url: svg(`
      <line x1='12' y1='12' x2='29' y2='29' stroke='${O}' stroke-width='4.5' stroke-linecap='round'/>
      <line x1='12' y1='12' x2='29' y2='29' stroke='#c9a7ff' stroke-width='2.5' stroke-linecap='round'/>
      <path d='M8 1 L10.2 5.8 L15 6.3 L11.4 9.6 L12.4 14.5 L8 12 L3.6 14.5 L4.6 9.6 L1 6.3 L5.8 5.8 Z'
        fill='#ffe066' stroke='${O}' stroke-width='1.3' stroke-linejoin='round'/>
      <circle cx='20' cy='5' r='1.2' fill='#ff6fae'/><circle cx='4' cy='20' r='1' fill='#ff6fae'/>`),
  },
  paw: {
    label: 'Kitty paw',
    hot: [16, 4],
    url: svg(`
      <g fill='#ffffff' stroke='${O}' stroke-width='1.5'>
        <ellipse cx='16' cy='21' rx='9' ry='8'/>
        <ellipse cx='7' cy='11' rx='3.4' ry='4.2'/><ellipse cx='13' cy='6' rx='3.4' ry='4.2'/>
        <ellipse cx='19' cy='6' rx='3.4' ry='4.2'/><ellipse cx='25' cy='11' rx='3.4' ry='4.2'/>
      </g>
      <g fill='#ff9ec7'>
        <ellipse cx='16' cy='22' rx='5' ry='4'/>
        <circle cx='7' cy='11.5' r='1.6'/><circle cx='13' cy='6.5' r='1.6'/>
        <circle cx='19' cy='6.5' r='1.6'/><circle cx='25' cy='11.5' r='1.6'/>
      </g>`),
  },
};
