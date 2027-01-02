const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const acorn = require(require.resolve('acorn', { paths: [path.join(root, 'server')] }));
function functions(file, names) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  return acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .filter(n => n.type === 'FunctionDeclaration' && names.includes(n.id.name))
    .map(n => source.slice(n.start, n.end)).join('\n');
}
function client(ranked) {
  const sent = [], timers = [];
  const rules = { isHost: true, count: 2, flow: { phase: 'playing', round: 1, court: 'c', picks: [] } };
  const c = { GUEST_SEAT: null /* 12-24 訪客房的座位（13-z-guest-room.js）：有登入的人＝null */, URLSearchParams, location: { search: ranked ? '?ranked=1' : '' }, performance: { now: () => c.clock }, clock: 10000, srvWaitSay() {} /* 等台北的那句話：verify-room-host-drop 檢查 */, console,
    NET: { tx: { kind: 'cf', publish: (t,d) => sent.push([t,d]) }, peers: new Map() }, VM: { on: false },
    ROOM: { isHost: true, host: 'p', snapshot: rules }, ROOM_UI: null, VB: {}, SRV_MODE: true,
    roomLaunched: -1, roomPlaced: -1, roomOpened: 1 /* 這一場是自己開的 */, state: { items: [{ id: 'c' }] },
    renderRoomRules() {}, peerTagsAll() {}, vmMe: () => 'p', netStatus() {}, vmSay() {}, toast() {},
    mapRoomRule() {},   // 12-17 修檢查：房間規則變了會順便換場地（室內／沙灘，提交 560b4c9），只是換 3D 場景、跟裁判無關
    vbWarmSeats() {},   //   選位時先準備電腦球員模型（開局卡頓，提交 d57c134），只是畫面預熱
    MAPX: { kind: '' },   //   請伺服器開賽時一起送現在的地圖（提交 b0aa51c）；這裡照室內
    setTimeout: fn => timers.push(fn), vmApplyRoomRules() {}, vmStart() { c.localStarts++; },
    localStarts: 0, vmStop() { c.stops++; }, stops: 0, drawScore() { c.draws++; }, draws: 0,
    vmGotResult() { c.results++; }, results: 0 };
  vm.createContext(c);
  vm.runInContext(functions('src/gym/game/07-net.js', ['roomRulesChanged', 'netRanked', 'srvRoom', 'srvJudgeStalled', 'srvGoneCheck', 'srvJudgeFailed']), c);
  vm.runInContext(functions('src/gym/game/13-match-6v6.js', ['vmOnNet', 'vmNums2']), c);   // 12-17 修檢查：結算比分先過 vmNums2 清理（資安，提交 d4f5b1e）
  return { c, rules, sent, timers };
}
{
  const { c, rules, sent, timers } = client(true);
  c.roomRulesChanged(rules); timers.shift()();
  assert.equal(c.localStarts, 0); assert(!sent.some(([t]) => t === 'srv-stop'));
  assert(sent.some(([t]) => t === 'room-match-sync')); assert.equal(timers.length, 1);
  c.VM.on = true; timers.shift()(); assert.equal(timers.length, 0);
  Object.assign(c.VM, { host: false, hostId: 'srv' });
  c.srvJudgeFailed('超過 3 秒沒收到伺服器的比賽資料'); assert.equal(c.stops, 0);
  c.vmOnNet({ e: 'result', id: 'm', sc: [2,15], sets: [0,1] }, 'p'); assert.equal(c.results, 0);
  c.vmOnNet({ e: 'result', id: 'm', sc: [2,15], sets: [0,1] }, 'srv');
  assert.equal(c.VM.sc.join(':'), '2:15'); assert.equal(c.VM.phase, 'over'); assert.equal(c.draws, 1);
  c.vmOnNet({ e: 'result', id: 'm', sc: [2,15] }, 'srv'); assert.equal(c.results, 1);
}
{
  const { c, rules, sent, timers } = client(false);
  c.roomRulesChanged(rules); let said = 0;   // 12-25 使用者「時間拉長一點 再換房主」：等滿 15 秒；中間只多請一次
  for (c.clock += 4000; !c.localStarts && c.clock < 40000; c.clock += 500) { timers.shift()?.(); if (!c.localStarts) said = c.clock - 10000; }
  assert(said >= 14000 && said < 16500, '等到 15 秒才接手 ' + said); assert.equal(sent.filter(([t]) => t === 'srv-start').length, 2, '中間再請一次'); assert(sent.filter(([t]) => t === 'room-match-sync').length >= 3, '重送前先問有沒有開');
  assert.equal(c.localStarts, 1); assert(sent.some(([t]) => t === 'srv-stop'));
}
console.log('PASS ranked startup timeout, stalled referee, authoritative score, duplicate result, casual fallback');
{
  const { c } = client(false);
  c.VM = { on: true, host: true, hostId: 'p', sc: [5, 5], phase: 'rally', wire: { session: 'local' } };
  const oldResult = { e: 'result', id: 'old-server', sc: [5, 25], sets: [0, 1], session: 'old' };
  c.vmOnNet(oldResult, 'srv');
  assert.equal(c.results, 0); assert.equal(c.VM.sc.join(':'), '5:5'); assert.equal(c.VM.phase, 'rally');
  let resets = 0; c.mrecReset = () => resets++;
  c.vmOnNet({ e: 'start' }, 'srv'); assert.equal(resets, 0, '忽略的重送開賽資料不清除統計');
  c.VM.host = false; c.VM.hostId = 'srv'; c.VM.wire.session = 'current';
  c.vmOnNet(oldResult, 'srv'); assert.equal(c.results, 0, '同裁判的舊場次結算也不接受');
  c.vmOnNet({ ...oldResult, id: 'current-result', session: 'current' }, 'srv'); assert.equal(c.results, 1);
  console.log('PASS stale referee and old-session results ignored; duplicate starts preserve match stats');
}
(async () => {
  for (const code of [4001, 1006, 'silent']) {
    const sockets = [], timers = [], sent = []; let now = 0, heartbeat;
    class Socket {
      constructor() { this.readyState = 1; sockets.push(this); queueMicrotask(() => this.onmessage({ data: JSON.stringify({ k: 'hello', members: [] }) })); }
      send(s) { if (s !== 'ping') sent.push(JSON.parse(s)); }
      close() {}
    }
    const c = { NET: { me: 'p', on: true }, VM: { on: true }, DEV_LOCAL: true, WebSocket: Socket, SRV_ID: 'srv', GUEST_SEAT: null, CUP_WATCH: false, vmAwayMute: () => false, vmAwayFresh: () => false,   /* 12-24 切視窗先代打（07-z-away.js，verify-away-sub 檢查）：這裡人都在 */   /* 12-18 盃賽觀眾開關（07-z-cup-watch.js）：一般選手＝false */   /* 12-17 修檢查：心跳看是不是伺服器裁判的比賽（SRV_ID，07-net.js 的常數；提交 2c60235） */
      setTimeout: (fn, ms) => { if (ms !== 6000) timers.push(fn); return 1; }, clearTimeout() {},
      Date: { now: () => now }, setInterval: fn => { heartbeat = fn; return 1; }, clearInterval() {}, netStatus() {}, vmStop() { c.VM.on = false; }, renderMpList() {}, netCount() {} };
    vm.createContext(c);
    // 12-17 修檢查：連線改成記住分頁什麼時候切回來（NET_VIS／netQuiet，背景斷線不算錯，提交 36b0e51），照原樣抽出來（這裡沒有 document）
    { const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8'); vm.runInContext(net.slice(net.indexOf('const NET_VIS ='), net.indexOf('async function cfTransport(')), c); }
    vm.runInContext(functions('src/gym/game/07-net.js', ['cfTransport']), c);
    const tx = await c.cfTransport('room', 'p', 'ws://test');
    if (code === 'silent') { now = 4000; for (let k = 0; k < 8; k++) heartbeat();   /* 27-01-02 問過一聲、沒回才算斷（背景分頁的計時器一分鐘才跑一次） */ assert.equal(timers.length, 0); now = 16000; heartbeat(); tx.publish('st', {}); }
    else { now += 10000;   /* 開著超過 9 秒才被頂掉＝真的是別的分頁、裝置；剛開就被頂可以接回來（verify-stall-swap「另一台裝置」） */ sockets[0].onclose({ code }); }
    if (code === 4001) { assert.equal(timers.length, 0); assert.equal(c.VM.on, false); assert.equal(sockets.length, 1); }
    else { assert.equal(timers.length, 1); timers.shift()(); await new Promise(setImmediate); assert.equal(sockets.length, 2); assert(sent.some(m => m.t === 'room-match-sync')); sockets[0].onclose({ code: 4001 }); assert.equal(c.VM.on, true, '舊連線晚到的關閉不會停掉新連線'); }
    tx.close();
  }
  console.log('PASS replaced connection stops retrying; ordinary disconnect reconnects and requests match sync');
})().catch(e => { console.error(e); process.exitCode = 1; });
{   // 12-26 伺服器部門：電腦代打中打完、對手離開、自己變房主 → 背景網頁一直請伺服器重送一個多小時，切回來還冒出「連線中斷」
  const said = [], done = () => { const o = client(true); Object.assign(o.c, { netStatus: s => said.push(s), vmSay: s => said.push(s), vmAwayNote() {}, clearTimeout() {}, vmTeamOf: () => 0 }); o.rules.flow.picks = ['p', null, 'q', null]; o.c.roomPlaced = 1; return o; };
  const run = o => { for (let k = 0; k < 8; k++) { o.c.clock += 1500; for (const f of o.timers.splice(0)) f(); } };
  const over = o => { Object.assign(o.c.VM, { on: false, host: false, hostId: 'srv', subMe: true, subSes: 's1', srvDone: false }); o.c.vmOnNet({ e: 'result', id: 'm9', session: 's1', sc: [8, 15] }, 'srv'); assert.equal(o.c.results, 1); assert.equal(o.c.VM.srvDone, true); };
  { const o = done(); o.rules.isHost = o.c.ROOM.isHost = false; over(o); o.sent.length = 0; o.rules.isHost = o.c.ROOM.isHost = true; o.c.roomRulesChanged(o.rules); run(o);
    assert.deepEqual(o.sent.map(([t]) => t), [], '打完了：不請伺服器開賽、不一直要資料'); assert.deepEqual(said, [], '打完了：不顯示連線中斷'); }
  { const o = done(); o.c.roomRulesChanged(o.rules); assert(o.sent.some(([t]) => t === 'srv-start')); over(o); o.sent.length = said.length = 0; run(o);
    assert.deepEqual(o.sent, [], '等開賽的途中收到結算：停下來'); assert.deepEqual(said, []); assert.equal(o.timers.length, 0); }
  { const o = done(); o.c.VM.srvDone = false; o.c.roomRulesChanged(o.rules); run(o); assert(o.sent.some(([t]) => t === 'srv-start') && o.sent.some(([t, d]) => t === 'room-match-sync' && d.stalled), '還沒打完、真的沒開成：照舊一直請'); }
  const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8'); assert(/NET\.cupFresh = 0; if \(!VM\.on\) \{ played = false; VM\.srvDone = false;/.test(net), '盃賽同一頁重新開一場：清掉「打完了」');
  console.log('PASS 打完後留在背景的網頁不再一直問');
}
