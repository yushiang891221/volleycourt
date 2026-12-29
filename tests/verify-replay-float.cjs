// 12-14 使用者：精華影片一結束都會看到隊友在空中飄起來然後才落地
//   ＝還在看精華的人，把重播鏡頭的高度當成自己跳多高送給別人。重播中一律送 0，收掉重播時鏡頭放回原位；平常跳躍照舊
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), src = read('src/gym/game/09-replay.js');
const line = src.match(/^function walkUpY\(\).*$/m)[0], keep = src.match(/^const rpCamKeep = .*$/m)[0];
const up = (on, y) => new Function('RP', 'camera', 'EYE', `${line}; return walkUpY();`)({ on }, { position: { y } }, 1.6);
assert.equal(up(true, 3.28), 0, '重播中鏡頭在 3.28 m 也要送 0'); assert.ok(Math.abs(up(false, 2.4) - 0.8) < 1e-9, '平常跳 0.8 m 照送'); assert.equal(up(false, 1.2), 0, '蹲低不送負的');
assert.equal((src.match(/rpCamKeep\(\); RP\.on = true/g) || []).length, 2, '兩種重播開始前都要記住鏡頭');
const close = src.slice(src.indexOf('function closeReplay()'), src.indexOf('\n}', src.indexOf('function closeReplay()')));
assert.match(close, /RP\.cam0\.p/, '收掉重播要把鏡頭放回去'); assert.match(keep, /position\.clone\(\)/);
for (const f of ['src/gym/game/07-net.js', 'src/gym/game/09-replay.js']) assert.equal((read(f).replace(line, '').match(/camera\.position\.y - EYE/g) || []).length, 0, f + '：自己的高度一律用 walkUpY()');
// 12-30 手機降溫：得分精華時拉桿和時間是藏著的，每張都改會讓整頁樣式重算一次（精華那段處理器約 2.5%）→ 只有手動重播才更新
assert.match(src, /if \(!RP\.hl\) \$\('rp-time'\)\.value = RP\.t/, '精華時不要更新藏著的拉桿');
console.log('PASS 看精華的人不會被別人看到飄在空中');
