'use strict';
// 27-01-01 同一張畫面只用一個時鐘：人、鏡頭、別人、電腦、球都照「螢幕換這一張的時間」走（smooth-1）。以前人照「程式跑到這行的時間」走，每格忽長忽短，球和人互相抖
//   把 14-loop.js 的 tick、drawFrame 開頭和 07-net.js 的 vmWireNow 原樣抽出來，用假時鐘跑（程式每格晚 0～8 毫秒才跑到）；不開瀏覽器
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const DIR = process.env.GYM_SRC || path.join(__dirname, '..', 'src/gym/game'), rd = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const assertJ = require('node:assert/strict'), loop = rd('14-loop.js'), net = rd('07-net.js'), ai = rd('13-match-6v6.js');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) { console.log('FAIL 找不到', a); process.exit(1); } return s.slice(i, j); };
const vars = cut(loop, "let renderUntil = 0, lastCamKey", '\n'), pace = cut(loop, 'if (PHONE_VIEW) { if (now < PHONE_PACE.next', '\n'), go = cut(loop, "frameT = typeof GCLK", 'drawFrame(false)');
const head = cut(loop, 'function drawFrame(force) {', "  if (mode === 'plan'"), useClk = /netTick\(dt, clk\)/.test(loop);
const code = `${vars}\nconst PHONE_PACE = { next: 0 };\n${head}\n ${useClk ? '' : 'const clk = now;'} out.push({ rawDt, dt, at: clk, force, ball: vmWireNow(), T: frameT }); }\n${cut(net, 'function vmWireNow()', '\n')}
globalThis.one = (now) => { ${pace}\n ${go} drawFrame(false); }; globalThis.force = () => drawFrame(true); globalThis.step = (dt) => { lastT = performance.now() - dt * 1000; drawFrame(true); };`;
function world(o = {}) { const S = { now: 50000, out: [] }, x = { performance: { now: () => S.now }, PHONE_VIEW: !!o.phone, CREATOR_SHOT: false, out: S.out, phoneCalm: () => !!S.calm, Math }; x.globalThis = x; vm.createContext(x); vm.runInContext(code, x); return { x, S }; }
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// 跑 n 格：螢幕第 i 張在 t0＋i×間隔，程式晚 late() 毫秒才跑到
const run = (w, n, hz, late = () => rnd() * 8) => { const t0 = w.S.t = Math.max(w.S.t || 50000, 50000); for (let i = 1; i <= n; i++) { w.S.t = t0 + i * 1000 / hz; w.S.now = Math.max(w.S.now, w.S.t + late()); w.x.one(w.S.t); } };
const tail = (a) => a.slice(5), worst = (a, f) => Math.max(...a.map(f).map(Math.abs));
for (const [name, phone, hz, want] of [['電腦 60 Hz', 0, 60, 1000 / 60], ['電腦 144 Hz', 0, 144, 1000 / 144], ['手機 60 Hz', 1, 60, 1000 / 60], ['手機 120 Hz', 1, 120, 1000 / 60]]) {
  const w = world({ phone }); run(w, 600, hz); const d = tail(w.S.out); ok(worst(d, (r) => r.rawDt * 1000 - want) < 0.01, `${name}：程式早晚跑差到 8 毫秒，人每格走的時間差 ${worst(d, (r) => r.rawDt * 1000 - want).toFixed(2)} 毫秒`);
  ok(worst(d, (r) => r.at - r.ball) < 1e-6, `${name}：人和球同一個時間（差 ${worst(d, (r) => r.at - r.ball).toFixed(2)} 毫秒）`); }
{ const w = world({ phone: 1 }); run(w, 120, 60); const a = w.S.out.length; w.S.calm = true; run(w, 120, 60); w.S.calm = false; const b = w.S.out.length; run(w, 120, 60); const pause = w.S.out.slice(a + 3, b); ok(worst(pause, (r) => r.rawDt * 1000 - 100 / 3) < 0.01, '暫停、選單每秒 30 張：每格 33.3 毫秒'); ok(Math.max(...w.S.out.slice(b).map((r) => r.rawDt)) < 0.04, '回到比賽：沒有一格跳一大步'); }
{ const w = world(); run(w, 60, 60); w.S.t += 30000; w.S.now = w.S.t; run(w, 60, 60); const big = w.S.out.filter((r) => r.rawDt > 1); ok(big.length === 1 && big[0].dt === 0.05, '切到背景 30 秒再回來：只有一格，動作最多走 0.05 秒'); ok(worst(w.S.out.slice(-50), (r) => r.rawDt * 1000 - 1000 / 60) < 0.01, '回來以後馬上正常'); }
{ const w = world(); run(w, 60, 60); const n = w.S.out.length; run(w, 1, 60, () => 250); run(w, 20, 60, () => 0); const d = w.S.out.slice(n), sum = d.reduce((s, r) => s + r.rawDt, 0) * 1000; ok(d.every((r) => r.rawDt > 0), '程式卡 0.25 秒：時間不會倒退或變 0'); ok(sum < 21 * 1000 / 60 + 260, '卡完以後時間沒有多算'); }
{ const w = world(); run(w, 30, 60); w.S.now += 7; w.x.force(); const f = w.S.out.at(-1); ok(f.at === w.S.now && f.ball === w.S.now, '指定畫一張：人和球同一個時間（現在）'); w.S.t += 1000 / 60; w.S.now = w.S.t + 1; w.x.one(w.S.t); ok(w.S.out.at(-1).rawDt >= 0.001, '接著的一格不會是 0 或負的（拿去除會壞）'); }
{ const w = world(); run(w, 30, 60); let good = true; for (let i = 0; i < 30; i++) { w.x.step(1 / 60); const r = w.S.out.at(-1); if (Math.abs(r.rawDt - 1 / 60) > 1e-9) good = false; } ok(good, '檢查用的「指定走 1/60 秒」：時鐘不動也照走'); w.S.now += 500; w.x.step(0.02); ok(Math.abs(w.S.out.at(-1).rawDt - 0.02) < 1e-9, '教學、自動檢查的假時鐘：指定多久就走多久'); }
// 腳步：走的距離照螢幕時間，除的時間也要照螢幕時間（realSync 的 dt；動作部門抓到）；分享照擺姿勢照指定的時間走、不會是負的
{ const rs = cut(net, 'function realSync()', 'function refreshPeerAppearance('), share = rd('09-z-share.js'), hd = cut(rs, 'const now = performance.now()', '\n'), fd = cut(rs, 'const fdt = ', '   /*'), dd = cut(rs, 'const dt = ', ' rsTrue('), set = (share.match(/av\._rt = (?:av\._rsFt = )?(performance\.now\(\)|vmWireNow\(\)) - 33;/) || [])[0];
  const mk = (w) => vm.runInContext(`(() => { let k = 0; const av = {}, rpDiveK = () => 1; return { av, walk() { ${hd}\n ${fd} ${dd} return { dt, fdt }; }, pose() { ${set} const r = this.walk(); return r.dt; } }; })()`, w.x);
  for (const [name, hz] of [['60 Hz', 60], ['144 Hz', 144]]) { const w = world(), m = mk(w), v = [], f = []; let T = 0; for (let i = 0; i < 400; i++) { run(w, 1, hz); const t = w.S.out.at(-1).T, d = m.walk(); if (i > 5) { v.push((t - T) * 0.005 / d.dt); f.push((t - T) * 0.005 / d.fdt); } T = t; }
    ok(worst(v, (x) => x - 5) < 0.01, `${name}：每秒跑 5 公尺，腳步算到的速度 ${Math.min(...v).toFixed(2)}～${Math.max(...v).toFixed(2)}`); ok(worst(f, (x) => x - 5) < 0.01, `${name}：腳底特效算到的速度 ${Math.min(...f).toFixed(2)}～${Math.max(...f).toFixed(2)}`); }
  { const w = world(), m = mk(w); run(w, 20, 60, () => 6); ok(Math.abs(m.pose() - 0.033) < 1e-6, '分享照：指定走 0.033 秒就走 0.033 秒'); m.av._rt = m.av._rsFt = w.S.now + 50; const d = m.walk(); ok(d.dt === 0 && d.fdt === 0, '別處寫了比較晚的時間：算 0，不會是負的'); ok(!/\b\w+\._rt\s*=[^;]*performance\.now\(\)/.test(share), '分享照每個地方都用同一個時鐘'); } }
// 其他拿「走了多遠 ÷ 過了多久」的地方：球和人都照螢幕時間走，除的也要是同一個時間（27-01-01 一次找完；清單在 交接/順暢升級/04）
{ const two = rd('12-match-2v2.js'), near5 = (v) => `${Math.min(...v).toFixed(2)}～${Math.max(...v).toFixed(2)}`;
  // 猜碰球點用的球速（跟電腦打、練習、連線都走這裡）
  const aim = (w) => { w.x.THREE = { Vector3: class { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } length() { return Math.hypot(this.x, this.y, this.z); } } }; w.x.VB = { ts: 1 }; vm.runInContext(`var RP = { on: false }, VM = { on: false }; ${cut(net, 'function aimClock()', '\n')}\n const AIM_WIN = 80; ${cut(net, 'function aimVel(U, p) {', '// cost(t)')}; globalThis.aim = aimVel;`, w.x); };
  for (const [name, hz] of [['60 Hz', 60], ['144 Hz', 144]]) { const w = world(), U = {}, v = []; aim(w); let X = 0, n = w.S.out.length; for (let i = 0; i < 400; i++) { run(w, 1, hz); for (; n < w.S.out.length; n++) X += w.S.out[n].dt * 20; w.x.aim(U, { x: X, y: 2, z: 0 }); if (i > 30) v.push(U.av.x); } ok(worst(v, (x) => x - 20) < 0.05, `${name} 跟電腦打：球每秒 20 公尺，猜碰球點用的球速 ${near5(v)}`); }
  // 別人走多快（人撞人要不要彈開）：真的把 vbBodyPush 開頭量速度那段拿來跑
  { const w = world(), body = cut(two, '  const t = ', '    BODY_PREV.set('), v = []; const push = vm.runInContext(`(() => { const BODY_PREV = new WeakMap(); return (others) => { ${body} BODY_PREV.set(o, { x: o.x, z: o.z, t }); return ovx; } }; })()`, w.x); const o = { x: 0, z: 0 }; let T = 0; for (let i = 0; i < 400; i++) { run(w, 1, 60); const t = w.S.out.at(-1).T; o.x += T ? (t - T) * 0.005 : 0; T = t; const q = push([o]); if (i > 5) v.push(q); } ok(worst(v, (x) => x - 5) < 0.01, `別人每秒跑 5 公尺，撞人判斷量到 ${near5(v)}`); }
  const touch = cut(net, 'function touchPass() {', 'let dvA = null'), hit = cut(net, 'function realHitAim(av) {', 'const wait = smp');
  ok(/dtm = U\.hp \? \(clk - U\.ht\)/.test(touch) && !/U\.ht = now/.test(touch) && /clk = vmWireNow\(\)/.test(touch), '碰球那一刻量的球速用同一個時間');
  ok(/yc = RP\.on \|\| SHARE_CLK != null \? now : vmWireNow\(\)/.test(hit) && /dY = \(yc - /.test(hit) && /A\.yt = yc/.test(hit), '別人扣球時往上、往下多快用同一個時間'); ok(/MFX2\.last = clk/.test(net), '手的弧光用同一個時間');
  ok(/time = \(vmWireNow\(\) - VM\.watchOffset/.test(cut(ai, 'function vmWatchBallFrame(', 'ball.m.visible = !!left')), '觀戰：球和人同一個時間'); ok(/const now = vmWireNow\(\)/.test(cut(ai, 'function peerTossDraw(', 'const e0')), '看別人拋球：球和人同一個時間'); }
ok(useClk, '別人的位置用同一個時間'); ok(/vmAiPlayback\(a, dt, vmWireNow\(\)/.test(ai), '電腦的位置用同一個時間'); ok(/now = vmWireNow\(\), dt = Math\.max\(0\.001/.test(cut(net, 'function avDrive(', 'function avKickApply')), '手腳動作用同一個時間');
ok(/publish\('ping', \{ t: performance\.now\(\) \}\)/.test(net), '量延遲照舊用真的現在');
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); } // 27-01-02 電腦跳起來往前衝：水平、高度都要用這一格的時間。以前水平慢一格，畫面一格 1/60、一格 1/30 秒時，人在空中一頓一頓（一格偏 3.7 公分）
{ const fn = (n) => { const i = ai.indexOf(`function ${n}(`); assertJ(i >= 0, '找不到 ' + n); return ai.slice(i, ai.indexOf('\n}', i) + 2); };
  for (const srv of [true, false]) { const a = { id: 'a', netBuf: [{ t: 0, arrival: 0, stamp: 0, x: 0, z: 0, y: 0, pose: 26, sta: 1, bs: 0 }], netSeen: 0, netTime: 0, netDelay: 0, srvD: srv ? 0 : null, netJump: { x: 0, z: 0, vx: 2.2, vz: 0, vy: 4.2, g: 9.8, down: 1, age: 0, s: 1, t: 0, srv } };
    const E = { VM: { wire: {}, phase: 'rally' }, clamp: (v, l, h) => Math.max(l, Math.min(h, v)), vmSrvAhead: () => null, vmTeamOf: () => -1, netLat: () => 0, vmSide: () => 1, vmL: (x, z) => [x, z], vmW: (x, z) => [x, z] }, play = new Function(...Object.keys(E), `${fn('vmAiAt')}\n${fn('vmAiJumpHeight')}\n${fn('vmAiPlayback')}\nreturn vmAiPlayback;`)(...Object.values(E));
    const P = []; let t = 0, x = 0, z = 0; for (let i = 0; a.netJump && i < 60; i++) { const dt = i % 2 ? 1 / 30 : 1 / 60; t += dt; [x, z] = play(a, dt, t * 1000, x, z); if (a.netJump) P.push([t, x, a.y]); }
    const dev = (k) => Math.max(...P.slice(8, -1).map((q, i) => { const l = P[i + 7], r = P[i + 9]; return Math.abs(q[k] - l[k] - (r[k] - l[k]) * (q[0] - l[0]) / (r[0] - l[0])); }));
    assertJ(P.length > 15 && P[P.length - 1][1] > 1, '電腦要真的跳起來往前'); const lim = srv ? 0.003 : 0.006; assertJ(dev(1) < lim, `電腦跳起來往前（${srv ? '發球' : '扣球'}）：水平一格偏 ${(dev(1) * 1000).toFixed(1)} 公釐，最多 ${lim * 1000}`); console.log(`電腦跳起來往前（${srv ? '發球' : '扣球'}）：水平一格最多偏 ${(dev(1) * 1000).toFixed(1)} 公釐`); } }
console.log('PASS 整張畫面用同一個時鐘');
