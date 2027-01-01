// B5：伺服器當房主（server/match/host.mjs）——開賽後會送 vm（開賽）、st（狀態快照）、match-frame（比賽畫格），
// 回 ping、收到 room-match-sync 會補送開賽資料；房間伺服器不讓任何人用 srv 這個代號連進來
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const warns = [], warn0 = console.warn; console.warn = (...a) => { warns.push(String(a[0])); warn0(...a); };   // 12-26 裁判略過的小錯也算沒過
(async () => {
  const { MatchHost, HOST_ID } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  assert.equal(HOST_ID, 'srv');
  const out = []; const h = new MatchHost((t, d) => out.push([t, d]));
  h.start({ c: { id: 'test-court', x: 0, z: -2.5, rot: 90 }, sg: -1, six: false, seats: [['p1', null], [null, null]], names: { p1: '小明' }, rules: { speed: 0.7 } });
  {   // 伺服器只能有這場比賽的那一座球場：多一座就多一面看不見的網子（2026-11-30 扣球在半空中折一下）
    const courts = h.g.state.items.filter(i => i.type === 'vb');
    assert.deepEqual(courts.map(i => [i.id, i.x, i.z, i.rot]), [['test-court', 0, -2.5, 90]], '只留比賽的球場，位置和方向照網頁');
    // 換成正式球館的擺法（正中央、轉 180 度），讓球飛過舊球場網子的位置（z＝-2.5），不能轉彎
    const hp = new MatchHost(() => {}); hp.start({ c: { id: 'live', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [[null, null], [null, null]], rules: { speed: 1 } }); hp.stop();
    const g = hp.g, b = { m: { position: new (g.VM.ai.values().next().value.av.g.position.constructor)(-3, 2.2, -1.8), quaternion: { set() {} }, rotateOnWorldAxis() {}, rotation: {}, scale: { set() {} }, userData: {} }, v: null, rest: 0 };
    b.v = new b.m.position.constructor(4, 1, -12); g.balls.push(b);
    // 12-17 修檢查：球速固定 70%（提交 338eaf6，VB.ts＝0.7），一樣飛 0.2 秒「比賽時間」要多跑幾格（以前 speed 1 只跑 12 格）
    for (let i = 0; i < Math.ceil(12 / g.VB.ts); i++) g.updateBalls(1 / 60);
    assert(b.m.position.z < -3.5 && b.v.z < -11.9 && Math.abs(b.v.x - 4) < 0.01, '球飛過舊球場的位置不能被看不見的網子擋到：' + JSON.stringify([b.m.position, b.v]));
    console.log('PASS 伺服器只留比賽的球場，沒有看不見的網子');
  }
  await new Promise(r => setTimeout(r, 1500));
  h.receive('ping', { t: 123 }, 'p1'); h.receive('room-match-sync', {}, 'p1');
  await new Promise(r => setTimeout(r, 300)); h.stop();
  const types = out.reduce((m, [t]) => (m[t] = (m[t] || 0) + 1, m), {});
  assert(types.vm >= 2, '要送開賽資料（含補送）'); assert(types.st >= 5, '要送狀態快照'); assert(types['match-frame'] >= 5, '要送比賽畫格');
  const pong = out.find(([t, d]) => t === 'pong' && d.to === 'p1' && d.t === 123); assert(pong && Number.isFinite(pong[1].hostTime), '要回 pong（加入者靠它校正時鐘）');
  const start = out.find(([t, d]) => t === 'vm' && d.e === 'start'); assert(start && start[1].wire === 2, '開賽要用畫格同步');
  assert.deepEqual(h.g.VM.team[0].slice(0, 1), ['p1'], '真人坐進指定的位置');
  assert.equal(h.g.VM.names.p1, '小明', '伺服器用房主給的暱稱'); assert.equal(h.g.VM.startData.names.p1, '小明', '補送開賽資料也帶暱稱');
  // 沒有畫面的伺服器也必須收掉中斷的助跑姿勢，不能一直傳 pose 13。
  const teammate = [...h.g.VM.ai.values()][0];
  h.g.VM.phase = 'dead'; h.g.VM.next = null;
  Object.assign(teammate, { appr: true, y: 0, vy: 0, swingT: 0 });
  h.g.VM.poss[teammate.team] = { stage: 2, attacker: teammate.id };
  h.g.hostStep(1 / 60);
  assert.equal(teammate.appr, false, '死球時取消未完成的助跑姿勢');
  // 12-17 修檢查：狀態（st）裡的電腦位置改成每 2 秒才帶完整一次（提交 25fa27d 省流量），這裡把計時歸零讓這筆帶完整名單
  h.g.NET.forceSt = true; h.g.NET.aiFullAt = -Infinity; h.g.hostStep(1 / 60);
  assert.equal(out.filter(([t]) => t === 'st').at(-1)[1].vm.ai.find(row => row[0] === teammate.id)[4], 0, '伺服器送出正常站姿');
  const src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  assert(src.includes("if (!id || id === HOST_ID) return reject(400, 'Bad Request');"), '不能用 srv 代號連進來');
  console.log('PASS 伺服器當房主：' + JSON.stringify(types));
  {   // 12-26 台北換版後積分賽打到一半中斷：真人蹲著舉球（p 2 帶 rt），伺服器沒有畫面姿勢，照樣去算蹲的樣子就整場停掉。真人送得出來的每種姿勢都跑一遍
    const o = [], q = new MatchHost((t, d) => o.push([t, d]));
    q.start({ c: { id: 'test-court', x: 0, z: 0, rot: 0 }, sg: -1, six: false, seats: [['p1', null], [null, null]], rules: { speed: 0.7 } }); q.stop();
    const g = q.g; g.hostStep(1 / 60); const [x, z] = g.vmW(g.vmSide(0) * 4.5, 0), bad = [];
    for (let p = 0; p <= 40; p++) for (const rt of [undefined, 0, 0.5, 1, -0.6]) for (const y of [0, 0.4]) {
      q.receive('st', { x, z, y, yaw: 0, p, rt, bs: rt }, 'p1');
      try { g.hostStep(1 / 60); } catch (e) { bad.push(p + '／' + rt + '：' + e.message); }
    }
    assert.deepEqual([...new Set(bad)], [], '真人的姿勢不能讓伺服器裁判停掉');
    assert(!o.some(([t]) => t === 'srv-fail'), '不能通知出錯');
    console.log('PASS 真人的每種姿勢（含蹲著舉球）伺服器裁判都照跑');
  }
  {   // 擊掌（2026-12-14）：真人在死球時舉手，電腦隊友要跑過來一起拍；拍完回自己的位置、開打後馬上放下
    const o = [], q = new MatchHost((t, d) => o.push([t, d])), seats = [Array(6).fill(null), Array(6).fill(null)]; seats[0][0] = 'p1';
    q.start({ c: { id: 'test-court', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: 6, seats, rules: { speed: 0.7, count: 6, lv: 3, to: 15 } }); q.stop();
    const g = q.g; g.hostStep(1 / 60); const at = g.vmW(g.vmSide(0) * 4.5, 0);
    q.receive('st', { x: at[0], z: at[1], y: 0, yaw: 0, p: 0 }, 'p1'); g.VM.phase = 'dead'; g.VM.next = null;
    q.receive('emo', { e: 'hi5', s: 'p1', id: 'p1', tm: 0 }, 'p1');
    q.receive('emo', { e: 'hi5', s: 'p1', id: 'ghost', tm: 0 }, 'p1');
    const until = Date.now() + 1100; while (Date.now() < until) { g.hostStep(1 / 60); await new Promise(r => setTimeout(r, 12)); }
    const join = o.filter(([t, d]) => t === 'emo' && d.e === 'hi5').map(([, d]) => d.id);
    assert(join.length >= 2 && join.every(id => g.VM.ai.has(id) && g.VM.team[0].includes(id)), '同隊的電腦要回擊掌：' + join);
    q.receive('emo', { e: 'hi5go', s: 'p1', id: 'p1', m: ['p1', ...join, 'nobody'] }, 'p1');
    const H = g.EMO.hi5.get('p1'); assert.deepEqual([...H.ring].sort(), ['p1', ...join].sort(), '不認得的人不算');
    const me = H.to.get('p1'); q.receive('st', { x: me.x, z: me.z, y: 0, yaw: 0, p: 17 }, 'p1');   // 真人自己走到定位
    while (performance.now() < H.tS + 30) { g.hostStep(1 / 60); await new Promise(r => setTimeout(r, 10)); }
    for (const id of join) { const a = g.VM.ai.get(id), [x, z] = g.vmW(a.x, a.z), t = H.to.get(id), d = Math.hypot(x - t.x, z - t.z); assert(a.hi5To && [15, 17].includes(a.pose) && d < 0.1, '拍的時候已經站好、舉手：' + id + ' 差 ' + d); }
    g.VM.phase = 'rally'; g.hostStep(1 / 60);
    assert(join.every(id => !g.VM.ai.get(id).hi5To && !g.VM.ai.get(id).faceW), '開打後放下手、回去打球');
    console.log('PASS 伺服器的電腦隊友會一起擊掌：' + join.length + ' 個');
  }
  // 伺服器打完一場要送戰績（e: 'result'），大家才拿得到經驗、金幣；全 AI 2 對 2 打到 15 分（直接推進，不等真的時間）
  const out2 = []; const h2 = new MatchHost((t, d) => out2.push([t, d]));
  h2.start({ c: { id: 'test-court', x: 0, z: -2.5, rot: 90 }, sg: -1, six: false, seats: [[null, null], [null, null]], rules: { speed: 1, to: 15, lv: 3 } }); h2.stop();
  for (let n = 0; n < 60 * 60 * 45 && h2.g.VM.on && h2.g.VM.phase !== 'over'; n++) h2.g.hostStep(1 / 60);
  assert.equal(h2.g.VM.phase, 'over', '45 分鐘內要打完');   // 12-26 量 100 場：平常 10 分鐘，一直平手（21：23）會到 18 分以上，不是卡住（最久沒人碰球 2.9 秒）
  const res = out2.find(([t, d]) => t === 'vm' && d.e === 'result'); assert(res, '打完要送戰績');
  assert.equal(Object.keys(res[1].rate).length, 4, '四個人都有評分'); assert(Math.max(...res[1].sc) >= 15);
  console.log('PASS 伺服器打完送戰績：' + res[1].sc.join('：'));
  const beforeSync = out2.length;
  h2.receive('room-match-sync', {}, 'p1');
  assert.equal(out2.length, beforeSync + 1, '裁判停止後仍補送結算');
  assert.deepEqual(out2.at(-1), res, '補送原本的伺服器結果');
  // 1～6 人制都能開賽（2026-11-16 正式站 3～5 人制少了 CourtFormations，開賽失敗、大家卡在沒有裁判的比賽裡）
  for (const count of [1, 3, 4, 5, 6]) {
    const h3 = new MatchHost(() => {}); const seats = [Array(count).fill(null), Array(count).fill(null)]; seats[0][0] = 'p1';
    h3.start({ c: { id: 'test-court', x: 0, z: -2.5, rot: 90 }, sg: -1, six: true, count, seats, rules: { speed: 0.7, count, lv: 3, to: 15 } }); h3.stop();
    for (let n = 0; n < 300; n++) h3.g.hostStep(1 / 60);
    assert.equal(h3.g.VM.team[0].length, count, count + ' 人制開賽');
  }
  console.log('PASS 1～6 人制都能由伺服器開賽');
  {
    const frames = [], guarded = new MatchHost((t, d) => { if (t === 'match-frame') frames.push(d); });
    guarded.start({ c: { id: 'guard', x: 0, z: 0 }, seats: [['p1', null], ['p2', null]], requireFrameAck: true }); guarded.stop();
    const time = guarded.g.VM.t, score = [...guarded.g.VM.sc], deadline = guarded.g.VM.srvDl;
    guarded.frameAcks.set('p1', -Infinity); guarded.frameAcks.set('p2', -Infinity);
    guarded.tick(); guarded.tick();
    guarded.receive('vm', { e: 'srvMiss' }, 'p1');
    assert.equal(guarded.paused, true); assert.equal(guarded.g.VM.t, time); assert.deepEqual(guarded.g.VM.sc, score);
    const f = frames.at(-1); assert(f.paused, '暫停時仍發畫格供玩家重新同步');
    guarded.receive('match-frame-ack', { session: f.session, frame: f.frame }, 'spectator');
    assert.equal(guarded.frameAcks.has('spectator'), false);
    guarded.receive('match-frame-ack', { session: 'wrong', frame: f.frame }, 'p1');
    assert.equal(guarded.frameAcks.get('p1'), -Infinity);
    guarded.frameTimes.set(f.frame, performance.now() - 4000);
    guarded.receive('match-frame-ack', { session: f.session, frame: f.frame }, 'p1');
    assert.equal(guarded.frameAcks.get('p1'), -Infinity, '延遲到達的舊畫格不能恢復比賽');
    guarded.frameTimes.set(f.frame, performance.now());
    guarded.receive('match-frame-ack', { session: f.session, frame: f.frame }, 'p1'); guarded.tick();
    assert(guarded.paused, '所有真人恢復接收後才繼續');
    guarded.pauseAt -= 5000;
    guarded.receive('match-frame-ack', { session: f.session, frame: f.frame }, 'p2'); guarded.tick();
    assert.equal(guarded.paused, false); assert(guarded.g.VM.srvDl >= deadline + 5000, '發球期限補回暫停時間');
    console.log('PASS ranked missing-frame pause, live recovery frames, validated acknowledgements, all-player resume, serve deadline');
  }
  const srvSrc = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8'), hostSrc = fs.readFileSync(path.join(root, 'server/match/host.mjs'), 'utf8');
  assert(srvSrc.includes("t: 'srv-fail'") && hostSrc.includes("this.publish('srv-fail'"), '開賽失敗、比賽途中出錯都要通知大家改回房主電腦');
  assert(fs.readFileSync(path.join(root, 'server/rt/deploy.sh'), 'utf8').includes('js/court-formations.js'), '部署要帶站位程式');
  // 擊球審核（放寬過的門檻）與被拒絕時的記錄
  const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
  for (const s of ["d.at >= now - (d.kind === 'serve' && d.lw ? 2800 : 900)", 'Math.abs(h.at - at) < 150', '< 1.3);', 'd.ball.p[2]) < 4.5', "now - 1100"]) assert(net.includes(s), '審核門檻：' + s);
  assert(hostSrc.includes("this.log('claim rejected')"), '擊球被拒絕要記原因');
  assert.deepEqual(warns.filter(w => w.startsWith('[比賽]')), [], '伺服器裁判不能有任何出錯（含略過的小錯）');
})().catch(e => { console.error(e); process.exit(1); });
