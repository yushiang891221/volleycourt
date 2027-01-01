// 12-29 使用者「球整個掉下來了才發到，我從第三人稱看別人發，他看起來像是用腳在發球」
//   別人的畫面上：打到那一刻球一定還在手邊（跟發球的人自己看到的高度差不多），跳起來、揮手、球三個對得上
//   用遊戲自己的收（netPeerSnapshot）、播（netPeerPlayback）、畫拋球（peerTossSync／peerTossDraw），中間接模擬的網路
//   node tests/verify-serve-hand-net.cjs；ROOT=舊版資料夾 可以比改之前（只印數字：加 --show）
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n'), show = process.argv.includes('--show');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const inter = rd('src/gym/game/06-interact.js'), six = rd('src/gym/game/13-match-6v6.js'), net = rd('src/gym/game/07-net.js');
  const REL = +inter.match(/JS_REL = ([.\d]+)/)[1], G = +rd('src/gym/game/11-volley-control.js').match(/const JUMP_G = ([.\d]+)/)[1], F = 1 / 60, SH = 1.45;   // SH＝肩膀高
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let now = 0, lat = 0.1;
  const mesh = () => Object.assign(new THREE.Object3D(), { visible: false });
  const C = { THREE, Math, Number, Array, Object, clamp, netLat: () => lat, performance: { now: () => now }, vmWireNow: () => now, SHARE_CLK: null, JS_REL: REL, JUMP_G: G, EYE: 1.62, TOSS_SPIN: 24, TOSS_V: V(0, 0, 0), BALL_R: 0.105, balls: [], NETQ: { slow: 1 }, netFast: () => true, avTossHand() {}, newBallMesh: mesh, scene: new THREE.Object3D(), ballsGroup: new THREE.Object3D(),
    NET: { me: 'me', peers: new Map() }, VM: { on: true, host: false, hostId: 'srv', phase: 'serve', ball: null, ai: new Map(), srvSeq: 5 }, vmSide: () => 1, vmW: (x, z) => [x, z], vmL: (x, z) => [x, z] };
  vm.createContext(C);
  vm.runInContext('"use strict";' + cut(inter, 'function tossCarry(', 'function updateJumpServe(') + cut(six, 'const AI_TOSS_T = [', 'const AI_TOSS_RUN') + cut(net, 'function netPeerSnapshot(', '// Match protocol 2')
    + '\nObject.assign(globalThis, { snap: netPeerSnapshot, play: netPeerPlayback, sync: peerTossSync, draw: peerTossDraw, hand: tossHandoff });', C);

  // 發球的人自己：拋多高、打的時候跳多高（VY＝0 站著打）；球掉到手的高度才打
  const KINDS = { 高拋跳發: { ry: 2.12, h: 3.5, VY: 4.5, vx: -1.5 }, 矮拋跳飄: { ry: 1.92, h: 1.7, VY: 3.6, vx: -1.3 }, 高拋站著打: { ry: 2.12, h: 2.6, VY: 0, vx: -0.5 }, 原地拋站著打: { ry: 1.92, h: 1.0, VY: 0, vx: 0 }, 高拋晚一點才打: { ry: 2.12, h: 3.5, VY: 4.5, vx: -1.5, wait: 0.1 }, 跳發按到最晚: { ry: 2.12, h: 3.5, VY: 4.5, vx: -1.5, late: 1 }, 跳飄按到最晚: { ry: 1.92, h: 1.7, VY: 3.6, vx: -1.3, late: 1 }, 站著按到最晚: { ry: 1.92, h: 1.0, VY: 0, vx: 0, late: 1 }, 高拋站著按到最晚: { ry: 2.12, h: 2.6, VY: 0, vx: -0.5, late: 1 } };
  function serve(K) {
    const vy = Math.sqrt(19.6 * K.h), up = K.VY / G, H = 1.62 + 0.75 + K.VY * K.VY / (2 * G), hit0 = REL + (vy + Math.sqrt(vy * vy - 19.6 * (H - K.ry))) / 9.8 + (K.wait || 0), tUp = K.VY ? REL + (vy + Math.sqrt(vy * vy - 19.6 * (H - K.ry))) / 9.8 - up : 1e9;
    const p0 = V(9.8, 1.45, 0), p1 = V(9.5, K.ry, 0), v = V(K.vx, vy, 0), y = (t) => { const q = t - tUp; return q <= 0 ? 0 : Math.max(0, K.VY * q - G / 2 * q * q); }, bodyX = (t) => 9.8 - 2.2 * clamp(t - tUp + 0.5, 0, 1.2) * (K.VY ? 1 : 0);
    // 掉到手邊放慢（跟遊戲同一個 srvWait）；late＝撐到打得到的最低點才按（舊版＝比手低 1.1 公尺都打得到）
    const slow = vm.runInContext('typeof srvLag === "function" ? srvLag : null', C), low = slow ? vm.runInContext('SRV_H', C).low : 1.05, Z = [0], st = {}; let late = null;
    for (let i = 1; i < 60 * 6; i++) { const t = i * F, h = t - REL - Z[i - 1], by = K.ry + vy * h - 4.9 * h * h, hy = y(t) + 2.37, on = t > REL && slow; if (on) slow(st, t - REL, Math.min(F, t - REL), K.ry, vy, hy, (y(t) - y(t - F)) / F, true); Z[i] = st.z || 0; if (late == null && t > REL && vy < 9.8 * h && by < hy - low + 0.09) late = t - F; }
    const zAt = (t) => { const i = Math.max(0, t / F), k = Math.min(Z.length - 2, Math.floor(i)); return Z[k] + (Z[k + 1] - Z[k]) * (i - k); }, hit = K.late ? late : hit0;
    return { ...K, hit, tUp, p0, p1, v, y, bodyX, ball: (t) => { if (t < REL) { const o = V(0, 0, 0); return vm.runInContext('tossCarry', C)(o, p0, p1, v, t / REL, REL); } const h = t - REL - zAt(t); return V(p1.x + v.x * h, p1.y + v.y * h - 4.9 * h * h, 0); } };
  }
  const NETS = [60, 150, 300, 500].map((rtt) => ({ rtt, jit: 12 + rtt * 0.08 }));
  // 一球：miss＝拋了沒打；refuse＝打了裁判沒收
  function run(K, N, { miss = false, refuse = false, stall = 0 } = {}) {
    const A = serve(K), one = N.rtt / 2, B0 = 5e4, off = 1234.5; lat = clamp((one + N.jit * 0.4 + 16) / 1000, 0.02, 0.35);
    const j = () => rnd() * rnd() * 2 * N.jit * (rnd() < 0.05 ? 2.5 : 1), end = miss ? REL + (A.v.y + Math.sqrt(A.v.y ** 2 + 19.6 * (K.ry - 1))) / 9.8 : A.hit, pk = [];
    let last = -9, L = null; const S = (t, d) => { const urgent = !L || L.p !== d.p || !!L.ts !== !!d.ts || (L.jp && L.jp.s) !== (d.jp && d.jp.s); if (!urgent && t - last < 0.066) return; last = t; L = d; pk.push({ at: t * 1000 + one + j() + (urgent ? 0 : rnd() * 40), d }); };
    const t00 = -2.5, st = Math.round(t00 / F);
    for (let i = st; i * F < end + 0.6; i++) {
      const t = i * F, y = A.y(t), out = t >= end, d = { tm: +((t * 1000 + off * 1000) / 1000).toFixed(3), x: +A.bodyX(t).toFixed(2), z: 0, y: +y.toFixed(2), yaw: 1.57, vx: 0, vz: 0, p: t < 0 ? 1 : t < REL + 0.3 ? 27 : out && !miss ? 4 : t >= A.tUp ? 5 : 0, b: out ? null : (t < 0 ? A.p0 : A.ball(t)).toArray().map((q) => +q.toFixed(2)) };
      if (t >= 0 && !out) d.ts = 1; if (t >= 0 && t < REL + 0.1) d.tp = [A.p1.x, A.p1.y, A.p1.z, A.v.x, A.v.y, A.v.z, t, 1].map((q) => +q.toFixed(2)); d.jp = t >= A.tUp ? { s: 2, vy: K.VY, g: G } : { s: 1, vy: 1, g: G };
      S(t, d);
    }
    if (stall) for (const q of pk) if (q.at > (A.hit - 0.15) * 1000 + one) q.at = Math.max(q.at, (A.hit - 0.15) * 1000 + one + stall * 1000);
    for (let i = 1; i < pk.length; i++) pk[i].at = Math.max(pk[i].at, pk[i - 1].at);
    // 打出去：到裁判（一半路）→ 裁判下一格（16 毫秒一格）→ 到我這裡
    const endPk = pk.find((q) => !q.d.b).at; let live = miss || refuse ? 1e9 : Math.max(A.hit * 1000 + one + j() + rnd() * 17 + 4, stall ? endPk : 0);
    const av = { g: mesh(), body: mesh() }, p2 = { id: 'o', av, ball: mesh(), x: A.p0.x, z: 0, y: 0, buf: [] }; p2.ball.position.copy(A.p0); p2.ball.visible = true;
    C.NET.peers = new Map([['o', p2]]); C.VM.ball = null; C.balls.length = 0; C.VM.phase = 'serve';
    const R = { gone: 0, step: 0, back: 0 }; let k = 0, prev = null, prevV = 0, swing = null;
    for (let i = st; i * F < end + 3; i++) {
      const t = i * F * 1000 + rnd(); now = B0 + t;
      while (k < pk.length && pk[k].at <= t) { const d = pk[k++].d; if (!C.snap(p2, d, now)) continue; if (d.p === 4 && swing == null) swing = t; p2.pose = d.p; C.sync(p2, d, 'o'); if (d.b) p2.ballT = d.b; }
      if (!p2.last) continue;
      const o = C.play(p2, F, now); p2.x = o[0]; p2.z = o[1]; p2.y = o[3];
      if (t >= live) { swing ??= t; const s = C.hand('o'); assert(s, '真的球來了，找不到拋起來的球'); const own = A.ball(A.hit); Object.assign(R, { feet: s.y - p2.y, off: Math.abs((s.y - p2.y) - (own.y - A.y(A.hit))), low: own.y - s.y, dx: Math.abs(own.x - s.x), sh: s.y - p2.y - SH, body: p2.y - A.y(A.hit), swing: (t - swing) / 1000, y: s.y, own: own.y }); return R; }
      if (!p2.tossP) continue; C.draw(p2, av, F); const P = p2.ball.position.clone(); if (!p2.ball.visible) R.gone++;
      if (prev) { R.step = Math.max(R.step, P.distanceTo(prev)); if (P.y < 0.3) R.fell = 1; if (!R.fell && p2.tossP && p2.tossP.v.y - 9.8 * (p2.tossP.e - REL) < 0 && P.y > 0.6) R.back = Math.max(R.back, P.y - prev.y); } prev = P;
    }
    R.floor = prev.y; return R;
  }
  const cm = (v) => (v * 100).toFixed(0).padStart(4); let bad = [];
  for (const [name, K] of Object.entries(KINDS)) for (const N of NETS) {
    const a = []; for (let i = 0; i < 300; i++) a.push(run(K, N)); const q = (f, p) => a.map(f).sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
    const low = q((r) => r.low, 0.5), lo95 = q((r) => r.low, 0.95), max = q((r) => r.low, 1), sh = q((r) => r.sh, 0), body = q((r) => Math.abs(r.body), 0.95), sw = q((r) => r.swing, 0.5), step = q((r) => r.step, 1), back = q((r) => r.back, 1), gone = q((r) => r.gone, 1);
    console.log(`${name}／來回 ${String(N.rtt).padStart(3)} 毫秒：自己打在 ${cm(a[0].own)}、別人看到低了 ${cm(low)}（95% ${cm(lo95)}、最多 ${cm(max)}）公分；比肩膀高至少 ${cm(sh)}；身體高度差 ${cm(body)}；揮手後 ${(sw * 1000).toFixed(0)} 毫秒球出去；拋球一格最多 ${cm(step)}、往回 ${cm(back)}`);
    const say = (c, s) => { if (!c) bad.push(`${name} ${N.rtt}：${s}`); };
    say(lo95 < 0.3, '打到時球太低'); say(max < 0.45, '有一球掉太低'); say(sh > (K.wait ? 0 : 0.35), '球低於肩膀才打到'); say(body < 0.3, '跳起來的高度跟打到對不上'); say(gone === 0, '球不見'); say(step < 0.32, '拋球瞬移'); say(back < 0.02, '球往回彈');
  }
  // 網路頓住：0.3 秒內球停在手邊附近，不掉到腳邊；真的球出現前一直看得到
  for (const s of [0.15, 0.3]) for (const N of NETS) { const a = []; for (let i = 0; i < 60; i++) a.push(run(KINDS.高拋跳發, N, { stall: s })); const m = Math.max(...a.map((r) => r.low)), sh = Math.min(...a.map((r) => r.sh)); console.log(`打的那一刻網路頓 ${s} 秒、來回 ${N.rtt}：最多低 ${cm(m)} 公分、比肩膀高至少 ${cm(sh)}`); if (m > 0.9 || sh < 0) bad.push(`頓 ${s}、${N.rtt}：球掉到肩膀下面`); }
  // 沒打到、打了裁判沒收：照常掉到地上
  for (const o of [{ miss: true }, { refuse: true }]) for (const N of NETS) { const r = run(KINDS.高拋跳發, N, o); if (r.gone || Math.abs(r.floor - 0.105) > 0.12 || r.back > 0.02) bad.push(`${o.miss ? '沒打到' : '裁判沒收'} ${N.rtt}：球沒有掉到地上（高 ${r.floor.toFixed(2)}、不見 ${r.gone} 格）`); }
  if (show) { console.log('不合格', bad.length); console.log(bad.slice(0, 12).join('\n')); return; }
  assert.equal(bad.length, 0, bad.join('\n')); console.log('PASS 看別人發球：球在手邊被打到，不會掉下來才飛出去');
})().catch((e) => { console.error(e); process.exit(1); });
