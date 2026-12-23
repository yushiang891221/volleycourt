// 日文、英文對照表：tools/i18n/*.txt（中文 | 英文 | 日文）→ js/i18n/en.js、js/i18n/ja.js
// 用法：node tools/build-i18n.cjs（改完 txt 要跑；tests/verify-i18n.cjs 會檢查有沒有忘記跑）
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), dir = path.join(root, 'tools/i18n');
function read() {
  const rows = [], seen = new Map(), bad = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (!l.trim() || l.startsWith('#')) return;
    let c = l.split(' | '); if (c.length === 4 && c[0].startsWith('Play One')) c = [c[0], `${c[1]} | ${c[2]}`, c[3]];   // 網頁標題的英文自己有一條直線
    const at = `${f}:${i + 1}`;
    if (c.length !== 3) return bad.push(`${at} 不是三欄：${l}`);
    const [zh, en, ja] = c.map(s => s.trim()), n = (zh.match(/\{n?\}/g) || []).length;
    if (seen.has(zh)) bad.push(`${at} 跟 ${seen.get(zh)} 重複：${zh}`); seen.set(zh, at);
    for (const [k, v] of [['英文', en], ['日文', ja]]) for (const m of v.matchAll(/\{([^}]*)\}/g)) if (!/^\d\*?$/.test(m[1]) || +m[1][0] >= n) bad.push(`${at} ${k}的 ${m[0]} 對不到中文的空格`);
    if (/[\u3400-\u9fff]/.test(en)) bad.push(`${at} 英文裡還有中文：${en}`);
    if (!zh || !en || !ja) bad.push(`${at} 有空的欄位`);
    rows.push([zh, en, ja]);
  });
  return { rows, bad };
}
const file = (rows, i) => `/* 由 tools/build-i18n.cjs 產生，不要直接改；改 tools/i18n/*.txt */\nVBI18n.add(${JSON.stringify(Object.fromEntries(rows.map(r => [r[0], r[i]])), null, 0).replace(/","/g, '",\n"')});\n`;
module.exports = { read, file, root };
if (require.main === module) {
  const { rows, bad } = read(); if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  fs.mkdirSync(path.join(root, 'js/i18n'), { recursive: true });
  fs.writeFileSync(path.join(root, 'js/i18n/en.js'), file(rows, 1)); fs.writeFileSync(path.join(root, 'js/i18n/ja.js'), file(rows, 2));
  console.log(`${rows.length} 句`);
}
