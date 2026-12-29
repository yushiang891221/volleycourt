'use strict';
// 排行榜、好友的頭像存在玩家手機裡（js/faces.js）：iPhone 不會輸出 webp，會給很大的 PNG，不能把空間塞滿、害別的設定存不進去
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
let S = fs.readFileSync(path.join(__dirname, '..', 'js/faces.js'), 'utf8');
for (const [a, b] of [['export function', 'function'], ["import('./character-panel.js')", 'Promise.resolve({ preview: fakeShot })'], ["import('./gl-safe.js')", 'Promise.resolve({ lane: (f) => f() })']]) { assert.equal(S.split(a).length, 2, 'faces.js 換寫法了：' + a); S = S.replace(a, b); }
const KEY = 'po.faces.v1', PNG = 'data:image/png;base64,' + 'A'.repeat(32000);
// webp＝這台會不會輸出 webp；quota＝整台能存幾個字；jpg＝一張 JPEG 多大
async function phone({ webp = false, quota = 2.5e6, jpg = 7000, old = null, n = 0 } = {}) {
  const st = new Map(), asked = [], fill = []; if (old) st.set(KEY, JSON.stringify(old));
  const used = () => [...st].reduce((a, [k, v]) => a + k.length + v.length, 0);
  const localStorage = { getItem: (k) => st.get(k) ?? null, removeItem: (k) => st.delete(k), setItem(k, v) { const was = st.get(k); st.delete(k); if (used() + k.length + v.length > quota) { if (was !== undefined) st.set(k, was); throw new Error('滿了'); } st.set(k, v); } };
  const ctx = { console, localStorage, innerHeight: 800, setTimeout: (f) => setImmediate(f), Image: class { async decode() {} }, fakeShot: async (t) => { t.src = PNG; },
    document: { createElement: () => ({ getContext: () => ({ fillRect: () => fill.push('底'), drawImage: () => fill.push('圖') }), toDataURL: (type) => { asked.push(type); return type === 'image/webp' && webp ? 'data:image/webp;base64,' + 'B'.repeat(5000) : type === 'image/jpeg' ? 'data:image/jpeg;base64,' + 'C'.repeat(jpg) : PNG; } }) } };
  vm.runInNewContext(S + ';globalThis.go = drawFaces;', ctx); const start = st.get(KEY);
  const imgs = Array.from({ length: n }, (_, i) => ({ dataset: { look: 'look-' + i }, src: '', isConnected: true, closest: () => null, getBoundingClientRect: () => ({ width: 40, top: 10, bottom: 50 }) }));
  ctx.go(imgs); for (let i = 0; i < 5000 && imgs.some((m) => !m.src); i++) await new Promise(setImmediate);
  return { st, imgs, asked, fill, start, saved: JSON.parse(st.get(KEY) || '{}'), size: (st.get(KEY) || '').length, set: (k, v) => localStorage.setItem(k, v) };
}
(async () => {
  let p = await phone({ n: 100 }); assert(p.imgs.every((m) => m.src.startsWith('data:image/jpeg')), 'iPhone：畫出來的要是 JPEG'); assert(!JSON.stringify(p.saved).includes('image/png'), '不能存 PNG');
  assert(p.size < 520000, '整份太大 ' + p.size); const ks = Object.keys(p.saved); assert(ks.length > 50 && ks.length <= 80, '留的張數 ' + ks.length); assert(ks.includes('look-99') && !ks.includes('look-0'), '要丟最舊的'); assert.deepEqual(p.fill.slice(0, 2), ['底', '圖'], 'JPEG 沒有透明：先填底色再畫');
  p = await phone({ n: 100, webp: true }); assert(p.imgs.every((m) => m.src.startsWith('data:image/webp')) && !p.asked.includes('image/jpeg'), '會輸出 webp 的照舊'); assert.equal(Object.keys(p.saved).length, 80);
  p = await phone({ n: 100, jpg: 60000 }); assert(p.size < 520000 && Object.keys(p.saved).length >= 1, '一張比較大也守得住 ' + p.size);
  const old = Object.fromEntries(Array.from({ length: 80 }, (_, i) => ['old-' + i, i % 8 ? PNG : 'data:image/webp;base64,OK'])); p = await phone({ old, quota: 3e6 });
  assert.equal(Object.keys(JSON.parse(p.start)).length, 10, '以前存的 PNG：一載入就清掉，好的留著'); p.set('別的設定', 'x'.repeat(2e6));
  p = await phone({ n: 5, quota: 20000 }); assert(p.imgs.every((m) => m.src), '存不下也要看得到頭像'); p.set('別的設定', 'x'.repeat(5000));
  p = await phone({ old: { a: 5, b: null }, n: 1 }); assert(p.imgs[0].src, '存壞的資料不能讓頭像出不來');
  console.log('過：iPhone 存 JPEG、整份有上限丟最舊的、舊的 PNG 一載入就清掉、滿了會讓出空間');
})().catch((e) => { console.error(e); process.exit(1); });
