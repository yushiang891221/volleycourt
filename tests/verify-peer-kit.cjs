'use strict';
// 12-29 別的真人：分好隊就先換隊服，開打那一刻不能再整個人重做（iPhone 停 0.3～1.5 秒、那一下還看不到人）；穿自己球衣的換隊伍不重做
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const net = rd('07-net.js'), a = net.indexOf('function refreshPeerAppearance(p2) {'), b = net.indexOf('\n}\n', a) + 3; assert(a > 0 && b > a);
assert(/vbWarmMe\(Math\.floor\(me \/ n\)\);\s*peerTeams\(/.test(rd('11-volley-control.js')), '選位、配對名單一來就要記下誰在哪一隊');
let made = 0;
const vec = () => ({ copy() {} }), av0 = (kit) => ({ gameKit: kit, g: { position: vec(), rotation: vec(), add() {} }, body: { position: vec() }, hands: [{ add() {} }] });
const teamKit = (t) => (t === 1 ? 'blue' : 'orange'), VM = { on: false, team: [[], []] }, flow = { phase: 'waiting' };
const G = new Function('VM', 'ROOM', 'NET', 'teamKit', 'tjOk', 'makeAvatar', 'scene', 'vbWarmHeads', 'vmTeamOf', rd('07-z-peer-kit.js') + net.slice(a, b) + '\nreturn { peerTeams, peerKitTeam, refreshPeerAppearance };')(
  VM, { snapshot: { flow } }, {}, teamKit, (t) => t || null, (c, ch, team) => { made++; return av0(teamKit(team)); }, { add() {}, remove() {} }, () => {}, (id) => (VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1));
const peer = (id, tj) => ({ id, ch: 'x', tj, av: av0('orange'), avCode: 'x', avTj: tj ? JSON.stringify(tj) : '', tag: {}, c: '#fff' });
const P = [peer('a'), peer('b'), peer('c'), peer('d', { n: 7 })], tick = () => { made = 0; P.forEach(G.refreshPeerAppearance); return made; };
assert.equal(tick(), 0, '還沒分隊：不用動');
flow.phase = 'pick'; G.peerTeams(['a', 'b', 'c', 'd'], 2);
assert.equal(tick(), 1, '選位時只有白隊、沒穿自己球衣的要換'); assert.equal(P[2].av.gameKit, 'blue');
assert.equal(tick(), 0, '換過就不再重做');
flow.phase = 'playing'; assert.equal(tick(), 0); VM.on = true; VM.team = [['a', 'b'], ['c', 'd']];
assert.equal(tick(), 0, '開打那一刻一個都不能重做');
VM.team = [['c', 'b'], ['a', 'd']]; assert.equal(tick(), 2, '真的換隊還是要換，穿自己球衣的不用');
VM.on = false; flow.phase = 'waiting'; assert.equal(tick(), 1, '打完回到平常的樣子'); P[3].ch = 'y'; assert.equal(tick(), 1, '換了外觀一定要重做');
G.peerTeams(['a', null, 'c'], 2); flow.phase = 'pick'; assert.equal(G.peerKitTeam('b'), -1); assert.equal(G.peerKitTeam('c'), 1);
console.log('PASS 別的真人分好隊就先換隊服，開打那一刻不重做');
