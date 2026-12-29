'use strict';
// 12-29 扣球、發球那一張慢：比賽畫面的樣式不准再寫「:has(某個東西:not([hidden]))」（比賽中每塞一個字都要重查整頁），改看 body 的 data-show 名單
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), R = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n'), game = fs.readdirSync(path.join(R, 'src/gym/game')).filter((f) => f.endsWith('.js')).map((f) => 'src/gym/game/' + f);
const files = ['src/gym/style.css', 'css/room-flow.css', 'js/match-result.js', 'js/tutorial.js', ...game], J = read('src/gym/game/05-z-shown.js'), extra = ['emo-2', 'room-flow', 'hl-tag'], names = vm.runInNewContext(J.match(/const SHOWN = (\[.*?\]);/)[1]); let used = 0;
for (const f of files) { const s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); assert(!/:has\([^{}\n]*?:not\(/.test(s), f + '：又寫了 :has(…:not(…))，請改看 data-show（05-z-shown.js）'); assert(!/:has\(\.tmain/.test(s), f + '：主要按鍵請看 .vpad.pm'); for (const m of s.matchAll(/\[data-show~="([\w-]+)"\]/g)) { used++; assert(names.includes(m[1]) || extra.includes(m[1]), `${f}：名單裡沒有 ${m[1]}`); } }
assert(used >= 25, '樣式有在看名單');
// 名單要跟著開關走，沒變就不重寫（重寫會讓整頁重查）
const el = (hidden, o = {}) => ({ at: { ...(hidden ? { hidden: '' } : {}), ...o }, cl: new Set(), hasAttribute(k) { return k in this.at; }, getAttribute(k) { return this.at[k] ?? null; }, get classList() { return { contains: (c) => this.cl.has(c) }; } });
const D = { rp: el(true), 'vm-hud': el(false), 'emo-menu': el(true, { 'data-pages': '2' }), 'room-flow': el(false) }; let tag = null, writes = 0, val = null; const obs = [];
const E = { document: { getElementById: (i) => D[i] || null, querySelector: () => tag, body: { getAttribute: () => val, setAttribute: (k, v) => { assert.equal(k, 'data-show'); writes++; val = v; } } }, MutationObserver: class { constructor(f) { this.f = f; } observe(t, o) { obs.push([t, o, this.f]); } } };
vm.createContext(E); vm.runInContext(J, E); const go = () => obs[0][2]();
assert.equal(val, 'vm-hud room-flow'); go(); assert.equal(writes, 1, '沒變不重寫'); delete D['emo-menu'].at.hidden; go(); assert.equal(val, 'emo-menu vm-hud emo-2 room-flow'); D['room-flow'].cl.add('rf-off'); D['emo-menu'].at['data-pages'] = '1'; tag = el(false); D['away-note'] = el(false); go(); assert.equal(val, 'emo-menu vm-hud away-note hl-tag');
assert(!obs.some(([, o]) => o.subtree && o.childList), '不能每塞一個字就叫一次'); assert(/pad\.classList\.toggle\('pm', !!pad\.querySelector\('\.tmain, \.hot'\)\)/.test(read('src/gym/game/17-touch.js')));
assert(/k\.firstChild\.data = /.test(read('src/gym/game/11-volley-control.js')) && !/k\.textContent = Math/.test(read('src/gym/game/11-volley-control.js')), '時速數字只改字的內容'); assert(read('gym.html').includes('function shownSync('));
console.log(`樣式名單檢查通過：${used} 處看 data-show，沒有 :has(…:not(…))`);
