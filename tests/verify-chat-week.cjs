// 大廳聊天每週清空：台灣時間禮拜日 00:00 清空、禮拜六 23:59 不清、伺服器重開照週界線判斷、在線時到點自動清
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const TW = 8 * 3600000;
const tw = (y, mo, d, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) - TW;   // 台灣時間 → 毫秒

(async () => {
  const { chatWeek, nextChatWeek, pruneChats } = await import('file://' + path.join(root, 'server/shared/chat-week.mjs').replace(/\\/g, '/'));
  const satLate = tw(2026, 12, 12, 23, 59), sun0 = tw(2026, 12, 13), lastSun = tw(2026, 12, 6, 0, 0);
  assert.equal(new Date(sun0 + TW).getUTCDay(), 0, '12-13 應該是禮拜日');
  // 週界線
  assert.equal(chatWeek(satLate), chatWeek(lastSun), '禮拜六 23:59 跟上個禮拜日同一週');
  assert.equal(chatWeek(sun0 - 1), chatWeek(satLate));
  assert.equal(chatWeek(sun0), chatWeek(satLate) + 1, '禮拜日 00:00 換新的一週');
  assert.equal(chatWeek(lastSun - 1), chatWeek(lastSun) - 1);
  assert.equal(nextChatWeek(satLate), sun0); assert.equal(nextChatWeek(lastSun), sun0); assert.equal(nextChatWeek(sun0), sun0 + 7 * 86400000);
  // UTC 禮拜六 16:00＝台灣禮拜日 00:00（不是照 UTC 換週）
  assert.equal(chatWeek(Date.UTC(2026, 11, 12, 16)), chatWeek(sun0));
  // 清除
  const mk = at => ({ id: 'a', name: 'x', text: String(at), at });
  let d = { chats: [mk(tw(2026, 12, 5, 22)), mk(lastSun), mk(tw(2026, 12, 10, 12))] };
  assert.equal(pruneChats(d, satLate), true); assert.deepEqual(d.chats.map(c => c.at), [lastSun, tw(2026, 12, 10, 12)], '禮拜六 23:59 只丟上週、本週留著');
  assert.equal(pruneChats(d, satLate), false, '沒東西可丟就不算變動');
  assert.equal(pruneChats(d, sun0), true); assert.deepEqual(d.chats, [], '禮拜日 00:00 全部清空');
  d = {}; pruneChats(d, sun0); assert.deepEqual(d.chats, []);

  // 真的開伺服器：重開時照週界線判斷、在線時到點自動清
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-week-'));
  const pre = path.join(dir, 'fake-now.mjs');
  fs.writeFileSync(pre, 'const T = Number(process.env.FAKE_NOW), real = Date.now, base = real(); Date.now = () => T + (real() - base);\n');
  const file = path.join(dir, 'lobby.json');
  const chats = [mk(tw(2026, 12, 5, 23, 59)), mk(tw(2026, 12, 6, 0, 0)), mk(tw(2026, 12, 12, 23, 58))];
  let port = 18930 + Math.floor(Math.random() * 500);
  const run = async (now, ms) => {
    fs.writeFileSync(file, JSON.stringify({ next: 101, rooms: [], chats }));
    const p = spawn(process.execPath, ['--import', 'file://' + pre.replace(/\\/g, '/'), path.join(root, 'server/rt/server.mjs')],
      { env: { ...process.env, PORT: String(port++), LOBBY_FILE: file, FAKE_NOW: String(now), SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; p.stdout.on('data', b => out += b); p.stderr.on('data', b => out += b);
    const t0 = Date.now(); while (!/listening/.test(out) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
    assert.match(out, /listening/, '伺服器沒開起來：' + out);
    await new Promise(r => setTimeout(r, ms));
    p.kill(); await new Promise(r => p.once('exit', r));
    return JSON.parse(fs.readFileSync(file, 'utf8')).chats.map(c => c.at);
  };
  // 12-17 修檢查：12-07 起大廳存檔改成延後 2 秒寫（提交 1e9ff4a，server.mjs save()→writeNow），收到 SIGTERM 才馬上寫。
  //   Windows 的 kill 是直接結束、不會跑 SIGTERM，等 0.3 秒就關掉會讀到還沒寫的舊檔 → 等到延後存檔寫完再關（Linux／Windows 都一樣）
  const SAVE = 2000 + 400;
  try {
    assert.deepEqual(await run(tw(2026, 12, 12, 23, 59), SAVE), [tw(2026, 12, 6), tw(2026, 12, 12, 23, 58)], '禮拜六 23:59 重開：上週丟掉、本週留著');
    assert.deepEqual(await run(sun0, SAVE), [], '禮拜日 00:00 重開：全部清空');
    assert.deepEqual(await run(tw(2026, 12, 13, 18), SAVE), [], '禮拜日晚上重開：上週的不能留');
    assert.deepEqual(await run(tw(2026, 12, 12, 23, 59, 59) + 200, 800 + SAVE), [], '開著跨過禮拜日 00:00 會自動清空');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  // 跨週時重送 state 給在線玩家（網頁收到 state 會把聊天列表整個換掉）
  const src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  assert.ok(/freshWeek\(now = Date\.now\(\)\) \{\s*if \(!pruneChats[^\n]*\n[^\n]*this\.castState\(\)/.test(src) && /castState\(\) \{ this\.cast\(\{ k: 'state'/.test(src), '跨週要重送 state 給在線玩家');
  console.log('PASS chat week reset');
})().catch(e => { console.error(e); process.exit(1); });
