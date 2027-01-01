// 12-26 使用者「網子被打到也都沒有照物理晃動的感覺」「聲音也沒出來」：網子的晃法和線上碰網都用遊戲真的程式算（不開瀏覽器）
// 用法：node tests/verify-net-sway.cjs（加 --show 印出晃動的數字）
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), show = process.argv.includes('--show');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), SYNC = require('../js/match-sync.js'), { ballSubstep } = await import(pathToFileURL(path.join(root, 'engine/ball.js')).href);
  const build = read('src/gym/game/03-venue-build.js'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); };
  const utils = read('js/vendor/three-0.160.0/examples/jsm/utils/BufferGeometryUtils.js'), mergeGeometries = new Function('THREE', 'const { BufferAttribute, BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, TriangleFanDrawMode, TriangleStripDrawMode, TrianglesDrawMode, Vector3 } = THREE;' + utils.replace(/^import[\s\S]*?from '[^']+';/gm, '').replace(/^export \{[\s\S]*?\};?/gm, '').replace(/^export /gm, '') + '\n;return mergeGeometries;')(THREE);
  const ctx2d = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 60 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in t ? t[k] : () => {}, set: (t, k, v) => ((t[k] = v), true) });
  const document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0 }), head: { append() {} } }, W = { now: 0 }, sounds = [], court = { id: 'c', x: 0, z: 0, rot: 0 }, g = new THREE.Group(); g.userData.itemId = 'c';
  const RP = { on: false }, NET = { hitN: 1 }, VM = { on: false, c: court, hostId: 'srv' }, balls = [], itemsGroup = { children: [g] }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const code = cut(build, "const NET_TAG = 'PLAY ONE'", '// ---------------------------------------------------------------- item builders') + read('src/gym/game/03-venue-antenna.js') + read('src/gym/game/03-venue-net-look.js') + read('src/gym/game/03-venue-net-sway.js') + '\nconst frameNo = 0, BALL_OPEN = {}; ' + cut(read('src/gym/game/07-net.js'), 'const WIRE_MAX = ', '// 這一筆畫格是哪一下') + cut(read('src/gym/game/07-z-fun-mode.js'), 'const CLOTH_W = 9', 'function funClothNet()') + '\nfunction funClothMat() { return new THREE.MeshBasicMaterial(); }';
  const G = new Function('THREE', 'mergeGeometries', 'document', 'renderer', 'clamp', 'mapCol', 'itemsGroup', 'balls', 'toLocalOf', 'BALL_R', 'NET', 'RP', 'VM', 'VB', 'NETS', 'state', 'sfx', 'VBMatchSync', 'performance', 'vmWireNow', code + '\nlet HITS = 0; { const real = netFxHit; netFxHit = (...a) => { HITS++; real(...a); }; } const netBallSound = (b, k, q, p) => sfx(k, q, p), toast = () => {}, vmCrossCheck = () => {}, HOOKS = {' + cut(read('src/gym/game/06-interact.js'), '  netTouch(b, c, lz, dir, spd, tape, p) {', '  cross(b, c, from') + '}; return { CLOTH, funClothBuild, funClothShape, funClothDrop, CLOTH_GAP, HOOKS, netFxReplay, hits: () => { const n = HITS; HITS = 0; return n; }, vbNet, netFxHit, netFxStep, NETFX, netPocket, netWatch, netFxAt, NETW };')(
    THREE, mergeGeometries, document, { capabilities: { getMaxAnisotropy: () => 8 } }, clamp,
    (geo, col) => { const q = geo.index ? geo.toNonIndexed() : geo, k = new THREE.Color(col), n = q.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([k.r, k.g, k.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.deleteAttribute('uv'); return q; },
    itemsGroup, balls, (it, x, z) => { const r = it.rot * Math.PI / 180, dx = x - it.x, dz = z - it.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; }, 0.105, NET, RP, VM, { ts: 0.7 }, { men: { h: 2.43 } }, { net: 'men' },
    (k, q, p) => sounds.push([k, q, p]), SYNC, { now: () => W.now }, () => W.now);
  const m = G.vbNet(g, 10.6, 2.43, 1), D = m.userData.netMesh, tris = (o) => { let n = 0; o.traverse((q) => { if (q.isMesh) n += (q.geometry.index ? q.geometry.index.count : q.geometry.attributes.position.count) / 3; }); return n; }, home = m.geometry.attributes.position.array.slice(), homeB = D.bands.geometry.attributes.position.array.slice();
  console.log('網子一組：', (() => { let n = 0; m.traverse((o) => { if (o.isMesh) n++; }); return n; })(), '件、', tris(m), '個三角形');
  { D.bands.geometry.computeBoundingBox(); const b = D.bands.geometry.boundingBox; assert(Math.abs(b.max.y + 1.93 - 2.43) < 0.012, `白帶上緣就是網高（差 ${(b.max.y - 0.5).toFixed(4)}）`); }

  // 一、晃法：扣球撞網
  const hit = (spd, y, tape, dt = 1 / 60) => { const b = { m: { position: new THREE.Vector3(-0.135, y, 1) }, v: new THREE.Vector3() }; balls.splice(0, 9, b); G.netFxHit(court, 1, 1, Math.min(1, spd / (tape ? 12 : 10)) * (tape ? 0.6 : 1), tape); const R = []; const p0 = [], f = G.NETFX[0];
    for (let t = dt; G.NETFX.length && t < 9; t += dt) { G.netFxStep(dt); if (!G.NETFX.length) break; const o = G.netFxAt(f, -1, tape ? 0.5 : y - 1.93), far = G.netFxAt(f, -4, -0.3)[0]; G.netFxAt(f, -1, tape ? 0.5 : y - 1.93); R.push([t, G.netFxAt(f, -1, tape ? 0.5 : y - 1.93)[0], far, G.netFxAt(f, -1, 0.5)[0], G.netFxAt(f, -1, -0.5)[0], G.netFxAt(f, -1, -0.5)[1]]); const q = G.netPocket(b, b.m.position.clone()); p0.push(q.x); }
    return { R, p0, b }; };
  for (const [spd, lo, hi] of [[16, 0.15, 0.2], [6, 0.08, 0.14]] /* 12-26 使用者先說「打到網格可以微凹」「不會有整個網子被打凹陷那麼誇張」，凹 8 公分玩過又說「太緊了 看不清楚晃動」：重扣 15～20 公分，不超過一顆球 */) {
    const { R, p0, b } = hit(spd, 1.95, false), peak = R.reduce((a, r) => (r[1] > a[1] ? r : a)), end = R.at(-1)[0], farAt = R.find((r) => Math.abs(r[2]) > 0.002);
    if (show) { console.log(`球速 ${spd}：凹最深 ${(peak[1] * 100).toFixed(0)} 公分（${(peak[0] * 1000).toFixed(0)} 毫秒）、傳到 3 公尺外 ${farAt ? (farAt[0] * 1000).toFixed(0) : '-'} 毫秒、停下來 ${end.toFixed(1)} 秒`); for (const r of R.filter((_, i) => i % 6 === 0 && i < 150)) console.log(r.map((x) => x.toFixed(3)).join('\t')); console.log('球：', p0.slice(0, 26).map((x) => x.toFixed(2)).join(' ')); }
    assert(peak[1] > lo && peak[1] < hi, `球速 ${spd} 凹 ${(peak[1] * 100).toFixed(0)} 公分`); assert(peak[0] < 0.16, '馬上凹進去'); assert(farAt && farAt[0] > 0.1, '波是慢慢傳過去的'); assert(Math.max(...R.map((r) => Math.abs(r[2]))) < 0.02, '3 公尺外只有細細的抖'); assert(end > 0.5 && end < 2, `晃 ${end.toFixed(1)} 秒`);
    assert(Math.max(...R.map((r) => Math.abs(r[3]))) < 0.03 && Math.max(...R.map((r) => Math.abs(r[4]))) < 0.03, '打在中間：上下白帶只輕輕跟著動'); { const sw = [1]; for (const r of R) { const s = Math.sign(r[1]); if (Math.abs(r[1]) > 0.012 && s !== sw.at(-1)) sw.push(s); } assert(sw.length >= 3, `看得出來回晃（數到 ${sw.length} 下）`); } { const last = R.filter((r) => Math.abs(r[1]) > 0.02).at(-1)[0]; assert(last > 0.35 && last < 1, `看得到的晃動 ${last.toFixed(2)} 秒`); } assert(Math.max(...R.map((r) => Math.abs(r[5]))) < 0.045, '下緣只被拉上去一點點');
    assert(Math.max(...p0) > -0.07 && Math.max(...p0) < 0.1, '球跟著網格陷一下，不會整顆跑到對面'); assert(!b.netPk && Math.abs(p0.at(-1) + 0.135) < 1e-9, '球放回真正的位置'); let jump = 0; for (let i = 1; i < p0.length; i++) jump = Math.max(jump, Math.abs(p0[i] - p0[i - 1])); assert(jump < 0.16, `球一格最多動 ${jump.toFixed(2)}`);
    assert.deepEqual([...m.geometry.attributes.position.array], [...home], '停下來回到原樣'); assert.deepEqual([...D.bands.geometry.attributes.position.array], [...homeB], '白帶也回到原樣');
  }
  { hit(16, 1.95, false); G.netFxHit(court, 1, 1, 1, false); const f = G.NETFX[0], Y = []; for (let i = 0; i < 70; i++) { G.netFxStep(1 / 60); Y.push(f.ty[24]); } while (G.NETFX.length) G.netFxStep(1 / 30); const lo = Math.min(...Y), hi = Math.max(...Y); assert(lo < -0.02 && lo > -0.05 && hi > 0.01 && hi < 0.035, `上白帶輕輕沉一下再彈起來：${(lo * 100).toFixed(1)}～${(hi * 100).toFixed(1)} 公分`); }
  { const deep = (y) => Math.max(...hit(16, y, false).R.map((r) => r[1])), mid = deep(1.93); for (const y of [2.33, 1.53]) assert(deep(y) < mid * 0.75, `靠近白帶（高 ${y}）要比網格中間淺：${(deep(y) * 100).toFixed(1)}／${(mid * 100).toFixed(1)} 公分`); }
  { const { R } = hit(12, 2.45, true), top = Math.max(...R.map((r) => Math.abs(r[3]))); if (show) console.log(`擦白帶：上緣動 ${(top * 100).toFixed(1)} 公分、${R.at(-1)[0].toFixed(1)} 秒`); assert(top > 0.015 && top < 0.045, `擦白帶上緣動 ${(top * 100).toFixed(1)} 公分`); }
  for (const dt of [1 / 20, 1 / 144]) { const { R } = hit(16, 1.5, false, dt); assert(R.every((r) => r.every(Number.isFinite)) && Math.max(...R.map((r) => Math.abs(r[4]))) < 0.8, '慢的手機、快的螢幕都不會甩飛'); }
  { const n = 400; hit(16, 1.95, false); G.netFxHit(court, 1, 1, 1, false); const t0 = process.hrtime.bigint(); let k = 0; while (k < n) { if (!G.NETFX.length) G.netFxHit(court, 1, 1, 1, false); G.netFxStep(1 / 60); k++; } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / n; console.log(`晃的時候每張畫面多算 ${ms.toFixed(2)} 毫秒；沒在晃是 0`); }
  while (G.NETFX.length) G.netFxStep(1 / 30);

  // 黑布模式：網子、白帶、標誌桿以內的繩子不管怎麼晃，都要在兩層布中間（12-26 拍照看到重扣時白帶從布裡戳出來）
  { G.CLOTH.net = m; G.funClothBuild(m); const C = G.CLOTH, off = C.mesh.position.y - (2.43 - 0.5), cols = 151, half = C.h / 2; let worst = 9, tot = 0, cnt = 0, t0;
    const zAt = (S, x, y) => { const a = S.p.geometry.attributes.position, fx = clamp((x + 4.5) / 9 * 150, 0, 149.999), i = Math.floor(fx), k = fx - i; const col = (q) => { let z = null; for (let j = 0; j < 18; j++) { const u = (j) * cols + q, v = u + cols, y0 = a.getY(u), y1 = a.getY(v); if ((y <= y0 && y >= y1) || (y >= y0 && y <= y1)) { const w = y0 === y1 ? 0 : (y - y0) / (y1 - y0), zz = a.getZ(u) + (a.getZ(v) - a.getZ(u)) * w; z = z == null ? zz : S.s > 0 ? Math.max(z, zz) : Math.min(z, zz); } } return z; }; const A = col(i), B = col(i + 1); return A == null || B == null ? null : A + (B - A) * k; };
    for (const [y, dir, amp, tape] of [[1.5, 1, 1, false], [1.95, 1, 1, false], [1.95, -1, 1, false], [2.25, 1, 1, false], [2.35, -1, 1, false], [2.45, 1, 0.6, true]]) { const b = { m: { position: new THREE.Vector3(-0.135 * dir, y, 1) }, v: new THREE.Vector3() }; balls.splice(0, 9, b); while (G.NETFX.length) G.netFxStep(1 / 30); G.netFxHit(court, 1, dir, amp, tape);
      for (let n = 0; n < 60; n++) { G.netFxStep(1 / 60); t0 = process.hrtime.bigint(); G.funClothShape(n / 60); tot += Number(process.hrtime.bigint() - t0) / 1e6; cnt++; if (n % 2) continue;
        for (const q of [m, D.bands]) { const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i); if (Math.abs(x) > 4.4) continue; const yy = a.getY(i) - off, z = a.getZ(i); for (const S of C.sheets) { const e = zAt(S, x, yy); if (e == null) continue; const gap = (e - z) * S.s; if (gap < worst) { worst = gap; } } } } } }
    assert(worst > 0.002, `黑布包不住網子：最多戳出來 ${(-worst * 100).toFixed(1)} 公分`); const L = C.roll.p.geometry.attributes.position; while (G.NETFX.length) G.netFxStep(1 / 30); G.t0 = process.hrtime.bigint(); for (let i = 0; i < 40; i++) G.funClothShape(i); const calm = Number(process.hrtime.bigint() - t0) / 4e7; G.funClothShape(0); assert.deepEqual([...L.array], [...C.roll.base], '停下來上緣那圈回到原樣');
    console.log(`黑布包得住網子：離布最近還有 ${(worst * 100).toFixed(1)} 公分；布每張算 ${(tot / cnt).toFixed(2)} 毫秒（沒在晃 ${calm.toFixed(2)}）`); G.funClothDrop(); }

  // 二、線上比賽：伺服器算球、網頁只收球路 → 每次碰網都要晃一次、響一次；沒碰網不能亂響
  const play = (p, v, { late = 40, watch = 0, sec = 1.1, rot = 0, seqAt = null } = {}) => {
    court.rot = rot; const cs = Math.cos(rot * Math.PI / 180), sn = Math.sin(rot * Math.PI / 180), turn = (q) => [q[0] * cs + q[2] * sn, q[1], -q[0] * sn + q[2] * cs]; p = turn(p); v = turn(v);
    const truth = [], sb = { v: new THREE.Vector3(...v) }, pos = new THREE.Vector3(...p), world = { R: 0.105, H: 99, segs: [], nets: [court], toLocal: (it, x, z) => { const r = it.rot * Math.PI / 180; return [x * Math.cos(r) - z * Math.sin(r), x * Math.sin(r) + z * Math.cos(r)]; }, netTop: 2.43, netRoll: () => 0.7, now: () => 0, midpoint: true };
    let real = null; const hooks = { netTouch: (b, c, lz, dir, spd, tape) => { if (!real) real = tape ? 'tape' : 'net'; dirty = true; }, antenna: (b, c) => { if (!real) real = 'antenna'; b.v.multiplyScalar(-0.4); pos.addScaledVector(b.v, 0.03); dirty = true; } }; let dirty = true, sent = -1e9; const Q = [];
    for (let ms = 0; ms < sec * 1000; ms += 1000 / 60) { if (dirty || ms - sent >= 66) { dirty = false; sent = ms; Q.push({ at: ms + late, t0: ms, ball: { p: pos.toArray(), v: sb.v.toArray(), ...(pos.y <= 0.1051 ? { floor: [pos.x, pos.z] } : {}) }, seq: seqAt && ms >= seqAt ? 2 : 1 }); } for (let k = 0; k < 8; k++) ballSubstep(sb, pos, 0.7 / 480, world, hooks); }
    sounds.length = 0; NET.hitN = 1; let n0 = 0; const b = { m: { position: new THREE.Vector3(...p) }, v: new THREE.Vector3() }; balls.splice(0, 9, b); Object.assign(VM, { on: true, wire: { order: { round: Math.random() } }, host: false, ball: b }); G.NETW.until = 0; W.now += 5000; const base = W.now; let shook = 0, cur = null, kinds = [];
    for (let f = 0; f < sec * 60; f++) { W.now = base + f * 1000 / 60; while (Q.length && Q[0].at <= f * 1000 / 60) { cur = Q.shift(); NET.hitN = cur.seq; b.wirePath = { ball: cur.ball, t0: base + cur.t0 + watch }; }
      if (cur) b.m.position.set(...SYNC.sample(cur.ball, clamp((W.now - b.wirePath.t0) / 1000, 0, 0.35) * 0.7, 0.105, 0).p); G.netFxStep(1 / 60); if (G.NETFX.length) shook = 1; }
    while (G.NETFX.length) { VM.on = false; G.netFxStep(1 / 30); } VM.on = false; court.rot = 0; return { real, heard: sounds.map((s) => s[0]), shook };
  };
  let n = 0;
  for (const rot of [0, 90, 180]) for (const side of [1, -1]) for (const watch of [0, 40]) for (const late of [15, 45, 90]) for (const [name, y, vy, sp, z, vz] of [['扣球掛網', 2.6, -1.5, 14, -2, 1], ['發球掛網', 2.4, 1.2, 11, 0.5, 0.4], ['輕輕掛網', 2.2, 1.5, 4, 1, 0], ['擦白帶', 2.6, 1.15, 9, 0, 0], ['打到標誌桿', 2.9, 1.2, 10, 4.5, 0], ['正常過網', 3.2, 2, 11, 1, 0], ['邊線外面過', 2.6, 1, 11, 6, 0]]) {
    const o = play([-3 * side, y, z], [sp * side, vy, vz], { late, watch: watch ? late : 0, rot }), tag = `${name} 轉${rot} 邊${side} 晚${late} ${watch ? '觀眾' : '球員'}`; n++;
    if (o.real) { assert.equal(o.heard.length, 1, `${tag}：伺服器那邊碰到（${o.real}），網頁響了 ${o.heard.join('、') || '0 次'}`); if (o.real !== 'antenna') assert.equal(o.shook, 1, `${tag}：網子要晃`); assert.equal(o.heard[0] === 'antenna', o.real === 'antenna', `${tag}：聲音種類 ${o.heard[0]}，應該是 ${o.real}`); }
    else assert.deepEqual(o.heard, [], `${tag}：沒碰網不能響`);
    if (name === '正常過網') assert.equal(o.real, null); if (name === '擦白帶') assert.equal(o.real, 'tape'); if (name === '打到標誌桿') assert.equal(o.real, 'antenna'); if (name === '扣球掛網') assert.equal(o.real, 'net');
  }
  console.log(`線上碰網 ${n} 種都對：碰到就晃一次、響一次，沒碰到不響`);
  // 三、本機跟電腦打：球自己算，真的 BALL_HOOKS.netTouch 出聲和晃；認碰網那段每格也在跑，不能多算一次
  const CASES = [['掛網掉下來', [-3, 2.6, -2], [14, -1.5, 1], 'net', 0.7], ['擦網過去', [-3, 2.6, 0], [9, 1.15, 0], 'tape', 0.7], ['擦網彈回來', [-3, 2.6, 0], [9, 1.15, 0], 'tape', 0.2], ['發球擦網', [-9, 2.6, 1], [13, 3.16, 0.2], 'tape', 0.7], ['貼著網子舉球', [-0.22, 2.3, -1], [0.05, 5.5, 1.6], null, 0.7]];
  const world = (roll) => ({ R: 0.105, H: 99, segs: [], nets: [court], toLocal: (it, x, z) => [x, z], netTop: 2.43, netRoll: () => roll, now: () => 0, midpoint: true });
  for (const [name, p, v, want, roll] of CASES) for (const wire of [null, { order: { round: 3 } }]) {
    const pos = new THREE.Vector3(...p), b = { m: { position: pos }, v: new THREE.Vector3(...v), ownRoom: true }; let touches = 0; balls.splice(0, 9, b); sounds.length = 0; G.hits(); W.now += 5000; Object.assign(VM, { on: true, wire, host: !!wire, ball: b });   // wire＋host＝真人當主機
    const H = { netTouch: (...a) => { touches++; G.HOOKS.netTouch(...a); } }; for (let f = 0; f < 100; f++) { W.now += 1000 / 60; G.netFxStep(1 / 60); for (let k = 0; k < 8; k++) ballSubstep(b, pos, 0.7 / 480, world(roll), H); }
    const shook = G.hits(); assert.equal(touches > 0 ? sounds[0][0] : null, want, `本機 ${name}：${sounds.map((s) => s[0])}`); assert.equal(sounds.length, touches, `本機 ${name}：碰 ${touches} 次、響 ${sounds.length} 次`); assert.equal(shook, touches, `本機 ${name}：碰 ${touches} 次、晃 ${shook} 次`); assert(touches <= 1, `本機 ${name}：碰了 ${touches} 次`);
  }
  VM.on = false; VM.host = false; while (G.NETFX.length) G.netFxStep(1 / 30);
  console.log('本機比賽 5 種（掛網、擦網過去、擦網彈回、發球擦網、貼網舉球）：都沒有響兩次、晃兩次');

  // 四、不能亂響：貼網舉球、剛進場、斷線重連、暫停恢復、重播中、自己搶打被退回
  const wireBall = (p, v) => ({ ball: { p, v }, t0: W.now }), fresh = (id) => ({ order: { round: 9 }, id }), step = (n = 1) => { for (let i = 0; i < n; i++) { W.now += 1000 / 60; G.netFxStep(1 / 60); } }, quiet = (name) => { assert.deepEqual(sounds.map((s) => s[0]), [], `${name}：不能響`); assert.equal(G.hits(), 0, `${name}：網子不能晃`); };
  const open = (p, v) => { const b = { m: { position: new THREE.Vector3(...p) }, v: new THREE.Vector3(), wirePath: wireBall(p, v) }; balls.splice(0, 9, b); W.now += 5000; b.wirePath.t0 = W.now; sounds.length = 0; G.hits(); G.NETW.until = 0; Object.assign(VM, { on: true, host: false, wire: fresh(), ball: b, netPaused: false }); NET.hitN = 5; RP.on = false; return b; };
  { const o = play([-0.22, 2.3, -1], [0.05, 5.5, 1.6], { late: 40 }); assert.equal(o.real, null); assert.deepEqual(o.heard, [], '線上貼網舉球不能響'); }
  // 電腦在網邊碰球（不動 hitN，只換 eventSeen）：不能響；同一種球路、沒有人碰（事件沒變）就是真的碰網：要響
  for (const [name, v0, p1, v1] of [['舉球', [7, 0, 0], [-0.4, 2.1, 1], [0.3, 6, 1]], ['打回去', [6, 1, 0], [-0.3, 2.2, 1], [-5, 3, 0]], ['吊球', [5, 0.5, 0], [-0.25, 2.35, 1], [1.5, 2.5, 0]], ['攔網', [12, -2, 0], [-0.2, 2.3, 1], [-9, -3, 0]]]) for (const touched of [true, false]) {
    const b = open([p1[0] - v0[0] * 0.05, 2.1, 1], v0); VM.wire.eventSeen = '9:5:1'; step(3); if (touched) VM.wire.eventSeen = '9:5:2'; b.wirePath = wireBall(p1, v1); step(4);
    if (touched) quiet(`電腦在網邊${name}`); else { assert.equal(sounds.length, 1, `沒人碰、球路像${name}那樣變：是碰網，要響一次`); assert.equal(G.hits(), 1); }
  }
  // 12-29 使用者「發現好像蠻容易有籃網打到網子的問題」（攔到之後）：真的順序是先收到「有人碰球」、下一格才換成新的球路，以前這樣就把別人的攔網、舉球都當成打到網子（網子晃、還有碰網聲）
  { const bad = {}; let n = 0; for (const lag of [0, 1, 2]) for (const y of [2.6, 2.8, 3.1]) for (const sp of [6, 12, 20]) for (const [name, x1, v1] of [['攔死', -0.16, [-0.275 * sp, -3, 0.4]], ['撐起來', 0.13, [0.25 * sp, 3.6, 0]], ['碰手', 0.13, [0.13 * sp, 2.6, 2.5]], ['擦指尖', 0.13, [0.2 * sp, 3.4, 0]], ['隊友網邊舉球', -0.4, [0.3, 5.5, 1]]]) { n++;
      const v0 = [sp, -2, 0], b = open([-sp * 0.7 * 0.05, y + 0.1, 1], v0); b.wirePath.k = 'a'; VM.wire.eventSeen = '9:5:1'; step(3); VM.wire.eventSeen = '9:5:2'; if (lag) step(lag); b.wirePath = { ...wireBall([x1, y, 1], v1), k: 'b' }; step(5); const h = G.hits(); if (h || sounds.length) bad[name] = (bad[name] || 0) + 1; }
    console.log(`別人攔網、網邊舉球被當成打到網子：${n} 種裡 ${JSON.stringify(bad)}`); assert.deepEqual(bad, {}, '攔網、舉球不是打到網子'); }
  { const o = play([-9, 2.6, 1], [13, 3.16, 0.2], { late: 40, sec: 1.6 }); assert.equal(o.real, 'tape'); assert.deepEqual(o.heard, ['tape'], '線上發球擦網響一次'); }
  { G.hits(); open([-0.14, 2.0, 1], [-1.2, -1, 0]); step(3); quiet('進場時球剛好在網子旁邊'); }
  { const b = open([-1.2, 2.2, 1], [9, 0, 0]); step(2); W.now += 60; VM.wire = fresh(); b.wirePath = wireBall([-0.13, 2.0, 1], [-0.8, -1, 0]); step(4); quiet('斷線重連'); }
  { const b = open([-1.2, 2.2, 1], [9, 0, 0]); step(2); VM.netPaused = true; step(6); VM.netPaused = false; b.wirePath = wireBall([-0.13, 2.0, 1], [-0.8, -1, 0]); step(4); quiet('暫停後恢復'); }
  { open([-1.2, 2.2, 1], [9, 0, 0]); RP.on = true; step(30); quiet('重播中，現場的球碰網'); RP.on = false; step(4); quiet('重播結束'); }
  { const b = open([-0.4, 2.1, 1], [0.2, 2, 0]); step(2); b.wirePrediction = 1; b.wirePath = wireBall([-0.4, 2.1, 1], [6, 6, 0]); step(2); b.wirePrediction = null; b.wirePath = wireBall([-0.38, 2.15, 1], [0.2, 1.5, 0]); step(4); quiet('自己搶打被退回'); }
  { open([-1, 2, 1], [0, 0, 0]); RP.on = true; G.netFxReplay(new THREE.Vector3(-0.135, 1.9, 1), 0.8, false); assert.equal(G.hits(), 1, '重播錄到的碰網：晃一次'); assert.equal(sounds.length, 0, '重播的聲音由精華自己放，這裡不再放一次'); RP.on = false; }
  VM.on = false; while (G.NETFX.length) G.netFxStep(1 / 30);
  console.log('進場、重連、暫停、重播、搶打被退回、貼網舉球、電腦在網邊舉吊攔：都不會亂響');
  {   // 12-30 手機降溫：網洞全透明的點跳過不混色；門檻不能調高（遠處網線會變細、會閃）
    const t = read('src/gym/game/03-venue-net-look.js'), k = /#include <map_fragment>\\nif \(diffuseColor\.a < ([\d.]+)\) discard;/.exec(t);
    assert(k && +k[1] <= 0.002, '網洞跳過的門檻最多 0.002'); assert(THREE.ShaderLib.basic.fragmentShader.includes('#include <map_fragment>'), 'three 的材質原文對得上');
  }
  console.log('網子晃動檢查全過');
})().catch((e) => { console.error(e.message || e); process.exit(1); });
