require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
const storage = new Map();
const context = vm.createContext({ localStorage: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value)
} });
const codec = read('js/avatar-toy.js').split('// ---------- 材質')[0].replace(/^import .*;$/gm, '').replace(/export /g, '');
vm.runInContext(read('js/real-look.js').replace(/export /g, '') + codec + read('js/jersey.js').replace(/^import .*;$/gm, '').replace(/export /g, '') + read('js/appearance.js').replace(/^import .*;$/gm, '').replace(/export /g, ''), context);
const run = source => vm.runInContext(source, context);
assert.equal(run('needsCreator()'), true);
const old = run('saveLook({...DEFAULT_LOOK, hair: 3, num: 87})');
assert.match(old, /^t2[0-9a-z]{9}\d{2}$/);
assert.equal(run('needsCreator()'), true);   // 舊公仔外觀：要重新建角色
const code = run('saveLook(lookFromReal({...REAL_DEFAULT, hair: 1, num: 87}))');
assert.match(code, /^r2[0-9a-z]{12}\d{2}$/);
assert.equal(storage.get('vb.settings.look'), code);
assert.equal(run('needsCreator()'), false);
assert.equal(run('decodeLook(readLook()).num'), 87);
assert.equal(run('decodeLook(readLook()).real.hair'), 1);
assert.equal(run('normalizeLook(readLook())'), code);
assert.equal(run("normalizeLook('old-character')"), run('encodeLook(DEFAULT_LOOK)'));
assert.equal(run("normalizeLook('t2zzzzzzzzz99')"), run('encodeLook({...DEFAULT_LOOK,num:99})'));
assert.equal(run("aiLook('ai12')"), run("aiLook('ai12')"));
assert.notEqual(run("aiLook('ai12')"), run("aiLook('ai11')"));
for (const mine of ['null', "aiLook('coach1')", "aiLook('coach2')"]) {   // 練習模式的 6 個人：臉型、髮型都不一樣，也不像玩家
  const looks = run(`[0,1,2,3,4,5].map(k => decodeLook(practiceLook(k, ${mine})).real)`), me = run(`decodeLook(${mine}).real`);
  const all = me ? [me, ...looks] : looks;
  for (const key of ['face', 'hair']) assert.equal(new Set(all.map(q => q.sex + '/' + q[key])).size, all.length, `${mine} ${key}`);
  assert.equal(run(`practiceLook(2, ${mine})`), run(`practiceLook(2, ${mine})`));
}
for (const team of [-1, 0, 1, undefined]) {
  context.team = team;
  assert.equal(run('teamKit(team)'), team === 1 ? 'blue' : 'orange');
}
console.log('PASS storage, first-entry decision, legacy fallback, deterministic AI and team kits');

async function introFlow(saved, hash = '', who = 'account') {
  const elements = new Map(), events = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: false, inert: true, open: false,
      classList: { add() {}, remove() {} }, listeners: {},
      addEventListener(event, fn) { this.listeners[event] = fn; },
      focus() {}, close() { this.open = false; }, showModal() { this.open = true; },
      getContext() { return null; } });
    return elements.get(id);
  };
  let finishCreator, opened = 0;
  const c = vm.createContext({
    window: {}, document: { getElementById: element, body: element('body') },
    matchMedia: () => ({ matches: true, addEventListener() {} }), location: { hash, search: '', pathname: '/' }, history: { replaceState() {} },
    addEventListener() {}, dispatchEvent: event => events.push(event.type), Event,
    Image: class {}, setTimeout, clearTimeout, cancelAnimationFrame() {},
    requestAnimationFrame() { return 1; },
    load: async file => file === './account-flow.js' ? { accountGate: async () => who } : file === './appearance.js' ? { needsCreator: () => !saved || who === 'guest' /* 12-24 訪客不捏臉，直接進大廳 */ } : {
      editAppearance: () => { opened++; return new Promise(resolve => { finishCreator = resolve; }); }
    }
  });
  vm.runInContext(read('js/intro.js').replace(/import\(/g, 'load('), c);
  if (!hash) element('start').listeners.click();
  for (let i = 0; i < 5; i++) await new Promise(setImmediate);
  assert.equal(opened, saved ? 0 : 1);
  if (!saved) {
    assert.equal(c.window.VBIntro.entered, false);
    element('start').listeners.click();
    assert.equal(opened, 1);
    finishCreator(true); await new Promise(setImmediate);
  }
  assert.equal(c.window.VBIntro.entered, true);
  assert.equal(element('lobby-shell').inert, false);
  assert.deepEqual(events, ['vb-lobby-enter']);
}

(async () => {
  await introFlow(false); await introFlow(true);
  await introFlow(false, '#lobby'); await introFlow(true, '#lobby'); await introFlow(true, '#lobby', 'guest');
  console.log('PASS actual intro flow, repeated clicks and hash entry');
  for (const file of ['js/appearance.js', 'js/character-panel.js', 'js/intro.js', 'js/lobby.js', 'js/avatar-toy.js', 'js/creator.js']) {
    const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: read(file), encoding: 'utf8' });
    assert.equal(result.status, 0, file + result.stderr);
  }
  const gym = read('gym.html');
  assert(gym.includes('makeToyAvatar(look, kitArg)') && gym.includes('attachReal(av, look, kitArg, 1)'));   // 新角色跟著看不見的公仔骨架
  assert(gym.includes('const dch = normalizeLook(d.ch);'));
  assert(gym.includes("ch: myChar() || 'none'"));
  assert(gym.includes('refreshPeerAppearance(p2);'));
  assert(!gym.includes('openCreator('));
  assert(read('index.html').includes('id="party-stage"')); // WEB-027：角色資訊改為中央大廳舞台
  assert(read('index.html').includes('"three/addons/":'));
  console.log('PASS module syntax and normal game/lobby integration entry points');
})().catch(error => { console.error(error); process.exitCode = 1; });
