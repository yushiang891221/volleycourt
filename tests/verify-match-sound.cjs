// 進比賽要有聲音（12-25 玩家「一進比賽就沒有聲音」）：不開瀏覽器，把遊戲裡真正的那段拿出來跑。
//   手機的規則：換頁後沒點過就叫 resume，不會失敗、只會一直不回應；手指放開（pointerup／touchend／click）那一刻叫才會開，pointerdown 不算。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const code = read('src/gym/game/11-volley-control.js'), a = code.indexOf('function sfxWake(ac)'), b = code.indexOf('const SFX_TOUCH = ', a);
assert(a > 0 && b > a, '找不到比賽開聲音的那段');

function phone() {
  const on = []; let gesture = false, t = 0;
  const ac = { state: 'suspended', calls: 0, resume() { ac.calls++; if (!gesture) return new Promise(() => {}); ac.state = 'running'; return Promise.resolve(); } };
  const ctx = vm.createContext({ SFX: { ctx: null }, performance: { now: () => t }, Promise, addEventListener: (type, fn) => on.push([type, fn]), removeEventListener: (type, fn) => { const i = on.findIndex((x) => x[0] === type && x[1] === fn); if (i >= 0) on.splice(i, 1); } });
  vm.runInContext(code.slice(a, b), ctx);
  const fire = async (type, ok) => { gesture = ok; for (const [k, fn] of [...on]) if (k === type) fn({ type }); gesture = false; await new Promise((r) => setImmediate(r)); };
  return { ac, ctx, step: (ms) => { t += ms; }, wake: () => vm.runInContext('sfxWake(SFX.ctx)', ctx), start() { ctx.SFX.ctx = ac; }, async tap() { await fire('pointerdown', false); await fire('pointerup', true); await fire('touchend', true); } };
}
(async () => {
  let p = phone(); p.start(); p.wake(); await new Promise((r) => setImmediate(r)); assert.equal(p.ac.state, 'suspended');
  await p.tap(); assert.equal(p.ac.state, 'running', '沒點過就先試一次，之後點了還是沒聲音');
  p.ac.state = 'interrupted'; p.step(1000); p.wake(); await p.tap(); assert.equal(p.ac.state, 'running', '來電打斷之後點一下要恢復');
  p = phone(); await p.tap(); p.start(); p.wake(); await p.tap(); assert.equal(p.ac.state, 'running', '聲音比第一次點還晚準備好');
  p = phone(); p.start(); for (let i = 0; i < 200; i++) { p.wake(); p.step(10); } assert(p.ac.calls <= 5, `沒點之前一直重試：${p.ac.calls} 次`);
  const n = p.ac.calls; await p.tap(); const m = p.ac.calls; await p.tap(); assert(m > n); assert.equal(p.ac.calls, m, '開好了就不用再叫');
  console.log('  過 比賽聲音：先試過、來電打斷、晚準備好，點一下都會開');

  // iPhone 側邊靜音：平常「只播放」，用麥克風前改回自動，自己關靜音也用自動
  const st = read('js/settings.js'), i = st.indexOf('  let micUsed=false;'), j = st.indexOf('  audioKind();\n', i); assert(i > 0 && j > i); for (const f of ['session(patch)', 'update(patch)']) assert(st.slice(st.indexOf('function ' + f)).split('\n')[0].includes('audioKind()'), f + '：改設定時沒有跟著換');
  const nav = { audioSession: { type: 'auto' } }, S = vm.createContext({ navigator: nav, values: { mute: false }, addEventListener() {} });
  vm.runInContext(st.slice(i, j).replace('let micUsed', 'var micUsed') + 'audioKind();', S); assert.equal(nav.audioSession.type, 'playback');
  vm.runInContext('values.mute=true; audioKind();', S); assert.equal(nav.audioSession.type, 'auto');
  vm.runInContext('values.mute=false; audioKind();', S); assert.equal(nav.audioSession.type, 'playback');
  vm.runInContext('audioMic(); audioKind();', S); assert.equal(nav.audioSession.type, 'auto', '用過麥克風就不可以再改回只播放');
  for (const f of ['src/gym/game/07-z-voice.js', 'js/cup-room-net.js']) if (fs.existsSync(path.join(root, f))) { const s = read(f), g = s.indexOf('navigator.mediaDevices.getUserMedia({'), k = s.lastIndexOf('audioMic?.()', g); assert(g > 0 && k > 0 && g - k < 200, f + '：要麥克風前沒有先改回自動'); }
  console.log('  過 iPhone 側邊靜音也有聲音，用麥克風前會改回自動');
  console.log('進比賽有聲音檢查全部通過');
})().catch((e) => { console.error('沒過：' + (e.stack || e)); process.exit(1); });
