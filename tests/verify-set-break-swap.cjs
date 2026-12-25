// 12-26 使用者「暫停不能換比賽位置　局跟局中間可以重新選　然後可以有跟你想打的位置申請交換的功能」：src/gym/game/13-z-set-break.js，用伺服器裁判真的跑
// 一、局間：點電腦馬上換；點隊友＝申請，他同意才換；拒絕後這次休息不能再問；再點一次取消；兩人互相申請＝直接換；換完下一局照新位置站
// 二、不能換到對面、不能替別人回答、斷線被代打的人不能被申請、對手的申請互不影響
// 三、暫停：不能換位置，也不送站位
// 四、網頁：主機沒有申請交換（舊版台北）時隊友不能點
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  for (const tactics of ['roles', 'rotation']) {
    const out = [], h = new MatchHost((t, d) => out.push([t, d]), () => {}), N = null;
    h.start({ c: { id: 'swap-court', x: 0, z: 0, rot: 180 }, sg: -1, six: true, count: 6, seats: [['p1', 'p2', 'p3', N, N, N], ['q1', N, N, N, N, N]], names: { p1: '小明', p2: '小華', p3: '小美', q1: '對手' }, rules: { speed: 0.7, count: 6, to: 15, bestOf: 3, cup: 1, tactics } });
    clearInterval(h.timer);
    const g = h.g, VM = g.VM, say = (from, d) => h.receive('vm', d, from), last = () => out.filter(([t, d]) => t === 'vm' && d.e === 'brk').at(-1)[1];
    const run = (ms, stop) => { for (let i = 0; i < ms / (1000 / 60); i++) { T += 1000 / 60; h.tick(); if (stop && stop()) return true; } return false; };
    run(1000); assert.equal(VM.six, true); assert.equal(VM.rot0[0].length, 6);
    const at = (id, t = 0) => VM.rot0[t].indexOf(id), J = (x) => JSON.stringify(x);
    // 三、暫停
    VM.phase = 'point'; const nx = () => g.vmSetupServe(); VM.next = { at: VM.t + 3, fn: nx }; say('p1', { e: 'toR' });
    assert(VM.brk && VM.brk.to === 0, '暫停中'); assert(!last().rot && !last().ask, '暫停不送站位：' + J(last()));
    const b0 = J([VM.rot, VM.rot0, VM.role]);
    for (let k = 0; k < 6; k++) say('p1', { e: 'brkP', k }); assert.equal(J([VM.rot, VM.rot0, VM.role]), b0, '暫停中不能換位置');
    VM.brk = null; VM.next = { at: VM.t + 0.1, fn: nx };
    // 一、局間
    run(20000, () => VM.phase === 'serve' && !VM.brk); VM.sc = [0, VM.to - 1]; VM.toQ = null;
    assert(run(8 * 60e3, () => VM.brk && VM.brk.to == null), '真的打完第 1 局：進局間休息（' + VM.sc + '）');
    assert.deepEqual([last().ask, last().no], [[], []]); assert.equal(last().rot[0].length, 6);
    const k1 = at('p1'), k2 = at('p2'), r1 = VM.role.p1, r2 = VM.role.p2;
    say('p2', { e: 'brkR' }); assert(VM.brk.r.has('p2'));
    say('p1', { e: 'brkP', k: k2 }); assert.deepEqual([at('p1'), at('p2')], [k1, k2], '隊友還沒同意：不換'); assert.deepEqual(last().ask, [['p1', 'p2']]);
    assert(!VM.brk.r.has('p2'), '被申請的人準備好了先取消，等他回答');
    say('p1', { e: 'brkP', k: k2 }); assert.deepEqual(last().ask, [], '再點一次＝取消');
    say('p1', { e: 'brkP', k: k2 });
    say('p3', { e: 'brkA', k: k1, ok: 1 }); say('q1', { e: 'brkA', k: k1, ok: 1 }); assert.equal(at('p1'), k1, '別人不能替他回答');
    say('p2', { e: 'brkA', k: k1, ok: 1 }); assert.deepEqual([at('p1'), at('p2')], [k2, k1], '同意：對調'); assert.deepEqual(last().ask, []);
    if (tactics === 'roles') assert.deepEqual([VM.role.p1, VM.role.p2], [r2, r1], '角色跟著對調');
    // 拒絕
    say('p3', { e: 'brkP', k: at('p1') }); say('p1', { e: 'brkA', k: at('p3'), ok: 0 });
    assert.deepEqual([last().ask, last().no], [[], [['p3', 'p1']]]); say('p3', { e: 'brkP', k: at('p1') }); assert.deepEqual(last().ask, [], '拒絕過：這次不能再問');
    // 互相申請、同時有人申請同一個人
    const a = at('p1'), b = at('p3'); say('p2', { e: 'brkP', k: a }); say('p1', { e: 'brkP', k: b }); assert.equal(last().ask.length, 2);
    say('p3', { e: 'brkA', k: a, ok: 1 }); assert.deepEqual([at('p1'), at('p3')], [b, a]); assert.deepEqual(last().ask, [], 'p1 位置變了：p2 的申請作廢');
    say('p1', { e: 'brkP', k: at('p2') }); say('p2', { e: 'brkP', k: at('p1') }); assert.deepEqual(last().ask, [], '兩人都想換：直接換');
    // 電腦：馬上換；代打的隊友：不能申請
    const ai = VM.rot0[0].findIndex((x) => /^ai/.test(x)); say('p1', { e: 'brkP', k: ai }); assert.equal(at('p1'), ai, '電腦的位置馬上換');
    say('p1', { e: 'brkP', k: at('p2') }); assert.equal(last().ask.length, 1); h.subAi('p2'); say('q1', { e: 'brkR' }); assert.deepEqual(last().ask, [], '被申請的人斷線：申請收掉');
    const was = at('p1'); say('p1', { e: 'brkP', k: at('p3') }); say('p1', { e: 'brkP', k: 9 }); say('p1', { e: 'brkP', k: 'x' }); say('nobody', { e: 'brkP', k: 0 }); assert.equal(at('p1'), was);
    VM.brk.ask.clear(); say('p1', { e: 'brkP', k: at('p2') }); assert.equal(VM.brk.ask.size, 0, '代打中的隊友不能申請');
    // 對面那隊：自己換自己的
    const qa = VM.rot0[1].findIndex((x) => /^ai/.test(x)), mine = J(VM.rot0[0]); say('q1', { e: 'brkP', k: qa }); assert.equal(at('q1', 1), qa); assert.equal(J(VM.rot0[0]), mine, '不影響對面');
    // 12 個位置都還在、沒有人重複；下一局照新位置
    assert.equal(new Set(VM.rot0.flat()).size, 12);
    const want = J(VM.rot0), n = VM.setNo; assert(run(40000, () => VM.setNo === n + 1), '休息完開下一局'); assert.equal(J(VM.rot), want, '下一局照新的位置開始');
    h.stop();
  }
  const s = fs.readFileSync(path.join(root, 'src/gym/game/13-z-set-break.js'), 'utf8');
  assert.match(s, /const can = Array\.isArray\(d\.ask\)/, '舊版台北沒有 ask：隊友不能點'); assert.match(s, /pos\.hidden = to >= 0 \|\|/, '暫停不畫位置');
  console.log('PASS set-break-swap：暫停不能換位置；局間跟電腦直接換、跟隊友要他同意；拒絕、取消、互相申請、斷線、別人代答；下一局照新位置');
  process.exit(0);
})().catch((e) => { console.error('FAIL set-break-swap', e); process.exit(1); });
