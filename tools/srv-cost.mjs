// 量台北裁判每一格的計算，也用來比對改前改後結果是不是一模一樣（12-29 使用者「今天晚上延遲超重」）
// 用法：node tools/srv-cost.mjs [--root 專案資料夾] [--six 6|2] [--real 真人數] [--sec 比賽秒數] [--seed 種子] [--rooms 同時幾場] [--dump 檔案]
//   時鐘、亂數、計時器都是假的：同一組參數每次結果一樣。hash＝所有送出去的訊息（內容＋順序＋時間）＋每格電腦和球的完整位置
import path from 'node:path'; import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { pathToFileURL, fileURLToPath } from 'node:url';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(arg('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..')));
const n = +arg('six', 6), real = +arg('real', 1), sec = +arg('sec', 120), seed0 = +arg('seed', 1), rooms = +arg('rooms', 1), dump = arg('dump', '');
let T = 100000, order = 0, rs = seed0; const hr = () => Number(process.hrtime.bigint()) / 1e6;
performance.now = () => T; Date.now = () => 1.8e12 + Math.round(T); Math.random = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
let q = []; globalThis.setTimeout = (f, ms = 0, ...a) => { const t = { at: T + Math.max(0, +ms || 0), o: order++, f: () => f(...a), unref() { return t; }, ref() { return t; } }; q.push(t); return t; };
globalThis.clearTimeout = t => { q = q.filter(x => x !== t); }; globalThis.setInterval = () => ({ unref() {} }); globalThis.clearInterval = () => {};
const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match', arg('host', 'host.mjs'))).href);
const h = createHash('sha256'), lines = [], note = s => { h.update(s); if (dump) lines.push(s); };
const count = {}, bytes = {}, warns = [], list = [];
for (let r = 0; r < rooms; r++) {
  const M = { frame: null, msgs: 0 }, seats = [Array(n).fill(null), Array(n).fill(null)], ids = [];
  for (let i = 0; i < real; i++) { const id = 'p' + (i + 1); seats[i % 2][i >> 1] = id; ids.push(id); }
  const m = new MatchHost((t, d) => { const s = JSON.stringify(d); count[t] = (count[t] || 0) + 1; bytes[t] = (bytes[t] || 0) + s.length; note(`${r} ${T.toFixed(3)} ${t} ${s}`); if (t === 'match-frame') M.frame = d; }, () => {}, (...a) => warns.push(a.map(x => x && x.stack || x).join(' ')));   rs = seed0 * 131 + r + 1;   // 建 3D 零件（編號）也會抽亂數，建好才歸位：少建零件不該讓後面的比賽錯開
  m.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: n > 2, count: n, seats, names: Object.fromEntries(ids.map(i => [i, i])), requireFrameAck: real > 0, rules: { ...(arg('fun', '') ? { fun: arg('fun', '') } : {}), ...(arg('map', '') ? { map: arg('map', '') } : {}), speed: 0.7, count: n, lv: 1 + (seed0 + r) % 5, to: 25 } });
  m.g.GAME_RNG.s = seed0 * 1000 + r + 1; m.list0 = r; list.push({ m, ids, M });
}
const costs = []; let frame = 0, bumps = 0; const chase = arg('chase', '0') === '1', at = new Map();   // --chase 1：假真人每秒跑 5 公尺追最近的電腦，專門測人撞人
for (; frame < sec * 60; frame++) {
  T += 1000 / 60;
  if (q.length) { const due = q.filter(x => x.at <= T).sort((a, b) => a.at - b.at || a.o - b.o); q = q.filter(x => x.at > T); for (const x of due) x.f(); }
  for (const { m, ids, M } of list) {
    if (!m.g.VM.on || m.g.VM.phase === 'over') continue;
    ids.forEach((id, i) => {
      if (chase) {
        if ((frame + i) % 4) return ack(); const k = m.list0 + id, sd = m.g.vmSide(i % 2), me = at.get(k) || at.set(k, { x: sd * 4, z: i - 2 }).get(k); let to = null, bd = 1e9;
        for (const a of m.g.VM.ai.values()) if (a.x * sd > 0) { const d = Math.hypot(a.x - me.x, a.z - me.z); if (d < bd) { bd = d; to = a; } }
        const ox = me.x, oz = me.z; if (to && bd > 0.3) { const s = Math.min(bd, 5 / 15); me.x += (to.x - me.x) / bd * s; me.z += (to.z - me.z) / bd * s; }
        const [x, z] = m.g.vmW(me.x, me.z); m.receive('st', { tm: T / 1000, x, z, y: 0, yaw: 1.5, vx: (me.x - ox) * 15, vz: (me.z - oz) * 15, p: 0, rt: 0, sta: 0.9 }, id); return ack();
      }
      if ((frame + i) % 4 === 0) { const [x, z] = m.g.vmW(m.g.vmSide(i % 2) * (4 + Math.sin(frame / 90 + i)), -3 + (i >> 1) * 1.2 + Math.cos(frame / 70 + i)); m.receive('st', { tm: T / 1000, x, z, y: 0, yaw: 1.5, vx: 0.1, vz: 0.1, p: frame % 600 < 60 ? 2 : 0, rt: 0, sta: 0.9 }, id); }
      ack(); function ack() {
      if (M.frame && (frame + i) % 6 === 0) m.receive('match-frame-ack', { session: M.frame.session, frame: M.frame.frame, w: 1 }, id);
      if ((frame + i * 7) % 300 === 0) m.receive('ping', { t: T }, id); }
    });
    const t0 = hr(); m.tick(); costs.push(hr() - t0);
    let s = ''; for (const a of m.g.VM.ai.values()) s += `${a.id},${a.x},${a.z},${a.y},${a.vx},${a.vz},${a.pose};`;
    if (m.g.VM._bump) for (const v of m.g.VM._bump.values()) if (v === m.g.VM.t) bumps++;
    const b = m.g.VM.ball; note(s + (b ? [b.m.position.x, b.m.position.y, b.m.position.z, b.v.x, b.v.y, b.v.z] : '') + m.g.GAME_RNG.s + ',' + rs);
  }
}
const hot = costs.slice(costs.length >> 2), srt = [...hot].sort((a, b) => a - b);
if (dump) fs.writeFileSync(dump, lines.join('\n'));
console.log(JSON.stringify({ n, real, rooms, sec, seed: seed0, avg: +(hot.reduce((a, b) => a + b, 0) / hot.length).toFixed(4), p50: +srt[srt.length >> 1].toFixed(4), p99: +srt[Math.floor(srt.length * .99)].toFixed(3), max: +srt.at(-1).toFixed(1), sc: list.map(x => x.m.g.VM.sc.join(':')), msg: count, kb: Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)])), bumps, warns: warns.length, hash: h.digest('hex').slice(0, 16) }));
if (warns.length) console.error(warns.slice(0, 3).join('\n'));
