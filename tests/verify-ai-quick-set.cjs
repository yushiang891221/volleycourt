'use strict';
// 真人舉快攻，電腦要來得及打（12-25 使用者「有人說他舉快攻給 AI 他都來不及」）。以前 2～5 人的場打到 0～3%、6 對 6 約一半：
//   沒有人先跳，球照樣 0.3 秒飛到網前中間的固定點；攔中四次有一次不跳；他離網 2 m 多起跳，球只送到離網 1.4 m
// 真人一直是舉球員，每次到位球都舉快攻；球路直接用網頁的 vmQuickBall（11-volley-control.js）。TREE、CTRL＝拿別的版本跑，SHOW=1 只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = process.env.TREE || path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum', cl = (v, a, b) => Math.max(a, Math.min(b, v));
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), CF = require(path.join(root, 'js/court-formations.js')) && globalThis.CourtFormations || globalThis.CourtFormations;
  const ctl = fs.readFileSync(process.env.CTRL || path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8'), i0 = ctl.indexOf('function vmQuickBall('), i1 = ctl.indexOf('function vbDoSet('); assert(i0 > 0 && i1 > i0, '找不到 vmQuickBall');
  const quickBall = new Function('clamp', ctl.slice(i0, i1) + ';return vmQuickBall')(cl);
  assert(/const qk = [^\n]*vmQuickMate\(/.test(ctl), 'vbDoSet 沒有用 vmQuickMate');
  { // 12-26 連線時（伺服器當裁判）電腦的 a.x、a.z 停在開場那一點，要瞄畫面上他站的地方；正在攔網的不舉給他
    const six = fs.readFileSync(path.join(root, 'src/gym/game/13-match-6v6.js'), 'utf8'), now = six.match(/^const vmPosNow = .*$/m)[0], two = fs.readFileSync(path.join(root, 'src/gym/game/12-match-2v2.js'), 'utf8'), pos = two.slice(two.indexOf('function vmPos('), two.indexOf('const vmName = ')), j0 = ctl.indexOf('function vmQuickMate('), av = (x, z) => ({ g: { position: { x, z } } });
    const mk = (host, pose = 0) => new Function('clamp', 'VM', 'NET', 'VB', `const vmMe = () => 'me', vmTeamOf = () => 0, vmSide = () => 1, vm6Front = () => true, vmL = (x, z) => [x, z], walk = { x: 0, z: 0 }; ${pos}\n${now}\n${ctl.slice(j0, i1)}; return vmQuickMate(1.5, 0);`)(cl, { host, six: true, role: { mb: 'MB' }, team: [['me', 'mb'], []], ai: new Map([['mb', { x: 8, z: 4, y: 0.5, vy: 0, pose, av: av(2, 1) }]]) }, { peers: new Map() }, { ts: 0.7 });
    const q = mk(false); assert(q && Math.abs(q.x - 1.9) < 0.01 && Math.abs(q.z - 1) < 0.01, `連線時要瞄畫面上的位置 ${JSON.stringify(q)}`); assert.equal(mk(true).z, 4, '自己當主機照原本的'); assert.equal(mk(false, 9), null, '攔網中不舉給他');
    const body = ctl.slice(i1, ctl.indexOf('else if (mbq) { /* 快攻已經處理 */ }', i1)); assert(body.length > 100 && !/vmPos\(id\)|a\.x, z: a\.z/.test(body), '舉給電腦都要看 vmPosNow'); }
  const zones = (n) => (n === 6 ? [[0, -3], [1, -3], [1, 0], [1, 3], [0, 3], [0, 0]].map(([front, L]) => ({ front: !!front, L })) : CF.get(n));
  function play(n, lv, seed) {
    let clock = 1e5, x = 0, z = 0, ph = '', F = null; const R = { sets: 0, hit: 0, spike: 0, ready: 0 }, seats = [Array(n).fill(null), Array(n).fill(null)];
    const make = () => { const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv, to: 25, bestOf: 1, tactics: 'roles' }); return g; };
    const start = (g) => { const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats); };
    const g0 = make(); start(g0); seats[0][n === 2 ? 0 : Math.max(0, g0.VM.team[0].findIndex((id) => g0.VM.role[id] === 'S'))] = H;
    const g = make(), V = g.VM; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); start(g); const me = g.NET.peers.get(H), idx = (id) => V.rot[0].indexOf(id);
    const OLD = {}; for (const [id, a] of V.ai) OLD[id] = { x: a.x, z: a.z };
    const L = (b) => { const p = b.m.position, [lx, lz] = g.vmL(p.x, p.z), [x1, z1] = g.vmL(p.x + b.v.x, p.z + b.v.z); return { x: lx, z: lz, y: p.y, vx: x1 - lx, vz: z1 - lz, vy: b.v.y }; };
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; const sd = g.vmSide(0), b = V.ball, T = V.touch; let tx = sd * 1.6, tz = -sd;
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; const f = n === 2 ? { front: false, L: 2 } : zones(n)[idx(H)]; tx = x = sd * (f.front ? 3 : 6.6); tz = z = sd * f.L; }
      if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase;
      if (b && V.phase === 'rally' && T.team === 0 && T.n === 1 && T.last !== H) {
        const B = L(b), disc = B.vy ** 2 + 19.6 * (B.y - 2.1), t = disc > 0 ? (B.vy + Math.sqrt(disc)) / 9.8 : 0; tx = sd * Math.max(.5, (B.x + B.vx * t) * sd + .25); tz = B.z + B.vz * t;
        if (B.vy < 0 && B.y <= 2.1 && B.y > 1.6 && Math.hypot(B.x - x, B.z - z) < .8 && Math.abs(B.x) <= 3) {
          const near = (id) => Math.hypot(V.ai.get(id).x - x, V.ai.get(id).z - z), front = V.team[0].filter((id) => V.ai.has(id) && (n === 2 || zones(n)[idx(id)].front)).sort((p, q) => near(p) - near(q)), id = front.find((q) => n === 6 && V.role[q] === 'MB') || front[0], a = V.ai.get(id);
          if (a && !a.blk) {
            const air = a.y > .02 || a.vy > 0, r = quickBall(x, z, { ...(process.env.STALE ? OLD[id] : { x: a.x, z: a.z }), air }, sd, g.VB.ts), [wx, wz] = g.vmW(r.x, r.z), p = b.m.position;
            b.setTo = id; b.setFault = null; b.v.set((wx - p.x) / r.T, (r.y - p.y) / r.T + 4.9 * r.T, (wz - p.z) / r.T); b.acc = b.float = null; b.lk = 'set'; g.vmOnTouch(b, H, 'set'); R.sets++; if (air) R.ready++; F = id;
          }
        }
      }
      { const e = Math.hypot(tx - x, tz - z), m = Math.min(e, 4.6 * DT); if (e > .02) { x += (tx - x) / e * m; z += (tz - z) / e * m; } } [me.x, me.z] = g.vmW(x, z); g.step(DT);
      if (F && (V.phase !== 'rally' || V.touch.team !== 0 || V.touch.n !== 2)) { if (V.touch.team === 0 && V.touch.n >= 3 && V.touch.last === F) { R.hit++; if (V.ball && V.ball.lk === 'spike') R.spike++; } F = null; }
    }
    return R;
  }
  // 12-29：4 對 4 只跑 2 場（41 球）會剛好抽到 85%，跑 24 場是 93%（改前改後一樣）→ 多跑幾場，九成的標準不變
  for (const [n, lv, seeds] of [[2, 3, 2], [3, 3, 3], [4, 3, 8], [5, 3, 4], [6, 1, 1], [6, 3, 2]]) {
    const S = { sets: 0, hit: 0, spike: 0, ready: 0 }; for (let s = 0; s < seeds; s++) { const r = play(n, lv, 311 + s * 7919); for (const k in r) S[k] += r[k]; }
    console.log(`${n} 對 ${n} 強度 ${lv}：真人舉快攻 ${S.sets} 次，電腦打到 ${S.hit}（扣 ${S.spike}），舉的時候已經跳起來 ${S.ready}`); if (process.env.SHOW) continue;
    assert(S.sets >= 10, '球太少'); assert(S.hit / S.sets >= 0.9, `${n} 對 ${n}：電腦來不及打 ${S.hit}/${S.sets}`); if (n === 6) assert(S.ready / S.sets >= 0.8, `攔中沒有先跳 ${S.ready}/${S.sets}`);
  }
  console.log('PASS 真人舉快攻，電腦來得及打');
})().catch((e) => { console.error(e); process.exit(1); });
