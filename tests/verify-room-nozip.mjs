// 12-29 使用者「今天晚上延遲超重」：比賽訊息送出不壓縮（壓縮排隊會讓來回延遲跳到半秒），大廳照舊壓；/etc/volleycourt/deflate.json 可以不重開就切回壓縮
//   真的開伺服器，直接看收到的封包有沒有「壓縮」那個記號（RSV1）
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WS = createRequire(path.join(root, 'server/x.js'))('ws'), PORT = 19500 + process.pid % 400, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-')), ZIP = path.join(tmp, 'deflate.json'), wait = ms => new Promise(r => setTimeout(r, ms));
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `globalThis.fetch = async (u, o) => { if (!String(u).includes('/auth/v1/user')) throw new Error('不連外'); const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return { ok: true, json: async () => ({ id: p.sub, identities: [{ provider: 'google' }] }) }; };`);
let src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8'); assert.ok(src.includes('setInterval(readZip, 20000)')); const file = path.join(root, 'server/rt/_zip-test.mjs'); fs.writeFileSync(file, src.replace('setInterval(readZip, 20000)', 'setInterval(readZip, 200)'));   // 等 20 秒太久，檢查時改 0.2 秒
const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), MAINT_FILE: path.join(tmp, 'none.json'), DEFLATE_FILE: ZIP }; for (const k of Object.keys(env)) if (/SUPABASE|KEY|DEV_TOKEN/i.test(k)) delete env[k];
let log = ''; const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/_zip-test.mjs'], { cwd: root, env }); srv.stdout.on('data', b => log += b); srv.stderr.on('data', b => log += b);
const tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
const open = (url, who) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}${url}`, ['volleycourt', tok(who)], { origin: 'http://localhost', perMessageDeflate: { threshold: 0 } }), c = { ws, got: [], zip: [], plain: [] }; ws.on('error', no);
  ws.on('open', () => { const r = ws._receiver, f = r.getInfo; r.getInfo = function (cb) { f.call(this, cb); if (this._opcode === 1 || this._opcode === 0) c[this._compressed ? 'zip' : 'plain'].push(1); }; ok(c); }); ws.on('message', m => c.got.push(String(m))); });
try {
  for (let i = 0; i < 100 && !log.includes('listening'); i++) await wait(100); assert.ok(log.includes('listening'), log); assert.ok(log.includes('訊息壓縮當場做'), log);
  const a = await open('/room/AAA?id=pa1&b=1', 1), b = await open('/room/AAA?id=pb1&b=1', 2); for (const c of [a, b]) c.ws.send(JSON.stringify({ k: 'enter', d: { n: '球員' } })); await wait(200);
  a.ws.send(JSON.stringify({ k: 'm', t: 'srv-start', d: { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: 6, seats: [['pa1', null, null, null, null, null], ['pb1', null, null, null, null, null]], names: {}, rules: { speed: .7, count: 6, lv: 2, to: 15 } } }));
  await wait(1500); const big = c => c.got.filter(m => m.length > 600).length;
  assert.ok(a.got.some(m => m.includes('match-frame')), '比賽有在跑'); assert.ok(big(a) > 3, JSON.stringify(a.got.map(m => m.length))); assert.equal(a.zip.length, 0, '沒有設定檔：比賽一則都不壓'); assert.ok(a.plain.length > 10); assert.match(a.ws.extensions, /permessage-deflate/, '瀏覽器送上來的照舊可以壓'); console.log('PASS 比賽訊息不壓縮：' + a.plain.length + ' 則');
  const L = await open('/lobby?id=lobbyuser1&token=' + 'x'.repeat(30), 3); await wait(500); assert.ok(L.got.length, '大廳有回'); assert.ok(L.zip.length > 0 && L.plain.length === 0, '大廳照舊壓縮'); console.log('PASS 大廳照舊壓縮');
  fs.writeFileSync(ZIP, '{"room":1}'); await wait(500); a.zip.length = a.plain.length = 0; await wait(1000); assert.ok(a.zip.length > 3, '放檔案就改回壓縮，不用重開'); assert.ok(a.plain.length > 0, '小的不壓'); assert.ok(a.got.every(m => m === 'pong' || JSON.parse(m)), '內容都解得開');
  fs.writeFileSync(ZIP, '{壞'); await wait(500); a.zip.length = a.plain.length = 0; await wait(500); assert.equal(a.zip.length, 0, '寫壞了＝不壓'); assert.ok(a.plain.length > 3); console.log('PASS 設定檔即時切換、寫壞了也不會出事');
  assert.equal(srv.exitCode, null, log);
} finally { srv.kill(); fs.rmSync(file, { force: true }); await wait(200); fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(0);
