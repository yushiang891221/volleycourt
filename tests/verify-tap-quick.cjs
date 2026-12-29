'use strict';
// 點一下「舉」＝快攻，球到手上時要有人已經跳起來（12-29 使用者「我只點一下而已還是沒有舉出A B 直接是高球」）。用電腦真的接起來的球，不是擺好的球
//   6 對 6：中間手自己先跑、到點就跳，不用等真人選；真人選 C（背後的快攻）就跑到往 2 號位那邊
//   2 對 2、4 對 4：沒有中間手，最近的前排電腦先靠近；真人選了快攻才跳，沒選不能跳（他還要打平快、高球）
//   隊友不能從舉球的人身上穿過去：還沒跳就離球 0.75 m 內＝兩個人一起碰，球會噴掉（vmSimMate）
//   以前：6 對 6 約 70%，2 對 2、4 對 4 是 0%。TREE＝拿別的版本跑，SHOW=1 只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.join(__dirname, '..')), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum', cl = (v, a, b) => Math.max(a, Math.min(b, v));
const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
if (!process.env.SHOW) assert(/p2\.qw = d\.qw === 'A'/.test(net) && /qw: walk\.setAim\?\.qw \|\| walk\.setQ\?\.manual\?\.qw/.test(net) && /st\.qw !== \(L \? L\.qw : undefined\)/.test(net), '選了哪種快攻要馬上送給裁判');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  function play(n, want, sel, seed, mins, R, flat) {   // want＝選哪一種、sel＝球到手前幾秒選；flat＝沒選快攻，舉平快到 4 號位（飛 0.8 秒）
    let clock = 1e5, x = 0, z = 0, ph = '', F = null; const seats = [Array(n).fill(null), Array(n).fill(null)], Z = [[0, -3], [1, -3], [1, 0], [1, 3], [0, 3], [0, 0]];
    const make = () => { const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv: 3, to: 25, bestOf: 1, tactics: 'roles' }); return g; };
    const start = (g) => { const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats); }, g0 = make(); start(g0);
    seats[0][n === 6 ? Math.max(0, g0.VM.team[0].findIndex((id) => g0.VM.role[id] === 'S')) : seed % n] = H;
    const g = make(), V = g.VM; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); start(g); const me = g.NET.peers.get(H), idx = (id) => V.rot[0].indexOf(id), spot = (k) => (n === 6 ? Z[k] : [globalThis.CourtFormations.get(n)[k].front ? 1 : 0, globalThis.CourtFormations.get(n)[k].L]), front = (id) => n === 2 || !!spot(idx(id))[0];
    for (let i = 0; i < 3600 * mins; i++) {
      clock += 1000 / 60; if (V.phase === 'over') { start(g); continue; }
      const sd = g.vmSide(0), b = V.ball, T = V.touch; let tx = sd * 1.3, tz = -sd;
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; const f = n === 2 ? [1, -2] : spot(idx(H)); tx = x = sd * (f[0] ? 3 : 6.6); tz = z = sd * f[1]; }
      if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; me.qw = undefined;
      if (F && (V.phase !== 'rally' || T.team !== 0 || T.n !== 2)) { if (T.team === 0 && T.n >= 3 && (F === '*' ? T.last !== H : T.last === F) && b && b.lk === 'spike') R.spike++; F = null; }
      if (b && V.phase === 'rally' && T.team === 0 && T.n === 1 && T.last !== H) {
        const p = b.m.position, [bx, bz] = g.vmL(p.x, p.z), [ex, ez] = g.vmL(p.x + b.v.x, p.z + b.v.z), q = b.v.y ** 2 + 19.6 * (p.y - 2.1), t = q > 0 ? (b.v.y + Math.sqrt(q)) / 9.8 : 0, P = V.poss[0]; tx = sd * Math.max(.5, (bx + (ex - bx) * t) * sd + .1); tz = bz + (ez - bz) * t;
        if (want && t / g.VB.ts < sel) me.qw = want;
        if (P && P.setter === H && b.v.y < 0 && p.y <= 2.15 && p.y > 1.5 && Math.hypot(bx - x, bz - z) < .8 && Math.abs(bx) < 4.5) {   // 離網 4.5 m 外本來就打不到快攻
          const up = V.team[0].map((id) => V.ai.get(id)).find((a) => a && !a.blk && a.y > .02 && front(a.id) && a.x * sd > 0 && a.x * sd <= 3.1 && (n !== 6 || V.role[a.id] === 'MB')); R.sets++; if (V.team[0].some((id) => { const o = V.ai.get(id); return o && id !== T.last && o.y <= .05 && Math.hypot(o.x - bx, o.z - bz) < .75; })) R.both++;
          if (up) { R.up++; R.side += (up.z - bz) * sd; const Q = .28, [wx, wz] = g.vmW(sd * cl(up.x * sd - .1, .7, 3), up.z); b.setTo = F = up.id; b.v.set((wx - p.x) / Q, (3.05 - p.y) / Q + 4.9 * Q, (wz - p.z) / Q); } else { const Q = flat ? .8 : 1.3, [wx, wz] = g.vmW(sd, sd * 3); b.setTo = null; F = '*'; b.v.set((wx - p.x) / Q, (2.95 - p.y) / Q + 4.9 * Q, (wz - p.z) / Q); }
          b.setFault = null; b.acc = b.float = null; b.lk = 'set'; g.vmOnTouch(b, H, 'set');
        }
      }
      { const e = Math.hypot(tx - x, tz - z), m = Math.min(e, 4.6 * DT); if (e > .02) { x += (tx - x) / e * m; z += (tz - z) / e * m; } } [me.x, me.z] = g.vmW(x, z); g.step(DT);
    }
  }
  for (const [name, n, want, sel, mins, min, up, side] of [['6 對 6 還沒選', 6, '', 0, 5, 40, .88, 1], ['6 對 6 背後快攻', 6, 'C', .8, 4, 30, .85, -1], ['4 對 4 A 快', 4, 'A', .5, 14, 5, .75, 1], ['4 對 4 背後快攻', 4, 'C', .8, 14, 5, .6, 0], ['2 對 2 A 快', 2, 'A', .5, 4, 15, .75, 1], ['2 對 2 沒選快攻', 2, '', 0, 3, 10, 0, 0]]) {
    const R = { sets: 0, up: 0, spike: 0, side: 0, both: 0 }; for (const seed of [311, 977, 1802]) play(n, want, sel, seed, mins, R); console.log(`${name}：舉 ${R.sets} 球，隊友貼到球旁邊 ${R.both}，有人跳起來 ${R.up}，扣到 ${R.spike}，平均在舉球的人旁邊 ${(R.side / (R.up || 1)).toFixed(1)} m`); if (process.env.SHOW) continue;
    assert(R.both <= R.sets * .05, `${name} 隊友擠到球旁邊，會算兩個人一起碰、球噴掉 ${R.both}/${R.sets}`); assert(R.sets >= min, `${name} 球太少 ${R.sets}`); if (!up) { assert.equal(R.up, 0, `${name}：沒選就不能跳`); continue; }
    assert(R.up / R.sets >= up, `${name} 沒有人跳 ${R.up}/${R.sets}`); assert(R.spike / R.up >= .8, `${name} 扣不到 ${R.spike}/${R.up}`); assert(!side || R.side * side > 0 /* 0＝不管哪一邊：隊友等在左邊，選得晚就來不及繞到背後，照樣在前面跳 */, `${name} 跑錯邊`);
  }
  for (const n of [4, 2]) { const R = { sets: 0, up: 0, spike: 0, side: 0, both: 0 }; for (const seed of [311, 977, 1802]) play(n, '', 0, seed, n === 4 ? 14 : 4, R, true); console.log(`${n} 對 ${n} 平快到 4 號位：舉 ${R.sets} 球，扣到 ${R.spike}`); if (!process.env.SHOW) assert(R.sets >= 5 && R.spike / R.sets >= .5, `${n} 對 ${n} 隊友先靠近以後，平快跑不到 ${R.spike}/${R.sets}`); }
  console.log('PASS 點一下就有人跳快攻');
})().catch((e) => { console.error(e); process.exit(1); });
