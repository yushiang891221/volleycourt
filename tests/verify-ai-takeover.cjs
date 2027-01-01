// 積分賽斷線電腦代打（server/match/host.mjs subAi／unsubAi／forfeit）：用假時鐘跑 2 對 2
// 一、p2 開賽後不回比賽畫格 → 不暫停（12-22 使用者「伺服器斷線才自動暫停 某個人自己斷線不暫停」）、5 秒換成電腦（同一個代號）、比賽繼續；p2 送來的擊球不算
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
    if (subAt != null && backAt == null && T - subAt > 120000 && g.VM.phase !== 'rally') {   // 1/1 來回中不換、等死球（verify-land-over.cjs 第六段）   // 被代打 2 分鐘後連回來（假的 p1 不會發球，要等發球超時才有來回球，代打的電腦才會跑）
      backAt = T; const n = out.length;
      h.receive('room-match-sync', {}, 'p2');
      const ev = out.slice(n).find(([t, d]) => t === 'vm' && d.e === 'unsub'), st = out.slice(n).find(([t, d]) => t === 'vm' && d.e === 'start');
      assert(ev && ev[1].id === 'p2' && ev[1].name === '小華', '送出 vm／e:unsub、名字換回來：' + JSON.stringify(ev && ev[1]));
      assert(st && !st[1].subs, '重送開賽資料、不再帶 subs（不然網頁又把自己當電腦）');
      assert(!g.VM.ai.has('p2') && !h.subbed.has('p2') && g.VM.names.p2 === '小華', '電腦拿掉、p2 是真人');
      p2acks = true;
    }
  }
  assert(pausedAt == null, '只有 p2 沒回畫格：不暫停（比賽照打）');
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
  // 四、12-11 玩家回報「中離、電腦代打，重新登入回比賽卻上不了場」：換回時帶代打電腦的位置（網頁站回那裡）；
  //   換回冷卻中：同一頁要求 → 不換回、再送一次 e:'sub'（漏掉的網頁才會停下來一直問）；剛打開的網頁（fresh）→ 不用等冷卻
  const C = make(), gc = C.h.g; let p2ack = true;
  const runUntil = (ok, max = 60 * 60) => { for (let i = 0; i < max && !ok(); i++) { T += step; C.h.frameAcks?.set('p1', T); if (p2ack) C.h.frameAcks?.set('p2', T); C.h.tick(); } };
  C.h.receive('st', { x: 0, z: 0, ch: 'LOOK-P2', tj: { design: 'J' } }, 'p2');   // 12-11：p2 最後的外觀（代打要用他的角色）
  p2ack = false; runUntil(() => C.subs.length === 1);
  const sb = C.out.find(([t, x]) => t === 'vm' && x.e === 'sub' && x.id === 'p2');
  assert(sb && sb[1].look?.ch === 'LOOK-P2' && sb[1].look.tj?.design === 'J' && gc.VM.startData.subLooks?.p2?.ch === 'LOOK-P2', '代打通知帶他自己的角色外觀：' + JSON.stringify(sb && sb[1].look));
  runUntil(() => gc.VM.phase !== 'rally');
  let n = C.out.length; C.h.receive('room-match-sync', { fresh: 1 }, 'p2');
  const un = C.out.slice(n).find(([t, x]) => t === 'vm' && x.e === 'unsub');
  assert(un && Array.isArray(un[1].p) && un[1].p.length === 2 && un[1].p.every(Number.isFinite), '換回時帶代打電腦的位置：' + JSON.stringify(un && un[1]));
  runUntil(() => C.subs.length === 2, 60 * 30);   // p2 又沒回畫格 → 第二次代打
  assert.equal(C.subs.length, 2, '第二次代打');
  runUntil(() => gc.VM.phase !== 'rally');
  n = C.out.length; C.h.receive('room-match-sync', {}, 'p2');
  assert(C.h.subbed.has('p2') && C.out.slice(n).some(([t, x]) => t === 'vm' && x.e === 'sub' && x.id === 'p2'), '冷卻中同一頁要求：不換回、再送一次 sub');
  assert(!C.out.slice(n).some(([t, x]) => t === 'vm' && x.e === 'start'), '冷卻中不送開賽資料');
  n = C.out.length; C.h.receive('room-match-sync', { fresh: 1 }, 'p2');
  assert(!C.h.subbed.has('p2') && !gc.VM.ai.has('p2') && C.out.slice(n).some(([t, x]) => t === 'vm' && x.e === 'start' && !x.subs && !x.subLooks), '剛打開網頁連回來：冷卻中也馬上換回、送開賽資料');
  C.h.stop();
  // 五、12-22 全部真人一起沒回（伺服器那邊斷線）才暫停：
  //   (a) 兩人都斷 → 暫停；p1 回來、p2 10 秒還沒回 → p2 換電腦、比賽繼續
  //   (b) 兩人都斷 60 秒 → 都換電腦、比賽繼續
  //   (c) 伺服器自己卡 4 秒（兩格隔很久）→ 不算大家斷線：不暫停、不換人
  {
    const D = make(); let a1 = true, a2 = true;
    const run = (ms, f) => { for (let k = 0; k < ms / step; k++) { T += step; if (a1) D.h.frameAcks?.set('p1', T); if (a2) D.h.frameAcks?.set('p2', T); D.h.tick(); f?.(); } };
    run(2000); a1 = a2 = false;
    let pz = null; run(3600, () => { if (D.h.paused && pz == null) pz = T; });
    assert(pz != null && D.subs.length === 0, '兩人都沒回畫格 → 暫停、還沒換電腦');
    a1 = true; run(8000); assert(D.h.paused && D.subs.length === 0, 'p1 回來、p2 還沒：10 秒內繼續等');
    run(3000); assert(!D.h.paused && D.subs.join() === 'p2', 'p2 等超過 10 秒 → 換電腦、比賽繼續：' + D.subs);
    D.h.stop();
    const E = make(); let e1 = true;
    const runE = (ms) => { for (let k = 0; k < ms / step; k++) { T += step; if (e1) { E.h.frameAcks?.set('p1', T); E.h.frameAcks?.set('p2', T); } E.h.tick(); } };
    runE(2000); e1 = false; runE(30000); assert(E.h.paused && !E.subs.length, '全部斷線 30 秒：還在暫停等');
    runE(35000); assert(!E.h.paused && E.subs.sort().join() === 'p1,p2', '全部斷線超過 60 秒 → 都換電腦：' + E.subs);
    E.h.stop();
    const F = make();
    for (let k = 0; k < 120; k++) { T += step; F.h.frameAcks.set('p1', T); F.h.frameAcks.set('p2', T); F.h.tick(); }
    T += 4000; F.h.tick();   // 伺服器卡 4 秒
    for (let k = 0; k < 30; k++) { T += step; F.h.tick(); }
    assert(!F.h.paused && !F.subs.length, '伺服器自己卡 4 秒：不暫停、不換人');
    F.h.stop();
  }
  // 六、12-24 代打時比賽打完，他打完才回來：補送結算、不換回本人（打完時還是電腦代打）
  {
    const G = make(); let i = 0;
    for (; i < 60 * 60 * 40 && G.h.running && !G.h.result; i++) { T += step; G.h.frameAcks?.set('p1', T); G.h.tick(); }
    assert(G.h.result && G.h.subbed.has('p2'), '打完時 p2 還是電腦代打');
    for (const d of [{}, { fresh: 1 }]) {
      const n = G.out.length; G.h.receive('room-match-sync', d, 'p2'); const got = G.out.slice(n);
      assert(got.length === 1 && got[0][0] === 'vm' && got[0][1].e === 'result' && got[0][1].id === G.h.result.id, '打完才回來：只補送結算 ' + JSON.stringify(got.map(([t, x]) => [t, x.e])));
    }
    assert(G.h.subbed.has('p2') && !G.backs.length, '不換回本人');
    G.h.stop();
  }
  console.log(`PASS ai-takeover：一個人斷線不暫停、全部斷線才暫停、5 秒電腦代打、連回來換回本人、打完 ${result[1].sc}（代打跑了 ${Math.round(moved)} m）；棄權直接判輸 ${d.sc}（${Math.round((T - t1) / 1000)} 秒）`);
  process.exit(0);
})().catch(e => { console.error('FAIL ai-takeover', e); process.exit(1); });
