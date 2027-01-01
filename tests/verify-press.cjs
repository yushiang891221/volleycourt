'use strict';
// 每顆鍵都要有反應（src/gym/game/08-z-press.js，12-29 使用者「所有手機和電腦的按鍵都要確保按了能及時有反應 沒辦法的至少要有回饋」）
//   電腦：真的按鍵程式（09-replay.js）＋真的起跳、撲救、接球、抬手、揮臂，每顆鍵 × 每種情況：不是有做就是準心會抖，不能兩樣都沒有、也不能兩樣都有
//   手機：每顆動作鍵都走同一個檢查；新加的鍵沒登記就不過
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { engine, source } = require('./tutorial-engine.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'), SRC = read('src/gym/game/08-z-press.js'), touch = read('src/gym/game/17-touch.js'), rep = read('src/gym/game/09-replay.js'), st = read('js/settings.js');
const KD = (() => { const i = rep.indexOf("addEventListener('keydown', (e) => {\n  if (!walk.on || VBSettings.isOpen) return;"), j = rep.indexOf('\n}, true);', i); assert(i > 0 && j > i, '找不到電腦的按鍵程式'); return rep.slice(i, j + 10); })();
function game({ early = false } = {}) {
  const f = engine(), c = f.c, W = c.walk, on = {}, later = [], fx = []; let now = 5000; f.setTime(now);
  const mk = (id) => ({ id, hidden: false, dataset: {}, textContent: '', getClientRects() { return this.gone ? [] : [1]; }, classList: { toggle() {}, add() {}, remove() {} }, animate(k, o) { fx.push([k[0].translate ? '抖' : '縮', id, o.duration]); } }), E = {}; c.$ = (id) => E[id] || (E[id] = mk(id)); c.document = { querySelector: () => c.$('記分板') };
  const no = () => {}; Object.assign(c, { addEventListener: (t, h) => (on[t] ||= []).push(h), setTimeout: (h, ms) => { later.push([ms || 0, h]); return later.length; }, clearTimeout: no, matchMedia: () => ({ matches: false }), VBSettings: { values: { sensitivity: 1, keys: {} }, key: (e) => e.k, isOpen: false },
    RP: { on: false }, HL: {}, EMO: { menu: null }, SETM: { m: null }, IT: { hold: null }, roomSpectator: () => false, roomViewLock: () => false, vbClickOK: () => true, locked: () => true, okOn: () => false, vbManualSetOn: () => true, vbManualSetCancel() { W.setAim = null; }, vbManualSetHud: no, vbChgHud: no, vbOverheadCancel: no, vbTossStart() { W.tossChg = { t: 0 }; }, itUse: no, vbSetPhone: () => false, vbDivePush: () => null, vmTeamOf: () => 0, skillPress: no, togglePracticeCart: no, closeReplay: no, netSubbed: () => false, practiceKeysRender: no, atkKeyDown() { c.vbPrimaryDown(false); }, vbHandVec: no, EARLY: { on: early, q: null, wait: false } });
  c.emoMenuOpen = () => { if (W.dive || W.down > 0) return; c.EMO.menu = {}; }; c.window.innerWidth = 1366; Object.assign(c.STA, { v: 1, lock: false, warnT: -1e9, useT: 0 });
  Object.assign(c.VM, { on: true, phase: 'rally', team: [['me', 'a'], ['b', 'd']], ai: new Map(), poss: [], touch: { team: 0, n: 1, last: 'a' } });
  vm.runInContext(SRC, c); for (const n of ['vbPrimaryDown', 'vbChargeStart', 'vbManualSetPrepare', 'staWarn', 'staGame', 'staUse', 'vbDive', 'vbReceive', 'vbJump', 'vbAttack']) vm.runInContext(source(n), c); vm.runInContext(KD, c);
  c.staFree = () => false; c.staCost = (k) => (k === 'dive' ? 0.39 : 0.05);
  const ev = (t, o) => { for (const h of on[t] || []) h({ preventDefault() {}, stopPropagation() {}, target: null, repeat: false, code: '', key: '', ...o }); }, flush = () => { for (const q of later.splice(0)) if (!q[0]) q[1](); };
  const wait = (ms) => { f.setTime(now += ms); };
  return { c, W, fx, wait, ev, press(k) { if (k === 'mouse1' || k === 'mouse2') { const b = k === 'mouse1' ? 0 : 2; ev('pointerdown', { button: b, pointerType: 'mouse' }); c.vbPrimaryDown(b === 2); } else ev('keydown', { k }); flush(); }, up(k) { ev('keyup', { k }); flush(); } };
}
const air = (block) => ({ y: 0.5, vy: 2, vx: 0, vz: 0, g: 8.4, block, t: 0.2 }), STATE = {
  來回中: () => {}, 等別人發球: (g) => { g.c.VM.phase = 'serve'; }, 死球: (g) => { g.c.VM.phase = 'dead'; }, 剛起跳: (g) => { g.W.air = air(false); }, 攔網中: (g) => { g.W.air = air(true); }, 起跳前: (g) => { g.W.jumpPrep = { t: 0, kind: 'attack' }; },
  撲出去: (g) => { g.W.dive = { t: 0.1, vx: 0, vz: 0 }; }, 倒地: (g) => { g.W.down = 0.9; }, 炫技中: (g) => { g.W.emote = { keyframes: [] }; }, 坐著: (g) => { g.W.sit = {}; }, 觀戰: (g) => { g.c.roomSpectator = () => true; g.c.vbClickOK = () => false; } };
const vis = (g) => { const W = g.W, C = g.c, stuck = W.dive || W.down > 0 || W.emote; return [W.air, W.jumpPrep, W.dive, W.recv, W.setAim, stuck ? null : W.charge, stuck ? null : W.swing, W.tossChg, C.EMO.menu, C.SETM.m]; };
const KEYS = ['v', 'sf', 'oh', 'b', ' ', 'atk', 't', 'item', 'mouse1', 'mouse2']; let n = 0; const table = {};
for (const [name, set] of Object.entries(STATE)) for (const k of KEYS) {
  const g = game(); set(g); const a = vis(g); g.press(k); if (name === '觀戰' && k === 'mouse1') continue;   // 觀戰點畫面是換視角
  const b = vis(g), did = b.some((v, i) => v !== a[i] && v) || !!(g.W.jumpPrep && g.W.chargeArm) /* 0.1 秒內就離地開始蓄力 */, shook = g.fx.some((x) => x[0] === '抖' && x[1] === 'wk-cross'), arm = g.fx.some((x) => x[0] === '縮'); n++;
  assert(did || shook || arm, `${name}按「${k}」：完全沒反應`); assert(!(shook && (did || arm)), `${name}按「${k}」：有做卻又抖，看不懂`); (table[name] ||= {})[k] = did ? '有做' : arm ? '準心縮' : '抖';
}
if (process.env.SHOW) console.table(table);
for (const [s, k] of [['倒地', ' '], ['倒地', 'mouse1'], ['倒地', 'mouse2'], ['倒地', 'v'], ['攔網中', 'sf'], ['死球', 'sf'], ['炫技中', 'mouse1'], ['觀戰', 'b']]) assert.equal(table[s][k], '抖', s + k);
for (const [s, k] of [['來回中', 'v'], ['來回中', 'b'], ['來回中', ' '], ['剛起跳', 'mouse1'], ['來回中', 't']]) assert.equal(table[s][k], '有做', s + k);
{ const g = game(); g.W.down = 2; for (let i = 0; i < 10; i++) { g.press('b'); g.wait(30); } assert.equal(g.fx.length, 2, '連按：抖完才再抖，不會一直閃 ' + g.fx.length); assert.equal(g.fx[0][2], 260); }
{ const g = game(); g.W.keys.add('shift'); g.c.STA.v = 0.1; g.press('v'); assert(!g.W.dive && g.fx.some((x) => x[1] === 'sta'), '沒體力撲不出去：體力條要抖'); const h = game(); h.W.keys.add('shift'); h.W.down = 0.9; h.press('v'); assert(!h.fx.some((x) => x[1] === 'sta') && h.fx.some((x) => x[1] === 'wk-cross'), '倒地：只有準心抖，看得出差別'); }
{ const g = game(); g.c.STA.v = 0; g.c.STA.lock = true; for (let i = 0; i < 60; i++) { g.c.staWarn(); g.wait(16); } assert.equal(g.fx.length, 1, '一直按著跑：體力條只抖一次'); g.wait(500); g.c.staWarn(); assert.equal(g.fx.length, 2, '放開再跑：再抖一次'); }
{ const g = game({ early: true }); g.W.down = 0.9; g.c.EARLY.wait = true; g.press('v'); assert.equal(g.fx.length, 0, '先記住等站起來：不抖'); g.up('v'); assert.equal(g.fx.length, 1, '還沒站起來就放開＝沒做到，要抖'); }
{ const g = game(); g.c.RP.on = true; g.c.RP.hl = {}; g.c.$('rp-skip').hidden = false; g.press('b'); assert.deepEqual(g.fx.map((x) => x[1]), ['rp-skip'], '重播中按動作鍵：抖「跳過」'); g.wait(300); g.press('mouse2'); assert.equal(g.fx.length, 2, '重播中按右鍵：也抖「跳過」'); }
{ const g = game(); g.c.RP.on = true; g.c.RP.hl = {}; g.c.$('rp-skip').gone = true; g.press('b'); assert.deepEqual(g.fx.map((x) => x[1]), ['記分板'], '電腦一個人打、畫面上沒有「跳過」：抖記分板'); }
console.log(`過：電腦 ${n} 種（每顆鍵 × 每種情況）都有反應，連按不會一直閃，沒體力和倒地分得出來`);
{ const g = game(); g.c.$('wk-cross').gone = true; g.W.down = 2; g.press('b'); assert.deepEqual(g.fx.map((x) => x[1]), ['記分板'], '沒有準心的玩法：抖記分板'); }
{ const g = game(); g.W.joyRun = true; g.press('v'); assert(!g.W.dive && g.W.recv?.hold, '手機搖桿推到底按「接」：就是接球，不會撲'); const k = game(); k.W.keys.add('shift'); k.press('v'); assert(k.W.dive, '鍵盤按著衝刺鍵按接球：照樣撲'); }
// 新加的鍵要登記：不是會檢查的（act），就是自己看得到反應的（own，要寫是什麼反應）
const g0 = game(), P = vm.runInContext('PRS', g0.c), all = [...st.slice(st.indexOf('const bindings = ['), st.indexOf('];', st.indexOf('const bindings = ['))).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\['([^']+)','[^']*','[^']*'\]/g)].map((m) => m[1]); assert(all.length >= 24, '設定裡的鍵沒讀到 ' + all.length);
for (const k of all) assert(P.act.includes(k) || P.own[k], `設定裡的鍵「${k}」沒有登記按下去的反應（08-z-press.js 的 act 或 own）`);
// 手機：動作鍵只有一個入口，按下去前後各看一次；不能按的時候（暫停、重播）也有回饋；倒地先按著、沒等到就放開也有
const down = touch.slice(touch.indexOf('    const down = (e) => {'), touch.indexOf("    b.addEventListener('pointerdown', down);")); assert(down.length > 500);
const at = (s) => { const i = down.indexOf(s); assert(i > 0, '手機按鍵少了 ' + s); return i; }; assert(at('PA = pressNow()') < at('EK = earlyPad(b, A') && at('A.down && A.down(p)') < down.lastIndexOf('pressNo(b,'), '順序不對');
assert(/if \(!ok\(\)\) \{ if \(walk\.on && !window\.__rkOn\) pressNo\(RP\.on \? pressSkip\(\) : b/.test(down)); assert(/if \(q\.wait && [^;]*pressNo\(b/.test(touch));
const shell = read('src/gym/shell.html'), acts = [...shell.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]); assert.deepEqual([...new Set(acts)].sort(), ['block', 'bump', 'dive', 'pass', 'set', 'spike'], '新的動作鍵：先確定按下去有反應，再加進這裡');
for (const m of shell.matchAll(/<button[^>]*data-act=[^>]*>/g)) { assert(/data-press-off/.test(m[0]) && /data-busy-off/.test(m[0]), '動作鍵要跟大廳的 press.js 分開：' + m[0]); assert(!/data-why|title=/.test(m[0]), '比賽中不跳字：' + m[0]); }
// 面板、選單、☰、視角、炫技：用大廳那支共用的 js/press.js（按下去變亮縮一下、鎖住的抖、等伺服器時變處理中）；可以按的一定要是按鈕標籤，不然它抓不到
assert(/<script src="js\/press\.js\?v=\w+" defer><\/script>/.test(shell), '比賽頁要掛 js/press.js'); assert(/gym\(\\\.html\)\?\$\/\.test\(location\.pathname\)\) return;/.test(read('js/press.js')), 'js/press.js 在比賽頁不能看連線送出');
{ // 12-29 使用者「炫技表 不論能不能用全部都是黑色的」：輪盤也用 data-no，被 press.js 整圈壓黑。press.js 自己掛的記號，別的地方不能拿去做別的意思（名字直接從 press.js 讀，以後新加的也管得到）
  const P = read('js/press.js'), own = [...new Set([...P.matchAll(/(?:remove|has|set)Attribute\('data-([a-z-]+)'/g), ...P.matchAll(/dataset\.([a-zA-Z]+) = /g)].map((m) => m[1]))].sort(); assert.deepEqual(own, ['busy', 'no', 'press', 'up'], 'press.js 的記號換了：先查別的地方有沒有用同一個名字');
  const n = own.join('|'), bad = new RegExp(`data-(?:${n})(?![\\w-])|dataset\\??\\.(?:${n})\\b|dataset\\[\\s*['"\`](?:${n})['"\`]|dataset,\\s*\\{[^}]*\\b(?:${n})\\s*:`);
  for (const x of ['<g data-no="1">', 'el.dataset.no = 1', '.emo-menu[data-no] {', "e.dataset['busy']", 'Object.assign(e.dataset, { up: 1 })']) assert(bad.test(x), '這條檢查抓不到 ' + x); for (const x of ['data-no-swipe', 'data-press-off', 'dataset.busyOff', 'dataset.note']) assert(!bad.test(x), '誤抓 ' + x);
  const files = [], walk = (d) => { for (const e of fs.readdirSync(path.join(__dirname, '..', d), { withFileTypes: true })) { const f = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (d && !/vendor|node_modules/.test(f)) walk(f); } else if (/\.(js|css|html)$/.test(f) && !/\.min\.js$/.test(f) && !['js/press.js', 'gym.html'].includes(f)) files.push(f); } }; walk(''); walk('js'); walk('css'); walk('src/gym'); assert(files.length > 100, '沒讀到檔案 ' + files.length);
  const hit = []; for (const f of files) read(f).split('\n').forEach((l, i) => { if (bad.test(l.replace(/\/\*.*?\*\/|(^|\s)\/\/.*$/g, ''))) hit.push(`${f}:${i + 1}`); });
  assert.deepEqual(hit, [], 'data-' + own.join('、data-') + ' 是 js/press.js 的記號，會把整個元素壓黑或變色，請換名字');
}
for (const b of ['gbtn', 'vbtn', 'ebtn', "$('tfeel')", "$('tlay')", "$('rp-skip')"]) assert(touch.match(/for \(const b of \[(.*?)\]\) if \(b\) b\.dataset\.busyOff/)[1].includes(b), '比賽中的小按鈕不要變成處理中：' + b);
// 12-29 蘑菇頭（使用者「按鈕也有跟著被滑動」）：鍵帽跟手指、最遠半顆鍵、放開回中間、按鍵本身不動（可以按的範圍不變）；正式站也開
{
  const S = touch.slice(touch.indexOf('  const KNOB_LIVE'), touch.indexOf('  const DROP = []')), run = (host, search = '', one = false) => vm.runInNewContext(`${S}; ({ knobNew, knobMove, knobEnd, KNOB_ON })`, { location: { hostname: host, search }, okOn: () => one });
  const T = 'private-test.volleycourt-static.pages.dev'; assert.equal(run('playone.fyi').KNOB_ON, true, '正式站也開（使用者 12-29「可以上正式」）'); assert.equal(run(T).KNOB_ON, true);
  const key = () => { const L = new Set(), els = [{ style: {} }, { style: {} }]; return { offsetWidth: 100, style: {}, els, L, classList: { add: (x) => L.add(x) }, querySelectorAll: () => els }; }, at = (x, y) => ({ clientX: x, clientY: y });
  const K = run(T), b = key(), k = K.knobNew(b, at(500, 300), 74), px = () => b.els.map((e) => e.style.transform.match(/-?[\d.]+(?=px)/g).map((v) => v * 0.74));
  K.knobMove(b, k, at(502, 301)); assert(!k.on && !b.L.size, '手指抖一下不算滑'); assert.equal(K.knobEnd(k), 0, '沒滑：放開跟以前一樣快');
  for (const [dx, dy] of [[20, 0], [-20, 0], [0, 25], [-18, -18]]) { K.knobMove(b, k, at(500 + dx, 300 + dy)); for (const v of px()) assert(Math.abs(v[0] - dx) < 0.2 && Math.abs(v[1] - dy) < 0.2, '跟手指差了：' + [dx, dy, v]); }
  K.knobMove(b, k, at(900, 300)); for (const v of px()) assert(v[0] > 37 && v[0] < 52 && Math.abs(v[1]) < 0.1, '有最遠距離 ' + v); assert.deepEqual(b.style, {}, '底座不動'); assert(b.L.has('drag'));
  assert(K.knobEnd(k) >= 140); assert(b.els.every((e) => e.style.transform === '' && e.style.transition === ''), '放開彈回中間'); assert.equal(run(T, '', true).knobNew(key(), at(0, 0), 74), null, '簡單操作照舊');
  for (const x of ['p.kn = knobNew(b, e, q.width)', 'knobMove(b, p.kn, e)', 'Math.max(knobEnd(q.kn), 140']) assert(touch.includes(x), '沒接上 ' + x);
}
{ // 1/2 按鍵計數：只數來回中；按了幾次、沒反應時在做什麼；送出去以後歸零；不記是誰
  const g = game(), N = () => JSON.parse(JSON.stringify(vm.runInContext('KS.n', g.c))); g.press('v'); g.W.recv = null; g.wait(400); g.W.air = air(true); g.press('sf'); g.wait(400); g.W.keys.add('shift'); g.press('v'); assert.deepEqual(N(), { p_rc: 1, p_st: 1, x_st_b: 1, p_dv: 1 }, JSON.stringify(N()));
  g.c.VM.phase = 'serve'; g.press('b'); assert.equal(N().p_bl, undefined, '發球前不數'); vm.runInContext("keyStat('r_bump', true)", g.c); assert.equal(N().r_bump, 1); const take = vm.runInContext('globalThis.vbKeyTake()', g.c); assert.equal(take.p_st, 1); assert.equal(vm.runInContext('globalThis.vbKeyTake()', g.c), null, '拿走就歸零');
  assert(touch.includes('keyPress(k);') && /\.\.\.\(ky \? \{ ky \} : \{\}\)/.test(read('src/gym/game/14-loop.js')), '手機也要數、要跟著順暢度送出去'); const V = read('src/gym/game/11-volley-control.js'); for (const k of ['m_sp_g', 'm_rc', 'm_st_0', 'w_s', 'v_s']) assert(V.includes(k), '少數了 ' + k); console.log('過：按鍵計數只數來回中、送完歸零'); }
console.log('過：手機每顆動作鍵都走同一個檢查；設定裡每顆鍵都有登記');
