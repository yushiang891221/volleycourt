// 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：同一顆鍵在每種模式都要走同一套。
// 真的程式抽出來跑：每種模式擺好當時的狀態，問「手機舉球是不是比賽那一套」「早一點按算不算」。加新模式、在判斷裡多排除一種，這裡就會停
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const G = path.join(__dirname, '../src/gym/game'), read = (f) => fs.readFileSync(path.join(G, f), 'utf8').replace(/\r\n/g, '\n');
const files = fs.readdirSync(G).filter((f) => f.endsWith('.js')), all = new Map(files.map((f) => [f, read(f)]));
const fn = (name) => { for (const s of all.values()) { const i = s.search(new RegExp('^function ' + name + '\\(', 'm')); if (i < 0) continue; const one = s.slice(i, s.indexOf('\n', i)); return /\}\s*(\/[/*].*)?$/.test(one) ? one : s.slice(i, s.indexOf('\n}', i) + 2); } throw new Error('找不到 ' + name); };
const court = {}, SETS = { feel: null, third: true };
// 每種模式當下的狀態。新增模式請加在這裡
const MATCH = { VM: { on: true, phase: 'rally', c: court } }, PRAC = { VM: { on: false, phase: 'dead' }, practiceRoom: true };
const MODES = {
  '比賽': MATCH, '跟電腦打': { ...MATCH, VM: { ...MATCH.VM, host: true } }, '娛樂模式': { ...MATCH, VM: { ...MATCH.VM, fun: 'ice' } },
  '訪客場 教學中': { ...MATCH, TRIAL: true, TEACH: { on: true }, SETT: { stage: 0 }, teaching: true }, '訪客場 教完': { ...MATCH, TRIAL: true, TEACH: { on: false, learned: true } }, '訪客場 按跳過': { ...MATCH, TRIAL: true, TEACH: { on: false, skip: true } },
  '打一球 教學中': { ...MATCH, TEACH: { on: true, one: true }, SETT: { stage: 0 }, teaching: true }, '打一球 之後': { ...MATCH, TEACH: { on: false, one: true, skip: true } },
  '自由練習': PRAC, '陪練對碰': { ...PRAC, VB: { npc: {} } }, '專項：舉球': { ...PRAC, TUT_COACH: { id: 'set', drill: { mode: 'fset' }, court, sg: 1 } }, '挑戰：舉進籃框': { ...PRAC, TUT_COACH: { id: 'set', drill: { mode: 'set', ch: true }, court, sg: 1 } },
  '新手教學：舉球課': { ...PRAC, TUT_COACH: { id: 'set', court, sg: 1 } }, '小教室：扣球課': { ...PRAC, TUT_COACH: { id: 'atk', court, sg: 1 } },
};
function env(m, o = {}) {
  const W = { on: true, joy: null }, c = { console, Math, performance, document: { querySelector: () => null }, location: { hostname: 'playone.fyi', search: '' }, walk: W, RP: { on: false }, LOBBY_MODE: false, TRIAL: false, TEACH: null, SETT: null, SPK: null, BLKT: null, RECT: null, practiceRoom: false, NET: { on: false }, skill: {}, VB: {}, TUT_COACH: {}, PHONE_VIEW: true, TP: { manual: null }, PF: { on: true, want: true },
    VBSettings: { values: { ...SETS, ...o.set }, setHelp: o.help || 0 }, roomViewLock: () => o.lock || null, roomSpectator: () => false, vmTeamOf: () => 0, vmMe: () => 'me', vbExtMine: () => false, vbCourt: () => ({ c: court, lx: 3 }), vbPep: () => ({ x: 0, z: 0 }), ...m }; c.window = c; vm.createContext(c);
  if (o.pc) { c.PF.on = false; c.PHONE_VIEW = false; }
  for (const n of ['tpActive', 'pfPrac', 'pfPracT', 'pfMatch', 'pfCam', 'earlyTeach', 'setHoldUse']) vm.runInContext(fn(n), c);
  vm.runInContext(/^const vbSetPhone = .*$/m.exec(all.get('11-volley-control.js'))[0], c);
  vm.runInContext(/^const SH_LIVE = .*$/m.exec(all.get('11-y-z-set-hold.js'))[0] + '\n' + /^const SH_ON = .*$/m.exec(all.get('11-y-z-set-hold.js'))[0] + '\n' + /^const setHoldOn = .*$/m.exec(all.get('11-y-z-set-hold.js'))[0], c); return c;
}
const bad = [];
for (const [name, m] of Object.entries(MODES)) {
  for (const feel of [null, true, false]) { const c = env(m, { set: { feel } }); if (feel === false) c.PF.on = c.PF.want = false; if (!c.setHoldUse('set', false)) bad.push(`${name}（手感 ${feel === null ? '沒選過' : feel ? '新' : '舊'}）：手機舉球不是比賽那一套`); }
  if (env(m, { pc: true }).setHoldUse('set', false)) bad.push(`${name}：電腦不能用手機的舉球`);
  for (const help of [1, 2]) if (env(m, { help }).setHoldUse('set', false)) bad.push(`${name}：舉球輔助選了${help === 1 ? '半輔助' : '關'}，這裡還是全輔助`);
  for (const o of [{ lock: 'first' }, { first: true }]) { const c = env(m, o); if (o.first) c.TP.manual = false; if (c.tpActive() || !c.setHoldUse('set', false)) bad.push(`${name}（第一人稱）：手機舉球不是比賽那一套`); }
  for (const pc of [false, true]) for (const third of [true, false]) { const c = env(m, { pc, set: { third } }); if (!!c.tpActive() !== third) bad.push(`${name}（${pc ? '電腦' : '手機'}，設定${third ? '開' : '關'}）：預設視角跟比賽不一樣`); }
  for (const pc of [false, true]) { const c = env(m, { pc }); if (c.earlyTeach() !== !!m.teaching) bad.push(`${name}（${pc ? '電腦' : '手機'}）：早一點按${m.teaching ? '教學中不該算' : '沒有算'}`); }
}
assert.deepEqual(bad, []);
for (const [n, s] of [['setHoldUse', fn('setHoldUse')], ['pfMatch', fn('pfMatch')]]) assert.doesNotMatch(s.replace(/\/\*.*?\*\/|\/\/.*$/gm, ''), /TEACH|SETT|TRIAL/, n + ' 不能再把某一種模式排除掉');
{ // 教學、提示的字：手機不能再教「按住＝力道、拖一點、另一指點背舉」那套舊的
  const tut = fs.readFileSync(path.join(__dirname, '../js/tutorial.js'), 'utf8'), st = read('13-z-set-teach.js');
  assert.match(tut, /點一下「舉球」/); assert.match(tut, /往右滑/); assert.doesNotMatch(tut.replace(/const SET4O=\[.*?\], old/, ''), /往右拖一點|另一指點「背舉」/); assert.match(st, /settNew\(\) \? \{ 'go!': '[^']*點一下「舉球」'/);
}
console.log(`verify-same-set：${Object.keys(MODES).length} 種模式，手機舉球同一套（第一人稱也是）、電腦手機的預設視角都照設定、早一點按都算（教學中除外）`);
