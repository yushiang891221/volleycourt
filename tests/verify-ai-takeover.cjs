// 2026-12-09 積分賽斷線 60 秒由電腦接手（server/match/host.mjs subAi）：用假時鐘跑一場 2 對 2，
// p1 一直回比賽畫格、p2 開賽後就不回 → 3 秒後暫停、60 秒後 p2 換成電腦（同一個代號）、比賽繼續打完，
// 送出 vm／e:'sub'，開賽資料帶 subs；p2 送來的訊息不再算
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const out = [], subs = [];
  const h = new MatchHost((t, d) => out.push([t, d]), () => {});
  h.onSub = id => subs.push(id);
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7 }, requireFrameAck: true });
  clearInterval(h.timer);   // 不用真的計時器：下面自己一格一格跑
  const g = h.g, step = 1000 / 60;
  let pausedAt = null, subAt = null, touchesAtSub = 0, moved = 0, last = null;
  for (let i = 0; i < 60 * 60 * 40 && h.running; i++) {
    T += step; h.frameAcks?.set('p1', T);
    h.tick();
    if (h.paused && pausedAt == null) pausedAt = T;
    const a2 = g.VM.ai.get('p2'); if (a2) { if (last) moved += Math.hypot(a2.x - last[0], a2.z - last[1]); last = [a2.x, a2.z]; }
    if (subs.length && subAt == null) { subAt = T; touchesAtSub = g.MREC.pf?.p2?.t || 0; h.receive('match-claim', { id: 'x' }, 'p2'); }
  }
  assert(pausedAt != null && pausedAt - 1000 >= 3000 && pausedAt - 1000 < 4000, 'p2 沒回畫格 3 秒後暫停：' + pausedAt);
  assert.deepEqual(subs, ['p2'], '只有 p2 被電腦接手');
  assert(subAt - 1000 >= 60000 && subAt - 1000 < 61000, '大約 60 秒後接手：' + (subAt - 1000));
  const ev = out.find(([t, d]) => t === 'vm' && d.e === 'sub');
  assert(ev && ev[1].id === 'p2' && ev[1].team === 1 && /小華（電腦）/.test(ev[1].name), '送出 vm／e:sub：' + JSON.stringify(ev && ev[1]));
  assert(g.VM.ai.has('p2') && g.VM.team[1].includes('p2'), '同一個代號、同一隊');
  assert.equal(g.VM.startData.subs.p2, '小華（電腦）', '開賽資料帶 subs（重新整理的人也知道）');
  assert(!h.paused, '接手後不再暫停');
  const result = out.find(([t, d]) => t === 'vm' && d.e === 'result');
  assert(result, '比賽打完、送出結算（模擬了 ' + Math.round((T - 1000) / 1000) + ' 秒，比分 ' + g.VM.sc + '）');
  const after = (g.MREC.pf?.p2?.t || 0) - touchesAtSub;
  assert(moved > 3, '接手的電腦真的會跑位：' + moved.toFixed(1) + ' m');   // 碰球次數看比賽（一面倒時可能 0 次），只記下來
  const frames = out.filter(([t, d]) => t === 'match-frame' && Array.isArray(d.ai)).at(-1);
  assert(frames && frames[1].ai.some(row => row[0] === 'p2'), '比賽畫格帶 p2 的電腦位置（網頁才畫得出來）');
  console.log(`PASS ai-takeover：3 秒暫停、60 秒電腦接手、比賽打完（${result[1].sc}，p2 電腦跑了 ${Math.round(moved)} m、碰球 ${after} 次）`);
  process.exit(0);
})().catch(e => { console.error('FAIL ai-takeover', e); process.exit(1); });
