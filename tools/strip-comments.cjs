// 12-25 流量：打包時拿掉程式裡的註解（tools/build-cloudflare-pages.cjs 用）。
//   原始碼的中文註解很多，玩家每次改版都要跟著下載：比賽頁 980 → 678 KB、其他程式 963 → 726 KB（壓縮後）。
//   只拿掉註解和跟著它的空白，換行留著：程式一個字都沒變、行號也一樣（錯誤紀錄還是對得到原始碼的行）。
//   每個檔都會重讀一次，跟原本逐字比對，有一點不同就停下來不打包。
//   acorn（讀 JavaScript 的工具，MIT）放在 tools/vendor/acorn：打包用的是乾淨匯出，沒有 node_modules。
const acorn = require('./vendor/acorn/acorn.js');
const OPT = { ecmaVersion: 'latest', allowHashBang: true, allowReturnOutsideFunction: true };

function read(src, type) {   // 讀一次：回每個字的「種類 內容 第幾行」和註解的位置
  const toks = [], notes = [];
  acorn.parse(src, { ...OPT, sourceType: type, locations: true,
    onToken: (t) => toks.push(`${t.type.label} ${t.value instanceof Object ? src.slice(t.start, t.end) : String(t.value)} ${t.loc.start.line}`),
    onComment: (block, text, start, end) => notes.push([start, end, text]) });
  return { toks, notes };
}
function strip(src, name = '') {
  let type = 'module', a;
  try { a = read(src, type); } catch (e) { type = 'script'; try { a = read(src, type); } catch { throw new Error(`${name} 讀不懂，不能打包：${e.message}`); } }
  let out = '', at = 0;
  for (const [start, end, text] of a.notes) {
    if (/@license|@preserve|^!/.test(text)) continue;   // 授權聲明要留著
    let s = start; const nl = src.slice(start, end).replace(/[^\n]/g, ''), eol = end >= src.length || src[end] === '\n' || src[end] === '\r';
    if (eol) while (s > at && (src[s - 1] === ' ' || src[s - 1] === '\t')) s--;   // 行尾的註解：前面的空白一起拿掉
    out += src.slice(at, s) + (nl || (eol ? '' : ' ')); at = end;
  }
  out += src.slice(at);
  const b = read(out, type);
  if (a.toks.length !== b.toks.length || a.toks.some((t, i) => t !== b.toks[i])) throw new Error(`${name} 拿掉註解後程式變了，不能打包`);
  return out;
}
// 網頁：只處理會執行的內嵌程式，其他一個字都不動
function stripHtml(html, name = '') {
  return html.replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi, (all, open, attr, body, close) => {
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attr) || [])[1] || '';
    return /\bsrc\s*=/i.test(attr) || (type && !/^(module|text\/javascript)$/i.test(type)) || !body.trim() ? all : open + strip(body, name) + close;
  });
}
module.exports = { strip, stripHtml, read };
