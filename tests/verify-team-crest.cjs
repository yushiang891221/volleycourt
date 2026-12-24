'use strict';
// 自己設計的隊徽（js/team-crest.js、supabase/080）：不開瀏覽器，幾秒跑完
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const M = await import(pathToFileURL(path.join(root, 'js/team-crest.js')).href), { decodeCrest, encodeCrest, crestSvg, randomCrest, DEFAULT_CREST } = M, ok = (m) => console.log('PASS ' + m);
  const re = new RegExp(fs.readFileSync(path.join(root, 'supabase/080_team_crest.sql'), 'utf8').match(/c ~ '([^']+)'/)[1]);
  const TABLES = { frame: M.FRAMES, pat: M.PATTERNS, a: M.COLORS, glyph: M.GLYPHS, deco: M.DECOS };
  let n = 0;
  for (const [k, t] of Object.entries(TABLES)) for (const v of Object.keys(t)) for (const name of [false, true]) {
    const o = { ...DEFAULT_CREST, [k]: v, name }, code = encodeCrest(o), svg = crestSvg(code, '台北排球'); n++;
    assert(re.test(code), '資料庫會擋掉：' + code); assert.deepEqual(decodeCrest(code), o); assert(svg.startsWith('<svg') && !/undefined|NaN|"R"/.test(svg), k + ' ' + v);
    assert.equal((svg.match(/<g\b/g) || []).length, (svg.match(/<\/g>/g) || []).length, v); assert.equal(svg.includes('台北排球'), name, '隊名要能選放不放');
    if (t[v][0].length > 6) assert.fail('名字太長：' + t[v][0]);
  }
  ok(`${n} 種零件都畫得出來、資料庫收得下、存了再讀一樣、隊名可以選放不放`);
  for (let i = 0; i < 300; i++) { const o = randomCrest(i % 2 > 0); assert(re.test(encodeCrest(o))); assert(new Set([o.a, o.b, o.rim]).size === 3, '隨機的三個顏色不能一樣'); assert(crestSvg(o, '隊')); }
  ok('隨機 300 次都能用');
  for (const bad of ['', null, undefined, 'eagle', 'c2.shield.half.teal.navy.cream.ball.own.none.0', 'c1.shield']) assert.equal(crestSvg(bad, '隊'), '', String(bad));
  const evil = crestSvg('c1.constructor.<img>.teal.navy.cream.tostring.own.none.1', '<img src=x>"&'); assert(evil.startsWith('<svg')); assert(!evil.includes('<img'), '隊名、代碼不能變成網頁');
  assert(!re.test('c1.<img>.half.teal.navy.cream.ball.own.none.0') && !re.test('c1.shield.half.teal.navy.cream.ball.own.none.2'));
  ok('不認得的零件用預設的、隊名放不進網頁碼');
  assert(!/set_team_crest\(uuid|team_crest text/.test(fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8')) && /crest: \['set_team_crest', \{ p_crest: arg \}\]/.test(fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8')));
  ok('網頁有接到資料庫');
})().catch((e) => { console.error(e); process.exit(1); });
