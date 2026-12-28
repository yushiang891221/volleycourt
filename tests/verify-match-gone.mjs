// 12-25 使用者「剛好在打完比賽的那一刻回到比賽…甚麼都沒出現」「我現在卡在90%很久了」
// 真的 07-z-match-gone.js＋真的比賽伺服器核心（server/match/host.mjs 打完後回什麼）：打完才回來要說打完了、帶回大廳；還在打、剛配到的不能被帶走
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const net = rd('src/gym/game/07-net.js'), code = rd('src/gym/game/07-z-match-gone.js');
function page({ was = true, loading = true, me = 'qa', ok = true } = {}) {
  const P = { sent: [], toasts: [], go: null, t: 1e6, timers: [], els: { 'entry-fail': { hidden: true, textContent: '' }, 'game-loading': { hidden: !loading } } };
  const loc = {}; Object.defineProperty(loc, 'href', { set: v => { P.go = v; } });
  const c = P.c = vm.createContext({ window: { VBLobby: { home: () => 'index.html#lobby' } }, location: loc, VBExit: (u) => { loc.href = u; }, $: id => P.els[id], VM: { on: false }, NET: { me, rankedTimer: 7, tx: { publish: (t, d) => P.sent.push([t, d]), alive: async () => ok } }, toast: m => P.toasts.push(m), netStatus() {}, clearInterval: () => { P.stopped = true; }, setTimeout: (f, ms) => P.timers.push([f, ms]), localStorage: { setItem() {} }, sessionStorage: { removeItem() {} }, Date: { now: () => P.t }, Promise, Math, Array, Number });
  vm.runInContext(code + ';globalThis.M = MGONE; globalThis.api = { mgoneStart, mgoneMsg, mgoneStep };', c); c.api.mgoneStart(was, { count: 2, picks: ['qa', null, 'qb', null] });
  P.run = async sec => { for (let i = 0; i < sec * 4; i++) { P.t += 250; c.api.mgoneStep(); await null; await null; await null; } }; P.home = () => { for (const [f, ms] of P.timers) { assert.equal(ms, 3000); f(); } return P.go; }; P.msg = () => P.els['entry-fail'].hidden ? '' : P.els['entry-fail'].textContent; return P;
}
const result = { e: 'result', id: 'r1', session: 's1', sc: [13, 15], sets: [0, 0], team: [['qa', 'ai1'], ['qb', 'ai2']] };
{ const p = page(); assert.equal(p.c.api.mgoneMsg('vm', result, 'srv'), true); assert.equal(p.msg(), '這場已經打完了（13:15），帶你回大廳'); assert.ok(p.stopped); assert.match(p.home(), /index\.html/); await p.run(20); assert.equal(p.timers.length, 1, '只帶一次'); console.log('通過 剛好打完那一刻回來：馬上說打完、寫比分、回大廳'); }
{ const p = page({ me: 'qb' }); p.c.api.mgoneMsg('vm', result, 'srv'); assert.match(p.msg(), /15:13/); const q = page(); q.c.api.mgoneMsg('vm', { ...result, sets: [1, 2] }, 'srv'); assert.match(q.msg(), /（1:2）/); console.log('通過 比分自己隊在前面；三戰兩勝寫局數'); }
{ const p = page({ loading: false }); p.c.api.mgoneMsg('vm', result, 'srv'); assert.equal(p.toasts.length, 1); assert.equal(p.msg(), ''); console.log('通過 已經進到空球場的也會說、會回大廳'); }
{ const p = page(); await p.run(7.5); assert.equal(p.go, null); assert.equal(p.timers.length, 0); assert.equal(p.sent.length, 1, '中間再問一次'); await p.run(1); assert.equal(p.msg(), '這場已經打完了，帶你回大廳'); assert.match(p.home(), /index\.html/); console.log('通過 打完很久、房間已經收掉：8 秒內回大廳，不再等 75 秒'); }
{ const p = page({ ok: false }); await p.run(40); assert.equal(p.timers.length, 0); console.log('通過 網路不通不能說成打完了'); }
for (const [n, t, d] of [['開賽資料', 'vm', { e: 'start' }], ['電腦代打中', 'vm', { e: 'sub' }], ['比賽畫面', 'match-frame', {}]]) { const p = page(); assert.equal(p.c.api.mgoneMsg(t, d, 'srv'), false, '要照常往下傳'); await p.run(60); assert.equal(p.timers.length, 0); p.c.VM.on = true; assert.equal(p.c.api.mgoneMsg('vm', result, 'srv'), false, '正常打完照舊出結算'); console.log('通過 還在打：' + n); }
{ const p = page({ was: false }); await p.run(600); assert.equal(p.timers.length, 0); assert.equal(p.c.api.mgoneMsg('vm', result, 'srv'), false); const q = page(); assert.equal(q.c.api.mgoneMsg('vm', result, 'qb'), false, '別的玩家送的不算'); console.log('通過 剛配到、等人進場的不會被帶走'); }
{ // 接的地方
  assert.match(net, /mgoneStart\(q\.has\('back'\) \|\| played, plan\)/); assert.match(net, /ROOM_UI\?\.render\(\); mgoneStep\(\); if \(MGONE\.done\) return;/); assert.match(net, /: mgoneMsg\(t, d, f\) \|\| netOnMessage\(t, d, f\)/, '要在比賽處理之前'); assert.ok(!/mgone/.test(rd('server/match/game-core.mjs')), '伺服器用不到，不要包進去');
  assert.match(net, /netPeer\(m\.id, m, true\)/); assert.match(net, /if \(NET\.on && !quiet\) toast\(`\$\{p2\.n\} 進來了`\)/);
}
{ // 伺服器：打完之後有人要比賽資料，真的只回結算（沒有開賽資料）
  const { MatchHost } = await import('../server/match/host.mjs'), out = [], h = Object.create(MatchHost.prototype); Object.assign(h, { result, subbed: new Map([['qa', 1]]), publish: (t, d) => out.push([t, d.e]), g: { VM: { on: true, startData: { e: 'start' } }, NET: {} } }); h.receiveMsg('room-match-sync', { fresh: 1 }, 'qa'); h.subbed = new Map(); h.receiveMsg('room-match-sync', { fresh: 1 }, 'qa'); assert.deepEqual(out, [['vm', 'result'], ['vm', 'result']]); console.log('通過 伺服器打完只回結算');
}
console.log('PASS match-gone'); process.exit();
