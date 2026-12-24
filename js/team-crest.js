// 球隊隊徽：用零件拼（12-24 使用者「可以讓大家自己設計」「只要拼的」「要多種零件這樣識別度才高」「可以選擇要不要把隊名放上去」）
//   存成一小段代碼：c1.外框.底紋.顏色一.顏色二.邊框色.圖案.圖案色.裝飾.放不放隊名（資料庫 supabase/080 只收小寫英數）。
//   零件的代號取好就不能改、不能刪（別人的隊徽存著）；要新增就加在後面。看不懂的零件用預設的，不會壞掉。
import { GLYPH } from './art-icons.js';
const K = '#101723', C = '#FFF4DF', S = '#FFB81C', O = '#E8603C', T = '#1FA596', B = '#2B5FC7', L = '#C9D3E6', D = '#B8401F', M = '#8BE3D3', N = '#1D2C47', SK = '#F4C79C', PK = '#F28CB1';
const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}"${x ? ' ' + x : ''}/>`, c = (x, y, r, f = 'none', x2 = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${x2 ? ' ' + x2 : ''}/>`;
const el = (x, y, a, b, f, t = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"${t ? ' ' + t : ''}/>`;
const NS = 'stroke="none"', LN = (d, w = 2.6, col = K) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`, g = (t, s) => `<g transform="${t}">${s}</g>`;
const two = (s) => s + g('translate(64 0) scale(-1 1)', s), thick = (d, w, col) => LN(d, w + 5, K) + LN(d, w, col);
const star = (x, y, a, b, n = 5, rot = -90) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const q = (rot + i * 180 / n) * Math.PI / 180, z = i % 2 ? b : a; return (x + Math.cos(q) * z).toFixed(1) + ' ' + (y + Math.sin(q) * z).toFixed(1); }).join('L') + 'Z';
const eyes = (x, y, r = 2.6) => c(32 - x, y, r, K, NS) + c(32 + x, y, r, K, NS);

export const COLORS = { clay: ['橘紅', O], brick: ['磚紅', D], wine: ['酒紅', '#7A1F2B'], pink: ['粉紅', PK], sun: ['球黃', S], gold: ['金棕', '#C98B2B'], lime: ['嫩綠', '#9CCB3B'], forest: ['森林綠', '#1F7A43'], teal: ['青綠', T], mint: ['薄荷', M], sky: ['天藍', '#5BB4F0'], blue: ['藍', B], navy: ['深藍', N], purple: ['紫', '#7A4FC4'], brown: ['咖啡', '#8A5230'], silver: ['銀灰', '#9AA7BD'], cream: ['米白', C], ink: ['墨黑', '#2A3140'] };

// 外框：[名字, 形狀, 圖案中心高度, 圖案大小]
export const FRAMES = {
  shield: ['盾牌', 'M32 4L55 11V31C55 46 45 56 32 61C19 56 9 46 9 31V11Z', 31, .6],
  heater: ['平頂盾', 'M8 5H56V30C56 45 46 55 32 61C18 55 8 45 8 30Z', 29, .62],
  scroll: ['寬盾', 'M8 5H56V44C56 52 50 55 43 55C37 55 34 57 32 61C30 57 27 55 21 55C14 55 8 52 8 44Z', 30, .66],
  horn: ['尖角盾', 'M5 4C14 10 24 10 32 5C40 10 50 10 59 4C55 17 58 28 56 36C53 49 43 56 32 61C21 56 11 49 8 36C6 28 9 17 5 4Z', 32, .6],
  round: ['圓形', 'M32 3A29 29 0 1 1 31.9 3Z', 32, .66],
  hex: ['六角', 'M32 3L58 17.500V46.500L32 61L6 46.500V17.500Z', 32, .64],
  oct: ['八角', 'M21 4H43L60 21V43L43 60H21L4 43V21Z', 32, .7],
  dia: ['菱形', 'M32 1L63 32L32 63L1 32Z', 32, .52],
  box: ['方形', 'M13 5H51Q59 5 59 13V51Q59 59 51 59H13Q5 59 5 51V13Q5 5 13 5Z', 32, .72],
  flag: ['吊旗', 'M8 4H56V61L32 50L8 61Z', 27, .62],
  burst: ['齒輪', star(32, 32, 31, 26, 14), 32, .62],
  penta: ['五角', 'M32 3L62 26L51 60H13L2 26Z', 35, .6],
  jersey: ['球衣', 'M21 5C24 13 40 13 43 5L61 15L56 30L50 27V60H14V27L8 30L3 15Z', 37, .5],
};
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
// 底紋：第二個顏色怎麼畫（底下先鋪滿第一個顏色）
export const PATTERNS = {
  plain: ['素面', () => ''], half: ['左右', (b) => p('M32 0H64V64H32Z', b, NS)], floor: ['上下', (b) => p('M0 33H64V64H0Z', b, NS)], diag: ['斜切', (b) => p('M64 0V64H0Z', b, NS)],
  quad: ['四格', (b) => p('M32 0H64V32H0V64H32Z', b, NS)], bars: ['直條', (b) => p('M8 0h8v64h-8ZM24 0h16v0h-8v64h-8ZM40 0h8v64h-8ZM56 0h8v64h-8Z', b, NS)], hoops: ['橫條', (b) => p('M0 8H64v8H0ZM0 24H64v8H0ZM0 40H64v8H0ZM0 56H64v8H0Z', b, NS)],
  slash: ['斜條', (b) => rows(8, (i) => p(`M${i * 18 - 70} 64L${i * 18 - 6} 0h9L${i * 18 - 61} 64Z`, b, NS))], band: ['斜帶', (b) => p('M0 0H16L64 48V64H48L0 16Z', b, NS)], pale: ['直帶', (b) => p('M21 0H43V64H21Z', b, NS)], belt: ['橫帶', (b) => p('M0 21H64V43H0Z', b, NS)],
  chev: ['山形', (b) => p('M0 46L32 16L64 46V64L32 34L0 64Z', b, NS)], cross: ['十字', (b) => p('M25 0H39V25H64V39H39V64H25V39H0V25H25Z', b, NS)], saltire: ['叉叉', (b) => p('M0 0H11L32 21L53 0H64V11L43 32L64 53V64H53L32 43L11 64H0V53L21 32L0 11Z', b, NS)],
  rays: ['放射', (b) => rows(8, (i) => g(`rotate(${i * 45} 32 32)`, p('M32 32L23 -20H41Z', b, NS)))], check: ['棋盤', (b) => rows(16, (i) => { const y = i >> 2, x = (i % 4) * 2 + (y % 2); return p(`M${x * 8} ${y * 16}h8v8h-8ZM${((x * 8) + 8) % 64} ${y * 16 + 8}h8v8h-8Z`, b, NS); })],
  dots: ['圓點', (b) => rows(25, (i) => c((i % 5) * 13 + ((i / 5 | 0) % 2 ? 12 : 5.5), (i / 5 | 0) * 13 + 6, 3.4, b, NS))], waves: ['海浪', (b) => rows(3, (i) => p(`M-4 ${30 + i * 13}q6 -9 12 0t12 0t12 0t12 0t12 0t12 0v6q-6 9 -12 0t-12 0t-12 0t-12 0t-12 0t-12 0Z`, b, NS))],
  net: ['球網', (b) => LN('M0 8H64M0 18H64M0 28H64M0 38H64M0 48H64M0 58H64M7 0V64M17 0V64M27 0V64M37 0V64M47 0V64M57 0V64', 1.8, b)], ring: ['圓心', (b) => c(32, 31, 19, b, NS)], teeth: ['鋸齒', (b) => p('M0 40L8 30L16 40L24 30L32 40L40 30L48 40L56 30L64 40V64H0Z', b, NS)],
};

const FOX = '#F58A2B', GR = '#8E9BB3', BR = '#8A5230', GN = '#4FAE4A';
const HEART = 'M32 56L10 34C2 25 8 10 20 10C26 10 30 14 32 18C34 14 38 10 44 10C56 10 62 25 54 34Z';
const sword = g('rotate(42 32 32)', p('M28 40V9L32 2L36 9V40Z', L) + LN('M32 9V38', 1.8, '#8E9BB3') + p('M20 39H44V45H20Z', S) + p('M29 45H35V56H29Z', D) + c(32, 58, 3.6, S));
const NEW = {
  wolf: p('M11 4L23 16H41L53 4L56 30L49 41L42 45L36 58H28L22 45L15 41L8 30Z', GR) + two(p('M14 11L21 18L14 23Z', N, NS)) + p('M24 37L32 31L40 37L36 56H28Z', C, 'stroke-width="2"') + two(p('M15 28L28 33L25 36.500L18 34.500Z', S, 'stroke-width="2"')) + p('M27 47H37L32 53Z', K),
  fox: p('M7 6L24 17H40L57 6L55 33L32 59L9 33Z', FOX) + two(p('M11 12L20 18L12 23Z', K, NS)) + two(p('M9.5 33C17 32 26 35 32 57Z', C, NS)) + p('M7 6L24 17H40L57 6L55 33L32 59L9 33Z') + two(LN('M17 31L25 33', 3.4)) + c(32, 55, 4, K, NS),
  lion: p(star(32, 32, 31, 24, 13), D) + two(c(17, 18, 5.5, S)) + c(32, 33, 17.5, S) + two(el(27, 41, 6, 5, C, 'stroke-width="2"')) + p('M28 34H36L32 39.500Z', K) + eyes(8, 29),
  cat: p('M10 7L24 18H40L54 7V36C54 49 45 57 32 57S10 49 10 36Z', '#3A4766') + two(p('M14 14L21 19L14 24Z', PK, NS)) + two(c(22, 33, 6, S, 'stroke-width="2"') + LN('M22 29V37', 3)) + p('M29 42H35L32 45.500Z', PK, 'stroke-width="1.6"') + two(LN('M17 45L4 43M17 49L6 52', 2, C)),
  rabbit: two(p('M30 28C22 30 17 24 14 15C11 6 15 1 20 3C27 6 31 17 30 28Z', C) + p('M26 23C22 21 19 14 18 8C22 10 25 16 26 23Z', PK, NS)) + p('M32 25C44 25 51 33 51 42C51 53 43 59 32 59S13 53 13 42C13 33 20 25 32 25Z', C) + eyes(8, 39, 3) + p('M29 45H35L32 48.500Z', PK, 'stroke-width="1.6"') + LN('M32 49V52', 2) + two(c(20, 47, 2.8, PK, NS)),
  panda: two(c(13, 15, 8.5, N)) + c(32, 34, 24, C) + two(el(22, 32, 6.5, 8, N, 'stroke="none" transform="rotate(24 22 32)"') + c(23, 31, 2.4, C, NS)) + p('M28 42H36L32 46.500Z', K) + LN('M26 49C29 52 35 52 38 49', 2.2),
  bull: two(p('M22 20C9 24 1 15 4 3C8 12 14 12 23 12Z', C)) + p('M18 13H46L52 27L43 42L42 57H22L21 42L12 27Z', D) + p('M20 43H44L42 59H22Z', SK) + two(el(27, 50, 2.4, 3, K, NS)) + LN('M27 55C27 63 37 63 37 55', 3.4, S) + two(LN('M19 28L27 31', 3.4)),
  shark: p('M50 33L63 17L59 35L63 52L50 41Z', '#5F83AD') + p('M2 38C10 24 22 18 32 18L40 4L47 21C54 25 57 30 58 36C52 46 40 51 28 50C16 50 8 46 2 38Z', '#5F83AD') + p('M4 39C16 37 40 38 56 38C51 46 40 51 28 50C16 50 8 46 4 39Z', C, NS) + LN('M2 38C10 24 22 18 32 18L40 4L47 21C54 25 57 30 58 36C52 46 40 51 28 50C16 50 8 46 2 38Z') + p('M7 40L11 45L14 40L18 46L21 40L25 45L28 40Z', '#FFFFFF', 'stroke-width="1.8"') + c(17, 31, 2.8, K, NS) + LN('M36 27C34 31 34 35 36 39M41 27C39 31 39 35 41 39', 2),
  owl: p('M10 5L25 14H39L54 5V38C54 51 45 59 32 59S10 51 10 38Z', BR) + p('M32 34C41 34 45 41 45 47C45 54 39 59 32 59S19 54 19 47C19 41 23 34 32 34Z', C, NS) + LN('M26 47L29 50L32 47L35 50L38 47', 2, BR) + two(c(22, 27, 9.5, C) + c(23, 27, 4.4, K, NS)) + p('M27.5 32H36.500L32 40Z', S),
  frog: two(c(17, 17, 10, GN) + c(17, 16, 5.5, C, 'stroke-width="2"') + c(18, 16, 2.6, K, NS)) + p('M4 38C4 26 16 20 32 20S60 26 60 38C60 50 47 56 32 56S4 50 4 38Z', GN) + LN('M14 40C22 49 42 49 50 40', 3) + two(c(12, 36, 3, PK, NS)) + eyes(3, 32, 1.4),
  snake: g('translate(5 2) scale(.92)', thick('M46 56H18C9 56 9 44 18 44H42C52 44 52 31 42 31H30', 9, GN) + p('M36 38C24 41 11 36 9 24C8 13 18 7 28 10C38 13 41 24 36 38Z', GN) + c(20, 20, 3.4, S, 'stroke-width="2"') + LN('M10 29L2 31M2 31L-1 28M2 31L0 35', 2.4, O) + LN('M22 51V56M31 51V56', 2)),
  dragon: two(p('M24 18C20 10 13 9 9 2C5 14 11 24 20 26Z', S)) + p('M20 16H44L54 26L49 34L45 38L43 53L36 60H28L21 53L19 38L15 34L10 26Z', '#2E9C6A') + p('M27 16L32 5L37 16L32 28Z', O) + two(p('M16 27L28 31L25 36L19 34Z', S, 'stroke-width="2"')) + two(c(28, 47, 2, K, NS)) + LN('M24 54H40', 2.4) + two(LN('M20 46C11 45 7 50 3 56', 3, S)),
  paw: two(el(13, 27, 6.5, 8.5, O, 'transform="rotate(-18 13 27)"') + el(24.500, 14, 6.5, 9, O, 'transform="rotate(-6 24.5 14)"')) + p('M32 29C40 29 50 41 50 49C50 57 42 58 32 55C22 58 14 57 14 49C14 41 24 29 32 29Z', O),
  heart: p(HEART, '#E0483E') + LN('M15 27C13 21 16 17 21 17', 3.6, '#FFD5CC'),
  sun: p(star(32, 32, 31, 19, 12), S) + c(32, 32, 15, O) + LN('M23 30C24 26 27 24 30 23', 3, '#FFD9A0'),
  moon: p('M40 5A28 28 0 1 0 59 42A22 22 0 0 1 40 5Z', S) + p(star(49, 18, 9, 3.8), C),
  snow: (() => { const d = [0, 60, 120].map((a) => { const q = (x, y) => { const r = a * Math.PI / 180, X = x - 32, Y = y - 32; return `${(32 + X * Math.cos(r) - Y * Math.sin(r)).toFixed(1)} ${(32 + X * Math.sin(r) + Y * Math.cos(r)).toFixed(1)}`; }; return `M${q(32, 6)}L${q(32, 58)}M${q(24, 10)}L${q(32, 18)}L${q(40, 10)}M${q(24, 54)}L${q(32, 46)}L${q(40, 54)}`; }).join(''); return thick(d, 4.6, '#DDF3FF'); })(),
  peak: p('M1 55L23 12L35 34L42 23L63 55Z', B) + p('M23 12L31.500 27.500L26 25L22 30L17 24.500ZM42 23L49 34L44 32L40 35L37 31Z', C, 'stroke-width="2"'),
  clover: LN('M32 34C32 46 36 54 43 59', 8, K) + LN('M32 34C32 46 36 54 43 59', 3.2, '#1F7A43') + rows(4, (i) => g(`rotate(${i * 90 + 45} 32 30) translate(18.500 2.500) scale(.42)`, p(HEART, GN, 'stroke-width="6"'))),
  gem: p('M16 9H48L61 25L32 58L3 25Z', M) + p('M16 9L22 25H3ZM48 9L42 25H61Z', '#C9F5EC', NS) + p('M22 25H42L32 58Z', T, NS) + LN('M3 25H61M16 9L22 25L32 9L42 25L48 9M22 25L32 58L42 25', 2) + p('M16 9H48L61 25L32 58L3 25Z'),
  swords: two(sword),
  anchor: thick('M32 18V56M21 26H43M8 40C10 51 20 57 32 57S54 51 56 40', 5.5, L) + two(p('M3 43L9 32L17 41Z', L)) + c(32, 12, 7, 'none', `stroke="${K}" stroke-width="9.500"`) + c(32, 12, 7, 'none', `stroke="${L}" stroke-width="4.500"`),
  ghost: p('M11 58V29C11 14 20 5 32 5S53 14 53 29V58L46 51L39 58L32 51L25 58L18 51Z', C) + two(el(24, 27, 3.6, 5, K, NS) + c(17, 36, 2.8, PK, NS)) + el(32, 39, 4, 5, K, NS),
  skull: p('M32 5C47 5 57 15 57 29C57 37 53 42 47 45V56H17V45C11 42 7 37 7 29C7 15 17 5 32 5Z', C) + two(el(21.500, 30, 7, 7.500, K, NS)) + p('M29 43L32 36L35 43Z', K) + LN('M25 48V56M32 48V56M39 48V56', 2.4),
};
// 圖案：[名字, 畫法]。word＝隊名第一個字
export const GLYPHS = Object.fromEntries([['ball', '排球'], ['fireball', '火球'], ['sky', '流星球'], ['spike', '扣球'], ['set', '舉球'], ['block', '攔網'], ['dive', '魚躍'], ['target', '瞄準'], ['eagle', '老鷹'], ['tiger', '老虎'], ['lion', '獅子'], ['wolf', '狼'], ['fox', '狐狸'], ['bear', '熊'], ['panda', '貓熊'], ['bull', '公牛'], ['dragon', '龍'], ['snake', '蛇'], ['shark', '鯊魚'], ['owl', '貓頭鷹'], ['cat', '貓'], ['rabbit', '兔子'], ['frog', '青蛙'], ['chick', '小雞'], ['paw', '腳印'], ['flame', '火焰'], ['bolt', '閃電'], ['wave', '海浪'], ['sun', '太陽'], ['moon', '月亮'], ['snow', '雪花'], ['peak', '高山'], ['clover', '幸運草'], ['sprout', '嫩芽'], ['star', '星星'], ['crown', '皇冠'], ['trophy', '獎盃'], ['medal', '獎牌'], ['gem', '寶石'], ['heart', '愛心'], ['swords', '雙劍'], ['anchor', '船錨'], ['rocket', '火箭'], ['cannon', '大砲'], ['robot', '機器人'], ['hat', '魔術帽'], ['ghost', '幽靈'], ['skull', '骷髏'], ['word', '隊名第一個字']]
  .map(([k, t]) => [k, [t, NEW[k] || GLYPH[k] || '']]));

const wing = two(p('M15 27C6 26 -1 20 -2 11C-5 24 -3 40 14 47Z', 'R') + LN('M13 35C7 34 2 31 -1 26M13 41C9 41 5 39 2 36', 2));
const laurel = two(rows(5, (i) => { const a = (205 - i * 27) * Math.PI / 180, x = 32 + Math.cos(a) * 31, y = 33 - Math.sin(a) * 30; return el(x.toFixed(1), y.toFixed(1), 3.6, 6.8, 'R', `transform="rotate(${(i * 27 - 32).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" stroke-width="2"`); }));
// 裝飾：[名字, 後面, 前面, 盾牌縮多小, 往下移]。R＝跟邊框同色
export const DECOS = {
  none: ['沒有', '', '', 1, 0], wings: ['翅膀', wing, '', .8, 1], crown: ['皇冠', '', g('translate(17.600 -5) scale(.45)', p('M8 21L21 31L32 10L43 31L56 21L50 46H14Z', 'R', 'stroke-width="5.500"')), .82, 5.5], star: ['一顆星', '', p(star(32, 4, 8.5, 3.8), 'R'), .84, 5],
  stars: ['三顆星', '', p(star(32, 2.5, 7.5, 3.4), 'R') + two(p(star(15, 6.5, 6, 2.7), 'R')), .82, 6], laurel: ['月桂', laurel, '', .76, 0], swords: ['交叉劍', g('translate(-5.100 -5.100) scale(1.16)', two(sword)), '', .62, 0], bolts: ['閃電', two(p('M12 8L-3 32H6L1 52L17 28H8Z', 'R')), '', .74, 0],
};
const KEYS = [FRAMES, PATTERNS, COLORS, COLORS, COLORS, GLYPHS, { own: 1, ...COLORS }, DECOS], F = ['frame', 'pat', 'a', 'b', 'rim', 'glyph', 'gcol', 'deco'];
export const DEFAULT_CREST = { frame: 'shield', pat: 'half', a: 'teal', b: 'navy', rim: 'cream', glyph: 'ball', gcol: 'own', deco: 'none', name: false };
export const encodeCrest = (o) => ['c1', ...F.map((k) => o[k]), o.name ? 1 : 0].join('.');
export function decodeCrest(code) {
  const v = String(code || '').split('.'); if (v[0] !== 'c1' || v.length !== 10) return null;
  return { ...Object.fromEntries(F.map((k, i) => [k, Object.hasOwn(KEYS[i], v[i + 1]) ? v[i + 1] : DEFAULT_CREST[k]])), name: v[9] === '1' };
}
export function randomCrest(name = false) {
  const any = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }, a = any(COLORS); let b, rim;
  do b = any(COLORS); while (b === a); do rim = any(COLORS); while (rim === a || rim === b);
  return { frame: any(FRAMES), pat: any(PATTERNS), a, b, rim, glyph: any(GLYPHS), gcol: 'own', deco: Math.random() < .5 ? 'none' : any(DECOS), name };
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lum = (h) => { const [r, q, b] = rgb(h); return (r * .299 + q * .587 + b * .114) / 255; };
const mix = (h, to, t) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * t).toString(16).padStart(2, '0')).join('');
// 圖案整個換成一種顏色：亮的地方淡一點、暗的地方深一點，黑色輪廓不動，細節還看得出來
const tint = (s, col) => s.replace(/#[0-9a-f]{6}/gi, (h) => { if (h.toUpperCase() === K) return h; const l = lum(h); return l > .82 ? mix(col, '#FFFFFF', .6) : l < .38 ? mix(col, K, .4) : col; });
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
const FONT = 'font-family="inherit" font-weight="900" text-anchor="middle" paint-order="stroke" stroke-linejoin="round"';
let uid = 0;
/** 畫隊徽：code＝代碼或零件物件；teamName＝隊名（放隊名、用第一個字當圖案時要）。不是隊徽代碼回空字串 */
export function crestSvg(code, teamName = '') {
  const o = typeof code === 'string' ? decodeCrest(code) : code; if (!o) return '';
  const [, d, cy, z] = FRAMES[o.frame], col = (k) => COLORS[k][1], rim = col(o.rim), id = 'cr' + (++uid), [, back, front, bz, dy] = DECOS[o.deco], R = (s) => s.replaceAll('"R"', `"${rim}"`);
  const name = [...String(teamName).trim()].slice(0, 12), ribbon = o.name && name.length, one = name[0] || '隊';
  const gc = o.gcol === 'own' ? null : col(o.gcol), size = z * (ribbon ? .84 : 1), gy = cy - (ribbon ? 5.5 : 0);
  const art = o.glyph === 'word' ? `<text x="32" y="51" font-size="54" ${FONT} fill="${gc || C}" stroke="${K}" stroke-width="7">${esc(one)}</text>` : gc ? tint(GLYPHS[o.glyph][1], gc) : GLYPHS[o.glyph][1];
  const body = p(d, rim) + `<clipPath id="${id}"><path d="${d}"/></clipPath>` + g('translate(32 32) scale(.84) translate(-32 -32)', `<g clip-path="url(#${id})">${p('M-9 -9H73V73H-9Z', col(o.a), NS)}${PATTERNS[o.pat][1](col(o.b))}</g>` + p(d, 'none', 'stroke-width="2.4"')) + g(`translate(${(32 - 32 * size).toFixed(2)} ${(gy - 32 * size).toFixed(2)}) scale(${size.toFixed(3)})`, art);
  const units = name.reduce((n, ch) => n + (/[ -~]/.test(ch) ? .62 : 1), 0), fs = Math.min(11, 49 / units);
  const rib = ribbon ? p('M-2 45H66L61 52.500L66 60H-2L3 52.500Z', rim) + `<text x="32" y="${(52.5 + fs * .36).toFixed(1)}" font-size="${fs.toFixed(1)}" ${FONT} fill="${lum(rim) > .5 ? K : C}" stroke="none">${esc(name.join(''))}</text>` : '';
  return `<svg class="art-ic" viewBox="-3 -3 70 70" width="1em" height="1em" fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;vertical-align:-.16em">${R(back)}${g(`translate(${(32 - 32 * bz).toFixed(2)} ${(32 - 32 * bz + dy).toFixed(2)}) scale(${bz})`, body)}${R(front)}${rib}</svg>`;
}
