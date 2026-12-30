// 造型間（js/look-draft.js 草稿、js/look-room.js 畫面）：沒按儲存什麼都不寫、存了再打開一樣、舊玩家的外觀球衣配件都在、沒解鎖的拿不到
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), strip = (s) => s.replace(/^import .*;.*$/gm, '').replace(/export /g, '');
const store = new Map(), ctx = vm.createContext({ console, Event: class {}, dispatchEvent() {}, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
vm.runInContext(`globalThis.SHOP = (() => { ${strip(read('js/shop-own.js'))}; return { canWear, ownsCupTee, saveShopOwned, SHOP_EQ, isShopItem, shopOwned }; })(); globalThis.canWear = SHOP.canWear; globalThis.ownsCupTee = SHOP.ownsCupTee;`, ctx);
vm.runInContext(strip(read('js/real-look.js')) + strip(read('js/avatar-toy.js').split('// ---------- 材質')[0]) + strip(read('js/jersey.js')) + strip(read('js/appearance.js')) + `;(() => { ${strip(read('js/look-sets.js'))}; Object.assign(globalThis, { LOOK_SETS, wearSet, pastLooks, pastShot }); })()
  ;globalThis.T = (() => { ${strip(read('js/look-draft.js'))}; return { copy, same, readDraft, kitArg, armOff, setSex, setPart, setEq, setKit, setWhole, setNowOf, random, takesOff, writeDraft }; })()`, ctx);
const run = (s) => vm.runInContext(s, ctx), js = (s) => JSON.parse(run(`JSON.stringify(${s})`) ?? 'null'), all = () => JSON.stringify([...store].sort());

// 舊玩家：男女各捏一套、戴耳機和眼鏡、穿球隊球衣
const J = run('encodeJersey(normalizeJersey({ cut: 1 }))');
run("saveLook(lookFromReal({ ...REAL_DEFAULTS[0], hair: 1, num: 88, hand: 1 }))"); run("saveLook(lookFromReal({ ...REAL_DEFAULTS[1], hair: 25, eye: 8, num: 88, hand: 1, mark: 3 }))");
run('saveEquip({ glasses: 1, phones: 3, neck: 2 })'); run(`wearTeamJersey(1, ${JSON.stringify(J)})`);
const before = all(), /* 袖型、背號、慣用手男女兩套共用，另一套的袖型會跟著現在穿的 */ see = () => [run('myLookCode()'), js('readSexLooks().map((c) => encodeReal({ ...decodeReal(c), top: 1 }))'), js('readWornJersey()'), run('lobbyKit() && JSON.stringify(lobbyKit())')];
const old = see();
run('var D = T.readDraft(), B = T.copy(D)'); assert.ok(run('T.same(D, B)')); assert.equal(all(), before, '打開造型間不能動到存好的東西');
for (const s of ['T.setSex(D, 0)', 'T.setWhole(D, 3)', "T.setPart(D, 'hair', 15)", "T.setEq(D, 'sleeve', 2)", "T.setKit(D, { t: 'blue' }, 2)", 'T.random(D, 77)']) { run(s); assert.equal(all(), before, `${s} 還沒儲存就寫進去了`); }
run('T.writeDraft(B)'); assert.deepEqual(see(), old, '沒改就儲存：看到的要一模一樣');
console.log('PASS 沒儲存不會寫、舊玩家的外觀球衣配件都在');

// 每一種改法：存了再打開，跟草稿一樣
const steps = ['T.setSex(D, 0)', "T.setPart(D, 'hair', 15)", "T.setPart(D, 'mark', 4)", "T.setPart(D, 'num', 7)", "T.setKit(D, { t: 'orange' }, 1)", "T.setEq(D, 'elbow', 1)", "T.setEq(D, 'sleeve', 2)", "T.setEq(D, 'band', 1)", "T.setEq(D, 'hat', 2)", "T.setEq(D, 'top', 0)", "T.setKit(D, { t: 'blue' }, 2)", "T.setKit(D, { t: 'blue' }, 0)", 'T.setSex(D, 1)', 'T.setWhole(D, 5)', 'T.random(D, 5)', `T.setKit(D, { t: 'team', i: 0, c: ${JSON.stringify(J)} })`, "T.setKit(D, { t: 'orange' }, 1)"];
run('D = T.readDraft()');
for (const s of steps) { run(`${s}; T.writeDraft(D); var E = T.readDraft(D.ball, D.wheel)`); assert.deepEqual(js('E'), js('D'), `${s} 存了再打開不一樣`); }
assert.equal(js('D').L.num, 7); assert.equal(js('D').L.hand, 1);
console.log(`PASS ${steps.length} 種改法存了再打開都一樣`);

// 12-31 盃賽獎品「2027」球衣（supabase/099）：沒有的穿不了；有的穿得上、存得住；已經選過第 7 天 T 恤的人也能穿；別人送來的看得到
{ const keep = [...store], wear = () => { run("T.setKit(D, { t: 'tee', n: 4 }); T.writeDraft(D)"); return js('readWornJersey()'); };
  run('setOwnTee(2)'); store.set('vb.account.owner', 'me'); assert.equal(wear(), null, '沒拿到的不能穿'); run("SHOP.saveShopOwned(['band6', 'tee2027'])"); assert.deepEqual(wear(), { tee: 4 }); assert.deepEqual(js('T.readDraft().kit'), { t: 'tee', n: 4 }); assert.equal(run('readOwnTee()'), 2, '第 7 天選的那款還記得');
  store.set('vb.account.owner', 'other'); assert.equal(js('readWornJersey()'), null, '換帳號就穿不了'); assert.deepEqual(js('[4, 5, -1].map((tee) => wornFromNet({ tee }))'), [{ tee: 4 }, null, null]);
  store.clear(); for (const [k, v] of keep) store.set(k, v); console.log('PASS 盃賽獎品球衣：有的人才穿得了'); }

// 不能一起戴的：按之前就看得出來，跟真的拿掉的一樣
run("D.eq = {}; T.setEq(D, 'elbow', 1); T.setEq(D, 'wrist', 1); T.setEq(D, 'hat', 1)");
for (const [k, v] of [['sleeve', 1], ['band', 2], ['phones', 1], ['glasses', 1], ['elbow', 2], ['sleeve', 0]]) {
  const say = js(`T.takesOff(D, '${k}', ${v})`), was = js('D.eq'); run(`var X = T.copy(D); T.setEq(X, '${k}', ${v})`); const now = js('X.eq');
  assert.deepEqual(Object.keys(was).filter((s) => s !== k && !now[s]).sort(), say.sort(), `${k} ${v} 卡片寫的跟真的拿掉的不一樣`);
}
assert.deepEqual(js("T.takesOff(D, 'kit', 2)").sort(), ['elbow', 'wrist']); run("T.setKit(D, { t: 'orange' }, 2)"); assert.ok(run('T.armOff(D)')); assert.deepEqual(js('D.eq'), { hat: 1 });
console.log('PASS 會換掉什麼，卡片寫的跟真的一樣');

// 商店賣的：沒買過不能戴（造型間的選項用 canWear 擋）；買了就戴得到、存了再打開還在
store.clear(); run('D = T.readDraft()');
{ const shop = js('SHOP.SHOP_EQ'), full = js('EQUIP'); store.set('vb.account.owner', '甲');
  for (const [k, v] of [['band', 6], ['glasses', 4], ['shoe', 11], ['shoe', 12]]) { assert.ok(shop[k].includes(v), `${k} ${v} 不在商店名單`); assert.ok(full[k].items[v], `${k} ${v} 沒有名字`);
    run('SHOP.saveShopOwned([])'); assert.equal(run(`canWear('${k}', ${v})`), false, `沒買 ${k} ${v} 不能戴`);
    run(`SHOP.saveShopOwned(['${k}${v}'])`); run(`T.setEq(D, '${k}', ${v})`); assert.equal(js('D').eq[k], v); run('T.writeDraft(D)'); assert.equal(js('T.readDraft()').eq[k], v, '存了再打開還在'); }
  assert.equal(run('encodeEquip({ band: 5 })'), '', '空著的編號當沒戴'); run('SHOP.saveShopOwned([])'); for (let i = 0; i < 300; i++) { run(i % 3 ? `T.random(D, ${i})` : `T.setWhole(D, ${i / 3 % 8})`); if (i) for (const [k, v] of Object.entries(js('D').eq)) assert.ok(run(`canWear('${k}', ${v})`), `隨機、整套拿到商店的 ${k} ${v}`); } store.delete('vb.account.owner');
  const room = read('js/look-room.js'); assert.match(room, /v && name && canWear\(s, v\) && \{/); assert.match(room, /\.filter\(\(x\) => canWear\(k, x\.v\)\)/); }
console.log('PASS 商店賣的沒買過戴不到');
// 染髮放進商店（使用者 12-25「照這樣做」）：髮尾免費、其他三種要買；沒買的存不進帳號，拿掉時別的都不變；存之前先問，商店還沒開就不出現
{ store.set('vb.account.owner', '甲'); run('SHOP.saveShopOwned([])'); assert.deepEqual([0, 1, 2, 3, 4].map((n) => run(`canWear('dye', ${n})`)), [true, true, false, false, false]);
  const af = read('js/account-flow.js'), paid = af.slice(af.indexOf('function paidLook'), af.indexOf('// 這台戴的配件代碼')); assert.ok(paid.includes('onlyTried'));
  run(`globalThis.PAY = (() => { const { isShopItem, shopOwned } = SHOP; ${paid}; return { paidLook, onlyTried }; })()`);
  for (const sex of [0, 1]) for (const dye of [1, 2, 3, 4]) for (let c = 0; c < 10; c++) { const L = JSON.stringify({ sex, skin: c % 6, hair: 1, hairColor: 2, eyeColor: c % 6, browColor: c, num: 88, hand: 1, mark: 2, top: 2, eye: 4, brow: 4 }), code = run(`encodeReal({ ...${L}, dye: ${dye}, dyeColor: ${c} })`), bare = run(`encodeReal(${L})`);
    run('SHOP.saveShopOwned([])'); assert.equal(run(`PAY.paidLook('${code}')`), dye === 1 ? code : bare); assert.equal(run(`PAY.onlyTried('${code}', '${bare}')`), false);
    store.set('vb.shop.test', JSON.stringify({ owner: '甲', list: ['dye' + dye], spent: 200 })); assert.equal(run(`PAY.paidLook('${code}')`), dye === 1 ? code : bare, '測試站假裝買的不進帳號'); assert.equal(run(`PAY.onlyTried('${code}', '${bare}')`), dye > 1, '假裝買的留在這台'); store.delete('vb.shop.test');
    run(`SHOP.saveShopOwned(['dye${dye}'])`); assert.equal(run(`PAY.paidLook('${code}')`), code, '買過的存得進去'); assert.equal(run(`PAY.paidLook('${bare}')`), bare); }
  const room = read('js/look-room.js'), save = room.slice(room.indexOf('async function save()'), room.indexOf('T.writeDraft(now)')); assert.match(save, /if \(unpaid\(\)\).*payDye\(\)/, '沒買的染髮要先問才能存'); assert.match(room, /dyeOk\(l\.sex, l\.hair, x\.v\) && \(!x\.price \|\| sells\(\)\)/); assert.match(af, /const code = paidLook\(/); assert.match(af, /readSexLooks\(\)\.map\(paidLook\)/); }
console.log('PASS 染髮：髮尾免費，其他三種沒買存不進帳號');
// 12-25 使用者「3 格造型…這個功能不要」：畫面上不能再出現；玩家存過的不清掉
assert.doesNotMatch(read('js/look-room.js') + read('css/look-room.css'), /lr-mine|lr-slot|readMine/); assert.doesNotMatch(read('js/lobby-guide.js'), /存三套/);
console.log('PASS 三格造型拿掉了');

// 每樣東西只出現在一個地方；選單短名字跟配件表一樣多；沒有 emoji
const src = read('js/look-room.js'), subs = [...src.split('const PARTS')[1].split('].filter')[0].matchAll(/\['(\w+)', '[^']+'\]/g)].map((m) => m[1]);
assert.equal(new Set(subs).size, subs.length, '同一類出現兩次'); const EQ = vm.runInNewContext('(' + src.split('const EQ = ')[1].split('\n};')[0] + '\n})'), full = js('EQUIP');
for (const k in full) assert.equal(EQ[k]?.length, full[k].items.length, `${k} 的名字數量不對`);
for (const k of Object.keys(full).filter((x) => !['hat', 'band', 'phones', 'deco'].includes(x))) assert.ok(subs.includes(k), `${k} 沒地方換`);
assert.ok(!/\p{Extended_Pictographic}/u.test(src)); assert.match(read('js/lobby-kit.js'), /'#equip-panel': \['造型'/);
console.log('PASS 每樣東西只在一個地方');
