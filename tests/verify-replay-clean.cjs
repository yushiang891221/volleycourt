// 12-25 使用者「回放有很多問題」四點（得分精華：比賽中自動播的、賽後下載的影片都走同一套）
//   1 沒打的陌生人也被錄進回放　2 打字聊天也在畫面上　3 球落地不照物理彈　4 球上面有一片
// 這裡直接拿 gym.html 裡的程式跑；球的標準答案＝engine/ball.js（比賽真正用的物理）
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), { pathToFileURL } = require('url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n');
const gym = read(process.env.GYM || 'gym.html');
function source(name) {
  const i = gym.indexOf(`function ${name}(`); assert(i >= 0, `找不到 ${name}`);
  let d = 0, j = gym.indexOf('{', gym.indexOf(')', i)); for (; j < gym.length; j++) { if (gym[j] === '{') d++; else if (gym[j] === '}' && --d === 0) break; }
  return gym.slice(i, j + 1);
}
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), { ballSubstep } = await import(pathToFileURL(path.join(root, 'engine/ball.js')).href);
  const TS = +gym.match(/const VB = \{[^\n]*\bts: ([\d.]+)/)[1], R = +gym.match(/const BALL_R = ([\d.]+)/)[1], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const make = (more = {}) => {
    const ctx = { THREE, Math, Map, Set, Array, Number, Object, console, performance, clamp, VB: { ts: TS }, BALL_R: R, BALL_OPEN: { sand: false }, state: { items: [] }, CAT: {}, rkCourts: () => [], ...more };
    vm.createContext(ctx);
    vm.runInContext('const _rpA = new THREE.Vector3(), _rpB = new THREE.Vector3(), _rpM1 = new THREE.Vector3(), _rpM2 = new THREE.Vector3(), RP_REST = ' + gym.match(/const RP_REST = ([\d.]+)/)[1] + ';\n'
      + ['recAnalyze', 'rpLand', 'rpRoll', 'rpArc', 'rpTan', 'rpCurve', 'rpTrackIdx'].map(source).join('\n') + '\nObject.assign(globalThis, { recAnalyze, rpLand, rpCurve, rpTrackIdx });', ctx);
    return ctx;
  };
  // ---- 3 落地：真的物理飛一球 → 照錄影每 1/30 秒記一格（起點錯開）→ 回放的球路跟真的比
  const W = (sand) => ({ R, H: 99, segs: [], nets: [], toLocal: () => [0, 0], netTop: 2.43, netRoll: () => 0, now: () => 0, midpoint: true, sand });
  const fly = (p0, v0, sec, sand = false, pop = null) => {   // 每 1 毫秒一點；pop＝[秒, 速度]：那一刻被人打起來
    const b = { v: { x: v0[0], y: v0[1], z: v0[2] } }, p = { x: p0[0], y: p0[1], z: p0[2] }, out = []; let done = false;
    for (let k = 0; k <= sec * 1000; k++) { out.push([p.x, p.y, p.z]); if (pop && !done && k >= pop[0] * 1000) { done = true; b.v = { x: pop[1][0], y: pop[1][1], z: pop[1][2] }; } ballSubstep(b, p, 0.001 * TS, W(sand)); }
    return out;
  };
  const rec = (path3, ph, edit) => { const F = []; for (let t = 0; t + ph <= (path3.length - 1) / 1000; t += 1 / 30) { const k = Math.min(path3.length - 2, Math.floor((t + ph) * 1000)), u = (t + ph) * 1000 - k, q = path3[k].map((v, j) => v + (path3[k + 1][j] - v) * u); F.push({ t, b: [[1, +q[0].toFixed(3), +(edit ? edit(t + ph, q[1]) : q[1]).toFixed(3), +q[2].toFixed(3), 0, 0, 0]], p: [] }); } return F; };
  const at = (g, T, t) => { const j = g.rpTrackIdx(T, t); return j >= T.length - 1 ? new THREE.Vector3(T[j].x, T[j].y, T[j].z) : g.rpCurve(T, j, (t - T[j].t) / (T[j + 1].t - T[j].t), new THREE.Vector3()); };
  const shots = { 重扣: [[0, 3, 0], [20, -7, 2]], 平扣: [[0, 2.9, 0], [24, -2, 0]], 吊球: [[0, 3, 0], [3, 2, 1]], 高球: [[0, 2, 0], [2, 9, 0]], 直直往下: [[0, 3.2, 0], [4, -18, 0]] };
  let worst = 0;
  for (const [n, [p0, v0]] of Object.entries(shots)) for (let ph = 0; ph < 0.033; ph += 0.004) for (const online of [false, true]) {
    const real = fly(p0, v0, 4), hit = real.findIndex((q) => q[1] <= R + 1e-6) / 1000;
    // online：裁判還在等救球，落地後 0.6 秒畫面上的球只彈 35% 高（07-net.js），錄下來就是這樣
    const g = make(), F = rec(real, ph, online ? (t, y) => (t > hit && t < hit + 0.6 ? R + (y - R) * 0.35 : y) : null), A = g.rpLand(g.recAnalyze(F, [])), T = A.tracks.get(1);
    assert(A.bounces.length && Math.abs(A.bounces[0].t + ph - hit) < 0.006, `${n}：落地時間要準（${A.bounces[0] && (A.bounces[0].t + ph).toFixed(3)}，真的 ${hit}）`);
    assert(at(g, T, A.bounces[0].t).y < R + 0.002, `${n}：落地那一刻真的碰到地板`);
    let bad = 0; for (let t = 0.02; t < F[F.length - 1].t; t += 0.005) { const q = real[Math.round((t + ph) * 1000)], p = at(g, T, t), e = Math.abs(p.y - q[1]); bad = Math.max(bad, e); assert(p.y >= R - 1e-6, `${n}：不能穿進地板`); }
    worst = Math.max(worst, bad); assert(bad < 0.12, `${n}（${online ? '連線' : '單機'}，錯開 ${ph.toFixed(3)} 秒）：回放的高度跟真的差 ${bad.toFixed(2)} 公尺`);
  }
  { const F = rec(fly([0, 3, 0], [3, 2, 1], 3), 0); for (const f of F) f.b[0][5] = 'pb'; assert.equal((() => { const g = make(); return g.rpLand(g.recAnalyze(F, [])).tracks.get(1).lands.length; })(), 0, '羽球、匹克球不套排球的彈法'); }
  // 沙灘、雪地：落地就停住，不能彈
  for (let ph = 0; ph < 0.033; ph += 0.008) { const real = fly([0, 3, 0], [14, -6, 0], 2.5, true), hit = real.findIndex((q) => q[1] <= R) / 1000, g = make({ BALL_OPEN: { sand: true } }), F = rec(real, ph), A = g.rpLand(g.recAnalyze(F, [])), T = A.tracks.get(1), end = real.at(-1);
    for (let t = hit - ph + 0.03; t < F.at(-1).t; t += 0.01) { const p = at(g, T, t); assert(p.y <= R + 0.005, `沙灘不能彈（${p.y.toFixed(3)}）`); assert(Math.hypot(p.x - end[0], p.z - end[2]) < 0.1, '沙灘停在落點'); } }
  // 快碰地才被救起來：不是落地；落地後又被打起來：接回錄到的球路，不能繼續照彈跳
  { const dig = fly([0, 3, 0], [9, -9, 0], 1.2, false, [0.27, [2, 9, 0]]); assert(Math.min(...dig.map((q) => q[1])) > R + 0.02, '（檢查用的球沒有碰地）'); const g = make(), A = g.rpLand(g.recAnalyze(rec(dig, 0), [])); assert(!A.tracks.get(1).lands.length, '救起來的球不能當成落地'); }
  { const real = fly([0, 3, 0], [6, -9, 0], 2.2, false, [0.9, [0, 9, 0]]), g = make(), F = rec(real, 0.01), T = g.rpLand(g.recAnalyze(F, [])).tracks.get(1); for (let t = 1.05; t < F.at(-1).t; t += 0.02) assert(Math.abs(at(g, T, t).y - real[Math.round((t + 0.01) * 1000)][1]) < 0.12, '落地後又被打起來：照錄到的'); }
  console.log(`  落地：五種球 × 九種錯開 × 單機／連線，高度最多差 ${(worst * 100).toFixed(1)} 公分`);

  // ---- 5 順不順（12-25 使用者「精華 FPS 太低、看起來好卡」）：人每秒只記 30 次，播放時（含 0.4 倍慢動作）速度不能一格一格突然變
  { const ctx = { Math }; vm.createContext(ctx); vm.runInContext('const _rpP = [0,0,0,0,0];' + source('rpManAt') + '\nthis.rpManAt = rpManAt;', ctx);
    const real = (t) => [4 * Math.sin(t * 1.6), 2 * Math.cos(t * 2.1), Math.max(0, 0.9 - 4.9 * (t - 1.5) ** 2), Math.PI + 1.2 * Math.sin(t * 2)], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const F = []; let t = 0, n = 0; while (t < 3) { const r = real(t); F.push({ t, p: [['a', r[0], r[1], r[2], wrap(r[3])]] }); t += n++ % 5 === 4 ? 0.05 : 1 / 30; }   // 偶爾掉一格，跟真的錄影一樣
    const line = (G, i, k, p0, q) => [p0[1] + (q[1] - p0[1]) * k, p0[2] + (q[2] - p0[2]) * k];
    const run = (fn) => { let kick = 0, off = 0, v0 = null, prev = null, i = 0; const dt = 0.4 / 60; for (let s = 0.1; s < 2.8; s += dt) { while (F[i + 1].t <= s) i++; const k = (s - F[i].t) / (F[i + 1].t - F[i].t), m = [...fn(F, i, k, F[i].p[0], F[i + 1].p[0])], w = real(s); off = Math.max(off, Math.hypot(m[0] - w[0], m[1] - w[1]));
      if (m.length > 3) { assert(Math.abs(wrap(m[3] - w[3])) < 0.05, '面向要對'); assert(m[2] >= 0 && Math.abs(m[2] - w[2]) < 0.06, `跳的高度要對（${m[2].toFixed(2)}／${w[2].toFixed(2)}）`); }
      if (prev) { const v = [(m[0] - prev[0]) / dt, (m[1] - prev[1]) / dt]; if (v0) kick = Math.max(kick, Math.hypot(v[0] - v0[0], v[1] - v0[1])); v0 = v; } prev = m; } return { kick, off }; };
    const now = run(ctx.rpManAt), old = run(line); assert(now.kick < old.kick / 2.5 && now.off < 0.01, JSON.stringify({ now, old })); console.log(`  人跑動：速度突然變最多 ${now.kick.toFixed(2)} m/s（以前走直線 ${old.kick.toFixed(2)}）`);
    // 瞬間換位置：不能滑出一條弧線（也不能把前後幾格帶歪）；前後格沒有這個人：照樣畫得出來
    const J = [0, 1, 2, 3, 4].map((q) => ({ t: q / 30, p: [['a', q < 2 ? 0 : 8, 0, 0, 0]] })); for (const i of [0, 1, 2, 3]) for (const k of [0.2, 0.5, 0.9]) { const m = ctx.rpManAt(J, i, k, J[i].p[0], J[i + 1].p[0]); assert(m[0] >= -1e-9 && m[0] <= 8 + 1e-9 && (i === 1 || m[0] === (i < 1 ? 0 : 8)), `換位置 ${i} ${m[0]}`); }
    ctx.rpManAt([J[0], { t: 1 / 30, p: [] }], 0, 0.5, J[0].p[0], J[0].p[0]).forEach((q) => assert(Number.isFinite(q))); }
  assert.match(source('rpStream'), /captureStream\(60\)/, '精華影片一秒 60 張');

  // ---- 6 挑哪一球：看一球只播那一球、看過的直接存檔、勾幾球就只做那幾球；新比賽開始清單要收掉
  { const btn = () => ({ hidden: false, textContent: '', disabled: false }), foot = btn(), all = btn(), log = [], HL = { mine: [1, 2, 3].map((q) => ({ id: q, m: 1, frames: [{ t: 0 }, { t: 5 }], hit: 3, by: 'me' })), after: null };
    const ctx = { HL, RP: { on: false }, VM: { on: true, phase: 'over' }, HLP: { el: { hidden: true, querySelector: (q) => (/foot/.test(q) ? foot : all) }, sel: new Set(), after: null, open: false }, Math, Set, performance, hlCanRec: () => true, toast: (m) => log.push(m), hlPickCss() {}, hlButton: (v) => log.push('btn' + v), unlockMouse() {}, hlPickDraw() { ctx.hlPickFoot(); }, hlOpen: (c, r, w) => { log.push([c.map((q) => q.id).join(), r, w].join('|')); return true; } };
    vm.createContext(ctx); vm.runInContext('const HL_KEEP = 4; const hlSec = (c) => 5;' + ['hlBusy', 'hlKeep', 'hlPickFoot', 'hlPickOpen', 'hlPickPlay', 'hlPickClose'].map(source).join('\n') + '\nObject.assign(this, { hlPickOpen, hlPickPlay, hlPickClose, hlPickFoot, hlKeep });', ctx);
    let back = 0; assert(ctx.hlPickOpen(() => back++)); assert(ctx.HLP.open && foot.disabled, '一開始沒勾、不能按下載');
    ctx.hlPickPlay([HL.mine[1]], true); assert.equal(log.at(-1), '2|true|true'); assert(!ctx.HLP.open && ctx.HLP.el.hidden); ctx.hlKeep(HL.mine[1], 'B'); HL.after(); assert(ctx.HLP.open && !ctx.HLP.el.hidden && back === 0, '看完回到清單');
    ctx.HLP.sel.add(HL.mine[1]); ctx.hlPickFoot(); assert.equal(foot.textContent, '下載這一球'); ctx.HLP.sel.add(HL.mine[2]); ctx.hlPickFoot(); assert.equal(foot.textContent, '下載 2 球（約 10 秒）');
    ctx.hlPickClose(); assert(back === 1 && !ctx.HLP.open, '關掉把結算叫回來'); ctx.hlPickOpen(() => back++); ctx.hlPickPlay([HL.mine[0]], true); ctx.VM.phase = 'serve'; HL.after(); assert(back === 1 && ctx.HLP.el.hidden && !ctx.HLP.back, '看到一半新比賽開始：不能蓋住比賽'); assert(!ctx.hlPickOpen(), '比賽中不能開');
    for (let i = 0; i < 9; i++) { const c = { blobAt: 0 }; HL.mine.push(c); c.blob = null; ctx.hlKeep(c, 'x'); } assert.equal(HL.mine.filter((c) => c.blob).length, 4, '錄好的影片不能一直堆'); }

  // ---- 4 光尾：記下每一下是什麼打法、多準；回放照它畫。角落陰影在回放時不算
  { const m = {}, b = { m }, now = performance.now(), ctx = { TRAIL: { list: [{ b, live: false }, { b, live: true, t0: now - 200, q: 0.7, kind: 'spike' }] }, performance, Math }; vm.createContext(ctx); vm.runInContext(source('recTrail') + '\nthis.recTrail = recTrail;', ctx);
    const r = ctx.recTrail(b); assert(Math.abs(r[0] - 0.2) < 0.05 && r[1] === 0.7 && r[2] === 1, JSON.stringify(r)); ctx.TRAIL.list[1].live = false; assert.equal(ctx.recTrail(b).length, 0); assert.match(source('recFrame'), /\.\.\.recTrail\(b\)/); }
  { // 同一顆球：0.2 秒舉球（網點、綠）、0.8 秒扣球（筆刷、金）、落地
    const real = fly([0, 2.4, 0], [1, 5, 0], 2.6, false, [0.8, [16, -8, 0]]), F = rec(real, 0); for (const f of F) { const s = f.t >= 0.8 ? [0.8, 0.95, 1] : f.t >= 0.2 ? [0.2, 0.7, 0] : null; const land = real.findIndex((q) => q[1] <= R) / 1000; if (s && f.t < land) f.b[0].push(+(f.t - s[0]).toFixed(3), s[1], s[2]); }
    const built = [], group = { add() {}, remove() {} }, g = make({ RP: { t: 0, trails: new Map(), g: group }, camera: { position: new THREE.Vector3(0, 2, 8), fov: 50 }, inkOn: () => true, inkCol: (c) => c, inkStyle: (k) => (k === 'spike' ? 4 : 1), inkHaloTex: (s) => 'tex' + s, vbTrailAt: (p) => p, vbTrailColor: (q) => new THREE.Color(q >= 0.88 ? '#FFCF33' : q >= 0.6 ? '#45F0A0' : '#FF4560'), ballFarK: () => 1, TRAIL: { haloR: 0.17, hold: 1000 },
      inkMesh: () => ({ userData: { ink: true }, geometry: {}, material: {} }), vbTrailMesh: () => ({ userData: {}, geometry: {}, material: {} }), vbHaloSprite: () => ({ userData: {}, position: new THREE.Vector3(), scale: new THREE.Vector3(), material: { color: new THREE.Color() } }), vbTrailBuild: (T, m) => { if (m.userData.ink) built.push({ ...T, col: T.col.getHexString() }); } });
    vm.runInContext(`const RP_TRAIL_CAP = 900;\n${source('rpTrail')}\nthis.rpTrail = rpTrail;`, g); const A = g.rpLand(g.recAnalyze(F, [])), T = A.tracks.get(1), draw = (t, cut) => { g.RP.t = t; g.rpTrail(A, 1, { position: at(g, T, t) }, cut); return built.at(-1); };
    assert.equal(T.st.length, 2); assert.equal(draw(0.1).pts.length, 0, '還沒碰球：沒有光尾');
    const s1 = draw(0.6); assert.equal(s1.style, 1); assert.equal(s1.col, new THREE.Color('#45F0A0').getHexString()); assert(Math.abs(s1.pts[0].t - 200) < 2, `從碰球那一刻開始（${s1.pts[0].t}）`);
    g.RP.trails.get(1).T.inkK = 1.7; g.RP.trails.get(1).T.inkN = 1;
    const s2 = draw(0.9); assert.equal(s2.style, 4, '扣球要畫筆刷，跟比賽中一樣（以前一律網點＝一片圓片）'); assert.equal(s2.col, new THREE.Color('#FFCF33').getHexString()); assert.equal(s2.inkK, undefined, '換一次碰球，圖案大小重算'); assert(Math.abs(s2.pts[0].t - 800) < 2);
    g.RP.trails.get(1).T.inkK = 1; assert.equal(draw(0.92).inkK, 1, '同一下飛行中不變'); assert.equal(draw(0.94, true).inkK, undefined, '換鏡頭重算');
    A.tracks.set(2, Object.assign([{ t: 0, x: 0, y: R, z: 0 }, { t: 2, x: 1, y: R, z: 0 }], { lands: [], st: [] })); g.RP.t = 1; g.rpTrail(A, 2, { position: new THREE.Vector3(0.5, R, 0) }); assert.equal(built.at(-1).pts.length, 0, '沒人碰的球沒有光尾');
    const land = A.bounces[0].t, s3 = draw(land + 0.2), n3 = s3.pts.length, H = g.RP.trails.get(1).halo; assert(s3.fade === 1 && s3.land && s3.pts.at(-1).p.y < R + 0.01, '12-29 落地後軌跡停在落點 1 秒');
    const s4 = draw(land + 0.5); assert(s4.fade === 1 && s4.pts.length === n3, '球彈起來之後不接著畫'); assert(H.visible && H.material.opacity > 0.3 && H.position.distanceTo(at(g, T, land + 0.5)) < 1e-6, '光圈跟著球彈');
    const s5 = draw(land + 1.2); assert(s5.fade < 0.7 && s5.fade > 0.3, '1 秒後淡掉'); assert.equal(draw(land + 1.6).pts.length, 0, '淡完就沒有'); }
  { // 球上那一片：算角落陰影時，光圈（Sprite）、光尾（半透明）都不能當成實心的東西；球和牆要算
    const line = gym.split('\n').find((l) => l.includes('gtao.overrideVisibility = function')), o = (q) => ({ visible: true, ...q }), S = { 光圈: o({ isSprite: true, material: { transparent: true } }), 光尾: o({ isMesh: true, material: { transparent: true, depthWrite: false } }), 球: o({ isMesh: true, material: { transparent: false, depthWrite: true } }) };
    const g2 = { scene: { traverse: (f) => Object.values(S).forEach(f) } }; new Function('gtao', 'ov', line)(g2, () => {}); g2.overrideVisibility(); assert.deepEqual(Object.values(S).map((q) => q.visible), [false, false, true], '角落陰影不能算到光圈、光尾'); }
  { const up = source('updateReplay'); assert(up.indexOf('rpTrail(A, id') > up.indexOf('camera.updateProjectionMatrix()'), '光尾要等鏡頭擺好再畫');
    const seen = [], gtao = { enabled: true }, RP = { on: true }, run = new Function('RP', 'gtao', 'composer', 'vbDirect', 'phoneLightOn', 'phoneLightOff', `const vbDrawHud = () => {}; ${source('vbDraw')}; vbDraw();`), go = () => run(RP, gtao, { render: () => seen.push(gtao.enabled) }, () => false, () => 0, () => {});
    go(); RP.on = false; go(); assert.deepEqual(seen, [false, true], '回放不算角落陰影（背景的陰影會蓋到球上）'); assert.equal(gtao.enabled, true, '畫完放回原本的設定'); }

  { // 影片角落的字：做影片時最後才疊、畫完放回清畫面的設定；平常不畫
    const log = [], renderer = { autoClear: true, setRenderTarget() {}, render(s) { log.push([s, this.autoClear]); } }, run = (RP) => new Function('RP', 'renderer', `${source('vbDrawHud')}; vbDrawHud();`)(RP, renderer);
    run({ on: true, hudS: 'S', hudC: 'C' }); run({ on: true, hudS: null }); run({ on: false, hudS: 'S' }); assert.deepEqual(log, [['S', false]]); assert.equal(renderer.autoClear, true); assert.match(source('closeReplay'), /RP\.hudS = null/); assert.equal((source('vbDraw').match(/vbDrawHud\(\)/g) || []).length, 2, '電腦、手機兩種畫法都要疊'); }

  // ---- 1、2 陌生人、名牌、聊天：播放中每一格都藏，播完放回來
  { const cls = new Set(), mk = () => ({ av: { g: { visible: true } }, ball: { visible: true } }), old = mk(), NET = { peers: new Map([['a', old]]) }, spray = { m: { visible: true } }, SPRAY = { list: new Map([['a', spray]]) }, timers = [], bubble = { timer: 5, label: { element: { remove() {} } } }, chatBubbles = new Map([['a', bubble]]);
    const ai = { av: { g: { visible: true } } }, env = { NET, SPRAY, chatBubbles, RP: {}, VB: {}, VM: { ai: new Map() }, RK: {}, RKV: new Map(), TP: {}, scene: { remove() {} }, Set, clearTimeout: (t) => timers.push(['clear', t]), setTimeout: (f, ms) => { timers.push(['set', ms]); return 9; }, document: { body: { classList: { toggle: (k, on) => (on ? cls.add(k) : cls.delete(k)) } } } };
    vm.createContext(env); vm.runInContext(['rpLive', 'rpHideLive', 'rpCover'].map(source).join('\n') + '\nObject.assign(globalThis, { rpHideLive, rpCover });', env);
    env.rpCover(true); env.rpHideLive(); assert.equal(old.av.g.visible, false); assert(cls.has('rp-on')); assert.equal(spray.m.visible, true, '本來就在場上的噴漆照畫');
    const late = mk(), ink = { m: { visible: true } }; NET.peers.set('b', late); SPRAY.list.set('b', ink); env.VM.ai.set('x', ai); env.rpHideLive();   // 播到一半：陌生人進來、噴漆、換上一個電腦
    assert.deepEqual([late.av.g.visible, late.ball.visible, ink.m.visible, ai.av.g.visible], [false, false, false, false], '播到一半才進來的人、球、噴漆、電腦都要藏');
    assert.equal(bubble.timer, null, '泡泡先不到期'); env.rpCover(false); assert(!cls.has('rp-on')); assert.equal(ink.m.visible, true); assert.deepEqual(timers.at(-1), ['set', 3000], '播完泡泡再留幾秒');
    const up = source('updateReplay'); assert(up.indexOf('rpHideLive()') > 0 && up.indexOf('rpHideLive()') < up.indexOf('rpFrameAt('), '每一格都要藏');
    for (const f of ['openReplay', 'hlOpen0']) assert.match(source(f), /rpCover\(true\); rpHideLive\(\)/); for (const f of ['closeReplay', 'hlAbort']) assert.match(source(f), /rpCover\(false\)/, `${f} 要放回來`); }
  { const css = read('css/room-chat.css'), rule = css.match(/^body\.rp-on [^\n]*\{ visibility:hidden !important; \}$/m); assert(rule, '回放時藏聊天的樣式'); for (const k of ['.label-layer', '.rc-peek', '.room-chat', '.rc-fab']) assert(rule[0].includes(`body.rp-on ${k}`), k); assert.match(read('js/room-chat.js'), /classList\.contains\('rp-on'\)\) peekT = setTimeout\(off/); }
  { // 比賽時在場邊、沒上場的人（隊伍 -1）不進精華；影片只錄畫布，不錄網頁上的字
    const open = source('hlOpen0'), line = open.split('\n').find((l) => l.includes('for (const f of c.frames)')), row = (id, tm) => [id, 0, 0, 0, 0, 0, '#fff', id, null, 0, tm], F = [];
    new Function('F', 'c', 't', 'rid', line)(F, { m: 1, frames: [{ t: 0, b: [], p: [row('me', 0), row('ai1', 1), row('路人', -1)] }, { t: 1, b: [], p: [row('me', -1), row('x', -1)] }] }, 0, (x) => x);
    assert.deepEqual(F.map((f) => f.p.map((r) => r[0])), [['me', 'ai1'], ['me', 'x']], '沒分隊的錄影（練習）照舊全部都畫'); assert.match(open, /rpStream\(renderer\.domElement/); }
  { // 錄影片時：現場別人打球的聲音不錄，片段自己的聲音照放
    const log = [], f = new Function('RP', 'log', `${source('sfx').split('\n').slice(0, 2).join('\n')}\n log.push(kind); }\n return sfx;`), RP = { on: true, own: false, recorder: { state: 'recording' } }, sfx = f(RP, log);
    sfx('路人'); RP.own = true; sfx('片段'); RP.own = false; RP.recorder = null; sfx('自動播'); RP.on = false; sfx('平常'); assert.deepEqual(log, ['片段', '自動播', '平常']); }
  console.log('PASS 回放：陌生人和聊天不入鏡、落地照物理彈、光尾跟比賽中一樣');
})().catch((e) => { console.error(e); process.exit(1); });
