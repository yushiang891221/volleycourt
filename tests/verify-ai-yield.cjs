'use strict';
// 真人跑去接，電腦隊友不能搶（12-25 使用者「2 對 2 也蠻會搶的」）。以前只看球剛過來時誰離落點近，真人跑到球旁邊了電腦照接（84 球搶 35 球）
//   go＝真人看到球 0.25 秒後往落點跑（自己跑得到、沒比電腦遠 1.5 m 以上）：電腦幾乎不能接走
//   stop＝跑 0.35 秒就停在 1 m 外：電腦要補上去
//   net＝真人只是要去網前準備舉球：第一球電腦照接（不能以為他要接就讓開）
//   late＝球落在真人附近（3 m 內、電腦沒有近多少）、他慢半拍（0.7 秒）才跑：電腦在他動以前不能衝到球旁邊（12-29 玩家「一直搶位置接球」；以前 4 對 4 將近一半）
// TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = process.env.TREE || path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum';
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  function play(n, seed, k, mode) {
    let clock = 1e5, ph = '', x = 0, z = 0, cur = '', at = 0, r0 = 0, run = 0; const R = { all: 0, ai: 0 };   // run：0 還沒動、1 正在跑、2 這球算完了
    const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(n).fill(null), Array(n).fill(null)]; seats[0][k] = H;
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); const me = g.NET.peers.get(H), c = g.state.items.find((i) => i.type === 'vb');
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    for (let i = 0; i < 60 * 600 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0), F = n === 2 ? null : globalThis.CourtFormations.get(n)[V.rot[0].indexOf(H)], home = n === 2 ? [6, k ? -2 : 2] : [F.front ? 3 : 6.6, F.L];
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; x = sd * home[0]; z = sd * home[1]; run = 0; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      const b = V.ball, T = V.touch;
      if (b && V.phase === 'rally') {
        const p = b.m.position, t = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 19.6 * (p.y - .9)))) / 9.8, [px, pz] = g.vmL(p.x + b.v.x * t, p.z + b.v.z * t), d = Math.hypot(px - x, pz - z), key = [V.srvSeq, T.team, T.n, T.last].join('|'), go = (tx, tz, v) => { const e = Math.hypot(tx - x, tz - z), m = Math.min(e, v * DT); if (e > .1) { x += (tx - x) / e * m; z += (tz - z) / e * m; } };
        if (T.team === 1 && cur !== key) { cur = key; at = V.t; run = 0; }
        if (T.team === 1 && (T.n === 3 || T.serve)) {
          if (mode === 'late') {
            const near = Math.min(...V.team[0].filter((q) => q !== H).map((q) => Math.hypot(V.ai.get(q).x - px, V.ai.get(q).z - pz)));
            if (!run && V.t - at < .05 && px * sd > 1 && px * sd < 8.4 && Math.abs(pz) < 4.4 && near > 1.3 && t > .6 && d > .9 && d < 3 && d < near + .4) { run = 1; R.all++; }
            if (run === 1) { if (V.t - at >= .7) { run = 2; } else if (near < 1.2) { run = 2; R.ai++; } }
            if (V.t - at >= .7 && d > .5) go(px, pz, 2.6);
          } else if (mode === 'net') { if (V.t - at > .25) { if (!run) { run = 1; R.all++; } go(sd * 1.3, 0, 4.2); } }
          else {
            const near = Math.min(...V.team[0].filter((q) => q !== H).map((q) => Math.hypot(V.ai.get(q).x - px, V.ai.get(q).z - pz)));
            if (!run && V.t - at >= .25 && V.t - at < .5 && px * sd > .3 && px * sd < 9 && Math.abs(pz) < 4.6 && d > 1.6 && d - .9 < 3.8 * t && d < near + 1.5) { run = 1; r0 = V.t; R.all++; }
            if (run === 1) { if (mode === 'go' || V.t - r0 <= .35) { if (d > .3) go(px, pz, 3.8); } else if (d < 1) { run = 2; R.all--; } else run = 3; }   // 停下來時已經在球旁邊：本來就是他的，不算
          }
        }
        if ((run === 1 || run === 3) && T.team === 0 && T.n === 1 && !T.blk) { run = 2; if (T.last !== H) R.ai++; }
      }
      [me.x, me.z] = g.vmW(x, z); g.step(DT);
    }
    return R;
  }
  for (const n of [2, 4]) {
    const S = {}; for (const mode of ['go', 'stop', 'net', 'late']) { S[mode] = { all: 0, ai: 0 }; for (let i = 0; i < (mode === 'late' ? (n === 2 ? 20 : 40) /* 5 場只有 20 幾球，碰巧就會不過；60 場量：改前 43%、改後 16% */ : n === 2 ? 6 : mode === 'stop' ? 15 /* 5 場只有 17～20 球；40 場量：改前 67%、改後 61% 上下 */ : 5); i++) { const r = play(n, 311 + i * 7919, i % n, mode); S[mode].all += r.all; S[mode].ai += r.ai; } }
    const f = (m) => `${S[m].ai}/${S[m].all}`, q = (m) => S[m].ai / S[m].all; console.log(`${n} 對 ${n}：真人跑去接，電腦接走 ${f('go')}；真人跑一下停住，電腦補 ${f('stop')}；真人跑去網前，電腦接 ${f('net')}；他慢半拍、電腦先衝到球旁邊 ${f('late')}`);
    if (process.env.SHOW) continue; assert(S.go.all >= 12 && S.stop.all >= 10 && S.net.all >= 40, '球太少');
    assert(q('go') <= 0.1, `${n} 對 ${n}：真人跑去接，電腦還是搶 ${f('go')}`); assert(q('stop') >= (n === 2 ? 0.8 : 0.5), `${n} 對 ${n}：真人停下來，電腦沒補 ${f('stop')}`); assert(q('net') >= 0.6, `${n} 對 ${n}：真人跑去網前，電腦讓開不接 ${f('net')}`);
    assert(S.late.all >= 15, `球太少 ${f('late')}`); assert(q('late') <= 0.2, `${n} 對 ${n}：真人還沒動，電腦就衝到球旁邊 ${f('late')}`);
  }
  if (!process.env.SHOW) console.log('PASS 真人跑去接電腦就讓、停下來電腦會補');
})().catch((e) => { console.error(e); process.exit(1); });
