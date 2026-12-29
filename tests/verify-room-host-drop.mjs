// 12-24 使用者「不是只有我 是所有人」「現在整個當掉了 甚至回不去遊戲」：自訂房間房主網路頓一下，整場被搶走重開，房主再斷線全房間停住
// 真的開 server.mjs，四個人各跑真的 cfTransport、房間設定、請伺服器開賽、收不到資料怎麼辦（從 07-net.js 抽出來），畫面用假的
//   房主收不到 3 秒、斷線 12 秒、關掉網頁重開（新代號）、下一位房主還在載入、兩個房主搶、開賽時房主自己斷線 → 其他人照打、同一場、比分不歸零、伺服器只開一次
//   房主按結束照樣能停；伺服器說出錯才由房主接手；伺服器上真的沒這場了會收回等待
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root = fileURLToPath(new URL('..', import.meta.url)), read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), sl = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = f(); if (v) return v; await sl(20); } throw new Error('等不到：' + (typeof what === 'function' ? what() : what)); };
const req = createRequire(path.join(root, 'server/package.json')); let WS, acorn;
try { WS = req('ws'); acorn = req('acorn'); } catch { console.log('（沒有 server 的套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const net = read('src/gym/game/07-net.js'), body = acorn.parse(net, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body;
const want = ['roomRulesChanged', 'netRanked', 'srvRoom', 'srvWaitSay', 'srvAskFirst', 'srvJudgeStalled', 'srvGoneCheck', 'srvJudgeFailed', 'cfTransport', 'NET_VIS', 'netQuiet'];
const code = body.filter(n => want.includes(n.id?.name) || n.type === 'VariableDeclaration' && n.declarations.some(d => want.includes(d.id.name))).map(n => net.slice(n.start, n.end)).join('\n');
const keep = net.match(/keepPlaying: (\(\) => .*?),   \/\*/)[1], settings = read('js/room-settings.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'host-drop-')); fs.writeFileSync(path.join(dir, 'lobby.json'), JSON.stringify({ next: 101, rooms: [], chats: [] }));   // 大廳資料放暫存，不動到專案裡的
const port = 19000 + Math.floor(Math.random() * 900); let out = '';
const srv = spawn(process.execPath, ['server/rt/server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', LOBBY_FILE: path.join(dir, 'lobby.json'), GUEST_FILE: path.join(dir, 'guest.json'), ALLOW_DEV_TOKEN: '1', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' } });
for (const s of [srv.stdout, srv.stderr]) s.on('data', d => { out += d; });
const all = [], bye = c => { for (const p of all) p.quit(); srv.kill(); setTimeout(() => process.exit(c), 50); };

// 一個人的網頁。line：'ok' 正常、'lag' 塞住（收送都先扣著，好了再一起到）、'cut' 斷掉（伺服器看到他離開，新的也連不上）
function page(room, id, { creator = false, load = 0 } = {}) {
  const P = { id, line: 'ok', socks: new Set(), held: [], local: 0, frames: 0, sent: [], says: [], sc: null, ses: null, first: null, lose: 0 };
  class Sock {
    constructor(u, pr) { this.readyState = 0; P.socks.add(this); if (P.line === 'cut') { setTimeout(() => { this.readyState = 3; this.onclose?.({ code: 1006 }); }, 60); return; }
      const w = this.w = new WS(u, pr, { origin: 'http://localhost' }); w.on('open', () => { this.readyState = 1; }); w.on('message', m => this.pass(() => { if (this.readyState !== 3) this.onmessage?.({ data: String(m) }); })); w.on('close', c => { if (this.dead) return; this.readyState = 3; this.onclose?.({ code: c }); }); w.on('error', () => {}); }
    pass(f) { if (this.dead) return; if (P.line === 'lag') P.held.push(f); else f(); }
    send(s) { this.pass(() => { try { this.w?.send(s); } catch { /* 斷了 */ } }); }
    close(c, r) { this.readyState = 3; try { this.w?.close(c, r); } catch { /* 斷了 */ } setTimeout(() => this.onclose?.({ code: c }), 0); }
  }
  const c = P.c = vm.createContext({ console: { log() {}, info() {}, warn() {} }, WebSocket: Sock, setTimeout, clearTimeout, setInterval, clearInterval, performance, Date, Math, JSON, URLSearchParams, Promise, encodeURIComponent, queueMicrotask,
    location: { search: '?room=' + room + (creator ? '&host=1' : '') }, DEV_LOCAL: true, GUEST_SEAT: null, CUP_WATCH: false, SRV_ID: 'srv', SRV_MODE: true, MAPX: { kind: '' }, VB: {}, ROOM: null, ROOM_UI: null, roomLaunched: -1, roomPlaced: -1, roomOpened: -1, roomAskT: -1e9,
    NET: { me: id, name: id, on: true, room, peers: new Map() }, VM: { on: false, host: false, wire: null, phase: 'idle' }, state: { items: [{ id: 'c1', type: 'vb', x: 0, z: 0, rot: 0 }] }, walk: { keys: new Set() }, errReport: { note() {} },
    CourtFormations: { home: () => [3, 0] }, V6_BASE: Array(6).fill([3, 0]), toWorldOf: (_, x, z) => [x, z], vmMe: () => id, vmAwayMute: () => false, vmAwayAck: d => d, vmAwayFresh: () => false, netCount() {}, renderMpList() {}, renderRoomRules() {}, peerTagsAll() {}, mapRoomRule() {}, vbWarmSeats() {}, vmApplyRoomRules() {},
    netStatus: s => P.says.push(s), toast: s => P.says.push(s), vmSay() {}, vmStop() { const V = c.VM; Object.assign(V, { on: false, host: false, wire: null, phase: 'idle' }); },
    vmStart() { P.local++; Object.assign(c.VM, { on: true, host: true, hostId: id, wire: null, phase: 'serve' }); }, vm6Start() { c.vmStart(); } });
  c.window = c; vm.runInContext(settings + '\n' + code, c); c.__keep = vm.runInContext(keep, c);
  const got = (t, d, f) => {   // 收訊息：跟 netOnMessage／vmOnNet 開頭同樣的規則
    const V = c.VM; if (f === id) return;
    if (t === 'room-settings') { c.ROOM?.receive(d, f); return; }
    if (t === 'srv-fail') { c.srvJudgeFailed(d.why); return; }
    if (t === 'vm' && d.e === 'start' && f === 'srv') {
      if (c.ROOM?.snapshot?.flow?.phase !== 'playing') return;
      if (V.on && c.NET.srvStalled && !V.host && V.hostId === 'srv' && V.wire && d.session !== V.wire.session) { c.NET.srvStalled = false; c.vmStop(true); }
      if (V.on) return; Object.assign(V, { on: true, host: false, hostId: 'srv', srvDone: false, phase: 'serve', wire: { session: d.session, startAt: performance.now(), order: { frame: 0 } } }); P.ses = d.session; P.first ||= d.session; }
    if (t === 'match-frame' && V.on && V.wire && d.session === V.wire.session) { V.wire.rxAt = performance.now(); P.frames++; c.NET.srvStalled = false; }
    if (t === 'st' && f === 'srv' && d.vm?.sc) P.sc = [...d.vm.sc];
  };
  P.open = async () => {
    const tx = c.NET.tx = await c.cfTransport(room, id, 'ws://127.0.0.1:' + port); c.NET.tx.kind = 'cf';
    const pub = tx.publish; tx.publish = (t, d) => { P.sent.push(t); if (t === 'srv-start' && P.lose-- > 0) return; pub(t, d); };
    tx.subscribe(got); tx.onPresence((a, who, d) => { if (who === id) return; if (a === 'leave') { c.NET.peers.delete(who); c.ROOM?.leave(who); } else { c.NET.peers.set(who, { n: who }); c.ROOM?.join(who); } });
    const others = await tx.members();
    c.ROOM = c.createRoomSettings({ id, creator, count: 2, mainCourt: () => 'c1', courtOf: () => 'c1', sideOf: () => null, keepPlaying: c.__keep, send: d => tx.publish('room-settings', JSON.parse(JSON.stringify(d))), changed: r => { if (c.ROOM) c.roomRulesChanged(r); } });
    await tx.enter({ n: id }); for (const m of others) if (m.id !== id) { c.NET.peers.set(m.id, { n: m.id }); c.ROOM.join(m.id); } c.ROOM.start(); return P;
  };
  P.watch = setInterval(() => { const V = c.VM, w = V.wire; if (P.line === 'gone') return; if (V.on && w && !V.host && V.hostId === 'srv' && performance.now() - (w.rxAt || w.startAt) > 3000) c.srvJudgeFailed('超過 3 秒沒收到伺服器的比賽資料'); }, 50);   // vmWireTick 的看門狗
  P.cut = () => { P.line = 'cut'; for (const s of P.socks) { s.dead = true; s.w?.terminate?.(); } }; P.lag = () => { P.line = 'lag'; }; P.back = () => { P.line = 'ok'; for (const f of P.held.splice(0)) f(); };
  P.quit = () => { clearInterval(P.watch); try { c.ROOM?.close(); c.NET.tx?.close(); } catch { /* 已經關了 */ } P.line = 'gone'; for (const s of P.socks) { s.dead = true; s.w?.terminate?.(); } };
  Object.defineProperty(P, 'on', { get: () => c.VM.on && !c.VM.host && c.VM.hostId === 'srv' }); Object.defineProperty(P, 'R', { get: () => c.ROOM });
  all.push(P); return P;
}
const starts = room => (room ? out.match(new RegExp(room + ' match start', 'g')) : out.match(/match start/g) || [])?.length || 0;   // 給房號＝只數那一間（幾間同時跑的時候）
let seq = 0;
async function room4() {   // 四個人進房、準備、選位、台北開打
  const code = 'HD' + (++seq) + Date.now().toString(36).toUpperCase(), n0 = starts(), p = [];
  for (const [i, k] of ['a', 'b', 'c', 'd'].entries()) { p.push(await page(code, k + seq + 'x', { creator: i === 0 }).open()); await until(() => p[0].R.isHost && p.every(q => q.R.host === p[0].id), '認得同一個房主'); }
  for (const q of p) { q.R.toggleReady(); await until(() => p[0].R.snapshot.flow.ready.includes(q.id), '準備'); }
  p[0].R.begin(); await until(() => p.every(q => q.R.snapshot.flow.phase === 'pick'), '選位'); for (const [i, q] of p.entries()) q.R.pick(i);
  await until(() => p.every(q => q.on && q.frames > 3), () => '四個人都開打 ' + JSON.stringify(p.map(q => [q.on, q.frames])) + out.slice(-600), 12000);
  await oneStart(n0); return { code, p, n0: n0 + 1, ses: p[0].ses };
}
const oneStart = async n0 => { await until(() => starts() > n0, '伺服器紀錄有開賽'); await sl(100); assert.equal(starts(), n0 + 1); };   // 12-30 比賽訊息不壓縮後，玩家會比「match start」那行紀錄更早收到開賽：等紀錄到了再數
const same = (G, who, name) => { for (const q of who) { assert(q.on, `${name}：${q.id} 還在打`); assert.equal(q.ses, G.ses, `${name}：${q.id} 還是同一場`); assert.equal(q.local, 0, `${name}：沒有人改在自己電腦打`); } assert.equal(starts(), G.n0, `${name}：伺服器沒有重開`); assert(!all.some(q => G.p.includes(q) && q.sent.includes('srv-stop')), `${name}：沒有人叫伺服器停`); };
const flowing = async (who, name) => { const f = who.map(q => q.frames); await until(() => who.every((q, i) => q.frames > f[i] + 5), () => name + '：資料一直來 ' + JSON.stringify(who.map((q, i) => q.frames - f[i])), 4000); };
const oneHost = async (who, name) => until(() => who.filter(q => q.R.isHost).length === 1 && new Set(who.map(q => q.R.host)).size === 1, () => name + '：只有一個房主 ' + JSON.stringify(who.map(q => [q.id, q.R.host, q.R.isHost])), 9000);

try {
  for (let i = 0, ok = false; !ok; i++) { assert(i < 100, '伺服器起來 ' + out.slice(-500)); ok = await fetch('http://127.0.0.1:' + port + '/status').then(() => true, () => sl(150)); }
  await Promise.all([
    (async () => {   // 一、頓 4 秒（收不到、送不出，連線沒斷）
      const G = await room4(); await sl(600);
      const [a, ...o] = G.p; a.lag(); await sl(3600); await flowing(o, '房主頓住時'); assert(a.c.NET.srvStalled, '房主那台知道收不到'); a.back(); await flowing(G.p, '房主回來'); G.ok = () => same(G, G.p, '頓 4 秒'); G.ok(); return G;
    })(),
  ]);
  console.log('PASS 房主頓 4 秒：大家照打、同一場');
  {
    const G = await room4(), [a, ...o] = G.p; a.cut(); await until(() => o.some(q => q.R.isHost), '換下一位當房主'); await flowing(o, '房主斷線時'); await sl(12000); await flowing(o, '房主斷 12 秒'); same(G, o, '斷 12 秒'); assert(a.c.VM.on, '房主那台只是等，沒有重開');
    const sc = o[0].sc; a.back(); await until(() => a.on && a.c.NET.srvStalled === false, '房主回來接著打', 12000); await flowing(G.p, '房主回來'); await oneHost(G.p, '房主回來'); assert(!a.R.isHost, '回來的人不再是房主'); same(G, G.p, '房主回來'); assert(a.sc[0] + a.sc[1] >= sc[0] + sc[1], '比分沒有歸零');
    // 舊房主按結束：不是房主了，不能停掉大家的；現在的房主按結束照樣能停
    assert.equal(a.R.end(), false); await sl(300); same(G, G.p, '舊房主按結束'); const h = G.p.find(q => q.R.isHost); await sl(5200); h.R.end(); await until(() => G.p.every(q => !q.c.VM.on && q.R.snapshot.flow.phase === 'waiting'), '房主結束比賽：全部停下來'); assert(h.sent.includes('srv-stop')); const f = o.map(q => q.frames); await sl(700); assert.deepEqual(o.map(q => q.frames), f, '伺服器那場也停了');
    console.log('PASS 房主斷 12 秒：大家照打，回來接著打；只有一個房主；房主按結束照樣能停'); for (const q of G.p) q.quit();
  }
  {
    const G = await room4(), [a, b, c, d] = G.p; a.quit(); await until(() => b.R.isHost, '換 b 當房主'); const n = await page(G.code, 'n' + seq + 'x', { creator: true }).open();
    await until(() => n.on, () => '重開網頁的人看得到這場 ' + JSON.stringify([n.R.snapshot.flow.phase, n.R.host]), 8000); await flowing([b, c, d, n], '重開網頁'); await oneHost([b, c, d, n], '重開網頁'); assert(!n.R.isHost, '重開的人不搶房主'); G.p.push(n); same(G, [b, c, d, n], '關掉重開');
    // 再換一次房主，剛好輪到還沒收到比賽的人（還在載入）：先問伺服器，跟上同一場，不重開、不退回等待
    c.c.vmStop(true); c.R.snapshot; b.quit(); await until(() => c.R.isHost && c.on, 'c 接房主、跟上比賽', 9000); await flowing([c, d, n], '還在載入的人接房主'); await sl(5500); same(G, [c, d, n], '還在載入的人接房主');
    console.log('PASS 房主關掉網頁重開、換人接房主：同一場、伺服器只開一次'); for (const q of [c, d, n]) q.quit();
  }
  {   // 按下去那一刻房主自己斷線：不接手；連回來之後才請伺服器開
    const code2 = 'HE' + Date.now().toString(36).toUpperCase(), n0 = starts(), a = await page(code2, 'solo1', { creator: true }).open(); await until(() => a.R.isHost, '房主'); a.R.toggleReady(); a.R.begin(); a.cut(); a.R.pick(0);
    await until(() => a.R.snapshot.flow.phase === 'playing', '自己這邊進入比賽', 7000); await sl(6500); assert.equal(a.local, 0, '自己斷線：不能在自己電腦開'); assert.equal(starts(), n0); a.back(); await until(() => a.on, '連回來請伺服器開', 20000); await oneStart(n0); assert.equal(a.local, 0);
    // 只有一個人：全部人都斷線，舊的伺服器會收掉房間 → 回來 9 秒左右收回等待，不會永遠停著
    a.cut(); await sl(2500); a.back(); await until(() => !a.c.VM.on && a.R.snapshot.flow.phase === 'waiting' || a.on && !a.c.NET.srvStalled && a.frames && performance.now() - a.c.VM.wire.rxAt < 300, '一個人斷線回來：接著打，或收回等待', 25000); assert.equal(a.local, 0);
    console.log('PASS 開賽時房主自己斷線不接手；一個人的房間斷線不會永遠停著'); a.quit();
  }
  {   // 12-25 使用者「時間拉長一點 再換房主」：開賽時台北沒回應，等滿 15 秒才換房主；等的時候大家看得到一句話
    const solo = async (id, lose) => { const p = await page('HF' + id + Date.now().toString(36).toUpperCase(), id, { creator: true }).open(); await until(() => p.R.isHost, '房主'); p.lose = lose; p.R.toggleReady(); p.R.begin(); p.R.pick(0); await until(() => p.R.snapshot.flow.phase === 'playing', '進入比賽', 7000); p.t0 = performance.now(); return p; };
    const n0 = starts(), [a, b, d] = await Promise.all([solo('late1', 1), solo('dead1', 99), solo('lag01', 0).then(p => p)]);
    // 三個人各一間：a 第一次請開賽掉了（台北沒收到）、b 台北一直沒回應、d 照常
    await until(() => d.on, '照常的馬上開打', 3000); assert.equal(d.c.window.__srvWait ?? null, null, '很快開打的不出現那句話');
    await until(() => a.c.window.__srvWait === 1 && b.c.window.__srvWait === 1, '等超過 2 秒出現那句話', 4000); assert.equal(a.local + b.local, 0);
    await until(() => a.on, '台北沒收到：中間再請一次就由台北開打', 12000); assert(performance.now() - a.t0 < 13000); await until(() => (a.c.window.__srvWait ?? null) === null, '開打就收掉'); assert.equal(a.local, 0);
    await sl(Math.max(0, 13500 - (performance.now() - b.t0))); assert.equal(b.local, 0, '13 秒還不能換房主'); await until(() => b.local === 1, '15 秒左右換房主', 6000); assert(b.sent.includes('srv-stop')); assert.equal(starts(), n0 + 2, '台北只開了該開的兩場');
    console.log('PASS 開賽台北沒回應：等 15 秒才換房主，中間再請一次，畫面留一句話'); for (const q of [a, b, d]) q.quit();
  }
  const slowStart = async () => {   // 開賽那一刻資料塞住 6 秒（台北其實開了）：不重開、不接手（塞到 12 秒會換新連線，只有一個人的房間伺服器會收掉，不在這裡測）
    const code = 'HG' + Date.now().toString(36).toUpperCase(), p = await page(code, 'slow1', { creator: true }).open(); await until(() => p.R.isHost, '房主'); p.R.toggleReady(); p.R.begin(); p.R.pick(0); await until(() => p.sent.includes('srv-start'), '請台北開賽', 7000); p.lag(); await sl(6000); p.back();
    await until(() => p.on, '資料來了就由台北開打', 15000); await sl(5000); assert.equal(p.local, 0); assert.equal(starts(code), 1, '沒有重開'); await flowing([p], '塞住之後'); console.log('PASS 開賽時塞住 6 秒：還是台北那一場，沒有重開'); p.quit();
  };
  const soloStall = async (sec) => {   // 12-25 一個人的房間（跟電腦打）比賽中只有「收」塞住：5 秒會換新連線。以前先關舊的再接新的，伺服器看到房間空了就把比賽收掉，連回來那場已經不在
      // （原本「塞住 6 秒」那一段在 GitHub 時過時不過就是踩到這個：開賽資料比塞住早到就會）
      const code = 'HI' + sec + Date.now().toString(36).toUpperCase(), p = await page(code, 'one' + sec, { creator: true }).open(); await until(() => p.R.isHost, '房主'); p.R.toggleReady(); p.R.begin(); p.R.pick(0); await until(() => p.on && p.frames > 20, '開打', 12000);
      p.lag(); await sl(sec * 1000); p.back(); await flowing([p], `一個人比賽中塞住 ${sec} 秒之後`); await sl(3000); await flowing([p], `一個人比賽中塞住 ${sec} 秒、再過一下`); assert(p.on, '還在打'); assert.equal(p.ses, p.first, '同一場'); assert.equal(p.local, 0); assert.equal(starts(code), 1, '沒有重開'); p.quit();
  };
  await Promise.all([slowStart(), ...[6, 9, 12, 15].map(soloStall)]); console.log('PASS 一個人的房間比賽中塞住 6、9、12、15 秒（塞到 15 秒房間會空，靠伺服器留 20 秒）：換新連線後還是同一場，比分不歸零');   /* 各自一間房，同時跑比較省時間 */
  {   // 台北真的說出錯：照舊由房主接手
    const G = await room4(), [a, ...o] = G.p; for (const q of G.p) q.c.srvJudgeFailed('比賽途中出錯'); assert.equal(a.local, 1, '房主接手'); assert(o.every(q => q.local === 0)); console.log('PASS 伺服器回報出錯：照舊由房主接手'); for (const q of G.p) q.quit();
  }
  assert(/if \(VM\.on && NET\.srvStalled && !VM\.host && from === 'srv'[^\n]*d\.session !== VM\.wire\.session\)/.test(read('src/gym/game/13-match-6v6.js')), '收不到是因為換了一場：跟上新的');
  for (const f of ['en', 'ja']) for (const s of ['這場已經中斷，請重新準備', '等台北伺服器回應']) assert(read(`js/i18n/${f}.js`).includes(`"${s}":`), f + ' 有翻譯 ' + s);
  assert(/const wait=f\.phase==='playing'&&window\.__srvWait===f\.round;/.test(read('js/room-flow-ui.js')) && /wait\?'等台北伺服器回應'/.test(read('js/room-flow-ui.js')), '準備列顯示那句話');
  console.log('PASS room-host-drop'); bye(0);
} catch (e) { console.error('沒過', e); console.error(out.slice(-1500)); bye(1); }
