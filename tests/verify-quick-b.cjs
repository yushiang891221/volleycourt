'use strict';
// B 快（12-29 使用者「點一下就是給A快 長按一下下給B快 然後其他就是去拉高度跟方向」）
//   真人舉球員按住一下下（walk.setAim.qb，連線的跟著狀態送來）→ 電腦中間手跑到離舉球點約 2 m 起跳；太晚才選就照 A 快，兩種都要扣得到。TREE＝拿別的版本跑，SHOW=1 只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = process.env.TREE || path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, H = 'hum', cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ctl = fs.readFileSync(path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8'), net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
const fn = (n) => { const i = ctl.indexOf(`function ${n}(`); assert(i > 0, `找不到 ${n}`); const e = [ctl.indexOf('\nfunction ', i + 5), ctl.indexOf('\n//', i + 5)].filter((k) => k > 0); return ctl.slice(i, Math.min(...e)); };
let J = [];
const tap = new Function('vbCourt', 'VM', 'vmSmallCount', 'vbManualSetJumpers', `${fn('vbManualSetNeed')}\n${fn('vbManualSetTap')}; return vbManualSetTap`)(() => ({}), { on: true, six: false }, () => 0, () => J);
{ // 什麼時候有 B 快
  const ok = (o = {}) => new Function('VM', 'vmSmallCount', 'vmRotSet', 'vmSecond', 'vmMe', 'vmTeamOf', 'vm6Front', `${fn('vbQuickBOk')}; return vbQuickBOk()`)({ on: true, six: true, phase: 'rally', role: { me: 'S', mb: 'MB' }, team: [['me', 'mb'], []], ...o.VM }, () => o.small || 0, () => !!o.rot, () => o.second !== false, () => 'me', () => 0, () => o.front !== false);
  assert.equal(ok(), true); for (const o of [{ small: 4 }, { rot: true }, { second: false }, { front: false }, { VM: { six: false } }, { VM: { on: false } }]) assert.equal(ok(o), false, `不該有 B 快 ${JSON.stringify(o)}`);
}
assert.equal(tap({ x: 0, y: 2.1, z: 0 }, true), null, '沒有人跳就沒有 B 快的球路');
assert(/p2\.qb = !!d\.qb/.test(net) && /qb: walk\.setAim\?\.qb \|\| walk\.setQ\?\.manual\?\.qb/.test(net) && /!!st\.qb !== !!\(L && L\.qb\)/.test(net), '選了 B 快要馬上送給裁判');
assert(/a\.qb && !a\.back && vbQuickBOk\(\)\) manual\.tap = manual\.qb = true/.test(ctl), '放開時要記得是 B 快');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  function play(sel, seed, mins) {   // sel＝球到手前幾秒選 B；0＝一直是 A 快
    let clock = 1e5, x = 0, z = 0, ph = '', F = null; const R = { sets: 0, spike: 0, far: 0 }, seats = [Array(6).fill(null), Array(6).fill(null)];
    const make = () => { const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv: 3, to: 25, bestOf: 1, tactics: 'roles' }); return g; };
    const start = (g) => g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, seats), g0 = make(); start(g0); seats[0][Math.max(0, g0.VM.team[0].findIndex((id) => g0.VM.role[id] === 'S'))] = H;
    const g = make(), V = g.VM; g.NET.peers.set(H, { x: 0, z: 0, y: 0, ball: null, pose: 0 }); start(g); const me = g.NET.peers.get(H), idx = (id) => V.rot[0].indexOf(id), front = (id) => idx(id) >= 1 && idx(id) <= 3, Z = [[0, -3], [1, -3], [1, 0], [1, 3], [0, 3], [0, 0]];
    const L = (b) => { const p = b.m.position, [lx, lz] = g.vmL(p.x, p.z), [x1, z1] = g.vmL(p.x + b.v.x, p.z + b.v.z); return { x: lx, z: lz, y: p.y, vx: x1 - lx, vz: z1 - lz, vy: b.v.y }; };
    for (let i = 0; i < 3600 * mins; i++) {
      clock += 1000 / 60; if (V.phase === 'over') { start(g); continue; }
      const sd = g.vmSide(0), b = V.ball, T = V.touch; let tx = sd * 1.3, tz = -sd;
      if (V.phase === 'serve') { if (ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.srvTeam === 0) V.srvDl = clock - 5000; const f = Z[idx(H)]; tx = x = sd * (f[0] ? 3 : 6.6); tz = z = sd * f[1]; }
      if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; me.qb = false;
      if (b && V.phase === 'rally' && T.team === 0 && T.n === 1 && T.last !== H) {
        const B = L(b), disc = B.vy ** 2 + 19.6 * (B.y - 2.1), t = disc > 0 ? (B.vy + Math.sqrt(disc)) / 9.8 : 0; tx = sd * Math.max(.5, (B.x + B.vx * t) * sd + .1); tz = B.z + B.vz * t; me.qb = t / g.VB.ts < sel;
        if (B.vy < 0 && B.y <= 2.15 && B.y > 1.6 && Math.hypot(B.x - x, B.z - z) < .8 && Math.abs(B.x) <= 3) {
          const mb = V.team[0].find((id) => V.role[id] === 'MB' && V.ai.has(id) && front(id)), a = mb && V.ai.get(mb), p = b.m.position; J = [];
          if (a && !a.blk && (a.y > .02 || a.vy > 0) && a.x * sd > 0 && Math.abs(a.x) <= 2.6) { const [wx, wz] = g.vmW(sd * cl(Math.abs(a.x) - .1, .7, 2.5), a.z); J = [{ name: '快攻', x: wx, z: wz, y: 3.05, id: mb }]; }
          const Q = tap({ x: p.x, y: p.y, z: p.z }, sel > 0);
          if (Q) { b.setTo = mb; b.setFault = null; b.v.set(-Math.sin(Q.yaw) * Q.speed * Math.cos(Q.angle), Q.speed * Math.sin(Q.angle), -Math.cos(Q.yaw) * Q.speed * Math.cos(Q.angle)); b.acc = b.float = null; b.lk = 'set'; if ((a.z - B.z) * sd > 1.4) R.far++; g.vmOnTouch(b, H, 'set'); R.sets++; F = mb; }
        }
      }
      { const e = Math.hypot(tx - x, tz - z), m = Math.min(e, 4.6 * DT); if (e > .02) { x += (tx - x) / e * m; z += (tz - z) / e * m; } } [me.x, me.z] = g.vmW(x, z); g.step(DT);
      if (F && (V.phase !== 'rally' || V.touch.team !== 0 || V.touch.n !== 2)) { if (V.touch.team === 0 && V.touch.n >= 3 && V.touch.last === F && V.ball && V.ball.lk === 'spike') R.spike++; F = null; }
    }
    return R;
  }
  for (const [name, sel, far] of [['A 快', 0, 0], ['B 快（球到手前 0.8 秒選）', 0.8, 1], ['B 快（太晚，0.35 秒才選）', 0.35, 0]]) {
    const r = play(sel, 311, 10); console.log(`${name}：舉 ${r.sets} 球，扣到 ${r.spike}，在 1.4 m 外起跳 ${r.far}`); if (process.env.SHOW) continue;
    assert(r.sets >= 20, '球太少'); assert(r.spike / r.sets >= 0.85, `${name} 扣不到 ${r.spike}/${r.sets}`); if (far) assert(r.far / r.sets >= 0.8, `中間手沒有跑過去 ${r.far}/${r.sets}`); else assert(r.far / r.sets <= 0.15, `${name} 不該跑那麼遠 ${r.far}/${r.sets}`);
  }
  console.log('PASS A 快、B 快都打得到，太晚選就照 A 快');
})().catch((e) => { console.error(e); process.exit(1); });
