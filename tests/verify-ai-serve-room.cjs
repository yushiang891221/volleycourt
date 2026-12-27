'use strict';
// 對方發球、真人站好要接（沒按住接球），2 對 2 電腦隊友不能搶，也不能從他身邊穿過去（12-27 玩家回報「人已經站在落點上，但ai隊友還是會跑來接球」）
//   run＝真人 0.3 秒後跑到離落點 1 m 的地方站著（球在前臂上本來就差 0.8 m）：電腦很少把球接走。以前停在 1 m 外就被要回去，搶 23%
//   stand＝球一發出來真人就在落點上：電腦去網前不貼近他 1.3 m。以前 19%（只算電腦離落點 2.2 m 以上；球發到它腳邊時本來就在旁邊）
//   站位照遊戲（vm2HomeGo）：上次發球的站右後、另一位左後，不能跟電腦站同一邊
// TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.resolve(__dirname, '..')), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum';
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  function play(mode, gi, R) {
    let clock = 1e5, ph = '', x = 0, z = 0, cur = null, seen = -1; const k = gi % 2, g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [[null, null], [null, null]]; seats[0][k] = H;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 1000 + gi * 7919; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); const me = g.NET.peers.get(H), c = g.state.items.find((i) => i.type === 'vb');
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); g.vmStart(c, -1, null, [], seats); const mid = V.team[0].find((o) => o !== H);
    const fin = (ai) => { if (cur && cur.d !== undefined && (mode === 'stand' ? cur.d < .3 && cur.u > 2.2 : cur.at > .3 && cur.d > .75 && cur.d < 1.25)) { R.all++; if (ai && !cur.dead) R.ai++; if (cur.near < 1.3) R.near++; } cur = null; };
    for (let i = 0; i < 60 * 600 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0);
      if (V.phase === 'serve') { fin(); if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; x = sd * 6.2; z = sd * (V.team[0][V.srvIdx[0] % 2] === H ? -2.1 : 2.1); }
      if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      const b = V.ball, T = V.touch;
      if (b && V.phase === 'rally' && T.serve && T.team === 1) {
        const p = b.m.position, G = 9.8 - (b.acc ? b.acc.y : 0), t = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 2 * G * (p.y - .9)))) / G, [px, pz] = g.vmL(p.x + b.v.x * t, p.z + b.v.z * t), a = V.ai.get(mid);
        if (seen !== V.srvSeq) {
          seen = V.srvSeq;
          if (px * sd > 1.5 && px * sd < 9 && Math.abs(pz) < 4.5) {   // 站在落點的另一邊（不跟電腦同一側）
            const u = Math.hypot(px - a.x, pz - a.z) || 1; cur = { u, el: 0, near: 99, vx: (px - a.x) / u, vz: (pz - a.z) / u };
            if (mode === 'stand') { x = px; z = pz; V.poss[0] = null; V._ht = null; V._hb = null; }
          }
        }
        if (cur) {
          if (mode === 'run') { cur.el += DT; const gx = px + cur.vx, gz = pz + cur.vz, e = Math.hypot(gx - x, gz - z), m = Math.min(e, 3.4 * DT); if (cur.el > .3) { if (e > .25 && !(cur.at && e < .6)) { x += (gx - x) / e * m; z += (gz - z) / e * m; } else if (!cur.at) cur.at = t; } }
          if (t <= .12) cur.fz = 1; if (p.y < .55 || (b.v.y > 0 && cur.fz)) cur.dead = 1;   // 球過了接球高度、彈起來以後的不算
          if (!cur.fz) { cur.d = Math.hypot(px - x, pz - z); cur.near = Math.min(cur.near, Math.hypot(a.x - x, a.z - z)); }
        }
      } else if (cur) fin(T.team === 0 && T.last === mid);
      [me.x, me.z] = g.vmW(x, z); g.step(DT);
    }
  }
  const S = {}; for (const [mode, n] of [['run', 60], ['stand', 50]]) { S[mode] = { all: 0, ai: 0, near: 0 }; for (let i = 0; i < n; i++) play(mode, i, S[mode]); }
  console.log(`真人站在離落點 1 m：電腦接走 ${S.run.ai}/${S.run.all}；真人站在落點上：電腦接走 ${S.stand.ai}/${S.stand.all}、貼近 1.3 m 內 ${S.stand.near}/${S.stand.all}`);
  if (process.env.SHOW) return; assert(S.run.all >= 40 && S.stand.all >= 50, '球太少');
  assert(S.run.ai / S.run.all <= 0.1, '真人站好要接，電腦還是搶'); assert(S.stand.ai / S.stand.all <= 0.03, '真人站在落點上，電腦還是搶'); assert(S.stand.near / S.stand.all <= 0.08, '電腦去網前還是從真人身邊穿過去');
  console.log('PASS 真人站好要接，電腦不搶、會繞開');
})().catch((e) => { console.error(e); process.exit(1); });
