// 12-14 使用者：「有人反應會順移」「第三人稱看別人扣球都沒有打到球、離很遠」
//   真人助跑起跳扣球，別人的畫面上：起跳那一格不能瞬移、空中要跟著往前飄、擊球那一刻人要在球旁邊、落地不能再滑一段
//   node tests/verify-peer-jump.cjs [--old 提交]：拿舊版比（只印數字）
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), cp = require('node:child_process'), path = require('node:path');
const root = path.resolve(__dirname, '..'), oi = process.argv.indexOf('--old');
const src = oi > 0 ? cp.execFileSync('git', ['show', `${process.argv[oi + 1]}:src/gym/game/07-net.js`], { cwd: root, encoding: 'utf8', maxBuffer: 8e6 }) : fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
const a = src.indexOf('function netPeerSnapshot('), b = src.indexOf('// Match protocol 2', a); assert(a >= 0 && b > a);
let lat = 0.05;
const ctx = { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), netLat: () => lat, JUMP_G: 8.4, netFast: () => true, performance: { now: () => 0 }, Math, Number, Object, Infinity };
vm.createContext(ctx); vm.runInContext(src.slice(a, b), ctx);
// 12-26 畫面上的高度（netPeerTick 的 seeY）：起跳訊息晚到，第一格不能從地上直接變高快 50 公分；判定用的 p2.y 不變
const e0 = src.indexOf('  if (p2.jump && p2.eaS !== p2.jpS)'), e1 = src.indexOf('  const av = p2.av;', e0);
const see = e0 > 0 ? vm.runInContext(`(p2, y, dt) => { ${src.slice(e0, e1)} return sy; }`, ctx) : (p2, y) => (p2.seeY = y);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// 真人的路線：1.2 秒全速助跑（每秒 4.9 m）→ 起跳 → 空中每秒 air m → 落地後站住
const J = 1.2, G = 9.47, VY = 5.66, AIR = (2 * VY) / G, HIT = J + VY / G;
function truth(t, air) { const r = Math.min(t, J), f = Math.max(0, Math.min(t - J, AIR)), up = t > J && t < J + AIR; return { x: 4.9 * r + air * f, z: 0, y: up ? VY * f - 0.5 * G * f * f : 0, vx: t < J ? 4.9 : up ? air : 0, vz: 0, yaw: Math.PI / 2 }; }
function run(net, air) {
  lat = net.lat; const pk = []; let last = 0, sv = 0;
  for (let t = 0, jumped = false; t < 4; t += 1 / 60) {
    const T = truth(t, air); sv += (T.vx - sv) * (1 - Math.exp(-10 / 60));   // 送出的速度是平滑過的（07-net netUpdate）
    const force = !jumped && t >= J; if (!force && t - last < 0.066) continue; last = t; if (force) jumped = true;
    const at = t + net.lat + (rnd() < net.bad ? 0.08 + rnd() * 0.12 : rnd() * 0.015);
    pk.push({ at, d: { tm: +(t + 1000).toFixed(2), x: +T.x.toFixed(2), z: 0, y: +T.y.toFixed(2), yaw: T.yaw, vx: +sv.toFixed(2), vz: 0, jp: t >= J ? { s: 1, vy: VY, g: G } : undefined } });
  }
  for (let i = 1; i < pk.length; i++) pk[i].at = Math.max(pk[i].at, pk[i - 1].at);   // 連線保證順序
  const p = { id: 'o', x: 0, z: 0, yaw: 0, buf: [] }, R = { step: 0, hit: 0, hitY: 0, back: 0, up: 0, seeHit: 0 }; let i = 0;
  for (let t = 0.3; t < 3.6; t += 1 / 60) {
    const ox = p.x, seen = p.seen;
    while (i < pk.length && pk[i].at <= t) ctx.netPeerSnapshot(p, pk[i++].d, t * 1000);
    if (!p.last) continue;
    [p.x, p.z, p.yaw, p.y] = ctx.netPeerPlayback(p, 1 / 60, t * 1000);
    { const y0 = p.seeY || 0, y1 = see(p, p.y, 1 / 60); R.up = Math.max(R.up, Math.abs(y1 - y0)); if (t >= HIT + net.lat && !R.d2) { R.d2 = 1; R.seeHit = Math.abs(y1 - p.y); } }
    if (!seen || t < 0.6) continue;
    R.step = Math.max(R.step, Math.abs(p.x - ox)); R.back = Math.max(R.back, ox - p.x);
    if (t >= HIT + net.lat && !R.done) { R.done = 1; const H = truth(HIT, air); R.hit = Math.abs(p.x - H.x); R.hitY = Math.abs(p.y - H.y); }   // 擊球的訊息到、球從擊球點飛出去的那一格
  }
  R.end = Math.abs(p.x - truth(9, air).x); return R;
}
const NETS = { '網路好': { lat: 0.05, bad: 0 }, '無線網路忽快忽慢': { lat: 0.08, bad: 0.12 } };
for (const [name, net] of Object.entries(NETS)) for (const air of [1.7, 3.1]) {
  const N = 60, W = { step: 0, hit: 0, hitY: 0, back: 0, end: 0, up: 0, seeHit: 0 }; let sum = 0;
  for (let n = 0; n < N; n++) { const r = run(net, air); sum += r.hit; for (const k of Object.keys(W)) W[k] = Math.max(W[k], r[k]); }
  console.log(`${name}／空中每秒 ${air} m：擊球時人離真正位置 平均 ${(sum / N * 100).toFixed(0)}、最多 ${(W.hit * 100).toFixed(0)} cm；高度差最多 ${(W.hitY * 100).toFixed(0)} cm；一格最多移動 ${(W.step * 100).toFixed(0)} cm；倒退一格最多 ${(W.back * 100).toFixed(0)} cm；最後停的位置差 ${(W.end * 100).toFixed(0)} cm；畫面上一格最多升降 ${(W.up * 100).toFixed(0)} cm；擊球時畫面高度補完差 ${(W.seeHit * 100).toFixed(0)} cm`);
  if (oi < 0) { assert(W.hit < 0.45, '擊球時人離球太遠'); assert(W.step < 0.24, '有一格瞬移'); assert(W.back < 0.06, '往後滑'); assert(W.up < 0.2, '起跳那一格突然變高'); assert(W.seeHit < 0.01, '擊球時高度還沒補完'); assert(W.end < 0.05, '停的位置不對'); }
}
console.log('PASS 真人起跳扣球：人跟著球、不瞬移');
