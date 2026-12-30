// 12-29 開局停頓紀錄：分得出「程式卡住」和「在等顯示晶片」（slow 第 9 格；iPhone 沒有長工作紀錄，只能靠這個）
const fs = require('fs'), path = require('path'); let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/14-loop.js'), 'utf8'), a = src.indexOf('const START_PERF'), b = src.indexOf('let PERF_WK'), code = src.slice(a, b);
let T = 1000, msg = null, beat = null, cleared = 0, sent = null;
const VM = { on: true, phase: 'serve' }, env = { PERF_WK: 7, MessageChannel: class { constructor() { this.port1 = { close() {} }; this.port2 = { postMessage: () => { msg = this.port1.onmessage; } }; } }, performance: { now: () => T }, setInterval: (f) => { beat = f; return 7; }, clearInterval: (i) => { if (i === 7) { cleared++; beat = null; } }, VM, walk: { on: true }, RP: { on: false }, renderer: { info: { programs: [], memory: { textures: 0 } }, getPixelRatio: () => 1 }, document: { visibilityState: 'visible' }, PerformanceObserver: { supportedEntryTypes: [] }, PHONE_VIEW: true, quality: 'high', gameLite: 0, globalThis: { errReport: { note: (k, n, i) => { sent = i; } } } };
const tick = new Function(...Object.keys(env), code + ';startPerfTick.post = perfPost; return startPerfTick;')(...Object.values(env));
const run = (ms) => { for (const end = T + ms; T < end;) { T += 25; beat?.(); } };   // 程式沒卡：心跳照跳
tick(T); for (let i = 0; i < 40; i++) { run(25); tick(T); }
run(500); tick(T);                                   // 停 0.5 秒、心跳照跳＝在等晶片
for (let i = 0; i < 40; i++) { run(25); tick(T); }
const old = T; T += 700; beat(); tick(old + 16); tick(T);   // 停 0.7 秒、心跳也停＝程式卡住（瀏覽器會先補跑一格時間舊的）
for (let i = 0; i < 40; i++) { run(25); tick(T); }
tick.post(); T += 400; msg(); beat(); tick(T);         // 畫完之後 0.4 秒才輪到下一件＝瀏覽器在排版、送畫面
for (let i = 0; i < 20; i++) { tick.post(); msg(); run(25); tick(T); }
tick.post(); msg(); T += 350; beat(); tick(T);         // 畫完馬上輪到，之後才卡＝背景工作
while (!sent && T < 40000) { run(25); tick(T); }
const L = sent && sent.slow, w = L && L.find((x) => x[1] >= 495 && x[1] <= 530), c = L && L.find((x) => x[1] > 600);
ok(w && w[8] <= 30, '等顯示晶片：心跳沒停（' + JSON.stringify(w) + '）'); ok(c && c[8] >= 650, '程式卡住：停的時間差不多一樣長（' + JSON.stringify(c) + '）'); { const p = L && L.find((x) => x[1] >= 395 && x[1] <= 420), j = L && L.find((x) => x[1] >= 345 && x[1] <= 370); ok(p && p[9] === 7 && p[10] >= 395, '畫完送出去才卡：第 11 格很長（' + JSON.stringify(p) + '）'); ok(j && j[10] === 0, '背景工作卡住：第 11 格是 0（' + JSON.stringify(j) + '）'); }
ok(cleared >= 1 && beat === null, '15 秒後心跳關掉');
ok(/gl: M\.low/.test(src) && /low: Math\.max\(M\.low \|\| 0, gameLite\)/.test(src), '最多降過幾級：比賽紀錄（low）和閃退紀錄（gl）同一種算法');
process.exit(bad ? 1 : 0);
