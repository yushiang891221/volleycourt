'use strict';
// 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：同一顆鍵在練習、跟電腦打、連線場做一樣的事
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), G = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const src = G('11-volley-control.js'), T = G('17-touch.js'), fn = (n) => { const i = src.indexOf('function ' + n + '('); assert(i >= 0, n); const L = src.slice(i).split('\n'); for (let k = 1; k < L.length; k++) { const b = L.slice(0, k).join('\n'); try { new Function(b); return b; } catch { /* 還沒完 */ } } }, line = (n) => { const i = src.indexOf(n); assert(i >= 0, n); return src.slice(i, src.indexOf('\n', i)); };
// ---- 1 練習按住接球會自己跑過去；要舉的不帶
const make = new Function('S', `const performance = { now: () => S.t }, TUT_COACH = S.coach, VB = S.VB, walk = S.walk, balls = S.balls, RECV_PLAT = { fwd: 0.8 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, VM = { on: false };
  const vbCourt = () => ({ c: 0, lx: 1, lz: 0 }), toLocalOf = (c, x, z) => [x, z], vbFwd = () => [1, 0], vbRecvHy = () => 0.8;
  ${line('const RCV_RUN')}\n${line('const DRILL_RECV')}\n${line('const DRILL_FEED')}\n${['vbTruePos', 'vbPredict', 'vbNetStop', 'vbRcvHold', 'vbDrillFeed', 'vbRcvRun', 'vbAssist'].map(fn).join('\n')} return vbAssist;`);
function run({ mode, npc, ball = {}, hold = true, M = 5, x = 5, air = null }) {
  const b = { rest: 0, m: { position: { x: 8, y: 3, z: 0 } }, v: { x: 0, y: 0, z: 0, length: () => 0 }, ...ball }, S = { t: 1e4, coach: mode ? { id: 'drill', index: 0, drill: { mode }, ball: b } : {}, VB: { ts: 1, assist: M > 0, assistM: M, rcv: null, npc }, walk: { x, z: 0, air, recv: hold ? { hold: true } : null }, balls: [b] };
  const f = make(S); let v = null; for (let i = 0; i < 6; i++) { v = f(0, 1 / 60); S.t += 16; } return { go: !!v && Math.hypot(...v) > 0.3, lit: !!S.VB.target, ring: !!(S.VB.target || S.VB.land), S, f, b };
}
for (const [n, o] of [['接發球', { mode: 'srecv' }], ['接扣球', { mode: 'defense', ball: { lk: 'spike' } }], ['陪練打過來', { npc: {}, ball: { lk: 'spike', lkNpc: 1 } }], ['自己墊起來', { ball: { lk: 'bump', mine: true, mineT: 1 } }]]) {
  const r = run(o); assert(r.go && r.lit, n + '：按住接球要自己跑過去、接球鍵要亮'); assert(!run({ ...o, hold: false }).go, n + '：沒按住不帶'); assert(!run({ ...o, M: 0 }).go, n + '：電腦沒開接球輔助就不帶'); const far = run({ ...o, x: 1 }); assert(!far.go && !far.lit && far.ring, n + '：超過 5 公尺只畫圈'); assert(!run({ ...o, air: {} }).go, n + '：人在空中不帶');
}
for (const [n, o] of [['舉球練習', { mode: 'set', ball: { lk: 'bump' } }], ['跑動舉球', { mode: 'fset', ball: { lk: 'bump' } }], ['自己拋起來要舉', { ball: { selfToss: true } }]]) { const r = run(o); assert(!r.go && !r.lit && r.ring, n + '：照舊只畫圈、不帶人'); }
{ const r = run({ ball: { lk: 'bump', mine: true, mineT: 1 } }); r.S.VB.rcv.own = true; r.b.mineT = 2; r.f(0, 1 / 60); assert(!r.S.VB.rcv.own, '連續墊同一顆：每碰一次重算'); }
// ---- 2 輪到我舉：自己這台算的、連線場都要知道
{
  const my = (VM) => new Function('VM', `const vmMe = () => 'me', vmTeamOf = () => VM.my; ${fn('vmMySet')} return vmMySet();`)(VM);
  assert(my({ my: 0, host: true, poss: [{ setter: 'me', stage: 1 }] })); assert(!my({ my: 0, host: true, poss: [{ setter: 'me', stage: 2 }] })); assert(my({ my: 1, phase: 'rally', remoteSetters: ['x', 'me'], tc: [1, 1] }), '連線場輪到我舉');
  for (const o of [{ tc: [1, 2] }, { tc: [0, 1] }, { tc: null }, { remoteSetters: null }, { phase: 'serve' }, { my: -1 }]) assert(!my({ my: 1, phase: 'rally', remoteSetters: ['x', 'me'], tc: [1, 1], ...o })); assert(/vmMySet\(\)/.test(fn('vbCamAssist')));
}
// ---- 3 對面真人起跳扣球也提示「攔網！」
{
  const cue = (p, o = {}) => { const el = { dataset: {} }, S = { VM: { on: true, host: false, phase: 'rally', tc: [1, 2], ai: new Map(), ...o }, NET: { peers: new Map([[p.id, p]]) }, el }; const f = fn('vbCue'), a = f.indexOf('  // 攔網：你在網前'), b = f.indexOf('  const kc = vbKeyCue', a); assert(a > 0 && b > a);
    return new Function('S', `let cue = null; const { VM, NET } = S, touch = true, walk = { air: null }, vbCourt = () => ({ lx: 1, lz: 0 }), vmMe = () => 'me', vmTeamOf = (i) => ({ me: 0, foe: 1, pal: 0 })[i] ?? -1, vmL = (x, z) => [x, z]; ${f.slice(a, b)} return cue && cue[1];`)(S); };
  const foe = { id: 'foe', x: -1, z: 0.5, y: 0.5, pose: 3 }; assert.equal(cue(foe), '攔網！'); assert.equal(cue(foe, { host: true, touch: { team: 1, n: 2 } }), '攔網！');
  for (const [n, q, o] of [['站在地上', { y: 0 }], ['在攔網', { pose: 9 }], ['隊友', { id: 'pal' }], ['在另一邊', { z: 3.5 }], ['跳發', {}, { tc: null }], ['球在我們這邊', {}, { tc: [0, 2] }], ['發球前', {}, { phase: 'serve' }]]) assert.equal(cue({ ...foe, ...q }, o), null, n + '不提示');
}
// ---- 4 比賽發球前拿著球按 Q／E：說一聲、球不能掉；比賽中、練習照舊
{
  const go = (VM, w) => { const L = [], f = new Function('VM', 'walk', 'L', `const toast = (t) => L.push(t), roomSpectator = () => false; ${fn('vbManualSetPrepare').split('\n').slice(0, 3).join('\n')} L.push('做'); }; vbManualSetPrepare(); return L;`); return f(VM, { on: true, ...w }, L); };
  assert.deepEqual(go({ on: true, phase: 'serve' }, { hold: {} }), ['拿著球：到發球區按左鍵發球']); assert.deepEqual(go({ on: true, phase: 'serve' }, { hold: {}, jserve: {} }), []); assert.deepEqual(go({ on: true, phase: 'serve' }, {}), []); assert.deepEqual(go({ on: true, phase: 'rally' }, {}), ['做']); assert.deepEqual(go({ on: false }, { hold: {} }), ['做']);
}
// ---- 6 1-2 使用者「球舉的比較矮的時候 沒辦法把球用右鍵打過去」：矮球手機按「扣」＝電腦站著打（點一下＝右鍵吊、按住再放＝左鍵打），每種模式都一樣；其他的球照舊起跳
{
  const cut = (a, b) => { const i = T.indexOf(a), j = T.indexOf(b, i); assert(i >= 0 && j > i, a); return T.slice(i, j); }, code = cut('  const touchLowBall = ', '\n  };') + '\n  };\nconst ACT = {' + cut('    spike: {\n', '    dive: {') + '};return ACT.spike;';
  const press = (ball, { hold = 60, pre, pf, VM = { on: false }, n = 2, team = 0, mates = [], setter = false, x = 2.5, walk = {}, drag = 0 } = {}) => {   // ball＝[離手多遠（網的方向）, 高, 往上速度, 往手飛的速度]；回傳做了什麼
    const did = [], w = { x, z: 0, yaw: 0, pitch: 0, vel: [0, 0], joy: { x: 0, y: 0 }, ...walk }, H = { x: x - 0.35, y: 2.37, z: 0 }, b = { rest: 0, m: { position: { x: H.x, y: ball[1], z: ball[0] } }, v: { x: 0, y: ball[2], z: ball[3] || 0, lengthSq: () => ball[2] ** 2 + (ball[3] || 0) ** 2 + 1 }, ...ball[4] };
    const A = new Function('S', `const { walk, VM, balls, vbHand, pfAimYaw, vmPosNow, did, vbIsSetter, vmTouchNow } = S, VB = { ts: 0.7, assist: 0 }, VB_REACH = { atk: 0.62 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, TOUCH = {}, GYRO = {}, TAP_GAP = 100, VBSettings = { values: {} }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), performance = { now: () => 1e4 }, setTimeout = () => 0;
      const gyroWant = () => false, spkGyro = gyroWant, gyroLive = gyroWant, pfCam = () => true, touchAimOf = () => ({}), vbAtServeLine = () => true, vbTossStart = () => {}, vbTossRelease = () => {}, vbChgHud = () => {}, spkPull = (a, c) => [a, c], srtPull = gyroWant, srvDrag = () => {}, vbCourt = () => ({ lx: walk.x }), vbOwnSide = () => S.own, vmMe = () => 'me', vmTeamOf = () => 0, vmL = (a, c) => [a, c], vmSecond = () => VM.on && vmTouchNow().n === 1;
      const vbPrimaryDown = () => { walk.chargeArm = 'jump'; walk.chargeArmGround = !walk.air; }, vbJump = (k) => did.push('跳'), vbAttack = (tip) => { walk.swing = { tip, done: false }; did.push(tip ? '吊' : '打'); }, vbChargeRelease = () => did.push('扣'); ${code}`)({ walk: w, VM: { phase: 'rally', team: [['me', ...mates.map((q, i) => 'p' + i)]], ...VM }, balls: [b], vbHand: () => (pf ? { x: x - Math.sin(w.yaw) * 0.37, y: 2.37, z: -Math.cos(w.yaw) * 0.37 } : H), pfAimYaw: pf ? () => pf : undefined, did, own: true, vbIsSetter: () => setter, vmTouchNow: () => ({ team, n }), vmPosNow: (id) => (id === 'me' ? { x: w.x, z: 0 } : mates[+id.slice(1)]) });
    const p = { pre }; A.down(p); A.up(p, drag, 0, hold); return did.join('') + (w.swing && w.swing.low ? '・鎖方向' : '');
  };
  const LOW = [0.9, 2.2, 1.5, -1.6], HIGH = [0.9, 3.2, 3, -1.2], ON = { on: true };
  for (const [nm, o] of [['練習', {}], ['跟電腦打', { VM: { ...ON, host: true } }], ['連線', { VM: { ...ON, host: false } }], ['連線，隊友在旁邊', { VM: ON, mates: [{ x: 2, z: 0.5 }] }]]) {
    assert.equal(press(LOW, o), '吊・鎖方向', nm + '：矮球點一下＝站著吊'); assert.equal(press(LOW, { ...o, hold: 400 }), '打・鎖方向', nm + '：矮球按住再放＝站著打'); assert.equal(press(LOW, { ...o, hold: 400, drag: 60 }), '打・鎖方向'); assert.equal(press(HIGH, o), '跳打', nm + '：正常的球照舊起跳');
  }
  // 分不清楚的一律照舊起跳：快攻手先跳（舉球員比我近）、教練還沒拋、飄球、手邊碰不到、2.95 公尺的平快舉、已經在跳
  for (const [nm, ball, o] of [['隊友要舉的', LOW, { VM: ON, n: 1, mates: [{ x: 2, z: 0.6 }] }], ['舉球員第二下', LOW, { VM: ON, n: 1, setter: true }], ['還沒拋', [...LOW, { next: () => null }], {}], ['飄球', [...LOW, { float: {} }], {}], ['太遠', [3, 2.2, 1.5, 1], {}], ['平快舉', [0.9, 2.95, 0, -1.2], {}], ['正在舉球', LOW, { walk: { setAim: {} } }], ['舉球等球到手', LOW, { walk: { setQ: {} } }], ['剛起跳', LOW, { walk: { jumpPrep: {} } }], ['在地上滾', [...LOW, { rest: 1 }], {}]]) assert(press(ball, o).startsWith('跳'), nm + '：照舊起跳');
  for (const lk of ['spike', 'tip', 'hit', 'bump']) for (const hold of [60, 400]) { const on = (o) => press([...LOW, { lk }], { VM: ON, hold, ...o }), w = (s) => s.startsWith('跳');   // 27-01-02 對面打過來、我們還沒碰的矮球：站著打會碰網，照舊起跳；對面墊過來的、我們碰過的照樣站著打
    assert.equal(w(on({ team: 1, n: 3 })), lk !== 'bump', `對面 ${lk} 過來`); assert(!w(on({ team: 0, n: 2 }))); }
  assert.equal(press(LOW, { VM: ON, n: 1, mates: [{ x: 7, z: 3 }] }), '吊・鎖方向', '隊友都離很遠的爛球：站著處理'); assert.equal(press([0.4, 2.45, -1.5, -0.5], {}), '吊・鎖方向', '已經掉到網子以下'); 
  assert.equal(press(LOW, { pre: 200 }), '打・鎖方向', '早按：落地前已經按住 0.2 秒＝按住再放，不是點一下'); assert.equal(press(LOW, { pre: 40 }), '吊・鎖方向');
  const turn = (yaw, to, z) => press([z, 2.2, 1.5, 0], { pf: to, walk: { yaw } });   // 身體會轉回畫面前方：用轉完以後的手算
  assert.equal(turn(0, Math.PI / 2, -0.95), '跳打', '轉完就碰不到：照舊起跳'); assert.equal(turn(Math.PI, Math.PI / 2, 0.3), '吊・鎖方向', '轉完才碰得到：站著打'); assert.equal(turn(0, 0.0001, -0.6), '吊・鎖方向');
  assert(/r\.pre = now - q\.t;/.test(T) && /r\.pre = q\.dur \* 1000 - r\.held;/.test(T), '早按要記真正按多久'); assert(/const dump = tip && !\(walk\.swing && walk\.swing\.low\)/.test(src), '練習站著吊矮球：一般吊球，不是舉球員的'); 
  const P = G('11-y-phone-feel.js'); assert(/if \(\(walk\.air && !walk\.air\.block\) \|\| pfLow\(\) \|\|/.test(P) && /walk\.chargeArm \|\| pfLow\(\)\) && !walk\.air/.test(P), '放開到碰到球：身體不轉走、點很快也轉完');
}
// ---- 5 手機「舉」：每種比賽都不跳喊球輪盤
assert(!/touchCallTime|setWheelOpen\(\);/.test(T), '喊球輪盤已經拿掉，別再加回來'); assert(/set: \{\n      down\(p\) \{[\s\S]{0,1700}vbManualSetPrepare\(false\);/.test(T));
console.log('操作一致檢查通過：練習接球會跑、舉球鏡頭、真人扣球提示、拿著球按 Q／E 有回應、沒有喊球輪盤、矮球手機也能站著打');
