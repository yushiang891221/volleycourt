'use strict';
// 電腦球員不做怪事（2027-01-02 使用者「AI球員亂移動 亂做一些不正常的事」）。6 對 6 跑幾場，數看得出來的怪事，換算成每 100 分幾次：
//   互撞＝電腦隊友撞在一起被彈開（改前 365～440，一分 4～5 次）；來回＝一秒換方向 3 次以上（改前 270～300）
//   死球衝＝球落地 0.6 秒後還用 3.2 公尺/秒以上跑（改前 55～68）；原地跑＝腳在跑、人被網子擋著沒動（有真人要打的時候最多，改前 22～54）
// 完整的分類、重播例子用 交接/工具/電腦怪事.mjs。TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = process.env.TREE || path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum', L6 = [-3, -3, 0, 3, 3, 0];
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  const R = { 分: 0, 互撞: 0, 來回: 0, 死球衝: 0, 原地跑: 0 };
  function play(seed, lv, k) {
    let clock = 1e5, x = 0, z = 0, dead = 0, ph = ''; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(6).fill(null), Array(6).fill(null)], S = new Map(), last = new Map();
    const add = (t, id) => { const q = t + id; if (V.t - (last.get(q) ?? -9) < 1.5) return; last.set(q, V.t); R[t]++; };
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; if (k >= 0) { seats[0][k] = H; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); }
    g.vmApplyRoomRules({ lv, to: 15, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats);
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const b = V.ball, sd = g.vmSide(0);
      if (k >= 0) {   // 假真人：站自己的位置，輪到他打就走到球下面等（不碰球）。電腦隊友要讓開，不能卡在他和網子中間
        const at = V.rot[0].indexOf(H), P = V.poss[0]; let tx = sd * (at >= 1 && at <= 3 ? 3 : 6.6), tz = sd * L6[at];
        if (V.phase === 'serve') { x = tx; z = tz; if (V.srvTeam === 0) V.srvDl = clock - 5000; }
        else if (b && V.phase === 'rally' && P && P.stage === 2 && P.attacker === H) { const p = b.m.position, t = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 19.6 * (p.y - 2.7)))) / 9.8; [tx, tz] = g.vmL(p.x + b.v.x * t, p.z + b.v.z * t); tx += sd * 0.3; }
        const e = Math.hypot(tx - x, tz - z), m = Math.min(e, 4.4 * DT); if (e > 0.1) { x += (tx - x) / e * m; z += (tz - z) / e * m; } const me = g.NET.peers.get(H);[me.x, me.z] = g.vmW(x, z);
      }
      g.step(DT); if (V.phase !== ph) { if (ph === 'rally') dead = V.t; ph = V.phase; }
      for (const a of V.ai.values()) {
        let s = S.get(a); if (!s) S.set(a, s = { x: a.x, z: a.z, d: null, rev: [], run: 0, stuck: 0 }); const mx = a.x - s.x, mz = a.z - s.z, mv = Math.hypot(mx, mz), sp = mv / DT; s.x = a.x; s.z = a.z;
        if (sp > 0.8 && !(a.down > 0) && a.y <= 0) { const u = [mx / mv, mz / mv]; if (!s.d) s.d = u; else if (u[0] * s.d[0] + u[1] * s.d[1] < -0.5) { s.rev.push(V.t); s.d = u; } else { s.d = [s.d[0] * 0.8 + u[0] * 0.2, s.d[1] * 0.8 + u[1] * 0.2]; const q = Math.hypot(...s.d) || 1; s.d = [s.d[0] / q, s.d[1] / q]; } }
        s.rev = s.rev.filter((t) => V.t - t < 1); if (s.rev.length >= 3) { add('來回', a.id); s.rev = []; }
        if (V.phase === 'dead' && V.t - dead > 0.6 && sp > 3.2 && !a.hi5To && !(a.kt > 0)) { if ((s.run += DT) > 0.25) add('死球衝', a.id); } else s.run = 0;
        if (V.phase === 'rally' && Math.hypot(a.tx - a.x, a.tz - a.z) > 0.8 && sp < 0.4 && Math.hypot(a.vx, a.vz) > 1 && !(a.kt > 0 || a.down > 0 || a.y > 0 || a.ext || a.blk)) { if ((s.stuck += DT) > 0.3) add('原地跑', a.id); } else s.stuck = 0;
      }
      if (V._bump && V.phase === 'rally') for (const [q, t] of V._bump) if (Math.abs(t - V.t) < DT / 2) { const [p, o] = q.split('>'); if (p < o && V.ai.has(p) && V.ai.has(o) && V.ai.get(p).team === V.ai.get(o).team) add('互撞', p); }
    }
    R.分 += V.sc[0] + V.sc[1];
  }
  for (const [s, lv, k] of [[101, 3, -1], [1078, 5, -1], [2055, 1, 1], [3032, 3, 3], [4009, 5, 4]]) play(s, lv, k);
  const r = (t) => Math.round(R[t] / R.分 * 1000) / 10; console.log(`6 對 6 共 ${R.分} 分，每 100 分：電腦互撞 ${r('互撞')}、一秒來回 3 次 ${r('來回')}、球死了還衝 ${r('死球衝')}、對著網子原地跑 ${r('原地跑')}`);
  if (process.env.SHOW) return;
  assert(R.分 > 80, '打的分數太少'); assert(r('互撞') < 60, `電腦隊友又常常撞在一起：每 100 分 ${r('互撞')} 次`); assert(r('來回') < 70, `電腦又一直來回抖：${r('來回')}`);
  assert(r('死球衝') < 10, `球死了還在衝：${r('死球衝')}`); assert(r('原地跑') < 8, `電腦對著網子原地跑：${r('原地跑')}`); console.log('PASS 電腦不亂撞、不亂抖、球死了用走的、不對著網子跑');
})().catch((e) => { console.error(e); process.exit(1); });
