// 12-25 使用者（觀眾席按住 Tab）「我看不到它們到底是真人玩家還是電腦在玩」
//   計分板：電腦的名字寫「AI・」（跟名牌同一個寫法）、真人離開由電腦代打的寫「電腦代打」、真人照舊；觀眾席：打開計分板時換位子那條收起來、名牌只在這一頁打開
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const m2 = rd('12-match-2v2.js'), tag = m2.match(/^function vmBotTag\(name\).*$/m)[0], css = fs.readFileSync(path.join(root, 'src/gym/style.css'), 'utf8'), cw = rd('07-z-cup-watch.js');
const on = {}, el = { id: '', hidden: false, innerHTML: '', setAttribute() {}, addEventListener() {} };
const names = { qa: '阿凱', qb: '小魚', ai3: '阿哲', ai4: 'AI 隊友', qc: 'AI小明' };
const VM = { on: true, host: false, sc: [3, 5], to: 25, team: [['qa', 'ai3', 'ai4'], ['qb', 'qc', null]], ai: new Map([['ai3', {}], ['ai4', {}], ['qb', {}], ['qc', {}]]), sb: { qa: [4, 1, 2] } };
const env = {
  VM, NET: { on: true, lat: new Map() }, MREC: {}, $: () => null, vmMe: () => 'wchAAAA11', vmMulti: () => true, vmIsPractice: () => false, vmName: (id) => names[id], vmTeamLabel: (t) => '隊' + t, esc: (s) => String(s),
  document: { createElement: () => el, body: { append() {}, classList: { contains: () => false } }, querySelector: () => null }, addEventListener: (k, f) => { on[k] = f; }, setInterval: () => 1, clearInterval() {},
};
new Function(...Object.keys(env), tag + '\n' + rd('13-z-tab-board.js'))(...Object.values(env));
const key = { key: 'Tab', target: {}, preventDefault() {} };
const rows = () => { on.keydown(key); const r = [...el.innerHTML.matchAll(/<td class="tb-n">(.*?)<\/td>.*?<td class="(tb-ping[^"]*)">(.*?)<\/td><\/tr>/g)].map((m) => [m[1], m[3]]); on.keyup(key); assert.equal(el.hidden, true); return r; };
assert.deepEqual(rows(), [['阿凱', '–'], ['AI・阿哲', '–'], ['AI 隊友', '–'], ['AI・小魚', '電腦代打'], ['AI・AI小明', '電腦代打']]);
VM.ai.delete('qb'); assert.deepEqual(rows()[3], ['小魚', '–'], '人回來了：不再寫電腦');
assert.match(css, /#tab-board \.tb-ping\.tb-sub \{/);
assert.match(cw, /body:has\(#tab-board:not\(\[hidden\]\)\) #cw-bar \{ visibility: hidden; \}/, '計分板打開時換位子那條讓開');
const start = cw.slice(cw.indexOf('function cwStart()'), cw.indexOf('function cwGone('));
assert.match(start, /VBSettings\.session\?\.\(\{ nameTags: true \}\)/, '觀眾席看得到名牌，只有這一頁、不存');
assert.match(m2, /setTagText\(el, vmBotTag\(name\)\)/, '場上名牌也標電腦');
console.log('PASS tab-board：電腦寫 AI、代打寫電腦代打、真人照舊；觀眾席名牌打開、換位子那條讓開');
