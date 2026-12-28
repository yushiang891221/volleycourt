// 12-14 使用者：同名字的電腦，大廳、載入畫面跟場上長得不一樣 →
//   伺服器第一次送出的開賽資料就要帶 AI 帳號（bids），配對名單（plan.roster）也要帶 bid；網頁三個地方都照帳號做外觀
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  for (const [six, seats, ids] of [[false, [['p1', null], [null, null]], ['ai01', 'ai10', 'ai11']], [true, [['p1', null, null, null, null, null], Array(6).fill(null)], ['ai01', 'ai02', 'ai03', 'ai04', 'ai05', 'ai10', 'ai11', 'ai12', 'ai13', 'ai14', 'ai15']]]) {
    const bots = Object.fromEntries(ids.map((id, i) => [id, { name: '電腦' + i, bid: 'acc' + i, lv: 2 }])), run = rules => {
      const out = [], h = new MatchHost((t, d) => out.push([t, JSON.parse(JSON.stringify(d))])); h.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six, seats, names: { p1: '小明' }, rules: { speed: 0.7, ...rules } }); h.stop();
      return out.find(([t, d]) => t === 'vm' && d.e === 'start')[1];
    };
    assert.deepEqual(run({ bots }).bids, Object.fromEntries(ids.map((id, i) => [id, 'acc' + i])), '第一次送出的開賽資料就有每個電腦的帳號');
    assert.equal(run({}).bids, undefined, '沒有 AI 帳號的房間不帶');
  }
  assert.match(read('server/rt/server.mjs'), /plan\.roster\[slot\] = casual \? \{ bid: b\.id,.*? : \{ bid: b\.id,/);
  assert.match(read('src/gym/shell.html'), /A\.aiLook\(info\.bid \|\|/); assert.match(read('src/gym/game/07-net.js'), /aiLook\(plan\.roster\?\.\[slot\]\?\.bid \|\|/);
  assert.match(read('src/gym/game/13-match-6v6.js'), /VM_BOTS = d\.bids/); assert.match(read('src/gym/game/11-volley-control.js'), /aiLook\(r\.bid\)/);
  console.log('PASS 電腦球員：大廳、載入畫面、場上都照同一個帳號的外觀'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
