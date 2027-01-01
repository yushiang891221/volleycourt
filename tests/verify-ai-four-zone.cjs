'use strict';
// 4 對 4 防守站位（2027-01-01 使用者「4打4的電腦都不會守自己的位置 然後前排攔網應該是誰打都要雙摳 讓1號位守攔網的右邊 5守攔網的左邊」）
//   改之前：兩個前排都併到只有 1%；對面從右邊打，強的電腦 1 號位跑到場中間
// TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.resolve(__dirname, '..')), D = path.join(root, 'server/match/'), H = 'hum';
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), pc = (a, b) => Math.round(100 * a / Math.max(1, b));
  function play(lv, seed, k) {   // k＝真人站第幾格（在 0 隊，站著不動、不碰球）；null＝全部電腦
    let clock = 1e5, last = ''; const R = { atk: 0, two: 0, right: 0, left: 0, home: 0, n: 0 }, g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(4).fill(null), Array(4).fill(null)]; if (k != null) seats[0][k] = H;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; if (k != null) g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 });
    g.vmApplyRoomRules({ lv: 2, to: 15, bestOf: 1 }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats); for (const a of V.ai.values()) a.lv = lv;
    for (let i = 0; i < 60 * 240 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; if (k != null) { const sd = g.vmSide(0), h = globalThis.CourtFormations.home(4, V.rot[0].indexOf(H)), me = g.NET.peers.get(H); [me.x, me.z] = g.vmW(sd * h[0], sd * h[1]); if (V.phase === 'serve') { V.whT = clock; if (V.srvTeam === 0) V.srvDl = clock - 5000; } }
      g.step(1 / 60); const T = V.touch, b = V.ball; if (V.phase !== 'rally' || !b) { last = ''; continue; }
      const t = 1 - T.team, sd = g.vmSide(t), at = (n) => { const a = V.ai.get(V.rot[t][n]); return a && { d: a.x * sd, L: a.z / sd }; };
      if (!T.serve && (T.n === 1 || T.n === 2)) for (const n of [0, 1]) { const q = at(n); if (q) { const h = globalThis.CourtFormations.home(4, n); R.n++; if (Math.hypot(q.d - h[0], q.L - h[1]) < 3 && q.L * (n ? 1 : -1) > 0) R.home++; } }
      const key = `${V.srvSeq}|${T.team}|${T.n}|${T.last}|${!!T.blk}`; if (key === last) continue; last = key; if (T.serve || T.blk || b.lk !== 'spike') continue;
      const L = g.vmL(b.m.position.x, b.m.position.z)[1] / sd, f = [2, 3].map(at), r = at(0), l = at(1); if (k != null && t === 0 && V.rot[0].indexOf(H) > 1) { const o = f.find((q) => q); R.atk++; if (o && o.d < 1.5 && Math.abs(o.L - L) < 1.6) R.two++; }   // 前排是真人又沒來攔：電腦自己擋上去
      else { R.atk++; if (f.every((q) => q && q.d < 1.5 && Math.abs(q.L - L) < 1.6) && f[0].L > f[1].L) R.two++; }
      if (!r || r.L < -0.7) R.right++; if (!l || l.L > 0.7) R.left++;   // 1 號位在右半邊、5 號位在左半邊
    }
    return R;
  }
  require(path.join(root, 'js/court-formations.js'));
  for (const [name, lv, k] of [['新手', 1, null], ['高手', 3, null], ['企聯', 5, null], ['真人站後排', 3, 0], ['真人站前排', 3, 2]]) {
    const S = { atk: 0, two: 0, right: 0, left: 0, home: 0, n: 0 }; for (let i = 0; i < (k == null ? 4 : k > 1 ? 16 : 6); i++) { const r = play(lv, 701 + i * 977, k); for (const x in S) S[x] += r[x]; }
    const v = [pc(S.two, S.atk), pc(S.right, S.atk), pc(S.left, S.atk), pc(S.home, S.n)]; console.log(`${name}：${S.atk} 次攻擊，前排都併過去 ${v[0]}%；1 號位守右邊 ${v[1]}%、5 號位守左邊 ${v[2]}%；對面組織時後排在自己那一區 ${v[3]}%`);
    if (process.env.SHOW) continue; assert(S.atk >= (k > 1 ? 25 : 40), '球太少'); assert(v[0] >= 85, `${name}：又變成一個人攔`); assert(v[1] >= 85 && v[2] >= 85, `${name}：後排跑去別人那邊`); assert(v[3] >= 90, `${name}：後排不在自己的位置`);
  }
  if (!process.env.SHOW) console.log('PASS 4 對 4 雙人攔網、1 號 5 號各守一邊');
})().catch((e) => { console.error(e); process.exit(1); });
