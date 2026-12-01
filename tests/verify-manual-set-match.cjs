// Q／E 舉球的比賽版：用真正的伺服器裁判（server/match）走一遍「真人舉球員送擊球請求 → 裁判判斷給誰 → 電腦隊友打」
// 1. 快攻（球往上升）：請求帶著「給誰」，判給已經起跳的中間手，而且他真的打得到（以前照球掉到 2.8 m 的地方找，會判給別人）
// 1b. 中間手假跑起跳、球舉去 4 號位：從他旁邊經過也不會被他搶走；亂填「給誰」（對面的人、後排、自己）不理
// 2. 4 號位高球：判給前排離落點最近的人，不是沒跳的中間手，而且打得到
// 3. 3 號位高球：電腦中間手打時間差
// 4. 擊球請求帶著持球：裁判吹犯規、對方得分
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let now = 1e5; performance.now = () => now;   // 固定時鐘：每一步 1/60 秒
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  function match(seed) {   // 開一場 6 對 6（p1 是左隊舉球員，其他都是電腦），打到來回球，再擺成「隊友剛傳好、輪到 p1 舉」
    const out = [], h = new MatchHost((t, d) => out.push([t, d])), g = h.g; g.GAME_RNG.s = seed;
    h.start({ c: { id: 'test-court', x: 0, z: -2.5, rot: 90 }, sg: -1, six: true, seats: [['p1', null, null, null, null, null], Array(6).fill(null)], rules: { speed: 0.7, lv: 3 } });
    h.stop();
    const step = () => { now += 1000 / 60; g.hostStep(1 / 60); };
    for (let i = 0; i < 60 * 20 && !(g.VM.phase === 'rally' && g.VM.ball); i++) step();
    if (g.VM.phase !== 'rally' || !g.VM.ball) return null;   // 輪到真人發球：換一個種子
    const VM = g.VM, c = VM.c, r = c.rot * Math.PI / 180, W = (x, z) => [c.x + x * Math.cos(r) + z * Math.sin(r), c.z - x * Math.sin(r) + z * Math.cos(r)];
    const mates = VM.team[0].filter(id => id !== 'p1').map(id => VM.ai.get(id)), sd = Math.sign(mates[0].x);
    const idx = id => VM.rot[0].indexOf(id), front = id => idx(id) >= 1 && idx(id) <= 3;
    const mb = mates.find(a => VM.role[a.id] === 'MB' && front(a.id)), passer = mates.find(a => !front(a.id));
    assert(mb && passer, '前排有中間手、後排有人傳球');
    const hand = [sd * 1.5, -sd * 1.0], [hx, hz] = W(...hand), b = VM.ball;
    b.m.position.set(hx, 1.95, hz); b.v.set(0, -3, 0); b.acc = null; b.float = null; b.floorHit = null; b.rest = 0; b.mine = false; b.lk = 'bump'; b.setFault = null;
    Object.assign(VM.touch, { team: 0, n: 1, last: passer.id, serve: false, block: false });
    VM.poss = [{ stage: 1, passer: passer.id, setter: 'p1', attacker: null, qk: null, grade: 'A' }, null];
    const spread = { 1: [1.6, -3.0], 2: [1.8, 0.3], 3: [2.6, 3.2], 4: [5.5, 3], 5: [6, 0], 0: [5.5, -3] };
    for (const a of mates) { const [d, z] = spread[idx(a.id)]; Object.assign(a, { x: sd * d, z: sd * z, y: 0, vx: 0, vz: 0, vy: 0, swingT: 0, appr: false, run: false, blk: null, tdFake: false }); }
    let sent = 0;
    const here = () => h.receive('st', { tm: now / 1000, x: hx, z: hz, y: 0, yaw: 0, p: 20, n: '小明' }, 'p1');
    here(); now += 20; here();
    assert(g.NET.peers.get('p1')?.last, '裁判收到真人的位置');
    const step2 = () => { if (++sent % 6 === 0) here(); step(); };
    const w = VM.wire; w.history.length = 0; w.history.push({ at: now, seq: w.order.seq, p: b.m.position.toArray(), floor: false });
    const claim = (v, sf = null, to = undefined) => {
      const req = { session: w.session, round: w.order.round, base: w.order.seq, id: 900 + out.length, at: now, kind: 'set', quality: 0.95, ball: { p: b.m.position.toArray(), v, q: [0, 0, 0, 1], sf }, ...(to === undefined ? {} : { to }) };
      h.receive('match-claim', req, 'p1');
      const ack = out.filter(([t]) => t === 'match-ack').at(-1); assert(ack && ack[1].id === req.id && ack[1].accepted, '裁判收下這一下');
    };
    const to = (d, z, y, T) => { const [x, zz] = W(sd * d, sd * z), p = b.m.position; return [(x - p.x) / T, (y - p.y) / T + 4.9 * T, (zz - p.z) / T]; };
    const hitter = () => { for (let i = 0; i < 60 * 4; i++) { step2(); if (VM.phase !== 'rally') return null; if (VM.touch.team !== 0 || VM.touch.n !== 2) return VM.touch.last; } return null; };
    return { g, h, VM, sd, mb, mates, front, claim, to, hitter, out, idx };
  }
  const fresh = () => { for (let s = 1; s < 40; s++) { const m = match(s * 7919); if (m) return m; } throw Error('開不出來回球'); };

  {
    const m = fresh();
    Object.assign(m.mb, { x: m.sd * 1.15, z: m.sd * 0.1, y: 0.45, vy: 2.4, pose: 5 });
    const wing = m.mates.find(a => m.idx(a.id) === 3); Object.assign(wing, { x: m.sd * 1.9, z: m.sd * 2.3 });   // 4 號位攻擊手也跑進來了：球掉到 2.8 m 的地方離他比較近，舊算法會判給他
    const v = m.to(1.05, 0.1, 3.05, 0.3); assert(v[1] - 9.8 * 0.3 > 0, '經過他手邊時球還在上升');
    m.claim(v, null, m.mb.id);
    assert.equal(m.VM.poss[0].stage, 2); assert.equal(m.VM.poss[0].setter, 'p1');
    assert.equal(m.VM.poss[0].attacker, m.mb.id, '快攻判給起跳的中間手');
    assert.equal(m.hitter(), m.mb.id, '中間手真的打到快攻');
    console.log('PASS 快攻：裁判判給舉球員瞄的中間手，而且打得到');
  }
  for (const T of [0.75, 1.0, 1.35]) {   // 平球、一般球、高球都會從假跑的中間手旁邊經過
    const m = fresh();
    Object.assign(m.mb, { x: m.sd * 1.4, z: m.sd * -0.1, y: 0.45, vy: 2.4, pose: 5 });
    m.claim(m.to(1.0, 3.3, 2.95, T));
    const id = m.VM.poss[0].attacker; assert(id && id !== m.mb.id, `飛 ${T} 秒：假跑的中間手不能搶走 4 號位的球`);
    const by = m.hitter(); assert.notEqual(by, m.mb.id, `飛 ${T} 秒：打球的人不是假跑的中間手`); if (T > 0.9) assert.equal(by, id);
  }
  {
    const m = fresh(), back = m.mates.find(a => !m.front(a.id)), opp = m.VM.team[1][0];
    for (const to of [opp, back.id, 'p1', 'nobody', 123, 'x'.repeat(200)]) {
      const k = fresh(), real = to === opp ? k.VM.team[1][0] : to === back.id ? k.mates.find(a => !k.front(a.id)).id : to;
      k.claim(k.to(1.0, 3.3, 2.95, 1.35), null, real);
      const id = k.VM.poss[0].attacker; assert(id && id !== real && k.front(id) && id !== k.mb.id, `亂填給誰（${String(real).slice(0, 10)}）不理`);
    }
    console.log('PASS 中間手假跑時 4 號位的球（平、一般、高）不會被搶走；亂填「給誰」不理');
  }
  {
    const m = fresh();
    m.claim(m.to(1.0, 3.3, 2.95, 1.35));
    const id = m.VM.poss[0].attacker; assert(id && id !== m.mb.id && m.front(id), '4 號位高球判給前排、不是中間手');
    assert(!m.VM.poss[0].td); assert.equal(m.hitter(), id, '4 號位打得到');
    console.log('PASS 4 號位高球：判給 ' + m.VM.role[id] + '，而且打得到');
  }
  {
    const m = fresh();
    m.claim(m.to(1.0, 0, 2.95, 1.3));
    assert.equal(m.VM.poss[0].attacker, m.mb.id); assert.equal(m.VM.poss[0].td, true, '3 號位高球＝時間差');
    console.log('PASS 3 號位高球：電腦中間手打時間差');
  }
  {
    const m = fresh(), before = [...m.VM.sc];
    m.claim(m.to(1.0, 3.3, 2.95, 1.35), 'held');
    for (let i = 0; i < 60 * 2 && m.VM.phase === 'rally'; i++) m.hitter();
    assert.notEqual(m.VM.phase, 'rally', '持球要停止這一球'); assert.equal(m.VM.sc[1], before[1] + 1); assert.equal(m.VM.sc[0], before[0]);
    console.log('PASS 擊球請求帶著持球：裁判吹犯規、對方得分');
  }
  {   // 網頁那邊：擊球請求真的帶著「快攻給誰」，一般舉球、別的動作不帶
    const fs = require('node:fs'), vm = require('node:vm'), gym = fs.readFileSync(path.join(root, 'gym.html'), 'utf8');
    const at = gym.indexOf('function vmWireHit('), lines = gym.slice(at).split('\n'); let src = '';
    for (let n = 1; n < lines.length && !src; n++) { const t = lines.slice(0, n).join('\n'); try { new vm.Script(t); src = t; } catch (e) { /* 還沒完整 */ } }
    const send = (kind, setTo) => {
      const out = [], c = { VM: { wire: { session: 's', order: { round: 1, seq: 4 }, serial: 0, offset: 0, pending: null } }, NET: { tx: { publish: (t, d) => out.push([t, d]) } }, walk: {}, performance: { now: () => 5 }, vmTeamOf: () => 0, vmMe: () => 'me', vmWireBall: () => ({ p: [0, 0, 0] }) };
      vm.runInNewContext(src + ';vmWireHit(b, kind, 1)', Object.assign(c, { b: { setTo }, kind })); return out;
    };
    const q = send('set', 'ai02'); assert.equal(q.length, 1, '還是只送一則訊息'); assert.equal(q[0][0], 'match-claim'); assert.equal(q[0][1].to, 'ai02');
    assert(!('to' in send('set', null)[0][1])); assert(!('to' in send('spike', 'ai02')[0][1]));
    console.log('PASS 擊球請求只有快攻才多帶「給誰」，不多送訊息');
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
