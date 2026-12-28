// 12-28 使用者「就是不是積分但也是用匹配的方式」「沒人就補電腦」「還是只做4VS4的一般模式」：4 對 4 一般模式
//   前半：配對規則（假時鐘）；後半真的開 server/rt/server.mjs：兩人組隊＋一個人排進同一場、電腦補滿、開打、一個人離開其他人照打、打完不加減分
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), wait = ms => new Promise(r => setTimeout(r, ms));
const M = await import(pathToFileURL(path.join(root, 'server/shared/matchmaker.mjs')).href);
{
  let t = Date.UTC(2026, 11, 22, 2); const mk = () => M.createMatchmaker({ now: () => t }), step = (mm, s) => { const o = []; for (let i = 0; i < s; i++) { t += 1000; o.push(...mm.tick()); } return o; };   // 離峰：25 秒補電腦
  const ppl = (tag, n, rating = 1500) => Array.from({ length: n }, (_, i) => ({ player: tag + i, name: tag + i, rating, placed: 9 })), H = m => m.teams.map(x => x.length).sort().join();
  let mm = mk(); for (let i = 0; i < 8; i++) mm.add({ key: 's' + i, mode: '4v4', players: ppl('s' + i, 1) });
  let m = step(mm, 1); assert.equal(m.length, 1); assert.equal(m[0].n, 4); assert.deepEqual(m[0].ai, [0, 0], '八個真人馬上開');
  mm = mk(); mm.add({ key: 'a', mode: '4v4', players: ppl('a', 1) }); assert.equal(step(mm, 24).length, 0, '還沒 25 秒先等'); m = step(mm, 1); assert.deepEqual(m[0].ai, [3, 4], '沒人就補電腦');
  for (const [parts, want] of [[[1, 1], '1,1'], [[2, 1], '1,2'], [[3, 1, 1], '2,3'], [[4, 2, 1], '3,4'], [[1, 1, 1, 1], '2,2'], [[4, 1], '0,4']]) {   // 真人平均分兩邊，最多差 1 個；4 個一隊對 1 個差太多，就各打各的
    mm = mk(); parts.forEach((n, i) => mm.add({ key: 'k' + i, mode: '4v4', players: ppl('k' + i, n) })); m = step(mm, 25); assert.equal(H(m[0]), want, parts.join('+'));
  }
  mm = mk(); mm.add({ key: 'a', mode: '4v4', players: ppl('a', 1) }); mm.add({ key: 'b', mode: '6v6', players: ppl('b', 1) }); m = step(mm, 25); assert.ok(m.every(x => x.teams.flat().length === 1), '不跟積分賽的人配在一起');
  const plan = M.planFor({ mode: '4v4', n: 4, lv: 2, teams: [ppl('a', 2, 3000), ppl('b', 1, 3000)] }); assert.equal(plan.count, 4); assert.equal(plan.casual, 1); assert.equal(plan.picks.length, 8);
  assert.ok(!/3000|placed|tier/.test(JSON.stringify(plan)), '名單不帶分數'); assert.equal(M.planFor({ mode: '2v2', n: 2, lv: 2, teams: [ppl('a', 1), []] }).casual, undefined);
  // 實力：沒打過＝500；兩個模式照場數平均；一般模式輸贏慢慢修正；不動積分
  assert.equal(M.casualRating(null, null, null).rating, 500); assert.equal(M.casualRating({ rating: 3000, games: 30, wins: 9 }, { rating: 1000, games: 10, wins: 2 }, null).rating, 2500);
  const book = {}; for (let i = 0; i < 3; i++) M.casualAfter(book, 'x', false); assert.deepEqual([book.x.g, book.x.w, book.x.l, book.x.d], [3, 0, 3, -180]); assert.equal(M.casualRating({ rating: 3000, games: 30, wins: 9 }, null, book.x).rating, 2820); M.casualAfter(book, 'x', true); assert.equal(book.x.l, 0);
  console.log('通過 配對、名單、實力');
}
const PORT = 18500 + process.pid % 400, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'casual-')); let WS; try { WS = createRequire(path.join(root, 'server/x.js'))('ws'); } catch { console.log('（沒有 server 的套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = f(); if (v) return v; await wait(30); } throw new Error('等不到：' + what); };
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `const J = d => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) });
const real = Date.now; let skip = 0; process.on('message', ms => { skip += ms; }); Date.now = () => real() + skip;   // 排隊 25／60 秒用跳的
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('/auth/v1/user')) { const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return J({ id: p.sub, identities: [{ provider: 'google' }] }); }
  if (u.includes('ranked_bots?')) return J(Array.from({ length: 30 }, (_, i) => ({ id: 'bot' + i, name: '電腦' + i, skill: 2 })));
  const fn = u.split('/rpc/')[1]; console.log('[假資料庫]', fn || u.split('/rest/v1/')[1], o?.method || 'GET'); return J([]); };`);
const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), CUPROOM_FILE: path.join(tmp, 'c.json'), MAINT_FILE: path.join(tmp, 'none.json'), FOUR_FILE: path.join(tmp, 'four.json'), SUPABASE_URL: 'http://fake.test', SUPABASE_SERVICE_ROLE_KEY: 'fake', SUPABASE_ANON_KEY: 'fake' };
let log = ''; const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); for (const s of [srv.stdout, srv.stderr]) s.on('data', b => { log += b; });
const all = [], open = (url, n) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}/${url}`, ['volleycourt', tok(n)], { origin: 'http://localhost' }), c = { ws, got: [], send: m => ws.send(JSON.stringify(m)), last: k => c.got.filter(m => m.k === k).at(-1), msg: t => c.got.filter(m => m.t === t).at(-1)?.d }; all.push(ws); ws.on('error', no); ws.on('open', () => ok(c)); ws.on('message', b => { const s = String(b); if (s !== 'pong') try { c.got.push(JSON.parse(s)); } catch { /* 不是 JSON */ } }); });
const lobby = async (n, v4 = 1) => { const c = await open(`lobby?id=lobby-user-${n}&token=token-000000000000000000-${n}&pd=1`, n); await until(() => c.last('state'), '大廳'); c.send({ k: 'hello', name: '球員' + n, status: '大廳中', ...(v4 ? { v4 } : {}) }); await until(() => c.last('rating'), '分數讀好'); return c; };
try {
  await until(() => log.includes('listening') && log.includes('個 AI 帳號'), '伺服器開好');
  const [a, b, c] = await Promise.all([1, 2, 3].map(lobby)); assert.equal(a.last('state').c4, 1, '網頁看這個旗標才顯示入口');
  a.send({ k: 'party-mode', mode: '4v4' }); a.send({ k: 'party-link', mode: '4v4' }); const link = await until(() => a.got.find(m => m.code && /^party/.test(m.k)), '隊伍代碼'); b.send({ k: 'party-join-code', code: link.code });
  const pt = await until(() => { const p = a.last('party'); return p?.members?.length === 2 && p; }, '兩人一隊'); assert.equal(pt.mode, '4v4'); assert.equal(pt.max, 4); assert.ok(pt.members.every(m => m.rating == null), '隊伍名單不帶分數');
  const o = await lobby(4, 0), says = (x, re) => until(() => x.got.some(m => m.k === 'party-error' && re.test(m.reason)), re); o.send({ k: 'party-join-code', code: link.code }); await says(o, /^重新整理網頁後/);   // 舊網頁：加入、被邀都擋
  a.send({ k: 'party-invite', to: 'lobby-user-4' }); await says(a, /^對方要重新整理/); assert.ok(!o.last('party-invited') && a.last('party').members.length === 2);
  a.send({ k: 'mm-mates', mode: '4v4', n: 2 }); const mates = await until(() => a.last('mm-mates'), '電腦隊友'); assert.equal(mates.mates.length, 2); assert.ok(mates.mates.every(x => x.rating === undefined && x.name));
  a.send({ k: 'mm-start', mode: '4v4' }); c.send({ k: 'mm-start', mode: '4v4' }); await until(() => c.last('mm-status')?.state === 'searching', '排隊中'); srv.send(61e3);
  const inv = await Promise.all([a, b, c].map(x => until(() => x.last('mm-found'), '配到'))), room = inv[0].room, plan = inv[0].plan;
  assert.ok(inv.every(x => x.room === room && x.mode === '4v4'), '三個人同一場'); assert.equal(plan.count, 4); assert.equal(plan.casual, 1); assert.equal(plan.roster.filter(x => x.bot).length, 5, '電腦補滿 8 人'); assert.ok(plan.roster.every(x => x.rating === undefined && x.tier === undefined), '名單不寫分數');
  const side = m => Math.floor(plan.picks.indexOf(m.me) / 4); assert.equal(side(inv[0]), side(inv[1]), '隊友同一邊'); assert.notEqual(side(inv[0]), side(inv[2]));
  const R = await Promise.all(inv.map((m, i) => open(`room/${room}?id=${m.me}`, i + 1))); for (const r of R) r.send({ k: 'p', a: 'enter', d: { n: '球員' } });
  R[0].send({ k: 'm', t: 'srv-start', d: { c: { id: 'c1', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, seats: [plan.picks.slice(0, 4), plan.picks.slice(4)], names: {}, frameAck: 1, rules: { count: 2 } } });
  const st = await until(() => R[1].got.find(m => m.t === 'vm' && m.d?.e === 'start')?.d, '開打'); assert.deepEqual(st.team.map(x => x.length), [4, 4], '4 對 4，不信網頁送來的人數');
  const acks = setInterval(() => { for (const r of R) if (r.ws.readyState === 1) r.send({ k: 'm', t: 'match-frame-ack', d: {} }); }, 300);
  R[2].send({ k: 'm', t: 'rk-quit', d: {} }); await until(() => log.includes('主動離開，電腦代打'), '離開換電腦'); R[2].send({ k: 'm', t: 'room-match-sync', d: {} }); await wait(400); assert.ok(!R[0].got.some(m => m.t === 'vm' && m.d?.e === 'unsub'), '自己離開的：斷線前要資料也不換回本人'); R[2].ws.close(1000); const n0 = R[0].got.length; await wait(1500); assert.ok(R[0].got.length > n0 + 5, '其他人照打'); assert.ok(!R[0].msg('ranked-result') && !log.includes('棄權'), '不判輸');
  const c2 = await lobby(3); await wait(400); assert.ok(!c2.last('rk-active') && !c2.last('mm-found'), '自己離開的不會被拉回去');
  // 單獨關掉 4 對 4：入口旗標收起來、排隊中的取消、不能再排；別的模式照常；打到一半的照打
  const e = await lobby(5), f = await lobby(6); e.send({ k: 'mm-start', mode: '4v4' }); await until(() => e.last('mm-status')?.state === 'searching', '排 4 對 4'); fs.writeFileSync(env.FOUR_FILE, '{"on":false}');
  await until(() => e.last('state').c4 === 0, '入口收起來', 20000); await until(() => e.last('mm-status')?.state !== 'searching' || e.last('mm-error'), '排隊中的取消'); f.send({ k: 'mm-start', mode: '4v4' }); await until(() => /暫時關閉/.test(f.last('mm-error')?.reason), '不能再排');
  f.send({ k: 'mm-start', mode: '2v2' }); await until(() => f.last('mm-status')?.state === 'searching', '2 對 2 照常'); { const k = R[0].got.length; await wait(1000); assert.ok(R[0].got.length > k + 3, '打到一半的照打'); }
  fs.writeFileSync(env.FOUR_FILE, '{on:true'); await until(() => log.includes('four.json 讀不懂'), '寫壞留紀錄', 20000); assert.equal(e.last('state').c4, 0, '寫壞當作關'); fs.writeFileSync(env.FOUR_FILE, '{"on":true}'); await until(() => e.last('state').c4 === 1, '再打開', 20000);
  clearInterval(acks); assert.ok(!/TypeError|ReferenceError/.test(log), log.slice(-900)); console.log('通過 組隊排隊、補電腦、開打、離開換電腦');
  console.log('PASS casual');
} catch (e) { console.error(e?.stack || e, '\n', log.slice(-2500)); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
