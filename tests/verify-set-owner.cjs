'use strict';
// 誰來打第三球（使用者 12-23）
//   「6 vs 6 舉 4 號位的時候攔中會一直跑過去搶但是他打不到」「大砲就不會動」「舉對還會跑到 4 號位搶大砲的球」→ 真人舉到哪一區，就由那一區的前排打
//   「5vs5 的時候明明前排有人卻一直舉後排」→ 前排有人可以打時大多舉前排（4 對 4 一樣）；3 對 3 照舊只給後排；真人在後排時也不會一直舉給他
//   用伺服器的比賽核心真的跑電腦對打；6 對 6 的舉球員那一下改用真人身分舉
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), THREE = await import(pathToFileURL(path.join(root, 'server/node_modules/three/build/three.module.js')).href);
  const venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  function game(n, seed, seats, tactics) {
    let clock = 100000; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.vmApplyRoomRules({ lv: 3, to: 25, bestOf: 1, tactics }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats || [Array(n).fill(null), Array(n).fill(null)]);
    return { g, V: g.VM, tick: () => { clock += 1000 / 60; g.step(1 / 60); } };
  }
  function six(L4, seed) {
    const { g, V, tick } = game(6, seed), S = V.team[0].find((id) => V.role[id] === 'S'), who = {}; let sets = 0, k = 0;
    for (let i = 0; i < 60 * 400 && V.phase !== 'over'; i++) {
      const st = V.poss[0], b = V.ball, a = V.ai.get(S);
      if (V.phase === 'rally' && b && st && st.stage === 1 && st.setter === S && V.touch.last !== S && V.touch.team === 0 && b.m.position.y < 2.45 && b.m.position.y > 1.7 && b.v.y < 0) {
        const B = g.vmL(b.m.position.x, b.m.position.z);
        if (Math.hypot(B[0] - a.x, B[1] - a.z) < 1.4) {
          const sd = g.vmSide(0), T = 1.45, [wx, wz] = g.vmW(sd * 1.3, sd * (L4 + (k++ % 5 - 2) * 0.15)), p = b.m.position.clone(), [x, z] = g.vmW(a.x, a.z); p.y = 2.35;
          V.ai.delete(S); g.NET.peers.set(S, { x, z, ball: null }); b.mine = false;
          g.vbLaunch(b, p, new THREE.Vector3((wx - p.x) / T, (2.95 - p.y) / T + 4.9 * T, (wz - p.z) / T), 'set', 0.85, false, S); if (V.touch.last !== S) g.vmOnTouch(b, S, 'set');
          V.ai.set(S, a); g.NET.peers.delete(S); const at = V.poss[0]?.attacker, front = V.rot[0].indexOf(at) >= 1 && V.rot[0].indexOf(at) <= 3, r = (front ? '' : '後排') + V.role[at]; sets++; who[r] = (who[r] || 0) + 1;
        }
      }
      tick();
    }
    return { sets, who };
  }
  for (const [L, role, name] of [[3.0, 'OH', '4 號位貼邊'], [2.1, 'OH', '4 號位沒貼邊'], [0.2, 'MB', '3 號位']]) {
    const r = [101, 8020].map((s) => six(L, s)), sets = r.reduce((a, q) => a + q.sets, 0), hit = r.reduce((a, q) => a + (q.who[role] || 0), 0);
    assert(sets >= 12, `${name}：${sets} 球太少`); assert(hit / sets >= 0.9, `${name}：應該 ${role} 打，${JSON.stringify(r)}`); console.log(`PASS 真人舉${name} → ${role} 打 ${hit}/${sets}`);
  }
  function small(n, seats) {   // 前排有人可以打時，舉給前排、舉給那位真人的比例
    let f = 0, all = 0, m = 0, mAll = 0; const Z = globalThis.CourtFormations.get(n);
    for (const seed of [101, 8020, 15939, 23858]) {
      const { g, V, tick } = game(n, seed, seats); if (seats) g.NET.peers.set('m', { x: 0, z: 0, ball: null }); const seen = new WeakSet();
      for (let i = 0; i < 60 * 300 && V.phase !== 'over'; i++) {
        if (seats) { const P = g.NET.peers.get('m'), z = Z[V.rot[0].indexOf('m')], sd = g.vmSide(0); [P.x, P.z] = g.vmW(sd * z.d, sd * z.L); }
        tick(); const t = V.touch.team, P = V.poss[t]; if (V.phase !== 'rally' || V.touch.n !== 2 || !P || P.stage !== 2 || !P.attacker || seen.has(P)) continue; seen.add(P);
        const ids = V.rot[t], who = ids.indexOf(P.attacker); if (!ids.some((id, k) => Z[k].front && id !== V.touch.last)) continue;
        all++; if (Z[who].front) f++; const mk = ids.indexOf('m'); if (mk >= 0 && !Z[mk].front && V.touch.last !== 'm') { mAll++; if (who === mk) m++; }
      }
    }
    return { front: f / all, all, back: m / mAll, mAll };
  }
  for (const n of [4, 5]) { const r = small(n); assert(r.all >= 40 && r.front >= 0.62 && r.front <= 0.9, `${n} 對 ${n} ${JSON.stringify(r)}`); console.log(`PASS ${n} 對 ${n} 前排有人時舉前排 ${(r.front * 100).toFixed(0)}%（${r.all} 球）`); }
  { const r = small(5, [['m', null, null, null, null], Array(5).fill(null)]); assert(r.mAll >= 15 && r.back < 0.65, JSON.stringify(r)); console.log(`PASS 5 對 5 真人在後排：舉給他 ${(r.back * 100).toFixed(0)}%（${r.mAll} 球），不會一直舉後排`); }
})().catch((e) => { console.error(e); process.exit(1); });
