// 12-29 訊息壓縮當場做（server/shared/ws-sync-zlib.mjs）：壓出來的位元組要跟套件原本的一模一樣；真的連線收送、順序、分段、超大、壞資料都要照舊
import assert from 'node:assert/strict'; import path from 'node:path'; import net from 'node:net'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const req = createRequire(new URL('../server/rt/server.mjs', import.meta.url)), ws = req('ws'), P = req(path.join(path.dirname(req.resolve('ws')), 'lib/permessage-deflate.js'));
const OPT = { threshold: 512, serverMaxWindowBits: 13, zlibDeflateOptions: { level: 6, memLevel: 7 }, serverNoContextTakeover: false }, old = { c: P.prototype.compress, d: P.prototype.decompress };
const msgs = Array.from({ length: 120 }, (_, i) => JSON.stringify({ k: 'm', t: 'match-frame', d: { frame: i, ai: Array.from({ length: i % 14 }, (_, j) => ['ai' + j, +(Math.sin(i * j) * 9).toFixed(2), +(i / 7).toFixed(2), '排球']) } }));
msgs.push('x'.repeat(200000), JSON.stringify(Array.from({ length: 30000 }, (_, i) => i * 7919 % 10007)), '尾');   // 空訊息不比位元組（套件原本直接壓空的會不回來；台北 512 以下本來就不壓），下面真的連線會送
const make = isServer => { const p = new P({ ...OPT, isServer, maxPayload: 1 << 20 }); p.params = { server_max_window_bits: 13 }; return p; }, call = (p, k, b) => new Promise((ok, no) => p[k](b, true, (e, r) => (e ? no(e) : ok(Buffer.from(r)))));
const all = async () => { const s = make(true), c = make(false), out = []; for (const m of msgs) { const z = await call(s, 'compress', Buffer.from(m)); out.push(z); assert.equal((await call(c, 'decompress', z)).toString(), m); } s.cleanup(); c.cleanup(); return out; };
const a = await all(), { installSyncZlib } = await import('../server/shared/ws-sync-zlib.mjs');
assert.equal(installSyncZlib(() => {}), true, '這個 Node 版本要裝得起來'); assert.notEqual(P.prototype.compress, old.c);
const b = await all(); a.forEach((x, i) => assert(x.equals(b[i]), `第 ${i} 則壓出來要一樣`)); console.log('PASS 壓出來的內容跟套件原本一模一樣：' + a.length + ' 則');

const wss = new ws.WebSocketServer({ port: 0, host: '127.0.0.1', perMessageDeflate: OPT, maxPayload: 32768 }); await new Promise(r => wss.on('listening', r)); const port = wss.address().port;
wss.on('connection', s => { s.on('error', () => {}); s.on('message', (m, bin) => s.send(m, { binary: bin })); });
const open = o => new Promise(ok => { const c = new ws.WebSocket(`ws://127.0.0.1:${port}`, o); c.on('error', e => { if (c.readyState === 0) throw e; }); c.on('open', () => ok(c)); });
const closed = c => new Promise(ok => c.on('close', ok));
for (const [name, o] of [['每則都壓', { perMessageDeflate: { threshold: 0 } }], ['不記前文', { perMessageDeflate: { threshold: 0, clientNoContextTakeover: true } }], ['不壓', { perMessageDeflate: false }]]) {
  const c = await open(o), got = [], want = [...msgs.filter(m => m.length < 20000), '', '空的後面'], done = new Promise(ok => c.on('message', m => { got.push(m.toString()); if (got.length === want.length + 1) ok(); }));
  c._socket.cork(); want.forEach(m => c.send(m)); c.send('分段一', { fin: false }); c.send('分段二', { fin: true }); c._socket.uncork();   // 一次全部送到：順序不能亂、不能漏
  await done; assert.deepEqual(got, [...want, '分段一分段二']); c.close(); await closed(c); console.log('PASS 真的連線：' + name);
}
{ const c = await open({ perMessageDeflate: { threshold: 0 } }), e = closed(c); c.send('x'.repeat(200000)); assert.equal(await e, 1009, '解開太大要斷'); console.log('PASS 解開超過上限就斷線（壓縮炸彈）'); }
{ // 壞的壓縮資料：只斷那一條，別人不受影響
  const good = await open({ perMessageDeflate: { threshold: 0 } }), s = net.connect(port, '127.0.0.1'); s.on('error', () => {});
  s.write(`GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Extensions: permessage-deflate\r\n\r\n`); await new Promise(r => s.once('data', r));
  const back = new Promise(r => s.once('data', r)); s.write(Buffer.from([0xc1, 0x84, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff])); const f = await back; assert.equal(f[0], 0x88); assert.equal(f.readUInt16BE(2), 1007); s.destroy();
  const r = new Promise(ok => good.once('message', m => ok(m.toString()))); good.send('還在'); assert.equal(await r, '還在'); good.terminate(); console.log('PASS 壞資料只斷那一條');
}
for (let i = 0; i < 40; i++) { const c = await open({ perMessageDeflate: { threshold: 0 } }); for (let k = 0; k < 20; k++) c.send(msgs[k + 20]); c.terminate(); }   // 傳到一半斷線
await new Promise(r => setTimeout(r, 200)); assert.equal(wss.clients.size, 0); console.log('PASS 傳到一半斷線不出錯、都有收掉'); wss.close();
