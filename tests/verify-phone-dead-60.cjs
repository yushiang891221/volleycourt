'use strict';
// 12-23 使用者「死球也是遊戲的一環」：手機死球、等發球、拋球跟比賽中一樣每秒 60 張；「重播也改成 60 張」：得分重播也 60（12-25 起錄成影片時也 60）；暫停、結算、大廳照舊 30。
//   把 14-loop.js 的節奏那行、phoneCalm，和 02-render-setup.js 的 watchPerf 原樣抽出來，用假時鐘跑（不開瀏覽器，1 秒內跑完）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const DIR = process.env.GYM_SRC || path.join(__dirname, '..', 'src/gym/game');   // GYM_SRC：拿別的版本來比（確認這支真的會抓到）
const loop = fs.readFileSync(path.join(DIR, '14-loop.js'), 'utf8'), rs = fs.readFileSync(path.join(DIR, '02-render-setup.js'), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) { console.log('FAIL 找不到', a); process.exit(1); } return s.slice(i, j); };
const pace = (loop.match(/if \(PHONE_VIEW\) \{ if \(now < PHONE_PACE\.next[^\n]*/) || [])[0];
if (!pace) { console.log('FAIL 找不到手機節奏那行'); process.exit(1); }
const code = cut(loop, 'const PHONE_PACE', "if (typeof window !== 'undefined' && /[?&]debug/") + cut(rs, 'function watchPerf(dt)', 'const buildingGroup')
  + `\nfunction one(now) { ${pace}\n draw(now); }\nglobalThis.one = one; globalThis.watchPerf = watchPerf; globalThis.phoneCalm = phoneCalm; globalThis.PHONE_PACE = PHONE_PACE;`;
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
function world(o = {}) {
  const S = { now: 100000, n: 0 };
  const x = { performance: { now: () => S.now }, PHONE_VIEW: true, BIG_TOUCH: false, LOBBY_MODE: false, window: {}, COVER: { hidden: true, done: false }, document: { hidden: false, getElementById: () => ({ get hidden() { return x.COVER.hidden; }, classList: { contains: () => x.COVER.done } }) }, RP: { on: false }, walk: { on: true, paused: false },
    VM: { on: true, phase: 'rally', whT: 0 }, me: 'me', vmMe: () => 'me', vmServer: () => 'other', staGame: () => true, syncGameFast() {}, gameFast: true, gameLite: 0, LITE_MAX: () => 3, perf: { n: 0, sum: 0 },
    applyGameLite() {}, hallSlow() {}, renderer: { getPixelRatio: () => 1.4 }, toast() {}, quality: 'low', draw: () => { S.n++; } };
  x.globalThis = x; vm.createContext(x); vm.runInContext(code, x); for (const k in o) Object.assign(x[k] && typeof x[k] === 'object' ? x[k] : (x[k] = o[k], {}), o[k]); return { x, S };
}
// 一、每秒畫幾張（螢幕 60 Hz 和 120 Hz 都看，跑 10 秒）
function fps(o, hz) { const { x, S } = world(o); for (let i = 0; i < 10 * hz; i++) { S.now += 1000 / hz; x.one(S.now); } return S.n / 10; }
const cases = [
  ['來回中', {}, 60], ['死球', { VM: { phase: 'dead' } }, 60], ['等對手發球、拋球', { VM: { phase: 'serve' } }, 60],
  ['自己發球、還沒吹哨', { VM: { phase: 'serve', whT: 1e9 }, vmServer: () => 'me' }, 60],
  ['比賽結算', { VM: { phase: 'over' } }, 30], ['暫停（開選單）', { VM: { phase: 'dead' }, walk: { paused: true } }, 30], ['得分重播', { VM: { phase: 'dead' }, walk: { paused: true }, RP: { on: true } }, 60], ['最後一分的重播', { VM: { phase: 'over' }, walk: { paused: true }, RP: { on: true } }, 60],
  ['錄過影片之後再看重播', { walk: { paused: true }, RP: { on: true, recorder: { state: 'inactive' } } }, 60],
  ['做精華影片（錄影中）', { VM: { phase: 'over' }, walk: { paused: true }, RP: { on: true, recorder: { state: 'recording' } } }, 60], ['重播中打開設定', { walk: { paused: true }, RP: { on: true }, VBSettings: { isOpen: true } }, 30], ['大廳', { LOBBY_MODE: true }, 30],
];
for (const [name, o, want] of cases) for (const hz of [60, 120]) { const f = fps(o, hz); ok(Math.abs(f - want) <= 2, `${name}（${hz} Hz 螢幕）每秒 ${f} 張，要 ${want}`); }
// 12-31 載入畫面蓋著、還沒開打：玩家看不到球館，只跳過「畫」、每秒約 8 張，更新照舊；開始淡出、已經開打（連回比賽）、頭像在排隊、預先準備在等就照畫
{ const line = (loop.match(/const cover = entryCovered\(\); const paint = [^\n]*/) || [])[0]; ok(!!line, '找得到決定畫不畫的那行');
  const run = (o, hz, on) => { const { x, S } = world(o); Object.assign(x, { force: false, late: false, GLC: { isContextLost: () => false }, hlCovered: () => false, panelCovers: () => false, TMAP: { want: o.want || [] } }); let up = 0, n = 0;
    vm.runInContext(`globalThis.see = (now) => { ${line}\n if (paint) PHONE_PACE.paint = now; return paint; };`, x); x.draw = () => { up++; if (x.see(S.now)) n++; }; for (let i = 0; i < 10 * hz; i++) { S.now += 1000 / hz; on && on(x, i); x.one(S.now); } return [n / 10, up / 10]; };
  const C = { hidden: false };
  for (const [name, o, want, hz = 60, on] of [['手機蓋著', { walk: { on: false }, VM: { on: false }, COVER: C }, 8], ['電腦蓋著', { PHONE_VIEW: false, VM: { on: false }, COVER: C }, 8], ['開始淡出', { COVER: { hidden: false, done: true } }, 60], ['蓋著但已經開打', { COVER: C }, 60], ['電腦平常', { PHONE_VIEW: false }, 60], ['頭像在排隊', { VM: { on: false }, COVER: C, want: ['a'] }, 60], ['預先準備一直在等', { VM: { on: false }, COVER: C }, 60, 60, (x) => { x.PHONE_PACE.paint = 0; }]]) {
    const [f, up] = run(o, hz, on); ok(Math.abs(f - want) <= 1.5 || (name === '頭像在排隊' || name === '預先準備一直在等') && f === up, `${name}：每秒畫 ${f} 張（要 ${want}）、更新 ${up} 次`); ok(up >= 29, `${name}：更新沒有跟著放慢`); }
  ok(/PHONE_PACE\.paint = 0;/.test(cut(fs.readFileSync(path.join(DIR, '11-volley-control.js'), 'utf8'), 'async function vbWarmShown', 'function vbWarmFx')), '預先準備會叫它補畫'); }
// 一之二、12-28 螢幕比 60／120 快一點點：不能每幾秒固定漏畫一張，也不能多畫（多畫＝更燙）
for (const hz of [60, 60.05, 60.2, 60.5, 61, 120, 120.5]) {
  const { x, S } = world({}); const at = []; let n = 0; for (let i = 0; i < 30 * hz; i++) { S.now = 100000 + i * 1000 / hz; x.one(S.now); if (S.n > n) { n = S.n; at.push(S.now); } }
  const long = at.filter((t, i) => i > 2 && t - at[i - 1] > 24).length; ok(long === 0 && at.length / 30 <= 61.1, `${hz} Hz 螢幕 30 秒漏畫 ${long} 次、每秒 ${(at.length / 30).toFixed(1)} 張`);
}
// 二、自動降畫質：dts 依序餵給 watchPerf，回最後降到第幾階
function lite(phase, sec, dtAt) { const { x, S } = world({ VM: { phase, whT: phase === 'serve' ? 1e9 : 0 } });   /* 27-01-01 起只在死球、吹哨前才換（打球中先記著，見 verify-lite-dead-switch） */ let max = 0; for (let t = 0, i = 0; t < sec; i++) { const dt = dtAt(i); t += dt; S.now += dt * 1000; x.watchPerf(dt); max = Math.max(max, x.gameLite); } return max; }
const N = 1 / 60;
for (const p of ['dead', 'serve']) {
  ok(lite(p, 20, () => N) === 0, `${p}：順的時候不降`);
  ok(lite(p, 20, (i) => (i % 12 === 5 ? 0.12 : N)) === 0, `${p}：趁空檔載東西、偶爾頓 0.12 秒，不降`);
  ok(lite(p, 20, () => 0.03) >= 1, `${p}：真的每格都慢（30 ms），會降（死球有算進流暢度）`);
}
ok(lite('rally', 20, (i) => (i % 12 === 5 ? 0.12 : N)) === 0, '來回中一直頓：先記著，不在打球中換');
ok(lite('over', 20, () => 0.0333) === 0, '結算本來就 30 張，不算變慢');
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); }
console.log('PASS 手機死球、等發球、拋球、得分重播、錄影片 60 張；選單、結算 30 張；載東西頓一下不會降畫質');
