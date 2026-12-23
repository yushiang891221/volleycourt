// 12-23 日文、英文介面：對照表格式、中文玩家完全不受影響、語言怎麼選、換字的規則、哪些句子還沒翻（只列出來，不擋別人提交）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const { read, file, root } = require('../tools/build-i18n.cjs');
const src = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8'), get = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
let ok = 0; const check = (name, fn) => { fn(); ok++; console.log('PASS', name); };

const { rows, bad } = read();
check('對照表格式：三欄都有字、沒有重複、空格對得上', () => assert.deepEqual(bad, []));
check('語言檔是最新的（改完 tools/i18n/*.txt 要跑 node tools/build-i18n.cjs）', () => { assert.equal(get('js/i18n/en.js'), file(rows, 1)); assert.equal(get('js/i18n/ja.js'), file(rows, 2)); });
check('外文不用 emoji', () => { for (const [zh, en, ja] of rows) for (const s of [en, ja]) assert.ok(!/\p{Extended_Pictographic}/u.test(s), `${zh} → ${s}`); });

// 小小的假網頁：只要文字節點、屬性、closest
class El {
  constructor(cls = '', kids = []) { this.nodeType = 1; this.cls = cls; this.attrs = {}; this.childNodes = []; for (const k of kids) this.append(k); this.dataset = {}; }
  append(k) { if (typeof k === 'string') k = { nodeType: 3, data: k }; k.parentElement = this; this.childNodes.push(k); return k; }
  matches(sel) { return sel.split(',').some(s => (s === '[data-raw]' && 'data-raw' in this.attrs) || (s.startsWith('.') && s.slice(1) === this.cls)); }
  closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e; return null; }
  hasAttribute(a) { return a in this.attrs; } getAttribute(a) { return this.attrs[a] ?? null; } setAttribute(a, v) { this.attrs[a] = v; }
}
function run({ saved = null, langs = ['zh-TW'], zone = 'Asia/Tokyo' }) {
  const log = { write: [], watch: 0, fetch: 0, reload: 0 }, on = {}, html = new El('html'); let cb;
  const store = new Map(saved ? [['po.lang', saved]] : []);
  const document = { documentElement: html, addEventListener: (t, f) => (on[t] ||= []).push(f), write: s => log.write.push(s), getElementById: () => null, body: null,
    createTreeWalker: r => { const L = []; (function go(n) { L.push(n); (n.childNodes || []).forEach(go); })(r); let i = 0; return { nextNode: () => L[++i] || null }; } };
  const w = { document, navigator: { languages: langs }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, location: { reload: () => log.reload++ },
    MutationObserver: class { constructor(f) { cb = f; } observe() { log.watch++; } }, fetch: () => { log.fetch++; return new Promise(() => {}); }, addEventListener() {}, console,
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) }, alert: m => { log.alert = m; } };
  w.window = w; vm.createContext(w); vm.runInContext(src, w);
  if (w.VBI18n.lang !== 'zh') vm.runInContext(get(`js/i18n/${w.VBI18n.lang}.js`), w);
  (on.DOMContentLoaded || []).forEach(f => f());
  const put = (cls, s) => { const e = new El(cls); const n = e.append(s); cb?.([{ type: 'childList', addedNodes: [e] }]); return { e, n, set(v) { n.data = v; cb?.([{ type: 'characterData', target: n }]); return n.data; } }; };
  return { w, log, html, store, put, cb: x => cb?.(x) };
}
check('中文玩家：不載對照表、不監看畫面、不換字型、字原樣', () => {
  for (const o of [{}, { langs: ['zh-Hant-TW', 'en'] }, { langs: ['en-US', 'zh-TW'] }, { langs: ['en-US'], zone: 'Asia/Taipei' }, { saved: 'zh', langs: ['ja'] }, { langs: [] }]) {
    const r = run(o); assert.equal(r.w.VBI18n.lang, 'zh', JSON.stringify(o)); assert.deepEqual([r.log.write.length, r.log.watch, r.log.fetch], [0, 0, 0]);
    assert.equal(r.html.lang, undefined); assert.equal(r.put('', '開始配對').n.data, '開始配對'); assert.equal(r.w.VBI18n.t('開始配對'), '開始配對');
  }
});
check('語言照瀏覽器，自己選的優先，選了會記住並重新載入', () => {
  assert.equal(run({ langs: ['ja-JP', 'en'] }).w.VBI18n.lang, 'ja'); assert.equal(run({ langs: ['en-US'] }).w.VBI18n.lang, 'en');
  assert.equal(run({ langs: ['ko-KR', 'en-US'] }).w.VBI18n.lang, 'en'); assert.equal(run({ langs: ['fr'] }).w.VBI18n.lang, 'en'); assert.equal(run({ saved: 'ja' }).w.VBI18n.lang, 'ja');
  assert.equal(run({ saved: '壞掉的值', langs: ['ja'] }).w.VBI18n.lang, 'ja');
  const r = run({}); r.w.VBI18n.set('en'); assert.equal(r.store.get('po.lang'), 'en'); assert.equal(r.log.reload, 1); r.w.VBI18n.set('xx'); assert.equal(r.store.get('po.lang'), 'en');
});
check('換字：整句、帶數字、帶段位、前後空白、沒翻到的留中文', () => {
  const r = run({ langs: ['en'] }), t = r.w.VBI18n.t;
  assert.equal(t('開始配對'), 'Find Match'); assert.equal(t(' 好友 '), ' Friends '); assert.equal(t('配對中 1:05 · 取消'), '1:05 · Cancel');
  assert.equal(t('1200 分 · 新手'), '1200 pts · Beginner'); assert.equal(t('再 30 分升「校隊先發」'), '30 pts to "Varsity Starter"');
  assert.equal(t('這句話還沒有翻譯'), '這句話還沒有翻譯'); assert.equal(t('PLAY ONE'), 'PLAY ONE');
  r.w.alert('重試'); assert.equal(r.log.alert, 'Retry');
  const p = r.put('', '開始配對'); assert.equal(p.n.data, 'Find Match'); assert.equal(p.set('等隊長開始'), 'Waiting for leader'); assert.equal(p.set('開始配對'), 'Find Match');
});
check('日文譯文裡有漢字也不會被再翻一次', () => {
  const r = run({ langs: ['ja'] }), p = r.put('', '重試'); assert.equal(p.n.data, '再試行'); r.cb([{ type: 'characterData', target: p.n }]); assert.equal(p.n.data, '再試行');
});
check('玩家打的字不翻：暱稱、房名、聊天內容', () => {
  const r = run({ langs: ['en'] });
  assert.equal(r.put('room-name', '新手').n.data, '新手'); assert.equal(r.put('pi-name', '大廳').n.data, '大廳'); assert.equal(r.put('room-name', '小明（你）').n.data, '小明 (you)');
  assert.equal(r.put('sq', '電腦 · 新手').n.data, 'AI · 新手');
  assert.equal(r.put('chat-line', '[大廳] 新手：開始配對').n.data, '[Lobby] 新手：開始配對');
  assert.equal(r.w.VBI18n.t('大廳 邀請你一起打 2v2'), '大廳 invited you to play 2v2');
});
check('比賽中的組合句：裁判、結算、教學、盃賽拆開也翻得到，名字留著', () => {
  const t = run({ langs: ['en'] }).w.VBI18n.t, j = run({ langs: ['ja'] }).w.VBI18n.t;
  assert.equal(t('接噴了（沒蹲低、腳還在跑，沒站穩）'), 'Shanked (not low enough, still running, not steady)');
  assert.equal(t('第 3 局（決勝局，先到 15 分）'), 'Set 3 (deciding set, first to 15)'); assert.equal(t('輪到 大廳 發球'), '大廳 to serve');
  assert.equal(t('6 對 6 開始！三戰兩勝・每局 25 分・你是舉球（4 號位，前排）'), '6v6 start! Best of 3 · 25 points per set · You are Setter (zone 4, Front)');
  assert.equal(t('按住 <kbd>Shift</kbd> 衝刺，把體力跑光。'), 'Hold <kbd>Shift</kbd> to sprint until your stamina runs out.');
  assert.equal(t('發球 5 次、直接得 1 分、失誤 1'), '5 serves, 1 ace, 1 error'); assert.equal(j('12/24（三）20:00'), '12/24（水）20:00');
  assert.equal(run({ langs: ['en'] }).put('tb-n', '舉對').n.data, '舉對');
  assert.equal(t('🌱 新手'), '🌱 Beginner'); assert.equal(t('加 AI・舉球 好友'), 'Add AI・Setter as a friend'); assert.equal(t('輪到 AI'), 'AI to serve');
  assert.equal(run({ langs: ['en'] }).put('tb-n', 'AI・舉球').n.data, 'AI・Setter');
});
check('比賽頁每一格比對的字：用翻好的比，不會每格重寫；畫布上的字先翻', () => {
  const g = f => get('src/gym/game/' + f), S = ['06-interact.js', '11-volley-control.js', '13-match-6v6.js', '17-touch.js'];
  for (const f of S) for (const m of g(f).matchAll(/textContent\s*!==\s*([^)]{1,30})/g)) assert.ok(m[1].startsWith('uiT('), `${f}：${m[0]}`);
  assert.match(g('00-imports-setup.js'), /function uiT\(s\) \{ const L = globalThis\.VBI18n; return L \? L\.t\(s\) : s; \}/);
});
check('大廳頁、比賽頁都在樣式之前就載語言', () => {
  const h = get('index.html'); assert.ok(h.indexOf('js/i18n.js') > 0 && h.indexOf('js/i18n.js') < h.indexOf('js/mobile-gate.js')); const g = get('src/gym/shell.html'); assert.ok(g.indexOf('js/i18n.js') > 0 && g.indexOf('js/i18n.js') < g.indexOf('<link rel="stylesheet"'));
});

// 還沒翻的句子：翻過的檔案。只列數量，加 --list 看全部
const HAN = /[\u4e00-\u9fff]/, key = s => s.replace(/\{n?\}/g, '{}').replace(/\s+/g, ' ').trim(), have = new Set(rows.map(r => key(r[0])));
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/(?<=[;{},)\s])\/\/ .*$/gm, '').replace(/console\.\w+\([^\n]*/g, '');
const left = {}; let total = 0;   // 電腦球員的名字（小柚子…）不翻
for (const f of ['index.html', 'js/intro.js', 'js/account-flow.js', 'js/servers.js', 'js/lobby.js', 'js/lobby-hud.js', 'js/lobby-ranked.js', 'js/lobby-new.js', 'js/lobby-kit.js', 'js/lobby-panels.js', 'js/lobby-party.js', 'js/lobby-guide.js', 'js/mobile-gate.js', 'js/ranks.js', 'js/session-guard.js', 'js/room-options.js', 'js/friends.js', 'js/player-menu.js', 'js/creator.js', 'js/settings.js', 'js/match-loading.js', 'js/match-result.js', 'js/match-history.js', 'js/room-flow-ui.js', 'js/room-chat.js', 'js/public-profile.js', 'js/leaderboard.js', 'js/cup-podium.js']) {
  let s = strip(get(f)); if (f === 'js/lobby-ranked.js' || f === 'js/lobby-new.js') s = s.replace(/\[[^\[\]]*'小柚子'[\s\S]*?\]/, '').replace(/\[[^\[\]]*'小晴'[\s\S]*?\]/, ''); if (f === 'index.html') s = s.replace(/<dialog id="lobby-news"[\s\S]*?<\/dialog>/, '');   // 公告長文在後面幾批
  const found = f.endsWith('.html') ? [...s.matchAll(/>([^<>]+)</g), ...s.matchAll(/(?:placeholder|title|aria-label|alt)="([^"]+)"/g)].map(m => m[1]) : [...s.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)].map(m => m[1] ?? m[2]).filter(x => !/[<>{}`$]/.test(x));
  const miss = [...new Set(found.map(key).filter(x => HAN.test(x) && !have.has(x)))]; if (miss.length) { left[f] = miss; total += miss.length; }
}
console.log(`還沒翻（先顯示中文）：${total} 句　${Object.entries(left).map(([f, L]) => `${f} ${L.length}`).join('、')}`);
if (process.argv.includes('--list')) for (const [f, L] of Object.entries(left)) console.log(`## ${f}\n${L.join('\n')}`);
console.log(`${ok} 項通過`);
