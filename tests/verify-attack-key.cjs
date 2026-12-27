// 自己改攻擊鍵（2026-12-27 玩家「想改還改不了」→ 使用者「加」）：預設沒設、舊設定不動、不搶別人的鍵；按下、按住、放開跟滑鼠左鍵走同一條路；切視窗不卡住；提示顯示自己設的鍵
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), pass = (t) => console.log('PASS ' + t);
function settings(saved, { touch = false, t = (s) => s } = {}) {
  const store = { ...(saved ? { 'vb.settings': JSON.stringify(saved) } : {}), 'vb.unmute': '1' }, w = { VBI18n: { t, LANGS: {}, lang: 'zh' } };
  const c = vm.createContext({ window: w, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, matchMedia: () => ({ matches: touch }), innerWidth: 1366, location: { hostname: 'x', search: '' }, navigator: {}, dispatchEvent() {}, CustomEvent: class {}, Event: class {}, document: {}, console });
  vm.runInContext(rd('js/settings.js'), c); return { S: w.VBSettings, store };
}
{ const { S } = settings(); assert.equal(S.values.keys.atk, '', '預設不綁'); assert(!S.bindings.some(([a, , k]) => a !== 'atk' && !k), '別的動作都有預設鍵');
  const old = { ...S.values.keys, v: 'KeyJ', b: 'KeyK' }; delete old.atk; const o = settings({ controlVersion: 5, keys: old }).S.values.keys; assert.equal(o.atk, ''); for (const k in old) assert.equal(o[k], old[k], '舊設定被改到：' + k);
  assert.equal(S.bind('atk', 'KeyV'), false, 'V 是接球：不能搶走'); assert.equal(S.values.keys.v, 'KeyV'); assert.equal(S.values.keys.atk, '');
  assert.equal(S.bind('atk', 'KeyJ'), true); assert.equal(S.key({ code: 'KeyJ', key: 'j' }), 'atk'); assert.equal(S.bind('atk', 'KeyV'), true, '已經有鍵：照舊互換'); assert.equal(S.values.keys.v, 'KeyJ');
  for (const m of ['Mouse1', 'Mouse3', 'Mouse4']) assert.equal(S.bind('atk', m), true); assert.equal(S.bind('atk', 'Mouse0'), false, '左鍵不能拿來綁'); assert.equal(S.bind('atk', 'Mouse2'), false);
  const again = settings({ ...JSON.parse(JSON.stringify(S.values)) }).S.values.keys; assert.equal(again.atk, 'Mouse4', '存得住'); assert.equal(again.v, 'KeyJ');
  const en = settings({ controlVersion: 5, keys: { ...settings().S.values.keys, atk: 'KeyJ', t: 'Enter' } }).S.values.keys; assert(en.t, '換掉 Enter 時不能變成沒有鍵'); }
pass('設定：預設不綁、舊設定原樣、不搶別的動作的鍵、滑鼠中鍵側鍵能設、存得住');
{ const none = settings().S; assert.equal(none.atkSwap('空中按住左鍵'), '空中按住左鍵'); const { S } = settings(); S.bind('atk', 'KeyJ');
  for (const [a, b] of [['空中按住左鍵|放開＝扣球', '空中按住J|放開＝扣球'], ['拿著球按滑鼠左鍵', '拿著球按J'], ['空中按右鍵|吊球', '空中按右鍵|吊球'], ['Hold left click in the air|Let go to hit', 'Hold J in the air|Let go to hit'], ['Click to toss|Click again when it glows', 'Press J to toss|Press J again when it glows'], ['Let go of left click when the bar is gold.', 'Let go of J when the bar is gold.'], ['Hit! (left click)', 'Hit! (J)'], ['Right-click', 'Right-click'], ['Tap right click in the air', 'Tap right click in the air'], ['空中で左クリック長押し|離して打つ', '空中でJ長押し|離して打つ']].filter((x) => x[0] !== 'Right-click')) assert.equal(S.atkSwap(a), b);
  const T = settings({ controlVersion: 5, keys: { ...none.values.keys, atk: 'KeyJ' } }, { touch: true }).S; assert.equal(T.atkSwap('按住左鍵'), '按住左鍵', '手機不換'); }
pass('提示：中英日的「左鍵」換成自己設的，右鍵、手機、沒設的不動');
{ const s = rd('src/gym/game/09-replay.js'), a = s.indexOf('const ATK_KEY = '), z = s.indexOf('// 滑鼠中鍵、側鍵：有設成', a), rel = /^function vbPointerRelease\(\) .*$/m.exec(s)[0]; assert(a > 0 && z > a);
  const mk = () => { const log = [], on = {}, E = { on, addEventListener: (t, f) => { on[t] = f; }, document: { hidden: true, addEventListener: (t, f) => { on[t] = f; } }, walk: {}, IT: {}, EMO: {}, SETM: {}, log, itThrow: () => log.push('丟'), emoMenuClose: (v) => log.push('選單' + v), setMenuClose: (v) => log.push('輪盤' + v), vbClickOK: () => E.ok !== false, vbPrimaryDown: (t) => { log.push('按' + t); if (E.walk.hold) E.walk.tossChg = { src: 'mouse' }; else if (E.walk.air) E.walk.charge = {}; else { E.walk.chargeArm = 'jump'; E.walk.chargeArmGround = true; } }, vbTossRelease: (k) => { if (E.walk.tossChg?.src !== k) return false; E.walk.tossChg = null; log.push('拋'); return true; }, vbChargeRelease: () => { E.walk.charge = null; log.push('揮'); }, vbAttack: () => log.push('站著打'), vbChgHud() {}, vbTossHud() {} };
    vm.createContext(E); vm.runInContext(s.slice(a, z) + '\n' + rel + '\nglobalThis.K = ATK_KEY;', E); return E; };
  let E = mk(); E.walk.air = {}; E.atkKeyDown('KeyJ'); assert(E.walk.charge); E.on.keyup({ code: 'KeyW' }); assert(E.walk.charge, '放開別的鍵不算'); E.on.keyup({ code: 'KeyJ' }); assert.deepEqual([...E.log], ['按false', '揮']);
  E = mk(); E.walk.hold = {}; E.atkKeyDown('KeyJ'); E.atkKeyUp(); assert.deepEqual([...E.log], ['按false', '拋']);
  E = mk(); E.atkKeyDown('KeyJ'); E.atkKeyUp(); assert.deepEqual([...E.log], ['按false', '站著打']);
  E = mk(); E.walk.charge = {}; E.atkKeyDown('KeyJ'); assert.equal(E.log.length, 0, '滑鼠正按著：不重來'); E.atkKeyDrop(); assert(E.walk.charge, '沒按攻擊鍵：切視窗不動滑鼠的');
  for (const ev of ['blur', 'visibilitychange']) for (const w of [{ air: {} }, { hold: {} }, {}]) { E = mk(); Object.assign(E.walk, w); E.atkKeyDown('KeyJ'); E.on[ev]({}); assert(!E.walk.charge && !E.walk.chargeArm && !E.walk.tossChg && !E.K.code, '切視窗：全部放掉、不出招'); assert.equal(E.log.length, 1); }
  E = mk(); E.atkKeyDown('KeyJ'); E.walk.paused = true; E.atkKeyUp(); assert(!E.walk.chargeArm && !E.K.code && E.log.length === 1, '按住時開選單：放開不出招');
  E = mk(); E.atkKeyDown('KeyJ'); E.atkKeyDown('KeyJ'); assert.deepEqual([...E.log], ['按false', '按false'], '放開漏掉了：再按一次照樣能用');
  E = mk(); E.IT.hold = 'pan'; E.atkKeyDown('KeyJ'); E = Object.assign(E, { IT: {} }); E.EMO.menu = {}; E.atkKeyDown('KeyJ'); E.EMO.menu = null; E.ok = false; E.atkKeyDown('KeyJ'); assert.deepEqual([...E.log], ['丟', '選單true'], '拿道具＝丟、選單開著＝選，觀眾不能打');
  assert.match(s, /!ATK_KEY\.code && \(walk\.chargeArm/);
  assert.match(rd('src/gym/game/13-z-trial-teach.js'), /TEACH_KEY = \{[^}]*atk: 'spike'/); assert(rd('gym.html').includes('function atkKeyDown(')); }
pass('按住蓄力、放開打、拋球跟左鍵一樣；切視窗、開選單不卡住；道具、選單照左鍵');
