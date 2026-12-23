'use strict';
// 電腦隊友跟真人配合（使用者 12-23 看完電腦球員健檢說「全修」）
//   1 球給了真人、真人沒去 → 旁邊的電腦要補（2 對 2、4 對 4、6 對 6 都要）
//   2 真人正在跑去接、而且跑得到 → 電腦不能搶
//   3 電腦隊友不要撞到真人
//   4 前排真人沒在網前 → 電腦要去攔網（4 對 4 以前 8% 的扣球沒人攔）
//   5 舉球傳不好、改舉高球到兩邊時，攻擊手要是那一邊的人（以前球去 4 號位、名字還掛在攔中）
//   用伺服器的比賽核心跑，真人是假的：站著不動，或只跑去球那邊不碰球
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum';
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  function play(n, seed, k, runs) {
    let clock = 1e5, end = null, ph = '', last = '', x = 0, z = 0, steal = null, chase = ''; const R = { sec: 0, lost: 0, none: 0, spikes: 0, open: 0, bump: 0, chase: 0, stolen: 0 }, seen = new Map();
    const g = createGameCore({ env: { performance: { now: () => clock } }, hlOnPoint: (w, why) => { end = { w, why: String(why) }; } }), V = g.VM, seats = [Array(n).fill(null), Array(n).fill(null)]; seats[0][k] = H;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); const me = g.NET.peers.get(H), c = g.state.items.find((i) => i.type === 'vb');
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    const L6 = [-3, -3, 0, 3, 3, 0];
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0), at = n === 2 ? k : V.rot[0].indexOf(H), F = n === 2 || n === 6 ? null : globalThis.CourtFormations.get(n)[at], front = n === 6 ? at >= 1 && at <= 3 : F ? F.front : false;
      const home = n === 2 ? [6, k ? -2 : 2] : [front ? 3 : 6.6, n === 6 ? L6[at] : F.L];
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; x = sd * home[0]; z = sd * home[1]; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      const b = V.ball, P = V.poss[0], duty = P && [P.passer, P.setter, P.attacker][P.stage], T = V.touch, key = [V.srvSeq, T.team, T.n, T.last].join('|');
      if (b && V.phase === 'rally') {   // 跑去接的真人：分到自己就用 3.8 m/s 跑到落點，到了站著
        const [bx, bz] = g.vmL(b.m.position.x, b.m.position.z), y = b.m.position.y, t = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 19.6 * (y - .9)))) / 9.8, [px, pz] = g.vmL(b.m.position.x + b.v.x * t, b.m.position.z + b.v.z * t), d = Math.hypot(px - x, pz - z);
        if (runs && T.team === 1 && duty === H && P.stage === 0 && chase !== key && d > 1.6 && d - 1.2 < 3.8 * (t - .3)) { chase = key; R.chase++; }
        if (runs && chase === key && T.team === 1) { if (d > .3) { x += (px - x) / d * Math.min(d, 3.8 * DT); z += (pz - z) / d * Math.min(d, 3.8 * DT); } if (P && P.stage === 0 && duty !== H && steal !== key) { steal = key; R.stolen++; } }
        if (T.team === 1 && T.n === 3 && !T.serve && b.lk === 'spike' && key !== last && Math.abs(bx) < 3.4) { const hz = V.team[0].some((q) => V.ai.get(q)?.blk); R.spikes++; if (!hz) R.open++; }
        last = key; R.sec += DT;
      }
      [me.x, me.z] = g.vmW(x, z); g.step(DT);
      if (V._bump) for (const [q, tt] of V._bump) if (q.endsWith('>' + H) && seen.get(q) !== tt) { seen.set(q, tt); if (process.env.SHOW && n === 2) { const a = V.ai.get(q.split('>')[0]); a?.team === 0 && (R['撞' + V.phase + T.team + T.n + (T.serve ? '發' : '') + (duty === a.id ? '主' : '')] = (R['撞' + V.phase + T.team + T.n + (T.serve ? '發' : '') + (duty === a.id ? '主' : '')] || 0) + 1); } if (V.ai.get(q.split('>')[0])?.team === 0) R.bump++; }
      if (end && end.w === 1 && /落地/.test(end.why) && b) { const [bx, bz] = g.vmL(b.m.position.x, b.m.position.z); if (bx * sd > 0) { R.lost++; if (duty === H && Math.hypot(bx - x, bz - z) > 1.7 && V.team[0].some((q) => q !== H && q !== T.last)) R.none++;   /* 2 對 2 電腦剛碰過球不能連碰：只有真人能碰，不算 */ } } end = null;
    }
    return R;
  }
  const sum = (rs) => rs.reduce((a, r) => { for (const k in r) a[k] = (a[k] || 0) + r[k]; return a; }, {}), many = (n, ks, runs) => sum(ks.map((k, i) => play(n, 311 + i * 7919, k, runs)));
  const show = (r) => process.env.SHOW && console.log(JSON.stringify(r)); const S = { 2: many(2, [0, 1, 0]), 4: many(4, [0, 1, 2, 3]), 6: many(6, [0, 2, 4, 5]) };
  for (const n of [2, 4, 6]) { const r = S[n]; console.log(`${n} 對 ${n} 真人站著不動：掉 ${r.lost} 球，算給真人又沒人補 ${r.none}；對面扣球 ${r.spikes} 次沒人攔 ${r.open}；被電腦隊友撞 ${(r.bump / r.sec * 60).toFixed(1)} 次／分鐘`); }
  if (process.env.SHOW) { show(S[2]); for (const n of [2, 4, 6]) console.log(n, '真人跑去接', JSON.stringify(many(n, n === 2 ? [0, 1, 0] : [0, 2, 3], true))); return; }
  for (const n of [2, 4, 6]) { const r = S[n];
    assert(r.lost >= 30, `${n} 對 ${n} 掉球太少 ${r.lost}`); assert(r.none / r.lost <= 0.15, `${n} 對 ${n}：球給了真人、真人沒去，沒有人補 ${r.none}/${r.lost}`);
    assert(r.bump / r.sec * 60 < 4, `${n} 對 ${n}：電腦隊友撞真人 ${(r.bump / r.sec * 60).toFixed(1)} 次／分鐘`); }
  { const r = sum([S[4], S[6]]); assert(r.spikes >= 80 && r.open / r.spikes < 0.05, `真人沒在網前時沒人攔 ${r.open}/${r.spikes}`); }
  { const r = sum([many(2, [0, 1, 0], true), many(4, [0, 2, 3], true)]); assert(r.chase >= 12, `真人跑去接太少 ${r.chase}`); assert(r.stolen / r.chase <= 0.2, `真人正在跑去接，電腦搶走 ${r.stolen}/${r.chase}`); console.log(`真人正在跑去接：${r.chase} 球，被電腦搶 ${r.stolen}`); }
  console.log('PASS 電腦隊友跟真人配合');
})().catch((e) => { console.error(e); process.exit(1); });
