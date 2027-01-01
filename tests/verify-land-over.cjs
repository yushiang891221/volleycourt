// 1/1 使用者「為什麼常常會有球已經落地了又跑起來繼續打的問題啊」：裁判這邊（真的 MatchHost、假時鐘，不開瀏覽器）
// 一、球落地後等真人消息的那一小段，電腦不能再碰；落地後才碰的真人也不算；落地前就碰到、消息晚到的照樣算
// 二、附近的真人回報「我這邊落地了、沒碰到」→ 馬上判，不用等滿 0.6 秒；沒回報才等滿
// 三、等的時候多送「落地多久、落地前的速度」，原本的落地格式照舊（還開著舊網頁的人跟以前一樣）；判了分就不送
// 四、過網犯規等 0.2 秒：過線前救到的算，沒有人救就照判
// 五、真人跟電腦隊友並排攔、電腦在伺服器上先碰到：真人那一下照樣算（電腦碰球不換序號；改到序號的人要看這條）
// 六、斷線的人在來回中回來：等死球才換，最多等 12 秒；等的時候又走掉就不換，再收到他的消息才換
// 七、晚到 2 秒的發球：會等 3 秒的新網頁照收，舊網頁（1 秒就把球還給他）不收
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
(async () => {
  let T = 1e5; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  // 只多拿幾個內部的函式出來擺球，程式本身沒改
  require('node:module').registerHooks({ load(u, c, nx) { const r = nx(u, c); if (!u.endsWith('/server/match/game-core.mjs')) return r; const s = String(r.source), k = 'return { GAME_RNG,'; assert.equal(s.split(k).length, 2); return { ...r, source: s.replace(k, () => 'return { vmTeamOf, vmServer, vm6Front, vmWireGetBall, vmWireApply, vmWireKey, GAME_RNG,') }; } });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href), step = 1000 / 60;
  const make = () => {
    const out = [], h = new MatchHost((t, d) => out.push([t, structuredClone(d)]), () => {}, () => {}), g = h.g, V = g.VM;
    h.start({ c: { id: 'c1', x: 0, z: 0, rot: 180 }, sg: -1, six: true, count: 4, seats: [['p1', null, null, null], ['p2', null, null, null]], names: { p1: '甲', p2: '乙' }, rules: { speed: 0.7, lv: 3 }, requireFrameAck: true }); clearInterval(h.timer);
    const M = { h, g, V, out, ack: true, id: 0 };
    M.run = (ms, each) => { for (const e = T + ms; T < e - 1e-6;) { T += step; if (M.ack) for (const id of ['p1', 'p2']) h.frameAcks?.has(id) && h.frameAcks.set(id, T); h.tick(); if (each && each()) return true; } return false; };
    M.at = (id, x, z) => { const [wx, wz] = g.vmW(x, z); h.receive('st', { x: wx, z: wz, y: 0, vx: 0, vz: 0, yaw: 0, p: 0 }, id); const p = g.NET.peers.get(id); Object.assign(p, { x: wx, z: wz }); p.last = { ...(p.last || {}), x: wx, z: wz, y: 0 }; };
    // 擺一球：座標用球場的；last＝誰最後碰的、kind＝哪一種
    M.ball = (x, y, z, vx, vy, vz, last, kind = 'bump', n = 1) => { const [a, b] = g.vmW(x, z), [c, d] = g.vmW(x + vx, z + vz), B = g.vmWireGetBall(); g.vmWireApply(B, { p: [a, y, b], v: [c - a, vy, d - b], q: [0, 0, 0, 1], s: [0, 0, 0] });
      V.phase = 'rally'; V.ball = B; V.touch = { team: g.vmTeamOf(last), n, last, blk: false }; B.lk = kind; B.floorHit = null; V.wire.order.seq++; V.wire.event = { seq: V.wire.order.seq, actor: last, kind, quality: 1, p: B.m.position.toArray() }; V.wire.history.length = 0; V.wire.dirty = true; return B; };
    M.claim = (id, at, kind, p, v, base = V.wire.order.seq) => { const req = { session: V.wire.session, round: V.wire.order.round, base, id: ++M.id, at, kind, quality: 1, ...(M.lw ? { lw: 1 } : {}), ball: { p, v, q: [0, 0, 0, 1], s: [0, 0, 0] } }; h.receive('match-claim', req, id); return V.wire.seen.get(`${id}:${req.id}`); };
    M.still = () => { for (const a of V.ai.values()) { a.x = Math.sign(a.x || 1) * 8.5; a.z = a.z > 0 ? 4 : -4; a.down = 30; } };   // 電腦都躺著，不干擾
    M.sd = g.vmSide(0); M.run(200); return M;
  };
  const near = (M, n) => { const S = M.sd; M.still(); M.at('p1', S * 5, 0); M.at('p2', -S * 5, 0); return M.ball(S * 5, 1, 0.6, 0, -4, 0, [...M.V.ai.keys()].find(i => M.g.vmTeamOf(i) === 1), 'spike'); };
  // 一
  for (const late of [false, true]) {
    const M = make(), b = near(M); let before = null; M.run(1500, () => { if (!b.floorHit) before = { at: T, p: b.m.position.toArray() }; return b.floorHit && T - b.floorT > 150; });
    assert(b.floorHit && M.V.phase === 'rally', '落地後在等真人的消息');
    const fr = M.out.filter(x => x[0] === 'match-frame').at(-1)[1]; assert(fr.ball?.floor && fr.ball.dn > 0 && fr.ball.lv[1] < -3 && Math.hypot(fr.ball.p[0] - fr.ball.floor[0], fr.ball.p[1] - 0.105, fr.ball.p[2] - fr.ball.floor[1]) > 0.1, '三、還沒判分：照舊送真的球和落點，多送落地多久、落地前的速度：' + JSON.stringify(fr.ball));
    const a = [...M.V.ai.values()].find(x => x.team === 0), n = M.V.touch.n; a.down = 0; M.g.vbLaunch && null; a.x = M.sd * 5; a.z = 0.6; M.run(60); assert(b.floorHit && M.V.touch.n === n, '落地後電腦沒有再碰');
    const ok = M.claim('p1', late ? b.floorT + 90 : before.at - 20, 'bump', before.p, [0, 6, 0]);
    assert.equal(ok, !late, late ? '落地後才碰：不算' : '落地前就碰到、消息晚到：算'); assert.equal(!!b.floorHit, late);
    if (late) { M.run(900); assert.equal(M.V.phase, 'dead', '等完就判分'); assert(M.out.some(([t, d]) => t === 'match-frame' && d.phase === 'dead' && d.ball?.floor && d.ball.dn == null), '判了分就不再送落地多久'); }
    M.h.stop();
  }
  // 二
  const wait = (say) => { const M = make(), b = near(M); M.run(1500, () => !!b.floorHit); const t0 = b.floorT; M.run(50); if (say) { const w = M.V.wire; M.h.receive('match-frame-ack', { session: w.session, frame: w.frame, down: M.g.vmWireKey({ round: w.order.round, seq: w.order.seq, event: w.event }) }, 'p1'); } M.run(1500, () => M.V.phase === 'dead'); M.h.stop(); return T - t0; };
  const A = wait(true), B = wait(false); assert(A < 100, '回報沒碰到：馬上判（' + Math.round(A) + ' 毫秒）'); assert(B > 590 && B < 660, '沒回報：等滿 0.6 秒（' + Math.round(B) + '）');
  // 四
  for (const save of [true, false]) {
    const M = make(), S = M.sd; M.still(); M.at('p1', S * 1, 0); M.at('p2', -S * 6, 0); const b = M.ball(S * 1, 1.2, 0, -S * 5, 0, 0, [...M.V.ai.keys()].find(i => M.g.vmTeamOf(i) === 0), 'bump'); let pre = null;
    M.run(1000, () => { if (!M.V.foul) pre = { at: T, p: b.m.position.toArray() }; return !!M.V.foul || M.V.phase !== 'rally'; }); assert(M.V.foul && M.V.phase === 'rally', '四、從網子下面過：先等一下再判'); const t0 = M.V.foul.at; M.run(80);
    if (save) { assert.equal(M.claim('p2', pre.at, 'bump', pre.p, [0, 6, 0]), false, '對面的人不能碰'); assert.equal(M.claim('p1', pre.at - 30, 'bump', pre.p, [0, 6, 0]), true, '過線前救到：算'); M.run(250); assert(!M.V.foul && M.V.phase === 'rally', '比賽繼續'); }
    else { M.run(400, () => M.V.phase === 'dead'); assert(M.V.phase === 'dead' && T - t0 < 230, '沒人救：0.2 秒後照判'); }
    M.h.stop();
  }
  // 五
  { const M = make(), S = M.sd, g = M.g; M.still(); M.at('p1', S * 0.5, 0.4); const foe = [...M.V.ai.keys()].find(i => g.vmTeamOf(i) === 1), mate = [...M.V.ai.values()].find(a => a.team === 0 && g.vm6Front(a.id));   // 後排不能攔
    { const R = M.V.rot[0], k = R.findIndex(i => i !== mate.id && g.vm6Front(i)), q = R.indexOf('p1'); if (!g.vm6Front('p1')) [R[k], R[q]] = [R[q], R[k]]; assert(g.vm6Front('p1') && g.vm6Front(mate.id)); }
    const b = M.ball(-S * 1.2, 2.9, 0, S * 14, 0, 0, foe, 'spike', 3); Object.assign(mate, { x: S * 0.5, z: -0.2, y: 0.7, down: 0, pose: 9, swingT: 1, vy: 0, blk: { jumped: true, t: 0 }, bs: 0 }); const base = M.V.wire.order.seq; let pre = null;
    for (let i = 0; i < 20 && M.V.touch.last !== mate.id; i++) { pre = { at: T, p: b.m.position.toArray() }; mate.y = 0.7; mate.blk ||= { jumped: true }; M.run(step); }
    assert(M.V.touch.last === mate.id && M.V.touch.blk, '電腦先攔到');  M.run(60);
    assert.equal(M.claim('p1', pre.at + 10, 'block', pre.p, [0, 3, 0], base), true, '五、真人那一下照樣算'); assert(M.V.touch.last === 'p1' && M.V.touch.blk, '最後碰的是真人');
    M.h.stop(); }
  // 六
  for (const long of [false, true, 'gone']) {
    const M = make(); M.ack = false; M.run(7000, () => { M.h.frameAcks?.set('p1', T); return M.h.subbed.has('p2'); }); assert(M.h.subbed.has('p2'), '斷線被代打'); M.ack = true; M.still();
    M.ball(0.5, 9, 0, 0, 9, 0, 'p1'); const hold = () => { M.V.ball.m.position.y = 9; M.V.ball.v.y = 0; }; const n = M.out.length; M.h.receive('room-match-sync', { fresh: 1 }, 'p2'); assert(M.h.subbed.has('p2'), '六、來回中不換');
    const t0 = T; M.run(long === 'gone' ? 6000 : 3000, () => { hold(); if (long !== 'gone') M.h.receive('ping', { t: T }, 'p2'); }); assert(M.h.subbed.has('p2') && M.V.phase === 'rally', '還在打：還沒換');
    if (long === 'gone') { M.V.phase = 'dead'; M.run(50); assert(M.h.subbed.has('p2') && M.V.ai.has('p2'), '等的時候又走掉：電腦繼續代打，場上不能空一個人'); M.h.receive('ping', { t: T }, 'p2'); M.run(50); assert(!M.h.subbed.has('p2'), '又收到他的消息：換回'); }
    else if (long) { M.run(11000, () => { hold(); M.h.receive('ping', { t: T }, 'p2'); return !M.h.subbed.has('p2'); }); assert(!M.h.subbed.has('p2') && Math.abs(T - t0 - 12000) < 200, '等太久也換：' + Math.round(T - t0)); }
    else { M.V.phase = 'dead'; M.run(50); assert(!M.h.subbed.has('p2') && !M.V.ai.has('p2'), '一死球就換回'); }
    assert(M.out.slice(n).some(([t, d]) => t === 'vm' && d.e === 'unsub') && M.out.slice(n).some(([t, d]) => t === 'vm' && d.e === 'start' && !d.subs), '送出換回和開賽資料'); M.h.stop();
  }
  // 七
  { const M = make(), g = M.g; M.run(20000, () => M.V.phase === 'serve' && ['p1', 'p2'].includes(g.vmServer()) && M.V.whDone); const s = g.vmServer(); assert(['p1', 'p2'].includes(s), '輪到真人發球'); const sd = g.vmSide(g.vmTeamOf(s)), [x, z] = g.vmW(sd * 9.3, 1), [x1, z1] = g.vmW(-sd * 5, 0);
    M.at(s, sd * 9.5, 1); M.h.receive('st', { x, z, y: 0, vx: 0, vz: 0, yaw: 0, p: 0, b: 1 }, s);
    assert.equal(M.claim(s, T - 2000, 'serve', [x, 2.5, z], [(x1 - x) * .8, 5, (z1 - z) * .8]), false, '七、舊網頁晚 2 秒的發球不收'); M.lw = true;
    assert.equal(M.claim(s, T - 2000, 'serve', [x, 2.5, z], [(x1 - x) * .8, 5, (z1 - z) * .8]), true, '七、晚 2 秒的發球照收'); M.h.stop(); }
  console.log('PASS land-over：落地後電腦和真人都不能再碰、晚到的救球照算、回報沒碰到就馬上判（' + Math.round(A) + ' 對 ' + Math.round(B) + ' 毫秒）、過網犯規等 0.2 秒、並排攔網算真人、死球才換回、發球晚到照收');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
