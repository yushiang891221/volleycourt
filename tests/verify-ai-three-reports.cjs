'use strict';
// 電腦球員三個玩家回報（使用者 12-23「這三個都先修」）
//   1「舉四號道標誌桿附近 ai直接炸標誌桿」→ 舉到標誌桿旁邊也不能扣到標誌桿
//   2「我們發球時前排攔網球員會一直互相卡到」→ 發球後前排換位不撞在一起（以前每球都撞）、來得及換好
//   3「打到我們對舉球或舉對的手彈到舉球和舉對中間時會你看我我看你沒人要接球」→ 彈到兩人中間要有人接
//   用伺服器的比賽核心真的跑 6 對 6 電腦對打
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60;
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  function run(lv, seed, { L4 = 0, rebound = false, to = 15 }) {
    let clock = 1e5, end = null, forced = null, last = '', ph = '', W = null, F = false; const R = { spikes: 0, ant: 0, serves: 0, bumped: 0, swapped: 0, balls: 0, drop: 0 };
    const g = createGameCore({ env: { performance: { now: () => clock } }, hlOnPoint: (w, why) => { end = String(why); } }), V = g.VM;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.vmApplyRoomRules({ lv, to, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
    const front = (t) => [1, 2, 3].map((k) => V.rot[t][k]), toss = (b, x, y, z, T) => { const p = b.m.position, [wx, wz] = g.vmW(x, z); b.v.set((wx - p.x) / T, (y - p.y) / T + 4.9 * T, (wz - p.z) / T); };
    if (L4) V.steer = (b, id, kind) => { if (kind !== 'set' || V.touch.n !== 1) return; const t = V.team[0].includes(id) ? 0 : 1, sd = g.vmSide(t); toss(b, sd, 2.95, sd * L4, 1.46); forced = { t, id }; };
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .8; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; g.step(DT);
      if (forced) { const P = V.poss[forced.t], oh = front(forced.t).find((q) => q !== forced.id && V.role[q] === 'OH'); if (P && oh) P.attacker = oh; forced = null; }
      const b = V.ball, T = V.touch, key = [V.srvSeq, T.team, T.n, T.last, !!T.blk].join('|'), fresh = key !== last; last = key;
      if (fresh && T.n === 3 && b && b.lk === 'spike') R.spikes++;
      if (end && /標誌桿/.test(end) && !T.serve && T.n >= 3) R.ant++;   // 發球飄出標誌桿外不算
      // 2 發球後 3 秒內、對方扣球前：有沒有人被撞開、換好了沒
      if (V.phase === 'rally' && T.serve && (!W || W.q !== V.srvSeq)) { W = { q: V.srvSeq, t: V.srvTeam, t0: V.t }; R.serves++; }
      if (W && !W.end) {
        const ids = front(W.t), sd = g.vmSide(W.t);
        if (!W.hit && ids.some((q) => V.ai.get(q).kt > 0)) { W.hit = 1; R.bumped++; }
        if (!W.ok && ids.every((q) => { const L = V.ai.get(q).z / sd, r = V.role[q]; return Math.abs(L - (r === 'OH' ? 3 : r === 'MB' ? 0 : -3)) < .7; })) { W.ok = 1; R.swapped++; }
        if (V.t - W.t0 > 3 || V.phase !== 'rally' || (T.team !== W.t && T.n >= 3)) W.end = 1;
      }
      // 3 右邊的舉球員或舉對攔到 → 球改成掉在兩人中間（約 1.1 秒落地）
      if (F && (fresh || end)) { R.balls++; if (end) R.drop++; F = false; }
      if (rebound && fresh && !end && b && T.blk && V.phase === 'rally') {
        const sd = g.vmSide(T.team), r = V.role[T.last], S = V.ai.get(V.team[T.team].find((q) => V.role[q] === 'S')), O = V.ai.get(V.team[T.team].find((q) => V.role[q] === 'OPP'));
        if (r !== 'MB' && V.ai.get(T.last).z * sd < -1) { toss(b, sd * Math.max(1.6, Math.abs((S.x + O.x) / 2)), .12, (S.z + O.z) / 2, .8); F = true; }
      }
      end = null;
    }
    return R;
  }
  const sum = (rs) => rs.reduce((a, r) => { for (const k in r) a[k] = (a[k] || 0) + r[k]; return a; }, {});
  { const r = sum([run(3, 77, { L4: 4.7 }), run(5, 4077, { L4: 5.0 })]); assert(r.spikes >= 60, `扣球太少 ${r.spikes}`); assert.equal(r.ant, 0, `打到標誌桿 ${r.ant}/${r.spikes}`); console.log(`PASS 舉到標誌桿旁邊：${r.spikes} 次扣球沒有打到標誌桿`); }
  const all = {};
  for (const lv of [1, 3]) {
    const r = sum([177, 8096, 16015].map((s) => run(lv, s, { L4: 3.4, rebound: true }))); for (const k in r) all[k] = (all[k] || 0) + r[k];
    assert(r.balls >= 40, `彈回球太少 ${r.balls}`); assert(r.drop / r.balls <= 0.18, `強度 ${lv}：彈到舉球和舉對中間沒人接 ${r.drop}/${r.balls}`); console.log(`PASS 強度 ${lv} 攔網彈到舉球和舉對中間：${r.balls} 球掉 ${r.drop} 球`);
  }
  assert(all.serves >= 100 && all.bumped / all.serves < 0.35, `發球後前排互撞 ${all.bumped}/${all.serves}`); assert(all.swapped / all.serves > 0.9, `來不及換好位置 ${all.swapped}/${all.serves}`);
  console.log(`PASS 發球後前排換位：${all.serves} 次發球撞到 ${all.bumped} 次、換好 ${all.swapped} 次`);
})().catch((e) => { console.error(e); process.exit(1); });
