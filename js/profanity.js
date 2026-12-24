// 髒話過濾（2026-12-11 使用者）：網頁和台北伺服器共用這一份；Supabase 的暱稱檢查由 tools/gen-profanity-sql.mjs 從這份產生 SQL。
//   聊天：髒話那幾個字換成 *（其他字照常）→ maskText
//   暱稱：含髒話就擋 → badName；隊名、房名、盃賽名稱另外擋罵人的身心障礙用詞 → badSlur
// 擋得到的繞過寫法：中間夾空白／符號／英文數字（中文字之間最多 3 個）、全形半形（NFKC）、大小寫、重複字（幹幹幹、fuuuck）、
//   簡體／異體字（VARIANTS）、注音、英文 leet（sh1t、a$$、ni99er）。單一個英文字母中間的空白（f u c k）也算夾字。
// 誤殺處理：ALLOW 裡的正常詞（幹部、幹嘛、樹幹、死角、三小時…）先換成佔位字，不算髒話。
// 寫法：BAD 每一項是一個詞；[甲乙] 代表這一格可以是甲或乙。英文詞自動套 leet（a=4@、e=3、g=9、i=1!|、o=0、s=5$、t=7、u=v）。
//   EN_WORD＝只擋整個英文字（ass 不會擋到 class、assist）；NUM＝整串數字（9487 不會擋到 19487）。
// 注意：這支檔案會被 <script type="module"> 載入、被別的模組 import、也被台北伺服器 import，所以不能用舊瀏覽器沒有的語法（例如 lookbehind）。

export const BAD = [
  // 幹（單字也擋；正常詞放 ALLOW）
  '幹', '姦', '肏', '屄', '洨', '潲', '艹', '婊',
  '[幹干姦奸操草肏艹][你拎林恁您泥尼][娘媽馬母]', '[幹干姦操肏][你拎恁您]老[師母木]', '[你恁拎]娘', '你老[木母]',
  '他媽的', '他娘的', '去你媽', '你媽死', '尼瑪', '泥馬', '[操肏]你', '屌你老母', '屌你媽', '[吃舔含]屌',
  // 罵人
  '[雞機基]掰', '[雞機基]巴', '[雞機]八', '白痴', '北七', '北7', '智障', '智缺', '低能', '腦殘', '弱智', '廢物',
  '垃圾', '拉圾', '去死', '吃屎', '賤人', '賤貨', '婊子', '破麻', '爛貨', '妓女', '雜種', '畜生', '畜牲', '王八', '混蛋', '混帳', '狗娘養', '狗屎',
  '傻逼', '傻b', '傻屄', '煞筆', '沙比', '傻叉',
  // 台語
  '靠北', '靠杯', '靠腰', '靠夭', '靠背', '哭夭', '哭爸', '哭杯', '三小', '啥小', '懶叫', '卵叫', '懶趴', '雞雞',
  // 性
  '屁眼', '陰莖', '陰道', '陰蒂', '精液', '射精', '強姦', '輪姦', '做愛', '口交', '肛交', '性交', '援交', '自慰', '打手槍', '打炮', '打砲', '約炮',
  // 注音
  'ㄍㄢ', 'ㄍㄋㄋ', 'ㄎㄅ', 'ㄐㄅ', 'ㄅㄔ', 'ㄑㄙ',
  // 英文（中間夾符號、重複字母也擋）
  'fuck', 'fuk', 'fuq', 'fck', 'phuck', 'fxck', 'shit', 'bitch', 'biatch', 'cunt', 'asshole', 'dickhead', 'pussy', 'whore', 'slut',
  'bastard', 'nigger', 'nigga', 'niggr', 'nigguh', 'faggot', 'retard', 'wtf', 'stfu', 'gtfo', 'nmsl', 'wcnm', 'mlgb'
];
export const EN_WORD = ['ass', 'dick', 'cock', 'cum', 'tits', 'fk', 'kys', 'sb', 'jb', 'cnm', 'tmd', 'nmd'];
export const NUM = ['9487', '7414'];
export const ALLOW = [
  '幹部', '幹嘛', '幹麼', '幹麻', '幹啥', '幹什麼', '幹甚麼', '幹嗎', '幹哈', '能幹', '才幹', '樹幹', '骨幹', '主幹', '軀幹', '枝幹', '幹線', '幹道',
  '幹事', '幹練', '幹勁', '幹活', '苦幹', '實幹', '蠻幹', '精幹', '幹員', '幹將', '幹細胞', '幹得好', '幹得不錯', '幹得漂亮', '幹掉', '肯幹', '硬幹', '大幹', '幹大事', '幹這行',
  '死角', '死球', '死亡', '死守', '死命', '死定', '死忠', '死黨', '死傷', '死刑', '死機',
  '三小時', '三小隊', '三小組', '三小節', '娘家', '狗屎運', '低能見度', '低能量', '低能耗', '心智障', '廢物利用', '三小姐', '幹夭',
  '體操', '早操', '操場', '操作', '操心', '操勞', '操控', '操縱', '節操', '情操', '操守', '貞操', '操練', '操盤', '操刀', '操之過急',
  '口交給', '口交代', '口交待', '做愛心', '射精準',
  '垃圾桶', '垃圾車', '垃圾袋', '垃圾場', '垃圾分類', '垃圾信', '垃圾郵件', '丟垃圾', '倒垃圾', '撿垃圾'   // 12-16 擋「垃圾」後的正常詞
];
// 一個字換一個字（簡體、異體 → 繁體）；聊天打星號要一個字對一個字，不能換成兩個字
export const VARIANTS = {
  '妳': '你', '癡': '痴', '淦': '幹', '榦': '幹', '么': '夭', '妈': '媽', '机': '機', '鸡': '雞', '贱': '賤', '杂': '雜', '种': '種', '废': '廢', '脑': '腦', '残': '殘',
  '强': '強', '马': '馬', '货': '貨', '烂': '爛', '笔': '筆', '碍': '礙', '杀': '殺', '们': '們', '帐': '帳', '账': '帳', '阴': '陰', '茎': '莖', '轮': '輪', '爱': '愛',
  '约': '約', '叁': '三', '懒': '懶', '鸟': '鳥', '啰': '囉', '猪': '豬'
};

const HAN = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff', ZY = '\\u3105-\\u312f\\u31a0-\\u31bf', PH = '\\u3007';
export const PLACE = '〇';   // 正常詞換成這個字（〇）：不算中文字、也不會被當成夾在中間的符號跳過
const JC = `[^${HAN}${ZY}${PH}]{0,3}`;   // 中文字之間：最多跳過 3 個不是中文的字（空白、符號、英文、數字）
const JL = `[^a-z0-9@$!|\\s${HAN}${ZY}${PH}]{0,2}`;   // 英文字母之間：最多跳過 2 個符號（不跳空白）
const LEET = { a: 'a4@', e: 'e3', g: 'g9', i: 'i1!|', o: 'o0', s: 's5$', t: 't7', u: 'uv' };   // 12-11 g＝9（ni99er）
const esc = c => /[\\\]\[^$.|?*+(){}-]/.test(c) ? '\\' + c : c;
const cls = set => set.length === 1 ? esc(set) : '[' + [...set].map(c => /[\\\]\[^-]/.test(c) ? '\\' + c : c).join('') + ']';
function cells(word) {   // 'a[bc]d' → ['a','bc','d']
  const out = []; let m; const re = /\[([^\]]+)\]|([^[])/g;
  while ((m = re.exec(word))) out.push(m[1] || m[2]);
  return out;
}
// 一個詞 → 正規表示式字串（每一格可以重複，格子之間可以夾 J）
function pat(word, J, leet) {
  return cells(word).map(set => {
    const all = leet ? [...new Set([...set].flatMap(c => [...(LEET[c] || c)]))].join('') : set, C = cls(all);
    return `${C}(?:${J}${C})*`;
  }).join(J);
}
// 每個詞的規則：{ re: 字串, pre: 前面要不要多吃一個邊界字 }
function rules() {
  const list = [];
  for (const w of BAD) {
    const latin = /^[a-z]+$/.test(w);
    list.push({ re: pat(w, latin ? JL : JC, latin), pre: false });
  }
  for (const w of EN_WORD) list.push({ re: `(^|[^a-z])(${pat(w, '', true)})(?![a-z])`, pre: true });
  for (const w of NUM) list.push({ re: `(^|[^0-9])(${pat(w, `[^0-9${HAN}${ZY}${PH}]{0,2}`, false)})(?![0-9])`, pre: true });
  return list;
}
const allowSrc = () => [...ALLOW].sort((a, b) => b.length - a.length).map(w => [...w].map(esc).join('')).join('|');
const RULES = rules(), BAD_RES = RULES.map(r => ({ re: new RegExp(r.re, 'g'), pre: r.pre })), ALLOW_RE = new RegExp(allowSrc(), 'g');

// 給 SQL 產生器：跟上面同一套規則
export function sqlParts() {
  const from = Object.keys(VARIANTS).filter(k => VARIANTS[k] !== k);
  return { from: from.join(''), to: from.map(k => VARIANTS[k]).join(''), allow: allowSrc(), bad: RULES.map(r => r.re).join('|'), place: PLACE };
}

// 一個字一個字正規化（長度不變，才對得回原本的字）
function normChar(c) {
  if (c.length > 1) return '�';   // 表情符號等（兩個 UTF-16 單位）：當成符號
  let n = c.normalize('NFKC');
  if ([...n].length !== 1 || n.length !== 1) n = c;
  n = n.toLowerCase();
  if (n.length !== 1) n = c;
  return VARIANTS[n] || n;
}
function prep(text, strict) {
  const chars = [...String(text)];
  let n = chars.map(normChar);
  if (strict) { const keep = n.map(c => !/\s/.test(c)); n = n.filter((_, i) => keep[i]); return { chars, n: n.join(''), idx: null }; }
  // 單一英文字母中間的空白（f u c k）算夾字：換成「·」讓英文規則跳過
  const one = i => i >= 0 && i < n.length && /[a-z0-9@$!|]/.test(n[i]) && !/[a-z0-9@$!|]/.test(n[i - 1] || ' ') && !/[a-z0-9@$!|]/.test(n[i + 1] || ' ');
  n = n.map((c, i) => /\s/.test(c) && one(i - 1) && one(i + 1) ? '·' : c);
  return { chars, n: n.join('') };
}
const allowOut = s => s.replace(ALLOW_RE, m => PLACE.repeat(m.length));

function hits(s) {   // 回傳 [起, 迄) 區間（s 已換掉正常詞）
  const out = [];
  for (const { re, pre } of BAD_RES) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(s))) {
      const a = m.index + (pre ? m[1].length : 0), b = pre ? a + m[2].length : m.index + m[0].length;
      if (b > a) out.push([a, b]);
      re.lastIndex = Math.max(b, m.index + 1);
    }
  }
  return out;
}

// 聊天：髒話那幾個字換成 *
export function maskText(text) {
  if (typeof text !== 'string' || !text) return text;
  try {
    const { chars, n } = prep(text, false), s = allowOut(n), mark = new Uint8Array(chars.length);
    for (const [a, b] of hits(s)) for (let i = a; i < b; i++) if (!/\s/.test(chars[i])) mark[i] = 1;
    return mark.some(Boolean) ? chars.map((c, i) => mark[i] ? '*' : c).join('') : text;
  } catch (_) { return text; }
}
export const hasBad = text => typeof text === 'string' && maskText(text) !== text;
// 暱稱：空白全部拿掉再看（「幹 你 娘」「f u c k」都擋）
export function badName(name) {
  if (typeof name !== 'string' || !name) return false;
  try { return hits(allowOut(prep(name, true).n)).length > 0 || hasBad(name) || badSlur(name); } catch (_) { return false; }
}

// 只管名字的字（2026-12-24 使用者選「要擋」）：拿身心障礙罵人的詞。暱稱、隊名、房名、盃賽名稱都擋；聊天、盃賽介紹文照舊。
//   「聽障、視障、身障、肢障、自閉」故意不擋：真的有聽障排球隊這種正當名字。資料庫是 supabase/083（tools/gen-slur-sql.mjs 從這裡產生）。
export const SLUR = ['殘障', '殘廢', '殘疾', '智殘', '腦殘', '腦癱', '智障', '智缺', '弱智', '低能', '白痴', '智能不足', '智能障礙', '啟智班', '唐氏症', '瘸子', '跛子', '聾子', '啞巴', '瞎子', '神經病', '精神病'];
export const SLUR_ALLOW = ['心智障', '電腦癱', '低能見度', '低能量', '低能耗'];
export const SLUR_VARIANTS = { ...VARIANTS, '瘫': '癱', '启': '啟', '啓': '啟', '聋': '聾', '哑': '啞', '瘂': '啞', '经': '經', '残': '殘' };
const SLUR_SRC = SLUR.map(w => pat(w, JC, false)).join('|'), SLUR_RE = new RegExp(SLUR_SRC, 'g'), SLUR_OK = new RegExp(SLUR_ALLOW.join('|'), 'g');
const slurPrep = chars => chars.map(c => { const n = normChar(c); return SLUR_VARIANTS[n] || n; }).join('').replace(SLUR_OK, m => PLACE.repeat(m.length));
export function badSlur(name) {
  if (typeof name !== 'string' || !name) return false;
  try { return slurPrep([...name].filter(c => !/\s/.test(c))).search(SLUR_RE) >= 0; } catch (_) { return false; }
}
// 台北伺服器存房名用：髒話和上面這些字都換成 *（網頁會先擋，這裡是防改網頁送出來的）
export function maskName(name) {
  const t = maskText(name); if (!badSlur(t)) return t;
  const chars = [...t], keep = chars.map((c, i) => i).filter(i => !/\s/.test(chars[i])), s = slurPrep(keep.map(i => chars[i]));
  for (const m of s.matchAll(SLUR_RE)) for (let i = m.index; i < m.index + m[0].length; i++) chars[keep[i]] = '*';
  return chars.join('');
}
export const slurSqlParts = () => { const from = Object.keys(SLUR_VARIANTS); return { from: from.join(''), to: from.map(k => SLUR_VARIANTS[k]).join(''), allow: SLUR_ALLOW.join('|'), bad: SLUR_SRC, place: PLACE }; };
export const NAME_MSG = '這個名字不能用';

// 名字不能有表情符號（12-24 使用者「介面不能有 玩家要打字那些當然可以 名字不行」）：暱稱、隊名、房名、盃賽名稱；聊天照常可以打。
//   範圍跟資料庫的 vb_emoji_name（supabase/053）同一組：圖形符號、國旗、變體選擇字元、零寬連接字、鍵帽
const EMOJI = '[\\u{1F000}-\\u{1FAFF}\\u{2300}-\\u{23FF}\\u{2600}-\\u{27BF}\\u{2B00}-\\u{2BFF}\\u{E0000}-\\u{E007F}\\u{FE00}-\\u{FE0F}\\u{200D}\\u{20E3}]', EMOJI_RE = new RegExp(EMOJI, 'u'), EMOJI_ALL = new RegExp(EMOJI, 'gu');
export const hasEmoji = t => typeof t === 'string' && EMOJI_RE.test(t);
export const stripEmoji = t => typeof t === 'string' ? t.replace(EMOJI_ALL, '').trim() : '';
export const EMOJI_NAME_MSG = '名字不能放表情符號';

// 暱稱能用的字（2026-12-24 使用者：「名字都要限制在8個字不能用符號不能髒話這樣」）：只列「可以用的文字和數字」，沒列到的
//   （_ . ~ - *、【】「」、全形標點、箭頭、方塊、表情、看不見的空白字 U+3164…）一律擋；用列舉可以用的，才不會每次冒出新符號又要補。
//   空格也不行（使用者 12-24「不行有空格」；前後的空格網頁會先去掉）。資料庫 supabase/078 是同一份範圍，tests/verify-nickname-rule-db.cjs 會逐字比對。
export const NICK_CHARS = [
  [0x30, 0x39], [0x41, 0x5a], [0x61, 0x7a],   // 數字、英文
  [0xc0, 0xd6], [0xd8, 0xf6], [0xf8, 0x1bf], [0x1c4, 0x24f], [0x1e00, 0x1eff],   // 帶音標的拉丁字母（é、ñ、越南文）
  [0x386, 0x386], [0x388, 0x3ce], [0x400, 0x481], [0x48a, 0x52f],   // 希臘文、俄文
  [0xe01, 0xe3a], [0xe40, 0xe4e], [0xe50, 0xe59],   // 泰文
  [0x3005, 0x3005], [0x3007, 0x3007], [0x3041, 0x3096], [0x309d, 0x309e], [0x30a1, 0x30fa], [0x30fc, 0x30fe],   // 々〇、平假名、片假名
  [0x3105, 0x312f], [0x31a0, 0x31bf], [0x3131, 0x3163], [0xac00, 0xd7a3],   // 注音、韓文
  [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xf900, 0xfaff], [0x20000, 0x323af],   // 中文（含罕用字）
  [0xff10, 0xff19], [0xff21, 0xff3a], [0xff41, 0xff5a], [0xff66, 0xff9f]   // 全形英數、半形片假名
];
const NICK_CLASS = '[' + NICK_CHARS.map(([a, b]) => `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`).join('') + ']+';
const NICK_RE = new RegExp(`^${NICK_CLASS}$`, 'u');
export const badNickChars = name => typeof name === 'string' && !NICK_RE.test(name);
export const NICK_MSG = '暱稱只能用文字和數字';

globalThis.VBProfanity = { maskText, hasBad, badName, badSlur, NAME_MSG, badNickChars, NICK_MSG, hasEmoji, stripEmoji, EMOJI_NAME_MSG };
