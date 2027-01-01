// ---------------------------------------------------------------- 2 對 2 沙排模式：你們（兩個玩家，或你＋AI 隊友）對 AI 隊，先到 7 分（要贏 2 分，最多打到 9 分）
// 開局的人負責比賽：跑 AI、判界內／OUT／四次觸球、計分，再把比分和 AI 位置廣播給房間裡的人（隊友照常用自己的按鍵打）
// 判定：球落在哪一邊的場內，那一邊失分；落在界外（OUT）＝最後碰球的那一隊失分；同一隊碰超過 3 次也失分
const VM = { on: false, host: false, c: null, sg: 1, to: 7, sc: [0, 0], phase: 'idle', srvTeam: 0, srvIdx: [0, 0], team: [[], []], ai: new Map(), ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, sendT: 0, srvSeq: 0, names: {} };
// AI 程度：對手（team 1）好打一點、會失誤；AI 隊友（team 0）比較穩
// 2026-12-13 使用者「新玩家都覺得 AI 太爛、一直擺爛一直失誤」「低等 AI 找洞、避開攔網不能那麼厲害」：低等級改成好好打、少失誤，弱在球慢、發球好接、跑得慢、反應慢、不會找空檔（aim 0～1）
// AI 強度：跑速、反應、接／舉的誤差、扣球速度、失誤率、重扣漏接率；block＝會上來攔網的機率、blockSkill＝攔得好不好
// 12-16 扣球時速（m/s×3.6＝比賽世界 km/h）：使用者「一般強度最快約 90～110；5000 分以上的強電腦平常 115～130、偶爾 135 以上，不要每球 139」
//   高手 72～92、校隊 86～104（甜蜜點約 115）、企聯 108～124（甜蜜點約 134、大砲紫色區偶爾 139）；最快一律 139（AI_SPK_MAX）
const VM_LEVELS = {
  1: { name: '新手', speed: 4.2, react: 0.3, passErr: 0.22, setErr: 0.11, spike: [12, 15], out: 0.03, net: 0.015, tip: 0.15, miss: 0.04, block: 0.85, blockSkill: 0.4, judge: 0.75, aim: 0, serve: { jump: 0, jfloat: 0, float: 0.3 }, sweet: 0.05, flat: 0 },
  2: { name: '球友', speed: 4.5, react: 0.23, passErr: 0.19, setErr: 0.1, spike: [15.5, 20], out: 0.024, net: 0.012, tip: 0.17, miss: 0.035, block: 0.9, blockSkill: 0.6, judge: 0.5, aim: 0.15, serve: { jump: 0.1, jfloat: 0.2, float: 0.4 }, sweet: 0.2, flat: 0.15 },
  3: { name: '高手', speed: 4.8, react: 0.165, passErr: 0.16, setErr: 0.085, spike: [20, 25.5], out: 0.02, net: 0.01, tip: 0.19, miss: 0.03, block: 0.95, blockSkill: 0.8, judge: 0.25, aim: 0.45, serve: { jump: 0.3, jfloat: 0.35, float: 0.25 }, sweet: 0.45, flat: 0.3 },
  4: { name: '校隊', speed: 5.1, react: 0.11, passErr: 0.12, setErr: 0.065, spike: [24, 29], out: 0.013, net: 0.007, tip: 0.2, miss: 0.02, block: 1, blockSkill: 0.92, judge: 0.11, aim: 0.8, serve: { jump: 0.42, jfloat: 0.43, float: 0.13 }, sweet: 0.62, flat: 0.43 },
  5: { name: '企聯', pro: true, speed: 5.6, react: 0.06, passErr: 0.08, setErr: 0.045, spike: [30, 34.5], out: 0.006, net: 0.003, tip: 0.2, miss: 0.01, block: 1, blockSkill: 1, judge: 0.04, aim: 1, serve: { jump: 0.49, jfloat: 0.49, float: 0.02 }, sweet: 0.8, flat: 0.55 },   /* 寫在表裡面：伺服器版比賽核心只抄宣告，以前另外一行 VM_LEVELS[5] = … 沒被抄過去，伺服器裁判的企聯其實是球友強度 */
};
// 企聯（pro）：數值最高、幾乎不失誤；球風自由（誰離舉球點近誰舉、舉球員也會攻擊），而且會用位置技能（舉球員跳起來吊、大砲／舉對超強重扣、中間手滯空）
// 積分賽：AI 強度照分數內插成小數（例如 1.35＝新手和球友之間），在兩級之間逐項內插、低於 1 級往下外推；企聯的位置技能要滿 5 級才有
function vmLevelAt(lv) {
  if (!Number.isFinite(lv) || lv < 0.5 || lv > 5) return null;
  if (VM_LEVELS[lv]) return VM_LEVELS[lv];
  const lo = Math.max(1, Math.min(4, Math.floor(lv))), A = VM_LEVELS[lo], B = VM_LEVELS[lo + 1], k = lv - lo;
  const mix = (a, b) => (typeof a === 'number' ? Math.max(0, a + (b - a) * k) : Array.isArray(a) ? a.map((x, i) => mix(x, b[i])) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map((q) => [q, mix(a[q], b[q] ?? a[q])])) : a);
  const L = mix(A, B); L.name = VM_LEVELS[Math.max(1, Math.min(5, Math.round(lv)))].name; delete L.pro;
  return (VM_LEVELS[lv] = L);
}
const VM_ROOM_LV = [5, 4, 3, 1];   // 開房能選企聯、校隊、高手、新手（12-23 使用者「自訂要新增新手等級」）；練習模式五級都能選
// 房主設定：AI 強度（隊友和對手一樣；開房是企聯／校隊／高手／新手，選新手時真人的電腦隊友強一級）、每局分數、局數
function vmApplyRoomRules(rules) {
  VM_OPT.tactics = rules.tactics === 'rotation' ? 'rotation' : 'roles';   // 12-08：伺服器裁判沒有 ROOM，開房選的輪轉模式要從開賽規則帶過去
  mrecReset(vmIsPractice() ? '' : `${NET.room || 'room'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);   // WEB-010：房主開賽＝新的比賽代碼
  VM.langziMatch = MREC.id; /* WEB-022 比賽識別。 */
  VM_OPT.lv = vmLvChoices().includes(rules.lv) ? rules.lv : vmLevelAt(rules.lv) ? rules.lv : 3; VM_OPT.to = VM_OPT.to6 = [15, 20, 25].includes(rules.to) ? rules.to : 25; VM_OPT.sets = VM_OPT.sets2 = [1, 3, 5].includes(rules.bestOf) ? rules.bestOf : 1;
  VM_BOTS = rules.bots && typeof rules.bots === 'object' ? rules.bots : {}; VM_NOVICE = rules.lv === 1 && !vmIsPractice() && !Object.keys(VM_BOTS).length;
  VM_CUPTO = rules.cup === 1; }   // 12-22 盃賽才有暫停（伺服器給的規則）   // 2026-12-02 積分賽：AI 座位由伺服器的 AI 帳號坐（名字、各自的強度）   // sets2：2 對 2 開房用的局數（沒開房的 2 對 2 只打一局）
const practiceRoom = new URLSearchParams(location.search).has('practice');
function vmIsPractice() { return practiceRoom && !VS_AI; }   // 「跟電腦打」是一場正常的比賽（體力照練習不扣，見 staFree），只是不送戰績
const vmLvChoices = () => (vmIsPractice() ? [1, 2, 3, 4, 5] : VM_ROOM_LV);
const VM_OPT = { to: 7, lv: 2, mate: 3, mode: '2', role: 'OH', sets: 3, to6: 25 };
try { Object.assign(VM_OPT, JSON.parse(localStorage.getItem('vb.vmopt') || '{}')); } catch (e) { /* ignore */ }
if (!Number.isInteger(VM_OPT.lv) || !VM_LEVELS[VM_OPT.lv]) VM_OPT.lv = 2;   // 積分賽的小數強度不要留到練習選單
let VM_BOTS = {};   // AI 帳號：{ AI 代號: { name, lv } }（只有積分賽有，其他時候空的）
// 12-23 使用者「自訂要新增新手等級」：開房選「新手」（VM_NOVICE）、對面全是電腦時，真人的電腦隊友用球友（2 級，不然接不到球一樣贏不了），
//   對面電腦跟積分賽 500 分一樣再弱 0.3（a.rk，engine/ai-brain.js applyRookie）
let VM_NOVICE = false;
function vmNoviceEase() {   // 每次擺發球位置重算一次：真人中途離開、連回來也對
  if (!VM_NOVICE || VM.steer) return;   /* 正在教（VM.steer）：電腦要接得到、打得到，強度由教學管，教完下一次發球再照新手調（12-28「打一球」隊友每次都追不到舉球） */
  const man = VM.team.map((T) => T.some((id) => !VM.ai.has(id)));
  for (const a of VM.ai.values()) { const mine = man[a.team], foe = man[1 - a.team]; a.lv = mine && !foe ? 2 : 1; a.rk = foe && !mine ? 0.3 : 0; }
}
const vmLv = (a) => (a && a.lv != null && vmLevelAt(a.lv)) || VM_LEVELS[VM_OPT.lv] || VM_LEVELS[2];   // AI 帳號照自己的強度，其他 AI 隊友和對手同一級
const vmPro = (a) => !!vmLv(a).pro;
const vmProLv = () => !!VM_LEVELS[VM_OPT.lv]?.pro;
// 企聯：專職舉球員（AI）離舉球點太遠，就由離球最近的 AI 來舉（每個位置都會舉）；真人是舉球員就照舊
function vmProSetter(...a) { return aiEngine().vmProSetter(...a); }   /* B3：AI 在 engine/ai.js */
const vmMe = () => (NET.on ? NET.me : 'me');
const vmL = (x, z) => toLocalOf(VM.c, x, z);
const vmW = (lx, lz) => toWorldOf(VM.c, lx, lz);
const vmSide = (team) => (team === 0 ? VM.sg : -VM.sg);
function vmTeamOf(id) { return VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1; }
// 球的位置、速度換成球場座標
function vmBallL(b) { const [lx, lz] = vmL(b.m.position.x, b.m.position.z), r = (VM.c.rot * Math.PI) / 180; return { x: lx, y: b.m.position.y, z: lz, vx: b.v.x * Math.cos(r) - b.v.z * Math.sin(r), vy: b.v.y, vz: b.v.x * Math.sin(r) + b.v.z * Math.cos(r), g: 9.8 - (b.acc ? b.acc.y : 0) }; }   /* g＝這顆球實際往下掉多快（跳發上旋最高 26） */
// 12-16 使用者「2vs2發比較短的跳發 ai都接不到，這樣玩家可以洗分」：以前一律照 9.8 算，真人跳發下墜快（g 14～26），短跳發電腦以為會飛到後面、站在後面等 → 照球真正的下墜算
function vmPredL(B, y) { const a = -(B.g || 9.8) / 2, d = B.vy * B.vy - 4 * a * (B.y - y); if (d < 0) return null; const t = (-B.vy - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: B.x + B.vx * t, z: B.z + B.vz * t } : null; }
// 電腦球員可以走的範圍（2026-12-14 使用者：外圈木板、沙灘上電腦被限制住）：整個場地都能走，吃、回都是球場座標
//   球館：到牆邊為止，長椅、計分板、球車這些家具推出去（裁判台照以前不擋：繞標誌桿外救球要從旁邊過）；沙灘：海邊為止
function vmRoomClamp(lx, lz) {
  let [x, z] = vmW(lx, lz);
  for (const it of state.items) {
    const def = CAT[it.type]; if (!def || def.court || def.wall || def.ceiling || it.type === 'referee' || it.type === 'netwall' || mapHidden(it.type) || (it.h || def.h || 0) < 0.35) continue;
    const { w, d } = sizeOf(it), [u, v] = toLocalOf(it, x, z), hx = w / 2 + 0.26, hz = d / 2 + 0.26;
    if (Math.abs(u) < hx && Math.abs(v) < hz) [x, z] = hx - Math.abs(u) < hz - Math.abs(v) ? toWorldOf(it, Math.sign(u || 1) * hx, v) : toWorldOf(it, u, Math.sign(v || 1) * hz);
  }
  if (BALL_OPEN.on) return BALL_OPEN.wet ? vmL(clamp(x, -17, 17), clamp(z, -12, 12)) /* 水田：田埂和稻子不上去 */ : BALL_OPEN.sand ? vmL(clamp(x, -19, 19), clamp(z, -15.5, 13.8)) : vmL(...arenaClamp(x, z, 0.5));
  const B = hallBounds(); return vmL(clamp(x, B.x0 + 0.4, B.x1 - 0.4), clamp(z, B.z0 + 0.4, B.z1 - 0.4));
}
// 每個人在球場座標裡的位置
/* 12-22 接球輔助「按住接球＝喊我的」：真人按住接球（姿勢 19 站著接／3 蹲低接）就算要接這球，電腦隊友讓（engine/ai.js vmClaimFix）。用本來就送的姿勢，不多送訊息 */
function vmClaim(id) {
  if (!id || VM.ai.has(id)) return false;
  if (id === vmMe()) return !!(walk.recv && walk.recv.hold) && !walk.air;
  const p2 = NET.peers.get(id); return !!p2 && (p2.pose === 19 || p2.pose === 3) && !((p2.y || 0) > 0.1);
}
function vmPos(id) {
  if (VM.ai.has(id)) { const a = VM.ai.get(id); return { x: a.x, z: a.z }; }
  if (id === vmMe()) { const [x, z] = vmL(walk.x, walk.z); return { x, z }; }
  const p2 = NET.peers.get(id); if (p2) { const [x, z] = vmL(p2.x, p2.z); return { x, z }; }
  return null;
}
const vmName = (id) => (id === vmMe() ? '你' : VM.names[id] || (NET.peers.get(id) || {}).n || '隊友');
// ---- 開局
function vmOpenMenu(c) {
  if (TRIAL || VS_AI) return;   // 體驗場一頁一場，再打一場在結算面板
  if (ROOM) { roomReady(); return; }
  if (VM_OPT.mode === '6') vbWarmSeats(null, 6); else vbWarmMatch([['aiT', 0], ['ai1', 1], ['ai2', 1]]);   // 開選單時先準備電腦球員（12-12 開局卡頓）
  const ct = courtAt(walk.x, walk.z, true); if (!ct || ct.c.id !== c.id) { toast('站到排球場上再開打'); return; }
  if (VM_OPT.mode === '6') { vm6Menu(c, Math.sign(ct.lx) || 1); return; }
  const sg = Math.sign(ct.lx) || 1, onSide = (s2) => [...NET.peers.values()].filter((p2) => { const [lx, lz] = toLocalOf(c, p2.x, p2.z); return Math.sign(lx) === s2 && Math.abs(lx) < 12 && Math.abs(lz) < 7; });
  const mates = onSide(sg), opps = onSide(-sg).slice(0, 2);
  VM.menu = { c, sg, mate: mates[0] || null, opps };
  const oppTxt = opps.length ? `${opps.map((q) => esc(q.n)).join('＋')}${opps.length < 2 ? '＋AI' : ''}` : 'AI 隊', m = $('rk-menu');
  m.innerHTML = `<div class="rk-box"><h3>2 對 2 沙排</h3>
    <div class="rk-seg"><button type="button" data-vmmode="2" aria-pressed="true">2 對 2 沙排</button><button type="button" data-vmmode="6">6 對 6 室內</button></div>
    <p class="rk-sub">${NET.on ? `你這半場：<b style="color:#fff">你${mates[0] ? '、' + esc(mates[0].n) : ''}</b>　對面半場：<b style="color:#fff">${opps.length ? opps.map((q) => esc(q.n)).join('、') : '沒有人'}</b>` : '要跟朋友打：先開「多人連線」、進同一個房間，隊友站你這半場、對手站對面半場，再按一次這個按鈕'}</p>
    <p class="rk-sub">打到幾分</p><div class="rk-seg">${[7, 11, 15, 21, 25].map((n) => `<button type="button" data-vmto="${n}" aria-pressed="${VM_OPT.to === n}">${n} 分</button>`).join('')}</div>
    <p class="rk-sub">AI 強度（隊友和對手一樣）</p><div class="rk-seg">${vmLvChoices().map((k) => `<button type="button" data-vmlv="${k}" aria-pressed="${VM_OPT.lv === k}">${VM_LEVELS[k].name}</button>`).join('')}</div>
    <div class="rk-btns">${mates[0] || opps.length ? `<button type="button" class="primary" data-vm="go">開始：你＋${mates[0] ? esc(mates[0].n) : 'AI'} 對 ${oppTxt}</button>` : ''}<button type="button"${mates[0] || opps.length ? '' : ' class="primary"'} data-vm="goai">開始：你＋AI 對 AI 隊</button><button type="button" data-vm="sta">體力設定</button><button type="button" data-vm="close">取消</button></div></div>`;
  m.hidden = false; unlockMouse();
}
function vmStart(c, sg, mateId, opps = [], seats = null) {
  globalThis.VBTutorial?.stop();
  if (VM.npc || VB.npc) vbNpcToggle();
  vmStop(true);
  STA.v = 1; STA.lock = false;
  Object.assign(VM, { on: true, host: true, hostId: vmMe(), srvDone: false, brk: null, six: false, c, sg, to: VM_OPT.to, bestOf: VM_OPT.sets2 || 1, sets: [0, 0], setLog: [], setNo: 1, firstSrv: 0, sc: [0, 0], call: null, phase: 'idle', srvTeam: 0, srvIdx: [0, 0], ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, srvSeq: 0, names: {} });
  VM.team = [[vmMe(), mateId || 'aiT'], [opps[0] || 'ai1', opps[1] || 'ai2']];
  const used = new Set([myChar()]); VM.role = {}; VM.chars = {};
  for (const id of ['aiT', 'ai1', 'ai2']) VM.chars[id] = vmPickChar(used);
  if (!mateId) vmMkAi('aiT', 0, 'AI 隊友', '#30A46C', VM.chars.aiT);
  if (!opps[0]) vmMkAi('ai1', 1, 'AI 對手', '#E5484D', VM.chars.ai1); if (!opps[1]) vmMkAi('ai2', 1, 'AI 對手', '#F76B15', VM.chars.ai2);
  for (const id of [mateId, ...opps]) if (id) VM.names[id] = (NET.peers.get(id) || {}).n || '球友';
  if (seats) {
    for (const a of VM.ai.values()) { vmAiDrop(a); } VM.ai.clear(); VM.names = {};
    VM.team = seats.map((row,t) => row.map((id,k) => id || `ai${t}${k}`));
    for (const t of [0,1]) for (const [k,id] of VM.team[t].entries()) {
      if (/^ai/.test(id)) vmMkAi(id,t,'AI',t===0?'#30A46C':'#E5484D',null);
      else VM.names[id] = id === vmMe() ? NET.name : NET.peers.get(id)?.n || '球友';
      const a = VM.ai.get(id); if (a) { const sd = sg*(t===0?1:-1); a.x = sd*6; a.z = sd*(k===0?2.1:-2.1); }   /* 1 號位＝面向網子的左手邊（跟選位畫面、真人開場站位一樣；以前左隊的 AI 左右顛倒，會跑去站真人的位置） */
    }
  }
  VM.cupTo = typeof VM_CUPTO !== 'undefined' && VM_CUPTO; VM.toN = [0, 0]; VM.toQ = null; VM.toSet = VM.setNo; VM.toC = null; VM.toQc = null;   // 12-22 盃賽暫停（13-z-set-break.js）
  VM.startData = { e: 'start', ts: VB.ts, c: c.id, sg, team: VM.team, names: { ...VM.names, [vmMe()]: NET.name }, chars: VM.chars, bids: vmBotBids(), to: VM.to, cw: [c.x, c.z, c.rot], stacfg: STA_CFG, ...(VM.cupTo ? { cupTo: 1 } : {}) };
  if (NET.on && globalThis.VBMatchSync) vmWireInit(true);
  if (NET.on) NET.tx.publish('vm', VM.startData);
  $('rk-menu').hidden = true; $('vm-hud').hidden = false; $('walk-ui').classList.add('vm');
  VM.firstServePending = true;
  vmSetupServe();
  /* 12-07 介面改版：開賽「先到幾分・對手」計分板上已經有，不另外跳字蓋住裁判訊息 */
}
// 12-14 使用者：同名字的電腦，大廳、載入畫面跟場上長得不一樣 → 開賽資料帶 AI 帳號（伺服器才知道），網頁照帳號做外觀
function vmBotBids() { const o = {}; for (const id of VM.ai.keys()) if (typeof VM_BOTS[id]?.bid === 'string') o[id] = VM_BOTS[id].bid; return Object.keys(o).length ? o : undefined; }
function vmPickChar(used) {
  const code = aiLook(used.size); used.add(code); return code;
}
// 2026-12-09 使用者：要看得出是電腦；12-24「不要放那個emoji」→ 名牌寫 AI。名字本來就是「AI」「AI 隊友」「AI・舉球」的不重複加（真人暱稱剛好 AI 開頭、由電腦代打的照樣加）
function vmBotTag(name) { return /^AI($|[・ ])/.test(name) ? name : `AI・${name}`; }
function vmMkAi(id, team, name, color, ch, opt) {
  const bot = vmIsPractice() ? null : VM_BOTS[id]; if (bot && typeof bot.name === 'string') name = bot.name.slice(0, 16);
  if (!opt?.keep) ch = aiLook(bot && typeof bot.bid === 'string' ? bot.bid : id); VM.chars[id] = ch;   // 積分賽：外觀照 AI 帳號（跟排隊畫面一樣）；opt.keep＝真人斷線由電腦代打，用他自己的角色（12-11）
  const av = (!opt && vbWarmTake(id, ch, team)) || makeAvatar(color, ch, team, opt?.keep ? tjOk(opt.tj) : undefined, true), el = document.createElement('div'); el.className = 'mp-tag'; setTagText(el, vmBotTag(name));
  const tag = new CSS2DObject(el); tag.position.set(0, 2.05, 0); av.g.add(tag); scene.add(av.g);
  const side = vmSide(team), a = { id, team, name, color, ch, av, tag, x: side * 6, z: id === 'ai2' ? -2 : 2, vx: 0, vz: 0, y: 0, vy: 0, pose: 0, swingT: 0, reactAt: 0, tx: side * 6, tz: 0 };
  if (bot && Number.isFinite(bot.lv)) a.lv = Math.max(0.6, Math.min(5, bot.lv));
  VM.ai.set(id, a); VM.names[id] = name; return a;
}
/* 電腦球員下場：人、名牌、他拋到一半的球一起收（以前漏了球：拋球那 1 秒剛好換回真人或重新開賽，球就永遠停在半空中） */
function vmAiDrop(a) { vmFxDrop(a.av.g); a.tag.element?.remove?.(); a._toss?.removeFromParent(); }
function vmStop(silent) {
  if (!silent && ROOM) { if (ROOM.isHost && !netRanked()) ROOM.end(); return; }   /* 積分賽由伺服器打到完，不能由房主結束 */
  VM.netPaused = false;
  if (!VM.on) return;
  if (VM.watchBall) { VM.watchBall.m.removeFromParent(); const i = balls.indexOf(VM.watchBall); if (i >= 0) balls.splice(i, 1); }
  vmMissClear(); VM.wire = null;
  VM.watchFrames = null; VM.watchBall = null; VM.watchOffset = null;
  vbTrailClear();
  if (VM.host && NET.on && !silent) NET.tx.publish('vm', { e: 'end' });
  for (const a of VM.ai.values()) { vmAiDrop(a); }
  VM.ai.clear(); VM.on = false; VM.host = false; VM.phase = 'idle'; VM.six = false; peerTagsAll();
  vmStaRings();   /* 12-25 使用者「地上會留著體力圈但比賽已經結束了」：比賽一停就沒有每一格的更新，要在這裡收（每種結束都會走到這裡） */
  $('vm-hud').hidden = true; $('walk-ui').classList.remove('vm');
  if (!$('rk-menu').hidden && $('rk-menu').querySelector('[data-vm]')) $('rk-menu').hidden = true;
}
// ---- 發球：贏球的那一隊發；同一隊兩個人輪流（每次拿回發球權換人）
function vmServer() { const t = VM.srvTeam; return VM.six ? VM.rot[t][0] : VM.team[t][VM.srvIdx[t] % 2]; }
function vmSetupServe() {
  VM.phase = 'serve'; VM.ball = null; VM.ext = null; VM.foul = null; VM.touch = { team: -1, n: 0, last: null }; VM.poss = [null, null]; VM.srvSeq++; VM.tossOv = null;
  if (VM.wire) { VM.wire.order.reset(VM.srvSeq); VM.wire.history = []; VM.wire.event = null; VM.wire.dirty = true; }
  const whistleDelay = VM.firstServePending ? 10500 : 2500; VM.firstServePending = false;
  vmNoviceEase(); vmClearBalls(); if (vmServer() !== vmMe()) vmDropHeld(); vbTrailClear(); VM.whT = performance.now() + whistleDelay; VM.srvDl = VM.whT + 8000; VM.whDone = false; VM.cdN = null; VM.srvWait = null; VM.srvResend = performance.now();   // 第一球等 10.5 秒，之後每球照一般發球節奏
  const srv = vmServer(), s = vmSide(VM.srvTeam);
  VM.serveAt = VM.t + whistleDelay / 1000 + 0.5 + gameRandom() * 1.6;   // AI：吹哨後 0.5～2 秒發
  // AI 先站位：發球的人在底線後，其他人在自己半場
  for (const a of VM.ai.values()) {
    const sd = vmSide(a.team); a.blk = null;
    if (VM.six) { const f = vm6Spot(a.team, a.id, 'serve'); a.tx = f.x; a.tz = f.z; if (Math.hypot(a.x - f.x, a.z - f.z) > 5) { a.x = f.x; a.z = f.z; } continue; }   // 6 對 6：發球隊照號位、接發球隊排接發球陣型
    if (a.id === srv) { a.tx = sd * 9.8; a.tz = -sd * 1.0; }
    else if (a.team === VM.srvTeam) { a.tx = sd * 1.5; a.tz = sd * 1.2; }   // 發球員的隊友＝2 號位（左邊）：站網前偏左準備攔網（2 對 2 分工）
    else {   // 接發球照輪轉（2026-12-02 使用者）：1 號位（上次發球的人）站右邊、2 號位（拿回發球權後換他發）站左邊；面向網子右邊＝-sd 的 z
      const k = VM.team[a.team].indexOf(a.id), one = k === VM.srvIdx[a.team] % 2;
      a.tx = sd * 6.2; a.tz = sd * (one ? -2.1 : 2.1);
    }
  }
  vmSay(`輪到 ${vmName(srv)} 發球${VM.ai.has(srv) || !window.VBTutorial?.active ? '' : srv === vmMe() ? '：拿著球按滑鼠左鍵' : ''}`, 'srv', 3200);   /* 12-07 操作說明只在新手教學顯示 */
  if (VM.six) vm6PlaceHumans(srv);
  if (srv === vmMe()) vmPrepServe(s);
  else if (!VM.ai.has(srv) && NET.on) NET.tx.publish('vm', { e: 'serve', id: srv, seq: VM.srvSeq, s });
  vmBroadcast(true);
}
// 比賽中只有一顆比賽球：開打、每次換發球時，手上拿著的球一律收掉（輪到自己發球的那顆除外）
function vmDropHeld() { if (walk.hold) { camera.remove(walk.hold); walk.hold = null; VM.dropAt = performance.now(); } for (const s of [walk.jserve, walk.serve]) if (s && s.ball && !s.hit) { ballsGroup.remove(s.ball); hands.visible = false; pose = 'hold'; }   /* 12-09：拋到一半換局，拋起來的球一起收掉（以前會卡在半空中） */ walk.jserve = null; walk.serve = null; walk.tossChg = null;   /* 蓄力條每一格自己會收（vbAimRing）；這裡別呼叫畫面的東西，伺服器版也會跑這段 */ if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; } }
// 自己要發球：站到底線後、手上給一顆球
function vmClearBalls() { for (const b of balls) ballsGroup.remove(b.m); balls.length = 0; VB.setSpot = null; VB.target = null; }
// 發球的哨音和 8 秒：主機吹哨（大家都聽得到）；真人發球員 8 秒（連線多給 1.5 秒傳送時間）還沒把球發出去＝發球失誤
function vmServeClock() {
  const now = performance.now(), srv = vmServer();
  if (!VM.whDone && now >= VM.whT) { VM.whDone = true; vmWhistle(); if (NET.on) NET.tx.publish('vm', { e: 'whistle', seq: VM.srvSeq }); }
  if (!VM.whDone || VM.ai.has(srv)) return;
  const p2 = NET.peers.get(srv), busy = srv === vmMe() ? !!(walk.serve || walk.jserve || (walk.tossChg && walk.hold)) : !!(p2 && p2.tossing);   // 已經拋球了（自己、或連線的人正在拋）
  /* 12-09 使用者：輪到 CYRUS 發球卻沒拿到球、被判 8 秒 →「沒確定拿到球就不開始讀秒」＋「沒拿到球要補發」
     連線的真人：他回報手上有球（st.b）或剛拋過球，才開始算 8 秒；還沒有就把期限往後推、每 2 秒重送一次「換你發球」；等 30 秒都沒有才判 */
  if (srv !== vmMe()) {   /* 12-10：斷線中（p2 不在）也等：紀錄裡重新連線 61/76 次發生在發球階段，伺服器以前不會補送「換你發球」 */
    const has = !!(busy || p2?.hasBall || now - (p2?.tossAt || -1e9) < 3000);
    if (has) VM.srvWait = null;
    else {
      if (VM.srvWait == null) VM.srvWait = now;
      if (now - VM.srvWait < 30000) {
        VM.srvDl = Math.max(VM.srvDl, now + 8000);
        if (NET.on && now - (VM.srvResend || 0) > 2000) { VM.srvResend = now; NET.tx.publish('vm', { e: 'serve', id: srv, seq: VM.srvSeq, s: vmSide(VM.srvTeam), again: 1 }); }
      }
    }
  }
  if (!busy && now > VM.srvDl + (srv === vmMe() ? 0 : 1500)) { const team = vmTeamOf(srv); VM.phase = 'rally'; VM.touch = { team, n: 3, last: srv, serve: true }; vmDropHeld(); vmPoint(1 - team, `發球超過 8 秒（${vmName(srv)}）`, undefined, srv); }
}
function vmWhistle() {
  const now = performance.now(); VM.whT = Math.min(VM.whT ?? now, now); VM.srvDl = now + 8000; VM.cdN = null;
  sfx('whistle1', 1); vbAudioEvent('serve');
}
// 輪到你發球時：吹哨後在計分板上倒數 8 秒
function vmServeHint() {
  const el = $('vm-cd'); if (!el) return;
  const me = vmMe(), mine = !VM.netPaused && VM.on && VM.phase === 'serve' && (VM.host ? vmServer() === me : VM.srvId === me) && !walk.serve && !walk.jserve, now = performance.now();
  /* 12-07 使用者：倒數不要另外一塊 → 寫在計分板發球那隊的 🏐 旁邊（data-cd，樣式在 style.css） */
  el.hidden = true;
  const cd = mine && now >= VM.whT ? String(Math.max(0, Math.ceil((VM.srvDl - now) / 1000))) : '', hurry = cd && VM.srvDl - now < 3000;
  for (const id of ['vm-a', 'vm-b']) { const s2 = $(id), v = s2.classList.contains('srv') ? cd : ''; if ((s2.dataset.cd || '') !== v) { if (v) s2.dataset.cd = v; else delete s2.dataset.cd; } s2.classList.toggle('hurry', !!(v && hurry)); }
}
// 拿著球按發球：吹哨前、超過 8 秒都不行
function vmServeOK() {
  if (VM.netPaused) { vmSrvNo('pause'); toast('比賽暫停中，等待連線恢復', 1000); return false; }
  if (!VM.on) return true;
  if (VM.phase !== 'serve') { toast('還沒輪到發球', 1000); return false; }
  const now = performance.now();
  if (!(now >= VM.whT)) { vmSrvNo('whistle'); toast('等裁判吹哨才能發球', 1100); return false; }
  if (now > VM.srvDl) { vmSrvNo('late'); toast('超過 8 秒了：發球失誤', 1200); return false; }
  return true;
}
// 2 對 2 每一球開始：真人也自動回到自己的位置（12-14 使用者：死球換人發球不會自動重置位置。以前只有發球的人和電腦會被排好，6 對 6 才有排真人）
//   每個人自己的畫面自己排（單機、房間、積分賽都一樣，不用伺服器通知）；站法跟電腦同一套（vmSetupServe）：發球隊友＝網前偏左，接發球＝上次發球的站右後、另一位左後
const VM2H = { key: '', last: [null, null] };
function vm2Home() {
  if (!VM.on) { VM2H.key = ''; VM2H.last = [null, null]; return; }
  if (VM.phase !== 'serve' || VM.six || !VM.c || window.VBTutorial?.active) return;
  const srv = VM.host ? vmServer() : VM.srvId, st = srv ? vmTeamOf(srv) : -1, key = [srv, VM.sc, VM.sets].join(); if (st < 0 || key === VM2H.key) return;
  VM2H.key = key; VM2H.last[st] = srv;
  const me = vmMe(), t = vmTeamOf(me); if (t < 0 || me === srv || VM.team[t].length !== 2) return;
  vm2HomeGo(me, t, st);
}
function vm2HomeGo(me, t, st) {
  if (emoLater(() => vm2HomeGo(me, t, st))) return;   /* 正在做動作：做完再站回去 */
  const s = vmSide(t), one = VM.host ? VM.team[t][VM.srvIdx[t] % 2] === me : VM2H.last[t] ? VM2H.last[t] === me : VM.team[t][0] === me, [lx, lz] = t === st ? [s * 1.5, s * 1.2] : [s * 6.2, s * (one ? -2.1 : 2.1)];
  vbClearAir(); walk.dive = null; walk.down = 0; walk.slideV = null; walk.rollV = null; walk.bodyYaw = null; walk.vel = [0, 0]; walk.target = null;
  [walk.x, walk.z] = vmW(lx, lz); const [ax, az] = vmW(0, lz); walk.yaw = Math.atan2(-(ax - walk.x), -(az - walk.z)); walk.pitch = 0.05;
}
// 12-23 使用者「發球預設要在後面一點，現在站在線前面拋起來甚至沒空間助跑跳發」：以前離網 9.8 m（底線後 0.8 m），高拋落在身前約 3 m，
//   要往前跑 2.2～2.4 m 才起跳得到，跑 0.7 m 就被底線擋住 → 退到底線後 2.5 m（站著發的球速會自己補夠，不會變短）
function vmPrepServe(s = VM.sg) {
  emoServeFree();   /* 12-23 使用者「下一個要發球的人不會因為做動作而被拉在原地或閃現過去、不能發球」：動作全部收掉（以前只收浪子踢） */
  if (!VM.host) { VM.phase = 'serve'; VM.srvId = NET.me; VM.whT = Infinity; VM.srvDl = Infinity; }   // 連線：通知先到、狀態後到也沒關係（不會把等一下發出去的球當成上一球清掉）；等主機吹哨
  if (walk.jserve && walk.jserve.ball && !walk.jserve.hit) ballsGroup.remove(walk.jserve.ball);   // 上一個還沒打完的拋球收掉
  walk.jserve = null; walk.serve = null; walk.charge = null; walk.chargeArm = null;
  if (walk.hold) { camera.remove(walk.hold); walk.hold = null; }
  const [x, z] = vmW(s * 11.5, -s * 1.0); walk.x = x; walk.z = z; vbClearAir();
  const [ax, az] = vmW(0, 0); walk.yaw = Math.atan2(-(ax - x), -(az - z)); walk.pitch = -0.21;   /* 12-23 一站好就是看得到落點圈的角度（同 vbServeView），不用再慢慢往下轉 */
  VM.grabOK = true; grabBall(); VM.grabOK = false;
}
function vmAiServe(...a) { return aiEngine().vmAiServe(...a); }   /* B3：AI 在 engine/ai.js */
// ---- 觸球紀錄（只有開局的人判）
// 犯規提示文字（引擎只回代碼）
const FAULT_TEXT = {
  backBlock: n => `後排攔網犯規（${n}在後排）`,
  backAttack: n => `後排攻擊犯規（${n}在後排，要在 3 公尺線後起跳）`,
  serveBlock: n => `攔網發球犯規（${n}攔了發球）`,
  serveAttack: n => `攻擊發球犯規（${n}在前區把高過網的發球直接打回去）`,
  double: n => `連擊（${n} 連續碰兩次）`,
  four: () => '四次擊球（一隊最多碰三次）',
  held: n => `持球（${n}舉球時球在手上停太久）`,
  setDouble: n => `連擊（${n}舉球兩手沒同時碰到）`,
  extTouch: n => `妨礙救球（對方從標誌桿外側救球時，${n}碰到球）`,
  netReturn: n => `觸網（${n}把對方攻擊過來的球直接扣回去，只能攔網）`,
};
function vmOnTouch(b, id, kind) {
  b.blkT = kind === 'block' ? performance.now() : 0;   /* 12-07：攔網碰過的球，落點提示放寬（vbAssist） */
  if (b.langzi || kind === 'kick') return; /* WEB-022 裝飾球不計比賽事件。 */
  if (!VM.on || !VM.host) return;
  const team = vmTeamOf(id); if (team < 0 || kind === 'throw') return;
  // 只有比賽球算：發球階段只認輪到的人發出去的那一下；開打之後別顆球（有人手上本來拿著的、場外的）碰到、落地都不算
  if (!touchCounts(VM, id, kind, VM.phase === 'serve' ? vmServer() : null)) return;   /* B2：規則判定在 engine/rules.js */
  VM.steer?.(b, id, kind);   // 體驗場教學：電腦這一下的球改送到要教的地方
  VM.freeHit?.(id, kind);   // 體驗場教完或跳過後，自己第一次碰到球（13-z-trial-teach.js）
  if (VM.wire) {
    VM.wire.dirty = true; VM.wire.hitAt = performance.now();   /* 這一下什麼時候碰的（退掉別人的碰球時記差多少，host.mjs debugClaim） */
    // 2026-12-02 使用者：聽不到別人接球——電腦碰球以前只改上一個事件的 actor（序號沒變，大家當成已經播過），改成給一個新事件（n 區分，不動 seq）
    if (VM.ai.has(id)) VM.wire.event = { seq: VM.wire.order.seq, n: (VM.wire.touchN = (VM.wire.touchN || 0) + 1), actor: id, kind, quality: 0.85, p: [b.m.position.x, b.m.position.y, b.m.position.z] };
    else if (VM.wire.event) VM.wire.event.actor = id;
  }
  vmPerfTouch(id, kind, b);   // WEB-010 戰績
  if (VM.pointLog) vmPLogTouch(id, kind, b);   // 12-22 詳細對戰紀錄：每次碰球記一下站位（只有伺服器裁判）
  if (typeof hlTouch === 'function') hlTouch(id, kind, b.v ? b.v.length() : 0);   // 精華剪輯：誰、什麼時候碰球
  if (VM.phase === 'rally' && VM.ball && balls.includes(VM.ball) && b !== VM.ball) return;
  VM.ball = b; b.spike = null; b.floorHit = null; if (kind !== 'block') b.blkDone = false;
  // 引擎要的事實：後排與否、擊球點高過網沒、起跳點、球離中線多遠（位置都在遊戲這邊算）
  const fact = { team, id, kind, setFault: b.setFault || null };
  const simMate = VM.phase === 'rally' && typeof vmSimMate === 'function' ? vmSimMate(id, kind, b.m.position) : null; if (simMate) fact.with = simMate;   // 隊友同時碰到：算一下（12-17 使用者「算一顆」），球照樣噴
  if (VM.ext) fact.ownSide = vmL(b.m.position.x, b.m.position.z)[0] * vmSide(team) > 0;
  if (VM.phase === 'rally') {
    const attack = kind === 'spike' || kind === 'tip' || kind === 'hit';
    fact.aboveNet = attack && b.m.position.y > NETS[state.net].h + BALL_R;   /* 跟以前一樣：只有攻擊才需要看網高、球的位置 */
    if (fact.aboveNet) fact.ballX = vmL(b.m.position.x, b.m.position.z)[0];
    if (VM.six) {
      const k6 = vm6Idx(id); fact.back = vmSmallCount() ? !vm6Front(id) : k6 === 0 || k6 >= 4;
      if (fact.back && attack && fact.aboveNet) {
        const ai = VM.ai.get(id);
        const exact = ai ? ((ai.y > 0 || ai.vy > 0) && ai.jp ? [ai.jp.x, ai.jp.z] : vmW(ai.x, ai.z)) : id === vmMe() ? (walk.air && walk.air.x0 != null ? [walk.air.x0, walk.air.z0] : null) : b.jump0;   // 起跳點（自己的、或連線的人隨擊球訊息送來的）
        const q = exact ? { x: vmL(exact[0], exact[1])[0] } : VM.ai.has(id) ? null : vmPos(id);
        fact.jumpX = q ? q.x : null; fact.exactJump = !!exact;
      }
    }
  }
  const res = judgeTouch(VM, fact);
  if (res.serveStart) {   // 發球那一下：對方要接，自己這隊不能再碰
    VM.poss = [null, null];
    if (VM.six) { const ov = vm6ServeOverlap(); if (ov) vmPoint(1 - ov.team, ov.why, undefined, null); }
    return;
  }
  if (res.ignored) return;
  if (res.setFaultUsed) b.setFault = null;
  if (res.sim && typeof toast === 'function') toast(`${vmName(id)}和${vmName(simMate)}同時碰球`, 1400);
  if (res.sim && typeof emoBubble === 'function') { emoBubble(id, 'both'); emoBubble(simMate, 'both'); }   /* 12-11：兩個人頭上都跳 🤝（不分先後，下一球誰接都可以） */
  if (res.fault) { vmPoint(1 - team, FAULT_TEXT[res.fault](vmName(id))); return; }
  const block = res.block;
  if (block) { VM.poss[team] = null; if (res.sameTeamBlock) return; }
  if (!block && VM.six) {   // 6 對 6：第一球誰接都好，舉球員（他接了就換舉對／前排的人）舉；舉出去的球照落點找攻擊手
    let P = VM.poss[team]; if (!P) P = VM.poss[team] = { stage: 0, passer: id, setter: null, attacker: null };
    if (VM.touch.n === 1) { P.passer = id; P.setter = vm6SetterFor(team, id); P.attacker = null; } else if (VM.touch.n === 2) { P.setter = id; P.attacker = vm6AttackerFor(team, b, id); if (kind === 'set' && !VM.ai.has(id) && !P.qkJ && VM.ai.has(P.attacker) && VM.role?.[P.attacker] === 'MB') { const tp = vmPredL(vmBallL(b), 2.95); if (tp && tp.t > 1 && Math.abs(tp.z) < 1.4) P.td = true; } }   /* 真人把 3 號位舉高給電腦中間手＝打時間差（以前只有輪盤、而且自己是房主才有） */
    P.stage = VM.touch.n;
  } else if (!block) {
    const mate = VM.team[team].find((x) => x !== id); let P = VM.poss[team]; if (!P) P = VM.poss[team] = { stage: 0, passer: id, setter: mate, attacker: id };
    if (VM.touch.n === 1) { P.passer = id; P.setter = mate; P.attacker = id; } else if (VM.touch.n === 2) { P.setter = id; P.attacker = mate; }   // 兩人同時碰只算一下（12-17），照一般順序
    P.stage = VM.touch.n;
  }
  if (!block && VM.touch.team === team && VM.touch.n === 1 && kind !== 'spike' && kind !== 'tip' && kind !== 'hit') vmGrade(team, b, id);
  if (NET.on) NET.forceSt = true;
}
// 第一球（接發、防守）的到位等級：看球會掉到舉球高度（2.3 m）的地方離舉球區多遠
//   A 到位（1.2 m 內：什麼都能打）、B 半到位（3 m 內：不能打快攻、後排攻擊）、C 不到位（更遠、出界、直接回對面：只能舉高球修正）
function vmGrade(team, b, id) {
  const sd = vmSide(team), B = vmBallL(b), p = vmPredL(B, 2.3) || vmPredL(B, 1.0) || vmPredL(B, BALL_R);
  let g = 'C', why = '';
  if (!p || Math.sign(p.x) !== sd) why = '直接回對面';
  else if (Math.abs(p.x) > 9.2 || Math.abs(p.z) > 4.7) why = '出界';
  else { const zz = VM.six ? -0.9 : clamp(p.z / sd, -2, 2), dd = Math.hypot(Math.abs(p.x) - 1.8, p.z / sd - zz); g = dd < 1.2 ? 'A' : dd < 3 ? 'B' : 'C'; }
  const P = VM.poss[team]; if (P) { P.grade = g; P.fix = g === 'C'; }
  VM.grade = { s: (VM.grade ? VM.grade.s : 0) + 1, team, g, why };
  if (id && g !== 'C' && !VM.noScore && (MREC.id || vmIsPractice())) mrecPf(id)[g === 'A' ? 'ra' : 'rb']++;
  vmGradeShow(VM.grade);
  if (P && g !== 'A' && p && Math.sign(p.x) === sd) vmFixSetter(team, P, p, id);
}
function vmGradeShow(G) {
  const el = $('vm-grade'); if (!el || !G) return;
  const mine = VM.team[G.team] && VM.team[G.team].includes(vmMe());
  el.textContent = `${mine ? '我方' : '對方'}接球 ${G.g} ${{ A: '到位', B: '半到位', C: '不到位' }[G.g]}${G.why ? `（${G.why}）` : ''}`; el.dataset.g = G.g; el.hidden = false;
  clearTimeout(VM.gradeT); VM.gradeT = setTimeout(() => { el.hidden = true; }, 1800);
}
// 不到位的球：AI 舉球員追得到就跑過去修正；追不到就換最近、追得到的 AI 隊友（接第一球的人不行）用下手舉高球（真人舉球員自己跑）
function vmFixSetter(...a) { return aiEngine().vmFixSetter(...a); }   /* B3：AI 在 engine/ai.js */
// 得分精華（WEB-025）：有人打出得分時，下一球等這麼久再擺發球位置（之後 2.5 秒吹哨）。重播一般在 6.6～7.9 秒播完回到現場，
//   所以播完後約 2～3 秒就吹哨；重播太長還沒播完時（只剩落地後的畫面），擺發球位置會直接把它收掉。伺服器裁判也用同一個數字
// 12-07 TAB 戰績板：每人 [攻擊得分, 助攻, 失誤]，只送有數字的人（跟得分訊息一起送，伺服器裁判也用同一段）
function tabPack() { const o = {}; for (const [id, P] of Object.entries(MREC.pf || {})) if (P.k || P.as || P.e) o[id] = [P.k | 0, P.as | 0, P.e | 0]; return o; }
function vmPoint(win, why, how, who) {   // who＝犯規的人（不一定是最後碰球的人）；null＝誰都不算
  // how：'land' 球落地、'cross' 球過網犯規／標誌桿；沒有＝人的犯規（戰績要分開算）
  if (VM.phase !== 'rally') return;
  const L = VM.hlLast; VM.hlLast = null;   // 得分精華：最後碰球的是得分這一隊＝他打出這一分；對手失誤送分＝null（不重播）
  const by = L && L.team === win ? L.id : null, byK = by ? L.kind : undefined;
  if (VM.pointLog) vmPLogPoint(win, why, how, who, L, by);   // 12-22 詳細對戰紀錄（why＝一進來的原始說明，後面加的「拿下第幾局」不算）
  if (!VM.noScore) vmPerfPoint(win, how, who);   // WEB-010 戰績（教的球不記）
  const r = scorePoint(VM, win);   /* B2：比分、發球權、局數、換場判定在 engine/rules.js */
  if (VM.noScore) VM.sc = [0, 0];   /* 第一場教的那幾球不算分（交接/新手教學重做_1227.md 第 2 項）；教完從 0：0 打，見 13-z-trial-teach.js teachEnd */
  vbAudioEvent('point', win, why, by, byK);   // 哨音（一般／局末長哨／結束）＋觀眾＋DJ（11-z-ambience.js）
  if (r.sideOut) { if (VM.six) vm6Rotate(win); else VM.srvIdx[win]++; }   // 拿回發球權：6 對 6 要輪轉
  let fn = vmSetupServe;
  if (r.setWon) { why += `・${vmTeamLabel(win)}拿下第 ${VM.setNo} 局（局數 ${VM.sets[0]}：${VM.sets[1]}）`; (VM.setLog || (VM.setLog = [])).push([...VM.sc]); }   // 每局比分：結算面板列出來
  if (r.next === 'over') fn = () => vmOver();
  else if (r.next === 'nextSet') { const nx = VM.six ? vm6NextSet : vm2NextSet; fn = () => vmBreakStart(nx); }   /* 12-21 局間休息 30 秒（13-z-set-break.js） */
  else if (r.next === 'swap') fn = () => { vm6Swap(); vmSetupServe(); vmSay('決勝局 8 分換場', 'srv', 2200); };
  vmSay(vmPointMsg(win, why), VM.team[win].includes(vmMe()) ? 'gold' : 'warn', 3000);
  VM.next = { at: VM.t + (VM.noScore ? 2 : by ? 9 + HL_GAP : 3.2), fn, ...(r.next === 'nextSet' || r.next === 'over' ? { end: 1 } : {}) };   // 長等待只給第一球；每一分後恢復一般發球節奏（end：整局打完，不用暫停）
  /* 12-16 使用者「落地到下一球的時間可能變成3秒之類的（不含精華影片）」：精華播完回到現場再給 HL_GAP 秒（可以擊掌）才擺發球位置 */
  /* 12-16 使用者：有精華的球多等（播到球落地＋第一人稱，約 9 秒），所有真人都按跳過就直接發（vmHlSkip） */
  /* 12-30 教的球（noScore）不播重播、死球 2 秒：使用者選「少等一點」，教學 163 秒裡約 119 秒在等 */
  VM.hlWait = by && !VM.noScore ? { next: VM.next, s: new Set() } : null;
  const land = VM.land; VM.land = null;
  vmBroadcast(true, null, { win, why, by, k: byK, sb: tabPack(), ...(land ? { fl: land } : {}) });   // by／k／sb（TAB 戰績板）跟著原本的得分訊息走，不多送訊息
  if (typeof hlOnPoint === 'function') hlOnPoint(win, why, by, byK);
}
/* 12-22 詳細對戰紀錄（帳號經濟線；使用者 12-22「站位版」「開始做」）：伺服器裁判每一分記一筆，只放伺服器記憶體（MatchHost.pointLog，host.mjs 開賽時建 VM.pointLog），不廣播給玩家。
   網頁版房主沒有 VM.pointLog，不記。座標＝球場本地公尺（跟 vmBallL 一樣：x 沿長邊、網在 0；z 沿短邊），一位小數。
   一筆：{ set, w 得分隊, why, how?('land'|'cross'，沒有＝人的犯規), kind 得分隊最後一下的動作, by 得分的人, who 犯規的人, hit 最後一下碰球位置, land 得分當下球的位置, pos {id:[x,z]} 最後一下碰球那一瞬間（沒碰球＝得分當下）, atk? 攔網得分時被攔的攻擊手 } */
const vmR1 = (v) => Math.round(v * 10) / 10;
function vmPLogPos() { const o = {}; for (const id of VM.team.flat()) { if (!id) continue; const q = vmPos(id); if (q) o[id] = [vmR1(q.x), vmR1(q.z)]; } return o; }
function vmPLogTouch(id, kind, b) {
  const [x, z] = vmL(b.m.position.x, b.m.position.z), P = VM.pSnap, team = vmTeamOf(id);
  const atk = kind !== 'block' || !P ? null : P.kind === 'block' ? P.atk : P.team !== team && ['spike', 'tip', 'hit'].includes(P.kind) ? P.id : null;   // 兩個人一起攔：被攔的攻擊手照傳下去
  VM.pSnap = { id, kind, team, hit: [vmR1(x), vmR1(z)], pos: vmPLogPos(), atk };
}
function vmPLogPoint(win, why, how, who, L, by) {
  const S = VM.pSnap; VM.pSnap = null; if (VM.pointLog.length >= 400) return;
  const b = VM.ball, fl = VM.land, land = fl ? vmL(fl[0], fl[1]) : b && b.m ? vmL(b.m.position.x, b.m.position.z) : null;
  const e = { set: VM.setNo || 1, w: win, why: String(why || '').slice(0, 60), kind: L && L.team === win ? L.kind : null, by: by || null, who: who || null, hit: S ? S.hit : null, land: land ? [vmR1(land[0]), vmR1(land[1])] : null, pos: S ? S.pos : vmPLogPos() };
  if (how) e.how = how;
  if (S && S.atk && e.kind === 'block') e.atk = S.atk;
  VM.pointLog.push(e);
}
// 12-16 精華跳過：主機（伺服器或開房的人）收到「跳過」，所有真人都跳過了：收尾轉場 1.2 秒＋回到現場 HL_GAP 秒後擺發球位置
const HL_GAP = 1.5;   /* 12-16 使用者（管理平台）「精華播完改成等 1.5 秒」：以前 3 */
function vmHlSkip(id) {
  const W = VM.hlWait; if (!VM.on || !VM.host || !W || VM.next !== W.next || !id) return;
  W.s.add(id); const hum = VM.team.flat().filter((x) => x && !VM.ai.has(x));
  if (hum.length && hum.every((x) => W.s.has(x))) { W.next.at = Math.min(W.next.at, VM.t + 1.2 + HL_GAP); VM.hlWait = null; }
}
// 2 對 2 多局：比分歸零，上一局先發球的另一隊先發（決勝局抽籤）；不換場（換場要把真人搬到另一邊，先不做）
function vm2NextSet() {
  VM.setNo++; VM.sc = [0, 0];
  const deciding = VM.sets[0] + VM.sets[1] === VM.bestOf - 1;
  VM.srvTeam = deciding ? (gameRandom() < 0.5 ? 0 : 1) : 1 - (VM.firstSrv || 0); VM.firstSrv = VM.srvTeam;
  vmSetupServe();
  vmSay(`第 ${VM.setNo} 局${deciding ? `（決勝局，先到 ${Math.min(15, VM.to)} 分）` : ''}`, 'srv', 2600);
}
// 有沒有局數（6 對 6 一定有；2 對 2 選了三戰兩勝、五戰三勝才有）
function vmMulti() { return !!VM.six || (VM.bestOf || 1) > 1; }
/* 12-22 使用者看 TAB 戰績板「我不是說隊名不要顯示名字 那個要改掉嗎」（12-17 計分板已改「橘隊／白隊」、不要玩家名字、你們、＋AI）：
   以前這裡把玩家名字用＋串起來，戰績板上方一長串把整塊撐歪；得分訊息、球館大螢幕也一起改成隊色名字 */
function vmTeamLabel(t) { return t ? '白隊' : '橘隊'; }
function vmPointMsg(win, why) { if (VM.noScore) return why; return `${why}・${vmTeamLabel(win)}得分　${VM.sc[0]}：${VM.sc[1]}`; }
function vmOver() {
  if (TRIAL) { markTrialDone(); teachOver(); VM.phase = 'over'; vmSendResult(); return; }   // 體驗場打完：記在這台裝置，下一場起不教
  if (VS_AI) { VM.phase = 'over'; vmSendResult(); return; }   // 結算面板：再打一場／回大廳（13-z-vs-ai.js）
  vmSendResult();   // WEB-010 戰績（開房比賽才送）
  // 練習房也有 ROOM（練習模式），但練習沒有開房的評分面板：照樣結束這場（回到準備），再顯示比分框（2026-11-18 使用者回報結算面板不見了）
  if (ROOM && !vmIsPractice()) { if (ROOM.isHost) { toast(`比賽結束 ${VM.sc[0]}：${VM.sc[1]}，請重新準備`,4000); ROOM.end(); } return; }
  const multi = vmMulti(), sets = VM.sets ? [...VM.sets] : null, sc = [...VM.sc], my = Math.max(0, vmTeamOf(vmMe())), A = multi ? sets : sc, won = A[my] > A[1 - my], winLabel = vmTeamLabel(A[0] > A[1] ? 0 : 1), m = $('rk-menu');
  const inRoom = !!ROOM;   // 先記好比分、隊名：結束這場（ROOM.end）會把比賽收掉
  if (inRoom) { if (ROOM.isHost) ROOM.end(); } else { VM.phase = 'over'; vmBroadcast(true); }
  const btns = inRoom ? '<button type="button" class="primary" data-vm="close">確定</button>' : `${VM.host ? '<button type="button" class="primary" data-vm="again">再一局</button>' : ''}<button type="button" data-vm="quit">離開比賽</button>`;
  m.innerHTML = `<div class="rk-box"><h3>${won ? '你們贏了！' : `${esc(winLabel)}贏了`}</h3><p class="rk-final">${multi ? `局數 ${sets[0]}：${sets[1]}` : `${sc[0]}：${sc[1]}`}</p>${multi ? `<p class="rk-sub" style="text-align:center">最後一局 ${sc[0]}：${sc[1]}</p>` : ''}<div class="rk-btns">${btns}</div></div>`;
  m.hidden = false; unlockMouse();
  if (typeof hlPanelBtn === 'function') hlPanelBtn(m.querySelector('.rk-btns'), m);   // 得分精華下載
}
function vmJudge() {
  if (VM.foul) { if (VM.phase !== 'rally') VM.foul = null; else if (performance.now() - VM.foul.at < 200) return; else { const f = VM.foul; VM.foul = null; vmPoint(1 - f.loser, f.why, 'cross'); return; } }   /* 過網犯規待判（06-interact.js vmCrossCheck） */
  const b = VM.ball; if (!b || !balls.includes(b) || !b.floorHit) return;
  // 連線：落點附近有別的真人玩家時，先等 0.6 秒——他可能在自己的畫面上已經接到了，只是「接到球」的訊息還在路上（收到就取消這次落地）
  if (b.room && !NET.ownBall && !b.floorReport && performance.now() - b.floorT < 500) return;
  if (NET.on && !(b.room && !NET.ownBall) && performance.now() - (b.floorT || 0) < 600) {
    const near = [...VM.team[0], ...VM.team[1]].some((id) => { if (id === vmMe() || VM.ai.has(id)) return false; const q = NET.peers.get(id); return q && Math.hypot(q.x - b.floorHit[0], q.z - b.floorHit[1]) < 3.5 && VM.wire?.downs?.get(id) !== vmWireKey({ round: VM.wire.order.round, seq: VM.wire.order.seq, event: VM.wire.event }); });   /* 1/1 他回報「我這邊落地了、沒碰到」就不用再等他；沒回報（網路卡住、舊網頁）照舊等滿 0.6 秒 */
    if (near) return;
  }
  const [fx, fz] = vmL(b.floorHit[0], b.floorHit[1]), B = { x: fx, z: fz }, L = judgeLanding(B.x, B.z, VM.sg, VM.touch.team, BALL_R);   /* B2 */
  vmMark(b.floorHit[0], b.floorHit[1], L.inside);
  VM.land = [+b.floorHit[0].toFixed(3), +b.floorHit[1].toFixed(3), L.inside ? 1 : 0];   // 跟著得分訊息送給大家（伺服器裁判時每個真人都是加入者，以前看不到落點）
  if (VM.ext) vmPoint(1 - VM.ext.team, '標誌桿外側的球沒救回來', 'cross');   // 不管落在對面場內還是場外
  else if (L.inside) vmPoint(L.winner, '落地得分', 'land');
  else vmPoint(L.winner, 'OUT 出界', 'land');
}
// 攔網碰到球：手的位置閃一圈白光、跳出 TOUCH（打手出界時特別標出來，裁判也是看這個判）
function vbTouchFx(pos, word) {
  const out = /出界/.test(word || ''), g = new THREE.Group(); g.position.copy(pos);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.17, 28), fxFlat({ color: '#FFFFFF', opacity: 0.95 })); ring.lookAt(camera.position.clone().sub(pos).add(pos)); g.add(ring);
  const sp = labelSprite(out ? 'TOUCH・出界' : 'TOUCH', out ? '#E5484D' : '#FFFFFF', 0.65); sp.position.y = 0.45; g.add(sp); scene.add(g);
  vbBurst(pos, '#FFFFFF', 10, 1.2);
  const t0 = performance.now(); (function anim() { const k = (performance.now() - t0) / 900; if (k >= 1 || !g.parent) { vmFxDrop(g); return; } ring.scale.setScalar(1 + k * 2.2); ring.material.opacity = 0.95 * (1 - k); sp.position.y = 0.45 + k * 0.35; requestAnimationFrame(anim); })();
}
// 攔網碰到球的動畫：衝擊光圈（兩圈往外擴）、火花、彈出來的大字；攔死時鏡頭震一下
//   stuff＝攔死、out＝打手出界、soft＝撐起來、through＝打穿、touch＝碰到
const BLOCK_FX = { stuff: ['攔死！BLOCK', '#F2B705', 30, 1.15], out: ['TOUCH OUT', '#E5484D', 22, 1.0], soft: ['撐起來', '#FFFFFF', 14, 0.85], through: ['打穿！', '#9AA4B2', 16, 0.9], touch: ['TOUCH', '#FFFFFF', 12, 0.8] };
/* 12-17 使用者看「撐起來」灰底字框：「還是有什麼更好的顯示方式 因為這個應該是大家都會看到的」選「改成跟跳字同一種樣子」
   → 拿掉 3D 灰底字框；別人（電腦、隊友）攔到也跳「Monster Block !／Touch !」（vbPop 同一種粗體描邊字）；自己攔到原本就跳（帶球速），這裡不再跳一次 */
function vbBlockFx(pos, type, mine = false, foe = false) {   // foe＝對面攔到我們的球：12-26 使用者「為什麼我打攻擊會出現monster block的黃字?」→ 寫「被攔下來」，自己或隊友攔到才寫 Monster Block
  const [txt, col, n, big] = BLOCK_FX[type] || BLOCK_FX.touch, g = new THREE.Group(); g.position.copy(pos);
  const M = (o) => fxFlat({ color: col, opacity: o, depthTest: false, toneMapped: false });
  const r1 = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 36), M(0.95)), r2 = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 36), M(0.8)), flash = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), M(0.9));
  for (const m of [r1, r2, flash]) { m.renderOrder = 22; g.add(m); }
  scene.add(g);
  if (!mine && typeof vbPop === 'function') vbPop(foe && type === 'stuff' ? '被攔下來' : VB_BLOCK_WORD[type] || 'One Touch', '', pos.clone());
  vbBurst(pos, col, n, type === 'stuff' ? 3.6 : 2.4); if (type === 'stuff' || type === 'out') vbBurst(pos, '#FFFFFF', 10, 1.6);
  if (type === 'stuff' && pos.distanceTo(camera.position) < 10) vbShake(0.32, TCH_CFG.block.still && FPBODY.act && walk.air && walk.air.block ? 0.035 : 0.11);   // 12-24 使用者「手會一直抖」：自己第一人稱攔網，手就在眼前，震小一點
  const t0 = performance.now();
  (function anim() {
    const k = (performance.now() - t0) / 1100; if (k >= 1 || !g.parent) { vmFxDrop(g); return; }
    for (const m of [r1, r2, flash]) m.quaternion.copy(camera.quaternion);   // 光圈一直正對鏡頭
    r1.scale.setScalar(1 + k * 5); r1.material.opacity = 0.95 * (1 - k); r2.scale.setScalar(1 + Math.max(0, k - 0.12) * 7); r2.material.opacity = 0.8 * Math.max(0, 1 - k * 1.3);
    flash.scale.setScalar(1 + k * 2); flash.material.opacity = Math.max(0, 0.75 - k * 9);   /* 很快就淡掉：自己攔到時離鏡頭很近，太久會擋住球 */
    requestAnimationFrame(anim);
  })();
}
// 場上的字，跟跳字（vbPop、SPK_POP_CSS）同一種樣子：黃色粗字、往右斜、黑影，沒有底框（12-17 使用者看攔網字框「改成跟跳字同一種樣子」）
function vbPopSprite(text, scale = 1) {
  text = uiT(text);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d');
  c.setTransform(1, 0, -0.21, 1, 13, 0);   // skewX(-12deg)
  c.font = '900 76px Anton, "Noto Sans TC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowOffsetY = 4; c.shadowBlur = 6; c.fillStyle = '#FFCF3A'; c.fillText(text, 256, 66, 480);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
  sp.scale.set(1.6 * scale, 0.4 * scale, 1); sp.renderOrder = 20; return sp;
}
// 攔網併好了（兩個或三個人一起跳、手之間沒有空隙＝沒有中洞）：網子上方亮起一面半透明的牆
function vbWallFx() {
  if (!VM.on || !VM.c) return;
  for (const t of [0, 1]) {
    const L = [];   // 這一隊現在在空中攔網的人：在網前 1 m 內、跳起來 0.4 m 以上
    for (const a of VM.ai.values()) if (a.team === t && a.pose === 9 && a.y > 0.4) { const [lx, lz] = vmL(a.av.g.position.x, a.av.g.position.z); if (Math.abs(lx) < 1.1) L.push(lz); }
    if (vmTeamOf(vmMe()) === t && walk.air && walk.air.block && walk.air.y > 0.3) { const [lx, lz] = vmL(walk.x, walk.z); if (Math.abs(lx) < 1.1) L.push(lz); }
    for (const p2 of NET.peers.values()) if (VM.team[t].includes(p2.id) && p2.pose === 9 && (p2.y || 0) > 0.4) { const [lx, lz] = vmL(p2.x, p2.z); if (Math.abs(lx) < 1.1) L.push(lz); }
    if (L.length < 2) { if (VM.wallT && VM.wallT[t]) VM.wallT[t] = 0; continue; }
    L.sort((x, y) => x - y); let ok = true; for (let i = 1; i < L.length; i++) if (L[i] - L[i - 1] > 0.95) ok = false;   // 兩人中心隔 0.95 m 以內＝手碰得到手，沒有中洞
    VM.wallT = VM.wallT || [0, 0]; if (!ok || VM.wallT[t]) continue; VM.wallT[t] = 1;
    const sd = vmSide(t), z0 = L[0] - 0.45, z1 = L[L.length - 1] + 0.45, netH = NETS[state.net].h, w = z1 - z0, [wx, wz] = vmW(sd * 0.2, (z0 + z1) / 2), col = t === Math.max(0, vmTeamOf(vmMe())) ? '#3E9BFF' : '#E5484D';
    /* 12-17 使用者看過「網子上緣發光」版：「原本的感覺比較好欸 但是可以更有特色一點」→ 牆留著，改成能量護盾：
       從網子上緣往上升起、六角形蜂巢紋往上流，約 1 秒淡掉；之後使用者：上面白色那條不要、顏色再深一點 */
    const g = new THREE.Group(); g.position.set(wx, netH, wz); g.rotation.y = (VM.c.rot * Math.PI) / 180 - Math.PI / 2;
    /* 12-17 使用者：「四周不要是方形的 所以要把那些被截斷的護盾六角形補成完整的」→ 整面牆一張圖、只畫完整的六角形，外框跟著蜂巢走 */
    const PX = 200, cw = Math.ceil(w * PX), ch = Math.round(0.95 * PX), r = 0.115 * PX, hw = r * Math.sqrt(3), H = ch / PX;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d');
    const gr = x.createLinearGradient(0, ch, 0, 0); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0.25)');
    const cells = []; for (let row = 0; row * r * 1.5 + r <= ch; row++) { const cy = ch - r - row * r * 1.5, sh = row & 1 ? hw / 2 : 0, n = Math.floor((cw - sh) / hw);   // 從下往上排，每排置中
      const ox = (cw - sh - n * hw) / 2 + sh + hw / 2; for (let i = 0; i < n; i++) cells.push([ox + i * hw, cy]); }
    const hex = (cx, cy) => { x.beginPath(); for (let i = 0; i < 6; i++) { const an = Math.PI / 6 + (i * Math.PI) / 3; x[i ? 'lineTo' : 'moveTo'](cx + (r - 1.5) * Math.cos(an), cy + (r - 1.5) * Math.sin(an)); } x.closePath(); };
    x.fillStyle = gr; x.globalAlpha = 0.55; for (const [cx, cy] of cells) { hex(cx, cy); x.fill(); }   /* 12-17 使用者：可以再深一點 */
    x.globalAlpha = 1; x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 2.4; for (const [cx, cy] of cells) { hex(cx, cy); x.stroke(); }
    const tx = new THREE.CanvasTexture(cv);
    const wallGeo = new THREE.PlaneGeometry(cw / PX, H); wallGeo.translate(0, H / 2, 0);   // 從網子上緣往上長
    const wall = new THREE.Mesh(wallGeo, fxFlat({ map: tx, color: col, opacity: 0, toneMapped: false }));
    wall.renderOrder = 19; g.add(wall);   /* 12-17 使用者：上面白色那條不要了（白亮邊、往上掃的光都拿掉） */
    const sp = vbPopSprite(L.length >= 3 ? '三摳' : '雙摳', 1.05); sp.position.y = H + 0.4; g.add(sp); scene.add(g);   /* 12-17 使用者：字跟跳字一樣、沒有底框；「三摳！ 雙摳！」；12-23「不要驚嘆號」 */
    const t0 = performance.now(), base = sp.scale.clone();
    (function anim() {
      const k = (performance.now() - t0) / 1100; if (k >= 1 || !g.parent) { vmFxDrop(g); return; }
      const up = Math.min(1, k / 0.16), e = 1 - Math.pow(1 - up, 3), out = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;   // 0.18 秒升起、撐住、最後 0.4 秒淡掉
      wall.scale.y = Math.max(0.01, e); wall.material.opacity = 0.95 * out * (k < 0.25 ? 0.75 + 0.25 * Math.sin(k * 60) : 1);
      sp.scale.copy(base).multiplyScalar(k < 0.12 ? 0.5 + k * 4.2 : 1); sp.material.opacity = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      requestAnimationFrame(anim);
    })();
  }
}
// 人跟人不能重疊：每個人身體半徑約 0.3 m，兩個人中心至少隔 0.6 m——被擋住就停在旁邊，不會穿過去、疊在一起搶同一顆球
// 2026-12-06 使用者：兩個人一起去接同一顆球，實際上很容易把球接噴；隊友同時碰球算兩下（攔網除外）
//   誰算「同時碰到」：比賽中、接球或舉球（不是扣、吊、攔、發）、球還在手搆得到的高度（2.4 m 以下），
//   有隊友（站在地上）離碰球點 0.75 m 內＝兩個人的手都在球上。回傳那個隊友的 id，沒有就 null
function vmSimMate(id, kind, p) {
  if (VM.magNoSim) return null;   /* 道具模式磁鐵（07-z-fun-items2）：球是被吸到手上打高的，旁邊站著的隊友不算一起碰（以前會被當成搶球、球噴掉） */
  if (!VM.on || VM.phase !== 'rally' || (kind !== 'bump' && kind !== 'set') || p.y > 2.4) return null;
  const team = vmTeamOf(id); if (team < 0) return null;
  const [lx, lz] = vmL(p.x, p.z); let best = null;
  // 12-25 連線時 VM.touch 停在開局的值，要看同步來的（vmTouchNow）：以前剛接完球的隊友站在旁邊，真人舉球會被當成搶球噴掉。同步的沒帶「哪兩個人同時碰」，last 是空的＝剛同時碰過，其中一個是最後那筆碰球的人
  const T = vmTouchNow(), one = !VM.host && T.team === team && T.last == null ? VM.wire?.latest?.event?.actor : null;
  for (const m of VM.team[team]) {
    if (m === id || (T.team === team && (T.last === m || (T.pair && T.pair.includes(m) && T.pair.includes(id)) || (one && (one === m || one === id))))) continue;   // 剛碰過球的人（例如自己接起來、球還在旁邊）是讓隊友來，不算搶；12-11 剛同時碰球的那一對，其中一個再碰也不算又搶一次
    const ai = VM.ai.get(m); if (ai ? ai.y > 0.05 : m === vmMe() ? !!walk.air : false) continue;   // 跳起來的不算
    const q = vmPos(m); if (!q) continue;
    const d = Math.hypot(q.x - lx, q.z - lz); if (d < 0.75 && (!best || d < best.d)) best = { m, d };
  }
  return best ? best.m : null;
}
// 兩人同時碰到：球亂飛（方向、力道都亂，常常直接飛出場外）。用比賽亂數，伺服器跟網頁算出一樣
function vbShankVel(v) {
  const a = gameRandom() * Math.PI * 2, h = 1.2 + gameRandom() * 5, up = 2 + gameRandom() * 5;
  return new THREE.Vector3(Math.cos(a) * h + v.x * 0.25, up, Math.sin(a) * h + v.z * 0.25);
}
// 2026-12-06 使用者：人撞人要被撞開 → 兩個人互相靠近夠快（1.6 m/s 以上）就往反方向彈開（walk.knock，0.3 秒站不穩、控制變差）；
//   對方怎麼彈由對方自己算（AI 在 engine/ai.js、連線的人在他自己的電腦），不多送任何連線訊息；跳起來、撲救中不算
const BODY_PREV = new WeakMap();
function vbBodyPush(dt = 0, vx = 0, vz = 0) {
  const others = [], ids = new Map(); if (VM.on) for (const a of VM.ai.values()) others.push(a.av.g.position);
  for (const [id, p2] of NET.peers) if (p2.av && p2.av.g.visible !== false) { others.push(p2.av.g.position); ids.set(p2.av.g.position, id); }
  if (VB.npc) others.push(VB.npc.av.g.position);
  const t = vmWireNow();   // 對方的位置照螢幕時間走，量他多快也要
  for (const o of others) {
    const pv = BODY_PREV.get(o), h = pv ? (t - pv.t) / 1000 : 0; let ovx = 0, ovz = 0;
    if (pv && h > 1e-3 && h < 0.3) { ovx = (o.x - pv.x) / h; ovz = (o.z - pv.z) / h; if (Math.hypot(ovx, ovz) > 7) ovx = ovz = 0; }   // 對方的速度：上一格到這一格的位置差（瞬移不算）
    BODY_PREV.set(o, { x: o.x, z: o.z, t });
    let dx = walk.x - o.x, dz = walk.z - o.z, d = Math.hypot(dx, dz); if (!(d < 0.9)) continue;
    // 12-30 剛好站在同一點（以前跳過不推，會一直疊著）：沿著門口那面牆讓開。真人對真人用代號決定誰往哪邊（兩邊算出來一定相反；各自用亂數的話，畫面慢一拍會一直讓到同一邊、一起滑走），電腦不會自己讓，隨機就好
    if (d <= 0.001) { const id = ids.get(o), s = (id ? NET.me < id : Math.random() < 0.5) ? -1 : 1, e = entryInfo(); d = 0.001; dx = e.nz * s * d; dz = -e.nx * s * d; }
    // 還沒開打、兩個真人都站著不動：只有代號大的那個讓。兩個都讓的話，各自看到的對方慢一拍、左右可能相反，會往同一邊一直讓、一起滑走；自己在走的照樣會被擋住
    const stay = !VM.on && !vx && !vz && ids.has(o) && NET.me < ids.get(o);
    const nx = dx / d, nz = dz / d; if (d < 0.6 && !stay) [walk.x, walk.z] = collide(o.x + nx * 0.6, o.z + nz * 0.6);   // collide：不會被推出牆外
    const vc = -((vx - ovx) * nx + (vz - ovz) * nz);   // 互相靠近的速度
    if (d > 0.68 && d - vc * dt * 2 > 0.6) continue;   // 撞到＝貼在一起（0.68 內），或兩格內就會撞上（AI 那邊可能先算到、先彈開了）
    if (dt <= 0 || vc < 1.6 || walk.air || walk.dive || walk.sit || o.y > 0.15 || t - (walk.knockT || 0) < 600 || roomSpectator()) continue;   // 12-27 沒上場的人碰到場上的人只停住、不彈開（以前一直往發球的人身上走，每 0.6 秒彈一次）
    const k = Math.min(3, 0.55 * vc + 0.4); walk.knock = { vx: nx * k, vz: nz * k, t: 0.3 }; walk.knockT = t; walk.target = null;
    sfx('body', Math.min(1.3, vc / 4), new THREE.Vector3((walk.x + o.x) / 2, 1, (walk.z + o.z) / 2));
    try { navigator.vibrate?.(35); } catch (e) { /* 不支援就算了 */ }
  }
}
// 落點：場內綠圈 IN、場外紅圈 OUT，停 2.5 秒
// 特效、電腦球員拿掉時順便放掉顯示卡記憶體（fxDrop 在 09-replay.js；單獨測這個檔時沒有就只拿掉）
function vmFxDrop(g) { if (typeof fxDrop === 'function') fxDrop(g); else if (g.parent) g.parent.remove(g); }
// 落地插旗（2026-11-19 使用者：落地插一支旗子、精確落點）：地上一個跟球一樣大的圓＝球實際碰地的範圍（看得出有沒有壓到線），
//   正中間插一支旗子，旗面寫 IN（綠）／OUT（紅），面向自己的鏡頭；下一支旗子插下去或 6 秒後收掉
const LAND_FLAG = { g: null, t: 0 };
function vmMark(x, z, inside) {
  funLandLines(inside);   // 關燈模式：地板線界內變綠、出界變紅（07-z-fun-mode.js）
  if (LAND_FLAG.g) vmFxDrop(LAND_FLAG.g);
  const col = inside ? '#2FBF71' : '#E5484D', g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.CircleGeometry(BALL_R, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, ...FLOOR_PO }));
  foot.rotation.x = -Math.PI / 2; foot.position.y = 0.012; g.add(foot);
  const rim = new THREE.Mesh(new THREE.RingGeometry(BALL_R - 0.008, BALL_R + 0.006, 40), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.014; g.add(rim);
  /* 12-17 使用者：「界內界外的旗子 可以換好看一點的嗎」→ 金屬旗桿＋金色桿頭、布面會飄（左邊綁在桿上不動、越往右擺越大）、
     旗面深淺漸層＋靠桿那條白色套管＋斜體字帶陰影；插下去時從地面彈起來 */
  const pole = new THREE.Group(), stand = new THREE.Group(); stand.add(pole); g.add(stand);
  cyl(pole, 0.012, 0.014, 1.38, '#D9DEE6', 0, 0, 0, { metalness: 0.6, roughness: 0.35 });   // 旗桿
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), mat('#F2B705', { metalness: 0.5, roughness: 0.3 })); knob.position.y = 1.4; pole.add(knob);   // 桿頭
  const W = 512, Hh = 320, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d');
  const dark = inside ? '#167A47' : '#A3242A', gr = c.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, col); gr.addColorStop(1, dark);
  c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
  c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(0, 0, W, Hh * 0.42);   // 上半亮一點（布的反光）
  c.fillStyle = '#F4F4F0'; c.fillRect(0, 0, 34, Hh); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(34, 0, 6, Hh);   // 靠桿的白色套管＋一條影子
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 6; c.strokeRect(58, 18, W - 76, Hh - 36);   // 內框細白線
  c.font = 'italic 900 150px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tx = 34 + (W - 34) / 2, word = inside ? 'IN' : 'OUT';
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillText(word, tx + 7, Hh / 2 + 9); c.fillStyle = '#FFFFFF'; c.fillText(word, tx, Hh / 2 + 4);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const FW = 0.6, FH = 0.38, geo = new THREE.PlaneGeometry(FW, FH, 18, 1); geo.translate(FW / 2, 0, 0);
  const pos = geo.attributes.position, bx = Float32Array.from({ length: pos.count }, (_, i) => pos.getX(i));
  const flag = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  flag.position.set(0.012, 1.18, 0); pole.add(flag);
  const wave = (t) => {   // 布面飄：靠桿那邊不動，越往外擺越大（材質跟舊旗子同一種畫法，比賽中不用多編譯）
    for (let i = 0; i < pos.count; i++) {
      const u = bx[i] / FW, ph = u * 7.5 - t * 6.5, a = 0.055 * u * (0.6 + 0.4 * u);
      pos.setZ(i, Math.sin(ph) * a); pos.setX(i, bx[i] - Math.abs(Math.sin(ph)) * a * 0.25);
    }
    pos.needsUpdate = true;
  };
  wave(0);
  stand.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z) - 0.3;   // 旗面朝自己的鏡頭（字不會反）、稍微斜一點看得出布在飄；以前多減了 90 度，旗面是側面對鏡頭、只看到一條線
  g.position.set(x, 0, z); scene.add(g); LAND_FLAG.g = g;
  const t0 = performance.now();
  (function anim() {
    if (!g.parent) return;
    const t = (performance.now() - t0) / 1000, k = Math.min(1, t / 0.28);
    pole.scale.y = k < 1 ? Math.max(0.02, 1 - Math.pow(1 - k, 3) * Math.cos(k * 7)) : 1;   // 0.28 秒從地上彈起來，稍微過頭再回來
    const q = RP.on && RP.hl ? hlSeg() : null; g.visible = !q || (q === RP.hl.segs[RP.hl.segs.length - 1] && RP.t >= (q.hit ?? q.t0));   // 12-24 精華重播：旗子是這一分落地時插的，前面幾段球還沒落地 → 最後一段打出去之後才出現
    wave(t); requestAnimationFrame(anim);
  })();
  setTimeout(() => { if (LAND_FLAG.g === g) LAND_FLAG.g = null; vmFxDrop(g); }, 6000);
}
// ---- AI 球員
// 一次進攻：誰接（離落點最近的人）、誰舉（另一個）、誰攻（接球的人）
// 頭上冒一下喊的話
function vmShout(t) {
  const el = document.createElement('div'); el.className = 'mp-tag mp-shout'; el.style.background = '#F2B705'; el.style.color = '#1B2638'; el.textContent = t;
  const o = new CSS2DObject(el); o.position.set(walk.x, 2.3, walk.z); scene.add(o); setTimeout(() => { scene.remove(o); el.remove(); }, 1200);
}
function vmPossession(...a) { return aiEngine().vmPossession(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiStep(...a) { return aiEngine().vmAiStep(...a); }   /* B3：AI 在 engine/ai.js */
function vmExtPlan(...a) { return aiEngine().vmExtPlan(...a); }
function vmExtShot(...a) { return aiEngine().vmExtShot(...a); }
function vmAiExt(...a) { return aiEngine().vmAiExt(...a); }
function vmExtNav(...a) { return aiEngine().vmExtNav(...a); }
function vmExtClamp(...a) { return aiEngine().vmExtClamp(...a); }
// 對面的攻擊手（你、真人隊友或 AI）：位置、是不是已經起跳
function vmThreat(...a) { return aiEngine().vmThreat(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiBlock(...a) { return aiEngine().vmAiBlock(...a); }   /* B3：AI 在 engine/ai.js */
// 攔網的結果（你攔、AI 攔都用這一套）：off＝球離雙手中心多遠（左右，以 0.75 m 的手寬算）、low＝球在手裡多深（0＝擦過指尖，1＝很低很釘）、pow＝扣球力道、skill＝攔網程度
//   正中又低＝容易攔死；打外側那隻手＝越用力越容易打手出界；擦過指尖＝彈大（彈高往攔網這邊後場飛，常常出界）；力道大＝可能打穿；其他＝撐起來
function vbBlockOutcome(off, low, pow, skill) {
  const centered = off < 0.4, edge = off > 0.42;
  if (low < 0.18 && gameRandom() < 0.45 + 0.35 * pow) return 'top';
  const pStuff = skill * 0.6 * (centered ? 1 : 0.35) * (1 - 0.55 * pow) * (0.5 + 1.0 * low), pOut = (edge ? 0.1 + 0.6 * pow : 0.05) * (1.3 - 0.7 * low), pThrough = 0.32 * pow * (1.2 - skill), r = gameRandom();
  return r < pStuff ? 'stuff' : r < pStuff + pOut ? 'out' : r < pStuff + pOut + pThrough ? 'through' : 'soft';
}
// 照結果改球：plane＝攔網那一側的網面（球場座標 lx）、sd＝攔網那一隊在哪一側、hz＝雙手中心（lz）、e＝沿著網子的方向、n＝網子的法線；回傳那一下叫什麼
// 碰手後球還剩多少力道（使用者 2026-11-04：touch out 彈太遠救不到 → 縮小；扣得越大力（pow 越大）保留越多，大力或打點好還是常救不到，但偶爾救得到）
const STUFF = { gap: 0.17, vn: 2.4 };   // 攔死：球心離網多遠（手機畫的球半徑 0.147）、往對面至少多快
const TOUCH_OUT = { outKeep: 0.09, outKeepPow: 0.08, outPast: [0.15, 0.7], outLatMax: [2.6, 1.2], topKeep: 0.14, topKeepPow: 0.14, topVy: [2.0, 1.4], powVy: 1.6 };   // powVy：扣得越大力，碰手後彈得越高（比較有時間跑去救）   // 2026-11-04 第二次調小
function vbBlockApply(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow, pan) {
  if (typeof touchEvent === 'function') touchEvent(b.m, 'block');   // A1：攔網碰到球，告訴動畫
  if (pan && kind !== 'stuff') return vbPanBounce(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow);
  const p = b.m.position, vl = b.v.x * nx + b.v.z * nz;
  if (kind === 'stuff') {   // 12-29 使用者「攔到之後」容易打到網：以前球只放在對面 1.5 公分（半顆還在網子裡）、斜的扣球彈回去又慢，貼著網掉 → 整顆放到對面、往對面有最低速度
    const at = plane * sd > 0.2 /* 平底鍋離網遠：放在鍋子前面 */ ? plane - sd * (BALL_R + 0.03) : -sd * STUFF.gap, back = at - lx;
    const vn = -sd * Math.max(STUFF.vn, Math.abs(vl) * 0.275), ve = (b.v.x * ex + b.v.z * ez) * 0.55;
    b.v.set(nx * vn + ex * ve, -Math.abs(b.v.y * 0.55) * 0.3 - 2, nz * vn + ez * ve); p.x += nx * back; p.z += nz * back; return '被攔死了！';
  }
  if (kind === 'out') {   // 打手出界：球擦到外側那隻手，力道被吃掉大半，往旁邊輕輕彈起、偏出邊線外 0.6～1.8 m
    const side = Math.sign(lz - hz) || (gameRandom() < 0.5 ? 1 : -1);
    b.v.multiplyScalar(TOUCH_OUT.outKeep + TOUCH_OUT.outKeepPow * pow);
    const vy = 1.2 + gameRandom() * 1.6 + TOUCH_OUT.powVy * pow, t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.1, p.y - BALL_R))) / 9.8;
    const vlat = clamp((4.5 + BALL_R + TOUCH_OUT.outPast[0] + gameRandom() * (TOUCH_OUT.outPast[1] - TOUCH_OUT.outPast[0]) * (0.5 + pow) - side * lz) / t, 1.0, TOUCH_OUT.outLatMax[0] + TOUCH_OUT.outLatMax[1] * pow);
    b.v.x += ex * side * vlat; b.v.z += ez * side * vlat; b.v.y = vy;
    const lz2 = lz + (b.v.x * ex + b.v.z * ez) * t, lx2 = lx + (b.v.x * nx + b.v.z * nz) * t;
    return Math.abs(lz2) > 4.5 + BALL_R || Math.abs(lx2) > 9 + BALL_R ? '打手出界！' : '碰手了！';
  }
  if (kind === 'top') { b.v.multiplyScalar(TOUCH_OUT.topKeep + TOUCH_OUT.topKeepPow * pow); b.v.y = TOUCH_OUT.topVy[0] + gameRandom() * TOUCH_OUT.topVy[1] + TOUCH_OUT.powVy * pow; return '擦手彈大！'; }   // 擦過指尖：彈高，繼續往攔網這邊的後場飛
  if (kind === 'through') { b.v.multiplyScalar(0.82); b.v.y -= 0.8; return '打穿攔網！'; }
  b.v.multiplyScalar(0.25); b.v.y = 3 + gameRandom() * 1.5; return '撐起來了';
}
// 道具模式平底鍋是實心的（2026-12-08 使用者：球打在鍋子上會穿過去）：攔死照舊；其他結果（撐起來、打穿、擦過彈高）球都從鍋面彈回對面，打手出界＝往旁邊彈出去
const PAN_WORD = '鏘！彈回去了';
function vbPanBounce(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow) {
  const p = b.m.position, back = plane - sd * (BALL_R + 0.03) - lx; p.x += nx * back; p.z += nz * back;   // 球放回鍋面前（跟攔死一樣）
  const vl = Math.abs(b.v.x * nx + b.v.z * nz), vt = b.v.x * ex + b.v.z * ez, out = kind === 'out', side = Math.sign(lz - hz) || (gameRandom() < 0.5 ? 1 : -1);
  const vn = -sd * Math.max(2.5, vl * (out ? 0.2 : 0.3 + 0.2 * pow)), ve = out ? side * (2.5 + gameRandom() * 1.5 + 1.5 * pow) : vt * 0.5, vy = (out ? 1.2 : 2.2) + gameRandom() * 1.4 + pow;
  b.v.set(nx * vn + ex * ve, vy, nz * vn + ez * ve);
  if (!out) return PAN_WORD;
  const t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.1, p.y - BALL_R))) / 9.8;
  return Math.abs(lz + ve * t) > 4.5 + BALL_R ? '打手出界！' : '碰手了！';
}
const BLK_FX = { stuff: 'stuff', soft: 'soft', through: 'through', out: 'out', top: 'touch', pan: 'soft' };
// AI 攔網：球穿過 AI 雙手的位置才算；手頂＝站著 2.7 m＋跳起來的高度（最高點約 3.65 m，比完美助跑、在最高點扣的擊球點低一點：攻擊手跳得好就能打過手）
function vmBlockTest(b, h) {
  if (!VM.on || !VM.host || VM.phase !== 'rally' || b !== VM.ball || b.blkDone || b.floorHit || VM.foul) return;
  for (const a of VM.ai.values()) {
    if (!a.blk || !a.blk.jumped || a.y < 0.05 || VM.touch.last === a.id) continue;
    const sd = vmSide(a.team), p = b.m.position, [lx, lz] = vmL(p.x, p.z), [l0] = vmL(p.x - b.v.x * h, p.z - b.v.z * h), plane = sd * 0.1;
    if (!((l0 - plane) * (lx - plane) <= 0 && (lx - l0) * sd > 0)) continue;
    const off = Math.abs(lz - (a.z + (a.bs || 0))), top = a.y + 2.7 + BLK_UP, netH = NETS[state.net].h;   // 雙手的中心跟著左右移
    const hw = a.panT > VM.t ? 0.45 * 2.2 : BLK_HW;   // 道具模式平底鍋（a.panT）：攔網跟玩家一樣變寬 2.2 倍
    if (off > hw + BALL_R || p.y > top + BALL_R || p.y < netH - 0.05) continue;   /* 從手上面過去＝打過手；從旁邊過去＝繞過攔網。手寬跟玩家一樣 0.45（2026-11-24 使用者：扣球飛到一半沒人碰卻折一下＝以前 AI 手寬 0.75，球離手很遠也算碰到） */
    const L = vmLv(a), pow = clamp((b.v.length() - 8) / 18, 0, 1), low = clamp((top - p.y) / Math.max(0.3, top - netH), 0, 1);
    const rr = (VM.c.rot * Math.PI) / 180, pan = a.panT > VM.t; let kind = vbBlockOutcome(off * 0.75 / hw, low, pow, L.blockSkill);
    const word = vbBlockApply(b, kind, lx, lz, a.z + (a.bs || 0), plane, sd, Math.sin(rr), Math.cos(rr), Math.cos(rr), -Math.sin(rr), pow, pan); if (word === PAN_WORD) kind = 'pan';
    b.blkDone = true;
    vbImpact(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7)); vbBlockFx(p.clone(), word === '碰手了！' ? 'touch' : BLK_FX[kind], false, vmTeamOf(vmMe()) === 1 - a.team);
    vmOnTouch(b, a.id, 'block');
    if (NET.on) netBallHit(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7));
    /* 12-26 使用者「我就已經有判斷的黃字了又再多跳一個這個感覺很雜」：碰球那裡的黃字（vbBlockFx）就夠，畫面上方不再多跳一行 */
    recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'block' });
    return;
  }
}
function vmAiRole(...a) { return aiEngine().vmAiRole(...a); }   /* B3：AI 在 engine/ai.js */
// AI 碰球：照目標（球場座標）算出初速；err＝落點誤差（公尺）
function vmAiOwnSide(...a) { return aiEngine().vmAiOwnSide(...a); }   /* B3：AI 在 engine/ai.js */
// AI 的體力（跟玩家同一套扣法）：累了跳得矮、跑得慢、扣得慢；連線時跟著狀態送給大家（隊友腳下的圓環）
function aiEff(...a) { return aiEngine().aiEff(...a); }   /* B3：AI 在 engine/ai.js */
function aiPay(...a) { return aiEngine().aiPay(...a); }   /* B3：AI 在 engine/ai.js */
function aiJump(...a) { return aiEngine().aiJump(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiTouch(...a) { return aiEngine().vmAiTouch(...a); }   /* B3：AI 在 engine/ai.js */
// 對面的人在哪裡（球場座標）
function vmOppPos(team) { return VM.team[1 - team].map((id) => vmPos(id)).filter(Boolean); }
// 找空檔：在 x 範圍內抽幾個落點，挑離對面最近的人最遠的；程度越高挑得越準
function vmPickGap(...a) { return aiEngine().vmPickGap(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiSpike(...a) { return aiEngine().vmAiSpike(...a); }   /* B3：AI 在 engine/ai.js */
// 這顆球 AI 要不要放掉：會落在界外（照程度判斷，越強越準）而且是對面碰的；自己隊碰過的（傳壞、攔網碰出去）都去救
//   一隊一起決定（同一顆、同一次觸球只算一次），不會有人放有人追
function vmLetGo(...a) { return aiEngine().vmLetGo(...a); }   /* B3：AI 在 engine/ai.js */
// 對面有沒有人在攻擊手前面攔網（AI 在攔、你或連線的人站在網前）：回傳那個人的位置（球場座標）
function vmBlockerFacing(...a) { return aiEngine().vmBlockerFacing(...a); }   /* B3：AI 在 engine/ai.js */
// 救球／推過去：高高的往對面深處
function vmAiFree(...a) { return aiEngine().vmAiFree(...a); }   /* B3：AI 在 engine/ai.js */
