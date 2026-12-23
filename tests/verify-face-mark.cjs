'use strict';
// 臉上小特徵（2026-12-23）：跟護膝存在同一個字，沒有特徵＝代碼跟以前一樣；資料庫收得下；每一種都有圖、有翻譯；電腦球員沒有
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const ctx = vm.createContext({ console });
vm.runInContext(read('js/real-look.js').replace(/^import .*;.*$/gm, '').replace(/export /g, ''), ctx);
const run = (s) => vm.runInContext(s, ctx), names = run('REAL_OPTIONS.mark');
assert.ok(names.length > 1 && names.length <= 9, '跟護膝同一個字，最多 0～8'); assert.ok(run('REAL_OPTIONS.knee.length') <= 4, '護膝不能超過 4 種，不然會跟特徵混在一起');

const sql = /^((t2|r1)[0-9a-z]{9}|r2[0-9a-z]{12})[0-9]{2}$/;
for (let sex = 0; sex < 2; sex++) for (let knee = 0; knee < 3; knee++) for (let mark = 0; mark < names.length; mark++) {
  const code = run(`encodeReal({ ...REAL_DEFAULTS[${sex}], knee: ${knee}, mark: ${mark} })`), R = run(`decodeReal('${code}')`);
  assert.equal(R.knee, knee); assert.equal(R.mark, mark); assert.match(code, sql); assert.equal(run(`realRenderLook(decodeReal('${code}')).mark`), mark);
  if (!mark) assert.equal(code[8], String(knee), '沒有特徵的代碼跟以前一樣');
  const r1 = run(`decodeReal(realToR1('${code}'))`); assert.equal(r1.mark, mark); assert.equal(r1.knee, knee);
}
assert.equal(run("decodeReal('r201001011001110')").mark, 0, '舊代碼＝沒有特徵');
for (const bad of [-1, 99, 'x', null, NaN]) { ctx.bad = bad; assert.equal(run('normReal({ mark: bad }).mark'), 0); }
for (let i = 1; i < 200; i++) assert.equal(run(`randomReal(${i}).mark`), 0, '電腦球員沒有特徵，樣子跟以前一樣');

// 每一種都真的畫得出東西，而且不碰到圖的邊（邊緣會往外延伸到整張臉）
const src = read('js/face-mark.js'), body = src.slice(src.indexOf('const W ='), src.indexOf('const TEX ='));
const { DRAW, SPAN, EY, TINT } = new Function(body + ' return { DRAW, SPAN, EY, TINT };')();
assert.equal(TINT.length, names.length); assert.equal(DRAW.length, names.length, '選項數量＝圖的數量');
for (let i = 1; i < DRAW.length; i++) {
  let M = [1, 0, 0, 1, 0, 0], st = [], pts = [], fills = 0; const box = [9, 9, -9, -9];
  const mul = (b) => { const a = M; M = [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; };
  const P = (x, y) => pts.push([M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]);
  const x = { save: () => st.push(M), restore: () => (M = st.pop()), translate: (a, b) => mul([1, 0, 0, 1, a, b]), scale: (a, b) => mul([a, 0, 0, b, 0, 0]), rotate: (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    beginPath: () => (pts = []), arc: (a, b, r) => { for (let k = 0; k < 24; k++) P(a + r * Math.cos(k / 24 * 6.283), b + r * Math.sin(k / 24 * 6.283)); }, roundRect: (a, b, w, h) => { P(a, b); P(a + w, b); P(a, b + h); P(a + w, b + h); }, moveTo: P, lineTo: P, stroke() {},
    fill() { fills++; for (const [a, b] of pts) { box[0] = Math.min(box[0], a); box[1] = Math.min(box[1], b); box[2] = Math.max(box[2], a); box[3] = Math.max(box[3], b); } }, createRadialGradient: () => ({ addColorStop() {} }) };
  DRAW[i](x); assert.ok(fills, names[i] + ' 沒有畫東西'); assert.equal(st.length, 0);
  assert.ok(box[0] > -SPAN / 2 + 0.03 && box[2] < SPAN / 2 - 0.03 && box[1] > -SPAN * EY + 0.03 && box[3] < SPAN * (1 - EY) - 0.03, `${names[i]} 太靠近圖的邊：${box.map((v) => v.toFixed(2))}`);
}
const real = read('js/avatar-real.js'); assert.ok(real.indexOf('faceMark(gf, L.mark)') < real.indexOf('for (const g of groups.values()) patchLit(g);') && real.includes('faceMark(gf, L.mark)'), '要在 patchLit 之前上');
const cr = read('js/creator.js'); assert.ok(/k: 'mark', name: '臉上特徵'/.test(cr) && /mark: REAL_OPTIONS\.mark/.test(cr), '捏臉要有這一類');
const zh = new Set(require('../tools/build-i18n.cjs').read().rows.map((r) => r[0])); for (const n of [...names, '臉上特徵']) assert.ok(zh.has(n), '沒有翻譯：' + n);
console.log('PASS 臉上小特徵：代碼來回、舊代碼不變、六種都有圖和翻譯、電腦球員不變');
