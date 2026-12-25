// 12-14 使用者：「多真人我看還是會卡欸 會順移」
//   用遊戲自己的送出（netTick）和播放（netPeerPlayback）程式，中間接模擬的網路，量別人畫面上的人：
//   卡住＝本人在跑、畫面上的人停著；順移＝畫面上的人一下衝得比遊戲裡跑最快還快很多；落後＝離本人現在位置多遠
//   node tests/verify-peer-smooth.cjs [--old 提交]：拿舊版比（只印數字）
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), cp = require('node:child_process'), path = require('node:path');
const root = path.resolve(__dirname, '..'), oi = process.argv.indexOf('--old');
const src = oi > 0 ? cp.execFileSync('git', ['show', `${process.argv[oi + 1]}:src/gym/game/07-net.js`], { cwd: root, encoding: 'utf8', maxBuffer: 8e6 }) : fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, a); return src.slice(i, j); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), F = 1 / 60;
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 本人：照遊戲的跑法（慢跑 2.6、衝刺 4.9 m/s，按鍵一按就換方向）、停下、助跑起跳、落地接著跑
function route(sec) {
  const P = []; let x = 0, z = 0, y = 0, vx = 0, vz = 0, vy = 0, air = null, left = 0.5, s = 0, yaw = 0, moving = false, jumpSoon = false;
  for (let i = 0; i < sec * 60; i++) {
    if (!air && (left -= F) <= 0) {
      if (jumpSoon) { jumpSoon = false; air = { vx: vx * 0.35, vz: vz * 0.35, vy: 5.66, g: 9.47 }; s++; left = 0.05 + rnd() * 0.5; }
      else {
        moving = !moving || rnd() < 0.6; const sp = moving ? (rnd() < 0.5 ? 4.9 : 2.6) : 0;
        let a = rnd() * 6.283; if (Math.hypot(x, z) > 4) a = Math.atan2(-z, -x) + (rnd() - 0.5);
        vx = Math.cos(a) * sp; vz = Math.sin(a) * sp; left = moving ? 0.25 + rnd() * 0.9 : 0.2 + rnd() * 1.2; jumpSoon = moving && rnd() < 0.3; if (moving) yaw = a;
      }
    }
    const ux = air ? air.vx : vx, uz = air ? air.vz : vz; x += ux * F; z += uz * F;
    if (air) { y += air.vy * F - 0.5 * air.g * F * F; air.vy -= air.g * F; if (y <= 0) { y = 0; air = null; } }
    P.push({ x, z, y, yaw, sp: Math.hypot(ux, uz), air: !!air, jp: s ? { s, vy: 5.66, g: 9.47 } : undefined, lift: !!air && y < 0.1 && air.vy > 5 });
  }
  return P;
}
// 用遊戲的 netTick 送（比賽打球中、台北伺服器的節奏）
function send(P) {
  let now = 0; const out = [], C = { performance: { now: () => now }, Math, Number, JSON, clamp, VM: { on: true, host: false, phase: 'rally', wire: { offsetN: 9 }, hostId: 'srv' }, NET: { on: true, peers: new Map(), pingT: 1e12, lastSt: 0, name: 't' }, NETQ: { slow: 1 }, JS_REL: 0.3,
    walk: {}, window: {}, document: { hidden: false }, staGame: () => false, camera: { position: { y: 1.7 } }, EYE: 1.7, walkUpY: () => Math.max(0, C.camera.position.y - 1.7), myPoseCode: () => (C.walk.up ? 5 : 0), SET_CODE: new Set([2, 20, 22, 23]), setLowK: () => 0, myTitle: () => '', myChar: () => null, myWornForNet: () => null, netFast: () => true, balls: [] };
  C.NET.tx = { publish: (t, d) => { if (t === 'st') out.push({ at: now, d: JSON.parse(JSON.stringify(d)) }); } };
  vm.createContext(C); vm.runInContext(cut('function netTick(', '  // 對方的人形') + '\n}', C);
  let js = 0;
  for (let i = 0; i < P.length; i++) { now = (i + 1) * 1000 / 60; const p = P[i]; C.walk.x = p.x; C.walk.z = p.z; C.walk.yaw = p.yaw; C.walk.up = p.air; C.camera.position.y = 1.7 + p.y; if (p.jp && p.jp.s !== js) { js = p.jp.s; C.NET.jp = p.jp; C.NET.forceSt = true; } C.netTick(F, now); }
  return out;
}
// 網路：base 延遲、jit 平常的抖動、spike 偶爾晚到、stall 每隔幾秒整條卡住一下（無線網路／手機掉包，後面的全部排隊一起到）、batch 五個人以上伺服器 0.04 秒合一包
function wire(pk, n) {
  const R = []; let prev = 0, block = [-1, -1], next = n.stall ? 2000 + rnd() * 3000 : Infinity;
  for (const k of pk) {
    if (k.at > next) { block = [next, next + n.stall * (0.5 + rnd() * 0.7)]; next += 2000 + rnd() * 4000; }
    let a = k.at + n.base + rnd() * n.jit + (rnd() < (n.spike || 0) ? 60 + rnd() * 140 : 0);
    if (k.at >= block[0] && k.at < block[1]) a = Math.max(a, block[1] + n.base);
    if (n.batch) a = Math.ceil(a / 40) * 40;
    prev = a = Math.max(a, prev); R.push({ at: a, d: k.d });
  }
  return R;
}
function play(P, pk, n) {
  let now = 0; const C = { performance: { now: () => now }, Math, Number, Object, Infinity, clamp, netLat: () => (n.base + 16) / 1000, JUMP_G: 8.4, netFast: () => true, NETSTAT: { starve: 0 } };
  vm.createContext(C); vm.runInContext(cut('function netPeerSnapshot(', '// Match protocol 2'), C);
  const p = { id: 'o', x: 0, z: 0, yaw: 0, buf: [] }, S = { freeze: 0, rush: 0, top: 0, lag: 0, lagN: 0, air: 0, airN: 0, wob: 0, wobN: 0, hitOff: 0, hitN: 0, back: 0 }; let i = 0, V = [0, 0];
  for (let f = 60; f < P.length; f++) {
    now = (f + 1) * 1000 / 60 + 5; while (i < pk.length && pk[i].at <= now) C.netPeerSnapshot(p, pk[i++].d, pk[i - 1].at);
    if (!p.last) continue; const ox = p.x, oz = p.z, seen = p.seen;
    [p.x, p.z, p.yaw, p.y] = C.netPeerPlayback(p, F, now); if (!seen || f < 120) continue;
    const vx = (p.x - ox) / F, vz = (p.z - oz) / F, sp = Math.hypot(vx, vz), T = P[f];
    // 過去 0.1～0.5 秒本人都在跑（畫面晚一點播也該在跑）→ 這一格畫面上幾乎不動＝卡住
    let run = true; for (let q = 6; q <= 30 && run; q += 2) run = P[f - q].sp > 2 && !P[f - q].air; if (run && !T.air && P[f - 3].sp > 2 && sp < 0.6) S.freeze++;
    if (sp > 7) S.rush++; S.top = Math.max(S.top, sp);   // 遊戲裡跑最快 4.9
    S.wob += Math.hypot(vx - V[0], vz - V[1]) ** 2; S.wobN++; V = [vx, vz];
    const e = Math.hypot(p.x - T.x, p.z - T.z); if (T.air) { S.air += e; S.airN++; } else { S.lag += e; S.lagN++; }
    if (T.air && !P[f].lift && T.y > 1.3 && P[f - 1].y <= T.y && P[f + 1] && P[f + 1].y < T.y) { const g = Math.min(P.length - 1, f + Math.round(n.base / 1000 * 60)); S.want = { f: g, x: T.x, z: T.z }; }   // 最高點擊球：等擊球的訊息到我這裡那一格再量
    if (S.want && f === S.want.f) { S.hitOff += Math.hypot(p.x - S.want.x, p.z - S.want.z); S.hitN++; S.want = null; }
  }
  return S;
}
const NETS = {
  '網路好': { base: 25, jit: 8 }, '網路好＋六人以上': { base: 25, jit: 8, batch: 1 },
  '家用無線': { base: 35, jit: 40, spike: 0.04 }, '手機網路＋六人': { base: 55, jit: 60, spike: 0.08, batch: 1 }, '偶爾整條卡住 0.3 秒': { base: 40, jit: 25, stall: 300 }, '很差（常卡 0.6 秒）': { base: 70, jit: 60, spike: 0.08, stall: 600 }
};
const SEC = 60, RUNS = 6, res = {};
for (const [name, n] of Object.entries(NETS)) {
  const A = {}; let top = 0;
  for (let r = 0; r < RUNS; r++) { seed = 1000 + r * 77; const P = route(SEC), s = play(P, wire(send(P), n), n); for (const k of Object.keys(s)) if (typeof s[k] === 'number') A[k] = (A[k] || 0) + s[k]; top = Math.max(top, s.top); }
  const m = RUNS * SEC / 60, o = res[name] = { freeze: A.freeze / m, rush: A.rush / m, top, lag: A.lag / A.lagN * 100, air: A.air / A.airN * 100, hit: A.hitOff / A.hitN * 100, wob: Math.sqrt(A.wob / A.wobN) };
  console.log(`${name}：每分鐘 卡住 ${o.freeze.toFixed(0)} 格、衝太快 ${o.rush.toFixed(0)} 格（最快每秒 ${top.toFixed(1)} m）；離本人 地上 ${o.lag.toFixed(0)}、空中 ${o.air.toFixed(0)} cm；擊球時差 ${o.hit.toFixed(0)} cm；抖動 ${o.wob.toFixed(2)}`);
}
// 電腦隊友（伺服器裁判）：同一套網路，照現在時間畫
const asrc = oi > 0 ? cp.execFileSync('git', ['show', `${process.argv[oi + 1]}:src/gym/game/13-match-6v6.js`], { cwd: root, encoding: 'utf8', maxBuffer: 8e6 }) : fs.readFileSync(path.join(root, 'src/gym/game/13-match-6v6.js'), 'utf8');
const ai = {};
for (const [name, n] of Object.entries(NETS)) {
  let rush = 0, freeze = 0, off = 0, N = 0;
  for (let r = 0; r < 3; r++) {
    seed = 500 + r; const P = route(SEC), rows = [], X = [0, 0];
    // 電腦起步、轉彎是慢慢加速的（每秒 14 m/s），不起跳
    let x = 0, z = 0, vx = 0, vz = 0; const T = P.map((p, i) => { const q = P[Math.max(0, i - 1)], wx = p.air ? 0 : (p.x - q.x) * 60, wz = p.air ? 0 : (p.z - q.z) * 60, dx = wx - vx, dz = wz - vz, d = Math.hypot(dx, dz), k = Math.min(1, 14 * F / Math.max(d, 1e-6)); vx += dx * k; vz += dz * k; x += vx * F; z += vz * F; return { x, z, sp: Math.hypot(vx, vz) }; });
    for (let i = 0; i < T.length; i += 4) rows.push({ at: (i + 1) * 1000 / 60, d: ['a', +T[i].x.toFixed(2), +T[i].z.toFixed(2), 0, 0, 1, 0, null, (i + 1) / 60] });
    const C = { clamp, Math, Infinity, netLat: () => n.base / 1000, VM: { wire: {}, hostId: 'srv' } }; vm.createContext(C);
    const i0 = asrc.indexOf('function vmAiSnapshot('); vm.runInContext(asrc.slice(i0, asrc.indexOf('function vmRenderAi(', i0)), C);
    const pk = wire(rows, { ...n, batch: 0 }), a = { netOffset: 0 }; let j = 0;
    for (let f = 30; f < T.length; f++) {
      const now = (f + 1) * 1000 / 60; while (j < pk.length && pk[j].at <= now) { C.vmAiSnapshot(a, pk[j].d, pk[j].at); j++; }
      const [nx, nz] = C.vmAiPlayback(a, F, now, X[0], X[1]), sp = Math.hypot(nx - X[0], nz - X[1]) / F; X[0] = nx; X[1] = nz; if (f < 120) continue;
      let run = true; for (let q = 0; q <= 24 && run; q += 2) run = T[f - q].sp > 1.5; if (run && sp < 0.5) freeze++; if (sp > 6.5) rush++; off += Math.hypot(nx - T[f].x, nz - T[f].z); N++;
    }
  }
  const o = ai[name] = { rush: rush / 3, freeze: freeze / 3, off: off / N * 100 };
  console.log(`電腦／${name}：每分鐘 卡住 ${o.freeze.toFixed(0)} 格、衝太快 ${o.rush.toFixed(0)} 格；離真正位置 ${o.off.toFixed(0)} cm`);
}
if (oi < 0) {
  for (const k of ['網路好', '網路好＋六人以上', '家用無線', '手機網路＋六人']) { assert(res[k].rush < 1, `${k}：有人瞬間衝出去`); assert(res[k].freeze < 6, `${k}：有人卡住`); assert(res[k].lag < 75, `${k}：落後太多`); assert(res[k].hit < 14, `${k}：擊球時人離球太遠`); assert(ai[k].rush < 1 && ai[k].freeze < 12, `${k}：電腦衝／卡`); }
  assert(res['偶爾整條卡住 0.3 秒'].rush < 15 && res['很差（常卡 0.6 秒）'].rush < 30, '網路卡住後追太快');
  console.log('PASS 多真人：不卡、不順移');
}
