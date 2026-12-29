'use strict';
// 12-29 大廳拍半身照、開賽載入時建人物底稿：慢手機以前一次停 2 秒多（那時按什麼都沒反應）
//   1. 半身照只準備那個人的性別  2. 建的時候每一大步中間讓畫面動  3. 布的方向只跟附近的點比，結果跟「每點跟全部點比」一個位元都不差
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const js = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8').replace(/\r\n/g, '\n'), real = js('avatar-real.js');
const pv = js('character-panel.js'), draw = pv.slice(pv.indexOf('async function previewDraw'));
assert.match(draw, /preloadAvatars\(sex\), preloadReal\(sex\)/, '半身照只準備自己的性別');
const tpl = real.slice(real.indexOf('async function loadTpl'), real.indexOf('// 衣服貼合（')), n = (tpl.match(/tplRest/g) || []).length;
assert.ok(n >= 12, '建底稿的步驟之間要讓畫面動，現在只有 ' + n); assert.match(real, /document\.hidden \? null/, '分頁在背景時不讓（計時器一秒才動一次）');
for (const [f, name] of [['jersey-drape.js', 'drapeJersey'], ['jersey-cloth.js', 'settleRest'], ['jersey-cuts.js', 'buildCuts']]) assert.ok(new RegExp(`export async function ${name}\\([\\s\\S]*?await rest\\(\\)`).test(js(f)), name + ' 中間要讓畫面動');
const cut = (s) => { const i = real.indexOf(s); return real.slice(i, real.indexOf('\n}\n', i) + 2); };
class BA { constructor(a, s) { this.array = a; this.itemSize = s; this.count = a.length / s; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } }
const hemAmt = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const sway = new Function('THREE', 'hemAmt', cut('function swayNormals(T, o) {') + '\nreturn swayNormals;')({ BufferAttribute: BA }, hemAmt);
let q = 7; const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648, N = 1500, f = (k, g) => new BA(Float32Array.from({ length: N * k }, g), k);
const g = { userData: { room: Float32Array.from({ length: N }, () => rnd() * 0.02) }, attributes: { position: f(3, () => rnd() * 0.5 - 0.25), normal: f(3, () => rnd() * 2 - 1), tp: f(3, () => rnd() * 2 - 1), sway: f(3, () => (rnd() < 0.2 ? 0 : rnd())) }, setAttribute(k, a) { this.attributes[k] = a; } };
const T = { k: 0.825, parts: { shorts: { geometry: { attributes: { position: f(3, () => rnd() * 0.2 - 0.2) } } } } }, room = g.userData.room.slice(), { position: p, normal: no, tp, sway: sw } = g.attributes;
sway(T, { geometry: g }); const got = g.attributes.swn.array, R = 0.03 / T.k, raw = new Float32Array(N * 3), want = new Float32Array(N * 3), ids = [];
for (let i = 0; i < N; i++) { const k = no.getX(i) * tp.getX(i) + no.getZ(i) * tp.getZ(i) < 0 ? -1 : 1; raw.set([no.getX(i) * k, no.getY(i) * k, no.getZ(i) * k], i * 3); if (sw.getX(i) > 1e-4) ids.push(i); else want.set(raw.subarray(i * 3, i * 3 + 3), i * 3); }
const s = T.parts.shorts.geometry.attributes.position; let yW = -1e9; for (let i = 0; i < N; i++) yW = Math.max(yW, s.getY(i));
for (const i of ids) { let x = 0, z = 0; for (const j of ids) { const dx = p.getX(j) - p.getX(i), dy = p.getY(j) - p.getY(i), dz = p.getZ(j) - p.getZ(i), w = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / R; if (w <= 0) continue; x += raw[j * 3] * w; z += raw[j * 3 + 2] * w; }
  const r = room[i], m = Math.min(r, 0.002 / T.k), sl = m + (r - m) * hemAmt(0, 0.06, (p.getY(i) - yW) * T.k), L = (Math.hypot(x, z) || 1) / Math.max(1e-4, sl); want[i * 3] = x / L; want[i * 3 + 1] = 0; want[i * 3 + 2] = z / L; }
assert.deepEqual(got, want, '布的方向要跟每點跟全部點比完全一樣');
console.log(`PASS 建人物底稿：半身照只建一個性別、${n} 處讓畫面動、${ids.length} 個點的布方向一個位元都不差`);
