// 12-10 錯誤紀錄的指紋（functions/api/log.js 用）：同一種錯誤合併成一筆
export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// 出錯的函式名稱（第一個不是回報程式自己的那一行）：同一個錯誤換版本後行號會變，所以只看函式名稱／檔名
export function topFrame(stack) {
  for (const line of String(stack || '').split('\n').slice(0, 12)) {
    if (/err-report|err-log/.test(line)) continue;
    const m = line.match(/^\s*at (?:async )?([^\s(]+) \(/) || line.match(/^\s*([^@\s]+)@/);
    if (m && !/^<?anonymous>?$/.test(m[1])) return m[1];
    const f = line.match(/\/([\w.-]+?)(?:\?[^:]*)?:\d+:\d+\)?\s*$/);
    if (f) return f[1];
  }
  return '';
}
// 指紋：種類＋訊息（數字、長代號換成 #）＋出錯的函式；斷線、檔案載不到的數字有意義，不換
export async function fingerprint(src, kind, msg, stack) {
  let m = String(msg || '').replace(/\?v=[^\s'")]*/g, '');
  if (!['net', 'res', 'load'].includes(kind)) m = m.replace(/\b[0-9a-f]{8,}\b/gi, '#').replace(/\d+(\.\d+)?/g, '#');
  return (await sha256([src, kind, m.slice(0, 300), topFrame(stack)].join('|'))).slice(0, 16);
}
