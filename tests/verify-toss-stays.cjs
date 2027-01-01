// 12-25 使用者「她拋起來球不見」：拋起來的球，在真的球出現（或換下一球）之前，場上一定看得到一顆
//   電腦發球遇到網路頓、別人拋了沒打到、打了裁判沒算到、自己連線拋了沒打到
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href), V = (x, y, z) => new THREE.Vector3(x, y, z), mesh = () => Object.assign(new THREE.Object3D(), { visible: false, isMesh: true });
  const inter = rd('src/gym/game/06-interact.js'), six = rd('src/gym/game/13-match-6v6.js'), net = rd('src/gym/game/07-net.js'), two = rd('src/gym/game/12-match-2v2.js'), sync = rd('js/match-sync.js');
  let now = 0, lat = 0.05; const dt = 1 / 60, log = [];
  const mk = () => { const g = { THREE, Math, Number, Array, JSON, console, Object, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), netLat: () => lat, performance: { now: () => now }, TOSS_SPIN: 24, TOSS_V: V(0, 0, 0), BALL_R: 0.105, BALL_OPEN: {}, JS_REL: 0.42, EYE: 1.62, balls: [], walk: {}, VB: { ts: 0.7 }, toast: (s) => log.push(s),
      NET: { me: 'me', peers: new Map(), tx: { publish() {} } }, VM: { on: true, host: false, hostId: 'srv', phase: 'serve', ball: null, ai: new Map(), sc: [0, 0], srvId: 'o', srvSeq: 5 }, avTossHand() {}, newBallMesh: () => Object.assign(mesh(), { visible: true }), scene: new THREE.Object3D(), ballsGroup: new THREE.Object3D(), vmSide: () => 1, vmW: (x, z) => [x, z], vmL: (x, z) => [x, z],
      vmNums2: (x) => x, netStatus() {}, vmExtSync() {}, vmNoBallWatch() {}, vmDropHeld() {}, vmSay() {}, sfx() {}, vbMarkSet() {}, hands: {}, pose: '' };
    g.globalThis = g; vm.createContext(g); vm.runInContext(sync.replace(/\}\)\(globalThis\);?\s*$/, '})(globalThis);'), g);
    vm.runInContext(cut(rd('src/gym/game/11-z-fp-body.js'), 'function fpbSpring(', '\n') + '\n' + cut(inter, 'function tossCarry(', 'function updateJumpServe(') + cut(six, 'const AI_TO = {', '\n') + '\n' + cut(six, 'function vmAiSnapshot(', 'function vmAiJumpHeight(') + cut(six, 'const AI_TOSS_T = [', 'function vmRenderAi(') + cut(net, 'function vmWireApply(', 'function vmWireHit(') + cut(net, 'function vmWireClock(', '// 12-09 玩家回報「發球時球不見」') + cut(net, 'function vmSrvLost(', 'function vmWireRemoteStep(') + cut(two, 'function vmClearBalls(', '\n') + cut(inter, 'function updateJumpServe(', '// 空中擊球：手離球越近越好')
      + '\nObject.assign(globalThis, { sync: peerTossSync, draw: peerTossDraw, aiE: vmTossE, aiBall: vmTossBall, recv: vmWireReceive, jump: updateJumpServe, miss: typeof vmMissStep === "function" ? vmMissStep : () => {} });', g); return g; };
  const wire = (g) => { g.VM.wire = { session: 's', order: new g.VBMatchSync.Receiver('s'), frame: 0, offset: null, pending: null, eventSeen: '', serial: 1 }; };
  const F = (n, t, o) => ({ session: 's', frame: n, round: 5, seq: 0, at: t * 1000, time: t, ai: [], ball: null, event: null, sc: [0, 0], phase: 'serve', server: 'o', tc: null, ...o });
  const flying = { p: [9.2, 2.4, 0], v: [-13, 4, 0], q: [0, 0, 0, 1] };
  // A 電腦拋球，打出去那一刻網路頓 stall 秒
  const A = (stall, jump) => { const g = mk(), T = jump ? 1.05 : 0.95; wire(g); lat = 0.05; const av = { g: mesh() }, a = { id: 'o', team: 0, av, netOffset: 0 }; av.g.position.set(9.5, 0, 0); g.VM.ai.set('o', a); const pk = []; let n = 1;
    for (let t = -0.4; t < T; t += 0.2) pk.push({ at: t + lat, f: F(n++, t, { ai: [['o', 9.5, 0, 0, t >= 0 ? (jump ? 26 : 25) : 0, 1, t >= 0 ? t + 0.01 : 0, null, t]] }) });
    pk.push({ at: T + lat, f: F(n++, T, { phase: 'rally', seq: 1, ball: flying, event: { seq: 1, actor: 'o', kind: 'serve', quality: 1, p: flying.p } }) });
    for (const p of pk) if (p.at > T - 0.25) p.at = Math.max(p.at, T - 0.25 + lat + stall);
    let i = 0, gone = 0, seen = false; for (let t = -0.4; t < T + stall + 0.5; t += dt) { now = 1e5 + t * 1000; while (i < pk.length && pk[i].at <= t) { const f = pk[i++].f; f.at += 1e5; try { g.recv(f, 'srv'); } catch (e) { if (!/is not defined|not a function/.test(e.message)) throw e; } }
      const lp = a.netBuf && a.netBuf[a.netBuf.length - 1]; if (lp) { if (a.poseC !== lp.pose) { a.poseC = lp.pose; a.poseT = 0; } a.poseT = (a.poseT || 0) + dt; if ((lp.pose === 25 || lp.pose === 26) && g.VM.phase === 'serve') g.aiBall(a, av, jump, g.aiE(a, dt), dt, jump); else if (a._toss) a._toss.visible = false; }
      const both = a._toss && a._toss.visible, real = g.balls[0]; assert(!(both && real), '同時看到兩顆球');
      if (real && !a.met) { a.met = 1; const at = real.m.position.clone().add(real.wireVisualError || V(0, 0, 0)), d = at.distanceTo(a.lastP); assert(d < 0.3, `網路頓 ${stall} 秒：真的球一出現跳了 ${d.toFixed(2)} 公尺`); }
      if (both) a.lastP = a._toss.position.clone();
      const vis = (a._toss && a._toss.visible) || g.balls.length > 0; if (vis) seen = true; else if (seen) gone += dt; } assert(a.met, '真的球要出現'); return gone; };
  for (const s of [0, 0.3, 0.5, 0.8, 1.5, 3]) for (const jump of [false, true]) assert(A(s, jump) < 0.03, `電腦${jump ? '跳發' : '站發'}、網路頓 ${s} 秒：有 ${A(s, jump).toFixed(2)} 秒場上沒有球`);
  // B 別人拋球：沒打到，或打了但裁判沒收下（之後都沒有真的球）
  const B = (hitAt, wait) => { const g = mk(), p2 = { id: 'o', x: 9.5, z: 0, y: 0, av: {}, ball: mesh() }, p1 = V(9.2, 2.12, 0), v = V(-1.4, 7.6, 0); p2.ball.visible = true; g.NET.peers.set('o', p2); let y = 0, gone = 0;
    for (let t = 0; t < hitAt + wait; t += dt) { now = 1e5 + t * 1000; if (t < 0.5) g.sync(p2, { x: 9.5, z: 0, ts: 1, b: [9.2, 1.4, 0], tp: [p1.x, p1.y, p1.z, v.x, v.y, v.z, t, 1] }, 'o'); else if (t >= hitAt && !p2.done) { p2.done = 1; g.sync(p2, { x: 9.5, z: 0 }, 'o'); } g.draw(p2, p2.av, dt); if (p2.ball.visible) y = p2.ball.position.y; else gone += dt; } return [y, gone, g, p2]; };
  for (const [name, at] of [['拋了沒打到', 2.05], ['打了裁判沒算到', 1.7]]) { const [y, gone, g, p2] = B(at, 3); assert(gone < 0.03 && Math.abs(y - 0.105) < 0.1, `別人${name}：球要掉到地上留著（${gone.toFixed(2)} 秒沒球、最後高 ${y.toFixed(2)}）`);
    g.VM.srvSeq = 9; g.draw(p2, p2.av, dt); assert(!p2.ball.visible, '換下一球：地上那顆要收掉'); }
  { const [, , g, p2] = B(1.7, 0.5); g.balls.push(g.VM.ball = { m: mesh() }); g.draw(p2, p2.av, dt); assert(!p2.ball.visible, '真的球出現：不能兩顆'); }
  for (const at of [0.1, 0.6, 2]) { const [, , g, p2] = B(1.7, at), last = p2.ball.position.clone(); wire(g); g.VM.wire.order.round = 5; g.VM.wire.order.seq = 0; g.recv(F(3, now / 1000, { phase: 'rally', seq: 1, ball: flying, event: { seq: 1, actor: 'o', kind: 'serve', quality: 1, p: flying.p } }), 'srv');
    const r = g.balls[0], d = r.m.position.clone().add(r.wireVisualError || V(0, 0, 0)).distanceTo(last); assert(!p2.ball.visible, '真的球晚到：不能兩顆'); assert(d < 0.3, `真的球晚 ${at} 秒到，跳了 ${d.toFixed(2)} 公尺`); }
  // C 自己連線拋了沒打到：裁判的下一筆資料（沒有球）來了，畫面上的球還在、掉到地上；換下一球才收
  { const g = mk(), sent = []; wire(g); g.VM.srvId = 'me'; g.VM.wire.order.round = 5; const b = mesh(); g.ballsGroup.add(b); g.NET.on = true; g.NET.tx.publish = (t, d) => sent.push(d.e);
    Object.assign(g, { camera: { position: V(9.5, 1.7, 0) }, vbHand: () => V(9.2, 2.3, 0), srvGndHigh: () => false, ballMat: 1, ballHot: 2, vbServeZone: () => null, vmMe: () => 'me', vmTeamOf: () => 0 });
    g.walk = { pitch: 0, jserve: { t: 1.5, ball: b, p0: V(9.5, 1.4, 0), from: V(9.2, 2.12, 0), v0: V(-1.4, 5, 0), fwd: V(-1, 0, 0), free: true, jumped: true, swung: true } };
    let n = 0; while (g.walk.jserve && n++ < 200) g.jump(dt); assert(!g.walk.jserve && sent.includes('srvMiss'), '拋了沒打到要通知裁判'); const y0 = b.position.y;
    now = 1e5; g.recv(F(9, 0, { server: 'me', at: 1e5 }), 'srv'); assert(g.ballsGroup.children.includes(b), '自己拋了沒打到：球在半空中不見'); assert.equal(g.balls.length, 0, '地上那顆不能打');
    for (let t = 0; t < 3; t += dt) g.miss(dt); assert(y0 > 0.8 && Math.abs(b.position.y - 0.105) < 0.1, '球要掉到地上'); g.recv(F(10, 0, { server: 'x', round: 6, at: 1e5 }), 'srv'); g.miss(dt); assert(!g.ballsGroup.children.includes(b), '換下一球要收掉'); }
  // D 揮手的姿勢比真的球早到：先留著；真的球到了才換
  { const c = six.match(/\} else if \((a\._toss && !\(P2 === 4.+)\) \{   \/\* 揮手/)[1], hide = (o) => vm.runInNewContext(c, { P2: 4, a: { id: 'o', _toss: { visible: true } }, balls: [], VM: { host: false, srvId: 'o', ball: null }, ...o }); assert(!hide({}), '揮手姿勢早到，球不能先收'); const b = {}; assert(hide({ balls: [b], VM: { srvId: 'o', ball: b } }) && hide({ P2: 0 }), '該收的時候要收'); }
  console.log('PASS 拋起來的球：真的球來之前一直看得到，沒打到就掉在地上');
})().catch((e) => { console.error(e); process.exit(1); });
