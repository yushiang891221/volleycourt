// gym.html 是由 src/gym/ 組裝出來的（node tools/build-gym.cjs）：確認兩邊一致，免得改了原始檔卻忘了重新組裝。
const { execFileSync } = require('node:child_process'), path = require('node:path');
execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'build-gym.cjs'), '--check'], { stdio: 'inherit' });
// 12-12：模組對照表（importmap）前面不可以有任何 module：Safari 18.3 以前會整張不認 → 「three 找不到」、進不了球館（12-11 發生過，iPad 全進不來）
const fs = require('node:fs'), root = path.join(__dirname, '..');
for (const f of ['gym.html', 'index.html']) {
  const s = fs.readFileSync(path.join(root, f), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), map = s.search(/<script[^>]*type="importmap"/), mod = s.search(/<script[^>]*type="module"|<link[^>]*rel="modulepreload"/);
  if (map < 0 || (mod >= 0 && mod < map)) { console.error(`${f}：importmap 前面有 module，舊版 iPhone／iPad 會進不了遊戲`); process.exit(1); }
}
console.log('importmap 順序正確');
