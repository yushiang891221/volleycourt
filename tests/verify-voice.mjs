// 12-21 比賽語音：台北那段（server/shared/voice.mjs）——誰能跟誰講、通行證上限、牽線訊息檢查
// 用法：node tests/verify-voice.mjs
import assert from 'node:assert/strict';
import { voiceAllowed, voiceMates, voiceGroups, createIce, cleanSignal } from '../server/shared/voice.mjs';

// 2 對 2 積分賽：左隊 a、b 同一個組隊；右隊 c 跟 d 是隨機配到的
const plan = { count: 2, picks: ['a', 'b', 'c', 'd'], ids: new Map([['pa', 'a'], ['pb', 'b'], ['pc', 'c'], ['pd', 'd']]) };
const party = { pa: { id: 'T1' }, pb: { id: 'T1' }, pc: { id: 'T2' } };
const rk = { plan, vg: voiceGroups(plan, p => party[p] || null) };
assert.equal(voiceAllowed(rk, 'a', 'b'), true, '同隊同組隊可以講');
assert.equal(voiceAllowed(rk, 'b', 'a'), true);
assert.equal(voiceAllowed(rk, 'c', 'd'), false, '同隊但隨機配到的不能講');
assert.equal(voiceAllowed(rk, 'a', 'c'), false, '對手不能講');
assert.equal(voiceAllowed(rk, 'a', 'a'), false);
assert.equal(voiceAllowed(rk, 'a', 'zz'), false, '不在名單的不行');
assert.deepEqual(voiceMates(rk, 'a'), ['b']);
assert.deepEqual(voiceMates(rk, 'd'), []);
// 電腦座位（null）不算
const plan2 = { count: 2, picks: ['a', null, 'c', 'd'], ids: new Map([['pa', 'a'], ['pc', 'c'], ['pd', 'd']]) };
assert.deepEqual(voiceMates({ plan: plan2, vg: voiceGroups(plan2, () => ({ id: 'X' })) }, 'a'), []);
// 盃賽：同隊都可以，不看組隊
const cup = { cup: { id: 1 }, plan: { count: 6, picks: ['a', 'b', null, 'x', 'y', 'z', 'c', 'd', 'e', null, null, null] }, vg: new Map() };
assert.equal(voiceAllowed(cup, 'a', 'z'), true);
assert.equal(voiceAllowed(cup, 'a', 'c'), false);
assert.deepEqual(voiceMates(cup, 'a'), ['b', 'x', 'y', 'z']);
// 自訂房間：伺服器不知道隊伍 → 交給網頁判斷
assert.equal(voiceAllowed(undefined, 'a', 'b'), true);
assert.equal(voiceMates(undefined, 'a'), null);

// 通行證：沒金鑰只給 STUN；有金鑰照上限發，同一個人 1 小時內給同一張；隔天重算
let calls = 0, t = Date.UTC(2026, 11, 21, 4);
const fake = async () => { calls++; return { ok: true, json: async () => ({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'p' }] }) }; };
{ const r = await createIce({ fetch: fake }).get('pa'); assert.equal(r.relay, false); assert.equal(r.ice[0].urls, 'stun:stun.cloudflare.com:3478'); assert.equal(calls, 0); }
const ice = createIce({ keyId: 'k', token: 't', fetch: fake, now: () => t, dayCap: 3, perPlayer: 2 });
{ const r = await ice.get('pa'); assert.equal(r.relay, true); assert.ok(r.ice.every(s => [].concat(s.urls).every(u => !/:53(\?|$)/.test(u))), '53 埠拿掉'); assert.ok(r.ice.some(s => s.username === 'u')); }
await ice.get('pa'); assert.equal(calls, 1, '1 小時內同一張');
t += 3600001; await ice.get('pa'); assert.equal(calls, 2);
t += 3600001; { const r = await ice.get('pa'); assert.equal(r.relay, false, '一個人一天最多 2 張'); }
await ice.get('pb'); { const r = await ice.get('pc'); assert.equal(r.relay, false, '全部一天最多 3 張'); assert.equal(r.capped, true); }
assert.equal(calls, 3);
t += 86400000; { const r = await ice.get('pc'); assert.equal(r.relay, true, '隔天重算'); }
// Cloudflare 出錯：退回只給 STUN
{ const r = await createIce({ keyId: 'k', token: 't', fetch: async () => ({ ok: false, status: 500 }), now: () => t }).get('pa'); assert.equal(r.relay, false); }

// 牽線訊息
assert.equal(cleanSignal(null), null);
assert.equal(cleanSignal({ to: 'b', s: {} }), null, '空的不收');
assert.equal(cleanSignal({ to: 'b', s: { sdp: 'v=0', type: 'pranswer' } }), null);
assert.equal(cleanSignal({ to: 'b', s: { sdp: 'x'.repeat(12001), type: 'offer' } }), null, '太大的不收');
assert.deepEqual(cleanSignal({ to: 'b', s: { sdp: 'v=0', type: 'offer', n: 5, evil: 1 } }), { to: 'b', s: { sdp: 'v=0', type: 'offer', n: 5 } }, '多的欄位丟掉');
assert.deepEqual(cleanSignal({ to: 'b', s: { c: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0, usernameFragment: 'x' }, n: 1 } }), { to: 'b', s: { c: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 }, n: 1 } });
assert.deepEqual(cleanSignal({ to: 'b', s: { hi: 1 } }), { to: 'b', s: { hi: 1 } });
assert.deepEqual(cleanSignal({ to: 'b', s: { bye: 1 } }), { to: 'b', s: { bye: 1 } });
console.log('verify-voice 通過');
