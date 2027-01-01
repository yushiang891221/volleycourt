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
    assert(/R\.fsT = av\._fOn \? \(R\.fsT \|\| 0\) \+ dt : 0;/.test(moc) && /armLimit\(av, R, dt, R\.fsT < 0\.16\)/.test(moc)); pass('別人撲救：手臂限速看這個畫面撲了多久');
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
})().catch((e) => { console.error(e); process.exit(1); });
