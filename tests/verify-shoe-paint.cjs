'use strict';
// 12-29 球鞋花紋畫快（商店球鞋分頁慢手機一次停 0.5～1 秒；做人物時穿這些鞋也會算）：每一款畫出來要跟改快以前一個位元都不差
//   下面的指紋是用改快以前的程式算的。真的改了某一款的樣子才更新：UPDATE=1 node tests/verify-shoe-paint.cjs
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const file = process.env.SHOE_FILE || path.join(__dirname, '../js/shoe-look.js'), src = fs.readFileSync(file, 'utf8').replace(/^import .*$/m, '').replace(/^export /gm, '');
const W = 512, H = 512, img = new Uint8ClampedArray(W * H * 4); for (let i = 0, q = 9; i < img.length; i++) { q = (q * 1103515245 + 12345) % 2147483648; img[i] = 90 + (q >> 16) % 120; }
const THREE = { SRGBColorSpace: 's', Color: class { constructor(h) { this.v = parseInt(h.slice(1), 16); } getRGB() { return { r: (this.v >> 16) / 255, g: (this.v >> 8 & 255) / 255, b: (this.v & 255) / 255 }; } } };
let last = null; const document = { createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: img.slice() }), putImageData(d) { last = d.data; } }) }) };
// 假的鞋子：一顆前後長、上面往內收的殼，內外兩側和鞋底、襪子都有
const P = [], N = [], U = [], I = [], add = (u0, v0, su, sv, f) => { const n = 24, o = P.length / 3; for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const [p, q] = f(a / n, b / n); P.push(...p); N.push(...q); U.push(u0 + su * a / n, v0 + sv * b / n); } for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const i = o + a * (n + 1) + b; I.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); } };
for (const s of [1, -1]) add(s > 0 ? 0.02 : 0.38, 0.02, 0.34, 0.6, (a, b) => { const t = b * 1.5; return [[0.09 + s * 0.045 * Math.cos(t) * (0.6 + 0.4 * Math.sin(a * 3)), 0.11 * Math.sin(t) * (1 - 0.45 * a), 0.3 * a - 0.1], [s * Math.cos(t), Math.sin(t), 0.1]]; });
add(0.02, 0.66, 0.6, 0.3, (a, b) => [[0.045 + 0.09 * b, 0, 0.3 * a - 0.1], [0, -1, 0]]); add(0.78, 0.86, 0.2, 0.12, (a, b) => [[0.09 + 0.03 * a, 0.12 + 0.05 * b, 0], [1, 0, 0]]);
const at = (a, k) => ({ count: a.length / k, getX: (i) => a[i * k], getY: (i) => a[i * k + 1], getZ: (i) => a[i * k + 2] }), f32 = (a) => Float32Array.from(a), geo = { uuid: 'x', attributes: { position: at(f32(P), 3), normal: at(f32(N), 3), uv: at(f32(U), 2) }, index: { array: I } };
const M = new Function('THREE', 'document', src + '\nreturn { SHOE_STYLES, paintShoe };')(THREE, document), out = {}; let ms = 0;
M.SHOE_STYLES.forEach((s, i) => { if (!s.c) return; const t = performance.now(); M.paintShoe({ width: W, height: H }, geo, i); ms += performance.now() - t; out[s.n] = crypto.createHash('sha1').update(last).digest('hex').slice(0, 12); });
const db = path.join(__dirname, 'shoe-paint.json'); if (process.env.UPDATE) fs.writeFileSync(db, JSON.stringify(out, null, 1) + '\n');
assert.deepEqual(out, JSON.parse(fs.readFileSync(db, 'utf8')), '球鞋花紋變了'); assert.ok(new Set(Object.values(out)).size === Object.keys(out).length, '每一款都要不一樣');
console.log(`PASS 球鞋 ${Object.keys(out).length} 款花紋跟以前一個位元都不差（這台共 ${Math.round(ms)} 毫秒）`);
// 分段畫的那條路要跟一次畫完一樣，而且真的有停下來讓畫面動；同時要兩雙也不會畫錯
(async () => {
  const m = new Function('THREE', 'document', src + '\nreturn { SHOE_STYLES, paintShoeSoon, shoeDone, shoeFree };')(THREE, document), g2 = { ...geo, uuid: 'y' }, hash = () => crypto.createHash('sha1').update(last).digest('hex').slice(0, 12); let rests = 0; const rest = () => { rests++; return new Promise((r) => setImmediate(r)); };
  assert.equal(m.shoeDone(g2, 1), false); const a = m.paintShoeSoon({ width: W, height: H }, g2, 1, rest, 1).then(() => assert.equal(hash(), out[m.SHOE_STYLES[1].n], '分段畫要一樣')), b = m.paintShoeSoon({ width: W, height: H }, g2, 18, rest, 1).then(() => assert.equal(hash(), out[m.SHOE_STYLES[18].n], '第二雙也要一樣'));
  await a; await b; assert.ok(rests > 5, '中間要停下來讓畫面動'); assert.equal(m.shoeDone(g2, 1), true); assert.equal(m.shoeDone(g2, 0), true, '基本款不用畫');
  m.shoeFree(); assert.equal(m.shoeDone(g2, 1), false, '放掉以後暫存要空'); await m.paintShoeSoon({ width: W, height: H }, g2, 1, rest, 1); assert.equal(hash(), out[m.SHOE_STYLES[1].n], '放掉以後再畫要一樣'); assert.match(src, /setTimeout\(shoeFree, 15000\)/, '沒再畫就要放掉');
  const real = fs.readFileSync(path.join(__dirname, '../js/avatar-real.js'), 'utf8'); assert.match(real, /T\.parts\.shoes\.geometry, prep\)/, '比賽中做人物：花紋要在背景畫');
  for (const f of ['look-shot', 'look-room', 'character-panel', 'match-loading']) assert.match(fs.readFileSync(path.join(__dirname, `../js/${f}.js`), 'utf8'), /await readyShoe\(/, f + ' 拍之前要先把花紋畫好');
  assert.match(src, /getContext\('2d', \{ willReadFrequently: true \}\)/, '花紋畫布要放記憶體，不然讀回來手機一次停 0.3 秒');
  const shot = fs.readFileSync(path.join(__dirname, '../js/look-shot.js'), 'utf8'), safe = fs.readFileSync(path.join(__dirname, '../js/gl-safe.js'), 'utf8');
  assert.match(shot, /lane\(async \(\) => \{ await warmDraw\(r, scene, cam\); r\.render\(scene, cam\); await drawn\(r\);/, '商品照：一張一張、準備好才畫、畫好才讀'); assert.ok(safe.indexOf('getMaxAnisotropy') < safe.indexOf('r.compile('), '顯示卡功能要在編譯之前先問');
  console.log(`PASS 分段畫：兩雙都一樣，中間停 ${rests} 次讓畫面動`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
