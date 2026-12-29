// 12-30 使用者「聊天的時候enter按太快 會重複發好幾次同樣訊息」：好友聊天、球隊聊天按好幾次只送一次；沒送成字要放回去；送出中打的新字不能被蓋掉
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, `找不到 ${a}`); return s.slice(i, j); };
const FR = cut(read('js/friends.js'), 'const send = async () => {', "$q('[data-add]').onkeydown"), TP = (() => { const s = read('js/team-panel.js'), i = s.indexOf('say: () => run('), j = s.indexOf('}),', i); assert(i > 0 && j > i); return s.slice(i + 5, j + 2); })();
function make(kind) {
  const sent = [], inp = { value: '', isConnected: true, focus() {} }, notes = []; let end; const wait = () => new Promise((ok, no) => { end = { ok, no }; });
  const $q = () => inp, call = (op, a) => { sent.push(kind === 'dm' ? a.p_body : a); return wait(); }, msg = (t) => notes.push(t), nop = async () => {};
  const send = kind === 'dm' ? new Function('$q', 'call', 'msg', 'drawChat', 'pushOn', 'sel', `let idle = 0; ${FR}; return send;`)($q, call, msg, nop, () => false, { id: 'a' })
    : new Function('$q', 'call', 'pullChat', 'run', `return ${TP};`)($q, call, nop, async (f) => { try { await f(); } catch (x) { msg(x.message); } });
  return { sent, inp, notes, send, end: () => end };
}
(async () => {
  for (const kind of ['dm', 'team']) {
    let k = make(kind); k.inp.value = '你好'; const p = k.send(); k.send(); k.send(); k.send();
    assert.deepEqual(k.sent, ['你好'], `${kind}：連按只能送一次`); assert.equal(k.inp.value, '');
    k.inp.value = '第二句'; k.end().ok(); await p; assert.equal(k.inp.value, '第二句', `${kind}：送出中打的字不能被清掉`);
    k = make(kind); k.inp.value = '沒網路'; const q = k.send(); k.end().no(new Error('連不上')); await q;
    assert.equal(k.inp.value, '沒網路', `${kind}：沒送成字要放回去`); assert(k.notes.includes('連不上'), `${kind}：要說原因`);
    k = make(kind); k.inp.value = '第一句'; const r = k.send(); k.inp.value = '新的'; k.end().no(new Error('連不上')); await r; assert.equal(k.inp.value, '新的', `${kind}：不能蓋掉正在打的字`);
  }
  console.log('PASS 聊天連按 Enter 只送一次、沒送成字放回去');
})().catch((e) => { console.error(e); process.exitCode = 1; });
