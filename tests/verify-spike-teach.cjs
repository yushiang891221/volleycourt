// 助跑扣球教學（12-27 使用者「什麼時候要助跑按扣 跳起來打」）：照畫面做一定會過、過了就是真的有助跑有打到；沒做到只說一個詞；連線時不能停時間
const assert = require('node:assert/strict'), vm = require('node:vm');
const { engine } = require('./tutorial-engine.cjs'), { spikeBot } = require('./spike-bot.cjs');
const lesson = (i) => { const f = engine(); f.api.start('atk'); for (let k = 0; k < i; k++) { f.api.skip(); f.advance(); } const bot = spikeBot(f), out = [], real = f.c.coach.atkDone; f.c.coach.atkDone = function (r) { out.push(r); return real.call(this, r); }; return { f, bot, out }; };
const one = (L, plan) => { const n = L.out.length; for (let i = 0; i < 3000 && L.out.length === n; i++) L.f.tick(1 / 60, () => L.bot.step(plan)); assert(L.out.length > n, '這顆球沒有結束'); return L.out.at(-1); };
{ // 第一顆：停三次，順序固定；沒動就一直停著、球不會掉
  const L = lesson(0), seen = []; let last = '', y = null, idle = 0;
  for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { const u = L.bot.ui(); if (u !== last) { last = u; if (u) seen.push(u); idle = u.endsWith('!') ? 180 : 0; y = L.bot.spk()?.b.m.position.y; } if (idle > 0) { idle--; assert.equal(L.bot.spk().b.m.position.y, y, '停住時球不能動'); return; } L.bot.step(null); });
  assert.deepEqual(seen, ['run!', 'jump!', 'rel!']); const r = L.out[0]; assert(r.ok, JSON.stringify(r)); assert(r.J.run >= 1.5 && r.J.v >= 1.8 && r.H.hh >= 3.4, '停三次的那顆也要真的跑、真的打到 ' + JSON.stringify(r)); assert.equal(L.f.api.view().phase, 'success'); assert.equal(vm.runInContext('SPK', L.f.c), null);
}
{ // 第二步只亮信號：跑 → 跳 → 放，中間不停；第三步什麼都沒有
  const L = lesson(1), seen = []; let last = ''; for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { const u = L.bot.ui(); if (u !== last) { last = u; if (u) seen.push(u); } L.bot.step(null); });
  assert.deepEqual(seen, ['run', 'jump', 'rel']); assert(L.out[0].ok, JSON.stringify(L.out[0]));
  const M = lesson(2); let any = ''; for (let i = 0; i < 4000 && !M.out.length; i++) M.f.tick(1 / 60, () => { any += M.bot.ui(); M.bot.step(null); }); assert.equal(any, '', '第三步不能有提示'); assert(M.out[0].ok, JSON.stringify(M.out[0]));
}
// 12-30 停住一直沒做到：遊戲幫他做（S.auto、S.help，什麼時候幫在 13-z-teach-stuck.js），完全不按也走得完
{ const L = lesson(0); let n = 0; for (let i = 0; i < 6000 && !L.out.length; i++) L.f.tick(1 / 60, () => { const s = L.bot.spk(); if (s && /\?$/.test(s.ph) && ++n % 30 === 0) s.auto = s.help = true; if (!L.bot.ui().endsWith('!')) L.bot.step({ run: 99, jump: 99, hold: 99 }); }); assert(L.out[0]?.ok, '不按也要走得完 ' + JSON.stringify(L.out)); }
// 12-30 使用者在大廳教學卡住：示範和「幫他做」這裡也要有；有在按就會往下教、完全沒動就一直停著等
for (const [id, busy] of [['atk', true], ['block', true], ['atk', false], ['block', false]]) {
  const { f, c } = (() => { const f = engine(); f.api.start(id); return { f, c: f.c }; })(), bot = spikeBot(f), words = []; let ui = 0, n = 0; c.VBSettings.isOpen = false; vm.runInContext('spkWord = this.W1; stuckShow = this.W2', Object.assign(c, { W1: (...a) => words.push(a.join('　')), W2: (T, k) => { T.stkUi = k; if (k) ui++; } }));
  for (let i = 0; i < 60 * 90 && f.api.view().step === 0; i++) { f.tick(1 / 60, () => { if (id === 'atk' && !bot.ui().endsWith('!')) bot.step({ run: 99, jump: 99, hold: 99 }); }); if (busy && i % 30 === 0) vm.runInContext('TSTUCK.act = true', c); c.stuckLobby(); if (id === 'block') { const s = vm.runInContext('BLKT', c), W = c.walk; if (s && !vm.runInContext('teachClock().held', c)) { const m = ['run', 'wait'].includes(s.ph) ? c.blktGo(1 / 60) : [0, 0]; if (!W.air) { W.x += m[0] / 60; W.z += m[1] / 60; } } } if (f.api.view().phase === 'success') f.advance(); }
  assert(ui > 0, id + '：停太久要示範'); if (busy) { assert.equal(f.api.view().step, 1, id + '：有在按就要往下教 ' + JSON.stringify([f.api.view(), words])); assert(words.some((w) => w.includes('換你自己試一次')), words.join()); } else assert.equal(f.api.view().step, 0, id + '：沒動的人不能自己跑完');
}
const G = { run: 0.66, jump: 1.46, hold: 0.32 };
for (const [why, plan] of [['沒助跑', { run: 9, jump: 1.46, hold: 0.32 }], ['沒助跑', { run: 1.25, jump: 1.46, hold: 0.32 }], ['沒助跑', { run: 9, jump: null, hold: 1 }], ['跳太晚', { ...G, jump: null }], ['跳太早', { run: 0.3, jump: 1.05, hold: 0.32 }], ['跳太晚', { ...G, jump: 1.75 }], ['太早跑', { run: 0.05, jump: 1.46, hold: 0.32 }], ['要按住', null]]) {
  const L = lesson(2); let r;
  if (plan) r = one(L, plan); else { const c = L.f.c; for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { L.bot.step({ ...G, hold: 9 }); if (c.walk.air && c.walk.air.t > 0.3 && !c.walk.swing && c.walk.charge) { c.walk.charge = null; c.vbAttack(true); } }); r = L.out[0]; }
  assert.equal(r.ok, false); assert.equal(r.why, why, `${JSON.stringify(plan)} → ${JSON.stringify(r)}`);
}
{ // 3 顆中 2 顆：做到、沒做到、做到＝過；連兩顆沒做到就重算，並且再給一顆會停的
  const L = lesson(2); one(L, G); assert.equal(L.f.api.view().reps, 1); one(L, { ...G, jump: null }); assert.equal(L.f.api.view().reps, 1); one(L, G); assert.equal(L.f.api.view().phase, 'success');
  const M = lesson(2); one(M, G); one(M, { ...G, jump: null }); one(M, { ...G, jump: null }); assert.equal(M.f.api.view().reps, 0); const r = one(M, G); assert.equal(r.stage, 0, '連兩顆沒打好要再停一次'); assert.equal(M.f.api.view().reps, 0, '會停的那顆不算數'); assert.equal(one(M, G).stage, 2);
}
{ // 用衝刺的人：照平常的時間跑會衝過頭（太早跑）→ 補一顆亮信號的，信號照衝刺晚一點亮，照著做就打得到；自己晚點跑也算過
  const L = lesson(2), D = { run: 0.66, jump: 1.46, hold: 0.32, dash: true }; assert.equal(one(L, D).why, '太早跑'); one(L, D); let at = null, r = null, seen = 0 /* 看到信號 0.25 秒後才跑（真人反應） */; const n = L.out.length;
  for (let i = 0; i < 3000 && L.out.length === n; i++) L.f.tick(1 / 60, () => { if (L.bot.ui() === 'run' && at == null) at = L.f.c.vbPredict(L.bot.spk().b.m.position, L.bot.spk().b.v, 3.4).t; if (at != null) seen++; L.bot.step(seen < 15 ? { ...D, run: 9, jump: null } : { ...D, run: 0, jump: 1.46 }); }); r = L.out.at(-1);
  assert.equal(r.stage, 1); assert(at < 1.3 && at > 1, '衝刺的信號要晚一點亮：' + at); assert(r.ok, JSON.stringify(r)); assert(one(L, { ...D, run: 1.02 }).ok);
}
for (const late of [0.1, 0.25, 0.4]) for (const fps of [20, 60]) {   // 看到信號 0.1～0.4 秒後才按，卡一點的手機（每秒 20 張）也要打得到
  const f = engine(); f.api.start('atk'); f.api.skip(); f.advance(); const bot = spikeBot(f, 1 / fps), out = [], real = f.c.coach.atkDone; f.c.coach.atkDone = function (r) { out.push(r); return real.call(this, r); };
  let u0 = '', n = 0, run = false, jump = false; for (let i = 0; i < 4000 && !out.length; i++) f.tick(1 / fps, () => { const u = bot.ui(); if (u !== u0) { u0 = u; n = 0; } if (++n / fps >= late) { run ||= u === 'run'; jump ||= u === 'jump'; } bot.step({ run: run ? 0 : 99, jump: jump ? 0 : 99, hold: 0.31 }); }); assert(out[0]?.ok, `看到信號 ${late} 秒後按、每秒 ${fps} 張：` + JSON.stringify(out[0]));
}
for (const [name, fr] of [['每秒 60 張', () => 1 / 60], ['每秒 20 張', () => 1 / 20], ['慢到一張 0.15～0.4 秒', (n) => 0.15 + ((n * 37) % 100) / 400]]) for (const [dx, dz] of [[-3.2, 1.2], [2.4, -1], [-1.5, -3]]) {
  // 12-28 GitHub 時好時壞（「太早跑」「太晚放開」）：第一場剛教完舉球離起點很遠，遊戲幫忙走回去。以前張數一低就衝過起點、還把那段算成他自己跑太早 → 照信號做也打不到
  //   照真的時間反應：看到字 0.25 秒後按、變金色 0.1 秒後放；一張超過 0.05 秒時遊戲比真的時間慢（跟 14-loop.js 一樣）
  const L = lesson(1), { f, bot, out } = L, c = f.c, W = c.walk; let ball = null, u0 = '', at = 0, wall = 0, gold = 0, run = false, jump = false, off = null;
  for (let i = 0; i < 6000 && !out.length; i++) {
    const w = fr(i), dt = Math.min(0.05, w); wall += w; f.setTime(c.performance.now() + (w - dt) * 1000); bot.setDt(dt);
    f.tick(dt, () => {
      const q = bot.spk(); if (q && q !== ball) { ball = q; q.glide = true; [W.x, W.z] = c.toWorldOf(q.c, q.sg * (4 + dx), q.lz + dz); c.T_ = Math.min(2, Math.max(1.5, (1.38 + Math.max(0.66, Math.hypot(dx, dz) / 5.5 + 0.55)) * 0.7 + 0.07)); vm.runInContext('spkBall(SPK.b, SPK.c, SPK.sg, SPK.lz, T_); vbMarkSet(SPK.b)', c); }   // 球高跟 teachSpikeBall 一樣，照離起點多遠
      const u = bot.ui(); if (u !== u0) { u0 = u; at = wall; if (u === 'run') { const l = vm.runInContext('spkL()', c); off = Math.hypot(l[0] - 4, l[1] - q.lz); } }
      run ||= u === 'run' && wall - at >= 0.25; jump ||= u === 'jump' && wall - at >= 0.25; if (W.charge && W.charge.t >= 0.3 && !gold) gold = wall;
      bot.step({ run: run ? 0 : 99, jump: jump ? 0 : 99, hold: gold && wall - gold >= 0.1 ? 0 : 99 });
    });
  }
  const say = `${name}、離起點 ${dx},${dz}：該跑時差 ${off?.toFixed(2)} 公尺 ` + JSON.stringify(out[0]); assert(off < 0.15, '該跑的時候要站在起點 ' + say); assert(out[0]?.ok, '照信號做要打得到 ' + say); assert(out[0].J.run < 3, '遊戲幫忙走的不能算他自己跑 ' + say);
}
{ // 真的太晚放開才說太晚；時間對、只是站太前面就說太早跑
  const c = lesson(0).f.c; for (const [sw, why] of [[[0.5, 0.1, 0.02], '太晚放開'], [[0.02, 0.24, 0.19], '太早跑'], [[1.3, 0.1, 0.19], '沒助跑'], [[0.5, 0.7, 0.02], '沒對準球']]) assert.equal(c.spkMiss(sw), why, JSON.stringify(sw));
}
{ // 電腦沒按住左鍵：跳起來沒有蓄力 → 要說「要按住」；第二顆的提示也要寫到按住左鍵
  const L = lesson(2); for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { L.bot.step(G); L.f.c.walk.charge = null; L.f.c.walk.chargeArm = null; }); assert.equal(L.out[0].why, '要按住', JSON.stringify(L.out[0]));
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game/13-z-spike-teach.js'), 'utf8'); assert(src.includes("run: `按住${m}　${key('w')}往前跑`"));
}
{ // 沒對準球（側著跑）：不能怪他太早跑
  const L = lesson(2); let turned = null; for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { const b = L.bot.spk()?.b; if (b && b !== turned) { turned = b; L.f.c.walk.yaw += 0.6; } L.bot.step(G); }); assert.equal(L.out[0].why, '沒對準球', JSON.stringify(L.out[0]));
}
{ // 手指被系統收走：這顆不算，也不說他錯
  const L = lesson(2); let hit = false; for (let i = 0; i < 4000 && !L.out.length; i++) L.f.tick(1 / 60, () => { L.bot.step({ ...G, hold: 9 }); if (L.f.c.walk.air && !hit) { hit = true; vm.runInContext('SPK.void = true', L.f.c); L.f.c.walk.charge = null; } }); assert.equal(L.out[0].why, ''); assert.equal(L.f.api.view().failures, 0);
}
{ // 連線時：時鐘絕對不能停、不能慢，教學直接收掉
  let ms = 5000; const perf = { now: () => ms }, L = lesson(0); for (let i = 0; i < 300 && !L.bot.spk(); i++) L.f.tick(1 / 60); const c = L.f.c, k = c.teachClock(); { const g = vm.runInContext('GCLK', c); vm.runInContext('GCLK = null', c); const p0 = c.performance; c.performance = perf; const q = c.teachClock(); q.hold(); ms += 3000; assert.equal(perf.now(), 5000, '停住'); q.go(); ms += 10; assert.equal(perf.now(), 5010, '接著走，不跳'); c.NET.on = true; assert.equal(perf.now(), 8010, '一連線就是真的時間'); c.NET.on = false; c.performance = p0; vm.runInContext('(x) => { GCLK = x; }', c)(g); } c.NET.on = true; k.hold(); assert.equal(k.held, false); k.rate(0.5); const a = c.performance.now(); L.f.tick(0.1, () => {}); assert(Math.abs(c.performance.now() - a - 100) < 1e-6); assert.equal(L.bot.spk(), null);
}
{ // 12-27 GitHub 慢機器抓到：舉球的「自動靠過去」把人往前多推、往旁邊拉 → 教這一顆時不能幫著推；剛發完球站太遠要先走回來，來不及的不怪他
  const rd = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game', f), 'utf8'); assert.match(rd('05-walk.js'), /typeof SPK !== 'undefined' && SPK \? null [^\n]*: vbManualSetMove\(vx, vz\)\) \|\| as0/); assert.match(rd('13-z-trial-teach.js'), /\(D\.recv \|\| T\.rcv \|\| T\.far\) && !\(D\.set && D\.spike\) [^\n]*?&& !walk\.air && x > \(D\.set \? SPK_C\.x0 : 5\) \+ 0\.5/); assert.match(rd('13-z-spike-teach.js'), /S\.far = spkL\(\)\[0\] > SPK_C\.x0 \+ 0\.8/);
}
console.log('verify-spike-teach：全部通過');
