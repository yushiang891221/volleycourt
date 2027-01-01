// 12-16 積分賽配到了卻卡在配對畫面：server/rt/server.mjs 的 rankedNudge 每 3 秒補送進場通知（抽出來配假的房間、大廳連線跑）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'server/rt/server.mjs'), 'utf8');
const a = src.indexOf('const NUDGE_WAIT'), b = src.indexOf('setInterval(() => { try { rankedNudge');
assert(a > 0 && b > a, '找得到補送程式');
assert(src.includes('if (rk && !watch) { (rk.came || (rk.came = new Set())).add(id); if (rk.cup) (rk.cameP ||= new Map()).set(player, id); rk.fresh?.add?.(id); }'), '進房間時記下進過場（盃賽觀眾不算；盃賽另外照帳號記，被替補換下場也還在）');
function setup() {
  const sent = [], rankedRooms = new Map(), hosts = new Map();
  const sock = (player, name = '球友') => ({ meta: { player, name }, sent: [] });
  const socks = [];
  const L = { sockets: () => socks, send: (ws, m) => { ws.sent.push(m); sent.push([ws.meta.player, m.k]); } };
  const f = new Function('rankedRooms', 'hosts', 'L', src.slice(a, b) + '; return rankedNudge;')(rankedRooms, hosts, L);
  const rk = { at: 0, plan: { count: 2, host: 'qa', picks: ['qa', null, 'qb', null], names: {}, ids: new Map() }, byId: new Map([['qa', 'Pa'], ['qb', 'Pb']]) };
  rankedRooms.set('R', rk);
  return { f, sent, rk, hosts, socks, sock };
}
{ // 1. 配到後 6 秒內不送（正常換頁中）；之後還在大廳、沒進過房間 → 補送 mm-found（還沒開打）
  const { f, sent, rk, socks, sock } = setup(); const A = sock('Pa'), B = sock('Pb'); socks.push(A, B);
  f(3000); assert.equal(sent.length, 0, '6 秒內不送');
  f(7000); assert.deepEqual(sent, [['Pa', 'mm-found'], ['Pb', 'mm-found']], '兩個都補送');
  assert.equal(A.sent[0].me, 'qa'); assert.equal(A.sent[0].host, true, '排頭的是房主'); assert.equal(B.sent[0].host, false);
  assert.equal(A.sent[0].mode, '2v2'); assert.equal('ids' in A.sent[0].plan, false, '不把別人的帳號對照送出去');
  rk.came = new Set(['qa']); sent.length = 0; f(10000);
  assert.deepEqual(sent, [['Pb', 'mm-found']], '進過場的不送');
}
{ // 2. 已經開打 → 送 rk-active（大廳會帶回比賽）；打完、棄權、超過 15 分鐘都不送
  const { f, sent, rk, hosts, socks, sock } = setup(); socks.push(sock('Pa'));
  const h = { running: true, g: { VM: { on: true, phase: 'rally' } } }; hosts.set('R', h);
  f(7000); assert.deepEqual(sent, [['Pa', 'rk-active']], '開打了送 rk-active');
  sent.length = 0; h.g.VM.phase = 'over'; f(8000); assert.equal(sent.length, 0, '打完不送');
  h.g.VM.phase = 'rally'; h.forfeitBy = { id: 'qb' }; f(9000); assert.equal(sent.length, 0, '有人棄權不送');
  h.forfeitBy = null; rk.result = {}; f(10000); assert.equal(sent.length, 0, '有結果不送');
  rk.result = null; f(16 * 60e3); assert.equal(sent.length, 0, '超過 15 分鐘不送');
}
{ // 3. 人不在大廳（沒有大廳連線、或還沒設暱稱）不送
  const { f, sent, socks, sock } = setup(); socks.push(sock('Px'), sock('Pa', ''));
  f(7000); assert.equal(sent.length, 0);
}
console.log('PASS 積分賽補送進場通知：6 秒後才送、沒開打送 mm-found、開打送 rk-active、進過場／打完／棄權／超時／不在大廳都不送');
