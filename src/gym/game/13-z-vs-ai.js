// ---------------------------------------------------------------- 練習的「跟電腦打」（12-26 玩家建議、使用者選「加，不算戰績」）
// 大廳 練習 → 跟電腦打 → 選強度 → gym.html?site=…&practice=1&vsai=2v2&lv=1，進場直接開打
// 全部在自己這台跑：不開房間、不用台北裁判，不記戰績、經驗、金幣、任務；體力照練習不扣（12-19「練習模式體力全部無限」）
if (VS_AI && VS_AI.size === '6v6') VM_OPT.role = 'S';   // 6 對 6 只有測試站開（js/guest.js SIX_TRY）：給舉球員試快攻
const VS_AI_FOUR = 1;   // 4 對 4（也只有測試站開）：你從第幾格開始。1＝後排左（5 號位）：先在後面看隊友雙人攔網，輪轉一次就換你到前排
const VS_AI_TO = 15;   // 跟積分賽一樣一局 15 分
// 這場會上場的電腦（代號跟 vmStart、vm6Start 用的一樣）：載入畫面還蓋著時先做好（vbWarmGate）
function soloSeats() {
  if (VS_AI && VS_AI.size === '4v4') return [0, 1].flatMap((t) => [0, 1, 2, 3].filter((k) => t || k !== VS_AI_FOUR).map((k) => [`ai${t}${k}`, t]));
  if (!(VS_AI && VS_AI.size === '6v6')) return [['aiT', 0], ['ai1', 1], ['ai2', 1]];
  const me = Math.max(0, V6_ROLES.indexOf(VM_OPT.role)), o = []; for (const t of [0, 1]) for (let k = 0; k < 6; k++) if (t || k !== me) o.push([`ai${t}${k}`, t]); return o;
}
function vsAiStart() {
  const c = state.items.find((i) => i.id === roomMainCourt()), sg = -1; if (!c) { entryFail?.('找不到球場，請重新整理'); return; }
  const six = VS_AI.size === '6v6', four = VS_AI.size === '4v4', lz = six ? -3 : 2.1;
  window.__mrFriends = [];   // 結算不去讀好友名單
  Object.assign(VM_OPT, { mode: six || four ? '6' : '2', to: VS_AI_TO, to6: VS_AI_TO, lv: VS_AI.lv, sets: 1, sets2: 1 }); VM_BOTS = {};
  VM_NOVICE = VS_AI.lv === 1;   // 選新手：跟自訂房間的新手一樣，隊友強一級、對面再弱一點
  [walk.x, walk.z] = toWorldOf(c, sg * 6, sg * lz); walk.vel = [0, 0]; walk.keys.clear();
  const [nx, nz] = toWorldOf(c, 0, sg * lz); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
  mrecReset(`vsai-${Date.now().toString(36)}`);
  if (four) vm6Start(c, sg, {}, [[0, 1, 2, 3].map((k) => (k === VS_AI_FOUR ? vmMe() : null)), Array(4).fill(null)]);   // 兩前兩後、每輪換一格，跟線上的 4 對 4 同一套
  else if (six) vm6Start(c, sg); else vmStart(c, sg, null);
  if (ONE_RALLY && !TEACH) oneStart();   // 新手教學最後「打一球」（只有第一場；13-z-one-rally.js）
}
function vsAiAgain() {   // 同一頁直接再打一場，不用重新載入
  const d = $('mr-panel'); if (d) d.hidden = true;
  vsAiStart(); if (!coarse()) lockMouse();
}
