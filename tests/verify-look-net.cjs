// 造型傳給別人都一樣：每一種樣式、染法、配件 → 送出去的代碼 → 資料庫格式、組隊伺服器的長度、比賽端再讀一次 → 跟自己看到的一字不差
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const strip = (s) => s.replace(/^import .*;.*$/gm, '').replace(/export /g, '');
const store = new Map(), ctx = vm.createContext({ console, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } });
vm.runInContext(strip(read('js/real-look.js')) + strip(read('js/avatar-toy.js').split('// ---------- 材質')[0]) + strip(read('js/jersey.js')) + strip(read('js/appearance.js')), ctx);
const DB = new RegExp(read('supabase/030_sex_looks.sql').match(/c ~ '([^']+)'/)[1]), PARTY = +read('server/shared/party.mjs').match(/lookOf = .*?length <= (\d+)/)[1];
const all = JSON.parse(vm.runInContext(`(() => { const out = [], seen = (R, eq) => {
  const L = lookFromReal(R, eq); saveLook(L); saveEquip(eq || {});
  const mine = myLookCode(), net = normalizeLook(mine), a = decodeLook(net);   // 自己送出去的 → 別人收到（比賽、載入、重播、組隊都是這條）
  out.push([encodeReal(R), readLook(), mine, net, JSON.stringify(normReal(R)), JSON.stringify(a.real), JSON.stringify(fitEquip({ ...(eq || {}) }, L)), JSON.stringify(a.eq || {})]); };
  for (const sex of [0, 1]) { const B = { ...REAL_DEFAULTS[sex], num: 7 };
    for (const [, h] of hairList(sex)) for (let d = 0; d <= 4; d++) for (let c = 0; c < (d ? 10 : 1); c++) seen({ ...B, hair: h, dye: d, dyeColor: c });
    for (const k in REAL_OPTIONS) for (let n = 0; n < REAL_OPTIONS[k].length; n++) seen({ ...B, [k]: n, dye: 1, dyeColor: 9 });
    for (const k in EQUIP) for (let n = 0; n < EQUIP[k].items.length; n++) if (EQUIP[k].items[n]) seen({ ...B, dye: 2, dyeColor: 3 }, { [k]: n }); }
  for (let s = 1; s < 2000; s++) { const R = randomReal(s), eq = {}; let q = s * 7919; for (const k in EQUIP) { eq[k] = q % EQUIP[k].items.length; if (!EQUIP[k].items[eq[k]]) eq[k] = 0; q = Math.floor(q / 3) + s; } seen({ ...R, dye: s % 5, dyeColor: s % 10, hand: s % 2 }, eq); }
  return JSON.stringify(out); })()`, ctx));
const on = (s) => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(s)).filter(([, v]) => v)));
let dyed = 0;
for (const [code, saved, mine, net, want, got, eqW, eqG] of all) {
  assert.match(saved, DB, '資料庫收不下：' + saved); assert.equal(saved, code); assert.ok(mine.length <= PARTY); assert.equal(net, mine, '別人收到的代碼變了');
  const a = JSON.parse(want), b = JSON.parse(got); for (const k in a) assert.equal(b[k], a[k], `${k} 不一樣：${mine}`);
  assert.equal(on(eqG), on(eqW), '配件不一樣：' + mine); if (b.dye) dyed++;
}
assert.ok(dyed > 300);
console.log(`verify-look-net：${all.length} 種造型（染髮 ${dyed} 種）存進帳號、傳給別人都一樣`);
