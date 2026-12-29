// 12-29 使用者「今天晚上延遲超重」：訊息壓縮改成當場做完。
//   ws 套件每壓、每解一則都丟給另一條執行緒再等它送回來（一則來回兩三趟）；比賽訊息只有 1 KB 左右，壓縮本身約 12 微秒，來回切換反而貴好幾倍，
//   而且全台同時最多排 10 則，忙的時候訊息會在這裡排隊。台北只有一顆核心，丟給別條執行緒也不會比較快。
//   壓出來的內容、等級、每條連線共用字典都跟以前一樣，玩家的瀏覽器看不出差別。
// 用到 Node 沒寫在文件裡的 _handle.writeSync（zlib.deflateRawSync 自己就是用它）：開機先自己壓一次、解一次，不對就不裝，照舊用套件原本的做法。
//   要關掉：環境變數 WS_SYNC_ZLIB=0
import zlib from 'node:zlib'; import path from 'node:path'; import { createRequire } from 'node:module';
const OUT = Buffer.allocUnsafe(65536), TRAILER = Buffer.from([0x00, 0x00, 0xff, 0xff]), NONE = Buffer.alloc(0);
// 把 chunk 整段餵進去。回傳 { buf, ended, over }；資料壞掉回 null
function run(z, chunk, max = 0) {
  const st = z._writeState, parts = []; let off = 0, left = chunk.length, total = 0;
  for (;;) {
    z._handle.writeSync(zlib.constants.Z_SYNC_FLUSH, chunk, off, left, OUT, 0, OUT.length);
    if (z.destroyed || !z._handle) return null;
    const have = OUT.length - st[0]; off += left - st[1]; left = st[1];
    if (have) { total += have; if (max > 0 && total > max) return { over: true }; parts.push(Buffer.from(OUT.subarray(0, have))); }
    if (st[0] !== 0) break;   // 輸出還有空位＝這次做完了
  }
  return { buf: parts.length === 1 ? parts[0] : parts.length ? Buffer.concat(parts, total) : NONE, ended: left > 0 };
}
const quiet = z => { z.on('error', () => {}); return z; };
function selfTest() {
  const a = quiet(zlib.createDeflateRaw({ level: 6, memLevel: 7, windowBits: 13 })), b = quiet(zlib.createInflateRaw({ windowBits: 13 })), sizes = [];
  try {
    if (typeof a._handle?.writeSync !== 'function' || !(a._writeState?.length >= 2)) return false;
    for (const s of ['x'.repeat(900) + '測試', JSON.stringify(Array.from({ length: 9000 }, (_, i) => i * 7919 % 10007)), 'x'.repeat(900) + '測試']) {
      const src = Buffer.from(s), c = run(a, src); if (!c || c.ended || c.buf.length < 4 || !c.buf.subarray(-4).equals(TRAILER)) return false;
      sizes.push(c.buf.length); const d = run(b, c.buf); if (!d || d.ended || !d.buf.equals(src)) return false;
    }
    return run(b, Buffer.from([0xff, 0xff, 0xff, 0xff])) === null;   // 壞資料要看得出來
  } catch (_) { return false; } finally { a.close(); b.close(); }
}
export function installSyncZlib(log = (...a) => console.log(...a)) {
  if (process.env.WS_SYNC_ZLIB === '0') return false;
  let P, kStatusCode;
  try {
    const req = createRequire(import.meta.url), dir = path.dirname(req.resolve('ws')); P = req(path.join(dir, 'lib/permessage-deflate.js')).prototype; ({ kStatusCode } = req(path.join(dir, 'lib/constants.js')));
    if (typeof P.compress !== 'function' || typeof P.decompress !== 'function' || typeof kStatusCode !== 'symbol' || !selfTest()) throw new Error('自我檢查沒過');
  } catch (e) { console.warn('[連線] 訊息壓縮照舊用套件原本的做法', e && e.message); return false; }
  const bits = (p, k) => typeof p.params[k] === 'number' ? p.params[k] : zlib.constants.Z_DEFAULT_WINDOWBITS;
  P.compress = function (data, fin, cb) {
    const end = this._isServer ? 'server' : 'client';
    const z = this._deflate ||= quiet(zlib.createDeflateRaw({ ...this._options.zlibDeflateOptions, windowBits: bits(this, `${end}_max_window_bits`) }));
    const r = run(z, typeof data === 'string' ? Buffer.from(data) : Buffer.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : Buffer.from(data));
    if (!r) { this._deflate = null; process.nextTick(cb, new Error('deflate failed'), NONE); return; }
    if (fin && this.params[`${end}_no_context_takeover`]) z.reset();
    cb(null, !fin ? r.buf : r.buf.length < 4 ? Buffer.from([0]) : r.buf.subarray(0, r.buf.length - 4));   // 空訊息壓出來是一個 0（RFC 7692）；台北 512 位元組以下本來就不壓
  };
  P.decompress = function (data, fin, cb) {
    const end = this._isServer ? 'client' : 'server', bad = (msg, status, code) => { try { this._inflate?.close(); } catch (_) { /* 已經關了 */ } this._inflate = null; const e = new RangeError(msg); e.code = code; e[kStatusCode] = status; process.nextTick(cb, e); };
    const z = this._inflate ||= quiet(zlib.createInflateRaw({ ...this._options.zlibInflateOptions, windowBits: bits(this, `${end}_max_window_bits`) }));
    const r = run(z, fin ? Buffer.concat([data, TRAILER]) : data, this._maxPayload);
    if (!r) return bad('invalid compressed data', 1007, 'Z_DATA_ERROR');
    if (r.over) return bad('Max payload size exceeded', 1009, 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH');
    if (r.ended) { z.close(); this._inflate = null; } else if (fin && this.params[`${end}_no_context_takeover`]) z.reset();
    process.nextTick(cb, null, r.buf);   // 收的那邊不能同步回呼（ws 的讀取迴圈會重複結束）
  };
  log('[連線] 訊息壓縮當場做'); return true;
}
