// ---------------------------------------------------------------- 12-30 電腦撲救：人先退好，球才會落在手前面
// 使用者「看回放的時候或是看 AI 在魚躍接球的時候 球都會穿模」。量到：接重扣時，判定是「球最靠近身體正中央」那一刻才算碰到（離身體 0～0.3 公尺、離地 0.45～0.85），
//   撲出去到碰球又只有約 0.05 秒 → 球先從頭和背插進去，再從腳邊往上穿出來，最深 31 公分。重播照當下的骨架播，跟著一起穿
// 做法：照電腦自己的規則先算出「幾秒後、在哪裡碰到」（engine/ai.js vmAiRole、aiDiveWait），碰球前 LEAD 秒開始把畫面上的人慢慢挪到球的後面（側撲＝旁邊），碰完再慢慢滑回去
//   只動畫面：判定、球路、電腦強弱都不看這裡；連線看電腦也走這裡（用畫面上的球算），重播錄的是挪好的位置
const DVL = { lead: 0.38, max: 1.3, speed: 4.6, late: 9, hard: 13, r: [1.16, 0.95], sb: 0, pre: true, hold: 0.12, brake: 0.6, back: 0.75, on: true };
// 比賽球現在每秒走多少（畫面上的速度）。畫面上的球速只有球在鏡頭裡才算得到；你背後的隊友撲救時也要有，不然重播拍到他就穿模 → 這台電腦在算比賽就直接用真的球速
const DVL_V = new THREE.Vector3();
function dvlBallV(b) { if (!b || !balls.includes(b) || !b.v) return null; const U = b.m.userData; return !VM.host && U.av ? U.av : DVL_V.copy(b.v).multiplyScalar(VB.ts || 1); }
function dvlPlan(a, x, z, vx, vz) {   // [幾秒後, x, y, z, 往哪撲的方向 x, z, 側撲嗎]；不會撲或算不出來＝null
  const b = VM.ball, v = dvlBallV(b), ts = VB.ts || 1, g = 9.8 * ts * ts; if (!v || VM.phase !== 'rally') return null;
  const p = b.m.position, dv = dv0(a), vh = Math.hypot(v.x, v.z); if (!(p.y < 3.6) || vh < 1 || (!dv && (v.length() / ts < DVL.hard || v.y > 1 || ((T) => T.n > 0 && T.team === a.team)(vmTouchNow())))) return null;
  const [cx, cz] = vmW(0, 0), [nx, nz] = vmW(-vmSide(a.team), 0), ox = nx - cx, oz = nz - cz;   // 往網子的方向
  const at = (u) => [p.x + v.x * u, p.y + v.y * u - (g * u * u) / 2, p.z + v.z * u]; let go = dv ? 0 : -1, side = 0, sw = 1, gx = x, gz = z, wx = vx, wz = vz, last = null;
  // 還沒撲之前：他正跑向「球掉到 1 公尺高的地方再往後 0.8 公尺」，跑到就停（不能當成會一直跑下去）
  let sx = 0, sz = 0; if (!dv) { let w = 0; while (at(w)[1] > 1 && w < 0.8) w += 1 / 60; const q = at(w); sx = q[0] - ox * 0.8 - x; sz = q[2] - oz * 0.8 - z; const d = Math.hypot(sx, sz) || 1, sp = Math.max(0, (vx * sx + vz * sz) / d); wx = (sx / d) * sp; wz = (sz / d) * sp; }
  for (let u = 0; u < 0.6; u += 1 / 120) {
    const q = at(u), dh = Math.hypot(q[0] - gx, q[2] - gz); if (q[1] < 0.12) return null;
    if (go < 0) {   // 還沒撲：球進到身前 1.05 公尺、低於 1.5 公尺才撲出去
      if (q[1] < 1.5 && Math.hypot(q[0] - gx - ox * 0.4, q[2] - gz - oz * 0.4) < 1.05) { go = u; const s = (q[0] - gx) * oz - (q[2] - gz) * ox; side = Math.abs(s) < 0.2 ? 0 : s > 0 ? 1 : -1; sw = clamp((Math.abs(s) - 0.2) / 0.3, 0, 1);
        let w = u; while (at(w)[1] > 0.5 && w < u + 0.4) w += 1 / 120; const e = at(w), ex = e[0] - gx, ez = e[2] - gz, d = Math.hypot(ex, ez) || 1, sp = clamp((d - 0.55) / 0.4, 3.5, 7.5) * ts; wx = (ex / d) * sp; wz = (ez / d) * sp; }
    } else {
      const c = dh + (q[1] > 0.65 ? 1 : 0); if (q[1] < 0.5 || (last != null && c > last && q[1] < 0.9)) { if (dh > 1.35) return null; const h = [-v.x / vh, -v.z / vh]; return [u, q[0], q[1], q[2], h[0], h[1], side, sw, u - go]; }
      last = c;
    }
    if (go < 0 && (gx - x) * sx + (gz - z) * sz >= sx * sx + sz * sz) continue;   // 已經跑到定點
    gx += wx / 120; gz += wz / 120;
  }
  return null;
}
function dvlStep(a, av, x, z, dt) {   // 回傳 [x, z]：畫面上的人要站哪
  const S = a._dvl || (a._dvl = { x: 0, z: 0, px: x, pz: z, vx: 0, vz: 0, tc: -9, t: 0, k: 0 }); S.t += dt;
  if (dt > 1e-4) { const ux = (x - S.px) / dt, uz = (z - S.pz) / dt, k = Math.hypot(ux, uz) > 14 ? 0 : 0.5; S.vx += ((k ? ux : 0) - S.vx) * 0.5; S.vz += ((k ? uz : 0) - S.vz) * 0.5; } S.px = x; S.pz = z;
  { const v = dv0(a) && S.hard === undefined ? dvlBallV(VM.ball) : null; if (v) S.hard = v.length() / (VB.ts || 1) > DVL.hard; else if (!dv0(a)) S.hard = undefined; } av._dvAi = S.hard === undefined ? null : S;
  /* 01-02 這次是撲空（沒撲到）：不能再把人挪到手剛好碰球，不然看起來摸到了球卻直接落地。已經挪的照下面滑回去；手和身體也不貼過去（07-net.js avDiveBall 看 _dvMiss） */
  const miss = av._dvMiss = VM.host ? a.wf > VM.t : !!a.wfNet; if (miss) { a._cp = null; S.k = 0; }
  if (!DVL.on || a.y > 0.05 || VM.phase === 'serve') { S.k = 0; S.x = S.z = 0; return [x, z]; }
  if (!dv0(a)) S.d0 = S.t;
  const dv = dv0(a), P = miss || S.k === 2 || (dv && vmTouchNow().last === a.id) ? null : dvlKeep(a) || dvlPlan(a, x, z, S.vx, S.vz); let gx = 0, gz = 0, tau = 0.2;
  if (P && P[0] < DVL.lead && (a._cp || dvlMine(a, P))) {
    if (!VM.host && VM.wire && DVL.pre) dvlEarly(a, P, dv, dt);
    const sd = dv ? (a.pose === 10 ? 0 : a.pose === 12 ? 1 : -1) : P[6]; let ux = P[4], uz = P[5];   // 魚躍：面對球飛來的方向；側撲：往那一側
    if (dv) { const r = av.g.rotation.y + DIVE_D[a.pose - 10]; ux = Math.sin(r); uz = Math.cos(r); } else if (sd) { const s = sd > 0 ? 1 : -1, w = P[7], hx = ux, hz = uz; ux = hx * (1 - w) + hz * s * w; uz = hz * (1 - w) - hx * s * w; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; }   // 剛好在魚躍和側撲中間、還說不準：先退到斜後方，真的撲出去再修
    const tc = P[0], age = dv ? S.t - S.d0 + tc : P[8], R = sd ? DVL.r[1] : clamp(DVL.r[0] - (age - 0.067) * 4.5, 0.86, DVL.r[0]);   // 魚躍撲出去越久才碰到，頭已經收回來 → 不用退那麼遠（退太遠手會碰不到球）
    const sb = sd ? DVL.sb : 0; gx = P[1] - ux * R - P[4] * sb - (x + (a._cp ? 0 : S.vx * tc)); gz = P[3] - uz * R - P[5] * sb - (z + (a._cp ? 0 : S.vz * tc)); tau = Math.max(tc, dt); S.k = 1; S.tc = S.t + tc;
    const l = Math.hypot(gx, gz), mxl = a._cp ? 2 : DVL.max; if (l > mxl) { gx *= mxl / l; gz *= mxl / l; }
  } else if (S.k && (S.t > S.tc - 0.06 || S.k === 2)) {   // 碰到了：先停一下讓球往上離開，再慢慢滑回遊戲位置
    if (S.k === 1) { S.k = 2; S.tc = Math.min(S.tc, S.t); S.hx = S.x; S.hz = S.z; } if (S.t - S.tc < DVL.hold) { S.hx -= S.vx * dt * DVL.brake; S.hz -= S.vz * dt * DVL.brake; const l = Math.hypot(S.hx, S.hz); if (l > DVL.max + 0.2) { S.hx *= (DVL.max + 0.2) / l; S.hz *= (DVL.max + 0.2) / l; } }   // 碰到那一下身體頓住，不會繼續往球下面鑽
    const e = clamp((S.t - S.tc - DVL.hold) / DVL.back, 0, 1), w = 1 - e * e * (3 - 2 * e); S.x = S.hx * w; S.z = S.hz * w; if (e >= 1) S.k = 0; return [x + S.x, z + S.z];
  }
  const mx = (a._cp ? 12 : dv ? DVL.late : DVL.speed) * dt; let dx = (gx - S.x) * Math.min(1, dt / tau), dz = (gz - S.z) * Math.min(1, dt / tau); const l = Math.hypot(dx, dz); if (l > mx) { dx *= mx / l; dz *= mx / l; }
  S.x += dx; S.z += dz; if (Math.hypot(S.x, S.z) < 0.003 && !gx && !gz) { S.x = S.z = 0; S.k = 0; } return [x + S.x, z + S.z];
}
// 連線看電腦：伺服器說「他撲了」「他碰到了」都晚一趟網路（約 0.05～0.1 秒）才到，球卻照現在的時間往前飛 → 以前人還站著、球先從腳邊滑過去，再從身體裡面被拉回上面
//   → 照同一套規則自己先算：該撲就先撲出去；算好碰到的那一刻，球先貼在手上等，消息一到就從手上飛走（等不到就放開照常飛）。只動畫面，球的真正位置、判定都不變
function dvlEarly(a, P, dv, dt) {
  const now = performance.now(), b = VM.ball; if (!dv && P[0] - P[8] <= dt * 1.2 && dvlSure(a, b)) a._pre = { pose: P[7] >= 0.5 && P[6] ? (P[6] > 0 ? 12 : 11) : 10, t: now }, a._cp = { P, at: now + P[0] * 1000, k: b.wirePath && b.wirePath.k };
  const k = b.wirePath && b.wirePath.k; if (P[0] <= dt * 1.2 && (dv || a._pre) && !a.wfNet && k && b.dvHoldK !== k) { b.dvHoldK = k; b.dvHold = { p: new THREE.Vector3(P[1], P[2], P[3]), t: now, ms: clamp(netLat('srv') * 1000 + 70, 80, 170), k, id: a.id }; }
}
// 先撲的時候就算好的碰球點：電腦在這台的位置比伺服器慢一趟網路（跑著撲會差 1 公尺多），之後都照這一點，不再用慢半拍的位置重算
function dvlKeep(a) {
  const c = a._cp; if (!c) return null; const now = performance.now(), b = VM.ball, k = b && b.wirePath && b.wirePath.k; if (VM.host || k !== c.k || now > c.at + 170) { a._cp = null; return null; }
  const P = c.P.slice(); P[0] = Math.max(0, (c.at - now) / 1000); return P;
}
// 會不會真的撲（猜錯人會抽一下）：來球夠快、人不在球路正中間、球還沒掉太低。比賽核心模擬 80 分鐘對打：真的撲 122 次，先撲 87 次、猜錯 5 次（沒猜到的照舊等消息）
//   球剛從隊友身邊經過＝多半他已經碰到、只是消息還沒到 → 後面的人不要跟著撲
const dvlAt = (a) => { const p = !VM.host && a.av?.g.position, S = a._dvl; return p && S ? vmL(p.x - S.x, p.z - S.z) : [a.x, a.z]; };   // 他真的站哪（連線時 a.x、a.z 是舊的；扣掉這裡自己挪的那一段）
function dvlSure(a, b) {
  const v = b.v.length(), h = Math.hypot(b.v.x, b.v.z) || 1, p = vmL(b.m.position.x, b.m.position.z), q = vmL(b.m.position.x + b.v.x / h, b.m.position.z + b.v.z / h), ux = q[0] - p[0], uz = q[1] - p[1], s = dvlAt(a);
  if (v < 15.2 || b.m.position.y < 0.42 || Math.hypot(p[0] - (s[0] - vmSide(a.team) * 0.4), p[1] - s[1]) < 0.5) return false;
  for (const id of VM.team[a.team] || []) { const o = id && id !== a.id && vmPos(id); if (!o) continue; const rx = p[0] - o.x, rz = p[1] - o.z, al = rx * ux + rz * uz; if (al > 0 && al < 1.6 && Math.abs(rx * uz - rz * ux) < 0.9) return false; }
  return true;
}
// 球貼在手上等的那一小段：回傳要停的位置（不用等了＝null）
function dvlHeld(b) {
  const H = b.dvHold; if (!H) return null; if (VM.host || performance.now() - H.t > H.ms || (b.wirePath && b.wirePath.k !== H.k) || VM.phase !== 'rally') { b.dvHold = null; return null; } return H.p;
}
const dv0 = (a) => a.pose >= 10 && a.pose <= 12 && (!VM.host || a.swingT > 0);   // 正在撲（av.fall 晚一格才有）
function dvlMine(a, P) {   // 這一球是不是他的：同隊離碰球點最近的人；裁判已經說這隊誰要接（畫格的 rp）就還要是他，不然旁邊的人會抽一下
  if (!VM.host && VM.rp && VM.rp !== a.id && (VM.team[a.team] || []).includes(VM.rp)) return false;
  const p = vmL(P[1], P[3]), s = dvlAt(a), d = Math.hypot(p[0] - s[0], p[1] - s[1]);
  for (const id of VM.team[a.team] || []) { if (!id || id === a.id) continue; const q = vmPos(id); if (q && Math.hypot(q.x - p[0], q.z - p[1]) < d - 0.05) return false; } return true;
}
