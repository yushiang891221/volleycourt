// 12-19 自訂房間邀請好友：房間裡的人（台北大廳連線，在房間中）邀大廳的人 → 對方收到 room-invited；被邀的人密碼房免密碼直接進；
//   不在房間不能邀、對方已在別的房間不能邀、短時間重複邀會擋；沒被邀的人密碼照樣要對；網頁端：比賽頁「房間玩家」有邀請好友、大廳有邀請卡
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');

(async () => {
  const gl = fs.readFileSync(path.join(root, 'js/game-lobby.js'), 'utf8'), lb = fs.readFileSync(path.join(root, 'js/lobby.js'), 'utf8');
  assert.ok(/k:'room-invite',to/.test(gl) && /邀請好友/.test(gl) && /RANKED/.test(gl), '比賽頁要有邀請好友（積分賽不出現）');
  assert.ok(/m\.k==='room-invited'\)roomInvited\(m\)/.test(lb) && /send\(\{k:'join',no:m\.no\}\)/.test(lb), '大廳收到邀請要跳卡、按加入直接進房');
  let WS; try { WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] })); } catch { console.log('（沒有 ws 套件，略過伺服器測試）'); console.log('PASS room invite (網頁端)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'room-invite-')), file = path.join(dir, 'lobby.json'), port = 19930 + Math.floor(Math.random() * 400);
  fs.writeFileSync(file, JSON.stringify({ next: 101, rooms: [], chats: [] }));
  const p = spawn(process.execPath, [path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(port), LOBBY_FILE: file, ALLOW_DEV_TOKEN: '1', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', b => out += b); p.stderr.on('data', b => out += b);
  const conns = [];
  const join = async (id, name) => {
    const ws = new WS(`ws://127.0.0.1:${port}/lobby?id=${id}&token=${'t'.repeat(30)}`, ['volleycourt', 'dev.local.token'], { origin: 'http://localhost' });
    const got = []; ws.on('message', b => got.push(JSON.parse(String(b)))); conns.push(ws);
    await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); });
    ws.send(JSON.stringify({ k: 'hello', name, status: '大廳中' })); await new Promise(r => setTimeout(r, 150));
    const wait = async (f, what) => { const t = Date.now(); while (Date.now() - t < 5000) { const i = got.findIndex(f); if (i >= 0) return got.splice(i, 1)[0]; await new Promise(r => setTimeout(r, 30)); } throw new Error(name + ' 等不到 ' + what + '：' + JSON.stringify(got.slice(-4))); };
    const none = async (f, ms = 600) => { await new Promise(r => setTimeout(r, ms)); assert.ok(!got.some(f), name + ' 不該收到：' + JSON.stringify(got.filter(f))); };
    return { ws, got, wait, none, send: m => ws.send(JSON.stringify(m)) };
  };
  try {
    const t0 = Date.now(); while (!/listening/.test(out) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
    assert.match(out, /listening/, '伺服器沒開起來：' + out);
    const host = await join('inviteHost01', '房主'), fr = await join('inviteFriend1', '好友'), other = await join('inviteOther01', '路人'), busy = await join('inviteBusy001', '忙碌');
    // 不在房間不能邀
    host.send({ k: 'room-invite', to: 'inviteFriend1' }); assert.match((await host.wait(m => m.k === 'error', '錯誤')).reason, /不在這個房間/);
    host.send({ k: 'create', name: '密碼房', mode: '2v2', password: 'abc123' }); const j = await host.wait(m => m.k === 'joined', '開房');
    busy.send({ k: 'create', name: '別的房', mode: '2v2' }); await busy.wait(m => m.k === 'joined', '別人開房');
    // 邀請大廳的好友
    host.send({ k: 'room-invite', to: 'inviteFriend1' });
    assert.equal((await host.wait(m => m.k === 'room-invite-sent', '邀請送出')).name, '好友');
    const inv = await fr.wait(m => m.k === 'room-invited', '被邀請');
    assert.equal(inv.no, j.no); assert.equal(inv.from, '房主'); assert.equal(inv.name, '密碼房');
    await other.none(m => m.k === 'room-invited');
    // 重複邀 → 擋
    host.send({ k: 'room-invite', to: 'inviteFriend1' }); host.send({ k: 'room-invite', to: 'inviteFriend1' });
    assert.match((await host.wait(m => m.k === 'error', '重複邀')).reason, /剛邀請過/);
    // 對方在別的房間 → 不能邀
    host.send({ k: 'room-invite', to: 'inviteBusy001' }); assert.match((await host.wait(m => m.k === 'error', '對方在房間')).reason, /別的房間/);
    // 被邀的人：密碼房免密碼直接進；沒被邀的人：沒密碼進不去
    other.send({ k: 'join', no: j.no }); assert.match((await other.wait(m => m.k === 'error', '沒密碼')).reason, /密碼錯誤/);
    fr.send({ k: 'join', no: j.no }); assert.equal((await fr.wait(m => m.k === 'joined', '被邀的人進房')).no, j.no);
    console.log('PASS room invite：邀大廳好友、對方收到卡、密碼房免密碼、沒被邀照樣要密碼、不在房間／對方在別房／重複邀都擋');
  } finally { for (const c of conns) try { c.close(); } catch (_) {} if (p.exitCode === null && p.signalCode === null) { p.kill(); await new Promise(r => p.once('exit', r)); } fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
