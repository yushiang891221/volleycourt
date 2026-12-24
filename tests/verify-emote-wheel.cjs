// 12-24 炫技輪盤 8 格（兩頁）：存的時候空格留著、去重複；遊戲裡叫出輪盤後按 T 換頁、放開 T 做指到的那個、只有一頁時跟以前一樣放開就關
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
(async () => {
  const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  Object.defineProperty(globalThis, 'location', { value: { hostname: 'localhost', search: '' }, configurable: true });
  const P = await import(pathToFileURL(path.join(root, 'js/progress.js')));
  const put = (w) => { store.set('vb.wheel.test', JSON.stringify(w)); return P.myWheel(); };
  assert.deepEqual(P.myWheel(), P.DEFAULT_WHEEL); assert.equal(P.wheelPages(P.DEFAULT_WHEEL), 1);
  assert.deepEqual(put(['taunt', '', 'thumb', null, '', 'bonk', '']), ['taunt', null, 'thumb', null, null, 'bonk'], '空格留在原位、最後面的空格不留');
  assert.deepEqual(put(['taunt', 'taunt', 'nope', 'clap']), ['taunt', null, null, 'clap'], '重複、不認得的當空格');
  assert.deepEqual(put(['', '', '']), P.DEFAULT_WHEEL, '全空就用預設');
  assert.equal(put(['taunt', '', '', '', '', '', '', 'hi5', 'clap']).length, 8, '最多 8 格');
  console.log('PASS 輪盤存 8 格、空格留著');

  const src = read('src/gym/game/07-net.js'), i = src.indexOf('function emoMenuOpen()'), j = src.indexOf('function emoDo(', i); assert(i > 0 && j > i);
  const el = (tag) => ({ tag, dataset: {}, style: {}, kids: [], hidden: true, on: false, setAttribute() {}, addEventListener() {}, append(b) { this.kids.push(b); b.up = this; }, remove() { this.up.kids = this.up.kids.filter((x) => x !== this); }, querySelectorAll(q) { return q === 'button' ? [...this.kids] : this.kids.filter((b) => b.dataset.emo); }, classList: { toggle() {} } });
  const menu = el('div'), cur = el('i'), timers = [], hear = {}, did = [];
  let wheel = ['taunt', null, 'thumb', 'clap', 'bonk', 'hi5'];
  const c = { EMO: { menu: null }, walk: {}, window: {}, Math, Object, performance: { now: () => c.now }, now: 1000, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), $: (id) => (id === 'emo-menu' ? menu : cur), document: { createElement: el, addEventListener() {} }, addEventListener: (t, f) => { hear[t] = f; },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (n) => { if (n && timers[n - 1]) timers[n - 1].off = true; }, myWheel: () => wheel, wheelPages: P.wheelPages, wheelInfo: P.wheelInfo, emoDo: (k) => did.push(k) };
  vm.createContext(c); vm.runInContext(src.slice(i, j), c); const run = (s) => vm.runInContext(s, c), shown = () => menu.kids.map((b) => b.dataset.emo || b.textContent);
  run('emoMenuOpen()'); assert.deepEqual(shown(), ['taunt', 'thumb', 'clap', '1/2'], '第一頁：空格不畫、中間寫頁數');
  run('emoMenuUp()'); assert.equal(menu.hidden, false, '沒指到就放開：留著'); assert.equal(run('EMO.menu.stay'), true); assert.equal(timers.at(-1).ms, 4000);
  run('emoMenuOpen()'); assert.deepEqual(shown(), ['bonk', 'hi5', '2/2'], '再按 T＝第二頁'); assert(timers.at(-1).off, '換頁後不會馬上被收掉');
  run('emoMenuMove(60, 0); emoMenuUp()'); assert.deepEqual(did, ['hi5'], '指到第二頁右邊、放開就做'); assert.equal(menu.hidden, true);
  run('emoMenuOpen(); emoMenuMove(60, 0); emoMenuUp()'); assert.equal(did.length, 1, '指到空格不會亂做'); timers.at(-1).f(); assert.equal(run('EMO.menu'), null, '放著 4 秒自己收起來');
  const roll = () => hear.wheel({ deltaY: 1, preventDefault() {}, stopPropagation() {} });
  run('emoMenuOpen()'); roll(); assert.equal(shown().at(-1), '2/2'); c.now += 50; roll(); assert.equal(shown().at(-1), '2/2', '滾太快只算一次'); c.now += 300; roll(); assert.equal(shown().at(-1), '1/2', '滾輪換頁'); run('emoMenuClose(false)');
  wheel = ['taunt', 'thumb', 'clap', 'hi5']; run('emoMenuOpen()'); assert.deepEqual(shown(), wheel, '只有一頁：不寫頁數'); run('emoMenuUp()'); assert.equal(run('EMO.menu'), null, '只有一頁：放開就關');
  wheel = [null, null, null, null, 'bonk']; run('emoMenuOpen()'); assert.deepEqual(shown(), ['bonk', '2/2'], '第一頁全空就先開第二頁');
  console.log('PASS 遊戲輪盤：T 換頁、滾輪換頁、放開就做、一頁時照舊');
})().catch((e) => { console.error(e); process.exit(1); });
