// 12-22 詳細對戰紀錄（帳號經濟線；使用者「站位版」「開始做」）：伺服器裁判每一分記一筆在 MatchHost.pointLog，只留伺服器、不廣播
//   每筆有 set、w、why、kind、by、who、hit、land、pos（全部場上球員、一位小數、球場本地座標）；最多 400 筆；開新一場清空；結算訊息不帶
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const out = [], h = new MatchHost((t, d) => out.push([t, d]), () => {});
  assert.deepEqual(h.pointLog, [], '還沒開賽就有空陣列');
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [[null, null], [null, null]], names: {}, rules: { speed: 0.7, to: 7 } });
  clearInterval(h.timer);
  const step = 1000 / 60, L = h.pointLog;
  for (let i = 0; i < 60 * 60 * 20 && h.running && L.length < 8; i++) { T += step; h.tick(); }
  assert(L.length >= 5, '電腦對打幾分鐘要有好幾分：' + L.length);
  const ids = h.g.VM.team.flat().filter(Boolean), r1 = (v) => Number.isFinite(v) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9;
  for (const e of L) {
    assert([0, 1].includes(e.w), 'w 是 0／1'); assert.equal(e.set, 1); assert(typeof e.why === 'string' && e.why && !/拿下第/.test(e.why), 'why 是原始說明：' + e.why);
    assert(e.how === undefined || ['land', 'cross'].includes(e.how), 'how');
    if (e.by) { assert(ids.includes(e.by), 'by 是場上的人'); assert(e.kind, '有 by 就有 kind'); }
    for (const k of ['hit', 'land']) if (e[k]) { assert(e[k].length === 2 && e[k].every(r1), k + ' 一位小數'); }
    assert(e.land && Math.abs(e.land[0]) < 20 && Math.abs(e.land[1]) < 15, 'land 是本地座標：' + e.land);
    assert.deepEqual(Object.keys(e.pos).sort(), [...ids].sort(), 'pos 有每個場上球員'); for (const q of Object.values(e.pos)) assert(q.every(r1) && Math.abs(q[0]) < 15, 'pos 一位小數、本地座標');
  }
  assert(L.some((e) => e.by), '至少有一分是有人打出來的');
  assert(!out.some(([t, d]) => JSON.stringify(d).includes('"pointLog"') || (d && d.e === 'result' && 'pos' in d)), '不廣播給玩家');
  // 最多 400 筆
  const n0 = L.length; for (let i = 0; i < 500; i++) L.push({}); h.g.VM.pSnap = null; const len = L.length;
  for (let i = 0; i < 60 * 60 * 3 && h.running && h.g.VM.sc[0] + h.g.VM.sc[1] < n0 + 2; i++) { T += step; h.tick(); }
  assert.equal(L.length, len, '超過 400 筆不再加');
  // 開新一場清空
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [[null, null], [null, null]], names: {}, rules: { speed: 0.7 } }); clearInterval(h.timer);
  assert.equal(h.pointLog.length, 0, '新一場清空'); assert.equal(h.g.VM.pointLog, h.pointLog, '同一個陣列');
  h.stop && h.stop();
  console.log(`PASS 詳細對戰紀錄：${n0} 分各一筆（站位、落點、誰打的），只留伺服器、最多 400 筆、新一場清空`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
