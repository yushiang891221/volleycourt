// 揮拳命中率：畫面上對到的人，揮下去真的打到他的有幾成（verify-motion-1225 用；直接跑會印表）
//   連線＝電腦由伺服器動，a.x／a.z 停在開場那一點，只有畫面上的人（av.g）會動；瞄準＝照第一／第三人稱真正的畫面中間，在他身體寬度內（左右 20 公分）隨便偏
module.exports = async (N = 120) => {
  const { game, THREE } = await require('./emo-core.cjs')(), rows = [];
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const host of [true, false]) for (const phase of ['dead', 'rally']) for (const tp of [false, true]) for (const dist of [0.6, 0.8, 1.05]) for (const move of [0, 3]) {
    const G = game(true), { g, V, w, x } = G, me = g.vmMe(), t = V.team[0].includes(me) ? 0 : 1, s = g.vmSide(t), mates = V.team[t].filter((i) => V.ai.has(i)).map((i) => V.ai.get(i)), all = [...V.ai.values()], m = mates[0]; let ok = 0; const why = {};
    for (const a of all) { a.av = { g: new THREE.Group() }; a.home = [a.x, a.z]; }
    x.emoAvOf = (id) => V.ai.get(id)?.av || null; x.tpActive = () => tp; V.host = host;
    for (let k = 0; k < N; k++) {
      const pos = new Map(), put = (a, lx, lz) => { const [X, Z] = g.vmW(lx, lz); pos.set(a, [X, Z]); }, sync = () => { for (const a of all) { const p = pos.get(a); a.av.g.position.set(p[0], 0, p[1]); [a.x, a.z] = host ? g.vmL(...p) : a.home; } };
      x.BONK.on.clear(); x.BONK.last = null; G.clock += 5000; w.emote = null; w.vel = [0, 0]; w.pitch = 0; V.phase = phase; w.hold = w.serve = w.jserve = null;
      const lx = s * (1.5 + rnd() * 5), lz = (rnd() - 0.5) * 6, A = rnd() * Math.PI * 2; [w.x, w.z] = g.vmW(lx, lz);
      for (const a of all) { const sg = mates.includes(a) ? s : -s; let q; do q = [sg * (0.6 + rnd() * 7.5), (rnd() - 0.5) * 8]; while (Math.hypot(q[0] - lx, q[1] - lz) < 1.1); put(a, ...q); }
      const mx = lx + Math.cos(A) * dist, mz = lz + Math.sin(A) * dist; if (mx * s < 0.4) { k--; continue; } put(m, mx, mz); sync();
      const p = pos.get(m), D = Math.atan2(-(p[0] - w.x), -(p[1] - w.z)), side = (rnd() - 0.5) * 0.4;
      w.yaw = D; for (let i = 0; i < 6; i++) { const f = [-Math.sin(w.yaw), -Math.cos(w.yaw)], dx = p[0] - w.x, dz = p[1] - w.z, far = dx * f[0] + dz * f[1], off = dz * f[0] - dx * f[1] - (tp ? 0.6 * (2.5 - far) / 5.5 : 0); w.yaw -= (off - side) / Math.max(0.4, far); }   // 轉到畫面中間落在他身上（偏 side 公尺）
      const b = { m: new THREE.Object3D(), v: new THREE.Vector3(0, 2, 0), rest: 0, room: true }, far = g.vmW(-s * 8, -4); b.m.position.set(far[0], 5, far[1]); g.balls.length = 0; g.balls.push(b); V.ball = b;
      const mv = rnd() * Math.PI * 2, tm = g.VM.t; x.bonkDo(); const K = x.BONK.on.get(me); let hit = false;
      if (!K) why['沒出拳'] = (why['沒出拳'] || 0) + 1; else if (K.t !== m.id) { const r = K.t ? '打到別人' : '揮空'; why[r] = (why[r] || 0) + 1; }
      else { for (let i = 0; i < 40 && x.BONK.on.has(me); i++) { G.clock += 1000 / 60; g.EMO.dt = 1 / 60; const q = pos.get(m); q[0] += Math.cos(mv) * move / 60; q[1] += Math.sin(mv) * move / 60; sync(); x.bonkStep(); if (K.hit) { hit = true; break; } } if (!hit) why['打到一半收掉'] = (why['打到一半收掉'] || 0) + 1; }
      if (hit) ok++;
    }
    rows.push({ 誰動電腦: host ? '自己這台' : '連線', 時候: phase === 'dead' ? '死球' : '回合中', 視角: tp ? '第三' : '第一', 距離: dist, 對方: move ? '移動' : '站著', 中: ok / N, 沒中: why });
  }
  return rows;
};
if (require.main === module) module.exports().then((R) => { for (const r of R) console.log(r.誰動電腦, r.時候, r.視角 + '人稱', r.距離 + 'm', r.對方, Math.round(r.中 * 100) + '%', JSON.stringify(r.沒中)); for (const h of ['自己這台', '連線']) { const q = R.filter((r) => r.誰動電腦 === h); console.log('平均', h, Math.round(q.reduce((a, r) => a + r.中, 0) / q.length * 100) + '%'); } });
