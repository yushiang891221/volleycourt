// 12-24 訪客專用配對（server/shared/guest-queue.mjs、js/guest-queue.js）：湊到人就開、15 秒沒人跟電腦打、維修或關掉不配、
//   跟積分賽完全分開、網頁端任何失敗都改跟電腦打（只叫一次）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGuestQueue, guestGroups, guestTeams, GUEST_WAIT } from '../server/shared/guest-queue.mjs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const L = (S) => ({ ws: S.map((x) => x.length) });
function setup() {
  const S = { t: 1e6, fail: '', matches: [], no: 1000 };
  S.q = createGuestQueue({ now: () => S.t, every: 0, log() {}, later: (f) => f(), send: (ws, o) => ws.out.push(o), openRoom: (teams) => {
    if (S.fail === 'null') return null; if (S.fail === 'throw') throw new Error('壞了');
    S.matches.push(teams); const seats = new Map(); teams.forEach((t, a) => t.forEach((ws, b) => seats.set(ws, { me: `g${a}${b}`, key: 'k' + ws.meta.name })));
    if (S.fail === 'seat') seats.delete(teams[1][0]);
    return { room: 'R' + S.matches.length, seats, plan: { count: 2 } }; } });
  S.add = () => { const w = { meta: { name: '訪客' + S.no++ }, readyState: 1, out: [], close() { this.readyState = 3; S.q.leave(this); }, get last() { return this.out.at(-1); } }; S.q.join(w); return w; };
  S.step = (s) => { for (let i = 0; i < s; i++) { S.t += 1000; S.q.tick(); } };
  return S;
}

// 分組：不會有人落單（除非只有一個）
for (let n = 2; n <= 40; n++) { const g = guestGroups(n); assert.equal(g.reduce((a, b) => a + b, 0), n); assert.ok(g.every((k) => k >= 2 && k <= 4)); }
assert.deepEqual(guestGroups(1), []);
for (const [n, want] of [[2, [1, 1]], [3, [2, 1]], [4, [2, 2]]]) assert.deepEqual(L(guestTeams(Array(n).fill(0))).ws, want);

{ // 一個人：滿 15 秒前一直倒數，滿了改跟電腦打、連線也收掉
  const S = setup(), a = S.add(); assert.deepEqual(a.last, { k: 'gq', state: 'wait', name: '訪客1000', left: GUEST_WAIT, n: 1 });
  S.step(14); assert.equal(a.last.left, 1);
  S.step(1); assert.deepEqual(a.last, { k: 'gq-bots', why: 'none' }); assert.equal(S.q.size(), 0); assert.equal(S.matches.length, 0); assert.equal(a.readyState, 3);
}
{ // 第二個人來就開，各在一邊；票各拿各的
  const S = setup(), a = S.add(); S.step(6); const b = S.add(); S.step(1);
  assert.deepEqual(a.last, { k: 'gq-found', room: 'R1', me: 'g00', key: 'k訪客1000', plan: { count: 2 } }); assert.deepEqual([b.last.room, b.last.me, b.last.key], ['R1', 'g10', 'k訪客1001']);
  assert.deepEqual(L(S.matches[0]).ws, [1, 1]); assert.equal(S.q.size(), 0);
}
{ // 5 個人 → 3＋2；4 個人 → 一場
  const S = setup(); Array.from({ length: 5 }, S.add); S.step(1); assert.deepEqual(S.matches.map((m) => m.flat().length), [3, 2]);
  const T = setup(); Array.from({ length: 4 }, T.add); T.step(1); assert.deepEqual(T.matches.map((m) => L(m).ws), [[2, 2]]);
}
{ // 取消、斷線、正在斷的：不會被配進場；重複 join 不會重算時間；亂送的不會當掉
  const S = setup(), a = S.add(), b = S.add(), c = S.add(), d = S.add(); S.q.message(a, { k: 'gq-cancel' }); assert.equal(a.readyState, 3); S.q.leave(b); d.readyState = 2;
  for (const m of [null, undefined, 1, [], {}, { k: 'gq' }]) S.q.message(c, m);
  S.step(1); assert.equal(S.matches.length, 0); assert.equal(S.q.size(), 1);
  S.step(5); S.q.join(c); S.step(9); assert.deepEqual(c.last, { k: 'gq-bots', why: 'none' });
}
{ // 關掉或維修：排隊的人全部改跟電腦打；名額滿、開房壞掉、少一個座位也是
  const S = setup(), a = S.add(); S.q.close('off'); assert.deepEqual(a.last, { k: 'gq-bots', why: 'off' }); assert.equal(S.q.size(), 0);
  for (const f of ['null', 'throw', 'seat']) { S.fail = f; const c = S.add(), d = S.add(); S.step(1); for (const w of [c, d]) assert.deepEqual(w.last, { k: 'gq-bots', why: 'full' }, f); assert.equal(S.q.size(), 0); }
}
{ // 跟積分賽分開、不碰資料庫
  assert.ok(!/^\s*import\b|import\(/m.test(read('server/shared/guest-queue.mjs')), '訪客佇列不用任何別的檔');
  assert.ok(!/guest/i.test(read('server/shared/matchmaker.mjs')), '積分賽配對裡沒有訪客');
}

// ---- 網頁端
globalThis.location ??= { hostname: 'playone.fyi', search: '' };
let box = {}; globalThis.sessionStorage = { setItem: (k, v) => { if (box === null) throw new Error('不能存'); box[k] = v; } };
const C = await import('../js/guest-queue.js');
assert.equal(C.GUEST_WAIT, GUEST_WAIT);
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function client(act, opt = {}) {
  let ws; const got = [];
  class W { constructor(u, p) { ws = this; this.u = u; this.p = p; this.readyState = 0; this.sent = []; } send(s) { this.sent.push(s); } close() { this.readyState = 3; this.onclose?.(); } open() { this.readyState = 1; this.onopen(); } msg(o) { this.onmessage({ data: typeof o === 'string' ? o : JSON.stringify(o) }); } }
  const q = C.startGuestQueue({ url: async () => 'ws://x/guest', Socket: W, onState: (s) => got.push(['state', s.left]), onFound: (u) => got.push(['found', u]), onBots: (w) => got.push(['bots', w]), ...opt });
  await wait(); await act(ws, q); await wait(); return got.filter((g) => g[0] !== 'state');
}
assert.deepEqual(await client((w) => { w.open(); w.msg({ k: 'gq', left: 9, n: 1 }); w.msg({ k: 'gq-found', room: 'R', me: 'a', key: 'K', plan: { count: 2 } }); w.close(); }), [['found', 'gym.html?site=bs-shenjing&trial=1&gr=R']]);
assert.deepEqual(JSON.parse(box['vb.guest']), { room: 'R', me: 'a', key: 'K', plan: { count: 2 } });   // 票存在分頁裡，不在網址
box = null; assert.deepEqual(await client((w) => { w.open(); assert.deepEqual(w.p, ['volleycourt-guest']); w.msg({ k: 'gq-found', room: 'R', me: 'a', key: 'K' }); }), [['bots', 'fail']]); box = {};
assert.deepEqual(await client((w) => { w.open(); w.msg('壞掉'); w.msg({ k: 'gq-bots', why: 'none' }); w.close(); }), [['bots', 'none']]);
assert.deepEqual(await client((w) => { w.onerror(); w.onclose(); }), [['bots', 'offline']]);          // 連不上、名額滿（被拒絕）
assert.deepEqual(await client((w) => { w.open(); w.close(); }), [['bots', 'offline']]);
assert.deepEqual(await client((w, q) => { w.open(); q.playBots(); q.playBots(); assert.ok(w.sent.includes('{"k":"gq-cancel"}')); w.msg({ k: 'gq-found', room: 'R', me: 'a', key: 'K', plan: { count: 2 } }); }), [['bots', 'skip']]);
assert.deepEqual(await client((w, q) => { w.open(); q.cancel(); w.msg({ k: 'gq-bots' }); }), []);
assert.deepEqual(await client(() => {}, { url: async () => { throw new Error('沒有清單'); } }), [['bots', 'offline']]);
console.log('verify-guest-queue 通過');
process.exit(0);
