'use strict';
// 12-31 使用者「確保發球第三人稱、第一人稱看球都是在正常的位置被打出去，已經在腳的高度還打出去的要避免」：電腦發球那一半
//   （真人那一半＝verify-serve-hand-net）。真的比賽核心發球（站發、原地跳發、助跑跳發），照真的一筆一筆送，中間接模擬的網路，
//   加入的人用遊戲自己的收（vmWireReceive）、播（vmAiPlayback）、畫拋球（vmTossBall）
//   打點＝裁判那邊打到時球在他身體的哪裡（站發 2.4 公尺、跳發 3.25 公尺，揮臂的手就在那裡）；看畫面上打出去那一格，球離那個打點幾公分、離他腳底多高
//   node tests/verify-ai-serve-hand-net.cjs；ROOT=舊版資料夾 比改之前（只印數字：加 --show）
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), { pathToFileURL } = require('node:url');
const here = path.resolve(__dirname, '..'), root = path.resolve(process.env.ROOT || here), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n'), show = process.argv.includes('--show');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(here, 'js/vendor/three-0.160.0/build/three.module.js')).href), V = (x, y, z) => new THREE.Vector3(x, y, z), F = 1 / 60;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mesh = () => Object.assign(new THREE.Object3D(), { visible: false, isMesh: true });
  // ---- 裁判那邊：全電腦 6 對 6，把每一次發球前後的畫格錄下來
  const { createGameCore } = await import(pathToFileURL(path.join(here, 'server/match/game-core.mjs')).href), venue = fs.readFileSync(path.join(here, 'server/match/venue-bs-shenjing.json'), 'utf8'), EP = { 站發: [], 跳發: [], 助跑跳發: [] }; let g;
  for (const [lv, rs] of [[5, 811], [2, 812], [3, 813]]) {   // 強的多半跳發、弱的多半站發
    let clock = 1e5, cur = null, m = 0, fix = 0; const sent = [], open = [], mine = [];
    g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = rs;
    g.NET.on = true; g.NET.me = 'srv'; g.NET.tx = { kind: 'cf', publish: (t, d) => { if (t === 'match-frame') sent.push({ at: clock, d: structuredClone(d) }); } };
    g.vmApplyRoomRules({ lv, to: 25, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]); const S = g.VM;
    for (let i = 0; i < 60 * 60 * 14 && S.phase !== 'over'; i++) {
      clock += 1000 / 60; if (S.next) S.next.at = Math.min(S.next.at, S.t + 0.3);
      const id = S.phase === 'serve' ? S.rot[S.srvTeam][0] : null, a = id && S.ai.get(id);
      const had = !!(a && a.srvPlan); g.step(F);
      if (a && a.srvPlan && !had && a.srvPlan.run && ++m % 3 === 0) { a.srvPlan.run = false; a.swingT -= 0.65; a.x = a.tx = Math.sign(a.x) * 9.8; fix = clock; }   // 助跑的每三球一球改成沒地方跑（小場地）＝原地跳發
      g.vmWireTick();
      if (a && a.srvPlan && !cur) { cur = { id, team: a.team, type: a.srvPlan.type, run: a.srvPlan.run, t0: clock, from: clock - 900, a, body: [], fix: fix === clock }; }
      if (cur && !cur.a.srvPlan) {
        const q = sent.at(-1).d, [x, z] = g.vmW(cur.a.x, cur.a.z); assert(q.event && q.event.kind === 'serve' && q.event.actor === cur.id, '找不到發球那一筆');
        cur.hit = clock; cur.at = V(x, cur.a.y, z); cur.off = V(...q.event.p).sub(cur.at); cur.to = clock + 1600; open.push(cur); mine.push(cur); (cur.run ? EP.助跑跳發 : cur.type === 'jump' || cur.type === 'jfloat' ? EP.跳發 : EP.站發).push(cur); cur = null;
      }
      for (const e of open) { const [x, z] = g.vmW(e.a.x, e.a.z); if (clock <= e.to) e.body.push([clock, x, e.a.y, z]); }
    }
    for (const e of mine) e.pk = sent.filter((q) => q.at >= e.from && q.at <= e.to).map((q) => !e.fix || q.at >= e.t0 ? q : { ...q, d: { ...q.d, ai: q.d.ai.map((r) => { if (r[0] !== e.id) return r; const [x, z] = g.vmL(r[1], r[2]), w = g.vmW(Math.sign(x) * 9.8, z); return [r[0], ...w, ...r.slice(3)]; }) } });   // 原地跳發：拋之前就站在 9.8 公尺
  }
  // ---- 加入的人那邊
  const inter = rd('src/gym/game/06-interact.js'), six = rd('src/gym/game/13-match-6v6.js'), net = rd('src/gym/game/07-net.js'), sync = rd('js/match-sync.js'), two = rd('src/gym/game/12-match-2v2.js');
  let now = 0, lat = 0.1;
  const code = cut(inter, 'function tossCarry(', 'function updateJumpServe(') + cut(six, 'const AI_TO = {', '\n') + '\n' + cut(six, 'function vmAiSnapshot(', 'const ANTIC = ') + cut(six, 'function vmAiAt(', 'function vm6NetReady(') + cut(net, 'function vmWireApply(', 'function vmWireHit(') + cut(net, 'function vmWireClock(', '// 12-09 玩家回報「發球時球不見」') + cut(two, 'function vmClearBalls(', '\n')
    + '\nObject.assign(globalThis, { aiE: vmTossE, aiBall: vmTossBall, recv: vmWireReceive, play: vmAiPlayback });';
  const NETS = [60, 150, 300].map((rtt) => ({ rtt, jit: 12 + rtt * 0.08 }));
  function run(E, N, stall = 0) {
    const one = N.rtt / 2, j = () => rnd() * rnd() * 2 * N.jit * (rnd() < 0.05 ? 2.5 : 1), T0 = E.from, skew = 7000; lat = clamp((one + N.jit * 0.4 + 16) / 1000, 0.02, 0.35);
    const C = { THREE, Math, Number, Array, JSON, console, Object, clamp, netLat: () => lat, netFast: () => true, performance: { now: () => now }, TOSS_SPIN: 24, TOSS_V: V(0, 0, 0), BALL_R: 0.105, BALL_OPEN: {}, JS_REL: 0.42, balls: [], walk: {}, VB: { ts: g.VB.ts }, NET: { me: 'me', peers: new Map(), tx: { publish() {} } }, VM: { on: true, host: false, hostId: 'srv', phase: 'serve', ball: null, ai: new Map(), sc: [0, 0], srvId: E.id, srvSeq: 0 }, avTossHand() {}, newBallMesh: () => Object.assign(mesh(), { visible: true }), scene: new THREE.Object3D(), ballsGroup: new THREE.Object3D(), vmSide: g.vmSide, vmW: g.vmW, vmL: g.vmL, vmTeamOf: () => E.team, vmNums2: (x) => x, netStatus() {}, vmExtSync() {}, vmNoBallWatch() {}, vmDropHeld() {}, vmSay() {}, sfx() {}, vbMarkSet() {}, hands: {}, pose: '', JUMP_G: 8.4 };
    C.globalThis = C; vm.createContext(C); vm.runInContext(sync.replace(/\}\)\(globalThis\);?\s*$/, '})(globalThis);'), C); vm.runInContext(code, C); C.VM.wire = { session: E.pk[0].d.session, order: new C.VBMatchSync.Receiver(E.pk[0].d.session), frame: 0, offset: null, pending: null, eventSeen: '', serial: 1 };
    const w0 = E.pk[0].d.ai.find((r) => r[0] === E.id), av = { g: mesh() }, a = { id: E.id, team: E.team, av, netOffset: 0 }; av.g.position.set(w0[1], 0, w0[2]); C.VM.ai.set(E.id, a);
    let last = 0; const pk = E.pk.map((q) => ({ at: last = Math.max(last, q.at + one + j() + rnd() * 6, stall && q.at > E.hit - 150 ? E.hit - 150 + one + stall * 1000 : 0), d: q.d })), R = { step: 0, y: 0, gone: 0, ball: 0, jy: 0 }; let k = 0, hit = null, prev = null, pb = null;
    for (let t = T0 + rnd() * 16; t < E.to + one + stall * 1000; t += 1000 / 60) {
      now = t + skew; while (k < pk.length && pk[k].at <= t) C.recv(pk[k++].d, 'srv'); if (!a.netBuf) continue;
      const [x, z] = C.play(a, F, now, av.g.position.x, av.g.position.z); av.g.position.set(x, 0, z); const me = V(x, a.y || 0, z), real = C.balls[0], toss = a._toss && a._toss.visible;
      if (C.VM.phase === 'serve' && (a.pose === 25 || a.pose === 26)) { const jp = a.pose === 26, was = a._toss && a._toss.visible; C.aiBall(a, av, jp, C.aiE(a, F), F, jp); if (was && !a._toss.visible) R.gone++; if (a._toss && a._toss.visible) R.held = a._toss.position.y - me.y; }
      if (prev && t > E.t0 + one + 400) { R.step = Math.max(R.step, Math.hypot(x - prev.x, z - prev.z)); R.jy = Math.max(R.jy, Math.abs(me.y - prev.y)); }
      if (pb && a._toss && a._toss.visible) R.ball = Math.max(R.ball, a._toss.position.distanceTo(pb)); pb = a._toss && a._toss.visible ? a._toss.position.clone() : null;
      if (real && !hit) { hit = 1; const at = real.m.position.clone().add(real.wireVisualError || V(0, 0, 0)), h = at.clone().sub(me), D = h.clone().sub(E.off); Object.assign(R, { off: D.length(), low: -D.y, side: Math.hypot(D.x, D.z), feet: h.y, late: (t - E.hit - one) / 1000 }); }
      prev = me;
    }
    assert(hit, '真的球要出現'); const e = E.body.at(-1); R.end = Math.hypot(prev.x - e[1], prev.z - e[3]); return R;
  }
  const cm = (v) => (v * 100).toFixed(0).padStart(4), bad = [], rows = [];
  for (const [name, L] of Object.entries(EP)) { assert(L.length >= 5, `${name}：只有 ${L.length} 球，量不出來`);
    for (const e of L) if (e.off.y < 1.9) bad.push(`${name}：裁判那邊打的高度只有腳底上 ${e.off.y.toFixed(2)} 公尺`);
    for (const N of NETS) { const a = []; for (let i = 0; i < 240; i++) a.push(run(L[i % L.length], N)); const q = (f, p) => a.map(f).sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
      const m = { off: q((r) => r.off, 0.5), o95: q((r) => r.off, 0.95), max: q((r) => r.off, 1), low: q((r) => r.low, 0.5), l95: q((r) => r.low, 0.95), feet: q((r) => r.feet, 0), step: q((r) => r.step, 1), jy: q((r) => r.jy, 1), ball: q((r) => r.ball, 1), end: q((r) => r.end, 0.95), gone: q((r) => r.gone, 1) };
      console.log(`${name}／來回 ${String(N.rtt).padStart(3)} 毫秒：打出去那一格球離打點 ${cm(m.off)}（95% ${cm(m.o95)}、最多 ${cm(m.max)}）公分、低了 ${cm(m.low)}（95% ${cm(m.l95)}）；離腳底最低 ${m.feet.toFixed(2)} 公尺；人一格最多移 ${cm(m.step)}、上下 ${cm(m.jy)}，球一格最多 ${cm(m.ball)}；打完人離真正位置 ${cm(m.end)}`);
      const say = (c, s) => { if (!c) bad.push(`${name} ${N.rtt}：${s}`); };
      say(m.feet >= 1.9, '打出去的高度低於腳底上 1.9 公尺'); say(m.o95 < 0.3, '打出去那一格球離打點太遠'); say(m.gone === 0, '球不見'); say(m.step < 0.2 && m.jy < 0.2, '人一格跳太遠'); say(m.end < 0.4, '打完人沒有回到真正的位置'); }
    // 打的那一刻網路頓住：等的時候球停在手邊，再久也不會沉到頭下面（held＝真的球來之前，最後那一格拋起來的球離腳底多高）
    for (const st of [0.3, 0.8, 1.5]) { const a = []; for (let i = 0; i < 60; i++) a.push(run(L[i % L.length], NETS[i % 3], st)); const f = Math.min(...a.map((r) => r.held)); console.log(`${name}／打的那一刻網路頓 ${st} 秒：等到最後球離腳底最低 ${f.toFixed(2)} 公尺`); if (f < 1.9 || a.some((r) => r.gone)) bad.push(`${name} 頓 ${st} 秒：離腳底 ${f.toFixed(2)}、球不見 ${a.filter((r) => r.gone).length}`); } }
  if (show) { console.log('不合格', bad.length); console.log(bad.slice(0, 20).join('\n')); return; }
  assert.equal(bad.length, 0, bad.join('\n')); console.log('PASS 看電腦發球：球在揮臂的手邊被打出去');
})().catch((e) => { console.error(e); process.exit(1); });
