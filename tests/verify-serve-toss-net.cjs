// 12-14 使用者：「看別人發球的時候球有一點瞬移的感覺 沒有流暢」
//   別人的畫面上：拋球要照拋物線順順地飛、打出去那一刻球從手邊接過去（不能突然出現在前面一兩公尺、也不能消失）
//   node tests/verify-serve-toss-net.cjs
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'server/node_modules/three/build/three.module.js')));
  const inter = rd('src/gym/game/06-interact.js'), six = rd('src/gym/game/13-match-6v6.js'), net = rd('src/gym/game/07-net.js');
  assert(net.includes('st.tp = [') && net.includes('peerTossSync(p2, d, from)') && net.includes('tossHandoff(d.event.actor)'), '拋球同步沒有接上');
  const DECAY = +net.match(/b\.srvEase \? (\.\d+) :/)[1], REL = +inter.match(/JS_REL = ([.\d]+)/)[1];
  let now = 0, lat = 0.05; const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mesh = () => Object.assign(new THREE.Object3D(), { visible: false });
  const ctx = { THREE, Math, Number, Array, clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), netLat: () => lat, performance: { now: () => now }, vmWireNow: () => now, SHARE_CLK: null, JS_REL: REL, EYE: 1.62, TOSS_SPIN: 24, TOSS_V: V(0, 0, 0), BALL_R: 0.105,
    balls: [], NET: { me: 'me', peers: new Map() }, VM: { on: true, host: false, hostId: 'srv', phase: 'serve', ball: null, ai: new Map(), vmW: 0 }, avTossHand: () => {}, newBallMesh: mesh, scene: new THREE.Object3D(), vmSide: () => 1, vmW: (x, z) => [x, z], vmL: (x, z) => [x, z] };
  vm.createContext(ctx);
  vm.runInContext('"use strict";' + cut(inter, 'function tossCarry(', 'function updateJumpServe(') + cut(six, 'const AI_TO = {', '\n') + '\n' + cut(six, 'const AI_TOSS_T = [', 'function vmRenderAi(') + '\nObject.assign(globalThis, { sync: peerTossSync, draw: peerTossDraw, hand: tossHandoff, carry: tossCarry, aiE: vmTossE, aiBall: vmTossBall, AI_REL: AI_TOSS_REL });', ctx);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, dt = 1 / 60;

  // ---- 真人高拋跳發 ----
  function human(N) {
    lat = N.lat / 2; const p0 = V(9.5, 1.45, 0), p1 = V(9.2, 2.12, 0), v0 = V(-1.4, 7.6, 0), ball = V(0, 0, 0), HIT = REL + 1.35, hitV = V(-24, 2, 0);
    const toss = (t) => { if (t < REL) return ctx.carry(ball, p0, p1, v0, t / REL, REL).clone(); const h = t - REL; return p1.clone().addScaledVector(v0, h).add(V(0, -4.9 * h * h, 0)); };
    const hp = toss(HIT), fly = (t) => hp.clone().addScaledVector(hitV, (t - HIT) * 0.7), pk = [], jit = () => (rnd() < N.bad ? 0.05 + rnd() * 0.1 : rnd() * 0.012);
    for (let t = 0, last = -1; t < HIT; t += dt) if (t - last >= 0.066) { last = t; const b = toss(t), q = { tm: t, x: 9.5, z: 0, ts: 1, b: b.toArray().map((v) => +v.toFixed(2)) }; if (t < REL + 0.1) q.tp = [p1.x, p1.y, p1.z, v0.x, v0.y, v0.z, t, 1].map((v) => +v.toFixed(2)); pk.push({ at: t + lat + jit(), q }); }
    pk.push({ at: HIT + lat + jit(), q: { tm: HIT, x: 9.5, z: 0 } }); for (let i = 1; i < pk.length; i++) pk[i].at = Math.max(pk[i].at, pk[i - 1].at);
    const live = HIT + lat * 2 + jit(), av = {}, p2 = { id: 'o', x: 9.5, z: 0, y: 0, av, ball: mesh() }; p2.ball.position.copy(p0); p2.ball.visible = true;
    ctx.NET.peers = new Map([['o', p2]]); ctx.VM.ball = null; ctx.balls.length = 0; ctx.VM.phase = 'serve';
    let i = 0, err = null, prev = null, R = { toss: 0, gap: 0, off: 0, jump: 0, raw: 0 }, on = false;
    for (let t = 0; t < HIT + 0.6; t += dt) {
      now = 1000 + t * 1000;
      while (i < pk.length && pk[i].at <= t) { const q = pk[i++].q; p2.netStamp = q.tm * 1000; p2.netOffset = Math.min(p2.netOffset ?? Infinity, now - p2.netStamp);   /* 跟 netPeerSnapshot 一樣對時 */ ctx.sync(p2, { ...q, b: q.b }, 'o'); }
      let P = null;
      if (!on && t >= live) { on = true; const s = ctx.hand('o'); assert(s, '真的球出現時，找不到拋起來的球'); R.low = hp.y - s.y; assert(s.y - 1 > 1.45, `打到時球掉到肩膀下面（${s.y.toFixed(2)} 公尺，本人打在 ${hp.y.toFixed(2)}）`);   /* 12-29 使用者「看起來像是用腳在發球」（跳起來約 1 公尺） */ err = s.clone().sub(fly(t)); R.raw = err.length(); assert(R.raw < 6, '差太多，會直接跳過去'); ctx.VM.ball = { m: mesh() }; ctx.balls.push(ctx.VM.ball); ctx.VM.phase = 'rally'; P = s.clone(); }
      else if (on) { err.multiplyScalar(Math.exp(-dt / DECAY)); P = fly(t).add(err); ctx.draw(p2, av, dt); assert(!p2.ball.visible, '同時有兩顆球'); }
      else { ctx.draw(p2, av, dt); if (p2.ball.visible) P = p2.ball.position.clone(); if (P && t > 0.25 && t - lat < HIT) R.off = Math.max(R.off, P.distanceTo(toss(t - lat))); }   /* 12-29：拋球照消息到的時間畫，跟真的打出去同一個延遲 */
      if (!P) R.gap++; else if (prev) { const s = P.distanceTo(prev); if (on) R.jump = Math.max(R.jump, s); else R.toss = Math.max(R.toss, s); }
      prev = P || prev;
    }
    return R;
  }
  // ---- 電腦發球（srv：伺服器有沒有送拋了幾秒） ----
  // run（12-29）：助跑的跳發，從 11.9 m 跑過來，拋球到打 1.7 秒；畫面上的人照平常慢 0.1 秒
  const runX = (t) => { const q = Math.max(0, Math.min(0.66, t - 0.59)); return 11.9 - 4.8 / 0.66 * q * q / 2 - 2.2 * Math.max(0, Math.min(0.45, t - 1.25)); };
  function ai(N, jump, fresh, run) {
    lat = N.lat / 2; const T = run ? 1.7 : jump ? 1.05 : 0.95, av = { g: mesh() }, a = { id: 'ai1', team: 0, av }; av.g.position.set(run ? 11.9 : 9.5, 0, 0);
    const start = rnd() * 0.2, jit = () => (rnd() < N.bad ? 0.05 + rnd() * 0.1 : rnd() * 0.012); ctx.VM.phase = 'serve';
    const pk = []; for (let t = start - 0.4; t < start + T; t += 0.2) pk.push({ at: t + lat + jit(), s: t - 0 }); const base = 0;
    const live = base + T + lat + jit(); let tossT0 = null, lastAt = null, i = 0, prev = null, R = { toss: 0, gap: 0, jump: 0, end: 0 };
    a.poseT = 0; let seen = false;
    for (let t = -0.3; t < live; t += dt) {
      now = 5000 + t * 1000;
      while (i < pk.length && pk[i].at <= t) { const k = pk[i++]; if (k.s >= 0) { if (fresh) { const t0 = now - lat * 1000 - k.s * 1000; a.tossT0 = seen ? Math.min(a.tossT0, t0) : t0; } else if (!seen) a.tossT0 = now - lat * 1000 - 100; if (!seen) { seen = true; a.poseT = 0; } } }
      if (!seen) continue; a.poseT += dt; if (run) av.g.position.x = runX(t - lat - 0.1);
      ctx.aiBall(a, av, jump, ctx.aiE(a, dt), dt, jump); const b = a._toss;
      if (!b || !b.visible) { if (prev) R.gap++; continue; }
      if (prev) R.toss = Math.max(R.toss, b.position.distanceTo(prev)); prev = b.position.clone();
    }
    R.end = prev.distanceTo(V((run ? runX(T) : 9.5) + (jump ? -0.6 : -0.3), jump ? 3.25 : 2.4, 0)); return R;
  }
  const NETS = { '網路好': { lat: 0.06, bad: 0 }, '無線網路忽快忽慢': { lat: 0.14, bad: 0.12 } };
  const most = (n, f) => { const W = {}; for (let k = 0; k < n; k++) for (const [q, v] of Object.entries(f())) W[q] = Math.max(W[q] ?? 0, v); return W; }, cm = (v) => (v * 100).toFixed(0);
  for (const [name, N] of Object.entries(NETS)) {
    const h = most(80, () => human(N));
    console.log(`${name}／真人：拋球一格最多 ${cm(h.toss)} cm、離真正位置最多 ${cm(h.off)} cm、看不到球 ${h.gap} 格；打出去一格最多 ${cm(h.jump)} cm（以前是一格跳 ${cm(h.raw)} cm）`);
    assert(h.gap === 0, '球消失'); assert(h.toss < 0.2, '拋球有一格跳太多'); assert(h.off < 0.45, '拋球跟真的差太多'); assert(h.jump < 0.28 + h.raw * 0.13 + 0.02, '打出去那一格瞬移');
    for (const [jump, fresh, run] of [[false, true], [false, false], [true, true], [true, false], [true, true, true]]) {
      const r = most(80, () => ai(N, jump, fresh, run));
      console.log(`${name}／電腦${run ? '助跑跳發' : jump ? '跳發' : '站發'}${fresh ? '' : '（舊伺服器）'}：拋球一格最多 ${cm(r.toss)} cm、看不到球 ${r.gap} 格、發出去時離擊球點最多 ${cm(r.end)} cm`);
      assert(r.gap === 0, '電腦拋的球消失'); assert(r.toss < 0.25, '電腦拋球有一格跳太多'); if (fresh) assert(r.end < 0.8, '電腦的球離擊球點太遠');
    }
  }
  console.log('PASS 看別人發球：拋球順、打出去不瞬移');
})().catch((e) => { console.error(e); process.exit(1); });
