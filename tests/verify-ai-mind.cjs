'use strict';
// 電腦像真人（2 對 2，12-24 使用者「不會死板的站著」「他們比較像自己決定會做什麼事 但不是影響玩法」）
//   1 同一個情況重來 20 次（同一個人、同樣的球），至少 3 種不同做法，每種都有理由
//   2 來回球時站著完全沒動超過 1 秒：每個電腦每分鐘最多 3 次（改之前約 7 次）
//   3 不影響玩法：輪到接舉扣的人不會去做自己的事；對方扣球前照原本的防守位置；不會來回抖
//   4 對方把球發出來那一刻，接發球的電腦已經站回自己的位置（做的時候出過錯：留在網前，發過來才衝回去跟隊友搶）
//   5 6 對 6、4 對 4 還沒改（先只做 2 對 2）
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { pathToFileURL } = require('node:url');
const SEED = +process.env.SEED || 4242, root = path.resolve(__dirname, '..'), DT = 1 / 60, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-mind-'));
(async () => {
  // 決定放在引擎裡面（不會傳到網路上），檢查用的副本多開一個口來看
  const url = (q) => pathToFileURL(path.join(root, q)).href, src = fs.readFileSync(path.join(root, 'engine/ai.js'), 'utf8'), hook = '  return { vmProSetter, vmAiServe'; assert.equal(src.split(hook).length, 2, 'engine/ai.js 的回傳那行改了，這支檢查要跟著改');
  fs.writeFileSync(path.join(tmp, 'ai.mjs'), src.replace(hook, '  globalThis.__mind = { of: vmMindOf, duty: vmDuty };\n' + hook).replace(/from '\.\//g, `from '${url('engine')}/`));
  const three = ['server/node_modules', 'node_modules'].map((d) => d + '/three/build/three.module.js').find((q) => fs.existsSync(path.join(root, q))), core = fs.readFileSync(path.join(root, 'server/match/game-core.mjs'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'core.mjs'), core.replace("from 'three'", `from '${url(three)}'`).replace("'../../engine/ai.js'", "'./ai.mjs'").replace(/from '\.\.\/\.\.\//g, `from '${url('')}/`).replace(/new URL\('\.\.\/\.\.\/([^']+)', import\.meta\.url\)/g, (_, q) => `new URL('${url(q)}')`));
  const { createGameCore } = await import(pathToFileURL(path.join(tmp, 'core.mjs')).href), venue = fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8');
  function game(seed, lv = 2, six = 0) {
    let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv, to: 15, bestOf: 1 });
    const c = g.state.items.find((i) => i.type === 'vb'); if (six) g.vm6Start(c, -1, {}, [Array(six).fill(null), Array(six).fill(null)]); else g.vmStart(c, -1, null, [], [[null, null], [null, null]]);
    return { g, V: g.VM, step() { clock += 1000 / 60; g.step(DT); } };
  }
  // ---- 1 同一個情況重來 20 次
  const SIT = ['我方要發球', '對方要發球', '隊友接發球', '我傳出去了', '我舉出去了', '球過去了', '對面傳起來了'];
  const when = {}; { const G = game(SEED), last = {}; for (let i = 0; i < 60 * 90 && G.V.phase !== 'over'; i++) { G.step(); for (const a of G.V.ai.values()) { const m = __mind.of(a), s = m ? m.sit : ''; if (s && s !== last[a.id] && i > 300) (when[s] ||= []).push([i, a.id]); last[a.id] = s; } } }
  for (const s of SIT) {
    assert(when[s], `90 秒內沒出現「${s}」`); let got = {}; const L = when[s], tries = [L[1] || L[0], L[0], ...L.slice(2, 5)];   // 有些時刻站的位置剛好只剩兩種做法：最多看五個時刻，有一個做得出三種就好
    for (const [at, id] of tries) { if (Object.keys(got).length >= 3) break; got = {}; for (let n = 0; n < 20; n++) { const G = game(SEED); for (let i = 0; i < at; i++) G.step(); G.g.GAME_RNG.s = 1000003 * (n + 1); G.step(); const m = __mind.of(G.V.ai.get(id)); assert(m && m.why, `「${s}」說不出理由`); (got[m.k] ||= { n: 0, why: m.why }).n++; } }
    console.log(`${s}：` + Object.entries(got).map(([k, v]) => `${k} ${v.n}（${v.why}）`).join('、')); if (!process.env.SHOW) assert(Object.keys(got).length >= 3, `「${s}」重來 20 次只有 ${Object.keys(got).length} 種做法`);
  }
  // ---- 比「高手」強的：也自己決定，但等發球站原位、發球過去和傳完球照原本的路跑（12-24 量過，不這樣會變弱）
  for (const lv of [1, 3, 3.4, 4, 5]) {
    const G = game(SEED, lv), got = {}; for (let i = 0; i < 60 * 40 && G.V.phase !== 'over'; i++) { G.step(); for (const a of G.V.ai.values()) { const m = __mind.of(a); if (m) (got[m.sit] ||= new Set()).add(m.k); } }
    const pro = lv > 3; for (const q of ['對面傳起來了', '對面要打了']) assert(got[q], `強度 ${lv} 的電腦「${q}」沒有自己決定`);
    assert(pro || got['我傳出去了'], `強度 ${lv} 的電腦傳完球沒有自己決定`); if (pro) for (const q of ['我傳出去了', '發球過去了']) assert(!got[q], `強度 ${lv} 的電腦「${q}」應該照原本的路跑`);
    if (pro) assert.deepEqual([...got['對方要發球']], ['站原位'], `強度 ${lv} 的電腦等發球要站原位`);
  }
  // ---- 2、3 打幾場量
  const R = { home: 0, homeN: 0, sec: 0, still: 0, duty: 0, flip: 0 };
  for (const [seed, lv] of [[911, 1], [70001, 2], [5003, 3]]) {
    const G = game(seed, lv), V = G.V, S = new Map(), J = new Map(); let ph = '';
    for (let i = 0; i < 60 * 240 && V.phase !== 'over'; i++) {
      G.step(); if (V.phase === 'rally' && ph === 'serve') for (const a of V.ai.values()) if (a.team !== V.srvTeam) { const sd = G.g.vmSide(a.team), d = Math.hypot(a.x - sd * 6.2, Math.abs(a.z) - 2.1); R.home = Math.max(R.home, d); R.homeN++; } ph = V.phase; if (V.phase !== 'rally') { S.clear(); J.clear(); continue; }
      for (const a of V.ai.values()) {
        const P = V.poss[a.team], m = __mind.of(a); R.sec += DT; if (m && P && __mind.duty(P) === a.id && a.vb === undefined && V.touch.team === a.team && m.sit !== '球過去了' && V.t - (P.__t ?? (P.__t = V.t)) > 0.1) R.duty++;
        const e = S.get(a.id); if (!e || a.y > 0 || Math.hypot(a.x - e.x, a.z - e.z) > 0.04) S.set(a.id, { x: a.x, z: a.z, t: V.t }); else if (!e.c && V.t - e.t >= 1) { e.c = 1; R.still++; }
        const v = Math.hypot(a.vx, a.vz), j = J.get(a.id) || {}; if (v > 1.3 && a.y <= 0 && !(a.kt > 0)) { const x = a.vx / v, z = a.vz / v; if (V.t - j.t < 0.4 && x * j.x + z * j.z < -0.5) { if (V.t - j.r < 1.2) R.flip++; j.r = V.t; } j.t = V.t; j.x = x; j.z = z; J.set(a.id, j); }
      }
    }
  }
  const min = R.sec / 60; console.log(`來回球：每個電腦每分鐘呆站 ${(R.still / min).toFixed(1)} 次、來回抖 ${(R.flip / min).toFixed(2)} 次；輪到他卻在做自己的事 ${R.duty} 格；接發球 ${R.homeN} 人次，離自己的位置最遠 ${R.home.toFixed(1)} m`);
  if (!process.env.SHOW) { assert(R.still / min <= 3, '又變成站著不動'); assert(R.flip / min <= 0.35, '一直來回抖'); assert(R.homeN > 40 && R.home < 1.4, '發球了還沒站回自己的位置'); assert.equal(R.duty, 0, '輪到碰球的人在做自己的事'); }
  { const G = game(7, 2, 6); for (let i = 0; i < 60 * 25; i++) { G.step(); for (const a of G.V.ai.values()) assert(!__mind.of(a), '6 對 6 還沒要改'); } }
  console.log('PASS 電腦自己決定要做什麼、不呆站、輪到碰球照樣去碰');
})().then(() => fs.rmSync(tmp, { recursive: true, force: true }), (e) => { fs.rmSync(tmp, { recursive: true, force: true }); console.error(e); process.exit(1); });
