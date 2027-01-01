// 球死了畫面不自己去追球（11-volley-control.js vbCamAssist）。2027-01-02 使用者「玩家視角更舒服」
const fs = require('fs'), path = require('path'), vm = require('vm'), s = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const i = s.indexOf('function vbCamAssist(dt) {'), src = s.slice(i, s.indexOf('\n}\n', i) + 2); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok  ' : 'FAIL ') + m); };
function turn(VM) {
  const b = { rest: 0, v: { lengthSq: () => 9 }, m: { position: { x: 8, y: 1, z: 3 } } }; if (VM.on) VM.ball = VM.floor ? Object.assign(b, { floorHit: [1, 1] }) : b;
  const c = { VM, balls: [b], VB: {}, walk: { x: 0, z: 0, yaw: 0, pitch: 0 }, SETM: {}, skill: {}, VBSettings: { values: { cameraAssist: true } }, performance: { now: () => 5000 }, vmMySet: () => false, vbFramePitch: () => 0.3, Math };
  vm.createContext(c); vm.runInContext(src, c); for (let k = 0; k < 90; k++) c.vbCamAssist(1 / 60); return Math.abs(c.walk.yaw) + Math.abs(c.walk.pitch);
}
ok(turn({ on: true, phase: 'rally' }) > 0.5, '來回中照舊幫忙看球');
ok(turn({ on: true, phase: 'dead' }) === 0, '死球：不自己轉'); ok(turn({ on: true, phase: 'serve' }) === 0, '等發球：不自己轉'); ok(turn({ on: true, phase: 'rally', floor: true }) === 0, '球剛落地、消息還沒到：也不轉');
ok(turn({ on: false }) > 0.5, '自己練球照舊'); console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
