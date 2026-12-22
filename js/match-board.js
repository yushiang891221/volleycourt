// 12-22 詳細對戰紀錄：把一場的計分板（auth.js matchBoard 讀來的原始資料，台北 server/shared/match-record.mjs boardFor 存的）解成好畫的格式。
// 畫面（列表、計分板、小球場戰術版）歸介面線；這裡只管資料。壓縮格式寫在 match-record.mjs packPoints 上面的說明，兩邊要一起改。
//
// decodeBoard(raw) 回傳：
//   { n: 一隊幾人, six, bo: 幾局制, pts: 一局幾分, sec: 比賽秒數, map, fun, cup, ff: 棄權的隊（沒有＝undefined）,
//     sc: 最後比分（一局制）或最後一局比分, sets: [贏幾局, 贏幾局] 或 null, sl: [[25,21], [18,25], ...] 每局比分,
//     players: [{ i: 序號, n: 名字, t: 隊 0/1, ai: 電腦, sub: 真人中途離開由電腦代打, k: 扣球, b: 攔網, a: 發球得分, as: 助攻, p: 完美接球, e: 失誤, rt: 評分, mvp, role }],
//     points: [{ set: 第幾局, sc: [隊0, 隊1]（這一分打完的比分）, w: 得分隊, kind: 'spike' 等動作（沒有＝''）,
//                by: 得分的人序號（-1＝沒有，例如對方失誤）, who: 犯規的人序號（-1＝沒有）, atk: 攔網得分時被攔的攻擊手序號（-1＝沒有）, why: 原始說明,
//                text: 一行字（例：小明 扣球得分）, hit: [x, z] 最後一擊位置或 null, land: [x, z] 落點或 null,
//                pos: [[x, z] 或 null]（照 players 順序，當下每個人站在哪） }] }
// 座標：公尺，x 沿球場長邊（網在 0，正負各 9 是底線），z 沿短邊（正負 4.5 是邊線）。隊伍每局可能換邊，看 pos 裡那一隊的人在 x 的哪一邊。

export const KIND = ['', 'spike', 'tip', 'block', 'stuff', 'serve', 'set', 'bump', 'through', 'overhead', 'hit', 'other'];
export const KIND_TEXT = { spike: '扣球', tip: '吊球', block: '攔網', stuff: '攔網', serve: '發球', set: '舉球', bump: '接球', through: '過網球', overhead: '上手球', hit: '擊球', other: '擊球' };

function bytesOf(b64) {
  if (typeof b64 !== 'string' || !b64) return new Uint8Array(0);
  try {
    if (typeof atob === 'function') { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    return new Uint8Array(Buffer.from(b64, 'base64'));   // node（自動檢查用）
  } catch { return new Uint8Array(0); }
}
const deq = (v) => (v === 255 ? null : Math.round((v - 128) * 0.2 * 10) / 10);

export function decodePoints(pl, wt, count, players = []) {
  const u = bytesOf(pl), out = [], words = Array.isArray(wt) ? wt : [];
  let i = 0, set = -1, sc = [0, 0];
  while (i + 4 <= u.length) {
    const b0 = u[i], b1 = u[i + 1], b2 = u[i + 2], s = u[i + 3]; i += 4;
    const w = b0 & 1, kind = KIND[(b0 >> 1) & 15] || 'other', hasHit = b0 & 32, hasLand = b0 & 64;
    const need = (hasHit ? 2 : 0) + (hasLand ? 2 : 0) + 2 * count; if (i + need > u.length) break;
    const two = () => { const x = deq(u[i]), z = deq(u[i + 1]); i += 2; return x === null || z === null ? null : [x, z]; };
    const hit = hasHit ? two() : null, land = hasLand ? two() : null, pos = [];
    for (let k = 0; k < count; k++) pos.push(two());
    if (s !== set) { set = s; sc = [0, 0]; }   // 新的一局從 0:0 算
    sc = sc.slice(); sc[w]++;
    const by = (b1 & 15) - 1, who = (b1 >> 4) - 1, why = b2 === 255 ? '' : String(words[b2] || '');
    const name = (k) => (players[k] ? players[k].n : '');
    const isBlock = kind === 'block' || kind === 'stuff', atk = isBlock ? who : -1;
    const text = by >= 0 && name(by) ? `${name(by)} ${KIND_TEXT[kind] || '擊球'}得分${atk >= 0 && name(atk) ? `（攔下${name(atk)}）` : ''}` : why || '對方失誤';
    out.push({ set, sc, w, kind: (b0 >> 1) & 15 ? kind : '', by, who: isBlock ? -1 : who, atk, why, text, hit, land, pos });
  }
  return out;
}

export function decodeBoard(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pp)) return null;
  const players = raw.pp.map((p, i) => {
    const s = Array.isArray(p.s) ? p.s : [];
    return { i, n: String(p.n || '球友'), t: p.t === 1 ? 1 : 0, ai: !!p.ai, sub: !!p.sub, k: s[0] | 0, b: s[1] | 0, a: s[2] | 0, as: s[3] | 0, p: s[4] | 0, e: s[5] | 0, rt: Number.isFinite(p.rt) ? p.rt : null, mvp: !!p.mvp, role: p.role || '' };
  });
  return {
    n: raw.n | 0, six: !!raw.six, bo: raw.bo | 0 || 1, pts: raw.pts | 0, sec: raw.sec | 0, map: raw.map || '', fun: raw.fun || '', cup: !!raw.cup, ff: raw.ff,
    sc: Array.isArray(raw.sc) ? raw.sc : null, sets: Array.isArray(raw.sets) ? raw.sets : null, sl: Array.isArray(raw.sl) ? raw.sl : [],
    players,
    points: raw.pl ? decodePoints(raw.pl, raw.wt, players.length, players) : [],
  };
}
