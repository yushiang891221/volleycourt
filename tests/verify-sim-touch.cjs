// 2026-12-11 使用者：隊友同時碰球算兩下，但不分先後（engine/rules.js judgeTouch；網頁和台北伺服器共用）
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
const { judgeTouch: jt } = await import(pathToFileURL(path.join(__dirname, '../engine/rules.js')).href);
{   // 2026-12-11 使用者：隊友同時碰球算兩下，但不分先後——兩個人下一球都可以接；同一對人再碰一下只算一下
  const rally = () => ({ six: false, phase: 'rally', touch: { team: 1, n: 1, last: 'b0' } });
  let M = rally(); let r = jt(M, { team: 0, id: 'a0', kind: 'bump', with: 'a1' });
  assert(r.ok && r.sim); assert.equal(M.touch.n, 2); assert.equal(M.touch.last, null);
  assert(jt(M, { team: 0, id: 'a0', kind: 'set' }).ok, '先按的人可以接下一球'); assert.equal(M.touch.n, 3);
  M = rally(); jt(M, { team: 0, id: 'a0', kind: 'bump', with: 'a1' });
  assert(jt(M, { team: 0, id: 'a1', kind: 'set' }).ok, '旁邊那位也可以接下一球（以前會被吹連擊）');
  M = rally(); jt(M, { team: 0, id: 'a1', kind: 'bump', with: 'a0' }); r = jt(M, { team: 0, id: 'a0', kind: 'set', with: 'a1' });
  assert(r.ok && !r.sim, '同一對人再碰一下（另一個還在旁邊）只算一下'); assert.equal(M.touch.n, 3); assert.equal(M.touch.last, 'a0');
  assert.equal(jt(M, { team: 0, id: 'a0', kind: 'spike' }).fault, 'double', '之後同一個人連碰還是連擊');
  M = rally(); jt(M, { team: 0, id: 'a0', kind: 'bump' }); r = jt(M, { team: 0, id: 'a1', kind: 'set', with: 'a2' });
  assert(r.sim); assert.equal(M.touch.n, 3);
  assert.equal(jt(M, { team: 0, id: 'a2', kind: 'spike' }).fault, 'four', '同時碰球算兩下：第 4 下犯規');
  console.log('PASS 同時碰球算兩下、不分先後（兩人都能接下一球）、同一對再碰只算一下');
}
})().catch(e => { console.error(e); process.exit(1); });
