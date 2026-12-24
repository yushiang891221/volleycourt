// 12-24 訪客專用配對（server/shared/guest-queue.mjs、js/guest-queue.js）：湊到人就開、15 秒沒人跟電腦打、維修或關掉不配、
//   名字不能自己帶、跟積分賽完全分開、網頁端任何失敗都改跟電腦打（只叫一次）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createGuestQueue, guestGroups, guestTeams, GUEST_WAIT } from '../server/shared/guest-queue.mjs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
class Sock extends EventEmitter { readyState = 1; out = []; send(s) { this.out.push(s === 'pong' ? s : JSON.parse(s)); } close() { if (this.readyState === 3) return; this.readyState = 3; this.emit('close'); } say(o) { this.emit('message', Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)), false); } get last() { return this.out.at(-1); } }
function setup() {
  const S = { t: 1e6, why: null, fail: false, matches: [] };
  S.q = createGuestQueue({ now: () => S.t, every: 0, log() {}, later() {}, locked: () => S.why, openRoom: (m) => {
    if (S.fail) throw new Error('滿了'); S.matches.push(m); const ids = m.teams.flat().map((p) => p.player), room = 'R' + S.matches.length;
    return { code: room, forPlayer: (p) => ({ room, me: 'g' + ids.indexOf(p), key: 'k' + ids.indexOf(p), plan: { names: m.teams.flat().map((x) => x.name) } }) }; } });
  S.add = () => { const w = new Sock(); w.meta = { ip: '1.2.3.4' }; S.q.join(w); return w; };
  S.step = (s) => { for (let i = 0; i < s; i++) { S.t += 1000; S.q.tick(); } };
  return S;
}

// 分組：不會有人落單（除非只有一個）
for (let n = 2; n <= 40; n++) { const g = guestGroups(n); assert.equal(g.reduce((a, b) => a + b, 0), n); assert.ok(g.every((k) => k >= 2 && k <= 4)); }
assert.deepEqual(guestGroups(1), []);
for (const [n, want] of [[2, [1, 1]], [3, [2, 1]], [4, [2, 2]]]) assert.deepEqual(guestTeams(Array(n).fill(0)).map((t) => t.length), want);

{ // 一個人：滿 15 秒前一直倒數，滿了改跟電腦打
  const S = setup(), a = S.add(); assert.equal(a.last.left, GUEST_WAIT); assert.match(a.last.name, /^訪客\d{4}$/);
  S.step(14); assert.equal(a.last.k, 'gq'); assert.equal(a.last.left, 1);
  S.step(1); assert.deepEqual(a.last, { k: 'gq-bots', why: 'none' }); assert.equal(S.q.size(), 0); assert.equal(S.matches.length, 0);
}
{ // 第二個人來就開，各在一邊，空位電腦；進場資料各拿各的
  const S = setup(), a = S.add(); S.step(6); const b = S.add(); S.step(1);
  assert.equal(a.last.k, 'gq-found'); assert.equal(b.last.k, 'gq-found'); assert.equal(a.last.room, b.last.room); assert.notEqual(a.last.me, b.last.me);
  const m = S.matches[0]; assert.deepEqual(m.ai, [1, 1]); assert.deepEqual(m.teams.map((t) => t.map((p) => p.ip)), [['1.2.3.4'], ['1.2.3.4']], '給開房那邊擋同一個位址');
  assert.ok(a.last.key && b.last.key && a.last.key !== b.last.key, '票各拿各的'); assert.ok(!JSON.stringify([a.out, b.out]).includes('1.2.3.4'), '位址不送給網頁');
  assert.ok(a.last.plan.names.every((n) => /^訪客\d{4}$/.test(n))); assert.equal(S.q.size(), 0);
}
{ // 5 個人 → 3＋2；4 個人 → 一場
  const S = setup(); Array.from({ length: 5 }, S.add); S.step(1); assert.deepEqual(S.matches.map((m) => m.teams.flat().length), [3, 2]);
  const T = setup(); Array.from({ length: 4 }, T.add); T.step(1); assert.deepEqual(T.matches.map((m) => m.ai), [[0, 0]]);
}
{ // 取消、斷線：不會被配進場；自己帶名字沒有用；亂送的不會當掉
  const S = setup(), a = S.add(), b = S.add(), c = S.add(); a.say({ k: 'gq-cancel' }); b.close(); assert.equal(S.q.size(), 1);
  c.say('ping'); assert.equal(c.last, 'pong'); c.say('亂'); c.say('null'); c.say({ k: 'gq', name: '假的' }); c.say('x'.repeat(5000)); S.step(1);
  assert.equal(S.matches.length, 0); assert.match(c.last.name, /^訪客\d{4}$/);
  const d = new Sock(); S.q.join(d); d.readyState = 2; S.step(1); assert.equal(S.matches.length, 0, '正在斷的不配');
}
{ // 號碼：帶大廳的四位數就用；不是四位數、別人正在用、第二次送的都不算
  const S = setup(), a = S.add(), b = S.add(), c = S.add(); a.say({ k: 'gq-no', no: '4321' }); a.say({ k: 'gq-no', no: '1111' }); b.say({ k: 'gq-no', no: '4321' }); c.say({ k: 'gq-no', no: '罵人的話' });
  S.step(1); const names = S.matches[0].teams.flat().map((p) => p.name); assert.ok(names.includes('訪客4321')); assert.ok(!names.includes('訪客1111')); assert.equal(new Set(names).size, 3); assert.ok(names.every((n) => /^訪客\d{4}$/.test(n)));
}
{ // 維修鎖、關掉訪客配對：剛進來的、已經在排的都改跟電腦打；開房失敗也是
  const S = setup(), a = S.add(); S.why = '維修'; S.step(1); assert.deepEqual(a.last, { k: 'gq-bots', why: 'off' });
  assert.deepEqual(S.add().last, { k: 'gq-bots', why: 'off' }); assert.equal(S.q.size(), 0);
  S.why = null; S.fail = true; const c = S.add(), d = S.add(); S.step(1); for (const w of [c, d]) assert.deepEqual(w.last, { k: 'gq-bots', why: 'full' }); assert.equal(S.q.size(), 0);
}
{ // 跟積分賽分開、不碰資料庫
  const src = read('server/shared/guest-queue.mjs'); assert.deepEqual([...src.matchAll(/^import .*from '([^']+)'/gm)].map((m) => m[1]), ['node:crypto']);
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
box = null; assert.deepEqual(await client((w) => { w.open(); assert.deepEqual(w.p, ['volleycourt', 'guest']); w.msg({ k: 'gq-found', room: 'R', me: 'a', key: 'K' }); }), [['bots', 'fail']]); box = {};
assert.deepEqual(await client((w) => { w.open(); w.msg('壞掉'); w.msg({ k: 'gq-bots', why: 'none' }); w.close(); }), [['bots', 'none']]);
assert.deepEqual(await client((w) => { w.onerror(); w.onclose(); }), [['bots', 'offline']]);          // 連不上、名額滿（被拒絕）
assert.deepEqual(await client((w) => { w.open(); w.close(); }), [['bots', 'offline']]);
assert.deepEqual(await client((w, q) => { w.open(); q.playBots(); q.playBots(); assert.ok(w.sent.includes('{"k":"gq-cancel"}')); w.msg({ k: 'gq-found', room: 'R', me: 'a', key: 'K', plan: { count: 2 } }); }), [['bots', 'skip']]);
assert.deepEqual(await client((w, q) => { w.open(); q.cancel(); w.msg({ k: 'gq-bots' }); }), []);
await client((w) => { w.open(); assert.deepEqual(w.sent, ['{"k":"gq-no","no":"4321"}']); }, { name: '訪客4321' });
await client((w) => { w.open(); assert.deepEqual(w.sent, []); }, { name: '自己打的名字' });
assert.deepEqual(await client(() => {}, { url: async () => { throw new Error('沒有清單'); } }), [['bots', 'offline']]);
console.log('verify-guest-queue 通過');
process.exit(0);
