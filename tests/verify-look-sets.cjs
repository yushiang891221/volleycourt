// 八套造型（js/look-sets.js）：整套換好、背號和慣用手不動、原本的樣子換得回來、沒解鎖的拿不到、拿掉的樣式換成最像的
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), strip = (s) => s.replace(/^import .*;.*$/gm, '').replace(/export /g, '');
const store = new Map(), ctx = vm.createContext({ console, Event: class {}, dispatchEvent() {}, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
vm.runInContext(strip(read('js/real-look.js')) + strip(read('js/avatar-toy.js').split('// ---------- 材質')[0]) + strip(read('js/jersey.js')) + strip(read('js/appearance.js')) + `;(() => { ${strip(read('js/look-sets.js'))}; Object.assign(globalThis, { LOOK_SETS, wearSet, wearPast, pastLooks, pastNow, setNow, pastShot, setImg }); })()`, ctx);
const run = (s) => vm.runInContext(s, ctx), real = () => JSON.parse(run('JSON.stringify(normReal(decodeLook(readLook()).real))')), body = () => JSON.stringify([...store].filter(([k]) => !/looks|past/.test(k)).sort());

// 造型本身：男 4 女 4、都是選單上有的、沒有互相衝突的配件、不用解鎖、小圖都在
assert.equal(run('LOOK_SETS.length'), 8); assert.equal(run('LOOK_SETS.filter((s) => s.look.sex).length'), 4);
for (let i = 0; i < 8; i++) {
  assert.ok(run(`(() => { const L = LOOK_SETS[${i}].look, N = normReal(L); return ['hair','face','eye','brow','skin','hairColor'].every((k) => N[k] === L[k]) && hairList(L.sex).some((x) => x[1] === L.hair); })()`), `第 ${i} 套有選單沒有的東西`);
  assert.equal(run(`encodeEquip(fitEquip({ ...LOOK_SETS[${i}].eq }, LOOK_SETS[${i}].look))`), run(`encodeEquip(LOOK_SETS[${i}].eq)`), `第 ${i} 套配件互相衝突`);
  assert.ok(!run(`LOOK_SETS[${i}].eq.phones | 0`)); assert.ok(fs.existsSync(path.join(root, run(`setImg(LOOK_SETS[${i}])`))), `第 ${i} 套沒有小圖`);
}
console.log('PASS 八套造型：都是現有的東西、配件不衝突、不用解鎖、有小圖');

// 玩家自己捏的（男女各一、配件、球隊球衣）→ 套一套 → 全部換得回來
const J = run('typeof encodeJersey === "function" && encodeJersey(normalizeJersey({}))');
run("saveLook(lookFromReal({ ...REAL_DEFAULTS[0], hair: 1, num: 88, hand: 1 }))"); run("saveLook(lookFromReal({ ...REAL_DEFAULTS[1], hair: 0, num: 88, hand: 1 }))");
run("saveEquip({ glasses: 1, phones: 3 })"); run(`wearTeamJersey(0, ${JSON.stringify(J)})`);
const before = body(), male = run('readSexLooks()[0]');
assert.equal(run('setNow()'), -1);
for (let i = 0; i < 8; i++) {
  assert.ok(run(`wearSet(${i}, {})`)); assert.equal(run('setNow()'), i); const R = real(); assert.equal(R.num, 88); assert.equal(R.hand, 1); assert.equal(run('readWornJersey()'), null);
  assert.equal(run('lobbyKit()'), run(`LOOK_SETS[${i}].kit`)); assert.equal(run("JSON.stringify(wornFromNet(wornForNet()) || 'orange')"), JSON.stringify(run(`LOOK_SETS[${i}].kit`)));
}
assert.equal(run('pastLooks().length'), 2, '自己捏的男女各留一份；只套造型、沒改過的不留');
const back = run(`pastLooks().findIndex((p) => decodeLook(p[LOOK_KEY]).real.sex === 1)`);
run(`wearPast(${back}, { phones: true })`); assert.equal(body(), before, '換回原本的樣子要一模一樣'); assert.equal(run('pastNow()'), 0);
run('wearSet(0, {})'); run(`wearPast(pastLooks().findIndex((p) => decodeLook(p[LOOK_KEY]).real.sex === 0), { phones: true })`); assert.equal(run('readLook()'), male);
// 一直改、一直套：最早那兩個還在
for (let n = 0; n < 12; n++) { run(`wearSet(${n % 8}, {})`); run(`saveEquip({ neck: ${1 + n % 2}, shoe: ${1 + n % 9} })`); }
run('wearSet(1, {})'); assert.equal(run('pastLooks().length'), 4);
assert.ok(run(`pastLooks().some((p) => p[LOOK_KEY] === ${JSON.stringify(male)})`)); assert.ok(run('pastLooks().some((p) => p[TEAM_WEAR_KEY])'));
// 沒解鎖耳機的人換回去也拿不到；換了帳號看不到別人的
run(`wearPast(pastLooks().findIndex((p) => p[TEAM_WEAR_KEY]), {})`); assert.equal(run('readEquip().phones | 0'), 0); assert.equal(run('readEquip().glasses'), 1);
store.set('vb.account.owner', '別人'); assert.equal(run('pastLooks().length'), 0); store.delete('vb.account.owner');
store.set('vb.look.past', '{壞掉'); assert.equal(run('pastLooks().length'), 0); assert.ok(run('wearSet(2, {})'));
console.log('PASS 套用整套：背號慣用手不動、原本的樣子換得回來、沒解鎖的拿不到、換帳號看不到');

// 12-24 拿掉的 8 個樣式：舊代碼換成最像的，選單沒有，其他項目不變
const one = (o) => JSON.parse(run(`JSON.stringify(normReal(${JSON.stringify(o)}))`));
for (const [sex, a, b] of [[1, 1, 7], [1, 6, 0], [1, 5, 0], [1, 18, 4], [1, 23, 7], [0, 2, 0], [0, 11, 0], [0, 12, 0]]) assert.equal(one({ sex, hair: a }).hair, b);
assert.equal(one({ sex: 1, face: 7, eye: 3 }).face, 0); assert.equal(one({ sex: 1, face: 7, eye: 3 }).eye, 3); assert.ok(one({ sex: 1, face: 7, eye: 0, brow: 0 }).brow > 0);
assert.equal(one({ sex: 0, eye: 10 }).eye, 4); for (const s of [0, 1]) assert.ok(!run(`JSON.stringify([hairList(${s}), faceList(${s}), eyeList(${s})])`).includes('undefined'));
assert.equal(run("decodeEquip('e0000000202').tape"), 1); assert.equal(run("decodeEquip('e0000000202').ankle"), 1); assert.equal(run("encodeEquip({ tape: 2, ankle: 2 })"), run("encodeEquip({ tape: 1, ankle: 1 })"));
console.log('PASS 拿掉的樣式換成最像的');
