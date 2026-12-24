'use strict';
// 12-24 大廳功能介紹：新帳號一進大廳不跳，打完第一場（結算面板開過）回大廳才出現，要看完才能關，看過就不再出現。不開瀏覽器。
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), KEY = 'po.guide.must';
const storage = (v) => { const m = new Map(v == null ? [] : [[KEY, v]]); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, String(x)), removeItem: (k) => m.delete(k) }; };

// 結算面板：只有「新帳號還沒打完第一場」才會改成要介紹
const fn = read('js/match-result.js').match(/function guideReady\(\).*/)[0];
assert(/function showMatchResult\([^\n]*\n\s*guideReady\(\);/.test(read('js/match-result.js')), '開結算就記');
const after = (v) => { const s = storage(v); vm.runInNewContext(fn + ';guideReady()', { localStorage: s }); return s.getItem(KEY); };
assert.equal(after('1'), '2'); assert.equal(after('2'), '2'); assert.equal(after(null), null, '看過的人、舊帳號不可以再出現');
console.log('PASS 打完第一場才記；看過的人和舊帳號不會再出現');

// 大廳：會不會自己跳出來
class El {
  constructor() { this.style = {}; this.on = {}; this.kids = {}; this.classList = { contains: () => false }; }
  set innerHTML(v) { this.html = v; this.kids = {}; } get innerHTML() { return this.html || ''; }
  setAttribute(k, v) { this[k] = v; } append(...a) { this.last = a.at(-1); } replaceChildren() {} remove() { this.gone = true; } focus() {} closest() { return null; }
  addEventListener(t, f) { this.on[t] = f; } getBoundingClientRect() { return { left: 100, top: 100, right: 200, bottom: 150, width: 100, height: 50 }; }
  querySelector(s) { if (s === 'h2' || s === 'p') return new El(); const k = s.match(/\[(data-\w+)\]/)?.[1]; return k && this.innerHTML.includes(k) ? this.kids[k] ||= new El() : null; }
}
function lobby(value, { guest = false, dialog = false } = {}) {
  const s = storage(value), made = [], btn = new El(), keys = {}; let tick, stopped = false;
  const ctx = { localStorage: s, innerWidth: 1280, innerHeight: 720, VBIntro: { entered: true }, VBSettings: { values: { nickname: '球友' } }, VBLobbyNew: true,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block', opacity: '1' }), addEventListener: (t, f) => { keys[t] = f; }, removeEventListener() {},
    setInterval: (f) => { tick = f; return 1; }, clearInterval: () => { stopped = true; }, setTimeout: (f) => f(),
    document: { documentElement: Object.assign(new El(), { classList: { contains: (c) => guest && c === 'guest' } }), head: new El(), getElementById: (id) => (id === 'lobby-shell' ? btn : null),
      querySelector: (q) => (q === 'dialog[open]' ? (dialog ? btn : null) : btn), querySelectorAll: () => [btn], createElement: () => { const e = new El(); made.push(e); return e; }, createElementNS: () => new El() } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(read('js/lobby-guide.js'), ctx); for (let i = 0; i < 3 && !stopped; i++) tick();
  const root = () => made.find((e) => e.id === 'po-guide');
  return { s, keys, open: () => !!root() && !root().gone, root, card: () => made.findLast((e) => /pog-card/.test(e.className)) };
}
assert(!lobby(null).open(), '舊帳號'); assert(!lobby('1').open(), '新帳號還沒打：不可以跳'); assert(!lobby('2', { guest: true }).open(), '訪客'); assert(!lobby('2', { dialog: true }).open(), '別的視窗開著先等');
{ const l = lobby('2'); assert(l.open(), '打完第一場要出現'); l.keys.keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} }); assert(l.open(), '12-07 使用者：一定要看完，Esc 不能關');
  for (let i = 0; i < 11; i++) { l.root().on.click(); assert(l.open()); assert(l.card().innerHTML.includes(`${i + 1} / 11`)); } assert.equal(l.s.getItem(KEY), '2');
  l.root().on.click(); assert(!l.open()); assert.equal(l.s.getItem(KEY), null, '看完就不再出現'); }
console.log('PASS 大廳：沒打過不跳、打完才跳、要看完才能關、看完不再出現');
