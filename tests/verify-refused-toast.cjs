'use strict';
// 12-26 使用者「拿掉」：隊友同時碰到球、先算他的 → 自己不跳「裁判沒算到」；其他被退的（這分已經結束、對面先碰到）照樣跳
//   跑真的 vmWireReceive、netOnMessage；通知先到、畫面後到（真的連線多半是這個順序）和反過來都試
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict'), sync = require('../js/match-sync.js');
const net = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = net.indexOf(a), j = net.indexOf(b, i); assert(i >= 0 && j > i, a); return net.slice(i, j); };
const code = cut('function vmWireInit(', 'function netOnMessage(') + cut('function netOnMessage(', "  if (t === 'hl-skip')") + '}\n';
function page() {
  const said = [], timers = [], sent = [];
  const V3 = class { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } };
  const c = vm.createContext({ VBMatchSync: sync, VB: { ts: 0.7 }, BALL_R: 0.105, BALL_OPEN: {}, Math, Date, performance: { now: () => 1000 }, THREE: { Vector3: V3 }, clamp: (n, a, b) => Math.max(a, Math.min(b, n)), setTimeout: f => timers.push(f), toast: s => said.push(s), NETSTAT: undefined, walk: {}, balls: [], netLat: () => 0, vmNums2: x => x, vbMarkSet() {}, netStatus() {}, vmSay() {}, vmDropHeld() {}, vmClearBalls() {}, sfx() {},
    NET: { me: 'a', on: true, tx: { publish: (t, d) => sent.push([t, d]) } }, VM: { on: true, host: false, hostId: 'srv', ai: new Map(), sc: [0, 0], team: [['a', 'b', 'aiA'], ['c', 'aiC']], phase: 'rally' } });
  c.vmMe = () => 'a'; c.vmTeamOf = id => c.VM.team.findIndex(t => t.includes(id));
  vm.runInContext(code, c); c.vmWireInit(false, { session: 's' });
  let n = 0; const B = { m: { position: { set() {}, copy() {}, toArray: () => [0, 1, 0] }, quaternion: { toArray: () => [0, 0, 0, 1] } }, v: { set() {}, toArray: () => [0, 5, 0] } };
  c.tossHandoff = () => null; c.vmNoBallWatch = () => {}; c.vmWireGetBall = () => B; c.vmWireApply = () => {}; c.vmWireAt = () => ({ add() { return this; }, sub() { return this; }, length: () => 0 });   // 球的位置跟這支檢查無關
  return { said, sent, B, run: () => timers.splice(0).forEach(f => f()),
    frame(seq, event, phase = 'rally', round = 1) { c.netOnMessage('match-frame', { session: 's', frame: ++n, round, seq, at: 1000 + n, time: n / 60, ball: { p: [0, 3, 0], v: [0, 1, 0], q: [0, 0, 0, 1] }, event: event && { p: [0, 1, 0], quality: 1, ...event }, sc: [0, 0], phase, server: 'c' }, 'srv'); },
    hit(kind = 'bump') { c.vmWireHit(B, kind, 1); const m = sent.at(-1); assert(m && m[0] === 'match-claim', '碰球要送出去'); return m[1].id; },
    refuse(id) { c.netOnMessage('match-ack', { session: 's', to: 'a', id, accepted: false }, 'srv'); }, wire: () => c.VM.wire };
}
const S = {
  '真人隊友先碰到：通知先到、畫面後到，不跳'(p) { const id = p.hit(); p.refuse(id); assert.equal(p.wire().pending, null, '被退就不用再等'); p.frame(2, { seq: 2, actor: 'b', kind: 'bump' }); p.run(); assert.deepEqual(p.said, []); },
  '真人隊友先碰到：畫面先到，不跳'(p) { const id = p.hit(); p.frame(2, { seq: 2, actor: 'b', kind: 'bump' }); p.refuse(id); p.run(); assert.deepEqual(p.said, []); },
  '電腦隊友先碰到（順序號碼不會變），不跳'(p) { const id = p.hit(); p.frame(1, { seq: 1, n: 1, actor: 'aiA', kind: 'bump' }); p.refuse(id); p.run(); assert.deepEqual(p.said, []); },
  '對面先碰到：照樣跳'(p) { const id = p.hit('block'); p.refuse(id); p.frame(2, { seq: 2, actor: 'c', kind: 'spike' }); p.run(); assert.equal(p.said.length, 1); assert.match(p.said[0], /攔網裁判沒算到/); },
  '沒有別人碰到（這分已經結束）：照樣跳一次'(p) { const id = p.hit(); p.refuse(id); p.refuse(id); p.frame(1, { seq: 1, actor: 'c', kind: 'serve' }, 'dead'); p.run(); assert.equal(p.said.length, 1); assert.match(p.said[0], /接球裁判沒算到/); },
  '隊友是更早以前碰的：照樣跳'(p) { p.frame(2, { seq: 2, actor: 'b', kind: 'bump' }); const id = p.hit('set'); p.refuse(id); p.run(); assert.equal(p.said.length, 1); },
  // 27-01-02 我舉過快攻給電腦（b.setTo），同一波別人再舉給我：那個記號還在，扣球圈和「跳！」就不出現
  '別人碰過球：我上次舉給誰不算了；我自己那一下的回覆不清'(p) { p.B.setTo = 'aiA'; p.hit('set'); p.frame(2, { seq: 2, actor: 'a', kind: 'set' }); assert.equal(p.B.setTo, 'aiA'); p.frame(3, { seq: 3, actor: 'b', kind: 'set' }); assert.equal(p.B.setTo, null); },
};
let bad = 0; for (const [k, f] of Object.entries(S)) try { const p = page(); p.frame(1, { seq: 1, actor: 'c', kind: 'serve' }); f(p); console.log('通過', k); } catch (e) { bad++; console.log('沒過', k, '\n  ', e.stack.split('\n').slice(0, 4).join('\n   ')); }
if (bad) process.exit(1); console.log('PASS 隊友同時碰到球不跳提示');
