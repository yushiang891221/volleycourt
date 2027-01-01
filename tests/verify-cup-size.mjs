// 12-30 盃賽幾人制＋沒來的位子用最弱的電腦（使用者「盃賽就是沒來都是用最弱球速最慢的來做」；上次一隊只來一個人、帶五個電腦拿了冠軍）
//   一、主機：沒來的＝強度 1＋菜鳥 1；開賽時不在的真人也是；打到一半斷線的代打照舊；不是盃賽的照舊
//   二、戰術板照幾人制；三、真的開 server/rt/server.mjs：4 對 4 盃賽開 4 對 4 的房、電腦都是最弱、不當成一般模式
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root0 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
{
  const { MatchHost } = await import(pathToFileURL(path.join(root0, 'server/match/host.mjs')).href), bot = (t, k) => `ai${t}${k + 1}`;
  const mk = (weak) => { const h = new MatchHost(() => {}, () => {}), bots = {}; for (const t of [0, 1]) for (const k of [1, 2]) bots[bot(t, k)] = { name: '電腦', lv: 1 };
    h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: true, count: 4, seats: [['p1', 'p2', null, null], ['p3', 'p4', null, null]], names: { p1: '一', p2: '二', p3: '三', p4: '四' }, rules: { count: 4, lv: 2, bots, rk: weak ? [1, 1] : [0, 0], ...(weak ? { weak: 1 } : {}) }, requireFrameAck: true }); clearInterval(h.timer); return h; };
  const see = (h, id) => { const a = h.g.VM.ai.get(id); return [a.lv, a.rk || 0]; };
  const h = mk(true); assert.deepEqual([see(h, bot(0, 1)), see(h, bot(1, 2))], [[1, 1], [1, 1]], '電腦帳號最弱'); h.subAi('p2', '開賽時不在', true); assert.deepEqual(see(h, 'p2'), [1, 1], '開賽時不在的真人也用最弱');
  h.subAi('p3'); const mid = see(h, 'p3'); assert.ok(mid[1] === 0, '打到一半斷線的不套最弱：' + mid); h.stop?.();
  const o = mk(false); o.subAi('p2', '開賽時不在', true); assert.equal(see(o, 'p2')[1], 0, '不是盃賽照舊'); o.stop?.(); console.log('通過 沒來的最弱、斷線的照舊');
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 19000 + process.pid % 400, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cupsize-')), wait = ms => new Promise(r => setTimeout(r, ms));
let WS; try { WS = createRequire(path.join(root, 'server/x.js'))('ws'); } catch { console.log('（沒有 server 的套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = f(); if (v) return v; await wait(30); } throw new Error('等不到：' + what); };
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
// 四隊、4 對 4，每隊只有一個人報到（其他人沒來），主辦是 9 號，一分鐘前就該開賽
const cup = { id: 7, name: '測試盃', status: 'open', host: uid(9), starts_at: new Date(Date.now() - 60e3).toISOString(), checkin_min: 30, min_humans: 1, max_teams: 4, best_of: 1, score_to: 15, rest_min: 1, size: 4, roster: 6 };
const ents = [1, 2, 3, 4].map(n => ({ u: uid(n), name: '球員' + n, team: n - 1, checked: true, at: new Date(Date.now() - 9e6 + n).toISOString() }));
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `const J = d => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) }); let C = ${JSON.stringify([cup])};
{ let off = 0; const now = Date.now; Date.now = () => now() + off; process.stdin.on('data', () => { off += 61e3; console.log('[假時間] 過了 61 秒'); }); }
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('/auth/v1/user')) { const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return J({ id: p.sub, identities: [{ provider: 'google' }] }); }
  if (u.includes('ranked_bots?')) return J(Array.from({ length: 30 }, (_, i) => ({ id: 'bot' + i, name: '電腦' + i, skill: 2 })));
  const fn = u.split('/rpc/')[1], a = o?.body ? JSON.parse(o.body) : {}; if (fn) console.log('[假資料庫]', fn);
  if (fn === 'cup_server_list') return J(C); if (fn === 'cup_server_entries') return J(${JSON.stringify(ents)}); if (fn === 'cup_can_run') return J(a.p_user === '${uid(9)}');
  if (fn === 'cup_set_bracket') { C = C.map(c => ({ ...c, status: a.p_status, bracket: a.p_bracket })); console.log('[賽程表]' + JSON.stringify(a.p_bracket)); return J(true); } return J([]); };`);
let log = ''; const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), MAINT_FILE: path.join(tmp, 'none.json'), SUPABASE_URL: 'http://fake.test', SUPABASE_SERVICE_ROLE_KEY: 'fake', SUPABASE_ANON_KEY: 'fake' }; for (const k of ['CUPROOM_FILE', 'CF_TURN_KEY_ID', 'CF_TURN_TOKEN', 'ALLOW_DEV_TOKEN']) delete env[k];
const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env }); for (const s of [srv.stdout, srv.stderr]) s.on('data', b => { log += b; });
const all = [], open = (url, n) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}/${url}`, ['volleycourt', tok(n)], { origin: 'http://localhost' }), c = { ws, got: [], code: 0, send: m => ws.send(JSON.stringify(m)) }; all.push(ws); ws.on('error', no); ws.on('open', () => ok(c)); ws.on('close', x => { c.code = x; }); ws.on('message', b => { b = String(b); if (b[0] === '{') c.got.push(JSON.parse(b)); }); });
const lobby = async n => { const c = await open(`lobby?id=lobby-user-${n}&token=token-000000000000000000-${n}&pd=1`, n); await until(() => c.got.some(m => m.k === 'state'), '大廳', 5000); c.send({ k: 'hello', name: '球員' + n, status: '大廳中' }); await wait(100); return c; };
const told = c => c.got.filter(m => m.t === 'rk-cancel').map(m => m.d.why), frames = c => c.got.filter(m => m.t === 'match-frame' || m.t === 'st' || m.k === 'mb').length;
try {
  await until(() => log.includes('listening'), '伺服器開好');
  const host = await lobby(9), P = await Promise.all([1, 2, 3, 4].map(lobby));
  host.send({ k: 'cup-run', id: 7, op: 'sync' }); await wait(600); host.send({ k: 'cup-run', id: 7, op: 'sync' });
  const inv = await Promise.all(P.map((c, k) => until(() => c.got.find(m => m.k === 'mm-found'), '帶進場 ' + k)));
  const room = inv[0].room, pair = inv.map((m, k) => (m.room === room ? k : -1)).filter(k => k >= 0); assert.equal(pair.length, 2, '第一場兩個人');
  const enter = k => open(`room/${room}?id=${inv[k].me}`, k + 1), [a, b] = [await enter(pair[0]), await enter(pair[1])], plan = inv[pair[0]].plan, n = plan.count;
  for (const c of [a, b]) c.send({ k: 'p', a: 'enter', d: { n: '球員' } });
  assert.equal(n, 4); assert.ok(inv.every(m => m.mode === '4v4' && m.plan.count === 4 && !m.plan.casual), '4 對 4、不是一般模式'); assert.equal(plan.picks.length, 8); assert.equal(plan.roster.filter(x => x.bot).length, 6, '每隊補 3 個電腦');
  a.send({ k: 'm', t: 'srv-start', d: { c: { id: 'c1', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: 6, seats: [plan.picks.slice(0, 4), plan.picks.slice(4)], names: {}, frameAck: 1, rules: { count: 6, weak: 0 } } });
  const st = await until(() => b.got.find(m => m.t === 'vm' && m.d?.e === 'start')?.d, '開打'); assert.deepEqual(st.team.map(x => x.length), [4, 4]);
  const ms = JSON.parse(log.match(/match start (\{.*\})/)[1]); assert.deepEqual(ms.ai, Array(6).fill([1, 1]), '六個電腦都是最弱：由伺服器決定，不看網頁送來的'); assert.ok(!log.includes('開賽時不在'), '兩個人都在');
  assert.equal(P[0].got.filter(m => m.k === 'state').at(-1).cz, 1, '網頁看這個旗標才能選幾人制'); assert.ok(!/TypeError|ReferenceError/.test(log), log.slice(-900));
  // 戰術板：4 顆球員
  P[0].send({ k: 'cr', e: 'open', id: 7 }); const all4 = await until(() => P[0].got.find(m => m.k === 'cr' && m.e === 'all'), '戰術板'); assert.deepEqual([all4.tokens.length, all4.pos.length], [4, 4]);
  P[0].send({ k: 'cr', e: 'p', id: 7, s: 5, n: 1 }); P[0].send({ k: 'cr', e: 'p', id: 7, s: 3, n: 2 }); await until(() => P[0].got.some(m => m.k === 'cr' && m.e === 'b' && JSON.stringify(m.o).includes('"p"')), '選位'); const pos = P[0].got.filter(m => m.k === 'cr' && m.e === 'b').flatMap(m => m.o).filter(o => o[0] === 'p').at(-1)[1]; assert.equal(pos.length, 4); assert.ok(pos[3], '第 4 格選得到、第 6 格選不到'); console.log('通過 4 對 4 開房、電腦最弱、戰術板 4 個人');
  // 2027-01-01 使用者「只等1分鐘」、選「直接開打，整隊由電腦補」：另一場只有一個人進場，對面整隊沒來 → 1 分鐘內擋住、過了就開打（整隊最弱電腦）；晚到的人進場換回本人
  { const rest = inv.map((m, k) => (m.room !== room ? k : -1)).filter(k => k >= 0), [x, y] = rest, P2 = inv[x].plan, R2 = inv[x].room, join = k => open(`room/${R2}?id=${inv[k].me}`, k + 1), go = c => c.send({ k: 'm', t: 'srv-start', d: { c: { id: 'c1', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: 4, seats: [P2.picks.slice(0, 4), P2.picks.slice(4)], names: {}, frameAck: 1, rules: { count: 4 } } }), started = () => log.match(/match start/g).length;
    assert.equal(P2.cup.wait, 60e3, '比賽頁也等 1 分鐘'); assert.ok(!P2.cup.hosted, '不叫比賽頁停下來等主辦'); const c = await join(x); c.send({ k: 'p', a: 'enter', d: { n: '球員' } }); go(c); await wait(400); assert.equal(started(), 1, '還沒到 1 分鐘：不開打');
    srv.stdin.write('x\n'); await until(() => log.includes('[假時間]'), '時間往前'); go(c); await until(() => started() === 2, '1 分鐘到了就開打'); await until(() => c.got.some(m => m.t === 'vm' && m.d?.e === 'start'), '收到開打');
    const ms2 = JSON.parse(log.split('match start ').at(-1).split('\n')[0].match(/\{.*\}/)[0]); assert.deepEqual(ms2.ai, Array(6).fill([1, 1])); assert.match(log, /開賽時不在/); assert.ok(c.got.some(m => m.t === 'vm' && m.d?.e === 'sub' && m.d.id === inv[y].me), '沒來的那位由電腦代打');
    const late = await join(y); late.send({ k: 'p', a: 'enter', d: { n: '晚到' } }); late.send({ k: 'm', t: 'room-match-sync', d: { fresh: 1 } }); await until(() => c.got.some(m => m.t === 'vm' && m.d?.e === 'unsub' && m.d.id === inv[y].me), '晚到的人換回本人'); await until(() => late.got.some(m => m.t === 'vm' && m.d?.e === 'start'), '晚到的人看得到比賽'); assert.ok(!/TypeError|ReferenceError/.test(log), log.slice(-900)); host.send({ k: 'cup-run', id: 7, op: 'sync' }); await until(() => { const br = JSON.parse(log.split('[賽程表]').at(-1).split('\n')[0]); return [x, y].every(k => br.came?.[k]?.[0] === 0); }, '打的時候就記下進場的人（晚到的也算）'); console.log('通過 整隊沒來：1 分鐘後電腦補上開打，晚到的人接得回來'); }
  console.log('PASS cup-size');
} catch (e) { console.error(e?.stack || e, '\n', log.slice(-2500)); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
