'use strict';
// 2026-12-02：袖型（無袖、短袖、長袖、短版）換新角色時漏掉過；下擺晃動時褲子穿出球衣
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const strip = (s) => s.replace(/^import .*;.*$/gm, '').replace(/export /g, '');
const store = new Map();
const ctx = vm.createContext({ console, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } });
vm.runInContext(strip(read('js/real-look.js')) + strip(read('js/avatar-toy.js').split('// ---------- 材質')[0]) + strip(read('js/jersey.js')) + strip(read('js/appearance.js')), ctx);
const run = (s) => vm.runInContext(s, ctx);

// 存檔再讀：每種袖型 × 每種襪子都不變；代碼格式符合帳號資料庫的檢查（029、030 SQL），r1 也留得住
const sql = /^((t2|r1)[0-9a-z]{9}|r2[0-9a-z]{12})[0-9]{2}$/;
for (const sex of [0, 1]) for (let top = 0; top < 4; top++) for (let sock = 0; sock < 4; sock++) {
  const code = run(`encodeReal({ ...REAL_DEFAULTS[${sex}], top: ${top}, sock: ${sock} })`), R = run(`decodeReal('${code}')`);
  assert.match(code, sql); assert.equal(code[2], String(sex)); assert.equal(R.top, top); assert.equal(R.sock, sock);
  const r1 = run(`decodeReal(realToR1('${code}'))`); assert.equal(r1.top, top); assert.equal(r1.sock, sock);
}
// 舊代碼＝短袖，再存一次的代碼跟以前一模一樣（短袖不會讓大家的代碼變掉）
assert.equal(run("decodeReal('r101152411189').top"), 1);
assert.equal(run('encodeReal(REAL_DEFAULT)')[2 + 7], '1', '短袖時襪子那個字跟以前一樣');
// 球衣與裝備：選哪件就穿哪種袖子，重新讀取也在；護膝、外觀其他項目不變
run('saveLook(lookFromReal({ ...REAL_DEFAULTS[1], knee: 2, sock: 3 }))');
for (let i = 0; i < 4; i++) {
  run(`wearBasicJersey(${i})`); const L = run('decodeLook(readLook())'), want = run(`BASIC_JERSEYS[${i}].top`);
  assert.equal(L.top, want); assert.equal(L.real.top, want); assert.equal(L.real.knee, 2); assert.equal(L.real.sock, 3);
  assert.equal(run('decodeLook(myLookCode()).top'), want, '送給別人的外觀也要帶袖型');
}
for (let s = 1; s < 50; s++) assert.equal(run(`randomReal(${s}).top`), 1);   // 電腦球員穿短袖隊服

console.log('PASS 袖型存檔、舊代碼、裝備面板');

// 畫面：新角色和第一人稱的手都照袖型換；模型檔都在，骨頭順序跟身體一樣
const real = read('js/avatar-real.js'), arms = read('js/fp-arms.js');
assert(/wearCut\(T, parts, L\.top\)/.test(real) && /K\.wearCut\(T, parts, L\.top\)/.test(arms), '角色、第一人稱的手都要換袖型');
assert(/k\.design \? CUT_TOP\[k\.design\.cut\]/.test(real), '球隊球衣用自己的袖型');
const gltf = (f) => { const b = fs.readFileSync(path.join(root, f)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); return { nodes: j.nodes, joints: j.skins[0].joints.map((i) => j.nodes[i].name).join() }; };
for (const s of ['m', 'f']) {
  const A = gltf(`assets/models/real_${s}.glb`), C = gltf(`assets/models/real_${s}_cuts.glb`);
  assert.equal(A.joints, C.joints); for (const n of ['under', 'jerseyLong']) assert(C.nodes.some((x) => x.name === n && x.mesh != null), `${s} 少了 ${n}`);
}
{ const mv = read('js/cloth-move.js');   // 12-26 衣服會動搬到 js/cloth-move.js
  assert(/swD - swN \* min\(0\.0, dot\(swD, swN\) \+ swR\)/.test(mv) && /swR = length\(swn\)/.test(mv) && real.includes('MOVE_GLSL'), '衣服晃動不能把布推進身體裡');
  // 12-27：衣服裡面已經有腰和背的皮膚（jersey-cuts.js 的 belly），掀起來不再是空的；使用者要看得到布在動 → 上限從 4.5 放到 7 公分，每個角加起來也不能超過
  const num = (o, k) => +new RegExp('\\b' + o + ' = \\{[^}]*\\b' + k + ': ([\\d.]+)').exec(mv)[1]; assert(num('TOP', 'up') <= 0.07 && num('OUT', 'up') <= 0.07 && num('OUT', 'side') <= 0.09, '下擺掀太高或甩太開');
  assert(/belly/.test(read('js/jersey-cuts.js')), '掀起來裡面要有身體'); assert(!/onShade/.test(mv), '電腦降階後衣服還是要會動'); }
console.log('PASS 袖型畫面、下擺晃動');

// 2026-12-02：球隊球衣的設計（花紋、字、字型）換新角色時漏畫 → 角色、第一人稱、設計器、縮圖都要用同一套
const jersey = read('js/jersey.js'), designer = read('js/jersey-designer.js'), panel = read('js/character-panel.js');
assert(/drawJerseyTorso\(o\.getContext\('2d'\), W, H, L\.design, L\.no/.test(real) && /if \(L\.design\) return drawDesign\(J, L\)/.test(real), '新角色要畫出設計');
assert.equal((real.match(/design: k\.design \|\| null, sleeve: k\.sleeve/g) || []).length, 2, '新舊外觀代碼都要把設計帶給畫面');
assert(/R\.fonts = paintJersey\(R, L\)/.test(real) && /K\.paintJersey\(R, L\)/.test(arms), '角色、第一人稱的袖子都要照設計');
assert(/ensureJerseyFonts\(L\.design\)\.then\(\(\) => \{ if \(R\.dead\) return; drawJersey/.test(real), '字型下載好要重畫，角色已經拿掉就不畫');
assert(/await realFontsOf\(av\)/.test(panel) && /await realFontsOf\(av\)/.test(read('js/look-shot.js')), '拍縮圖前要等字型');
assert(/makePlayer\(decodeLook\(myLookCode\(\)\), \{ design: \{ \.\.\.d \} \}\)/.test(designer) && !/makeToyAvatar/.test(designer), '設計器預覽要用新角色');
const step = jersey.match(/const step = w \/ (\d+(?:\.\d+)?);/); assert(step && Number.isInteger(+step[1]), '點陣一圈要整數排，背後中間才接得起來');
console.log('PASS 球隊球衣設計');
