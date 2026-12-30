import { SPRAYS, ownedSprays } from './spray.js';   // 12-07 噴漆也放進 T 輪盤
// WEB-010 玩家進度：等級、成就、稱號、表情的定義（網頁端顯示用；真正的計算在 Supabase 的 record_match）
export const EXP_PER_LEVEL = 500;   // 每等固定 500 經驗
export const TEAM_LEVEL = 3;        // 12-21 Lv3 可以加入球隊（創立 Lv5，在 team-panel.js）
export const levelOf = (exp) => Math.floor((exp | 0) / EXP_PER_LEVEL) + 1;
export const expInLevel = (exp) => (exp | 0) % EXP_PER_LEVEL;

// 成就：代碼 → 名稱、說明、稱號
export const ACHIEVEMENTS = {
  tutorial: { name: '完成新手教學', desc: '完成移動、接球、舉球、攻擊、發球與攔網六段教學' },
  langzi: { name: '花鼓燈浪子', desc: '用浪子踢球把地上的球踢飛', title: '花鼓燈浪子', hidden: true },
  oh10: { name: '初階攻擊手', desc: '在攻擊手（大砲）位置贏 10 場', title: '初階攻擊手' },
  oh100: { name: '進階攻擊手', desc: '在攻擊手（大砲）位置贏 100 場', title: '進階攻擊手' },
  oh500: { name: '優良攻擊手', desc: '在攻擊手（大砲）位置贏 500 場', title: '優良攻擊手' },
  oh1000: { name: '最佳攻擊手', desc: '在攻擊手（大砲）位置贏 1000 場', title: '最佳攻擊手' },
  s10: { name: '初階舉球員', desc: '在舉球員位置贏 10 場', title: '初階舉球員' },
  s100: { name: '進階舉球員', desc: '在舉球員位置贏 100 場', title: '進階舉球員' },
  s500: { name: '優良舉球員', desc: '在舉球員位置贏 500 場', title: '優良舉球員' },
  s1000: { name: '最佳舉球員', desc: '在舉球員位置贏 1000 場', title: '最佳舉球員' },
  mb10: { name: '初階中間手', desc: '在中間手位置贏 10 場', title: '初階中間手' },
  mb100: { name: '進階中間手', desc: '在中間手位置贏 100 場', title: '進階中間手' },
  mb500: { name: '優良中間手', desc: '在中間手位置贏 500 場', title: '優良中間手' },
  mb1000: { name: '最佳中間手', desc: '在中間手位置贏 1000 場', title: '最佳中間手' },
  opp10: { name: '初階對角球員', desc: '在對角球員（舉對）位置贏 10 場', title: '初階對角球員' },
  opp100: { name: '進階對角球員', desc: '在對角球員（舉對）位置贏 100 場', title: '進階對角球員' },
  opp500: { name: '優良對角球員', desc: '在對角球員（舉對）位置贏 500 場', title: '優良對角球員' },
  opp1000: { name: '最佳對角球員', desc: '在對角球員（舉對）位置贏 1000 場', title: '最佳對角球員' },
  cannon1: { name: '重砲手 I', desc: '在大砲（OH）位置扣球得分累計 100 分（快攻、吊球不算）', title: '重砲手' },
  cannon2: { name: '重砲手 II', desc: '在大砲（OH）位置扣球得分累計 500 分（快攻、吊球不算）', title: '重砲達人' },
  cannon3: { name: '重砲手 III', desc: '在大砲（OH）位置扣球得分累計 1000 分（快攻、吊球不算）', title: '重砲之王' },
  cannon4: { name: '重砲手 IV', desc: '在大砲（OH）位置扣球得分累計 3000 分（快攻、吊球不算）', title: '破壞神' },
  cannon5: { name: '重砲手 V', desc: '在大砲（OH）位置扣球得分累計 5000 分（快攻、吊球不算）', title: '重砲傳說' },
  setter: { name: '精準舉球', desc: '一局舉球 10 次以上、沒有連擊或持球', title: '精準舉球員' },
  wall: { name: '禁止通行', desc: '同一球之內攔網碰到球 10 次', title: '禁止通行' },
  server: { name: '發球機器', desc: '發球得分累計 50 分', title: '發球機器' },
  libero1: { name: '自由人 I', desc: '完美接球累計 100 次', title: '守護神' },
  libero2: { name: '自由人 II', desc: '完美接球累計 500 次', title: '地板守門員' },
  libero3: { name: '自由人 III', desc: '完美接球累計 1000 次', title: '護國山河' },
  libero4: { name: '自由人 IV', desc: '完美接球累計 3000 次', title: '不落之地' },
  libero5: { name: '自由人 V', desc: '完美接球累計 5000 次', title: '自由人傳說' },
  pro1: { name: '企聯挑戰者', desc: '贏一場企聯 AI 的比賽', title: '企聯挑戰者' },
  pro10: { name: '企聯殺手', desc: '贏 10 場企聯 AI 的比賽', title: '企聯殺手' },
  streak5: { name: '氣勢如虹', desc: '連贏 5 場', title: '氣勢如虹' },
  cb1: { name: '絕處逢生 I', desc: '對方到局末點、我方還在 5 分以上落後，逆轉拿下這局（1 次）', title: '絕處逢生' },
  cb5: { name: '絕處逢生 II', desc: '逆轉拿下 5 局', title: '逆轉好手' },
  cb10: { name: '絕處逢生 III', desc: '逆轉拿下 10 局', title: '逆轉達人' },
  cb15: { name: '絕處逢生 IV', desc: '逆轉拿下 15 局', title: '不死鳥' },
  cb30: { name: '絕處逢生 V', desc: '逆轉拿下 30 局', title: '心態大師' },
  line1: { name: '直線魔人 I', desc: '扣直線得分累計 30 分', title: '直線殺手' },
  line2: { name: '直線魔人 II', desc: '扣直線得分累計 150 分', title: '直線魔人' },
  line3: { name: '直線魔人 III', desc: '扣直線得分累計 500 分', title: '直線之神' },
  sky1: { name: '天空打點 I', desc: '扣進對方三米線內得分累計 30 分', title: '天空打點' },
  sky2: { name: '天空打點 II', desc: '扣進對方三米線內得分累計 150 分', title: '巨人之力' },
  sky3: { name: '天空打點 III', desc: '扣進對方三米線內得分累計 500 分', title: '擎天巨人' },
  save1: { name: '飛身救球 I', desc: '救回場外 2 公尺以外的球（接噴、touch out）累計 10 次', title: '救球王' },
  save2: { name: '飛身救球 II', desc: '救回場外球累計 50 次', title: '不放棄的人' },
  save3: { name: '飛身救球 III', desc: '救回場外球累計 200 次', title: '地板也是我的' },
  quick1: { name: '影子排球員 I', desc: '快攻（舉球到扣球不到 0.7 秒）直接落地得分 1 次', title: '影子排球員' },
  quick2: { name: '影子排球員 II', desc: '快攻直接落地得分累計 50 次', title: '光速快攻' },
  quick3: { name: '影子排球員 III', desc: '快攻直接落地得分累計 200 次', title: '影子之王' },
  self1: { name: '我自己來好了 I', desc: '第二下觸球（本來該舉球）直接自己扣球得分 10 次', title: '我自己來好了' },
  self2: { name: '我自己來好了 II', desc: '第二下自己扣球得分累計 50 次', title: '舉球員也會扣' },
  self3: { name: '我自己來好了 III', desc: '第二下自己扣球得分累計 200 次', title: '雙刀流' },
  magic1: { name: '魔術師 I', desc: '二次進攻：第二下觸球直接吊過網得分 10 次', title: '魔術師' },
  magic2: { name: '魔術師 II', desc: '二次進攻吊球得分累計 50 次', title: '大魔術師' },
  magic3: { name: '魔術師 III', desc: '二次進攻吊球得分累計 200 次', title: '幻影舉球員' },
  iron1: { name: '銅牆鐵壁 I', desc: '攔網得分累計 100 分', title: '銅牆' },
  iron2: { name: '銅牆鐵壁 II', desc: '攔網得分累計 500 分', title: '鐵壁' },
  iron3: { name: '銅牆鐵壁 III', desc: '攔網得分累計 1000 分', title: '銅牆鐵壁' },
  iron4: { name: '銅牆鐵壁 IV', desc: '攔網得分累計 3000 分', title: '萬里長城' },
  iron5: { name: '銅牆鐵壁 V', desc: '攔網得分累計 5000 分', title: '絕對防線' },
  assist1: { name: '請享用吧！ I', desc: '舉球出去、攻擊手得分（助攻）1 次', title: '請享用吧！' },
  assist2: { name: '請享用吧！ II', desc: '舉球助攻累計 500 次', title: '傳球職人' },
  assist3: { name: '請享用吧！ III', desc: '舉球助攻累計 1000 次', title: '指揮家' },
  assist4: { name: '請享用吧！ IV', desc: '舉球助攻累計 3000 次', title: '戰術大師' },
  assist5: { name: '請享用吧！ V', desc: '舉球助攻累計 5000 次', title: '舉球之神' },
};

// 成就中心：成就整理成「系列」，每個系列有一到多階（照順序）；每階給成就點數
export const ACH_POINTS = { cannon1: 10, cannon2: 30, cannon3: 60, setter: 30, wall: 30, server: 25, libero1: 15, libero2: 40, libero3: 80, pro1: 20, pro10: 60, streak5: 25, cb1: 20, cb5: 30, cb10: 45, cb15: 60, cb30: 100, iron1: 15, iron2: 40, iron3: 80, line1: 15, line2: 40, line3: 80, save1: 15, save2: 40, save3: 80, magic1: 20, magic2: 40, magic3: 80, self1: 20, self2: 40, self3: 80, cannon4: 120, cannon5: 200, libero4: 120, libero5: 200, iron4: 120, iron5: 200, assist1: 10, assist2: 40, assist3: 80, assist4: 120, assist5: 200, quick1: 20, quick2: 40, quick3: 80, sky1: 15, sky2: 40, sky3: 80 };
export const ACH_CATS = [['all', '全部項目'], ['atk', '扣球進攻系列'], ['def', '防守與舉球系列'], ['pro', '企聯特訓系列'], ['mind', '心態系列'], ['special', '特殊成就'], ['role', '位置']];
export const ACH_SERIES = [   // 圖示照 id 畫在 js/art-icons.js 的 ACH，加新系列要補一個
  { id: 'tutorial', cat: 'special', name: '完成新手教學', desc: '完成全部六段新手教學', tiers: ['tutorial'] },
  { id: 'langzi', cat: 'special', name: '花鼓燈浪子', desc: '用浪子踢球把地上的球踢飛', hidden: true, tiers: ['langzi'] },
  { id: 'oh', cat: 'role', name: '攻擊手', desc: '六人制擔任攻擊手（大砲）累積勝場', tiers: ['oh10', 'oh100', 'oh500', 'oh1000'] },
  { id: 's', cat: 'role', name: '舉球員', desc: '六人制擔任舉球員累積勝場', tiers: ['s10', 's100', 's500', 's1000'] },
  { id: 'mb', cat: 'role', name: '中間手', desc: '六人制擔任中間手累積勝場', tiers: ['mb10', 'mb100', 'mb500', 'mb1000'] },
  { id: 'opp', cat: 'role', name: '對角球員', desc: '六人制擔任對角球員（舉對）累積勝場', tiers: ['opp10', 'opp100', 'opp500', 'opp1000'] },
  { id: 'cannon', cat: 'atk', name: '重砲手精神（大砲扣球累計）', desc: '在大砲（OH）位置扣球得分累計 100～5000 分（快攻、吊球不算）', tiers: ['cannon1', 'cannon2', 'cannon3', 'cannon4', 'cannon5'] },
  { id: 'line', cat: 'atk', name: '直線魔人（直線得分）', desc: '貼著邊線扣直線拿分', tiers: ['line1', 'line2', 'line3'] },
  { id: 'sky', cat: 'atk', name: '天空打點（三米內得分）', desc: '從高處往下壓，扣進對方三米線內', tiers: ['sky1', 'sky2', 'sky3'] },
  { id: 'quick', cat: 'atk', name: '影子排球員（快攻得分）', desc: '攔中打快攻，球直接落地得分', tiers: ['quick1', 'quick2', 'quick3'] },
  { id: 'server', cat: 'atk', name: '發球機器（發球得分）', desc: '用發球直接拿下 50 分', tiers: ['server'] },
  { id: 'assist', cat: 'def', name: '請享用吧！（舉球助攻）', desc: '舉得漂亮，讓攻擊手盡情打下來得分', tiers: ['assist1', 'assist2', 'assist3', 'assist4', 'assist5'] },
  { id: 'libero', cat: 'def', name: '守護神領域（完美接球）', desc: '一球一球接到位，打造後場鐵壁', tiers: ['libero1', 'libero2', 'libero3', 'libero4', 'libero5'] },
  { id: 'setter', cat: 'def', name: '場上指揮官（精準舉球）', desc: '一局舉 10 球以上都沒有連擊或持球', tiers: ['setter'] },
  { id: 'iron', cat: 'def', name: '銅牆鐵壁（攔網累計）', desc: '攔網得分從 100 分到 1000 分', tiers: ['iron1', 'iron2', 'iron3', 'iron4', 'iron5'] },
  { id: 'save', cat: 'def', name: '飛身救球（場外救回）', desc: '把接噴、touch out 飛到場外很遠的球救回來', tiers: ['save1', 'save2', 'save3'] },
  { id: 'magic', cat: 'special', name: '魔術師（二次進攻）', desc: '第二下觸球就直接吊過網得分', tiers: ['magic1', 'magic2', 'magic3'] },
  { id: 'selfspike', cat: 'special', name: '我自己來好了（舉球自己扣）', desc: '第二下觸球直接自己扣球得分', tiers: ['self1', 'self2', 'self3'] },
  { id: 'wall', cat: 'special', name: '禁止通行（連續攔網）', desc: '同一球之內攔網碰到球 10 次', tiers: ['wall'] },
  { id: 'pro', cat: 'pro', name: '企聯特訓與魔性挑戰', desc: '擊敗最高難度的企聯 AI', tiers: ['pro1', 'pro10'] },
  { id: 'streak', cat: 'pro', name: '氣勢如虹（連勝）', desc: '開房比賽連續贏 5 場', tiers: ['streak5'] },
  { id: 'comeback', cat: 'mind', name: '絕處逢生（逆轉勝）', desc: '對方到局末點、我方落後 5 分以上，最後逆轉拿下這局', tiers: ['cb1', 'cb5', 'cb10', 'cb15', 'cb30'] },
];
export function achVisible(item, unlocked) { return item.hidden && !unlocked ? { ...item, name: '???', title: '???', desc: '隱藏成就', icon: 'hidden' } : item; }
export const achPoints = (got = []) => got.reduce((n, k) => n + (ACH_POINTS[k] || 0), 0);
// 成就目前的進度（顯示用）：[現在, 目標]；一場內完成的成就沒有累計進度
export function achProgress(key, p = {}) {
  if (key === 'tutorial') {
    try {
      if (localStorage.getItem('vb.tutorial.graduated') === '1') return [6,6];
      const done = JSON.parse(localStorage.getItem('vb.tutorial') || '{}').done || {};
      const count = ['move','recv','set','atk','serve','block'].filter(id => done[id] === true).length;
      if (count === 6) localStorage.setItem('vb.tutorial.graduated','1');
      return [count,6];
    } catch { return [0,6]; }
  }
  const roleTier = /^(oh|s|mb|opp)(10|100|500|1000)$/.exec(key);
  if (roleTier) return [p.role_wins?.[roleTier[1].toUpperCase()] | 0, Number(roleTier[2])];
  const w5 = (p.stats && p.stats.w && p.stats.w['5']) | 0;
  return { cannon1: [p.cannon_kills | 0, 100], cannon2: [p.cannon_kills | 0, 500], cannon3: [p.cannon_kills | 0, 1000], cannon4: [p.cannon_kills | 0, 3000], cannon5: [p.cannon_kills | 0, 5000], server: [p.aces | 0, 50], libero1: [p.perfects | 0, 100], libero2: [p.perfects | 0, 500], libero3: [p.perfects | 0, 1000], libero4: [p.perfects | 0, 3000], libero5: [p.perfects | 0, 5000], assist1: [p.assists | 0, 1], assist2: [p.assists | 0, 500], assist3: [p.assists | 0, 1000], assist4: [p.assists | 0, 3000], assist5: [p.assists | 0, 5000], magic1: [p.dumps | 0, 10], magic2: [p.dumps | 0, 50], magic3: [p.dumps | 0, 200], self1: [p.self_spikes | 0, 10], self2: [p.self_spikes | 0, 50], self3: [p.self_spikes | 0, 200], pro1: [w5, 1], pro10: [w5, 10], streak5: [p.streak | 0, 5], cb1: [p.comebacks | 0, 1], cb5: [p.comebacks | 0, 5], cb10: [p.comebacks | 0, 10], cb15: [p.comebacks | 0, 15], cb30: [p.comebacks | 0, 30], line1: [p.kills_line | 0, 30], line2: [p.kills_line | 0, 150], line3: [p.kills_line | 0, 500], sky1: [p.kills_steep | 0, 30], sky2: [p.kills_steep | 0, 150], sky3: [p.kills_steep | 0, 500], quick1: [p.quicks | 0, 1], quick2: [p.quicks | 0, 50], quick3: [p.quicks | 0, 200], save1: [p.saves_far | 0, 10], save2: [p.saves_far | 0, 50], save3: [p.saves_far | 0, 200], iron1: [p.blocks | 0, 100], iron2: [p.blocks | 0, 500], iron3: [p.blocks | 0, 1000], iron4: [p.blocks | 0, 3000], iron5: [p.blocks | 0, 5000] }[key] || null;
}
// 表情／動作（T 輪盤）：hi5、taunt 一開始就有；其他照等級或成就解鎖
export const EMOTES = {   // 圖示在 js/emote-icons.js
  langzi: { name: '浪子踢球', mail: true },
  hi5: { name: '擊掌' },
  taunt: { name: '嘲諷' },
  bonk: { name: '揮拳' },   // 12-16 巴頭 → 12-23 改成揮一拳：死球時打旁邊的隊友（src/gym/game/07-z-bonk.js），只有好玩；代號不改，輪盤已經放的人照樣有
  shanshen: { name: '閃身步', mail: true },
  gouxiong: { name: '狗熊哆嗦毛', mail: true },
  yaotou: { name: '搖頭晃腦', mail: true },
  thumb: { name: '比讚' },
  clap: { name: '拍手' },
  // 12-30 使用者挑的八個，一開始就有（資料庫要先貼 supabase/098，輪盤才存得進去）
  nono: { name: '搖手指' },
  shh: { name: '噓' },
  dust: { name: '拍灰塵' },
  point: { name: '指隊友' },
  sorry: { name: '抱歉' },
  towel: { name: '擦地板' },
  lie: { name: '躺平' },
  chest: { name: '撞胸' },
  cheer: { name: '歡呼', lv: 5 },
  fire: { name: '火力全開', ach: 'cannon1' },
  wall: { name: '掛電話', ach: 'wall' },   // 12-27 使用者「推牆是什麼？改叫掛電話」；代號不改，已經放進輪盤的人照樣有
  crown: { name: '王者', ach: 'pro1' },
};
export const DEFAULT_WHEEL = ['taunt', 'thumb', 'clap', 'hi5'];
export const WHEEL_MAX = 8;   // 12-24 使用者：輪盤 8 格，一頁 4 格（左、右、上、下）、共兩頁
export function emoteUnlocked(key, prog) {
  const e = EMOTES[key]; if (!e) return false;
  if (e.mail) return !!prog?.welcome_mail_claimed_at;
  if (e.lv) return levelOf(prog?.exp) >= e.lv;
  if (e.ach) return !!prog?.achievements?.includes(e.ach);
  return true;
}

// 戰績分類（record_match 的 stats key）
export const STAT_KEYS = [['5', '企聯'], ['4', '校隊'], ['3', '高手'], ['h', '真人對戰']];

// 本機快取（離線、還沒建資料表時也能顯示上次的值；T 輪盤也存在這裡）
const KEY = 'vb.progress';
let currentProgressOwner = null;
function readProgress(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
export function cachedProgress() {
  if (currentProgressOwner) return readProgress(`${KEY}.${currentProgressOwner}`);
  return readProgress(KEY);
}
export function cacheProgress(p) {
  const owner = typeof p?.user_id === 'string' ? p.user_id : currentProgressOwner;
  if (owner) {
    currentProgressOwner = owner;
    try { localStorage.setItem(`${KEY}.${owner}`, JSON.stringify({ ...p, user_id: owner, _at: Date.now() })); } catch {}   /* _at：什麼時候從資料庫讀的（loadProgress fresh 用） */
  }
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  try { dispatchEvent(new Event('vb-progress-change')); } catch {}
}
// 12-07 使用者：噴漆也用 T 輪盤（跟動作共用格子，Z 鍵拿掉）。輪盤代號＝'sp'＋噴漆代號（動作沒有 sp 開頭的）
export const sprayOfWheel = (k) => (typeof k === 'string' && k.startsWith('sp') && SPRAYS[k.slice(2)] ? k.slice(2) : null);
export const wheelInfo = (k) => { const s = sprayOfWheel(k); return s ? { name: SPRAYS[s].name, spray: s } : EMOTES[k] ? { name: EMOTES[k].name } : null; };
export const wheelOk = (k, p) => { const s = sprayOfWheel(k); return s ? ownedSprays().includes(s) : !!EMOTES[k] && emoteUnlocked(k, p); };
// 測試站（跟正式站同一個帳號）：輪盤只存在這台電腦，不寫進正式帳號
const WHEEL_TEST = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname), WHEEL_TEST_KEY = 'vb.wheel.test';
const LIE_LIVE = false;   // 12-30 使用者「全部上正式除了一個躺下來…應該先做起來再站起來」：起身改好、他看過再改 true；測試站照樣有
if (!LIE_LIVE && !WHEEL_TEST) delete EMOTES.lie;
// 輪盤整理：第 0～3 個＝第一頁、4～7＝第二頁；空格是 null（存進資料庫是空字串，supabase/077）、同一招只留第一個、最後面的空格不留
function wheelFix(list, p) {
  const seen = new Set(), w = (Array.isArray(list) ? list : []).slice(0, WHEEL_MAX).map((k) => (wheelOk(k, p) && !seen.has(k) ? (seen.add(k), k) : null));
  while (w.length && !w[w.length - 1]) w.pop();
  return w;
}
export const wheelPages = (w) => (w.slice(4).some(Boolean) ? 2 : 1);
export function myWheel() {
  // 炫技權限只採用這次工作階段載入的帳號資料；舊版共用快取可能屬於另一個帳號。
  const p = currentProgressOwner ? cachedProgress() : null;
  let saved = Array.isArray(p?.wheel) && p.wheel.length ? p.wheel : DEFAULT_WHEEL;
  if (WHEEL_TEST) { try { const t = JSON.parse(localStorage.getItem(WHEEL_TEST_KEY) || 'null'); if (Array.isArray(t) && t.length) saved = t; } catch {} }
  const allowed = wheelFix(saved, p);
  return allowed.length ? allowed : DEFAULT_WHEEL;
}
// 12-17 盃賽稱號（supabase/058）：冠軍拿到成就代碼 cup編號，上面的表沒有 → 從資料庫查盃賽名＋稱號字、存在這台裝置。
//   不列進成就清單（不可列舉：成就總數、成就頁不變），用代碼查得到（稱號、名條、個人檔案都照常顯示）
const CUP_KEY = 'vb.cupTitles';
function cupDefine(code, name, title) { if (ACHIEVEMENTS[code] || !/^cup\d+$/.test(code) || !title) return; Object.defineProperty(ACHIEVEMENTS, code, { value: { name: `${name} 冠軍`, desc: `${name}拿到冠軍`, title }, enumerable: false, configurable: true }); }
try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(CUP_KEY) || '{}'))) cupDefine(k, v.n, v.t); } catch {}
export const cupCodes = (list) => [...new Set((list || []).filter((k) => typeof k === 'string' && /^cup\d+$/.test(k)))];
export async function ensureCupTitles(codes) {
  const need = cupCodes(codes).filter((k) => !ACHIEVEMENTS[k]); if (!need.length) return;
  const s = await svc(); if (!s || !s.rpc) return;
  try {
    const rows = await s.rpc('cup_titles', { p_codes: need }); let m = {};
    try { m = JSON.parse(localStorage.getItem(CUP_KEY) || '{}') || {}; } catch {}
    for (const r of rows || []) { cupDefine(r.code, r.name, r.title); m[r.code] = { n: r.name, t: r.title }; }
    localStorage.setItem(CUP_KEY, JSON.stringify(m));
  } catch {}
}
export function myTitle() { const t = cachedProgress()?.title; return t && ACHIEVEMENTS[t] ? ACHIEVEMENTS[t].title : ''; }

// 帳號服務（沒登入、或資料表還沒建時回 null，不丟錯）
async function svc() { try { const { getAccountService, authMode } = await import('./auth.js'); if (authMode() !== 'account') return null; const s = await getAccountService(); return s && (await s.signedIn()) ? s : null; } catch { return null; } }
// fresh＝毫秒：這台裝置在這段時間內讀過就直接用存著的（12-11 省資料庫流量：大廳剛讀過、馬上進比賽頁不用再讀一次）
// 12-16 省 Supabase 流量：一進大廳好幾個地方同時讀（排位面板、角色卡、信箱…，6 小時 3000 多次）→ 同時的合成一次、20 秒內讀過就用那份；
//   剛改過資料（記完比賽、領獎勵、套稱號、球隊捐款）傳 force 一定重讀
let progressInflight = null;
export async function loadProgress({ fresh = 0, force = false } = {}) {
  const s = await svc(); if (!s) { currentProgressOwner = null; return null; }
  const owner = await s.signedIn(); if (!owner) { currentProgressOwner = null; return null; }
  currentProgressOwner = owner;
  if (force) markDirty();   // 剛改過資料（記完比賽、領獎勵…）：七天任務那份也要重讀
  if (!force) { const c = cachedProgress(); if (c && c.user_id === owner && Date.now() - (c._at || 0) < Math.max(fresh, 20000)) return c; if (progressInflight) return progressInflight; }
  const run = (async () => { try { const p = await s.progress(); if (p) { await ensureCupTitles([...(p.achievements || []), p.title]); cacheProgress({ ...p, user_id: p.user_id || owner }); } return p || cachedProgress(); } catch { return cachedProgress(); } })();   /* 12-17 盃賽稱號先查好 */
  progressInflight = run; run.finally(() => { if (progressInflight === run) progressInflight = null; });
  return run;
}
export async function recordMatch(m) { const s = await svc(); if (!s) return null; const r = await s.recordMatch(m); await loadProgress({ force: true }); return r; }
// 12-05：伺服器記好的比賽，補上只有自己電腦知道的完美接球、setter、浪子（supabase/035）
export async function recordMatchExtra(id, perf) { const s = await svc(); if (!s || !s.recordMatchExtra) return null; const r = await s.recordMatchExtra(id, perf); await loadProgress({ force: true }); return r; }
export async function setTitle(key) { const s = await svc(); if (!s) throw new Error('要登入才能套用稱號'); await s.setTitle(key); await loadProgress({ force: true }); }
export async function setWheel(w) {
  const s = await svc();
  if (s) currentProgressOwner = await s.signedIn() || null;
  else currentProgressOwner = null;
  const p = cachedProgress() || {}, safe = wheelFix(w, p);
  p.wheel = safe.length ? safe : DEFAULT_WHEEL;
  if (WHEEL_TEST) { try { localStorage.setItem(WHEEL_TEST_KEY, JSON.stringify(p.wheel)); } catch {} try { dispatchEvent(new Event('vb-progress-change')); } catch {} return; }
  if (s) { try { await s.setWheel(p.wheel.map((k) => k || '')); } catch (error) { if (error?.code !== 'PGRST202') throw error; } }
  cacheProgress(p);
}
export async function claimWelcomeMail() {
  const s = await svc(); if (!s) throw new Error('請先使用 Google 登入，才能領取系統郵件。');
  const result = await s.claimWelcomeMail();
  await loadProgress({ force: true });
  return result;
}
// 七天任務（js/login-week.js）；開發預覽可用 globalThis.__vbWeekApi 換成假的
// 12-16 省 Supabase 流量（使用者「回大廳不重讀」）：七天任務面板每次進大廳都讀（2 小時 1144 次）→ 同一天、同一個帳號、
//   之後沒記過比賽／領過東西、30 分鐘內讀過，就用這個分頁存著的那份；領獎、換球、記完比賽都會重讀
const WEEK_KEY = 'vb.c.week', DIRTY_KEY = 'vb.c.dirtyAt';
const twDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
function markDirty() { try { localStorage.setItem(DIRTY_KEY, String(Date.now())); sessionStorage.removeItem(WEEK_KEY); } catch { /* 不能存：每次照讀 */ } }
export async function weekApi(op, arg) { if (globalThis.__vbWeekApi) return globalThis.__vbWeekApi(op, arg);
  const s = await svc(); if (!s || !s.week) return null;
  if (op !== 'week') { markDirty(); return s.week(op, arg); }
  const owner = await s.signedIn();
  try {
    const c = JSON.parse(sessionStorage.getItem(WEEK_KEY) || 'null'), dirty = +localStorage.getItem(DIRTY_KEY) || 0;
    if (c && c.owner === owner && c.day === twDay() && c.dry === !!arg && c.at > dirty && Date.now() - c.at < 30 * 60e3) return c.v;
  } catch { /* 壞掉：重讀 */ }
  const v = await s.week(op, arg);
  try { if (v) sessionStorage.setItem(WEEK_KEY, JSON.stringify({ owner, day: twDay(), dry: !!arg, at: Date.now(), v })); } catch { /* 存不下就算了 */ }
  return v; }
// 金幣商店（js/shop.js，supabase/087）：open 讀商品、buy 買一件（price＝畫面上看到的價格，不一樣資料庫不扣）
export async function shopApi(op, id, price) { if (globalThis.__vbShopApi) return globalThis.__vbShopApi(op, id, price); const s = await svc(); return s ? s.shop(op, id, price) : null; }
export async function teamApi(op, arg) { if (globalThis.__vbTeamApi) return globalThis.__vbTeamApi(op, arg);   /* 開發預覽頁（tools/team-preview.html）換成假的；資料庫照樣會檢查權限 */
  const s = await svc(); if (!s) throw new Error('要登入才能使用球隊'); return s.team(op, arg); }
