// 12-18 維修鎖（server/shared/maint.mjs）：維修前 20 分鐘積分賽停止配對、自訂房照設定算打不打得完、時間過了自動恢復；
//   伺服器、配對、網頁端（比賽頁 srv-maint、大廳倒數）都有接上
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const { createMaint, maxMatchMs, RANKED_LOCK_MS } = await import(pathToFileURL(path.join(root, 'server/shared/maint.mjs')).href);
  const { createRanked } = await import(pathToFileURL(path.join(root, 'server/shared/matchmaker.mjs')).href);
  const MIN = 60e3, AT = Date.parse('2026-12-18T19:00:00+08:00');
  assert.equal(RANKED_LOCK_MS, 20 * MIN, '積分賽維修前 20 分鐘鎖');
  assert.ok(maxMatchMs({ to: 15, bestOf: 1 }) < 17 * MIN && maxMatchMs({ to: 15, bestOf: 1 }) > 12 * MIN, '15 分一局最長約 15 分鐘');
  assert.ok(maxMatchMs({ to: 25, bestOf: 5 }) > 90 * MIN, '25 分五戰三勝要一個半小時以上');
  assert.equal(maxMatchMs({}), maxMatchMs({ to: 25, bestOf: 1 }), '沒給設定照預設 25 分一局');

  let now = AT - 60 * MIN, file = null; const changes = [];
  const M = createMaint({ now: () => now, read: () => { if (file == null) throw new Error('ENOENT'); return file; }, every: 0, onChange: m => changes.push(m) });
  assert.equal(M.info(), null, '沒有設定檔＝沒有維修'); assert.equal(M.rankedLock(), null); assert.equal(M.roomLock({ to: 25, bestOf: 5 }), null);
  file = '壞掉的檔'; M.load(); assert.equal(M.info(), null, '檔案壞掉當沒設定');
  file = JSON.stringify({ at: '2026-12-18T19:00:00+08:00' }); M.load();
  assert.deepEqual(M.info(), { at: AT, lock: AT - 20 * MIN }, '讀到維修時間'); assert.equal(changes.length, 1, '設定改了通知大廳');
  assert.equal(M.rankedLock(), null, '一小時前積分賽照常');
  assert.match(M.roomLock({ to: 25, bestOf: 3 }), /19:00 伺服器維修，這個設定打不完/, '一小時前 25 分三戰兩勝打不完');
  assert.equal(M.roomLock({ to: 25, bestOf: 1 }), null, '一小時前 25 分一局照開');
  now = AT - 21 * MIN; assert.equal(M.rankedLock(), null, '21 分鐘前還能配對');
  now = AT - 19 * MIN; assert.equal(M.rankedLock(), '19:00 伺服器維修，暫停排位', '20 分鐘內暫停排位');
  now = AT - 17 * MIN; assert.equal(M.roomLock({ to: 15, bestOf: 1 }), null, '17 分鐘前 15 分一局還打得完');
  assert.match(M.roomLock({ to: 20, bestOf: 1 }), /請改少一點分數或局數/, '17 分鐘前 20 分一局打不完：請改少');
  now = AT - 5 * MIN; assert.match(M.roomLock({ to: 15, bestOf: 1 }), /維修前打不完一場，維修後再開/, '只剩 5 分鐘什麼都不開');
  now = AT + 1000; assert.equal(M.info(), null, '時間過了自動恢復（新伺服器不用刪檔）'); assert.equal(M.rankedLock(), null); assert.equal(M.roomLock({ to: 25, bestOf: 5 }), null);
  M.load(); assert.deepEqual(changes.at(-1), null, '時間過了也通知大廳收掉倒數');
  { const quiet = []; createMaint({ now: () => AT - MIN, read: () => file, every: 0, onChange: m => quiet.push(m) }); assert.equal(quiet.length, 0, '剛起來第一次讀不通知（避免伺服器還沒準備好就廣播）'); }

  // 配對：鎖住時按開始配對回原因、排隊中的人取消並看到原因、不會配出新場
  let why = null; const sent = [], opened = [];
  const ws = player => ({ meta: { player, name: player, title: '' } }), socks = [ws('pa'), ws('pb'), ws('pc'), ws('pd')];
  const R = createRanked({ send: (w, m) => sent.push([w.meta.player, m]), sockets: () => socks, parties: { partyOf: () => null }, openRoom: m => { opened.push(m); throw new Error('不該開房'); }, locked: () => why });
  R.stop();
  R.handle(socks[0], { k: 'mm-start', mode: '2v2' });
  assert.equal(sent.at(-1)[1].state, 'searching', '沒鎖照常排隊');
  why = '19:00 伺服器維修，暫停排位'; sent.length = 0;
  R.tick();
  assert.deepEqual(sent.filter(x => x[0] === 'pa').map(x => x[1]), [{ k: 'mm-status', state: 'idle', reason: why }], '排隊中的人取消、看到原因');
  assert.equal(R.mm.queue.size, 0, '隊伍清空'); assert.equal(opened.length, 0, '沒有開新場');
  sent.length = 0; R.handle(socks[1], { k: 'mm-start', mode: '6v6' });
  assert.deepEqual(sent, [['pb', { k: 'mm-error', reason: why }]], '鎖住時按開始配對回原因');
  why = null; sent.length = 0; R.handle(socks[1], { k: 'mm-start', mode: '6v6' }); assert.equal(sent.at(-1)[1].state, 'searching', '解鎖後照常');

  // 伺服器、網頁端有接上
  const srv = read('server/rt/server.mjs');
  assert.ok(srv.includes("import { createMaint } from '../shared/maint.mjs';"), '伺服器載入維修鎖');
  assert.ok(/function openRankedRoom\(match, extra = null\) \{[^\n]*\n  if \(!extra\?\.cup\) \{ const why = maint\.rankedLock\(\); if \(why\) throw new Error\(why\); \}/.test(srv), '開積分房（配對、再一起打）先看維修鎖，盃賽不擋');
  assert.ok(srv.includes("locked: () => maint.rankedLock()"), '配對接上維修鎖');
  assert.ok(srv.includes("if (!rk && !hosts.get(name)?.running) { const why = maint.roomLock(m.d && m.d.rules); if (why) {") && srv.includes("t: 'srv-maint', d: { why }"), '自訂房開賽前照設定檢查');
  assert.ok(srv.indexOf('const maint = createMaint(') < srv.indexOf('const ranked = createRanked('), '維修鎖先建好');
  assert.ok(srv.includes("{ const mi = maint.info(); if (mi) this.send(ws, { k: 'maint', maint: mi }); }"), '連上大廳就給維修時間');
  const net = read('src/gym/game/07-net.js');
  assert.ok(/if \(t === 'srv-maint'\) \{ if \(from === 'srv'\) \{ NET\.srvFailed = true;[^\n]*ROOM\.end\(\);/.test(net), '比賽頁收到不開場：退回等待、不改由房主電腦裁判');
  assert.ok(read('js/lobby-client.js').includes("m.k==='maint'"), '大廳收維修時間');
  const banner = read('js/maint-banner.js');
  assert.ok(banner.includes('window.VB_MAINT') && banner.includes("addEventListener('vb-maint'") && !/START = Date\.parse/.test(banner), '倒數照伺服器給的時間，不寫死');
  console.log('verify-maint-lock：通過');
})().catch(e => { console.error(e); process.exit(1); });
