// 個人球衣客製 J1：代碼格式、文字過濾、現成配色、25 款花紋與各種版位都畫得出來（用假畫布，不需要瀏覽器）
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const J = await import(pathToFileURL(path.join(__dirname, '../js/jersey.js')).href);
  const ok = (msg) => console.log('PASS ' + msg);

  // 數量跟企劃一樣
  assert.equal(J.STYLES.length, 25); assert.equal(J.PALETTE.length, 28); assert.equal(J.PRESETS.length, 6); assert.equal(J.FONTS.length, 8);
  for (const c of J.PALETTE) assert.match(c, /^#[0-9A-F]{6}$/);
  for (const p of J.PRESETS) for (const k of ['body', 'accent', 'trim', 'ink', 'shorts']) assert(p[k] >= 0 && p[k] < J.PALETTE.length, p.name + k);
  ok('25 款樣式、28 色、6 組配色、8 種字體');

  // 代碼來回一樣；每個欄位每個值都試
  const all = [];
  for (let style = 0; style < J.STYLES.length; style++) for (let p = 0; p < J.PRESETS.length; p++)
    all.push(J.applyPreset({ style, neck: style % 2, layout: style % 4, font: style % 8, backIcon: !!(style % 2), shortsNum: !(p % 2), front: '台北排球', back: 'KEVIN' }, p));
  for (let cut = 0; cut < J.CUTS.length; cut++) all.push({ cut, style: 9, front: '', back: '' });
  for (const d of all) { const code = J.encodeJersey(d), back = J.decodeJersey(code); assert.deepEqual(back, J.normalizeJersey(d), code); assert.equal(J.encodeJersey(back), code); }
  assert.equal(J.normalizeJersey({ neck: 1 }).neck, 0, '全部圓領'); assert.equal(J.decodeJersey('j1104' + '9h707003~~').neck, 0);
  assert.equal(J.LAYOUTS[2], null, '左胸小字＋號碼拿掉了'); assert.equal(J.normalizeJersey({ layout: 2 }).layout, 1, '舊的左胸小字變成大字＋號碼'); assert.equal(J.decodeJersey('j10049h707203~早安~').layout, 1);
  assert.deepEqual(J.CUTS, ['短袖', '長袖', '短版', '無袖']); assert.deepEqual(J.CUT_TOP, [1, 2, 3, 0]);
  ok(`代碼來回一致（${all.length} 種）`);

  // 壞代碼一律不收
  for (const bad of [null, '', 'j1', 'j0000000000000~~', 'j1zzzzzzzzzzz~~', 'j100c9h707003~a~b~c', 'j100c9h707003~一二三四五六七八九~', 'j100c9h707003~\u0001~']) assert.equal(J.decodeJersey(bad), null, String(bad));
  ok('壞代碼、超過 8 字、控制字元都不收');

  // 文字過濾
  assert.equal(J.sanitizeText('  台北~排球\u0007隊  '), '台北排球隊');
  assert.equal(J.sanitizeText('一二三四五六七八九十'), '一二三四五六七八');
  assert.equal(J.sanitizeText('😀😀😀😀😀😀😀😀😀'), '😀'.repeat(8), '表情符號算一個字');
  assert.equal(J.sanitizeText(null), '');
  ok('文字：去掉 ~ 和控制字元、最多 8 字');

  // 顏色：白色號碼配深色外框、深色號碼配白色外框；肩膀撞色袖子用花紋色
  assert.equal(J.jerseyColors(J.applyPreset({}, 0)).inkEdge, '#141414');
  assert.equal(J.jerseyColors(J.applyPreset({}, 2)).inkEdge, '#FFFFFF');
  assert.equal(J.jerseyColors({ ...J.applyPreset({}, 0), style: 11 }).sleeve, J.PALETTE[J.PRESETS[0].accent]);
  ok('號碼外框對比色、撞色袖子');

  // 不雅字：網頁與資料庫（supabase/017_my_jerseys.sql）清單一樣；去掉空白、標點、大小寫也擋得到
  const fs = require('node:fs'), sqlDir = path.join(__dirname, '../supabase'), read = (f) => fs.readFileSync(path.join(sqlDir, f), 'utf8');
  const sqlFiles = fs.readdirSync(sqlDir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort(), sql = read('017_my_jerseys.sql');
  const latest = read(sqlFiles.filter((f) => /function public.jersey_code_ok/.test(read(f))).pop());
  const sqlWords = [...sql.match(/unnest\(array\[([\s\S]*?)\]\) w/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(sqlWords, J.BAD_WORDS, '網頁和資料庫的不雅字清單要一樣');
  for (const t of ['F u c k', '靠.北', 'SHIT', '幹你!']) assert(J.badWord(t), t);
  for (const t of ['台北排球', 'KEVIN', '幹部', '操場', '']) assert.equal(J.badWord(t), null, t);
  assert.equal(J.jerseyProblem({ back: 'shit' }), '背面名字有不適合的字，請換一個'); assert.equal(J.jerseyProblem({ front: '台北' }), '');
  // 網頁做得出來的每一件，資料庫的格式檢查都要收（照 SQL 的正規式）
  const sqlRe = new RegExp(latest.match(/select c ~ '([^']+)'/)[1]);   // 最新的那版格式檢查
  for (const d of all) assert.match(J.encodeJersey(d), sqlRe);
  assert(!sqlRe.test('j1zzzzzzzzzzz~~') && !sqlRe.test('j100c9h707003~一二三四五六七八九~'));
  ok('不雅字清單網頁＝資料庫、網頁做得出來的球衣資料庫都收');

  // 假畫布：記錄畫了什麼，確定每一款都有畫、不會出錯、不會畫到畫布外太遠
  function fakeCtx(w, h) {
    const log = { calls: 0, texts: [], fills: 0, out: 0 };
    const grad = { addColorStop() {} };
    const ctx = new Proxy({}, {
      get(t, k) {
        if (k === 'log') return log;
        if (k === 'measureText') return (s) => ({ width: String(s).length * 10 });
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
        if (k in t) return t[k];
        return (...a) => {
          log.calls++;
          if (k === 'fillText') log.texts.push(a[0]);
          if (k === 'fill' || k === 'fillRect' || k === 'stroke') log.fills++;
          if ((k === 'fillRect' || k === 'moveTo' || k === 'lineTo' || k === 'arc') && (a[0] < -w || a[0] > 2 * w || a[1] < -h || a[1] > 2 * h)) log.out++;
        };
      },
      set(t, k, v) { t[k] = v; return true; },
    });
    return ctx;
  }
  for (let style = 0; style < J.STYLES.length; style++) for (let layout = 0; layout < J.LAYOUTS.length; layout++) {
    const x = fakeCtx(1024, 700);
    J.drawJerseyTorso(x, 1024, 700, { style, layout, neck: 1, front: '台北排球', back: 'KEVIN' }, 7);
    const L = x.log;
    assert(L.fills > 3, `${style}/${layout} 有畫東西`);
    assert.equal(L.out, 0, `${style}/${layout} 沒畫到畫布外`);
    assert(L.texts.filter((t) => t === '7').length >= 3, `${style}/${layout} 正面一個號碼＋背面左右兩半`);
    assert(L.texts.filter((t) => t === 'KEVIN').length === 2, `${style}/${layout} 背面名字左右兩半各一次`);
    if (layout > 0) assert(L.texts.some((t) => '台北排球'.includes(t)), `${style}/${layout} 正面字`);
  }
  // 同一款畫兩次一模一樣（花紋的亂數固定，別人看到的跟你一樣）
  const a = fakeCtx(512, 300), b = fakeCtx(512, 300);
  J.drawJerseyTorso(a, 512, 300, { style: 16 }, 3); J.drawJerseyTorso(b, 512, 300, { style: 16 }, 3);
  assert.equal(a.log.calls, b.log.calls);
  ok('25 款 × 4 種版位都畫得出來、背面名字跟號碼都在、花紋每次一樣');

  // 12-31 盃賽獎品「2027」：平常貼整張圖（正面 2027、背面羊頭）；圖抓不到才用程式畫的簡單版：正面、背面（接縫兩邊）都是 2、球、2、7，字不能寬到手臂會遮住
  { const { draw2027, ART, J2027 } = await import(pathToFileURL(path.join(__dirname, '../js/jersey-2027.js')).href), T = await import(pathToFileURL(path.join(__dirname, '../js/jersey-limited.js')).href), keep = global.document; let put = [], img = [], big = [];
    const G = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? (s) => ({ width: s.length * 90, actualBoundingBoxAscent: 172 }) : k === 'fillText' ? (s, x) => put.push([s, x]) : k === 'drawImage' ? (c, x, y, w, h) => (c === ART.img ? big.push([x, y, w, h]) : img.push(x + w / 2)) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}, set: (t, k, v) => { t[k] = v; return true; } });
    const draw = () => { put = []; img = []; big = []; global.document = { createElement: () => ({ getContext: () => G }) }; try { draw2027(G, 1024, 512); } finally { global.document = keep; } };
    draw(); assert.equal(put.length + img.length + big.length, 0, '圖還在下載：先是白的，不要閃一下舊花紋'); assert.equal(T.teeReady(T.TEE_CUP), false, '還沒好要說還沒好，拍小圖才會等');
    ART.img = { width: 1024 }; draw(); assert.deepEqual(big, [[0, 0, 1024, 512]], '圖好了＝貼滿整件一次'); assert.equal(put.length, 0); assert.ok(T.teeReady(T.TEE_CUP));
    ART.img = null; ART.bad = true; draw(); assert.ok(T.teeReady(T.TEE_CUP), '抓不到也不能一直等');
    assert.equal(put.map((p) => p[0]).join(''), '227PLAY ONE'.repeat(3), '正面一次、背面接縫兩邊各一次'); assert.equal(img.length, 3, '三排都有球');
    const near = (x, c) => Math.abs(x - c) < 1024 * 0.15; for (const [i, c] of [512, 0, 1024].entries()) { assert.ok(near(img[i], c)); for (const [, x] of put.slice(i * 4, i * 4 + 3)) assert.ok(near(x, c), `字太寬 ${x}`); }
    ART.bad = false;
    const f = fs.readFileSync(path.join(__dirname, '../assets/img/tee2027.webp')); assert.equal(f.toString('latin1', 8, 12), 'WEBP'); assert.ok(f.length < 150 * 1024, '圖不要超過 150 KB');
    assert.equal(T.teeBase(T.TEE_CUP).sleeve, J2027.sleeve); assert.equal(T.teeBase(0).sleeve, undefined, '其他限量款的袖子不變');
    ok('盃賽獎品 2027：整張圖、還沒到、抓不到三種都對'); }
})().catch((e) => { console.error(e); process.exit(1); });
