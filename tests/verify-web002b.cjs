require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
// Node state tests, not a substitute for browser layout/WebGL/focus verification.
// Run: node tests/verify-web002b.cjs
// 開始畫面 → 大廳：鎖住大廳直到淡出完成、只進一次、Esc／跳過、減少動態、失敗可重試、#lobby 直接進、暱稱等進大廳後才問。
// 12-17 修檢查：開場 3D 扣球動畫 11-09 已拿掉（提交 158600b：「開始遊戲」直接走捏臉／進大廳；spike3d.js 7daba8f 刪掉），
//   之後加了登入關卡 accountGate（c01a827）、新帳號先捏臉、選伺服器（9f3a038）；大廳要進到大廳後才連線（b831734）。
//   原本檢查動畫載入、WebGL 失敗、晚到的載入不播放那幾項，對應的程式已經不在了 → 拿掉；其他照現在的流程檢查同樣的事。
//   dynamic import 改成換成假的 __import（不用 --experimental-vm-modules 也能跑）。
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve)); };
let passed = 0;
async function check(name, test) { await test(); console.log('PASS ' + name); passed++; }

function setup({ hash = '', search = '', reduced = false, nickname = '', failure = '', newAccount = false, savedServer = 'tw', servers = [{ id: 'tw' }], newsSeen = false } = {}) {
  const timers = new Map(), events = new Map(), imports = [], edits = [], store = new Map(newsSeen ? [['vb-lobby-news-seen', '1']] : []), local = new Map();
  let serial = 0, connections = 0, gates = 0, selects = 0, enters = 0, replaced = null;
  class Element {
    constructor() { this.parts = {}; this.children = []; this.listeners = {}; this.value = ''; this.dataset = {}; this.style = {}; this.cls = new Set();
      const cls = this.cls; this.classList = { add: c => cls.add(c), remove: c => cls.delete(c), toggle() {}, contains: c => cls.has(c) }; }
    set innerHTML(value) { this.html = value; this.children = []; }
    get innerHTML() { return this.html || ''; }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    fire(type) { let r; for (const fn of this.listeners[type] || []) r = fn({ type, preventDefault() {} }); return r; }
    querySelector(s) { return this.parts[s] ||= new Element(); }
    querySelectorAll() { return []; }
    append(child) { this.children.push(child); }
    after() {} before() {} remove() {}
    replaceChildren() { this.children = []; }
    setAttribute() {}
    getContext() { return null; }
    focus() { context.document.activeElement = this; }
    showModal() { this.open = true; }
    close() { if (!this.open) return; this.open = false; this.fire('close'); }
  }
  const els = Object.fromEntries([...read('index.html').matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], new Element()]));
  els['lobby-shell'].inert = true; els.filter.value = 'all';
  const motion = { matches: reduced, addEventListener(type, fn) { this.change = fn; } };
  const modules = {
    './account-flow.js': () => ({ accountGate: async () => { gates++; if (failure === 'gate') throw new Error('儲存失敗'); } }),
    './appearance.js': () => ({ needsCreator: () => newAccount }),
    './character-panel.js': () => ({ editAppearance: async mode => { edits.push(mode); } }),
    './servers.js': () => ({ savedServerId: () => savedServer, serverList: async () => servers, openServerSelect: async () => { selects++; } }),
  };
  const context = vm.createContext({
    document: { getElementById: id => els[id] || null, querySelectorAll: () => [], createElement: () => new Element(), body: new Element(),
      addEventListener() {}, hidden: false, documentElement: new Element() },
    location: { hash, search, pathname: '/', hostname: 'playone.fyi', href: '' }, matchMedia: () => motion, Event, URLSearchParams,
    history: { replaceState: (s, t, url) => { replaced = url; } },
    localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) },
    sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    console: { ...console, error() {}, warn() {} },
    addEventListener(type, fn) { if (!events.has(type)) events.set(type, []); events.get(type).push(fn); },
    dispatchEvent(e) { if (e.type === 'vb-lobby-enter') enters++; for (const fn of events.get(e.type) || []) fn(e); },
    setTimeout(fn, ms) { timers.set(++serial, { fn, ms }); return serial; }, clearTimeout(id) { timers.delete(id); },
    setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame() { return ++serial; }, cancelAnimationFrame() {},
    Image: class { constructor() { this.complete = false; this.naturalWidth = 0; } },
    VBSettings: { values: { nickname }, open() {}, nicknameError: () => '', update: () => true },
    VBLobby: { id: 'self', carry() {}, connect() { connections++; return { send: () => true, close() {} }; } },
    __import: async spec => { imports.push(spec); if (failure === 'import' && spec === './account-flow.js') throw new Error('Failed to load module'); if (!modules[spec]) throw new Error('沒有假模組 ' + spec); return modules[spec](); },
  });
  context.window = context; context.globalThis = context;
  vm.runInContext(read('js/intro.js').replace(/\bimport\(/g, '__import('), context, { filename: 'js/intro.js' });
  vm.runInContext(read('js/lobby.js'), context);
  return { els, context, motion, imports, edits, local, store, replaced: () => replaced,
    counts: () => ({ connections, gates, selects, enters }),
    tick(ms) { for (const [id, t] of [...timers]) if (t.ms === ms) { timers.delete(id); t.fn(); } },
    entered() { assert(context.VBIntro.entered); assert(!els.intro.open); assert(!els['lobby-shell'].inert); }
  };
}

(async () => {
  await check('fresh entry keeps lobby locked; lobby connects and nickname asks only after login and fade complete', async () => {
    const h = setup(); assert(h.els.intro.open); assert(h.els['lobby-shell'].inert); assert(!h.els.nickname.open);
    assert.equal(h.context.document.activeElement, h.els.start);
    assert.equal(h.counts().connections, 0, '還沒進大廳不連線（b831734）');
    h.els.skip.fire('click'); await flush(); assert(!h.context.VBIntro.entered); assert(h.els['lobby-shell'].inert, '淡出還沒完成前大廳保持鎖住');
    assert.equal(h.counts().gates, 1);
    h.tick(420); h.entered(); assert.equal(h.counts().connections, 1); assert.equal(h.counts().enters, 1);
    assert(h.els['lobby-news'].open && !h.els.nickname.open, '先看公告'); h.els['lobby-news'].close(); assert(h.els.nickname.open, '看完公告才問暱稱');
  });
  await check('start and ball both enter lobby once and move focus to create', async () => {
    for (const id of ['start', 'ball-start']) {
      const h = setup({ nickname: '球友', newsSeen: true }); h.els[id].fire('click'); h.els[id].fire('click'); h.els.start.fire('click'); await flush();
      assert.equal(h.counts().gates, 1, '連點只走一次登入'); assert(h.els['lobby-shell'].inert);
      h.tick(420); h.tick(420); h.entered(); assert.equal(h.counts().enters, 1);
      assert(!h.els.nickname.open); assert.equal(h.context.document.activeElement, h.els.create);
      assert(h.els.intro.cls.has('leaving') && h.context.document.body.cls.has('intro-skip') && !h.context.document.body.cls.has('intro-active'));
    }
  });
  await check('Escape and skip-playing enter lobby', async () => {
    for (const action of ['cancel', 'skip-playing']) {
      const h = setup(); if (action === 'cancel') h.els.intro.fire('cancel'); else h.els[action].fire('click');
      await flush(); h.tick(420); h.entered();
    }
  });
  await check('reduced motion enters without waiting for the fade', async () => {
    const h = setup({ reduced: true }); h.els.start.fire('click'); await flush(); h.entered();
  });
  await check('login, module and save failures keep lobby locked and let the player retry', async () => {
    for (const failure of ['import', 'gate']) {
      const h = setup({ failure }); h.els.start.fire('click'); await flush(); h.tick(420);
      assert(!h.context.VBIntro.entered); assert(h.els['lobby-shell'].inert); assert(h.els.intro.open); assert(!h.els.intro.hidden);
      assert.equal(h.els.start.textContent, '載入或儲存失敗，按此重試'); assert(!h.els.start.disabled);
      assert.equal(h.counts().connections, 0);
    }
  });
  await check('new account makes a character first; the title screen never asks for a server', async () => {
    const n = setup({ newAccount: true }); n.els.start.fire('click'); await flush(); n.tick(420); n.entered();
    assert.deepEqual(n.edits, ['create']); assert.equal(n.local.get('po.guide.must'), '1', '還沒打過：打完第一場才介紹'); assert.equal(n.counts().selects, 0, '12-23 使用者：開始遊戲不用選伺服器'); assert(!n.imports.includes('./servers.js'), '進大廳不等伺服器清單');
    const tried = setup({ newAccount: true }); tried.local.set('vb.trial.done', '1'); tried.els.start.fire('click'); await flush(); tried.tick(420); assert.equal(tried.local.get('po.guide.must'), '2', '當訪客時打完過：這次進大廳就介紹');
    const old = setup(); old.els.start.fire('click'); await flush(); old.tick(420); old.entered(); assert.deepEqual(old.edits, []);
    const first = setup({ savedServer: null }); first.els.start.fire('click'); await flush(); first.tick(420); first.entered(); assert.equal(first.counts().selects, 0, '第一次來、沒選過也不問');
    const none = setup({ servers: [] }); none.els.start.fire('click'); await flush(); none.tick(420); none.entered(); assert.equal(none.counts().selects, 0, '沒有伺服器清單就不問');
  });
  await check('第一次上場的提示：全新的人會看到；打過訪客第一場、看過提示、教學畢業的人不會', async () => {
    for (const [k, want] of [['', true], ['vb.trial.done', false], ['vb.tutorial.welcome', false], ['vb.tutorial.graduated', false]]) {
      const h = setup({ nickname: '球友', newsSeen: true }); if (k) h.local.set(k, '1');
      h.context.dispatchEvent({ type: 'vb-lobby-enter' }); assert.equal(!!h.els['tutorial-welcome'].open, want, k || '全新');
    }
  });
  await check('#lobby and login return bypass the intro, preserve first-visit nickname; plain URL always shows intro', async () => {
    for (const nickname of ['', '球友']) {
      const h = setup({ hash: '#lobby', nickname, newsSeen: true }); await flush(); h.entered(); assert.equal(!!h.els.nickname.open, !nickname);
      assert.equal(h.counts().selects, 0, '從比賽回大廳、選過伺服器就不再問');
      const fresh = setup({ nickname }); assert(fresh.els.intro.open); assert(!fresh.els.nickname.open); assert(!fresh.context.VBIntro.entered);
    }
    const g = setup({ search: '?code=abc' }); await flush(); g.entered(); assert.equal(g.replaced(), '/', '登入回來把 ?code= 從網址拿掉');
    const unsaved = setup({ hash: '#lobby', savedServer: null }); await flush(); unsaved.entered(); assert.equal(unsaved.counts().selects, 0, '從比賽回大廳、沒選過也不問');
  });
  await check('navigation markup, visible intro copy and modal guard are present', () => {
    const html = read('index.html'), gym = read('gym.html');
    assert(html.includes('<dialog id="intro"')); assert(html.includes('id="lobby-shell" inert'));
    assert(!/企劃|新竹排球館|廠房|地圖|HSINCHU/.test(html + read('js/intro.js')));
    assert(!/index\.html(?:#map)?['"]/.test(gym));
    assert(read('js/lobby-client.js').includes("(q.size?'?'+q:'')+'#lobby'"));
    const head = gym.match(/<script>(.*?)<\/script>/s)[1]; let redirected;
    vm.runInNewContext(head, { location: { search: '', replace: u => { redirected = u; } } });
    assert.equal(redirected, 'index.html#lobby'); redirected = undefined;
    vm.runInNewContext(head, { location: { search: '?site=bs-shenjing&room=invite', replace: u => { redirected = u; } } });
    assert.equal(redirected, undefined);
  });
  console.log(`${passed} opening state checks passed (browser verification still required)`);
})().catch(error => { console.error(error); process.exitCode = 1; });
