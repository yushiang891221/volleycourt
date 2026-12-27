// 12-28 流量：網站後台一天 10 萬次用完、斷線、網站壞掉時，大廳和比賽照樣拿得到台北網址；平常 6 小時才問一次；本機不會誤連到台北
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet } from '../functions/api/rt-config.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r/g, '');
const src = read('js/servers.js'), real = Date.now, H = 3600e3, KEY = 'vb.rt'; let now = 1.8e12, page = 0;
Date.now = () => now;
const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
const NEW = { cf: 'wss://new.example', prefer: 'cf', servers: [{ id: 'n1', name: '新', region: '', url: 'wss://new.example' }] };
// 開一頁：ls 跨頁共用；reply＝網站回什麼（丟錯＝斷線）
async function open(ls, reply, { host = 'playone.fyi', broken = false } = {}) {
  let asks = 0; const no = () => { throw Error('x'); };
  set('location', { hostname: host, search: '' }); set('localStorage', broken ? { getItem: no, setItem: no } : { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } });
  set('fetch', async (u) => { assert.equal(u, '/api/rt-config'); asks++; return reply(); });
  const m = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(src + '\n//' + ++page));
  return { m, asks: () => asks, url: async (again) => m.pickServer(await m.serverList(again))?.url || null };
}
const ok = (c) => () => new Response(JSON.stringify(c), { headers: { 'content-type': 'application/json' } }), TW = 'wss://130-94-37-34.sslip.io';
const bad = { 額度用完: () => new Response('error code: 1027', { status: 429 }), 後台壞掉: () => new Response('x', { status: 503 }), 回成網頁: () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }), 回空的: ok(null), 斷線: () => { throw new TypeError('Failed to fetch'); } };

const api = await onRequestGet({ env: {} }).json(), first = await open({}, ok(api));
assert.deepEqual(first.m.RT_HOME, api, '寫好的台北要跟後台預設一模一樣（改一邊就要改兩邊）');
for (const host of ['playone.fyi', 'private-test.volleycourt-static.pages.dev']) for (const [n, f] of Object.entries(bad)) {
  const p = await open({}, f, { host }); assert.equal(await p.url(), TW, `${host} 第一次來就遇到「${n}」：用寫好的台北`); assert.equal((await p.m.rtSettings()).prefer, 'cf', '比賽頁才會先走台北');
  const ls = { [KEY]: JSON.stringify({ at: now - 20 * H, c: NEW }) }, q = await open(ls, f, { host }); assert.equal(await q.url(), 'wss://new.example', `${n}：用這台記住的`); assert.equal(JSON.parse(ls[KEY]).at, now - 20 * H, '沒問到不能當成剛問過');
}
{ const p = await open({ [KEY]: JSON.stringify({ at: now - 8 * 24 * H, c: NEW }) }, bad.斷線); assert.equal(await p.url(), TW, '記了超過 7 天的不用'); }
for (const x of ['壞掉', '{}', '{"at":1}', JSON.stringify({ at: now + H, c: NEW }), JSON.stringify({ at: now, c: { servers: [{ id: 'a', url: 'javascript:1' }] } }), JSON.stringify({ at: now, c: { ...NEW, servers: [] } })]) { const p = await open({ [KEY]: x }, ok(api)); assert.equal(await p.url(), TW, '壞掉的紀錄不用、重新問：' + x); assert.equal(p.asks(), 1); }
console.log('PASS 問不到（額度用完、壞掉、斷線）：照樣拿得到台北');

{ const ls = {}, a = await open(ls, ok(NEW)); await a.url(); await a.url(); await a.m.rtSettings(); assert.equal(a.asks(), 1, '一頁只問一次');
  now += 5.9 * H; const b = await open(ls, ok(api)); assert.equal(await b.url(), 'wss://new.example'); assert.equal(b.asks(), 0, '6 小時內不問');
  now += 0.2 * H; const c = await open(ls, ok(api)); assert.equal(await c.url(), TW); assert.equal(c.asks(), 1, '過 6 小時再問，拿到新的'); }
{ const ls = {}, a = await open(ls, ok(api)); await a.url(); now += 60e3; const b = await open(ls, ok(NEW)); await b.url();
  for (let i = 0; i < 20; i++) await b.url(true); assert.equal(b.asks(), 0, '台北重開：剛問過 1 分鐘，連不上也不狂問');
  now += 6 * 60e3; assert.equal(await b.url(true), 'wss://new.example', '伺服器搬家：連不上就提早問到新的'); for (let i = 0; i < 20; i++) await b.url(true); assert.equal(b.asks(), 1); }
{ const ls = { [KEY]: JSON.stringify({ at: now - 5 * H, c: NEW }) }, p = await open(ls, ok(api)); assert.equal(await p.url(), 'wss://new.example'); assert.equal(p.asks(), 0);
  assert.equal(await p.url(true), TW, '剛開頁、記住的已經失效：馬上問到新的，不用等 5 分鐘'); for (let i = 0; i < 20; i++) await p.url(true); assert.equal(p.asks(), 1); }
{ const ls = { [KEY]: JSON.stringify({ at: now - 5 * H, c: NEW }) }, p = await open(ls, bad.額度用完); for (let i = 0; i < 20; i++) assert.equal(await p.url(true), 'wss://new.example'); assert.equal(p.asks(), 1, '後台滿了也不狂問'); }
{ // 比賽頁的 rtConfig／rtTransport 真的跑：舊網址連不上 → 問新的再試台北 → 最後才 Ably
  const t = read('src/gym/game/07-net.js'), cut = (h) => { const i = t.indexOf(h), j = t.indexOf('\n}', i); assert.ok(i >= 0 && j > i, h); return t.slice(i, j + 2); };
  const race = async (old, reply, alive) => { const p = await open(old ? { [KEY]: JSON.stringify({ at: now - 5 * H, c: old }) } : {}, reply), log = [], conn = async (_r, _c, u) => { log.push(u); if (u !== alive) throw Error('連不上'); return { kind: 'cf' }; };
    const f = new Function('rtSettings', 'pickServer', 'cfTransport', 'ablyTransport', 'NET', 'location', 'console', 'let RT_CFG;' + cut('async function rtConfig()') + cut('async function rtTransport(') + ';return rtTransport;')(p.m.rtSettings, p.m.pickServer, conn, async () => { log.push('ably'); throw Error('停用'); }, {}, { search: '', hostname: 'playone.fyi' }, { info() {} });
    let tx = null; try { tx = await f('r', 'c'); } catch { /* 真的連不上 */ } return { log, tx, asks: p.asks() }; };
  let r = await race(NEW, ok(api), TW); assert.deepEqual(r.log, ['wss://new.example', TW]); assert.ok(r.tx, '換主機：同一次進場就連到新的'); assert.equal(r.asks, 1);
  r = await race(null, bad.額度用完, TW); assert.deepEqual(r.log, [TW]); assert.ok(r.tx, '後台滿了照樣進得了房間');
  r = await race(api, ok(api), '都不通'); assert.deepEqual(r.log, [TW, 'ably'], '網址沒換：不重複試同一台'); assert.equal(r.tx, null);
}
{ const p = await open({}, ok(api), { broken: true }); assert.equal(await p.url(), TW, '不能存檔的瀏覽器照樣連'); }
{ const p = await open({}, ok({ cf: null, prefer: 'ably', servers: [] })); assert.equal(await p.url(), null, '後台自己說沒有伺服器：照後台的'); }
console.log('PASS 平常 6 小時問一次；連不上才提早問，5 分鐘最多一次');

for (const host of ['localhost', '127.0.0.1', 'playone.fyi.evil.com']) { const ls = {}, p = await open(ls, bad.後台壞掉, { host }); assert.equal(await p.url(), null, host + ' 不能連到台北'); assert.deepEqual(await p.m.rtSettings(), { cf: null }); assert.equal(p.asks(), 2, '沒讀到：下次再問'); const q = await open(ls, ok(api), { host }); await q.url(); assert.deepEqual(ls, {}, '本機不記'); }
Date.now = real;
const net = read('src/gym/game/07-net.js'), lob = read('js/lobby-client.js');
assert.match(net, /RT_CFG = \{ \.\.\.await rtSettings\(\) \};/); assert.doesNotMatch(net, /fetch\('api\/rt-config'/, '比賽頁不能自己問'); 
{ // 大廳連線真的跑一次：後台全壞也連得上台北、自己不去問後台；連三次都失敗才說要重新問
  const vm = await import('node:vm'), flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  const S = await open({}, bad.額度用完), socks = [], asked = [], T = []; let own = 0;
  class WS { constructor(u) { this.url = String(u); this.readyState = 0; socks.push(this); } send() {} close() {} } WS.OPEN = 1;
  const c = vm.createContext({ console, URL, URLSearchParams, WebSocket: WS, document: { visibilityState: 'visible', addEventListener() {}, getElementById: () => null }, addEventListener() {}, location: { hostname: 'playone.fyi', search: '' }, crypto: { randomUUID: () => 'u1' },
    sessionStorage: { getItem: () => null, setItem() {} }, AbortSignal: { timeout: () => null }, queueMicrotask, Math, JSON, Map, Date, fetch: async () => { own++; throw Error('後台滿了'); },
    __imp: async (p) => p.includes('servers') ? { ...S.m, serverList: (a) => (asked.push(a), S.m.serverList(a)) } : { getAccountService: async () => ({ accessToken: async () => 'tok' }) },
    setTimeout: (f, d) => { T.push([f, d]); return T.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {} });
  c.window = c; vm.runInContext(lob.replace(/import\(/g, '__imp('), c); c.VBLobby.connect({ hello: () => ({}), onstate() {} });
  for (let i = 0; i < 5; i++) { await flush(); assert.equal(socks.length, i + 1, '第 ' + (i + 1) + ' 次有連'); assert.ok(socks[i].url.startsWith(TW + '/'), socks[i].url); const s = socks[i], n = T.length; s.readyState = 3; s.onclose({ code: 1006 }); T.slice(n).find((x) => x[1] >= 1000 && x[1] <= 30300)[0](); }
  await flush(); assert.deepEqual(asked.slice(0, 5), [false, false, false, true, true]); assert.equal(own, 0, '大廳自己不能再去問後台');
}
console.log('PASS 本機照舊，不會誤連到台北');
