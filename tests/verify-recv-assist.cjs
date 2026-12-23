// 12-22 接球輔助改版（使用者：「無論老手新手都可以開 又不會覺得視角或是人物位移一直被強拉」；選「預設 5 公尺」「舊的輔助拿掉」）
//   只有按住接球才自動跑；推方向超過 3 成＝整球聽玩家的（放開也不再接手）；換一球才重算；設定距離外不跑；跑速一般跑步、0.15 秒起步、不衝過頭；
//   左右前後一樣；球快到時最多多滑 0.5 m；電腦隊友看到真人按住接球（來得及）就讓這一球，放開就交回。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8');
const fn = (n) => { const i = src.indexOf('function ' + n + '('); assert(i >= 0, n); const j = src.indexOf('\n}', i), one = src.indexOf('\n', i); return src.slice(i, src.slice(i, one).trimEnd().endsWith('}') ? one : j + 2); };
const line = (n) => { const i = src.indexOf(n); assert(i >= 0, n); return src.slice(i, src.indexOf('\n', i)); };
const make = new Function('T', 'S', `const performance = { now: () => T.t }, TUT_COACH = {}, VB = S.VB, walk = S.walk, balls = S.balls, RECV_PLAT = { fwd: 0.8 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, VM = { on: false };
  const vbCourt = () => ({ c: 0, lx: 1, lz: 0 }), toLocalOf = (c, x, z) => [x, z], vbFwd = () => S.fwd, vbRecvHy = () => 0.8;
  ${line('const RCV_RUN')} ${line('const vbAssistM')}
  ${fn('vbTruePos')} ${fn('vbPredict')} ${fn('vbNetStop')} ${fn('vbRcvHold')} ${fn('vbRcvRun')} ${fn('vbAssist')} return { vbAssist, vbAssistM };`);

// 球從 (bx, 3, bz) 往下掉（vy 決定多久到），對面剛打過來
function world({ bx = 8, bz = 0, vy = 0, x = 5, z = 0, hold = true, M = 5, fwd = [1, 0] } = {}) {
  const T = { t: 10000 }, ball = { rest: 0, lk: 'spike', oppT: 9900, m: { position: { x: bx, y: 3, z: bz } }, v: { x: 0, y: vy, z: 0, length: () => Math.abs(vy) } };
  const S = { VB: { ts: 1, assist: M > 0, assistM: M, rcv: null }, walk: { x, z, recv: hold ? { hold: true } : null }, balls: [ball], fwd };
  const api = make(T, S);
  return { T, S, ball, api, step(mag = 0, dt = 1 / 60) { const v = api.vbAssist(mag, dt); if (v) { S.walk.x += v[0] * dt; S.walk.z += v[1] * dt; } T.t += dt * 1000; ball.oppT = T.t - 100; return v; } };
}
const sp = (v) => (v ? Math.hypot(v[0], v[1]) : 0);

// 設定值：舊存檔 true＝5、false＝關；數字照用
{ const { vbAssistM } = world().api; assert.equal(vbAssistM(true), 5); assert.equal(vbAssistM(false), 0); assert.equal(vbAssistM(undefined), 5); assert.equal(vbAssistM(7), 7); assert.equal(vbAssistM(0), 0); assert.equal(vbAssistM(30), 10); }

// 沒按住：完全不帶（舊的「沒按也帶」拿掉）
{ const w = world({ hold: false }); for (let i = 0; i < 30; i++) assert.equal(w.step(), null, '沒按住接球不能動'); assert(w.S.VB.target, '落點圈照舊有'); }

// 按住：往落點跑，0.15 秒內加到一般跑速、不超過 2.6 m/s，最後停在前臂平台下面、不衝過頭
{ const w = world({ bx: 8, x: 5 }); const v1 = w.step(); assert(v1 && v1[0] > 0 && sp(v1) < 0.5, '起步要慢慢加速'); let top = 0, minX = 99, maxX = -99;
  for (let i = 0; i < 9; i++) top = Math.max(top, sp(w.step())); assert(top > 2.4 && top <= 2.6 + 1e-9, '0.15 秒左右加到一般跑速：' + top);
  for (let i = 0; i < 200; i++) { w.step(); minX = Math.min(minX, w.S.walk.x); maxX = Math.max(maxX, w.S.walk.x); }
  const goal = 8 - 0.8;   // 球 x=8、面向 +x：身體要在球後面 0.8 m（前臂平台）
  assert(Math.abs(w.S.walk.x - goal) < 0.06, '停在前臂平台下：' + w.S.walk.x); assert(maxX < goal + 0.06, '不能衝過頭：' + maxX); }

// 接球時機：自動跑的路上不算（recv.up 跟著現在），跑到位才開始算（使用者 12-22 選「跑到位才開始算」）
{ const w = world({ bx: 8, x: 5 }); w.S.walk.recv.up = 0; for (let i = 0; i < 10; i++) w.step(); assert(w.S.walk.recv.up >= w.T.t - 40, '跑的路上時機不開始算');
  for (let i = 0; i < 200; i++) w.step(); const u = w.S.walk.recv.up; for (let i = 0; i < 30; i++) w.step(); assert.equal(w.S.walk.recv.up, u, '到位後時機照常往下算（一直等手會抬平）'); }
{ const w = world({ bx: 8, x: 5 }); w.S.walk.recv.up = 123; w.step(0.6); w.step(0); assert.equal(w.S.walk.recv.up, 123, '自己推方向的球：時機照舊從按下算'); }

// 左右前後都一樣（以前往左鏡像出過事）
for (const [bx, bz, x, z] of [[8, 0, 5, 0], [2, 0, 5, 0], [5, 3, 5, 0], [5, -3, 5, 0]]) {
  const w = world({ bx, bz, x, z, fwd: [0, 0] }); for (let i = 0; i < 240; i++) w.step();
  assert(Math.hypot(w.S.walk.x - bx, w.S.walk.z - bz) < 0.06, `方向 ${bx},${bz}：要跑到落點，現在 ${w.S.walk.x.toFixed(2)},${w.S.walk.z.toFixed(2)}`);
}

// 推方向超過 3 成：這一球整球聽玩家的，放開也不再接手；推 3 成以下照幫
{ const w = world(); w.step(); assert.equal(w.step(0.5), null, '推方向就不幫'); for (let i = 0; i < 30; i++) assert.equal(w.step(0), null, '同一球放開也不再接手');
  w.S.balls[0] = { ...w.ball, m: { position: { x: 8, y: 3, z: 0.5 } } }; assert(w.step(0), '換一球重新算'); }
{ const w = world(); w.step(); assert(w.step(0.2), '搖桿只推 2 成（手抖）照幫'); }

// 距離：設定 5 m，6 m 外不跑；設定 10 m 就跑；關＝不跑
{ const far = { bx: 12, x: 5 }; assert.equal(world({ ...far, M: 5 }).step(), null, '5 m 設定：7 m 外不跑'); assert(world({ ...far, M: 10 }).step(), '10 m 設定：7 m 會跑'); assert.equal(world({ M: 0 }).step(), null, '關＝不跑'); }

// 球快到（0.5 秒內）：最多多滑 0.5 m 對準平台（比一般跑速快一點，但不會整段瞬移）
{ const run = (vy) => { const w = world({ bx: 6.8, x: 5, vy }); for (let i = 0; i < 12; i++) w.step(); return { moved: w.S.walk.x - 5, ex: w.S.VB.rcv.ex }; };
  const slow = run(0), fast = run(-9);   // 球 0.67 秒才到 vs 約 0.2 秒到；平台差 1 m
  assert(fast.moved > slow.moved + 0.05, `球快到要多滑一點：${fast.moved.toFixed(2)} vs ${slow.moved.toFixed(2)}`); assert(slow.ex === 0, '球還沒快到不多滑'); assert(fast.ex <= 0.5 + 1e-9, '多滑最多 0.5 m'); assert(fast.moved < 1 + 0.02, '不衝過頭'); }

// 12-23 使用者「加，預設關」：電腦版設定另外存（assistPc），預設關、舊存檔 assist=5 也是關；手機照舊讀 assist。跑真正的 settings.js 和 05-walk.js 套用設定那一行
{ const vm = require('node:vm'), prefs = fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8'), walkSrc = fs.readFileSync(path.join(root, 'src/gym/game/05-walk.js'), 'utf8');
  const at = walkSrc.indexOf('VB.assistM = '); assert(at > 0); const apply = walkSrc.slice(at, walkSrc.indexOf('SFX.on', at));
  const load = (phone, saved, change) => {
    const store = new Map(saved ? [['vb.settings', JSON.stringify(saved)]] : []), c = { window: {}, innerWidth: 1366, matchMedia: () => ({ matches: phone }), localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, dispatchEvent() {}, CustomEvent: class {} };
    vm.runInNewContext(prefs, c); if (change) { c.window.VBSettings.update(change); vm.runInNewContext(prefs, c); }   // 改完重開一次，確定有存起來
    const VB = {}; new Function('VB', 'PHONE_VIEW', 'p', 'vbAssistM', apply)(VB, phone, c.window.VBSettings.values, world().api.vbAssistM); return VB; };
  const pc = (s, c) => load(false, s, c), ph = (s, c) => load(true, s, c);
  assert.deepEqual(pc(), { assistM: 0, assist: true }, '電腦預設關；碰球範圍那些照舊開著');
  for (const old of [5, 10, true]) assert.deepEqual(pc({ assist: old, controlVersion: 5 }), { assistM: 0, assist: true }, '電腦玩家的舊存檔 assist=' + old + '：更新後還是關');
  for (const m of [3, 5, 7, 10]) assert.deepEqual(pc({ assist: 0 }, { assistPc: m }), { assistM: m, assist: true }, '電腦自己打開 ' + m + ' 公尺');
  assert.equal(pc({ assistPc: 99 }).assistM, 0, '亂填的值當關');
  assert.deepEqual(ph(), { assistM: 5, assist: true }, '手機預設照舊 5'); assert.deepEqual(ph({ assist: 0 }), { assistM: 0, assist: false }, '手機關照舊'); assert.deepEqual(ph({ assist: 7, assistPc: 0 }), { assistM: 7, assist: true }, '手機不看電腦的設定');
  assert.equal(world({ M: pc({ assist: 5 }).assistM }).step(), null, '電腦預設：按住接球不跑'); { const w = world({ M: pc(null, { assistPc: 5 }).assistM }); assert(w.step(), '電腦打開：按住接球會跑'); assert.equal(w.step(1), null, '按方向鍵就停'); assert.equal(w.step(0), null, '這一球不再接手'); }
}

// 電腦隊友：真人按住接球、來得及 → 讓這一球；放開而且還沒碰到 → 交回電腦
(async () => {
  const ai = await import('file://' + path.join(root, 'engine', 'ai.js').replaceAll('\\', '/'));
  assert(ai.AI_DEPS.includes('vmClaim'), 'AI 依賴要有 vmClaim');
  const claim = new Set(), pos = { me: { x: 6, z: 2 }, aiT: { x: 6, z: -0.5 } };
  const VM = { poss: [null, null], team: [['me', 'aiT'], ['ai1', 'ai2']], ai: new Map([['aiT', { x: 6, z: -0.5 }]]), touch: { team: 1, n: 3, serve: false }, role: {} };
  const G = new Proxy({ VM, vmPredL: (B) => ({ x: B.x, z: B.z, t: 1 }), vmPos: (id) => pos[id] || null, vmClaim: (id) => claim.has(id), vmSide: () => 1 }, { get: (o, k) => o[k] });
  const E = ai.createAi(G), B = { x: 6, z: 0 };
  let P = E.vmPossession(0, B); assert.equal(P.passer, 'aiT', '沒按：照舊離落點近的電腦接');
  claim.add('me'); P = E.vmPossession(0, B); assert.equal(P.passer, 'me', '按住接球、來得及：電腦讓'); assert.equal(P.setter, 'aiT', '電腦改去舉球');
  claim.delete('me'); P = E.vmPossession(0, B); assert.equal(P.passer, 'aiT', '放開又還沒碰：交回電腦');
  pos.me = { x: 6, z: 9 }; claim.add('me'); P = E.vmPossession(0, B); assert.equal(P.passer, 'aiT', '來不及（9 m、1 秒）：電腦照接');
  VM.touch = { team: 0, n: 1 }; pos.me = { x: 6, z: 2 }; P = E.vmPossession(0, B); assert.equal(P.passer, 'aiT', '自己這隊碰過了：不改分工');
  console.log('PASS 接球輔助：按住才跑、跑到位才算時機、推方向整球放手、距離設定、平順不衝過頭、左右前後一樣、球快到多滑 0.5 m、電腦隊友讓球、電腦版預設關（舊存檔也是）');
})().catch((e) => { console.error(e); process.exit(1); });
