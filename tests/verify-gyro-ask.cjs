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
  // 12-28 玩家「安卓怎麼還不支援陀螺儀」：開著、允許了，1.5 秒收不到轉動資料才說抓不到；一收到就收掉、設定關掉就不聽
  { const a = src.indexOf('  let gyEar=0'), code = src.slice(a, src.indexOf('  const code = e =>', a)), z = src.indexOf('    gyroWatch(); for(const p of'), draw = src.slice(z, src.indexOf('\n', z));
    const open = ({ state = 'ok', look = true, touch = true, perm = 'granted' } = {}) => { const E = { ear: null, wait: null, adds: 0 }, none = { hidden: true, dataset: { gyroMiss: 'none' } }, off = { hidden: true, dataset: { gyroMiss: 'off' } }, dialog = { open: true, querySelectorAll: () => [none, off] }, values = { gyroLook: look }, gyro = { state, miss: '' };
      E.go = new Function('dialog', 'values', 'gyro', 'matchMedia', 'navigator', 'addEventListener', 'removeEventListener', 'setTimeout', 'clearTimeout', code + 'function render(){' + draw + '}\nreturn render;')(dialog, values, gyro, () => ({ matches: touch }), perm ? { permissions: { query: async () => ({ state: perm }) } } : {}, (k, f) => { assert.equal(k, 'devicemotion'); E.ear = f; E.adds++; }, (k, f) => { assert.equal(f, E.ear); E.ear = null; }, (f, ms) => { assert.equal(ms, 1500); E.wait = f; return 7; }, () => { E.wait = null; });
      Object.assign(E, { dialog, values, gyro, data: (r) => E.ear?.({ rotationRate: r }), late: async () => { await E.wait?.(); }, said: () => (none.hidden ? '' : '抓不到') + (off.hidden ? '' : '被關掉') }); E.go(); return E; };
    { const E = open(); assert.equal(E.said(), '', '剛打開先不說'); E.data(null); E.data({ alpha: null, beta: null, gamma: null }); await E.late(); assert.equal(E.said(), '抓不到', '空的資料不算有'); assert(E.ear, '之後還要繼續聽'); E.data({ alpha: 0, beta: 0, gamma: 0 }); assert.equal(E.said(), '', '一收到就收掉（平放不動＝0 也算有）'); assert.equal(E.ear, null, '收到就不聽了'); E.go(); assert.equal(E.adds, 1, '不重複聽'); }
    { const E = open(); E.data({ alpha: 0, beta: 0, gamma: 0 }); await E.late(); assert.equal(E.said(), '', '有陀螺儀的手機不能誤報'); }
    { const E = open({ perm: 'denied' }); await E.late(); assert.equal(E.said(), '被關掉', '只出現一句'); }
    { const E = open({ perm: null }); await E.late(); assert.equal(E.said(), '抓不到', '問不到權限的瀏覽器'); }
    { const E = open(); await E.late(); E.values.gyroLook = false; E.go(); assert.deepEqual([E.said(), E.ear], ['', null], '關掉開關'); E.values.gyroLook = true; E.go(); assert(E.ear); E.dialog.open = false; E.go(); assert.equal(E.ear, null, '關掉設定就不聽'); }
    { const E = open(); const w = E.wait; E.dialog.open = false; E.go(); await w(); assert.equal(E.said(), '', '先關掉設定的不算'); }
    for (const o of [{ look: false }, { touch: false }, { state: 'ask' }, { state: 'no' }, { state: 'busy' }]) { const E = open(o); await E.late(); assert.deepEqual([E.ear, E.said()], [null, ''], JSON.stringify(o)); }
    { const E = open({ state: 'ask' }); E.gyro.state = 'ok'; E.go(); await E.late(); assert.equal(E.said(), '抓不到', 'iPhone 允許了還是沒資料'); }
    assert.match(src, /dialog\.addEventListener\('close',gyroWatch\)/); assert.match(src, /dialog\.showModal\(\);gyroWatch\(\);/); for (const w of ['none', 'off']) assert(src.includes(`data-gyro-miss="${w}" hidden`)); }
  const touch = read('src/gym/game/17-touch.js'); assert.ok(!/requestPermission/.test(touch), '比賽裡不另外問'); assert.equal((touch.match(/GP\.ask\(\)/g) || []).length, 1, '比賽裡只有「開啟陀螺儀」那顆會問，碰螢幕不跳');
  assert.match(read('gym.html'), /GP = VBSettings\.gyro/, 'gym.html 已重新打包');
  console.log('PASS 陀螺儀：自己按才問、設定裡能開、允許過直接能用、被拒絕能再按；設定只有一個開關；抓不到陀螺儀會說');
})().catch((e) => { console.error(e); process.exit(1); });
