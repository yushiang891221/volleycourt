// 12-27 玩家「有時會發生無法發球的問題」：輪到我發球、等哨音時網路卡住 → 哨音掉了，怎麼按都發不出去、被判 8 秒。用遊戲真的那幾段程式跑一遍
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, name) => { const a = s.indexOf(`\nfunction ${name}(`); assert(a >= 0, '找不到 ' + name); const line = s.slice(a + 1, s.indexOf('\n', a + 1)); return /\}\s*(\/\/.*|\/\*.*\*\/)?$/.test(line) && (line.match(/\{/g) || []).length === (line.match(/\}/g) || []).length ? line : s.slice(a + 1, s.indexOf('\n}', a) + 2); };
const net = read('07-net.js'), m2 = read('12-match-2v2.js'), m6 = read('13-match-6v6.js');
const code = ['vmNoBallWatch', 'vmMyServe', 'vmWhistleLost', 'vmSrvNo', 'vmSrvNoText', 'vmSrvLate'].map((n) => cut(net, n)).concat(['vmWhistle', 'vmServeOK'].map((n) => cut(m2, n))).join('\n');
assert(/d\.e === 'serve' && d\.id === NET\.me\) \{\n\s*if \(VM\.wire\) vmMyServe\(VM\.wire, d\.seq, performance\.now\(\)\)/.test(m6), '收到「換你發球」要記時間'); assert(/if \(d\.pt\) vmSrvLate\(d\.pt\.why\)/.test(m6), '得分時要看是不是自己超過 8 秒');
function game(sc = [3, 4]) {
  const T = { now: 1000 }, notes = [], w = {};
  const c = vm.createContext({ performance: { now: () => T.now }, NET: { me: 'me', tx: { publish() {} } }, walk: { hold: null }, balls: [], skill: {}, VM: { on: true, phase: 'dead', host: false, sc, sg: 1, whT: 0, srvDl: 0, wire: w }, errReport: { note: (k, m, x) => notes.push([m, x]) }, toast() {}, sfx() {}, vbAudioEvent() {}, Math, Number, Object, console });
  vm.runInContext(code + `\nfunction vmPrepServe() { VM.phase = 'serve'; VM.whT = Infinity; VM.srvDl = Infinity; walk.hold = {}; }`, c);
  const ms = (e, r) => { if (e === 'serve') { c.vmMyServe(w, r, T.now); c.vmPrepServe(); } else c.vmWhistle(); };
  const run = (sec, r, server = 'me') => { for (const end = T.now + sec * 1000; T.now < end;) { T.now += 50; c.VM.phase = 'serve'; c.vmNoBallWatch(w, { phase: 'serve', server, round: r }, T.now); } };
  return { c, T, notes, w, ms, run, ok: () => c.vmServeOK() };
}
let n = 0; const t = (name, f) => { f(); n++; console.log('過：' + name); };
t('平常：吹哨前不能發、吹了就能發，不會自己多吹', () => { const g = game(); g.ms('serve', 8); g.run(2.4, 8); assert(!g.ok()); g.ms('whistle'); assert(g.ok()); const dl = g.c.VM.srvDl; g.run(5, 8); assert.equal(g.c.VM.srvDl, dl); assert.equal(g.notes.length, 0); });
t('等哨音時卡 5 秒、哨音掉了：線一回來就能發，有 8 秒', () => { const g = game(); g.ms('serve', 8); g.run(0.7, 8); g.T.now += 5000; g.run(0.1, 8); assert(g.ok()); assert(g.c.VM.srvDl - g.T.now > 7800); assert.equal(g.notes.length, 1); });
t('卡很短、還沒到吹哨時間：照樣等哨音，不會偷跑', () => { const g = game(); g.ms('serve', 8); g.run(0.5, 8); g.T.now += 1000; g.run(0.9, 8); assert(!g.ok()); });
t('第一球等 10.5 秒：不會提早', () => { const g = game([0, 0]); g.ms('serve', 1); g.run(10.4, 1); assert(!g.ok()); g.run(1, 1); assert(g.ok()); });
t('沒收到換你發球、自己補球（哨音早就吹過）：也能發', () => { const g = game(); g.run(4, 8); assert(g.c.walk.hold); assert(g.ok()); });
t('比賽暫停中不補；上一球的時間不會拿來用', () => { const g = game(); g.ms('serve', 8); g.c.VM.netPaused = true; g.run(6, 8); g.c.VM.netPaused = false; assert(!g.ok()); g.run(2, 8); assert(!g.ok(), '暫停完接著等哨音，不能一恢復就自己吹'); g.ms('serve', 10); g.run(1, 10); assert(!g.ok()); });
t('被判 8 秒才回報，帶著被擋的原因；別人超時不報', () => { const g = game(); g.ms('serve', 8); g.run(1, 8); g.ok(); g.ok(); g.c.vmSrvLate('發球超過 8 秒（我）'); assert.equal(g.notes.length, 1); assert.equal(g.notes[0][1].no, 'whistle2'); g.c.vmSrvLate('發球出界'); g.run(1, 9, 'you'); g.c.vmSrvLate('發球超過 8 秒（別人）'); assert.equal(g.notes.length, 1); });
console.log(`PASS serve-whistle：${n} 種`);
