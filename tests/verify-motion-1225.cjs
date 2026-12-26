// 12-25 使用者四件事：「要可以扁電腦」「擊掌兩隻手掌不會交叉，一定是往前伸，不會向後伸到背後」「攻擊輔助手早一點點拿下來」「可以蹲下來舉球」
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'), pass = (s) => console.log('PASS ' + s);
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); };
(async () => {
  const { game, THREE } = await require('./emo-core.cjs')(), real = read('js/avatar-real.js'), vol = read('src/gym/game/11-volley-control.js');
  { // 練習模式的電腦（教練、陪練）瞄準就打得到、收拳乾淨；看別的地方就是揮空
    const G = game(false), { x, w, g } = G, me = g.vmMe(), face = (p) => { w.yaw = Math.atan2(-(p.x - w.x), -(p.z - w.z)); w.pitch = 0; };
    const mk = (px, pz) => { const o = new THREE.Group(), [a, b] = g.vmW(px, pz); o.position.set(a, 0, b); new THREE.Group().add(o); return { g: o }; };
    G.put(4, 0, -20, 0); g.NET.peers.clear(); const coach = mk(5, 0), npc = mk(4, 1.2), gone = mk(3, 0); gone.g.removeFromParent();
    x.TUT_COACH = { casts: [coach, gone] }; x.VB = { npc: { av: npc } };
    const punch = () => { x.BONK.on.clear(); w.emote = null; x.bonkDo(); const K = x.BONK.on.get(me); assert(K, '有出拳'); return K.t ? vm.runInContext(`bonkAv(${JSON.stringify(K.t)})`, x) : null; };
    face(coach.g.position); assert.equal(punch(), coach, '打得到教練'); face(npc.g.position); assert.equal(punch(), npc, '打得到陪練');
    face(gone.g.position); assert.equal(punch(), null, '已經收掉的人不算');
    face(coach.g.position); assert.equal(punch(), coach); let hit = false; const K = x.BONK.on.get(me); for (let i = 0; i < 90; i++) { G.clock += 1000 / 60; g.EMO.dt = 1 / 60; x.bonkStep(); hit = hit || !!K.hit; }
    assert(hit, '拳頭真的打到'); assert.equal(x.BONK.on.size, 0, '打完就結束'); pass('練習模式打得到教練和陪練，瞄準誰打誰');
  }
  { // 12-25 使用者「已經貼在 AI 臉上打了也沒成功，但有時候卻又成功」：畫面上對到的人一定要中（連線、死球、回合中、第一第三人稱、貼身到 1 公尺、站著走動、旁邊有別人）
    const R = await require('./bonk-rate.cjs')(60); for (const r of R) assert(r.中 >= 0.98, JSON.stringify(r)); assert.equal(R.length, 48); pass('揮拳：畫面上對到的人都打得到（連線以前只中 2%）');
  }
  { // 12-25 使用者「我打他會跑出影分身」：電腦代打中，他本人的網頁還在送位置 → 場上只能有一個他；換回來才是真人
    const o = await require('./sub-clone.cjs')(); assert.deepEqual(o, { 真人在場: 1, 剛代打: 1, 代打中他的網頁還在送: 1, 代打中他按炫技: 1, 換回真人: 1, 換回後是真人: true }); pass('電腦代打中同一個人不會變成兩個');
  }
  { // 擊掌的手：不管約好的點在哪（背後、旁邊、另一邊），手掌都在身體前面、左右不交叉、掌心不朝後；面對面完全不動
    const c = vm.createContext({ THREE, Math, V: (x, y, z) => new THREE.Vector3(x, y, z) }); vm.runInContext(cut(real, 'const HI5_FWD', 'function hi5OnHand') + '\nthis.f = hi5Front;', c);
    const F = new THREE.Vector3(0, 0, 1), C = new THREE.Vector3(0, 1.4, 0), P = (x, z, n) => ({ p: new THREE.Vector3(x, 1.7, z), n }); let n = 0;
    for (let a = 0; a < 360; a += 10) for (const r of [0.1, 0.35, 0.6]) for (const sw of [-0.15, 0.15]) for (const [sd, s] of [['l', 1], ['r', -1]]) {
      const A = a * Math.PI / 180, t = c.f(P(Math.sin(A) * r + Math.cos(A) * sw, Math.cos(A) * r - Math.sin(A) * sw, new THREE.Vector3(Math.sin(A), 0, Math.cos(A))), sd, F, C, 1);
      assert(t.p.z >= 0.2 - 1e-6 && t.p.x * s >= 0.03 - 1e-6, `${sd} ${a} 度 ${t.p.x.toFixed(2)},${t.p.z.toFixed(2)}`); assert(t.n.z > 0.15 && Math.abs(t.n.length() - 1) < 1e-6 && Math.abs(t.p.y - 1.7) < 1e-9, `掌心 ${a}`); n++; }
    for (const [sd, s] of [['l', 1], ['r', -1]]) for (const a of [0, 30, 60]) { const h = P(s * 0.17, 0.4, new THREE.Vector3(s * Math.sin(a * Math.PI / 180), 0, Math.cos(a * Math.PI / 180))), t = c.f(h, sd, F, C, 1); assert(t.p.distanceTo(h.p) < 1e-9 && t.n.distanceTo(h.n) < 1e-9, '面對面、圍圈的不動'); }
    assert(real.includes('hi5Front(H[sd], sd, F, C, ds)')); pass(`擊掌：${n} 種位置手都在前面、不交叉`);
  }
  { const m = real.match(/const OFF_TUCK = \[([\d.]+), ([\d.]+)\]/); assert(+m[1] > 0.12 && +m[1] <= 0.17 && +m[2] > 0.06 && +m[2] < +m[1], '輔助手只早一點點（0.2 秒以上使用者說太早）'); pass('攻擊輔助手早一點點收'); }
  { // 蹲著舉：手機球低就自動蹲、球夠高不蹲、接重球不蹲、跳起來不蹲；電腦不自動蹲（按 Ctrl）；腿蹲低、手照舊
    const go = (o) => { const b = { m: { position: { x: 0.2, y: o.y, z: 0 } }, v: { y: o.vy ?? -2 } }, w = { x: 0, z: 0, setAim: {}, air: o.air, ...o.w }, c = vm.createContext({ Math, walk: w, EYE: 1.62, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), vbSetPhone: () => !o.pc, vbManualSetBall: () => ({ b }), vbManualSetIsRecv: () => !!o.hot });
      vm.runInContext(cut(vol, 'function vbSetLowStep', '\n}\n') + '\n}\nvbSetLowStep();', c); return +(w.setLow || 0).toFixed(2); };
    assert.equal(go({ y: 2.2 }), 0); assert.equal(go({ y: 1.85 }), 0, '差一點點不蹲'); assert.equal(go({ y: 1.5 }), 0.27); assert.equal(go({ y: 0.8 }), 0.45, '最多跟按 Ctrl 一樣');
    assert.equal(go({ y: 1.2, vy: 5 }), 0, '還會飛高的球不蹲'); assert.equal(go({ y: 1.5, hot: 1 }), 0); assert.equal(go({ y: 1.5, air: {} }), 0); assert.equal(go({ y: 1.5, pc: 1 }), 0); assert.equal(go({ y: 1.5, w: { setAim: null, setLow: 0.3 } }), 0, '舉完站起來');
    // 12-25「第三人稱看是沒有蹲下舉球的」：自己、別人看到的、重播都要蹲（蹲多低跟著姿勢送出去）
    const nt = read('src/gym/game/07-net.js'), AV = { crouch: { hip: [1.25, 1.25], kn: [1.95, 1.95] }, setReady: { hip: [0.3, 0.3], kn: [0.6, 0.6], sp: 0, sh: [[-2.6, 0.7]] }, setPush: { hip: [0.1, 0.1], kn: [0.1, 0.1], sp: 0 } }, c = vm.createContext({ Math, walk: { low: 0.45 }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), AVP: AV, avMix: (a, b, t) => ({ ...b, t }), avPoseOf: (k, t) => (k === 20 ? AV.setReady : k === 2 ? (t < 0.15 ? AV.setReady : AV.setPush) : AV.crouch) });
    vm.runInContext(cut(nt, 'const SET_CODE', 'function myPoseCode') + cut(vol, 'function vbSetLegs', '\n}\n') + '\n}\nthis.avSetPose = avSetPose;', c);
    const S = AV.setReady, q = c.vbSetLegs(S), u = c.vbSetLegs(S, true); assert(q.t === 1 && q.kn[0] === 1.95 && q.sh === S.sh, '腿蹲低、手還是舉球的手'); assert(u.t < 1, '推出去腿往上送'); c.walk.low = 0; assert.equal(c.vbSetLegs(S), S, '站著舉跟以前一樣');
    assert.equal(c.avSetPose(20, 0, 1).kn[0], 1.95, '別人看到的也蹲'); assert(c.avSetPose(2, 0.5, 1).t < 1, '推出去腿往上送'); assert.equal(c.avSetPose(20, 0, 0), S); assert.equal(c.avSetPose(20, 0, undefined), S, '舊版沒送就站著'); assert.equal(c.avSetPose(3, 0, 1), AV.crouch, '接球的角度不當成蹲');
    assert(/walk\.low > 0\.03 && SET_CODE\.has\(myPoseCode\(\)\) \? \+setLowK\(\)/.test(nt) && /avSetPose\(p2\.pose, p2\.poseT \/ 0\.45, p2\.rt\)/.test(nt), '有送出去、別人那台有用'); for (const f of ['09-replay.js', '09-z-share.js']) assert(/avSetPose\(poseC, av\.poseT \/ 0\.45, bs\)/.test(read('src/gym/game/' + f)), f);
    pass('蹲下來舉球：手機球低自動蹲、電腦按 Ctrl');
  }
  { // 12-26 接球看得出來：正面來球碰球前站寬、蹲低，碰完站起來；第一人稱不蹲；舉手接球但旁邊沒有球時，人不能算壞（整個人會不見）
    const c = vm.createContext({ THREE, Math, BUMP_ARM_R: 0.05 }), ln = (a) => { const i = real.indexOf(a); assert(i >= 0, a); return real.slice(i, real.indexOf('\n', i)); };
    vm.runInContext([ln('const V = '), ln('const wpos = '), cut(real, 'function aimBone', 'const FINGERS'), ln('const Q1 = '), ln('function setWorldQ('), cut(real, 'function ikLeg(', 'const RECV_OPEN'), cut(real, 'const RCV = {', '// 12-26 舉球').replace('export ', '')].join('\n') + '\nthis.f = recvReach;', c);
    const man = () => { const B = {}, g = new THREE.Group(), root = new THREE.Group(), body = { position: { y: 0 } }; g.add(root); const b = (n, p, x, y, z) => { const o = B[n] = new THREE.Object3D(); (B[p] || root).add(o); o.position.set(x, y, z); return o; };
      b('pelvis', '', 0, 0.96, 0); b('spine_01', 'pelvis', 0, 0.12, 0); b('spine_02', 'spine_01', 0, 0.12, 0); b('spine_03', 'spine_02', 0, 0.12, 0); b('neck_01', 'spine_03', 0, 0.15, 0); b('head', 'neck_01', 0, 0.12, 0);
      for (const [x, k] of [['l', 1], ['r', -1]]) { b('thigh_' + x, 'pelvis', k * 0.09, -0.04, 0); b('calf_' + x, 'thigh_' + x, 0, -0.41, 0.04); b('foot_' + x, 'calf_' + x, 0, -0.41, -0.04); b('upperarm_' + x, 'spine_03', k * 0.17, 0.08, 0); b('lowerarm_' + x, 'upperarm_' + x, 0, -0.15, 0.22); b('hand_' + x, 'lowerarm_' + x, 0, -0.15, 0.2); }
      const R = { B, root, bumpW: 1 }, base = Object.values(B).map((o) => [o, o.position.clone(), o.quaternion.clone()]), av = { g, body, _tk: 'bump', _spd: 1, _rcv: { p: new THREE.Vector3(), t: 9, on: false, fp: false } };
      return { B, av, go: (sink = 0) => { root.position.set(0, -sink, 0); for (const [o, p, q] of base) { o.position.copy(p); o.quaternion.copy(q); } g.updateMatrixWorld(true); c.f(av, R, 1 / 60, 1); g.updateMatrixWorld(true); const w = (n) => B[n].getWorldPosition(new THREE.Vector3()), a = [w('pelvis').y, Math.abs(w('foot_l').x - w('foot_r').x), Math.min(w('foot_l').y, w('foot_r').y)]; assert(a.every(Number.isFinite), '人算壞了'); return a; } }; };
    const run = (fp, x = 0) => { const m = man(), A = m.av._rcv, o = []; A.p.set(x, 0.95, 0.75); A.fp = fp; for (let i = -27; i < 60; i++) { A.t = Math.max(0, -i / 60); A.on = i < 5; o.push(m.go()); } return o; }, z = man().go();
    { const m = man(); for (let i = 0; i < 40; i++) m.go(i > 3 && i < 12 ? 0.12 : 0); }   // 沒有球、姿勢一下子變低
    const o = run(false), low = Math.min(...o.slice(0, 27).map((a) => a[0])), wide = Math.max(...o.slice(0, 28).map((a) => a[1])), up = Math.max(...o.slice(27, 45).map((a) => a[0])); assert(z[0] - low > 0.15 && z[0] - low < 0.4, `蹲低 ${(z[0] - low).toFixed(2)}`); assert(wide - z[1] > 0.2, `站寬 ${(wide - z[1]).toFixed(2)}`); assert(up - low > 0.2, '碰完站起來');
    for (const q of [o, run(false, 0.4), run(false, -0.4), run(true)]) { q.forEach((a, i) => { assert(a[2] > z[2] - 0.02, '腳穿進地板'); if (i) assert(Math.abs(a[0] - q[i - 1][0]) < 0.07, `一格跳 ${(a[0] - q[i - 1][0]).toFixed(2)}`); }); assert(Math.abs(q[86][0] - z[0]) < 0.02 && Math.abs(q[86][1] - z[1]) < 0.02, '最後站回原樣'); }
    const p = run(true); vm.runInContext('Object.assign(RCX, { low: 0, dip: 0, wide: 0, up: 0, fwd: 0, step: 0 })', c); run(true).forEach((a, i) => assert(Math.abs(a[0] - p[i][0]) < 1e-6 && Math.abs(a[1] - p[i][1]) < 1e-6, '第一人稱要跟沒加蹲低一樣（鏡頭不能跟著掉）')); pass('接球：站寬、蹲低、站起來送球；第一人稱不蹲；旁邊沒有球時人不會不見');
    // 12-26 使用者「手機的按鍵按下去後 都沒有很即時的做出動作」：自己第三人稱（_quick）按接球要快，邊跑邊按也是；別人、第一人稱照舊
    { const rf = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8'), m = rf('js/avatar-mocap.js'), n = rf('src/gym/game/07-net.js'), w = rf('src/gym/game/11-volley-control.js');
      assert(/qk = av\._quick && av\._tk === 'bump' \? 3 : 1/.test(m) && /dt \* 8 \* qk/.test(m) && /kp = Math\.min\(1, dt \* 6 \* qk\)/.test(m) && /\(procH - st\.ph0\) \* kp/.test(m), '邊跑邊接球：蹲下的過渡要快'); assert(/w = av\._quick && P\.touch === 'bump' \? /.test(n) && /av\._quick = !fb;/.test(w), '自己第三人稱按接球：馬上蹲下'); pass('按下接球馬上看得到蹲下'); }
  }
  { // 12-26 扣球拱背看得出來：助跑跳離地 0.17 秒就拉滿、撐到碰球前 0.06 秒；碰球那格的姿勢不變；第一人稱不加深；原地跳不拱背（12-14 使用者），碰球前腿不能突然勾一下
    const nt = read('src/gym/game/07-net.js'), c = vm.createContext({ Math, WeakMap, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
    vm.runInContext(cut(nt, 'const AVP = {', '// 左右對調的姿勢') + cut(nt, 'function spkPose(', '// 平台要貼的那顆球') + '\nObject.assign(this, { AVP, avAirPose, avBow, spkPose });', c);
    const at = (base, t, fp) => { const P = c.spkPose({ _spk: { push: t < 0 ? -t : -1, on: t >= 0 && t < 0.3, t }, _fpv: fp }, base, true); return P.bow && !fp ? c.avBow(P) : P; }, bend = (P) => -P.sp - (P.hip[0] + P.hip[1]) / 2;
    for (const hit of [0.3, 0.37, 0.45]) { let n = 0; for (let t = 0; t < hit; t += 1 / 60) if (bend(at(c.avAirPose(t), hit - t)) > 1.0) n++; assert(n / 60 >= 0.1, `離地 ${hit} 秒打到，拱背只有 ${(n / 60).toFixed(2)} 秒`); }
    assert(bend(at(c.avAirPose(0.2), 9)) > 1.2 && at(c.avAirPose(0.2), 9).kn[0] > 1.55, '離地 0.2 秒已經拉滿'); assert(bend(at(c.avAirPose(0.2), 9, true)) < 0.95, '第一人稱不加深');
    for (const fp of [false, true]) { const h = at(c.avAirPose(0.4), 0, fp), z = c.AVP.spikeHit; assert(Math.abs(h.sp - z.sp) < 1e-9 && Math.abs(h.kn[0] - z.kn[0]) < 1e-9 && Math.abs(h.sh[0][0] - z.sh[0][0]) < 1e-9, '碰球那格照舊'); }
    for (let t = 0.3; t > 0.06; t -= 1 / 60) { const P = at(c.AVP.jpCock, t); assert(P.kn[0] < 0.4 && P.hip[0] > -0.1 && P.sp > -0.15, `原地跳腿要直 ${t.toFixed(2)}`); }
    assert(/if \(P\.bow && !av\._fpv\) P = avBow\(P\)/.test(nt) && /av\._fpv = !!fb/.test(vol)); pass('扣球拱背：助跑跳撐得住、原地跳是直的、第一人稱和碰球照舊');
  }
  { // 12-26 使用者「拍手 比讚的動作都不對」「他們做的都是擊掌的動作」：兩個都要有自己的動作，自己、別人、重播都一樣；手漸漸伸過去、漸漸放下
    const nt = read('src/gym/game/07-net.js'), c = vm.createContext({ Math, WeakMap, performance: { now: () => c.T }, T: 0, sfx() {}, THREE: { Vector3: class { setY() { return this; } } }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
    vm.runInContext(cut(nt, 'const GES_SEC = ', '\n') + '\n' + cut(nt, 'const AVP = {', '// 左右對調的姿勢') + cut(nt, 'const clapN = ', 'function avDrive(') + cut(nt, 'function emoPose(', '// 蹲著舉球') + 'function avPoseOf(code, t) { switch (code) {' + nt.match(/case 16: .*/)[0] + nt.match(/case 31: .*/)[0] + '} }' + cut(real, 'export const GES', 'function gesOnHand(').replace(/export /g, '') + '\nObject.assign(this, { AVP, emoPose, avPoseOf, gesStep, clapGap });', c);
    for (const [k, code] of [['thumb', 31], ['clap', 32], ['wall', 33], ['taunt', 16]]) { const P = c.emoPose(k, 0.4), q = c.avPoseOf(code, 0.4 / 0.45); assert(P.ges === k && P.sh[0][0] !== c.AVP.hi5Up.sh[0][0], k + ' 不能借用擊掌'); assert(q.ges === k && Math.abs(q.gt - 0.4) < 1e-9, k + ' 別人和重播也一樣'); assert(new RegExp(`\\b${k}: ${code}\\b`).test(cut(nt, 'function myPoseCode()', '\n')), k + ' 有送出去'); }
    assert.equal(c.emoPose('up', 0.4), c.AVP.hi5Up, '擊掌照舊'); assert(/k: GES_SEC\[k\] \? k : 'up'/.test(nt) && real.includes('gesOnHand(av, R, ds);')); for (const k of ['thumb', 'wall', 'taunt']) assert(real.includes(`G.k === '${k}'`), k + ' 的手'); { const lob = read('js/lobby-court.js'); assert(lob.includes('emoPose(act.key, t)') && lob.includes('a._ges = ges') && !lob.includes('AVP.hi5Up'), '大廳也做自己的動作，不是擊掌'); }
    const av = { g: { getWorldPosition: (v) => v } }; let hi = 0; for (let i = 0; i < 90; i++) { c.T += 1000 / 60; const w0 = av._ges ? av._ges.w : 0; c.gesStep(av, i < 66 ? c.emoPose('clap', i / 60) : c.AVP.idle); const w = av._ges ? av._ges.w : 0; assert(Math.abs(w - w0) < 0.2, '手不能一下子跳過去'); hi = Math.max(hi, w); if (i === 12) assert(w > 0.95, '0.2 秒內要伸到'); } assert(hi === 1 && !av._ges, '做完要放下');
    let n = 0, on = false; for (let t = 0; t < 1.1; t += 1 / 120) { const z = c.clapGap(t) === 0; if (z && !on) n++; on = z; } assert.equal(n, 4, '1.1 秒拍四下'); { const T = vm.runInNewContext('(' + real.match(/export const TAUNT = (\{.*?\});/)[1] + ')'); assert(T.low >= 0.25 && T.side >= 0.2 && T.wide >= 0.2 && T.knee > 0.1 && T.turn >= 0.2 && real.includes('TAUNT.turn * st'), '嘲諷：蹲低、左右跨步大、膝蓋朝外、身體轉向踩的那隻腳（使用者 12-27）'); } pass('比讚、拍手、掛電話、嘲諷有自己的動作，不是擊掌');
    { // 12-27 使用者「拍手的動作沒有音效 應該跟擊掌那個一樣」：四下都出聲、剛好在兩手碰到時；比讚沒有；做回放影片時不出聲
      const hits = []; c.sfx = (k) => hits.push([k, c.now]);
      const run = (k, fps, mute) => { hits.length = 0; const a = { g: { getWorldPosition: (v) => v }, _mute: mute }; for (let t = 0; t < 1.5; t += 1 / fps) { c.T += 1000 / fps; c.now = t; c.gesStep(a, t < 1.1 ? c.emoPose(k, t) : c.AVP.idle); } return hits.length; };
      for (const f of [60, 30, 20, 144]) { assert.equal(run('clap', f), 4, `每秒 ${f} 張：拍四下、響四下`); assert(hits.every(([k, t], i) => k === 'five' && t - (0.2 + 0.26 * i) < 1 / f + 1e-6 && t - (0.2 + 0.26 * i) > -1e-6), '響在手碰到那一格'); }
      assert.equal(run('thumb', 60), 0); assert.equal(run('clap', 60, true), 0); assert(/key === 'clap'\) lobbyClap\(/.test(read('js/lobby-court.js')), '大廳也要有聲音'); pass('拍手四下都有聲音，跟擊掌同一段錄音');
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
