// 12-22 使用者「先做a,b 只給手機」A：手機輪到舉球（或按住舉）就自動跑到球下
//   落點 7 m 內才起跑（使用者說 5 m；實測 2 對 2 隊友一傳離舉球的人 4.6～5.8 m，5 m 會一半不跑 → 7 m）、一般跑速 2.6 m/s、0.15 秒加到跑速、最後慢慢停、不衝過頭；往別處推＝聽玩家的，放開再接手（12-30）；接球輔助設「關」也不跑
//   電腦照舊：2.5 m 內才輕輕帶、每秒最多 1.3 m
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const lines = src.slice(i).split('\n'); for (let n = 1; n < lines.length; n++) { const body = lines.slice(0, n).join('\n'); try { new vm.Script(body); return body; } catch {} } throw name; };
const line = (s) => { const i = src.indexOf(s); assert(i >= 0, s); return src.slice(i, src.indexOf('\n', i)); };
function world(phone, dx, { assist = true, up = phone ? 6 : 0 } = {}) {
  const ctx = { Math, VB: { ts: 0.8, assist, dt: 1 / 60 }, VM: { on: false }, LOBBY_MODE: false, window: {}, performance: { now: () => ctx.now }, now: 1000, STA: { v: 1 }, staSprint: (w) => w,
    walk: { on: true, x: 2, z: 0, yaw: Math.PI / 2 }, camera: { position: { y: 1.62 } }, balls: [], PHONE_VIEW: phone,
    vbCourt: () => ({ c: {}, lx: 2, lz: 0 }), toLocalOf: (c, x, z) => [x, z], vbTruePos: (b) => b.p, vbFwd: () => [-1, 0], vbSetPhone: () => phone,
    roomSpectator: () => false, vmSecond: () => false, vbIsSetter: () => false,
    THREE: { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } } };
  vm.createContext(ctx);
  vm.runInContext(line('const RCV_RUN') + '\n' + line('const SET_RUN_M') + '\n' + fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-z-run-help.js'), 'utf8'), ctx);
  for (const n of ['vbPredict', 'vbManualSetOn', 'vbManualSetHand', 'vbManualSetLanding', 'vbSetRun', 'vbManualSetMove']) vm.runInContext(fn(n), ctx);
  const H = ctx.vbManualSetHand(); ctx.balls.push({ p: { x: H.x + dx, y: H.y + 3, z: H.z }, v: { x: 0, y: up, z: 0 }, rest: 0, lk: 'bump' });
  const goal = H.x + dx;
  return { ctx, goal, step(vx = 0) { ctx.now += 1000 / 60; ctx.walk.vel = [vx, 0]; const v = ctx.vbManualSetMove(vx, 0); const tx = (v && v.only ? 0 : vx) + (v ? v[0] : 0); ctx.walk.x += tx * ctx.VB.dt; return v; } };
}
const sp = (v) => (v ? Math.hypot(v[0], v[1]) : 0);
// 手機 4 m：跑過去、0.15 秒左右加到 2.6、停在球下不衝過頭
{ const w = world(true, 4); const v1 = w.step(); assert(v1 && v1[0] > 0 && sp(v1) < 0.5, '起步慢慢加速'); let top = 0, max = -99;
  for (let i = 0; i < 300; i++) { top = Math.max(top, sp(w.step())); max = Math.max(max, w.ctx.walk.x); }
  assert(top > 2.4 && top <= 2.6 + 1e-9, '一般跑速：' + top); const H = w.ctx.vbManualSetHand();
  assert(Math.abs(H.x - w.goal) < 0.06, '停在球下：' + (H.x - w.goal)); assert(max - (w.ctx.walk.x) < 0.06, '不衝過頭'); }
// 手機 4 m、球很快就到：用衝的（最快 4.9）；衝也到不了就不硬帶
{ const w = world(true, 4, { up: 0 }); let top = 0; for (let i = 0; i < 120; i++) top = Math.max(top, sp(w.step())); assert(top > 4.5 && top <= 4.9 + 1e-9, '來不及就衝：' + top); }
{ const w = world(true, 6.5, { up: 0 }); for (let i = 0; i < 20; i++) assert.equal(w.step(), null, '衝也到不了：不帶'); }
// 手機 5.8 m（2 對 2 常見）照跑；8 m 太遠不起跑
{ const w = world(true, 5.8); assert(w.step(), '5.8 m 要跑'); }
{ const w = world(true, 8); for (let i = 0; i < 20; i++) assert.equal(w.step(), null, '7 m 外不跑'); }
// 手機往別處推：交給玩家；放開 0.12 秒後再接手（12-30，細的在 verify-run-help.cjs）
{ const w = world(true, 3); w.step(); w.step(); assert.equal(w.step(-1.5), null, '往別處推就交還'); for (let i = 0; i < 5; i++) assert.equal(w.step(), null, '剛放開先不動'); for (let i = 0; i < 6; i++) w.step(); assert(w.step(), '放開一下子就再接手'); }
{ const w = world(true, 3); w.step(); w.step(); assert(w.step(1.5), '往球推照樣帶'); }
// 手機輕碰搖桿（2 成）不算
{ const w = world(true, 3); w.step(); assert(w.step(0.4), '輕碰不交還'); }
// 手機接球輔助設「關」：不跑
{ const w = world(true, 3, { assist: false }); assert.equal(w.step(), null); }
// 電腦照舊：4 m 不帶、1 m 最多 1.3 m/s
{ const w = world(false, 4); assert.equal(w.step(), null, '電腦 2.5 m 外照舊不帶'); }
{ const w = world(false, 1); const v = w.step(); assert(v && sp(v) <= 1.3 + 1e-9, '電腦照舊輕輕帶'); }
console.log('PASS 手機舉球自動跑到球下：7 m 內、一般跑速、不衝過頭、往別處推就交還、放開再接手、輔助關就不跑；電腦不變');
