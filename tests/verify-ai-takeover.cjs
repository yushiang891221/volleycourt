// 積分賽斷線電腦代打（server/match/host.mjs subAi／unsubAi／forfeit）：用假時鐘跑 2 對 2
// 一、p2 開賽後不回比賽畫格 → 3 秒暫停、5 秒換成電腦（同一個代號）、比賽繼續；p2 送來的擊球不算
// 二、p2 連回來（送 room-match-sync）→ 電腦換回 p2（vm／e:'unsub'），重送開賽資料、不帶 subs；之後照常回畫格就不會再被接手，比賽打完
// 三、棄權：p1 主動離開 → p1 那隊直接輸、馬上送結算（帶 forfeit），比賽停掉
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const make = () => {
    const out = [], subs = [], backs = [];
    const h = new MatchHost((t, d) => out.push([t, d]), () => {});
    h.onSub = id => subs.push(id); h.onUnsub = id => backs.push(id);
    h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7 }, requireFrameAck: true });
    clearInterval(h.timer);   // 不用真的計時器：下面自己一格一格跑
    return { h, out, subs, backs };
  };
  const step = 1000 / 60;
  // 一＋二
  const { h, out, subs, backs } = make(), g = h.g, t0 = T;
  let pausedAt = null, subAt = null, backAt = null, moved = 0, last = null, p2acks = false;
  for (let i = 0; i < 60 * 60 * 40 && h.running; i++) {
    T += step; h.frameAcks?.set('p1', T); if (p2acks) h.frameAcks?.set('p2', T);
    h.tick();
    if (h.paused && pausedAt == null) pausedAt = T;
    const a2 = g.VM.ai.get('p2'); if (a2) { if (last) moved += Math.hypot(a2.x - last[0], a2.z - last[1]); last = [a2.x, a2.z]; }
    if (subs.length && subAt == null) { subAt = T; h.receive('match-claim', { id: 'x' }, 'p2'); }
    if (subAt != null && backAt == null && T - subAt > 120000) {   // 被代打 2 分鐘後連回來（假的 p1 不會發球，要等發球超時才有來回球，代打的電腦才會跑）
      backAt = T; const n = out.length;
      h.receive('room-match-sync', {}, 'p2');
      const ev = out.slice(n).find(([t, d]) => t === 'vm' && d.e === 'unsub'), st = out.slice(n).find(([t, d]) => t === 'vm' && d.e === 'start');
      assert(ev && ev[1].id === 'p2' && ev[1].name === '小華', '送出 vm／e:unsub、名字換回來：' + JSON.stringify(ev && ev[1]));
      assert(st && !st[1].subs, '重送開賽資料、不再帶 subs（不然網頁又把自己當電腦）');
      assert(!g.VM.ai.has('p2') && !h.subbed.has('p2') && g.VM.names.p2 === '小華', '電腦拿掉、p2 是真人');
      p2acks = true;
    }
  }
  assert(pausedAt != null && pausedAt - t0 >= 3000 && pausedAt - t0 < 4000, 'p2 沒回畫格 3 秒後暫停：' + (pausedAt - t0));
  assert.deepEqual(subs, ['p2'], '只有 p2 被代打、而且只一次（連回來之後沒再被接手）');
  assert.deepEqual(backs, ['p2'], 'p2 換回來一次');
  assert(subAt - t0 >= 5000 && subAt - t0 < 5500, '大約 5 秒後電腦代打：' + (subAt - t0));
  assert(moved > 3, '代打的電腦真的會跑位：' + moved.toFixed(1) + ' m');
  const result = out.find(([t, d]) => t === 'vm' && d.e === 'result');
  assert(result && !result[1].forfeit, '比賽打完、送出一般結算（模擬了 ' + Math.round((T - t0) / 1000) + ' 秒，比分 ' + g.VM.sc + '）');
  assert(!h.subbed.has('p2'), '打完時 p2 是本人（照常算）');
  // 三、棄權
  const B = make(), gb = B.h.g, t1 = T;
  for (let i = 0; i < 60 * 12; i++) { T += step; B.h.frameAcks?.set('p1', T); B.h.frameAcks?.set('p2', T); B.h.tick(); }
  const sc0 = [...gb.VM.sc], d = B.h.forfeit('p1');
  assert(d && d.forfeit?.id === 'p1' && d.forfeit.team === 0, '結算帶 forfeit：' + JSON.stringify(d && d.forfeit));
  assert(d.sc[1] > d.sc[0] && d.sc[0] === sc0[0], 'p1 那隊判輸（對手比分補到贏，原本比分 ' + sc0 + ' → ' + d.sc + '）');
  assert(B.out.some(([t, x]) => t === 'vm' && x.e === 'result' && x.forfeit), '結算送出去了');
  assert(!B.h.running && gb.VM.phase === 'over', '比賽停掉');
  assert.equal(B.h.forfeit('p2'), null, '結束後不能再棄權');
  assert.equal(B.h.unsubAi('p2'), false, '結束後不換人');
  console.log(`PASS ai-takeover：3 秒暫停、5 秒電腦代打、連回來換回本人、打完 ${result[1].sc}（代打跑了 ${Math.round(moved)} m）；棄權直接判輸 ${d.sc}（${Math.round((T - t1) / 1000)} 秒）`);
  process.exit(0);
})().catch(e => { console.error('FAIL ai-takeover', e); process.exit(1); });
