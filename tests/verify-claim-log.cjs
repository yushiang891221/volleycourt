// 12-26 伺服器紀錄看得出原因：碰球被拒要寫「誰先碰到」「這分怎麼結束的」，換邊要記一行（12-25 盃賽查不到）。真的伺服器比賽（host.mjs），只看紀錄、不改判定
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(__dirname, '../server/match/host.mjs')).href);
  const log = [], h = new MatchHost(() => {}, (...a) => log.push(a.join(' ')));
  h.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: 6, seats: [['p1', 'p2', null, null, null, null], Array(6).fill(null)], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7, count: 6, lv: 3, to: 15 } }); clearInterval(h.timer);
  const g = h.g, w = g.VM.wire, claims = () => log.filter(l => l.startsWith('claim {')).map(l => JSON.parse(l.slice(6)));
  const [bx, bz] = g.vmW(g.vmSide(0) * 5, 0), P = [bx, 1, bz];
  for (const id of ['p1', 'p2']) h.receive('st', { x: bx + (id === 'p1' ? 0.9 : -0.9), z: bz, y: 0, yaw: 0, p: 0 }, id);
  const claim = (from, id, base, kind = 'bump') => h.receive('match-claim', { session: w.session, round: w.order.round, base, id, at: performance.now(), kind, quality: 1, ball: { p: P, v: [0, 5, 0], q: [0, 0, 0, 1], s: [0, 0, 0] } }, from);
  g.VM.srvTeam = 0; g.VM.rot[0].splice(g.VM.rot[0].indexOf('p1'), 1); g.VM.rot[0].unshift('p1'); claim('p1', 1, 0, 'serve'); assert.equal(g.VM.phase, 'rally', '真人發球'); assert.equal(w.order.seq, 1);
  Object.assign(g.VM.touch, { team: 1, n: 3, last: 'ai1', serve: false }); w.history.push({ at: performance.now(), seq: 1, p: P, floor: false });   // 對面打過來，球在兩個人中間
  claim('p1', 2, 1); assert.equal(w.order.seq, 2, '第一個人的碰球要收'); assert.equal(claims().length, 0);
  claim('p2', 1, 1); let c = claims(); assert.equal(c.length, 1, '同時碰的第二個人被拒：記一筆'); assert.deepEqual(c[0].first, ['p1', 'bump'], '寫得出誰先碰到'); assert(!('end' in c[0]), '這分還在打');
  g.VM.phase = 'dead'; h.pointLog.push({ why: '連擊（小華 連續碰兩次）' }); claim('p2', 2, 2); c = claims(); assert.equal(c[1].end, '連擊', '寫得出這分怎麼結束的'); assert(!('first' in c[1]));
  const n = log.length; h.tickOnce(); assert(!log.slice(n).some(l => l.startsWith('swap sides')), '沒換邊不寫');
  const sg = g.VM.sg; g.VM.next = { at: g.VM.t, fn: () => { g.VM.sg = -g.VM.sg; } }; h.last = performance.now() - 16; h.tickOnce();
  const s = log.filter(l => l.startsWith('swap sides')); assert.equal(s.length, 1, '換邊記一行'); assert.equal(JSON.parse(s[0].slice(11)).sg, -sg);
  assert(!log.some(l => /小明|小華/.test(l)), '紀錄不寫名字'); h.stop(); console.log('PASS 碰球被拒寫得出原因、換邊有紀錄'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
