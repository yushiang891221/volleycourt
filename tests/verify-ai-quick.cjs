'use strict';
// 快攻（12-24 使用者「只要跳一次就好 然後我感覺快攻都會打不太到」）
//   1 電腦中間手同一球只跳一次（以前：時間差假跳、低手墊高球還給已經跳起來的他、快攻球最遠只送到離網 2.2 m → 落地再跳）
//   2 電腦舉的快攻，電腦中間手打得到（以前約一到三成第一跳打不到，要落地再跳）
//   3 真人當中間手、比舉球早 0.1 秒起跳：電腦會舉快攻給他，而且球在手邊至少 0.3 秒（以前要離地 0.3 m 才舉、只留 0.26 秒）
//   4 真人當中間手、從頭到尾不跳：到位的球電腦也會舉 3 號位高球給他（使用者「要」；以前一球都不給）
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const D = path.join(path.resolve(__dirname, '..'), 'server/match/'), DT = 1 / 60, H = 'hum';
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  const at0 = (V, g, id) => { const k = V.rot[0].indexOf(id); return k >= 1 && k <= 3; };
  function play(lv, seed, human, still = false) {
    let clock = 1e5, ph = '', last = '', side = 0, F = null, jk = ''; const R = { good: 0, high: 0, jump: 0, twice: 0, quick: 0, hit: 0, tries: 0, given: 0, sec: 0 }, seats = [Array(6).fill(null), Array(6).fill(null)];
    const make = () => { const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv, to: 25, bestOf: 1, tactics: 'roles' }); return g; }, start = (g) => g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats);
    if (human) { const g0 = make(); start(g0); seats[0][g0.VM.team[0].findIndex((id) => g0.VM.role[id] === 'MB')] = H; }
    const g = make(), V = g.VM, h = { x: 0, z: 0, y: 0, vy: 0 }; if (human) g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); start(g); const me = g.NET.peers.get(H), jumps = new Map();
    const L = (b) => { const p = b.m.position, [x, z] = g.vmL(p.x, p.z), [x1, z1] = g.vmL(p.x + b.v.x, p.z + b.v.z); return { x, z, y: p.y, vx: x1 - x, vz: z1 - z, vy: b.v.y }; };
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0), b = V.ball, T = V.touch;
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      if (human) {   // 跟電腦一樣的起跳點：舉球員旁邊 0.9 m，比他碰球早 0.1 秒起跳
        const at = V.rot[0].indexOf(H), front = at >= 1 && at <= 3; let tx = sd * (front ? 2.5 : 7), tz = 0; const B = b && V.phase === 'rally' && L(b);
        if (B && front && T.team === 0 && T.n === 1 && T.last !== H) { const t = (B.vy + Math.sqrt(Math.max(0, B.vy ** 2 + 19.6 * (B.y - 2.3)))) / 9.8, px = B.x + B.vx * t, pz = B.z + B.vz * t; if (Math.abs(px) < 2.6 && B.y > 2.3) { tx = sd * Math.max(.95, Math.abs(px) - .1); tz = pz + sd * .9; const k = V.srvSeq + '|' + V.sc + '|' + T.last + '|' + side; if (!still && k !== jk && t < .1 && Math.hypot(tx - h.x, tz - h.z) < .6) { jk = k; h.vy = 4; R.tries++; } } }
        if (h.y <= 0 && h.vy <= 0) { const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz), s = Math.min(d, 4.9 * DT); if (d > .02) { h.x += dx / d * s; h.z += dz / d * s; } } else { h.vy -= 8.4 * DT; h.y = Math.max(0, h.y + h.vy * DT); if (!h.y) h.vy = 0; }
        [me.x, me.z] = g.vmW(h.x, h.z); me.y = h.y;
      }
      const y0 = new Map([...V.ai.values()].map((a) => [a.id, a.y])); g.step(DT); const N = V.touch, b1 = V.ball, key = [V.srvSeq, N.team, N.n, N.last].join('|');
      if (key !== last) {
        if (F) { if (N.team === F.t && N.last === F.id) R.hit++; F = null; }
        if (V.phase !== 'rally' || N.team !== V.lt || N.n === 1) { side++; jumps.clear(); } V.lt = N.team;
        if (V.phase === 'rally' && N.n === 2 && b1 && b1.lk === 'set') { const at = V.poss[N.team]?.attacker, a = V.ai.get(at); if (!human && a && V.role[at] === 'MB' && (a.y > .02 || a.vy > 0)) { F = { t: N.team, id: at }; R.quick++; } if (still && V.role[N.last] === 'S' && at0(V, g, H)) { if (V.poss[0] && N.team === 0 && V.poss[0].grade === 'A') { R.good++; const p = at === H && g.vmPredL ? g.vmPredL(L(b1), 2.8) : null; if (at === H && (!p || (p.t > .8 && Math.abs(p.z) < 2))) R.high++; } } if (human && at === H && h.y > 0) { R.given++; F = { t: 0, id: H }; } }
        last = key;
      }
      if (human && F && b1) { const B = L(b1); if (V.touch.n === 2 && Math.hypot(B.x - h.x, B.z - h.z, B.y - h.y - 2.4) < .62) R.sec += DT; }
      if (V.phase !== 'rally') F = null;
      else for (const a of V.ai.values()) if (V.role[a.id] === 'MB' && a.y > 0 && !(y0.get(a.id) > 0) && !a.blk && N.team === a.team && N.n < 3) { const n = (jumps.get(a.id) || 0) + 1; jumps.set(a.id, n); R.jump++; if (n === 2) R.twice++; }
    }
    return R;
  }
  const sum = (rs) => rs.reduce((a, r) => { for (const k in r) a[k] = (a[k] || 0) + r[k]; return a; }, {}), ok = !process.env.SHOW;
  for (const lv of [1, 3]) { const r = sum([5311, 77311].map((s) => play(lv, s, false))); console.log(`強度 ${lv}：中間手起跳 ${r.jump} 次，同一球跳兩次 ${r.twice}；快攻 ${r.quick} 次打到 ${r.hit}`);
    if (ok) { assert(r.jump >= 80 && r.quick >= 60, '次數太少'); assert(r.twice <= r.jump * 0.01, `中間手跳兩次 ${r.twice}/${r.jump}`); assert(r.hit / r.quick >= 0.95, `快攻打不到 ${r.hit}/${r.quick}`); } }
  { const r = sum([311, 100314, 7919].map((s) => play(1, s, true))); console.log(`真人中間手早 0.1 秒起跳 ${r.tries} 次：舉快攻給他 ${r.given} 次，球在手邊平均 ${(r.sec / r.given).toFixed(2)} 秒`);
    if (ok) { assert(r.tries >= 20 && r.given / r.tries >= 0.6, `真人起跳卻沒舉給他 ${r.given}/${r.tries}`); assert(r.sec / r.given >= 0.32, `真人打得到的時間太短 ${(r.sec / r.given).toFixed(2)}`); } }
  { const r = sum([311, 100314, 7919, 1, 2, 3].map((s) => play(1, s, true, true)));   /* 01-02 三場的到位球 13～30 次，會碰運氣不夠數 → 六場 */ console.log(`真人中間手不跳：到位球 ${r.good} 次，舉 3 號位高球給他 ${r.high} 次`);
    if (ok) assert(r.good >= 20 && r.high / r.good >= 0.35, `沒先跳就不舉給他 ${r.high}/${r.good}`); }
  console.log('PASS 快攻只跳一次、打得到');
})().catch((e) => { console.error(e); process.exit(1); });
