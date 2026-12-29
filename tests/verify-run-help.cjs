'use strict';
// 12-30 玩家回報（使用者轉來）：「從接到球那一刻開始到舉球舉出去之前 不能移動方向鍵 不然自動移動就會暫停 …看到球噴到別的地方第一反應就是先移動到那 可是這樣就變成還是自己跑過去」
//   手機舉球、接球（src/gym/game/11-y-z-run-help.js）：往球推照樣帶、往別處推聽玩家的、放開再接手、來不及就幫忙衝。真的走路程式（updateWalk）＋照手指推搖桿跑
//   BALLS＝電腦對打 2 對 2、4 對 4、6 對 6 抄下來的歪球（隊友剛接起來那一刻：球在哪、多快、舉球的人站哪，自己半場在 +x）。ROOT=別的資料夾 可以量舊版
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), here = path.resolve(__dirname, '..'), root = path.resolve(process.env.ROOT || here);
const BALLS = [[[4.67,1.08,-3.28],[-2.02,7.54,1.77],[0.91,-3.01]],[[6.09,1.45,-3.28],[-2.28,9.78,1.7],[2.06,-2.97]],[[4.48,1.19,-1.76],[-2.94,6.59,0.35],[2.07,-3.25]],[[4.24,1.1,-3.06],[-1.85,7.53,2.04],[2.08,-3.23]],[[4.36,1.15,-1.77],[-1.86,7.49,0.61],[0.93,-3.03]],[[4.23,1.13,-2.0],[-1.83,7.51,1.33],[2.15,-3.11]],[[3.41,1.21,-3.04],[-1.31,7.45,2.08],[2.41,-2.24]],[[7.31,0.59,2.52],[-1.75,9.39,-0.51],[2.29,-2.25]],[[3.85,1.05,3.2],[-4.84,4.81,-1.86],[1.1,-0.99]],[[4.43,0.58,-2.21],[-1.96,7.92,1.22],[0.56,-2.57]],[[5.04,0.48,1.02],[-0.96,9.37,-0.43],[0.59,-2.19]],[[6.38,0.6,2.57],[-1.49,9.08,-0.55],[2.34,-2.26]],[[3.04,1.27,0.98],[-0.87,7.4,-1.21],[6.61,-2.6]],[[4.29,1.1,3.89],[-1.82,7.53,-3.75],[6.61,-2.61]],[[1.61,1.1,4.8],[0.11,7.53,-4.49],[6.6,-2.6]],[[3.56,1.16,-2.34],[-1.29,7.49,1.16],[2.04,-3.0]],[[4.07,1.13,-0.24],[-1.68,7.51,-0.4],[6.82,-2.53]],[[2.45,1.41,2.68],[-0.51,7.3,-2.65],[5.9,-2.95]]];
(async () => {
  const src = fs.readFileSync(path.join(root, 'tests/verify-phone-feel.cjs'), 'utf8').replaceAll('\r\n', '\n'), i = src.indexOf('// ---- 假的遊戲世界'), j = src.indexOf('// ---- 一場亂按'); assert(i > 0 && j > i);
  const dir = path.join(root, 'src/gym/game'), files = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('\r\n', '\n')]));
  const THREE = await import(pathToFileURL(path.join(here, 'js/vendor/three-0.160.0/build/three.module.js')).href), { newOn, ballAt } = new Function('files', 'THREE', 'assert', `const PF_SRC = files['11-y-phone-feel.js'], PF_FILE = '11-y-phone-feel.js', D2 = 180 / Math.PI; ${src.slice(i, j).replace('let THREE;', '')}; return { newOn, ballAt };`)(files, THREE, assert);
  const DT = 1 / 60, cost = 0.21 * 0.7; let w = null, st = null;
  const make = () => { const q = newOn({ vbManualSetBall: undefined, vbManualSetLanding: undefined, vbIsSetter: () => true, vmSecond: () => true, vmThird: () => false, vbSetPhone: () => true, vbOwnSide: () => true, STA: {}, staSprint: (want) => { if (!want || st.lock) return false; st.v -= cost * DT; st.used += cost * DT; if (st.v <= 0) { st.v = 0; st.lock = true; } return !st.lock; } }); delete q.raw.vbManualSetBall; delete q.raw.vbManualSetLanding; return q; };
  // stick(t, { L 落點, W, b }) → [世界方向 x, z, 衝不衝]；null＝沒推
  function go([p, v, a], stick, o = {}) {
    w ||= make(); const { E, T } = w, W = E.walk; st = { v: o.sta ?? 1, lock: !!o.lock, used: 0 }; E.STA = st; E.balls.length = 0; T.t += 5000; Object.assign(W, { x: a[0], z: a[1], vel: [0, 0], pv: [0, 0], joy: { x: 0, y: 0 }, joyRun: false, recv: null, knock: null, air: null, setAim: null, setQ: null });
    E.VB.srun = E.VB.rcv = null; E.VB.dt = DT; E.VB.assistM = 5; Object.assign(E.PF, { v: [0, 0], raw: [0, 0], hv: null, wall: null, cmd: null }); E.TP.manual = !o.fp; E.collide = (x, z) => [Math.max(0.3, x), z]; E.VBSettings.values.cameraAssist = false; E.VM.touch = o.recv ? { team: 1, n: 3, last: 'ai' } : { team: 0, n: 1, last: 'aiT' }; W.yaw = E.okNetYaw(E.okCourt());
    E.raw = null; w.raw.vbIsSetter = () => !o.recv; w.raw.vmSecond = () => !o.recv; if (o.recv) { delete w.raw.vbAssist; W.recv = { hold: true, t0: T.t }; }
    const b = ballAt(E, p, v, { lk: o.recv ? 'spike' : 'bump' }), hy = o.recv ? 0.85 : 1.92, reach = o.recv ? 0.3 : E.VB_REACH.set, T0 = E.vbPredict(b.m.position, b.v, hy).t, out = []; let near = 9;
    for (let t = 0; t < T0 + 0.15; t += DT) {
      T.t += DT * 1000; if (o.recv) b.oppT = T.t; const L = E.vbPredict(b.m.position, b.v, hy) || out.at(-1).L, q = stick ? stick(t, { L, W, b, T0 }) : null; W.joy = { x: 0, y: 0 }; W.joyRun = !!(q && q[2]);
      if (q) { const l = Math.hypot(q[0], q[1]), y = E.pfCam() ? E.PF.yaw : W.yaw, x = q[0] / l, z = q[1] / l; W.joy = { x: x * Math.cos(y) - z * Math.sin(y), y: x * Math.sin(y) + z * Math.cos(y) }; }
      const x0 = W.x, z0 = W.z; E.vbUpdate(DT); E.updateWalk(DT); const H = o.recv ? (() => { const [fx, fz] = E.vbFwd(); return { x: W.x + fx * E.RECV_PLAT.fwd, z: W.z + fz * E.RECV_PLAT.fwd }; })() : E.vbManualSetHand(), d = Math.hypot(H.x - L.x, H.z - L.z); near = t < T0 ? d : near; out.push({ t, L, d, v: [(W.x - x0) / DT, (W.z - z0) / DT] });
      b.m.position.x += v[0] * DT * E.VB.ts; b.m.position.z += v[2] * DT * E.VB.ts; b.m.position.y += b.v.y * DT * E.VB.ts - 4.9 * (DT * E.VB.ts) ** 2; b.v.y -= 9.8 * DT * E.VB.ts;
    }
    const sp = out.map((q) => Math.hypot(...q.v)); let jerk = 0, flip = 0; for (let k = 1; k < out.length && out[k].t < T0 - 0.03; k++) { const A = out[k - 1].v, B = out[k].v; jerk = Math.max(jerk, Math.hypot(B[0] - A[0], B[1] - A[1])); if (A[0] * B[0] + A[1] * B[1] < -0.05) flip++; }
    return { ok: near <= reach, near, out, top: Math.max(...sp), jerk, flip, used: st.used, d0: out[0].d, T0, st };
  }
  const rot = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)], to = (s, a = 0, run = false) => [...rot(s.L.x - s.W.x, s.L.z - s.W.z, a / 57.3), run], n = BALLS.length, hit = (f, o) => BALLS.map((r) => go(r, f, o)), cnt = (a) => a.filter((q) => q.ok).length;
  // 往落點那邊推，方向固定、差 k 度（不會邊跑邊修）；差一點就停在旁邊的人也一樣
  const fix = (k) => { let g = null; return (t, s) => { if (t < 0.02) g = null; if (t < 0.25) return null; return g ||= to(s, k); }; };
  const res = {}; for (const [nm, f] of [['不碰搖桿', null], ['往球推', fix(0)], ['往球推偏 35 度', fix(35)], ['往球推偏 -35 度', fix(-35)], ['先追球現在的位置再放開', (t, s) => (t > 0.25 && t < 0.6 ? [s.b.m.position.x - s.W.x, s.b.m.position.z - s.W.z] : null)], ['往別處推 0.35 秒再放開', (t, s) => (t > 0.1 && t < 0.45 ? to(s, 130) : null)]]) { const a = hit(f); res[nm] = [cnt(a), a]; }
  const fp = hit(fix(20), { fp: true }); res['第一人稱往球推'] = [cnt(fp), fp]; const tired = hit(fix(0), { lock: true }); console.log(`${n} 顆歪球（離落點 2.2～5.6 公尺、衝得到）跑到的：` + Object.entries(res).map(([k, v]) => `${k} ${v[0]}`).join('、') + `、沒體力 ${cnt(tired)}`);
  if (process.env.ROOT) return;
  for (const [k, [c, a]] of Object.entries(res)) { assert(c >= n - (k.startsWith('往別處') ? 4 : 0), `${k}：${n} 顆只跑到 ${c} 顆`); assert(Math.max(...a.map((q) => q.top)) <= 4.9 + 1e-6, k + '：不能比衝刺快'); }
  for (const k of ['不碰搖桿', '往球推', '往球推偏 35 度', '往球推偏 -35 度', '第一人稱往球推']) for (const q of res[k][1]) { assert(q.jerk <= 2.6, `${k}：速度一格跳 ${q.jerk.toFixed(2)}`); assert.equal(q.flip, 0, k + '：不能來回抖'); }
  // 衝刺只在跑的來不及時用、體力照扣；沒體力用跑的，也不會把體力扣到鎖住
  for (const q of res['不碰搖桿'][1]) { const need = (q.d0 - 0.3) / (q.T0 - 0.1); if (need < 2.2) assert.equal(q.used, 0, '用跑的來得及就不衝'); if (need > 2.8) assert(q.used > 0 && q.top > 4, '跑的來不及要用衝的'); }
  assert(tired.every((q) => q.top <= 2.6 + 1e-6 && q.used === 0), '沒體力：照跑的'); assert(hit(null, { sta: 0.06 }).every((q) => !q.st.lock), '幫忙衝不能把體力扣到鎖住');
  { const q = go([[3, 1.5, 0], [0, 5, 0], [8.6, 3]], null); assert(q.d0 > 6 && q.out.every((k) => Math.hypot(...k.v) < 0.01), '衝也到不了：不硬帶'); }
  // 想躲開：推別的方向時完全是玩家自己的速度；推超過 0.8 秒就算放開也不拉，按住「舉」或再往球推才帶
  const slow = BALLS.filter((r) => go(r, null).T0 > 1.7);
  for (const r of slow) { const a = go(r, (t, s) => (t < 1.1 ? to(s, 180) : null)), f = a.out.filter((q) => q.t > 0.2 && q.t < 1.05); assert(f.every((q) => { const l = Math.hypot(q.L.x - a.out[0].L.x, 1); return Math.hypot(...q.v) > 2 || l > 9; }) || r[2][0] < 1.5, '往反方向推要真的走得開'); assert(a.out.filter((q) => q.t > 1.35).every((q) => Math.hypot(...q.v) < 0.01), '真的走開了：放開不能被拉回去');
    const c = go(r, (t, s) => (t < 1 ? to(s, 180) : t < 1.15 ? null : to(s))); assert(c.out.filter((q) => q.t > 1.35 && q.t < c.T0 - 0.2).every((q) => q.d < c.out.find((k) => k.t > 1.15).d + 0.01), '又往球推：再帶'); }
  // 帶到一半突然不用舉了（被隊友搶走、輔助關掉…）：搖桿馬上推得動，不能卡住
  { const r = slow[0]; let off = 0; const q = go(r, (t, s) => { if (t > 0.5) { if (!off) off = 1; w.raw.vbIsSetter = () => false; w.E.VB.assist = false; } return t < 0.5 ? to(s) : [0, 1]; }); w.E.VB.assist = true; assert(q.out.filter((k) => k.t > 0.9 && k.t < 1.2).every((k) => Math.hypot(...k.v) > 1), '不用舉了：搖桿要推得動'); }
  // 手指在分界附近抖、推的方向晃來晃去：不能一格幫一格不幫
  for (const mid of [0, 40, 75, 100]) for (const r of BALLS) { const q = go(r, (t, s) => (t > 0.2 ? to(s, mid + 12 * Math.sin(t * 40)) : null)); assert(q.flip <= 1, `推偏 ${mid} 度又晃：來回 ${q.flip} 次`); }
  // 接球同一套：按住接、推著搖桿，球噴到旁邊也跑得到；先推錯再放開也再接手；反方向聽玩家的
  const R = [[2.5, 0.6], [3.4, -1], [4.3, 0.9]].flatMap(([d, a]) => [1, -1].map((s) => [[5 + d * Math.cos(a) * 0.8, 2.2, s * d * Math.sin(a)], [0, 6.4, 0], [5, 0]])), rc = { recv: true };
  const ra = R.map((r) => go(r, fix(25), rc)), rb = R.map((r) => go(r, (t, s) => (t > 0.05 && t < 0.35 ? to(s, 150) : null), rc)); assert.equal(cnt(ra), R.length, '接球：推著搖桿也跑到'); assert.equal(cnt(rb), R.length, '接球：推錯放開再接手'); for (const r of R) assert(go(r, (t, s) => to(s, 180), rc).near > 2.4, '接球：往反方向推聽玩家的');
  console.log(`PASS 舉球、接球自動跑：往球推照樣帶、推錯放開再接手、真的走開不拉回來、來不及就衝（體力照扣）、沒體力用跑的、方向晃也不抖；接球 ${cnt(ra)}／${R.length}`);
})().catch((e) => { console.error(e); process.exit(1); });
