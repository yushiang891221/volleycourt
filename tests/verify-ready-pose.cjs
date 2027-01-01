// 樣板一球第一段：等球的預備姿勢、落地沉一下（07-z-ready.js、js/avatar-ready.js）
const fs = require('fs'), path = require('path'), assert = require('assert');
const rf = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = rf('src/gym/game/07-z-ready.js'), life = rf('src/gym/game/07-z-life.js'), real = rf('js/avatar-real.js');
function make(sample) {
  const W = { phone: true, now: 0, LIFE: { bs: 1 }, RP: { on: false }, VM: { on: true, phase: 'rally', ball: null, team: [['p'], []] }, who: null, TP: { av: null }, FPBODY: { act: false }, AVP: { idle: { n: 'idle' }, ready: { n: 'ready' } }, balls: [] };
  Object.assign(W, { lite: 0, camera: { position: { x: 0, z: 0 } } });
  new Function('W', 'VBSettings', 'performance', `const { LIFE, RP, VM, TP, FPBODY, AVP, balls, camera } = W, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lifeEase = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, vmL = (x, z) => [x, z], emoTossed = () => W.toss, emoAvOf = () => W.who, avMix = (a, b, t) => ({ mix: t });\n${src.replace(/typeof gameLite === 'number' && gameLite/, 'W.lite').replace(/PHONE_VIEW/g, 'W.phone')}`)(W, sample == null ? undefined : { sample }, { now: () => W.now });
  return W;
}
const av = (o) => ({ real: {}, g: { position: { x: 2, z: 0 } }, ...o });
const run = (W, a, sec, P = W.AVP.idle, sp = 0, air = false) => { let q; if (!a.out) W.who = a; W.LIFE.rT = undefined; for (let i = 0; i < sec * 60; i++) { W.now += 1000 / 60; q = W.LIFE.ready(a, P, sp, air); } return q; };
// 開關關著（正式站、伺服器）：什麼都沒有
assert.equal(make(false).LIFE.ready, undefined); assert.equal(make(null).LIFE.ready, undefined);
assert.match(life, /if \(LIFE\.ready\) P = LIFE\.ready\(/); assert.match(real, /if \(globalThis\.VBSettings\?\.sample\) import\('\.\/avatar-ready\.js'\)/, '開關開著才下載'); assert.match(real, /if \(readyStep\) readyStep\(av, R, dt, gesKit\);/);
const other0 = { n: 'bump' };
const W = make(true), ball = { m: { position: { x: 3, y: 4, z: 0 }, visible: true } }; W.balls.push(ball); W.VM.ball = ball;
// 來回中：站著的人 1 秒內壓低、看球；跑起來放開
let a = av(), P = run(W, a, 1); assert(P.rest && P.mix > 0.7 && P.mix < 0.95, '等球要壓低 ' + P.mix); assert.equal(a._rd.look, ball.m.position); assert.equal(a._rd.w, 1);
P = run(W, a, 0.6, W.AVP.idle, 4); assert((P.mix || 0) < 0.05 && a._rd.w < 0.05, '跑起來要放開');
// 場邊看球的人：照舊站著
assert.equal(run(W, av({ out: 1 }), 1), W.AVP.idle);
// 正在做別的動作（扣、舉、接）：姿勢原樣
const other = { n: 'spike' }; assert.equal(run(W, a, 0.2, other), other); assert.equal(a._rd.w, 0);
// 死球：站回來；拿著球要發球的人照舊
a = av(); run(W, a, 1); W.VM.phase = 'dead'; P = run(W, a, 1); assert(!(P.mix > 0.05)); W.VM.phase = 'serve'; P = run(W, av({ _held: { visible: true } }), 1); assert.equal(P, W.AVP.idle); W.VM.phase = 'rally';
// 站姿（27-01-02）：死球站定才有、每人不同；自己一動、別人一拋球、要做動作，當格就放掉；吹哨前後每個人先後壓低
{ const w = make(true), q = { m: { position: { x: 3, y: 4, z: 0 }, visible: true } }; w.balls.push(q); w.VM.ball = q; w.VM.phase = 'dead'; const many = Array.from({ length: 12 }, () => av()), kinds = new Set();
  for (const m of many) { P = run(w, m, 0.6); assert(m._rd.sd && P.rest && P.hab, '死球要有站姿'); assert(m._rd.sd.k !== 3 || m !== w.TP.av); kinds.add(m._rd.sd.k + '/' + m._rd.sd.s); } assert(kinds.size >= 4, '站法要有差別 ' + [...kinds]);
  let m = many[0]; const s0 = m._rd.sd; run(w, m, 6); assert.notEqual(m._rd.sd, s0, '隔幾秒會換'); w.who = m; w.now += 16; assert.equal(w.LIFE.ready(m, w.AVP.idle, 1, false), w.AVP.idle); assert.equal(m._rd.sd, null, '一動就放掉'); assert.equal(m._rd.dn, 16);
  run(w, m, 0.6); assert(m._rd.sd); w.now += 16; assert.equal(w.LIFE.ready(m, other0, 0, false), other0); assert.equal(m._rd.sd, null, '做動作就放掉');
  w.TP.av = m; run(w, m, 0.6); assert.equal(m._rd.sd, null, '自己剛停下來先不擺'); run(w, m, 0.6); assert(m._rd.sd); w.TP.av = null;
  w.VM.phase = 'serve'; w.VM.whT = w.now + 2500; run(w, m, 1); assert(m._rd.sd, '吹哨前還是放鬆站著'); w.toss = true; run(w, m, 0.02); assert.equal(m._rd.sd, null, '球一拋就準備'); assert.equal(m._rd.dn, 16); w.toss = false; run(w, m, 2.2); assert.equal(m._rd.sd, null, '吹哨後準備好'); w.VM.phase = 'rally'; run(w, m, 1); assert.equal(m._rd.sd, null, '來回中沒有'); }
// 落地：跳一次算一次，跳越久越重；撲救不算
a = av(); run(W, a, 0.3, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 1); const k1 = a._rd.k; run(W, a, 0.7, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 2); assert(a._rd.k > k1); a.fall = {}; run(W, a, 0.5, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 2);
// 練習（沒開比賽）：球朝我飛來才壓低，飛走、在地上就站著
W.VM.on = false; ball.m.position.x = 10; ball.v = { x: -8, z: 0 }; P = run(W, av(), 1); assert(P.mix > 0.7, '練習：球飛過來要壓低'); ball.v.x = 8; assert(!(run(W, av(), 1).mix > 0.05)); ball.v.x = -8; ball.m.position.y = 0.1; assert(!(run(W, av(), 1).mix > 0.05)); ball.m.position.y = 4; ball.m.position.x = 3; W.VM.on = true;
// 第一人稱看自己：不動
a = av({ _fpv: true }); assert.equal(run(W, a, 1), W.AVP.idle); assert.equal(a._rd, null);
// 慢手機（已經自動降畫質）：離鏡頭 8 公尺外又離球遠的人只蹲低；近的、球附近的照做；邊界上不會來回切；落地照算
{ const far = () => av({ g: { position: { x: 14, z: 0 } } }); assert(src.includes("typeof gameLite === 'number' && gameLite >= 1"));
  a = far(); run(W, a, 1); assert.equal(a._rd.w, 1, '沒降畫質：遠的也照做'); W.lite = 1; P = run(W, a, 0.5); assert.equal(a._rd.w, 0); assert.equal(a._rd.look, null); assert(P.mix > 0.7, '遠的還是蹲低');
  a.g.position.x = 7.5; ball.m.position.x = 2; run(W, a, 0.1); assert.equal(a._rd.w, 0, '7～8 公尺之間不切'); a.g.position.x = 6.5; run(W, a, 0.1); assert.equal(a._rd.w, 1); a.g.position.x = 7.5; run(W, a, 0.1); assert.equal(a._rd.w, 1);
  a = far(); ball.m.position.x = 13; run(W, a, 1); assert.equal(a._rd.w, 1, '球附近的照做'); ball.m.position.x = 3; run(W, a, 0.3, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 1, '遠的落地照算'); W.lite = 0; }
// 重播：慢動作跟著慢、暫停就停
W.RP.on = true; W.RP.playing = true; W.RP.speed = 0.3; W.RP.ballsM = new Map([[1, { visible: true, position: ball.m.position }]]); a = av(); run(W, a, 2); assert.equal(a._rd.s, 0.3); assert(a._rd.w > 0.8, '重播也要壓低'); W.RP.playing = false; run(W, a, 0.1); assert.equal(a._rd.s, 0);
// 省計算（12-29）：手機上站著沒事、離球遠的人才能隔張算（07-net.js realSync）；有在動、球快到、自己、電腦、練習都照舊每張算
{ const w = make(true), q = { m: { position: { x: 9, y: 4, z: 0 } }, v: { x: 0, z: 0 } }; w.balls.push(q); w.VM.ball = q; const m = av(), C = w.LIFE.calm; run(w, m, 0.4); assert(!C(m), '剛開始先每張算'); run(w, m, 0.4); assert(C(m), '站著沒事、離球 7 公尺：可以隔張');
  q.v.x = -6; assert(!C(m), '球 0.6 秒後會到'); q.v.x = 0; q.m.position.x = 6; assert(!C(m), '離球 4 公尺'); q.m.position.x = 9;
  w.TP.av = m; assert(!C(m), '自己'); w.TP.av = null; w.phone = false; assert(!C(m), '電腦不變'); w.phone = true; w.VM.on = false; assert(!C(m), '練習不變'); w.VM.on = true; assert(C(m));
  for (const [k, v] of [['_turn', 1.2], ['_rx', {}], ['_spl', 1], ['_hi5', {}], ['_bonkd', {}], ['_ges', {}]]) { m[k] = v; run(w, m, 0.02); assert(!C(m), k + ' 要每張算'); m[k] = null; run(w, m, 0.4); assert(!C(m), k + ' 剛做完還要每張算'); run(w, m, 0.4); assert(C(m), k); }
  for (const go of [() => run(w, m, 0.1, w.AVP.idle, 2), () => run(w, m, 0.3, other, 0, true), () => run(w, m, 0.1, other)]) { go(); assert(!C(m), '跑、跳、做動作要每張算'); run(w, m, 0.5); assert(!C(m), '剛停、剛落地還要每張算'); run(w, m, 0.3); assert(C(m)); }
  assert(!C(av()), '沒有等球姿勢的人'); assert.equal(make(false).LIFE.calm, undefined, '開關關著沒有'); assert.match(rf('src/gym/game/07-net.js'), /const lod = [^;]*!RP\.on/, '重播一律每張算'); }
// 省計算（12-29）：站著等球時姿勢物件重複用，不用每人每張重做一份
{ const w = make(true), q = { m: { position: { x: 3, y: 4, z: 0 } } }; w.balls.push(q); w.VM.ball = q; const m = av(); run(w, m, 3); assert.equal(run(w, m, 0.05), run(w, m, 0.05), '壓低程度沒變要用同一份姿勢'); }
// 動作檔：只有上半身、夠小
const J = JSON.parse(rf('assets/anim/ready.json')); assert.equal(J.bones.length, 11); assert(!J.bones.some(b => /thigh|calf|foot|pelvis|head/.test(b))); assert(rf('assets/anim/ready.json').length < 40000);
for (const [k, c] of Object.entries(J.clips)) { assert.equal(c.q.length, c.n * 44, k); assert.equal(c.h.length, c.n * 2, k); }
// 省計算：上半身每格動捕算一次、中間補順 → 跟直接照動捕算的一樣，換格時不跳
(async () => {
  const os = require('os'), { pathToFileURL } = require('url'), three = pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ready-'));
  try {
    fs.writeFileSync(path.join(dir, 'r.mjs'), rf('js/avatar-ready.js').replace("from 'three'", `from '${three}'`)); const f0 = globalThis.fetch; globalThis.fetch = async () => ({ json: async () => JSON.parse(rf('assets/anim/ready.json')) });
    const T = await import(three), M = await import(pathToFileURL(path.join(dir, 'r.mjs')).href); await M.loadReady(); globalThis.fetch = f0;
    const Q = () => new T.Quaternion(), N = J.bones, PAR = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' };
    for (const s of ['l', 'r']) Object.assign(PAR, { ['clavicle_' + s]: 'spine_03', ['upperarm_' + s]: 'clavicle_' + s, ['lowerarm_' + s]: 'upperarm_' + s, ['hand_' + s]: 'lowerarm_' + s, ['thigh_' + s]: 'pelvis', ['calf_' + s]: 'thigh_' + s, ['foot_' + s]: 'calf_' + s, ['ball_' + s]: 'foot_' + s });
    const at = (k, t, j) => { const c = J.clips[k], n = c.n, i = Math.floor(t), a = t - i, p = ((i % n) + n) % n, q = (p + 1) % n, g = (r) => Q().fromArray(c.q.slice((r * 11 + j) * 4, (r * 11 + j) * 4 + 4)), A = g(p), B = g(q), s = A.dot(B) < 0 ? -1 : 1; return Q().set(A.x * (1 - a) + B.x * a * s, A.y * (1 - a) + B.y * a * s, A.z * (1 - a) + B.z * a * s, A.w * (1 - a) + B.w * a * s); };
    for (const r of [0.1, 0.45, 0.9]) for (const fps of [30, 60, 144]) {
      const g = new T.Group(), root = new T.Group(), B = {}, C = {}; g.add(root); g.rotation.y = 0.7; g.position.set(2, 0, 1); B.pelvis = new T.Object3D(); root.add(B.pelvis); B.pelvis.position.y = 0.95;
      for (const n in PAR) { const b = B[n] = new T.Object3D(); b.name = n; B[PAR[n]].add(b); b.position.set(/_l$/.test(n) ? 0.08 : /_r$/.test(n) ? -0.08 : 0, /thigh|calf|foot|ball/.test(n) ? (n.startsWith('ball') ? -0.05 : n.startsWith('thigh') ? -0.03 : -0.43) : 0.12, n.startsWith('ball') ? 0.12 : 0); } for (const n in B) C[n] = Q().setFromEuler(new T.Euler(0.2, 0.1 * n.length, -0.3));
      const a = { g, _step: true, _rd: { w: 1, s: 1, sp: 0, look: null, n: 0, k: 0, r } }, R = { B, root, ds: 1, T: { C, hip0: 0.95, footR: {} } }, base = Object.values(B).map((b) => [b, b.quaternion.clone()]); let t = r * 9, prev = null, worst = 0, jump = 0; const w0 = root.position.clone();
      for (let i = 0; i < fps * 8; i++) { root.position.copy(w0); for (const [b, q] of base) b.quaternion.copy(q); g.updateMatrixWorld(true); M.readyStep(a, R, 1 / fps); t += (1 / fps) * (0.85 + 0.3 * r); if (i < fps * 2) continue; g.updateMatrixWorld(true);
        const G = g.getWorldQuaternion(Q()).invert(), m = 0.35 + 0.5 * r, now = N.map((n, j) => { const A = at('a', t * 15, j), D = at('b', t * 15 + Math.round(45 * r), j), s = A.dot(D) < 0 ? -1 : 1, W = Q().set(A.x * m + D.x * (1 - m) * s, A.y * m + D.y * (1 - m) * s, A.z * m + D.z * (1 - m) * s, A.w * m + D.w * (1 - m) * s).normalize().multiply(C[n]), h = G.clone().multiply(B[n].getWorldQuaternion(Q())); worst = Math.max(worst, h.angleTo(W)); return h; });
        if (prev) now.forEach((h, j) => { jump = Math.max(jump, h.angleTo(prev[j]) * fps); }); prev = now; }
      assert(worst * 57.3 < 0.3, `跟動捕差 ${(worst * 57.3).toFixed(2)} 度（習慣 ${r}、${fps} 張）`); assert(jump < 3, `一格轉太多 ${jump.toFixed(2)}`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('等球預備、落地沉一下：開關關著沒有、跑起來放開、碰球照舊、重播慢動作跟著慢');
})().catch((e) => { console.error(e); process.exit(1); });
