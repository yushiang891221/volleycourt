'use strict';
// 隊友同時碰球（修正前 6 對 6 每千次 13.2、修正後 1.4；12-24 使用者「先修隊友同時碰球」）：沒輪到碰球的電腦跑位時，不可以剛好貼在要碰球的隊友旁邊，兩個人一起碰到球會噴掉
//   用伺服器的比賽核心跑全電腦 6 對 6、4 對 4，數「隊友同時碰球」每 1000 次碰球幾次
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const D = path.join(path.resolve(__dirname, '..'), 'server/match/'), DT = 1 / 60;
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  function play(n, seed) {
    let clock = 1e5, ph = '', last = ''; const R = { touch: 0, both: 0 };
    const g = createGameCore({ env: { performance: { now: () => clock } }, toast: (m) => { if (/同時碰球/.test(m)) R.both++; } }), V = g.VM;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(n).fill(null), Array(n).fill(null)]);
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; g.step(DT);
      const T = V.touch, key = [V.srvSeq, T.team, T.n, T.last].join('|'); if (V.phase === 'rally' && !T.serve && key !== last) R.touch++; last = key;
    }
    return R;
  }
  // 真人隊友已經站在球下面準備舉：電腦舉球員要退到旁邊，不可以擠過來一起伸手（12-23 修「不要撞真人」後變成這樣，24 場 60 次）
  function under(seed) {
    let clock = 1e5, ph = '', last = ''; const H = 'hum', R = { pass: 0, grab: 0 };
    const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(6).fill(null), Array(6).fill(null)]; seats[0][2] = H;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); const me = g.NET.peers.get(H);
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats);
    for (let i = 0; i < 60 * 600 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0), b = V.ball, T = V.touch; if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      let [x, z] = g.vmW(sd * 3, 0); const mine = b && V.phase === 'rally' && T.team === 0 && T.n === 1 && T.last !== H && !T.blk;
      if (mine) { const p = b.m.position, y = Math.max(p.y + Math.max(0, b.v.y) ** 2 / 19.6, 2.2), t = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 19.6 * (p.y - Math.min(2.2, y))))) / 9.8; if (t > 0) { x = p.x + b.v.x * t; z = p.z + b.v.z * t; } }   // 真人站在球會掉到額頭高度的地方
      me.x = x; me.z = z; g.step(DT); const key = [V.srvSeq, T.team, T.n, T.last].join('|'); if (key === last) continue; last = key;
      if (V.phase === 'rally' && b && T.team === 0 && T.n === 2 && mine) { R.pass++; if (V.ai.has(T.last) && b.m.position.y > 1.4 && Math.hypot(b.m.position.x - x, b.m.position.z - z) < .75) R.grab++; }
    }
    return R;
  }
  { const r = [1, 2, 3].map((i) => under(911 + i * 7919)).reduce((a, q) => ({ pass: a.pass + q.pass, grab: a.grab + q.grab }), { pass: 0, grab: 0 }); console.log(`真人站在球下面：第二下 ${r.pass} 次，電腦擠過來一起伸手 ${r.grab} 次`);
    if (!process.env.SHOW) { assert(r.pass >= 20, `次數太少 ${r.pass}`); assert(r.grab / r.pass <= 0.1, `真人站在球下面，電腦還擠過來 ${r.grab}/${r.pass}`); } }
  for (const [n, max] of [[6, 6], [4, 5]]) {
    const r = Array.from({ length: n === 6 ? 6 : 5 }, (_, i) => play(n, 517 + i * 7919)).reduce((a, q) => ({ touch: a.touch + q.touch, both: a.both + q.both }), { touch: 0, both: 0 }), k = r.both / r.touch * 1000;
    console.log(`${n} 對 ${n}：碰球 ${r.touch} 次，隊友同時碰球 ${r.both} 次（每千次 ${k.toFixed(1)}）`);
    assert(r.touch >= 1200, `${n} 對 ${n} 碰球太少 ${r.touch}`); assert(k <= max, `${n} 對 ${n}：隊友同時碰球太多，每千次 ${k.toFixed(1)} 次（上限 ${max}）`);
  }
  console.log('PASS 隊友不會擠著同時碰球');
})().catch((e) => { console.error(e); process.exit(1); });
