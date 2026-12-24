// 12-22 盃賽替補上場（使用者「用球隊名義報名、替補球員 要做」、替補選「局間可換＋斷線先替補」）
// 一、主機 renameSeat：座位代號不變、換成替補的名字；替補連進來（fresh）馬上交給他、名字是替補的；換回冷卻清掉
// 二、伺服器 server/rt/server.mjs：只有局間休息／暫停中能換、要名單上的名字對得上；斷線被電腦代打的座位，同隊替補在觀眾席就自動換上；
//     換下來的人移出房間、不算中途離開、收到 cup-bench；舊比賽頁連回來也叫他改成觀眾
// 三、網頁：收到 cup-in／cup-bench／cup-bl、局間面板有替補列（按兩次才送）
// （完整的連線流程用本機假台北伺服器測過：交接/盃賽本機測試/e2e-bench.mjs）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  // 一
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const out = [], h = new MatchHost((t, d) => out.push([t, d]), () => {});
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: '小明', p2: '阿明' }, rules: { speed: 0.7 }, requireFrameAck: true });
  clearInterval(h.timer);
  for (let i = 0; i < 30; i++) { T += 1000 / 60; h.frameAcks?.set('p1', T); h.frameAcks?.set('p2', T); h.tick(); }
  assert.equal(typeof h.renameSeat, 'function', '主機要有 renameSeat');
  // 先讓 p2 被代打、換回一次（下一次換回要等冷卻）
  h.subAi('p2'); h.receive('room-match-sync', { fresh: 1 }, 'p2'); assert(!h.subbed.has('p2'), '第一次換回');
  h.subAi('p2'); h.receive('room-match-sync', {}, 'p2'); assert(h.subbed.has('p2'), '剛換回又被代打：要等冷卻（不是 fresh 不換回）');
  h.renameSeat('p2', '路過');
  assert.equal(h.subInfo.get('p2').name, '路過', '代打中先記替補的名字');
  const n = out.length; h.receive('room-match-sync', {}, 'p2');
  const ev = out.slice(n).find(([t, d]) => t === 'vm' && d.e === 'unsub');
  assert(ev && ev[1].id === 'p2' && ev[1].name === '路過', '替補連進來馬上交給他（換人清掉冷卻）、名字是替補的：' + JSON.stringify(ev && ev[1]));
  assert(!h.subbed.has('p2') && h.g.VM.names.p2 === '路過', '座位 p2 現在是路過（真人）');
  h.renameSeat('p1', '不在代打');   // 沒被代打的座位：不會怎樣
  assert.equal(h.g.VM.names.p1, '小明');
  h.stop?.();

  // 二
  const sv = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  const fn = (name) => { const i = sv.indexOf('function ' + name + '('); assert(i >= 0, '少了 ' + name); return sv.slice(i, sv.indexOf('\n}\n', i)); };
  const sub = fn('cupSubMsg'), swap = fn('cupBenchSwap'), fill = fn('cupBenchFill'), list = fn('cupBenchList');
  assert(/h\.g\.VM\.brk/.test(sub) && /rk\.byId\.get\(me\.id\) !== me\.player/.test(sub) && /allow\('cupsub:'/.test(sub), '換人只在局間休息／暫停、要是這個座位的本人、有限速');
  assert(/String\(d\?\.n \|\| ''\)/.test(sub) && /cupBenchList\(name, ws\)/.test(sub), '名字對不上：不換、回最新名單');
  assert(/benchWs\(set, x\.player\)/.test(swap) && /if \(!bw\) return false/.test(swap), '替補要在觀眾席才換');
  assert(/h\.subAi\(A, /.test(swap) && /renameSeat/.test(swap) && /rk\.byId\.set\(A, x\.player\)/.test(swap) && /rk\.quit\?\.delete\(A\)/.test(swap), '電腦先接手、座位改成替補的帳號');
  assert(/bl\.splice\(b, 1\)/.test(swap) && /bl\.push\(\{ player: aPl/.test(swap), '替補離開名單、換下來的人進替補名單');
  assert(/t: 'cup-in'/.test(swap) && /t: 'cup-bench'/.test(swap) && /o\.meta\.replaced = true; set\.delete\(o\)/.test(swap), '叫替補進場、換下來的人改觀眾（不算中途離開、先移出房間）');
  assert(/h\.subbed/.test(fill) && /'drop'/.test(fill) && /!o\.meta\.w/.test(fill), '只換斷線被代打、本人沒連著的座位');
  assert(/!o\.meta\?\.w/.test(list) && /in: benchWs/.test(list), '替補名單只送場上的人、帶誰在觀眾席');
  assert(/h\.onSub = \(id, why\) => \{[^\n]*rk\?\.cup\) setTimeout\(\(\) => cupBenchFill\(name\)/.test(sv), '有人被電腦代打：看有沒有替補可以換上');
  assert(/if \(watch && rk\?\.cup\?\.bench\?\.some\([^\n]*cupBenchFill\(name\); cupBenchList\(name\)/.test(sv), '替補進觀眾席：補斷線的座位、更新名單');
  assert(/rk\.cup\?\.bench\?\.some\(t => t\.some\(x => x\.player === player\)\)\) try \{ ws\.send\(JSON\.stringify\(\{ k: 'm', t: 'cup-bench'/.test(sv), '被換下的人用舊比賽頁連回來：叫他改成觀眾');
  const wline = sv.indexOf("if (me.w) { if (m.k === 'm' && m.t === 'room-match-sync')"), sline = sv.indexOf("m.t === 'cup-sub') { cupSubMsg(name, ws, m.d)");
  assert(wline > 0 && sline > wline, '觀眾不能送換人');

  // 三
  const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8'), cw = fs.readFileSync(path.join(root, 'src/gym/game/07-z-cup-watch.js'), 'utf8'), br = fs.readFileSync(path.join(root, 'src/gym/game/13-z-set-break.js'), 'utf8');
  assert(/t === 'cup-in' \|\| t === 'cup-bench' \|\| t === 'cup-bl'\) \{ if \(from === 'srv' && typeof cupSeatMsg === 'function'\) cupSeatMsg\(t, d\)/.test(net), '網頁只收伺服器送來的換人訊息');
  assert(/t === 'cup-in' && CUP_WATCH/.test(cw) && /q\.delete\('watch'\); q\.delete\('benched'\); q\.set\('me', d\.me\); q\.set\('back', '1'\)/.test(cw), '替補（觀眾頁）用座位代號重新進房');
  assert(/t === 'cup-bench' && !CUP_WATCH/.test(cw) && /q\.set\('watch', '1'\)/.test(cw), '換下來的人改成觀眾頁');
  assert(/CUPB\.arm !== key/.test(cw) && /publish\('cup-sub', \{ k, n \}\)/.test(cw), '按兩次才送換人');
  assert(/class="bk-sub" hidden/.test(br) && /x\) => x && x\.in/.test(br) && /cupBenchAsk\(\)/.test(br), '局間面板：只列在觀眾席的替補、打開時要最新名單');
  assert(/&quot;/.test(br), '名字放進按鈕要跳脫（不刪字，送出的名字才對得上）');
  assert(/\bcupSeatMsg\b/.test(fs.readFileSync(path.join(root, 'tools/build-headless.cjs'), 'utf8')), '伺服器版遊戲程式：cupSeatMsg 要有空殼');
  console.log('PASS cup bench（替補：主機換名字、只在局間／暫停換、斷線自動補、換下改觀眾、網頁面板）');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
