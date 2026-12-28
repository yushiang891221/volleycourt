'use strict';
// 12-29 樣板一球「第一人稱看得到手碰球」（src/gym/game/11-z-fp-touch.js）：原樣抽出來跑，不開瀏覽器
//   1. 扣球停那一下：頭往前衝 60 公分，球照樣停在眼前、手跟著球  2. 停完順順接回真正的位置、記給重播的是原本的位置  3. 球本來就在頭後面的不動
//   4. 手肘離眼睛太近會轉開、手的位置不變  5. 舉球時手在眼睛後面，鏡頭往後退（最多 20 公分）  6. 開關關著完全不動
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), V = (...a) => new THREE.Vector3(...a);
  const vc = read('src/gym/game/11-volley-control.js'), back = vc.match(/^const hsBack = .*$/m)[0];
  const make = (sample) => {
    const c = vm.createContext({ THREE, Math, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), VBSettings: { sample }, now: 1000, performance: { now: () => c.now }, camera: { position: V() }, walk: { yaw: 0, air: {}, swing: {} }, FPBODY: { setT: -1e9 }, HSTOP: { list: [], saved: null }, FP_HIT: { fx: [] }, MFX: { list: [], a: { setXYZ() {} } } });
    vm.runInContext(back + '\n' + read('src/gym/game/11-z-fp-touch.js') + '\nglobalThis.X = { FPT, fptAfter, fptSetBack, fptElbow, hsBack };', c); return c;
  };
  // 往 -z 看（yaw 0）。右肩在眼睛右下後方
  const body = (eye) => { const B = {}, r = new THREE.Group(); for (const [s, x] of [['l', -0.17], ['r', 0.17]]) { const u = new THREE.Bone(), l = new THREE.Bone(), h = new THREE.Bone(); u.position.set(eye.x + x, eye.y - 0.15, eye.z + 0.1); l.position.set(0, 0.28, 0); h.position.set(0, 0.26, 0); u.add(l); l.add(h); r.add(u); B['upperarm_' + s] = u; B['lowerarm_' + s] = l; B['hand_' + s] = h; u.rotation.x = -0.7; l.rotation.x = -0.4; } r.updateMatrixWorld(true); return B; };
  const at = (o) => V().setFromMatrixPosition(o.matrixWorld);
  const spike = (sample, ballZ) => {   // 碰球那一格起，眼睛往前衝；球停 80 毫秒、再 50 毫秒追回
    const c = make(sample), eye = V(0, 3, 0), m = { position: V(0.05, 3.14, ballZ), updateMatrixWorld() {} }, b = { m, mine: true, mineT: 1000 }, h = { b, p: m.position.clone(), t0: 1000, hold: 80, cu: 50 }, real = m.position.clone(), out = [];
    c.camera.position.copy(eye); c.X.fptAfter({ real: { skW: 1 } }, body(eye)); c.HSTOP.list.push(h);
    for (let i = 0; i < 9; i++) {
      c.now = 1000 + i * 16.67; eye.z = -0.6 * Math.min(1, (i + 1) / 5); eye.y = 3 + 0.02 * (i % 2); c.camera.position.copy(eye); if (i) real.z -= 0.19;
      const B = body(eye), T = h.p.clone().add(V(0.1, 0.02, 0.12)); for (let k = 0; k < 2; k++) { const s0 = at(B.upperarm_r), q = new THREE.Quaternion().setFromUnitVectors(at(B.hand_r).sub(s0).normalize(), T.clone().sub(s0).normalize()); B.upperarm_r.quaternion.premultiply(q); B.upperarm_r.updateMatrixWorld(true); } /* 遊戲裡手一直貼著停住的球 */ const on = c.now - 1000 < 130; m.position.lerpVectors(h.p, real, c.X.hsBack(h, c.now)); const raw = m.position.clone(), d0 = at(B.hand_r).sub(m.position); c.HSTOP.saved = on ? [[m, real.clone()]] : null; if (!on) c.HSTOP.list.length = 0;
      c.X.fptAfter({ real: { skW: 1 } }, B); out.push({ front: eye.z - m.position.z, up: m.position.y - eye.y, moved: m.position.distanceTo(raw), hand: at(B.hand_r).distanceTo(m.position), hand0: d0.length(), raw: c.X.FPT.m ? c.X.FPT.raw.distanceTo(raw) : null, hold: c.now - 1000 < 80 });
    }
    return out;
  };
  const S = spike(true, -0.47), H = S.filter((q) => q.hold);
  assert(H.every((q) => q.front > 0.4 && q.front < 0.62), '停的那一下球要停在眼前：' + S.map((q) => q.front.toFixed(2))); assert(H.every((q) => Math.abs(q.up - H[0].up) < 0.001), '不能上下抖'); assert(S.every((q) => q.front > 0.35), '球不能穿過臉');
  assert(H.every((q) => q.hand < 0.3), '手要貼著球（手腕到球心）：' + H.map((q) => q.hand.toFixed(2))); assert(H.every((q) => q.raw === 0 || q.raw < 1e-9), '重播要記原本的位置'); assert.equal(S[8].moved, 0, '停完要回到真正的位置');
  assert(spike(true, 0.3).every((q) => q.moved < 1e-9), '球本來就在頭後面：不能拉到眼前'); assert(spike(false, -0.47).every((q) => q.moved === 0 && q.raw === null), '開關關著不能動');
  {   // 手肘
    const c = make(true), eye = V(0, 3, 0), near = (B) => { const s = at(B.upperarm_r), e = at(B.lowerarm_r), h = at(B.hand_r), g = (a, b) => { const d = b.clone().sub(a), t = Math.max(0, Math.min(1, eye.clone().sub(a).dot(d) / d.lengthSq())); return a.clone().addScaledVector(d, t).distanceTo(eye); }; return Math.min(g(s, e), g(e, h)); };
    const mk = () => { const B = body(eye); B.upperarm_r.rotation.set(-0.35, 0, 0.55); B.lowerarm_r.rotation.set(-1.5, 0, 0); B.upperarm_r.updateMatrixWorld(true); return B; }, B0 = mk(), n0 = near(B0), h0 = at(B0.hand_r); let B; for (let i = 0; i < 20; i++) { c.now += 16.67; B = mk(); c.X.fptElbow(B, 'r', eye, true); }
    assert(near(B) > n0 + 0.02, `手肘要離眼睛遠一點（${(n0 * 100).toFixed(0)} → ${(near(B) * 100).toFixed(0)} 公分）`); assert(at(B.hand_r).distanceTo(h0) < 1e-4, '手的位置不能變');
  }
  {   // 舉球
    const c = make(true), hand = (z) => { const B = {}; for (const s of ['l', 'r']) { B['hand_' + s] = new THREE.Bone(); B['hand_' + s].position.set(0, 3.2, z); B['hand_' + s].updateMatrixWorld(); } return B; }, E = V(0, 3, 0);
    assert.equal(c.X.fptSetBack(hand(0.06), E, 0, -1), 0, '沒在舉球不退'); c.walk.setAim = {}; assert(Math.abs(c.X.fptSetBack(hand(0.06), E, 0, -1) - 0.2) < 1e-6, '手在眼睛後面 6 公分：退到上限'); assert(Math.abs(c.X.fptSetBack(hand(-0.1), E, 0, -1) - 0.04) < 1e-6); assert.equal(c.X.fptSetBack(hand(-0.3), E, 0, -1), 0, '本來就看得到：不退');
    const o = make(false); o.walk.setAim = {}; assert.equal(o.X.fptSetBack(hand(0.06), E, 0, -1), 0, '開關關著不退');
  }
  // 接在哪裡：每一個都要樣板開關開著才有
  for (const [f, s] of [['11-z-fp-body.js', "if (typeof fptAfter === 'function') fptAfter(av, B);"], ['11-volley-control.js', "typeof FPT !== 'undefined' && FPT.on ? 0 : 0.55 + 0.3 * k"], ['11-volley-control.js', 'FPT.on && (b.squash > 0'], ['07-z-move-fx2.js', 'FPT.on && FPBODY.act'], ['09-y-replay-pose.js', 'FPT.m === b.m ? FPT.raw']]) assert(read('src/gym/game/' + f).includes(s), f + ' 少了：' + s);
  console.log('PASS 第一人稱看得到手碰球');
})().catch((e) => { console.error(e); process.exit(1); });
