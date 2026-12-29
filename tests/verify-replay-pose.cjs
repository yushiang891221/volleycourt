'use strict';
// 12-29 樣板一球「重播照當下的紀錄播，不再猜」（src/gym/game/09-y-replay-pose.js）：原樣抽出來跑，不開瀏覽器
//   1. 錄到的那一格，重播擺出來的骨架、位置跟當下一樣  2. 兩格中間順順接過去，不會一折一折、也不會甩過頭
//   3. 遠處隔幾格才算一次的人也記得到  4. 換一段、瞬間移動不接  5. 碰球那一格一定錄、舉球停在手上的球照畫面上的位置記  6. 開關關著完全不記、不擺
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), src = read('src/gym/game/09-y-replay-pose.js');
  const make = (sample, phone = false, code = src) => {
    const c = vm.createContext({ THREE, Math, Map, Int16Array, Number, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), VBSettings: { sample }, now: 0, frameNo: 0, frameT: 0, vmWireNow: () => c.frameT, performance: { now: () => c.now }, HL: { touch: [], mine: [] }, RP: { on: false, t: 0, hl: null }, TP: { av: null }, NET: { peers: new Map() }, VM: { ai: new Map() }, VB: {}, walk: {}, balls: [], hlSeg: () => c.seg, PHONE_VIEW: phone });
    vm.runInContext(code + '\nglobalThis.X = { RPZ, rpzTouch, rpzMark, rpzTake, rpzEnd, rpzFind, rpzApply, rpzTrim };', c); return c;
  };
  const N = 24, avatar = () => { const g = new THREE.Group(), o = new THREE.Group(), bones = []; g.add(o); let p = o; for (let i = 0; i < N; i++) { const b = new THREE.Bone(); b.position.set(0, 0.08, 0); p.add(b); bones.push(b); if (i % 6 !== 5) p = b; else p = o; } return { g, real: { root: o, skel: { bones } } }; };
  // 當下的動作：每根骨頭照時間轉，人也在走、在跳
  const pose = (av, t) => { av.real.skel.bones.forEach((b, i) => b.quaternion.setFromEuler(new THREE.Euler(Math.sin(t * 5 + i) * 0.6, Math.cos(t * 4 + i * 2) * 0.5, Math.sin(t * 6 - i) * 0.4))); av.real.root.position.set(0.05 * Math.sin(t * 5), 0.4 * Math.max(0, Math.sin(t * 4)), 0); av.g.position.set(t * 2, 0, 1); av.g.rotation.y = t; av.g.updateMatrixWorld(true); };
  const tips = (av) => av.real.skel.bones.map((b) => av.g.worldToLocal(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)));
  const diff = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
  const record = (c, every = 1, sec = 2, rec = 2) => {   // 60 張、每 rec 格錄一次；every＝這個人幾格才算一次
    const av = avatar(), F = []; c.TP.av = av;
    for (let n = 0; n < sec * 60; n++) { c.now = c.frameT = n * 1000 / 60; c.frameNo = n; const t = c.now / 1000; if (n % rec === 0) { const f = { t, b: [], p: [['me', t * 2, 1, 0, t - Math.PI, 0, '', '', null, 0, -1, null]] }; F.push(f); c.X.rpzMark(f, () => 0); } c.now += 4;   /* 錄完到畫圖中間時鐘會走（真的在跑就是這樣），不能因此漏掉 */
      if (n % every === every - 1) { pose(av, t); c.X.rpzTake(av); } c.X.rpzEnd(); }
    return F;
  };
  const play = (c, F, av, t) => { c.RP.on = true; c.RP.t = t; let i = 0; while (i < F.length - 1 && F[i + 1].t <= t) i++; c.X.rpzFind(av, F, i, 'me'); av.real.skel.bones.forEach((b) => b.quaternion.identity()); av.g.updateMatrixWorld(true); c.X.rpzApply(av); return !!av._rpz; };
  {
    const c = make(true), F = record(c), A = avatar(), L = avatar(); assert.equal(F.filter((f) => f.p[0][12]).length, F.length, '每一格都記到');
    let at = 0, mid = 0; for (const f of F.slice(3, -3)) { assert(play(c, F, A, f.t)); pose(L, f.t); at = Math.max(at, diff(tips(A), tips(L))); play(c, F, A, f.t + 1 / 60); pose(L, f.t + 1 / 60); mid = Math.max(mid, diff(tips(A), tips(L))); }
    assert(at < 0.0005, `錄到的那一格要一樣（差 ${(at * 100).toFixed(2)} 公分）`); assert(mid < 0.012 /* 起跳、落地那一瞬間速度突然變，中間那格最多差 1 公分 */, `兩格中間（差 ${(mid * 100).toFixed(2)} 公分）`);
    // 四分之一慢動作：手腳每格移動要平均，不能一折一折（上一格和這一格的速度差）
    let kink = 0, v0 = null, p0 = null; for (let t = 0.5; t < 1.2; t += 1 / 240) { play(c, F, A, t); const p = tips(A)[5]; if (p0) { const v = p.clone().sub(p0).multiplyScalar(240); if (v0) kink = Math.max(kink, v.distanceTo(v0)); v0 = v; } p0 = p; } assert(kink < 0.25, `慢動作要順（每格速度差 ${kink.toFixed(2)}）`);
    console.log(`錄到的那一格差 ${(at * 100).toFixed(2)} 公分、兩格中間 ${(mid * 100).toFixed(2)} 公分、慢動作速度差 ${kink.toFixed(2)}`);
  }
  for (const every of [2, 3, 6]) {   // 遠處、畫面外的人
    const c = make(true), F = record(c, every), A = avatar(), L = avatar(); let m = 0, miss = 0; for (let t = 0.4; t < 1.6; t += 1 / 60) { if (!play(c, F, A, t)) { miss++; continue; } pose(L, t); m = Math.max(m, diff(tips(A), tips(L))); }
    assert.equal(miss, 0, `每 ${every} 格算一次的人不能漏記`); assert(m < 0.1, `每 ${every} 格算一次（差 ${(m * 100).toFixed(1)} 公分）`);
  }
  {   // 12-29 手機省計算：安靜、離球遠的人一秒約記 15 次；自己、碰球、撲救、在空中、剛做完的、球在附近或快飛到的照舊每格記
    const go = (o = {}) => { const c = make(true, !o.pc), av = avatar(), id = 'p1', F = [], ev = o.every || 1; Object.assign(av, o.av); const B = { m: { position: new THREE.Vector3() }, v: new THREE.Vector3(o.come ? -14 : 0, 0, 0) }; c.VM.ball = o.none ? null : B; if (o.me) c.TP.av = av; else c.NET.peers.set(id, { av });
      for (let n = 0; n < 120; n++) { c.now = c.frameT = n * 1000 / 60; c.frameNo = n; const t = c.now / 1000; if (n % 2 === 0) { const f = { t, b: [], p: [[o.me ? 'me' : id, t * 2, 1, o.y || 0, t - Math.PI, 0, '', '', null, 0, -1, null]] }; F.push(f); c.X.rpzMark(f, () => 0); } c.now += 4;
        if (o.till) av._tk = t < o.till ? 'spike' : ''; B.m.position.set(t * 2 + (o.near ? 3 : o.come ? 9 : 12), 2, 1); if (n % ev === ev - 1) { pose(av, t); c.X.rpzTake(av); } c.X.rpzEnd(); } return { c, F, G: F.filter((f) => f.p[0][12]) }; };
    assert.equal(go().G.length, 30, '安靜的人一秒記 15 次'); assert.equal(go({ none: 1 }).G.length, 30, '等發球、死球沒有球：安靜的人也一秒記 15 次');
    for (const [k, o] of Object.entries({ 電腦: { pc: 1 }, 自己: { me: 1 }, 離球近: { near: 1 }, 球快飛到: { come: 1 }, 正在碰球: { av: { _tk: 'spike' } }, 撲救: { av: { _db: {}, _dbw: 1 } }, 在空中: { y: 0.3 }, 發球的人: { none: 1, av: { _srvBall: {} } } })) assert.equal(go(o).G.length, 60, `${k}要每一格都記`);
    { const G = go({ till: 1 }).F.filter((f) => f.t > 0.95 && f.t < 1.55); assert(G.every((f) => f.p[0][12]), '剛碰完球 0.6 秒內要每一格都記'); }
    for (const every of [1, 2, 3, 4, 5, 6]) {   // 隔著記＋本來就隔幾格才算一次：不能漏、記到的都是自己那一份
      const { c, F, G } = go({ every }), A = avatar(), L = avatar(); let m = 0; assert.equal(new Set(G.map((f) => f.p[0][12].q)).size, G.length, '每一格的骨架各自一份');
      for (let t = 0.4; t < 1.6; t += 1 / 60) { c.RP.on = true; c.RP.t = t; let i = 0; while (i < F.length - 1 && F[i + 1].t <= t) i++; c.X.rpzFind(A, F, i, 'p1'); assert(A._rpz, `每 ${every} 格算一次又隔著記，不能漏記`); A.real.skel.bones.forEach((b) => b.quaternion.identity()); A.g.updateMatrixWorld(true); c.X.rpzApply(A); pose(L, t); m = Math.max(m, diff(tips(A), tips(L))); }
      assert(m < (every === 1 ? 0.02 : 0.1), `遠處安靜的人每 ${every} 格算一次：差 ${(m * 100).toFixed(2)} 公分`); console.log(`遠處安靜的人，每 ${every} 格算一次：最多差 ${(m * 100).toFixed(2)} 公分`);
    }
  }
  {   // 12-29 備用開關（RPZ_PHONE）：現在手機照常記；改成 false 時手機完全不記、不擺、不多錄，電腦照記
    const K = 'const RPZ_PHONE = true;', off = src.replace(K, 'const RPZ_PHONE = false;'); assert(src.includes(K), '手機現在要照常記骨架');
    for (const [name, phone, code, want] of [['手機照常', true, src, true], ['手機關掉', true, off, false], ['電腦（手機關掉時）', false, off, true]]) { const c = make(true, phone, code), F = record(c), A = avatar(); c.HL.touch.push({}); assert.equal(c.X.rpzTouch(), want, name); assert.equal(F.some((f) => f.p[0][12]), want, name); assert.equal(play(c, F, A, 1), want, name); }
  }
  {   // 換一段、瞬間移動
    const c = make(true), F = record(c), A = avatar(); c.RP.hl = {}; c.seg = { t0: 0.5, t1: 1 }; play(c, F, A, 1); assert(A._rpz.h3.t <= 1.0001 && A._rpz.h2.t <= 1.0001, '不能拿到下一段的骨架'); play(c, F, A, 0.5); assert(A._rpz.h0.t >= 0.4999, '不能拿到上一段的骨架');
    c.RP.hl = null; const k = F.findIndex((f) => f.t > 1); for (const f of F.slice(k)) f.p[0][1] += 5; play(c, F, A, F[k].t - 0.01); assert(A._rpz.h2 === A._rpz.h1, '瞬間移動不能接過去');
  }
  {   // 碰球那一格、球的位置
    const c = make(true); assert.equal(c.X.rpzTouch(), false); c.HL.touch.push({ t: 1 }); assert.equal(c.X.rpzTouch(), true, '剛碰到球要多錄一格'); assert.equal(c.X.rpzTouch(), false, '同一下只多錄一次');
    const m = { position: new THREE.Vector3(1, 2, 3) }, f = { t: 0, b: [[7, 0, 0, 0, 0, 0, 0]], p: [] }; c.balls.push({ m }); c.X.rpzMark(f, () => 7); c.now += 5; c.X.rpzEnd(); assert.deepEqual([...f.b[0].slice(1, 4)], [1, 2, 3], '球要記畫面上畫的位置（錄完到畫圖過了 5 毫秒也一樣）');
    const f2 = { t: 0, b: [[7, 0, 0, 0, 0, 0, 0]], p: [] }; c.X.rpzMark(f2, () => 7); c.frameNo++; c.X.rpzEnd(); assert.deepEqual([...f2.b[0].slice(1, 4)], [0, 0, 0], '這一張沒畫、下一張才畫：不能拿下一張的球來補');
    const av = avatar(), row = ['me', 0, 0, 0, 0, 0, '', '', null, 0, -1, null], row2 = [...row]; c.TP.av = av; av.g.position.set(3, 0, 4); av.g.rotation.y = 1;
    c.X.rpzMark({ t: 0, b: [], p: [row] }, () => 0); c.now += 5; c.X.rpzTake(av); assert.deepEqual([row[1], row[2], row[12].d], [3, 4, 0], '同一張：人的位置用畫面上的、時間不差'); assert(Math.abs(row[4] - (1 - Math.PI)) < 1e-9);
    c.X.rpzMark({ t: 0, b: [], p: [row2] }, () => 0); c.frameNo++; c.frameT += 16; c.now += 30; c.X.rpzTake(av); assert.equal(row2[1], 0, '下一張才算到：位置不動'); assert(Math.abs(row2[12].d - 0.016) < 1e-9, '下一張才算到：晚幾秒照畫面的時間算');
    c.HL.mine = Array.from({ length: 14 }, () => ({ frames: [{ p: [[...Array(12).fill(0), {}]] }] })); c.X.rpzTrim(); assert.equal(c.HL.mine.filter((x) => x.frames[0].p[0].length > 12).length, 10, '只留最新幾球的骨架');
  }
  { const c = make(false), F = record(c); assert(F.every((f) => f.p[0].length === 12), '開關關著不能多記'); assert.equal(play(c, F, avatar(), 0.5), false, '開關關著不能擺'); c.HL.touch.push({}); assert.equal(c.X.rpzTouch(), false, '開關關著不多錄'); }
  // 接在哪裡：真人模型算完之後、第一人稱藏頭之前
  { const n = read('src/gym/game/07-net.js'), a = n.indexOf('try { driveReal(av, dt);'), b = n.indexOf('rpzApply(av)', a), e = n.indexOf('fpbAfter(av)', a); assert(a > 0 && b > a && e > b, '錄骨架要在模型算完之後、第一人稱改身體之前'); assert(n.includes("rpzEnd();\n  footShDone()") || n.includes("rpzEnd();\r\n  footShDone()")); }
  console.log('PASS 重播照當下的骨架播');
})().catch((e) => { console.error(e); process.exit(1); });
