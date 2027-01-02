// 死球換下一球：自己用走的到位置（src/gym/game/11-y-z-home-walk.js）。2027-01-02 使用者「玩家視角更舒服」
//   看：終點跟以前一模一樣、沒有哪一格突然跳、吹哨前一定到、自己走自己轉都算數、換邊和教學照舊直接到、主迴圈有接上
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game/' + f), 'utf8'), src = G('11-y-z-home-walk.js');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok  ' : 'FAIL ') + m); };
function make(o = {}) {
  const cam = { position: { x: 0, z: 0 }, rotation: { set(p, y) { this.p = p; this.y = y; } } };
  const c = { walk: { on: true, x: -3, z: 2, yaw: 2, pitch: -0.3 }, VM: { on: true, c: {}, phase: 'serve' }, RP: { on: false }, CLS: { on: false }, TEACH: null, window: {}, document: { hidden: false }, entryCovered: () => false, hlCovered: () => false,
    toLocalOf: (_, x, z) => [x, z], okAng: (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp: (v, a, b) => Math.min(b, Math.max(a, v)), camera: cam, pfCam: () => !!o.pf, pfKeep: () => !!o.keep, PF: { live: !!o.pf, off: o.pf ? 0.8 : 0, tilt: 0, gy: 0, px: 0, pz: 0 }, PCR: { x: 0, z: 0 },
    push: null, vbBodyPush() { if (c.push) c.push(c.walk); }, zone: null, vbServeZone() { if (c.zone) c.zone(c.walk); }, later: false, Math, console, clk: 1000, tossed: false, performance: { now: () => c.clk }, emoTossed: () => c.tossed, vmMe: () => 'me', BONK: { on: new Map() }, EMO: { hi5: new Map() }, emoServeGo: () => { c.walk.emote = null; return true; }, vm2Home() {} };
  Object.assign(c.VM, { host: o.host !== false, whT: 3500 });
  const put = (x, z, yaw, pitch) => () => { if (c.later) return; Object.assign(c.walk, { x, z, yaw, pitch }); };
  c.vm2HomeGo = put(-6.2, 2.1, -Math.PI / 2, 0.05); c.vmPrepServe = put(-11.5, 1, -1.48, -0.21); c.vm6GoSpot = put(6, 1, 1.5, 0.05);
  vm.createContext(c); vm.runInContext(src + '\n;globalThis.HG = HG;', c); return c;
}
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, DT = 1 / 60;
function run(c, each) { const t0 = c.clk; let t = 0, step = 0, turn = 0, v = 0, acc = 0; while (c.HG.on && t < 4) { const a = { ...c.walk }; c.clk = t0 + t * 1000; each && each(c, t); if (!c.HG.on) break; const b = { ...c.walk }; vm.runInContext(`hgStep(${DT}, 0, 0)`, c); const d = Math.hypot(c.walk.x - b.x, c.walk.z - b.z); step = Math.max(step, d); acc = Math.max(acc, Math.abs(d / DT - v)); v = d / DT; turn = Math.max(turn, Math.abs(c.walk.yaw - b.yaw)); t += DT; } return { t, step, turn, acc }; }
{ const c = make(); c.vm2HomeGo(); ok(near(c.walk.x, -3) && near(c.walk.yaw, 2), '排好位置那一刻人還在原地'); const r = run(c);
  ok(near(c.walk.x, -6.2) && near(c.walk.z, 2.1) && near(c.okAng(c.walk.yaw + Math.PI / 2), 0) && near(c.walk.pitch, 0.05), '最後站的位置、左右、上下跟以前一樣'); ok(r.step < 0.12 && r.turn < 0.07, `沒有哪一格突然跳（一格最多 ${(r.step * 100).toFixed(1)} 公分、${(r.turn * 57.3).toFixed(1)} 度）`); ok(r.acc < 1.2, '起步和停下有慢慢來'); }
{ const c = make(); c.walk.x = -1; c.walk.z = -4; c.vmPrepServe(); const r = run(c); ok(near(c.walk.x, -11.5) && near(c.walk.pitch, -0.21) && r.t <= 2.05, `發球走最遠也在吹哨前站好（${r.t.toFixed(2)} 秒，吹哨 2.5 秒）`); }
{ const c = make(); c.vm2HomeGo(); run(c, (q, t) => { if (t < 0.5) { q.walk.z += 2.6 * DT; q.walk.yaw += 0.5 * DT; } }); ok(near(c.walk.z, 2.1 + 2.6 * 0.5, 0.06) && near(c.okAng(c.walk.yaw + Math.PI / 2), 0.25, 0.02), '路上自己走、自己轉都算數'); }
{ const c = make(); c.vm2HomeGo(); c.push = (w) => { const d = Math.hypot(w.x + 4.5, w.z - 2.3); if (d < 0.6) { w.x = -4.5 + (w.x + 4.5) / d * 0.6; w.z = 2.3 + (w.z - 2.3) / d * 0.6; w.knock = {}; } }; run(c); ok(near(c.walk.x, -6.2, 0.02) && near(c.walk.z, 2.1, 0.02) && !c.walk.knock, '路上有人擋著：繞過去，最後還是站到原本的位置'); }
{ const c = make(); let max = 0; c.vmPrepServe(); c.zone = (w) => { if (w.x > -9.1) { max = 1; w.x = -9.1; } }; run(c); ok(!max && near(c.walk.x, -11.5), '拿著球走過場內：不會被發球區一下拉到底線'); }
{ const c = make(); c.vm2HomeGo(); run(c, (q, t) => { if (near(t, 20 * DT, 1e-9)) q.vm2HomeGo(); }); ok(near(c.walk.x, -6.2), '走到一半又叫一次：終點不變'); }
{ const c = make(); c.later = true; c.vm2HomeGo(); ok(!c.HG.on && near(c.walk.x, -3), '還在做動作：先不動'); }
{ const c = make(); c.camera.position.x = -3; c.vm6GoSpot(); ok(!c.HG.on && near(c.walk.x, 6) && near(c.camera.position.x, 6) && near(c.camera.rotation.y, 1.5), '換邊照舊直接到，鏡頭同一格一起到'); }
for (const [k, f] of [['教學', (c) => { c.TEACH = {}; }], ['重播', (c) => { c.RP.on = true; }], ['載入畫面', (c) => { c.entryCovered = () => true; }]]) { const c = make(); f(c); c.vm2HomeGo(); ok(!c.HG.on && near(c.walk.x, -6.2), k + '：照舊直接到'); }
{ const c = make(); c.vm2HomeGo(); vm.runInContext(`hgStep(${DT}, 0, 0)`, c); c.VM.phase = 'rally'; const x = c.walk.x; vm.runInContext(`hgStep(${DT}, 0, 0)`, c); ok(!c.HG.on && near(c.walk.x, x), '已經開打：不再帶著走'); }
{ const c = make({ pf: true }); c.vm2HomeGo(); run(c); ok(near(c.PF.off, 0) && near(c.walk.yaw, 2), '手機新視角：畫面慢慢擺正，身體方向它自己轉'); }
{ const c = make({ pf: true, keep: true }); c.vmPrepServe(); run(c); ok(near(c.PF.off, 0) && near(c.okAng(c.walk.yaw + 1.48), 0), '手機新視角拿著球：身體也轉到發球方向'); }
// 2027-01-02 審查：走到一半按炫技、擊掌，以前會停在半路不再過去（輪到自己發球只到底線後 0.1 公尺）
const home = (c) => near(c.walk.x, -6.2) && near(c.walk.z, 2.1) && near(c.okAng(c.walk.yaw + Math.PI / 2), 0) && near(c.walk.pitch, 0.05);
for (const [k, on, off] of [['炫技', (c) => { c.walk.emote = { keyframes: 1 }; }, (c) => { c.walk.emote = null; }], ['擊掌', (c) => c.EMO.hi5.set('me', { stage: 'gather', members: new Set(['me']) }), (c) => { c.EMO.hi5.get('me').stage = 'off'; }], ['巴頭', (c) => c.BONK.on.set('me', {}), (c) => c.BONK.on.clear()]]) {
  const c = make(); c.VM.whT = 10500; c.vm2HomeGo(); let p = null, held = true; const r = run(c, (q, t) => { if (near(t, 20 * DT, 1e-9)) { on(q); p = { ...q.walk }; } if (t > 20 * DT && t < 80 * DT) { if (k === '擊掌') { q.walk.x += 0.01; q.walk.yaw += 0.01; } else if (q.walk.x !== p.x || q.walk.z !== p.z) held = false; } if (near(t, 80 * DT, 1e-9)) off(q); });
  ok(held && home(c) && r.step < 0.13, `走到一半${k}：先停，做完接著走到原本的位置（一格最多 ${(r.step * 100).toFixed(1)} 公分）`); }
{ const c = make(); c.vm2HomeGo(); run(c, (q, t) => { if (near(t, 10 * DT, 1e-9)) q.walk.emote = { keyframes: 1 }; if (near(t, 90 * DT, 1e-9)) q.walk.emote = null; }); ok(home(c) && c.clk < 3500, `做完離吹哨只剩 1 秒：走快一點，吹哨前站好（${(c.clk / 1000 - 1).toFixed(2)} 秒）`); }
for (const host of [true, false]) { const c = make({ host }); if (!host) c.VM.whT = -9000; c.vm2Home(); c.vm2HomeGo(); const r = run(c, (q, t) => { if (near(t, 10 * DT, 1e-9)) q.walk.emote = { keyframes: 1 }; if (near(t, 170 * DT, 1e-9)) q.walk.emote = null; }); ok(home(c) && r.t < 171.5 * DT, (host ? '' : '連線加入的人（吹哨時間還是上一球的）：') + '吹哨後才做完：那一格直接到位'); }
{ const c = make(); c.VM.whT = 10500; c.vm2HomeGo(); run(c, (q, t) => { if (near(t, 10 * DT, 1e-9)) q.walk.emote = { keyframes: 1 }; if (near(t, 60 * DT, 1e-9)) { q.walk.emote = null; q.tossed = true; } }); ok(home(c), '球拋了才被打斷：直接到位，不會走到一半就開打'); }
{ const c = make({ host: false }); c.VM.whT = -9000; c.vm2HomeGo(); ok(c.HG.on, '連線加入的人：平常照舊用走的'); }
{ const c = make(); c.walk.x = -4; c.vmPrepServe(); c.zone = (w) => { if (w.x > -9.1) w.x = -9.1; }; run(c, (q, t) => { if (near(t, 10 * DT, 1e-9)) q.walk.emote = { keyframes: 1 }; if (near(t, 200 * DT, 1e-9)) q.emoServeGo(); }); ok(near(c.walk.x, -11.5) && near(c.walk.z, 1) && near(c.walk.pitch, -0.21), '輪到自己發球、炫技到一半按發球：站在原本發球的位置（離網 11.5 公尺），有助跑空間'); }
ok(/HG\.on\) hgStep\(dt, vx, vz\)/.test(G('05-walk.js')), '每格有接上'); ok(/HG\.on \? HG\.v/.test(G('11-volley-control.js')), '腳照真的速度踏');
console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
