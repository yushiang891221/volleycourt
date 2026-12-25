// 頭髮第二個顏色（12-24）：四種染法每個頂點染多少、共用同一份原本的資料、沒染的人不會進來；不好看的組合當沒染。
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const T = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), src = read('js/hair-dye.js').replace(/import \* as THREE from 'three';/, 'const THREE = globalThis.__T;');
  globalThis.__T = T; const { hairDye } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const strand = (x, z, y1, y0, n = 8) => { const p = [], nm = [], uv = [], ix = [], b = 0; for (let i = 0; i <= n; i++) for (const s of [-0.004, 0.004]) { p.push(x + s, y1 + (y0 - y1) * i / n, z); const r = Math.hypot(x, z) || 1; nm.push(x / r, 0, z / r); uv.push(0, i / n); } for (let i = 0; i < n; i++) { const a = b + i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
  const box = new T.Box3(new T.Vector3(-0.08, 0, -0.1), new T.Vector3(0.08, 0.233, 0.1));
  const make = (geo, u = {}) => { const m = new T.Mesh(geo, new T.MeshToonMaterial({ map: new T.Texture() })); m.userData = { hair: 1, ...u }; return m; };
  const run = (dye) => { const bang = make(strand(0, -0.1, 0.2, 0.13)), side = make(strand(0.09, -0.02, 0.18, -0.1)), back = make(strand(0, 0.1, 0.2, -0.12)), g = new T.Group(); g.add(bang, side, back); g.userData.box = box; const src = back.geometry; hairDye([g], dye, '#E8B765'); const mx = (m) => { const a = m.geometry.attributes.hd.array; return [Math.max(...a), a[0], a[a.length - 2], a[a.length - 1]]; }; assert(back.geometry.attributes.position === src.attributes.position, '頂點要共用同一份'); assert(back.geometry.index === src.index); return { bang: mx(bang), side: mx(side), back: mx(back), src, m: back }; };
  let r = run(1); assert(r.bang[0] === 0 && r.back[1] < 0.05 && r.back[2] > 0.95, '漸層：髮根不染、髮尾染滿、瀏海不染');
  r = run(2); assert(r.side[0] > 0.95 && r.bang[0] === 0 && r.back[0] === 0, '挑染只有臉旁');
  r = run(3); assert(r.bang[0] === 1 && r.side[0] === 0 && r.back[0] === 0, '瀏海只染瀏海');
  r = run(4); assert(r.back[2] === 0 && r.back[3] > 0.95 && r.bang[0] === 0, '內層染只染朝內那面的下半段');
  assert(/\+dye$/.test(r.m.material.customProgramCacheKey()), '染髮的著色程式要另外一支，不能蓋到沒染的');
  const av = read('js/avatar-real.js'); assert(/if \(L\.dye\) \{[^\n]*hairDye\(/.test(av), '沒染的人不能進來');
  // 手機遠處換成三角形少的那份：每一種頂點資料（含染髮的 hd）都要帶過去，而且染髮在「交給顯示卡準備」之前就套好，不然遠處變沒染、進場會停一下
  assert(/for \(const k in geo\.attributes\) ng\.setAttribute\(k, geo\.attributes\[k\]\)/.test(av), '簡化版要帶著染髮資料');
  assert(/attachHead\(R, L\)\.catch\([^\n]*?\.then\(\(\) => \(prep && PACE\.prep/.test(av) && av.indexOf('hairDye([') > av.indexOf('function attachHead('), '染髮要在準備上場之前套好');
  const R = await import(pathToFileURL(path.join(root, 'js/real-look.js')).href);
  assert(R.dyeOk(1, 3, 2)); assert(R.dyeOk(0, 0, 1) && !R.dyeOk(0, 1, 1)); R.DYE_OFF[1][3] = [2]; assert(!R.dyeOk(1, 3, 2) && R.dyeOk(1, 3, 1), '挑掉的組合當沒染');
  assert(!R.dyeOk(1, 3, 0)); R.DYE_OFF[1][3] = undefined;
  // 商店的示範一定染得出來；男生沒有髮型能染的那兩種（臉旁、內層）用女生示範、不賣給他（12-25 使用者「看不出哪裡變了」）
  for (const sex of [0, 1]) for (const n of [2, 3, 4]) { const m = R.dyeDemo(sex, n), any = R.hairList(sex).some(([, h]) => R.dyeOk(sex, h, n)); assert(R.dyeOk(m.sex, m.hair, n), '示範的髮型要染得出來'); assert.equal(m.sex === sex, any, '自己的性別有能染的就用自己的'); assert(R.realRenderLook({ ...R.REAL_DEFAULTS[m.sex], ...m }).dye === n); }
  const shop = read('js/shop.js'); assert(/if \(never\) \{[^}]*\} else if \(x\.slot/.test(shop), '買了看不到的不能買'); assert(!/hairList/.test(shop));
  console.log('verify-hair-dye：四種染法、共用資料、不好看的組合當沒染 都對');
})().catch((e) => { console.error(e); process.exit(1); });
