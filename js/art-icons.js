// 海報風彩色圖示（12-24 使用者「你畫新的好看的圖示」）：牌位、成就、炫技、球隊徽章。64×64、粗墨邊、遊戲的橘紅／青綠／球黃／深藍／米白
//   artIcon('tier', '新手')、artIcon('ach', 'cannon')、artIcon('emo', 'hi5')、artIcon('team', 'eagle') 回傳一段 <svg>（寬高 1em，跟字一樣大）
const K = '#101723', C = '#FFF4DF', S = '#FFB81C', O = '#E8603C', T = '#1FA596', B = '#2B5FC7', L = '#C9D3E6', D = '#B8401F', M = '#8BE3D3', N = '#1D2C47', SK = '#F4C79C', GL = '#FFF4DF', G2 = '#E08E00';
const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}"${x ? ' ' + x : ''}/>`, c = (x, y, r, f = 'none', e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${e ? ' ' + e : ''}/>`;
const r = (x, y, w, h, q, f = 'none', e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}"${e ? ' ' + e : ''}/>`;
const NS = 'stroke="none"', LN = (d, w = 2.6, col = K) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
const g = (t, s) => `<g transform="${t}">${s}</g>`;
// 好幾塊併成一塊：先畫粗邊、再蓋上顏色，中間不會有接縫
const one = (shapes, f) => `<g fill="${f}" stroke="${K}" stroke-width="5.2">${shapes}</g><g fill="${f}" stroke="none">${shapes}</g>`;
const R = (x, y, w, h, q, t = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}"${t ? ` transform="${t}"` : ''}/>`;
const star = (x, y, a, b, n = 5, rot = -90) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const q = (rot + i * 180 / n) * Math.PI / 180, z = i % 2 ? b : a; return (x + Math.cos(q) * z).toFixed(1) + ' ' + (y + Math.sin(q) * z).toFixed(1); }).join('L') + 'Z';
// 球：黃底、藍色旋轉瓣（跟遊戲的球同配色）
const BALL = c(32, 32, 19, S) + [0, 120, 240].map((a) => g(`rotate(${a} 32 32)`, p('M32 32C30 23 34 15 41 15.3A19 19 0 0 1 50.9 30C45 26 38 27 32 32Z', B) + LN('M35.6 21.500C42 20 47.5 22 50.4 26.5', 1.8))).join('') + c(32, 32, 19);
const ball = (x, y, z) => g(`translate(${x} ${y}) scale(${(z / 19).toFixed(3)}) translate(-32 -32)`, BALL.replace(/stroke-width="1.8"/g, `stroke-width="${(1.8 * Math.min(1.6, 19 / z)).toFixed(1)}"`).replace(/<(circle|path)/g, (m) => m));
const HAND = R(17.5, 17, 7.5, 26, 3.7) + R(25.5, 11, 7.5, 30, 3.7) + R(33.5, 12, 7.5, 30, 3.7) + R(41.5, 18, 7, 26, 3.5) + R(17.5, 31, 31, 22, 9) + R(7, 33, 20, 8, 4, 'rotate(38 17 37)');
const HLINE = LN('M25 19v11M33 16v14M41 19v11', 1.8);
const hand = (f = GL) => one(HAND, f) + HLINE;
const FIST = R(15, 24, 9.5, 20, 4.5) + R(23.5, 21, 9.5, 23, 4.5) + R(32, 21, 9.5, 23, 4.5) + R(40.5, 24, 9.5, 20, 4.5) + R(17, 32, 31, 18, 7);
const FLAME = p('M33 7C35 17 49 22 49 38C49 49 41 56 32 56C23 56 15 49 15 38C15 31 19 27 21 21C24 23 25 26 25.5 29C30 24 34 17 33 7Z', O) + p('M33 27C34 33 41 36 41 44C41 50 37 53.5 32 53.500C27 53.5 23 50 23 44.500C23 40 26 38 27 35C29 36 30 37.5 30.5 39C32 36 33.5 32 33 27Z', S, NS);
const CROWN = p('M11 21L22 31L32 13L42 31L53 21L48 45H16Z', S) + p('M16 45H48V52H16Z', O) + c(11, 20, 3.2, C) + c(32, 12, 3.6, C) + c(53, 20, 3.2, C) + c(32, 37, 3, T);
const BOLT = p('M37 6L14 36H29L24 58L50 26H34Z', S) + p('M37 6L14 36H20L34 16Z', C, NS) + p('M37 6L14 36H29L24 58L50 26H34Z');
const STAR = p(star(32, 33, 23, 10.5), S) + p('M32 10V33L10.1 25.900L25.8 24.500Z', C, NS + ' opacity=".55"') + p(star(32, 33, 23, 10.5));
const BRICK = (x, y, w, h) => r(x, y, w, h, 2, O) + LN(`M${x} ${y + h / 3}h${w}M${x} ${y + h * 2 / 3}h${w}M${x + w / 3} ${y}v${h / 3}M${x + w * 2 / 3} ${y}v${h / 3}M${x + w / 6} ${y + h / 3}v${h / 3}M${x + w / 2} ${y + h / 3}v${h / 3}M${x + w * 5 / 6} ${y + h / 3}v${h / 3}M${x + w / 3} ${y + h * 2 / 3}v${h / 3}M${x + w * 2 / 3} ${y + h * 2 / 3}v${h / 3}`, 2.2);
const SHIELD = 'M32 7L53 14V30C53 44 44 53 32 58C20 53 11 44 11 30V14Z';

export const GLYPH = {
  ball: BALL, flame: FLAME, crown: CROWN, bolt: BOLT, star: STAR,
  chick: LN('M32 14V7M32 13L38 9M32 13L26 9', 2.6) + c(32, 29, 15, S) + c(26, 27, 2.4, K, NS) + c(38, 27, 2.4, K, NS) + p('M28 32H36L32 37.500Z', O) + p('M13 35L20 41L26 35L32 41L38 35L44 41L51 35C51 48 43 57 32 57S13 48 13 35Z', C) + LN('M22 49C24 51.5 27 53 30 53', 2.2, '#D9C9A6'),
  sprout: p('M13 54C15 45 49 45 51 54Z', D) + LN('M32 48V27', 4) + p('M32 34C32 21 23 14 9 14C9 27 18 34 32 34Z', T) + p('M32 27C32 16 40 9 54 9C54 21 45 27 32 27Z', M) + LN('M17 20L27 29M47 14L37 22', 2),
  robot: LN('M32 20V12') + c(32, 10, 4, O) + r(8, 30, 8, 13, 3, T) + r(48, 30, 8, 13, 3, T) + r(13, 20, 38, 34, 9, L) + r(18.5, 27, 27, 14, 6, N) + c(26, 34, 3, S, NS) + c(38, 34, 3, S, NS) + LN('M26 47.500H38', 2.6),
  pillar: r(14, 50, 36, 7, 1.5, O) + r(14, 9, 36, 7, 1.5, O) + p('M20 16H44L42 50H22Z', C) + LN('M28 20V46M36 20V46', 2.2) + r(18, 16, 28, 5, 1, S),
  jersey: p('M21 9C22 18 19 24 11 27V56H53V27C45 24 42 18 43 9H37C37 18 27 18 27 9Z', O) + p('M21 9C22 18 19 24 11 27V32C22 29 27 21 27 9ZM43 9C42 18 45 24 53 27V32C42 29 37 21 37 9Z', C) + LN('M28 35L33 31.500V49M28 49H38', 4.2, C),
  medal: p('M16 6H28L36 28L26 33Z', O) + p('M48 6H36L28 28L38 33Z', T) + c(32, 42, 15, S) + c(32, 42, 10.5, G2, NS) + p(star(32, 42, 8.5, 3.8), C, NS),
  trophy: LN('M18 16H10C10 26 14 31 21 32M46 16H54C54 26 50 31 43 32', 4) + p('M17 9H47V22C47 33 41 39 32 39S17 33 17 22Z', S) + p('M23 13C23 26 25 31 29 34', 'none', `stroke="${C}" stroke-width="3"`) + p('M28 38H36V47H28Z', G2) + r(20, 47, 24, 9, 2, O) + p(star(32, 22, 7, 3.1), O, NS),
  book: p('M7 15C17 12 26 13 32 18C38 13 47 12 57 15V52C47 49 38 50 32 55C26 50 17 49 7 52Z', O) + p('M11 12C19 10 27 11 32 16V49C27 45 19 44 11 46Z', C) + p('M53 12C45 10 37 11 32 16V49C37 45 45 44 53 46Z', C) + LN('M16 20C20 19.5 24 20 27 22M16 28C20 27.5 24 28 27 30', 2.2) + p('M41 11V29L45 25.500L49 29V11Z', T),
  kick: p('M10 6H24L25 27L41 37C45 40 44 48 39 48H17C12 48 10 45 10 40Z', O) + p('M10 6H24L24.5 17H10Z', C) + LN('M10 11.500H24', 2.6, T) + p('M10 42H43.500C43.5 46 42 48 39 48H17C12 48 10 45 10 42Z', C) + LN('M28 30L24.5 33.500M33 33L29.5 36.5', 2.2, C) + ball(50, 24, 9.5) + LN('M44 11L41 7M52 10V5', 2.6),
  spike: one(R(8, 37, 30, 12, 6, 'rotate(-42 23 43)') + R(28, 18, 9, 17, 4.5, 'rotate(28 32 26)') + R(24, 20, 16, 13, 6, 'rotate(-42 32 26)'), SK) + p('M6 46L16 57L26 47L16 36Z', O) + ball(44, 20, 12.5) + LN('M36 52L46 40M46 55L53 46', 3, S),
  set: one(R(12, 34, 13, 24, 5) + R(12, 25, 6, 18, 3, 'rotate(-14 15 34)') + R(18, 23, 6, 18, 3) + R(23, 26, 6, 15, 3, 'rotate(20 26 34)'), SK) + one(R(39, 34, 13, 24, 5) + R(46, 25, 6, 18, 3, 'rotate(14 49 34)') + R(40, 23, 6, 18, 3) + R(35, 26, 6, 15, 3, 'rotate(-20 38 34)'), SK) + r(10, 50, 17, 9, 2, T) + r(37, 50, 17, 9, 2, T) + ball(32, 16, 11),
  block: one(R(13, 20, 11, 34, 4) + R(12, 8, 5, 18, 2.5) + R(17, 6, 5, 18, 2.5) + R(22, 9, 5, 16, 2.5), SK) + one(R(40, 20, 11, 34, 4) + R(37, 9, 5, 16, 2.5) + R(42, 6, 5, 18, 2.5) + R(47, 8, 5, 18, 2.5), SK) + r(5, 34, 54, 22, 0, N) + LN('M14 38V56M23 38V56M32 38V56M41 38V56M50 38V56M5 45H59M5 51H59', 1.6, L) + r(5, 33, 54, 6, 1, C),
  cross: r(9, 9, 46, 46, 3, T) + LN('M9 32H55M9 23H55M9 41H55', 2.4, C) + LN('M18 18L46 46', 4.5, K) + c(18, 18, 7, O) + c(46, 46, 7, S) + r(9, 9, 46, 46, 3),
  cannon: g('rotate(-28 30 32)', r(12, 22, 38, 19, 8, N) + r(46, 19, 8, 25, 2.5, S) + LN('M24 22V41', 2.6, L)) + c(23, 46, 11, S) + c(23, 46, 4, C) + LN('M23 35V42M23 50V57M12 46H19M27 46H34', 2.4) + p(star(54, 10, 9, 4, 6), S),
  line: p('M3 55L16 15H47L61 55Z', T) + p('M40 15H47L61 55H50Z', C) + LN('M8 40H56', 2, C) + p('M3 55L16 15H47L61 55Z') + ball(45, 30, 12) + LN('M27 5L37 18M18 9L29 25', 3.4, S),
  sky: p('M20 48C14 34 30 14 58 6C54 18 57 24 48 40C42 50 30 54 20 48Z', O) + p('M22 46C20 36 34 22 50 15C47 24 48 30 41 39C36 46 28 49 22 46Z', S, NS) + ball(22, 43, 14),
  rocket: p('M24 46C22 52 25 56 32 61C39 56 42 52 40 46Z', S) + p('M20 30L9 41V52L22 46ZM44 30L55 41V52L42 46Z', T) + p('M32 4C42 12 46 24 43 47H21C18 24 22 12 32 4Z', C) + p('M32 4C38 9 41.5 14.5 43 21H21C22.5 14.5 26 9 32 4Z', O) + c(32, 30, 6, B) + LN('M29 29C29.5 27.5 30.5 27 32 27', 2, C),
  cloche: LN('M24 9C21 6 27 4 24 1M40 9C37 6 43 4 40 1', 2.4, C) + ball(32, 17, 7.5) + p('M9 45C9 32 19 24 32 24S55 32 55 45Z', L) + LN('M17 40C18 34 22 31 27 29.5', 3.2, '#FFFFFF') + r(4, 45, 56, 8, 4, S),
  libero: p(SHIELD, B) + p('M32 7L53 14V30C53 44 44 53 32 58Z', '#1D479C', NS) + p(SHIELD) + ball(32, 31, 14),
  target: c(32, 34, 23, C) + c(32, 34, 16.5, O) + c(32, 34, 10, C) + c(32, 34, 4.2, O) + LN('M32 34L50 14', 4) + p('M46 18L47 9L55 3L56 9L61 10L55 18Z', S),
  iron: p(SHIELD, O) + LN('M11.5 22H52.500M11.5 34H52.500M17 45H47M32 8V22M22 22V34M42 22V34M32 34V45M24 45V53M40 45V53', 2.2) + p(SHIELD) + LN('M17 18.500L26 15.5', 3, '#FFB39A'),
  dive: LN('M5 57H59', 3.4, S) + one(R(17, 37, 27, 11, 5.5, 'rotate(-14 30 42)'), O) + one(R(3, 44, 20, 7, 3.5, 'rotate(12 13 47)') + R(5, 34, 18, 7, 3.5, 'rotate(16 14 38)'), SK) + one(R(40, 41, 18, 6.5, 3.2, 'rotate(18 41 44)'), SK) + c(45, 29, 8, SK) + p('M37 28C36 20 43 18 48 20C54 21 54 27 53 29C49 27 44 26 37 28Z', N) + ball(54, 45, 6.5),
  hat: ball(32, 14, 10) + p('M17 18H47L44 47H20Z', N) + p('M19 36.500H45L44 47H20Z', O) + p('M6 46C14 51 50 51 58 46C58 54 46 58 32 58S6 54 6 46Z', N) + p(star(52, 14, 7, 2.6, 4), S) + p(star(11, 25, 5.5, 2, 4), S),
  self: p('M32 6A26 26 0 1 1 8 22L2.5 18.500L18 9L20.5 27L15 25A18.5 18.5 0 1 0 32 13.500Z', T) + ball(32, 32, 11.5),
  stop: p('M21 6H43L58 21V43L43 58H21L6 43V21Z', O) + p('M22.5 10H41.500L54 22.500V41.500L41.5 54H22.500L10 41.500V22.500Z', 'none', `stroke="${C}" stroke-width="2.2"`) + g('translate(9.5 9) scale(.7)', one(HAND, C) + HLINE),
  comeback: p('M5 17L14 9L27 26L35 19L46 32', 'none', `stroke="${K}" stroke-width="0"`) + r(6, 40, 10, 17, 1, L) + r(20, 47, 10, 10, 1, L) + r(34, 35, 10, 22, 1, M) + r(48, 24, 10, 33, 1, T) + p('M4 24L9 18L25 32L42 13L36 8L58 4L55 26L49 20L26 44Z', S),
  hidden: r(12, 6, 40, 52, 5, N) + r(17, 11, 30, 42, 3, 'none', `stroke="${S}" stroke-width="2"`) + LN('M25 26C25 17 39 17 39 26C39 31 32 31.5 32 37', 5, S) + c(32, 44.5, 3.2, S, NS),
  hi5: LN('M4 20L10 24M2 34H9M60 20L54 24M62 34H55', 4, S) + hand(),
  taunt: p('M6 10H58V44H34L22 57V44H6Z', O) + LN('M16 19V35M27 19V35M16 27H27M34 35L40.5 19L47 35M36.5 30H44.5', 4.4, C),
  punch: p(star(40, 27, 27, 14, 9), S) + p('M4 46L14 58L30 46L19 32Z', T) + g('rotate(-38 32 34) translate(4 -2) scale(.86)', one(FIST, GL) + LN('M24 30V40M33 28V40M41 30V40', 2)),
  dash: LN('M3 22H15M2 33H12M5 44H14', 3.6, S) + p('M19 18L34 15L38 27L55 36C60 38 60 47 56 47H22C18 47 17 44 17 40Z', B) + p('M17 41H59C59 46 58 50 55 50H22C18 50 17 46 17 41Z', C) + LN('M36 24L31 26M39.5 29L35 32M45 32.500L41 36', 2.6, C) + p('M19 18L34 15L35.3 19L19 23Z', S),
  bear: c(15, 18, 8.5, '#8A5230') + c(49, 18, 8.5, '#8A5230') + c(15, 18, 3.5, SK, NS) + c(49, 18, 3.5, SK, NS) + p('M32 11C38 11 41 12 45 15L50 21L51 28L56 33L51 38L52 45L44 49L41 55L32 53L23 55L20 49L12 45L13 38L8 33L13 28L14 21L19 15C23 12 26 11 32 11Z', '#A9683F') + p('M32 33C39 33 42 37 42 41C42 46 37 48 32 48S22 46 22 41C22 37 25 33 32 33Z', SK) + p('M28 36H36L32 41Z', K) + LN('M19 24L27 27M45 24L37 27', 3) + c(24, 30, 2.4, K, NS) + c(40, 30, 2.4, K, NS) + LN('M32 41V44M28 45.500C30 44 34 44 36 45.5', 2),
  shake: c(32, 34, 17, SK) + p('M14 33C12 17 22 11 33 12C45 12 52 21 50 33L45 27L18 26Z', N) + p('M15 26H49V32H15Z', O) + LN('M23.5 38.5L28.5 41M40.5 38.5L35.5 41', 3) + LN('M28 46.5H36', 2.6) + LN('M8 21C3 29 3 38 7 45M56 21C61 29 61 38 57 45', 4, S),
  thumb: r(6, 29, 13, 27, 2.5, O) + one(R(20, 29, 32, 9, 4.5) + R(20, 36, 32, 8, 4) + R(20, 42, 30, 8, 4) + R(20, 48, 27, 8, 4) + R(19, 30, 20, 25, 5) + R(26, 8, 10.5, 30, 5, 'rotate(10 31 23)'), GL) + LN('M42 38H50M41 44H49M40 49.500H47', 2),
  clap: LN('M10 14L15 20M23 5L25 12M4 27L11 29', 3.6, S) + g('translate(21 8) rotate(22 32 32) scale(.72)', one(HAND, L)) + g('translate(3 17) rotate(-12 32 32) scale(.78)', hand()),
  cheer: p('M10 27L46 9V53L10 39Z', S) + p('M22 21L34 15V48L22 43.7Z', O, NS) + p('M10 27L46 9V53L10 39Z') + '<ellipse cx="46" cy="31" rx="6.5" ry="22" fill="' + D + '"/>' + r(5, 25, 8, 16, 3, N) + p('M17 42L22 57H30L27 45.5Z', N) + LN('M56 17L61 13M58.5 31H64M56 45L61 49', 3.6, C),
  fireball: p('M34 1C36 10 50 14 54 28C60 45 48 61 32 61C16 61 4 46 10 29C12 24 15 21 16 15C20 17 22 20 22.5 24C28 18 34 11 34 1Z', O) + p('M34 15C36 22 46 25 48 34C51 47 43 56 32 56C21 56 13 47 16 35C18 31 20 29 21 26C24 28 25 30 25.5 32C31 28 34 22 34 15Z', S, NS) + ball(32, 41, 13.5),
  // 12-30 八個新炫技
  nono: LN('M11 26C8 19 8 12 11 6M4 28C0 19 0 10 4 2M34 24C36 19 36 13 34 8', 3.6, S) + one(R(18, 4, 10, 40, 5) + R(18, 32, 31, 26, 9) + R(27.5, 28, 8, 14, 4) + R(34.5, 29, 8, 14, 4) + R(41, 31, 8, 14, 4), GL) + LN('M29.5 32V41M36.5 32.500V41M43 34V41', 2) + g('translate(3 1)', one(R(15, 42, 25, 8.5, 4.2, 'rotate(-8 27 46)'), GL)) + c(50, 15, 9.5, O) + LN('M46 11L54 19M54 11L46 19', 3.4, C),
  shh: c(32, 29, 22, SK) + p('M10 28C8 12 20 4 33 5C47 5 56 14 54 28L46 20L20 21Z', N) + LN('M21 27.500L27 28.5M43 27.500L37 28.5', 3) + one(R(28, 30, 8.5, 26, 4.2) + R(24, 47, 24, 15, 6), GL) + LN('M34 52H46M34 57H45', 2),
  dust: p('M4 61C4 45 13 38 27 37H37C51 38 60 45 60 61Z', O) + p('M23 37H41L32 47Z', C) + c(27, 20, 12.5, SK) + p('M14 20C13 8 21 4 29 5C38 6 41 12 39 20L33 15L20 15Z', N) + g('translate(27 13) rotate(18 20 20) scale(.62)', one(HAND, GL)) + LN('M55 19L60 13M58 27H63M47 12L48 6', 3.4, S) + c(59, 38, 2.6, L) + c(62, 45, 1.8, L),
  point: c(51, 17, 8, S) + p('M38 45C38 32 43 27 51 27S64 32 64 45Z', T) + one(R(14, 27, 34, 9.5, 4.7) + R(8, 30, 23, 22, 8) + R(12, 22, 16, 9, 4.5, 'rotate(-24 20 26)'), GL) + r(2, 30, 10, 23, 2.5, O) + LN('M23 40H30M22 46H29', 2),
  sorry: one(R(19, 8, 12, 38, 6, 'rotate(7 25 44)') + R(16, 33, 13, 20, 6), GL) + one(R(33, 8, 12, 38, 6, 'rotate(-7 39 44)') + R(35, 33, 13, 20, 6), GL) + LN('M32 14V52', 2.4) + p('M12 47L30 53V63H8Z', O) + p('M52 47L34 53V63H56Z', O) + LN('M10 14L15 19M54 14L49 19M5 27H11M59 27H53', 3.2, S),
  towel: LN('M4 58H60', 3.4, S) + p('M10 24L48 17L57 47L17 54Z', C) + p('M17 22.700L23.5 21.500L32 51.400L25 52.600Z', T, NS) + p('M36 19.200L42.5 18L51.5 48L45 49.100Z', T, NS) + p('M10 24L48 17L57 47L17 54Z') + g('translate(15 1) scale(.6)', one(HAND, GL)) + p(star(9, 12, 7, 2.6, 4), S) + p(star(57, 9, 5.5, 2, 4), S),
  lie: r(2, 2, 60, 60, 9, T) + one(R(28, 26, 8, 30, 4, 'rotate(24 32 34)') + R(28, 26, 8, 30, 4, 'rotate(-24 32 34)'), N) + one(R(6, 22, 26, 7.5, 3.7, 'rotate(14 30 26)') + R(32, 22, 26, 7.5, 3.7, 'rotate(-14 34 26)'), SK) + r(22, 20, 20, 21, 5, O) + c(32, 13, 8, SK) + p('M23.500 12C24 3 40 3 40.500 12L36 9H28Z', N) + LN('M47 45H55L47 54H55', 3, C),
  chest: p(star(32, 31, 21, 10, 9), S) + c(15, 13, 8.5, SK) + p('M6 12C6 2 22 1 24 9L16 9Z', N) + p('M5 26C12 21 23 23 30 31C29 40 24 46 21 51H7Z', O) + LN('M9 30L2 41', 5.5) + c(49, 13, 8.5, SK) + p('M58 12C58 2 42 1 40 9L48 9Z', N) + p('M59 26C52 21 41 23 34 31C35 40 40 46 43 51H57Z', B) + LN('M55 30L62 41', 5.5) + LN('M12 57H20M44 57H52', 3, L),
  hangup: p('M17 36H47L56 57H8Z', T) + c(32, 47, 6.5, C) + p('M7 22C7 6 57 6 57 22V32H42V23H22V32H7Z', O),
  eagle: p('M12 50C7 26 20 9 38 9C50 9 57 18 57 28L49 26C49 34 45 38 41 39L46 45L38 45L41 53L32 50L30 57L22 51L15 57Z', C) + p('M38 19C50 17 59 23 58 36C55 32 50 31 45 32C40 33 37 28 38 19Z', S) + LN('M28 20L38 24', 3.6) + c(35, 26, 2.8, K, NS) + LN('M20 32L26 34M18 40L25 41', 2.4, '#CDBB95') + LN('M45 26C49 26 52 27 54 29', 2),
  tiger: p('M10 7L23 13H41L54 7L53 23L57 34L49 45L41 55H23L15 45L7 34L11 23Z', '#F58A2B') + p('M14 13L20 16L15 21ZM50 13L44 16L49 21Z', C, NS) + p('M8 34L18 37L27 33L32 38L37 33L46 37L56 34L49 45L41 55H23L15 45Z', C, NS) + p('M28 13H36L32 22ZM20 14L26 14L25 20ZM44 14L38 14L39 20ZM9.5 28L18 30L10 32ZM54.5 28L46 30L54 32ZM12 41L20 41L15 45ZM52 41L44 41L49 45Z', K, NS) + p('M10 7L23 13H41L54 7L53 23L57 34L49 45L41 55H23L15 45L7 34L11 23Z') + p('M17 25L28 29L25 32H19ZM47 25L36 29L39 32H45Z', S, 'stroke-width="2"') + p('M27 37H37L32 42.500Z', O, 'stroke-width="2"') + LN('M32 42V46M25 47C28 49 31 48 32 46C33 48 36 49 39 47', 2.2),
  wave: p('M4 50C5 26 19 10 38 11C51 12 58 21 56 30C52 23 44 22 40 26C35 31 39 40 50 42L60 50Z', B) + p('M10 50C12 32 21 19 34 17C28 24 28 36 38 42C32 42 27 40 24 36C24 42 27 47 32 50Z', '#6FB4FF', NS) + p('M38 11C51 12 58 21 56 30C52 23 44 22 40 26C38 22 33 20 29 21C31 15 34 12 38 11Z', C) + p('M3 48C9 43 14 43 19 48C24 43 30 43 35 48C40 43 46 43 51 48C55 44 58 44 61 47V57H3Z', T),
};
// 外框：牌位＝一段比一段華麗；成就＝六角牌，照系列換底色；球隊徽章＝隊徽盾牌
const HEX = 'M32 3L58 17.500V46.500L32 61L6 46.500V17.500Z';
const inner = (k, z, dy = 0) => g(`translate(${32 - 32 * z} ${32 - 32 * z + dy}) scale(${z})`, GLYPH[k]);
const wing = (f, f2) => { const w = p('M16 22C8 21 1 16 0 9C-3 20 -2 33 13 42Z', f) + p('M14 30C8 30 3 27 1 23C1 32 5 40 14 44Z', f2); return w + g('translate(64 0) scale(-1 1)', w); };
const shield = (a, b, rim) => p('M32 4L55 11V31C55 46 45 56 32 61C19 56 9 46 9 31V11Z', rim) + p('M32 9.500L50 15V31C50 43 42.5 51 32 55.500C21.5 51 14 43 14 31V15Z', a, 'stroke-width="2"') + p('M32 10.500L49 15.700V31C49 42.5 42 50 32 54.300Z', b, NS);
const TIER = {
  菜雞: () => c(32, 32, 28, '#A8794E') + c(32, 32, 23, T, 'stroke-width="2"') + inner('chick', .66),
  新手: () => c(32, 32, 28, '#C98B55') + c(32, 32, 23, C, 'stroke-width="2"') + inner('sprout', .66, 1),
  野場小白: () => p(HEX, L) + p('M32 9L52.5 20.500V43.500L32 55L11.5 43.500V20.500Z', O, 'stroke-width="2"') + inner('ball', .82),
  野場NPC: () => p(HEX, L) + p('M32 9L52.5 20.500V43.500L32 55L11.5 43.500V20.500Z', S, 'stroke-width="2"') + inner('robot', .62, -1),
  系隊支柱: () => shield(T, '#14786D', C) + inner('pillar', .58, -1),
  系隊先發: () => shield(B, '#1D479C', C) + inner('star', .72, -1),
  校隊撿球: () => wing(L, C) + shield(N, '#0F1C33', L) + inner('jersey', .56, -1),
  校隊先發: () => wing(S, C) + shield(O, D, S) + inner('medal', .62, -1),
  職業隊: () => wing(S, G2) + g('translate(0 5) translate(32 32) scale(.92) translate(-32 -32)', shield(N, '#0A1222', S) + inner('trophy', .6, 1)) + g('translate(19.5 -3) scale(.39)', CROWN),
};
const CAT = { atk: [O, D], def: [T, '#14786D'], pro: [S, G2], mind: [B, '#1D479C'], special: ['#7A4FC4', '#5B369B'], role: [C, '#E9D6AE'] };
const ACH = { tutorial: ['book', 'special'], langzi: ['kick', 'special'], oh: ['spike', 'role'], s: ['set', 'role'], mb: ['block', 'role'], opp: ['cross', 'role'], cannon: ['cannon', 'atk'], line: ['line', 'atk'], sky: ['sky', 'atk'], quick: ['bolt', 'atk'], server: ['rocket', 'atk'], assist: ['cloche', 'def'], libero: ['libero', 'def'], setter: ['target', 'def'], iron: ['iron', 'def'], save: ['dive', 'def'], magic: ['hat', 'special'], selfspike: ['self', 'special'], wall: ['stop', 'special'], pro: ['trophy', 'pro'], streak: ['flame', 'pro'], comeback: ['comeback', 'mind'], hidden: ['hidden', 'mind'] };
const ach = (k) => { const [q, cat] = ACH[k] || ACH.hidden, [a, b] = CAT[cat]; return p(HEX, a) + p('M32 3L58 17.500V46.500L32 61Z', b, NS) + p(HEX) + inner(q, .66); };
const EMO = { langzi: 'kick', hi5: 'hi5', taunt: 'taunt', bonk: 'punch', shanshen: 'dash', gouxiong: 'bear', yaotou: 'shake', thumb: 'thumb', clap: 'clap', cheer: 'cheer', fire: 'fireball', wall: 'hangup', crown: 'crown', nono: 'nono', shh: 'shh', dust: 'dust', point: 'point', sorry: 'sorry', towel: 'towel', lie: 'lie', chest: 'chest' };
// 炫技＝圓牌（顏色輪著用），手一律白手套
const PC = { o: [O, D], t: [T, '#14786D'], b: [B, '#1D479C'], s: [S, G2], v: ['#7A4FC4', '#5B369B'], n: [N, '#0F1C33'] };
const EP = Object.fromEntries(Object.entries({ langzi: 't', hi5: 'b', taunt: 'n', bonk: 'v', shanshen: 'o', gouxiong: 's', yaotou: 't', thumb: 'b', clap: 'v', cheer: 't', fire: 'n', wall: 's', crown: 'v', nono: 'n', shh: 'v', dust: 'b', point: 'n', sorry: 'b', towel: 'n', lie: 'o', chest: 't' }).map(([k, q]) => [k, PC[q]]));
const plate = (a, b) => c(32, 32, 30, a) + p('M32 2A30 30 0 0 1 32 62Z', b, NS) + c(32, 32, 30) + c(32, 32, 26.5, 'none', `stroke="${C}" stroke-width="1.6" opacity=".55"`);
const TEAM = { ball: [T, '#14786D'], flame: [N, '#0F1C33'], bolt: [B, '#1D479C'], eagle: [O, D], tiger: [N, '#0F1C33'], wave: [S, G2], star: [O, D], crown: ['#7A4FC4', '#5B369B'] };
const KIND = { tier: (k) => TIER[k]?.(), ach, emo: (k) => EMO[k] && plate(...EP[k]) + inner(EMO[k], .7), team: (k) => TEAM[k] && shield(...TEAM[k], C) + inner(k, k === 'ball' ? .74 : .62, -1), raw: (k) => GLYPH[k] };
export const ART = { tier: Object.keys(TIER), ach: Object.keys(ACH), emo: Object.keys(EMO), team: Object.keys(TEAM) };
export const artIcon = (kind, k) => { const s = KIND[kind]?.(k); return s ? `<svg class="art-ic" viewBox="-3 -3 70 70" width="1em" height="1em" fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;vertical-align:-.16em">${s}</svg>` : ''; };
