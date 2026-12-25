// 新角色（寫實身體＋VRoid 日系頭）的外觀代碼：不用 three.js，大廳、帳號、伺服器都能讀。
// 代碼：'r1' ＋ 9 碼（性別、膚色、臉型、髮型、髮色、瞳孔色、護膝、襪子、襪子顏色，各一個 36 進位字）＋ 2 碼背號；'r2' 再多三碼（眉毛顏色、眼型、眉型）（2026-11-25 起新存的都是 r2），後面可接配件「~e＋4 碼」（跟舊代碼一樣）。
// 袖型（2026-12-02 補回：換新角色時漏掉，選了存不住）跟襪子存在同一個字：襪子＋6×袖型（0 短袖、1 長袖、2 短版、3 無袖）。長度、格式不變，資料庫和伺服器不用改；舊代碼＝短袖
// 舊的公仔代碼（t2 開頭）不再當作有效外觀：玩家要重新建角色。
export const REAL_HEADS = {
  m: [
    { n: '碎瀏海', fn: '臉型', url: 'assets/models/vroid/hairsample_male.glb' },
    { n: '短平頭', url: 'assets/models/vroid/base_male.glb' },
    { n: '層次短髮', url: 'assets/models/vroid/sakurada_fumiriya.glb' },
  ],
  f: [
    { n: '鮑伯', fn: '臉型 1', url: 'assets/models/vroid/avatarsample_d.glb' },
    { n: '蓬鬆短髮', fn: '臉型 2', url: 'assets/models/vroid/avatarsample_e.glb' },
    { n: '長髮側馬尾', fn: '臉型 3', url: 'assets/models/vroid/avatarsample_g.glb' },
    { n: '齊瀏海長直髮', fn: '臉型 4', url: 'assets/models/vroid/sendagaya_shino.glb' },
    { n: '雙馬尾（貓耳）', fn: '臉型 5', url: 'assets/models/vroid/hairsample_female.glb' },
    { n: '短平頭', fn: '臉型 6', url: 'assets/models/vroid/base_female.glb' },
    { n: '短鮑伯', url: 'assets/models/vroid/avatarsample_d_darkness.glb' },   /* 精靈耳長在臉上 → 不當臉型，只用頭髮 */
    { n: '短髮（髮夾）', fn: '貓耳臉型', ears: 'HAIR_03', url: 'assets/models/vroid/avatarsample_f.glb' },
  ],
};
// 臉型＝臉本身的形狀（用哪顆頭的臉＋下巴寬窄/長短、臉頰、眼距、眼睛高低），不含表情；眼型、眉型另外選。
//   jaw 下巴寬窄（−窄 +寬）、chin 下巴長短（+長）、cheek 臉頰寬、eg 眼距（+開）、ey 眼睛高低（+高），單位：比例／VRoid 公尺
// 編號固定不能改順序（存在玩家外觀代碼裡）：舊代碼的女生 0～5、7＝原本那幾個頭；6 是精靈耳那顆（不當臉）
export const REAL_FACES = {
  m: [
    { n: '標準', head: 0 },
    { n: '方正臉', head: 1, p: { jaw: 0.22, cheek: 0.05 } },
    { n: '少年臉', head: 2, p: { jaw: -0.1, chin: -0.16, ey: -0.003 } },
    { n: '瘦長臉', head: 0, p: { jaw: -0.2, chin: 0.18, cheek: -0.05 } },
    { n: '圓臉', head: 1, p: { jaw: 0.18, chin: -0.2, cheek: 0.1 } },
    { n: '尖下巴', head: 2, p: { jaw: -0.32, chin: 0.13 } },
    { n: '國字臉', head: 0, p: { jaw: 0.32, chin: 0.05, cheek: 0.06 } },
    { n: '眼距寬', head: 1, p: { eg: 0.009, chin: -0.06 } },
    { n: '娃娃臉', head: 2, p: { chin: -0.24, ey: -0.008, eg: 0.004, cheek: 0.08 } },
    { n: '成熟臉', head: 0, p: { chin: 0.14, ey: 0.004, eg: -0.004, jaw: -0.08 } },
  ],
  f: [
    { n: '標準', head: 0 },
    { n: '圓臉', head: 1, p: { jaw: 0.18, chin: -0.2, cheek: 0.1 } },
    { n: '瓜子臉', head: 2, p: { jaw: -0.26, chin: 0.14 } },
    { n: '鵝蛋臉', head: 3, p: { jaw: -0.08, chin: 0.08, cheek: 0.05 } },
    { n: '娃娃臉', head: 4, p: { chin: -0.24, ey: -0.008, eg: 0.004, cheek: 0.08 } },
    { n: '長臉', head: 5, p: { jaw: -0.1, chin: 0.18, ey: 0.003 } },
    null,
    { to: 0, head: 7 },   // 7 貓耳臉型：12-24 使用者選「都拿掉」（耳朵歪、臉上有怪花紋）→ 標準；head 留著＝舊代碼的「跟臉型」眼睛、眉毛不變
    { n: '尖下巴', head: 0, p: { jaw: -0.34, chin: 0.13 } },
    { n: '方臉', head: 3, p: { jaw: 0.3, cheek: 0.05 } },
    { n: '眼距寬', head: 1, p: { eg: 0.009, chin: -0.06 } },
    { n: '成熟臉', head: 5, p: { eg: -0.004, chin: 0.14, jaw: -0.12, ey: 0.004 } },
  ],
};
// 眼型（男女共用）：src＝用哪顆頭的眼睛（眼白、瞳孔、眼線、睫毛一整組）＋形狀；0＝舊代碼的「跟臉型」，讀進來就換成那張臉原本的眼睛（normReal），選單不顯示 → 換臉型不會動到眼睛
//   es 大小、ew/eh 寬/高、et 眼尾（+上揚 −下垂）
// 12-24 使用者在管理網頁選「都拿掉」8 個樣式：to＝讀到舊代碼換成最像的那款，選單不顯示（10 神秘眼 → 圓亮眼，同一顆頭的眼睛）
export const REAL_EYES = [
  { n: '跟臉型', src: null },
  { n: '清秀眼', src: 'm0' }, { n: '平靜眼', src: 'm1' }, { n: '少年眼', src: 'm2' },
  { n: '圓亮眼', src: 'f0' }, { n: '水汪汪', src: 'f1' }, { n: '細緻眼', src: 'f2' }, { n: '溫婉眼', src: 'f3' },
  { n: '大眼睛', src: 'f4' }, { n: '簡約眼', src: 'f5' }, { to: 4 }, { n: '貓咪眼', src: 'f7' },
  { n: '鳳眼', src: 'm0', p: { et: 0.22, eh: 0.78, ew: 1.06 } }, { n: '下垂眼', src: 'f3', p: { et: -0.2 } },
  { n: '細長眼', src: 'f5', p: { eh: 0.7, ew: 1.12 } }, { n: '大圓眼', src: 'f4', p: { es: 1.14, eh: 1.14 } },
  { n: '銳利眼', src: 'm1', p: { et: 0.18, eh: 0.75 } }, { n: '杏眼', src: 'f0', p: { et: 0.1, ew: 1.06, eh: 0.92 } },
];
// 眉型（男女共用）：src＝用哪顆頭的眉毛（0 同上，只給舊代碼用）＋ bh 粗細、bl 長短、bt 眉尾（+上揚）、by 高低、mo 眉毛形狀鍵
export const REAL_BROWS = [
  { n: '跟臉型', src: null },
  { n: '自然眉', src: 'm0' }, { n: '平直眉', src: 'm1' }, { n: '少年眉', src: 'm2' }, { n: '柔和眉', src: 'f0' },
  { n: '彎月眉', src: 'f2' }, { n: '細柳眉', src: 'f3' }, { n: '短眉', src: 'f5', p: { bl: 0.75 } },
  { n: '粗眉', src: 'm1', p: { bh: 1.8 } }, { n: '細眉', src: 'f0', p: { bh: 0.72 } }, { n: '上揚眉', src: 'm0', p: { bt: 0.22 } },
  { n: '劍眉', src: 'm1', p: { bh: 1.5, bl: 1.1 }, mo: { BRW_Angry: 0.6 } }, { n: '八字眉', src: 'f3', p: { bt: -0.28, bh: 1.15 }, mo: { BRW_Sorrow: 0.7 } },
  { n: '高挑眉', src: 'f2', p: { by: 0.004 }, mo: { BRW_Surprised: 0.4 } }, { n: '長眉', src: 'm2', p: { bl: 1.2 } },
  { n: '細彎眉', src: 'f1' }, { n: '俐落眉', src: 'f7' },
];
// 12-15：男生 18～23、女生 26～29 是新加的（js/hair-tail.js）；1 短平頭改成寸頭、9 舊旁分轉到 22
// 髮型：a＝整頂用某個頭的頭髮；f＋b＝前面瀏海用 f 那頂、後面用 b 那頂（混搭）；tail＝程式做的髮型（js/hair-tail.js：女生高低馬尾、男生三款），蓋在短平頭上。'm0'＝REAL_HEADS.m[0]
// 編號固定不能改順序（存在玩家外觀代碼裡）
// 2026-11-30（使用者：髮型要照男女分開，不要胡亂搭配）：to＝不再使用的款式（男生套到女生髮型那些），讀到舊代碼就換成 to 那款，選單也不顯示
export const REAL_HAIRS = {
  m: [
    { n: '碎瀏海', a: 'm0' }, { n: '寸頭', a: 'm1', tail: 'buzz' }, { to: 0 },   // 1：12-15 短平頭（只有頭皮）改成有一層短髮的寸頭
    { to: 15 }, { to: 16 }, { to: 22 }, { to: 22 },   // 5、6 原本轉到 9；9 改轉 22（12-15），這裡直接指過去
    { to: 16 }, { to: 16 },
    { to: 22 }, { to: 15 }, { to: 0 }, { to: 0 },   // 2、11、12 層次短髮（後面翹尖角、有接縫）12-24 使用者拿掉 → 碎瀏海；9 旁分短髮（女生瀏海＋頭皮，太薄）→ 12-15 新做的旁分短髮
    { to: 15 }, { to: 16 },
    { n: '自然瀏海', a: 'm1', tail: 'fringe' }, { n: '中分', a: 'm1', tail: 'part' }, { to: 16 },   // 17 後梳油頭：12-16 使用者「17 20 21 23 都不要」（男生髮型差不多的拿掉）→ 中分
    { n: '刺蝟頭', a: 'm1', tail: 'spiky' }, { n: '捲髮', a: 'm1', tail: 'curly' }, { to: 22 }, { to: 15 },   // 20 逗號瀏海 → 旁分短髮；21 兩側推短 → 自然瀏海
    { n: '旁分短髮', a: 'm1', tail: 'sidepart' }, { to: 15 },   // 23 狼尾 → 自然瀏海
  ],
  f: [
    { n: '鮑伯', a: 'f0' }, { to: 7 }, { n: '長髮側馬尾', a: 'f2' }, { n: '齊瀏海長直髮', a: 'f3' },
    { n: '雙馬尾（貓耳）', a: 'f4' }, { to: 0 }, { to: 0 }, { n: '短髮（髮夾）', a: 'f7' },
    // 12-16 使用者「把幾乎一樣的拿掉」：10 齊瀏海鮑伯 → 鮑伯；11、16 側馬尾 → 長髮側馬尾；12、14、19 長直髮 → 齊瀏海長直髮；13 → 齊瀏海雙馬尾
    { to: 7 }, { to: 7 }, { to: 0 }, { to: 2 },
    { to: 3 }, { to: 15 }, { to: 3 },
    { n: '齊瀏海雙馬尾', f: 'f3', b: 'f4' }, { to: 2 }, { n: '旁分長直髮', f: 'f7', b: 'f3' },
    { to: 4 },   // 12-24 使用者拿掉：1 蓬鬆短髮 → 短髮（髮夾）；6 短鮑伯 → 鮑伯；18 旁分雙馬尾 → 雙馬尾（貓耳）
    { to: 3 }, { n: '雙馬尾瀏海鮑伯', f: 'f4', b: 'f0' }, { n: '旁分側馬尾', f: 'f7', b: 'f2' },
    { to: 0 }, { to: 7 },   // 22 原本轉到 10（12-16 拿掉）→ 直接指 0
    { n: '低馬尾', a: 'f5', tail: 'low' }, { n: '高馬尾', f: 'f2', b: 'f5', tail: 'high' },
    { n: '丸子頭', f: 'f2', b: 'f5', tail: 'bun' }, { n: '麻花辮', a: 'f5', tail: 'braid' }, { n: '運動短髮', a: 'f5', tail: 'pixie' }, { n: '低雙馬尾', a: 'f5', tail: 'twin' },
  ],
};
export const headRef = (r) => REAL_HEADS[r[0]][+r.slice(1)];
export const REAL_OPTIONS = {
  sex: ['男', '女'],
  skin: ['#FFE3CF', '#F7D2B4', '#EBB894', '#CF9468', '#A06A47', '#6E4632', '#F5D2BC', '#E3B08D'],
  hairColor: ['#1E1A18', '#3B2A20', '#5A3C28', '#8A5A35', '#B88A55', '#E0C38A', '#C9C9C9', '#A33A2E', '#2F4FA8', '#E46FA0'],
  eyeColor: ['#6B4A30', '#3E2A1E', '#8A6A3A', '#4A5A6A', '#3A6A9A', '#3E7A50', '#8A3A4A', '#5A3A7A'],
  knee: ['不戴', '黑色護膝', '白色護膝'],
  sock: ['不穿', '短襪', '中筒襪', '長襪'],
  sockColor: ['#F4F4F4', '#26262B', '#C2264B', '#1F3F8F', '#F07C24'],
  hand: ['右手', '左手'],
  dye: ['沒有', '漸層髮尾', '臉旁挑染', '瀏海換色', '內層染'],   // 頭髮第二個顏色染在哪裡（顏色用 hairColor 那張表）；不能改順序
  mark: ['沒有', '痣', '腮紅', '眼影', 'OK 繃', '鼻貼', '比賽臉彩'],   // 臉上小特徵（圖在 js/face-mark.js）；最多 9 種（0～8），不能改順序
};
// 眉毛顏色：0＝跟髮色一樣，1 起＝髮色表的第 n−1 個
REAL_OPTIONS.browColor = [null, ...REAL_OPTIONS.hairColor];
export const REAL_KNEE_C = ['#26262B', '#26262B', '#F2F2EE'];
const R_KEYS = ['sex', 'skin', 'face', 'hair', 'hairColor', 'eyeColor', 'knee', 'sock', 'sockColor'];   // r1 的 9 碼
const R2_KEYS = [...R_KEYS, 'browColor', 'eye', 'brow'];   // r2 多三碼：眉毛顏色、眼型、眉型
export const REAL_DEFAULT = { sex: 0, skin: 1, face: 0, hair: 0, hairColor: 1, eyeColor: 0, knee: 1, sock: 1, sockColor: 0, browColor: 0, eye: 1, brow: 1, num: 10, top: 1, hand: 0, mark: 0, dye: 0, dyeColor: 0 };   // hand：慣用手 0 右、1 左（扣球、發球用哪隻手）；top：0 無袖、1 短袖、2 長袖、3 短版（跟 avatar-toy.js 的 OPTIONS.top 一樣）
// 男生、女生各自的預設樣子（還沒設定過那個性別時用）
export const REAL_DEFAULTS = [REAL_DEFAULT, { ...REAL_DEFAULT, sex: 1, hair: 0, eye: 4, brow: 4 }];
export const REAL_CODE_RE = /^(r1[0-9a-z]{9}|r2[0-9a-z]{12})\d{2}(~e[0-9a-z]{4,16})?$/;   // 配件 12-15 起最多 16 碼（多留空位）
export const REAL_BASE_RE = /^(r1[0-9a-z]{9}|r2[0-9a-z]{12})\d{2}$/;   // 不含配件
export const realBaseLen = (code) => (code[1] === '2' ? 16 : 13);
// r2 → r1（拿掉眉毛顏色、眼型、眉型）：帳號資料庫還沒執行 029 SQL 時先存這個，外觀其他部分一樣
export const realToR1 = (code) => (typeof code === 'string' && /^r2[0-9a-z]{12}\d{2}$/.test(code) ? 'r1' + code.slice(2, 11) + code.slice(14, 16) : code);
const realSx = (L) => (L.sex ? 'f' : 'm');
export const faceList = (sex) => REAL_FACES[sex ? 'f' : 'm'].map((h, i) => [h && h.n, i]).filter((x) => x[0]);   // [[名字, 臉型編號]]
export const hairList = (sex) => REAL_HAIRS[sex ? 'f' : 'm'].map((h, i) => [h.n, i]).filter((x) => x[0]);   // 只有這個性別的髮型
export const eyeList = () => REAL_EYES.map((h, i) => [h.n, i]).filter((x) => REAL_EYES[x[1]].src);
export const browList = () => REAL_BROWS.map((h, i) => [h.n, i]).filter((x) => REAL_BROWS[x[1]].src);
// 某張臉原本的眼睛、眉毛是第幾款（舊代碼的「跟臉型」換成這個，樣子不變）；f4、f5 的眉毛跟 f0 一樣
const ownOf = (list, sx, face) => { const r = sx + REAL_FACES[sx][face].head, find = (x) => list.findIndex((e) => e.src === x && !e.p && !e.mo); const i = find(r); return i > 0 ? i : find('f0'); };
export function normReal(L) {
  const sex = L && typeof L === 'object' && L.sex ? 1 : 0, o = { ...REAL_DEFAULTS[sex] };
  if (L && typeof L === 'object') {
    for (const k of ['skin', 'hairColor', 'eyeColor', 'knee', 'sock', 'sockColor', 'browColor']) { const n = L[k] | 0; if (n >= 0 && n < REAL_OPTIONS[k].length) o[k] = n; }
    const sx = realSx(o), f = L.face | 0, h = L.hair | 0, e = L.eye | 0, b = L.brow | 0;
    const F0 = REAL_FACES[sx][f] ? f : faceList(o.sex)[0][1]; o.face = REAL_FACES[sx][F0].to ?? F0;
    o.hair = REAL_HAIRS[sx][h] ? REAL_HAIRS[sx][h].to ?? h : 0;
    o.eye = REAL_EYES[e] && e > 0 ? REAL_EYES[e].to ?? e : ownOf(REAL_EYES, sx, F0);
    o.brow = REAL_BROWS[b] && b > 0 ? b : ownOf(REAL_BROWS, sx, F0);
    const n = L.num | 0; o.num = n >= 0 && n <= 99 ? n : 10;
    if (Number.isInteger(L.top) && L.top >= 0 && L.top < 4) o.top = L.top;
    o.hand = L.hand === 1 ? 1 : 0;
    if (REAL_OPTIONS.mark[L.mark]) o.mark = L.mark | 0;
    if (REAL_OPTIONS.dye[L.dye] && L.dye | 0 && REAL_OPTIONS.hairColor[L.dyeColor | 0]) { o.dye = L.dye | 0; o.dyeColor = L.dyeColor | 0; }
  }
  return o;
}
const SOCK_STEP = 6;   // 不能改（存在玩家外觀代碼裡）
const HAND_STEP = 10;   // 慣用手（2026-12-14）跟襪子顏色存在同一個字：襪子顏色＋10×慣用手；右手＝代碼跟以前一模一樣，資料庫和伺服器不用改。不能改
const MARK_STEP = 4;   // 臉上小特徵（2026-12-23）跟護膝存在同一個字：護膝＋4×特徵；沒有特徵＝代碼跟以前一模一樣，資料庫和伺服器不用改；舊版網頁讀到會當成黑色護膝、沒有特徵。不能改
// 頭髮第二個顏色（2026-12-24）：染法（1～4）×10 種顏色＝1～40，沒染＝0；分三份塞在瞳孔色（＋9×0～3）、眉毛色（＋12×0～2）、膚色（＋9×0～3）的空位。
//   沒染＝代碼跟以前一模一樣，資料庫和伺服器不用改；舊版網頁讀到會當成沒染（顏色可能變成預設的）。這幾個數字不能改
const DYE_AT = [['eyeColor', 9, 4], ['browColor', 12, 3], ['skin', 9, 4]];
// 一律寫成 r2（多眉毛顏色）；資料庫要先執行 supabase/029_brow_color.sql 才收得下
export function encodeReal(L) { const o = normReal(L); let d = o.dye ? (o.dye - 1) * 10 + o.dyeColor + 1 : 0; for (const [k, step, n] of DYE_AT) { o[k] += step * (d % n); d = Math.floor(d / n); } return 'r2' + R2_KEYS.map((k) => (k === 'sock' ? o.sock + SOCK_STEP * ((o.top + 3) % 4) : k === 'sockColor' ? o.sockColor + HAND_STEP * o.hand : k === 'knee' ? o.knee + MARK_STEP * o.mark : o[k]).toString(36)).join('') + String(o.num).padStart(2, '0'); }
export function decodeReal(code) {
  if (typeof code !== 'string' || !REAL_CODE_RE.test(code)) return null;
  const keys = code[1] === '2' ? R2_KEYS : R_KEYS, L = {}; keys.forEach((k, i) => (L[k] = parseInt(code[2 + i], 36))); L.num = +code.slice(2 + keys.length, 4 + keys.length);
  L.top = (Math.floor(L.sock / SOCK_STEP) + 1) % 4; L.sock %= SOCK_STEP;
  L.hand = Math.floor(L.sockColor / HAND_STEP); L.sockColor %= HAND_STEP;
  L.mark = Math.floor(L.knee / MARK_STEP); L.knee %= MARK_STEP;
  if (keys === R2_KEYS) { let d = 0, m = 1; for (const [k, step, n] of DYE_AT) { d += m * Math.floor(L[k] / step); L[k] %= step; m *= n; } if (d > 0 && d <= 40) { L.dye = Math.floor((d - 1) / 10) + 1; L.dyeColor = (d - 1) % 10; } }
  return normReal(L);
}
// 代碼裡是哪種染法（0＝沒染）、拿掉染髮的代碼（其他一個字都不變）；商店沒買的染法用（supabase/087 也是這樣拿掉）
export const dyeOfCode = (code) => (typeof code === 'string' && decodeReal(code)?.dye) || 0;
export const noDye = (code) => (dyeOfCode(code) ? DYE_AT.reduce((c, [k, step]) => { const i = 2 + R2_KEYS.indexOf(k); return c.slice(0, i) + (parseInt(c[i], 36) % step).toString(36) + c.slice(i + 1); }, code) : code);
function realRng(seed) { let s = (seed * 2654435761) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// sex 有給就只隨機那個性別（捏臉畫面的「隨機」不會把男生變女生）
export function randomReal(seed = 1, sex = null) {
  const r = realRng(seed), pick = (n) => Math.floor(r() * n), any = (list) => list[pick(list.length)][1], sx = pick(2), s = sex == null ? sx : sex ? 1 : 0;
  return normReal({ sex: s, skin: pick(6), face: any(faceList(s)), hair: any(hairList(s)), hairColor: pick(6), eyeColor: pick(4), eye: any(eyeList()), brow: any(browList()), knee: pick(3), sock: 1 + pick(3), sockColor: r() < 0.7 ? 0 : pick(REAL_OPTIONS.sockColor.length), num: 1 + pick(99) });
}
// 哪款髮型配哪種染法不好看（使用者看照片挑的）：選單不出現、畫的時候當沒染；換回別的髮型就又看得到。[男, 女][髮型編號]＝不要的染法
// 12-24 造型部門先挑的：看不出來的、變成一整塊的、丸子頭一條一條的
export const DYE_OFF = [
  { 0: [2, 4], 1: [1, 2, 3, 4], 15: [2, 3, 4], 16: [2, 3, 4], 18: [2, 3, 4], 19: [2, 3, 4], 22: [2, 3, 4] },
  { 0: [4], 2: [2, 4], 4: [3], 7: [2, 4], 20: [4], 21: [2, 4], 25: [2], 26: [1, 2, 4], 28: [2, 3, 4] },   // 4 的瀏海、25 和 26 的臉旁：12-25 量過，最清楚的角度也只染到不到一成
];
// 從哪邊看最看得出來（弧度；1.2＝側面，看得到綁在後面的那束）：每款髮型 × 染法量過染前染後差多少（交接/角色工具/造型間/dyesee.js）
const DYE_YAW = [{ 0: { 1: 1.2 } }, { 3: { 4: 0 }, 4: { 4: 0 }, 15: { 4: 0 }, 17: { 4: 0 }, 20: { 3: 0 }, 24: { 1: 1.2, 4: 1.2 }, 25: { 1: 1.2, 4: 1.2 }, 27: { 1: 1.2, 4: 1.2 }, 29: { 4: 0 } }];
export const dyeYaw = (sex, hair, dye) => DYE_YAW[sex ? 1 : 0][hair]?.[dye] ?? 0.51;
// 商店的示範：染得最清楚的髮型 { sex, hair, dyeColor }；這個性別一款都不能染（男生的臉旁、內層）就用另一個性別的
const DYE_DEMO = { 2: [null, [17, 9]], 3: [[0, 5], [25, 5]], 4: [null, [3, 9]] };
export function dyeDemo(sex, dye) { const s = DYE_DEMO[dye][sex ? 1 : 0] ? (sex ? 1 : 0) : sex ? 0 : 1, [hair, dyeColor] = DYE_DEMO[dye][s]; return { sex: s, hair, dye, dyeColor }; }
export const dyeTop = (sex, hair) => (sex ? hair === 28 : hair > 0);   // 短髮沒有髮尾：漸層染的是頭頂（js/hair-dye.js）
export const dyeOk = (sex, hair, dye) => dye > 0 && !(DYE_OFF[sex ? 1 : 0][hair] || []).includes(dye);
// 給 js/avatar-real.js 的外觀（顏色值）；kit＝隊服 { body, trim, num, shorts }
export function realRenderLook(R, kit = {}) {
  const o = normReal(R);
  return { sx: realSx(o), dye: dyeOk(o.sex, o.hair, o.dye) ? o.dye : 0, dyeC: REAL_OPTIONS.hairColor[o.dyeColor], skin: REAL_OPTIONS.skin[o.skin], hairC: REAL_OPTIONS.hairColor[o.hairColor], browC: REAL_OPTIONS.browColor[o.browColor] || REAL_OPTIONS.hairColor[o.hairColor], eyeC: REAL_OPTIONS.eyeColor[o.eyeColor], vhead: o.face, vhair: o.hair, veye: o.eye, vbrow: o.brow, no: o.num, top: o.top,
    jersey: kit.body || '#F4F4F4', trim: kit.trim || '#1F3F8F', num: kit.num || '#1F3F8F', shorts: kit.shorts || '#1F2A44',
    knee: o.knee > 0, kneeC: REAL_KNEE_C[o.knee], sock: o.sock, sockC: REAL_OPTIONS.sockColor[o.sockColor], eq: R.eq || {}, hand: o.hand, mark: o.mark };
}
