// 電腦版右下的按鍵提示（2027-01-02）：只列這一刻用得到的兩三顆；只讀比賽狀態，不改任何人和球的資料
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const code = src.slice(src.indexOf('const KEYS_NOW='), src.indexOf('function practiceKeysRender()'));
const freeze = (o) => { if (o && typeof o === 'object') { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
function at({ walk = {}, VM = { on: false }, lx = 5, setter = false, line = false, drill = null, VB = {} } = {}) {
  VM = { team: [['me', 'a'], ['b', 'c']], ...VM };
  const env = { walk, VM, VB, TUT_COACH: { drill }, vbAtServeLine: () => line, vbCourt: () => ({ lx }), vbIsSetter: () => setter, vmMe: () => 'me', vmTeamOf: (id) => VM.team.findIndex((t) => t.includes(id)), roomSpectator: () => VM.on && !VM.team.flat().includes('me') };
  Object.values(env).filter((v) => typeof v === 'object').forEach(freeze);   // 寫到任何一個就當場丟錯
  return new Function(...Object.keys(env), `'use strict';${code};const n=keysNow();return [n,n?KEYS_NOW[n].length:0];`)(...Object.values(env));
}
const rally = (team, n, last, o = {}) => ({ VM: { on: true, host: true, phase: 'rally', touch: { team, n, last } }, ...o });
const net = (tc, o = {}) => ({ VM: { on: true, host: false, phase: 'rally', tc }, ...o });
const cases = [
  ['自由練習空手', {}, 'free'], ['自由練習拿著球', { walk: { hold: {} } }, 'hold'], ['站在發球區拿著球', { walk: { hold: {} }, line: true }, 'serve'], ['球往我這邊來', { VB: { target: {} } }, 'recv'],
  ['扣球練習', { drill: { mode: 'atk' } }, 'atk'], ['舉球練習', { drill: { mode: 'set' } }, 'set'], ['攔網練習', { drill: { mode: 'block' } }, 'net'], ['接發球練習', { drill: { mode: 'srecv' } }, 'recv'],
  ['輪到我發球', { walk: { hold: {} }, VM: { on: true, host: true, phase: 'serve', touch: { team: -1, n: 0, last: null } } }, 'serve'], ['拋出去還沒打', { walk: { jserve: { hit: false }, air: { serve: true } }, VM: { on: true, phase: 'serve' } }, 'toss'],
  ['等對面發球', { VM: { on: true, host: true, phase: 'serve', touch: { team: -1, n: 0, last: null } } }, 'recv'],
  ['對面發球飛過來，站在網前也不能攔', { VM: { on: true, host: true, phase: 'rally', touch: { team: 1, n: 3, last: 'b', serve: true } }, lx: 1 }, 'recv'],
  ['對面在組織，我在後面', rally(1, 2, 'b'), 'recv'], ['對面在組織，我在網前', rally(1, 2, 'b', { lx: -1 }), 'net'],
  ['隊友接起來，我是舉球的', rally(0, 1, 'a', { setter: true }), 'set'], ['我接起來，等隊友舉', rally(0, 1, 'me'), 'atk'], ['隊友舉給我', rally(0, 2, 'a'), 'atk'], ['我剛舉完', rally(0, 2, 'me'), 'recv'], ['我隊打過去了', rally(0, 3, 'me', { lx: 1 }), 'net'],
  ['連線：隊友接起來', net([0, 1, 'a', 0], { setter: true }), 'set'], ['連線：隊友舉給我', net([0, 2, 'a', 0]), 'atk'], ['連線：還沒有人碰', net(null), 'recv'],
  ['跳起來扣', rally(0, 2, 'a', { walk: { air: {} } }), 'air'], ['跳起來攔', rally(1, 2, 'b', { walk: { air: { block: true } } }), 'net'],
  ['死球', { VM: { on: true, host: true, phase: 'point', touch: null } }, ''], ['觀眾', { VM: { on: true, host: true, phase: 'rally', team: [['a'], ['b']], touch: null } }, ''],
];
for (const [name, o, want] of cases) { const [got, n] = at(o); assert.equal(got, want, name); assert(n <= 3, name + ' 超過三顆'); }
console.log(`按鍵提示 ${cases.length} 種時候都對，最多三顆，沒有改到人和球`);
