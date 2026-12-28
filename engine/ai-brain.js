// AI 的「能力卡」和「戰術腦」（2026-12-06 使用者：AI 要照各自帳號的強度能力，越練越聰明）。網頁和台北伺服器共用。
//
// 能力卡（card）：每個 AI 帳號一張，決定「長處、短處」——例如發球強但接球普通。
//   各項是 -0.4～+0.4 的加減，加總固定是 0：整體強度一樣由積分決定（AI_CURVE），卡片只改變強在哪裡。
//   卡片由帳號代號算出來（同一個帳號永遠同一張），不用改資料庫。
// 戰術腦（brain）：怎麼判斷、怎麼選擇（攔網要不要退、手封哪邊、防守站多深、扣球打哪裡、發球冒多少險）。
//   用 server/match/train-ai.mjs 讓 AI 背景自我對打演化出來，結果寫在下面的 TRAINED（每種卡片風格各練一顆腦）。

export const STATS = ['speed', 'react', 'pass', 'set', 'spike', 'block', 'serve', 'read'];
export const STAT_NAME = { speed: '移動', react: '反應', pass: '接球', set: '舉球', spike: '攻擊', block: '攔網', serve: '發球', read: '判斷' };

// 8 種風格（加總都是 0）
export const STYLES = [
  { name: '全能型', s: {} },
  { name: '重砲手', s: { spike: 0.3, serve: 0.15, pass: -0.25, set: -0.2 } },
  { name: '銅牆', s: { block: 0.35, read: 0.1, speed: -0.15, serve: -0.3 } },
  { name: '防守大師', s: { pass: 0.3, speed: 0.15, react: 0.05, spike: -0.15, block: -0.15, serve: -0.2 } },
  { name: '舉球手', s: { set: 0.35, read: 0.15, spike: -0.3, block: -0.2 } },
  { name: '發球機', s: { serve: 0.4, spike: 0.05, pass: -0.2, block: -0.25 } },
  { name: '快腿', s: { speed: 0.25, react: 0.1, block: -0.2, spike: -0.15, pass: -0.1, set: 0.1 } },
  { name: '老江湖', s: { read: 0.3, react: 0.1, speed: -0.2, serve: -0.2 } },
];

function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// 帳號 → 能力卡：風格＋一點個人差異（±0.06），再扣回平均讓加總還是 0
export function cardFor(id) {
  const h = hash(id), style = h % STYLES.length, s = {};
  let r = h; const next = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) >>> 0) / 4294967296);
  for (const k of STATS) s[k] = (STYLES[style].s[k] || 0) + (next() - 0.5) * 0.12;
  const mean = STATS.reduce((n, k) => n + s[k], 0) / STATS.length;
  for (const k of STATS) s[k] = Math.round(Math.max(-0.45, Math.min(0.45, s[k] - mean)) * 1000) / 1000;
  return { style, s };
}

// 把能力卡套到這個強度的數值上（L＝VM_LEVELS 內插後的那一組）
export function applyCard(L, card) {
  const s = (card && card.s) || {}, g = (k) => s[k] || 0, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = L.serve || {}, sk = 1 + 0.6 * g('serve'), jump = (S.jump || 0) * sk, jfloat = (S.jfloat || 0) * sk, tot = jump + jfloat + (S.float || 0);
  return {
    ...L,
    speed: L.speed * (1 + 0.12 * g('speed')),
    react: L.react * (1 - 0.35 * g('react')),
    passErr: L.passErr * (1 - 0.5 * g('pass')),
    miss: L.miss * (1 - 0.6 * g('pass')),
    setErr: L.setErr * (1 - 0.5 * g('set')),
    spike: [L.spike[0] * (1 + 0.08 * g('spike')), L.spike[1] * (1 + 0.08 * g('spike'))],
    out: L.out * (1 - 0.4 * g('spike') - 0.2 * g('serve')),
    net: L.net * (1 - 0.4 * g('spike') - 0.2 * g('serve')),
    sweet: cl((L.sweet || 0) + 0.15 * g('spike'), 0, 1),
    blockSkill: cl(L.blockSkill + 0.2 * g('block'), 0.2, 1),
    judge: L.judge * (1 - 0.6 * g('read')),
    aim: cl((L.aim ?? 1) * (1 + 0.5 * g('read')), 0, 1),   // 找空檔：判斷好的多看幾個點（新手級 0 還是 0）
    serve: tot > 1 ? { jump: jump / tot, jfloat: jfloat / tot, float: (S.float || 0) / tot } : { jump, jfloat, float: S.float || 0 },
  };
}

// 菜鳥程度（2026-12-06 使用者：玩家從 1000 分開始幾乎全輸、一路掉到 0 分還是贏不了）：
//   r＝0～1，套在最弱的新手（強度 1）上面再變弱：跑得慢、反應慢、接舉誤差大、常接噴、扣得輕又常失誤、攔網常攔不到、只會一般發球
//   積分 1000 以下才會有、連輸 3 場＝1（見 server/shared/matchmaker.mjs 的 rookieFor）
//   12-23 重調：使用者 12-13 嫌低等電腦「一直擺爛失誤」→ 主要弱在跑慢、反應慢、球輕、判斷差，失誤只多一點點
export function applyRookie(L, r) {
  if (!(r > 0)) return L; r = Math.min(1, r);
  return {
    ...L,
    soft: 1 - (1 - r) ** 6,   // 12-28 使用者「積分賽爛的電腦扣球速要超慢，可能還會送機會球」：扣球多慢、多常送機會球（0～1，ai.js aiSoft）；r 0.3（500 分）＝0.88、0.15（750 分）＝0.62，慢慢降到 0，中間沒有突然變強的地方
    speed: L.speed * (1 - 0.4 * r - 0.1 * r * r),   // 平方項：12-28 最弱那一端（定級賽、連輸 3 場）再慢一點，500 分（0.3）幾乎不變；只加慢，不加失誤
    react: L.react + 0.4 * r + 0.25 * r * r,
    passErr: L.passErr * (1 + 0.5 * r),
    miss: Math.min(0.6, L.miss + 0.06 * r),
    setErr: L.setErr * (1 + 0.5 * r),
    spike: [L.spike[0] * (1 - 0.3 * r), L.spike[1] * (1 - 0.3 * r)],
    out: L.out + 0.02 * r,
    net: L.net + 0.015 * r,
    tip: L.tip + 0.1 * r,
    blockSkill: L.blockSkill * (1 - 0.55 * r),
    judge: L.judge + 0.5 * r,
    aim: (L.aim ?? 1) * (1 - r),
    sweet: (L.sweet || 0) * (1 - r),
    flat: (L.flat || 0) * (1 - r),
    serve: { jump: 0, jfloat: (L.serve?.jfloat || 0) * (1 - r), float: (L.serve?.float || 0) * (1 - r) },
  };
}

// 戰術腦的參數與範圍（訓練只在範圍內找）
export const BRAIN_RANGE = {
  pullX: [2.2, 3.6],      // 2 對 2 網前的人：對方舉到離網多遠以外就不攔、退下來守
  blkCross: [0.3, 0.9],   // 攔網雙手封斜線（場中間）的機率；其他封直線
  defR: [1.5, 2.6],       // 防守的人覺得自己顧得到多大一圈（越大越往中間站）
  defShort: [0.1, 0.8],   // 防守站位要不要顧網前短球（吊球）
  tool: [0.5, 1.5],       // 遇到攔網：打手出界、繞手的意願
  tipK: [0.3, 1.6],       // 吊球的頻率（乘在程度的吊球率上）
  spkMinX: [1.5, 4.5],    // 扣球瞄準離網至少多遠（越大越往後場深處打）
  srvRisk: [0.5, 1.5],    // 發球冒險程度（跳發、跳飄比例）
};
export const DEFAULT_BRAIN = { pullX: 2.8, blkCross: 0.65, defR: 2.0, defShort: 0.35, tool: 1, tipK: 1, spkMinX: 2.5, srvRisk: 1 };

// 訓練結果（server/match/train-ai.mjs 寫入；style 對應 STYLES 的順序，all＝沒有卡片的一般 AI）
export const TRAINED = {"0":{"pullX":2.674,"blkCross":0.562,"defR":1.637,"defShort":0.412,"tool":1.122,"tipK":1.116,"spkMinX":3.082,"srvRisk":1.482},"2":{"pullX":2.352,"blkCross":0.511,"defR":1.699,"defShort":0.28,"tool":1.011,"tipK":1.223,"spkMinX":2.438,"srvRisk":0.526},"3":{"pullX":2.969,"blkCross":0.395,"defR":1.662,"defShort":0.1,"tool":1.419,"tipK":1.114,"spkMinX":3.551,"srvRisk":0.517},"4":{"pullX":3.168,"blkCross":0.324,"defR":1.646,"defShort":0.247,"tool":1.105,"tipK":0.777,"spkMinX":2.31,"srvRisk":1.037},"5":{"pullX":2.512,"blkCross":0.643,"defR":1.704,"defShort":0.8,"tool":1.177,"tipK":0.77,"spkMinX":2.853,"srvRisk":1.377},"7":{"pullX":2.343,"blkCross":0.3,"defR":1.722,"defShort":0.387,"tool":1.063,"tipK":1.107,"spkMinX":2.604,"srvRisk":0.856},"all":{"pullX":2.2,"blkCross":0.3,"defR":1.718,"defShort":0.336,"tool":0.852,"tipK":0.81,"spkMinX":2.825,"srvRisk":0.687}};

export function brainFor(card) {
  const t = card && TRAINED[card.style];
  return { ...DEFAULT_BRAIN, ...(TRAINED.all || {}), ...(t || {}) };
}
