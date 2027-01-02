'use strict';
// 死球、等發球的時候，電腦不能卡在半路原地跑（2027-01-02 總機審查：6 對 6 兩個前排換位，面對面互相讓，卡 3～13 秒，發球了還沒站好）
//   「卡住」＝離要去的地方超過 0.5 公尺，卻超過 1 秒走不到 0.3 公尺。verify-ai-odd 的「原地跑」只算來回球，這支補死球和等發球
//   2、3、4、6 人、固定位置和輪轉、全電腦和有一個真人都跑。來回球時停著等是正常的，不算。TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字；完整的用 交接/工具/電腦卡住.mjs
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.resolve(__dirname, '..')), D = path.join(root, 'server/match/'), H = 'hum', L = { 6: [-3, -3, 0, 3, 3, 0], 4: [-2, -2, 2, 2], 3: [0, -2.5, 2.5] };
let rs = 7; Math.random = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), bad = []; let sum = 0, pts = 0;
  function play(n, lv, tac, hu, seed) {
    let clock = 1e5, hx = 0, hz = 0, most = 0, cnt = 0; rs = seed; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(n).fill(null), Array(n).fill(null)], S = new Map();
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; if (hu) { seats[0][seed % n] = H; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0, hasBall: true }); }
    g.vmApplyRoomRules({ lv, to: 15, bestOf: 1, tactics: tac }); const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60;
      if (hu) {   // 假真人：走去站自己的位置，不碰球
        const sd = g.vmSide(0), q = n === 2 ? 0 : V.rot[0].indexOf(H), fr = n === 6 ? q >= 1 && q <= 3 : n === 4 ? q === 1 || q === 2 : q > 0, x = sd * (n === 2 ? 5 : fr ? 3 : 6.5), z = sd * (n === 2 ? 2 : L[n][q] ?? 0), e = Math.hypot(x - hx, z - hz), m = Math.min(e, 3.5 / 60);
        if (e > 0.05) { hx += (x - hx) / e * m; hz += (z - hz) / e * m; } const p = g.NET.peers.get(H);[p.x, p.z] = g.vmW(hx, hz); if (V.phase === 'serve' && V.srvTeam === 0) V.srvDl = clock - 5000;
      }
      g.step(1 / 60);
      for (const a of V.ai.values()) {
        const s = S.get(a), ok = (V.phase === 'dead' || V.phase === 'serve') && Math.hypot(a.tx - a.x, a.tz - a.z) > 0.5 && a.y <= 0 && !(a.down > 0) && !a.hi5To && !a.srvPlan && !a.blk && !a.swingT;
        if (!ok || !s || Math.hypot(a.x - s.x, a.z - s.z) > 0.3) S.set(a, { x: a.x, z: a.z, t: V.t, hit: false });
        else { const d = V.t - s.t; most = Math.max(most, d); if (d > 1 && !s.hit) { s.hit = true; cnt++; } }
      }
    }
    const p = V.sc[0] + V.sc[1]; pts += p; sum += cnt; if (most > 2.5) bad.push(`${n} 人強度 ${lv} ${tac}${hu ? ' 有真人' : ''} 種子 ${seed}：卡 ${most.toFixed(1)} 秒`);
    console.log(`${n} 對 ${n} 強度 ${lv} ${tac === 'roles' ? '固定位置' : '輪轉'}${hu ? '、有真人' : ''}：${p} 分，走不過去 ${cnt} 次，最久 ${most.toFixed(1)} 秒`);
  }
  for (const s of [116, 1093, 3047]) play(6, 3, 'roles', false, s);   // 這三場在壞掉的版本各卡 7～8 秒
  play(6, 5, 'roles', false, 5001); play(6, 3, 'rotation', false, 2070); play(6, 3, 'roles', true, 4024); play(6, 3, 'rotation', true, 117);
  for (const n of [4, 3, 2]) { play(n, 3, 'roles', false, 116); play(n, 3, 'rotation', true, 1093); }
  if (process.env.SHOW) return;
  assert(pts > 150, `打的分數太少 ${pts}`); assert.equal(bad.length, 0, '電腦又卡在半路：' + bad.join('；')); assert(sum <= pts * 0.05, `電腦常常走不過去：${pts} 分裡 ${sum} 次`);
  console.log('PASS 死球和等發球時，電腦都走得到位置');
})().catch((e) => { console.error(e); process.exit(1); });
