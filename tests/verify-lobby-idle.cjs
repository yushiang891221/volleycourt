// 12-23 使用者「大廳中切到背景過久就讓他離線」：js/lobby-client.js 的 idle
//   ① 背景滿時間才斷、斷了不會自己重連 ② 切回來馬上連回、只開一條 ③ 配對中／盃賽等候室不斷 ④ 沒給 idle（比賽頁）照舊 ⑤ 手機凍住分頁前先斷
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../js/lobby-client.js'), 'utf8').replace(/import\(/g, '__imp(');
const flush = () => new Promise((r) => setImmediate(() => setImmediate(r)));
function make(opt) {
  let now = 0, n = 0; const T = new Map(), socks = [], L = {}, W = {}, states = [];
  const on = (o) => (k, f) => (o[k] ||= []).push(f);
  class WS { constructor() { this.readyState = 0; socks.push(this); } send() {} close() { this.readyState = 2; } open() { this.readyState = 1; this.onopen?.(); } }
  WS.OPEN = 1;
  const store = new Map(), doc = { visibilityState: 'visible', addEventListener: on(L), getElementById: () => null };
  const c = vm.createContext({ console, URL, URLSearchParams, WebSocket: WS, document: doc, addEventListener: on(W), location: { hostname: 'x', search: '' }, crypto: { randomUUID: () => 'u' + ++n },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, AbortSignal: { timeout: () => null }, queueMicrotask, Math, JSON, Map, Date: { now: () => now },
    fetch: async () => ({ ok: true, json: async () => ({ cf: 'wss://t/room' }) }),
    __imp: async (p) => p.includes('servers') ? { serverList: async () => [], pickServer: () => null } : { getAccountService: async () => ({ accessToken: async () => 'tok' }) },
    setTimeout: (f, d = 0) => { T.set(++n, { f, at: now + d }); return n; }, clearTimeout: (i) => T.delete(i), setInterval: () => ++n, clearInterval() {} });
  c.window = c; vm.runInContext(src, c);
  const cl = c.VBLobby.connect({ hello: () => ({}), onstate: (s) => states.push(s), ...opt });
  return { cl, socks, states, fire: (k) => (L[k] || []).forEach((f) => f()),
    async see(v) { doc.visibilityState = v ? 'visible' : 'hidden'; this.fire('visibilitychange'); await flush(); },
    async go(ms) { const end = now + ms; for (;;) { const q = [...T].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!q) break; T.delete(q[0]); now = Math.max(now, q[1].at); q[1].f(); await flush(); } now = end; await flush(); } };
}
const M = 60000;
(async () => {
  let k = make({ idle: 5 * M }); await flush(); assert.equal(k.socks.length, 1); k.socks[0].open();
  await k.see(false); await k.go(4 * M); assert.equal(k.socks[0].readyState, 1, '不到 5 分鐘不斷');
  await k.see(true); await k.go(4 * M); await k.see(false); await k.go(4 * M); assert.equal(k.socks[0].readyState, 1, '切回來過就重新算');
  const old = k.socks[0].onclose; await k.go(1.1 * M); assert.equal(k.socks[0].readyState, 2, '滿 5 分鐘斷線'); assert.ok(old && !k.socks[0].onclose);
  await k.go(30 * M); assert.equal(k.socks.length, 1, '在背景不會自己重連');
  await k.see(true); await k.go(2 * M / 60); assert.equal(k.socks.length, 2, '切回來馬上連、只開一條'); k.socks[1].open(); assert.equal(k.states.at(-1), 'online');
  await k.see(false); k.fire('freeze'); assert.equal(k.socks[1].readyState, 2, '手機凍住分頁前先斷');
  k.cl.close(); await k.see(true); await k.go(M); assert.equal(k.socks.length, 2, '關掉之後不再連');

  let busy = true; k = make({ idle: 5 * M, busy: () => busy }); await flush(); k.socks[0].open();
  await k.see(false); k.fire('freeze'); await k.go(20 * M); assert.equal(k.socks[0].readyState, 1, '配對中、等候室不斷');
  busy = false; await k.go(1.1 * M); assert.equal(k.socks[0].readyState, 2, '不忙了就斷');

  k = make({}); await flush(); k.socks[0].open(); await k.see(false); await k.go(60 * M); assert.equal(k.socks[0].readyState, 1, '比賽頁（沒給 idle）照舊');
  k = make({ idle: 5 * M }); await flush(); k.socks[0].open(); k.socks[0].readyState = 3; k.socks[0].onclose({ code: 1006 }); await k.see(false); await k.go(5 * M); await k.see(true); await k.go(500);
  assert.equal(k.socks.filter((s) => s.readyState < 2 && s.onclose).length, 1, '斷線重試中切走再回來：只留一條');

  const lobby = fs.readFileSync(path.join(__dirname, '../js/lobby.js'), 'utf8'), cup = fs.readFileSync(path.join(__dirname, '../js/cup.js'), 'utf8');
  assert.match(lobby, /VBLobby\.connect\(\{idle:5\*60\*1000,busy:\(\)=>window\.__mmShown==='匹配中'\|\|!!window\.__cupWait/); assert.match(cup, /function waitSend\(on\) \{ window\.__cupWait = !!\(on && wait\)/);
  console.log('PASS 大廳切到背景 5 分鐘離線、切回來自動連回、配對中與盃賽等候室不斷、比賽頁照舊');
})().catch((e) => { console.error(e); process.exit(1); });
