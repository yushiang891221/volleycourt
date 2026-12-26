// 12-27 使用者「為什麼魚躍碰到球…感覺都是用別的部位碰到」：連線看別人撲救，球畫在現在、人畫在 0.1～0.3 秒前 → 碰球那刻人還在 1 公尺後面
//   現在（07-net.js netDiveAt）撲救照固定的路線走到現在：碰球那刻人要在他本人的位置、不能一下衝過去、滑滾完停的地方一樣；只改收的一方
//   node tests/verify-dive-peer.cjs [--old 提交]：拿舊版比（只印數字）
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), cp = require('node:child_process'), path = require('node:path');
const root = path.resolve(__dirname, '..'), oi = process.argv.indexOf('--old'), old = oi > 0;
const src = (old ? cp.execFileSync('git', ['show', `${process.argv[oi + 1]}:src/gym/game/07-net.js`], { cwd: root, encoding: 'utf8', maxBuffer: 8e6 }) : fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8')).replaceAll('\r\n', '\n');
const a = src.indexOf('function netPeerSnapshot('), b = src.indexOf('// Match protocol 2', a); assert(a >= 0 && b > a);
const walkJs = fs.readFileSync(path.join(root, 'src/gym/game/05-walk.js'), 'utf8');
for (const k of ['dv.t / 0.45', '(e - 0.6) / 0.4 * (walk.diveFish === true ? 0.4 : walk.diveFish === false ? 0.45', 'l * 0.55', '0.6 * (1 - u ** 1.5)', '(1 - u) ** 1.2']) assert(walkJs.includes(k), '撲救的路線改了（05-walk.js）：netDiveD 也要一起改 → ' + k);
let lat = 0.05; const VM = { on: true, host: false, ball: { m: { position: {} }, v: {}, rest: 0 } }; let aim = null;   // aim：球會掉在哪（他就是往那裡撲）
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ctx = vm.createContext({ clamp, netLat: () => lat, JUMP_G: 8.4, netFast: () => true, performance: { now: () => 0 }, VM, vbPredict: () => aim, Math, Number, Object, Infinity });
vm.runInContext(src.slice(a, b), ctx);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, F = 1 / 60, T0 = 1;   // 第 1 秒撲出去
// 他本人的路線：跟 05-walk.js 一樣一格一格走（先站著或跑著，撲出去，落地滑／滾，停住）
function path0(run, sp, ang, fish) {
  const R = []; let x = 0, z = 0, px = 0, pz = 0, sx = 0, sz = 0, down = -1; const dx = Math.sin(ang), dz = Math.cos(ang), yaw = Math.atan2(-dx, -dz), H = 1 / 120;
  for (let t = 0; t < 3.4; t += H) {
    let v = t < T0 ? (t > 0.4 ? run : 0) : 0; const q = t - T0;
    if (q >= 0 && q < 0.45) { const e = q / 0.45; v = sp * (e < 0.6 ? 1 : 1 - ((e - 0.6) / 0.4) * (fish ? 0.4 : 0.45)); }
    else if (q >= 0.45) { const u = (q - 0.45) / (fish ? 0.22 : 0.6); if (u < 1) v = fish ? sp * 0.6 * (1 - u ** 1.5) : Math.max(sp * 0.55, 2.6) * (1 - u) ** 1.2; }
    x += dx * v * H; z += dz * v * H; const k = 1 - Math.exp(-H * 10); sx += ((x - px) / H - sx) * k; sz += ((z - pz) / H - sz) * k; px = x; pz = z;
    R.push({ t, x, z, vx: sx, vz: sz, yaw: fish ? yaw : yaw + Math.PI / 2, p: q >= 0 && q < (fish ? 1.2 : 1.65) ? (fish ? 10 : 11) : 0 });
  }
  return R;
}
function go(net, run, sp, ang, fish, host) {
  lat = net.lat; VM.host = !!host; const P = path0(run, sp, ang, fish), S0 = P[T0 * 120]; aim = { x: S0.x + Math.sin(ang) * sp * 0.4, z: S0.z + Math.cos(ang) * sp * 0.4 }; const at = (t) => P[clamp(Math.round(t * 120), 0, P.length - 1)], pk = []; let last = -1, lp = 0, lx = 9, lz = 9;
  for (let t = 0; t < 3.3; t += F) { const q = at(t), mv = Math.hypot(q.x - lx, q.z - lz) > 0.05; if (!((q.p !== lp && t - last > 0.06) || t - last > (mv ? 0.066 : 0.3))) continue; last = t; lp = q.p; lx = q.x; lz = q.z; pk.push({ at: t + net.lat + (rnd() < net.bad ? 0.04 + rnd() * 0.06 : rnd() * 0.012), d: { ...q, tm: +(t + 500).toFixed(3), x: +q.x.toFixed(2), z: +q.z.toFixed(2), y: 0, vx: +q.vx.toFixed(2), vz: +q.vz.toFixed(2) } }); }
  for (let i = 1; i < pk.length; i++) pk[i].at = Math.max(pk[i].at, pk[i - 1].at);
  const p = { id: 'o', x: 0, z: 0, yaw: 0, buf: [], av: {} }, R = { hit: 0, max: 0, back: 0, end: 0 }; let i = 0; const ux = Math.sin(ang), uz = Math.cos(ang);
  for (let t = 0.2; t < 3.2; t += F) {
    while (i < pk.length && pk[i].at <= t) { if (ctx.netPeerSnapshot(p, pk[i].d, t * 1000)) p.pose = pk[i].d.p; i++; }
    if (!p.last) continue; const ox = p.x, oz = p.z; [p.x, p.z, p.yaw, p.y] = ctx.netPeerPlayback(p, F, t * 1000); if (t < T0) continue;
    const s = (p.x - ox) * ux + (p.z - oz) * uz; R.max = Math.max(R.max, Math.hypot(p.x - ox, p.z - oz) / F); R.back = Math.max(R.back, -s);
    if (t >= T0 + 0.32 && !R.done) { R.done = 1; const q = at(t); R.hit = Math.hypot(p.x - q.x, p.z - q.z); }
  }
  const E = P[P.length - 1]; R.end = Math.hypot(p.x - E.x, p.z - E.z); R.dvN = p.av._dvN; return R;
}
const NETS = { '網路好': { lat: 0.045, bad: 0, hit: 0.25 }, '一般': { lat: 0.08, bad: 0.1, hit: 0.45 } }; let bad = 0;
for (const [nm, net] of Object.entries(NETS)) for (const fish of [true, false]) for (const run of [0, 4]) {
  const W = { hit: 0, max: 0, back: 0, end: 0 }, mean = []; for (let n = 0; n < 12; n++) { const r = go(net, run, 3.5 + (n % 5), n * 0.9, fish); mean.push(r.hit); for (const k in W) W[k] = Math.max(W[k], r[k]); }
  const m = mean.reduce((s, v) => s + v, 0) / 12; console.log(`${nm} ${fish ? '前撲' : '側撲'} ${run ? '跑著撲' : '站著撲'}：碰球那刻離本人 平均 ${Math.round(m * 100)}、最多 ${Math.round(W.hit * 100)} 公分；最快每秒 ${W.max.toFixed(1)} 公尺；往回 ${Math.round(W.back * 100)} 公分；停下來差 ${Math.round(W.end * 100)} 公分`);
  if (m > net.hit || W.max > 14 || W.back > 0.06 || W.end > 0.06) bad++;
}
if (!old) {
  assert.equal(bad, 0, '連線看別人撲救：人跟不上本人、衝太快、或往回拉');
  assert.equal(go(NETS['網路好'], 4, 6, 0.3, true, true).dvN, undefined, '裁判那台不能改位置（判定照舊）');
  const p = { id: 'o', x: 0, z: 0, yaw: 0, buf: [], av: {}, pose: 0 }; assert.equal(ctx.netDiveAt({ ...p, buf: [{ t: 0, x: 0, z: 0 }] }, { x: 0, z: 0 }, F, 10), null, '沒在撲的人照舊');
  assert.match(fs.readFileSync(path.join(root, 'tools/build-headless.cjs'), 'utf8'), /netDiveD netDiveAt/, '伺服器不用這一段');
  // 12-27：p2.dv 是他用什麼裝置（文字），撲救不能拿去用——以前重連剛好有人在撲，畫面整個停住，裝置圖示也會不見
  { const q = { id: 'o', x: 0, z: 0, yaw: 0, buf: [], av: {}, dv: 'pc' }; for (let i = 0; i < 12; i++) { const d = { x: i * 0.2, z: 0, yaw: 0, y: 0, p: i > 3 ? 10 : 0, t: i * 0.066, ts: i * 66 }; if (ctx.netPeerSnapshot(q, d, i * 66 + (i % 3) * 9)) q.pose = d.p; if (q.last) ctx.netPeerPlayback(q, F, i * 66 + 20); } assert.equal(q.dv, 'pc', '裝置不能被撲救蓋掉'); assert(!/p2\.dv\b/.test(src.slice(a, b)), '撲救路線用 p2.dvR'); }
  console.log('PASS 連線看別人撲救：人跟球同一個時間');
}
