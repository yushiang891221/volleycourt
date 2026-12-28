// 12-25 流量：打包時拿掉程式裡的註解（tools/build-cloudflare-pages.cjs 用）。
//   原始碼的中文註解很多，玩家每次改版都要跟著下載：比賽頁 980 → 678 KB、其他程式 963 → 726 KB（壓縮後）。
//   只拿掉註解和跟著它的空白，換行留著：程式一個字都沒變、行號也一樣（錯誤紀錄還是對得到原始碼的行）。
//   每個檔都會重讀一次，跟原本逐字比對，有一點不同就停下來不打包。
//   12-29 再拿掉字和字中間多的空白（換行照樣全部留著），樣式也拿掉註解和多的空白：每次改版再少約 100 KB。變數名字不縮，錯誤紀錄才看得懂。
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
// 字和字中間的空白：有換行就只留換行，沒換行能拿掉就拿掉。拿掉會黏成別的字的要留一格（let a、a + +b、a < !--b、return /x/）
const WORD = /[\w$\u0080-\uffff\\#]/, SIGN = /[+\-/<>.!]/;
function squeeze(src, type) {
  let out = '', at = 0;
  const gap = (end) => {
    const g = src.slice(at, end); if (!g || /\S/.test(g)) return g;   // 中間還有字＝留下來的授權聲明，不動
    const nl = g.replace(/[^\n]/g, ''), p = src[at - 1] || '', n = src[end] || ''; if (nl || !p || !n) return nl;
    return (WORD.test(p) && WORD.test(n)) || (SIGN.test(p) && SIGN.test(n)) || (/\d/.test(p) && n === '.') || (p === '/' && WORD.test(n)) ? ' ' : '';
  };
  acorn.parse(src, { ...OPT, sourceType: type, onToken: (t) => { out += gap(t.start) + src.slice(t.start, t.end); at = t.end; } });
  return out + gap(src.length);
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
  out = squeeze(out + src.slice(at), type);
  const b = read(out, type);
  if (a.toks.length !== b.toks.length || a.toks.some((t, i) => t !== b.toks[i])) throw new Error(`${name} 拿掉註解後程式變了，不能打包`);
  return out;
}
// 樣式：一次讀一個字。種類：note 註解、gap 空白、text 引號或 url(…) 整段不動、mark 標點、word 其他
const CSS = /(\/\*[\s\S]*?\*\/)|([ \t\r\n\f]+)|("(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'|url\(\s*(?!["'\s])(?:[^)\\]|\\[\s\S])*\))|([{};,:()[\]>+~!])|((?:\\[\s\S]|[^ \t\r\n\f\\"'{};,:()[\]>+~!/]|\/(?!\*))+)/giy;
function readCss(src, name) {
  const out = []; CSS.lastIndex = 0;
  while (CSS.lastIndex < src.length) {
    const at = CSS.lastIndex, m = CSS.exec(src);
    if (!m) throw new Error(`${name} 第 ${src.slice(0, at).split('\n').length} 行的樣式讀不懂，不能打包（引號或註解沒關好？）`);
    out.push([m[1] !== undefined ? 'note' : m[2] !== undefined ? 'gap' : m[3] !== undefined ? 'text' : m[4] !== undefined ? 'mark' : 'word', m[0]]);
  }
  return out;
}
// 只在 { } ; 旁邊和逗號後面把空白整個拿掉，其他地方留一格（「a :hover」和「a:hover」不一樣、calc 的加減號兩邊要有空格）。換行留著：比賽頁的樣式在程式前面，行號才對得上
function stripCss(src, name = '') {
  const list = readCss(src, name); let out = '', gap = '', note = false, last = ['', ''];
  const put = (next) => {
    const nl = gap.replace(/[^\n]/g, ''), p = last[0] === 'mark' ? last[1] : '', n = next[0] === 'mark' ? next[1] : '';
    if (nl) out += nl;
    else if (gap) out += !out || !next[1] || /[{};,]/.test(p) || /[{}]/.test(n) || (n === ';' && p !== ':') ? '' : ' ';
    else if (note && last[0] !== 'mark' && next[0] !== 'mark') out += '/**/';   // 兩個字中間只隔著註解：不能黏在一起
    gap = ''; note = false;
  };
  for (const t of list) {
    if (t[0] === 'gap') gap += t[1];
    else if (t[0] === 'note' && !/^\/\*!|@license|@preserve/.test(t[1])) { note = true; gap += t[1].replace(/[^\n]/g, ''); }
    else { put(t); out += t[1]; last = t; }
  }
  put(['', '']);
  const word = (l) => l.filter((t) => t[0] !== 'gap' && t[0] !== 'note').map((t) => t.join(' ')).join('\n');
  if (word(list) !== word(readCss(out, name)) || src.split('\n').length !== out.split('\n').length) throw new Error(`${name} 縮小後樣式變了，不能打包`);
  return out;
}
// 網頁：只處理會執行的內嵌程式和 <style>，其他一個字都不動（程式裡用字串寫的 <style> 不算，跟著程式走）
function stripHtml(html, name = '') {
  return html.replace(/(<(script|style)\b([^>]*)>)([\s\S]*?)(<\/\2>)/gi, (all, open, tag, attr, body, close) => {
    if (/style/i.test(tag)) return open + stripCss(body, name) + close;
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attr) || [])[1] || '';
    return /\bsrc\s*=/i.test(attr) || (type && !/^(module|text\/javascript)$/i.test(type)) || !body.trim() ? all : open + strip(body, name) + close;
  });
}
module.exports = { strip, stripHtml, stripCss, read };
