// 12-25 使用者：「開啟陀螺儀的地方在設定裡也要有 不然不小心按到不允許然後就整場沒辦法開了」
//   iPhone 會記住「不允許」到 App 關掉為止 → 只有自己按「開啟」才問、設定裡也能開、允許過的換頁後直接能用
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), src = read('js/settings.js');

// ans＝玩家在 iPhone 視窗會按哪一個；saved＝iPhone 記住的答案（沒有＝還沒問過）
function phone({ saved = null, ans = 'granted', stored = null, need = true } = {}) {
  const S = { saved, ans, tap: false, popup: 0 };
  const DME = function () {}; if (need) DME.requestPermission = () => {
    if (S.saved) return Promise.resolve(S.saved);
    if (!S.tap) return Promise.reject(new Error('NotAllowedError'));
    S.popup++; S.saved = S.ans; return Promise.resolve(S.ans);
  };
  const store = new Map(stored ? [['vb.settings', JSON.stringify(stored)]] : []);
  const g = { DeviceMotionEvent: DME, matchMedia: () => ({ matches: true }), innerWidth: 760, console, JSON, Promise, CustomEvent: class { constructor(t, o) { Object.assign(this, { type: t }, o); } }, Event: class {},
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    addEventListener() {}, dispatchEvent() {}, document: { addEventListener() {}, querySelector: () => null, documentElement: {} } };
  g.window = g; vm.runInNewContext(src, g);
  S.gyro = g.VBSettings.gyro; S.values = () => g.VBSettings.values; S.press = async () => { S.tap = true; S.gyro.ask(); S.tap = false; await rest(); };
  return S;
}
const rest = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  { const p = phone(); await rest(); assert.equal(p.gyro.state, 'ask'); assert.equal(p.popup, 0, '打開網頁不能自己跳視窗'); await p.press(); assert.equal(p.popup, 1); assert.equal(p.gyro.state, 'ok', '按開啟、允許＝可以用'); await p.press(); assert.equal(p.popup, 1, '開好了不再問'); }
  { const p = phone({ saved: 'granted' }); await rest(); assert.equal(p.gyro.state, 'ok', '允許過的換頁後直接能用'); assert.equal(p.popup, 0); }
  { const p = phone({ ans: 'denied' }); await rest(); await p.press(); assert.equal(p.gyro.state, 'no', '按了不允許'); p.saved = null; p.ans = 'granted'; await p.press(); assert.equal(p.gyro.state, 'ok', '被拒絕後按鈕還要能再問'); }
  { const p = phone({ stored: { gyroLook: false } }); await rest(); assert.equal(p.values().gyroLook, false); await p.press(); assert.equal(p.values().gyroLook, true, '關著的按開啟＝一起打開'); assert.equal(p.gyro.state, 'ok'); }
  { const p = phone({ need: false }); await rest(); assert.equal(p.gyro.state, 'ok', '安卓不用問'); assert.equal(p.gyro.need, false); }
  // 12-27 玩家「陀螺儀關不了」：設定裡以前有兩行，下面那顆「已開啟」按不動 → 只留一個「陀螺儀」開關（安卓、iPhone 同名），還沒允許或被拒絕才多一行
  assert.match(src, /check\('gyroLook','陀螺儀'\)\+\(gyro\.need\?/); for (const w of ['轉動手機轉視角', '已開啟']) assert(!src.replace(/\/\*.*?\*\//g, '').includes(w), '不能再有：' + w);
  assert.match(src, /hasAttribute\('data-gyro'\)\) gyro\.ask\(\)/, '按鈕要接上'); assert.match(src, /k==='gyroLook'\) \{ if\(el\.checked\) gyro\.ask\(\); render\(\); \}/, '打開開關的當下就問');
  { const a = src.indexOf("{ const r=dialog.querySelector('[data-gyro-row]')"), code = src.slice(a, src.indexOf('/*', a)).trim(), row = {}, no = {}, dialog = { querySelector: (q) => (q === '[data-gyro-row]' ? row : no) }; const f = new Function('dialog', 'values', 'gyro', code);
    for (const [on, state, r, n] of [[true, 'ok', false, false], [false, 'ok', false, false], [true, 'ask', true, false], [false, 'ask', false, false], [true, 'no', true, true], [false, 'no', false, false], [true, 'busy', false, false]]) { f(dialog, { gyroLook: on }, { state }); assert.deepEqual([!row.hidden, !no.hidden], [r, n], `開關 ${on}、${state}`); } }
  const touch = read('src/gym/game/17-touch.js'); assert.ok(!/requestPermission/.test(touch), '比賽裡不另外問'); assert.equal((touch.match(/GP\.ask\(\)/g) || []).length, 1, '比賽裡只有「開啟陀螺儀」那顆會問，碰螢幕不跳');
  assert.match(read('gym.html'), /GP = VBSettings\.gyro/, 'gym.html 已重新打包');
  console.log('PASS 陀螺儀：自己按才問、設定裡能開、允許過直接能用、被拒絕能再按；設定只有一個開關');
})().catch((e) => { console.error(e); process.exit(1); });
