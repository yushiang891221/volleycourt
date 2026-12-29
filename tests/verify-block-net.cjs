'use strict';
// 12-29 使用者「發現好像蠻容易有籃網打到網子的問題」（球、攔到之後）：攔死的球要落在對面，不貼網、不穿網、不再撞網（斜的扣球攔回去會不會掉出邊線照舊，那會改到攔網得分比例）；其他碰到手的球留在自己這邊也不能擦回網子；畫出來的球不插進網子
//   真的 vbBlockApply＋真的球物理（engine/ball.js）；OLD=舊的 12-match-2v2.js 可以看以前的比例
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), url = require('node:url'), R = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.isAbsolute(f) ? f : path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
const M = rd(process.env.OLD || 'src/gym/game/12-match-2v2.js'), S = rd('src/gym/game/03-venue-net-sway.js'), fn = (s, n) => { const i = s.indexOf(`function ${n}(`); assert(i >= 0, n); return s.slice(i, s.indexOf('\n}\n', i) + 2); }, line = (s, n) => (s.match(new RegExp(`^const ${n} = .*$`, 'm')) || [''])[0];
(async () => {
  const THREE = await import(url.pathToFileURL(path.join(R, 'js/vendor/three-0.160.0/build/three.module.js')).href), B = await import(url.pathToFileURL(path.join(R, 'engine/ball.js')).href);
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, H = 2.43, VIS = 1.4, r0 = 0.105 * VIS, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const VM = { c: null }, toLocalOf = (c, x, z) => { const r = c.rot * Math.PI / 180, dx = x - c.x, dz = z - c.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; };
  const G = new Function('clamp', 'gameRandom', 'VM', 'toLocalOf', `const BALL_R = 0.105, BALL_VIS = ${VIS}, NETS = { n: { h: ${H} } }, state = { net: 'n' }; ${line(M, 'STUFF')}\n${line(M, 'TOUCH_OUT')}\n${fn(M, 'vbBlockApply')} ${process.env.OLD ? 'const netKeepOut = (b, p) => p;' : fn(S, 'netKeepOut')} return { vbBlockApply, netKeepOut };`)(clamp, rnd, VM, toLocalOf);
  const out = {}, N = 600;
  for (const [who, pl] of [['真人攔', 0.12], ['電腦攔', 0.1]]) for (const kind of ['stuff', 'soft', 'out', 'top', 'through']) { const T = out[who + kind] = { n: 0, net: 0, stick: 0, inNet: 0, far: 0, wrong: 0 };
    for (let i = 0; i < N; i++) {
      const rot = [0, 90, 200][i % 3], r = rot * Math.PI / 180, c = VM.c = { rot, x: 2, z: -1 }, sd = i % 2 ? 1 : -1, w = (x, z) => [c.x + x * Math.cos(r) + z * Math.sin(r), c.z - x * Math.sin(r) + z * Math.cos(r)];
      const lx = sd * (pl + rnd() * 0.04), lz = (rnd() - 0.5) * 8.4, y = 2.5 + rnd() * 0.75, spd = 5 + rnd() * 24, ang = (rnd() - 0.5) * 2.3, dn = -0.5 - rnd() * spd * 0.35, [x, z] = w(lx, lz), dir = (a, b) => [a * Math.cos(r) + b * Math.sin(r), -a * Math.sin(r) + b * Math.cos(r)], [vx, vz] = dir(sd * spd * Math.cos(ang), spd * Math.sin(ang));   // 直的、斜的、輕的、重的都有
      const b = { m: { position: new THREE.Vector3(x, y, z) }, v: new THREE.Vector3(vx, dn, vz), lk: 'block' }, p = b.m.position; G.vbBlockApply(b, kind, lx, lz, lz + (rnd() - 0.5) * 0.8, sd * pl, sd, Math.sin(r), Math.cos(r), Math.cos(r), -Math.sin(r), clamp((spd - 8) / 18, 0, 1), false);
      let net = 0, deep = 0, below = null, f = 0; const W = { R: 0.105, H: 99, segs: [], nets: [c], netTop: H, toLocal: toLocalOf, now: () => 0, netRoll: () => 0.7, midpoint: i % 4 > 1 };
      for (; f < 240 && !b.floorHit; f++) { const q = G.netKeepOut(b, p.clone()), [qx] = toLocalOf(c, q.x, q.z), dy = Math.max(0, q.y - H); if (q.y > H - 1 && Math.abs(qx) ** 2 + dy ** 2 < (r0 - 0.004) ** 2) deep++; if (below == null && p.y < y - 0.7) below = Math.abs(toLocalOf(c, p.x, p.z)[0]); for (let k = 0; k < 6 && !b.floorHit; k++) B.ballSubstep(b, p, 0.7 / 360, W, { netTouch: () => net++, antenna: () => net++ }); }
      T.n++; if (net) T.net++; if (deep) T.inNet++; if (kind === 'stuff') { if (below != null && below < 0.4) T.stick++; const [ex, ez] = toLocalOf(c, ...b.floorHit); if (ex * sd > 0) T.wrong++; if (Math.abs(ez) > 4.5 || Math.abs(ex) > 9) T.far++; } else { const [ex] = toLocalOf(c, ...b.floorHit); if (ex * sd < 0) T.wrong++; }
    } }
  const pc = (a, T) => (a / T.n * 100).toFixed(1) + '%'; for (const [k, T] of Object.entries(out)) console.log(`${k.replace('stuff', '：攔死').replace('soft', '：撐起來').replace('out', '：碰手出去').replace('top', '：擦指尖').replace('through', '：打穿')}　碰完又撞網 ${pc(T.net, T)}、畫面上球插進網子 ${pc(T.inNet, T)}、貼網掉 ${pc(T.stick, T)}、掉到界外 ${pc(T.far, T)}、掉錯邊 ${pc(T.wrong, T)}`);
  if (process.env.OLD) return;
  for (const [k, T] of Object.entries(out)) assert.deepEqual([T.net, T.inNet, T.stick, T.wrong], [0, 0, 0, 0], k);
  const m = M.slice(M.indexOf('function vmBlockTest('), M.indexOf('\n}\n', M.indexOf('function vmBlockTest('))); assert(!/netFxHit/.test(m), '電腦攔到球：網子不能自己晃一下（看起來像打到網）');
  assert(/b\.wirePath = \{ ball, t0, k: prediction \?/.test(rd('src/gym/game/07-net.js')), '球路要記是哪一下碰球打出來的（別人攔網不能被當成碰網）');
  console.log('PASS 攔到之後：不撞網、不貼網、不插進網子，攔死的都落在對面');
})().catch((e) => { console.error(e); process.exit(1); });
