// 12-25 使用者（觀眾席按住 Tab）「我看不到它們到底是真人玩家還是電腦在玩」
//   計分板：電腦的名字寫「AI・」（跟名牌同一個寫法）、真人離開由電腦代打的寫「電腦代打」、真人照舊；觀眾席：打開計分板時換位子那條收起來、名牌只在這一頁打開
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const m2 = rd('12-match-2v2.js'), tag = m2.match(/^function vmBotTag\(name\).*$/m)[0], css = fs.readFileSync(path.join(root, 'src/gym/style.css'), 'utf8'), cw = rd('07-z-cup-watch.js');
const on = {}, el = { id: '', hidden: false, innerHTML: '', dataset: {}, setAttribute() {}, addEventListener() {} };
const names = { qa: '阿凱', qb: '小魚', ai3: '阿哲', ai4: 'AI 隊友', qc: 'AI小明' };
const VM = { on: true, host: false, sc: [3, 5], to: 25, team: [['qa', 'ai3', 'ai4'], ['qb', 'qc', null]], ai: new Map([['ai3', {}], ['ai4', {}], ['qb', {}], ['qc', {}]]), sb: { qa: [4, 1, 2] } };
const env = {
  VM, NET: { on: true, lat: new Map(), peers: new Map([['qa', { dv: 'phone' }], ['qb', { dv: 'pc' }], ['qc', {}]]) }, MREC: {}, $: () => null, vmMe: () => 'wchAAAA11', vmMulti: () => true, vmIsPractice: () => false, vmName: (id) => names[id], vmTeamLabel: (t) => '隊' + t, tmapLook: (id) => id, tmapHead: () => null, devKind: () => 'pc', devIcon: (k) => k ? { outerHTML: `<span data-dev="${k}"></span>` } : null, esc: (s) => String(s),
  document: { createElement: () => el, body: { append() {}, classList: { contains: () => false } }, querySelector: () => null }, addEventListener: (k, f) => { on[k] = f; }, setInterval: () => 1, clearInterval() {},
};
new Function(...Object.keys(env), tag + '\n' + rd('13-z-tab-board.js'))(...Object.values(env));
const key = { key: 'Tab', target: {}, preventDefault() {} };
const rows = () => { on.keydown(key); const r = [...el.innerHTML.matchAll(/<span class="tb-n">(.*?)<\/span>.*?<span class="(tb-ping[^"]*)">(.*?)<\/span><\/div>/g)].map((m) => [m[1], m[3]]); on.keyup(key); assert.equal(el.hidden, true); return r; };
assert.deepEqual(rows(), [['阿凱', '–'], ['AI・阿哲', '–'], ['AI 隊友', '–'], ['AI・小魚', '電腦代打'], ['AI・AI小明', '電腦代打']]);
VM.ai.delete('qb'); assert.deepEqual(rows()[3], ['小魚', '–'], '人回來了：不再寫電腦');
assert.match(css, /#tab-board \.tb-ping\.tb-sub \{/);
// 12-27 使用者「重製新版記分板」：比分計分條已經有、這裡不重複；全場最多的才標、三個人一樣多就不標；自己那列反白；超過 100 才紅
{ const show = () => { on.keydown(key); const h = el.innerHTML; on.keyup(key); return h; }, tops = (h) => [...h.matchAll(/<span class="tb-n">(.*?)<\/span>(.*?)<\/div>/g)].flatMap((m) => [...m[2].matchAll(/tb-v([^"]*)"><u>(\d+)/g)].flatMap((v, i) => /top/.test(v[1]) ? [[m[1], i, +v[2]]] : []));
  VM.sb = { qa: [4, 1, 9], ai3: [2, 3, 0], qb: [4, 0, 1] }; let h = show(); assert.ok(!/<b class="tb-a">/.test(h) && (h.match(/<section/g) || []).length === 2, '兩隊各一塊、不再寫一次比分');
  assert.deepEqual(tops(h), [['阿凱', 0, 4], ['AI・阿哲', 1, 3], ['小魚', 0, 4]], '攻擊得分、助攻最多的標出來，失誤不標');
  VM.sb = { qa: [1, 0, 0], ai3: [1, 0, 0], qb: [1, 0, 0] }; assert.deepEqual(tops(show()), [], '三個人一樣多、或都是 0：不標');
  assert.ok(!/tb-r me/.test(show()), '觀眾：沒有自己那列'); VM.team[0].push('wchAAAA11'); names.wchAAAA11 = '你'; assert.match(show(), /tb-r me">.*?你</);
  { const D = Object.fromEntries([...show().matchAll(/<span class="tb-n">(.*?)<\/span><i class="tb-d">(?:<span data-dev="(\w+)"><\/span>)?<\/i>/g)].map((m) => [m[1], m[2] || ''])); assert.deepEqual(D, { 阿凱: 'phone', 'AI・阿哲': '', 'AI 隊友': '', 你: 'pc', 小魚: 'pc', 'AI・AI小明': '' }, '真人看得到用什麼裝置，電腦和代打的沒有'); }
  for (const [half, c] of [[5, 'ok'], [50, 'mid'], [51, 'bad']]) { env.NET.lat.set('qa', half); assert.match(show(), new RegExp(`tb-ping ${c}">${half * 2}<`)); } env.NET.lat.clear(); VM.team[0].pop(); }
assert.match(cw, /body:is\(\[data-show~="tab-board"\], #_\[hidden\]\) #cw-bar \{ visibility: hidden; \}/, '計分板打開時換位子那條讓開');
const start = cw.slice(cw.indexOf('function cwStart()'), cw.indexOf('function cwGone('));
assert.match(start, /VBSettings\.session\?\.\(\{ nameTags: true \}\)/, '觀眾席看得到名牌，只有這一頁、不存');
assert.match(m2, /setTagText\(el, vmBotTag\(name\)\)/, '場上名牌也標電腦');
console.log('PASS tab-board：電腦寫 AI、代打寫電腦代打、真人照舊；觀眾席名牌打開、換位子那條讓開');
