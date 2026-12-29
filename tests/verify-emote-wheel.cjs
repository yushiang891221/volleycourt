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
  const el = (tag) => ({ tag, dataset: {}, style: {}, kids: [], hidden: true, on: false, setAttribute() {}, addEventListener() {}, append(b) { this.kids.push(b); b.up = this; }, remove() { this.up.kids = this.up.kids.filter((x) => x !== this); }, insertAdjacentHTML(w, h) { this.innerHTML = (this.innerHTML || '') + h; }, querySelectorAll(q) { return q === 'button' ? [...this.kids] : this.kids.filter((b) => b.dataset.emo); }, classList: { toggle(k, v) { this[k] = v; } } });
  const menu = el('div'), timers = [], hear = {}, did = [];
  let wheel = ['taunt', null, 'thumb', 'clap', 'bonk', 'hi5'];
  const c = { EMO: { menu: null }, walk: {}, window: {}, Math, Object, performance: { now: () => c.now }, now: 1000, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), $: () => menu, document: { createElement: el, addEventListener() {} }, addEventListener: (t, f) => { hear[t] = f; },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (n) => { if (n && timers[n - 1]) timers[n - 1].off = true; }, myWheel: () => wheel, wheelPages: P.wheelPages, wheelInfo: P.wheelInfo, emoDo: (k) => did.push(k), uiIcon: (k) => `<svg>${k}</svg>`, emoIcon: (k) => `<svg>${k}</svg>`, drawSpray: (id) => (drawn.push(id), el('canvas')), emoKeyBlocked: (id, k) => blocked && !can.includes(k), vmMe: () => 'me' };
  let blocked = false, can = []; const drawn = [];
  vm.createContext(c); vm.runInContext(src.slice(i, j), c); const run = (s) => vm.runInContext(s, c), shown = () => menu.kids.map((b) => b.dataset.emo || b.dataset.page);
  run('emoMenuOpen()'); assert.deepEqual(shown(), ['taunt', 'thumb', 'clap', '1/2'], '第一頁：空格不畫、中間寫頁數');
  assert.equal(menu.dataset.empty, '1', '空的那格變暗'); assert(/<svg/.test(menu.kids.at(-1).innerHTML) && menu.kids.at(-1).innerHTML.includes('1/2'), '中間是滾輪圖示和頁數');
  run('emoMenuUp()'); assert.equal(menu.hidden, false, '沒指到就放開：留著'); assert.equal(run('EMO.menu.stay'), true); assert.equal(timers.at(-1).ms, 4000);
  run('emoMenuOpen()'); assert.deepEqual(shown(), ['bonk', 'hi5', '2/2'], '再按 T＝第二頁'); assert(timers.at(-1).off, '換頁後不會馬上被收掉');
  run('emoMenuMove(60, 0); emoMenuUp()'); assert.deepEqual(did, ['hi5'], '指到第二頁右邊、放開就做'); assert.equal(menu.hidden, true);
  run('emoMenuOpen(); emoMenuMove(60, 0); emoMenuUp()'); assert.equal(did.length, 1, '指到空格不會亂做'); timers.at(-1).f(); assert.equal(run('EMO.menu'), null, '放著 4 秒自己收起來');
  const roll = () => hear.wheel({ deltaY: 1, preventDefault() {}, stopPropagation() {} });
  run('emoMenuOpen()'); roll(); assert.equal(shown().at(-1), '2/2'); c.now += 50; roll(); assert.equal(shown().at(-1), '2/2', '滾太快只算一次'); c.now += 300; roll(); assert.equal(shown().at(-1), '1/2', '滾輪換頁');
  run('emoMenuUp()'); c.now += 300; roll(); assert.equal(run('EMO.menu.stay'), true, 'T 放開後滾輪換頁：照樣 4 秒自己收'); assert(!timers.at(-1).off && timers.at(-1).ms === 4000); timers.at(-1).f(); assert.equal(run('EMO.menu'), null);
  run('emoMenuOpen(); emoMenuMove(-500, 0)'); assert.equal(menu.dataset.pick, 0, '指到左邊那格亮'); run('emoMenuMove(90, 0)'); assert.equal(run('EMO.menu.pick'), null, '右邊是空格不亮'); assert.equal(menu.dataset.pick, '');
  blocked = true; run('emoMenuOff()'); assert.equal(menu.classList.off, true, '球拋出去後整圈都鎖住'); blocked = false; run('emoMenuOff()'); assert.equal(menu.classList.off, false);
  // 12-25 回合進行中：只有不能用的那幾格變淡加鎖
  { const dim = () => menu.kids.filter((b) => b.dataset.emo && b.classList.no).map((b) => b.dataset.emo); const all = menu.kids.map((b) => b.dataset.emo).filter(Boolean); blocked = true; can = [all[0]]; run('emoMenuOff()'); assert.equal(menu.classList.off, false, '還有能用的：不整圈鎖住'); assert.deepEqual(dim(), all.slice(1)); assert.equal(menu.dataset.lock.split(' ').length, all.length - 1); blocked = false; can = []; run('emoMenuOff()'); assert.deepEqual(dim(), []); assert.equal(menu.dataset.lock, ''); }
  run('emoMenuClose(false)');
  wheel = ['taunt', 'thumb', 'clap', 'hi5']; run('emoMenuOpen()'); assert.deepEqual(shown(), wheel, '只有一頁：不寫頁數'); run('emoMenuUp()'); assert.equal(run('EMO.menu'), null, '只有一頁：放開就關');
  wheel = [null, null, null, null, 'bonk']; run('emoMenuOpen()'); assert.deepEqual(shown(), ['bonk', '2/2'], '第一頁全空就先開第二頁');
  run('emoMenuClose(false)'); wheel = ['space', 'clap']; run('emoMenuOpen()'); assert.deepEqual(drawn, ['ace'], '噴漆放圖案'); assert.equal(menu.dataset.pages, 1); assert.deepEqual(shown(), ['space', 'clap'], '只有一頁不提示滾輪'); run('emoMenuClose(false); emoMenuOpen(); emoMenuClose(false)'); assert.deepEqual(drawn, ['ace'], '圖案只畫一次');
  assert(read('src/gym/game/09-replay.js').includes('emoMenuClose(e.button !== 2)'), '右鍵取消');
  console.log('PASS 遊戲輪盤：T 換頁、滾輪換頁、放開就做、一頁時照舊');

  // 大廳的輪盤（js/lobby-ranked.js）：放開 T 之後用滾輪換頁，一樣 4 秒自己收
  const lob = read('js/lobby-ranked.js'), a = lob.indexOf('const wheel = {'), b = lob.indexOf('const typing = t =>', a), r = lob.match(/^let wheelRoll = 0;.*$/m)[0]; assert(a > 0 && b > a);
  const node = () => ({ dataset: {}, style: {}, classList: { toggle() {} }, setAttribute() {}, append() {}, kids: [], replaceChildren(...k) { this.kids = k; }, querySelector() { return node(); }, querySelectorAll() { return this.kids.filter((x) => x.dataset?.emo); } });
  const lt = [], lh = {}, L = { gymMode: false, mobile: { matches: false }, shown: [1], $: () => null, document: { querySelector: () => null, createElement: node }, Object, Math, api: {}, playEmote() {}, emoIcon: () => '', now: 1000, performance: { now: () => L.now }, addEventListener: (t, f) => { lh[t] = f; },
    setTimeout: (f, ms) => { lt.push({ f, ms }); return lt.length; }, clearTimeout: (n) => { if (n && lt[n - 1]) lt[n - 1].off = true; }, P: { ...P, myWheel: () => ['taunt', 'thumb', 'clap', 'hi5', 'bonk'] } };
  L.$ = (id) => (id === 'party-stage' ? node() : null); vm.createContext(L); vm.runInContext(lob.slice(a, b) + r + ';this.W = wheel;', L); const lr = (s) => vm.runInContext(s, L), spin = () => lh.wheel({ deltaY: 1, preventDefault() {}, stopPropagation() {} });
  lr('wheelOpen()'); spin(); assert.equal(L.W.open.page, 1); assert(!lt.some((x) => !x.off), 'T 還按著：滾輪換頁不會自己收');
  lr('wheelUp()'); L.now += 300; spin(); assert.equal(L.W.open.page, 0); assert.equal(lt.filter((x) => !x.off).length, 1); lt.find((x) => !x.off).f(); assert.equal(L.W.open, null, 'T 放開後滾輪換頁：4 秒自己收');
  console.log('PASS 大廳輪盤：滾輪換頁後會自己收');

  // 手機的扇形（17-touch.js）：八個一次看到、按住滑過去放開就做、滑回按鈕取消、點一下留著
  const tu = read('src/gym/game/17-touch.js'), fa = tu.indexOf('  const FAN = {'), fb = tu.indexOf('  const gbtnStep = (on) => {', fa); assert(fa > 0 && fb > fa);
  const fd = [], btn = { on: {}, addEventListener(t, f) { this.on[t] = f; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 94, top: 12, width: 42, height: 42 }) }, down = {}, kid = () => ({ insertAdjacentHTML() {}, dataset: {}, style: {}, append() {}, querySelectorAll: () => [], remove() {} });
  const F = { EMO: { menu: null }, Math, Object, ebtn: btn, clamp: c.clamp, buzz() {}, toast: (x) => fd.push(x), myWheel: () => F.w, wheelInfo: P.wheelInfo, EMO_LOCK: '', emoIcon: () => '', emoSprayPic: () => null, emoMenuOff() {}, $: () => ({ querySelectorAll: () => [], append() {} }), emoMenuOpen: () => F.EMO.fan(), emoMenuClose: (ok) => { const m = F.EMO.menu; F.EMO.menu = null; if (ok && m.pick) fd.push(m.pick); },
    document: { body: { classList: { contains: () => true } }, createElement: kid, addEventListener: (t, f) => { down[t] = f; } } };
  vm.createContext(F); vm.runInContext(tu.slice(fa, fb) + ';this.at = fanAt;', F);
  const all8 = ['space', 'taunt', 'spveg', 'clap', 'hi5', 'thumb', 'spblock', 'bonk'], ev = (x, y, type) => ({ pointerId: 1, clientX: x, clientY: y, type, stopPropagation() {}, preventDefault() {}, target: {} }), go = (t, x, y) => btn.on[t](ev(x, y, t));
  const cell = (i) => { const f = F.EMO.menu.fan, g = f.rings.find((q) => i < q.at + q.n), a = (-4 + 100 * (i - g.at + 0.5) / g.n) * Math.PI / 180, r = (g.r0 + g.r1) / 2; return [f.cx + r * Math.cos(a), f.cy + r * Math.sin(a), Math.min(g.r1 - g.r0, r * (100 / g.n) * Math.PI / 180)]; };
  for (let n = 1; n <= 8; n++) { F.w = all8.slice(0, n); F.EMO.menu = null; F.EMO.fan(); for (let i = 0; i < n; i++) { const [x, y, size] = cell(i); assert.equal(F.at(x, y), i, n + ' 個的第 ' + i + ' 格'); assert(size >= 44, n + ' 個時每格至少 44 點寬：' + size.toFixed(0)); assert(x > 20 && y > 20 && y < 300); } }
  F.EMO.menu = null; go('pointerdown', 115, 33); let [px, py] = cell(4); go('pointermove', 150, 60); go('pointermove', px, py); go('pointerup', px, py); assert.deepEqual(fd, ['hi5'], '滑到第 5 格放開就做'); assert.equal(F.EMO.menu, null);
  go('pointerdown', 115, 33); go('pointermove', px, py); go('pointermove', 116, 34); go('pointerup', 116, 34); assert.equal(fd.length, 1, '滑回按鈕＝取消'); assert.equal(F.EMO.menu, null);
  go('pointerdown', 115, 33); go('pointerup', 115, 33); assert(F.EMO.menu, '點一下：留著'); [px, py] = cell(1); down.pointerdown(ev(px, py)); assert.deepEqual(fd, ['hi5', 'taunt'], '再點一格就做');
  go('pointerdown', 115, 33); go('pointerup', 115, 33); down.pointerdown(ev(700, 300)); assert.equal(F.EMO.menu, null, '點別的地方關掉'); go('pointerdown', 115, 33); go('pointerup', 115, 33); go('pointerdown', 115, 33); go('pointerup', 115, 33); assert.equal(F.EMO.menu, null, '再點一下按鈕關掉');
  go('pointerdown', 115, 33); go('pointermove', px, py); go('pointercancel', px, py); assert.equal(fd.length, 2, '被系統打斷不會亂做'); F.w = ['taunt', null, 'clap']; F.EMO.fan(); assert.equal(F.EMO.menu.w.length, 2, '空格不佔位置');
  console.log('PASS 手機扇形：1～8 個都點得到、滑選、取消、點選');
})().catch((e) => { console.error(e); process.exit(1); });
{ // 12-29 使用者「炫技表 不論能不能用全部都是黑色的」：js/press.js 認 data-no 會把整個元素壓黑，輪盤不能再用這個名字；能用和不能用的底色要不同
  const R = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8'), css = R('src/gym/style.css'), js = R('src/gym/game/07-net.js') + R('src/gym/game/17-touch.js');
  assert(/\[data-no\]\s*\{/.test(R('js/press.js')), 'press.js 換寫法了：這條要重看'); assert.doesNotMatch(css, /\.emo-menu\[data-no/); assert.doesNotMatch(js, /el\.dataset\.no =/);
  assert.match(css, /\.ew-ring \.f \{ fill: rgba\(255,244,223/); assert.match(css, /\.fan \.f \{ fill: rgba\(255,244,223/); assert.match(css, /\.fan g\.no \.f \{ fill: rgba\(15,23,36/); assert.equal((js.match(/EMO_LOCK\)/g) || []).length, 2, '電腦輪盤、手機扇形都有鎖');
}
