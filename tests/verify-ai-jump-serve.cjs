'use strict';
// 12-29 使用者「跳發的時候怎麼不是衝刺啊」：電腦跳發、跳飄也要助跑。用伺服器核心跑全電腦 6 對 6
//   站到底線後面 → 拋完先看球 → 越跑越快 → 底線後起跳 → 往前飛著打；站著發的照舊；畫面拋球用的數字要跟引擎一樣
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const num = (s, k) => +s.match(new RegExp('\\b' + k + ': ([\\d.]+)'))[1], E = rd('engine/ai.js').match(/const SRV_RUN = \{[^}]+\}/)[0], U = rd('src/gym/game/13-match-6v6.js').match(/const AI_TOSS_RUN = \{[^}]+\}/)[0];
  assert.equal(num(E, 'T'), num(U, 'T')); assert.equal(num(E, 't0'), num(U, 'go')); assert(Math.abs(num(E, 'T') - num(E, 'up') - num(U, 'up')) < 1e-9, '起跳時間對不上');
  const { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href); let clock = 1e5;
  const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(rd('server/match/venue-bs-shenjing.json'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = 811;
  g.vmApplyRoomRules({ lv: 5, to: 25, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
  const V = g.VM, R = { jump: [], jfloat: [], stand: [] }; let c = null;
  for (let i = 0; i < 60 * 60 * 12 && V.phase !== 'over'; i++) {
    clock += 1000 / 60; const srv = V.phase === 'serve' ? V.ai.get(V.rot[V.srvTeam][0]) : null, P = srv && srv.srvPlan; if (V.next) V.next.at = Math.min(V.next.at, V.t + 0.3);
    if (P) { c = c || { type: P.type, x0: Math.abs(srv.x), x1: 0, watch: 0, top: 0, a: srv }; const e = V.t - P.t0, v = Math.hypot(srv.vx, srv.vz); if (e > 0.35 && e < 0.55) c.watch = Math.max(c.watch, v); if (!P.jumped) { c.top = Math.max(c.top, v); c.x1 = Math.abs(srv.x); } }
    else if (c) { c.hit = Math.abs(c.a.x); (R[c.type] || R.stand).push(c); c = null; }
    g.step(1 / 60);
  }
  for (const q of [...R.jump, ...R.jfloat]) {
    assert(q.x0 > 11.3, '跳發要先站到後面：' + q.x0); assert(q.watch < 0.6, '拋完要先看球：' + q.watch); assert(q.top > 4.4, '起跳前要衝起來：' + q.top);
    assert(q.x1 > 9.6, '要在底線後面起跳：' + q.x1); assert(q.hit > 8.5 && q.hit < q.x1 - 0.7, '起跳後要往前飛：' + q.hit);
  }
  for (const q of R.stand) assert(Math.abs(q.x0 - 9.8) < 0.45 && q.top < 1.5, '站著發的不能跑');
  assert(R.jump.length + R.jfloat.length > 8 && R.stand.length > 3, '發球太少，量不出來');
  const m = (k) => ([...R.jump, ...R.jfloat].reduce((s, q) => s + q[k], 0) / (R.jump.length + R.jfloat.length)).toFixed(1);
  console.log(`PASS 電腦跳發 ${R.jump.length}、跳飄 ${R.jfloat.length} 球都有助跑：離網 ${m('x0')} m 開始、最快 ${m('top')} m/s、${m('x1')} m 起跳、${m('hit')} m 打；站著發 ${R.stand.length} 球照舊`);
})().catch((e) => { console.error(e); process.exit(1); });
