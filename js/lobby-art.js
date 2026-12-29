// 新大廳（js/lobby-new.js）和功能介面（js/lobby-kit.js）共用的線條圖示、貼紙。不用 emoji（使用者 12-16）。
export const I = {
  shield: '<path d="M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z"/>',
  like: '<path d="M7 21V10l5-7c1.4 0 2.3 1.1 2 2.5L13.3 9H19a2 2 0 0 1 2 2.3l-1.3 7.6A2.5 2.5 0 0 1 17.2 21zM3 10h2.5v11H3z" fill="currentColor" stroke="none"/>',
  shop: '<path d="M5 8h14l1 12H4zM9 11V7a3 3 0 0 1 6 0v4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
  crown: '<path d="M3 17h18l1-10-5.5 4L12 4 7.5 11 2 7z" fill="currentColor" stroke="none"/>',
  send: '<path d="M4 12l16-8-5 16-3.5-6.5z"/>',
  news: '<path d="M4 10v4h3l8 4V6L7 10zM18 9.5c1.3 1.5 1.3 3.5 0 5M8 14.5l1 4.5h2"/>',
  task: '<path d="M5 5h14v15H5zM5 9.5h14M9 3v4M15 3v4M9 14.5l2.2 2 4-4"/>',
  set: '<path d="M10.2 5.3L10.4 2.8L13.6 2.8L13.8 5.3L15.5 6.0L17.4 4.4L19.6 6.6L18.0 8.5L18.7 10.2L21.2 10.4L21.2 13.6L18.7 13.8L18.0 15.5L19.6 17.4L17.4 19.6L15.5 18.0L13.8 18.7L13.6 21.2L10.4 21.2L10.2 18.7L8.5 18.0L6.6 19.6L4.4 17.4L6.0 15.5L5.3 13.8L2.8 13.6L2.8 10.4L5.3 10.2L6.0 8.5L4.4 6.6L6.6 4.4L8.5 6.0z"/><circle cx="12" cy="12" r="3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.1"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  idea: '<path d="M9 16c-2.2-1.3-3.5-3.3-3.5-5.6a6.5 6.5 0 0 1 13 0c0 2.3-1.3 4.3-3.5 5.6v1.8H9zM9.7 21h4.6"/>',
  me: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 19.5c.6-4 3-5.5 6-5.5s5.4 1.5 6 5.5M16.5 6H21M16.5 10H21M18 14h3"/>',
  line: '<path d="M21 10.6C21 6.4 17 3 12 3s-9 3.4-9 7.6c0 3.8 3.2 7 7.5 7.6 1.1.2 1 .6.7 2.1 0 .3-.2.9.8.5 1-.4 5.2-3.2 7.1-5.5 1.3-1.5 1.9-3 1.9-4.7z"/><path d="M8 10.8v.1M12 10.8v.1M16 10.8v.1"/>',
  threads: '<path d="M19 7.5C17.7 4.5 15.3 3 12 3c-5 0-8 2.5-8 9s3.5 9 8 9 7-3 7-5-1-5-7-5c-2.5 0-3 1.25-3 2.5C9 15 10 16 11.5 16c2.5 0 3.5-1.5 3.5-5s-2-4-3-4-1.8.3-2.5 1"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  fr: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 19.5c.7-4 3.2-5.3 6.5-5.3s5.8 1.3 6.5 5.3M15.6 4.7a3.6 3.6 0 0 1 0 6.6M18 14.7c2 .7 3.1 2.3 3.5 4.8"/>',
  one: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-5 4-6 8-6s7 1 8 6"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  door: '<path d="M5 21V4l9-1v18M14 6h5v15M3 21h18M11 12v1"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 12L6 5.5M12 12l9-1M12 12l-3 8.5M9 3.5c4 1 7 4 8 8M3.5 15c4 1 8-1 10-4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  ref: '<path d="M19 8a8 8 0 10.8 6M20 4v5h-5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
};
export const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const pic = (vb, x) => `<svg viewBox="${vb}" aria-hidden="true">${x}</svg>`;
export const jersey = (c, n) => pic('0 0 60 56', `<path d="M19 3L3 12l6 14 7-3v30h28V23l7 3 6-14L41 3c-3 6-19 6-22 0z" fill="${c.body}"/><path d="M19 3c3 6 19 6 22 0l4 2c-4 9-26 9-30 0z" fill="${c.trim}"/><path d="M3 12l6 14 3-1.3L6 10.4zM57 12l-6 14-3-1.3 6-14.3z" fill="${c.trim}"/><text x="30" y="42" text-anchor="middle" font-family="Anton,sans-serif" font-size="21" fill="${c.ink}">${+n || 0}</text>`);
export const STICKERS = {
  jersey: jersey({ body: '#F07A3A', trim: '#101723', ink: '#101723' }, 10),
  team: pic('0 0 54 56', '<path d="M27 2l23 7v19c0 13-10 21-23 26C14 49 4 41 4 28V9z" fill="#101723"/><path d="M27 6l19 6v16c0 11-8 17-19 22z" fill="#1E9489"/><path d="M27 6L8 12v16c0 11 8 17 19 22z" fill="#FFB81C"/><circle cx="27" cy="27" r="12" fill="#FFF4DF"/><path d="M27 27l-8-9M27 27l12-1M27 27l-4 11.5M23 15.7c5 1.5 9 5 11 10.5M15.5 31c5 1.5 10-.5 13.5-5" stroke="#101723" stroke-width="2" fill="none"/>'),
  rank: pic('0 0 66 56', '<path d="M23 16h20v38H23z" fill="#FFB81C"/><path d="M3 29h20v25H3z" fill="#1E9489"/><path d="M43 36h20v18H43z" fill="#D8583A"/><g font-family="Anton,sans-serif" font-size="16" text-anchor="middle" fill="#101723"><text x="33" y="37">1</text><text x="13" y="48" fill="#FFF4DF">2</text><text x="53" y="51" font-size="13" fill="#FFF4DF">3</text></g><path d="M33 1l3 5 5.5 1-4 4 1 5.5-5.5-2.5-5.5 2.5 1-5.5-4-4L30 6z" fill="#101723"/>'),
  cup: '<img src="assets/img/lobby2/trophy.webp" alt="">',
};
