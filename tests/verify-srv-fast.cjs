// 12-29 台北省計算（tools/headless-fast.cjs）：換過的函式算出來要跟原版一模一樣——同一組亂數、假時鐘，比每一格的電腦、球和所有送出去的訊息
//   有函式沒套用（原本的改過了）只提醒：台北會用新的原版，結果對、只是比較慢
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), M = path.join(root, 'server/match'), core = path.join(M, '_plain-core.mjs'), host = path.join(M, '_plain-host.mjs');
const node = (...a) => execFileSync(process.execPath, a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
try {
  node('tools/build-headless.cjs', '--check'); node('tools/build-headless.cjs', '--plain', core);
  const plain = fs.readFileSync(core, 'utf8'); assert(!plain.includes('netTickFull') && fs.readFileSync(path.join(M, 'game-core.mjs'), 'utf8').includes('FAST_ROOM'), '一邊是原版、一邊有套省計算');
  fs.writeFileSync(host, fs.readFileSync(path.join(M, 'host.mjs'), 'utf8').replace("'./game-core.mjs'", "'./_plain-core.mjs'"));
  for (const a of [['6', '1', 'gym', 150], ['2', '1', 'beach', 150], ['4', '3', 'paddy', 120], ['6', '8', 'arena', 60], ['2', '0', 'snow', 150], ['6', '0', 'gym', 120], ['6', '4', 'gym', 90, '1'], ['2', '2', 'beach', 90, '1']]) {
    const args = ['tools/srv-cost.mjs', '--six', a[0], '--real', a[1], '--map', a[2], '--sec', String(a[3]), '--seed', String(a[3] + +a[1]), '--chase', a[4] || '0'], x = JSON.parse(node(...args, '--host', '_plain-host.mjs')), y = JSON.parse(node(...args));
    assert.equal(x.warns + y.warns, 0, '不能出錯'); assert.deepEqual([y.hash, y.sc, y.msg], [x.hash, x.sc, x.msg], a.join('／') + ' 結果要一模一樣');
    console.log(`PASS ${a[0]} 對 ${a[0]}、${a[1]} 個真人、${a[2]}：${a[3]} 秒逐格一樣（每格 ${x.avg} → ${y.avg} 毫秒）`);
  }
  for (const [n, sec, seed] of [[6, 150, 5], [2, 150, 6], [4, 100, 7]]) {   // 自己坐在位子上、輪到自己發球：手上那顆球的位置也要一樣
    const run = f => JSON.parse(node('tools/srv-me.mjs', f, String(n), String(sec), String(seed))), x = run(core), y = run('server/match/game-core.mjs');
    assert.deepEqual(y, x, `自己上場 ${n} 對 ${n} 要一模一樣`); assert(x.serves > 0, '要真的輪到自己發球'); console.log(`PASS 自己上場 ${n} 對 ${n}：輪到自己發球 ${x.serves} 次、拿著球 ${x.held} 格，逐格一樣`);
  }
} finally { for (const f of [core, host]) fs.rmSync(f, { force: true }); }
