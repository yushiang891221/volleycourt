'use strict';
// 27-01-01 使用者「人物動作、身體、腳、手，在各種操作下常常會有不規則或是扭曲的情況」：動作被打斷、換姿勢的那一格不能跳
//   把遊戲裡那幾段原樣抽出來跑（不開瀏覽器）；真的比賽逐格量在 交接/順暢升級/動作量測
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n'), pass = (s) => console.log('PASS ' + s);
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + 1); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); };
const line = (s, a) => cut(s, a, '\n');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), real = read('js/avatar-real.js'), moc = read('js/avatar-mocap.js'), net = read('src/gym/game/07-net.js');
  { // 防守小跳還在空中就起跑、按接球：高度慢慢收，0.08 秒內落地，不能一格歸零
    const life = read('src/gym/game/07-z-life.js');
    for (const fps of [30, 60, 120]) for (const cutAt of [0.15, 0.2, 0.25]) { let now = 1e5; const AVP = { idle: { n: 1 }, ready: {}, splDip: {}, splAir: {}, splLow: {} }, bump = { touch: 'bump' }, c = vm.createContext({ Math, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), performance: { now: () => now }, AVP, VM: { on: true, phase: 'rally' }, TP: {}, FPBODY: {}, avMix: (a) => a });
      vm.runInContext(cut(life, 'const SPL = ', '\n') + ';\nconst LIFE = { n: { split: 0 } };\n' + cut(life, 'const lifeEase', '\n') + '\n' + cut(life, 'function lifePose(', '\n}\n') + '\n}\nthis.f = lifePose;', c);
      const av = { _spl: now }, H = []; for (let t = 0; t < 0.5; t += 1 / fps) { c.f(av, t < cutAt ? AVP.idle : bump, 0, false); H.push(av._hop); now += 1000 / fps; }
      const k = Math.round(cutAt * fps), top = Math.max(...H); assert(top > 0.05, '小跳本身要在'); for (let i = k; i < H.length; i++) assert(H[i - 1] - H[i] < 1.6 / fps + 1e-6, `${fps} 張：一格掉 ${((H[i - 1] - H[i]) * 100).toFixed(1)} 公分`); assert(H[k + Math.ceil(0.08 * fps)] < 1e-6, '0.08 秒內要落地'); }
    pass('小跳被打斷：慢慢落地，不會一格掉下去');
  }
  { // 跑步換成接球預備：兩套腿的比例60 張時一格最多換兩成，最後一樣全用側併步
    const L = line(moc, '  { const m = smooth(clamp01((st.hs'), src = line(moc, 'const clamp01') + '\n' + line(moc, 'const smooth =');
    const f = new Function('st', 'W', `${src}\nlet [wW, wJ, wR] = W;\n${L}\nreturn [wW, wJ, wR];`);
    for (const W0 of [[1, 0, 0], [0, 0, 1], [0, 0.5, 0.5]]) { let hs = 1, p = W0; for (let i = 0; i < 60; i++) { hs += (0 - hs) * Math.min(1, 8 / 60); const w = f({ hs }, W0); assert(Math.abs(w[0] + w[1] + w[2] - 1) < 1e-9); assert(Math.max(...w.map((v, j) => Math.abs(v - p[j]))) < 0.2, '一格換太多'); p = w; } assert(p[1] > 0.999, '接球預備最後要全用側併步'); }
    assert.deepEqual(f({ hs: 1 }, [0.3, 0.7, 0]).map((v) => +v.toFixed(9)), [0.3, 0.7, 0], '一般跑步照舊'); pass('跑步換成接球預備：慢慢換，不會一格換腳');
  }
  { // 別人的撲救從中間開始播：手臂限速照樣開 0.16 秒
    assert(/R\.fsT = av\._fOn \? \(\(av\._fr \|\| 0\) < \(R\.frL \|\| 0\) - 0\.3 \? 0 : R\.fsT \|\| 0\) \+ dt : 0;/.test(moc) && /armLimit\(av, R, dt, R\.fsT < 0\.16\)/.test(moc)); pass('別人撲救：手臂限速看這個畫面撲了多久');
  }
  { // 遠處的人：幾張都補中間
    assert(/mid = av !== TP\.av [^,]*, 2\)/.test(net) && !/RSH\.mid/.test(net)); pass('遠處的人：沒算的那格也有動');
  }
  { // 接球到一半改撲救：挪過去的量 0.12 秒內放掉，一格不超過三分之一；球馬上要到就放快
    const c = vm.createContext({ THREE, Math, V: (x, y, z) => new THREE.Vector3(x, y, z) }); vm.runInContext(line(real, 'const ease01') + '\n' + line(real, 'const Q1 = ') + '\nconst rotWorld = (o, ax, a) => { o.ry = (o.ry || 0) + a; };\n' + cut(real, 'function reachKeep(', 'function recvReach(') + '\nthis.k = reachKeep; this.f = reachFade;', c);
    for (const fps of [30, 60, 120]) { const g = new THREE.Group(), r = new THREE.Group(); g.position.set(3, 0, 2); g.rotation.y = 1; g.scale.setScalar(1.1); g.add(r); g.updateMatrixWorld(true); const B = { pelvis: {}, spine_01: {}, spine_02: {}, spine_03: {} }, R = { root: r, B }, S = {}, M = new THREE.Vector3(0.4, -0.05, 0.1); c.k(S, M, 0.3); let p = M.length(); const w0 = r.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < fps; i++) { r.position.set(0, 0, 0); g.updateMatrixWorld(true); c.f({}, R, S, 1 / fps); g.updateMatrixWorld(true); const d = r.getWorldPosition(new THREE.Vector3()).distanceTo(w0); assert(d <= p + 1e-9 && p - d < M.length() * 14 / fps + 1e-6, `一格退 ${(p - d).toFixed(3)}`); p = d; if (i / fps > 0.13) assert(d < 1e-9, '0.12 秒後要放完'); } }
    assert(/av\._fa > 0\.05 && B\.spine_01 && !av\._fpv\) reachFade/.test(real)); pass('接球改撲救：不會先縮回原地');
  }
  { // 跳舉落地：身體靠過去的量慢慢加，不會一格加上去；漏接：手臂跟碰完球一樣停住再放
    assert(/S\.gw = cl\(\(S\.gw \?\? \(air \? 0 : 1\)\) \+ \(air \? -8 : 8\) \* dt, 0, 1\)/.test(real) && /H\.multiplyScalar\(S\.gw\)/.test(real));
    const b = cut(real, 'function bumpOnBall(', '\n}\n'); assert.equal((b.match(/drop\(axis\); return;/g) || []).length, 4, '漏接的每條路都要慢慢放手'); pass('跳舉落地、漏接放手');
  }
  { // 安全網：關節一格轉太多就分幾格轉完；平常的動作一點都不改；碰球前後手臂不限；第一人稱看自己不動
    const src = cut(real, 'const CAP = ', 'export const JOINT_CAP') + cut(real, 'function jointCap(', '\n}\n') + '\n}\n', c = vm.createContext({ THREE, Math, Array }); vm.runInContext(src + 'this.f = jointCap; this.CAP = CAP;', c);
    const mk = () => { const B = {}; for (const n of [...c.CAP.arm, ...c.CAP.all]) B[n] = { quaternion: new THREE.Quaternion() }; return { B, root: { updateMatrixWorld() {} } }; }, AX = new THREE.Vector3(1, 0, 0), deg = 180 / Math.PI;
    for (const fps of [30, 60, 120]) { const av = { g: { position: { x: 0, z: 0 } } }, R = mk(), dt = 1 / fps, b = R.B.calf_l, T = new THREE.Quaternion().setFromAxisAngle(AX, 2.7); c.f(av, R, dt); let p = b.quaternion.clone(), n = 0;
      for (; n < 60 && p.angleTo(T) > 1e-3; n++) { b.quaternion.copy(T); c.f(av, R, dt); assert(p.angleTo(b.quaternion) * deg < 2201 / fps, '一格轉太多'); p = b.quaternion.clone(); } assert(n * dt < 0.11, `155 度要 0.1 秒內轉完，實際 ${(n * dt).toFixed(3)}`); }
    { const av = { g: { position: { x: 0, z: 0 } } }, R = mk(); c.f(av, R, 1 / 60); const q = new THREE.Quaternion().setFromAxisAngle(AX, 0.6); R.B.upperarm_r.quaternion.copy(q); c.f(av, R, 1 / 60); assert(R.B.upperarm_r.quaternion.equals(q), '34 度以內不動');
      const q2 = new THREE.Quaternion().setFromAxisAngle(AX, 2.5); av._spk = { on: true, t: 0.02 }; R.B.upperarm_r.quaternion.copy(q2); c.f(av, R, 1 / 60); assert(R.B.upperarm_r.quaternion.equals(q2), '碰球前後手臂不限');
      av._spk = null; av._fpv = true; R.B.calf_r.quaternion.copy(q2); c.f(av, R, 1 / 60); assert(R.B.calf_r.quaternion.equals(q2), '第一人稱不動'); av._fpv = false; c.f(av, R, 1 / 60); av._capT = 1 / 60; { const p = R.B.foot_l.quaternion.clone(); R.B.foot_l.quaternion.copy(q2); c.f(av, R, 1 / 30); assert(p.angleTo(R.B.foot_l.quaternion) * deg < 38, '剛切進隔格：只走一格的量'); } av._capT = undefined; av.g.position.x = 5; R.B.foot_r.quaternion.copy(q2); c.f(av, R, 1 / 60); assert(R.B.foot_r.quaternion.equals(q2), '瞬間換位置不補'); }
    pass('安全網：一格最多轉約 37 度，155 度 0.1 秒內轉完');
  }
  { // 分享圖：時鐘停住、一瞬間連跑 10 次，腿和軀幹也要轉到位（27-01-02 上線前審查抓到：上限變成 0，照片裡的人直直站著扣球）；平常時鐘停住還是不能動
    const src = cut(real, 'const CAP = ', 'export const JOINT_CAP') + cut(real, 'function jointCap(', '\n}\n') + '\n}\n', share = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/09-z-share.js'), 'utf8'), fd = cut(net, 'const fdt = ', '   /*'), dd = cut(net, 'const dt = Math.max(0, Math.min(0.1, (clk - (av._rt', ' rsTrue('), cp = cut(net, 'av._capT = ', ';   /*') + ';';
    const sets = share.match(/\b\w+\._rt = [^;]*;/g); assert.equal(sets.length, 3, '分享圖撥時間的地方變了，這裡要跟著看');
    const go = (set, clock) => { const c = vm.createContext({ THREE, Math, Array }); vm.runInContext(src + `let k = 0, SHARE_CLK = ${clock}; const vmWireNow = () => 5000, rpDiveK = () => 1, mid = false; this.go = (av, R, T) => { const a2 = av, dt0 = 0.033; for (let i = 0; i < 11; i++) { if (i) for (const n of ['thigh_l', 'thigh_r', 'spine_02']) if (R.B[n]) R.B[n].quaternion.copy(T); { const dt = dt0; ${set} } const clk = vmWireNow(); ${fd} ${dd} ${cp} jointCap(av, R, dt); } return R.B; }; this.CAP = CAP;`, c);
      const B = {}; for (const n of [...c.CAP.arm, ...c.CAP.all]) B[n] = { quaternion: new THREE.Quaternion() }; assert(B.thigh_l && B.spine_02); const T = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.8); c.go({ g: { position: { x: 0, z: 0 } }, _rsFt: 5000 }, { B, root: { updateMatrixWorld() {} } }, T); return Math.max(B.thigh_l.quaternion.angleTo(T), B.spine_02.quaternion.angleTo(T)) * 180 / Math.PI; };
    sets.forEach((q, i) => { const left = go(q, i < 2 ? 4000 : 'null'); assert(left < 1, `分享圖第 ${i + 1} 處：還差 ${left.toFixed(0)} 度沒轉到`); });
    assert(go('av._rt = vmWireNow() - 33;', 'null') > 100, '（證明檢查有用）比賽中沒過時間就不能轉'); pass('分享圖：一瞬間連跑，腿和軀幹照樣擺到位');
  }
  { // 分享圖：接球的蹲低和手臂、撲救趴出去，是照過了多久慢慢到位的 → 一瞬間連跑時也要照錄影的間隔算（27-01-02 接球圖站直、手垂著）
    const share = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/09-z-share.js'), 'utf8'), sets = share.match(/\bav\._t = vmWireNow\(\) - [^;]*;/g) || []; assert.equal(sets.length, 3, '分享圖每個擺姿勢的地方都要撥 av._t');
    const td = cut(net, 'const now = vmWireNow(), dt = Math.max(0.001', ' av._t = now;') + ' av._t = now;', Sf = cut(net, 'const S = (x, y, j) => {', ' return x; };') + ' return x; };', fa = cut(net, 'av._fa = (av._fa || 0) + (fT', '\n');
    const go = new Function('set', 'n', `const av = { _t: 5000 }, vmWireNow = () => 5000, rpDiveK = () => 1, P = { touch: 'bump' }, SV = new Float32Array(16), fT = 1; let x = 0; for (let i = 0; i < n; i++) { const dt0 = 1 / 30; { const dt = dt0; eval(set); } ${td} ${Sf} x = S(x, 1, 0); ${fa} } return [x, av._fa];`);
    for (const q of sets) { const [x, f] = go(q, 10); assert(x > 0.9 && x < 1.1, `接球姿勢只走了 ${(x * 100).toFixed(0)}%`); assert(f > 0.9, `撲救只趴了 ${(f * 100).toFixed(0)}%`); }
    assert(go('', 10)[0] < 0.1, '（證明檢查有用）沒撥時間就幾乎不動'); pass('分享圖：接球蹲得下去、撲救趴得出去');
  }
  { // 扣完落地：快到地面時膝蓋先伸直；空中姿勢晚收掉時腿先照站著踩
    const L = cut(net, '  { const y = Math.max(0, av.body.position.y), vy', '\n  B.ankle'), f = new Function('av', 'B', 'air', 'F', 'DK', 'dt', 'clamp', L), cl = (v, a, b) => Math.max(a, Math.min(b, v));
    for (const fps of [30, 60, 120]) { const av = { body: { position: { y: 0 } } }, B = { kn: [1.83, 1.83], hip: [-0.66, -0.66] }; let t = 0.45, v0 = 4.4, y = 1, p = 1.83; for (; y > 0.05; t += 1 / fps) { y = v0 * t - 4.9 * t * t; av.body.position.y = Math.max(0, y); f(av, B, y > 0.05, null, null, 1 / fps, cl); assert(p - B.kn[0] < 0.8, '伸腿也不能一格甩'); p = B.kn[0]; } assert(B.kn[0] < 0.75, `${fps} 張：碰地時膝蓋還彎 ${(B.kn[0] * 57.3).toFixed(0)} 度`); }
    { const av = { body: { position: { y: 1 } } }, B = { kn: [1.83, 1.83], hip: [-0.66, -0.66] }; for (let i = 0; i < 10; i++) { av.body.position.y = 0.5 + i * 0.05; f(av, B, true, null, null, 1 / 60, cl); } assert.equal(B.kn[0], 1.83, '往上跳的時候照舊勾著'); }
    assert(/now - av\._airAt < 350 && \(P\.gait \?\? 1\) < 0\.3/.test(net)); pass('扣完落地：腿先伸下去，不會跪一格');
  }
  { // 手從網子上面落下來：人慢慢被推開，不會一格彈開；低過 15 公分以後照舊完全不穿網
    const src = cut(real, 'const NET_PTS = ', '\n') + '\n' + cut(real, 'const NET_RAMP', '\nfunction neckStep('), c = vm.createContext({ THREE, Math, V1: new THREE.Vector3(), V2: new THREE.Vector3(), V3N: new THREE.Vector3(), wpos: (o, v = new THREE.Vector3()) => o.getWorldPosition(v), OBST: () => [[-4.5, 0, 4.5, 0, 2.43]] }); vm.runInContext(src + ';this.f = netPush;', c);
    const g = new THREE.Group(); g.position.set(0, 0, 0.4); const root = new THREE.Group(), pelvis = new THREE.Object3D(), hand = new THREE.Object3D(); g.add(root); root.add(pelvis, hand); let p0 = 0, big = 0, last = 0;
    for (let y = 2.6; y > 2.0; y -= 0.07) { root.position.set(0, 0, 0); pelvis.position.set(0, 1.2, 0); hand.position.set(0, y, -0.38); g.updateMatrixWorld(true); c.f({ B: { pelvis, hand_r: hand }, root }, g, 1); big = Math.max(big, Math.abs(root.position.z - p0)); p0 = last = root.position.z; }
    assert(big < 0.045 && last > 0.075, `一格推 ${(big * 100).toFixed(1)} 公分、最後推 ${(last * 100).toFixed(1)}`); pass('攔網落下：慢慢離開網子，不會一格彈開');
  }
})().catch((e) => { console.error(e); process.exit(1); });
