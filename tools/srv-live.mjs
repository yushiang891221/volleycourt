// 用真的時鐘同時開好幾場（像台北那樣），量整個程式吃多少 CPU、每格幾毫秒、開賽那一下多久、停頓幾次
// 用法：node tools/srv-live.mjs [--root 資料夾] [--rooms 20] [--sec 40]；要像台北只有一核：cmd /c start /b /wait /affinity 4 node …
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { PerformanceObserver } from 'node:perf_hooks'; import { fork, execFileSync } from 'node:child_process';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(arg('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))), rooms = +arg('rooms', 20), sec = +arg('sec', 40);
const gcs = []; new PerformanceObserver(l => { for (const e of l.getEntries()) gcs.push([e.detail.kind, e.duration]); }).observe({ entryTypes: ['gc'] });
const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
const people = +arg('people', 0), ws = people ? await import(pathToFileURL(path.join(root, 'server/node_modules/ws/wrapper.mjs')).href) : null, wire = [], kids = [], squeeze = arg('out', '1') === '1';   // --out 0：連線談好壓縮、但送出不壓（台北新版的做法）
if (people && arg('sync', '0') === '1') (await import('../server/shared/ws-sync-zlib.mjs')).installSyncZlib(() => {});
let bytes = 0, wss = null;
if (people) {   // 每場 people 個人真的連線（另一個程式當玩家，每秒送 12 次位置、回畫格），量壓縮和收送
  wss = new ws.WebSocketServer({ port: 18787, perMessageDeflate: arg('deflate', '1') === '1' ? { threshold: 512, serverMaxWindowBits: 13, zlibDeflateOptions: { level: 6, memLevel: 7 }, serverNoContextTakeover: false } : false });
  for (let k = 0; k < 3; k++) { const kid = fork(path.join(path.dirname(fileURLToPath(import.meta.url)), 'srv-live-kid.mjs'), [String(rooms), String(people), String(k)], { stdio: 'inherit' }); kids.push(kid); process.on('exit', () => kid.kill()); }
  await new Promise(ok => { let n = 0; wss.on('connection', (s, q) => { const r = +new URL(q.url, 'http://x').searchParams.get('r'); (wire[r] ||= []).push(s); const f = s.send; s.send = d => { bytes += d.length; f.call(s, d, { compress: squeeze }); }; s.on('message', b => { const t = b.toString(); if (t === 'ping') return s.send('pong'); const m = JSON.parse(t); const out = JSON.stringify({ k: 'm', t: m.t, d: m.d, f: 'p2' }); if (m.t === 'st') for (const o of wire[r]) if (o !== s) o.send(out); }); if (++n === rooms * people) ok(); }); });
}
// --cores 位元遮罩：伺服器綁在哪幾顆（玩家的程式不綁），像台北一核、二核
if (arg('cores', '')) execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity=${+arg('cores')}`]);
const wait = ms => new Promise(r => setTimeout(r, ms)), list = [], open = [], first = [], ticks = []; let sent = 0, stage = 0; const per = [];
const old = MatchHost.prototype.tick; MatchHost.prototype.tick = function () { const t = performance.now(); old.call(this); const c = performance.now() - t; this.k = (this.k || 0) + 1; if (this.k <= 3) first.push(c); (per[stage] ||= []).push(c); };
for (let r = 0; r < rooms; r++) {
  const n = r % 2 ? 2 : 6, seats = [Array(n).fill(null), Array(n).fill(null)]; seats[0][0] = 'p1'; let F = null; const t = performance.now();
  const m = new MatchHost((k, d) => { const j = JSON.stringify({ k: 'm', t: k, d, f: 'srv' }); sent += j.length; for (const o of wire[r] || []) o.send(j); if (k === 'match-frame') F = d; }); const t1 = performance.now();
  m.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: n > 2, count: n, seats, requireFrameAck: true, rules: { speed: 0.7, count: n, lv: 3, to: 25 } }); open.push([+(t1 - t).toFixed(1), +(performance.now() - t1).toFixed(1)]);
  setInterval(() => { const [x, z] = m.g.vmW(m.g.vmSide(0) * 4, 0); m.receive('st', { x, z, y: 0, yaw: 0, p: 0 }, 'p1'); if (F) m.receive('match-frame-ack', { session: F.session, frame: F.frame, w: 1 }, 'p1'); }, 80);
  list.push(m); await wait(rooms > 40 ? 60 : 200);
}
for (const k of kids) k.send('go');
let at = performance.now(), l20 = 0, l50 = 0, mx = 0; setInterval(() => { const n = performance.now(), l = n - at - 50; at = n; if (l > 20) l20++; if (l > 50) l50++; mx = Math.max(mx, l); }, 50);
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(4), out = [];
for (const s of [1, 2]) { stage = s; const c = process.cpuUsage(), t = performance.now(), g0 = gcs.length; await wait(sec * 500); const u = process.cpuUsage(c), ms = performance.now() - t, g = gcs.slice(g0);
  out.push({ cpu: +((u.user + u.system) / 10 / ms).toFixed(1), tick: avg(per[s]), tickCpu: +(per[s].reduce((a, b) => a + b, 0) / ms * 100).toFixed(1), n: per[s].length, gc: g.length, gcMs: +g.reduce((a, b) => a + b[1], 0).toFixed(0), gcKinds: g.reduce((o, [k, d]) => { const q = o[k] ||= [0, 0]; q[0]++; q[1] = Math.max(q[1], +d.toFixed(1)); return o; }, {}), gcMax: +Math.max(0, ...g.map(x => x[1])).toFixed(1) }); }
const rtt = (await Promise.all(kids.map(k => new Promise(ok => { k.once('message', ok); k.send('get'); })))).flat().sort((a, b) => a - b), q = x => rtt.length ? Math.round(rtt[Math.floor((rtt.length - 1) * x)] * 10) / 10 : null;
if (arg('brief', '')) { console.log(JSON.stringify({ rooms, cpu: out.map(o => o.cpu), rtt: { mid: q(.5), p90: q(.9), p99: q(.99), max: q(1), n: rtt.length }, stop: Math.round(mx), gcMax: out.map(o => o.gcMax), wireKB: Math.round([...wss.clients].reduce((a, c) => a + c._socket.bytesWritten, 0) / 1024), rawKB: Math.round(bytes / 1024) })); process.exit(); }
console.log(JSON.stringify({ rooms, open: open.filter((_, i) => i < 2 || i > rooms - 3), openAvg: [avg(open.map(x => x[0])), avg(open.map(x => x[1]))], firstTicks: { avg: avg(first), max: +Math.max(...first).toFixed(1) }, halves: out, late: { l20, l50, max: Math.round(mx) }, heapMB: Math.round(process.memoryUsage().heapUsed / 1e6), sentKB: Math.round(sent / 1024) }));
process.exit();
