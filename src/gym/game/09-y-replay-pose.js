// ---------------------------------------------------------------- 12-29 樣板一球「重播照當下的紀錄播，不再猜」
// 以前：錄影只記每個人的動作代號、位置、高度，重播時再猜一次手腳怎麼擺、球在哪裡碰到 → 同一球當下和重播差 9～13 公分
// 現在：錄那一格時把每個人當下畫出來的整副骨架一起記進那一列（第 13 欄），重播照著擺；沒記到的（畫面外沒算、還沒載好）照舊用猜的
//   第一人稱看自己：藏頭、手臂轉開是只給自己眼睛看的，記的是還沒改之前那一份 → 重播裡看到的是正常的人
// 只動畫面：判定、連線都不看這裡。樣板開關（VBSettings.sample）關著時不記也不擺，跟以前一樣
// 12-29 備用開關（手機、平板）：true＝照常記骨架；false＝手機不記，重播退回舊的（照動作猜手腳，手可能對不到球）。電腦不受影響。平常是 true，手機跑不動要關時才改 false
const RPZ_PHONE = true;
const RPZ = { on: typeof VBSettings !== 'undefined' && !!VBSettings.sample && (RPZ_PHONE || !PHONE_VIEW), m: new Map(), f: null, id: null, at: 0, n: -1, tc: null, h: [null, null, null, null], hold: 0.35 };
// 碰球那一格一定要錄（平常一秒錄 30 格，碰球常常剛好夾在兩格中間，重播看起來球沒碰到手就轉彎）
function rpzTouch() { const L = HL.touch, e = RPZ.on && L && L.length ? L[L.length - 1] : null; if (!e || e === RPZ.tc) return false; RPZ.tc = e; return true; }
// 是不是同一張畫面看張數（frameNo），不能看過了幾毫秒：錄完到畫圖中間還有特效、鏡頭，真的在跑一定超過 0.1 毫秒，以前舉球停在手上那段球的位置就一直沒補到（12-29 效能部門抓到）
// 差幾秒用「這一張的時間」（跟錄影記的同一個）算，不能用 performance.now()：同一張裡也會一直走
const rpzNow = () => (typeof vmWireNow === 'function' ? vmWireNow() : performance.now());
function rpzMark(f, idOf) {   // 剛錄了一格：等一下（realSync）每個人擺好就記進這一格
  RPZ.m.clear(); if (!RPZ.on) return; RPZ.f = f; RPZ.id = idOf; RPZ.at = rpzNow(); RPZ.n = frameNo;
  for (const r of f.p) { const id = r[0], a = id === 'me' ? VM.subMe && VM.ai.get(vmMe())?.av || TP.av : NET.peers.get(id)?.av || VM.ai.get(id)?.av || (id === 'npc' && VB.npc ? VB.npc.av : null); if (a) RPZ.m.set(a, r); }
}
// 手機省計算：安靜的人離上次真的記到不到 0.05 秒就先不記（一秒約 15 次，中間照樣順順接過去）；看的是「多久沒記」，不是單雙格，遠處隔幾格才算一次的人才不會一直錯過
//   照舊每格記：自己、碰球、撲救、發球、在空中的，和這些事過後 0.6 秒內的；球現在或 0.6 秒後在 4.5 公尺內的（球到之前就要密，慢動作手才不會飄）
function rpzCalm(av, r) {
  if (!PHONE_VIEW || av === TP.av) return false;
  if (av._tk || av._srvBall || av.fall || (av._db && av._dbw > 0.05) || r[3] > 0.02) av._rpzB = RPZ.at;
  if (RPZ.at - (av._rpzB ?? -1e9) < 600) return false;
  const b = VM.ball; if (!b || !b.m) return true;   // 等發球、死球：場上沒有球，站著的人不用密（真的打一場有一半以上是這種時間）
  const x = b.m.position.x - av.g.position.x, z = b.m.position.z - av.g.position.z, v = b.v; return Math.hypot(x, z) > 4.5 && !(v && Math.hypot(x + v.x * 0.6, z + v.z * 0.6) < 4.5);
}
function rpzTake(av) {
  const r = RPZ.m.get(av), R = av.real; if (!r || !R || R.dead || !R.skel || R.root.parent !== av.g) return;
  const same = RPZ.n === frameNo, d = same ? 0 : (rpzNow() - RPZ.at) / 1000; RPZ.m.delete(av);
  if (same) { r[1] = av.g.position.x; r[2] = av.g.position.z; r[4] = av.g.rotation.y - Math.PI; }   // 人的位置也用畫面上這一格的，手才不會離球
  if (rpzCalm(av, r) && RPZ.at - (av._rpzT ?? -1e9) < 50) return; av._rpzT = RPZ.at;
  const b = R.skel.bones, n = b.length, q = new Int16Array(n * 4 + 4), o = R.root;
  for (let i = 0, j = 0; i <= n; i++, j += 4) { const u = i < n ? b[i].quaternion : o.quaternion, x = u.x * 32767, y = u.y * 32767, z = u.z * 32767, w = u.w * 32767; q[j] = x < 0 ? x - 0.5 : x + 0.5; q[j + 1] = y < 0 ? y - 0.5 : y + 0.5; q[j + 2] = z < 0 ? z - 0.5 : z + 0.5; q[j + 3] = w < 0 ? w - 0.5 : w + 0.5; }
  // d＝比那一格晚幾秒：遠處、畫面外的人隔幾格才算一次，算到的時候再補記（不補的話剛好每次都錯開，一直記不到）
  r[12] = { q, x: o.position.x, y: o.position.y, z: o.position.z, d };
}
// 每格人都擺好之後：這一格的球改成畫面上真的畫的位置（舉球時球會在手上停一下、第三人稱拿在手上的球，都是要畫的時候才移過去）
function rpzEnd() {
  const f = RPZ.f; if (!f || RP.on) return; RPZ.f = null; if (RPZ.n !== frameNo) return;
  const put = (m, P) => { const id = RPZ.id(m), r = f.b.find((q) => q[0] === id); if (r) { r[1] = P.x; r[2] = P.y; r[3] = P.z; } };
  for (const b of balls) put(b.m, typeof FPT !== 'undefined' && FPT.m === b.m ? FPT.raw : b.m.position);   // 自己第一人稱扣球時球畫在眼前（11-z-fp-touch.js），重播要記原本的位置
  const h = TP.av && TP.av._held; if (walk.hold && h && h.visible && TP.av.g.visible) put(walk.hold, h.getWorldPosition(new THREE.Vector3()));
}
// 重播：找出現在前後各兩格有記骨架的（隔太久、換一段、瞬間移動就不接）
function rpzFind(av, F, i, id) {
  av._rpz = null; if (!RPZ.on) return; const H = RPZ.h, S = RP.hl ? hlSeg() : null, a = S ? S.t0 - 1e-4 : -1, b = S ? S.t1 + 1e-4 : 1e9; H.fill(null);
  const row = (j) => { const f = F[j]; if (!f || f.t < a || f.t > b) return undefined; const p = f.p.find((r) => r[0] === id); return p && p[12] ? { t: f.t + p[12].d, p, s: p[12] } : null; };
  const far = (u, v) => Math.hypot(u.p[1] - v.p[1], u.p[2] - v.p[2]) > 1.2 || u.s.q.length !== v.s.q.length || Math.abs(u.t - v.t) < 1e-3;
  for (let j = i, k = 1; k >= 0 && j >= 0; j--) { const q = row(j); if (q === undefined || F[j].t < RP.t - RPZ.hold) break; if (!q || q.t > RP.t) continue; if (H[k + 1] && far(q, H[k + 1])) break; H[k--] = q; }
  for (let j = i, k = 2; k < 4 && j < F.length; j++) { const q = row(j); if (q === undefined || F[j].t > RP.t + RPZ.hold) break; if (!q || q.t <= RP.t) continue; if (H[k - 1] && far(q, H[k - 1])) break; H[k++] = q; }
  if (H[1] || H[2]) { const [h0, h1, h2, h3] = H, p1 = h1 || h2, p2 = h2 || h1; av._rpz = { h0: h0 || p1, h1: p1, h2: p2, h3: h3 || p2, t: RP.t }; }
}
const RPZ_W = [0, 0, 0, 0];
function rpzApply(av) {   // 真人模型照舊算完之後，整副骨架換成錄到的（兩格中間順順接過去，慢動作才不會一折一折）
  const Z = av._rpz, R = av.real; if (!Z || !R || !R.skel) return; const b = R.skel.bones, n = b.length, o = R.root, A = Z.h1, B = Z.h2; if (A.s.q.length !== n * 4 + 4) return;
  const h = B.t - A.t, W = RPZ_W;
  if (h < 1e-4) { W[0] = W[2] = W[3] = 0; W[1] = 1; }
  else {
    const k = clamp((Z.t - A.t) / h, 0, 1), k2 = k * k, k3 = k2 * k, h01 = 3 * k2 - 2 * k3, m0 = k3 - 2 * k2 + k, m1 = k3 - k2, ha = A.t - Z.h0.t, hb = Z.h3.t - B.t, a = ha > 1e-4 ? h / (ha + h) : 0, c = hb > 1e-4 ? h / (hb + h) : 0;
    // 斜率：前後都有就用前後兩格的平均；只有一邊就用這一段的（跟 rpManAt 同一種走法）
    W[0] = a ? -m0 * a : 0; W[1] = 1 - h01 - (a ? 0 : m0) - (c ? m1 * c : m1); W[2] = h01 + (a ? m0 * a : m0) + (c ? 0 : m1); W[3] = c ? m1 * c : 0;
  }
  const Q0 = Z.h0.s.q, Q1 = A.s.q, Q2 = B.s.q, Q3 = Z.h3.s.q, [w0, w1, w2, w3] = W;
  for (let i = 0; i <= n; i++) {
    const j = i * 4, u = i < n ? b[i].quaternion : o.quaternion, x = Q1[j], y = Q1[j + 1], z = Q1[j + 2], w = Q1[j + 3], s = (Q) => (Q[j] * x + Q[j + 1] * y + Q[j + 2] * z + Q[j + 3] * w < 0 ? -1 : 1), a0 = w0 * s(Q0), a2 = w2 * s(Q2), a3 = w3 * s(Q3);
    const X = a0 * Q0[j] + w1 * x + a2 * Q2[j] + a3 * Q3[j], Y = a0 * Q0[j + 1] + w1 * y + a2 * Q2[j + 1] + a3 * Q3[j + 1], Zz = a0 * Q0[j + 2] + w1 * z + a2 * Q2[j + 2] + a3 * Q3[j + 2], Ww = a0 * Q0[j + 3] + w1 * w + a2 * Q2[j + 3] + a3 * Q3[j + 3], l = 1 / (Math.sqrt(X * X + Y * Y + Zz * Zz + Ww * Ww) || 1);
    u.set(X * l, Y * l, Zz * l, Ww * l);
  }
  const mix = (c) => w0 * Z.h0.s[c] + w1 * A.s[c] + w2 * B.s[c] + w3 * Z.h3.s[c]; o.position.set(mix('x'), mix('y'), mix('z')); o.updateMatrixWorld(true);
}
// 打完才下載的精華最多留 30 球：骨架只留最新幾球的，舊的照以前的方式播（省記憶體）
function rpzTrim() { const n = PHONE_VIEW ? 4 : 10; for (const c of HL.mine.slice(0, -n)) { if (c.rpz0) continue; c.rpz0 = true; for (const f of c.frames) for (const r of f.p) if (r.length > 12) r.length = 12; } }
