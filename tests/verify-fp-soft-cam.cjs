'use strict';
// 12-24 使用者「撲球跟蹲下去接球的視角會突然拉很多 沒有平滑」：不開瀏覽器，拿真的 fpbSpring／fpbSoftPos 出來跑
//   角度：目標一下子變 40 度，第一格不能衝、不能晃過頭、半秒內到九成；高度：撲救那格掉 20 公分，畫面要慢慢下去，不會比眼睛低 5 公分以上、也不會高過上限
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const F = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-z-fp-body.js'), 'utf8');
const fn = (n) => { const i = F.indexOf(`function ${n}(`); assert(i >= 0, '找不到 ' + n); return F.slice(i, F.indexOf(n === 'fpbSoftPos' ? '\n}' : '\n', i) + (n === 'fpbSoftPos' ? 2 : 0)); };
assert(/fpbSpring\(ts, FPB_SF\.tv, want \+ fd/.test(F) && /if \(FPV_SOFT\) fpbSoftPos\(app, cam0, E, ffx, ffz, dt\)/.test(F), '鏡頭沒有接上變順的算法');
assert(/FPV_SOFT_SPK && below && walk\.swing/.test(F), '扣完還在空中要有自己的開關，不能跟撲球、接球綁在一起');
assert(!/walk\.(pitch|yaw|low|x|z) ?[-+]?= /.test(fn('fpbSoftPos')), '只能動畫面，不能動瞄準和位置');
for (const fps of [30, 60, 144]) {
  const c = { Math, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), walk: { air: null, dive: null, down: 0, recv: null, crouch: false } };
  c.FPB_LOW_NEW = !process.env.FPB_LOW_OLD; c.FPB_BACK_W = +F.match(/const FPB_BACK_W = (\d+);/)[1]; vm.createContext(c); vm.runInContext(F.match(/const FPB_SOFT_UP = .+/)[0].replace('const', 'var') + '\n' + fn('fpbSpring') + '\n' + fn('fpbSoftBack') + '\n' + fn('fpbSoftPos'), c);
  const dt = 1 / fps; let x = 0, v = 0, first = 0, worst = 0, t90 = 0, over = 0;
  for (let i = 0; i < fps * 2; i++) { const p = x; [x, v] = c.fpbSpring(x, v, 40, 10, dt); if (!i) first = x; worst = Math.max(worst, x - p); over = Math.max(over, x - 40); if (!t90 && x > 36) t90 = (i + 1) * dt; }
  assert(first < 0.05 * 40 * (60 / fps) ** 2, `${fps} 張：第一格就轉 ${first.toFixed(2)} 度`); assert(worst < 2.6 * 60 / fps, `${fps} 張：一格轉 ${worst.toFixed(2)} 度`); assert(over < 0.01, '晃過頭'); assert(t90 < 0.5, '太慢，半秒還沒到');
  // 撲救：眼睛、鏡頭 0.15 秒從 1.82 掉到 0.8，再起來
  const eye = (t) => t < 0.3 ? 1.82 : t < 0.45 ? 1.82 - 1.02 * (t - 0.3) / 0.15 : t < 1.2 ? 0.8 : t < 1.5 ? 0.8 + 1.02 * (t - 1.2) / 0.3 : 1.82;
  let py = null, drop = 0, rawDrop = 0, pr = null, y = 0;
  for (let i = 0; i < fps * 3; i++) { const t = i * dt, e = eye(t); c.walk.dive = t >= 0.27 && t < 0.9 ? {} : null; c.walk.down = t >= 0.9 && t < 1.5 ? 1 : 0;
    const app = { x: 0, y: 0, z: 0 }; c.fpbSoftPos(app, { x: 0, y: e, z: 0 }, { x: 0, y: e, z: 0 }, 1, 0, dt); y = e + app.y;
    assert(y > e - 0.0501, `${t.toFixed(2)} 秒鏡頭低到脖子裡`); assert(y < e + 0.6001, `${t.toFixed(2)} 秒鏡頭飄太高`);
    if (py != null) { drop = Math.max(drop, py - y); rawDrop = Math.max(rawDrop, pr - e); } py = y; pr = e; }
  assert(Math.abs(y - 1.82) < 0.01, '站起來後沒有回到原本高度');
  assert(drop < rawDrop * 0.85, '撲救高度沒有變順');
  // 往下看著接球：畫面本來就在眼睛下面 9 公分，按下、放開、結束都不能上下跳
  { let py2 = null, hop = 0; c.walk.dive = null; c.walk.down = 0; for (let i = 0; i < fps * 2; i++) { const t = i * dt; c.walk.recv = t >= 0.3 && t < 0.8 ? {} : null; const app = { x: 0, y: -0.09, z: 0 }; c.fpbSoftPos(app, { x: 0, y: 1.8, z: 0 }, { x: 0, y: 1.8, z: 0 }, 1, 0, dt); if (py2 != null) hop = Math.max(hop, Math.abs(app.y - py2)); py2 = app.y; } c.walk.recv = null;
    assert(hop < 0.001, `往下看著接球，鏡頭一格跳 ${(hop * 100).toFixed(1)} 公分`); }
  // 攔網起跳：頭被推開 43 公分再 4 格（1/60 秒）退回來，之後鏡頭要在眼睛後面 20 公分
  const push = (t) => t < 0.1 ? 0 : t < 0.117 ? 0.43 : t < 0.133 ? 0.27 : t < 0.15 ? 0.12 : t < 0.167 ? 0.04 : Math.min(0.2, (t - 0.167) * 2); let bp = 0, jump = 0, lag = 0, d = 0;
  for (let i = 0; i < fps * 1.2; i++) { const t = i * dt, d0 = push(t); d = c.fpbSoftBack(d0, dt); jump = Math.max(jump, Math.abs(d - bp)); lag = Math.max(lag, d - d0); bp = d; }
  assert(jump < 0.065 * 60 / fps, `攔網起跳鏡頭一格彈 ${(jump * 100).toFixed(1)} 公分`); assert(lag < 0.0601, '鏡頭落在頭後面太多，會看到自己的背'); assert(Math.abs(d - 0.2) < 0.01, '攔網鏡頭最後沒有退到定位');
  console.log(`   攔網起跳一格最多彈 43 → ${(jump * 100).toFixed(1)} 公分`);
  console.log(`${fps} 張：轉 40 度第一格 ${first.toFixed(2)}、最快一格 ${worst.toFixed(2)} 度、${t90.toFixed(2)} 秒到九成；撲救最快一格降 ${(rawDrop * 100).toFixed(1)} → ${(drop * 100).toFixed(1)} 公分`);
}
// 27-01-01 程式每格晚 0～8 毫秒才跑到：第一人稱算「過了多久」要照螢幕換這一張的時間（vmWireNow），每格一樣長，鏡頭才不會微微抖
{ const T = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-z-fp-touch.js'), 'utf8'), N = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-net.js'), 'utf8'), clock = N.match(/^function vmWireNow\(\).+$/m)[0];
  for (const [name, src, v, lo] of [['身體的鏡頭', F, 'FPBODY', 0.001], ['視野放寬', F, 'FP_NW', 0], ['手肘', T, 'FPT', 0]]) {
    const key = name === '手肘' ? 'et' : 't', line = src.split('\n').find((l) => l.includes(`${v}.${key} = now;`)); assert(line, '找不到 ' + name); const code = line.slice(line.indexOf('const now'), line.indexOf(`${v}.${key} = now;`) + `${v}.${key} = now;`.length);
    for (const hz of [60, 144]) { const c = { Math, clamp: (x, a, b) => Math.min(b, Math.max(a, x)), now: 0, frameT: 0, [v]: {}, performance: { now: () => c.now } }; vm.createContext(c); vm.runInContext(`${clock} function one() { ${code} return dt; }`, c);
      let bad = 0; for (let i = 1; i < 400; i++) { c.frameT = 5000 + i * 1000 / hz; c.now = c.frameT + (i * 37 % 80) / 10; const dt = c.one(); if (i > 1) bad = Math.max(bad, Math.abs(dt * 1000 - 1000 / hz)); } assert(bad < 0.01, `${name} ${hz} 張：每格算的時間差到 ${bad.toFixed(1)} 毫秒，鏡頭會抖`);
      const stay = c.one(); assert(stay >= lo && stay <= 0.001, '同一格再問一次不能是負的'); } } }
// 27-01-02 使用者「玩家視角更舒服」：接球低頭最快每秒 150 度、半秒內又抬回來 → 放慢，但低到幾度不能變（拿真的那幾行出來跑，跟以前一律 10 的比）
{ const i = F.indexOf('    const fd = walk.fdP || 0, rc = '), code = F.slice(i, F.indexOf('\n', F.indexOf('if (rc && Math.abs(', i))), NOD = F.match(/^const FPB_NOD = .+?;/m)[0].replace('const', 'var');
  for (const fps of [30, 60, 144]) for (const [A, T] of [[20, 0.48], [30, 0.48], [38, 0.48], [38, 0.4]]) for (const set of ['', 'setAim', 'setQ', 'ohQ', 'mode']) {
    const c = { Math, walk: {}, skill: {}, FPBODY: {}, FPB_SF: { ts: 0, tv: 0 }, now: 1000, want: 0, tossOut: false, dt: 1 / fps }; vm.createContext(c); vm.runInContext(fn('fpbSpring') + '\n' + NOD + `\nfunction one() { ${code} }`, c);
    let low = 0, fast = 0, up = 0, x = 0, v = 0, low0 = 0, up0 = 0, lag = 0; for (let k = 0; k < fps * 1.6; k++) { const on = k / fps < T, p = c.FPB_SF.ts; c.walk.recv = on ? {} : null; if (set) (set === 'mode' ? c.skill : c.walk)[set] = on ? null : {}; c.want = on ? -A / 57.3 : 0; c.now += 1000 / fps; c.one(); const d = c.FPB_SF.ts - p; low = Math.min(low, c.FPB_SF.ts); fast = Math.max(fast, -d * fps); up = Math.max(up, d * fps); const x0 = x; [x, v] = c.fpbSpring(x, v, on ? -A / 57.3 : 0, 10, 1 / fps); low0 = Math.min(low0, x); up0 = Math.max(up0, (x - x0) * fps); if (k / fps >= T + 0.3) lag = Math.max(lag, (x - c.FPB_SF.ts) * 57.3); }
    assert(Math.abs(low - low0) * 57.3 < 1.6, `接球低頭 ${A} 度：低到 ${(-low * 57.3).toFixed(1)}，以前 ${(-low0 * 57.3).toFixed(1)}，不能變`); assert(fast * 57.3 < 96 && (set || up < up0 * 0.95), `接球低頭太快：往下 ${(fast * 57.3).toFixed(0)}、抬回來 ${(up * 57.3).toFixed(0)}（以前 ${(up0 * 57.3).toFixed(0)}）`);
    assert(lag < (set ? 1.2 : 3.5), `${set || '接完'}：放開 0.3 秒後比以前低 ${lag.toFixed(1)} 度，球會晚看到`); assert(Math.abs(c.FPB_SF.ts) < 0.02, '沒有抬回來'); }
  console.log('接球低頭：低多少跟以前一樣，往下最快每秒 95 度；抬回來慢一點，但放開 0.3 秒後跟以前差不到 3.5 度（重扣彈起來的球看得到）；接完馬上按舉球照舊的快慢'); }
console.log('PASS 第一人稱撲球、接球鏡頭慢慢起步慢慢停，瞄準不變');
