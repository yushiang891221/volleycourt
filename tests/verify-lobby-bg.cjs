// 大廳背景影片：每一段每一種檔案都在、開頭就能播（moov 在前）、換過檔有加版本號、不再用糊的 540、播不了會往下退
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), dir = path.join(root, 'assets/video/lobby'), js = fs.readFileSync(path.join(root, 'js/lobby-bg.js'), 'utf8');
const clips = [...js.match(/: (\[\['pick1'.*?\]\]);/)[1].matchAll(/\['(\w+)', '\w+'\]/g)].map((m) => m[1]);
assert.deepEqual(clips, ['pick1', 'pick2', 'pick3']);
assert.deepEqual([...new Set(fs.readdirSync(dir).map((f) => f.replace(/(-(1080a?|720)\.mp4|\.webp)$/, '')))].sort(), clips, '沒在用的影片不要留在網站裡');
for (const c of clips) {
  assert(fs.statSync(path.join(dir, c + '.webp')).size < 400e3, `${c}.webp 太大`);
  for (const k of ['-1080', '-1080a', '-720']) {
    const b = fs.readFileSync(path.join(dir, c + k + '.mp4')); assert(b.length < 12e6, `${c}${k} 太大`);
    assert(b.indexOf('moov') > 0 && b.indexOf('moov') < b.indexOf('mdat'), `${c}${k} 要整個下載完才能播`);
    assert.equal(b.indexOf('hvc1') > 0, k === '-1080', `${c}${k} 的格式不對`);
  }
}
assert(!fs.readdirSync(dir).some((f) => /-540/.test(f)) && !/-540/.test(js), '不要再用 540');
assert(/const KINDS = \[hevc && '-1080', !phone && '-1080a', '-720'\]/.test(js) && /addEventListener\('error', \(\) => fail\(l, v\)\)/.test(js), '挑檔和往下退的順序不對');
console.log('PASS 大廳背景影片');
