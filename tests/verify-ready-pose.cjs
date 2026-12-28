// 樣板一球第一段：等球的預備姿勢、落地沉一下（07-z-ready.js、js/avatar-ready.js）
const fs = require('fs'), path = require('path'), assert = require('assert');
const rf = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = rf('src/gym/game/07-z-ready.js'), life = rf('src/gym/game/07-z-life.js'), real = rf('js/avatar-real.js');
function make(sample) {
  const W = { now: 0, LIFE: { bs: 1 }, RP: { on: false }, VM: { on: true, phase: 'rally', ball: null, team: [['p'], []] }, who: null, TP: { av: null }, FPBODY: { act: false }, AVP: { idle: { n: 'idle' }, ready: { n: 'ready' } }, balls: [] };
  Object.assign(W, { lite: 0, camera: { position: { x: 0, z: 0 } } });
  new Function('W', 'VBSettings', 'performance', `const { LIFE, RP, VM, TP, FPBODY, AVP, balls, camera } = W, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lifeEase = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, vmL = (x, z) => [x, z], emoTossed = () => W.toss, emoAvOf = () => W.who, avMix = (a, b, t) => ({ mix: t });\n${src.replace(/typeof gameLite === 'number' && gameLite/, 'W.lite')}`)(W, sample == null ? undefined : { sample }, { now: () => W.now });
  return W;
}
const av = (o) => ({ real: {}, g: { position: { x: 2, z: 0 } }, ...o });
const run = (W, a, sec, P = W.AVP.idle, sp = 0, air = false) => { let q; if (!a.out) W.who = a; W.LIFE.rT = undefined; for (let i = 0; i < sec * 60; i++) { W.now += 1000 / 60; q = W.LIFE.ready(a, P, sp, air); } return q; };
// 開關關著（正式站、伺服器）：什麼都沒有
assert.equal(make(false).LIFE.ready, undefined); assert.equal(make(null).LIFE.ready, undefined);
assert.match(life, /if \(LIFE\.ready\) P = LIFE\.ready\(/); assert.match(real, /if \(globalThis\.VBSettings\?\.sample\) import\('\.\/avatar-ready\.js'\)/, '開關開著才下載'); assert.match(real, /if \(readyStep\) readyStep\(av, R, dt\);/);
const W = make(true), ball = { m: { position: { x: 3, y: 4, z: 0 }, visible: true } }; W.balls.push(ball); W.VM.ball = ball;
// 來回中：站著的人 1 秒內壓低、看球；跑起來放開
let a = av(), P = run(W, a, 1); assert(P.rest && P.mix > 0.7 && P.mix < 0.95, '等球要壓低 ' + P.mix); assert.equal(a._rd.look, ball.m.position); assert.equal(a._rd.w, 1);
P = run(W, a, 0.6, W.AVP.idle, 4); assert((P.mix || 0) < 0.05 && a._rd.w < 0.05, '跑起來要放開');
// 場邊看球的人：照舊站著
assert.equal(run(W, av({ out: 1 }), 1), W.AVP.idle);
// 正在做別的動作（扣、舉、接）：姿勢原樣
const other = { n: 'spike' }; assert.equal(run(W, a, 0.2, other), other); assert.equal(a._rd.w, 0);
// 死球：站回來；拿著球要發球的人照舊
a = av(); run(W, a, 1); W.VM.phase = 'dead'; P = run(W, a, 1); assert(!(P.mix > 0.05)); W.VM.phase = 'serve'; P = run(W, av({ _held: { visible: true } }), 1); assert.equal(P, W.AVP.idle); W.VM.phase = 'rally';
// 落地：跳一次算一次，跳越久越重；撲救不算
a = av(); run(W, a, 0.3, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 1); const k1 = a._rd.k; run(W, a, 0.7, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 2); assert(a._rd.k > k1); a.fall = {}; run(W, a, 0.5, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 2);
// 練習（沒開比賽）：球朝我飛來才壓低，飛走、在地上就站著
W.VM.on = false; ball.m.position.x = 10; ball.v = { x: -8, z: 0 }; P = run(W, av(), 1); assert(P.mix > 0.7, '練習：球飛過來要壓低'); ball.v.x = 8; assert.equal(run(W, av(), 1), W.AVP.idle); ball.v.x = -8; ball.m.position.y = 0.1; assert.equal(run(W, av(), 1), W.AVP.idle); ball.m.position.y = 4; ball.m.position.x = 3; W.VM.on = true;
// 第一人稱看自己：不動
a = av({ _fpv: true }); assert.equal(run(W, a, 1), W.AVP.idle); assert.equal(a._rd, null);
// 慢手機（已經自動降畫質）：離鏡頭 8 公尺外又離球遠的人只蹲低；近的、球附近的照做；邊界上不會來回切；落地照算
{ const far = () => av({ g: { position: { x: 14, z: 0 } } }); assert(src.includes("typeof gameLite === 'number' && gameLite >= 1"));
  a = far(); run(W, a, 1); assert.equal(a._rd.w, 1, '沒降畫質：遠的也照做'); W.lite = 1; P = run(W, a, 0.5); assert.equal(a._rd.w, 0); assert.equal(a._rd.look, null); assert(P.mix > 0.7, '遠的還是蹲低');
  a.g.position.x = 7.5; ball.m.position.x = 2; run(W, a, 0.1); assert.equal(a._rd.w, 0, '7～8 公尺之間不切'); a.g.position.x = 6.5; run(W, a, 0.1); assert.equal(a._rd.w, 1); a.g.position.x = 7.5; run(W, a, 0.1); assert.equal(a._rd.w, 1);
  a = far(); ball.m.position.x = 13; run(W, a, 1); assert.equal(a._rd.w, 1, '球附近的照做'); ball.m.position.x = 3; run(W, a, 0.3, other, 0, true); run(W, a, 0.1); assert.equal(a._rd.n, 1, '遠的落地照算'); W.lite = 0; }
// 重播：慢動作跟著慢、暫停就停
W.RP.on = true; W.RP.playing = true; W.RP.speed = 0.3; W.RP.ballsM = new Map([[1, { visible: true, position: ball.m.position }]]); a = av(); run(W, a, 2); assert.equal(a._rd.s, 0.3); assert(a._rd.w > 0.8, '重播也要壓低'); W.RP.playing = false; run(W, a, 0.1); assert.equal(a._rd.s, 0);
// 動作檔：只有上半身、夠小
const J = JSON.parse(rf('assets/anim/ready.json')); assert.equal(J.bones.length, 11); assert(!J.bones.some(b => /thigh|calf|foot|pelvis|head/.test(b))); assert(rf('assets/anim/ready.json').length < 40000);
for (const [k, c] of Object.entries(J.clips)) { assert.equal(c.q.length, c.n * 44, k); assert.equal(c.h.length, c.n * 2, k); }
console.log('等球預備、落地沉一下：開關關著沒有、跑起來放開、碰球照舊、重播慢動作跟著慢');
