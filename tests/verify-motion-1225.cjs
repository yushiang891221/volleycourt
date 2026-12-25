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
})().catch((e) => { console.error(e); process.exit(1); });
