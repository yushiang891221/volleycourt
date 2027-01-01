// 12-25 使用者「瞄準誰就是打誰，不會亂拉去打別人，大不了就是沒打到、沒奏效」：看第 8 段
// 12-25 使用者「想要讓扁人這個炫技可以在球賽進行中的時候使用」「要有分，有些炫技不行、有些可以」
//   回合中只有短的、不定住自己的能用；揮拳不轉鏡頭、不定住電腦、一打球就放掉；發球的人、正要碰球的人不能打也不能被打
const assert = require('node:assert/strict'), path = require('node:path'), url = require('node:url');
const pass = (s) => console.log('PASS ' + s);
(async () => {
  const { game, THREE } = await require('./emo-core.cjs')(), P = await import(url.pathToFileURL(path.join(__dirname, '../js/progress.js')).href);
  // 回合中：自己在 (3, 0) 面向網子那邊的反方向，電腦隊友 m 擺在旁邊；球在很遠的地方
  function rally(mx = 4, mz = 0) {
    const G = game(true), { g, V, w, x } = G, me = g.vmMe(), t = V.team[0].includes(me) ? 0 : 1, s = g.vmSide(t), ids = V.team[t].filter((id) => V.ai.has(id)), m = V.ai.get(ids[0]);
    for (const a of V.ai.values()) { a.x = Math.sign(a.x || 1) * 8; a.z = 4; a.swingT = 0; a.appr = false; a.run = null; a.blk = null; a.y = a.vy = 0; }
    [w.x, w.z] = g.vmW(s * 3, 0); m.x = s * mx; m.z = mz; V.phase = 'rally'; w.vel = [0, 0]; w.hold = null; w.serve = w.jserve = null;
    const p = g.emoPos(m.id), look = () => { w.yaw = Math.atan2(-(p.x - w.x), -(p.z - w.z)); }; look(); w.pitch = 0;
    const b = { m: new THREE.Object3D(), v: new THREE.Vector3(0, 2, 0), rest: 0, room: true }, far = g.vmW(-s * 8, -4); b.m.position.set(far[0], 5, far[1]); g.balls.length = 0; g.balls.push(b); V.ball = b;
    x.emoAvOf = (id) => (V.ai.has(id) ? { g: (() => { const o = new THREE.Group(), q = g.emoPos(id); o.position.set(q.x, 0, q.z); return o; })() } : null);
    return Object.assign(G, { me, m, s, b, on: () => x.BONK.on.size, who: () => { const K = x.BONK.on.get(me); return K ? K.t : undefined; }, tick: (n = 1) => { for (let i = 0; i < n; i++) { G.clock += 1000 / 60; g.EMO.dt = 1 / 60; if (g.emoTossed()) g.emoStopAll(G.clock); x.bonkStep(); } } });
  }
  // 1. 哪些能用
  { const { g, V, me } = rally(), can = Object.keys(P.EMOTES).filter((k) => !g.emoKeyBlocked(me, k));
    assert.deepEqual(can.sort(), ['bonk', 'cheer', 'clap', 'crown', 'fire', 'thumb', 'wall'], '回合中能用的'); assert(g.emoKeyBlocked(me), '沒說是哪個＝不能用（噴漆）');
    V.phase = 'dead'; assert(Object.keys(P.EMOTES).every((k) => !g.emoKeyBlocked(me, k)), '死球全部照舊'); pass('回合中能用的：' + can.map((k) => P.EMOTES[k].name).join('、')); }
  // 2. 打得到、時間不變、不轉鏡頭、不定住電腦
  { const G = rally(), { x, w, m, me } = G, yaw = w.yaw, x0 = w.x, z0 = w.z; x.bonkDo(); assert.equal(G.who(), m.id, '1 公尺內打得到'); const K = x.BONK.on.get(me); assert(K.live); let hit = 0;
    for (let i = 0; i < 70; i++) { G.tick(); if (K.hit) hit = 1; assert(!m.hi5To, '不能定住電腦'); } assert(hit, '有打到'); assert.equal(G.on(), 0, '打完就結束');
    assert.equal(w.yaw, yaw, '不能轉鏡頭'); assert.equal(w.pitch, 0); assert(Math.hypot(w.x - x0, w.z - z0) < 0.71); pass('揮拳：回合中打得到，不轉鏡頭、不定住電腦'); }
  // 3. 太遠、背後、剛打過 → 不能
  { let G = rally(4.4); G.x.bonkDo(); assert.equal(G.who(), null, '1.4 公尺太遠＝揮空'); G = rally(); G.w.yaw += Math.PI; G.x.bonkDo(); assert.equal(G.who(), null, '背後不算＝揮空');
    G = rally(); G.x.bonkDo(); G.tick(70); G.x.bonkDo(); assert.equal(G.on(), 0, '3 秒內不能連打'); G.clock += 3000; G.x.bonkDo(); assert.equal(G.on(), 1); pass('揮拳：太遠、背後、3 秒內連打都不行'); }
  // 4. 正要碰球的人、發球的人：不能打也不能被打
  { const near = (G, id) => { const p = G.g.emoPos(id); G.b.m.position.set(p.x, 4, p.z); G.b.v.set(0, 0, 0); };
    let G = rally(); { const p = G.g.emoPos(G.m.id); G.b.m.position.set(2 * p.x - G.w.x, 4, 2 * p.z - G.w.z); G.b.v.set(0, 0, 0); }   /* 球在他後面 1 公尺：離他近、離自己遠 */ const soft = (why) => { G.x.bonkDo(); assert.equal(G.who(), G.m.id, why + '：對到了就要中'); let hit = false, head = 0; for (let i = 0; i < 40; i++) { G.tick(); const K = G.x.BONK.on.get(G.me); if (K && K.hit) hit = true; const v = G.m.av._bonkd; if (v) { head = Math.max(head, v.h); assert(!v.b && !v.a && !v.s, why + '：手和身體照樣打球'); } } assert(hit && head > 0.5, why + '：真的打到、頭有甩'); };
    G.x.emoAvOf = (id) => G.V.ai.get(id)?.av || null; soft('球快到他那邊'); G = rally(); near(G, G.me); G.x.bonkDo(); assert.equal(G.on(), 0, '球快到自己這邊');
    G = rally(); G.x.emoAvOf = (id) => G.V.ai.get(id)?.av || null; G.m.swingT = 0.5; soft('他正在打球'); G = rally(); G.x.emoAvOf = (id) => G.V.ai.get(id)?.av || null; G.m.appr = true; soft('他正在助跑');
    G = rally(); const t = G.V.team[0].includes(G.me) ? 0 : 1; G.V.phase = 'serve'; G.V.srvTeam = t; G.V.rot[t] = [G.m.id, ...G.V.rot[t].filter((id) => id !== G.m.id)]; assert.equal(G.g.emoServer(), G.m.id); assert(G.g.emoHot(G.m.id), '發球的人'); assert(!G.g.emoHot(G.me)); pass('發球的人、正要碰球的人：自己不能打；被打只有頭甩一下，不影響打球'); }
  // 5. 打到一半：一打球、球來了就放掉；自己在走就不帶
  { for (const k of ['recv', 'swing', 'setQ', 'jumpPrep', 'air', 'dive']) { const G = rally(); G.x.bonkDo(); G.tick(6); assert.equal(G.on(), 1); G.w[k] = { t: 0 }; G.tick(); assert.equal(G.on(), 0, k + ' 要馬上放掉'); G.w[k] = null; }
    let G = rally(); G.x.bonkDo(); G.tick(6); const p = G.g.emoPos(G.m.id); G.b.m.position.set(2 * p.x - G.w.x, 3, 2 * p.z - G.w.z); G.b.v.set(0, -3, 0); G.tick(); assert.equal(G.on(), 1, '球飛到他那邊：照樣打完'); assert(G.x.BONK.on.get(G.me).soft); { const q = G.g.emoPos(G.me); G.b.m.position.set(q.x, 3, q.z); G.tick(); assert.equal(G.on(), 0, '球飛到自己這邊要放掉'); }
    G = rally(4.15); G.x.bonkDo(); G.w.vel = [3, 0]; const x0 = G.w.x, z0 = G.w.z; G.tick(10); assert(G.w.x === x0 && G.w.z === z0, '自己在走：不能被帶著走'); pass('揮拳：接、扣、舉、跳、撲、球來了都馬上放掉；自己走就不帶'); }
  // 6. 死球時開始的照舊：球一拋出去就停
  { const G = rally(); G.V.phase = 'dead'; G.x.bonkDo(); assert.equal(G.on(), 1); assert(!G.x.BONK.on.get(G.me).live); G.V.phase = 'rally'; G.tick(); assert.equal(G.on(), 0, '死球做到一半、球拋出去照舊強制停'); pass('死球時開始的揮拳：球拋出去照舊停'); }
  // 8. 瞄準誰打誰：旁邊有更近的隊友也不會換；沒瞄到人＝原地揮空，誰都不受影響、自己不被帶走、鏡頭不動
  for (const phase of ['rally', 'dead']) for (const tp of [true, false]) {
    const two = (mx, mz, nx, nz) => { const G = rally(mx, mz), t = G.V.team[0].includes(G.me) ? 0 : 1, n = G.V.ai.get(G.V.team[t].filter((id) => G.V.ai.has(id))[1]); G.x.tpActive = () => tp; n.x = G.s * nx; n.z = nz; G.V.phase = phase; return Object.assign(G, { n }); };
    let G = two(4.1, 0, 3.2, 0.6); G.x.bonkDo(); assert.equal(G.who(), G.m.id, '打瞄準的，不打比較近的');
    G = two(4.1, 0, 3.2, 0.6); { const q = G.g.emoPos(G.n.id); G.w.yaw = Math.atan2(-(q.x - G.w.x), -(q.z - G.w.z)); } G.x.bonkDo(); assert.equal(G.who(), G.n.id, '換瞄準另一個就打另一個');
    G = two(3.8, 0, 4.1, 0); G.x.bonkDo(); assert.equal(G.who(), G.m.id, '前後站在一起＝前面那個');
    G = two(6.2, 0, 3.2, 0.7); G.x.bonkDo(); assert.equal(G.who(), null, '瞄準的太遠：揮空，不能換打旁邊的');
    G = two(4, 0, 8, 4); G.w.yaw += Math.PI / 2; const y = G.w.yaw, x0 = G.w.x, z0 = G.w.z, said = G.said.length, heard = []; G.x.sfx = (k) => heard.push(k); G.x.bonkDo(); assert.equal(G.who(), null, '旁邊有人但沒看他：揮空');
    const K = G.x.BONK.on.get(G.me); for (let i = 0; i < 70; i++) { G.tick(); assert(!G.m.hi5To && !G.n.hi5To, '電腦不受影響'); } assert(K.hit); assert.equal(G.on(), 0, '揮完就結束'); assert.deepEqual([G.w.yaw, G.w.pitch, G.w.x, G.w.z, G.said.length, heard.length], [y, 0, x0, z0, said, 0], '揮空不能動鏡頭、不能帶著走、沒有打到的聲音');
    // 連線：別人揮空（t 是空的）也看得到，但沒有人被打
    G = two(4, 0, 8, 4); G.x.bonkNet({ e: 'bonk', id: G.m.id, t: '', h: 'f', v: phase === 'rally' ? 1 : 0 }); assert.equal(G.x.BONK.on.get(G.m.id).t, null); G.tick(70); assert.equal(G.on(), 0);
    G.x.bonkNet({ e: 'bonk', id: G.m.id, t: '不在場的人', h: 'f' }); assert.equal(G.on(), 0);
  }
  // 第三人稱：照遊戲真正的鏡頭（右肩後面 3 m、右 0.6 m，看向前方 2.5 m）算出畫面中間那條線，線上的人要打得到，線往左右各 0.7 m 的打不到
  { const src = require('node:fs').readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8'); assert(src.includes('addScaledVector(f, -3.0)') && src.includes('pos.x += Math.cos(walk.yaw) * 0.6; pos.z -= Math.sin(walk.yaw) * 0.6') && src.includes('const V = E.clone(); V.y += walk.jv || 0;') /* 起跳補順只動高度，左右前後照舊 */ && src.includes('const pos = V.clone()') && src.includes('const to = V.clone().addScaledVector(f, 2.5);') && src.includes('camera.position.copy(pos); camera.lookAt(to);') /* 中間的 srtCam 只在發球拋出後動 */, '第三人稱鏡頭改了：bonkPick 的偏移要跟著改');
    for (const [side, hit] of [[0, true], [0.4, true], [-0.4, true], [0.7, false], [-0.7, false]]) {
      const G = rally(), w = G.w, f = [-Math.sin(w.yaw), -Math.cos(w.yaw)], r = [Math.cos(w.yaw), -Math.sin(w.yaw)], C = [w.x - 3 * f[0] + 0.6 * r[0], w.z - 3 * f[1] + 0.6 * r[1]], L = [w.x + 2.5 * f[0], w.z + 2.5 * f[1]], k = (3 + 0.8) / 5.5, q = [C[0] + (L[0] - C[0]) * k + side * r[0], C[1] + (L[1] - C[1]) * k + side * r[1]];
      [G.m.x, G.m.z] = G.g.vmL(...q); G.V.phase = 'dead'; G.x.tpActive = () => true; G.x.bonkDo(); assert.equal(G.who(), hit ? G.m.id : null, '第三人稱偏 ' + side);
    } }
  pass('揮拳：瞄準誰打誰，沒瞄到就揮空（死球、回合中，第一、第三人稱，連線）');
  // 7. 比讚這類：回合中不會被收掉，一打球就放下
  { const G = rally(), { g, w } = G; w.emote = { k: 'up', hi5: 0, t0: G.clock, until: G.clock + 1100, live: true }; g.emoStep(1 / 60); assert(w.emote); w.recv = { t0: 0 }; g.emoStep(1 / 60); assert.equal(w.emote, null, '一接球就放下'); w.recv = null;
    w.emote = { k: 'up', hi5: 0, t0: G.clock, until: G.clock + 1100 }; g.emoStep(1 / 60); assert.equal(w.emote, null, '死球時做的照舊停'); pass('比讚、拍手：回合中能做，一打球就放下'); }
})().catch((e) => { console.error(e); process.exit(1); });
