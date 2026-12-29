// 12-25 玩家建議「扣球練習 npc 拋球給舉球員時我會跟著球的方向移動影響我的練習」、使用者「人和視角都修」
//   教練傳給舉球員的球：人不會被帶走、鏡頭不跟；舉球員舉出來以後鏡頭才跟。舉球練習、自己玩、比賽照舊
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const lines = src.slice(i).split('\n'); for (let n = 1; n < lines.length; n++) { const body = lines.slice(0, n).join('\n'); try { new vm.Script(body); return body; } catch {} } throw name; };
const line = (s) => { const i = src.indexOf(s); assert(i >= 0, s); return src.slice(i, src.indexOf('\n', i)); };
const code = [line('const RCV_RUN'), line('const SET_RUN_M'), line('const DRILL_FEED'), ...['vbPredict', 'vbManualSetOn', 'vbManualSetHand', 'vbSetFeed', 'vbCoachPass', 'vbManualSetLanding', 'vbSetRun', 'vbManualSetMove', 'vmMySet', 'vbCamAssist'].map(fn), fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-z-run-help.js'), 'utf8')].join('\n');
const V = (x, y, z) => ({ x, y, z, lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } });

// 一球飛完，回傳人被帶走幾公尺、鏡頭轉幾度（球照遊戲用 0.7 倍速）
function fly({ coach, from = [6, 1.9, 0], to = [1, 2.1, -2.3], sec = 1.5, lk = 'bump', me = [3.5, 0], phone = true, held = false, match = null, own = true }) {
  const p = V(...from), v = V((to[0] - from[0]) / sec, (to[1] - from[1]) / sec + 4.9 * sec, (to[2] - from[2]) / sec), b = { p, v, rest: 0, lk, m: { position: p } };
  const c = { Math, VB: { ts: 0.7, assist: true, dt: 1 / 60, setSpot: null, target: null }, VM: match ? { on: true, phase: 'rally', ball: b } : { on: false }, LOBBY_MODE: false, window: {}, performance: { now: () => c.t * 1000 + 1000 }, t: 0,
    walk: { on: true, x: me[0], z: me[1], yaw: Math.PI / 2, pitch: 0, setAim: held ? {} : null }, camera: { position: { y: 1.62 } }, balls: [b], PHONE_VIEW: phone, STA: { v: 1 }, staSprint: (w) => w, SETM: {}, skill: {}, VBSettings: { values: { cameraAssist: true } },
    vbCourt: () => ({ c: {}, lx: c.walk.x, lz: c.walk.z }), toLocalOf: (_, x, z) => [x, z], vbTruePos: (q) => q.p, vbFwd: () => [-Math.sin(c.walk.yaw), -Math.cos(c.walk.yaw)], vbSetPhone: () => phone, vbFramePitch: () => 0,
    roomSpectator: () => false, vmMe: () => 1, vmTeamOf: () => 0, vmSecond: () => !!match, vbIsSetter: () => match === 'setter', THREE: { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } } };
  c.TUT_COACH = coach ? { id: 'drill', index: 0, drill: null, ...coach, ball: own ? b : null } : { id: null, drill: null, ball: null };
  vm.createContext(c); vm.runInContext(code, c);
  let go = 0, turn = 0; const dt = 1 / 60;
  while (c.t * 0.7 < sec) {
    const a = c.vbManualSetMove(0, 0); if (a) { c.walk.x += a[0] * dt; c.walk.z += a[1] * dt; go += Math.hypot(...a) * dt; }
    c.vbCamAssist(dt); turn = Math.max(turn, Math.abs(c.walk.yaw - Math.PI / 2) * 57.3);
    const h = dt * 0.7; p.x += v.x * h; p.y += v.y * h - 4.9 * h * h; p.z += v.z * h; v.y -= 9.8 * h; c.t += dt;
  }
  return { go, turn };
}
const drill = (mode) => ({ drill: { mode } }), still = (o, m) => { const r = fly(o); assert.equal(r.go, 0, `${m}：人被帶走 ${r.go.toFixed(2)} m`); return r; };

// 攻擊練習（手機、電腦離舉球員很近、按著「舉」）：人不動、鏡頭不轉
for (const [o, m] of [[{}, '手機攻擊練習'], [{ me: [5, 1] }, '手機攻擊練習站後面'], [{ phone: false, me: [2.5, -1] }, '電腦離舉球員近'], [{ held: true }, '按著舉'], [{ from: [1, 1.9, -2.3], to: [1, 1.9, -2.3], sec: 0.7 }, '攻擊挑戰舉球員自拋']]) {
  const r = still({ coach: drill('atk'), ...o }, m); assert.equal(r.turn, 0, `${m}：鏡頭轉了 ${r.turn.toFixed(0)} 度`);
}
// 舉球員舉出來那一球：鏡頭照舊跟，人照舊不帶
{ const r = still({ coach: drill('atk'), from: [1, 2.1, -2.3], to: [1.2, 3, 3], sec: 1.2, lk: 'set' }, '舉給你'); assert(r.turn > 5, '舉給你的球鏡頭要跟：' + r.turn); }
// 其他練習項目
for (const mode of ['block', 'defense', 'srecv', 'serve']) still({ coach: drill(mode) }, mode);
// 新手教學：走到落點圈、攻擊、攔網課不帶；接球課按住「舉」上手接、舉球課照舊帶
still({ coach: { id: 'recv', index: 0 } }, '教學走到落點圈'); still({ coach: { id: 'recv', index: 0 }, held: true }, '教學走到落點圈按著舉'); still({ coach: { id: 'recv', index: 1 } }, '教學接球沒按舉'); still({ coach: { id: 'atk', index: 1 } }, '教學攻擊');
assert(fly({ coach: { id: 'recv', index: 1 }, held: true }).go > 1, '教學上手接：按住舉照舊帶'); assert(fly({ coach: { id: 'set', index: 0 } }).go > 1, '教學舉球課照舊帶');
// 照舊：舉球練習兩種、自己玩、比賽（舉球員會跑、不是舉球員不跑、按住舉會跑）
for (const mode of ['set', 'fset']) { const r = fly({ coach: drill(mode) }); assert(r.go > 2 && r.turn > 5, `${mode} 舉球練習照舊`); }
assert(fly({}).go > 2, '自己玩照舊'); assert(fly({ match: 'setter' }).go > 2, '比賽輪到你舉照舊'); still({ match: 'hitter' }, '比賽不是你舉'); assert(fly({ match: 'hitter', held: true }).go > 2, '比賽按住舉照舊');
assert(fs.readFileSync(path.join(__dirname, '../gym.html'), 'utf8').includes('function vbSetFeed('), 'gym.html 已重新打包');
console.log('PASS 練習：教練傳給舉球員的球不帶人、鏡頭不跟；舉球練習、自己玩、比賽照舊');
