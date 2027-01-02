// ---------------------------------------------------------------- 排球自由操控：W 助跑、空白鍵起跳（跑越快跳越高、會往前衝）、空中按 V 攻擊、R 攔網、V 接球、1／2／3 舉球
// 不再是固定動畫：手真的碰得到球才打得到；攻擊方向＝你面向的方向（直線、斜線自己瞄），按著 S 是往下壓的短斜線、Shift＋V 吊球
// 接球微輔助：對方打過來、球會落在你附近時，地上出現落點圈，身體會被輕輕帶過去（自己按反方向就不帶）
// 舉球 1 前舉（4 號位）、2 中間快攻、3 後舉（2 號位）：舉出去一定會到那個攻擊點，難的是先跑到球下面
// ---- 體力（比賽、陪練、球拍對戰時才算）：每個動作都會耗一點，越用力耗越多，要想清楚什麼時候衝、什麼時候跳
//   每個動作耗幾 %、回多快都在 STA_DEF（可以在比賽選單改）；6 對 6 做自己專長的動作少耗
//   累了效果變差（30% 以下跳得比較矮、扣得比較慢，最低八成），但接、舉、吊、站著打永遠做得到；衝刺用光要回到 25% 才能再衝。導覽時不用體力
const STA = { v: 1, lock: false, useT: 0, warnT: 0, g: 1, last: 1, n: 0 };   // g＝條上留白那段（慢慢追上 v）、last＝上一格、n＝彈一下的次數
// 跳躍：空中往下掉得比真實慢一點（滯空久，攔中可以先跳起來等舉球）；玩家、連線的人、AI 都一樣
const JUMP_G = 8.4;
const AV_SCALE = 1.2, AV_JUMP_K = 1.12, AV_JUMP_BLOCK = 1.36;   /* 畫面上的跳躍高度倍數（判定不變）。2026-11-19 使用者：以 1.6（當時正式站）為 100%，攻擊 70%＝1.12、攔網 85%＝1.36 */
// 體力設定（百分比，比賽選單「⚙️ 體力設定」可以改，存在這台電腦；連線時大家照開局的人的設定）
const STA_DEF = { sprint: 21, jump: 15.5, jserve: 15.5, block: 11.5, spike: 8, hit: 4, serve: 4, tip: 2.6, set: 2.6, bump: 2, dive: 39, spec: 30, regMove: 6, regStill: 10, regDead: 12 };   // 12-13 使用者「恢復可以快一點但沒辦法短時間快速做很多事」→ 只加快回復（5／8／10 → 6／10／12），消耗和動作後 0.8 秒才開始回都不變
const STA_OLD = { sprint: 21, jump: 15.5, jserve: 15.5, block: 11.5, spike: 8, hit: 4, serve: 4, tip: 2.6, set: 2.6, bump: 2, dive: 39, spec: 30, regMove: 5, regStill: 8, regDead: 10 };   // 12-13 以前的預設：舊存檔（vb.stacfg2）改一項就把整組存起來，跟舊預設一樣的＝沒改過，換成新預設
const STA_LBL = { sprint: '衝刺（每秒）', jump: '起跳攻擊', jserve: '跳發', block: '攔網起跳', spike: '扣球', hit: '站著打', serve: '發球', tip: '吊球', set: '舉球', bump: '接球', dive: '撲救', spec: '專職少耗', regMove: '比賽中跑動（每秒回）', regStill: '比賽中站著（每秒回）', regDead: '死球、等發球（每秒回）' };
let STA_CFG = staCfgLoad();
function staCfgLoad() {
  const c = { ...STA_DEF };
  try {
    const v3 = localStorage.getItem('vb.stacfg3'), o = JSON.parse(v3 || localStorage.getItem('vb.stacfg2') || '{}');
    for (const k of Object.keys(STA_DEF)) if (Number.isFinite(o[k]) && (v3 || o[k] !== STA_OLD[k])) c[k] = o[k];
  } catch (e) { /* 存檔壞掉就用預設 */ }
  return c;
}
function staCfgSave() {   // 只存跟預設不一樣的：以後改預設，沒動過的項目會跟著變
  try { localStorage.setItem('vb.stacfg3', JSON.stringify(Object.fromEntries(Object.entries(STA_CFG).filter(([k, v]) => v !== STA_DEF[k])))); } catch (e) { /* ignore */ }
}
// 6 對 6 專職：做自己位置專長的動作少耗（spec %）——舉球：舉球、二次球吊；大砲：扣、起跳、接球、撲救；舉對：扣、起跳、攔網；攔中：攔網、起跳（快攻）、扣
const STA_SPEC = { S: ['set', 'tip'], OH: ['spike', 'jump', 'bump', 'dive'], OPP: ['spike', 'jump', 'block'], MB: ['block', 'jump', 'spike'] };
function staCfg() { return VM.on && !VM.host && VM.stacfg ? VM.stacfg : STA_CFG; }
function staCost(kind, id) { if (kind === 'overhead') kind = 'bump'; const c = staCfg(), r = VM.on && VM.six && VM.role ? VM.role[id] : null, base = (+c[kind] || 0) / 100 * (VM.on ? 0.7 : 1); return r && (STA_SPEC[r] || []).includes(kind) ? base * (1 - clamp(+c.spec || 0, 0, 90) / 100) : base; }
function staEff() { return staGame() ? 0.8 + 0.2 * clamp(STA.v / 0.3, 0, 1) : 1; }   // 這一下的力道比例
function staPay(kind, mul = 1) { if (!staGame()) return 1; const f = staEff(); STA.v = Math.max(0, STA.v - staCost(kind, vmMe()) * mul); STA.useT = performance.now(); return f; }   // 一定做得到，只是累了比較弱
function staGame() { return !!(vmIsPractice() || window.__rkOn || VM.on || VB.npc); }
function staWarn(t) { if (typeof pressSta === 'function') t ? pressSta() : pressStaRun(); if (performance.now() - STA.warnT > 2200) { STA.warnT = performance.now(); toast(t || '沒體力了：放開 Shift 喘一下', 1400); } }
function staUse(n) { if (!staGame()) return true; if (STA.v < n) { staWarn('體力不夠，沒辦法撲／跳那麼用力'); return false; } STA.v -= n; STA.useT = performance.now(); if (STA.v < 0.02) { STA.v = 0; STA.lock = true; } return true; }
function staSprint(want, dt) {
  if (!staGame()) return want;
  if (!want) return false;
  if (STA.lock) { staWarn(); return false; }
  STA.v = Math.max(0, STA.v - staCost('sprint', vmMe()) * dt); STA.useT = performance.now();
  if (STA.v <= 0) { STA.lock = true; staWarn(); return false; }
  return true;
}
/* 12-19 使用者「練習模式體力全部無限」：練習網址（自由練習、挑戰、練習對電腦）每格補滿、體力條收起來；
   只有教學課程進行中照舊扣（「移動與視角」有一步要把體力跑光）；staGame 不動（手機省電判斷有用到） */
function staFree() { return (vmIsPractice() || !!VS_AI) && !(window.VBTutorial?.active && !(typeof TUT_COACH === 'object' && TUT_COACH.drill)); }
const staKind = (v) => v < 0.3 ? 'low' : v <= 0.5 ? 'mid' : '';   // 自己的條和隊友腳下的圈用同一組分界：一半以下黃、三成以下紅（三成以下力道開始變弱，見 staEff）
function staTick(dt) {
  const on = staGame() && !RP.on && !staFree(), el = $('sta');
  if (!on) { STA.v = 1; STA.lock = false; if (el && !el.hidden) el.hidden = true; return; }
  if (performance.now() - STA.useT > 800) {
    const live = window.__rkOn ? RK.phase === 'rally' : VM.on ? VM.phase === 'rally' : true, still = Math.hypot(...(walk.vel || [0, 0])) < 0.5;
    const c = staCfg(), recovery = live ? (still ? c.regStill : c.regMove) : c.regDead;
    STA.v = Math.min(1, STA.v + recovery / 100 * dt * (vmIsPractice() ? 5 : 1));
  }
  if (STA.lock && STA.v >= 0.25) STA.lock = false;
  if (!el) return;
  const staminaLabel=el.querySelector('b');if(staminaLabel){const st='體力 '+Math.round(STA.v*100)+'%';if(staminaLabel.textContent!==uiT(st))staminaLabel.textContent=st;}   /* 12-17 一樣就不重寫（每格重寫字會重排版面） */
  el.hidden = false; if (STA.last - STA.v > 0.015) el.dataset.n = STA.n = STA.n === 1 ? 2 : 1;   // 跳、扣、撲一次扣一段：條彈一下（衝刺是慢慢扣，不彈）
  STA.last = STA.v; STA.g = STA.g < STA.v ? STA.v : STA.g + (STA.v - STA.g) * Math.min(1, dt * (performance.now() - STA.useT < 250 ? 1.2 : 6)); if (STA.g - STA.v < 0.004) STA.g = STA.v;
  const v = STA.v.toFixed(3), g = STA.g.toFixed(3), k = STA.lock ? 'lock' : STA.v >= 1 ? 'full' : staKind(STA.v);   // full＝滿的：電腦版收成細細一條，一用就變回原樣
  if (el._v !== v) el.style.setProperty('--v', el._v = v); if (el._g !== g) el.style.setProperty('--g', el._g = g); if (el.dataset.k !== k) el.dataset.k = k;
}
const VB = { assist: true, assistM: 5, rcv: null, target: null, setSpot: null, npc: null, ringLand: null, ringSet: null, ts: 0.7 };   /* 12-16 晚使用者「固定都70%就好」：80→70 */   // 12-16 使用者「統一80%的速度…一律是看幾km/h」：全部模式（練習、房間、天梯、道具）同一個球速，不再讓人選；時速一律寫比賽世界的速度（v×3.6）
// 球速（球的時間倍率）：很慢 0.55、慢 0.7（預設）、正常 1；預測出來的時間都換算成真實時間，提示、輔助、AI 才會對得上
const VB_SPEEDS = [[0.55, '很慢'], [0.7, '慢'], [1, '正常']];
// Room ball speed starts at the original default, never from personal storage.
const VB_REACH = { atk: 0.62, recv: 0.95, set: 0.45, ohr: 0.7 };   /* ohr＝上手接球（12-19 使用者：玩家說「接球沒有高手可以用」，0.45→0.7；手可以去找球，但沒對準身體中線容易接噴，見 vbDoManualSet） */   // 2026-12-05 玩家回報太難：攻擊 0.5→0.62 m（打正的範圍 0.25→0.3 m）。 2026-11-23 使用者：攻擊碰得到的範圍要很小（以前 1.0 m，手離球 1 m 還打得到、球被拉過去）；手掌中心 0.5 m 內才碰得到
const vbFwd = () => [-Math.sin(walk.yaw), -Math.cos(walk.yaw)];
// 背舉：雙手在頭上往後上方推
POSE.setBack = pair({ e: [-0.38, -0.6, -0.32], w: [-0.19, -0.06, -0.19], f: [0.03, 0.96, 0.25], n: [0.2, 0.3, -0.93], c: 0.1 }, [0, 0.38, -0.3], 0.5);
// 我站的排球場（網子收起來的複合球場不算）
function vbCourt() { const ct = courtAt(walk.x, walk.z, true); return ct && !ct.c.use ? ct : null; }
// 球往下掉到高度 y 的時間與位置。給了 ball（那顆球）就把跳發的上旋（b.acc）、飄球的晃動（b.float）一起算，跟 engine/ball.js 同一套力
//   2026-12-14 使用者：「地上落點圈會有錯誤」＝以前只算重力，跳發掉得比較快、飄球會歪，圈跟真正落地差好幾公尺
function vbPredict(p, v, y, ball = null) {
  if (ball && ball.next) return ball.next(y);   // 教學：教練拋起來還沒扣，已經知道會扣到哪（13-match-6v6.js）
  if (ball && (ball.acc || ball.float)) return vbPredictFx(p, v, y, ball);
  const a = -4.9, b = v.y, c = p.y - y, d = b * b - 4 * a * c; if (d < 0) return null;
  const t = (-b - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: p.x + v.x * t, z: p.z + v.z * t } : null;
}
// 飄球走一小步（跟 engine/ball.js 同一條晃動公式）；S＝{ x, y, z, vx, vy, vz, T }
function vbFloatStep(S, b, h) {
  const A = b.acc || { x: 0, y: 0, z: 0 }, F = b.float, T = (S.T += h), w = F.w, ph = F.ph, hv = Math.hypot(S.vx, S.vz) || 1;
  const side = Math.sin(T * w + ph) + 0.7 * Math.sin(T * w * 2.37 + ph * 3.1) + 0.45 * Math.sin(T * w * 0.61 + ph * 5.3), up = 0.5 * Math.sin(T * w * 1.3 + ph) + 0.4 * Math.sin(T * w * 3.1 + ph * 2.2);
  const ax = A.x + S.vz / hv * side * F.a, az = A.z - S.vx / hv * side * F.a, ay = A.y - 9.8 + up * F.a * 0.15;
  S.x += S.vx * h + 0.5 * ax * h * h; S.y += S.vy * h + 0.5 * ay * h * h; S.z += S.vz * h + 0.5 * az * h * h; S.vx += ax * h; S.vy += ay * h; S.vz += az * h;
}
function vbPredictFx(p, v, y, b) {
  if (!b.float) { const A = b.acc, a = 0.5 * (A.y - 9.8), d = v.y * v.y - 4 * a * (p.y - y); if (d < 0 || a >= 0) return null; const t = (-v.y - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: p.x + v.x * t + 0.5 * A.x * t * t, z: p.z + v.z * t + 0.5 * A.z * t * t } : null; }
  /* 1/2 連線剛收到新的一筆：球的位置已經往前推了，飄到哪一拍還停在送出那一刻，這一張算出來的落點就差 10～20 公分，圈和自動帶你跑的目標都會抖一下 → 先補到同一刻 */
  const L = b.wirePath, w = L && L.ball && L.ball.f && b.float.t === L.ball.f[0] && VM.wire; if (w && w.rxAt) b.float.t += vmWireAge(w.rxAt - L.t0) * VB.ts;
  const S = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, T: b.float.t }, h = 1 / 120;
  for (let i = 0; i < 480; i++) {
    const x0 = S.x, y0 = S.y, z0 = S.z; vbFloatStep(S, b, h); if (S.y > y || S.y >= y0) continue;
    if (y0 < y) return null; const k = (y0 - y) / (y0 - S.y); return { t: (i + k) * h / VB.ts, x: x0 + (S.x - x0) * k, z: z0 + (S.z - z0) * k };
  }
  return null;
}
// 這顆球飛到落點之前會不會先撞到網子（會的話落點不準，不畫圈；碰完網再照新的球路畫）
function vbNetStop(c, p, b, pr) {
  if (b.next) return false;
  const [l0, z0] = toLocalOf(c, p.x, p.z), [l1, z1] = toLocalOf(c, pr.x, pr.z); if (Math.sign(l0) === Math.sign(l1)) return false;
  const f = l0 / (l0 - l1), t = f * pr.t * VB.ts, top = NETS[state.net].h; let y = p.y + b.v.y * t + 0.5 * ((b.acc ? b.acc.y : 0) - 9.8) * t * t, z = z0 + (z1 - z0) * f;
  if (b.float) { const S = { x: p.x, y: p.y, z: p.z, vx: b.v.x, vy: b.v.y, vz: b.v.z, T: b.float.t }; for (let i = 0; i < 480; i++) { vbFloatStep(S, b, 1 / 120); const [l, q] = toLocalOf(c, S.x, S.z); if (Math.sign(l) !== Math.sign(l0)) { y = S.y; z = q; break; } } }
  return Math.abs(z) < 5.3 && y < top + BALL_R && y > top - 1.15;
}
function vbMine(b) { b.mine = true; b.mineT = performance.now(); walk.contactUntil = b.mineT + 900; walk.turn = null; }
// 接觸位置修正後立即延續球路，避免觸球校正期間暫停物理。
const SPIN_AX = new THREE.Vector3();
function vbLaunch(b, cp, v, kind, q = 1, localReturn = false, touchBy = null) {
  const from = b.m.position.clone(); b.acc = null; b.float = null;   // 被碰到：上旋、飄的效果就沒了
  if (from.distanceTo(cp) > 0.06) cp = from.clone().add(cp.clone().sub(from).setLength(0.06));   // 2026-11-23 使用者：球不要被拉過去——碰到球時球最多只挪 6 cm（以前 20 cm）
  for (const c of vbNetCourts()) { const [a0, z0] = toLocalOf(c, from.x, from.z), [a1] = toLocalOf(c, cp.x, cp.z); if (Math.sign(a0) !== Math.sign(a1) && Math.abs(z0) < 5.3) cp = from.clone(); }
  b.thirdReturn = !!(localReturn && vmThird() && (kind === 'bump' || kind === 'set') && vbCourt());
  if (b.thirdReturn) v = vbThirdOverVel(cp, vbCourt(), q);
  if (typeof vmSimMate === 'function' && typeof VM !== 'undefined' && VM.on && VM.phase === 'rally' && (kind === 'bump' || kind === 'set')) {   /* 測試只抽出這個函式時沒有 vmSimMate */   // 隊友同時碰到（vmSimMate）：接噴；碰球的人＝自己，或（房主／伺服器跑的 AI）離球最近的人
    let by = touchBy || (localReturn || !VM.host ? vmMe() : null);   // 加入別人的比賽：這台打出去的只有自己
    if (!by) { const [lx, lz] = vmL(cp.x, cp.z); let bd = 1.6; for (const id of [...VM.team[0], ...VM.team[1]]) { if (!VM.ai.has(id) && id !== vmMe()) continue; const q2 = vmPos(id);   /* 這台電腦會打出去的：自己（Q／E 手動舉球沒標 localReturn）、房主跑的 AI */ const d = q2 ? Math.hypot(q2.x - lx, q2.z - lz) : 9; if (d < bd) { bd = d; by = id; } } }
    const tcx = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc, third = b.thirdReturn || (by && tcx && tcx[0] === vmTeamOf(by) && tcx[1] >= 2);   /* 2026-12-17 使用者「第三顆只要有碰到一定可以撈回場上對面」：第三下兩人同時碰也不噴 */
    if (by && !third && vmSimMate(by, kind, cp)) { v = vbShankVel(v); q = Math.min(q, 0.2); b.thirdReturn = false; }
  }
  /* 12-27 使用者「第三下只要碰到 只能用v吧 除非有時間用q」：第三下用接（V）或舉（Q），過不去的球路改成過得去的；扣、吊、攔不保證，撲救、背舉照舊。thirdOver＝出手的動作自己標的 */
  if (b.thirdOver) { b.thirdOver = false; if (typeof vbThirdSafe === 'function') v = vbThirdSafe(cp, v); }
  b.m.position.copy(cp); b.v.copy(v); b.rest = 0; b.serve = false; b.err = null; b.lk = kind; b.lkNpc = false;
  if (kind !== 'set') { b.setFault = null; b.setTo = null; }
  b.spinW = vbSpinFor(b, v, kind, q);
  if (NET.on) netBallHit(b, kind, q);   // 別人收到的是「碰到的位置＋出去的速度」
  b.snap = null;
  vbImpact(b, kind, q); if (typeof touchEvent === 'function') touchEvent(b.m, kind);   // A1（測試只抽出這個函式時沒有 touchEvent）：告訴動畫這一下是誰、什麼動作（下一格鎖定）
}
// 球在空中怎麼轉（看得到）：扣球強烈上旋；好的舉球幾乎不轉（兩手同時、平均出力），沒舉好、連擊就會轉；其他照品質轉一點
function vbSpinFor(b, v, kind, q) {
  const h = Math.hypot(v.x, v.z) || 1, top = new THREE.Vector3(v.z / h, 0, -v.x / h);   // 水平、跟飛行方向垂直的轉軸：正轉＝上旋
  const rnd = () => new THREE.Vector3(rkGauss(), rkGauss() * 0.5, rkGauss()).normalize();
  if (kind === 'spike') return top.multiplyScalar(40 + 30 * q);   /* 扣球：強上旋，每秒約 6～11 圈（比賽同步後不再自動滾動，轉速要夠才看得出來） */
  if (kind === 'set') { const r = b.setFault === 'double' ? 16 + gameRandom() * 6 : q >= 0.85 ? 0 : (0.85 - q) * 22; return r ? top.multiplyScalar(0.5).add(rnd()).normalize().multiplyScalar(r) : null; }
  if (kind === 'tip') return top.multiplyScalar(-3);
  return top.multiplyScalar(12 + 6 * (1 - q)).add(rnd().multiplyScalar(4 + 6 * (1 - q)));   /* 接球、墊球：每秒約 2～3 圈，接得越差越亂 */
}
// 碰網的隨機結果：連線時用擊球序號算（每台電腦一樣），自己玩就真的亂數
function vbNetRoll(k) { if (!NET.on) return gameRandom(); const x = Math.sin(NET.hitN * 12.9898 + k * 78.233 + (NET.hitBy || '').length * 3.7) * 43758.5453; return x - Math.floor(x); }
// 碰到的那一刻：粒子、球壓扁一下、擊球聲；扣球、攔網鏡頭震一下
/* 記前兩下碰球的位置：判斷攔網攔回去（關燈模式地板亮禁止通行）。
   2026-12-09 使用者：「攔網攔到但沒有出現禁止通行」＝伺服器當裁判時，別人／電腦碰球只放聲音不走 vbImpact，位置沒記到 → 07-net 伺服器碰球事件也呼叫這個 */
function vbFxTrack(b, kind, x, z, y) {
  if (typeof ailSetHold === 'function') ailSetHold(b, kind, x, z);   /* 12-25 電腦舉球：球在手上停一下（07-z-ai-look.js） */
  b.fxPrev = b.fxCur; b.fxCur = { k: kind, x, z };
  if (typeof funTouchFx === 'function') funTouchFx(b, kind, b.fxPrev, b.fxCur, y);   /* 關燈模式：舉球路線點陣、防守護盾（07-z-fun-mode.js） */
  if (kind === 'block' && b.fxPrev && typeof funNoEntry === 'function') { const ix = b.fxCur.x - b.fxPrev.x, iz = b.fxCur.z - b.fxPrev.z; if (ix * b.v.x + iz * b.v.z < 0) funNoEntry(b.fxCur, ix, iz); }
}
function vbImpact(b, kind, q = 1) {
  vbFxTrack(b, kind, b.m.position.x, b.m.position.z, b.m.position.y);   /* 關燈模式：球被攔回扣球那邊＝攔網那一點下方的地板亮禁止通行（07-z-fun-mode.js） */
  const jt = performance.now(); vbTrailStart(b, q, kind); const j1 = performance.now(); globalThis.vbPerfJob?.('碰球光帶', j1 - jt);   /* 12-29 iPhone 開打後第一次碰球停 0.3～0.4 秒，電腦重現不了：記是哪一段（30 毫秒以上才記） */
  const own = typeof moveFxHit === 'function' && moveFxHit(kind, q, b.m.position, b.v, b), fk = own ? MFX.shk : 1;   /* 12-14 每個動作自己的特效（07-z-move-fx.js）；關掉時照舊噴小光點 */
  if (!own) vbBurst(b.m.position, q >= 0.88 ? '#F2B705' : '#FFFFFF', kind === 'spike' ? 22 : 13, kind === 'spike' ? 3.4 : 2);
  const j2 = performance.now(); globalThis.vbPerfJob?.('碰球特效', j2 - j1); b.squash = 0.12; sfx(kind, q, b.m.position); globalThis.vbPerfJob?.('碰球聲', performance.now() - j2);
  if (mapSoft()) mapBallTouch(b, kind);   /* 沙灘：沙從球上抖下來（03-z-map-scene.js） */
  const d = b.m.position.distanceTo(camera.position), S = VB_HIT_SHAKE[kind];   /* 震動：越近越大（自己打的最有感） */
  if (S && d < S[2]) vbShake(S[0], S[1] * fk * (0.55 + 0.45 * clamp(q, 0, 1)) * clamp(1.25 - d / S[2], 0.35, 1));
  if (kind === 'spike') { if (!own) vbBurst(b.m.position, '#FFFFFF', 14, 4.6, 0.09); if (d < 4) vbScreenFlash((0.22 + 0.18 * clamp(q, 0, 1)) * Math.min(1.2, fk)); }
  if (navigator.vibrate && coarse() && b.m.position.distanceTo(camera.position) < 4) try { navigator.vibrate(kind === 'spike' ? 25 : 12); } catch (e) { /* ignore */ }
  if (typeof touchHitFx === 'function') touchHitFx(kind, q, d);   /* 12-20 手機：自己按的鍵碰到球就閃金光（17-touch.js） */
  if (typeof fpHit === 'function') fpHit(b, kind, d);   /* 測試只抽出這個函式時沒有 fpHit */
  if (typeof fpbImpact === 'function') fpbImpact(b, kind, d);   /* 12-17 第一人稱看自己的身體：碰球那一下手被球推一下（11-z-fp-body.js） */
}
// ---- 12-11 擊中停頓（使用者選三段比較：關／輕 0.03 秒／中 0.06 秒）----
// 只停「畫面」：球畫在碰到的地方停一下，再用 0.05 秒追回真正的位置（像炸出去）。物理、按鍵、移動、連線、伺服器都照跑，別人的畫面不受影響。
// 只用在自己打、打完下一球不是自己接的：扣球、跳發／站發、攔死。接球、舉球不停（要馬上看球路）。
// 12-29 使用者「扣球跟發球會頓一下欸」：測試站也改成預設關（以前預設「中」，他感覺像卡住），舊的選擇不再讀。要比較：左邊小按鈕，或網址 ?hs=0／1／2，只有這一次有效；正式站一律關。
const HSTOP = { lv: 0, list: [], saved: null, ft: 0, lastT: 0, el: null };
const HSTOP_DUR = [0, 0.03, 0.06], HSTOP_NAME = ['關', '輕', '中'];
(function hsInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('hs');
    if (u != null && /^[012]$/.test(u)) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!test) return;
  HSTOP.lv = v ?? 0;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; HSTOP.el = el;
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:42%;z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '停頓 ' + HSTOP_NAME[HSTOP.lv]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); HSTOP.lv = (HSTOP.lv + 1) % 3; show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);   /* 12-18 收進「測試」那一顆（02-render-setup.js testDock） */
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
function vbHitStop(b, k) {   // k＝這一下打得多好（0～1），越好停越久
  if (!HSTOP.lv || reduceMotion || !b || !b.m || RP.on) return;
  let dur = HSTOP_DUR[HSTOP.lv] * (0.6 + 0.4 * clamp(k, 0, 1)) * (b.smash && b.smash.mine ? 1 + 1.1 * b.smash.S : 1);   /* 重扣多停一點，球像炸出去 */
  if (HSTOP.ft > 40) return;   /* 每秒不到 25 張：本來就卡，再停會像當機 */
  if (HSTOP.ft > 25) dur *= 0.5;   /* 每秒 25～40 張（手機常見）：停短一點 */
  HSTOP.list = HSTOP.list.filter((h) => h.b !== b);
  HSTOP.list.push({ b, p: b.m.position.clone(), t0: performance.now(), hold: dur * 1000, cu: 50 });
  FP_HIT.stop = Math.max(FP_HIT.stop, dur + 0.02);   /* 第一人稱揮臂的手也一起定住 */
}
// renderScene 畫之前把球換到「顯示的位置」，畫完馬上換回真正位置（判定、連線永遠看真正位置）
const hsBack = (h, now) => { const w = clamp((now - h.t0 - h.hold) / h.cu, 0, 1); return h.soft ? w * (2 - w) : w * w; };   // 停完以後追回真正位置的幾成；soft＝電腦舉球，離手馬上往上走、最後順順接回去（07-z-ai-look.js）
function hsSwap(on) {
  if (!on) { if (HSTOP.saved) { for (const [m, p] of HSTOP.saved) { m.position.copy(p); m.updateMatrixWorld(); } HSTOP.saved = null; } return; }
  const now = performance.now(); if (HSTOP.lastT) { const d = Math.min(100, now - HSTOP.lastT); HSTOP.ft = HSTOP.ft ? HSTOP.ft * 0.9 + d * 0.1 : d; } HSTOP.lastT = now;
  if (!HSTOP.list.length) return;
  const saved = [];
  HSTOP.list = HSTOP.list.filter((h) => {
    const u = now - h.t0; if (u >= h.hold + h.cu || !h.b.m.parent) return false;
    if (h.soft) ailHoldT(h); const real = h.b.m.position.clone(), e = hsBack(h, now);
    saved.push([h.b.m, real]); h.b.m.position.lerpVectors(h.p, real, e); if (h.soft) h.b.m.position.y -= ailHoldDip(h, now); h.b.m.updateMatrixWorld(); return true;
  });
  HSTOP.saved = saved.length ? saved : null;
}
// ---- 自己碰到球的撞擊感（2026-12-01 使用者：第一人稱扣球、接球、攔網碰到球都沒感覺）。只有畫面，判定和球路不看這裡 ----
//   手：照來球速度被撞開再彈回來（彈簧）——攔網往後推、手腕往後折；接球往下壓；扣球手在球上停一瞬間再甩出去
//   鏡頭：往受力方向頓一下；球的位置：放射狀衝擊線＋閃光。p／r 給 js/fp-arms.js 用（鏡頭座標：公尺、弧度）
const FP_HIT = { p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, rv: 0, pitch: 0, pv: 0, roll: 0, lv: 0, stop: 0, fx: [] };
const FP_HV = new THREE.Vector3();
function fpMyTouch(kind, d) {   // 這一下是不是我碰的（連線時伺服器判的攔網也會走到這裡，所以看動作和距離，不看誰送來的）
  if (!walk.on || (VM.on && roomSpectator())) return false;
  if (kind === 'block') return !!(walk.air && walk.air.block) && d < 1.6;
  if (kind === 'spike' || kind === 'tip') return !!walk.swing && d < 1.5;
  if (kind === 'bump' || kind === 'dig') return d < 1.9 && !!(walk.recv || walk.dive || walk.down > 0 || pose === 'bumpHit');
  return false;
}
function fpHit(b, kind, d) {
  if (!fpMyTouch(kind, d)) return;
  const F = FP_HIT, hit = kind === 'spike', speed = hit ? b.v.length() : b.fpSpeed || 8, k = hit ? clamp((speed - 8) / 20, 0.15, 1) : kind === 'tip' ? 0.1 : clamp((speed - 3) / 19, 0.12, 1);
  if (kind === 'block') { F.v.add(FP_HV.set(0, 0.25, 1).multiplyScalar(1.0 + 1.7 * k)); F.rv += 6 + 9 * k; F.pv += 0.35 + 0.75 * k; }
  else if (hit || kind === 'tip') { F.v.add(FP_HV.set(0, 0.1, 1).multiplyScalar(0.3 + 0.9 * k)); F.rv += 1 + 3 * k; F.pv -= 0.25 + 0.65 * k; F.lv -= 0.15 + 0.45 * k; F.stop = hit ? 0.03 + 0.025 * k : 0; }
  else { F.v.add(FP_HV.set(0, -1, 0.35).multiplyScalar(2.6 + 3.4 * k)); F.rv += 2 + 5 * k; F.pv -= 0.25 + 0.6 * k; }
  if (!reduceMotion && kind !== 'tip') fpHitFx(b.m.position, kind, k, d);
}
// 平的特效（光圈、護盾）共用的材質：雙面一次畫完。分兩次畫的話樣子一樣，但是出現的時候每張都要重新核對畫法，第一次還要當場編譯兩種（慢手機頓 0.1 秒）
const fxFlat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...o });
function fxFlatWarm() { const g = new THREE.PlaneGeometry(0.1, 0.1), c = document.createElement('canvas'); c.width = c.height = 4; return [{ toneMapped: false }, {}, { toneMapped: false, map: new THREE.CanvasTexture(c) }].map((o) => new THREE.Mesh(g, fxFlat(o))); }   // 進場時先備好這三種畫法（vbWarmFx）
// 衝擊線：10 幾根尖尖的三角形往外射，中間閃一下；固定在碰球的地方、永遠正對鏡頭（離鏡頭近就縮小，不會蓋住整個畫面）
function fpHitFx(pos, kind, k, d) {
  const n = 9 + Math.round(7 * k), P = new Float32Array(n * 9), g = new THREE.Group(), col = kind === 'spike' ? '#FFD75A' : kind === 'block' ? '#BFE9FF' : '#FFFFFF';
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.6 * fxRandom()) / n) * Math.PI * 2, r0 = 0.62 + 0.2 * fxRandom(), r1 = r0 + (0.35 + 0.75 * fxRandom()) * (0.7 + 0.6 * k), w = 0.035 + 0.03 * fxRandom(), c = Math.cos(a), s = Math.sin(a);
    P.set([c * r0 - s * w, s * r0 + c * w, 0, c * r0 + s * w, s * r0 - c * w, 0, c * r1, s * r1, 0], i * 9);
  }
  const M = (color, opacity) => fxFlat({ color, opacity, depthTest: false, toneMapped: false });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const rays = new THREE.Mesh(geo, M(col, 0.95)), ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 40), M('#FFFFFF', 0.8)), core = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), M('#FFFFFF', typeof FPT !== 'undefined' && FPT.on ? 0 : 0.55 + 0.3 * k));   /* 樣板一球：中間那片白光會把球蓋白，不畫 */
  for (const m of [core, ring, rays]) { m.renderOrder = 21; m.frustumCulled = false; m.userData.noPick = true; g.add(m); }
  g.position.copy(pos); g.quaternion.copy(camera.quaternion); scene.add(g);
  FP_HIT.fx.push({ g, rays, ring, core, t: 0, life: 0.17 + 0.1 * k, size: (0.2 + 0.16 * k) * clamp(d / 0.9, 0.45, 1.3) });
}
function fpHitStep(dt) {
  const F = FP_HIT; for (const b of balls) b.fpSpeed = b.v.length();   // 記住碰到之前的球速（碰到的那一刻球速已經變了）
  for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 240) {   // 手的彈簧晃兩三下就停；鏡頭的比較硬，頓一下就回來
    const h = Math.min(t, 1 / 240); F.v.addScaledVector(F.p, -430 * h).multiplyScalar(Math.exp(-17 * h)); F.p.addScaledVector(F.v, h);
    F.rv = (F.rv - 520 * F.r * h) * Math.exp(-15 * h); F.r += F.rv * h;
    F.pv = (F.pv - 620 * F.pitch * h) * Math.exp(-26 * h); F.pitch += F.pv * h; F.lv = (F.lv - 620 * F.roll * h) * Math.exp(-26 * h); F.roll += F.lv * h;
  }
  if (F.p.length() > 0.15) F.p.setLength(0.15); F.r = clamp(F.r, -0.35, 0.75); F.stop = Math.max(0, F.stop - dt);
  F.fx = F.fx.filter((x) => {
    x.t += dt; const u = x.t / x.life; if (u >= 1 || !x.g.parent) { vmFxDrop(x.g); return false; }
    const e = 1 - (1 - u) * (1 - u); x.g.quaternion.copy(camera.quaternion); x.g.scale.setScalar(x.size);
    x.rays.scale.setScalar(0.7 + 0.75 * e); x.rays.material.opacity = 0.95 * (1 - u * u); x.ring.scale.setScalar(0.8 + 1.5 * e); x.ring.material.opacity = 0.8 * (1 - u);
    x.core.scale.setScalar(1.1 - 0.7 * e); x.core.material.opacity *= Math.exp(-dt * 16); return true;
  });
}
// ---- 球的軌跡光帶（每一顆球、每種模式都一樣，取代原本那條 1 像素的細線）----
// 每次碰球都從碰球點長出一條新光帶：面向鏡頭的彩帶＝外層柔光＋內層亮芯，越靠近球越寬越亮、尾巴細而淡，走過的路過一下子自己淡掉。
// 顏色＝這一下打得好不好：金＝PERFECT（扣得重、舉好、接好、攔死）、綠＝普通（GOOD、TOUCH OUT、碰手撐起）、紅＝沒做好（BAD、被打穿）。攔網的品質：攔死 1、打穿 0.3、其他碰到 0.7。
// 球身外面套一圈同色光圈（永遠面向鏡頭），光帶在球那一端跟光圈一樣寬，往後收成尾巴。
// 球停住、被拿起來或收走、再被碰到，舊光帶和光圈就淡出並釋放，不會殘留在場上。
// 12-29 使用者「球落地之後就沒有光圈跟軌跡了為什麼」：以前一碰地就收，不到半秒淡完，快球整條才飛半秒＝幾乎沒看到。
//   現在落地後，從打出去到落地那一段停在原地 1 秒再淡掉（彈起來之後不接著畫，同時只留一條）；光圈跟著球彈，球停住才淡掉。下一球發球前球一收走就全部收掉
const TRAIL = { list: [], max: 160, step: 0.12, tex: null, halo: null, haloR: BALL_R * BALL_VIS * 1.45, hold: 1000 /* 落地後軌跡停多久（毫秒） */ };
const TR_V = new THREE.Vector3(), TR_S = new THREE.Vector3(), TR_D = new THREE.Vector3(), TR_P = new THREE.Vector3();
function vbTrailAt(p, m) { const v = p.clone(); v.y += ballDrawUp(p.x, p.y, p.z, 1, m); return v; }   /* 跟畫面上的球對齊（貼近地面的球畫的時候有往上抬） */
// 光帶的點＝畫面上的球（2026-11-20 使用者回報光環破圖、鋸齒）：連線加入者的球位置每收到一次資料會小跳一下、畫的時候再平滑掉（wireVisualError）；碰球時球會被拉到手上（pull）——都算進去
function vbTrailHead(b) {
  const v = b.m.position.clone();
  netPocket(b, vmWireShown(b, v)); if (!b.netPk) netKeepOut(b, v);
  const U = b.m.userData; if (U.lock && U.pull) v.set(v.x + U.pull.x, v.y + U.pull.y, v.z + U.pull.z);
  v.y += ballDrawUp(v.x, v.y, v.z, 1, b.m); return v;
}
function vbTrailColor(q) { return new THREE.Color(q >= 0.88 ? '#FFCF33' : q >= 0.6 ? '#45F0A0' : '#FF4560'); }
function vbTrailTex() {   // 橫切面的柔邊：中間不透明、兩邊漸漸透明
  if (TRAIL.tex) return TRAIL.tex;
  const c = document.createElement('canvas'); c.width = 2; c.height = 64;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
  for (const [s, v] of [[0, 0], [0.05, 110], [0.12, 230], [0.18, 255], [0.82, 255], [0.88, 230], [0.95, 110], [1, 0]]) g.addColorStop(s, `rgb(${v},${v},${v})`);
  x.fillStyle = g; x.fillRect(0, 0, 2, 64); TRAIL.tex = new THREE.CanvasTexture(c); return TRAIL.tex;
}
function vbHaloTex() {   // 光圈：一圈實心色環＋外面一點柔光，裡面淡淡一層
  if (TRAIL.halo) return TRAIL.halo;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [s, a] of [[0, 0.2], [0.58, 0.3], [0.63, 1], [0.86, 1], [0.92, 0.45], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); TRAIL.halo = new THREE.CanvasTexture(c); return TRAIL.halo;
}
// 12-17 使用者「光圈應該是每個角度看都是完整圓」：被人、網子、地板擋住的那段光圈照原本亮度畫（只畫球外面那一圈，不蓋到球上）
function vbHaloRingTex() {
  if (TRAIL.haloRing) return TRAIL.haloRing;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [s, a] of [[0, 0], [0.67, 0], [0.7, 1], [0.86, 1], [0.92, 0.45], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`);   /* 0.69＝球的邊（光圈半徑是球的 1.45 倍） */
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); TRAIL.haloRing = new THREE.CanvasTexture(c); return TRAIL.haloRing;
}
// ---- 12-17 使用者「球的優先級是不是應該要最高、不應該被遮住」：球、地上的落點圈、光圈、光帶被網子／身體擋住的那一段，畫淡淡一層（只畫被擋住的地方：GreaterDepth）。
//   不直接蓋在最上面：前後關係（球在網子前還是後）照樣看得出來。體力圈不做（12-17 使用者嫌隊友的體力圈蓋到自己）
const XRAY = { op: 0.4, ballGeo: null, ballMat: null };
function vbXray(obj, op = XRAY.op) {
  if (!obj || obj.userData.xray) return obj && obj.userData.xray;
  const mat = obj.material.clone(); mat.depthFunc = THREE.GreaterDepth; mat.depthWrite = false; mat.transparent = true; mat.opacity = (obj.material.opacity ?? 1) * op;
  const cut = obj.material.userData.cut; if (cut) mapCutMat(mat);   /* 埋在沙、雪、水裡的那一段不透出來（03-z-map-scene.js mapCutY） */
  const g = obj.isSprite ? new THREE.Sprite(mat) : new THREE.Mesh(obj.geometry, mat);
  g.renderOrder = 40; g.frustumCulled = false; g.raycast = () => {}; g.userData.noPick = true; g.userData.op = op;
  g.onBeforeRender = function () { if (obj.isSprite) this.matrixWorld.copy(obj.matrixWorld);   /* 光圈每格在畫之前才對到球（vbHaloSprite），照它畫完的位置 */ this.material.opacity = (obj.material.opacity ?? 1) * this.userData.op; if (cut) this.material.userData.cut.value = cut.value + (obj.userData.cutUp || 0); };
  obj.add(g); obj.userData.xray = g; return g;
}
function vbXrayDrop(obj) { const g = obj && obj.userData.xray; if (g) { g.material.dispose(); obj.userData.xray = null; } }
function vbXrayBallMat() { if (!XRAY.ballGeo) { XRAY.ballGeo = new THREE.SphereGeometry(BALL_R * BALL_VIS * 1.03, 24, 16); XRAY.ballMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.5, depthWrite: false, depthFunc: THREE.GreaterDepth, toneMapped: false, fog: false }); } return XRAY.ballMat; }
// 球本身：被擋住的地方畫一層淡白色的球形（每格看球有沒有在飛：放在地上、拿在手上的球不畫）
function vbXrayBalls() {
  vbXrayBallMat();
  for (const b of balls) {
    const m = b.m; if (!m) continue;
    let g = m.userData.xrayBall;
    if (!g) {
      g = m.userData.xrayBall = new THREE.Mesh(XRAY.ballGeo, XRAY.ballMat); g.renderOrder = 40; g.frustumCulled = false; g.raycast = () => {}; g.userData.noPick = true; g.matrixAutoUpdate = false;
      g.onBeforeRender = function () { const u = m.userData; if (u.drawAt && u.drawF === frameNo) { const k = u.drawK || 1; this.matrixWorld.makeScale(k, k, k).setPosition(u.drawAt); } };   /* 球畫在哪（貼地抬高、拉到手上、連線平滑）就跟到哪 */
      m.add(g);
    }
    if (typeof FPT !== 'undefined' && FPT.on && (b.squash > 0 || (FPBODY.act && m.position.distanceTo(camera.position) < 1.2))) { g.visible = false; continue; }   /* 12-29 樣板一球：球打扁那一下這一層沒跟著扁，球會白掉一塊；第一人稱自己的手指在球前面也被塗白 */
    if (BALL_OPEN.sand && m.userData.wsq) { g.visible = false; continue; }   /* 沙、雪、水上落地壓扁那一下：這層沒跟著扁，球面會白掉一塊 */
    g.visible = !RP.on && m.position.y > BALL_R + 0.06 && b.v && b.v.lengthSq() > 1 && !(b.rest > 0.05);
  }
}
function vbHaloSprite(col) {
  const sp = new THREE.Sprite(mapCutMat(new THREE.SpriteMaterial({ map: vbHaloTex(), color: col, transparent: true, depthWrite: false, toneMapped: false })));
  sp.renderOrder = 13; sp.visible = false; sp.userData.noPick = true; scene.add(sp);
  // 2026-11-19 使用者回報光圈一格一格跳、沒跟到球：連線時畫面上的球是平滑過的位置（vmWireRender），光圈以前用物理位置；改成畫光圈前直接對到這一格球畫的位置
  sp.onBeforeRender = function () { const m = this.userData.ballMesh, P = m && m.userData.drawAt; if (P && m.userData.drawF === frameNo) { this.position.copy(P); this.updateMatrixWorld(); const k = m.userData.drawK || 1; if (k > 1) { const e = this.matrixWorld.elements; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] *= k; } /* 手機遠處的球畫大：光圈一起放大 */ this.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, this.matrixWorld); }
    this.material.userData.cut.value = mapCutY(this.position.x, this.position.z); this.userData.cutUp = m && !BALL_OPEN.wet && m.position.y < BALL_R - 0.008 ? 0.07 : 0; /* 釘在沙裡：旁邊拱起來的沙堆也算地面 */ };
  return sp;
}
function vbTrailMesh(add, cap) {
  const n = cap || TRAIL.max, geo = new THREE.BufferGeometry(), I = new Uint16Array((n - 1) * 6), uv = new Float32Array(n * 4);
  for (let i = 0; i < n - 1; i++) I.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6);
  for (let i = 0; i < n; i++) uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 8), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.setDrawRange(0, 0);
  const m = new THREE.Mesh(geo, mapCutMat(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, alphaMap: vbTrailTex(), depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })));
  m.frustumCulled = false; m.renderOrder = add ? 13 : 12; m.visible = false; m.userData.noPick = true; m.userData.cap = n; scene.add(m); return m;
}
function vbTrailStart(b, q, kind) {
  if (!b || !b.m) return;
  b.trQ = q;   /* 12-17 跳字的評價照這個（跟光帶顏色同一個數） */
  const now = performance.now();
  for (const T of TRAIL.list) if (T.b === b) { vbTrailEnd(T, 3.5); T.halo.visible = false; T.noHalo = true; }   // 同一顆球再被碰到：舊的快速淡掉，光圈換新的
  const T = { b, q, kind, pts: [{ p: vbTrailAt(vmWireShown(b, b.m.position.clone()), b.m), t: now, s: 0 }], live: true, fade: 1, rate: 2, t0: now };
  TRAIL.list.push(T); vbTrailDress(T);
  while (TRAIL.list.length > 12) vbTrailDrop(TRAIL.list[0]);
}
// 做出這條光帶要畫的東西（設定切換樣式時舊的收掉、照同一條路重做）
function vbTrailDress(T) {
  if (T.glow) for (const o of [T.glow, T.core, T.halo]) { scene.remove(o); if (o !== T.halo) o.geometry.dispose(); o.material.dispose(); vbXrayDrop(o); }
  const style = T.style = inkStyle(T.kind), col = T.col = style ? inkCol(vbTrailColor(T.q)) : vbTrailColor(T.q);   /* style：新樣式（11-z-trail-ink.js）；0＝這裡原本的光帶 */
  T.glow = style ? inkMesh() : vbTrailMesh(); T.core = vbTrailMesh(true); T.halo = vbHaloSprite(col); T.halo.userData.ballMesh = T.b.m; if (style) T.halo.material.map = inkHaloTex(style);
  vbXray(T.glow, 0.35); vbXray(T.core, 0.35); vbXray(T.halo, 1).material.map = vbHaloRingTex();   /* 光帶被擋住的那一段淡淡畫出來；光圈被擋住照樣整圈 */
}
function vbTrailEnd(T, rate) { if (T.live || T.hold) { T.live = false; T.hold = false; T.rate = rate; } }
function vbTrailLand(b, p) {   // 這顆球第一次碰地：p＝落點。軌跡停在這裡，之後只有光圈跟著球
  for (const T of TRAIL.list) if (T.b === b && T.live) {
    const P = T.pts, last = P[P.length - 1], at = vbTrailAt(p, b.m), now = performance.now(), d = at.distanceTo(last.p); if (d > 0.01) P.push({ p: at, t: now, s: last.s + d }); if (P.length > TRAIL.max) P.shift();
    for (const O of TRAIL.list) if (O !== T && O.hold) { O.hold = false; O.rate = 2.2; }
    T.live = false; T.hold = true; T.land = now; T.rate = 2.2; T.hf = 1;
  }
}
function vbTrailDrop(T) {
  for (const m of [T.glow, T.core]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); vbXrayDrop(m); }
  scene.remove(T.halo); T.halo.material.dispose(); vbXrayDrop(T.halo);
  const i = TRAIL.list.indexOf(T); if (i >= 0) TRAIL.list.splice(i, 1);
}
function vbTrailClear() { while (TRAIL.list.length) vbTrailDrop(TRAIL.list[0]); }
// 每一幀：跟著球加點、判斷該不該收尾、重算面向鏡頭的彩帶
function vbTrailStep(dt) {
  vbXrayBalls();   /* 球被擋住的地方畫淡淡一層 */
  if (!TRAIL.list.length) return;
  const now = performance.now();
  for (const T of TRAIL.list.slice()) {
    const b = T.b, p = b.m.position, P = T.pts;
    if (T.live) {
      if (!b.m.parent || !balls.includes(b)) vbTrailEnd(T, 6);
      else if (HSTOP.list.some((h) => h.b === b && !(h.soft && now - h.t0 > h.hold))) { /* 擊中停頓中：光帶和光圈也停在碰到的地方 */ }
      else {
        const last = P[P.length - 1];
        const hp0 = vbTrailHead(b), sf = HSTOP.list.find((h) => h.b === b && h.soft); if (sf) hp0.lerpVectors(sf.p, hp0.clone(), hsBack(sf, now));   /* 光圈跟著畫面上的球 */
        if (P.length < 2 || last.p.distanceTo(P[P.length - 2].p) >= TRAIL.step) P.push({ p: hp0, t: now, s: last.s + hp0.distanceTo(last.p) }); else { last.p.copy(hp0); last.t = now; if (P.length > 1) last.s = P[P.length - 2].s + hp0.distanceTo(P[P.length - 2].p); }
        if (P.length > TRAIL.max) P.shift();
        if (p.y <= BALL_R + 0.03 && now - T.t0 > 150) vbTrailLand(b, p); else if (b.rest > 0.05 || now - T.t0 > 7000) vbTrailEnd(T, 2.2);   // 落地（輕輕的、滾的；重的在 vbFloorImpact）／停住／飛太久
      }
    }
    if (!T.live) {
      const gone = !b.m.parent || !balls.includes(b), d = dt || 0.016; if (gone) { T.hold = false; T.rate = Math.max(T.rate, 6); }
      if (T.hold && now - T.land > TRAIL.hold) T.hold = false;
      if (!T.hold) T.fade = Math.max(0, T.fade - d * T.rate);
      if (T.land) { if (T.noHalo) T.hf = 0; else if (gone || now - T.land > 5000 || (!T.hold && !BALL_OPEN.wet /* 水田：球停了還浮在水面上晃，光圈繼續跟；沙灘、雪地：球一碰地就不動，光圈至少跟軌跡一起留 1 秒 */) && (b.rest > 0.05 || p.y < BALL_R + 0.06 && !b.floorHeld /* 連線等裁判判落地：速度先歸零，球還在低低彈 */ && b.v.lengthSq() < 0.04)) T.hf = Math.max(0, T.hf - d * (gone ? 6 : 2.2)); }
      if (T.fade <= 0 && !(T.hf > 0)) { vbTrailDrop(T); continue; }
    }
    if (T.hold && BALL_OPEN.sand && !BALL_OPEN.wet) { const e = vbTrailHead(b), l = P[P.length - 1].p; if (Math.hypot(e.x - l.x, e.z - l.z) < 0.3) l.copy(e); }   /* 沙灘、雪地：球陷下去，軌跡尾端跟著 */
    if (T.land) T.landK = Math.min(1, (now - T.land) / 180);
    vbTrailBuild(T, T.glow, TRAIL.haloR, 0.85, 0, T.land || now);
    vbTrailBuild(T, T.core, TRAIL.haloR * 0.45, 0.2, 0.15, T.land || now);   /* 中間一條疊加的亮芯，讓光帶有發光感 */
    const h = T.halo, hp = T.land && !T.noHalo ? vbTrailHead(b) : P[P.length - 1].p;   /* 光圈跟著球；碰到的瞬間先放大一點再縮回來 */
    h.visible = !RP.on && !T.noHalo; if (h.visible) { h.position.copy(hp); h.scale.setScalar(2 * TRAIL.haloR * (1 + 0.4 * Math.max(0, 1 - (now - T.t0) / 180))); h.material.opacity = (T.land ? T.hf : T.fade) * clamp((hp.distanceTo(camera.position) - 0.5) / 1.5, 0, 1); }
  }
}
function vbTrailBuild(T, m, W, A, white, now, replay) {   // replay＝重播自己畫的光帶（現場的光帶在重播時藏起來）
  if (T.style) { if (m.userData.ink) inkBuild(T, m, now, replay); else m.visible = false; return; }
  const P = T.pts, n = Math.min(P.length, m.userData.cap || TRAIL.max), geo = m.geometry, cam = camera.position;
  m.visible = (replay || !RP.on) && n >= 2 && T.fade > 0; if (!m.visible) return;
  const pa = geo.attributes.position.array, ca = geo.attributes.color.array, c = T.col;
  const r = c.r + (1 - c.r) * white, g = c.g + (1 - c.g) * white, bl = c.b + (1 - c.b) * white; m.material.userData.cut.value = mapCutY(P[n - 1].p.x, P[n - 1].p.z);
  for (let i = 0; i < n; i++) {
    const q = P[i].p; TR_D.subVectors(P[Math.min(n - 1, i + 1)].p, P[Math.max(0, i - 1)].p); TR_V.subVectors(cam, q); TR_S.crossVectors(TR_D, TR_V);
    // 寬度方向要連續：球幾乎正對鏡頭飛（外積很小）時沿用上一段的方向；跟上一段相反就翻回來（以前會左右亂翻成鋸齒）
    const L = TR_S.length(), Lr = L / ((TR_D.length() * TR_V.length()) || 1);
    if (Lr > 0.12) { TR_S.multiplyScalar(1 / L); if (i > 0 && TR_S.dot(TR_P) < 0) TR_S.negate(); } else if (i > 0) TR_S.copy(TR_P); else if (L > 1e-6) TR_S.multiplyScalar(1 / L); else TR_S.set(0, 1, 0);
    TR_P.copy(TR_S);
    const u = i / (n - 1), age = (now - P[i].t) / 1000, w = W * (0.3 + 0.7 * Math.pow(u, 0.7)) * (0.7 + 0.3 * T.fade);
    const near = clamp((TR_V.length() - 0.5) / 1.5, 0, 1);   /* 貼著鏡頭的那一段淡掉，第一人稱碰球時不會整個畫面一片色 */
    const al = A * (0.12 + 0.88 * Math.pow(u, 1.1)) * clamp(1 - (age - 1.2) / 0.8, 0, 1) * T.fade * near;
    pa[i * 6] = q.x + TR_S.x * w; pa[i * 6 + 1] = q.y + TR_S.y * w; pa[i * 6 + 2] = q.z + TR_S.z * w;
    pa[i * 6 + 3] = q.x - TR_S.x * w; pa[i * 6 + 4] = q.y - TR_S.y * w; pa[i * 6 + 5] = q.z - TR_S.z * w;
    ca[i * 8] = ca[i * 8 + 4] = r; ca[i * 8 + 1] = ca[i * 8 + 5] = g; ca[i * 8 + 2] = ca[i * 8 + 6] = bl; ca[i * 8 + 3] = ca[i * 8 + 7] = al;
  }
  geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; geo.setDrawRange(0, (n - 1) * 6);
}
// 打擊感：鏡頭震動（秒數、最大幅度 m、多遠以內才震）
const VB_HIT_SHAKE = { spike: [0.26, 0.085, 8], block: [0.26, 0.075, 8], bump: [0.16, 0.04, 5], dig: [0.16, 0.04, 5], set: [0.09, 0.016, 4], tip: [0.08, 0.014, 4] };
function vbShake(t, amp) { if ((VB.shake || 0) > 0 && (VB.shakeA || 0) * VB.shake / (VB.shakeT || 1) >= amp) return; VB.shake = t; VB.shakeT = t; VB.shakeA = amp; }
// 碰球的震動：往下一沉、彈回來、晃一兩下就停（2027-01-02 使用者「玩家視角更舒服」）。以前每一格各抽一個亂數，扣到那一下畫面一格上、一格下跳 5～8 公分，看起來是抖不是力道
//   力道、多久停照舊用 VB_HIT_SHAKE；還在晃又碰到球就接著晃，不會跳一下
const SHK = { l: 0, a: 0, d: 12, v: 0, u: 0 }, SHK_W = 2 * Math.PI * 4.5;   // 每秒晃 4.5 次
function camShake(dt) {
  const s = VB.shake || 0, c = Math.cos(SHK_W * dt), n = Math.sin(SHK_W * dt);
  if (s > SHK.l || (s > 0 && VB.shakeA !== SHK.a)) { const v = (SHK.a = VB.shakeA) * SHK_W * 1.3; SHK.v = Math.min(SHK.v, -v); SHK.u = v * (fxRandom() < 0.5 ? -0.4 : 0.4); SHK.d = 3 / VB.shakeT; }
  SHK.l = VB.shake = Math.max(0, s - dt); const d = SHK.d, e = Math.exp(-d * dt), go = (x, v) => { const q = (v + d * x) / SHK_W; return [e * (x * c + q * n), e * (v * c - (SHK_W * x + d * q) * n)]; };
  [VB.sy, SHK.v] = go(VB.sy || 0, SHK.v); [VB.sx, SHK.u] = go(VB.sx || 0, SHK.u);
  if (!VB.shake && Math.abs(VB.sy) + Math.abs(VB.sx) < 0.001) VB.sy = VB.sx = SHK.v = SHK.u = 0;
}
// 蓋滿畫面的一層（白光、壓暗、放射線）：亮一下再淡掉，播完真的收起來
//   12-15：以前只是變透明、一直留著 → 顯示卡之後每一格都要多疊整個畫面（量到電腦每格多約 0.3 毫秒）；也不再為了重播強迫整頁重新排版
function fxFade(el, o, ms, delay = 0, scale = 1, ease = 'ease-in') {
  for (const a of el._fa || []) a.cancel(); el.style.display = 'block'; const t = { duration: ms, delay, fill: 'both' };
  const a = el.animate([{ opacity: o }, { opacity: 0 }], { ...t, easing: ease }); el._fa = [a]; if (scale !== 1) el._fa.push(el.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }], { ...t, easing: 'ease-out' }));
  a.onfinish = () => { el.style.display = 'none'; };
}
// 扣球：畫面邊緣白光閃一下
function vbScreenFlash(o) {
  let el = VB.flashEl; if (!el) { el = VB.flashEl = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:50;display:none;background:radial-gradient(ellipse at center,rgba(255,255,255,0) 35%,rgba(255,250,225,.85) 100%)'; document.body.appendChild(el); }
  fxFade(el, o, 220, 0, 1, 'ease-out');
}
// 球重重落地：球壓扁（照落下速度）、地板衝擊圈＋揚起的灰、近的話鏡頭震一下
function vbFloorImpact(b, p, vy) {
  if (typeof vbTrailLand === 'function') vbTrailLand(b, p);
  const k = clamp((vy - 2.5) / 9, 0, 1); if (vy < 2.5) return;
  b.fsq = { t: 0, dur: 0.1 + 0.08 * k, amt: (0.14 + 0.3 * k) * (BALL_OPEN.sand ? 0.35 : 1) };   /* 沙子軟，球壓扁得少 */
  const rip = typeof mfxRipple === 'function' && mfxRipple(b, p, k);   /* 新版特效的落地波紋（07-z-move-fx2.js） */
  if (b.smash && typeof smashFloor === 'function') smashFloor(b, p);   /* 扣過去的球砸地：不管多遠都有感（07-z-move-fx2.js） */
  if (typeof funRipple === 'function') funRipple(p, k);   /* 關燈模式：地板螢光波紋往外擴散（07-z-fun-mode.js） */
  if (mapSoft()) { const n = mapNail(b); mapSandHit(p, k, n, b.fallD); mapMound(b); const d = camera.position.distanceTo(p), q = Math.max(k * 0.8, n); if (q > 0.25 && d < 7) vbShake(0.12 + 0.12 * q, 0.06 * q * clamp(1.2 - d / 7, 0.3, 1)); return; }   /* 沙灘地圖：噴沙＋小坑，不畫木地板的白圈（03-z-map-scene.js） */
  if (!rip) { const g = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 40), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55 + 0.35 * k, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO }));   /* FLOOR_PO：遠處才不會被地板蓋掉（12-14 使用者：地上的波紋要留著） */
  g.rotation.x = -Math.PI / 2; g.renderOrder = 2; g.position.set(p.x, 0.02, p.z); scene.add(g);
  const t0 = performance.now(), life = 380 + 260 * k, grow = 3 + 6 * k;
  (function anim() { const e = (performance.now() - t0) / life; if (e >= 1 || !g.parent) { scene.remove(g); g.geometry.dispose(); g.material.dispose(); return; } const f = 1 - (1 - e) * (1 - e); g.scale.setScalar(1 + f * grow); g.material.opacity = (0.55 + 0.35 * k) * (1 - e); requestAnimationFrame(anim); })(); }
  const c = new THREE.Vector3(p.x, 0.05, p.z); vbBurst(c, '#E8DCC4', 8 + Math.round(14 * k), 1 + 1.6 * k, 0.06, true);
  const d = c.distanceTo(camera.position); if (k > 0.25 && d < 7) vbShake(0.12 + 0.12 * k, 0.05 * k * clamp(1.2 - d / 7, 0.3, 1));
}
function vbBurst(pos, color, n, speed, size = 0.05, flat = false) {
  if (!VB.dot) { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g0 = x.createRadialGradient(16, 16, 4, 16, 16, 16); g0.addColorStop(0, '#fff'); g0.addColorStop(0.6, 'rgba(255,255,255,.9)'); g0.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g0; x.fillRect(0, 0, 32, 32); VB.dot = new THREE.CanvasTexture(c); }   // 圓點（沒有貼圖時近看是方塊）
  const P = new Float32Array(n * 3), V = [];
  for (let i = 0; i < n; i++) { P.set([pos.x, pos.y, pos.z], i * 3); const a = fxRandom() * Math.PI * 2, e = flat ? fxRandom() * 0.45 : fxRandom() * 2 - 1, r = Math.sqrt(1 - e * e), s2 = speed * (0.5 + fxRandom() * 0.7); V.push([Math.cos(a) * r * s2, e * s2, Math.sin(a) * r * s2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size: size * clamp(pos.distanceTo(camera.position) / 1.6, 0.3, 1), map: VB.dot, transparent: true, opacity: 1, depthWrite: false })); m.frustumCulled = false; scene.add(m);
  (VB.parts = VB.parts || []).push({ m, V, t: 0 });
}
// 第一次拿球、第一次碰球不卡（2026-12-02 量到：第一次拿球畫面停 0.5 秒、第一次舉球停 0.22 秒；其中約 0.1 秒是第一次放擊球聲時才做殘響）：
//   第一人稱的手、光帶、光圈、光點第一次出現時顯示卡要先把畫法準備好（編譯）。進遊戲後先在背景準備一次；
//   準備用的東西留著（藏起來）不釋放——釋放了，準備好的畫法也會跟著丟掉，第一次用時又要重來
const WARM = { done: false, keep: [], g: null, pool: new Map(), me: null };   // pool＝先做好、還沒上場的電腦球員（代號 → { av, key }，key＝外觀＋隊伍）；me＝自己的人（第三人稱）
// 12-19 開局卡頓：手機把畫面外的人省掉不畫（realCull），地板下準備的人等於沒畫 → 開賽那一格才一次送 100 多份模型資料（手機停 0.3～0.4 秒）。
//   準備中的人身上做記號（userData.warm）不省略，而且等遊戲真的畫過一格才藏起來／收掉（很卡的手機 0.12 秒可能一格都沒畫；最多等 1.5 秒）
async function vbWarmShown(ms = 120) {
  const f0 = VIEW_SNAP.f, t0 = performance.now();   /* VIEW_SNAP.f＝上一次真的畫出來是第幾格 */
  do { window.wakeRender?.(300); PHONE_PACE.paint = 0;   /* 載入畫面蓋著時畫得慢（14-loop entryCovered）：有人在等就馬上畫一格 */ await new Promise((r) => setTimeout(r, ms)); } while (VIEW_SNAP.f === f0 && performance.now() - t0 < 1500);
}
function vbWarmFx() {
  if (WARM.done || (typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE)) return; WARM.done = true;
  const wt0 = performance.now();   /* 12-15 開局卡頓紀錄：這次同步做了多久 */
  const far = new THREE.Vector3(0, -50, 0), show = [];
  const glow = vbTrailMesh(), core = vbTrailMesh(true), halo = vbHaloSprite(new THREE.Color('#FFFFFF')), ink = inkMesh(8);   /* 新舊兩種軌跡都準備：設定隨時可以切換 */
  for (const st of [1, 4]) renderer.initTexture(inkHaloTex(st)); renderer.initTexture(vbHaloRingTex());   /* 12-29 被擋住時的光圈以前第一次有人碰球才畫（iPhone 停的那格剛好多這一張圖） */
  for (const m of [glow, core, ink]) { m.geometry.setDrawRange(0, 6); }
  for (const m of [glow, core, ink, halo]) { m.position.copy(far); m.visible = true; show.push(m); WARM.keep.push(m); }
  vbRingsMake(); for (const m of [VB.ringLand, VB.ringFar, VB.ringSet, VB.ringPass]) { m.visible = true; show.push(m); }   // 地上的圈、發亮的球（以前另外同步編譯，而且編的是直接畫到螢幕的畫法，用不到）
  const ballW = [ballHot, ballMat, vbXrayBallMat()].map((mt) => { const b = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 12, 8), mt); b.position.copy(far); scene.add(b); show.push(b); WARM.keep.push(b); return b; });   // 12-15：一般的球也要（開賽前場上常常沒有球，第一顆球出來那格才編譯＋第一次畫）
  { const P = vbManualSetPathMake(); P.g.visible = true; show.push(P.g); }   // 按住 Q／E 時的舉球路線、落點圈（done 會再藏起來，之後照常由舉球開關）
  try { if (SFX.on) { if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)(); sfxBus(SFX.ctx); sfxWake(SFX.ctx); if (!SFX.recLoading) sfxLoad(); } } catch (e) { /* 不支援就安靜 */ }   // 擊球聲的球館殘響：第一次碰球才算要 0.1 秒（每一種碰球的第一下都會頓）
  vbBurst(far, '#FFFFFF', 2, 0);   // 光點：0.38 秒後自己收掉（同一種畫法的材質之後都共用）
  // 第一人稱的手（新角色）：先擺一次姿勢把它做出來，再跟著一起準備
  const hv = hands.visible;
  try { if (!armL.cur) { const p0 = pose; pose = 'hold'; applyPose(0, true); pose = p0; } fpArmLook(); fpRealArms(); } catch (e) { console.warn('[預先準備] 手', e); }
  hands.visible = true;
  const aim = vbAimMake(), sand = [...mapWarmList(), staRingMesh(), ...fxFlatWarm()];   // 體力圈、平的特效一起準備
  const sgr = srvGridMake(); sgr.visible = true; show.push(sgr); aim.visible = true; show.push(aim); for (const m of sand) { m.position.copy(far); scene.add(m); show.push(m); WARM.keep.push(m); }
  const done = () => { hands.visible = hv; for (const m of show) m.visible = false; vbWarmDraw([VB.ringLand, VB.ringFar, VB.ringSet, VB.ringPass, ...aim.children, sgr.cells, sgr.dot, halo, glow, core, ink, ...sand, ...ballW]); };
  try {
    // 要照遊戲真正的畫法準備：場景是先畫到後製用的暫存畫面（composer），不是直接畫到螢幕，兩種的畫法不一樣
    const rt = renderer.getRenderTarget(); renderer.setRenderTarget(vbWarmRT());
    let p = null; try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), null); } finally { renderer.setRenderTarget(rt); }
    if (p && p.then) p.then(done, done); else done();
  } catch (e) { done(); console.warn('[預先準備]', e); }
  vbWarmPeople(); if (typeof vbHitWarm === 'function') vbHitWarm();
  globalThis.vbPerfJob?.('準備', performance.now() - wt0);
}
// 2026-12-12 使用者：「剛開局都很卡」——球員的著色程式（約 25 種）以前都等到開賽那一格才編譯，電腦卡 0.8 秒、手機更久。
//   進遊戲後先做一男一女，放在地板下 50 公尺畫幾格（陰影的畫法只有真的畫才會編譯），畫完就收掉；程式留著（pinPrograms）。換比賽地圖（有霧）畫法不同，再做一次
// 12-13：編譯好還不夠，顯示卡第一次真的畫才會把它備妥（手機一個 30～60 毫秒）。平常藏著的東西（瞄準圈、舉球圈、光圈）每一格會自己關掉 →
//   用同一個材質做小小的分身，放在地板下 50 公尺畫幾格再收掉（材質是本尊的，不丟）
function vbWarmDraw(list) {
  const g = new THREE.Group(); g.position.set(0, -50, 0); g.scale.setScalar(0.001);
  for (const o of list) { const m = o.isSprite ? new THREE.Sprite(o.material) : o.isPoints ? new THREE.Points(o.geometry, o.material) : new THREE.Mesh(o.geometry, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.frustumCulled = false; m.renderOrder = o.renderOrder; m.raycast = () => {}; g.add(m); }
  scene.add(g); window.wakeRender?.(3000); setTimeout(() => scene.remove(g), 3000);
}
function vbWarmPeople() {
  if (!REAL_ON || (typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE)) return;
  const bits = warmMats(); bits.position.set(0, -50, 0); scene.add(bits);
  realPrep(bits).then(() => { renderer.shadowMap.needsUpdate = true; window.wakeRender?.(600); setTimeout(() => fxDrop(bits), 600); }).catch(() => fxDrop(bits));
  const codes = []; for (const sx of ['m', 'f']) for (let k = 0; k < 12; k++) { const c = aiLook(`ai${k < 6 ? 0 : 1}${k % 6}`), L = decodeLook(c).real; if (L && (L.sex ? 'f' : 'm') === sx) { codes.push(c); break; } }
  for (const c of codes) {
    const look = decodeLook(c); look.eq = { neck: 1, wrist: 1, glasses: 1, hat: 1 };   // 配件的畫法也一起
    const av = makeToyAvatar(look, 'orange'); av.g.scale.setScalar(AV_SCALE); av.g.position.set(0, -50, 0); av.g.userData.warm = true; scene.add(av.g);
    attachRealSoon(av, look, 'orange', 1, () => avInScene(av)).then((R) => R && R.ready).then(() => {
      renderer.shadowMap.needsUpdate = true; return vbWarmShown(600).then(() => fxDrop(av.g));
    }).catch((e) => { fxDrop(av.g); console.warn('[預先準備] 人物', e); });
  }
}
// 這場會上場的電腦球員：外觀照座位代號固定（aiLook），選位時就先一個一個做好藏著（一樣分段做，不卡選位畫面）、小地圖的頭像拍好，開賽時直接放上場（vmMkAi → vbWarmTake）
//   ids＝[[代號, 隊伍, 外觀（沒給＝照代號）]…]
// 真人的小地圖頭像：開賽前拍好（拍一張電腦 0.3 秒、手機更久）。晚進來的人、晚到的外觀也會再叫一次，拍過的不重拍
async function vbWarmHeads() {
  for (const code of [myChar(), ...[...NET.peers.values()].map((p) => p.ch)]) { if (VM.on) return; if (code && !TMAP_HEADS.has(code)) { tmapHead(code); await new Promise((r) => setTimeout(r, 120)); } }
}
async function vbWarmMatch(ids) {
  if (!VM.on && !WARM.done) { try { vbWarmFx(); } catch (e) { console.warn('[預先準備]', e); } }   // 12-16 開局卡頓：積分賽常在進球館 2.5 秒內就開賽，開機排的預先準備（約 40 個畫法，iPhone 停 0.2～0.6 秒）落在開賽後 1 秒左右 → 選位、開選單時就先做
  if (!REAL_ON || VM.on) return;
  vbWarmHeads();
  const todo = ids.map(([id, team, code]) => [id, team, code || aiLook(id)]).filter(([id, team, code]) => WARM.pool.get(id)?.key !== code + '|' + team); if (!todo.length) return;
  if (!WARM.g) { const g = WARM.g = new THREE.Group(); g.visible = false; g.matrixAutoUpdate = false; g.matrixWorldAutoUpdate = false; scene.add(g); }
  const shoot = async (code) => { if (!VM.on && code) { tmapHead(code); await new Promise((r) => setTimeout(r, 120)); } };   // 小地圖的頭像：一張一張拍，真人先拍、電腦做好一個拍一個（提早開賽也有一部分）
  for (const [id, team, code] of todo) WARM.pool.set(id, { key: code + '|' + team, av: null });
  for (const [id, team, code] of todo) {
    const W = WARM.pool.get(id); if (VM.on || !W || W.av || W.key !== code + '|' + team) continue;
    try {
      await warmRealLook(decodeLook(code), teamKit(team)); await realBreath(); if (VM.on || WARM.pool.get(id) !== W) continue;
      const av = W.av = makeAvatar('#F2B705', code, team, null, true); av.g.position.set(0, -50, 0); av.g.userData.warm = true; scene.add(av.g);
      await av.realSoon; if (av.real) await av.real.ready;
      await vbWarmShown(); delete av.g.userData.warm; if (WARM.pool.get(id) === W) { av.g.position.y = 0; WARM.g.add(av.g); }   // 在地板下 50 公尺真的畫幾格（模型才會送進顯示卡），再藏起來
      await shoot(code);
    } catch (e) { W.bad = true; console.warn('[預先準備] 電腦球員', id, e); }
  }
}
// 12-27 使用者「一進遊戲都會看到透明人 腳印有 但是沒有人 是不是加載太慢了」：跟電腦打、體驗場沒有選位畫面，載入畫面一收就開打，人那時才開始做
//   → 載入畫面還蓋著時先把這場的電腦做好（臉和頭髮一起下載，不要一個一個等），都看得到了才收；網路很慢最多等 ms，不會卡在載入畫面
async function vbWarmGate(ids, ms = 12000, tell) {
  if (!REAL_ON || VM.on) return;
  for (const [id, team] of ids) preloadHeadsFor(decodeLook(aiLook(id)), teamKit(team));
  vbWarmMatch(ids);
  const ok = (id) => { const W = WARM.pool.get(id); return !!(W && (W.bad /* 下載失敗：不用等他，開賽再做 */ || W.av && W.av.real && W.av.real.root.visible && !W.av.g.userData.warm)); }, me = () => !tpActive() || !!(TP.av && TP.av.real && TP.av.real.root.visible) /* 自己也要看得到 */, t0 = performance.now(), all = ids.length + 1;
  for (let n = -1; ;) { const k = ids.filter(([id]) => ok(id)).length + (me() ? 1 : 0); if (k !== n) { n = k; tell?.(k / all); } if (k >= all || performance.now() - t0 > ms) return; window.wakeRender?.(300); await new Promise((r) => setTimeout(r, 50)); }
}
//   12-14：認「外觀＋隊伍」不認座位——積分賽選位可以換位子，電腦照空位順序遞補，座位代號會變
function vbWarmTake(id, code, team) {
  const key = code + '|' + team, hit = [...WARM.pool].find(([k, W]) => W.key === key && W.av); if (!hit) return null;
  const av = hit[1].av; delete av.g.userData.warm; WARM.pool.delete(hit[0]); av.g.parent?.remove(av.g); if (av.real) REAL_AVS.add(av); av.poseC = null; av._rt = null; av._rgone = null; return av;
}
// 自己的人（第三人稱，tpBegin 的 TP.av）：以前開賽那一格才第一次做，球衣、頭髮的貼圖和模型全擠在同一格畫 → iPhone 開賽 0.05 秒時停 0.25～0.37 秒（12-14 錯誤紀錄）
//   選位時先做好、在地板下 50 公尺畫過再藏起來；只看第一人稱的人用不到，不做（少吃記憶體）
const warmMeKey = (team) => myChar() + '|' + team + '|' + JSON.stringify(readWornJersey() || 0);
function vbWarmMe(team) {
  if (!REAL_ON || VM.on) return;
  const rule = ROOM_VIEW.rule; if (FPBODY.lv !== 1 && (rule !== 'free' ? rule !== 'third' : !(TP.manual != null ? TP.manual : VBSettings.values.third))) return;   // 房主規定的視角開賽才鎖（roomViewLock），這裡直接看規則   /* 12-17 第一人稱也畫自己的身體（11-z-fp-body.js）時第一人稱也要 */
  const key = warmMeKey(team); if (WARM.me?.key === key) return;
  if (WARM.me) vbWarmDropMe();
  const av = makeAvatar(NET.color || '#F2B705', myChar(), team, readWornJersey(), true), W = WARM.me = { key, av }; av.g.position.set(0, -50, 0); av.g.userData.warm = true; scene.add(av.g);
  (async () => { await av.realSoon; if (av.real) await av.real.ready; if (FPBODY.lv === 1 && av.real) { try { addHandDetail(av.real); } catch (e) { /* 第一次進第一人稱再做 */ } }   /* 12-17 手上的指甲、指節先算好（約 70 ms），不要開賽才算 */ await vbWarmShown(); delete av.g.userData.warm; if (WARM.me === W) av.g.visible = false; })().catch((e) => console.warn('[預先準備] 自己', e));
}
function vbWarmDropMe() { const W = WARM.me; WARM.me = null; if (W) { REAL_AVS.delete(W.av); fxDrop(W.av.g); } }
function vbWarmTakeMe(team) { const W = WARM.me; if (!W) return null; if (W.key !== warmMeKey(team)) { vbWarmDropMe(); return null; } WARM.me = null; const av = W.av; delete av.g.userData.warm; if (av.real) REAL_AVS.add(av); av.poseC = null; av._rt = null; av._rgone = null; return av; }
function vbWarmClear() { vbWarmDropMe(); for (const { av } of WARM.pool.values()) if (av) { REAL_AVS.delete(av); fxDrop(av.g); } WARM.pool.clear(); }   // 沒上場的丟掉
// 選位、開賽前：沒有真人坐的位子就是電腦
//   積分賽：配對名單（plan）上就有自己哪一隊、有哪些 AI 帳號 → 照帳號的外觀做，跟進場後一樣（12-14：以前照座位做，外觀對不上全部白做）
function vbWarmSeats(picks, n) {
  const P = netRanked() ? rankedPlacementPlan() : null, me = (P?.picks || picks || []).indexOf(vmMe()); if (me >= 0) vbWarmMe(Math.floor(me / n)); peerTeams(P?.picks || picks, n);
  const bots = (P?.roster || []).flatMap((r, i) => (r?.bot && typeof r.bid === 'string' ? [['bot' + i, Math.floor(i / n), aiLook(r.bid)]] : []));
  if (bots.length) { if (REAL_ON && netRanked() && !VM.on) for (const [, team, code] of bots) preloadHeadsFor(decodeLook(code), teamKit(team));   /* 12-27 積分賽（載入畫面還蓋著）：臉和頭髮一起下載，不要一個人做完才抓下一個 */
    vbWarmMatch(bots); return; }
  const ids = []; for (let i = 0; i < n * 2; i++) if (!picks || !picks[i]) ids.push([`ai${Math.floor(i / n)}${i % n}`, Math.floor(i / n)]);
  vbWarmMatch(ids);
}
function vbParts(dt) {
  VB.parts = (VB.parts || []).filter((q) => {
    q.t += dt; const a = q.m.geometry.attributes.position;
    for (let i = 0; i < q.V.length; i++) { q.V[i][1] -= 5 * dt; a.setXYZ(i, a.getX(i) + q.V[i][0] * dt, a.getY(i) + q.V[i][1] * dt, a.getZ(i) + q.V[i][2] * dt); }
    a.needsUpdate = true; q.m.material.opacity = Math.max(0, 1 - q.t / 0.38);
    if (q.t > 0.38) { scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); return false; }
    return true;
  });
}
// 擊球聲（照真實球館錄音的特徵調）：排球被打到的聲音由三層組成——
//   1. 球皮的拍擊：幾毫秒的寬頻「啪」，打越用力越亮
//   2. 球本身的共鳴：球殼約 250 Hz、球裡的空氣約 1.05 kHz（被打到那一聲「砰」的音高），幾十毫秒就衰減
//   3. 碰到的東西：前臂墊球的悶擊、手掌扣球的響亮拍擊、手指舉球幾乎沒聲音、木地板的低頻「咚」、網繩的「嗡」
// 全部再過一個鐵皮球館的殘響（約 2 秒，越遠殘響比例越高）。真實比賽錄音裡擊球的主要能量在 150～300 Hz、後面拖著長殘響
const SFX = { on: true, ctx: null, floorT: 0, bus: null, noise: null };
// 12-10：iPad 有時不准開音效裝置（resume 被拒「Failed to start the audio device」）→ 接住錯誤，等玩家下一次點畫面或按鍵再試，不讓錯誤丟出來
// 12-25 玩家「一進比賽就沒有聲音」：從大廳換到比賽頁，手機要手指點過才准出聲。沒點過就叫 resume，瀏覽器不會說失敗、只會一直不回應，
//   以前等它回應才肯再試 → 整場都沒聲音。改成：只要聲音還沒開，每一次點畫面、按鍵都直接再開一次（來電、切出去被停掉也一樣救得回來）
function sfxWake(ac) {
  if (!ac || ac.state === 'running' || ac.state === 'closed') return;
  if (!SFX.armed) { SFX.armed = true; for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, sfxGesture, { capture: true, passive: true }); }
  const now = performance.now(); if (now - (SFX.wakeT || -1e9) < 500) return; SFX.wakeT = now;   /* 每一下碰球都會叫，不用一直試 */
  sfxResume(ac);
}
function sfxResume(ac) { try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 下一次點再試 */ } }
function sfxGesture() { const ac = SFX.ctx; if (ac && ac.state !== 'running' && ac.state !== 'closed') sfxResume(ac); }
const SFX_TOUCH = new Set(['spike', 'serve', 'hit', 'tip', 'block', 'bump', 'set']);   // 碰到球的聲音
SFX.on = !VBSettings.values.mute;
// 球館殘響：前 50 ms 幾個早期反射，之後指數衰減的雜訊，高頻比低頻衰減快（越後面越悶）
function sfxIR(ac, rt) {
  const sr = ac.sampleRate, len = Math.floor(sr * rt), b = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0;
    for (let i = 0; i < len; i++) { const t = i / sr, a = 0.85 - 0.72 * Math.min(1, t / rt); y += a * ((fxRandom() * 2 - 1) - y); d[i] = y * Math.pow(10, (-3 * t) / rt) * (t < 0.012 ? t / 0.012 : 1); }
    for (const [ms, g] of [[11, 0.5], [19, 0.35], [27, 0.3], [38, 0.22], [52, 0.18]]) { const k = Math.floor((ms + ch * 3) * sr / 1000); if (k < len) d[k] += g * (ch ? -1 : 1); }
  }
  return b;
}
// 音效音量＝主音量×「擊球等音效」（2026-12-06 設定分開：音效／觀眾與環境／音樂）
function sfxOutGain() { const p = VBSettings.values; return p.mute ? 0 : .9 * p.volume / 100 * (Number.isFinite(p.sfx) ? p.sfx : 100) / 100; }
function sfxBus(ac) {
  if (SFX.bus && SFX.bus.ac === ac) return SFX.bus;
  const master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 4; master.attack.value = 0.002; master.release.value = 0.15;
  const out = ac.createGain(); out.gain.value = sfxOutGain();
  // 防爆音（2026-12-14 扣球加重後會超過上限）：小聲的照原樣，只把最尖的地方磨圓。波形表涵蓋 ±4 倍，所以先除以 4；mix 接到喇叭，精華下載也從這裡錄
  const pre = ac.createGain(), mix = ac.createWaveShaper(), curve = new Float32Array(8193), knee = 0.667, top = 1.067; pre.gain.value = 0.25;
  for (let i = 0; i < curve.length; i++) { const v = (i / 4096 - 1) * 4, a = Math.abs(v); curve[i] = a <= knee ? v : Math.sign(v) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); }
  mix.curve = curve; master.connect(pre).connect(mix).connect(out).connect(ac.destination);
  const conv = ac.createConvolver(); conv.buffer = sfxIR(ac, 2.1); const wet = ac.createGain(); wet.gain.value = 0.42; conv.connect(wet).connect(master);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = fxRandom() * 2 - 1;
  return (SFX.bus = { ac, master, mix, conv, noise, out });
}
function netBallSound(ball, kind, quality, position) {
  if (NET.on && ball.room) {
    if (!NET.ownBall) return;
    NET.soundSeq = (NET.soundSeq || 0) + 1;
    NET.tx.publish('ball-sound', { seq: NET.soundSeq, kind, q: quality, p: position.toArray() });
  }
  sfx(kind, quality, position);
}
function sfx(kind, q = 1, pos) {
  if (RP.on && !RP.own && RP.recorder && RP.recorder.state === 'recording') return;   /* 12-25 正在錄回放影片：現場別人打球的聲音不要錄進去 */
  hlSound(kind, q, pos);   /* 得分精華要照當時的聲音放 */
  if (SFX_TOUCH.has(kind)) ambTouch(kind, q);   /* 觀眾反應：算回合長度、救起扣球（11-z-ambience.js） */
  if ((kind === 'net' || kind === 'tape') && typeof funNetGlow === 'function') funNetGlow(pos, q, kind === 'tape');   /* 關燈模式：撞網網子亮起來（07-z-fun-mode.js）；自己、連線、伺服器、重播的撞網聲都走這裡 */
  if (!SFX.on) return;
  try {
    if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SFX.ctx; sfxWake(ac);
    // 位置：越遠越小聲、殘響比例越高；在左邊就偏左聲道
    let vol = 1, pan = 0;
    //   碰球聲（扣、發、舉、墊、攔）在球館裡整場都聽得清楚：最小 0.6（以前一律 1.2－d/20，對面底線發球只剩 0.25、幾乎全是回音，聽起來像沒出聲）
    if (pos) { const d = pos.distanceTo(camera.position); vol = SFX_TOUCH.has(kind) ? clamp(1.1 - d / 40, 0.6, 1) : clamp(1.2 - d / 20, 0.1, 1);const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), rel = pos.clone().sub(camera.position); pan = clamp(rel.dot(rt) / Math.max(1.5, d), -0.8, 0.8); }
    if (kind === 'floor' && balls.some((b) => b.smash && b.smash.mine)) vol = Math.max(vol, 1);   /* 自己扣的球砸地：遠也聽得清楚 */
    sfxPlay(ac, kind, q, vol, pan);
  } catch (e) { /* 不支援就安靜 */ }
}
// 排球音效（自己設計合成，每種 4 段變化）：照真實排球聲音的特徵——
//   舉球：幾根手指同時碰到的輕、短「啵」（三個很靠近的小拍擊，不拖尾）
//   墊球：前臂的悶、扎實「咚」（低頻為主，比舉球低）
//   扣球／發球：全掌包住球的響亮爆破「啪！」（尖銳的瞬間＋清脆的拍擊＋球裡空氣的共鳴＋一點超低頻的力量感）
//   攔網：悶、雙重的碰撞（兩隻手一前一後，球改方向時音高往下掉）
//   落地：球打在木地板的「咚」（球的共鳴＋木地板的低頻）；標誌桿：塑膠桿被打到的脆響；揮臂：空氣被撕開的「咻」
async function sfxSynth(kind, seed) {
  const sr = 48000, dur = { spike: 0.3, bump: 0.25, set: 0.12, block: 0.3, floor: 0.4, antenna: 0.45, whoosh: 0.22 }[kind] || 0.3, oc = new OfflineAudioContext(1, Math.round(sr * dur), sr);
  const rnd = (() => { let x = seed * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); })(), J = () => 0.96 + rnd() * 0.08;
  const noise = oc.createBuffer(1, oc.length, sr), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
  const out = oc.createGain(); out.connect(oc.destination);
  // 一段濾過的雜訊：tau＝衰減時間常數（秒）
  const nz = (type, fc, Q, amp, tau, at = 0.002) => { const s2 = oc.createBufferSource(), f = oc.createBiquadFilter(), g = oc.createGain(); s2.buffer = noise; f.type = type; f.frequency.value = fc * J(); f.Q.value = Q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.0004); g.gain.setTargetAtTime(0, at + 0.0004, tau); s2.connect(f).connect(g).connect(out); s2.start(0, rnd() * 0.05); };
  // 一個會衰減的共鳴；glide＝音高往下滑到幾倍
  const ring = (f0, amp, tau, at = 0.002, glide = 1, type = 'sine') => { const o = oc.createOscillator(), g = oc.createGain(); o.type = type; const f = f0 * J(); o.frequency.setValueAtTime(f, at); if (glide !== 1) o.frequency.exponentialRampToValueAtTime(f * glide, at + tau * 2.5); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.0008); g.gain.setTargetAtTime(0, at + 0.0008, tau); o.connect(g).connect(out); o.start(at); o.stop(dur); };
  switch (kind) {
    case 'spike':
      nz('highpass', 3200, 0.7, 1.0, 0.0009); nz('bandpass', 1900, 0.7, 0.85, 0.006); nz('bandpass', 3600, 0.8, 0.5, 0.004);
      ring(1050, 0.36, 0.024); ring(2120, 0.14, 0.012); ring(285, 0.3, 0.02); ring(88, 0.5, 0.045, 0.002, 0.75);   // 超低頻的力量感
      break;
    case 'bump':
      nz('lowpass', 900, 0.8, 0.75, 0.008); nz('bandpass', 2000, 1, 0.1, 0.002);
      ring(160, 0.7, 0.035); ring(110, 0.4, 0.03); ring(1050, 0.15, 0.015);
      break;
    case 'set':
      for (const at of [0.002, 0.0055, 0.009]) nz('bandpass', 2200, 1.0, 0.42 * (0.8 + rnd() * 0.4), 0.0015, at);
      ring(1050, 0.12, 0.012); ring(300, 0.15, 0.01);
      break;
    case 'block':
      for (const [at, k] of [[0.002, 1], [0.016, 0.65]]) { nz('lowpass', 2500, 0.7, 0.8 * k, 0.005, at); ring(130, 0.5 * k, 0.025, at); }
      ring(1250, 0.3, 0.02, 0.002, 0.72);   // 球被擋回去：音高往下掉
      break;
    case 'floor':
      nz('bandpass', 2500, 0.9, 0.5, 0.0015); ring(1050, 0.45, 0.03); ring(2100, 0.15, 0.015); ring(210, 0.5, 0.04); ring(95, 0.35, 0.05);
      break;
    case 'antenna':
      nz('highpass', 4000, 0.7, 0.5, 0.001); ring(2850, 0.3, 0.06); ring(4170, 0.2, 0.045); ring(6200, 0.1, 0.03); ring(950, 0.12, 0.03);
      break;
    case 'whoosh': {   // 揮臂：一段雜訊，濾波器從低掃到高，先慢慢變大再消失
      const s2 = oc.createBufferSource(), f = oc.createBiquadFilter(), g = oc.createGain(); s2.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(600, 0); f.frequency.exponentialRampToValueAtTime(2600, 0.16);
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.35, 0.12); g.gain.linearRampToValueAtTime(0, 0.2); s2.connect(f).connect(g).connect(out); s2.start(0);
      break;
    }
  }
  const buf = await oc.startRendering(), d = buf.getChannelData(0); let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); const k = 0.9 / (pk || 1); for (let i = 0; i < d.length; i++) d[i] *= k;
  return buf;
}
// 真實音效（sfx/ 裡，室內球場錄的）：扣球、發球、球彈地、球打進網子、球鞋吱吱聲；舉球（短的「啵」）和墊球（悶的）是從發球那一聲切短、調音色做的
const SFX_FILES = { spike: ['vb-spike'], serve: ['vb-serve'], floor: ['vb-floor-1', 'vb-floor-2'], net: ['vb-net'], set: ['vb-set'], bump: ['vb-bump'], five: ['vb-five'], squeak: [1, 2, 3, 4, 5, 6].map((i) => 'vb-squeak-' + i) };
// 炫技喊招式名稱（12-24 換成自己用電腦語音做的，以前剪自別人的影片、沒有授權；來源寫在 assets/sfx/README.txt）：自己和別人用都聽得到，越遠越小聲；動作結束就淡出
const EMO_VOICE = { shanshen: 1, langzi: 1, gouxiong: 1, yaotou: 1 };
function emoVoice(key, x, z, dur) {
  if (!EMO_VOICE[key] || !SFX.on) return;
  try {
    if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SFX.ctx; sfxWake(ac);
    const vc = SFX.voice || (SFX.voice = {});
    const buf = vc[key] || (vc[key] = fetch(`assets/sfx/emote-${key}.mp3?v=4`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).catch((e) => { delete vc[key]; throw e; }));   /* 載入失敗下次再抓 */
    const t0 = performance.now();
    buf.then((b) => {
      const late = (performance.now() - t0) / 1000; if (late > 1) return;   // 第一次載入太久就不播了（動作都做一半了）
      const pos = new THREE.Vector3(x, 1.6, z), d = pos.distanceTo(camera.position);
      const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), rel = pos.clone().sub(camera.position);
      const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + 0.004, end = t + Math.max(0.3, dur - late);   /* 12-07 使用者：動作做完聲音就要停（以前動作結束後還多淡出 0.35 秒，狗熊哆嗦毛語音比動作長，尾巴會拖到動作之後） */
      const vol = clamp(1.15 - d / 25, 0.25, 1) * sfxOutGain(); if (vol <= 0) return; s.buffer = b;   /* 12-17 使用者「手機音效設定好像是沒有作用的」：以前只看靜音，改成也照主音量×擊球等音效 */ g.gain.setValueAtTime(vol, t); s.start(t);   /* 要先 start 才能 stop（以前反過來，比動作長的狗熊哆嗦毛會報錯、完全沒聲音） */
      if (end < t + b.duration) { g.gain.setValueAtTime(vol, end - 0.3); g.gain.linearRampToValueAtTime(0, end); s.stop(end + 0.01); }   /* 最後 0.3 秒內淡出，動作結束時剛好沒聲音 */
      let node = s.connect(g);
      if (ac.createStereoPanner) { const pn = ac.createStereoPanner(); pn.pan.value = d > 0.5 ? clamp(rel.normalize().dot(rt), -0.7, 0.7) : 0; node = node.connect(pn); }
      node.connect(ac.destination);
    }).catch((e) => { console.warn('[炫技語音]', key, e); });
  } catch (e) { /* 不支援就安靜 */ }
}
// 第一次要出聲時載入；標誌桿的脆響沒有錄音，照舊合成
function sfxLoad() {
  if (SFX.recLoading) return; SFX.recLoading = true; SFX.rec = {};
  const ac = SFX.ctx || new OfflineAudioContext(1, 1, 32000);
  for (const [k, list] of Object.entries(SFX_FILES)) for (const f of list) fetch(`assets/sfx/${f}.wav`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).then((buf) => { (SFX.rec[k] = SFX.rec[k] || []).push(buf); }).catch(() => {});
  for (let i = 1; i <= 3; i++) sfxSynth('antenna', i).then((buf) => { (SFX.rec.antenna = SFX.rec.antenna || []).push(buf); }).catch(() => {});
}
// 播一段：每次隨機挑一段、音高差一點點，不會每一下都一模一樣
function sfxRec(ac, dry, kind, gain, rate = 1, at = ac.currentTime + 0.004) {
  const list = SFX.rec && SFX.rec[kind]; if (!list || !list.length) return false;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = list[Math.floor(fxRandom() * list.length)]; s.playbackRate.value = rate * (0.96 + fxRandom() * 0.08); g.gain.value = gain;
  s.connect(g).connect(dry); s.start(at); return true;
}
// 擊球、落地的聲音：室內（in）和室外沙灘（out）各一套，2026-12-14 使用者一個一個聽過選的。
//   都是原本的錄音，只加重低頻；室內有球館回音，室外沒有回音、尾巴很快收掉。沙灘的踩沙、落地在 mapSandSfx（03-z-map-scene.js）
//   r 錄音 [哪一段, 音量, 音高, 晚幾秒]、low 低頻 [頻率, 多長, 多大, 從幾倍往下滑]、cut 收尾 [撐多久, 收多快]、lp 濾掉高音、slap 拍擊、echo 回音倍數、pow 越用力越大聲
// 揮拳（07-z-bonk.js）：打臉清脆、打肩膀悶、打肚子低沉。收得很快，不像打到球
const SFX_PUNCH = {
  punchF: { r: [['spike', 0.85, 1.22]], cut: [0.03, 0.025], low: [[120, 0.04, 0.6, 1.6]], slap: 0.5, pow: 1 },
  punchS: { r: [['bump', 1.05, 0.8]], cut: [0.04, 0.035], low: [[92, 0.06, 0.95, 1.5]], pow: 1 },
  punchB: { r: [['bump', 1.0, 0.58], ['floor', 0.4, 0.5, 0.01]], lp: 700, cut: [0.07, 0.05], low: [[58, 0.12, 1.5, 1.8]], pow: 1 },
};
const SFX_MIX = {
  in: {
    spike: { r: [['spike', 1.55, 0.9]], low: [[62, 0.14, 1.6, 1.9], [135, 0.055, 0.65]], slap: 0.65, echo: 1.8, pow: 1 },
    hit: { r: [['spike', 1.1, 0.97]], low: [[66, 0.085, 0.8, 1.8], [140, 0.045, 0.42]], echo: 1.4 },   // 站著打：扣球的輕一點版
    serve: { r: [['serve', 1.0, 1]], low: [[75, 0.06, 0.5, 1.6], [150, 0.035, 0.3]], echo: 1.4 },
    block: { r: [['spike', 1.3, 0.9], ['bump', 0.75, 1, 0.012]], low: [[70, 0.13, 1.35, 1.7], [150, 0.055, 0.6]], echo: 2.1 },   // 兩隻手一前一後
    bump: { r: [['bump', 1.15, 1]], low: [[80, 0.095, 0.9, 1.5], [170, 0.045, 0.55]], echo: 2.3 },
    set: { r: [['set', 0.95, 1], ['set', 0.56, 1.06, 0.022]], low: [[105, 0.042, 0.3, 1.4], [200, 0.026, 0.28]], echo: 1.8 },   // 「啵啵」：手指碰兩下的短音
    land: { r: [['floor', 0.4, 0.6]], lp: 1200, cut: [0.03, 0.03], low: [[85, 0.045, 0.35, 1.4]] },
    ...SFX_PUNCH,
  },
  out: {
    spike: { r: [['spike', 1.55, 0.92]], cut: [0.05, 0.045], low: [[62, 0.085, 1.0, 1.9], [135, 0.05, 0.65]], slap: 0.65, pow: 1 },
    hit: { r: [['spike', 1.1, 0.98]], cut: [0.04, 0.035], low: [[66, 0.06, 0.55, 1.8], [140, 0.04, 0.35]] },
    serve: { r: [['serve', 1.12, 0.97]], cut: [0.04, 0.035], low: [[74, 0.065, 0.8, 1.6], [150, 0.035, 0.35]] },
    block: { r: [['spike', 1.0, 0.96], ['bump', 0.5, 1, 0.012]], cut: [0.04, 0.035], low: [[78, 0.045, 0.45, 1.5]] },
    bump: { r: [['bump', 1.05, 1]], cut: [0.035, 0.03], low: [[85, 0.05, 0.5, 1.4], [170, 0.03, 0.3]] },
    set: { r: [['set', 1.05, 0.95], ['set', 0.62, 1, 0.024]], cut: [0.04, 0.035], low: [[102, 0.04, 0.36, 1.4], [190, 0.025, 0.3]] },
    ...SFX_PUNCH,
  },
};
// 照表放一段；錄音還沒載好回傳 false（改用下面的合成聲）
function sfxMix(ac, M, o) {
  if (!SFX.rec || M.r.some(([n]) => !(SFX.rec[n] || []).length)) return false;
  const k = M.pow ? 0.6 + 0.4 * Math.min(1, o.p) : 1; let to = o.dry;
  if (M.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = M.lp; f.connect(to); to = f; }
  if (M.cut) { const g = ac.createGain(); g.gain.setValueAtTime(1, o.t); g.gain.setTargetAtTime(0, o.t + M.cut[0], M.cut[1]); g.connect(to); to = g; }
  for (const [n, v, rate, d] of M.r) sfxRec(ac, to, n, v * k, rate, o.t + (d || 0));
  if (M.echo) o.send.gain.value *= M.echo;
  if (M.slap) o.slap(M.slap * k * o.A(), Math.min(1, o.p));
  for (const [f, dec, g, glide] of M.low || []) o.ring(f * o.J(), dec, g * k, 'sine', o.t, glide || 1);
  return true;
}
function sfxPlay(ac, kind, q = 1, vol = 1, pan = 0) {
  if (kind === 'step' || kind === 'squeak') vol *= 0.3;   /* 12-25 使用者「所有地圖的腳步聲都要調小聲一點」，聽過六成後「大概要原本的3成」：踩沙、踩雪、踩水、球鞋唧聲都從這裡出去 */
  if (!SFX.recLoading) sfxLoad();
  if (typeof SMASH !== 'undefined' && (kind === 'spike' || kind === 'floor')) {   /* 重扣、重扣砸地（只有「特效 新」）：原本的聲音底下多疊一層放慢的落地錄音，又沉又厚 */
    const fs = kind === 'spike' ? SMASH.snd : Math.max(0, ...balls.map((b) => (b.smash && b.smash.mine ? b.smash.S : 0))); if (kind === 'spike') SMASH.snd = 0;
    if (fs > 0.2) { const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'spike' ? 420 : 900; g.gain.value = vol; lp.connect(g).connect(sfxBus(ac).master); sfxRec(ac, lp, 'floor', (kind === 'spike' ? 1.5 : 1.7) * fs, kind === 'spike' ? 0.55 : 0.62); }
  }
  if (mapSandSfx(ac, kind, q, vol, pan)) return;   /* 沙灘地圖：砸沙、踩沙的聲音取代木地板（03-z-map-scene.js） */
  const bus = sfxBus(ac), t = ac.currentTime + 0.004, J = () => 1 + (fxRandom() - 0.5) * 0.08, A = () => 0.85 + fxRandom() * 0.3;
  const dry = ac.createGain(); dry.gain.value = vol;
  let node = dry; if (ac.createStereoPanner) { const pn = ac.createStereoPanner(); pn.pan.value = pan; dry.connect(pn); node = pn; }
  node.connect(bus.master);
  const send = ac.createGain(); send.gain.value = 0.16 + 0.55 * (1 - vol); dry.connect(send).connect(bus.conv);
  // 一個會衰減的共鳴（dec＝衰減時間常數，秒）
  const ring = (f, dec, g, type = 'sine', at = t, glide = 1) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f * glide, at); if (glide !== 1) o.frequency.exponentialRampToValueAtTime(f, at + dec); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + 0.0012); e.gain.setTargetAtTime(0.00001, at + 0.0012, dec); o.connect(e).connect(dry); o.start(at); o.stop(at + 0.002 + dec * 7); };
  // 一段濾過的雜音（拍擊、摩擦、網子）
  const burst = (dur, fc, Q, g, type = 'bandpass', at = t, shape = 'exp') => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = bus.noise; f.type = type; f.frequency.value = fc; f.Q.value = Q; e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + Math.min(0.001, dur * 0.2)); if (shape === 'exp') e.gain.setTargetAtTime(0.00001, at + 0.001, dur / 3); else e.gain.linearRampToValueAtTime(0, at + dur); s.connect(f).connect(e).connect(dry); s.start(at, fxRandom() * 0.8, dur * 4 + 0.05); };
  const ball = (g, cav = 1) => { ring(1050 * J(), 0.018, 0.15 * g * cav); ring(262 * J(), 0.016, 0.3 * g); ring(640 * J(), 0.012, 0.16 * g); ring(1720 * J(), 0.008, 0.07 * g * cav); };   // 球殼（262、640 Hz）＋球內空氣（1.05 kHz）的共鳴
  // 拍擊：頻譜往高頻慢慢變小（像真實錄音），bright＝越用力越亮
  const slap = (g, bright, dur = 0.005, at = t) => { burst(dur * 1.4, 700, 0.45, 0.9 * g, 'bandpass', at); burst(dur, 1700 + 900 * bright, 0.45, 0.62 * g, 'bandpass', at); burst(dur * 1.2, 2700 + 900 * bright, 0.6, 1.1 * g * (0.3 + 0.7 * bright), 'bandpass', at); burst(dur * 0.6, 7000, 0.7, 0.07 * g * bright, 'highpass', at); };
  const net = (g) => { burst(0.18, 700, 0.7, 0.35 * g, 'bandpass', t, 'lin'); for (let i = 0; i < 7; i++) burst(0.025 + fxRandom() * 0.04, 900 + fxRandom() * 1100, 0.9, g * (0.4 - i * 0.045) * A(), 'bandpass', t + 0.01 + i * 0.03 + fxRandom() * 0.012); ring(96 * J(), 0.12, 0.3 * g, 'triangle'); ring(193 * J(), 0.07, 0.1 * g, 'triangle'); ring(291 * J(), 0.04, 0.05 * g, 'triangle'); };   // 網布被拉扯的沙沙＋網繩繃緊的「嗡」
  const p = clamp(q, 0, 1.3);
  // 照錄音校正好的合成聲；還沒做好（第一下）才用簡易版
  const R = (k, g, rate, at) => sfxRec(ac, dry, k, g, rate, at);
  const env = mapSoft() ? 'out' : 'in', M = SFX_MIX[env][kind];
  if (env === 'out') send.gain.value *= 0.12;   // 室外：沒有球館的回音
  if (M && sfxMix(ac, M, { dry, send, ring, slap, A, J, p, t })) return;
  switch (kind) {
    case 'tip': if (R('set', 0.8, 0.95)) return; break;
    case 'floor': if (R('floor', 0.3 + 0.7 * Math.min(1, p), 1)) return; break;
    case 'net': if (R('net', 1.1 + 1.1 * Math.min(1, p), 1)) { ring(92 * J(), 0.05, 0.5 * p, 'sine', t, 1.5); return; } break;   // 12-26 使用者「聲音也沒出來」：錄音本身很小聲（平均只有接球的三分之一），放大兩倍多，再加球撞進網子的悶聲
    case 'tape': if (R('net', 1.1, 1.05)) { ring(232 * J(), 0.02, 0.3); ring(96 * J(), 0.12, 0.22, 'triangle'); return; } break;   // 白帶：多一點鋼索的嗡
    case 'squeak': if (R('squeak', 0.09 + 0.08 * Math.min(1, q), 1)) return; break;   // 球鞋吱吱聲
    case 'antenna': if (R('antenna', 0.8 * Math.min(1, p), 1)) return; break;
    case 'whoosh': return;   // 揮臂不出聲
    case 'wall': if (R('floor', 0.45 * Math.min(1, p), 0.85)) return; break;
    case 'cheer': return;   // 不要人聲
  }
  switch (kind) {
    case 'spike': case 'serve': case 'hit': {   // 手掌扣到球：響亮的「啪」＋球的共鳴＋一點手臂的悶
      const k = kind === 'spike' ? 1 : kind === 'serve' ? 0.85 : 0.75;
      slap(1.0 * k * A(), Math.min(1, p) * k); ball(0.9 * k); ring(128 * J(), 0.014, 0.45 * k);
      break;
    }
    case 'block': { slap(0.8 * A(), 0.6, 0.006); slap(0.45, 0.4, 0.006, t + 0.007); ball(0.8); ring(118 * J(), 0.018, 0.45); break; }   // 兩隻手掌一前一後
    case 'bump': { slap(0.55 * A(), 0.3, 0.008); ring(158 * J(), 0.026, 0.55); ring(96 * J(), 0.02, 0.28); ball(0.62, 0.7); break; }   // 前臂：比較悶的「噗」
    case 'set': { slap(0.2 * A(), 0.5, 0.004); slap(0.14, 0.4, 0.004, t + 0.006); ball(0.2, 0.5); break; }   // 手指：輕、兩下很靠近的「嗒」
    case 'tip': { slap(0.26 * A(), 0.5, 0.004); ball(0.28, 0.6); break; }
    case 'floor': case 'wall': {   // 落地：球被壓扁再彈起（共鳴很亮）＋木地板的低頻「咚」
      const k = kind === 'wall' ? 0.6 : 1, g = (0.35 + 0.65 * Math.min(1, p)) * k;
      slap(0.7 * g * A(), 0.8 * g, 0.007); ball(0.95 * g, 1.3); ring(108 * J(), 0.045, 0.55 * g); ring(410 * J(), 0.024, 0.14 * g);
      break;
    }
    case 'five': {   // 擊掌：真人擊掌的錄音（12-26 使用者「不像真的掌聲」「你去找找真的掌聲來做吧」，六段裡選 4 號）。q＝幾個人，人越多越多下、前後和音高差一點點
      const n = clamp(Math.round(q), 2, 6), v = 5.7 * Math.pow(2 / n, 0.35); send.gain.value *= 1.3;
      for (let i = 0; i < n - 1; i++) R('five', (i ? 0.6 : 1) * v * A(), i ? 0.92 + fxRandom() * 0.16 : 1, t + (i ? 0.012 * i + fxRandom() * 0.014 : 0));
      break;
    }
    case 'net': { net(0.55 * Math.max(0.4, p)); ball(0.2 * p, 0.5); break; }
    case 'tape': { ring(232 * J(), 0.02, 0.38); ring(1050 * J(), 0.02, 0.2); burst(0.008, 700, 0.8, 0.35); net(0.32); ring(96 * J(), 0.16, 0.3, 'triangle'); break; }   // 擦到白帶：悶的「噗」＋鋼索嗡得比較久
    case 'land': { burst(0.016, 300, 0.8, 0.32 * A(), 'lowpass'); ring(78 * J(), 0.03, 0.3); if (fxRandom() < 0.35) sfxPlay(ac, 'squeak', 0.6, vol * 0.7, pan); break; }
    case 'body': { const g = 0.45 + 0.55 * Math.min(1, p); burst(0.03, 420, 0.7, 0.5 * g * A(), 'lowpass'); burst(0.012, 1300, 0.6, 0.12 * g, 'bandpass'); ring(72 * J(), 0.05, 0.5 * g); ring(131 * J(), 0.03, 0.25 * g); sfxPlay(ac, 'squeak', 0.9, vol * 0.8, pan); break; }   // 2026-12-06 人撞人：身體的悶「碰」＋球鞋煞住的吱
    case 'slide': { burst(0.32, 900, 0.6, 0.3, 'lowpass', t, 'lin'); burst(0.02, 320, 0.8, 0.4, 'lowpass'); ring(70, 0.04, 0.3); if (fxRandom() < 0.6) sfxPlay(ac, 'squeak', 0.9, vol, pan); break; }
    case 'squeak': {   // 球鞋在木地板上的「唧」：橡膠一卡一滑，音高快速抖動
      const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), e = ac.createGain(), f0 = 1700 + fxRandom() * 1000, L = 0.07 + fxRandom() * 0.09;
      o.type = 'square'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (1.1 + fxRandom() * 0.25), t + L); lfo.frequency.value = 55 + fxRandom() * 40; lg.gain.value = f0 * 0.06; lfo.connect(lg).connect(o.frequency);
      f.type = 'bandpass'; f.frequency.value = f0 * 1.2; f.Q.value = 6; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.17 * q, t + 0.012); e.gain.setValueAtTime(0.17 * q, t + L * 0.6); e.gain.linearRampToValueAtTime(0, t + L);
      o.connect(f).connect(e).connect(dry); o.start(t); lfo.start(t); o.stop(t + L + 0.02); lfo.stop(t + L + 0.02); break;
    }
    case 'shuttle': { burst(0.003, 4200, 0.9, 0.5 * A()); ring(2400 * J(), 0.006, 0.12); ring(620 * J(), 0.01, 0.12 * p); break; }   // 羽球拍線：清脆的「叮」
    case 'paddle': { ring(1150 * J(), 0.018, 0.4 * Math.min(1, p)); burst(0.004, 2600, 0.8, 0.45 * A()); ring(330 * J(), 0.012, 0.2); break; }   // 匹克球拍：空心的「啵」
    case 'racket': { burst(0.003, 3800, 0.9, 0.4); break; }
    case 'whistle': case 'whistle1': case 'whistleL': {   // whistleL＝局末、比賽結束的長哨   // 裁判哨（有珠的哨子）：3 kHz 左右、帶「嗶嚕」的快速顫動、加一點吹氣聲
      const L = kind === 'whistle' ? 0.62 : kind === 'whistleL' ? 1.2 : 0.22, o = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), am = ac.createGain(), amg = ac.createGain(), f = ac.createBiquadFilter(), e = ac.createGain();
      o.type = 'square'; o.frequency.value = 3150; o2.type = 'sine'; o2.frequency.value = 3150 * 2.01; lfo.frequency.value = 32; lg.gain.value = 70; lfo.connect(lg).connect(o.frequency); lfo.connect(amg); amg.gain.value = 0.35; amg.connect(am.gain); am.gain.value = 0.65;
      f.type = 'bandpass'; f.frequency.value = 3150; f.Q.value = 2.5; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.13, t + 0.025); e.gain.setValueAtTime(0.13, t + L - 0.07); e.gain.linearRampToValueAtTime(0, t + L);
      o.connect(f); o2.connect(f); f.connect(am).connect(e).connect(dry); burst(L, 3000, 1.2, 0.05, 'bandpass', t, 'lin');
      for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + L + 0.02); }
      break;
    }
    case 'cheer': {   // 得分：幾個人的歡呼＋拍手（業餘球館，不是滿場觀眾）
      for (const [fc, g] of [[520, 0.06], [1100, 0.07], [2300, 0.035]]) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = bus.noise; f.type = 'bandpass'; f.frequency.value = fc; f.Q.value = 0.8; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * q, t + 0.18); e.gain.setTargetAtTime(0.00001, t + 0.4, 0.35); s.connect(f).connect(e).connect(dry); s.start(t, 0, 2); }
      for (let i = 0; i < 14; i++) burst(0.012, 1400 + fxRandom() * 900, 0.8, 0.12 * A(), 'bandpass', t + 0.1 + i * 0.07 + fxRandom() * 0.04);
      break;
    }
    default: ball(0.5);
  }
}
// ---- 跳：起跳速度看助跑速度（原地約 0.52 m、全速助跑約 1 m；攔網約 0.78 m），空中保持衝勁，只能微調方向
// 起跳速度：原地約 0.62 m，助跑越快跳越高（一般跑 2.6 m/s 約 1 m、衝刺約 1.25 m）
function vbJumpVy(hs) { const h = Math.min(4.2, hs); return 3.48 + 0.3982 * h - 0.0287 * h * h; }   /* 2026-12-18 使用者「3.2 3.65 3.85」：原地 3.2／一般助跑（2.6 m/s）3.65／全速衝刺（4.2 m/s）3.85 m，滯空 0.84／1.04／1.12 秒（之前試過 3.13／3.35／3.5（測試站，容易掛網）、3.2／3.45／3.8、3.2／3.7／3.85；最早 3.2／3.7／4.06）。二次式，速度 4.2 以內越跑越高 */
// 起跳那一刻跑多快才算助跑（m/s；比賽平常跑 2.6、衝刺 4.9）：有助跑＝跳得高，拉弓躬身；沒有＝一般跳（12-14 使用者：原地跳不拉弓，可以用在跳舉）。只影響動作，跳多高照舊
const RUN_JUMP = 1.8;
const vbPlainJump = () => !(walk.jserve && !walk.jserve.hit) && Math.hypot(...(walk.vel || [0, 0])) < RUN_JUMP;
// 正在空中舉球（跳舉）：按住集氣、快速舉球、剛推出去
function vbAirSet() { return !!(walk.air && !walk.air.block && !walk.swing && !walk.charge && (walk.setAim || walk.setQ || (walk.flash > 0 && (pose === 'setPush' || pose === 'setBack' || pose === 'setBackOut')))); }
// ---- 位置特殊能力（比賽：六人制的位置；練習：開賽設定裡選的位置）
//   舉球 S：舉球時右鍵＝貼網吊到對面三米線中間｜大砲 OH：蓄力條多一格紫色（超強重扣，發球沒有）
//   中間手 MB：跳起來滯空比較久（一樣高、慢慢落）｜舉對 OPP：幫忙舉球不太會連擊，蓄力條也有紫色（力道比大砲小）
function vbMyRole() { return VM.on ? (VM.six && VM.role ? VM.role[vmMe()] || null : null) : VM_OPT.role; }
const ROLE_SUPER = { OH: { lo: 0.78, hi: 0.86, pw: 1.3, sta: 1.9 }, OPP: { lo: 0.78, hi: 0.86, pw: 1.15, sta: 1.7 } };   // 紫色：在金色甜蜜點裡面、更窄
const vbHangK = () => (vbMyRole() === 'MB' ? 0.75 : 1);   // 中間手：重力×0.75、起跳速度×√0.75＝一樣高、滯空多約 15%
const CAM_SPIKE_MAX = 0.21;
function vbSpikeCamOffset(a, off) {
  const base = walk.pitch - (a.camOff || 0);
  walk.pitch = clamp(base + off, -1.2, 1.1);
  a.camOff = walk.pitch - base;   /* 記錄實際套用量，碰到視角上限也不殘留偏移 */
}
function vbClearAir() {
  if (walk.air) vbSpikeCamOffset(walk.air, 0);
  walk.air = null;
}
// ---- 助跑修正（輔助開著才有）：舉給你的球，起跳時看球到手的高度時你會在哪裡，把空中的水平速度往那邊修，最多改 1.6 m/s（約 0.5～0.7 m）
function vbApproachFix(a) {
  if (!VB.assist) return;
  const sp = VB.setSpot; if (!sp || sp.jumped || performance.now() > sp.until || !balls.includes(sp.b)) return;
  const b = sp.b, bp = b.m.position; if (Math.hypot(bp.x - walk.x, bp.z - walk.z) > 6) return;
  const T = (2 * a.vy) / a.g, hy = camera.position.y + 0.75 + (a.vy * a.vy) / (2 * a.g) - 0.1, pr = vbPredict(bp, b.v, hy); if (!pr) return;
  const t = clamp(pr.t, 0.25, T * 0.85); if (pr.t > T + 0.3) return;
  const [fx, fz] = vbFwd(), hx = vbHandX(), tx = pr.x - fx * 0.35 + fz * hx, tz = pr.z - fz * 0.35 - fx * hx;   // 身體要在的位置＝球減掉手在身體前右方的偏移（vbHand）
  if (Math.hypot(tx - walk.x, tz - walk.z) > 2.5) return;   // 差太遠＝自己沒跑到，不硬拉
  let dx = (tx - walk.x) / t - a.vx, dz = (tz - walk.z) / t - a.vz; const m = Math.hypot(dx, dz), cap = 1.6;
  if (m > cap) { dx *= cap / m; dz *= cap / m; }
  a.vx += dx; a.vz += dz;
}
function vbJump(kind, held = false, go = false, run = false) {   // run＝前搖開始時就在助跑（離地前放開方向鍵也算助跑跳，要拉弓）； held＝用空白鍵／跳躍鈕起跳（放開會提早落下）；go＝前搖做完、真的離地
  if (walk.emote?.keyframes) return;
  if (walk.air || walk.sit || walk.serve || walk.paused || walk.spike || (walk.jumpPrep && !go)) return;
  if (walk.dive || walk.down > 0) return;
  // 2026-11-23 使用者（參考攻擊步圖）：攻擊起跳先「重心壓低、雙手往後擺」0.1 秒再離地；攔網照舊馬上跳
  if (kind !== 'block' && !go) { walk.jumpPrep = { t: 0, kind, held, rel: false, plain: vbPlainJump() }; if (!walk.hold && !walk.charge && !walk.setAim && !walk.jumpPrep.plain) { pose = 'jumpBack'; hands.visible = true; } return; }
  const hv = walk.vel || [0, 0], hs = Math.min(4.2, Math.hypot(hv[0], hv[1])), block = kind === 'block', ck = block ? 'block' : 'jump';
  let camK = staGame() ? clamp(STA.v, 0, 1) : 1;   /* 起跳前體力，上限為 1 */
  let tired = 1;   /* 體力：夠就照體力跳，不夠就只能小跳一下 */
  if (staGame()) { if (STA.v >= staCost(ck, vmMe())) tired = 0.4 + 0.6 * staPay(ck); else { camK = 0; staWarn('體力不夠：只能小跳'); STA.v = 0; STA.useT = performance.now(); tired = 0.75; } }
  walk.blkShift = 0; walk.blkAim = 0;
  const hk = vbHangK();
  // 攔網（B）起跳初速 4.3＝約 1.1 m（2026-11-18 使用者要求跳高一點點，以前 4.1＝約 1.0 m）
  const snap = block ? 1 : 1.127, lift = block ? 1 : 1.139;   /* 2026-11-23 使用者：攻擊跳要高一點、滯空久一點點 → 重力×1.127、初速×1.139：高約 +15%、滯空約 +1%（比原本 1.12 那版 +7%） */
  walk.air = { held: held && !block, g: JUMP_G * hk * snap, y: 0, vy: (block ? 4.3 : vbJumpVy(hs)) * tired * Math.sqrt(hk) * lift, vx: hv[0] * (block ? 0.2 : 0.35), vz: hv[1] * (block ? 0.2 : 0.35), block, t: 0, x0: walk.x, z0: walk.z };
  const a = walk.air; a.plain = !block && !run && vbPlainJump(); a.hs = hs;   /* 12-16 扣球時速的「助跑」那一項 */
  if (!block) vbApproachFix(a);   /* 2026-12-05 玩家回報助跑很難剛好到打點：輔助開著時，起跳那一下把衝勁往球的方向修一點 */
  a.camK = !block && VBSettings.values.cameraAssist && balls.some(b => b.rest <= 0.2 && b.v.lengthSq() > 0 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) <= 4) ? camK : 0;
  a.camT = 2 * a.vy / a.g; a.camOff = 0;
  tutEv('jump', { block, speed: hs });
  if (NET.on) { NET.jp = { s: (NET.jp ? NET.jp.s : 0) + 1, vy: +walk.air.vy.toFixed(2), g: +walk.air.g.toFixed(2) }; NET.forceSt = true; }   // 起跳：只送一次，別人自己算弧線   // 助跑的速度大多變成高度，空中只往前飄約 1 m
  if (block) { pose = 'block'; hands.visible = true; }
  else if (!walk.hold && !walk.charge && !walk.swing && !a.plain && !vbAirSet()) { pose = 'jumpUp'; hands.visible = true; a.arms = true; }   // 第一人稱擺臂：雙手往前上方甩，接著在空中拉弓
  if (SETM.m && !SETM.m.all) setMenuClose(false);   // 起跳了：舉球轉盤收掉（不會搶走攻擊的點擊）
  if (!block && VB.setSpot) VB.setSpot.jumped = true;   // 這一球已經起跳攻擊過：落地後跑動不再擺助跑的手（2026-11-25 使用者：扣完落地還在擺臂）
  if (!block && walk.chargeArm && walk.chargeArmGround) { walk.chargeArm = null; walk.chargeArmGround = false; vbChargeStart('jump'); }   // 起跳前就按住左鍵：起跳那一刻開始蓄力
}
// 放開空白鍵：還在往上就提早收（往上的速度剩 35%、往下掉快 35%）；按住＝跳滿（高度跟以前一樣）
function vbJumpRelease() {
  return;   /* 2026-11-25 使用者：長按太難 → 改回原本：按一下就跳滿，放開不會提早落下（下面保留舊做法） */
  if (walk.jumpPrep) { if (walk.jumpPrep.held) walk.jumpPrep.rel = true; return; }   // 前搖中就放開：照樣起跳，但一離地就收（小跳）
  const a = walk.air; if (!a || !a.held || a.cut) return;
  a.cut = true; if (a.vy <= 0) { a.g *= 1.35; } else { a.vy *= 0.35; a.g *= 1.35; }
  a.camT = a.t + (a.vy + Math.sqrt(a.vy * a.vy + 2 * a.g * Math.max(0, a.y))) / a.g;
  if (NET.on) { NET.jp = { s: (NET.jp ? NET.jp.s : 0) + 1, vy: +a.vy.toFixed(2), g: +a.g.toFixed(2), y0: +a.y.toFixed(2) }; NET.forceSt = true; }   // 別人那邊：從現在的高度接著算
}
function vbAirStep(dt) {
  const jp = walk.jumpPrep;
  if (jp) {   // 前搖：鏡頭往下沉（重心壓低）、雙手往後擺，0.1 秒後離地
    jp.t += dt; if (!walk.hold && !walk.charge && !jp.plain && !walk.setAim) { pose = 'jumpBack'; hands.visible = true; }
    if (jp.t >= 0.1) { walk.jumpPrep = null; vbJump(jp.kind, jp.held, true, !jp.plain); if (jp.rel) vbJumpRelease(); return 0; }
    return -0.13 * Math.sin((Math.PI / 2) * Math.min(1, jp.t / 0.07));
  }
  const a = walk.air; if (!a) return 0;
  a.t += dt; { const n = Math.ceil(dt * 60 - 1e-6), h = dt / (n || 1); for (let i = 0; i < n; i++) { a.vy -= (a.g || JUMP_G) * h; a.y += a.vy * h; } }   /* 12-16 電腦卡（低幀率）也跳一樣高：照 1/60 秒切小步算（60 FPS 跟以前完全一樣；以前 20 FPS 最高點矮 6 cm） */
  // 攔網貼著網子起跳：身體在剛離地這 0.25 秒往後退到離網 32 cm（真人也不會貼網攔；貼太近手只能往上收、畫面看不到手）（2026-11-24）
  if (a.block && a.t < 0.25) { const ct = vbCourt(); if (ct && Math.abs(ct.lx) < 0.32) { const r = (ct.c.rot * Math.PI) / 180, sg = Math.sign(ct.lx) || 1, m = Math.min(0.32 - Math.abs(ct.lx), 1.6 * dt); walk.x += sg * Math.cos(r) * m; walk.z -= sg * Math.sin(r) * m; } }
  if (a.arms) { if (walk.charge || walk.swing || walk.hold || vbAirSet() || (walk.recv && walk.recv.hold) /* 1/2 空中改按接球：手要併起來，不是一直拉弓 */) a.arms = false; else pose = a.t < 0.2 ? 'jumpUp' : 'cock'; }   // 往上甩 0.2 秒 → 空中拉弓（左手指球、右手肘往後上方拉開），等你按左鍵揮下去
  if (a.y <= 0) { if (a.arms && !walk.swing && !walk.charge && !walk.hold) { pose = 'hold'; if (!(walk.flash > 0)) hands.visible = false; } vbClearAir(); walk.landT = performance.now(); if (staGame()) sfx('land', 0.6); if (a.block && !walk.hold && !walk.swing) { const r = walk.recv && walk.recv.hold; hands.visible = !!r; pose = r ? 'bump' : 'hold'; /* 1/2 攔網時就按住接：落地手還在（以前看不到手，其實還在接） */ } return 0; }
  const off = walk.swing || walk.charge || performance.now() < (walk.contactUntil || 0) ? (a.camOff || 0) : !a.block && !a.serve && a.camK && VBSettings.values.cameraAssist ? -CAM_SPIKE_MAX * a.camK * Math.sin(Math.PI * Math.min(1, a.t / a.camT)) : 0;
  vbSpikeCamOffset(a, off);
  return a.y;
}
// ---- 攻擊：按 V 揮臂，0.22 秒內手（頭上前方）碰到球才算；碰到的位置決定好不好
// 打點在身體右邊 12 cm。12-14 使用者問 4 號位、2 號位左右手時機不同會不會不公平 → 扣球左右手判定同一點（時機、角度完全一樣，左手自己伸過去貼球）；
//   srv＝發球：球是自己拋的，左撇子拋在左邊、在左邊打
function vbHandX(srv = false) { return srv && myLeft() ? -0.12 : 0.12; }
function vbHand(srv = false) { const [fx, fz] = vbFwd(), hx = vbHandX(srv); return new THREE.Vector3(walk.x + fx * 0.35 - fz * hx, camera.position.y + 0.75, walk.z + fz * 0.35 + fx * hx); }
function vbAtServeLine() {
  const ct = vbCourt(); if (!ct) return false;
  return Math.abs(ct.lx) >= 9.05 && Math.abs(ct.lx) <= 14 && Math.abs(ct.lz) <= 4.5;
}
function vbPrimaryDown(tip = false) {
  if (walk.setAim) { if (!tip) return; vbManualSetCancel(); }   // 抬手時左鍵沒有作用；按右鍵＝改成吊球
  if (walk.hold) { vbAttack(tip); return; }
  const kind = tip ? 'float' : 'jump'; if (vbChargeStart(kind)) return;
  if (walk.jserve && !walk.jserve.jumped && !walk.jserve.hit) { walk.chargeArm = walk.jserve.free ? 'jump' : kind; walk.chargeArmGround = !!walk.jserve.free; return; }   // 新發球：地上按住＝起跳那一刻開始蓄力；地上放開＝站著打
  if (!tip && !walk.air && !walk.serve && !walk.jserve) { walk.chargeArm = 'jump'; walk.chargeArmGround = true; return; }
  vbAttack(tip);
}
function vbHeldAttack() {
  if (!walk.hold || VM.on) return;
  skill.mode = null; $('wk-combo').hidden = true;
  const h = new THREE.Vector3(); walk.hold.getWorldPosition(h);
  const speed = 14, angle = clamp(walk.pitch, -.9, 1.1), horizontal = Math.cos(angle) * speed;
  releaseBall(new THREE.Vector3(-Math.sin(walk.yaw) * horizontal, Math.sin(angle) * speed, -Math.cos(walk.yaw) * horizontal));
  const b = balls[balls.length - 1]; vbMine(b); vbLaunch(b, h, b.v.clone(), 'spike', .9);
  pose = 'swing'; hands.visible = true; walk.flash = .4;
}
function vbAttack(tip, chg = null) {
  if (walk.emote?.keyframes && !(walk.hold && emoServeGo())) return;   /* 12-23 要發球的人按發球：動作先停 */
  if (walk.jserve && !walk.jserve.hit) { jumpServeHit(tip ? 'float' : 'jump'); return; }
  if (walk.hold) {
    if (!walk.air && vbAtServeLine()) vbTossStart('mouse');   // 2026-12-06：按住蓄力、放開拋球
    else if (!VM.on) vbHeldAttack();
    else toast('發球請站到底線後的發球區', 1400);
    return;
  }
  if ((walk.swing && !walk.swing.done) || walk.sit || walk.serve) return;   // 上一下揮完了（收手中）可以馬上再揮
  const ct0 = tip ? vbCourt() : null;
  walk.swing = { t: 0, tip: !!tip, done: false, prev: null, chg, dump: !!(tip && ct0 && Math.abs(ct0.lx) < 4.5 && vbIsSetter() && (!VM.on || vmSecond())) };   // dump＝舉球員吊球（姿勢是雙手往上推，不是拉弓）
  pose = 'cock'; hands.visible = true;
}
// ---- 扣球蓄力：空中按住左鍵蓄力、放開才揮臂（放開後 0.6 秒內球到手邊就打）
//   不是越滿越好：按住約 0.3 秒到金色的甜蜜點＝力道最大又最準；過了甜蜜點落點開始飄，紅色＝用力過猛（亂飄、容易出界或掛網）
//   點一下就放＝輕扣：力道約六成五、最準、最省體力（配合往下看找空檔）；重扣耗的體力是輕扣的兩倍多
//   起跳到落地大約只有 0.9 秒：太晚按蓄不滿，按太久球就掉過手邊了；跳發也一樣（空中按住左鍵蓄力、放開揮臂）
const CHG = { full: 0.42, sw0: 0.72, sw1: 0.88, over: 1.0, max: 1.2 };   // 蓄力值＝按住秒數／0.42（0.30～0.37 秒＝甜蜜點，0.5 秒蓄滿）
function vbChargeOf(c, sup = null) {   // 蓄力值 → 力道倍數 pw、失準 err（0＝最準）、體力倍數 sta；sup＝大砲／舉對的紫色區（只有扣球）
  if (sup && c >= sup.lo && c <= sup.hi) return { pw: sup.pw, err: 0, sta: sup.sta, zone: 'super' };
  if (c >= CHG.sw0 && c <= CHG.sw1) return { pw: 1, err: 0, sta: 1.5, zone: 'sweet' };
  if (c < CHG.sw0) { const k = c / CHG.sw0; return { pw: 0.62 + 0.33 * k, err: 0.12 * k, sta: 0.6 + 0.75 * k, zone: k < 0.35 ? 'light' : 'mid' }; }
  const k = clamp((c - CHG.sw1) / (CHG.max - CHG.sw1), 0, 1);
  return { pw: 1 + 0.06 * k, err: c <= CHG.over ? (0.3 * (c - CHG.sw1)) / (CHG.over - CHG.sw1) : 0.55 + 1.0 * k, sta: 1.5 + 0.25 * k, zone: c <= CHG.over ? 'late' : 'over' };
}
function vbChargeStart(kind = 'jump') {   // kind：jump＝左鍵（扣球、跳發），float＝右鍵（只有跳飄能蓄力，平常右鍵是吊球）
  if (walk.emote?.keyframes) return false;
  const js = walk.jserve && !walk.jserve.hit; if (js && walk.jserve.swung) return false;
  if (kind === 'float' && !js) return false;
  if (!walk.air || walk.air.block || (walk.swing && !walk.swing.done) || walk.hold || walk.spike || walk.charge) return false;
  walk.charge = { t: 0, kind }; pose = 'cock'; hands.visible = true; vbChgHud(); return true;
}
function vbChargeRelease() {
  const c = walk.charge; if (!c) return; walk.charge = null; vbChgHud(true);
  const v = Math.min(CHG.max, c.t / CHG.full);
  if (walk.jserve && !walk.jserve.hit) { if (walk.air) jumpServeHit(c.kind === 'float' ? 'float' : 'jump', v); return; }   // 跳發／跳飄：放開就揮臂
  if (walk.air && walk.on) vbAttack(false, v);
}
function vbChargeStep(dt) {
  const c = walk.charge; if (!c) return;
  if (!walk.air || !walk.on || walk.paused) { walk.charge = null; if (!walk.swing) { pose = 'hold'; hands.visible = !!walk.hold; } if (walk.on && !walk.paused) { globalThis.vbKeyStat?.('m_sp_g'); toast('蓄太久了：已經落地，沒打到', 1300); } }
  else {   /* 12-16 電腦卡（低幀率）：20 FPS 一格 0.05 秒，紫色只有 0.034 秒寬，約 3 成的球整段跳過（大砲怎麼按都打不到紫色）→ 這一格會從前面直接跳過去時，停在那一段中間（至少亮一格）；金色 0.067 秒、60 FPS 都跳不過去，跟以前一樣 */
    const sup = !walk.jserve && c.kind === 'jump' ? ROLE_SUPER[vbMyRole()] : null, t1 = c.t + dt;
    let to = t1; for (const z of sup ? [sup, { lo: CHG.sw0, hi: CHG.sw1 }] : [{ lo: CHG.sw0, hi: CHG.sw1 }]) { const a = z.lo * CHG.full, b = z.hi * CHG.full; if (c.t < a && t1 > b) { to = (a + b) / 2; break; } }
    c.t = to;
  }
  vbChgHud();
}
const CHG_V = new THREE.Vector3();
// 2026-12-23 使用者「打攻擊續力那個重做 至少要跟發球依樣好看」：跟發球的拋法條同一種海報風（斜切、米白粗框、硬影子），旁邊寫「完美／重砲／過猛」；
//   放開時停在那一格 0.38 秒再收掉，看得到自己放在哪裡（rel）
let chgRelT = 0;
function vbChgHud(rel = false) {
  const el = $('wk-chg'), c = walk.charge; if (!el) return;
  if (!c && rel && !el.hidden) { el.classList.add('rel'); clearTimeout(chgRelT); chgRelT = setTimeout(() => { if (!walk.charge) el.hidden = true; el.classList.remove('rel'); }, 380); return; }
  if (!c) { if (!el.classList.contains('rel')) el.hidden = true; return; }
  clearTimeout(chgRelT); el.classList.remove('rel'); el.hidden = false; el.classList.toggle('lf', myLeft());
  const sup = !walk.jserve && c.kind === 'jump' ? ROLE_SUPER[vbMyRole()] : null, sp = el.querySelector('.sp');   // 紫色區：扣球才有，發球沒有
  sp.hidden = !sup; if (sup) { sp.style.bottom = ((sup.lo / CHG.max) * 100).toFixed(1) + '%'; sp.style.height = (((sup.hi - sup.lo) / CHG.max) * 100).toFixed(1) + '%'; }
  const v = Math.min(CHG.max, c.t / CHG.full); const z = el.dataset.z = vbChargeOf(v, sup).zone, ok = $('wk-chg-ok');
  const big = !!sup && z !== 'sweet', word = big ? '重砲' : '完美'; if (ok.textContent !== uiT(word)) ok.textContent = word; ok.classList.toggle('sup', big);   // 大砲、舉對：金色裡面還有一格更窄的紫色
  $('wk-chg-f').style.height = ((v / CHG.max) * 100).toFixed(1) + '%';
}
// 蓄力條放在拉弓那隻手旁邊：第三人稱＝自己人物的拉弓手肘；第一人稱＝畫面上的右手（拉到畫面外時放右下）
//   要在畫面用的鏡頭擺好之後算（第三人稱的鏡頭只在畫這一格時移過去）
function vbChgPlace() {
  const el = $('wk-chg'); if (!el || !walk.charge) return;
  const o = TP.saved && TP.av ? TP.av.elbows[myLeft() ? 1 : 0] : armR.hand, R = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
  camera.updateMatrixWorld(true); o.getWorldPosition(CHG_V); CHG_V.project(camera); lensNdc(CHG_V);
  const ok = CHG_V.z < 1 && Math.abs(CHG_V.x) < 1.2 && Math.abs(CHG_V.y) < 1.2, x = ok ? (CHG_V.x * 0.5 + 0.5) * R.width + (myLeft() ? -64 : 34) : R.width * (myLeft() ? 0.3 : 0.7) - (myLeft() ? 24 : 0), y = ok ? (-CHG_V.y * 0.5 + 0.5) * R.height - 78 : R.height * 0.56;   // 第一人稱拉弓時右手在畫面外：放在右下（右手那一側）
  const sx = typeof srtClear === 'function' ? srtClear(x, y, el, R) : x;   // 發球：不蓋住對面場地的落點
  el.style.transform = `translate(${clamp(sx, myLeft() ? 78 : 12, R.width - (myLeft() ? 44 : 110)).toFixed(0)}px, ${clamp(y, 40, R.height - el.offsetHeight - 14).toFixed(0)}px)`;
}
function vbSwingStep(dt) {
  vbChargeStep(dt);
  const s = walk.swing; if (!s) { if (SPKTIP.on) vbSpikeNear(); return; }
  if (s.air === undefined) { s.air = !!walk.air; if (SPKTIP.on && s.air && !s.tip) s.when = walk.air.near ? '揮太晚' : vbSpikeSoon() ? '揮太早' : ''; }   // when＝萬一揮空要說哪一句
  s.t += dt;
  if (!s.done) {
    const H = vbHand(), R = VB_REACH.atk * (VB.assist ? 1.12 : 1); let best = null;
    for (const b of balls) { if (b.rest > 0.3 || (b.mine && performance.now() - b.mineT < 250) || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue; const d = b.m.position.distanceTo(H); if (d < R && (!best || d < best.d)) best = { b, d, dn: vbNext(b).distanceTo(H) }; }
    // 提早按也可以：0.6 秒內球進到手邊，在離手最近的那一下揮（下一格就會變遠＝現在打，不會讓球跑過手再拉回來）
    if (best && ((s.prev != null && best.d > s.prev + 1e-3) || best.dn >= best.d - 1e-4 || s.t > 0.6)) { vbHitAttack(best.b, best.d, s.tip, s.chg); s.done = true; s.doneT = s.t; pose = 'swing'; }
    else if (best) s.prev = best.d;
    else if (s.t > 0.62) { tutEv('whiff', {}); if (s.air) globalThis.vbKeyStat?.('m_sp_' + (s.when === '揮太早' ? 'e' : s.when === '揮太晚' ? 'l' : 'n')); s.done = true; s.doneT = s.t; pose = 'swing'; if (s.when) vbPop(`<span style="color:${VB_GRADE[2][1]}">${s.when}</span>`, '', H.clone()); if (balls.some((b) => b.m.position.distanceTo(H) < 2.4)) toast('揮空了：等「攻擊！」出現（球會發亮）再按左鍵', 1500); }
  }
  if (s.done && s.t > s.doneT + 0.3) { walk.swing = null; if (walk.air) walk.air.swung = true;   /* 這一跳已經揮過：落地前維持收手，不再擺拉弓（2026-11-30 使用者：扣完球又拉弓一次） */ pose = walk.air && walk.air.block ? 'block' : 'hold'; hands.visible = !!walk.hold || !!(walk.air && walk.air.block); }
}
// 給落點和球速：球速快＝壓下去的直線，慢＝拋物線（找飛行時間讓出手速度剛好是 spd）
function vbShotVel(p, tx, tz, spd) {
  const V = (T) => new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 4.9 * T, (tz - p.z) / T);
  let a = 0.12, b = 4; for (let i = 0; i < 40; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (V(m1).length() < V(m2).length()) b = m2; else a = m1; }
  const Tmin = (a + b) / 2; if (V(Tmin).length() >= spd) return V(Tmin);
  let lo = 0.08, hi = Tmin; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (V(m).length() > spd) lo = m; else hi = m; }
  return V(hi);
}
// ---- 12-16 扣球時速（使用者「不會全部人都可以很輕易地打在那個139……要真的很好的操作才能」）
//   五項各 0～1 相乘＝P，時速＝60＋79×P²（km/h，比賽世界的速度；整場 70% 播放，眼睛看到的是七成）
//   ①時機：揮臂（放開）到碰球等了多久、或球已經過了最好的那一下才打：差 1/60 秒以內＝1，差 0.15 秒＝0
//   ②打在手的哪裡：碰球時球離手掌中心 15 cm 內＝1，55 cm＝0
//   ③最高點：碰球那一刻跳到最高點的幾成：93% 以上＝1，一半＝0（往上衝或往下掉都扣）
//   ④助跑：起跳水平速度 3.9 m/s 以上（完整助跑）＝1，原地跳最多 0.7
//   ⑤蓄力：金色甜蜜點、紫色區＝1，偏輕、蓄過頭、用力過猛照程度扣
const SPK_KMH = { lo: 60, span: 79, max: 139 };
function vbSpikeScore(b, H, C, chg, d) {
  const a = walk.air || { vy: 0, g: JUMP_G, vx: 0, vz: 0, y: 0, camT: 0 }, ts = VB.ts || 1, p = b.m.position, v = b.v;
  let best = 1e9, bt = 0;   // 球（球的時間）和手（真實時間、跟著身體上下）最靠近是哪一刻：負的＝已經過了
  for (let i = -72; i <= 72; i++) {
    const s = i / 240, sb = s * ts, hy = H.y + a.vy * s - 0.5 * (a.g || JUMP_G) * s * s;
    const dx = p.x + v.x * sb - (H.x + (a.vx || 0) * s), dy = p.y + v.y * sb - 4.9 * sb * sb - hy, dz = p.z + v.z * sb - (H.z + (a.vz || 0) * s), q = dx * dx + dy * dy + dz * dz;
    if (q < best) { best = q; bt = s; }
  }
  const wait = walk.swing ? Math.max(0, walk.swing.t - 0.05) : 0, off = wait + Math.max(0, -bt);
  const timing = clamp(1 - (off - 1 / 60) / (0.15 - 1 / 60), 0, 1);
  const palm = clamp(1 - (d - 0.15) / 0.4, 0, 1);
  const vy0 = (a.camT || 0) * (a.g || JUMP_G) / 2, top = (vy0 * vy0) / (2 * (a.g || JUMP_G)), apex = top > 0.05 ? clamp((a.y / top - 0.5) / 0.43, 0, 1) : 0;
  const approach = Math.min(a.plain ? 0.7 : 1, 0.55 + 0.45 * clamp((a.hs || 0) / 3.9, 0, 1));
  const charge = chg == null || !C ? 0.8 : C.zone === 'sweet' || C.zone === 'super' ? 1 : C.zone === 'late' ? 0.9 : C.zone === 'over' ? 0.6 : clamp(0.5 + 0.45 * chg / CHG.sw0, 0, 0.95);
  const P = timing * palm * apex * approach * charge;
  return { P, kmh: SPK_KMH.lo + SPK_KMH.span * P * P, f: [timing, palm, apex, approach, charge].map((x) => +x.toFixed(2)), off: +off.toFixed(3), when: timing < SPKTIP.min ? (wait >= -bt ? '揮太早' : '揮太晚') : '' };
}
// ---- 12-24 使用者「打球手感先改哪一個」選「扣球說太早太晚」：只多說原因，判定、時機、球速都不動
//   打到了但時機沒抓好（上面第①項低於 min＝差 0.045 秒以上，球速最多剩八成）→ 跳字第二行的高度換成「揮太早／揮太晚」（紅字，跟舉球、接球沒打好同色）；時機好照舊寫高度
//   揮空：球這一跳到過手邊才揮＝揮太晚；球還會掉到手邊＝揮太早；根本構不到就不說
//   先放測試站比較：左邊「測試」裡的「扣球提示 新／舊」（存在這台裝置，網址 ?spt=0／1 也可以）；正式站用新的
const SPKTIP = { on: false, min: 0.8 };
(function spkTipInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('spt') ?? localStorage.getItem('vbSpkTip'); if (/^[01]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  SPKTIP.on = test ? v !== 0 : true;   // 12-24 使用者看過測試站說可以：正式站一律用新的，沒有切換鈕
  if (!test) return;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button';
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 184px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '扣球提示 ' + (SPKTIP.on ? '新' : '舊'); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); SPKTIP.on = !SPKTIP.on; try { localStorage.setItem('vbSpkTip', SPKTIP.on ? '1' : '0'); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
const vbSpikeBalls = () => balls.filter((b) => !(b.rest > 0.3 || (b.mine && performance.now() - b.mineT < 250) || (VM.on && (b.floorHit || !vbOwnSide(b)))));   // 跟揮臂找球同一個條件
function vbSpikeNear() {   // 跳起來還沒揮：球到過手邊就記下來
  const a = walk.air; if (!a || a.block || a.near || walk.jserve) return;
  const H = vbHand(), R = VB_REACH.atk * (VB.assist ? 1.12 : 1);
  if (vbSpikeBalls().some((b) => b.m.position.distanceTo(H) < R)) a.near = true;
}
function vbSpikeSoon() {   // 揮臂那一刻：照球現在飛的路線，1.2 秒內會不會到這一跳手構得到的地方（會＝只是太早揮）
  const a = walk.air, H = vbHand(), R = VB_REACH.atk * (VB.assist ? 1.12 : 1), ts = VB.ts || 1, g = a.g || JUMP_G, vy = a.vy || 0;
  const hy = H.y + (vy > 0 ? (vy * vy) / (2 * g) : 0), land = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (a.y || 0)))) / g;
  return vbSpikeBalls().some(({ m: { position: p }, v }) => {
    for (let t = 0; t < 1.2; t += 1 / 60) { const b = t * ts, k = Math.min(t, land); if (Math.hypot(p.x + v.x * b - H.x - (a.vx || 0) * k, p.y + v.y * b - 4.9 * b * b - hy, p.z + v.z * b - H.z - (a.vz || 0) * k) < R) return true; }
    return false;
  });
}
// 擊球後跳出「時速＋打點」（12-17 使用者附遊戲傷害數字截圖：「扣球的時候高度跟球速像是跳出在畫面」；以前是角落淡淡的小字）
//   使用者「不要好幾個，就顯示一個，不要那麼大」「用黃色的就好」「黃色字不用底」「有一點無趣、不要寫打點、字體換好看一點的」→
//   一層黃色 Anton 斜體、沒有外框和底；時速從 0 跳上去，下一行只寫「3.42 m」，1.7 秒往上淡掉
//   「擊球瞬間從球手旁邊那個位置瞬間往右橫移出現」→ 字的左邊貼在球旁邊，0.2 秒往右滑出來（第二行晚 0.04 秒）
//   整場最快、最高照舊記在 MREC.spk（結算畫面用）
//   12-25 使用者「手機做動作出來之後還是沒有跳黃字」：手機的球場畫面（.phone-walk .stage）在第 50 層，黃字以前在第 31 層，一直被球場蓋在後面 → 51（跟碰球第幾下 .vm-tn 一樣）
const SPK_POP_CSS = `
.spk-pop{position:fixed;z-index:51;pointer-events:none;transform:translate(0,-50%);font:400 clamp(26px,5.4vmin,54px)/.95 Anton,"Noto Sans TC",sans-serif;letter-spacing:.03em;color:#FFCF3A;text-shadow:0 2px 2px rgba(0,0,0,.6),0 0 8px rgba(0,0,0,.3);text-align:left;white-space:nowrap;animation:spkPop 1.7s linear forwards}
.spk-pop .sp-in{display:block;transform:skewX(-12deg)}
.spk-pop .sp-row{display:block;animation:spkSlide .2s cubic-bezier(.15,.85,.3,1) both}
.spk-pop .sp-row+.sp-row{font-size:.6em;margin-top:.06em;animation-delay:.04s}
.spk-pop small{font-size:.5em;margin-left:.1em;letter-spacing:.05em}
@keyframes spkPop{0%,72%{transform:translate(0,-50%);opacity:1}100%{transform:translate(0,-80%);opacity:0}}
@keyframes spkSlide{0%{transform:translateX(-1.2em);opacity:0}30%{opacity:1}100%{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.spk-pop,.spk-pop .sp-row{animation:none}}`;
// 12-29 使用者「扣球跟發球會頓一下」：樣式放進網頁、字問畫布在哪，都會逼瀏覽器在碰球那一張當場重新排版 → 樣式先放好、第一個字先藏著做一次（11-z-hit-warm.js），畫布位置用共用的 viewBox()
function vbPopCss() { if ($('spk-pop-css')) return; const st = document.createElement('style'); st.id = 'spk-pop-css'; st.textContent = SPK_POP_CSS; document.head.appendChild(st); }
function vbPopWarm() { vbPopCss(); const el = document.createElement('div'); el.className = 'spk-pop'; el.style.visibility = 'hidden'; el.innerHTML = '<span class="sp-in"><span class="sp-row"><b class="sp-k">0123456789</b><small>km/h</small></span><span class="sp-row">站發</span></span>'; document.body.appendChild(el); setTimeout(() => el.remove(), 200); }
// 跳字（扣球、舉球、接球、攔網共用）：l1 第一行、l2 第二行；kmh＝第一行裡的時速從 0 跳上去；col＝第二行顏色
function vbPop(l1, l2, at = null, kmh = null, col = '') {
  vbPopCss();
  document.querySelectorAll('.spk-pop').forEach((e) => e.remove());
  const el = document.createElement('div'); el.className = 'spk-pop';
  el.innerHTML = `<span class="sp-in"><span class="sp-row">${l1}</span>${l2 ? `<span class="sp-row"${col ? ` style="color:${col}"` : ''}>${l2}</span>` : ''}</span>`;
  let x = 0.55, y = 0.3;   // 碰球點在畫面上的位置（看不到就放右上）
  if (at && camera) { const v = lensNdc(at.clone().project(camera)); if (v.z < 1 && v.z > -1) { x = clamp((v.x + 1) / 2 + 0.03, 0.08, 0.7); y = clamp((1 - v.y) / 2, 0.14, 0.7); } }   // 字的左邊貼著球（手）旁邊
  const { cv } = viewBox(), px = x * cv.width; let py = y * cv.height;
  if (PHONE_VIEW) { const fs = clamp(Math.min(cv.width, cv.height) * 0.054, 26, 54); if (px + fs * 7 > cv.width - 180) py = Math.max(py, 56 + fs * 0.9); }   // 12-30 手機右上角是「視角」和選單：字會碰到就放到鍵的下面（用字的大小估，不當場量）
  el.style.left = (cv.left + px) + 'px'; el.style.top = (cv.top + py) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1800);
  const k = el.querySelector('.sp-k'); if (!k || kmh == null || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now(), up = () => { const f = Math.min(1, (performance.now() - t0) / 260); k.firstChild.data = Math.round(kmh * (1 - (1 - f) ** 3)); /* 只改字的內容：整個換掉會讓整頁重查一遍 */ if (f < 1 && el.isConnected) requestAnimationFrame(up); };   // 時速從 0 跳到實際值（0.26 秒）
  k.textContent = '0'; requestAnimationFrame(up);
}
function vbSpikeShow(kmh, h, S, at = null) {
  const why = SPKTIP.on ? S.when : '';
  if (window.__gym) window.__gym.lastSpk = { ...S, P: +S.P.toFixed(3), kmh, h: +h.toFixed(2) };
  const m = MREC.spk || (MREC.spk = { k: 0, h: 0 }); m.k = Math.max(m.k, kmh); m.h = Math.max(m.h, +h.toFixed(2));
  vbPop(`<b class="sp-k">${kmh}</b><small>km/h</small>`, why || `${h.toFixed(2)}<small>m</small>`, at, kmh, why ? VB_GRADE[2][1] : '');
}
// 12-17 使用者：舉球、接球也跳字，第二行寫「Bad X／Nice／Chance !」，而且「要對照真正球出來的軌跡紅色綠色黃色，不要不一致」
//   → 評價直接用這一下光帶的品質 b.trQ（vbTrailColor 同一組門檻：0.88 以上黃＝Chance !、0.6 以上綠＝Nice、其他紅＝Bad X），字也是同一個顏色
//   12-17 使用者練習攔網沒看到跳字＝練習／教學（VBTutorial.active）以前不跳 → 到處都跳；這些動作原本教學才有的 PERFECT／GOOD／BAD（vbFx）不再疊
//   12-23 使用者改中文：接球「嗆司球／普通／接噴」、舉球「到位／普通／差的原因」（顏色、門檻照舊，跟光帶同一個數）；why＝舉差的原因
const VB_GRADE = [[0.88, '#FFCF33'], [0.6, '#45F0A0'], [-1, '#FF4560']];
function vbGradePop(b, l1, kmh = null, words = ['到位', '普通', '離球太遠']) {
  if (!b) return;
  const i = VB_GRADE.findIndex((x) => (b.trQ ?? 1) >= x[0]);
  vbPop(l1, words[i], b.m.position.clone(), kmh, VB_GRADE[i][1]);
}
function vbRecvPop(b, vin) { const k = Math.round(vin * 3.6); vbGradePop(b, `接起 <b class="sp-k">${k}</b><small>km/h</small>`, k, ['嗆司球', '普通', '接噴']); }
function vbSetPop(b, l1, q, why) { vbGradePop(b, l1, null, ['到位', '普通', (b.trQ ?? q) < q - 0.01 ? '同時碰到球' : why]); }   // 光帶的品質比自己舉的還低＝跟隊友同時碰到（vmSimMate）
// 攔網的字（自己、別人同一套）：擦到指尖、撐起來＝One Touch
const VB_BLOCK_WORD = { stuff: 'Monster Block', out: 'Touch Out', through: '打穿' };
const VB_SET_NAME = ['', '4 號位', '快攻', '2 號位', '後排 6 號位', '後排 1 號位', '3 號位', '後排 5 號位'];
function vbHitAttack(b, d, tip, chg = null) {
  const pb = b.m.position.clone(), H = vbHand(), dy = pb.y - H.y, air = !!walk.air, ct = vbCourt(), p = pb.clone();   // 從球現在的位置打出去（不再把球移到手上）   // 球貼在手掌前面出去
  let q = 1 - (Math.max(0, d - 0.3) / (VB_REACH.atk - 0.3)) * 0.5, note = '';   // 手離球 0.3 m 以內都算打正
  if (dy < -0.3) { q *= 0.72; note = '打晚了'; } else if (dy > 0.3) { q *= 0.85; note = '打早了'; }
  if (typeof okAtkCap === 'function') q = okAtkCap(q);
  const pepAim = (() => { const n = vbPep(); if (!n) return false; const dx = n.x - pb.x, dz = n.z - pb.z, L = Math.hypot(dx, dz) || 1, y = walk.yaw + (walk.touchAim ? walk.touchAim.dyaw : 0); return (dx * -Math.sin(y) + dz * -Math.cos(y)) / L > 0.85; })();
  //   12-20 使用者「練習模式跟電腦對碰 沒辦法站著扣出金色旋轉的包球」：對碰的陪練站在你這半場，打向他不用過網 → 不套「球比網子低」（以前站著打一定被限成 9 m/s、品質 0.7，金色要 0.88＋14.4 m/s）
  const low = !tip && !pepAim && pb.y < NETS[state.net].h + BALL_R;   // 球比網子上緣低：扣不下去，只能往上推過網（慢、軟）
  const C = air && !tip ? vbChargeOf(chg == null ? 0.55 : chg, chg == null ? null : ROLE_SUPER[vbMyRole()]) : null;   // 蓄力（沒有蓄力的手機按鈕＝中等力道）
  if (window.__gym) window.__gym.lastAtk = { d: +d.toFixed(2), dy: +dy.toFixed(2), q: +q.toFixed(2), air: !!walk.air, chg, zone: C && C.zone, pw: C && C.pw };
  const ta = walk.touchAim; walk.touchAim = null;   /* 手機拖曳瞄準（只有手機會設定；電腦永遠是 null，照原本的面向和視角） */
  const yaw = walk.yaw + (ta ? ta.dyaw : 0) + (q < 0.65 ? rkGauss() * (1 - q) * 0.4 : 0) + (C ? rkGauss() * C.err * 0.14 : 0), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const dump = tip && !(walk.swing && walk.swing.low) /* 手機站著吊矮球＝一般吊球 */ && ct && Math.abs(ct.lx) < 4.5 && vbIsSetter() && (!VM.on || vmSecond());   // 舉球員吊球（舉球員才有）：跳起來推＝貼網；沒跳＝只能送高球（下面另外算）
  // 深淺：平視打到網後 6.6 m，越往下看落點越近、越釘（往下看約 35 度＝網後 2 m）；按著 S 是 3.4 m 短斜線；吊球落在網後 1.5～2.5 m
  const down = clamp((-(ta ? ta.pitch : walk.pitch) - 0.05) / 0.55, 0, 1), steep = !tip && !low && down > 0.25;   // steep＝你想往下壓：不自動幫你把球抬過網，打太低就掛網
  const depth = dump ? 1 + Math.random() : tip ? 1.5 + Math.random() : Math.min(6.6, 6.6 - 4.6 * down);
  let dist = depth;
  if (ct) {
    const [lx] = toLocalOf(ct.c, walk.x, walk.z), [ax] = toLocalOf(ct.c, walk.x + fx, walk.z + fz), dlx = ax - lx;
    if (dlx * -Math.sign(lx) > 0.12) dist = Math.min(20, (Math.abs(lx) + depth) / Math.abs(dlx));
  }
  if (C && C.err) dist = Math.max(1, dist + rkGauss() * C.err * 1.3);   // 越用力落點越飄（深淺）
  const staF = staPay(tip ? 'tip' : air ? 'spike' : 'hit', C ? C.sta : 1);
  let spd = (tip ? 6 : air ? 16 + 12 * q : 11 + 6 * q) * (tip ? 1 : 0.6 + 0.4 * staF) * (C ? C.pw : 1);   // 累了扣得比較慢（最低約九成）；輕扣約六成五的力道
  const SPK = air && !tip && !dump ? vbSpikeScore(b, H, C, chg, d) : null;
  if (SPK) spd = (SPK.kmh / 3.6) * (0.6 + 0.4 * staF);   // 12-16 起跳扣球的力道照五項公式（累了一樣變慢）
  if (low && ct) { spd = Math.min(spd, 9); note = note || '球比網子低，只能推過去'; q = Math.min(q, 0.7); }
  const pep = vbPep(), pd = pep ? Math.hypot(pep.x - p.x, pep.z - p.z) : 0;
  if (pep && !dump && ((pep.x - p.x) * fx + (pep.z - p.z) * fz) / (pd || 1) > 0.85) { dist = pd + 0.5; spd = Math.min(spd, 15); }   // 對碰：大致對著陪練打，球就打向他（他接得到的力道）
  // 吊球：往上一點的軟弧線，從攔網手上面過去
  let v = tip ? (() => { const tx = p.x + fx * dist, tz = p.z + fz * dist, T = 0.8 + 0.08 * dist; return new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 4.9 * T, (tz - p.z) / T); })() : vbShotVel(p, p.x + fx * dist, p.z + fz * dist, spd);
  // 過網：有打好（品質 0.6 以上）又不是刻意往下壓，就先打深一點（球速不變，跟 AI 一樣），還不夠才放慢；
  //   刻意往下壓（往下看）只幫你往後推一點點——擊球點太低、離網太遠還硬壓就會掛網；沒打好的球照樣會掛網
  if (ct && (q >= 0.6 || low) && !pep && !(C && C.err > 0.5)) {   // 用力過猛：不幫你抬過網
    const netY = (vv) => { for (let t = 0.01; t < 2; t += 0.01) { const x = p.x + vv.x * t, z = p.z + vv.z * t, [l] = toLocalOf(ct.c, x, z); if (Math.sign(l) !== (Math.sign(ct.lx) || 1)) return p.y + vv.y * t - 4.9 * t * t; } return 99; };
    let sp2 = spd; const lim = steep ? 2 : 12;
    for (let i = 0; i < lim && !tip && netY(v) < NETS[state.net].h + BALL_R + 0.06; i++) { if (i < 6 || steep) dist += 0.5; else sp2 *= 0.88; v = vbShotVel(p, p.x + fx * dist, p.z + fz * dist, sp2); }
  }
  let dumpNote = '';
  if (dump) {
    const sg = Math.sign(ct.lx) || 1, [plx] = toLocalOf(ct.c, p.x, p.z), netH = NETS[state.net].h, lz0 = clamp(toLocalOf(ct.c,p.x,p.z)[1]-sg*2,-3.6,3.6);
    const arc = (dep, lz, clear, Tmin) => { const [tx, tz] = toWorldOf(ct.c, -sg * dep, lz), f = clamp(Math.abs(plx) / (Math.abs(plx) + dep), 0.05, 0.95), base = p.y + (BALL_R - p.y) * f, T = Math.max(Tmin, Math.sqrt(Math.max(0.02, clear - base) / (4.9 * f * (1 - f)))); return new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 4.9 * T, (tz - p.z) / T); };
    const DS = typeof vbDumpSpot === 'function' ? vbDumpSpot(ct, p) : { dep: 3, lz: lz0 };   /* 12-24 使用者「舉球吊球能不能決定要吊哪裡」：看哪裡就吊哪裡（11-z-spike-aim.js） */
    const miss = (m) => [clamp(DS.dep + rkGauss() * m, 0.9, 8), clamp(DS.lz + rkGauss() * m, -4.1, 4.1)], flat = (dep, lz) => Math.hypot(Math.abs(plx) + dep, lz - toLocalOf(ct.c, p.x, p.z)[1]) / 7.3;   // 吊得越遠飛越久（球速跟以前吊三米線一樣，不會變成扣球）
    if (air) { const [dp, lz] = miss(0.12 + (1 - q) * 0.8); v = arc(dp, lz, netH + BALL_R + 0.12, Math.max(0.55, flat(dp, lz))); dumpNote = '舉球員吊球！'; }   // 跳起來推：剛好擦過網子上緣
    else if (p.y < netH - 0.15 && Math.random() < 0.45) {   // 沒跳、球又比網子低：推不上去，掛網
      const [tx, tz] = toWorldOf(ct.c, sg * 0.02, lz0), T = 0.55; v = new THREE.Vector3((tx - p.x) / T, (netH - 0.45 - p.y) / T + 4.9 * T, (tz - p.z) / T); dumpNote = '沒跳起來推，球掛網了';
    } else { const [dp, lz] = miss(0.8); v = arc(Math.max(2, dp), lz, netH + 1.0, 1.5); dumpNote = '沒跳起來：只能送高高的過網球'; }
  }
  if (C && C.err > 0.3) v.y += rkGauss() * (C.err - 0.3) * 1.2;   // 用力過猛：出手角度也亂掉（打太高出界、太低掛網）
  if (air && !tip && ct && typeof itSmallSpike === 'function') v = itSmallSpike(p, v, ct) || v;   /* 道具模式被縮小：扣球大多掛網 */
  if (SPK) vbSpikeShow(Math.min(SPK_KMH.max, Math.round(v.length() * 3.6)), H.y, SPK, p);
  b.hh = SPK ? +H.y.toFixed(2) : null;   /* 12-17 使用者「要統一好就好」：排行榜打點記手的高度（跟跳出來的數字同一個），跟著擊球訊息送給裁判 */
  vbMine(b);
  b.spike = ct ? { c: ct.c, sg: Math.sign(ct.lx) || 1 } : null;
  vbLaunch(b, p, v, tip ? 'tip' : air ? 'spike' : 'hit', q);
  if (air && !tip && q >= 0.35) vbHitStop(b, q);   /* 12-11 擊中停頓：自己跳起來扣，打得爛不停 */
  tutEv('atk', { tip, air, dump, chg, zone: C && C.zone, q, km: SPK ? Math.min(SPK_KMH.max, Math.round(v.length() * 3.6)) : 0, hh: b.hh || 0 }, b);   /* 12-19 挑戰模式記最快球速、最高打點（跟跳出來的數字同一個） */
  if (VM.on) {
    b.spike = null; vmOnTouch(b, vmMe(), tip ? 'tip' : air ? 'spike' : 'hit');
    // 正式規則：球還在對面的空間就打（手伸過網）＝過網擊球；起跳攻擊時身體離網太近＝觸網
    if (VM.host && VM.phase === 'rally' && ct && ct.c.id === VM.c.id) {
      const sgM = Math.sign(ct.lx) || 1, [blx] = toLocalOf(ct.c, pb.x, pb.z), lose = vmTeamOf(vmMe());
      if (blx * sgM < -0.06) vmPoint(1 - lose, '過網擊球（球還在對面就打）');
      else if (air && Math.abs(ct.lx) < 0.3) vmPoint(1 - lose, '觸網（起跳離網太近）');
    }
  }
  if (!SPK) vbFx(b, q);   /* 12-17 起跳扣球有時速跳字，不再疊 PERFECT／GOOD／BAD */
  recHit({ x: p.x, y: p.y, z: p.z, v: v.length(), by: NET.me || 'me', kind: tip ? 'tip' : air ? 'spike' : 'hit' });
  const zt = C ? { super: vbMyRole() === 'OH' ? '大砲重砲！超強重扣' : '舉對重扣！', sweet: '完美蓄力！', over: '用力過猛，球失控了', late: '蓄過頭一點', light: '輕扣', mid: '' }[C.zone] : '';
  toast(dump ? dumpNote : tip ? '吊球！' : C && C.zone === 'over' ? zt : note ? `${note}，球偏了一點` : q >= 0.9 ? (air ? (C && C.zone === 'sweet' ? '完美蓄力！重扣' : zt ? `${zt}・漂亮` : '完美扣殺！') : '漂亮的下手攻擊') : zt || (air ? '扣！' : '攻擊'), 1200);
}
const DIVE_PULL = 0.3;   // 撲救打在手正中間時，落點最多往舉球區拉幾成（其他照撲的方向）
// ---- 接球（按住 V）：手臂平台擺著，球碰到平台（範圍很小）就接；滑鼠左右轉平台；看球在不在身體正前方、高度、來球速度、有沒有面向舉球區
/* 純函式：dt > 0 表示晚按；時機以實際秒計，軌跡另依 VB.ts 換算。 */
// 12-11 使用者「上手接扣球高機率會往後接，除非時機超級好；接發球可以用上手；球已經掉下來就沒辦法上手（會漏接）」
//   atk＝接的是扣球（不是發球、球速快或剛被扣）：時機差超過 OH_ATK_PERFECT 秒＝球往後噴（又高又往後 3～5 m）
function vbOverheadTiming(dt, speed, roll = 1, atk = false) {
  if (atk && dt >= -0.25 && Math.abs(dt) > OH_ATK_PERFECT) return {hit:true, q:0.3, kind:'slip', back:3 + 2 * roll, rise:1.2, note:'上手接扣球，球往後噴'};
  const heavy = speed > 16, perfect = heavy ? 0.03 : 0.06;
  if (dt < -0.25) return {hit:false, q:0, kind:'early', back:0, rise:0, note:'上手太早了'};
  if (dt > 0.2) return {hit:true, q:0.2, kind:'spray', back:2 + 3 * Math.min(1, (dt - 0.2) / 0.3), rise:1.5, note:'太晚了，球從手上滑走'};
  const off = dt > perfect || (heavy && dt < -perfect);
  let loss = off ? Math.min(1, Math.max(0, (Math.abs(dt) - perfect) / (0.2 - perfect))) : 0;
  const slipChance = (speed > 12 ? .1 : 0) * (heavy ? 2 : 1);
  const slip = off || roll < slipChance;
  if (roll < slipChance) loss = Math.max(loss, .15);
  return {hit:true, q:1 - loss * 0.65, kind:slip?'slip':'perfect', back:slip?3 * loss:0, rise:slip?1.5 * loss:0, note:slip?(dt < 0 ? '重球沒接穩，球溜手' : '上手晚了，球溜手'):''};
}
const OH_ATK_PERFECT = 0.03;
function vbOverheadIsAttack(b) { const srv = b.serve || b.lk === 'serve' || (VM.on && VM.touch && VM.touch.serve); return !srv && (!!b.spike || b.lk === 'spike' || b.v.length() > 14); }
/* 與 vbNext 相同的重力軌跡；負時間回推剛錯過的球，不追蹤舊回合。 */
function vbOverheadClosest(p, v, H) {
  let t = 0, d2 = Infinity;
  for (let i = -100; i <= 400; i++) {
    const s = i / 200, x = p.x + v.x*s - H.x, y = p.y + v.y*s - 4.9*s*s - H.y, z = p.z + v.z*s - H.z;
    const d = x*x + y*y + z*z;
    if (d < d2) { d2 = d; t = s; }
  }
  return {t, dmin:Math.sqrt(d2)};
}
function vbOverheadReceive() {
  if (walk.emote?.keyframes || walk.hold || skill.mode || walk.dive || walk.down > 0 || walk.serve || walk.spike || walk.setQ || walk.ohQ || (VM.on && roomSpectator())) return;
  const [fx,fz] = vbFwd(), H = new THREE.Vector3(walk.x + fx*.25, camera.position.y + .25, walk.z + fz*.25);
  let best = null;
  for (const b of balls) {
    if (b.rest > .3 || (b.mine && performance.now()-b.mineT < 400) || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue;
    const near = vbOverheadClosest(b.m.position,b.v,H), distance = b.m.position.distanceTo(H);
    if (near.dmin <= .4 && (!best || distance < best.distance)) best = {b,...near,t:near.t/VB.ts,distance};
  }
  if (!best) { toast('球太遠，上手接不到',1300); return; }
  const {b,t,dmin} = best, dt = -t, result = vbOverheadTiming(dt,b.v.length(),gameRandom(),vbOverheadIsAttack(b));
  if (b.m.position.y < H.y-.7) { toast('球太低，用 V 接',1300); return; }
  if (t < 0 && b.v.y < 0 && b.m.position.y < H.y - 0.2) { toast('球已經掉下來了，上手接不到',1300); return; }   /* 球已經掉過手的高度：不碰球（漏接） */
  if (!result.hit) { toast(result.note,1300); return; }
  walk.recv = null;
  pose = 'set'; hands.visible = true;   /* 第一人稱手的姿勢表（POSE）只有 set；setReady 是全身姿勢表的名字，用了會當掉（2026-11-19 使用者按 E 出錯） */
  const pending = {b,dt,dmin,result,left:Math.max(0,t),vin:b.v.length(),velocity:b.v.clone()};
  if (t > 0) walk.ohQ = pending;
  else vbDoOverheadReceive(pending);
}
function vbOverheadStep() {
  const o = walk.ohQ; if (!o) return;
  const b = o.b;
  if ((!walk.on || walk.paused || walk.emote || walk.setQ || walk.setAim) || walk.dive || walk.down > 0 || walk.hold || walk.serve || walk.spike || !balls.includes(b) || b.rest > .3 || (b.mine && performance.now()-b.mineT < 400) || (VM.on && (roomSpectator() || b.floorHit || !vbOwnSide(b))) || Math.abs(b.v.x-o.velocity.x) > .5 || Math.abs(b.v.z-o.velocity.z) > .5) { vbOverheadCancel(); return; }
  o.left -= (VB.dt || 1/60);
  if (o.left > 0) { pose = 'set'; return; }
  const [fx,fz] = vbFwd(), H = new THREE.Vector3(walk.x+fx*.25,camera.position.y+.25,walk.z+fz*.25);
  /* 用本格前後的軌跡距離容許跨過觸球時刻；不移動球到手的位置。 */
  const near = vbOverheadClosest(b.m.position,b.v,H);
  if (near.dmin > .4 || Math.abs(near.t/VB.ts) > Math.max(.03,VB.dt || 1/60)) { vbOverheadCancel(); toast('球太遠，上手接不到',1300); return; }
  o.dmin = near.dmin; walk.ohQ = null; vbDoOverheadReceive(o);
}
function vbOverheadCancel() {
  walk.ohQ = null;
  if (pose === 'setReady') { pose = 'hold'; if (!walk.hold && !(walk.flash > 0)) hands.visible = false; }
}
function vbDoOverheadReceive(o) {
  const {b,dt,dmin,result,vin} = o, cp = b.m.position.clone(), [fx,fz] = vbFwd();
  let q = result.q * (1 - .5 * clamp((dmin-.25)/.35,0,1));
  const target = vbReceiveTarget({b,p:cp,fx,fz,q,note:result.note,vin,onLine:true,run:0,overhead:true,overheadResult:result});
  q = target.q;
  const {ct,second,tx,tz,ty,T,back} = target, over = ct && ((vmThird() && q >= .32) || back);
  let note = result.note || target.note;
  const v = over ? (back ? vbOverVel(cp,ct,false,.6) : vbFacingOverVel(cp,ct,true,1-q)) : new THREE.Vector3((tx-cp.x)/T,(ty-cp.y)/T+4.9*T,(tz-cp.z)/T);
  vbMine(b); b.spike = null; pose = 'setPush'; hands.visible = true; walk.flash = .45; skill.dip = .05; staPay('overhead'); b.setTo = null;
  const g = ct && !second && !vmThird() && !vbPep() && typeof vbRecvGrade === 'function' ? vbRecvGrade(ct, cp, v, vin, { bad: back, raw: target.raw }) : q;   /* 評分跟下手接球同一套 */
  b.thirdOver = true; vbLaunch(b,cp,v,'set',g,true);
  vmOnTouch(b,vmMe(),'set'); if (!over && typeof vbRecvPop === 'function') vbRecvPop(b, vin); else vbFx(b,q);   /* 測試只抽出這個函式時沒有跳字 */
  if (second && q >= .32 && !over) { vbMarkSet(b); const P2 = VM.host ? VM.poss[vmTeamOf(vmMe())] : null; if (P2) P2.fix = true; note = note || '上手舉高球（修正）'; }
  recHit({x:cp.x,y:cp.y,z:cp.z,v:b.v.length(),kind:'set'});
  tutEv('recvOverhead',{q,dt});
  if (window.__gym) window.__gym.lastOverhead = {q,dt,dmin,note};
  toast(note || (q >= .88 ? '到位！完美上手接球' : '上手接起來了'),1300);
}

function vbReceive() {
  if (walk.ohQ) vbOverheadCancel();
  if (walk.emote?.keyframes) return;
  if (VM.on && walk.hold) { toast('拿著球：到發球區按左鍵發球', 1400); return; }
  if (walk.hold || skill.mode) { skillPress('bump'); return; }
  if (walk.keys.has('shift') && !(typeof okOn === 'function' && okOn()) && vbDive()) return;   // 鍵盤：按著衝刺鍵按接球＝撲救。手機 12-29 使用者「每次移動按接球就是會撲接的動作」→ 搖桿推到底不算，要撲按「撲救」
  if (walk.dive || walk.down > 0) return;
  walk.recv = { t0: performance.now(), up: performance.now(), prev: null, hold: true }; walk.recvTilt = walk.recvAim = 0; pose = 'bump'; hands.visible = true;
}
// 2026-12-06 使用者：手抬到哪、球就往哪彈（平台面對的方向）。按下 V：手臂從往前下 43 度，0.6 秒等速抬到平（0 度）
//   碰球那一刻：20 度最準（送到舉球區）；還很斜＝平台朝前，球又低又衝（可能直接過網）；已經平了＝平台朝上，球直直往上、落在自己附近
const RECV_ARM = { from: 43, up: 0.6, best: 20 };
function vbRecvArmDeg(r = walk.recv, now = performance.now()) { if (!r || r.dive) return RECV_ARM.best; return RECV_ARM.from * (1 - clamp((now - (r.up ?? r.t0)) / (RECV_ARM.up * 1000), 0, 1)); }
// 2026-11-23 使用者：接球改成按住 V 才把手擺出來、放開就收；按住時滑鼠左右＝壓低一邊肩膀、把手臂平台轉向那一側（球在兩側要靠這個或移動去接）
// 數字直接寫在用到的地方（檢查程式會把單一函式抽出來跑）：平台最多轉 0.8 弧度（約 45 度）；轉到底平台往旁邊移 0.36 m、往前少 0.1 m（2026-11-30 照畫面上手的實際位置，跟轉的角度等比例）；球彈出去的方向跟著平台轉 0.55 倍
function vbReceiveEnd() {
  const r = walk.recv; if (!r || !r.hold) return;
  if (globalThis.vbKeyStat && VM.on) for (const b of balls) { const q = b.rest > 0.3 || (b.mine && performance.now() - b.mineT < 400) || b.floorHit || !vbOwnSide(b) ? null : vbPredict(b.m.position, b.v, vbRecvHy(), b); if (q && q.t < 0.35 && Math.hypot(q.x - walk.x, q.z - walk.z) < 1.3) { vbKeyStat('m_rc'); break; } }
  walk.recv = null; walk.recvTilt = walk.recvAim = 0;
  if (!walk.hold && !(walk.flash > 0)) { hands.visible = false; pose = 'hold'; }
}
// 12-23 使用者「接球的滑鼠左右移改成平台斜的方向，然後手就不要左右伸了」：手固定在身體正前方，滑鼠左右只換兩隻手的高低（以前手會伸到旁邊 60 公分，正面來的球反而漏接）
//   使用者「向左的話就是左手比較高右手比較低，向右就是反過來」：滑鼠往左＝左手高右手低＝平台斜向右＝球往右飛（方向跟以前一樣）
//   recvTilt：正＝滑鼠往右＝右手高；轉到底球偏約 40 度。球在兩側要靠腳移動
// 2026-11-30 使用者：接球左右太靈敏 → 滑鼠只決定要斜到哪（recvAim），手臂（recvTilt）用固定速度跟過去，不會一甩就到底
function vbRecvTilt(dx) { if (walk.recv && walk.recv.hold) walk.recvAim = clamp((walk.recvAim || 0) + dx, -0.8, 0.8); }
function vbRecvHands(dt) {
  if (!(walk.recv && walk.recv.hold)) return;
  const d = (walk.recvAim || 0) - (walk.recvTilt || 0), m = 2.6 * dt;   // 2.6 弧度／秒：斜到底約 0.3 秒
  walk.recvTilt = (walk.recvTilt || 0) + clamp(d, -m, m);
}
// 撲救：往最近一顆來球會掉到地上的地方撲（5 m 內），接的範圍變大、可以撈到很低的球，但回球品質打八折
// 現在往哪推（搖桿、方向鍵）→ [場上 x, 場上 z, 有多往前 1＝正前方、0＝正左右、-1＝往後]；沒推＝null。方向照畫面，跟走路用同一個算法
function vbDivePush(sx = null, sy = 0) {   // 有給 sx、sy＝手指在畫面上滑的方向（17-touch.js「撲」鍵）
  const J = sx != null ? { x: sx, y: sy } : walk.joy || {}, K = walk.keys, on = (a, b) => (K.has(a) || K.has(b) ? 1 : 0);
  let x = J.x || 0, y = J.y || 0; if (Math.hypot(x, y) < 0.15) { x = on('d', 'arrowright') - on('a', 'arrowleft'); y = on('s', 'arrowdown') - on('w', 'arrowup'); }
  const m = Math.hypot(x, y); if (m < 0.15) return null;
  const a = typeof pfCam === 'function' && pfCam() ? PF.yaw : typeof okCam === 'function' && okCam() ? OK1.yaw : walk.yaw, fx = -Math.sin(a), fz = -Math.cos(a);
  return [(fx * -y - fz * x) / m, (fz * -y + fx * x) / m, -y / m];
}
//   dir（12-26 手機「撲」鍵）：搖桿推的方向。跟球的落點差 35 度以內＝就是要撲那顆，直接往落點；差更多＝照搖桿撲（落點在那一側就撲到最近的地方）。沒給＝照舊
//   turn（12-29 使用者：滑「撲救」也要能選方向）：已經撲出去、還在頭 DIVE_TURN 秒內，照 dir 換方向。按下去照舊馬上撲；時間接著算、不再扣體力、最快還是 7.5
const DIVE_TURN = 0.2;
function vbDive(dir = null, turn = false) {
  const was = turn ? walk.dive : null; if (turn && (!was || !dir || was.t > DIVE_TURN || walk.diveFish === 'slip')) return false;
  if (walk.emote?.keyframes) return false;
  if (walk.air || walk.sit || (walk.dive && !was) || walk.down > 0 || walk.serve || walk.spike) return false;
  let tx = null, tz = null, bd = 9;
  for (const b of balls) { if (b.rest > 0.3 || (b.mine && performance.now() - b.mineT < 400)) continue; const pr = vbPredict(b.m.position, b.v, 0.3, b); if (!pr) continue; const d = Math.hypot(pr.x - walk.x, pr.z - walk.z); if (d < 5 && d < bd) { bd = d; tx = pr.x; tz = pr.z; } }
  let far = 2;   // 沒有球可以撲：撲出去多遠
  if (dir && tx != null) { const al = (tx - walk.x) * dir[0] + (tz - walk.z) * dir[1]; if (al < bd * 0.82) { tx = tz = null; far = Math.max(far, al); } }
  if (!was && !staUse(staCost('dive', vmMe()))) return false;
  const head = was ? (walk.bodyYaw ?? walk.yaw) + (walk.diveFish ? walk.diveDir : 0) : 0, left = 0.4 - (was ? was.t : 0);   // head＝現在畫面上身體朝哪
  const pu = dir || (typeof vbDivePush === 'function' ? vbDivePush() : null);
  const [fx, fz] = dir || vbFwd(), dx = tx != null ? tx - walk.x : fx, dz = tx != null ? tz - walk.z : fz, d = Math.hypot(dx, dz) || 1, sp = clamp((tx != null ? d : far) / left, 3.5, 7.5);
  walk.dive = { t: was ? was.t : 0, vx: (dx / d) * sp, vz: (dz / d) * sp }; walk.bodyYaw = walk.yaw;   // 身體方向從這一刻鎖住（diveDir 是相對這個方向算的）
  walk.diveDir = Math.atan2(dx * -Math.cos(walk.yaw) + dz * Math.sin(walk.yaw), dx * -Math.sin(walk.yaw) + dz * -Math.cos(walk.yaw));   // 撲的方向（身體座標）：決定往前魚躍還是側倒
  // 魚躍只用在球在正前方（40 度內）、或球在 3 m 外而且不在身後（轉身撲過去）；球在左右兩側、或在身後 → 側倒滾翻（往球那一側）
  // 12-29 使用者「我常常要往前撲 結果方向加撲救變成往側滾」：手機新視角的身體會自己轉去看球，照身體算就常常變成側倒 → 往前、斜前推（畫面上 65 度內）一定是魚躍，身體轉向撲的方向；真的往左右、往後推才照舊
  //   側倒時身體在 0.15 秒內轉到「撲的方向剛好在正側面」（by；以前身體斜斜地往旁邊滑）
  { const r = walk.diveDir, ad = Math.abs(r), front = !!pu && pu[2] > 0.42 && (dx * pu[0] + dz * pu[1]) / d > 0.35; walk.diveFish = front || ad <= 0.7 || (tx != null && d >= 3 && ad <= 2.1);
    if (walk.diveFish) { const h = walk.yaw + Math.sign(r) * Math.max(0, ad - 0.7); walk.dive.ax = [-Math.sin(h), -Math.cos(h)]; } else { walk.diveDir = (Math.sin(r) < 0 ? -1 : 1) * Math.PI / 2; walk.dive.by = walk.yaw + r - walk.diveDir; } }
  if (was) { walk.bodyYaw = head - (walk.diveFish ? walk.diveDir : 0); if (walk.diveFish) walk.dive.by = walk.yaw; return true; }   // 途中換方向：身體從現在的樣子轉過去（05-walk.js 照 by 轉），不會一格跳過去
  // ax＝碰球的手往哪伸（vbRecvZone）：40 度內跟以前一模一樣，再斜的才跟著轉過去（模擬 9600 球：沒有一個方向變難接）
  walk.recv = { t0: performance.now(), prev: null, dive: true }; pose = 'bump'; hands.visible = true;
  tutEv('dive', {});
  return true;
}
// 12-10 使用者「接球要確實打在前臂平台上」「移動輔助把人拉到用胸口接的位置」：以前碰球點在身體前方 0.42 m、0.8 m 高（真人模型的手肘附近）→
//   移到真人模型手伸直、往下斜 45 度時，球放在前臂上面（球面貼前臂）的位置：量過兩肩在身體前方 26～30 cm、站 1.29 m／蹲 0.88 m 高，
//   手臂長約 54 cm → 球心＝兩肩往前 43 cm、往下 21 cm＝身體前方約 0.7 m、站著約 1.05 m、蹲著約 0.66 m 高。
//   接得到的範圍大小、球路、品質都不變，只是人要站的地方離球遠一點；移動輔助、碰球後球出發的位置一起改
const RECV_PLAT = { fwd: 0.80, hyStand: 1.08, hyCrouch: 0.70 };
function vbRecvHy() { return (!!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui')) ? RECV_PLAT.hyCrouch : RECV_PLAT.hyStand; }
// 接球碰得到的範圍（vbRecvStep 判定用；12-17 第一人稱看自己的身體時，手臂平台先擺到之後會碰到球的那一點：11-z-fp-body.js）
function vbRecvZone(r) {
  const dv = walk.dive, [fx0, fz0] = (r.dive && dv && dv.ax) || vbFwd() /* 魚躍：手往撲的方向伸，不是身體本來朝的方向（12-29） */, fwd = r.dive ? 0.55 : RECV_PLAT.fwd;   // 12-23 起手不左右伸：碰球點固定在身體正前方
  const ex = r.dive && dv && dv.ex ? dv.ex : [0, 0];   // 12-09 魚躍後段減速變少、位置多跑一點：碰球的手照以前的位置算（接得到的範圍不變）
  const cx = walk.x - ex[0] + fx0 * fwd, cz = walk.z - ex[1] + fz0 * fwd;
  const R = r.dive ? 0.6 : 0.5 * (VB.assist ? 1.2 : 1), top = r.dive ? 1.0 : 1.45 + (walk.air ? walk.air.y : 0), low = r.dive ? 0.06 : 0.2, hy = r.dive ? 0.35 : vbRecvHy();
  return { cx, cz, R, top, low, hy };
}
function vbRecvStep() {
  const r = walk.recv; if (!r) return;
  if (!r.hold && performance.now() - r.t0 > 700) { tutEv('recvMiss', {}); walk.recv = null; if (!walk.hold && !(walk.flash > 0)) { hands.visible = false; pose = 'hold'; } return; }
  // 撲救：手伸出去的位置（身體前方 0.55 m）0.85 m 內、撲出去 0.12 秒後（身體已經伸直）才碰得到
  // 按住 V：碰球的地方是手臂平台（身體正前方），範圍很小——球在兩側要移動過去
  const dv = walk.dive, { cx, cz, R, top, low, hy } = vbRecvZone(r); let best = null;
  if (r.dive && (!dv || dv.t < 0.12)) { if (!dv) { tutEv('recvMiss', {}); globalThis.vbKeyStat?.(walk.diveFish ? 'w_f' : 'w_s'); walk.recv = null; if (!walk.hold && !(walk.flash > 0)) { hands.visible = false; pose = 'hold'; } } return; }   // 12-07：撲完沒碰到球也要把手收回（以前一直擺著）
  const costOf = (q) => { const dh = Math.hypot(q.x - cx, q.z - cz); return dh > R || q.y < low || q.y > top ? null : dh + Math.abs(q.y - hy) * 0.6; };
  for (const b of balls) {
    if (b.rest > 0.3 || (b.mine && performance.now() - b.mineT < 400) || (VM.on && (b.floorHit || (b.wireDown && vmWireNow() - b.wireDown > 5) || !vbOwnSide(b)))) continue;   // 比賽中落地過的球（1/1 裁判的落地消息還沒到、自己畫面上已經落地也算）、還在對面的球都碰不到
    const p = b.m.position, cost = costOf(p); if (cost == null) continue;
    if (!best || cost < best.cost) { const cn = costOf(vbNext(b)); best = { b, dx: p.x - walk.x, dz: p.z - walk.z, pcx: cx, pcz: cz, cost, cn }; }
  }
  if (!best) { r.prev = null; return; }
  if ((r.prev != null && best.cost > r.prev + 1e-3) || best.cn == null || best.cn >= best.cost - 1e-4 || best.b.m.position.y < (r.dive ? 0.12 : 0.3)) {
    const armDeg = r.dive ? null : (typeof okRecvArm === 'function' ? okRecvArm() : null) ?? vbRecvArmDeg(r);   // 碰球那一刻手臂的角度（決定球路）
    walk.recv = r.hold ? { t0: performance.now(), up: r.up, prev: null, hold: true } : null;   // 按住 V：接完手還擺著（手臂停在原本抬到的地方，想再接要重按 V）
    if (r.dive) globalThis.vbKeyStat?.(walk.diveFish ? 'v_f' : 'v_s', true); vbDoReceive(best, r.dive, armDeg);
  }
  else r.prev = best.cost;
}
// ---- 接重扣：站在球路上（球在身體正前方）才接得好；來球越重，容許的偏差越小
//   就算站到位，重球也有機率「被推走」——方向不是亂飄：衝（往網子飛、甚至直接回對面）、側（順著來球的斜線往邊線噴）、高（往上彈又高又後面）
//   站穩卸力（擊球那一刻腳沒在跑、球在正前方）被推走的機率低一些；skill＝AI 程度（越小越會卸力）
//   回傳球場座標的修正：dx（＋＝離網更遠、−＝往網子）、dz（左右）、dy（目標高度）、dT（飛行時間）
// 蹲下接重扣（按住 C）：力道卸掉，噴掉的機率低、不會直接墊回對面；站著接重扣比較容易接噴（使用者 2026-11-04 要求，數值集中在這裡調手感）
// 手機沒有蹲下鍵（2026-12-02 使用者：手機版沒有蹲下、固定蹲）：手機接球一律算蹲低接（各處用 walk.crouch || touch-ui）
const RECV_CROUCH = { stand: 1.45, crouch: 0.3, crouchMag: 0.5, crouchDy: -0.5, crouchDT: 0.15 };
function vbHardDefl(vin, q, absorb, vzIn, skill = 1, crouch = null) {
  const ex = clamp((vin - 13) / 14, 0, 1), cm = crouch === true ? RECV_CROUCH.crouch : crouch === false ? RECV_CROUCH.stand : 1;
  if (!ex || gameRandom() > ex * (0.35 + 0.65 * (1 - q)) * (absorb ? 0.65 : 1) * skill * cm) return null;
  const m = (0.6 + 1.4 * ex) * (0.6 + gameRandom() * 0.8) * (crouch === true ? RECV_CROUCH.crouchMag : 1), r = gameRandom();
  if (crouch === true) return r < 0.6 ? { kind: 'side', dx: rkGauss() * 0.3, dz: (Math.sign(vzIn) || (gameRandom() < 0.5 ? -1 : 1)) * m, dy: 0, dT: 0 } : { kind: 'high', dx: m * 0.5, dz: rkGauss() * 0.4, dy: 0.6, dT: 0.2 };   // 蹲著接：偏一點也留在自己場上
  if (r < 0.5) return { kind: 'long', dx: -m * 1.1, dz: rkGauss() * 0.5, dy: -0.3, dT: -0.15 };
  if (r < 0.8) return { kind: 'side', dx: rkGauss() * 0.5, dz: (Math.sign(vzIn) || (gameRandom() < 0.5 ? -1 : 1)) * m * 1.3, dy: 0, dT: 0 };
  return { kind: 'high', dx: m * 0.7, dz: rkGauss() * 0.6, dy: 1.2 + gameRandom() * 0.8, dT: 0.35 };
}
// 第二下碰球有多準（0～1）：撲救看球打在手中間多準、有沒有撲太晚；站著接看按 V 的時機（手臂角度離 20 度多遠）
const SECOND_TOP = 3.5;   // 往後追的第二下最高飛幾 m（使用者 12-23「不是那種超用力超高的喔」「大概3.5就好」）
const SECOND_PULL = 0.3;   // 打得最準時往自己場中間拉幾成（跟撲救 DIVE_PULL 一樣，「一點點」）
function vbSecondAcc(dive, late, aim, armDeg) {
  if (dive) return aim * (1 - clamp((late - 0.12) / 0.4, 0, 1));
  if (armDeg == null) return 0;
  const k = Math.abs(clamp((armDeg - RECV_ARM.best) / (RECV_ARM.from - RECV_ARM.best), -1, 1));
  return clamp(1 - (k - 0.08) / 0.6, 0, 1);
}
// 12-29 使用者「他接球也接超高是怎樣」：第一下最高點超過 base 的部分慢慢壓，再怎麼疊（抬平＋站著＋重球）也不超過 base＋room；落點、扣品質、評分照舊
//   ty＝飛 T 秒時的高度；回傳新的 ty、T，far＝目標要跟著縮放幾倍（掉到地上的位置不變），raw＝壓之前的最高點（評分還是看這個）
const RECV_TOP = { base: 3.5, room: 0.8, ohBase: 4, ohRoom: 0.3 };
function vbRecvTop(y0, ty, T, base, room) {
  const raw = y0 + Math.max(0, (ty - y0) / T + 4.9 * T) ** 2 / 19.6; if (raw <= base) return { T, ty, raw, far: 1 };
  const top = base + room * (1 - Math.exp((base - raw) / room)), y = Math.min(ty, top - 0.05), T2 = Math.sqrt((top - y0) / 4.9) + Math.sqrt((top - y) / 4.9), fall = (h) => Math.sqrt((h - y0) / 4.9) + Math.sqrt((h - BALL_R) / 4.9);
  return { T: T2, ty: y, raw, far: fall(raw) / T * T2 / fall(top) };
}
// 12-23 使用者「要改手感」：下手接快球看自己做得對不對，不擲骰子（以前 vbHardDefl 照機率被推走、慢球也有 1.5% 自己撞網；電腦球員照舊用 vbHardDefl）
//   來球 43 km/h（12 m/s）以下不變，越快越嚴，90 km/h（25 m/s）最嚴。四件事各扣一點、加起來＝m：
//     沒蹲低 stand、腳還在跑 run、球沒對正身體 lat、按 V 的時機 time（剛好 ±0.12 秒內不扣，手機 ±0.16 秒）
//   都做到＝m 是 0，球一定到位；差一點＝球高高地偏 m×dist 公尺，隊友還救得到；m 到 shank ＝噴掉
const RECV_OFF = { v0: 12, v1: 25, stand: 0.6, run: 0.6, lat: 0.3, time: 0.85, timeOk: 0.37, timeOkPhone: 0.5, dist: 8, shank: 0.95 };
function vbRecvOff(vin, { crouch, run, over, armDeg, phone }) {
  const R = RECV_OFF, h = clamp((vin - R.v0) / (R.v1 - R.v0), 0, 1); if (!h) return null;
  const k = armDeg == null ? 0 : Math.abs(clamp((armDeg - RECV_ARM.best) / (RECV_ARM.from - RECV_ARM.best), -1, 1));
  const s = crouch ? 0 : R.stand, r = R.run * clamp((run - 1) / 2.5, 0, 1), l = clamp(over / R.lat, 0, 1), t = R.time * clamp((k - (phone ? R.timeOkPhone : R.timeOk)) / 0.5, 0, 1), m = h * (s + r + l + t);
  return m > 0.02 ? { m, s, r, l, t } : null;
}
function vbReceiveTarget({b, p, fx, fz, q, note, dive = false, vin, onLine, run, overhead = false, overheadResult = null, armDeg = null, late = 0, aim = 0, latS = 0, over = 0}) {
  // 目標：自己這邊網前 1.1 m、偏右 1.2 m 的舉球區。要面向舉球區接：手臂平台斜一點（30 度內）沒關係，越斜越差（見下面）
  let ct = vbCourt(); if (ct && VM.ext && vbExtMine()) ct = { ...ct, lx: vmSide(VM.ext.team) };   // 救球時人站在對面：自己的半場還是原來那邊（方向照面向，要自己對準標誌桿外側）
  const pep = vbPep(), second = !pep && vmSecond(); let tx, tz, ty = 2.4, T = 1.25, tilt = 0, secK = 0;   // second＝隊上第二球：下手舉高球（修正球）到 4 號位
  if (pep) { tx = pep.x; tz = pep.z; ty = 2.5; T = clamp(0.8 + Math.hypot(tx - walk.x, tz - walk.z) * 0.1, 1.1, 1.7); }   // 對碰：墊回給陪練（他會舉給你）
  if (pep || ct) {
    if (second) { const [lx, lz] = toLocalOf(ct.c, walk.x, walk.z), sp = vbSpot(ct, 1, lx, lz); [tx, tz] = toWorldOf(ct.c, sp.lx, sp.lz); ty = sp.y; T = clamp(1.2 + Math.hypot(sp.lx - lx, sp.lz - lz) * 0.06, 1.35, 1.8); }
    else if (!pep) { const sg = Math.sign(ct.lx) || 1; [tx, tz] = toWorldOf(ct.c, sg * 1.8, -sg * 1.2); ty = 2.3; }   // 傳到網前 1.8 m、2.3 m 高（舉球員在那裡等），球再往前一點就落地，不會飄到網下
    const ddx = tx - walk.x, ddz = tz - walk.z, dd = Math.hypot(ddx, ddz) || 1, cos = (ddx * fx + ddz * fz) / dd;
    // 面向和舉球區差幾度：30 度內最準；30～90 度越斜越差、球也順著你面向的方向偏出去（不會剛好到舉球區）；超過 90 度（背對）扣更多、偏更多
    const ang = Math.acos(clamp(cos, -1, 1)), k1 = clamp((ang - 0.52) / 1.05, 0, 1), k2 = clamp((ang - 1.57) / 1.05, 0, 1);
    if (pep) {   // 對碰陪練：照舊，偏一點會被帶回陪練那邊
      tilt = k1;
      if (k1 > 0) {
        q *= (1 - 0.35 * k1) * (1 - 0.45 * k2);
        if (k1 > 0.3) note = note || (k2 > 0 ? '背對陪練' : '沒有面向陪練');
        const mix = 0.35 * k1 + 0.35 * k2; tx = tx * (1 - mix) + (walk.x + fx * dd) * mix; tz = tz * (1 - mix) + (walk.z + fz * dd) * mix;
      }
    } else {
      if (overhead) q *= (1 - 0.35 * k1) * (1 - 0.45 * k2);
      /* 球一律依面向傳出；上手品質依面向舉球區的角度扣分。 */
      tx = walk.x + fx * dd; tz = walk.z + fz * dd;
      if (k1 > 0.3) note = note || (k2 > 0 ? (second ? '背對 4 號位' : '背對舉球區') : second ? '沒有面向 4 號位' : '沒有面向舉球區');
      // 12-23 使用者「不準的話一樣會往面向方向飛然後打高，打得很準就會稍微往場中回一點點然後打高」：
      //   第二下沒面向 4 號位（轉身往後追）：照舊照臉的方向送，一律打到 3.5 m 高（撲救、手臂太斜太平也是）；越準越往自己場中間拉，最多 3 成。面向 4 號位、噴掉（q＜0.32）照舊
      if (second && k1 > 0 && !overhead && q >= 0.32) {
        secK = clamp(k1 / 0.6, 0, 1); const w = SECOND_PULL * vbSecondAcc(dive, late, aim, armDeg) * secK, [mx, mz] = toWorldOf(ct.c, (Math.sign(ct.lx) || 1) * 4.5, 0);
        tx = tx * (1 - w) + mx * w; tz = tz * (1 - w) + mz * w;
      }
    }
  } else { tx = walk.x + fx * 6; tz = walk.z + fz * 6; ty = 1.4; }
  // 撲救：球撈得高高的、落在撲的人附近（往場中間一點），不會剛好到舉球區——讓隊友來修正；站著接的重球可能被推走（有方向）
  let defl = null, back = false, lateK = 0;
  if (ct && !pep && !second && (q >= 0.32 || (!dive && !overhead))) {   /* 偏很多的快球也走 vbRecvOff，噴的方向不亂猜 */
    const sg = Math.sign(ct.lx) || 1;
    if (dive) {   // 12-09 撲救：還是撈起來（12-09 晚調矮一點），落點往撲出去的方向偏 2.6～3.6 m（往左撲就略往左），不再只在原地直直往上
      const dv = walk.dive, dl = dv ? Math.hypot(dv.vx, dv.vz) : 0, mx = dl > 0.5 ? dv.vx / dl : fx, mz = dl > 0.5 ? dv.vz / dl : fz;
      let ux = fx * 0.1 + mx * 0.9, uz = fz * 0.1 + mz * 0.9; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      const L = 2.6 + Math.random(); tx = walk.x + ux * L; tz = walk.z + uz * L; ty = 1.4; T = 1.65 + Math.random() * 0.2; note = '撲救';
      // 12-10 使用者「撲的時機不對（球已經過頭了才撲到）應該往後接噴」：球在手後面越多（late，m）就越往「撲的方向＋後面」噴、又低又遠；差一點點（12 cm 內）不算，不會太嚴格
      lateK = clamp((late - 0.12) / 0.4, 0, 1) * (0.7 + Math.random() * 0.3);
      if (lateK > 0.05) { let bx = mx - fx * (0.6 + 1.2 * lateK), bz = mz - fz * (0.6 + 1.2 * lateK); const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
        const w = Math.min(1, lateK * 1.6), L2 = 2.6 + Math.random() + 3 * lateK; tx = walk.x + (ux * (1 - w) + bx * w) * L2; tz = walk.z + (uz * (1 - w) + bz * w) * L2; ty = 1.4 - 0.5 * lateK; T = 1.65 - 0.45 * lateK; q *= 1 - 0.4 * lateK; if (lateK > 0.3) note = '撲得太晚，球往後噴'; }
      // 12-10 使用者「時機很準的撲救也要能往前送到『接近』舉球區，但要真的很準」：球打在手的正中間（aim：離手 10 cm 內＝1、25 cm 外＝0）才往舉球區送，落在舉球區旁邊 0.8～1.6 m、比較高
      //   12-11 使用者「時機對怎麼樣都會往舉球區去，應該魚躍方向優先，時機很好只往回補一點點」→ 最多只往舉球區拉 30%（以前拉滿）
      else if (aim > 0) { const [sx, sz] = toWorldOf(ct.c, sg * 1.8, -sg * 1.2), w = aim * DIVE_PULL;
        tx = tx * (1 - w) + sx * w; tz = tz * (1 - w) + sz * w; ty = 1.4 + 0.8 * aim; if (aim > 0.5) note = '撲得很準，往回補了一點'; } }
    else if (!overhead) {
      if (typeof vbRecvOff === 'function' && b.tutorialHeavy == null && !vmThird()) defl = vbRecvOff(vin, { crouch: !!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui'), run, over, armDeg, phone: !!globalThis.document?.body?.classList.contains('touch-ui') });   /* 新手教學的球照舊（只看有沒有蹲） */
      if ((!!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui')) && vin > 13) { ty += RECV_CROUCH.crouchDy; T += RECV_CROUCH.crouchDT; note = note || '蹲低卸力，接得很穩'; }
    }
  }
  // 手臂角度（按 V 的時機）：k＝+1 剛按就碰到（手臂很斜）、0 剛好 20 度、−0.87 已經抬平。斜＝落點往前推最多 3 m、又低又快；平＝拉回自己身邊、又高又慢
  if (armDeg != null && !dive && !overhead && !back) {
    const k = clamp((armDeg - RECV_ARM.best) / (RECV_ARM.from - RECV_ARM.best), -1, 1);
    if (Math.abs(k) > 0.08) {
      const ddx = tx - walk.x, ddz = tz - walk.z, dd = Math.hypot(ddx, ddz) || 1, ux = ddx / dd, uz = ddz / dd;
      if (k > 0) { tx += ux * 3 * k; tz += uz * 3 * k; ty = Math.max(1.2, ty - 0.9 * k); T = Math.max(0.75, T - 0.4 * k); }
      else { const m = -k, nd = Math.max(0.4, dd * (1 - 0.85 * m)); tx = walk.x + ux * nd; tz = walk.z + uz * nd; ty += 1.6 * m; T += 0.45 * m; }
      q *= 1 - 0.2 * Math.abs(k);
      if (Math.abs(k) > 0.4) note = note || (k > 0 ? '手臂還很斜就碰到：球太衝' : '手抬太平了：球直直往上');
    }
  }
  if (!overhead && window.__gym) window.__gym.lastRecv = { q: +q.toFixed(2), note, tilt: +tilt.toFixed(2), onLine, defl: defl && +defl.m.toFixed(2), back, second };
  if (q < 0.32) { const a = walk.yaw + (Math.random() - 0.5) * 2.2, L = 3 + Math.random() * 5; tx = walk.x - Math.sin(a) * L; tz = walk.z - Math.cos(a) * L; ty = 0.3; T = 0.9; }
  else { const e = (1 - q) * 2.4 + 0.6 * tilt; tx += rkGauss() * e; tz += rkGauss() * e; T = 1.25 + (1 - q) * 0.35 * (Math.random() - 0.3); }
  if (overheadResult && overheadResult.kind !== 'perfect') {
    const r = overheadResult;
    tx = walk.x - fx*r.back; tz = walk.z - fz*r.back;
    ty = r.kind === 'spray' ? BALL_R : Math.max(ty, p.y) + r.rise;
    T = r.kind === 'spray' ? 1.1 : 1.25;
  }
  // 接快球沒做好（vbRecvOff）：往碰到球的那一邊、離網遠一點偏出去；腳在跑就帶著跑的方向。差很多＝又低又快地噴走
  if (defl) {
    const sg = Math.sign(ct.lx) || 1, side = Math.sign(latS) || 1, wv = walk.vel || [0, 0], rn = Math.hypot(wv[0], wv[1]) || 1, w = defl.l + 0.6 * defl.s + 0.8 * defl.t;
    const [ox, oz] = toLocalOf(ct.c, walk.x, walk.z), [ax, az] = toLocalOf(ct.c, walk.x - fz * side * w + (wv[0] / rn) * defl.r, walk.z + fx * side * w + (wv[1] / rn) * defl.r);
    let dx = Math.max(0, (ax - ox) * sg) + 0.8 * defl.s + 0.4 * defl.t, dz = az - oz; if (Math.hypot(dx, dz) < 0.05) dz = 0.05 * side;
    const n = Math.hypot(dx, dz); dx /= n; dz /= n;
    if (defl.m >= RECV_OFF.shank || q < 0.32) { const L = 5 + 3 * gameRandom(); [tx, tz] = toWorldOf(ct.c, sg * (ox * sg + dx * L), oz + dz * L); ty = 0.3; T = 0.9; note = '沒接好，噴掉了'; }
    else { const D = defl.m * RECV_OFF.dist, [lx, lz] = toLocalOf(ct.c, tx, tz), nz = clamp(lz + dz * D, -4.1, 4.1); [tx, tz] = toWorldOf(ct.c, sg * clamp(lx * sg + Math.max(dx * D, Math.sqrt(Math.max(0, D * D - (nz - lz) ** 2))), 0.9, 8.2), nz); T += 0.35 * defl.m; const c = Math.max(defl.s, defl.r, defl.l, defl.t); note = c === defl.s ? '沒蹲低' : c === defl.r ? '腳還在跑，沒站穩' : c === defl.l ? '沒站在球路上' : '按的時機不準'; }   // 留在自己場內：隊友還救得到；旁邊不夠偏的就往後偏，偏的距離不打折
  }
  // 接球的落點留在自己這邊（離網至少 0.9 m）：偏掉也是偏在自己場上，不會平平的從網子下面飄過去
  if (ct && !pep && !back) { const sg = Math.sign(ct.lx) || 1, [lx, lz] = toLocalOf(ct.c, tx, tz); if (lx * sg < 0.9 && lx * sg > 0) {   /* 落點太靠網才往後推；面向對面接過網的就讓它過去 */ [tx, tz] = toWorldOf(ct.c, sg * (0.9 + Math.random() * 0.8), lz); if (ty < 1.5) { ty = 1.8; T = 1.1; } } }
  // Keep the rescue arc after quality/noise adjustments.
  if(dive){T=Math.max(T,1.65-0.45*lateK);ty=Math.max(ty,1.4-0.5*lateK);}   /* 撲救一樣撈起來（至少 1.65 秒）；撲太晚往後噴的比較低 */
  if (secK) { const y = Math.min(ty, 2.4), t = Math.sqrt(Math.max(0, SECOND_TOP - p.y) / 4.9) + Math.sqrt((SECOND_TOP - y) / 4.9); ty += (y - ty) * secK; T += (t - T) * secK; }   /* 第二下往後追：最高點固定 3.5 m；上面的亂數、手臂角度、撲救會改 ty、T，所以放最後 */
  let raw = 0; if (ct && !pep && !second && !dive && !back && q >= 0.32) { const o = overhead ? overheadResult && overheadResult.kind !== 'perfect' : 1; if (o) { let far; ({ T, ty, raw, far } = vbRecvTop(p.y, ty, T, overhead ? RECV_TOP.ohBase : RECV_TOP.base, overhead ? RECV_TOP.ohRoom : RECV_TOP.room)); tx = p.x + (tx - p.x) * far; tz = p.z + (tz - p.z) * far; } }
  if(b.tutorialHeavy && !overhead && !dive && !(!!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui'))){tx=walk.x+fx*10;tz=walk.z+fz*10;ty=.4;T=.8;note='重扣需要蹲低卸力';}
  return {q, note, ct, second, tx, tz, ty, T, back, defl, raw};
}
// 接球的評分（跳字、光帶、音效）：跟控制球路的品質 q 分開，只看打出去的球（12-23 使用者「有沒有接到位跟球過去到舉球員手上的弧度應該才是主要標準，接下對方強扣之類的才是第二判斷」）
//   主要：球掉到舉球高度 2.3 m 時離舉球區（網前 1.8 m、偏右 1.2 m）near 公尺內＝到位；最高點 low～high 公尺＝弧度好舉。兩個都有＝嗆司球
//   還在自己場內、或隊友追得到（1.5 m＋每秒 4.5 m），最高點 1.9 m 以上＝普通；過網、撞網（bad）、太低、追不到＝接噴
//   第二：來球 54 km/h（15 m/s）以上開始放寬，90 km/h（25 m/s）放到底（near ＋1 m、low −0.2 m）
//   cap：手機遊戲幫忙跑位的上限（最多普通）
const RECV_GR = { near: 2, nearHard: 1, low: 2.6, lowHard: 0.2, high: 5, min: 1.9 };
function vbRecvGrade(ct, p, v, vin, { cap = 1, bad = false, raw = 0 } = {}) {
  const sg = Math.sign(ct.lx) || 1, R = RECV_GR, hard = Math.max(0, Math.min(1, (vin - 15) / 10)), top = Math.max(raw, p.y + Math.max(0, v.y) ** 2 / 19.6);   // raw：接太高的球畫面上壓低了，評分照沒壓的算
  const L = vbPredict(p, v, 2.3) || vbPredict(p, v, 1), F = vbPredict(p, v, BALL_R); if (bad || !L || !F || top < R.min) return 0.3;
  const [lx, lz] = toLocalOf(ct.c, L.x, L.z), [fx, fz] = toLocalOf(ct.c, F.x, F.z), d = Math.hypot(lx * sg - 1.8, lz * sg + 1.2), near = R.near + R.nearHard * hard;
  if (lx * sg < 0.1) return 0.3;
  if (d <= near && top >= R.low - R.lowHard * hard && top <= R.high) return Math.min(cap, 1 - 0.1 * (d / near));
  return (fx * sg <= 9.1 && Math.abs(fz) <= 4.6) || d <= 1.5 + 4.5 * L.t * VB.ts ? 0.75 : 0.3;
}
// 接好快球：球越快，金光越多、聲音越厚（12-23「接起來是我厲害」）
function vbRecvPraise(p, k) {
  vbBurst(p, '#FFCF33', Math.round(8 + 22 * k), 2.2 + 2 * k); vbShake(0.12, 0.03 * k);
  try { if (SFX.on && SFX.ctx) sfxPlay(SFX.ctx, 'bump', 1, 0.7 * k, 0); } catch (e) { /* 不支援就安靜 */ }
}
function vbDoReceive(o, dive, armDeg = null) {
  const b = o.b, p = b.m.position.clone(), [fx, fz] = (dive && walk.dive && walk.dive.ax) || vbFwd(), front = o.dx * fx + o.dz * fz, vin = b.v.length();
  const lat = o.pcx != null ? Math.abs((p.x - o.pcx) * -fz + (p.z - o.pcz) * fx) : Math.abs(o.dx * -fz + o.dz * fx);   // 按住 V：球離手臂平台中心左右差多少
  // 球路：慢球偏 30 cm 內都算正對，25 m/s 的重扣只剩 15 cm；擊球那一刻腳還在跑＝沒站穩、卸不了力
  const tol = 0.3 - 0.15 * clamp((vin - 10) / 15, 0, 1), onLine = lat <= tol && front >= 0, run = Math.hypot(...(walk.vel || [0, 0]));
  let q = 1, note = '', chestSpray = false, cap = 1;   // cap：手機幫忙跑位的上限（vbRecvGrade 用）
  if (lat > tol) { q *= 1 - Math.min(0.55, (lat - tol) * (0.8 + 0.06 * Math.max(0, vin - 12))); note = vin > 15 ? '沒站在球路上' : '球在身體側邊'; }
  if (front < 0) { q *= 0.6; note = '球跑到身後了'; }
  if (dive) { q *= 0.8; note = note || '撲救'; }
  else if (p.y < 0.4) { q *= 0.75; note = note || '太低了'; } else if (p.y > 1.45) { if (gameRandom() < 0.5) { chestSpray = true; q = 0.2; note = '太高了，打到胸口噴掉（高球用 E 上手）'; } else { q *= 0.55; note = note || '太高了，高球用 E 上手'; } } else if (p.y > 1.25) { q *= 0.75; note = note || '太高了，高球用 E 上手'; }
  if (vin > 12) { q *= Math.max(onLine ? 0.75 : 0.45, 1 - (vin - 12) / (onLine ? 55 : 30)); if (vin > 18) note = note || '球太重'; }
  if (!dive && vin > 10 && run > 1.5) { q *= 1 - Math.min(0.3, (run - 1.5) * 0.12); note = note || '腳還在跑，沒站穩'; }
  if (chestSpray) q = .2;
  const tilt = dive ? 0 : walk.recvTilt || 0;
  if (Math.abs(tilt) > 0.15) { q *= 1 - 0.15 * Math.abs(tilt) / 0.8; }   // 斜著接：比正面接難控制一點
  // 球彈出去的方向：右手高、左手低 → 平台斜向左，球往左飛，反之亦然
  let ay = walk.yaw + tilt * 0.87; { const o = typeof okRecvFix === 'function' ? okRecvFix(q, ay, dive, b) : null; if (o) { q = o.q; ay = o.ay; cap = o.cap ?? 1; } }   /* 手機簡單操作：滑動方向、按的時機、自動跑位的品質上限 */
  const afx = -Math.sin(ay), afz = -Math.cos(ay);   /* 12-10 使用者「擺平台方向沒有很影響接出去的方向」「53 度太多，大概 40」：以前 0.55 倍（轉到底球只偏 25 度）→ 0.87 倍，轉到底約 40 度 */
  const late = dive && o.pcx != null ? -((p.x - o.pcx) * fx + (p.z - o.pcz) * fz) : 0;   /* 撲救：球在手（身體前方）後面多少 m＝撲太晚 */
  const aim = dive && o.pcx != null ? clamp(1 - (Math.hypot(p.x - o.pcx, p.z - o.pcz) - 0.1) / 0.15, 0, 1) : 0;   /* 撲救：球打在手正中間多準 */
  const latS = o.pcx != null ? (p.x - o.pcx) * -fz + (p.z - o.pcz) * fx : -o.dx * fz + o.dz * fx;   // 球在手的哪一邊（右＝正）
  const target = vbReceiveTarget({b, p, fx: afx, fz: afz, q, note, dive, vin, onLine, run, armDeg, late, aim, latS, over: Math.max(0, lat - tol)});
  ({q, note} = target);
  const {ct, second, tx, tz, ty, T, back} = target;
  const pf = dive ? 0.95 : RECV_PLAT.fwd;   // 球貼到手臂平台實際的位置（身體正前方）
  const plat = new THREE.Vector3(walk.x + fx * pf, dive ? Math.max(0.15, p.y) : vbRecvHy() - 0.12 + (walk.air ? walk.air.y : 0), walk.z + fz * pf), cp = p.clone().lerp(plat, 0.6);   // 前臂平台
  b.spike = null; vbMine(b);
  pose = 'bumpHit'; hands.visible = true; walk.flash = 0.45; skill.dip = 0.05; staPay('bump');
  const over = ct && ((vmThird() && q >= 0.32) || back);   // 第三球：下手把球送高高的過網（落在對面深處）；太衝＝平平的直接回對面
  const vel = over ? (back ? vbOverVel(cp, ct, false, 0.6) : vbFacingOverVel(cp, ct, true, 1 - q)) : new THREE.Vector3((tx - cp.x) / T, (ty - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
  const first = ct && !vbPep() && !second && !vmThird(), g = first && typeof vbRecvGrade === 'function' ? vbRecvGrade(ct, p, vel, vin, { cap, bad: back, raw: target.raw }) : q;   /* 第二下、第三下、跟陪練對碰照舊 */
  if (window.__gym && window.__gym.lastRecv) window.__gym.lastRecv.g = +g.toFixed(2);
  b.thirdOver = !dive; vbLaunch(b, cp, vel, 'bump', g, true);
  if (first && g >= 0.88 && vin > 15 && typeof vbRecvPraise === 'function') vbRecvPraise(p, clamp((vin - 15) / 10, 0, 1));
  tutEv('recv', { q, dive: !!dive, crouch: (!!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui')) }, b);
  if (over && !back) note = '第三球：下手送過網';
  vmOnTouch(b, vmMe(), 'bump'); if ((!over || (back && first)) && typeof vbRecvPop === 'function') vbRecvPop(b, vin); else vbFx(b, q);   /* 測試只抽出這個函式時沒有跳字 */
  if (second && q >= 0.32 && !over) { vbMarkSet(b); const P2 = VM.host ? VM.poss[vmTeamOf(vmMe())] : null; if (P2) P2.fix = true; note = '下手舉高球（修正）'; }
  recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'bump' });
  if (VM.on && first && g >= 0.88 && !dive) MREC.local.p++;   // WEB-010 戰績：完美接球（跟跳字「嗆司球」同一個評分；撲救不算）
  toast(chestSpray ? '太高了，打到胸口噴掉（高球用 E 上手）' : b.thirdReturn ? '第三下：自動送回對面' : first && g >= 0.88 && !dive ? '到位！完美接球' : q < 0.32 ? `接噴了（${note || '沒接正'}）` : note ? `接起來了（${note}）` : '接起來了', 1300);
}
// ---- 舉球（1／2／3）：提早按，球掉到額頭前上方時自動舉；舉出去一定會經過那個攻擊點
// 這一下是不是我們隊的第三次觸球（只能送過網了）
function vmSecond() { if (!VM.on || VM.phase !== 'rally') return false; const tc = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc; return !!tc && tc[0] === vmTeamOf(vmMe()) && tc[1] === 1; }
function vmThird() { if (!VM.on || VM.phase !== 'rally') return false; const tc = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc; return !!tc && tc[0] === vmTeamOf(vmMe()) && tc[1] >= 2; }
// 送過網要飛多久、落在對面多深（玩家第三下、推過網、電腦第三下共用）。12-29 使用者「為什麼他接球都飛超級高」：
//   以前落點固定在對面 5～8 公尺，人貼著網時只能打 5～14 公尺高。現在最高點超過 OVER_TOP 就把落點拉近、過網餘裕縮小，一樣一定過網
//   lx＝離網多遠、y0＝碰球高度、dep＝想落多深、clear＝過網那一刻的球心高度、Tmin＝最少飛多久
const OVER_TOP = 4.8;
function vbNetArc(lx, y0, dep, clear, Tmin) {
  const x = Math.max(0.03, lx), low = Math.min(clear, NETS[state.net].h + BALL_R + 0.25), end = x < dep ? Math.min(dep, Math.max(0.8, x)) : Math.max(dep, Math.min(8, x)); let d, T;   // 網子兩邊差不多遠時最低：貼網往近處落，從很後面救就往深處落
  for (let k = 0; k <= 20; k++) {
    d = dep + (end - dep) * k / 20; const f = x / (x + d), y = clear + (low - clear) * k / 20;
    T = Math.max(Tmin, Math.sqrt(Math.max(0, y - y0 - (BALL_R - y0) * f) / (4.9 * f * (1 - f))));
    if (y0 + Math.max(0, (BALL_R - y0) / T + 4.9 * T) ** 2 / 19.6 <= OVER_TOP) break;
  }
  return { dep: d, T };
}
// 送過網的速度：high＝下手高弧線（過網 0.9 m 以上、落在對面 5～8 m），否則＝推平（剛好高過網 0.35 m、落在 5.5～8 m）
// 過網那一刻的高度＝起點和終點連線的高度＋4.9·T²·f(1−f)（f＝走到網子的比例），照這個反推夠高的飛行時間
function vbThirdOverVel(cp, ct, q) {
  const sg = vmSide(vmTeamOf(vmMe())), [lx] = toLocalOf(ct.c, cp.x, cp.z), poor = q < 0.32;
  const { dep, T } = vbNetArc(Math.abs(lx), cp.y, clamp(6.5 + rkGauss() * (1 - q), 4, 8.4), NETS[state.net].h + BALL_R + 0.6, 1.55);
  const z = clamp((gameRandom() - 0.5) * 5 + rkGauss() * (1 - q) * (poor ? 3 : 1), -4.1, 4.1);   /* 2026-12-17 使用者「第三顆只要有碰到一定可以撈回場上對面」：沒接好也落在對面場內（以前沒接好可能出邊線） */
  const [tx, tz] = toWorldOf(ct.c, -sg * dep, z);
  return new THREE.Vector3((tx - cp.x) / T, (BALL_R - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
}
// 這條球路過不過得去：從兩根標誌桿中間、網子上面過，落在對面場內或邊線外 2.5 m 內，中途不撞天花板。sg＝自己在網子的哪一邊
function vbThirdCross(p, v, sg) {
  const [x0, z0] = vmL(p.x, p.z), [x1, z1] = vmL(p.x + v.x, p.z + v.z), lx = x0 * sg, vx = (x1 - x0) * sg, vz = z1 - z0;
  const T = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 19.6 * (p.y - BALL_R)))) / 9.8, dep = -(lx + vx * T), z = z0 + vz * T, H = BALL_OPEN.on ? 200 : state.building.H;
  let ok = dep > 0.2 && dep <= 11.5 && Math.abs(z) <= 7 && p.y + Math.max(0, v.y) ** 2 / 19.6 < H - BALL_R;
  if (ok && lx > 0) { const t = lx / -vx; ok = p.y + v.y * t - 4.9 * t * t > NETS[state.net].h + BALL_R + 0.05 && Math.abs(z0 + vz * t) < 4.5 - BALL_R - 0.05; }
  return { ok, lx, lz: z0, vx, dep, z, H };
}
// 第三下接、舉的保證：過得去的球路原封不動；過不去的（撞網、從網下或標誌桿外過、撞天花板、往旁邊往後飛）改掉
//   照原本瞄的落點，瞄不到對面就送到對面中間，高高送過去
function vbThirdSafe(p, v) {
  if (!vmThird() || !VM.c || VM.ext) return v;
  const sg = vmSide(vmTeamOf(vmMe())), C = vbThirdCross(p, v, sg); if (C.ok) return v;
  const aimed = C.vx < -0.3 && C.dep > 0, lx = Math.max(0.03, C.lx);
  const dep = aimed ? clamp(C.dep, 4, 8.2) : 5 + gameRandom() * 3, z = aimed ? clamp(C.z, -4, 4) : (gameRandom() - 0.5) * 5;
  let best = null;
  for (const up of [0.6, 0.2]) for (const d0 of [dep, 6.5, 5, 3.5, 2.5, 1.5, 1]) {   // 離網太近、在標誌桿外側時要換近一點的落點才過得去
    const { dep: d, T } = vbNetArc(lx, p.y, d0, NETS[state.net].h + BALL_R + up, 1.55), f = lx / (lx + d), tz = clamp(C.lz + (clamp(C.lz + (z - C.lz) * f, -4.2, 4.2) - C.lz) / f, -4, 4), side = Math.abs(C.lz + (tz - C.lz) * f), [wx, wz] = vmW(-sg * d, tz);
    const vy = (BALL_R - p.y) / T + 4.9 * T;
    const bad = Math.max(0, side - 4.3) * 10 + Math.max(0, p.y + Math.max(0, vy) ** 2 / 19.6 - (C.H - BALL_R - 0.1));
    if (!best || bad < best.bad - 1e-6) best = { bad, v: new THREE.Vector3((wx - p.x) / T, vy, (wz - p.z) / T) };
    if (bad <= 0) return best.v;
  }
  return best.v;
}
function vbOverVel(cp, ct, high, err = 0) {
  const sg = Math.sign(ct.lx) || 1, [plx] = toLocalOf(ct.c, cp.x, cp.z), { dep, T } = vbNetArc(Math.abs(plx), cp.y, clamp((high ? 5 + Math.random() * 3 : 5.5 + Math.random() * 2.5) + rkGauss() * err * 2, 3, 8.6), NETS[state.net].h + (high ? 0.9 : 0.35), high ? 1.55 : 0.8);
  const [tx, tz] = toWorldOf(ct.c, -sg * dep, (Math.random() - 0.5) * 5 + rkGauss() * err * 2);
  return new THREE.Vector3((tx - cp.x) / T, (BALL_R - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
}
// 照你面向的方向送球（V 第三球下手送、E 推過網）：過網高度固定（high＝高 0.9 m、推平＝0.35 m），方向不幫你修——
//   面向對面才會過網；面向斜角就斜斜出去（可能出界）；面向旁邊、背對就送不過去
function vbFacingOverVel(cp, ct, high, err = 0) {
  const [f0x, f0z] = vbFwd(), a = rkGauss() * err * 0.2, fx = f0x * Math.cos(a) - f0z * Math.sin(a), fz = f0x * Math.sin(a) + f0z * Math.cos(a);
  const sg = Math.sign(ct.lx) || 1, [plx] = toLocalOf(ct.c, cp.x, cp.z), toward = -sg * (toLocalOf(ct.c, cp.x + fx, cp.z + fz)[0] - plx);   // 每走 1 m 往對面靠近多少
  const { dep, T } = vbNetArc(Math.abs(plx), cp.y, Math.max(1, (high ? 5 + Math.random() * 3 : 5.5 + Math.random() * 2.5) + rkGauss() * err * 2), NETS[state.net].h + (high ? 0.9 : 0.35), high ? 1.55 : 0.8);
  if (toward > 0.12) {
    const L = Math.min(16, (Math.abs(plx) + dep) / toward);
    return new THREE.Vector3((fx * L) / T, (BALL_R - cp.y) / T + 4.9 * T, (fz * L) / T);
  }
  const L = high ? 6 : 5, T0 = high ? 1.55 : 0.9;   // 沒面向對面：照面向的方向送出去（不會過網）
  return new THREE.Vector3((fx * L) / T0, (BALL_R - cp.y) / T0 + 4.9 * T0, (fz * L) / T0);
}
// 舊版推球：身邊的球用雙手推平送過網（算一次觸球）
function vmFreeBall() {
  if (walk.emote?.keyframes) return;
  if (walk.hold) { toast('拿著球：到發球區按左鍵發球', 1400); return; }
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : null, ct = vbCourt();
  if (!b || b.floorHit || !ct) { toast('球在身邊時才能把球推過網', 1400); return; }
  if (!vbOwnSide(b)) { toast('球還在對面：等它過網再碰', 1200); return; }
  const p = b.m.position, dh = Math.hypot(p.x - walk.x, p.z - walk.z);
  if (dh > 1.2 || p.y < 0.25 || p.y > camera.position.y + 1.1) { toast('球太遠了：靠近一點再按住 Q 或 E', 1200); return; }
  // 雙手在額頭前把球推平過去：剛好過網、比下手送的低又快
  const cp = p.clone().lerp(new THREE.Vector3(walk.x, Math.max(p.y, camera.position.y + 0.2), walk.z), 0.3);
  vbMine(b); b.spike = null; pose = 'setPush'; hands.visible = true; walk.flash = 0.4; staPay('set');
  vbLaunch(b, cp, vbFacingOverVel(cp, ct, false, 0.15), 'set', 0.8, true);   // 往面向的方向推
  vmOnTouch(b, vmMe(), 'set'); toast(b.thirdReturn ? '第三下：自動送回對面' : '推過網', 900);
}
// 舉球的選項：1＝平的長攻／高的長攻、2＝高的 3 號位／快攻、3＝平的背／高的背（轉盤上第一個在左邊，其他照順序平分一圈）；只按一下不拖＝最後一個（原本的舉法）
const SET_OPT = { 1: [['high', '高的長攻'], ['flat', '平的長攻']], 2: [['high3', '高的 3 號位'], ['quick', '快攻']], 3: [['high', '高的背'], ['flat', '平的背']] };   // 左＝慢（高球）、右＝快（平球、快攻）
const SET_DEF = { 1: 'high', 2: 'quick', 3: 'high' };   // 圓盤沒選就用這個（跟以前一樣）
const SETM = { m: null, page: 0, last: [0, 0] };
const SET_WHEEL = [
  [[1,'high','4 號位','高球'],[1,'flat','4 號位','快球'],[2,'wheelQuick','快攻','跟著隊友'],[3,'flat','2 號位','快球'],[3,'high','2 號位','高球'],[2,'high3','3 號位','高球']],
  [[7,'line3','後排 5 號位','三米線'],null,null,null,[5,'line3','後排 1 號位','三米線'],[4,'line3','後排 6 號位','三米線']]
];
// 12-08 使用者：輪轉模式＝當輪 3 號位的人舉球、沒有中間手，舉球選項不放快攻（按快攻改成 3 號位高球）
const vmRotSet = () => VM.on && VM.six && VM.tactics === 'rotation';
const setOpt = (n) => vmRotSet() && n === 2 ? SET_OPT[2].filter(([v]) => v !== 'quick') : SET_OPT[n];
const setWheel = (p) => vmRotSet() ? SET_WHEEL[p].map((r) => r && r[1] === 'wheelQuick' ? null : r) : SET_WHEEL[p];
const setWheelAngle = i => (120-i*60)*Math.PI/180;
function setWheelOpen(page = SETM.page) {
  if (!walk.on || walk.paused || walk.sit || (VM.on && (roomSpectator() || VM.phase !== 'rally'))) return;
  vbManualSetCancel(); clearTimeout(SETM.to); SETM.page = page;
  SETM.m = { all:true, page, n:0, dx:0, dy:0, hov:-1 };
  const el = $('set-menu'); el.classList.add('all-wheel'); el.classList.remove('two-wheel');
  el.onpointermove = e => {
    if(!SETM.m?.all || document.pointerLockElement)return;
    const rect=el.getBoundingClientRect(), m=SETM.m;
    setMenuMove(e.clientX-rect.left-rect.width/2-m.dx,e.clientY-rect.top-rect.height/2-m.dy);
  };
  for (const o of el.querySelectorAll('.sw-opt,.sw-center')) o.remove();
  setWheel(page).forEach((route,i) => {
    if (!route) return;
    const o = document.createElement('div'), a = setWheelAngle(i);
    o.className='sw-opt'; o.dataset.sv=i;
    o.innerHTML='<strong>'+route[2]+'</strong><small>'+route[3]+'</small>';
    o.style.left=(50+Math.cos(a)*34)+'%'; o.style.top=(50-Math.sin(a)*34)+'%';
    o.addEventListener('pointerenter',()=>setMenuHover(i)); el.appendChild(o);
  });
  const center=document.createElement('div'); center.className='sw-center';
  center.innerHTML='<strong>'+(page?'後排':'前排')+'</strong><small>另一指換頁<br>放開舉球</small>';
  el.appendChild(center); el.style.background=''; el.style.setProperty('--sector','linear-gradient(transparent,transparent)');
  $('set-cur').style.transform='translate(0px,0px)'; el.hidden=false;
}
function setWheelScroll(e) {
  if (!SETM.m?.all || !e.deltaY) return;
  e.preventDefault(); e.stopPropagation();
  const now=performance.now(); if(SETM.scrollAt && now-SETM.scrollAt<180)return;
  SETM.scrollAt=now; setWheelOpen(1-SETM.page);
}
addEventListener('wheel',setWheelScroll,{passive:false,capture:true});
addEventListener('blur',()=>setMenuClose(false));
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)setMenuClose(false);});
const practicePressed=new Map();
// 電腦版右下的按鍵提示（體驗賽、跟電腦打、自由練習）。27-01-02 使用者「介面乾淨不夠簡單」：以前十二格全列、四種顏色、蓋到隊友 → 只列這一刻用得到的兩三顆，球換階段就換
//   只讀比賽狀態，不改人和球。m0／m2＝滑鼠左鍵／右鍵；完整鍵位在 Esc → 設定
const KEYS_NOW={ serve:['m0發球','m2飄球'], toss:['m0發球'], air:['m0扣球','m2吊球'], recv:['v接球','sf上手接球'], net:['b攔網','v接球'], set:['sf正舉','oh背舉'], atk:[' 跳躍','m0扣球'], hold:['m0扣球','sf正舉'], free:['m0拿球','v接球'] };
function keysNow() {
  if(walk.jserve ? !walk.jserve.hit : walk.serve)return 'toss';
  if(walk.hold)return VM.on || vbAtServeLine() ? 'serve' : 'hold';
  if(walk.air)return walk.air.block ? 'net' : 'air';
  if(!VM.on){
    const d=typeof TUT_COACH!=='undefined' && TUT_COACH.drill, m=d && d.mode;
    return m ? ({ atk:'atk', set:'set', fset:'set', block:'net', serve:'free' })[m] || 'recv' : VB.target || VB.npc ? 'recv' : 'free';
  }
  if(roomSpectator() || !['serve','rally'].includes(VM.phase))return '';
  const me=vmMe(), my=vmTeamOf(me), T=VM.touch, tc=VM.phase!=='rally' ? null : VM.host ? T && !T.serve && T.team>=0 && [T.team,T.n,T.last] : VM.tc;
  if(tc && tc[0]===my && (tc[1]===1 || tc[1]===2 && tc[2]!==me))return tc[1]===1 && tc[2]!==me && vbIsSetter() ? 'set' : 'atk';   // 自己剛碰過的那一下不能再碰
  const ct=vbCourt(); return tc && ct && Math.abs(ct.lx)<1.6 ? 'net' : 'recv';   // 對方的發球不能攔
}
function practiceKeysRender() {
  const el=$('wk-keys'); if(!el)return;
  const P=VBSettings.values, on=walk.on && (TRIAL || new URLSearchParams(location.search).has('practice')) && P.keyPanel!==false, now=on ? keysNow() : '';
  el.hidden=!now; if(!now)return;
  const caps=KEYS_NOW[now].map(r=>{ const k=/^m\d|^sf|^oh|^./.exec(r)[0], a=k==='m0' && P.keys.atk ? 'atk' : k; return [a, a==='m0' ? '左鍵' : a==='m2' ? '右鍵' : VBSettings.keyName(P.keys[a]), r.slice(k.length)]; }), id=caps.join();
  if(el.dataset.k!==id){ el.dataset.k=id; el.innerHTML=caps.map(([k,n,t])=>`<span data-k="${k}"><kbd>${n}</kbd><small>${t}</small></span>`).join(''); }
  const dn=[...practicePressed.values()]; for(const c of el.children)c.classList.toggle('pressed',dn.includes(c.dataset.k) || c.dataset.k==='atk' && dn.includes('m0'));
}
addEventListener('keydown',e=>{if(!walk.on || VBSettings.isOpen || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;practicePressed.set(e.code,VBSettings.key(e));practiceKeysRender();});
addEventListener('keyup',e=>{practicePressed.delete(e.code);practiceKeysRender();});
for(const t of ['mousedown','mouseup'])addEventListener(t,e=>{practicePressed.delete('m'+e.button);if(t==='mousedown' && walk.on)practicePressed.set('m'+e.button,'m'+e.button);practiceKeysRender();},true);
function practiceKeysClear(){practicePressed.clear();practiceKeysRender();}
addEventListener('blur',practiceKeysClear); addEventListener('vb-settings-open',practiceKeysClear); addEventListener('vb-settings-change',practiceKeysRender);
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)practiceKeysClear();});
if(!matchMedia('(pointer: coarse)').matches && (TRIAL || new URLSearchParams(location.search).has('practice')))setInterval(practiceKeysRender,100);
practiceKeysRender();
// 轉盤：第 i 個選項放在 180°−i×(360°／選項數)（兩個選項＝左、右）；扇形之間畫分隔線
const setAng = (i, n) => Math.PI - (i * Math.PI * 2) / n + (SETM.m && VBSettings.values.swap[SETM.m.n - 1] ? Math.PI : 0);
function setMenuOpen(n) {
  if (SETM.m) setMenuClose(true);
  $('set-menu').classList.add('all-wheel','two-wheel');   // Q／E／R：跟 C 輪盤一樣的樣式，只是兩個選項各占 180°
  for(const o of $('set-menu').querySelectorAll('.sw-center'))o.remove();
  const opts = setOpt(n), N = opts.length, el = $('set-menu'), m = SETM.m = { n, dx: 0, dy: 0, hov: -1, t0: performance.now() };
  clearTimeout(SETM.to); SETM.to = setTimeout(() => { if (SETM.m === m) setMenuClose(true); }, 2500);   // 點一下就放開：轉盤留著等你拖，2.5 秒沒動作＝預設
  for (const o of el.querySelectorAll('.sw-opt')) o.remove();
  opts.forEach(([, label], i) => {
    const o = document.createElement('div'), a = setAng(i, N); o.className = 'sw-opt'; o.dataset.sv = i; o.innerHTML = '<strong>' + label + '</strong><small>' + (i ? '快' : '慢') + '</small>';
    o.style.left = `${50 + Math.cos(a) * 34}%`; o.style.top = `${50 - Math.sin(a) * 34}%`;
    o.addEventListener('pointerenter', () => setMenuHover(i)); o.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMenuPick(i); });   // 沒鎖定滑鼠時：直接點
    el.appendChild(o);
  });
  const name = { 1: '4 號位', 2: '快攻', 3: '2 號位' }[n] || '', center = document.createElement('div'); center.className = 'sw-center';
  center.innerHTML = '<strong>' + name + '</strong><small>往左右拖選<br>拖出去就舉</small>'; el.appendChild(center);
  el.style.background = ''; el.style.setProperty('--sector', 'linear-gradient(transparent,transparent)');
  $('set-cur').style.transform = 'translate(0px, 0px)'; el.hidden = false;
}
function setMenuHover(i) { const m = SETM.m; if (!m || m.hov === i) return; m.hov = i; m.invalid=false; if(m.all){const d=i*60;$('set-menu').style.setProperty('--sector',`conic-gradient(from -60deg,transparent 0deg ${d}deg,rgba(255,205,55,.65) ${d}deg ${d+60}deg,transparent ${d+60}deg 360deg)`);} else { const c=90-setAng(i,setOpt(m.n).length)*180/Math.PI; $('set-menu').style.setProperty('--sector',`conic-gradient(from ${c-90}deg,rgba(255,205,55,.65) 0deg 180deg,transparent 180deg 360deg)`); } for (const o of $('set-menu').querySelectorAll('.sw-opt')) o.classList.toggle('on', +o.dataset.sv === i); }
// 滑鼠移動：游標在轉盤裡跟著動（不轉頭）；方向最接近哪個選項就亮哪個，拖出去夠遠（45 px）就舉
function setMenuMove(dx, dy) {
  const m = SETM.m; if (!m) return; m.dx += dx; m.dy += dy;
  const r = Math.hypot(m.dx, m.dy), N = m.all ? 6 : setOpt(m.n).length;
  const radius=$('set-menu').clientWidth*.43;
  const deadZone=$('set-menu').querySelector('.sw-center') ? $('set-menu').querySelector('.sw-center').offsetWidth/2+6 : 12;
  if (r > radius) { m.dx *= radius / r; m.dy *= radius / r; }
  $('set-cur').style.transform = `translate(${m.dx.toFixed(0)}px, ${m.dy.toFixed(0)}px)`;
  if (r <= deadZone) { m.hov=-1;m.invalid=false;$('set-menu').style.setProperty('--sector','linear-gradient(transparent,transparent)');for(const o of $('set-menu').querySelectorAll('.sw-opt'))o.classList.remove('on'); return; }
  const phi = Math.atan2(-m.dy, m.dx); let best = 0, bd = 9;
  for (let i = 0; i < N; i++) { const a=m.all ? setWheelAngle(i) : setAng(i,N); const d = Math.abs(Math.atan2(Math.sin(phi-a),Math.cos(phi-a))); if (d < bd) { bd = d; best = i; } }
  if(m.all && !setWheel(m.page)[best]){m.hov=-1;m.invalid=true;$('set-menu').style.setProperty('--sector','linear-gradient(transparent,transparent)');for(const o of $('set-menu').querySelectorAll('.sw-opt'))o.classList.remove('on');return;}
  m.invalid=false; setMenuHover(best); if (!m.all && r >= deadZone + 30) setMenuPick(best);
}
function setMenuPick(i) { const m = SETM.m; if (!m) return; if(m.all){const route=setWheel(m.page)[i];if(!route)return;SETM.last[m.page]=i;SETM.m=null;SETM.until=0;$('set-menu').hidden=true;vbSet(route[0],route[1],true);return;} SETM.m = null; SETM.until = performance.now() + 350; clearTimeout(SETM.to); $('set-menu').hidden = true; vbSet(m.n, setOpt(m.n)[i][0], true); }   // 選完 0.35 秒內滑鼠還在滑也不轉視角
const setMenuHolds = () => !!SETM.m || performance.now() < (SETM.until || 0);
// 放開數字鍵：有亮著的選項就用它，沒有＝最後一個（原本的舉法）
function setMenuClose(pickDefault) { const m = SETM.m; if (!m) return; if (pickDefault && !m.invalid) setMenuPick(m.hov >= 0 ? m.hov : (m.all ? SETM.last[m.page] : Math.max(0, setOpt(m.n).findIndex(([v]) => v === SET_DEF[m.n])))); else { SETM.m = null; clearTimeout(SETM.to); $('set-menu').hidden = true; } }
// Q/E choose the side（檢查程式用這行找切點，別改）
// ---- 上手球（2026-11-30 使用者；12-01 練習版試過可以，開放到比賽、教學、手機）：Q＝上手（正舉、上手接球是同一個動作）、E＝背舉
//   按住 Q／E 抬手 → 看的方向決定左右、抬頭 20～55 度對應出手 35～75 度 → 按越久越大力（力道＝球速）→ 球到手上時放開 Q／E 就推出去（一個鍵管到底，不用左鍵）
//   輔助只幫一點點：方向最多 8 度、力道最多 15%、高度（角度）完全照玩家；差太多就照原本的方向飛
//   比賽：第一球＝上手接球（輔助瞄舉球區）、第二球＝舉球（快攻瞄已經起跳的隊友）、第三球＝往看的方向送過網（高度自動）；C 輪盤保留
//   數字直接寫在函式裡（檢查程式會把單一函式抽出來跑）
function vbManualSetOn() { return !LOBBY_MODE && !window.__rkOn && !(VM.on && roomSpectator()); }
// 這一下算什麼：recv＝上手接球、set＝舉球、over＝第三球送過網
function vbManualSetPhase(b) {
  if (!VM.on) return TUT_COACH.id === 'recv' && !TUT_COACH.drill ? 'recv' : vbManualSetIsRecv(b) ? 'recv' : 'set';
  return vmThird() ? 'over' : vmSecond() ? 'set' : 'recv';
}
function vbManualSetCancel() {
  walk.setAim = null;
  if (walk.setQ?.manual) walk.setQ = null;
  const el = $('set-charge'); if (el) el.hidden = true;
  if (VB.setPath) { VB.setPath.on = false; if (walk.paused || !walk.on) { VB.setPath.fade = 0; VB.setPath.g.visible = false; } }   /* 平常慢慢淡掉；暫停、離開就馬上收 */
  if (!walk.hold && !walk.swing && !(walk.flash > 0)) { hands.visible = false; pose = 'hold'; }
}
function vbManualSetPrepare(back = false) {
  if (VM.on && walk.hold && VM.phase !== 'rally' && walk.on && !walk.paused && !walk.serve && !walk.jserve) { toast('拿著球：到發球區按左鍵發球', 1400); return; }   /* 12-29 發球前按 Q／E 以前完全沒反應：跟 V 一樣說一聲 */
  if (!walk.on || walk.paused || walk.sit || walk.dive || walk.down > 0 || walk.serve || walk.jserve || walk.air?.block || walk.emote?.keyframes || (VM.on && (roomSpectator() || VM.phase !== 'rally'))) return;
  setMenuClose(false); SETM.until = 0;
  walk.recv = null; walk.ohQ = null; walk.swing = null; walk.setQ = null; walk.charge = null; walk.chargeArm = null; walk.chargeArmGround = false; walk.turn = null;
  if (walk.hold) {   // 手上的球：第一下只拋高，落回額頭前上方；再按住一次才抬手集氣（不然球還沒掉下來就集滿了）
    const H = vbManualSetHand(), from = new THREE.Vector3(); walk.hold.getWorldPosition(from);
    const up = Math.sqrt(Math.max(1, 19.6 * (H.y + 1.2 - from.y))), T = (up + Math.sqrt(Math.max(0, up * up - 19.6 * (H.y - from.y)))) / 9.8;
    releaseBall(new THREE.Vector3((H.x - from.x) / T, up, (H.z - from.z) / T)); if (balls.length) balls[balls.length - 1].selfToss = true; toast('拋起來了：再按住 Q 或 E 集氣，球到手上時放開', 1600); return;
  }
  if (typeof pfSetStart === 'function') pfSetStart();
  walk.setAim = { back, chargingAt: performance.now(), shot: false, snap: vbSetPhone() ? vbManualSetSnap() : 0 }; pose = 'set'; hands.visible = true;
  if (typeof setHoldStep === 'function') setHoldStep(0);   // 手機舉球試用版（11-y-z-set-hold.js）
  vbChgHud(); vbManualSetHud();
}
// 12-16 使用者「手機舉球沒那麼好舉，蠻困難的」：量到等球時鏡頭對著傳來的球（朝後場），4 號位常偏 40～60 度，手機要按著舉往左拖一大段。
//   手機按下「舉」：轉向最近的前排攻擊點（上手接球＝舉球區），0.2 秒轉過去（像真人舉球前先把身體轉正）；之後手指拖一樣可以改。送過網不轉。電腦不變
function vbManualSetSnap(back = false) {   // back＝換背舉：找身後最近的前排攻擊點（12-16 使用者：面向 4 號位換背舉，球跑去 1 號位，本來要 2 號位）
  const near = vbManualSetBall(), kind = vbManualSetPhase(near && near.b); if (kind === 'over' || (typeof setRawOn === 'function' && setRawOn())) return 0;   // 沒有輔助那一種不轉（11-y-z-set-raw.js）
  const p = vbManualSetHand(); let best = null;
  if (!back && kind !== 'recv' && typeof pfCam === 'function' && pfCam()) { const s = vbManualSetSpots(false).find((k) => k.name === '4 號位'), y = s && Math.hypot(s.x - p.x, s.z - p.z) >= 0.5 ? Math.atan2(-(s.x - p.x), -(s.z - p.z)) - walk.yaw : null; if (y != null) return Math.atan2(Math.sin(y), Math.cos(y)); }   // 12-27 使用者「按下去後都先面4號位」：手機新版不管幾對幾，按「舉」先轉到正對 4 號位（畫面不跟著轉，所以整個轉過去）；要給別人再轉手機。背舉、接發球、舊版照舊
  for (const s of vbManualSetSpots(kind === 'recv')) {
    if ((s.kind === 'quick' && !s.id) || s.name.startsWith('後排')) continue;   // 只轉向前排：快攻點要有隊友起跳才算；後排不自動轉（等球時鏡頭朝後場，後排常在正前方，會一直被轉去後排），要後排自己拖
    const dx = s.x - p.x, dz = s.z - p.z; if (Math.hypot(dx, dz) < 0.5) continue;
    let d = Math.atan2(-dx, -dz) - walk.yaw - (back ? Math.PI : 0); d = Math.atan2(Math.sin(d), Math.cos(d));
    if (back && Math.abs(d) > Math.PI / 2) continue;   // 背舉只轉身後那半邊的點，不會整個轉回去
    if (best == null || Math.abs(d) < Math.abs(best)) best = d;   // 不限角度：背對網子等球也轉得回來（實測背對網時前排在 100～125 度）
  }
  // 12-16 使用者「舉球帶球路拉得太用力（要背舉後排時視角被拉超多）」→ 只轉 55%、最多 35 度，剩下的交給方向容許（±25°）或自己拖
  return best ? Math.sign(best) * Math.min(Math.abs(best) * 0.55, 35 * Math.PI / 180) : 0;
}
// 力道：前 0.1 秒只抬手，之後 0.5 秒集滿（2026-12-01 使用者：集氣要快一點；再按就停在最大力），球速 4.5～10.5 m/s；角度：抬頭 20～55 度 → 出手 35～75 度
//   2026-12-06 使用者：以前視線放平（0 度）才是最平的球，等球時要看很低、根本看不到球 → 整段往上挪：抬頭 20 度（看得到球掉下來）就是最平過網的高度
function vbManualSetShot(back, seconds, yaw = walk.yaw, pitch = walk.pitch) {
  const fraction = clamp((seconds - 0.1) / (vbSetPhone() ? 0.7 : 0.5), 0, 1), deg = Math.PI / 180;   // 12-27 玩家「手機版舉球讀條的速度要慢一點點，不然球會噴超遠」：手機 0.5 → 0.7 秒集滿；電腦不變
  if (vbSetPhone()) pitch = (20 + (pitch / deg - 10) * 1.4) * deg;   // 12-16 使用者：手機不用抬那麼多 → 抬 10 度＝電腦 20 度（最平）、35 度＝55 度、38.6 度＝60 度、41.8 度＝62.5 度（直上）
  //   12-17 使用者「太容易就變成往上方舉了，只有真的看到最上方才是往上方舉，不然要舉高到前排的球很容易變成舉在後排」→ 直上舉從抬頭 60 度才開始（以前 55），62.5 度（快到頂 63 度）才幾乎直上直下；55～60 度是一般高球 75 度
  return { back, seconds, fraction, speed: 4.5 + 6 * fraction, yaw: yaw + (back ? Math.PI : 0), angle: (35 + clamp(((pitch / deg) - 20) * 40 / 35, 0, 40) + clamp(((pitch / deg) - 60) * 13 / 2.5, 0, 13)) * deg };
}
// 雙手碰球的中心：額頭前 0.3 m、高 0.3 m
// 12-15 使用者：「手機判斷範圍要大一點，不能那麼嚴格，不然根本很難舉」→ 手機：手碰得到的範圍 ×1.35、早晚算準的時間放寬、提早放開也等得比較久
const vbSetPhone = () => typeof PHONE_VIEW !== 'undefined' && !!PHONE_VIEW;
const vbSetReach = b => b && vbManualSetPhase(b) === 'recv' ? VB_REACH.ohr * (vbSetPhone() ? 1.3 : 1) : VB_REACH.set * (VB.assist ? 1.2 : 1) * (vbSetPhone() ? 2 : 1);   /* 12-19 上手接球另外算（電腦 70、手機約 90 公分） */   // 12-15 晚使用者錄影：手機 ×1.35 還是「手碰不到球（差 21～23 公分）」→ ×2（約 90 公分）
// 手機：從頭正上方算（不是臉前 30 公分）。12-15 使用者「我已經離很近了還是會舉不到」：第三人稱看不出球在頭前還是頭後
function vbManualSetHand() { const [fx, fz] = vbFwd(), f = vbSetPhone() ? 0 : 0.3; return new THREE.Vector3(walk.x + fx * f, camera.position.y + 0.3 + (walk.air ? vbTightUp() : 0), walk.z + fz * f); }
// 貼網跳起來單手舉：一隻手伸得比兩手高，碰球點往上 15 公分（球在頭上，不在臉旁邊）
function vbTightUp() { if (walk.air.block) return 0; for (const b of balls) if (b.rest <= 0.3 && b.v.lengthSq() > 0.01 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) < 1.2 && vbManualSetPhase(b) === 'set') return 0.15 * vbSetTight(b.m.position); return 0; }
// 這個角度要多快，球才會剛好經過水平 d、比出手點高 h 的地方；rising＝經過時還在往上（快攻）
function vbManualSetNeed(d, h, angle) {
  const c = Math.cos(angle), k = d * Math.tan(angle) - h;
  if (d < 0.3 || k <= 0.02) return null;
  const speed = Math.sqrt((4.9 * d * d) / (c * c * k)), T = d / (speed * c);
  return { speed, T, rising: speed * Math.sin(angle) - 9.8 * T > 0 };
}
// 已經起跳要打快攻的隊友（電腦、連線的真人都算，攔網不算）：回傳他的擊球點（世界座標）
function vbManualSetJumpers(ct) {
  if (!VM.on || VM.phase !== 'rally') return [];
  const sg = Math.sign(ct.lx) || 1, list = [];
  for (const id of VM.team[vmTeamOf(vmMe())] || []) {
    if (id === vmMe() || (VM.six && !vm6Front(id))) continue;
    const a = VM.ai.get(id), p = a ? null : NET.peers.get(id); if (!a && !p) continue;
    if (a ? a.blk || a.pose === 9 || a.tdFake || !(a.y > 0.02 || a.vy > 0) : p.pose === 9 || !((p.y || 0) > 0.3)) continue;
    const [x, z] = a ? (VM.host ? vmW(a.x, a.z) : [a.wx, a.wz]) : [p.x, p.z]; if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const [lx, lz] = toLocalOf(ct.c, x, z); if (lx * sg < 0 || Math.abs(lx) > 3.1) continue;   // 12-29 2.6 → 3.1：電腦中間手現在最遠會在離網 3.1 公尺起跳
    const [wx, wz] = toWorldOf(ct.c, sg * clamp(Math.abs(lx) - 0.1, 0.7, 3), lz);
    list.push({ name: '快攻', x: wx, z: wz, y: 3.05, kind: 'quick', id });
  }
  return list;
}
// 可以舉過去的點（世界座標）；recv＝上手接球，只瞄舉球區。有隊友起跳了：快攻改瞄他（不瞄固定的點）
function vbManualSetSpots(recv) {
  if (!recv && typeof TUT_COACH === 'object') { const hoop = TUT_COACH.chSetSpot?.(); if (hoop) return [hoop]; }   // 12-20 練習挑戰舉球：只瞄籃框（13-match-6v6.js chSetSpot）
  if (VM.on && VM.ext && vbExtMine()) {   // 救標誌桿外側的球：只瞄「從同一側標誌桿外側回到自己這邊」的點（人站在對面，照站的位置算會瞄到對方球場）
    const H = vbManualSetHand(), [hx, hz] = toLocalOf(VM.c, H.x, H.z), t = vmExtShot({ x: hx, y: H.y, z: hz }, vmSide(VM.ext.team), VM.ext.out), [x, z] = toWorldOf(VM.c, t.x, t.z);
    return [{ name: '從標誌桿外側救回來', x, z, y: t.y, kind: 'save' }];
  }
  const ct = vbCourt(); if (!ct) return [];
  const sg = Math.sign(ct.lx) || 1;
  const L = recv ? [['舉球區', 1.8, -1.2, 2.3, 'pass']] : [['4 號位', 1, 3.3, 2.95], ['快攻', 0.7, 0, 3.05, 'quick'], ['3 號位', 1, 0, 2.95], ['2 號位', 1, -3.3, 2.95], ['後排 5 號位', 3, 3, 3], ['後排 6 號位', 3, 0, 3], ['後排 1 號位', 3, -3, 3]];
  if (VM.on && !recv) {   // 比賽的快攻點跟著舉球的人走：中間手會在球的旁邊 0.9 m（往 4 號位那邊）起跳，先標在那裡（他球到手上前 0.24 秒才跳，等他跳了才瞄來不及）
    const H = vbManualSetHand(), [hx, hz] = toLocalOf(ct.c, H.x, H.z), q = L.find((s) => s[4] === 'quick');
    q[1] = clamp(Math.max(0.95, Math.abs(hx) - 0.1) - 0.1, 0.7, 1.4); q[2] = clamp(hz * sg + 0.9, -4, 4);
  }
  const spots = L.map(([name, lx, lz, y, kind]) => { const [x, z] = toWorldOf(ct.c, sg * lx, sg * lz); return { name, x, z, y, kind: kind || 'set' }; }), J = recv ? [] : vbManualSetJumpers(ct);
  if (!VM.on && typeof TUT_COACH === 'object' && TUT_COACH.id === 'set' && !TUT_COACH.drill) return spots.filter((s) => s.kind !== 'quick');   // 12-28 新手教學舉球課只教 4、3、2 號位：快攻點就在 3 號位旁邊，人站差 2 公分就被搶走、照著拖也不算
  if (vmRotSet()) return spots.filter((s) => s.kind !== 'quick');   // 輪轉模式沒有快攻點
  if (VM.on && !recv && !J.length) {   // 12-25：沒有人來打快攻（2～5 人的場沒有中間手、或中間手離快攻點 1.8 m 以上）就不瞄快攻點，不然球很快飛到沒有人的地方
    const q = spots.find((s) => s.kind === 'quick'), team = vmTeamOf(vmMe()), come = VM.team[team].some((id) => { if (id === vmMe() || (VM.six && (!vm6Front(id) || (!vmSmallCount() && VM.role[id] !== 'MB')))) return false; const p = vmPos(id); if (!p) return false; const [x, z] = vmW(p.x, p.z); return Math.hypot(x - q.x, z - q.z) < (vmSmallCount() || !VM.six ? 1.2 : 1.8); });
    if (!come) return spots.filter((s) => s !== q);
  }
  return J.length ? [...spots.filter((s) => s.kind !== 'quick'), ...J] : spots;
}
// 2026-12-15 使用者：「三號位高球沒辦法貼著網子面向標竿舉，一定會流出去」——以前最陡 75 度，想舉高就要大力，大力就飛過頭。
//   改成：看的方向上有攻擊點、力道比需要的大 → 力道不變、舉得更直，落點還是那個點（力道＝高度）。
//   只有抬頭看很高（超過 60 度，出手超過 75 度；12-17 以前是 55 度）才這樣，給最近的前排點；原本打得到別的點就照舊。平常的舉球完全沒變
function vbManualSetSteep(p, shot, recv) {
  const deg = Math.PI / 180, v = shot.speed; let best = null;
  for (const s of vbManualSetSpots(recv)) {
    if (s.kind === 'quick' || s.name.startsWith('後排')) continue;   // 12-17 直上舉只給前排（以前面向後場抬頭，最近的點常是後排 6 號位，球就舉到後排）
    const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), h = s.y - p.y, fx = -Math.sin(shot.yaw), fz = -Math.cos(shot.yaw), ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (d > 2.5 || ahead < -0.25 || side > 0.6) continue;   // 只管 2.5 m 內的點；容許偏 60 公分（貼網站、瞄標竿時，3 號位的點會在旁邊一點）
    const far = (a) => { const vy = v * Math.sin(a), q = vy * vy - 19.6 * h; return q <= 0 ? -1 : v * Math.cos(a) * (vy + Math.sqrt(q)) / 9.8; };   // 這個角度掉回攻擊點高度時飛多遠
    let lo = Math.min(shot.angle, 75 * deg), hi = Math.PI / 2; if (far(hi) < 0 || far(lo) < d) continue;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (far(m) > d) lo = m; else hi = m; }
    const angle = (lo + hi) / 2, gap = d; if (!best || gap < best.gap) best = { s, angle, gap, yaw: d < 0.05 ? shot.yaw : Math.atan2(-dx, -dz) };
  }
  return best;
}
// 12-27 使用者「現在這樣要舉快攻要怎麼舉」「好，改」：手機新版第三人稱點一下「舉」就放開＝給已經跳起來的中間手（以前要在球到手前 0.4 秒才按、還要轉向他，12 球只有 6～9 球給得到）
//   沒有人跳快攻、按住再放：跟以前一樣。2～5 人的場沒有中間手 → 前面跳起來的隊友都算
// 12-29 使用者「點一下就是給A快 長按一下下給B快 然後其他就是去拉高度跟方向」：按住一下下、沒拉（walk.setAim.qb）＝B 快，中間手跑到離我約 2 m（engine/ai.js QUICK_B），球更平的送到他手上。只有 6 對 6、前排有中間手時
function vbQuickBOk() { return VM.on && VM.six && VM.phase === 'rally' && !vmSmallCount() && !vmRotSet() && vmSecond() && VM.team[vmTeamOf(vmMe())].some((id) => id !== vmMe() && VM.role[id] === 'MB' && vm6Front(id)); }
// rt＝手指往右滑（2027-01-01 使用者「手機版舉球好難舉右邊的球喔」「無論是關還是半輔助還是全輔助都是吧」）：只給在我右邊跳起來的人，不會又舉回左邊
function vbManualSetTap(p, qb = false, rt = false) {
  const ct = vbCourt(); if (!ct || !VM.on) return null; const lo = qb ? 30 : 40, T0 = qb ? 0.36 : 0.28; let best = null;
  for (const s of vbManualSetJumpers(ct)) {
    if (VM.six && !vmSmallCount() && VM.role[s.id] !== 'MB') continue;
    if (rt && !setRtSide(p, s)) continue;
    const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), h = s.y - p.y; if (d > 3.5) continue;
    for (let a = lo; a <= 78; a += 2) { const n = vbManualSetNeed(d, h, a * Math.PI / 180); if (!n || !n.rising || n.speed > 11) continue; const c = Math.abs(n.T - T0) + d * 0.1; if (!best || c < best.c) best = { c, s, a: a * Math.PI / 180, speed: n.speed, yaw: Math.atan2(-dx, -dz) }; }   // 又低又快：0.28 秒送到他手上，正好在最高點
    if (!best) { const vh = d / T0, vy = h / T0 + 4.9 * T0; best = { c: 1 + d, s, a: Math.atan2(vy, vh), speed: Math.hypot(vh, vy), yaw: Math.atan2(-dx, -dz) }; }   // 自己也跳起來舉（貼網、球高會自動跳）：手已經很高，往上舉的角度都不行 → 平平的推過去，一樣 0.28 秒到
  }
  return best && { yaw: best.yaw, speed: best.speed, angle: best.a, spot: best.s, dy: 0, dv: 0, low: false, lv: 0.25, hit: true, tap: true, bands: [{ name: best.s.name, speed: best.speed }] };
}
// 找最接近的球路，回傳修正後的方向和球速（角度不動；抬頭看很高時舉得更直，見 vbManualSetSteep）。hit＝修正後真的會經過那個點；bands＝這個方向上每個點需要的力道（畫在力道條上）
function vbManualSetAssist(p, shot, recv = false) {
  if (shot.tap && !recv) { const Q = vbManualSetTap(p, shot.qb, shot.rt || shot.qw === 'C') || (shot.rt && !shot.hold ? setRtTap(p) : null); if (Q) return Q; }
  if (shot.hold && !recv) return setHoldFix(p, shot);
  if (typeof setRawOn === 'function' && setRawOn()) return setRawFix(p, shot, recv);
  const top = 75 * Math.PI / 180, high = shot.angle > top + 1e-6, S = high || (!recv && shot.angle > Math.PI / 3) ? vbManualSetSteep(p, shot, recv) : null;
  const fix = vbManualSetAim(p, high ? { ...shot, angle: top } : shot, recv); fix.angle = shot.angle;
  if (shot.rt && !recv && fix.hit && !high && typeof setRtHigh === 'function') setRtHigh(p, fix);   // 往右：飛久一點，等右邊的隊友跑到
  if (fix.hit && high) fix.angle = top;
  if (S && !high && !fix.hit) fix.up = S.s.name;   // 近的點力道太大：提示再抬高一點就能舉直的
  // 12-16 使用者（電腦）「現在舉球很難舉到前排」：電腦上看著頭上的球按舉常常抬頭超過 58 度，以前一律改成直直舉給近的點 → 4 號位舉不出去。
  //   改成：舉得到別的攻擊點就照舊（75 度出手往那裡送）；這個方向別的點力道差不多（±30% 內，只是沒抓準）也照以前舉過去；離每個點的力道都差很多才舉直給近的點
  const over = fix.bands.every((b) => b.name === S?.s.name || Math.abs(shot.speed / b.speed - 1) > 0.3);
  if (!S || !high || (fix.spot && fix.spot.id) || (fix.hit && fix.spot.name !== S.s.name) || !over) return fix;   // 隊友已經跳起來的快攻、原本就打得到的球照舊
  const band = { name: S.s.name, speed: shot.speed, lo: (vbManualSetNeed(Math.max(0.3, Math.hypot(S.s.x - p.x, S.s.z - p.z)), S.s.y - p.y, top)?.speed || 5) * 0.95, hi: 10.5 };
  return { yaw: S.yaw, speed: shot.speed, angle: S.angle, spot: S.s, dy: 0, dv: 0, low: false, lv: 0.15, hit: true, steep: true, bands: [band, ...fix.bands.filter((b) => b.name !== S.s.name)] };
}
function vbManualSetAim(p, shot, recv) {
  const deg = Math.PI / 180, bands = []; let best = null, side = null, low = false;
  // 2026-12-05 使用者：手機新手教學舉球怎麼舉都失敗 → 手機一根手指要同時按住集氣、拖曳瞄準、抓放開時機，力道很難剛好；
  //   手機在練習（不是比賽）時：方向容許 ±15°（原本 8°）、力道自動補到需要的（±60%，原本 15%）
  //   12-15 使用者：「手機判斷範圍要大一點」「感覺沒有提升整體的寬鬆」→ 比賽裡也一樣放寬（以前只有練習）
  //   12-16 使用者「手機舉球蠻困難的」→ 手機方向容許再放寬到 ±25°
  const easy = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW;
  for (const s of vbManualSetSpots(recv)) {
    const dx = s.x - p.x, dz = s.z - p.z, need = vbManualSetNeed(Math.hypot(dx, dz), s.y - p.y, shot.angle), ly = easy ? 25 : s.id ? 15 : 8, lv = s.id ? 0.25 : easy ? 0.6 : 0.15;   // 隊友已經跳起來：只剩 0.2 秒，輔助放寬
    if (!need && s.kind === 'quick') { let a = Math.atan2(-dx, -dz) - shot.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) <= 20 * deg) low = true; }
    if (!need || (s.kind === 'quick') !== need.rising || (s.kind === 'quick' && need.T > 0.5)) continue;   // 快攻＝往上升時就送到手上；其他都是掉下來時打
    let dy = Math.atan2(-dx, -dz) - shot.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dv = need.speed / shot.speed - 1;
    if (Math.abs(dy) <= Math.max(12, ly) * deg && need.speed >= 4.1 && need.speed <= 11.5) bands.push({ name: s.name, speed: need.speed });
    if (Math.abs(dy) > (ly + 12) * deg || Math.abs(dv) > lv + 0.2) continue;
    const score = Math.abs(dy) / (ly * deg) + Math.abs(dv) / lv, off = Math.abs(dy) / (8 * deg) + Math.abs(dv) / 0.15, o = { s, dy, dv, score, off, ly: ly * deg, lv };   // off＝不管容許多寬，實際差多少
    if (!best || score < best.score) best = o;
    if (/^[42] 號位$/.test(s.name) && Math.abs(dy) <= o.ly && Math.abs(dv) <= lv && (!side || off < side.off)) side = o;
  }
  // 12-24 使用者「舉給長攻但是快攻剛好可以打就把球打掉」：中間手起跳的地方常常跟 4 號位同一個方向、需要的力道也差不多（出手 63 度時幾乎一樣），以前一律算給跳起來的人
  //   → 兩邊的球也對得準時算給兩邊；瞄中間手明顯比較準才算快攻
  if (VM.on && !recv && best && best.s.kind === 'quick' && side && best.off + 0.5 > side.off) best = side;
  if (!best) return { yaw: shot.yaw, speed: shot.speed, spot: null, hit: false, bands, low };
  return { yaw: shot.yaw + clamp(best.dy, -best.ly, best.ly), speed: shot.speed * (1 + clamp(best.dv, -best.lv, best.lv)), spot: best.s, dy: best.dy, dv: best.dv, low, lv: best.lv,
    hit: Math.abs(best.dy) <= best.ly + 1e-6 && Math.abs(best.dv) <= best.lv + 1e-6, bands };
}
function vbManualSetName(spot, angle) {
  if (!spot || spot.kind !== 'set') return spot ? (spot.id ? '快攻・給起跳的隊友' : spot.name) : '';
  const a = (angle * 180) / Math.PI; return spot.name + (a < 48 ? '・平快球' : a < 62 ? '・一般球' : '・高球');
}
// 跟輪盤同一套球路代號（教學、戰績共用）：[號位, 球種]
function vbManualSetRoute(spot, angle) {
  const n = { '4 號位': 1, '快攻': 2, '3 號位': 2, '2 號位': 3, '後排 6 號位': 4, '後排 1 號位': 5, '後排 5 號位': 7 }[spot ? spot.name : ''] || 0;
  return [n, !n ? '' : spot.kind === 'quick' ? 'wheelQuick' : spot.name === '3 號位' ? 'high3' : n >= 4 ? 'line3' : (angle * 180) / Math.PI < 48 ? 'flat' : 'high'];
}
// 第三球：往看的方向送過網（背面＝身後），過網高度自動；沒面向對面、過不去的，出手時 vbThirdSafe 會改成送到對面
function vbManualSetOver(cp, ct, yaw, err) {
  const keep = walk.yaw; walk.yaw = yaw;
  try { return vbFacingOverVel(cp, ct, true, err); } finally { walk.yaw = keep; }
}
function vbManualSetVel(yaw, angle, speed) {
  const h = Math.cos(angle) * speed; return new THREE.Vector3(-Math.sin(yaw) * h, Math.sin(angle) * speed, -Math.cos(yaw) * h);
}
// 對面打過來的球＝上手接球（容易溜手，輔助改瞄舉球區）；隊友傳、舉的高球再快都不算
function vbManualSetIsRecv(b) { return !!b && (b.lk === 'spike' || b.lk === 'serve' || !!b.serve || (b.lk !== 'bump' && b.lk !== 'set' && b.v.length() > 9)); }
// 離手最近的來球：t＝還有幾秒最靠近手（負的＝已經過了）、dmin＝最近時離手多遠
function vbManualSetBall() {
  const H = vbManualSetHand(); let best = null;
  for (const b of balls) {
    if (b.rest > 0.3 || (b.mine && b.mineT && performance.now() - b.mineT < 400) || (VM.on && (b.langzi || b.floorHit || !vbOwnSide(b))) || b.m.position.distanceTo(H) > 14) continue;
    const near = vbOverheadClosest(b.m.position, b.v, H), t = near.t / VB.ts;
    if (near.dmin > 1.2) continue;
    const score = Math.abs(t) + near.dmin;
    if (!best || score < best.score) best = { b, t, dmin: near.dmin, dist: b.m.position.distanceTo(H), score };
  }
  return best;
}
// 隊友傳來（或自己剛拋）的球會掉到雙手高度的哪裡：按住 Q／E 時什麼來球都算；自己剛舉出去的球不算
// 12-25 玩家建議「扣球練習 npc 拋球給舉球員時我會跟著球的方向移動影響我的練習」、使用者「人和視角都修」：
//   練習裡以前沒看這球是不是要你舉，教練傳給舉球員的球也把人帶過去（攻擊練習站著不動被帶走約 3.4 m）→ 練習項目只有舉球那兩種才帶（DRILL_FEED 是 bump 的）；
//   新手教學只有舉球課，和接球課自己按住「舉」上手接的時候；自己玩、陪練對碰照舊
function vbSetFeed(held) {
  const T = typeof TUT_COACH === 'object' ? TUT_COACH : null; if (VM.on || !T || !(T.drill || T.id)) return true;
  if (T.drill) return DRILL_FEED[T.drill.mode] === 'bump';
  return T.id === 'set' || (T.id === 'recv' && T.index > 0 && held);
}
// 攻擊練習：教練傳給舉球員的那一球（舉球員舉出來以後就不是了）→ 鏡頭不跟
function vbCoachPass(b) { return !VM.on && typeof TUT_COACH === 'object' && TUT_COACH.drill?.mode === 'atk' && b === TUT_COACH.ball && b.lk === 'bump' && !b.mine; }
function vbManualSetLanding() {
  const held = !!(walk.setAim || walk.setQ);
  if (typeof vbSetFeed === 'function' && !vbSetFeed(held)) return null;
  if (VM.on && (VM.phase !== 'rally' || !(held || (vmSecond() && vbIsSetter())))) return null;   // 比賽：按住 Q／E，或輪到我舉第二球才幫
  if (!vbManualSetOn() || !walk.on || walk.hold || walk.air || walk.sit || walk.dive || walk.down > 0 || walk.recv) return null;
  const ct = vbCourt(); if (!ct) return null;
  const y = camera.position.y + 0.3, H = vbManualSetHand(); let best = null;
  for (const b of balls) {
    const toss = !!b.selfToss && !b.lk;
    if (b.rest > 0.3 || b.floorHit || (b.mine && !toss) || (VM.on ? b !== VM.ball : !held && !toss && b.lk !== 'bump')) continue;
    const pr = vbPredict(vbTruePos(b), b.v, y); if (!pr || pr.t > 3) continue;   // 12-16：2.2 → 3 秒（專項舉球傳歪的球飛 1.7 秒÷0.8 倍速＝2.1 秒，剛出手時圈常常出不來）
    const [lx] = toLocalOf(ct.c, pr.x, pr.z); if (lx * ct.lx <= 0) continue;   // 只管自己這半場
    const d = Math.hypot(pr.x - H.x, pr.z - H.z); if (d > 9) continue;   // 12-16 使用者「練習舉球的時候偶爾沒出現落點圈（藍色站位圈）」：專項舉球三成故意傳歪、落在 4 m 外，以前超過 4 m 不畫 → 自己半場都畫（帶過去的輔助照舊只管 2.5 m 內，vbManualSetMove）
    if (!best || pr.t < best.t) best = { ...pr, b, d };
  }
  return best;
}
// 輕輕帶到球下面（每秒最多 1.3 m，按住 Q／E 時 2 m）：照剩下的時間慢慢靠過去，最後一小段自己會減速停好；
//   往反方向走就完全不拉，往球走或橫著走時幫一半；球在 2.5 m 外要自己先跑過去。碰得到的範圍沒有變大，球也不會被拉過來
function vbManualSetMove(vx, vz) {
  if (typeof setRawOn === 'function' && setRawOn()) { VB.srun = null; const L = vbManualSetLanding(), H = L && vbManualSetHand(); if (L) VB.stand = { b: L.b, x: walk.x + L.x - H.x, z: walk.z + L.z - H.z, t: performance.now() }; return null; }   // 沒有輔助那一種：自己跑到球下，只把圈畫在要站的地方（11-y-z-set-raw.js）
  if (!VB.assist) return null;
  const L = vbManualSetLanding();
  if (typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW && typeof vbSetRun === 'function') return vbSetRun(L, vx, vz);   // 手機：A 自動跑到球下（電腦照舊下面）
  if (!L || L.d > 2.5) return null;
  const H = vbManualSetHand(), st = { b: L.b, x: walk.x + L.x - H.x, z: walk.z + L.z - H.z, t: performance.now() }; if (L.d < 0.04) { VB.stand = st; return null; }
  const ux = (L.x - H.x) / L.d, uz = (L.z - H.z) / L.d, own = Math.hypot(vx, vz), along = own > 0.05 ? (vx * ux + vz * uz) / own : 1;
  if (along < -0.3) return null;
  VB.stand = st;
  const sp = Math.min(walk.setAim || walk.setQ ? 2 : 1.3, L.d / Math.max(0.15, L.t - 0.1), L.d * 6) * (own > 0.05 ? 0.5 : 1);
  return [ux * sp, uz * sp];
}
/* 12-22 使用者「先做a,b 只給手機」A：輪到你舉球（或按住舉）就自動跑到球下：落點 7 m 內才起跑（說好 5 m；實測 2 對 2 隊友一傳離舉球的人 4.6～5.8 m，5 m 一半不跑 → 7 m）、一般跑速 2.6 m/s、0.15 秒加到跑速、最後 0.5 m 慢慢減速；
   12-24 起手機接球輔助不能關，這個也一律開。12-30 推搖桿怎麼算、來不及時幫忙衝：11-y-z-run-help.js（跟手機接球輔助同一套） */
const SET_RUN_M = 7;
function vbSetRun(L, vx, vz) {
  if (!L || (VB.srun && VB.srun.b !== L.b)) VB.srun = null;
  if (!L) return null;
  const st = VB.srun || (VB.srun = { b: L.b, own: false, go: false, v: [0, 0] });
  if (!st.go && L.d > SET_RUN_M) { st.v = [0, 0]; return null; }
  const H = vbManualSetHand(), dx = L.x - H.x, dz = L.z - H.z, d = Math.hypot(dx, dz), dt = Math.min(0.05, Math.max(0.001, VB.dt || 1 / 60));
  const top = phHelp(st, { b: L.b, dx, dz, t: L.t, slack: 0.3, dt, held: !!(walk.setAim || walk.setQ) }); if (!top) return null;
  st.go = true; VB.stand = { b: L.b, x: walk.x + dx, z: walk.z + dz, t: performance.now() };
  let want = d < 0.04 ? 0 : top * Math.min(1, d / Math.max(0.5, top * 0.18)); if (want > d / dt) want = d / dt;
  const tx = d > 1e-6 ? (dx / d) * want : 0, tz = d > 1e-6 ? (dz / d) * want : 0, ax = tx - st.v[0], az = tz - st.v[1], am = Math.hypot(ax, az), lim = (top / 0.15) * dt;
  if (am > lim) { st.v[0] += (ax / am) * lim; st.v[1] += (az / am) * lim; } else st.v = [tx, tz];
  return Object.assign([st.v[0], st.v[1]], { only: true });   // only＝這一格的速度全部由這裡給，搖桿不再加上去（05-walk.js）
}
// 12-28 手機新版：按「舉」先面向 4 號位，可是人還在自動跑過去——跑了三公尺，4 號位的方向差到 60 度以上，球就往別的地方飛五、六公尺（一接起來就按的人每次都這樣）
//   → 自動跑的路上 4 號位的方向變多少，就跟著多轉多少；玩家自己拖的角度照舊留著。站定後、自己推搖桿、背舉、電腦、舊版都不變
function vbSetRun4(o, add) {
  const r = VB.srun; if (!r || !r.go || r.own || o.back || (VM.on && !vmSecond()) || !(typeof pfCam === 'function' && pfCam())) { o.b4 = null; return; }
  const p = vbManualSetHand(), s = vbManualSetSpots(false).find((k) => k.name === '4 號位'); if (!s || Math.hypot(s.x - p.x, s.z - p.z) < 0.5) return;
  const y = Math.atan2(-(s.x - p.x), -(s.z - p.z)), d = o.b4 == null ? 0 : y - o.b4; o.b4 = y; if (d) add(Math.atan2(Math.sin(d), Math.cos(d)));
}
// 放開 Q／E＝推球：球還很遠（超過 1 秒）或沒有球＝只是收手；早太多（超過 0.3 秒）手就空推了；剛過去、手還碰得到就馬上碰；其他等球到最靠近手的那一刻碰
function vbManualSetRelease() {
  const a = walk.setAim; if (!a || a.shot) return false;
  if (walk.paused || !walk.on) { vbManualSetCancel(); return true; }
  if (a.snap) { walk.yaw += a.snap; a.snap = 0; }   // 手機按一下就放開：還沒轉完的直接轉到
  if (typeof setHoldStep === 'function') setHoldStep(0);
  const secs = (performance.now() - a.chargingAt) / 1000, manual = (typeof setHoldShot === 'function' && setHoldShot(a, secs)) || vbManualSetShot(a.back, secs), near0 = vbManualSetBall(), qb = (!near0 || near0.t > 1 || (manual.hold && (setHoldRise(near0.b) || (near0.t < 0 ? near0.dist : near0.dmin) > vbSetReach(near0.b))) /* 12-29 手機新舉球：還差一步沒跑到、隊友就在旁邊接起來（球剛從身邊飛走）→ 記著，跑到再舉（以前直接算碰不到、太晚） */) && typeof vbSetQueueBall === 'function' ? vbSetQueueBall() : null, near = qb || near0, R = vbSetReach(near?.b);
  if (!near || near.t > (manual.hold ? SH_C.wait : qb ? 2 : 1)) { globalThis.vbKeyStat?.('m_st_0'); vbManualSetCancel(); return true; }
  let miss = '';
  const early = vbSetPhone() && near.t > 0.45;   /* 12-22 使用者「先做a,b 只給手機」B：手機提早放開不算失敗，記著等球到手上自動推出去（品質照早多少扣一點，vbManualSetQuality）；還在跑過去的球 2 秒內、其他 1 秒內，再早照舊只是收手 */
  if (near.t > (vbSetPhone() ? 0.45 : 0.3) && !early) miss = `太早了（早 ${near.t.toFixed(2)} 秒）：球到手上再放開`;
  else if (near.dmin > R) miss = `手碰不到球（差 ${Math.round((near.dmin - R) * 100)} 公分）：再靠近一點`;
  else if (near.t < 0 && near.dist > R) miss = `太晚了（晚 ${(-near.t).toFixed(2)} 秒）：球已經掉下去了`;
  else if (near.t < 0 && vbManualSetIsRecv(near.b) && near.b.v.y < 0 && near.b.m.position.y < vbManualSetHand().y - 0.2) miss = '球已經掉下來了，上手接不到';   /* 12-11 使用者：接球時球已經掉過手的高度就不能上手（漏接） */
  if (miss) { vbManualSetMiss(a.back, miss); return true; }
  manual.err = manual.still ? SH_C.still : -near.t; if (a.rt && !manual.hold) manual.rt = true; a.shot = true; if (vbSetPhone() && !manual.hold && !a.back && manual.seconds < 0.22 && typeof pfCam === 'function' && pfCam()) manual.tap = true;   // 點一下：見 vbManualSetTap
  if (a.qb && !a.back && vbQuickBOk()) manual.tap = manual.qb = true;   // B 快
  walk.setQ = { n: a.back ? 3 : 1, v: 'manual', manual, t0: performance.now(), b: near.b, vel: near.b.v.clone(), wait: early ? (near.t + 0.3) * 1000 : 0 };
  vbManualSetHud();
  if (near.t <= 0) vbManualSetStep();
  return true;
}
/* 12-22 手機 B＋A 一起用：還在自動跑過去時，球的路線離手還很遠（vbManualSetBall 找不到）→ 改認正在跑去舉的那顆球（2 秒內到手的高度），記著等跑到位、球到手上再推 */
function vbSetQueueBall() {
  if (!vbSetPhone() || typeof vbManualSetLanding !== 'function') return null;
  const L = vbManualSetLanding(); if (!L || L.t <= 0.45) return null;
  return { b: L.b, t: L.t, dmin: 0, dist: 0, q: true };
}
function vbManualSetMiss(back, note) {
  globalThis.vbKeyStat?.('m_st_' + (/^太早/.test(note) ? 'e' : /^太晚|掉下來/.test(note) ? 'l' : /^手碰不到/.test(note) ? 'f' : 'n'));
  pose = back ? 'setBackOut' : 'setPush'; hands.visible = true; walk.flash = 0.35;
  vbManualSetCancel(); toast(note, 1800);
}
// 推出去以後等球碰到手（最多 0.3 秒）；中途被別人碰到、走開了就碰不到
function vbManualSetStep() {
  const s = walk.setQ; if (!s || !s.manual) return;
  const b = s.b, shot = s.manual, R = vbSetReach(b);
  if (s.wait && !shot.hold && typeof vbSetRun4 === 'function') vbSetRun4(shot, (d) => { shot.yaw += d; walk.yaw += d; });   // 提早放開、還在跑過去
  if (!balls.includes(b) || b.rest > 0.3 || Math.hypot(b.v.x - s.vel.x, b.v.z - s.vel.z) > (s.wait ? 1.5 : 0.5) || (s.ms = (s.ms || 0) + (VB.dt || 1 / 60) * 1000 /* 照遊戲的時間數，不看時鐘：很卡時球飛得比時鐘慢，照時鐘會球還沒到就算沒碰到（12-29 手機提早放開、12-30 全部：一格卡超過半秒，放得準也被算太晚） */) > Math.max(vbSetPhone() ? 700 : 500, s.wait || 0)) { vbManualSetMiss(shot.back, '沒碰到球'); return; }
  const H = vbManualSetHand(), near = vbOverheadClosest(b.m.position, b.v, H);
  if (shot.tap && !shot.hold && !walk.air && vbManualSetPhase(b) === 'set') { const Q = vbManualSetTap(H, shot.qb, shot.rt); if (Q) walk.yaw += Math.atan2(Math.sin(Q.yaw - walk.yaw), Math.cos(Q.yaw - walk.yaw)) * (1 - Math.exp(-14 * (VB.dt || 1 / 60))); }   // 身體跟著轉向中間手（新版的畫面不會跟著轉）
  if (s.wait) { const pr = vbPredict(b.m.position, b.v, H.y); if (pr && pr.t > (VB.dt || 1 / 60) * 0.5) return; }   // 手機提早放開記著的：球掉到手的高度前先不碰（可能還在跑過去）
  if (near.t > (VB.dt || 1 / 60) * VB.ts * 0.5) return;   // 還沒到最靠近的那一刻
  if (Math.min(b.m.position.distanceTo(H), near.t > -(VB.dt || 1 / 60) * VB.ts ? near.dmin : Infinity) > R) { vbManualSetMiss(shot.back, '手碰不到球：再靠近一點'); return; }   /* 12-16 低幀率：一格球走比較遠，用兩格之間最靠近的距離（以前 20 FPS 手的範圍少約 10 cm） */
  if (near.t > -(VB.dt || 1 / 60) * VB.ts && Math.abs(near.t) > 1e-4) { const s = near.t, p = b.m.position; p.set(p.x + b.v.x * s, p.y + b.v.y * s - 4.9 * s * s, p.z + b.v.z * s); b.v.y -= 9.8 * s; }   /* 12-16 低幀率：在兩格之間最靠近手的那一點碰球（以前用這一格的位置，20 FPS 差到 25 cm：畫面說對準了、快攻卻判成沒對準） */
  vbManualSetCancel(); vbDoManualSet(b, shot);
}
// 這一下碰得好不好：站位（背舉要站得更準）×時機（早 0.12 秒、晚 0.06 秒內算準；球掉得快，晚 0.1 秒就到下巴了）×來球快慢
function vbManualSetQuality(off, err, vin, back, recv) {
  const ph = vbSetPhone();   // 手機：站偏 45 公分內、晚 0.15 秒／早 0.2 秒內都算準（電腦 15 公分、晚 0.06／早 0.12）
  const pos = 1 - 0.6 * clamp((off - (back ? 0.1 : 0.15) - (ph ? 0.3 : 0)) / (ph ? 0.6 : 0.35), 0, 1), tim = err <= 0 && ph ? 1 - 0.25 * clamp((-err - 0.2) / 0.8, 0, 1) : 1 - 0.6 * clamp(err > 0 ? (err - (ph ? 0.15 : 0.06)) / (ph ? 0.12 : 0.06) : (-err - 0.12) / 0.18, 0, 1);   /* 12-22 手機 B：提早放開只扣一點（早 0.45 秒約 9 折、早 1 秒 75 折；以前早 0.45 秒就剩 4 成） */
  return pos * tim * (recv ? 1 - 0.5 * clamp((vin - 9) / 14, 0, 1) : 1);
}
// 12-24 使用者「球很靠網基本上一定是用單手舉」「單手要用一定要跳，貼網的雙手一定沒辦法舉好」：
//   第二球離網 0.55 m 內＝貼網（到 0.7 m 漸漸不算）。跳起來＝靠網那隻手單手舉，球往網子偏不扣分；站著＝兩手伸不開，最多四成好、方向和力道也比較散
function vbSetTight(p) { const ct = vbCourt(); return ct ? clamp((0.7 - Math.abs(toLocalOf(ct.c, p.x, p.z)[0])) / 0.15, 0, 1) : 0; }
function vbTightCap(tight) { return 1 - 0.6 * tight; }
function vbTightLean(ct, p, H, tight) {   // 單手：球比手的位置更靠網多少（世界座標的位移，最多 0.4 m），這一段不算站偏
  const l = Math.abs(toLocalOf(ct.c, H.x, H.z)[0]), k = clamp(l - Math.abs(toLocalOf(ct.c, p.x, p.z)[0]), 0, 0.4) * tight, sg = Math.sign(ct.lx) || 1, [ax, az] = toWorldOf(ct.c, 0, 0), [bx, bz] = toWorldOf(ct.c, sg, 0);
  return [-(bx - ax) * k, -(bz - az) * k];
}
// 手機：按住（或提早放開）舉、球會掉在貼網的地方 → 自動跳起來，在最高點附近碰球；還按著就在碰球那一刻自動推出去
// 12-25 使用者「可以蹲下來舉球」：電腦＝按住 Ctrl 再按 Q／E；手機沒有蹲下鍵 → 抬手等球時，球已經低過站著舉的高度（傳得低、或太晚跑到）就自動蹲，球多低就蹲多低，最多跟按 Ctrl 一樣 0.45 公尺
//   只管高度：碰球的點跟著眼睛一起變低（vbManualSetHand），出手方向、力道、準不準照舊算。上手接重球、接發球不自動蹲
function vbSetLowStep() {
  if (!vbSetPhone() || walk.air || walk.jumpPrep || !(walk.setAim || walk.setQ?.manual)) { if (!(walk.flash > 0) || walk.air) walk.setLow = 0; return; }
  const b = walk.setQ?.manual ? walk.setQ.b : vbManualSetBall()?.b; if (!b || vbManualSetIsRecv(b)) return;
  const p = b.m.position, top = b.v.y > 0 ? p.y + b.v.y * b.v.y / 19.6 : p.y; if (Math.hypot(p.x - walk.x, p.z - walk.z) > 1.5) return;
  walk.setLow = Math.max(walk.setLow || 0, clamp(EYE + 0.3 - top - 0.15, 0, 0.45));
}
// 蹲著舉：上半身照舊（雙手在額頭前上方），腿換成蹲低的、背稍微前傾才不會往後坐倒；推出去時腿往上送，伸直四成
function vbSetLegs(P, push) {
  return avSetLow(P, setLowK(), push);
}
function vbTightHop() {
  const s = walk.setQ && walk.setQ.manual ? walk.setQ : null, a = walk.setAim; if (!s && !a) { walk.setHop = false; return; }
  const near = s ? { b: s.b } : vbManualSetBall(); if (!near || !near.b || vbManualSetPhase(near.b) !== 'set') return;
  if (walk.setHop) { if (walk.air && a && !a.shot && !s && near.t <= 0.02) vbManualSetRelease(); return; }
  if (walk.air || walk.jumpPrep || walk.setLow > 0) return;   // 正在蹲著舉低球就不自動跳
  const p = near.b.m.position, y = vbManualSetHand().y, hi = vbPredict(p, near.b.v, y + 0.75), lo = hi || vbPredict(p, near.b.v, y + 0.35);
  if (!lo || lo.t > (hi ? 0.5 : 0.22) || vbSetTight(lo) < 0.5 || Math.hypot(lo.x - walk.x, lo.z - walk.z) > 0.9) return;
  walk.setHop = true; vbJump('attack');
}
function vbDoManualSet(b, shot) {
  const H = vbManualSetHand(), [fx, fz] = vbFwd(), cp = b.m.position.clone();
  const vin = b.v.length(), err = shot.err || 0, hot = vbManualSetIsRecv(b), ct = vbCourt(), kind = vbManualSetPhase(b), recv = kind === 'recv', over = kind === 'over' && !!ct;
  const tight = kind === 'set' ? vbSetTight(cp) : 0, one = tight > 0 && !!walk.air, lean = one ? vbTightLean(ct, cp, H, tight) : [0, 0], ox = cp.x - H.x - lean[0], oz = cp.z - H.z - lean[1];
  const right = -ox * fz + oz * fx, fore = ox * fx + oz * fz;
  // 站位只看前後左右：高低是時機造成的，已經算在時機裡
  let q = vbManualSetQuality(Math.hypot(right, fore), err, vin, shot.back, hot);
  let atk = hot && kind !== 'set' && vbOverheadIsAttack(b), slip = hot && kind !== 'set' ? vbOverheadTiming(err, vin, gameRandom(), atk) : null; if (slip && slip.hit) q = Math.min(q, slip.q);
  const atkBack = atk && slip && slip.hit && slip.kind === 'slip' && Math.abs(err) > OH_ATK_PERFECT;   // 上手接扣球時機不是超級好：球往後噴
  // 12-19 使用者「高手可以用手去找球沒錯 但是如果身體中線跟球沒有對齊 高手接噴機率就比較高」：上手接球時球離身體中線（左右）超過 20 公分（手機 30）開始有機會噴，再偏 45 公分最多 85%
  const sideP = recv ? clamp((Math.abs(right) - (vbSetPhone() ? 0.3 : 0.2)) / 0.45, 0, 1) * 0.85 : 0, sideSpray = !atkBack && sideP > 0 && gameRandom() < sideP;
  if (sideSpray) { q = Math.min(q, 0.2); slip = { hit: true, q: 0.2, kind: 'side', back: 0, rise: 0, note: '球沒對準身體中間，上手接噴了' }; }
  if (typeof okSetCap === 'function') q = okSetCap(q);
  const q0 = q, poor = tight > 0 && !one && q > vbTightCap(tight), mess = poor ? 1 + 1.5 * tight : 1; if (poor) q = vbTightCap(tight);   // 連擊、持球照 q0 算（貼網只是舉不準，不會多吹犯規）
  const fix = over ? { yaw: shot.yaw, speed: shot.speed, angle: shot.angle, spot: null, hit: false } : vbManualSetAssist(cp, shot, recv), hs = fix.hit ? fix.spot : fix.at /* 沒有輔助：剛好舉到哪個點 */, ang = fix.angle ?? shot.angle, deg = Math.PI / 180;
  const velocity = over ? vbManualSetOver(cp, ct, shot.yaw, 1 - q) : vbManualSetVel(fix.yaw + rkGauss() * (1 - q) * 4 * mess * deg, ang, fix.speed * (1 + rkGauss() * (1 - q) * 0.06 * mess));
  // 球沒在兩手中間：偏哪邊就往哪邊跑（超過 12 公分才開始偏）
  const push = (d, k) => Math.sign(d) * Math.max(0, Math.abs(d) - 0.12) * k, sr = push(right, 3), sf = push(fore, 1.8) - (slip && slip.hit ? slip.back : 0);
  velocity.x += -fz * sr + fx * sf; velocity.z += fx * sr + fz * sf; velocity.y += slip && slip.hit ? slip.rise : 0;
  if (atkBack) { const sp = 2.2 + gameRandom() * 1.8, side = (gameRandom() - 0.5) * 2; velocity.set(-fx * sp - fz * side, 5 + gameRandom() * 1.5, -fz * sp + fx * side); }   // 往後（偏左右一點）又高地噴走
  if (sideSpray) { const sd = Math.sign(right) || 1, sp = 2.5 + gameRandom() * 2; velocity.set(-fz * sd * sp - fx * 1.2, 4.5 + gameRandom() * 1.5, fx * sd * sp - fz * 1.2); }   // 往偏的那一邊（帶一點往後）噴走
  vbMine(b); walk.turn = null; pose = shot.back ? 'setBackOut' : 'setPush'; hands.visible = true; walk.flash = shot.back ? 0.85 : 0.5; skill.dip = 0.05; staPay(kind === 'set' ? 'set' : 'overhead');
  const pf = clamp((0.62 - q0) * 1.6, 0, 0.6) * (vbMyRole() === 'OPP' ? 0.3 : 1), fault = kind === 'set' && gameRandom() < pf ? (err > 0.06 ? 'held' : 'double') : null;
  b.spike = null; b.setFault = fault; b.setTo = kind === 'set' && hs && hs.id ? hs.id : null;   /* setTo＝快攻瞄的是誰（12-24：真的對準他才算，沒對準就照落點找人）。這兩個都要在 vbLaunch 之前記：擊球資料就是在裡面送給裁判的 */
  let g = q; if (recv && ct && !vbPep() && typeof vbRecvGrade === 'function') g = vbRecvGrade(ct, cp, velocity, vin);   /* 上手接球同一套：看有沒有到位、弧度 */
  b.thirdOver = !shot.back || !!shot.auto; vbLaunch(b, cp, velocity, 'set', g); if (kind === 'set') vbMarkSet(b);
  recHit({ x: cp.x, y: cp.y, z: cp.z, v: velocity.length(), kind: 'set' });
  if (VM.on && kind === 'set') { const sn = VM.setNo || 1, stat = MREC.local.sets[sn] || (MREC.local.sets[sn] = { n: 0, f: 0 }); stat.n++; if (fault) stat.f++; }
  const [rn, rv] = hs ? vbManualSetRoute(hs, ang) : [0, ''];
  if (typeof vbGradePop !== 'function') { /* 測試只抽出這個函式時沒有跳字 */ } else if (recv) vbRecvPop(b, vin); else if (!over) vbSetPop(b, hs ? vbManualSetName(hs, ang).replace('・給起跳的隊友', '') : '舉球', q, poor ? '貼網要跳起來舉' : vbManualSetQuality(Math.hypot(right, fore), 0, 0, shot.back, false) <= vbManualSetQuality(0, err, 0, false, false) ? '離球太遠' : err > 0 ? '太晚' : '太早');   /* 12-17 舉球跳字；舉差了寫扣最多的那一項（站位或時機） */
  tutEv(recv ? 'recv' : 'set', { manual: true, overhead: recv, back: shot.back, angle: ang, fraction: shot.fraction, n: rn, v: rv, q }, b);
  VB.setN = rn || (shot.back ? 3 : 1); vmOnTouch(b, vmMe(), 'set'); if (over || typeof vbGradePop !== 'function') vbFx(b, q);   /* 12-17 有跳字就不再疊 PERFECT／GOOD／BAD */
  // 告訴玩家這一下哪裡好、哪裡要改
  const time = err >= -0.12 && err <= 0.06 ? '時機剛好' : err < 0 ? `早了 ${(-err).toFixed(2)} 秒` : `晚了 ${err.toFixed(2)} 秒`;
  const side = Math.abs(right) >= Math.abs(fore), far = side ? right : fore, word = side ? (far > 0 ? '右' : '左') : far > 0 ? '前' : '後';
  const place = Math.abs(far) <= 0.15 ? '站位很準' : `球偏${word} ${Math.round(Math.abs(far) * 100)} 公分`;
  const head = fault ? (fault === 'held' ? '持球！' : '連擊！') : slip && slip.hit && slip.note ? slip.note : hs ? vbManualSetName(hs, ang) : over ? '第三球：往前送過網' : recv ? (fix.hit ? '傳到舉球區' : '上手接起來了') : '沒有對準攻擊點';
  if (window.VBTutorial?.active) toast(`${head}｜${time}｜${place}`, 2400); else if (fault) toast(head, 1400);   /* 12-07 使用者：判斷結果不顯示（新手教學才顯示；持球／連擊照樣講） */
}
// 畫面提示：力道條（亮的區塊＝這個方向需要的力道）＋球路名稱；集氣時畫出預測球路
function vbManualSetHud() {
  const el = $('set-charge'), a = walk.setAim; if (!el) return;
  el.hidden = !a; if (!a) return;
  const secs = (performance.now() - a.chargingAt) / 1000, shot = (typeof setHoldHud === 'function' && setHoldHud(a, secs)) || walk.setQ?.manual || vbManualSetShot(a.back, secs); if (shot.hold) el.hidden = true;   // 力道自己算：不用力道條
  const near = vbManualSetBall(), kind = vbManualSetPhase(near && near.b), recv = kind === 'recv', over = kind === 'over', p = vbManualSetHand(), fix = vbManualSetAssist(p, shot, recv), ang = over ? shot.angle : fix.angle ?? shot.angle, charging = shot.tap ? !!fix.tap : shot.seconds > 0.1;
  $('set-charge-fill').style.width = `${(shot.fraction * 100).toFixed(0)}%`;
  const title = $('set-charge-title'), names = [...new Set(fix.bands.map((s) => s.name))].join('／');
  title.textContent = over ? '第三球：往看的方向送過網' : fix.raw ? vbManualSetName(fix.at, ang) : charging && fix.hit ? vbManualSetName(fix.spot, ang)
    : charging && fix.spot ? `${fix.spot.name}：${Math.abs(fix.dv) > fix.lv ? (fix.dv > 0 ? '再大力一點' : '太大力了') : fix.dy > 0 ? '再往左一點' : '再往右一點'}`
    : charging && fix.up ? `${fix.up}：再抬高一點`
    : charging && fix.low && !names.includes('快攻') ? (names ? names + '（快攻：再抬高一點）' : '快攻：再抬高一點')
    : names ? names + (charging && fix.bands.every((s) => s.speed < shot.speed) ? '：太大力了' : '') : '這個方向沒有攻擊點';
  title.dataset.ok = !over && charging && fix.hit ? '1' : '';
  $('set-charge-note').textContent = `${a.back ? (kind === 'set' ? '背舉' : '往身後') : recv ? '上手接球' : over ? '送過網' : '正舉'}・出手 ${((ang * 180) / Math.PI).toFixed(0)}°・${a.shot ? '推球！' : '按越久越大力，球到手上時放開'}`;
  if (over) fix.bands.length = 0;   /* 送過網不看力道 */
  const key = fix.bands.map((s) => (s.lo || s.speed).toFixed(1)).join(), box = $('set-charge-bands');
  if (box && box.dataset.k !== key) {
    box.dataset.k = key;
    box.innerHTML = fix.bands.map((s) => { const l = clamp(((s.lo || s.speed / 1.15) - 4.5) / 6, 0, 1), r = clamp(((s.hi || s.speed / 0.85) - 4.5) / 6, 0, 1); return `<b style="left:${(l * 100).toFixed(1)}%;width:${((r - l) * 100).toFixed(1)}%"></b>`; }).join('');
  }
  if (charging && !over) vbManualSetPath(p, vbManualSetVel(fix.yaw, ang, fix.speed), fix.hit, fix.spot, !!fix.raw); else if (VB.setPath) VB.setPath.on = false;
}
// 舉球輔助線（2026-12-01 使用者：美化、上面用連續的白色小箭頭標出會舉去的方向）：
//   一條柔邊光帶（沒對準＝香檳金、對準＝薄荷綠，平順變色），白色箭頭沿著球路往前流動；對準時停在攻擊點、畫光圈，沒對準時在地上淡淡標出落點
//   靠近手的地方淡掉（不擋球），推球後 0.25 秒慢慢消失；遠的地方光帶寬一點，箭頭才看得清楚。只有畫面，判定不變
function vbManualSetPathMake() {
  if (VB.setPath) return VB.setPath;
  const N = 72, geo = new THREE.BufferGeometry(), side = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('aRun', new THREE.BufferAttribute(new Float32Array(N * 6), 3));   // x＝箭頭用的長度（畫面上看到的長度÷寬度，箭頭大小、間距才平均，斜看也不會擠成橫線）、y＝離手幾公尺、z＝走到全長幾成
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uTail: { value: 1 }, uColor: { value: new THREE.Color('#E9CE8A') } },
    vertexShader: `attribute float aSide; attribute vec3 aRun; varying float vSide; varying vec3 vRun; varying float vDist;
      void main() { vSide = aSide; vRun = aRun; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uFade, uTail; uniform vec3 uColor; varying float vSide; varying vec3 vRun; varying float vDist;
      void main() {
        float s = abs(vSide), aaS = fwidth(vSide) + 1e-4;
        // 光帶：中間柔柔的一層＋兩側細細的亮邊
        float body = pow(1.0 - s * s, 1.5) * 0.34, rim = (1.0 - smoothstep(0.03, 0.05 + aaS * 1.5, abs(s - 0.9))) * 0.6;
        // 白色箭頭（尖端朝前）：整條連續、往前流動
        float run = vRun.x - uTime * 2.6 + s * 0.75, aaR = fwidth(vRun.x) + fwidth(s) * 0.75 + 1e-4, c = abs(fract(run / 2.1) - 0.5) * 2.1;
        float arrow = (1.0 - smoothstep(0.2 - aaR * 0.5, 0.2 + aaR, c)) * (1.0 - smoothstep(0.68, 0.72 + aaS, s));
        arrow *= 1.0 - smoothstep(0.5, 1.1, aaR);   // 太遠、太斜擠在一起時淡掉，不會閃爍
        float fade = uFade * smoothstep(0.25, 0.8, vRun.y) * smoothstep(0.3, 0.8, vDist) * mix(1.0, 1.0 - smoothstep(0.55, 1.0, vRun.z), uTail);
        float base = clamp(body + rim, 0.0, 1.0), a = max(base, arrow * 0.95);
        gl_FragColor = vec4(mix(uColor, vec3(2.4), arrow), a * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const ribbon = new THREE.Mesh(geo, mat); ribbon.frustumCulled = false; ribbon.renderOrder = 5;
  // 攻擊點的光圈（面向鏡頭）：柔光＋細圓環＋四個小刻度
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(128, 128, 10, 128, 128, 126);
  gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(0.45, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 82, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 6; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); x.beginPath(); x.moveTo(128 + c * 94, 128 + s * 94); x.lineTo(128 + c * 112, 128 + s * 112); x.stroke(); }
  const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); ring.renderOrder = 6;
  // 沒對準時地上的落點
  const floor = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 48), new THREE.MeshBasicMaterial({ color: '#E9CE8A', transparent: true, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO })); floor.rotation.x = -Math.PI / 2;
  /* 12-18：舉球落點圈也貼在地上，被人擋住就擋住（不再穿過人畫出來，跟落點圈一樣） */
  const g = new THREE.Group(); g.add(ribbon, ring, floor); g.visible = false; g.traverse((o) => { o.userData.noPick = true; }); scene.add(g);
  return (VB.setPath = { g, N, ribbon, ring, floor, v: new THREE.Vector3(), mix: 0, fade: 0, on: false, t: 0, gold: new THREE.Color('#E9CE8A'), mint: new THREE.Color('#4FEBA6') });
}
function vbManualSetPath(p, v, ok, spot = null, raw = false) {   // raw＝沒有輔助：球路畫完整、地上落點畫大又亮（球真的會掉在那裡）
  const L = vbManualSetPathMake(), dt = VB.dt || 1 / 60, fresh = !L.on && L.fade < 0.02;
  // 球路、顏色都平順跟過去，滑鼠抖一下線不會跳
  if (fresh) { L.v.copy(v); L.mix = ok || raw ? 1 : 0; } else { L.v.lerp(v, 1 - Math.exp(-dt * 22)); L.mix += ((ok || raw ? 1 : 0) - L.mix) * (1 - Math.exp(-dt * 14)); }
  L.on = true; L.g.visible = true; L.raw = raw;
  const V = L.v, hs = Math.hypot(V.x, V.z) || 1e-3, floorT = (V.y + Math.sqrt(V.y * V.y + 19.6 * Math.max(0, p.y - BALL_R))) / 9.8;
  const end = ok && spot ? Math.min(floorT, Math.hypot(spot.x - p.x, spot.z - p.z) / hs) : floorT;
  // 光帶攤平在球路上：左右方向＝跟球路垂直的水平方向（固定不翻面）
  const rx = -V.z / hs, rz = V.x / hs, pos = L.ribbon.geometry.attributes.position, run = L.ribbon.geometry.attributes.aRun, C = camera.position;
  let px = p.x, py = p.y, pz = p.z, dist = 0, along = 0;
  for (let i = 0; i < L.N; i++) {
    const t = (end * i) / (L.N - 1), x = p.x + V.x * t, y = p.y + V.y * t - 4.9 * t * t, z = p.z + V.z * t;
    const cx = x - C.x, cy = y - C.y, cz = z - C.z, cd = Math.hypot(cx, cy, cz) || 1, w = clamp(0.01 + 0.026 * cd, 0.02, 0.2), dx = x - px, dy = y - py, dz = z - pz, ds = Math.hypot(dx, dy, dz), away = (dx * cx + dy * cy + dz * cz) / cd;
    dist += ds; along += Math.max(Math.sqrt(Math.max(0, ds * ds - away * away)), ds * 0.08) / w; px = x; py = y; pz = z;
    pos.setXYZ(i * 2, x - rx * w, y, z - rz * w); pos.setXYZ(i * 2 + 1, x + rx * w, y, z + rz * w);
    run.setXYZ(i * 2, along, dist, i / (L.N - 1)); run.setXYZ(i * 2 + 1, along, dist, i / (L.N - 1));
  }
  for (let i = 0; i < L.N * 2; i++) run.setX(i, run.getX(i) - along);   // 從終點往回算：頭晃一下，遠處的箭頭也不會跟著滑
  pos.needsUpdate = run.needsUpdate = true;
  L.ring.visible = !!(ok && spot); if (L.ring.visible) L.ring.position.set(spot.x, spot.y, spot.z);
  L.floor.visible = !ok; L.floor.position.set(p.x + V.x * floorT, 0.03, p.z + V.z * floorT);
}
// 每一格：箭頭往前流、光圈輕輕脈動、出現 0.1 秒／消失 0.25 秒
function vbManualSetPathFade() {
  const L = VB.setPath; if (!L || !L.g.visible) return;
  const dt = VB.dt || 1 / 60; L.t += dt; L.fade = clamp(L.fade + (L.on ? dt / 0.1 : -dt / 0.25), 0, 1);
  if (!L.on && L.fade <= 0) { L.g.visible = false; return; }
  const big = typeof setHoldBig === 'function' ? setHoldBig(L) : null, mint = big || L.mint, U = L.ribbon.material.uniforms; U.uTime.value = L.t; U.uFade.value = L.fade; U.uTail.value = 1 - L.mix; U.uColor.value.copy(L.gold).lerp(mint, L.mix);
  const k = 0.5 + 0.5 * Math.sin(L.t * 5); L.ring.material.color.copy(mint); L.ring.material.opacity = L.fade * (0.75 + 0.25 * k); L.ring.scale.setScalar((big ? 1.05 : 0.62) + 0.06 * k);
  L.floor.material.opacity = L.fade * (L.raw ? 0.95 : (1 - L.mix) * 0.55); L.floor.scale.setScalar(L.raw ? 2 : 1); L.floor.material.color.copy(L.raw ? mint : L.gold);
}
function vbSet(n, v = null, menu = false) {
  if (walk.setAim) vbManualSetCancel();
  if (walk.emote?.keyframes) return;
  if (VM.on && walk.hold) { toast('拿著球：到發球區按左鍵發球', 1400); return; }
  // 2 對 2：這一球是 AI 隊友舉（你接的、或球還在對面），按 1／2／3＝喊球
  if (VM.on && VM.host && !walk.hold && !skill.mode) {
    const P = VM.poss[0], mateSets = P ? P.setter !== vmMe() && P.stage < 2 : VM.touch.team !== 0 || VM.phase !== 'rally';
    const near = balls.some((b) => b.rest < 0.3 && b.m.position.distanceTo(camera.position) < 2.2);
    if (mateSets && !near && VM.team[0].some((id) => VM.ai.has(id))) {
      VM.call = { n, t: VM.t, v }; toast(`你喊：${v === 'flat' ? ['', '4 號位（平球）', '', '背（平球）'][n] : v === 'high3' ? '3 號位（高球）' : ['', '4 號位（高球）', '快攻！', '2 號位', '後排中間', '老3（右邊後排）', '', '後排 5 號位'][n]}`, 1300); vmShout(['', '4 號！', '快！', '2 號！', '後排！', '老3！', '', '後排五！'][n]); return;
    }
  }
  const self = !!(walk.hold || skill.mode);   // 自己拋起來舉（練習）：球要飛一下才回來，窗口長一點
  if (walk.hold || skill.mode) {   // 手上的球：先往上拋一點再舉（自己練習）
    if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; }
    const [fx, fz] = vbFwd(); releaseBall(new THREE.Vector3(fx * 0.25, 3.4, fz * 0.25)); vbMine(balls[balls.length - 1]); balls[balls.length - 1].mineT = 0;
  }
  // 舉球要抓時機：按下（轉盤選定）後 0.5 秒內球要到額頭前上方才舉得出去；太早按＝落空，要再按一次
  walk.setQ = { n, v, menu, t0: performance.now(), prev: null, win: self ? 1600 : 500 }; pose = 'set'; hands.visible = true;
}
// 手機縮圈：球要掉到手上時，球外面一個圈慢慢縮小，縮到貼著球（變金色）就放開舉球鍵。
//   12-15 改成 3D（以前畫在網頁上，第三人稱位置會錯，看起來空中有兩個圈）；縮到最後剛好是球的光圈大小
//   12-17 使用者「第一人稱的時候球上面縮時機的白圈都對不準球」：這裡在球移動之前跑（14-loop：updateWalk → 之後才 updateBalls、連線的球），圈永遠慢球一格（手機 30 格時快球差 20～40 cm）→ 畫的那一刻才照球當下的位置放
function vbSetTimeRing() {
  let m = vbSetTimeRing.m;
  if (!m) {
    m = vbSetTimeRing.m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), fxFlat({ color: '#ffffff', opacity: 0.9, depthTest: false }));
    m.renderOrder = 999; m.frustumCulled = false; m.userData.noInk = true; m.raycast = () => {}; scene.add(m);
    m.onBeforeRender = (r, sc, cam) => { let k = 1; if (m.userData.b) { const bm = m.userData.b.m, u = bm.userData; if (u.drawAt && u.drawF === frameNo) { m.position.copy(u.drawAt); k = u.drawK || 1; } else m.position.copy(bm.position); }   /* 12-17 使用者「時機圈沒有跟著球的光圈」：照這一格球畫的位置（連線平滑、拉到手上、貼地抬高），跟光圈同一個點 */ m.quaternion.copy(cam.quaternion); const d = m.position.distanceTo(cam.position), px = (2 * d * Math.tan((cam.fov || 60) * Math.PI / 360)) / Math.max(1, r.domElement.clientHeight || innerHeight); m.scale.setScalar(Math.max(TRAIL.haloR * 1.15 * k, 9 * px) + m.userData.r * px); m.updateMatrixWorld(true); };
  }
  const ok = walk.on && !walk.paused && !walk.air && !walk.hold && !walk.serve && !walk.jserve && !walk.dive && !(walk.setQ && walk.setQ.manual) && !(VM.on && roomSpectator()) && (walk.setAim || !VM.on || vmSecond());
  const near = ok ? vbManualSetBall() : null, R = vbSetReach(near?.b);
  m.visible = !!(near && near.t > -0.05 && near.t < 1.1 && near.dmin < R * 1.3); if (!m.visible) return;
  const t = Math.max(0, near.t); m.position.copy(near.b.m.position); m.userData.b = near.b; m.userData.r = 100 * clamp(t / 1.1, 0, 1);   // 半徑：最外面多 100 px，球到手上時 0
  m.material.color.set(t <= 0.18 ? '#FFC93C' : '#FFFFFF');
}
function vbSetStep() {
  vbSetLowStep();
  if (vbSetPhone()) { vbTightHop(); vbSetTimeRing(); }
  if (typeof setHoldStep === 'function') setHoldStep(VB.dt || 1 / 60);
  const sa = walk.setAim; if (sa && !sa.shot && !sa.hold && typeof vbSetRun4 === 'function') vbSetRun4(sa, (d) => { sa.snap = (sa.snap || 0) + d; });
  if (sa && sa.snap && !sa.shot) { const d = sa.snap * Math.min(1, (VB.dt || 1 / 60) * 8);   /* 12-16：轉慢一點（14→8），比較不像被拉走 */ walk.yaw += d; sa.snap = Math.abs(sa.snap - d) < 1e-3 ? 0 : sa.snap - d; }   // 手機按舉：慢慢轉向攻擊點（見 vbManualSetSnap）
  if (walk.setAim) vbManualSetHud();
  if (VB.setPath) vbManualSetPathFade();
  if (walk.setQ?.manual) { vbManualSetStep(); return; }
  const s = walk.setQ; if (!s) return;
  if (performance.now() - s.t0 > (s.win || 1600)) { walk.setQ = null; if (!walk.hold && !(walk.flash > 0)) { hands.visible = false; pose = 'hold'; } if (s.win < 1000) toast('舉早了：球還沒到（球快到額頭前上方才按）', 1300); return; }
  const cy = camera.position.y, R = VB_REACH.set * (VB.assist ? 1.2 : 1), [sfx, sfz] = vbFwd(), hx = walk.x + sfx * 0.3, hz = walk.z + sfz * 0.3; let best = null;
  const costOf = (q) => { const d = Math.hypot(q.x - hx, q.y - (cy + 0.3), q.z - hz); return d > R ? null : d; };   // 2026-11-23：舉球要球到額頭前上方的手（前 0.3 m、高 0.3 m）0.45 m 內才碰得到
  for (const b of balls) {
    if (b.rest > 0.3 || (b.mine && b.mineT && performance.now() - b.mineT < 400) || b.v.y > 2 || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue;
    const cost = costOf(b.m.position); if (cost == null) continue;
    if (!best || cost < best.cost) best = { b, cost, cn: costOf(vbNext(b)) };
  }
  if (!best) { s.prev = null; return; }
  if ((s.prev != null && best.cost > s.prev + 1e-3) || best.cn == null || best.cn >= best.cost - 1e-4 || best.b.m.position.y < cy - 0.4) { walk.setQ = null; const sq = clamp(1 - best.cost / 1.1, 0, 1); vbDoSet(best.b, s.n, sq, best.b.m.position.y - cy, s.v, s.menu); if (best.b.thirdReturn || typeof vbGradePop !== 'function') vbFx(best.b, sq); }
  else s.prev = best.cost;
}
// 三個攻擊點（球場座標）：前＝你面向的那一側（沿著網子）；面向網子正中間時，前＝左邊的 4 號位
// 攻擊點固定在球場上（面向網子時，左邊＝z 的 +sg 方向）：1＝4 號位（左前）、2＝快攻（中間）、3＝2 號位（右前）、4＝後排中間（離網 3.6 m）
// 飛行時間照舉球的人到攻擊點的距離算：快攻低而快、兩邊是高球
function vbSpot(ct, n, fromLx, fromLz, v = null) {
  const sg = Math.sign(ct.lx) || 1, sp = n === 2 && v === 'high3' ? { lx: sg * 1.0, lz: 0, y: 2.95 } : n === 2 ? { lx: sg * 0.7, lz: 0, y: 3.05 } : n === 1 ? { lx: sg * 1.0, lz: sg * 3.3, y: 2.95 } : n === 4 ? { lx: sg * 3.6, lz: 0, y: 3.0 } : n === 5 ? { lx: sg * 3.6, lz: -sg * 3.0, y: 3.0 } : n === 7 ? { lx: sg * 3.6, lz: sg * 3.0, y: 3.0 } : { lx: sg * 1.0, lz: -sg * 3.3, y: 2.95 };   // 7＝後排 5 號位（左邊後排，按 6）   // 5＝老3：右邊後排攻擊
  if(v === 'line3')sp.lx=sg*3;
  const d = Math.hypot(sp.lx - fromLx, sp.lz - fromLz);
  sp.T = n === 2 && v !== 'high3' ? clamp(0.22 + d * 0.05, 0.24, 0.4) : v === 'flat' ? clamp(0.58 + d * 0.05, 0.7, 0.95) : clamp(0.75 + d * 0.09, 0.95, 1.3);   // 快攻又低又快；平球（長攻、背）又平又快；高球最高點約 4～4.5 m
  sp.T *= sp.T < 0.45 ? 1.25 : sp.T < 0.98 ? 1.2 : sp.T < 1.4 ? 1.22 : 1.05;   // 舉球弧線拉高（跟 engine/ai.js 的 setArcT 同一組數字）：落點、高度不變，只拉長飛行時間
  return sp;
}
function vbSendSet(b, tx, tz, ty, T, n, who, cp, q = 0.9) {
  const p = cp || b.m.position.clone();
  b.spike = null;
  VB.setSpot = { x: tx, z: tz, until: performance.now() + (T / VB.ts) * 1000 + 1500, b }; b.setT = performance.now();
  b.thirdOver = true; vbLaunch(b, p, new THREE.Vector3((tx - p.x) / T, (ty - p.y) / T + 4.9 * T, (tz - p.z) / T), 'set', q, true);
  recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'set' });
  toast(b.thirdReturn ? '第三下：自動送回對面' : `${who}${['', '舉到 4 號位', '快攻（中間）', '舉到 2 號位', '舉到後排中間', '老3（右邊後排）', '3 號位高球', '後排 5 號位（左邊後排）'][n] || ''}：跑到黃圈、起跳、按左鍵`, 1800);
}
/* 12-25 使用者「有人說他舉快攻給 AI 他都來不及」（實測 2～5 人的場快攻鍵舉的球電腦打到 0～3%、6 對 6 一半）：以前沒有人先跳起來，球照樣 0.3 秒就飛到網前中間的固定點
   → 舉給哪個電腦隊友先選好：已經跳起來的照舊又低又快送到手上；還在地上的，球飛的時間照他要跑多遠算（剛好來得及助跑起跳） */
function vmQuickMate(mx, mz) {   // 球場座標；真人隊友正在打快攻（跳起來、或就在旁邊 1.8 m 內）→ null，照以前的舉法
  const team = vmTeamOf(vmMe()), sd = vmSide(team); let best = null;
  for (const id of VM.team[team] || []) {
    if (id === vmMe() || (VM.six && !vm6Front(id))) continue;
    const a = VM.ai.get(id), q = vmPosNow(id); if (!q) continue;   /* 12-26 連線時電腦的 a.x、a.z 停在開場那一點：真人舉快攻瞄到舊位置，電腦來不及 */
    if (!a) { const p = NET.peers?.get(id); if (p && p.pose !== 9 && ((p.y || 0) > 0.3 || Math.hypot(q.x - mx, q.z - mz) < 1.8)) return null; continue; }
    if (a.blk || a.pose === 9 || a.down > 0) continue;
    const air = a.y > 0.02 || a.vy > 0, d = Math.hypot(q.x - mx, q.z - mz), s = (air ? 10 : 0) + (VM.role[id] === 'MB' ? 3 : VM.role[id] === 'S' ? -3 : 0) - d; if (!best || s > best.s) best = { s, id, air, x: q.x, z: q.z };
  }
  return best && { id: best.id, air: best.air, ...vmQuickBall(mx, mz, best, sd, VB.ts) };
}
function vmQuickBall(mx, mz, q, sd, ts) {
  const d = Math.hypot(q.x - mx, q.z - mz);
  if (q.air) return { x: sd * clamp(Math.abs(q.x) - 0.1, 0.7, 2.5), z: q.z, y: 3.05, T: clamp(0.1 + d * 0.05, 0.15, 0.3) };   // 12-25：以前最遠只送到離網 1.4 m，攔中在 2～2.8 m 就起跳，球從他面前飛過去（兩成打不到）
  const side = q.z - mz, x = sd * clamp(Math.abs(mx), 0.9, 1.4), z = clamp(mz + (Math.sign(side) || 1) * clamp(Math.abs(side), 0.9, 2), -3.8, 3.8), run = Math.hypot(q.x - (x + sd * 0.55), q.z - z);
  return { x, z, y: 3.3, T: clamp((0.95 + run / 4.6) * ts, 0.75, 1.2) };   // 起跳到最高點約 0.45 秒＋助跑每秒 4.6 m＋一點餘裕（太趕他只能用墊的）；ts＝球速倍率（球飛得比時鐘慢，不乘會給太多時間、他衝過頭）
}
function vbDoSet(b, n, q = 0.9, hy = 0.3, v = null, menu = false) {
  if (vmRotSet() && (v === 'quick' || v === 'wheelQuick' || (n === 2 && !v))) v = 'high3';   // 輪轉模式沒有快攻
  const tutorialSet = { n, v: v || SET_DEF[n] || 'high', menu: !!menu, def: !v || v === SET_DEF[n] };
  const pep = vbPep(), q0 = q; let q1 = q, poor = false; b.setFault = null;   // q0＝還沒算離網多遠之前的品質（跳字寫原因用）
  if (pep && !menu) {   // 對碰：不管按 1～4，都舉給陪練（他會打你）
    const [hx, hz] = vbFwd(), hp = new THREE.Vector3(walk.x + hx * 0.28, camera.position.y + 0.3, walk.z + hz * 0.28), cp = b.m.position.clone().lerp(hp, 0.7), D = Math.hypot(pep.x - cp.x, pep.z - cp.z), T = clamp(0.9 + D * 0.1, 1.1, 1.6), e = (1 - q) * 1.6;
    const tx = pep.x + rkGauss() * e, tz = pep.z + rkGauss() * e;
    vbMine(b); pose = 'setPush'; hands.visible = true; walk.flash = 0.5; skill.dip = 0.05; b.spike = null; staPay('set');
    vbLaunch(b, cp, new THREE.Vector3((tx - cp.x) / T, (2.6 - cp.y) / T + 4.9 * T, (tz - cp.z) / T), 'set', q, true);
    tutEv('set', tutorialSet, b);
    recHit({ x: cp.x, y: cp.y, z: cp.z, v: b.v.length(), kind: 'set' }); toast('舉給陪練：他會打過來，準備接（V）', 1300); return;
  }
  const ct = vbCourt(); let tx, tz, ty = 2.95, T = 1.45;
  const [mlx, mlz] = VM.on ? vmL(walk.x, walk.z) : [0, 0];
  const save = VM.ext && vbExtMine() ? vmExtShot(vmBallL(b), vmSide(VM.ext.team), VM.ext.out) : null;   // 救標誌桿外側的球：不管選哪個號位，都從同一側的標誌桿外側送回來
  let mbq = null;   // 快攻：看快攻手在哪裡攻擊起跳（不是攔網）就舉到哪，4 m 內（含平拉）；連線的真人快攻手也算
  const qk = !save && VM.on && n === 2 && v !== 'high3' ? vmQuickMate(mlx, mlz) : null;
  if (!qk && !save && v !== 'wheelQuick' && VM.six && n === 2 && v !== 'high3') for (const id of VM.team[vmTeamOf(vmMe())]) {
    if (id === vmMe() || VM.role[id] !== 'MB' || !vm6Front(id)) continue;
    const a = VM.ai.get(id), p2 = a ? null : NET.peers.get(id), q = vmPosNow(id);
    const air = a ? !a.blk && a.pose !== 9 && (a.y > 0.02 || a.vy > 0) : !!p2 && (p2.y || 0) > 0.3;
    if (q && air && Math.abs(q.x) < 2.4 && Math.hypot(q.x - mlx, q.z - mlz) < 4) { mbq = { id, x: q.x, z: q.z, team: vmTeamOf(vmMe()) }; break; }
  }
  if (mbq) { const sd = vmSide(mbq.team); [tx, tz] = vmW(sd * clamp(Math.abs(mbq.x) - 0.1, 0.7, 1.4), mbq.z); ty = 3.05; T = clamp(0.1 + Math.hypot(mbq.x - mlx, mbq.z - mlz) * 0.05, 0.15, 0.3); }   // 6 對 6 快攻：攔中已經跳起來了，又低又快直接送到他手上
  let who = '';
  if (save) { [tx, tz] = vmW(save.x + rkGauss() * (1 - q) * 0.5, save.z + VM.ext.out * Math.abs(rkGauss()) * (1 - q) * 0.6); ty = save.y; T = save.T; n = 1; v = 'high'; who = '救回來・'; }
  else if (qk) { const e = qk.air ? 0 : (1 - q) * 0.5; [tx, tz] = vmW(qk.x + rkGauss() * e, qk.z + rkGauss() * e); ty = qk.y; T = qk.T; mbq = { id: qk.id }; }
  else if(v==='wheelQuick') {
    const team=VM.on ? vmTeamOf(vmMe()) : -1, full=VM.on && VM.team.every(ids=>ids.length===6);
    const ids=full ? VM.team[team].filter(id=>id!==vmMe() && vm6Front(id) && VM.role[id]!=='L') : [];
    const attackScore=id=>{const ai=VM.ai.get(id),peer=NET.peers?.get(id);if(ai?.blk || ai?.pose===9 || peer?.pose===9)return -100;return ((ai ? ai.y>0.02 || ai.vy>0 : (peer?.y||0)>.3)?10:0)+(VM.role[id]==='MB'?3:0);};
    ids.sort((a,b)=>attackScore(b)-attackScore(a));
    const id=ids.find(id=>attackScore(id)>-100 && vmPosNow(id)),target=id ? vmPosNow(id) : null;
    if(target){[tx,tz]=vmW(target.x,target.z);ty=3.05;T=clamp(.2+Math.hypot(target.x-mlx,target.z-mlz)*.045,.22,.55);mbq={id};}
    else{const [fx,fz]=vbFwd();tx=walk.x+fx*.28;tz=walk.z+fz*.28;ty=camera.position.y+.65;T=.3;}
    who=target?'跟隨攻擊手・':'額頭上方 A 快・';
  }
  else if (mbq) { /* 快攻已經處理 */ }
  else if (ct) {
    // 修正球：離網越遠越難舉準（品質打折、落點散），太遠就舉不了快攻
    const [lx, lz] = toLocalOf(ct.c, walk.x, walk.z), far = Math.max(0, Math.abs(lx) - 2.5);
    if (far > 0.5 && n === 2 && v !== 'high3') { n = 1; who = '離網太遠舉不了快攻，改'; } else if (far > 0.5) who = '修正球・';
    q *= 1 - clamp(far * 0.07, 0, 0.35); q1 = q;
    if (!walk.air) { const c = vbTightCap(vbSetTight(b.m.position)); if (q > c) { q = c; poor = true; } }   // 貼網站著舉不準（跟按住集氣那一套一樣）
    const sp = vbSpot(ct, n, lx, lz, v);
    if (v === 'flat') who += '平球・'; else if (v === 'high3') { who += ''; n = 6; const P3 = VM.host ? VM.poss[vmTeamOf(vmMe())] : null; if (P3) P3.td = true; }   // 6＝3 號位高球（提示文字）；AI 中間手打時間差
    [tx, tz] = toWorldOf(ct.c, sp.lx + (v==='line3'?0:rkGauss() * (1 - q) * 0.8), sp.lz + rkGauss() * (1 - q) * 1.4); T = sp.T + far * 0.05; ty = sp.y;
  } else { const [fx, fz] = vbFwd(), k = n === 1 ? 4 : n === 2 ? 1.2 : n === 4 ? -1.5 : -3; tx = walk.x + fx * k; tz = walk.z + fz * k; T = n === 2 ? 0.7 : 1.4; }
  const [hx, hz] = vbFwd(), hp = new THREE.Vector3(walk.x + hx * 0.28, camera.position.y + 0.3, walk.z + hz * 0.28), cp = b.m.position.clone().lerp(hp, 0.7);
  vbMine(b); pose = n === 3 ? 'setBack' : 'setPush'; hands.visible = true; walk.flash = 0.5; skill.dip = 0.05; staPay('set');
  if (ct && !menu && !save) { const sg = Math.sign(ct.lx) || 1, [ax, az] = toWorldOf(ct.c, 0, 0), [bx, bz] = toWorldOf(ct.c, 0, sg); walk.turn = { yaw: Math.atan2(-(bx - ax), -(bz - az)), t: 0.4 }; }   // 面向 4 號位
  // 時機沒抓好（球離額頭前上方那個點太遠）：兩手沒同時碰到＝連擊（球會轉）；球太低、在手上停太久＝持球——比賽中會被吹
  const pf = clamp((0.5 - q1) * 1.6, 0, 0.6) * (vbMyRole() === 'OPP' ? 0.3 : 1); b.setFault =   /* 舉對幫忙舉球：連擊、持球機率只剩三成 */ Math.random() < pf ? (hy < -0.3 ? 'held' : 'double') : null;
  b.setTo = mbq && mbq.id ? mbq.id : null;   /* 快攻給誰：跟著擊球資料送給裁判 */
  vbSendSet(b, tx, tz, ty, T, n, who, cp, q);
  if (!b.thirdReturn && typeof vbGradePop === 'function') vbSetPop(b, save ? '從標誌桿外側救回來' : mbq ? '快攻' : VB_SET_NAME[n] || '舉球', q, poor ? '貼網要跳起來舉' : q < q0 * 0.85 ? '離網太遠' : hy < -0.3 ? '太晚' : '離球太遠');   /* 12-17 舉球跳字 */
  if (VM.on) { const sn = VM.setNo || 1, x = MREC.local.sets[sn] || (MREC.local.sets[sn] = { n: 0, f: 0 }); x.n++; if (b.setFault) x.f++; }   // WEB-010 戰績：這一局舉了幾球、有沒有連擊持球
  tutEv('set', { ...tutorialSet, n: n === 6 ? tutorialSet.n : n }, b);
  VB.setN = mbq ? 2 : n;   // 舉到哪個號位（決定誰打）
  if (b.setFault) toast(b.setFault === 'held' ? '持球！球太低、在手上停太久（比賽會被吹）' : '連擊！兩手沒同時碰到，球在轉（比賽會被吹）', 1800);
  vmOnTouch(b, vmMe(), 'set');
  if (VM.on && VM.host && VM.six) { const t = vmTeamOf(vmMe()), P2 = VM.poss[t], id = P2 && P2.stage === 2 ? (mbq?.id || vm6AttackerByCall(t, VB.setN, vmMe())) : null; if (id) P2.attacker = id; }   // 舉給誰就是誰打
}
// 別人舉過來的球：算出它經過 2.95 m 的地方，標成攻擊點
function vbMarkSet(b) {
  /* 1/2 第一下用上手接，連線送來的也叫「舉」（自己這台有分，只有第二下才標）：不是要扣的，不標攻擊點，照一般傳球畫落點圈。只清自己隊的：對面第一下就舉快攻要留著，不然「接」會提早亮（vbSentNow）。
     我碰的：第一下是別人＝我這是第二下、裁判還沒回，照標；第一下是我＝裁判回覆了（看是誰碰的，不看過了多久：網路快的 10 毫秒就回） */
  const T = VM.on && !VM.host && b.wireRemote && VM.tc; if (T && T[1] === 1 && T[0] === vmTeamOf(vmMe()) && !(b.mine && T[2] !== vmMe())) { b.setT = null; VB.setSpot = null; return; }
  b.setT = performance.now(); const pr = vbPredict(b.m.position, b.v, 2.9);
  if (VM.on && vbSentOver(b, pr)) { b.sentT = b.setT; VB.setSpot = null; return; }   // 送過網的球不是舉給人扣的：不標攻擊點，當成要接的球
  if (VM.on && pr) { const s = vmSide(vmTeamOf(vmMe())), [x, z] = vmL(pr.x, pr.z), f = vbPredict(b.m.position, b.v, BALL_R); if (x * s < 0 && vbSetSide(b) === s && f && vmL(f.x, f.z)[0] * s > -2.5) [pr.x, pr.z] = vmW(s * 0.3, z); }   // 自己隊舉得貼網、飄過網一點（落在對面 2.5 公尺內，不是送過去的）還能扣：攻擊點放在網子這一邊，圈、提示、手機「扣」才會有
  if (pr) VB.setSpot = { x: pr.x, z: pr.z, until: performance.now() + pr.t * 1000 + 1500, b }; else if (VM.on) VB.setSpot = null;   // 太平、到不了扣球高度：上一次舉球的攻擊點也不能留著
}
/* 1/1 使用者「第三球送嗆的接球圓圈提示有時候會變扣球點提示 會踩錯距離接不到」：對面真人用上手把第三球送過來，也被當成舉給我們扣的球（黃圈、準備起跳、鏡頭、按鍵都是）。
   誰碰的看碰球的人是哪一隊：連線收到消息時球已經往前飛了一段，可能過網了，不能看球在哪一邊。收不到是誰（跟自己房間的電腦打）才看球在哪一邊
   對面碰的：攻擊點在我們這邊，或會掉進我們這邊 1.5 公尺以上＝送過來的；自己隊舉得貼網、稍微飄過網還是可以扣，
   快攻照球路算會多飛過網 0.5～0.8 公尺（電腦互打量的），所以自己隊的要過 1.2 公尺才算 */
function vbSetSide(b) {
  /* 這顆是哪一邊舉的 */
  const e = !VM.host && b.wireRemote && b.wireFrame ? b.wireFrame.event : null, t = vmTeamOf(b.mine ? vmMe() : e && e.kind === 'set' ? e.actor : null), p = b.m.position; return t >= 0 ? vmSide(t) : Math.sign(vmL(p.x, p.z)[0]) || 1;
}
function vbSentOver(b, pr) {
  const p = b.m.position, s = vbSetSide(b), over = (q) => (q ? -s * vmL(q.x, q.z)[0] : -9);   // 過網幾公尺
  return s === vmSide(vmTeamOf(vmMe())) ? over(pr) > 1.2 : over(pr) > 0 || over(vbPredict(p, b.v, BALL_R)) > 1.5;
}
/* 1/2 送過來的球什麼時候才算「要你接」：對面已經是第三下（一定要送過來），或球已經到我們這邊。
   6 對 6 對面第二下舉快攻又低又平，照球路算也會飛過網，但馬上有人要扣：這時只畫圈，接球鍵不亮、按住接球不帶人跑。
   真人第一、二下就送深的（照球路落在離網 5 公尺以後；電腦快攻最深 2.9 公尺）也直接能接。真人離網遠舉的快攻也會算得很深，所以對面網前有人跳起來要扣、或剛出手 0.15 秒內（他正要跳）先不算 */
function vbSentNow(b, c, sg) {
  const T = vmTouchNow() || {}, p = vbTruePos(b), foe = 1 - vmTeamOf(vmMe()); if (T.team === foe && T.n >= 3 && !T.serve || Math.sign(toLocalOf(c, p.x, p.z)[0]) === sg) return true;
  const f = performance.now() - b.setT > 150 && vbPredict(p, b.v, BALL_R); return !!f && (toLocalOf(c, f.x, f.z)[0] * sg > 5 || T.n === 1 && !vbFoeUp(foe, T.last, 1)) && !vbFoeUp(foe, T.last);
}
function vbFoeUp(team, setter, near) {   // 對面有人在網前跳起來要扣（攔網、舉球的人自己跳不算）；near＝有人站在網前就算
  return (VM.team[team] || []).some((id) => {
    if (id === setter) return false; const a = VM.ai.get(id), p = a ? null : NET.peers.get(id), q = a || p ? vmPosNow(id) : null;
    return !!q && Math.abs(q.x) < 3.5 && (near || (a ? !a.blk && a.pose !== 9 && (a.y > 0.02 || a.vy > 0) : p.pose !== 9 && (p.y || 0) > 0.1));
  });
}
// ---- 攔網（B 起跳）：手在網子上方往前伸，球穿過手的位置就攔下來；只擦到邊＝撐球，球留在自己這邊
// 攔網的雙手跟著滑鼠往左右移，但有速度上限（每秒 1.6 m）：一次跳起來大概只來得及往一邊移一次，不能左右來回掃
function vbBlockHands(dt) {
  if (!(walk.air && walk.air.block)) return;
  const d = (walk.blkAim || 0) - (walk.blkShift || 0), m = 1.6 * dt;
  walk.blkShift = (walk.blkShift || 0) + clamp(d, -m, m);
}
// 12-11 使用者「攻擊太強、攔網太弱，攔網範圍大一點」：手寬 0.45 → 0.55、手頂多 10 cm（玩家、電腦、台北伺服器同一組數字；道具平底鍋照舊）
const BLK_HW = 0.55, BLK_UP = 0.1;
function vbBlockTest(b, h) {
  const BLOCK_HALF = funPanK() > 1 ? 0.45 * funPanK() : BLK_HW;   /* 道具模式平底鍋：攔網變寬 */   // 攔網雙手中心往左右各算多寬（2026-11-19 使用者：寬一點點，0.62 → 0.72）
  if (b.langzi && VM.on) return; /* WEB-022 裝飾球不觸發攔網。 */
  if (!walk.air || !walk.air.block || (b.mine && performance.now() - b.mineT < 300)) return;
  const ct = vbCourt(); if (!ct || Math.abs(ct.lx) > (funPanK() > 1 ? 2 : 1.3)) return;   /* 平底鍋：離網 2 m 內都擋得到（12-10 使用者：遮的面積不夠大） */
  const sg = Math.sign(ct.lx) || 1, p = b.m.position, [lx, lz] = toLocalOf(ct.c, p.x, p.z), [l0] = toLocalOf(ct.c, p.x - b.v.x * h, p.z - b.v.z * h), plane = sg * (funPanK() > 1 ? Math.max(0.12, Math.abs(ct.lx) - 0.45) : 0.12);   /* 平底鍋離網遠：在鍋子的位置（人前面 0.45 m）擋，球不會在網子那邊憑空彈回 */
  if (!((l0 - plane) * (lx - plane) <= 0 && (lx - l0) * sg > 0)) return;
  const sh = walk.blkShift || 0, [, hz] = toLocalOf(ct.c, walk.x + Math.cos(walk.yaw) * sh, walk.z - Math.sin(walk.yaw) * sh), off = Math.abs(lz - hz), cy = camera.position.y;   // 雙手的中心：跟著滑鼠往左右移
  const top = cy + 0.95 + BLK_UP, netH = NETS[state.net].h;
  if (off > BLOCK_HALF + BALL_R || p.y > top + BALL_R || p.y < Math.min(cy + 0.2, netH - 0.05)) return;   // 從手上面過去＝被打過手（攻擊手跳得比你高、或你跳早跳晚了）；2026-12-01：以前低於眼睛上方 20 cm（跳最高時約 2.85 m）就不算，AI 的扣球多半在 2.7～2.9 m 過網，會直接穿過手臂 → 跟 AI 攔網一樣，網子上緣以上碰到手臂就算
  const vinK = Math.round(b.v.length() * 3.6), r = (ct.c.rot * Math.PI) / 180, pow = clamp((b.v.length() - 8) / 18, 0, 1), low = clamp((top - p.y) / Math.max(0.3, top - netH), 0, 1);
  let kind = vbBlockOutcome(off * 0.75 / BLOCK_HALF, low, pow, 0.8); if (typeof blktKind === 'function') kind = blktKind(b, kind);   // 你的手寬 BLOCK_HALF：換算成 0.75 m 的比例
  const word = vbBlockApply(b, kind, lx, lz, hz, plane, sg, Math.sin(r), Math.cos(r), Math.cos(r), -Math.sin(r), pow, funPanK() > 1); if (word === PAN_WORD) kind = 'pan';   /* 平底鍋：球彈回去、不穿過鍋子 */
  tutEv('block', { kind, aim: walk.blkAim || 0 }, b);
  vbImpact(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7)); if (kind === 'stuff') vbHitStop(b, 1);   /* 12-11 擊中停頓：自己攔死才停 */ vbBlockFx(p.clone(), word === '碰手了！' ? 'touch' : BLK_FX[kind], true);
  if (kind !== 'soft') toast({ stuff: '攔網成功！', through: '被打穿了', top: '球擦過指尖彈大了', pan: PAN_WORD }[kind] || (word === '打手出界！' ? '被打手出界了' : '碰到手了（球留在你這邊）'), 1500);
  b.spike = null; vbMine(b); b.blkT = performance.now();
  /* 12-17 使用者：攔死「Monster Block !」、第二行擋下的球速；12-23：碰到＝One Touch !、打手出界＝Touch Out、被打穿＝打穿（後兩種沒擋下來，只寫球速）；使用者「不要驚嘆號」 */
  if (kind !== 'pan' && typeof vbPop === 'function') { const w = VB_BLOCK_WORD[word === '碰手了！' ? 'touch' : kind]; vbPop(w || 'One Touch', `${!w || kind === 'stuff' ? '擋下 ' : ''}<b class="sp-k">${vinK}</b><small>km/h</small>`, p.clone(), vinK); }
  if (NET.on) netBallHit(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7));
  vmOnTouch(b, vmMe(), 'block');
  recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'block' });
}
// ---- 接球微輔助：球會落在你這邊、3.5 m 以內時，身體輕輕被帶到落點後面（球在身體前方）
// WEB-023：別人（真人、加入者看到的 AI）的球鞋聲——照畫面上的移動判斷急停、急轉、起跑，規則跟本機 AI 一樣，不送任何訊息
function sqFromMotion(o, x, z, y, dt) {
  const S = o._sq || (o._sq = { x, z, vx: 0, vz: 0, pvx: 0, pvz: 0, t: 0 }), d = Math.max(dt, 1e-3);
  const jump = Math.hypot(x - S.x, z - S.z) > 1.5;   /* 瞬移（剛進來、校正跳很遠）不算 */
  const kv = Math.min(1, dt * 12), vx = jump ? 0 : (x - S.x) / d, vz = jump ? 0 : (z - S.z) / d;
  S.vx += (vx - S.vx) * kv; S.vz += (vz - S.vz) * kv; S.x = x; S.z = z;
  const ps = Math.hypot(S.pvx, S.pvz), cs = Math.hypot(S.vx, S.vz), cosA = ps > 0.1 && cs > 0.1 ? (S.pvx * S.vx + S.pvz * S.vz) / (ps * cs) : 1, now = performance.now();
  if (!jump && (y || 0) <= 0.02 && ((ps > 2 && (cs < ps * 0.55 || cosA < 0.6)) || (ps < 1 && cs > 3.2)) && now - S.t > 500) { S.t = now; sfx('squeak', 0.6 + fxRandom() * 0.3, new THREE.Vector3(x, 0.05, z)); }
  const kf = Math.min(1, dt * 4); S.pvx += (S.vx - S.pvx) * kf; S.pvz += (S.vz - S.pvz) * kf;
}
// WEB-023：別人負責的球在我這邊先落地 → 停在落點等他回報（收到就照回報走；0.5 秒沒回報就照我這邊的結果彈起來）。回傳 true＝這一格還在等
function ballWaitFloor(b) {
  if (b.floorReport || !b.room || NET.ownBall || performance.now() - b.waitFloor.t > 500) {
    if (BALL_OPEN.sand && !BALL_OPEN.wet) { if (!b.sink) ballSandLand(b, Math.abs(b.waitFloor.v.y), [b.waitFloor.v.x, b.waitFloor.v.z]); }
    else if (!b.floorReport && b.room && !NET.ownBall) { const v0 = b.waitFloor.v; if (BALL_OPEN.wet) b.v.set(v0.x * 0.25, wetBounce(-v0.y), v0.z * 0.25); else b.v.set(v0.x * 0.88, Math.max(0, -v0.y * 0.62), v0.z * 0.88); if (b.v.y < 0.5) b.v.y = 0; }
    b.waitFloor = null; return false;
  }
  return true;
}
// WEB-023：球正在被網路校正時（b.err 還沒拉完），預測要用「拉完之後」的位置，不然落點會跳、提示一下有一下沒有
function vbTruePos(b) { return b.err ? b.m.position.clone().add(b.err) : b.m.position; }
/* 12-29 使用者「落點圈都畫」（跟企聯打，扣過來的球常常沒有圈）：對面碰過、會落在我方半場的球，離多遠、人跳在空中都畫圈。
   3.5 公尺外、人在空中的只畫圈（VB.land）：不亮接球鍵、不提示、不帶人跑；3.5 公尺內照舊（VB.target） */
function vbFoeBall(b) {   // （自動檢查只抽出 vbAssist 來跑時沒有這個函式）
  if (!VM.on || VM.phase !== 'rally' || b !== VM.ball) return false;
  const me = vmTeamOf(vmMe()), T = vmTouchNow() || {}; return me >= 0 && T.team === 1 - me && !T.blk;
}
/* 12-18 使用者：「一傳接起來 就不見了」「站哪裡的不用吧 但是球要有落點圈 就是隊友接到哪 跟對發打過來的意思一樣」：
   隊友一傳（我們這隊第一下、不是自己碰的）也畫白色落點圈；不把人帶過去（12-17 拿掉的藍圈是舉球員要站的位置，這裡只畫球掉到地上的地方） */
/* 12-29 使用者「還是會沒有球落點的問題」：以前只看隊友的第一下。現在自己接起來的（以前整段沒有圈）、第二下用接的、第二下沒舉好的，掉在自己半場都畫；
   舉得好、有人會去扣的照舊不畫（給你的有黃圈），第三下、發球、打過去的也不畫（救不了或不用救） */
function vbMatePass(b) {   // （自動檢查只抽出 vbAssist 來跑時沒有這個函式，上面用 typeof 擋）
  if (!VM.on || VM.phase !== 'rally' || b !== VM.ball || /^(serve|spike|tip|hit)$/.test(b.lk || '')) return false;
  const me = vmTeamOf(vmMe()), T = vmTouchNow() || {}, wait = !!b.mine && (T.last !== vmMe() || !!T.blk && b.lk !== 'block');   // wait＝自己剛碰到，連線的紀錄還沒到
  if (me < 0 || T.serve && !wait || T.team !== me && !wait) return false;
  const n = T.team !== me || T.serve ? 1 : T.n + (wait ? 1 : 0); return n === 1 || n === 2 && (b.lk !== 'set' || vbSetOff(b));
}
// 沒舉好：掉到 2.5 公尺以下還沒有人扣，或一舉出去就看得出舉到標誌桿外、沒有隊友趕得到（電腦互打 400 顆有人扣的舉球，沒有一顆掉到 2.3 公尺以下才扣）
function vbSetOff(b) {
  if (b.v.y < 0 && b.m.position.y < 2.5) return true;
  if (b.offT !== b.setT) {
    b.offT = b.setT; const s = vbPredict(vbTruePos(b), b.v, 2.6, b), by = b.mine ? vmMe() : (vmTouchNow() || {}).last, [x, z] = s ? vmL(s.x, s.z) : [0, 0];
    b.off = !s || Math.abs(z) > 5.2 || !VM.team[vmTeamOf(vmMe())].some((id) => { const q = id !== by && vmPosNow(id); return q && Math.hypot(q.x - x, q.z - z) < 1.2 + 3.2 * s.t; });
  }
  return b.off;
}
/* 12-18 使用者（手機）：「一傳到舉球中間沒有落點圈」→ 練習模式的拋球（自己拋起來要舉的球、專項舉球陪練傳過來的球）以前有藍色站位圈，12-17 藍圈拿掉後什麼都沒有 → 也畫白色落點圈。
   隊友一傳、練習拋球這兩種只畫圈（VB.land）：不放進 VB.target，所以不會亮「接球」鍵、不會提示按住接球、也不把人帶過去（這球是要舉的） */
/* 12-24 使用者「剛發現多個練習模式都沒有落點圈」：以前只有舉球挑戰有圈，接發球、跑動舉球、接球挑戰、自己墊起來的球都沒有 → 只要是飛過來要你碰的球都畫，一樣只畫圈（VB.land）。
   不傳球＝這種練習有沒有要碰的球；傳球＝這一顆要不要畫（還沒碰到、還沒落地）。攻擊有黃圈、發球有瞄準圈、攔網不用接 → 不在表裡。以後加新的練習：會飛過來的就加進這張表 */
/* 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：練習裡要「接」的球（接發球、接扣球、陪練打來的、自己墊起來的）跟比賽一樣，按住接球會跑過去、接球鍵會亮；要「舉」的（舉球練習、自己拋起來的）照舊只畫圈 */
const DRILL_RECV = ['srecv', 'defense'], vbFeedRecv = (b) => (TUT_COACH.drill ? DRILL_RECV.includes(TUT_COACH.drill.mode) : !!VB.npc || b.lk === 'bump');
const DRILL_FEED = { set: 'bump', fset: 'bump', srecv: '', defense: 'spike' };   // 練習代號 → 飛過來時這顆球最後一下是什麼（發球沒有記號）
function vbDrillFeed(b) {
  const D = TUT_COACH.drill, k = D && DRILL_FEED[D.mode]; if (k === undefined) return false;
  return !b || (b === TUT_COACH.ball && !TUT_COACH.settled && !b.mine && !b.floorHit && (b.lk || '') === k);
}
/* only＝撲出去、倒在地上、舉球轉盤開著：只更新落點圈（以前這段時間完全沒算，圈停在舊的地方或整段沒有），不當成要接的球 */
function vbAssist(inputMag, dt, only = false) {
  VB.target = null; VB.land = null;
  const drill = !!TUT_COACH.drill, prac = !VM.on && !VB.npc && !TUT_COACH.id;   // prac＝自由練習的自己玩（沒開陪練）
  if ((drill && !vbDrillFeed()) || TUT_COACH.id === 'block' || (TUT_COACH.id === 'recv' && TUT_COACH.index === 0)) return null;
  if (walk.hold || walk.sit) return null;
  /* 比賽中：追球追到場外、踩過中線，也照自己隊的半場算（以前離場太遠就整個沒有圈） */
  const mt = VM.on && VM.c && typeof vmSide === 'function' ? vmTeamOf(vmMe()) : -1, ct = mt >= 0 ? { c: VM.c, lx: vmSide(mt) } : vbCourt(); if (!ct) return null;
  const sg = Math.sign(ct.lx) || 1, hold = typeof vbRcvHold === 'function' && vbRcvHold(), aM = VB.assistM > 0 ? VB.assistM : 0; let best = null, land = null;
  for (const b of balls) {
    /* 12-07 使用者：攔網 touch 過的球沒有落點提示、很難抓去哪接 → 攔網碰過的球（自己攔到的也算，攔網不算一次觸球）整個半場都提示，不自動帶身體 */
    /* 12-14 使用者：TOUCH OUT 的球都沒有落點 → 舉球後 4 秒內不畫的規則也擋到攔網碰過的球（舉球到攔網不到 2 秒）；最後一下是攔網就照畫，攔完又舉起來的照舊不畫。自己攔完還在空中也先畫出來 */
    const blk = b.lk === 'block' || (b.blkT && !(VM.on && b.wireRemote) /* 1/2 連線：換人碰了不會把 blkT 清掉，只看最後一下是不是攔網；不然隊友防起來的球也叫我接 */ && performance.now() - b.blkT < 5000 && !(b.setT > b.blkT)), mate = !blk && typeof vbMatePass === 'function' && vbMatePass(b),
      feed = drill ? vbDrillFeed(b) : !blk && VB.npc ? !!b.lkNpc && !b.mine && !b.floorHit && b.lk !== 'set' /* 陪練對碰打過來、墊過來的（舉給你的有黃圈） */ : !blk && prac && (b.selfToss && !b.lk || b.lk === 'bump' && (!b.mine || !b.floorHit)), far = blk || mate || feed, foe = !far && typeof vbFoeBall === 'function' && vbFoeBall(b);
    if (drill && !feed) continue;
    let just = false;   // 照以前的規則不會有圈的：對面打過來的改成只畫圈
    if (b.rest > 0.3 || (VM.on && (b.floorHit || b.wireDown && vbSkid(b))) /* 已經落地（連線時自己畫面上碰地、還在等判分也算）：不要再畫彈起來的落點 */ || ((just = !far && (b.mine || walk.air || (b.setT && !(b.sentT === b.setT && vbSentNow(b, ct.c, sg)) /* 送過來的照接球算 */ && (b.lk === 'set' || !b.lk) && performance.now() - b.setT < 4000))) && !foe)) continue;   /* 12-15：只擋「剛舉起來還沒人扣」的球；以前舉球後 4 秒內全擋，比賽裡對面的扣球都沒有圈 */
    const bp = vbTruePos(b), keep = VB.target && VB.target.b === b, [cl] = toLocalOf(ct.c, bp.x, bp.z); if (Math.sign(cl) !== sg) b.oppT = performance.now();   /* keep：已經在提示的球，門檻放寬一點才消失（不會在邊界閃） */
    if (!far && performance.now() - (b.oppT || 0) > (keep ? 3500 : 2500)) { if (!foe) continue; just = true; }
    let pr = vbPredict(bp, b.v, 0.8, b); if (!pr && (mate || foe)) { pr = vbPredict(bp, b.v, BALL_R, b); just = true; }   /* 彈得很低、到不了腰高的球 */
    if (!pr || pr.t > (far || foe ? 5 : keep ? 4.2 : 3.5)) continue;
    const dr = VM.on && b.wirePath && b === VM.ball && typeof vbDropAt === 'function' ? vbDropAt(b) : null;   // 連線：會不會掛網跟落點圈同一個答案，不會過網那一瞬間亮一下「接」
    if (dr ? dr.net : vbNetStop(ct.c, bp, b, pr)) { if (!mate) continue; if (dr) pr = { t: pr.t, x: dr.x, z: dr.z, at: true }; else { const [l0, z0] = toLocalOf(ct.c, bp.x, bp.z), [l1, z1] = toLocalOf(ct.c, pr.x, pr.z), f = l0 / (l0 - l1), [x, z] = toWorldOf(ct.c, sg * 0.35, z0 + (z1 - z0) * f); pr = { t: pr.t, x, z, at: true }; } }   /* 自己隊接去撞網的：會沿著網子掉下來，圈畫在網子底下 */
    const [lx] = toLocalOf(ct.c, pr.x, pr.z); if (Math.sign(lx) !== sg || (just && b.lk === 'set' && Math.abs(lx) < 0.5) /* 對面貼網舉的，還沒真的要過來 */) continue;
    const d = Math.hypot(pr.x - walk.x, pr.z - walk.z), fl = vbPredict(bp, b.v, BALL_R, b) || pr;
    if (Math.min(d, Math.hypot(fl.x - walk.x, fl.z - walk.z)) > Math.max(hold ? aM + (keep ? 0.8 : 0) : 0, far ? 14 : keep ? 4.3 : 3.5) || pr.t > (far ? 5 : keep ? 4.2 : 3.5)) { if (!foe && !mate) continue; just = true; }   /* 12-22 按住接球時，自動跑的距離（設定 3～10 m）內的球也算 */   /* 12-15：平的重扣，腰高那點和落地差 2 m 多，站在圈旁邊也要看得到 */
    const c = { ...pr, b, d, fast: b.v.length() > 14 };
    if (mate || just || (feed && (!vbFeedRecv(b) || walk.air || d > Math.max(hold ? aM : 0, 3.5)))) {   /* 練習：跟比賽一樣的距離內才算「要你接」，遠的只畫圈 */
      if (!land || pr.t < land.t) land = c; } else if (!best || pr.t < best.t) best = c;
  }
  VB.target = only ? null : best; VB.land = only ? best || land : best ? null : land;
  return !only && typeof vbRcvRun === 'function' ? vbRcvRun(best, inputMag, dt) : null;   // （自動檢查只抽出 vbAssist 時沒有 vbRcvRun）
}
/* 12-22 接球輔助改版（使用者：「無論老手新手都可以開 又不會覺得視角或是人物位移一直被強拉」；選「預設 5 公尺」「舊的輔助拿掉」；規格 競品研究/規格_接球輔助.md）
   - 只有按住接球（電腦 V、手機接球鈕）才自動跑到落點；落點在設定距離（VB.assistM：手機固定 5 m；電腦預設關、打開也是 5 m）內才跑。舊的「沒按也每秒 1.3 m 帶過去、推方向只減半」拿掉。
   - 這一球推過方向超過 3 成＝整球聽玩家的，放開也不再接手；換一球才重算（VB.rcv 跟著 VB.target 的球）。
   - 只移動身體、不轉鏡頭；0.15 秒加到跑速、最後 0.5 m 慢慢減速；跑速＝一般跑步 2.6 m/s（自己衝刺 4.9 比較快）。
   - 球 0.5 秒內到：最多再多滑 0.5 m 對準前臂平台。接得好不好照舊看手臂角度和時機。
   - 接球時機（手臂抬起角度）從跑到位（離平台 25 cm 內）才開始算，不是從按下（使用者 12-22 選） */
function vbRcvHold() { return !!(walk.recv && walk.recv.hold && !walk.recv.dive) && !walk.air && !walk.dive && !(walk.down > 0); }
const RCV_RUN = 2.6;
function vbRcvRun(best, inputMag, dt) {
  if (!best || (VB.rcv && (VB.rcv.b !== best.b || VB.rcv.k !== best.b.mineT))) VB.rcv = null;   /* 自己連續墊同一顆球：每碰一次重算 */
  if (!best) return null;
  const st = VB.rcv || (VB.rcv = { b: best.b, k: best.b.mineT, own: false, go: false, v: [0, 0], ex: 0 }), hold = vbRcvHold();
  const ph = typeof phHelpOn === 'function' && phHelpOn(); if (!ph && hold && inputMag > 0.3) st.own = true;   // 電腦推方向超過 3 成：這一球都聽玩家的；手機看往哪推（11-y-z-run-help.js）
  const stop = () => { st.v = [0, 0]; st.on = false; return null; };
  if (!hold || (st.own && !ph) || !(VB.assistM > 0)) return stop();
  if (!st.go && best.d > VB.assistM) return stop();   // 起跑前才看距離；跑起來之後落點微動不會突然停
  const [fx, fz] = vbFwd(), pr2 = vbPredict(vbTruePos(best.b), best.b.v, vbRecvHy(), best.b) || best, sx = pr2.x - fx * RECV_PLAT.fwd, sz = pr2.z - fz * RECV_PLAT.fwd, dx = sx - walk.x, dz = sz - walk.z, d = Math.hypot(dx, dz);   /* 球到前臂平台那個高度時，落在平台上 */
  dt = Math.min(0.05, Math.max(0.001, dt || 1 / 60)); if (ph) { st.run = phHelp(st, { b: best.b, dx, dz, t: pr2.t, slack: 0.5, dt }); if (!st.run) return stop(); }
  st.go = true; VB.stand = { b: best.b, x: sx, z: sz, t: performance.now() };   /* 正在帶你跑：落點圈滑到要站的地方（vbRings） */
  if (d <= 0.25 || pr2.t <= 0.32) st.at = true; else if (!st.at && walk.recv) walk.recv.up = performance.now();   /* 使用者 12-22 選「跑到位才開始算」：自動跑的路上手臂先不抬，跑到球下面才開始算接球時機（vbRecvArmDeg 從 recv.up 算）；到位後一直等照樣會抬太平；還沒到位但球 0.32 秒內就到（按下到最好角度要 0.32 秒）也開始算，免得碰球時手臂還很斜 */
  const run = st.run || RCV_RUN; let want = d < 0.04 ? 0 : run * Math.min(1, d / Math.max(0.5, run * 0.18)), slide = false;   // 最後 0.5 m 慢慢減速
  if (d >= 0.04 && pr2.t < 0.5 && st.ex < 0.5) { const fast = Math.min(d / Math.max(0.08, pr2.t), want + (0.5 - st.ex) / dt); if (fast > want) { st.ex += (fast - want) * dt; want = fast; slide = true; } }   // 球快到了：最多多滑 0.5 m（滑步起得快一點）
  if (want > d / dt) want = d / dt;   // 不衝過頭
  const tx = d > 1e-6 ? (dx / d) * want : 0, tz = d > 1e-6 ? (dz / d) * want : 0, ax = tx - st.v[0], az = tz - st.v[1], am = Math.hypot(ax, az), lim = (run / 0.15) * (slide ? 3 : 1) * dt;   // 0.15 秒加到跑速
  if (am > lim) { st.v[0] += (ax / am) * lim; st.v[1] += (az / am) * lim; } else st.v = [tx, tz];
  if (ph) return Object.assign([st.v[0], st.v[1]], { only: true });
  return Math.hypot(st.v[0], st.v[1]) < 0.01 ? null : [st.v[0], st.v[1]];
}
// ---- 視角輔助：球朝你來時鏡頭輕輕轉向球；等舉球時只幫你抬頭看球，左右留給你瞄準；剛動過滑鼠就不幫
/* 輪到我舉這一球：自己這台算的看 VM.poss，連線場沒有 VM.poss → 用同步來的舉球員和第幾下（12-29 查到連線場鏡頭不會幫忙看球） */
function vmMySet() {
  const t = vmTeamOf(vmMe()); if (t < 0) return false;
  if (VM.host) { const P = VM.poss[t]; return !!P && P.setter === vmMe() && P.stage === 1; }
  return VM.phase === 'rally' && VM.remoteSetters?.[t] === vmMe() && !!VM.tc && VM.tc[0] === t && VM.tc[1] === 1;
}
function vbCamAssist(dt) {
  if (typeof pfCam === 'function' && pfCam()) return pfBody(dt);
  if (typeof HG !== 'undefined' && HG.on) return;   /* 正走去下一球的位置：方向 11-y-z-home-walk.js 在管 */
  if (typeof okCam === 'function' && okCam()) return;   /* 遠鏡頭：身體方向由 okStep 管 */
  if (typeof setRawTurn === 'function' && setRawTurn(dt)) return;   // 沒有輔助那一種：跑到了先面向左邊（11-y-z-set-raw.js）
  if (SETM.m || walk.setAim || walk.setQ?.manual) return;
  if (!VBSettings.values.cameraAssist) return;
  if (performance.now() - (walk.lookT || 0) < 700 || walk.air || SETM.m || (walk.recv && !walk.recv.hold) || walk.swing || walk.charge || walk.srvC || performance.now() < (walk.contactUntil || 0)) return;
  if (balls.some(b => b.rest < 0.3 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) < 1.5)) return;
  if (VM.on && (VM.phase !== 'rally' || VM.ball?.floorHit)) return;   /* 2027-01-02 使用者「玩家視角更舒服」：球死了畫面不再自己去追球（量了 50 次有 26 次自己轉 30～150 度），看哪裡由玩家決定 */
  let p = null, yawOk = true;
  const setting = walk.setQ || (VM.on && vmMySet());
  if (setting) { let best = null; for (const b of balls) { if (b.rest > 0.3 || b.mine) continue; const d = Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z); if (d < 8 && (!best || d < best.d)) best = { b, d }; } if (best) p = best.b.m.position; }
  if (!p && VB.target && (!walk.recv || walk.recv.hold)) p = VB.target.b.m.position;
  if (!p && !walk.hold && !skill.mode && !walk.sit) {
    let best = null; const cand = VM.on && VM.ball && balls.includes(VM.ball) ? [VM.ball] : balls;
    for (const b of cand) { if (b.rest > 0.2 || b.v.lengthSq() < 0.25 || (typeof vbCoachPass === 'function' && vbCoachPass(b))) continue; const d = Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z); if (d < 18 && (!best || d < best.d)) best = { b, d }; }
    if (best) {
      const q = best.b.m.position, ddx = q.x - walk.x, ddz = q.z - walk.z, kk = Math.min(1, dt * 2.5);
      let dy = Math.atan2(-ddx, -ddz) - walk.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      walk.yaw += Math.sign(dy) * Math.max(0, Math.abs(dy) - 0.35) * kk;
      const atk = VB.setSpot && VB.setSpot.b === best.b && performance.now() < VB.setSpot.until;   // 舉給你的球＝準備攻擊
      const dp = vbFramePitch(q, Math.hypot(ddx, ddz), atk ? 'atk' : 'recv') - walk.pitch;
      walk.pitch += Math.sign(dp) * Math.max(0, Math.abs(dp) - (atk ? 0.05 : 0.2)) * (atk ? Math.min(1, dt * 6) : kk);   // 攻擊時跟快一點，球才不會跑出畫面上緣
    }
  }
  else if (VB.setSpot && performance.now() < VB.setSpot.until && balls.includes(VB.setSpot.b) && Math.hypot(VB.setSpot.x - walk.x, VB.setSpot.z - walk.z) < 6) { p = VB.setSpot.b.m.position; yawOk = false; }
  if (!p) return;
  const dx = p.x - walk.x, dz = p.z - walk.z, dh = Math.hypot(dx, dz), k = 1 - Math.exp(-dt * (setting ? 4.5 : 2.2));
  if (yawOk && dh > 0.6) { let d = Math.atan2(-dx, -dz) - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.yaw += d * k * 0.7; }
  walk.pitch += (vbFramePitch(p, dh, setting ? 'set' : yawOk ? 'recv' : 'atk') - walk.pitch) * k * 0.6;
}
// 取景（2026-11-23 使用者：像真人一樣同時看球跟前方）：不再把球擺在畫面正中間，
//   攻擊＝球在畫面上半部（中間往上約一半），網子和對面場地留在下半部；接球＝球稍微偏上；舉球＝球接近中間（要看手和球）
//   上限：前方的地平線一定留在畫面裡（抬頭不超過這個角度），除非不抬就看不到球
function vbFramePitch(p, dh, kind) {
  const ang = Math.atan2(p.y - camera.position.y, Math.max(0.6, dh)), tH = Math.tan((camera.fov * Math.PI) / 360);
  const k = LENS.k, a2 = camera.aspect * camera.aspect + 1, at = (yo) => Math.atan(yo * (1 + (k * yo * yo) / a2) / (1 + k) * tH);   // 畫面上（廣角鏡頭收邊後）中線往上 yo 成 → 鏡頭要差幾度
  const off = at({ atk: 0.45, recv: 0.25, set: 0.15 }[kind]) * clamp(ang / 0.5, 0, 1);   // 球要在畫面中線往上幾成的位置（球比眼睛低就照舊看球，不會低頭看地板）
  const keepFwd = at(FPBODY.act && kind === 'recv' ? (PHONE_VIEW ? 0.72 : 0.95) : 0.62)   /* 12-18 使用者（手機截圖）「為了看手這樣的角度太低了」→ 手機接球少低頭（0.95→0.72），球靠近時視角本來就會放寬 15 度（phoneWideWant），前臂照樣在畫面下半部 */, keepBall = ang - at(0.8);   // 地平線最多到下半部六成；球最多到上緣八成   /* 12-17 第一人稱畫自己的身體：接球的手在腰前面，可以再低頭一點才看得到自己的前臂 */
  return clamp(Math.max(keepBall, Math.min(ang - off, keepFwd)), -0.8, 0.9);
}
// ---- 陪練舉球員：站在網前舉球區；球飛到他附近就跑過去舉，攻擊點挑離你最近的（前舉、快攻、後舉）
// 陪練有兩種：set＝站網前舉球給你攻擊；pepper＝跟你對碰（你拋→他墊給你→你舉他就打你、你扣他就接起來給你、你墊給他就舉給你）
function vbNpcToggle(mode) {
  if (VB.npc) { const was = VB.npc.mode; scene.remove(VB.npc.av.g); VB.npc.tag.element.remove(); VB.npc = null; if (!mode || mode === was) { toast('陪練收工了'); renderUseBar(state.items.find((i) => i.id === $('wk-use').dataset.id)); return; } }
  mode = mode || 'set';
  const ct = vbCourt(); if (!ct) { toast('站到排球場上再叫陪練'); return; }
  const sg = Math.sign(ct.lx) || 1, npcCh = vmPickChar(new Set([myChar()])), av = makeAvatar('#30A46C', npcCh);
  let home = toWorldOf(ct.c, sg * 1.1, -sg * 2.3);
  if (mode === 'pepper') {   // 站在你面前 5 m；前面是網子就改站在你旁邊（沿著網子的方向），都在你這半場
    const [fx, fz] = vbFwd(), [hlx, hlz] = toLocalOf(ct.c, walk.x + fx * 5, walk.z + fz * 5);
    if (Math.sign(hlx) === sg && Math.abs(hlx) > 1.5 && Math.abs(hlx) < 8.5 && Math.abs(hlz) < 4.2) home = [walk.x + fx * 5, walk.z + fz * 5];
    else { const lz = ct.lz < 0 ? Math.min(4, ct.lz + 5) : Math.max(-4, ct.lz - 5); home = toWorldOf(ct.c, sg * clamp(Math.abs(ct.lx), 2.5, 7.5), lz); }
  }
  const el = document.createElement('div'); el.className = 'mp-tag'; el.textContent = mode === 'pepper' ? '陪練對碰' : '陪練舉球'; const tag = new CSS2DObject(el); tag.position.set(0, 2.05, 0); av.g.add(tag); scene.add(av.g);
  VB.npc = { mode, av, tag, ch: npcCh, c: ct.c, sg, x: home[0], z: home[1], home, vx: 0, vz: 0, up: 0, n: 0 };
  if (mode === 'pepper') { const ax = home[0] - walk.x, az = home[1] - walk.z; walk.turn = { yaw: Math.atan2(-ax, -az), t: 0.4 }; }
  toast(mode === 'pepper' ? '對碰：拿球面向他按 F 拋給他' : '陪練來了：把球拋給他（F），他會舉給你', 6000);
}
function vbPep() { return VB.npc && VB.npc.mode === 'pepper' && !VM.on ? VB.npc : null; }
function vbNpcStep(dt) {
  const n = VB.npc; if (!n) return;
  if (!state.items.some((i) => i.id === n.c.id)) { vbNpcToggle(); return; }
  if (n.mode === 'pepper') { vbPepStep(n, dt); return; }
  let tgt = null;
  for (const b of balls) {
    if (b.rest > 0.3 || (b.npcT && performance.now() - b.npcT < 700)) continue;
    const pr = vbPredict(b.m.position, b.v, 2.1); if (!pr) continue;
    const [lx] = toLocalOf(n.c, pr.x, pr.z); if (Math.sign(lx) !== n.sg || Math.abs(lx) > 4.5 || Math.hypot(pr.x - n.home[0], pr.z - n.home[1]) > 5.5) continue;
    tgt = { b, ...pr }; break;
  }
  const gx = tgt ? tgt.x : n.home[0], gz = tgt ? tgt.z : n.home[1], dx = gx - n.x, dz = gz - n.z, d = Math.hypot(dx, dz), sp = d > 0.05 ? Math.min(4.2, d * 5) : 0;
  const kk = 1 - Math.exp(-dt * 10); n.vx += ((d > 0.05 ? dx / d : 0) * sp - n.vx) * kk; n.vz += ((d > 0.05 ? dz / d : 0) * sp - n.vz) * kk;
  n.x += n.vx * dt; n.z += n.vz * dt;
  if (tgt) { const p = tgt.b.m.position; if (Math.hypot(p.x - n.x, p.z - n.z) < 0.9 && p.y < 2.5 && p.y > 1.5 && tgt.b.v.y < 0) vbNpcSet(tgt.b); }
  // 動作：跑步擺腿、面向網子；球來了兩手舉高
  const av = n.av, k = 1 - Math.exp(-dt * 12), spd = Math.hypot(n.vx, n.vz);
  av.g.position.set(n.x, 0, n.z); let ry = Math.atan2(walk.x - n.x, walk.z - n.z);
  if (tgt) ry = Math.atan2(tgt.b.m.position.x - n.x, tgt.b.m.position.z - n.z);
  let dr = ry - av.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.g.rotation.y += dr * Math.min(1, dt * 8);
  av.phase += dt * Math.min(12, spd * 5.5);
  n.up = Math.max(0, n.up - dt);
  avDrive(av, n.up > 0 ? AVP.setPush : tgt ? AVP.setReady : AVP.idle, k, spd);
}
// 對碰的陪練：看你上一下怎麼碰的決定他怎麼回——你扣／打他→他防守接起來給你；你舉給他→他站著下手打你；你墊／拋給他→拋的墊給你、墊的舉給你
const PEP = {
  dig: { h: 0.75, R: 1.15, pose: 'bumpHit', kind: 'bump' }, bump: { h: 0.85, R: 0.95, pose: 'bumpHit', kind: 'bump' },
  set: { h: 2.25, R: 0.85, pose: 'setPush', kind: 'set' }, hit: { h: 2.5, R: 0.95, pose: 'spikeHit', kind: 'hit' },
};
function vbPepAct(b) { const k = b.lk; return k === 'spike' || k === 'hit' || k === 'tip' ? 'dig' : k === 'set' ? 'hit' : k === 'bump' ? 'set' : 'bump'; }
function vbPepStep(n, dt) {
  const av = n.av, now = performance.now(); let tgt = null;
  for (const b of balls) {
    if (b.rest > 0.3 || b.lkNpc || (b.npcT && now - b.npcT < 600)) continue;
    const act = vbPepAct(b), A = PEP[act], pr = vbPredict(b.m.position, b.v, A.h) || vbPredict(b.m.position, b.v, 0.3); if (!pr) continue;
    if (Math.hypot(pr.x - n.home[0], pr.z - n.home[1]) > 4.5 || Math.hypot(pr.x - walk.x, pr.z - walk.z) < 1.2) continue;   // 落在你自己旁邊的（自己拋起來舉）不搶
    tgt = { b, act, A, ...pr }; break;
  }
  // 撲救：防守的球太遠、快來了（0.4 秒內）就往落點撲出去
  if (tgt && tgt.act === 'dig' && !n.dive && tgt.t < 0.42 && Math.hypot(tgt.x - n.x, tgt.z - n.z) > 1.3) { const dx = tgt.x - n.x, dz = tgt.z - n.z, d = Math.hypot(dx, dz); n.dive = { t: 0, vx: (dx / d) * Math.min(7, d / 0.32), vz: (dz / d) * Math.min(7, d / 0.32) }; }
  if (n.dive) {
    n.dive.t += dt; const f = Math.max(0, 1 - n.dive.t / 0.45); n.x += n.dive.vx * f * dt; n.z += n.dive.vz * f * dt; n.vx = n.vz = 0;
    if (n.dive.t > 1.1) n.dive = null;
  } else {
    const gx = tgt ? tgt.x : n.home[0], gz = tgt ? tgt.z : n.home[1], dx = gx - n.x, dz = gz - n.z, d = Math.hypot(dx, dz), sp = d > 0.05 ? Math.min(5, d * 5) : 0;
    const kk = 1 - Math.exp(-dt * 7); n.vx += ((d > 0.05 ? dx / d : 0) * sp - n.vx) * kk; n.vz += ((d > 0.05 ? dz / d : 0) * sp - n.vz) * kk;
    n.x += n.vx * dt; n.z += n.vz * dt;
  }
  if (tgt) {
    const A = n.dive ? { ...tgt.A, h: 0.35, R: 1.7 } : tgt.A, C = new THREE.Vector3(n.x, A.h, n.z), d = tgt.b.m.position.distanceTo(C), dn = vbNext(tgt.b).distanceTo(C);
    if (d < A.R && dn >= d - 1e-4 && (!n.dive || n.dive.t > 0.12)) vbPepHit(n, tgt.b, tgt.act, C);
  }
  // 動作：面向球（沒有球就面向你）；撲出去整個人往前倒；碰球那一下照動作做
  const k = 1 - Math.exp(-dt * 12), spd = Math.hypot(n.vx, n.vz), fb = tgt ? tgt.b.m.position : null;
  av.g.position.set(n.x, 0, n.z); av.g.rotation.order = 'YXZ';
  let ry = fb ? Math.atan2(fb.x - n.x, fb.z - n.z) : Math.atan2(walk.x - n.x, walk.z - n.z); if (n.dive) ry = av.g.rotation.y;
  let dr = ry - av.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.g.rotation.y += dr * Math.min(1, dt * 9);
  const ddir = n.dive ? Math.atan2(n.dive.vx, n.dive.vz) - av.g.rotation.y : 0; av.fall = n.dive && n.dive.t > 0.05 && n.dive.t < 0.8 ? { a: 1, d: ddir, t: n.dive.t } : null;
  av.phase += dt * Math.min(12, spd * 5.5); n.up = Math.max(0, n.up - dt);
  const P = n.dive ? (n.dive.t > 0.8 ? avMix(avDivePose(ddir, true), AVP.ready, (n.dive.t - 0.8) / 0.3) : avDivePose(ddir, n.dive.t > 0.45)) : n.up > 0 && n.upPose !== 'dive' ? AVP[n.upPose] : tgt ? (tgt.act === 'set' ? AVP.setReady : tgt.act === 'hit' ? AVP.gndUp : AVP.ready) : AVP.idle;
  avDrive(av, P, n.up > 0 || n.dive ? 0.5 : k, spd);
}
function vbPepHit(n, b, act, C) {
  const p = b.m.position.clone(), cp = p.clone().lerp(C, 0.4), D = Math.hypot(walk.x - cp.x, walk.z - cp.z), g = () => rkGauss() * 0.25;
  let v;
  if (act === 'hit') {   // 站著下手打你：平平的往你腰的高度打（防守得到的速度）
    const T = D / 10.5, tx = walk.x + g(), tz = walk.z + g(); v = new THREE.Vector3((tx - cp.x) / T, (0.85 - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
  } else if (act === 'set') {   // 舉給你：高球掉在你前面一點、2.9 m 高（跳起來剛好扣）
    const hx = (cp.x - walk.x) / (D || 1), hz = (cp.z - walk.z) / (D || 1), tx = walk.x + hx * 0.6 + g(), tz = walk.z + hz * 0.6 + g(), T = clamp(0.9 + D * 0.1, 1.15, 1.6);
    v = new THREE.Vector3((tx - cp.x) / T, (2.9 - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
  } else {   // 墊／防守：高高的回到你頭上（舉或墊都可以）
    const e = act === 'dig' ? 0.45 : 0.25, tx = walk.x + rkGauss() * e, tz = walk.z + rkGauss() * e, T = clamp(1.0 + D * 0.11, 1.3, 1.8);
    v = new THREE.Vector3((tx - cp.x) / T, (2.1 - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
  }
  b.npcT = performance.now(); b.mine = false; b.spike = null;
  vbLaunch(b, cp, v, PEP[act].kind, 0.92); b.lkNpc = true;
  if (act === 'set') vbMarkSet(b);
  n.up = act === 'hit' ? 0.45 : 0.4; n.upPose = n.dive ? 'dive' : PEP[act].pose; n.n++;
  recHit({ x: cp.x, y: cp.y, z: cp.z, v: v.length(), kind: PEP[act].kind });
  const say = { dig: '陪練：防起來了！', bump: '陪練墊給你', set: '陪練舉給你：起跳扣他（左鍵）', hit: '陪練打過來了：接起來（V）' }[act];
  toast(`${say}（第 ${n.n} 下）`, 1300);
}
function vbNpcSet(b) {
  const n = VB.npc, [nlx, nlz] = toLocalOf(n.c, n.x, n.z), [plx, plz] = toLocalOf(n.c, walk.x, walk.z);
  const opts = [1, 2, 3].map((k) => ({ k, ...vbSpot({ lx: n.sg }, k, nlx, nlz) })).map((o) => ({ ...o, d: Math.abs(o.lz - plz) + (Math.sign(plx) !== n.sg ? 9 : 0) }));
  const o = opts.sort((a, c) => a.d - c.d)[0], [tx, tz] = toWorldOf(n.c, o.lx, o.lz);
  b.npcT = performance.now(); b.mine = false; n.up = 0.5;
  vbSendSet(b, tx, tz, o.y, o.T, o.k, '陪練', b.m.position.clone().lerp(new THREE.Vector3(n.x, 2.35, n.z), 0.7));
}
// ---- 地上的圈：12-31 使用者「落地圈可以全部用黃色的嗎」→ 全部同一個黃，靠形狀分：
//   一整圈＝球會掉在這（重扣中間多一小圈）；細的、淡的＝掉在對面；粗的、斷成四段、會跳動（該跳時變綠）＝攻擊點，舉過來的球會經過那裡
function vbRingsMake() {
  if (VB.ringLand) return;
  const mk = (a, b2, col, cut) => { const m = new THREE.Mesh(ringGeo(a, b2, cut), new THREE.MeshBasicMaterial({ color: col, toneMapped: false /* 照原色：不然洗成米白 */, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return mapRingBase(m, a, b2, cut); };
  VB.ringLand = mk(0.28, 0.36, '#F2B705'); VB.ringSet = mk(0.4, 0.54, '#F2B705', true); VB.ringPass = mk(0.36, 0.46, '#3E9BFF');
  VB.ringFar = mk(0.3, 0.345, '#F2B705'); VB.ringFar.material.opacity = VB.ringFar.userData.op0 = 0.55;   // 12-30 掉在對面半場的：細一點、淡一點，一眼分得出不是要你去接
  const hot = VB.ringHot = mk(0.1, 0.2, '#F2B705'); scene.remove(hot); hot.rotation.x = 0; hot.visible = true; VB.ringLand.add(hot);
  /* 12-18 使用者：「對面每次要打攻擊的時候 我要去籃網…他都遮在我身上欸 我覺得讓他貼在地上就好了」→ 地上的圈不再穿過人、網子畫出來（球、光圈、光帶照舊） */   // 快球：中間多一小圈
}
/* 12-29 使用者「跟企聯打的時候 他球速太快了 沒有出現落點圈」：重扣只飛 0.45 秒，圈在球剩 0.8 公尺高就先收掉，看不清楚落在哪。
   球掉完最後這段圈都留著，落地後再留 0.3 秒；有人碰到球就馬上收。只是多畫一下：VB.target 照舊，不會帶人跑、不影響判定 */
function vbRingKey(b) { const T = VM.on ? vmTouchNow() : null; return [b.lk, b.mine ? 1 : 0, T ? T.team : '', T ? T.n : '', T ? T.last : ''].join(); }
function vbRingStay(now) {
  const K = VB.ringEnd; if (!K) return false; const b = K.b, down = !!b.floorHit || VM.on && !!b.wireDown && vbSkid(b);
  if (!balls.includes(b) || !b.floorHit /* 連線判得分時，最後碰球的人會換掉，不是又有人碰到 */ && vbRingKey(b) !== K.k || K.y > 1.7 && !down /* 不是掉到底才收的（跳起來、跑遠了） */ || RP.on) { VB.ringEnd = null; return false; }
  if (!K.end && (down || b.v.y > 0 || now - K.t > 250)) K.end = now + 300;
  if (K.end && now >= K.end) { VB.ringEnd = null; return false; }
  return true;
}
/* 12-30 使用者「為什麼會看不到對面的落點圈」「是不是所有階段都要有落點圈 這樣才不會有時候有有時候沒有的疑慮」：
   球從發球碰手到落地，每一下都有圈，兩邊半場、界外都畫。上面 vbAssist 沒有給圈的（舉得好的、對面自己在傳的、發球、扣、吊、打過網的）都由這裡補。
   只回傳要畫在哪：不寫 VB.target／VB.land，所以不亮接球鍵、不提示、不帶人跑，判定和電腦球員都看不到這個圈 */
const vbSkid = (b) => !b.wirePath || b.v.length() < 0.05;   // 連線：自己畫面上碰地了、等判分那段低低彈（球速回 0）；被救起來、新的球路一到就不是了
const vbTouchKey = (b) => vbRingKey(b) + '|' + (b.mineT || 0) + '|' + (b.npcT || 0);   // 誰碰的、第幾下：換了＝有人又碰到
const vbDown = (b) => !!b.floorHit && (VM.on || !(Math.max(b.mineT || 0, b.setT || 0, b.npcT || 0) > (b.floorT || 0)));   // 落地了沒：練習時彈起來再打，不算
function vbFlying(b) {
  if (!b || b.rest > 0.3 || vbDown(b) || VM.on && b.wireDown && vbSkid(b) || b.waitFloor || b.langzi || b.m.position.y < 0.7 && b.v.length() < 0.05 /* 連線：已經落地、等裁判判分 */) return false;
  const K = VB.ringEnd; if (K && K.b === b && K.y < 0.7 && K.vy < 0 && b.v.y > 0 && vbTouchKey(b) === K.tk) VB.flyLand = { b, k: K.tk };   // 從地上彈起來、沒有人碰到＝已經落地，不要再畫彈起來的落點
  return !(VB.flyLand && VB.flyLand.b === b && VB.flyLand.k === vbTouchKey(b));
}
/* 1/2 使用者「不會有落點圈有問題亂顯示亂閃現」：連線時畫面上的球每張都照收到的球路往前推，圈以前拿「現在的球」每張重算，推的時候差一點圈就跳
   （飄球飄到哪一拍沒跟上、球過網那一瞬間「會掛網」變「會過去」、碰地等裁判判分時球滑出去一小段圈也跟著滑）。
   改成從這條球路的起點算：同一筆畫格落點固定，算不出來（已經碰地）就留著上一個。fast（重扣的中間小圈）看出手那一下，整條球路不變 */
function vbDropAt(b) {
  const L = VM.on && b.wirePath, d = L && L.ball && !L.ball.floor ? L.ball : null, k = vbTouchKey(b), O = VB.dropAt && VB.dropAt.b === b ? VB.dropAt : null, own = !!O && (O.k === k || !!b.mine && O.mt === b.mineT);   // own＝還是同一下（自己碰的、裁判回覆也算）
  if (O && d && O.d === d) { if (own) O.k = k; return O; }   // 同一筆不用重算；自己剛碰到那一張球路還沒換，也先留著
  if (vbDown(b) || VM.on && b.wireDown && vbSkid(b)) return O;   // 已經落地：留在落地前算好的落點；本機當裁判時沒有 wirePath，拿彈起來的球算會多出第二個落點
  if (d && d.dn != null) return own ? O : null;   // 裁判說碰地了、還沒判分：球已經在彈，不是新的落點
  const V = (a) => ({ x: a[0], y: a[1], z: a[2] }), q = d ? { v: V(d.v), acc: d.a ? V(d.a) : null, float: d.f ? { t: d.f[0], w: d.f[1], ph: d.f[2], a: d.f[3] } : null } : b, p = d ? V(d.p) : vbTruePos(b);
  let pr = vbPredict(p, q.v, BALL_R, q); if (!pr) return own ? O : null;
  const ct = VM.on ? null : vbCourt(), c = VM.on ? VM.c : ct && ct.c, me = VM.on ? vmTeamOf(vmMe()) : -1, sg = me >= 0 ? vmSide(me) : ct ? Math.sign(ct.lx) : 0; let far = false, net = false;
  if (c) {
    const [l0, z0] = toLocalOf(c, p.x, p.z); let [l1, z1] = toLocalOf(c, pr.x, pr.z);
    if (net = vbNetStop(c, p, q, pr)) { const f = l0 / (l0 - l1), [x, z] = toWorldOf(c, l1 = (Math.sign(l0) || 1) * 0.35, z0 + (z1 - z0) * f); pr = { t: pr.t, x, z }; }   // 會掛網：圈畫在這一邊的網子底下，過得去再照新的球路畫
    far = !!sg && Math.sign(l1) !== sg;   // 掉在對面＝淡一點細一點，不是要你去接
  }
  return VB.dropAt = { b, d, k, mt: b.mineT, t0: own ? O.t0 : performance.now(), t: pr.t, x: pr.x, z: pr.z, far, net, fast: own ? O.fast : Math.hypot(q.v.x, q.v.y, q.v.z) > 14 };
}
function vbFlyRing() {
  const on = VM.on, at = (q) => Math.max(q.mineT || 0, q.setT || 0, q.npcT || 0); let b = null;
  if (on) { b = VM.phase === 'serve' ? VM.wire && VM.wire.mySrv /* 連線：自己剛發出去，裁判還沒回 */ : VM.phase === 'idle' ? null : VM.ball; if (!b || !balls.includes(b)) return null; }
  else for (const q of balls) if ((q.lk || q.serve || q.selfToss) && vbFlying(q) && (!b || at(q) >= at(b))) b = q;   // 練習：最後碰到的那顆
  if (!b || !vbFlying(b)) return null;
  if (!b.mine && (typeof BLKT !== 'undefined' && BLKT && BLKT.stage < 2 || typeof TEACH !== 'undefined' && TEACH && TEACH.ring && TEACH.ring.visible || TUT_COACH.ring && TUT_COACH.ring.visible)) return null;   // 教學正在用黃圈教你站哪裡：地上只留那一個
  const S = vbDropAt(b); return S && { b, t: S.t, x: S.x, z: S.z, at: true, far: S.far, fast: !S.far && S.fast };
}
// 黃圈（攻擊點）要不要畫：舉起來以後有人碰過、或已經掉到打不到的高度就收，換成落點圈；2 對 2 只畫自己這邊的（對面舉的畫落點圈）
function vbSetRing(now) {
  const s = VB.setSpot; if (!s || now >= s.until || !balls.includes(s.b)) return false;
  const D = VB.setSeen && VB.setSeen.s === s ? VB.setSeen : (VB.setSeen = { s, lk: s.b.lk, k: vbTouchKey(s.b), mt: s.b.mineT });
  if (VM.on && vbTouchKey(s.b) !== D.k) { if (s.b.mine && s.b.mineT === D.mt) D.k = vbTouchKey(s.b); /* 自己舉的，裁判回覆了 */ else return false; }   // 1/2 第二下用接的墊起來，對面再用接的碰：都是「接」，以前認不出換人碰了，上一球的攻擊點又亮起來
  if (s.b.v.y <= 0 && s.b.m.position.y < 2.2) D.low = true;   // 掉過了就不再亮（連線時碰地等判分，球速是 0、還會低低彈一下）
  if (s.b.lk !== D.lk || vbDown(s.b) || D.low) return false;
  if (typeof BLKT !== 'undefined' && BLKT && BLKT.stage < 2 /* 正在教攔網：地上只留你要站的那個黃圈 */) return false;
  if (!VM.on) return true; const on = vbForMe(s);
  if (D.on === undefined || D.on === on) { D.on = on; D.t = now; } else if (now - D.t > 250 && !D.n && !(on && s.b.v.y < 0 && s.b.m.position.y < 3.6) /* 快掉下來了才亮，只會閃一下 */) { D.on = on; D.n = 1; }   // 兩個人離攻擊點差不多遠時，「是不是舉給我的」會來回變：連續 0.25 秒都變了才換，而且一顆舉球只換一次（1/2），攻擊點和落點圈不會來回閃
  return D.on;
}
function vbRings() {
  if (!VB.ringLand) vbRingsMake();
  if (typeof mapRingLook === 'function') for (const m of [VB.ringLand, VB.ringFar, VB.ringSet, VB.ringHot]) mapRingLook(m);
  VB.ringPass.visible = false;   /* 12-17 使用者「藍圈不要了」：舉球員要站過去碰球的藍圈（比賽、練習都）不畫了；vbManualSetLanding 留著 */
  /* 12-26 使用者「多數玩家會覺得沒看到落點圈 然後又把我人往那邊拉」→ 選「圈移到要站的地方」：平常圈在球落地的地方（看得出會不會出界）；
     接球、舉球輔助開始帶你跑（VB.stand，每格更新），圈 0.18 秒滑到你要站的位置，人剛好跑進圈裡；自己推方向、放開就滑回落點。地上永遠只有一個圈 */
  let w; const now = performance.now(); w = VB.stand && now - VB.stand.t < 120 && balls.includes(VB.stand.b) && vbFlying(VB.stand.b) /* 落地了就不再帶：不然會拿彈起來的球重算，圈沿地板衝出去（比賽、練習都會） */ ? VB.stand : null;
  const up = (q) => (q && balls.includes(q.b) && !vbDown(q.b) ? q : null);   // 落地沒人碰就不再追：練習時彈起來的球照樣能接，只是圈不跳到第二個落點
  const set = vbSetRing(now), t = up(VB.target) || up(VB.land) || w || (typeof vbFlyRing === 'function' ? vbFlyRing() : null);   // set＝黃圈亮著：舉給你扣的那顆不再疊一個落點圈
  const sp = t && VM.on && !t.b.next ? vbDropAt(t.b) : null; if (sp && w && w.t <= sp.t0) w = null;   // 有人碰到球了：上一球要站的地方不算
  const far = sp ? sp.far && !w : !!t && t.far, fast = !!t && (sp ? !far && sp.fast : t.fast);
  const M = far && VB.ringFar || VB.ringLand; VB.ringLand.visible = !!t && VBSettings.values.landing && !set && M === VB.ringLand; if (VB.ringFar) VB.ringFar.visible = !!t && VBSettings.values.landing && !set && M === VB.ringFar;
  if (t) {
    const pr = sp || (t.at ? t : vbPredict(vbTruePos(t.b), t.b.v, BALL_R, t.b) || t), on = !!w && w.b === t.b, R = VB.ringGo && VB.ringGo.b === t.b && VB.ringGo.t0 === (sp ? sp.t0 : 0) /* 換一條球路：直接畫在新的落點，不從舊的地方滑過去 */ ? VB.ringGo : (VB.ringGo = { b: t.b, k: 0, t: now, x: pr.x, z: pr.z, t0: sp ? sp.t0 : 0 });
    R.k = clamp(R.k + ((on ? 1 : -1) * Math.min(100, now - R.t)) / 180, 0, 1); R.t = now; if (on) { const m = R.k > 0.2 ? 1 - Math.exp(-Math.min(100, now - (R.tw || now)) / 70) : 1; R.x += (w.x - R.x) * m; R.z += (w.z - R.z) * m; } R.tw = now;   /* 1/2 球掉到手臂以下時，要站的地方會一次換 0.5 公尺：用滑的 */
    const e = R.k * R.k * (3 - 2 * R.k);
    M.position.set(pr.x + (R.x - pr.x) * e, 0.02, pr.z + (R.z - pr.z) * e); VB.ringHot.visible = !!fast; VB.ringLand.scale.setScalar(fast ? 1.25 : 1); VB.ringEnd = { b: t.b, y: t.b.m.position.y, vy: t.b.v.y, k: vbRingKey(t.b), tk: typeof vbTouchKey === 'function' ? vbTouchKey(t.b) : '', m: M, t: now, end: 0 };
  } else {
    VB.ringGo = null; if (vbRingStay(now)) {
      const K = VB.ringEnd, m = K.m || VB.ringLand, O = VM.on && VB.dropAt && VB.dropAt.b === K.b ? VB.dropAt : null; m.visible = VBSettings.values.landing && !set;
      if (O) { const e = 1 - Math.exp(-Math.min(100, now - (K.ts || K.t)) / 70), p = m.position; p.set(p.x + (O.x - p.x) * e, 0.02, p.z + (O.z - p.z) * e); K.ts = now; }   // 圈還在要站的地方、球卻落地了：滑回真正的落點再收
    }
  }
  const s = VB.setSpot; VB.ringSet.visible = set; if (set) { VB.ringSet.position.set(s.x, 0.02, s.z); VB.ringSet.scale.setScalar(1 + Math.sin(performance.now() / 150) * 0.07); }
  if (typeof okStand === 'function') okStand();   /* 手機簡單操作：該站的位置 */
}
// 12-28 使用者（新手教學第 8 項「要做」）：6 對 6 的黃圈只在球是舉給你時才出現；以前誰舉、連對面舉都有，新手會以為是給他的
//   1/2 自己剛舉的（2 對 2 也是）、自己隊已經碰滿三下的都不是給我扣的
function vbForMe(s) { const t = vmTeamOf(vmMe()), T = vmTouchNow() || {}; return t >= 0 && !(s.b && s.b.mine && s.b.mineT <= s.b.setT && s.b.setT - s.b.mineT < 50) /* 我剛舉的（連線時裁判還沒回，last 還不是我） */ && T.last !== vmMe() && !(T.n > 2 && T.team === t) && Math.sign(vmL(s.x, s.z)[0]) === vmSide(t) && !(VM.six && pfOther(s)); }
/* 1/2 對面舉球時我站在網前，冒出「該起跳扣球」的縮小圈、手機「扣」和「攔」一起亮：以前只看離攻擊點 4.5 公尺內。
   比賽裡跟地上的扣球圈問同一個答案（舉在我們這邊、還沒有人再碰過、是給我的）；練習照舊 */
function vbAtkSpot() { const s = VB.setSpot, now = performance.now(); return s && now < s.until && balls.includes(s.b) && (!VM.on || vbSetRing(now)) ? s : null; }
// 舉給我的球，再幾秒該起跳（「跳！」和球外面的縮小圈用同一個）：球掉到打點的時間，減掉你跳到最高點的時間
function vbJumpIn() {
  const sp = vbAtkSpot(); if (walk.air || !sp || Math.hypot(sp.x - walk.x, sp.z - walk.z) >= 4.5) return null;
  const hk = vbHangK(), hv = walk.vel || [0, 0], vy = vbJumpVy(Math.hypot(hv[0], hv[1])) * Math.sqrt(hk) * 1.139, g = JUMP_G * hk * 1.127, b = sp.b, pr = vbPredict(b.m.position, b.v, EYE + 0.6 + (vy * vy) / (2 * g)) || vbPredict(b.m.position, b.v, 2.9);
  return pr && { b, t: pr.t - vy / g };
}
function vbCue() {
  let cue = null; const touch = coarse();
  // 起跳：舉過來的球，算它掉到 2.9 m 還要多久；跟你起跳到最高點的時間差不多時提示「跳！」
  const J = vbJumpIn(); if (J) { if (J.t < 0.14 && J.t > -0.12) cue = ['jump', touch ? '跳！' : '跳！（空白鍵）']; else if (J.t >= 0.14 && J.t < 0.9) cue = ['ready', '準備起跳…']; }
  // 揮臂：在空中、球進到手邊（還沒揮）就提示，球也會發亮
  let glow = null;
  if (walk.air && !walk.air.block && !(walk.swing && walk.swing.done)) {
    const H = vbHand(); for (const b of balls) if (b.rest < 0.3 && b.m.position.distanceTo(H) < VB_REACH.atk * 1.05) { glow = b; cue = ['hit', touch ? '攻擊！' : '攻擊！（左鍵）']; break; }
  }
  if (VB.glow && VB.glow !== glow) VB.glow.m.material = ballMat;
  if (glow) glow.m.material = ballHot; VB.glow = glow;
  // 舉球：球快（0.45 秒內）掉到你額頭前上方、在你 1 m 內：現在按舉球鍵（或在轉盤選球路）剛好
  if (!cue && !walk.air && !walk.hold && !walk.setQ && !walk.setAim && (VM.on || VB.npc)) {   // 12-01：按住才集氣，提早 0.8 秒提示
    const cy = camera.position.y;
    for (const b of balls) { if (b.rest > 0.3 || b.mine || b.v.y > 2) continue; const pr = vbPredict(b.m.position, b.v, cy + 0.3); if (pr && pr.t < 0.8 && Math.hypot(pr.x - walk.x, pr.z - walk.z) < 1.0) { cue = ['set', vmThird() ? '送過網！' : '按住舉球！']; break; } }
  }
  // 攔網：你在網前、對面有人起跳攻擊、在你左右 2.2 m 內
  if (!cue && !walk.air && VM.on) {
    const ct = vbCourt();
    if (ct && Math.abs(ct.lx) < 1.6) for (const a of VM.ai.values()) {
      if (a.team === vmTeamOf(vmMe()) || a.y < 0.05) continue;
      const [, alz] = VM.host ? [a.x, a.z] : vmL(a.wx ?? 0, a.wz ?? 0); if (Math.abs(alz - ct.lz) < 2.2) { cue = ['block', touch ? '攔網！' : '攔網！（B）']; break; }
    }
    /* 12-29 對面是真人起跳扣球也要提示（以前只看電腦球員）；他們碰過球才算，跳發、舉手攔網不算 */
    const me = vmTeamOf(vmMe()), tc = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc;
    if (!cue && ct && Math.abs(ct.lx) < 1.6 && VM.phase === 'rally' && tc && tc[0] === 1 - me && tc[1] >= 1) for (const p2 of NET.peers.values()) {
      if (vmTeamOf(p2.id) !== 1 - me || (p2.y || 0) < 0.05 || p2.pose === 9) continue;
      if (Math.abs(vmL(p2.x, p2.z)[1] - ct.lz) < 2.2) { cue = ['block', touch ? '攔網！' : '攔網！（B）']; break; }
    }
  }
  const kc = vbKeyCue(cue, touch), el = $('vb-cue');
  if (cue && kc && cue[0] !== 'ready') cue[1] = cue[1].replace(/（.*?）/, '');   // 右邊已經有大按鍵提示，中間只留「跳！」這種時機字
  if (cue && !touch) cue[1] = cue[1].replaceAll('空白鍵', VBSettings.keyName(VBSettings.values.keys[' '])).replaceAll('（B）', '（' + VBSettings.keyName(VBSettings.values.keys.b) + '）');
  if (!cue) { el.hidden = true; } else { el.hidden = false; el.dataset.k = cue[0]; if (el.textContent !== uiT(cue[1])) el.textContent = cue[1]; }
  if (VB.ringSet) ringCol(VB.ringSet, !!cue && cue[0] === 'jump');
}
// ---- WEB-010 比賽紀錄：開房比賽（練習不算）結束時，每個真人把自己的結果記進帳號
//   房主統計每個人的扣球／攔網／發球得分、失誤、一球內攔網次數；自己的完美接球、舉球次數和連擊持球在自己的遊戲裡算
const MREC = { id: '', t0: 0, pf: {}, blkR: {}, last: null, cbF: [false, false], cb: [0, 0], local: { p: 0, sets: {} } };   // cbF／cb＝絕處逢生：這局有沒有落後到對方局末點、我方 to−5 以下；逆轉拿下幾局
function mrecReset(id) { Object.assign(MREC, { id: id || '', t0: Date.now(), pf: {}, roleTime: {}, roleSnapshot: {}, roleAt: null, tp: [0, 0], blkR: {}, last: null, save: null, cbF: [false, false], cb: [0, 0], local: { p: 0, sets: {} }, spk: { k: 0, h: 0 } }); if (typeof hlReset === 'function') hlReset(); }   // 新比賽：上一場的得分精華清掉
// WEB-014：房主累計各位置時間，平手保留先擔任的位置。
function mrecRoles() {
  if (!MREC.id || !VM.host || !VM.six || VM.team?.[0]?.length !== 6) return;
  const now = performance.now();
  if (MREC.roleAt !== null) for (const [id, role] of Object.entries(MREC.roleSnapshot)) {
    if (!['OH', 'S', 'MB', 'OPP'].includes(role)) continue;
    const times = MREC.roleTime[id] || (MREC.roleTime[id] = {});
    times[role] = (times[role] || 0) + Math.max(0, now - MREC.roleAt);
  }
  MREC.roleSnapshot = { ...VM.role }; MREC.roleAt = now;
}
function mrecLongestRoles() {
  mrecRoles();
  const roles = {};
  for (const [id, times] of Object.entries(MREC.roleTime)) {
    roles[id] = Object.keys(times).reduce((best, role) => times[role] > times[best] ? role : best);
  }
  return roles;
}
const mrecPf = (id) => MREC.pf[id] || (MREC.pf[id] = { k: 0, kc: 0, b: 0, a: 0, e: 0, kl: 0, ks: 0, fs: 0, md: 0, qk: 0, ss: 0, as: 0, t: 0, sp: 0, sv: 0, rc: 0, st: 0, bt: 0, eb: 0, es: 0, sn: 0, sg: 0, sf: 0, sb: 0, eh: 0, ra: 0, rb: 0, av: 0, op: 0, bx: 0, kb: 0, ek: 0, et: 0, em: 0, ef: 0, km: 0, hh: 0, wall: false });   // 2026-12-14 每個動作都加分或扣分：ra／rb＝接球 A／B 到位、av＝發球逼對手接飛、op＝接球舉球直接過網落地得分、bx＝被打手出界（不算失誤）、kb＝扣球被攔死；失誤分開記：ek 攻擊、et 舉球、em 漏接（隊友傳得到卻沒去碰）、ef 犯規（eb 接球、es 發球本來就有）
// 舊欄位：   // sn＝第二下舉球（含下手）、sg＝其中的好舉球、sf＝隊友接不到位還舉好、sb＝隊友接不到位而沒舉好、eh＝這種情況下的失誤（評分只扣一半）
// es 發球失誤、t 觸球、sp 攻擊、sv 發球、rc 接球、st 舉球、bt 攔網碰球、eb 接球失誤   // as＝舉球助攻（舉出去、攻擊手得分）   // ss＝第二下自己扣球得分   // fs＝救回場外球、md＝二次進攻吊球得分   // kl＝直線得分、ks＝扣進三米線內得分
// 這一舉好不好：0＝打不到、1＝打得到（隊友沒打到不算舉球的人失誤）、2＝好舉球（離網距離也剛好）（球剛離手時看球路，不管最後有沒有得分）：有一段夠高（過網、扣球手搆得到）、在自己這邊、離網距離合適、在標誌桿內，而且有隊友趕得到
//   poor＝隊友接不到位（B、C）：離網遠一點也算好；6 人制後排的人只能打 3 公尺線附近往後的球
function vmSetGood(team, id, b, poor) {
  if (!b || !VM.c || b.setFault) return 0;
  let best = 0;
  const B = vmBallL(b), sd = vmSide(team), lo = NETS[state.net].h + 0.15, hi = 3.45, nice = poor ? 3.5 : 2.2, hv = Math.hypot(B.vx, B.vz);
  const inAir = (x) => { const a = VM.ai.get(x); return a ? !a.blk && (a.y > 0.02 || a.vy > 0) : x === vmMe() ? !!walk.air : (NET.peers.get(x)?.y || 0) > 0.3; };
  const mates = VM.team[team].filter((x) => x && x !== id).map((x) => ({ q: vmPos(x), back: VM.six && !vm6Front(x), air: inAir(x) })).filter((m) => m.q);
  for (let t = 0.1; t < 3; t += 0.02) {
    const y = B.y + B.vy * t - 4.9 * t * t, x = (B.x + B.vx * t) * sd, z = B.z + B.vz * t;
    if (x < 0.15 || (y < lo && B.vy - 9.8 * t < 0)) return best;   // 過網了、或已經掉到打不到的高度
    if (y < lo || y > hi || Math.abs(z) > 4.6 || (t > 0.5 && hv > 10)) continue;
    const real = t / VB.ts, up = B.vy - 9.8 * t > 0;   // real＝球速倍率換成真實時間；球還在往上：只有快攻（隊友已經跳起來、就在旁邊）才打得到，不然球從旁邊經過也會被算成好球
    for (const m of mates) if (x <= (m.back ? 5 : 4) && (!m.back || x >= 2.4) && Math.hypot(m.q.x * sd - x, m.q.z - z) <= (up ? (m.air ? 1.2 : 0) : 1 + 4.8 * Math.max(0, real - 0.15))) { if (m.back || (x >= 0.3 && x <= nice)) return 2; best = 1; }
  }
  return best;
}
// 2026-12-14 使用者「常常隊友失誤算到我頭上」：球離手那一刻看哪個隊友來得及去碰（走過去＋伸手，抓得比較寬鬆）。有人來得及、球卻沒人碰就落地＝那個隊友漏接，不是最後碰球的人失誤
function vmPerfReach(team, id, b) {
  if (!b || !VM.c || !b.m && b.vx === undefined) return null;
  const B = vmBallL(b), sd = vmSide(team); let best = null, slack = 0;
  const mates = VM.team[team].filter((x) => x && x !== id).map((x) => ({ id: x, q: vmPos(x) })).filter((m) => m.q);
  for (let t = 0.3; t < 4; t += 0.05) {
    const y = B.y + B.vy * t - 4.9 * t * t, x = B.x + B.vx * t, z = B.z + B.vz * t;
    if (y < 0.3 || x * sd < 0.1) break;   // 落地、過網
    if (y > 2.4) continue;
    for (const m of mates) { const s = 0.8 + 3.8 * Math.max(0, t / VB.ts - 0.45) - Math.hypot(m.q.x - x, m.q.z - z); if (s > slack) { slack = s; best = m.id; } }
  }
  return best;
}
/* 12-17 使用者問排行榜打點 4.4 m 比上限（全速衝刺 3.85 m）高、「要統一好就好」：以前記擊球瞬間「球心」高度，球在手上方 0.5 m 內也算打到 →
   改記「手」的高度（跟扣完跳出來的數字同一個）。扣的人在 vbSpike 記 b.hh，跟擊球訊息（hh）送給裁判；離球心 0.9 m 以上當作亂填。
   沒帶（電腦、還沒更新的舊網頁）照球心但不超過 3.85 m（真人最高打點） */
function vbHandH(b, kind) {
  const y = b.m.position.y, h = b.hh; b.hh = null;
  return kind === 'spike' && Number.isFinite(h) && h > 1 && Math.abs(h - y) < 0.9 ? h : Math.min(y, 3.85);
}
function vmPerfTouch(id, kind, b) {   // 房主：每次有效觸球
  VM.hlLast = { id, kind, team: vmTeamOf(id) };   // 得分精華：誰最後碰球（練習也要記，所以放在戰績判斷前面）
  const handH = b && b.m ? vbHandH(b, kind) : 0;   /* 先拿走球上記的手高（不管記不記戰績都清掉，免得下一個人碰球用到） */
  if (VM.noScore || !MREC.id && !vmIsPractice()) return;   /* 教的球：隊伍分數不算，個人數據也不記（12-28 使用者「分數跟記分板不合理」） */   // 12-07 練習也記（TAB 戰績板要看）；練習不送戰績（vmSendResult 擋掉）
  const prev = MREC.last, team = vmTeamOf(id), P = mrecPf(id);
  P.t++; if (['spike', 'tip', 'hit'].includes(kind)) P.sp++; else if (kind === 'serve') P.sv++; else if (kind === 'bump') P.rc++; else if (kind === 'set') P.st++; else if (kind === 'block') P.bt++;
  if (MREC.save && MREC.save.id !== id) mrecPf(MREC.save.id).fs++;   // 救起來的球有人再碰到＝救球成功
  MREC.save = null;
  MREC.last = { id, kind, team, role: VM.six ? VM.role?.[id] : null, t: performance.now() };
  // 對手的攻擊：攔網碰到、或第一下去接的人碰到後就死球＝打手出界、接飛，得分要算給攻擊手（vmPerfPoint 用）
  if (!['spike', 'tip', 'hit'].includes(kind) && prev) { const A = ['spike', 'tip', 'hit'].includes(prev.kind) ? prev : prev.kind === 'block' && prev.team === team ? prev.atk : null; if (A && A.team !== team) MREC.last.atk = A; }
  if (prev && prev.kind === 'serve' && prev.team !== team) MREC.last.srv = prev;
  if (kind !== 'block' && kind !== 'serve' && VM.touch) {
    const T = VM.touch, same = T.team === team; MREC.last.n = same ? T.n + 1 : 1;   // 這隊的第幾下（這時規則還沒判這一下）
    if ((kind === 'set' || kind === 'bump') && MREC.last.n === 2 && (T.last !== id || T.blk)) {   // 第二下＝舉球（追不到用下手舉也算）
      const g = VM.poss?.[team]?.grade, poor = g === 'B' || g === 'C', q = vmSetGood(team, id, b, poor), good = q === 2;
      P.sn++; if (good) { P.sg++; if (poor) P.sf++; } else if (poor) P.sb++;
      MREC.last.hit = q > 0; MREC.last.poor = poor;
    }
    // 隊友前一下就壞了：第一下接到 C、或舉到沒人打得到的地方 → 後面的人硬追去救沒救成，算前面那個人的
    if (prev && prev.team === team && prev.id !== id && same && !T.blk) {
      if (MREC.last.n === 2 && VM.poss?.[team]?.grade === 'C' && !MREC.last.hit) MREC.last.cul = { id: prev.id, k: 'eb' };
      else if (MREC.last.n === 3 && prev.n === 2 && prev.hit === false) MREC.last.cul = prev.cul || { id: prev.id, k: 'et' };
    }
    if (kind === 'bump' || kind === 'set') MREC.last.mate = vmPerfReach(team, id, b);
  }
  if (kind === 'spike' && prev && prev.kind === 'set' && prev.team === team && MREC.last.t - prev.t < 700) MREC.last.quick = true;
  if ((kind === 'spike' || kind === 'tip') && prev && prev.kind === 'set' && prev.team === team && prev.id !== id) MREC.last.setBy = prev.id;   // 這球是誰舉的（請享用吧！）   // 快攻：舉球到扣球不到 0.7 秒
  if (kind === 'tip' && VM.touch && VM.touch.team === team && VM.touch.n === 1) MREC.last.dump = true;   // 第二下就吊過去＝二次進攻
  if (kind === 'spike' && VM.touch && VM.touch.team === team && VM.touch.n === 1) MREC.last.self = true;   // 第二下就自己扣＝我自己來好了
  // 救回場外球：球在場外 2 m 以外，而且是被打飛出去的（前一下是自己隊碰的，或攔網碰出來的 touch out）
  if (b && VM.c && ['bump', 'set', 'hit'].includes(kind) && prev && (prev.team === team || prev.kind === 'block')) { const B = vmBallL(b); if (Math.abs(B.x) > 11 || Math.abs(B.z) > 6.5) MREC.save = { id, team }; }
  if (kind === 'spike') { const q = vmPos(id); MREC.last.az = q ? q.z : null; }   // 扣球時攻擊手站的左右位置（判斷直線）
  if (kind === 'spike' && b && b.v && b.m) { P.km = Math.max(P.km | 0, Math.min(SPK_KMH.max, Math.round(b.v.length() * 3.6))); const hh = Math.round(handH * 100); if (hh <= 450) P.hh = Math.max(P.hh | 0, hh); }   /* 12-16 週榜：這場最快扣球（km/h，上限 139）、最高打點（球心高度 cm）；伺服器照收下的擊球算，結算 d.perf 帶出去 */
  if (kind === 'block') { MREC.blkR[id] = (MREC.blkR[id] || 0) + 1; if (MREC.blkR[id] >= 10) mrecPf(id).wall = true;   /* 禁止通行：同一球內攔網碰到 10 次 */ }
}
//   who＝犯規的人（越中線、發球超時…）：算他的，不算最後碰球的人；null＝誰都不算（站位犯規）
//   how：'land'＝球落地、'cross'＝球打到標誌桿／從不能過的地方過網／標誌桿外側沒救回來；沒有＝人的犯規（持球、觸網…），犯規不補得分、也不免失誤
function vmPerfPoint(win, how, who) {   // 房主：得分歸給誰（最後碰球的人）；順便記絕處逢生
  const L = MREC.last; MREC.blkR = {}; MREC.last = null;
  if (MREC.save) { if (win === MREC.save.team) mrecPf(MREC.save.id).fs++; MREC.save = null; }   // 救起來後直接得分也算；救起來直接失分不算
  if (MREC.id) {   // 絕處逢生：對方到局末點（例：24）、我方還在 to−5 以下（例：20），最後這局是我方拿下
    const sc = [VM.sc[0] + (win === 0 ? 1 : 0), VM.sc[1] + (win === 1 ? 1 : 0)], deciding = VM.bestOf > 1 && (VM.sets?.[0] || 0) + (VM.sets?.[1] || 0) === VM.bestOf - 1, to = deciding ? (VM.six ? 15 : Math.min(15, VM.to)) : VM.to;
    for (const t of [0, 1]) for (const now of [VM.sc, sc]) if (now[1 - t] >= to - 1 && now[t] <= to - 5) MREC.cbF[t] = true;   /* 得分前、後的比分都看（例：20:24 這一刻） */
    if (Math.max(...sc) >= to && Math.abs(sc[0] - sc[1]) >= 2) { const w = sc[0] > sc[1] ? 0 : 1; if (MREC.cbF[w]) MREC.cb[w]++; MREC.cbF = [false, false]; }
  }
  if (MREC.id) MREC.tp[win] = (MREC.tp[win] || 0) + 1;
  if (!MREC.id && !vmIsPractice()) return;
  if (who !== undefined) { if (who) { const P = mrecPf(who); P.e++; if (L ? L.kind === 'serve' && L.id === who : true) P.es++; else P.ef++; } return; }
  if (!L || L.team < 0) return;
  if (L.team === win) {
    if (L.kind === 'serve') mrecPf(L.id).a++; else if (L.kind === 'block') mrecPf(L.id).b++; else if (['spike', 'tip', 'hit'].includes(L.kind)) mrecPf(L.id).k++;
    else if (how === 'land') mrecPf(L.id).op++;   // 接球、舉球直接過網落地
    if (L.kind === 'block' && L.atk && L.atk.team !== win) mrecPf(L.atk.id).kb++;
    if (L.kind === 'spike' && !L.quick && !L.self && L.role === 'OH') mrecPf(L.id).kc++;
    if (L.dump) mrecPf(L.id).md++;   // 二次進攻吊球得分
    if (L.quick) mrecPf(L.id).qk++;
    if (L.self) mrecPf(L.id).ss++;
    if (L.setBy) mrecPf(L.setBy).as++;   // 舉球助攻：攻擊手得分，舉球員記一顆   // 快攻直接落地得分（最後一下就是扣球，中間沒被攔網碰到）
    if (L.kind === 'spike' && VM.ball && VM.c) {   // 落點（球場座標）：直線＝攻擊手靠邊線、球沿同一條邊線下去；三米內＝落在對方三米線以內
      const B = vmBallL(VM.ball); if (L.az != null && Math.abs(L.az) > 2.2 && Math.abs(B.z - L.az) < 1.0 && Math.sign(B.z) === Math.sign(L.az)) mrecPf(L.id).kl++;
      if (Math.abs(B.x) < 3) mrecPf(L.id).ks++;
    }
  }
  else {
    // 球舉到打得到的地方、或第一下接到位（A），球卻沒人碰就落地：不是他的失誤
    const okPass = L.n === 1 && (L.kind === 'bump' || L.kind === 'set') && VM.grade?.team === L.team && VM.grade.g === 'A';
    const atk = ['spike', 'tip', 'hit'].includes(L.kind), err = (id, k) => { const P = mrecPf(id); P.e++; P[k]++; return P; };
    if (how && L.kind === 'block') mrecPf(L.id).bx++;   // 攔網碰到後落地、出界：對手打手得分，不是攔網的人失誤（以前 2 對 2 有三成的分數這樣算錯）
    else if (how === 'land' && L.n < 3 && (L.hit || okPass || L.mate)) { if (L.mate) err(L.mate, 'em'); }   // 隊友來得及卻沒碰：隊友漏接；沒人來得及就誰都不算
    else if (how && L.cul && !atk) err(L.cul.id, L.cul.k);
    else {
      const P = err(L.id, !how && L.kind !== 'serve' ? 'ef' : L.kind === 'serve' ? 'es' : atk ? 'ek' : L.n === 2 ? 'et' : 'eb');
      if (how && (L.poor || L.cul)) P.eh++;
    }
    const V = L.n === 1 && how && !okPass && L.srv; if (V && V.team === win) mrecPf(V.id).av++;   // 發球逼對手接飛
    // 對手接飛、打手出界：攻擊手得分、舉球手助攻（「影子排球員」、直線、三米內要直接落地，不在這裡算）
    const A = L.atk;
    if (how && A && A.team === win && !okPass) {
      const P = mrecPf(A.id); P.k++;
      if (A.kind === 'spike' && !A.quick && !A.self && A.role === 'OH') P.kc++;
      if (A.dump) P.md++;
      if (A.self) P.ss++;
      if (A.setBy) mrecPf(A.setBy).as++;
    }
  }
}
// 2026-12-14 使用者「各個動作得分都要有加分或扣分」：每個動作值幾分（扣球得分＝1）
const PF_PTS = { k: 1, b: 1, a: 1, av: 0.8, op: 0.7, as: 0.5, fs: 0.8, ra: 0.25, rb: 0.12, sg: 0.1, sf: 0.3, bt: 0.1, sv: 0.04, ek: -0.6, es: -0.5, eb: -0.5, et: -0.5, em: -0.4, ef: -0.6, bx: -0.15, kb: -0.35 };
function vmPerfPts(P) {   // 依結算畫面的格子分組（攻擊、攔網、發球、助攻、接球、救球、好舉球、救球舉球、失誤）
  const v = (...ks) => ks.reduce((s, k) => s + (P[k] || 0) * PF_PTS[k], 0);
  return { k: v('k', 'op', 'kb'), b: v('b', 'bx') + Math.max(0, (P.bt || 0) - (P.b || 0) - (P.bx || 0)) * PF_PTS.bt, a: v('a', 'av') + Math.max(0, (P.sv || 0) - (P.es || 0)) * PF_PTS.sv,
    as: v('as'), rc: v('ra', 'rb'), fs: v('fs'), sg: v('sg'), sf: v('sf'), e: v('ek', 'es', 'eb', 'et', 'em', 'ef') + (P.eh || 0) * 0.25 };   // eh＝隊友先接壞、舉壞才失誤：少扣一半
}
// 整場評分（0～100）：得分貢獻 40%＋效率 10%＋參與度 15%＋位置表現 25%＋比賽結果 10%（12-14 起失誤在得分貢獻裡就扣，效率佔少一點）；等級 S≥90、A≥75、B≥60、C≥40、D；全場最高＝MVP
// 12-22 使用者「要調整」（得分貢獻幾乎都滿分、參與度大家約 50、分數差距主要來自輸贏）→ 電腦對打約 70 場比過：得分貢獻倍率降低（90 分以上 39%→約 22%）、
//   位置表現改成每種動作照次數加權（以前只看最常做的那種：整場舉球的人舉得穩就拿滿）、接球看到位品質、參與度平均＝75；比賽結果 15→10、位置表現 20→25。
//   同位置強電腦比弱電腦多約 10 分（以前 6～7）；使用者選「拉回原本水準」：整體中位數維持約 73～74。game-core.mjs 同一份（台北要和網頁同時換）
function vmRateMatch() {
  const cl = (v) => Math.max(0, Math.min(100, v)), out = {};
  const score = VM.six || VM.bestOf > 1 ? VM.sets : VM.sc, total = (MREC.tp?.[0] || 0) + (MREC.tp?.[1] || 0);
  if (!Array.isArray(score) || score.length !== 2 || !score.every(Number.isFinite) || score.some((v) => v < 0) || score[0] + score[1] <= 0 || total <= 0) return { rate: out, mvp: null, bestLoser: null };
  const winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
  const average = total / Math.max(1, VM.team.reduce((sum, ids) => sum + ids.filter(Boolean).length, 0));
  for (const t of [0, 1]) {
    const ids = (VM.team[t] || []).filter(Boolean), n = Math.max(1, ids.length), share = (MREC.tp[t] || 0) / total;
    const setBonus = winner >= 0 && t !== winner && score === VM.sets && score[winner] > 1 ? 24 * Math.min(score[t], score[winner] - 1) / (score[winner] - 1) : 0;   // 多局輸了但有贏局：補一點（三戰兩勝輸 1:2 補 24、五戰三勝輸 1:3 補 12、2:3 補 24），還是比贏的一隊低
    const result = winner < 0 ? 50 : t === winner ? Math.max(65, Math.min(100, 65 + (share - 0.5) * 140)) : Math.min(60, Math.max(0, Math.min(45, 45 - (0.5 - share) * 150)) + setBonus);
    const touches = ids.reduce((sum, id) => sum + (mrecPf(id).t || 0), 0) || 1;
    for (const id of ids) {
      const P = mrecPf(id), pl = vmPerfPts(P), net = Object.values(pl).reduce((s, v) => s + v, 0);
      const contrib = cl(40 + (net / average) * 18);   /* 所有動作加減完：0＝40 分，失誤多會更低（12-22 倍率 24→18：以前大多頂到 100） */
      const err = P.e - 0.5 * (P.eh || 0);   // 隊友接不到位、硬追去舉的失誤只扣一半
      const eff = P.t ? cl(100 * (1 - (2.5 * err) / P.t)) : 0;   /* 失誤直接送對手一分 */
      const part = cl(75 + ((P.t / (touches / n)) - 1) * 50);   // 碰球次數跟隊上平均一樣＝75（12-22 以前＝50：大家都一樣、白白壓低總分）
      const main = [['st', P.st], ['rc', P.rc], ['sp', P.sp], ['bt', P.bt]].sort((x, y) => y[1] - x[1])[0];   // 這場主要在做什麼
      // 舉球：品質 70%（好舉球的比例；隊友接不到位而沒舉好的只算半球）＋助攻 30%（一半變助攻＝滿分）
      const setQ = P.sn ? cl((100 * P.sg) / (P.sn - 0.5 * P.sb)) : 0, setR = !P.st ? 0 : P.sn ? 0.7 * setQ + 0.3 * cl((P.as / P.st) * 200) : cl((P.as / P.st) * 200);
      const RS = [[P.st, setR], [P.rc, P.rc ? cl((150 * ((P.ra || 0) + 0.5 * (P.rb || 0) - (P.eb || 0))) / P.rc) : 0], [P.sp, P.sp ? cl((P.k / P.sp) * 190) : 0], [P.bt, P.bt ? cl((P.b / P.bt) * 200) : 0]], rn = RS.reduce((s, x) => s + (x[0] || 0), 0);
      const role = !rn ? 50 : RS.reduce((s, x) => s + (x[0] || 0) * x[1], 0) / rn;   // 12-22 每種動作照做的次數加權（接球看 A／B 到位、扣球看得分率）
      const rt = Math.round(0.40 * contrib + 0.10 * eff + 0.15 * part + 0.25 * role + 0.10 * result);
      // 戰力六角圖：攻擊、攔網、發球、接球、舉球、穩定（各 0～100）
      const hx = [P.sp ? cl((P.k / P.sp) * 110 + Math.min(P.k, 12) * 3.5) : 0, cl(P.b * 22 + P.bt * 4), P.sv ? cl((1 - P.es / P.sv) * 65 + P.a * 15) : 0,
        P.rc ? cl((1 - P.eb / P.rc) * 65 + Math.min(P.rc, 20) * 1.75 + P.fs * 8) : 0, P.st ? cl((P.sn ? setR * 0.65 : (P.as / P.st) * 130) + Math.min(P.st, 25) * 1.4) : 0, P.t ? Math.round(cl(100 * (1 - (1.5 * err) / P.t))) : 0].map((v) => Math.round(v));
      out[id] = { rt, gr: rt >= 90 ? 'S' : rt >= 75 ? 'A' : rt >= 60 ? 'B' : rt >= 40 ? 'C' : 'D', c: Math.round(contrib), f: Math.round(eff), p: Math.round(part), r: Math.round(role), w: Math.round(result), m: main[1] ? main[0] : '', hx, g: Object.fromEntries(Object.entries(pl).map(([k, v]) => [k, Math.round((v / average * 9.6 - (k === 'e' ? (100 - eff) * 0.1 : 0)) * 10) / 10])) };   // g＝每種動作讓總分加減幾分（結算畫面用）
    }
  }
  const best = (t) => (VM.team[t] || []).filter((id) => out[id]).reduce((id, next) => !id || out[next].rt > out[id].rt ? next : id, null);
  return { rate: out, mvp: winner < 0 ? null : best(winner), bestLoser: winner < 0 ? null : best(1 - winner) };
}
function vmSendResult() {   // 房主：比賽結束，把結果送給大家（也給自己）
  if ((NET.me !== 'srv' && !TRIAL && !VS_AI && (!ROOM || !ROOM.isHost)) || vmIsPractice() || !MREC.id) return;   /* B5：伺服器當房主時由伺服器送 */
  const RT = vmRateMatch();
  if (!Object.keys(RT.rate).length) return;
  const d = { e: 'result', roles: mrecLongestRoles(), rate: RT.rate, mvp: RT.mvp, bestLoser: RT.bestLoser, id: MREC.id, six: !!VM.six, bo: VM.bestOf || 1, sets: VM.sets ? [...VM.sets] : null, setLog: Array.isArray(VM.setLog) ? VM.setLog.map((x) => [...x]) : null, sc: [...VM.sc], team: VM.team, perf: MREC.pf, cb: [...MREC.cb], lv: VM_OPT.lv, human: VM.ai.size === 0, pts: VM.to, sec: Math.round((Date.now() - MREC.t0) / 1000) };
  if (VM.wire) d.session = VM.wire.session;
  if (NET.on) NET.tx.publish('vm', d);
  vmGotResult(d); MREC.id = '';
}
async function vmGotResult(d) {
  if (!d || typeof d.id !== 'string' || vmIsPractice()) return;
  const me = vmMe(), team = Array.isArray(d.team) ? d.team.findIndex((t) => Array.isArray(t) && t.includes(me)) : -1; if (team < 0) return;   // 觀眾不記
  const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;   // 有局數（6 對 6、2 對 2 多局）看局數
  if (!Array.isArray(A) || A.length !== 2 || !A.every(Number.isFinite) || A.some((v) => v < 0) || A[0] + A[1] <= 0) return;
  const won = A[team] > A[1 - team], sets = multi ? Math.max(1, d.sets[0] + d.sets[1]) : 1;
  const hp = (d.perf && d.perf[me]) || {}, clean = Object.values(MREC.local.sets).some((x) => x.n >= 10 && !x.f);
  const my = (d.rate && d.rate[me]) || null, mvp = d.mvp === me;
  const perf = { rt: my ? Math.max(0, Math.min(100, my.rt | 0)) : undefined, mvp, k: hp.k | 0, kc: hp.kc | 0, b: hp.b | 0, a: hp.a | 0, e: hp.e | 0, kl: hp.kl | 0, ks: hp.ks | 0, fs: hp.fs | 0, md: hp.md | 0, qk: hp.qk | 0, ss: hp.ss | 0, as: hp.as | 0, wall: !!hp.wall, p: MREC.local.p, clean, cb: Array.isArray(d.cb) ? d.cb[team] | 0 : 0 };
  if (MREC.local.lk > 0) perf.lk = MREC.local.lk;
  if (d.six && d.team.every(ids => ids.length === 6) && ['OH', 'S', 'MB', 'OPP'].includes(d.roles?.[me])) perf.role = d.roles[me];
  MREC.local = { p: 0, sets: {} };
  const spk = MREC.spk && MREC.spk.k > 0 ? { ...MREC.spk } : null; MREC.spk = { k: 0, h: 0 };   // 12-16 這場自己最快的扣球、最高打點（結算畫面）
  // 12-11 使用者「隊友突然不見、沒任何提示、卡在場上」：有人按回大廳＝棄權，伺服器送的結果沒有評分（rate 空的）→ 以前不開結算面板、積分賽也不會自動回大廳
  //   棄權、積分賽一律開面板（沒評分就空白），寫清楚誰離開
  const ff = d.forfeit && typeof d.forfeit === 'object' && d.forfeit.id !== me ? d.forfeit : null, ffWho = ff ? String(ff.name || vmName(ff.id) || '').slice(0, 24) : '';
  const MR = my || ff || netRanked() ? await import('./js/match-result.js').catch(() => null) : null;   // 結算面板（等級、六角圖、長條圖、解說、排名）
  if (MR) { try { MR.showMatchResult({ won, final: multi ? `局數 ${d.sets[0]}：${d.sets[1]}${Array.isArray(d.setLog) && d.setLog.length > 1 ? `（${d.setLog.filter((x) => Array.isArray(x) && x.length === 2).map((x) => x.join(':')).join('、')}）` : ''}` : `${d.sc[0]}：${d.sc[1]}`, scoreLabel: ff ? `${ff.team === team ? '隊友' : '對手'}${ffWho}離開比賽（棄權）・比分` : netRanked() ? '最終比分（伺服器裁判）' : '最終比分', my, isMvp: mvp, rate: d.rate, perf: d.perf, mvp: d.mvp, bestLoser: d.bestLoser, teams: d.team, myTeam: team, me, nameOf: vmName, teamLabel: vmTeamLabel, spk, st: { k: hp.k | 0, b: hp.b | 0, a: hp.a | 0, as: hp.as | 0, rc: hp.rc | 0, fs: hp.fs | 0, t: hp.t | 0, e: hp.e | 0, sp: hp.sp | 0, bt: hp.bt | 0, sv: hp.sv | 0, es: hp.es | 0, eb: hp.eb | 0, st: hp.st | 0, sn: hp.sn | 0, sg: hp.sg | 0, sf: hp.sf | 0, av: hp.av | 0, op: hp.op | 0, kb: hp.kb | 0, bx: hp.bx | 0, ek: hp.ek | 0, et: hp.et | 0, em: hp.em | 0, ef: hp.ef | 0 } }); unlockMouse(); vmResultHlBtn(); } catch (x) { console.warn('結算面板', x); } }
  if (VS_AI) { if (MR) MR.setTrialEnd({ home: trialHome, again: vsAiAgain }); else trialHome(); return; }   // 12-26 練習的「跟電腦打」：不算戰績、經驗、金幣、任務（使用者選的）
  if (GUEST) { if (MR) MR.setTrialEnd({ home: trialHome, again: trialAgain, login: () => guestLogin('record'), tip: LOGIN_TIP, spike: TRIAL && !spikedYet() && (() => { window.__leavingOk = true; VBExit('gym.html?site=bs-shenjing&practice=1&tutorial=atk'); }) }); else trialHome(); return; }   // 12-24 訪客（跟電腦打、訪客之間配對都是）：不記戰績、經驗、金幣，按鈕是「再打一場」「回大廳」
  // 12-24 使用者選「照算」：代打到打完＝中途離開，贏了不加分、也不給經驗。伺服器不會送戰績來，不要等 20 秒再寫「記錄失敗」
  if (d.subEnd) { MR?.setMatchRewardError(won && !/[?&](cup=\d+|mode=4v4)/.test(location.search) ? '電腦代打到打完，這場不加分也不給經驗' : '電腦代打到打完，這場不給經驗'); return; }
  try {
    const { recordMatch, recordMatchExtra, ACHIEVEMENTS, cachedProgress, EXP_PER_LEVEL } = await import('./js/progress.js');
    // 12-05 資安：伺服器裁判的比賽由伺服器記（經驗、金幣），這裡只等結果；只有自己電腦知道的完美接球、setter、浪子另外補（不給經驗金幣）
    const r = d.rec === 'srv' ? await srvRewardWait(d.id).then(async (x) => { if (!x.ok) throw new Error(x.why === 'daily' ? '今天記錄的場數到上限了' : '戰績記錄失敗（伺服器）'); const ex = x.r && !x.r.dup ? await recordMatchExtra(d.id, { p: perf.p, clean: perf.clean, lk: perf.lk }).catch(() => null) : null; return x.r && ex?.new?.length ? { ...x.r, new: [...(x.r.new || []), ...ex.new] } : x.r; }) : await recordMatch({ id: d.id, level: [3, 4, 5].includes(d.lv) ? d.lv : 3, human: !!d.human, won, sets, points: [15, 20, 25].includes(d.pts) ? d.pts : 25, seconds: clamp(d.sec | 0, 60, 4 * 3600), perf });
    if (MR) { if (!r) MR.setMatchReward(null); else if (r.dup) MR.setMatchRewardError('這場已經記過了'); else MR.setMatchReward(r, cachedProgress(), EXP_PER_LEVEL); }
    if (!r || r.dup) return;
    if (!MR) toast(`${won ? '贏了！' : '比賽結束'}${my ? `　評分 ${my.gr}・${my.rt}` : ''}${mvp ? '　MVP' : ''}　+${r.exp} 經驗　+${r.coins} 金幣${r.levelUp ? `　升到 Lv${r.level}！` : ''}`, 5200);
    (r.new || []).forEach((k, i) => setTimeout(() => toast(`解鎖成就「${ACHIEVEMENTS[k]?.name || k}」・可以套用稱號「${ACHIEVEMENTS[k]?.title || ''}」`, 3600), 4400 + i * 3800));
  } catch (e) { if (MR) MR.setMatchRewardError((e && e.message) || '戰績記錄失敗'); toast((e && e.message) || '戰績記錄失敗', 2600); }
}
// 12-05：等伺服器私下傳來這場的戰績（match-reward）；先到的先存著，最多等 20 秒
function srvRewardWait(id) {
  const m = srvRewardWait.m ||= new Map(), got = m.get(id);
  if (got && got.d) { m.delete(id); return Promise.resolve(got.d); }
  return new Promise((res) => { const t = setTimeout(() => { m.delete(id); res({ ok: false, why: 'timeout' }); }, 20000); m.set(id, { res: (d) => { clearTimeout(t); m.delete(id); res(d); } }); });
}
function srvRewardGot(d) {
  if (!d || typeof d.id !== 'string') return;
  const m = srvRewardWait.m ||= new Map(), w = m.get(d.id);
  if (w && w.res) w.res(d); else { m.set(d.id, { d }); if (m.size > 20) m.delete(m.keys().next().value); }
}
// 結算面板放「下載我的得分精華」；按「確定」關掉面板後，右下角的按鈕再出來
function vmResultHlBtn() {
  const d = $('mr-panel'); if (!d || typeof hlPanelBtn !== 'function') return;
  hlPanelBtn(d.querySelector('.mr-btns'), d);
  d.querySelector('[data-close]')?.addEventListener('click', () => { if (!RP.on) hlButton(true); });
}
// 我是不是這一波的舉球員（比賽：這一波指定的舉球員，或六人制專職舉球；練習：都算）
function vbIsSetter() {
  if (!VM.on) return !window.VBTutorial?.active || window.VBTutorial.view().section==='set';
  const me = vmMe(), t = vmTeamOf(me), P = VM.host ? VM.poss[t] : null, setter = P ? P.setter : VM.remoteSetters?.[t];
  return setter ? setter === me : !!(VM.six && VM.role && VM.role[me] === 'S');
}
// 大按鍵提示：這一球能做的動作全部列出來（中間的時機提示有對應按鍵就照它；球正往你這邊來＝接球）
function vbKeyCue(cue, touch) {
  const el = $('vb-keycue'), K = VBSettings.values.keys, kn = (a) => (K[a] === 'Space' ? 'Space' : VBSettings.keyName(K[a]));
  const rows = [], k = cue && cue[0];
  if (!touch && (VM.on || VB.npc) && !walk.paused && !walk.setAim && !walk.setQ) {   // 已經抬手就不再叫你按
    const second = VM.on && vmSecond();   // 第二球：Q／E 是舉球，不是上手接球
    const ct = vbCourt(), net = ct && Math.abs(ct.lx) < 4.5 && vbIsSetter();   // 舉球員：右鍵＝貼網吊到對面三米線中間
    if (VB.target && !walk.hold && !walk.recv && !walk.ohQ) rows.push([kn('v'), VB.assistM > 0 ? '按住接球（會自己跑過去）' : '按住接球（滑鼠左右＝換左右手高低）'], ...(second ? [[kn('sf'), '按住正舉'], [kn('oh'), '按住背舉']] : [[kn('sf'), '按住上手接球']]));
    if (k === 'jump') rows.push([kn(' '), '跳']);
    else if (k === 'hit') rows.push([K.atk ? kn('atk') : 'Left', '攻擊'], ['Right', '吊球']);
    else if (k === 'set') { if (!rows.length) rows.push([kn('sf'), vmThird() ? '按住送過網' : '按住正舉'], ...(vmThird() ? [] : [[kn('oh'), '按住背舉']])); if (net) rows.push(['Right', '吊球']); }
    else if (k === 'block') rows.push([kn('b'), '攔網']);
  }
  if (!rows.length) { el.hidden = true; if (el.dataset.k) el.dataset.k = ''; return null; }   /* 12-17 一樣就不寫 */
  const id = rows.map((r) => r.join('|')).join(',');
  if (el.dataset.k !== id) {   // 換成別的提示才重畫（順便重播彈出動畫）
    el.dataset.k = id;
    el.innerHTML = rows.map(([key, act]) => `<div><kbd${[...key].length > 2 ? ' class="long"' : ''}>${key}</kbd><b>${act}</b></div>`).join('');
  }
  el.hidden = false; return rows;
}
// 接觸時機：球快到你要碰的地方時，球外面出現一個縮小的圓圈（縮到貼住球＝現在）
function vbUpcoming() {
  if (okOn()) { const P = OK1.ph; return P && P.b && P.t != null && P.t > -0.1 && P.t < 0.9 && !OK1.pr ? { b: P.b, t: Math.max(0, P.t), kind: P.act } : null; }   /* 跟大鍵的圈同一個時間 */
  let best = null; const now = performance.now(), cy = camera.position.y;
  const consider = (b, t, kind) => { if (t != null && t > -0.05 && t < 1.0 && (!best || t < best.t)) best = { b, t, kind }; };
  if (walk.air && !walk.air.block && !(walk.swing && walk.swing.done)) { const H = vbHand(); for (const b of balls) { if (b.rest > 0.3) continue; const d = b.m.position.distanceTo(H); if (d < 3) consider(b, (d - 0.3) / Math.max(3, b.v.length() * VB.ts), 'atk'); } }
  const J = vbJumpIn(); if (J) consider(J.b, J.t, 'atk');
  const myT = VM.on ? vmTeamOf(vmMe()) : -1, P0 = VM.on && VM.host && myT >= 0 ? VM.poss[myT] : null;
  const remoteSet = VM.on && !VM.host && myT >= 0 && VM.remoteSetters?.[myT] === vmMe() && VM.tc && VM.tc[0] === myT && VM.tc[1] === 1;   /* WEB-023：加入者沒有 VM.poss，用同步來的舉球員與觸球數 */
  if (walk.setAim || walk.setQ || remoteSet || (P0 && P0.setter === vmMe() && P0.stage === 1)) for (const b of balls) { if (b.rest > 0.3 || b.mine || Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) > 6) continue; const pr = vbPredict(vbTruePos(b), b.v, cy + 0.3); if (pr) consider(b, pr.t, 'set'); }
  if (VB.target) { const pr = vbPredict(vbTruePos(VB.target.b), VB.target.b.v, 0.8, VB.target.b); if (pr) consider(VB.target.b, pr.t, 'recv'); }
  return best;
}
function vbScreen(p) {
  const S = typeof VIEW_SNAP !== 'undefined' && VIEW_SNAP.f === frameNo ? VIEW_SNAP : null;   /* 這一格已經畫過：照畫的那一下的鏡頭（第一人稱前傾、跟頭會移鏡頭，畫完才移回來；02-render-setup） */
  const v = lensNdc(S ? p.clone().applyMatrix4(S.inv).applyMatrix4(S.pm) : p.clone().project(camera)); if (v.z > 1 || v.z < -1) return null;
  const { cv, ui } = viewBox();
  const d = Math.max(0.3, (S ? S.pos : camera.position).distanceTo(p)), r = (BALL_R / d) * (cv.height / 2) / Math.tan(((S ? S.fov : camera.fov) * Math.PI) / 360) * (1 + LENS.k);   /* 廣角鏡頭：畫面中間放大 1+k 倍 */
  return { x: ((v.x + 1) / 2) * cv.width + cv.left - ui.left, y: ((1 - v.y) / 2) * cv.height + cv.top - ui.top, r };
}
// 畫面輸出時（鏡頭已經是最後要用的那個）再算圓圈的位置
function rkUpcoming() {
  if (!RK.on || RK.phase !== 'rally') return null;
  const me = RK.P[RK.my]; if (!me || me.sw || (me.swing && me.swing.t < 0.25)) return null;
  const id = rkIdeal(me); if (!id) return null;
  const t = id.t - RK_SW; return t > -0.06 && t < 1.0 ? { b: { m: RK.ballM }, t, nowT: 0.05 } : null;
}
// 這一格球實際畫在哪（連線平滑、拉到手上、貼地抬高都算進去）：光圈畫在這裡，時機圈也要對這裡
function vbDrawnAt(m) { const u = m.userData; return u.drawAt && u.drawF === frameNo ? u.drawAt : m.position; }
function vbDomFx() {
  const ring = $('vb-ring'), up = RP.on ? null : window.__rkOn ? rkUpcoming() : vbUpcoming(), sp = up && vbScreen(vbDrawnAt(up.b.m));   /* 12-17 使用者「第一人稱（電腦）看時機圈都沒對好」：以前對球的原始位置，畫面上的球（和光圈）已經被拉到手上／平滑過 */
  if (!sp) ring.hidden = true;
  else { const k = clamp(up.t / 0.9, 0, 1), r = Math.max(9, sp.r * (up.b.m.userData.drawK || 1)) * (1.2 + k * 2.8); ring.hidden = false; ring.style.left = sp.x + 'px'; ring.style.top = sp.y + 'px'; ring.style.width = ring.style.height = 2 * r + 'px'; ring.dataset.k = up.t < (up.nowT ?? 0.12) ? 'now' : 'soon'; }
  VB.fx = (VB.fx || []).filter((f) => { const age = performance.now() - f.t0; if (age > 900) { f.el.remove(); return false; } const q = vbScreen(vbDrawnAt(f.b.m)); if (q) { f.el.style.left = q.x + 'px'; f.el.style.top = q.y + 'px'; } return true; });
}
// 碰到球的那一刻：PERFECT（金）／GOOD（綠）／BAD（紅）
function vbFx(b, q, word) {
  if (!window.VBTutorial?.active) return;   /* 12-07 使用者：PERFECT／GOOD／BAD 不顯示（新手教學才顯示） */
  const g = word ? [word, '#9AA4B2'] : q >= 0.88 ? ['PERFECT', '#F2B705'] : q >= 0.6 ? ['GOOD', '#3DD68C'] : ['BAD', '#FF5A5F'];
  const el = document.createElement('div'); el.className = 'vb-fx'; el.style.color = g[1]; el.innerHTML = `<i></i><b>${g[0]}</b>`;
  $('walk-ui').appendChild(el); VB.fx = VB.fx || []; VB.fx.push({ el, b, t0: performance.now() });
}
function vbTurn(dt) { const t = walk.turn; if (!t) return; t.t -= dt; let d = t.yaw - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.yaw += d * Math.min(1, dt * 9); walk.pitch += (0.32 - walk.pitch) * Math.min(1, dt * 6); if (t.t <= 0) walk.turn = null; }
// 比賽中：球在對面那一邊（越過網子那個平面）就碰不到，手不能伸過網接、舉、打、推；攔網另外算
function vbOwnSide(b) {
  if (b.langzi && VM.on) return false; /* WEB-022 裝飾球排除接球、舉球與攻擊選球。 */
  if (!VM.on || !VM.c) return true;
  const team = vmTeamOf(vmMe()); if (team < 0) return true;
  if (VM.ext && (VM.ext.team !== team || (VM.host ? VM.touch.n : VM.tc ? VM.tc[1] : 1) <= 1)) return VM.ext.team === team;   // 救球中：對手完全不能碰；救球的隊在對面也能碰，但第二球碰過之後要等球回來才能打第三球
  const [lx] = toLocalOf(VM.c, b.m.position.x, b.m.position.z); return lx * vmSide(team) > -0.02;
}
// 我這隊正在救標誌桿外側的球
function vbExtMine() { return VM.on && !!VM.ext && VM.ext.team === vmTeamOf(vmMe()); }
// 球下一格會在哪裡（比賽中觸球判斷用：最近的那一刻就碰，不等球跑過頭）
function vbNext(b) { const h = (VB.dt || 1 / 60) * VB.ts; return new THREE.Vector3(b.m.position.x + b.v.x * h, b.m.position.y + b.v.y * h - 4.9 * h * h, b.m.position.z + b.v.z * h); }
function vbUpdate(dt) { VB.dt = dt; emoStep(dt); sprayStep(); vbBlockHands(dt); vbRecvHands(dt); hands.position.x += ((walk.air && walk.air.block ? (walk.blkShift || 0) * 0.5 : 0) - hands.position.x) * 0.4;   /* 第一人稱攔網的雙手跟著左右移 */ vbAimRing(); vbTurn(dt); vbParts(dt); vbSwingStep(dt); vbOverheadStep(); vbRecvStep(); vbSetStep(); vbNpcStep(dt); vbCamAssist(dt); vbRings(); vbCue(); }
const TP = { manual: null, av: null, ball: null, saved: null };
function tpActive() { if (!walk.on || window.__rkOn || RP.on || (walk.sit && !LOBBY_MODE) || walk.paused) return false;   /* 大廳：坐下也看得到自己（坐在椅子上） */ const lock = roomViewLock(); if (lock) return lock === 'third';   /* 房主規定的視角；TP.manual 不動，比賽結束就換回自己原本的 */ return TP.manual != null ? TP.manual : VBSettings.values.third && (VM.on || !!VB.npc || (TUT_COACH.id === 'atk' && !TUT_COACH.drill) /* 12-27 攻擊段跟比賽一樣第三人稱 */ || (typeof pfPracT === 'function' && pfPracT())); }   /* 2026-12-02 使用者：手機也先第一人稱（按右上「視角」換） */
// 我現在的全身姿勢：[姿勢, 這一格靠近的比例]
// 助跑：有舉過來的球、你正往攻擊點跑（4 m 內、有速度）→ 手往後擺的程度（越接近攻擊點擺越後面）
function vbApproachK() {
  { const js = walk.jserve, A = js && !js.hit && !walk.air && js.auto; if (A) return js.t < A.go ? 0 : clamp((0.3 - (A.up - js.t)) / 0.16, 0, 1); }   /* 手機跳發：起跳前最後一步，雙手甩到後面 */
  const sp = VB.setSpot; if (walk.air || walk.swing || walk.hold || !sp || sp.jumped || performance.now() > sp.until || !balls.includes(sp.b)) return 0;
  const d = Math.hypot(sp.x - walk.x, sp.z - walk.z), v = walk.vel ? Math.hypot(walk.vel[0], walk.vel[1]) : 0;
  return d < 4 ? clamp((4.2 - d) / 2.4, 0, 1) * clamp((v - 1.0) / 1.2, 0, 1) : 0;
}
// 空中：雙手由後往前往上甩 → 拉弓躬身 → 制空（時間表在 07-net.js avAirPose）
function vbAirPose() { if (walk.air && walk.air.swung && !walk.charge && !(walk.swing && !walk.swing.done)) return AVP.spikeFollow;   /* 揮完手：收手等落地；又按住蓄力或再揮一次才重新拉弓 */
  if (walk.air && walk.air.plain) return walk.charge || walk.swing ? AVP.jpCock : avJumpPose(walk.air.t);   /* 原地跳：一般跳，按攻擊才抬手 */
  return avAirPose(walk.air ? walk.air.t : 1); }
// 揮臂第一段（手肘先帶）做到哪 0～1。12-14 使用者「躬身不夠久」：以前一放開就收弓、0.14 秒內手肘帶完，再等球來 → 改成看球還要多久到手邊，剩 0.08 秒才開始帶，之前都撐著弓。只影響畫面，打到球的時機照舊
const LEAD_T = 0.08;
function vbLeadK(s) {
  const H = vbHand(), A = walk.air || {}; let tc = null;
  for (const b of balls) {
    if (b.rest > 0.3 || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue;
    const d = b.m.position.clone().sub(H), k = VB.ts || 1, v = new THREE.Vector3(b.v.x * k - (A.vx || 0), b.v.y * k - (A.vy || 0), b.v.z * k - (A.vz || 0));   // 球相對於手的速度
    if (d.length() > 2.6) continue;
    const t = clamp(-d.dot(v) / Math.max(0.01, v.lengthSq()), 0, 0.6); if (tc == null || t < tc) tc = t;
  }
  const want = tc == null ? (s.t - 0.1) / 0.14 : 1 - tc / LEAD_T;   // 附近沒有球（揮空）：跟以前差不多
  return (s.lead = Math.max(s.lead || 0, clamp(Math.max(want, (s.t - 0.5) / 0.1), 0, 1)));   // 只往前不倒退；最慢 0.6 秒一定會揮
}
function myAvPose() {
  if (walk.emote?.keyframes) return [emoKeySample(walk.emote.k, (performance.now() - walk.emote.t0) / 1000, walk.emote.dir).pose, 1];
  const fast = 0.55, k = 0.3, game = VM.on || VB.npc;
  if (walk.sit) return [AVP.sit, 0.3];   // 坐下（大廳第三人稱看得到）
  if (walk.dive || walk.down > 0) { const dp = avDivePose(walk.diveDir || 0, !walk.dive); return [!walk.dive && walk.down < 0.3 && walk.diveFish !== 'slip' ? avMix(dp, AVP.ready, 1 - walk.down / 0.3) : dp, fast]; }   // 撲出去→倒地→撐起來。跟下面的 av.fall 要同一格換，不然新角色兩手先往上甩一下才接動捕；12-29 使用者「撲救反應感覺不夠即時」：以前晚 0.06 秒才換 → 按下去下一格就換
  if (walk.emote && performance.now() < walk.emote.until) return [emoPose(walk.emote.k, (performance.now() - walk.emote.t0) / 1000), k];   // 擊掌、嘲諷
  if (walk.air && walk.air.block) return [avBlockPose(walk.blkShift || 0), fast];   // 攔網：雙手跟著滑鼠往左右移
  if (walk.swing) {   // 揮臂：還沒碰到球＝拉弓；碰到之後 0.07 秒是擊球那一下、接著收到身體另一側
    const s2 = walk.swing; if (s2.dump) return [s2.done ? AVP.setPush : AVP.setReady, fast];   // 舉球員吊球：雙手在額頭上方準備、碰到就往外推
    if (!s2.done) { const base = walk.air ? vbAirPose() : avMix(AVP.idle, AVP.gndUp, 0.85); return [walk.air ? avMix(base, walk.air.plain ? AVP.jpLead : AVP.airLead, vbLeadK(s2)) : base, fast]; }   /* 按下揮臂到碰到球之間：手肘先往前帶（2026-11-25 使用者：手肘先帶、再依序甩出去） */
    const e2 = s2.t - s2.doneT; return [e2 < 0.07 ? AVP.spikeHit : avMix(AVP.spikeHit, AVP.spikeFollow, (e2 - 0.07) / 0.2), 0.6];
  }
  if (walk.jserve && walk.jserve.free && !walk.jserve.hit && !walk.air && !walk.jumpPrep && walk.jserve.t < (walk.jserve.auto ? walk.jserve.auto.toss : JS_REL + 0.4)) return [avTossPose(walk.jserve.t, JS_REL, !walk.jserve.spin), 0.6];   // 新發球：只有拋球這一下是固定動作，拋完自己跑
  if (walk.jserve && !walk.jserve.free && !walk.jserve.hit && !walk.air) {   // 跳發：中線高拋 → 看球 → 小碎步 → 左（大）→ 右（大、雙手往後）→ 左併上（照 06-interact 的 JS_MOVE 時間）
    const t = walk.jserve.t, ap = { ...AVP.approach, head: [-0.45, 0], gait: 0 };
    const K = [[0, AVP.hold], [0.16, AVP.jsPrep], [JS_REL, AVP.jsToss], [0.5, AVP.jsWatch], [0.62, AVP.jsShufR], [0.74, AVP.jsShufL], [0.86, AVP.jsShufR], [1.12, AVP.jsStepL], [1.34, AVP.jsStepR], [1.46, ap]];
    let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++;
    const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a ? 1 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    return [avMix(a[1], b[1], u * u * (3 - 2 * u)), t < JS_REL ? 0.6 : 0.5];
  }

  if (walk.serve) { const t2 = walk.serve.t; return [t2 < 0.5 ? AVP.serveToss : t2 < 0.62 ? avMix(AVP.serveToss, AVP.spikeHit, (t2 - 0.5) / 0.12) : avMix(AVP.spikeHit, avMix(AVP.spikeFollow, AVP.idle, 0.3), (t2 - 0.62) / 0.25), 0.5]; }
  if (walk.jumpPrep) return [walk.setAim ? { ...AVP.setReady, hip: AVP.jpDip.hip, kn: AVP.jpDip.kn } : walk.jumpPrep.plain ? AVP.jpDip : avPrepPose(walk.jumpPrep.t), fast];   // 第三人稱前搖：蹲低、雙手甩到後面
  if (walk.air && !vbAirSet()) return [vbAirPose(), walk.air.plain ? 0.4 : 0.6];   // 空中舉球（跳舉）往下走，用舉球的手
  if (walk.chargeArm && !walk.air && !walk.jserve && !walk.hold && TP.av && TP.av._spk && TP.av._spk.pre) return [avMix(AVP.idle, AVP.gndUp, 0.85), 0.28];   // 12-30 站在地上按住攻擊、球快到手邊了：手先往後拉起來等放開（以前手一直垂著，放開才一格跳上去）
  if (walk.landT && performance.now() - walk.landT < 220) return [AVP.land, 0.4];
  if (walk.flash > 0 && (pose === 'setPush' || pose === 'setBack' || pose === 'setBackOut')) return [vbSetLegs(pose === 'setPush' ? AVP.setPush : AVP.setBack, true), fast];
  if (walk.setQ || walk.setAim) return [vbSetLegs(walk.setAim?.back || walk.setQ?.manual?.back ? AVP.setBackReady : AVP.setReady), k];
  if (walk.flash > 0 && pose === 'bumpHit') return [AVP.bumpHit, fast];
  if (walk.recv) {   // 2026-12-06 使用者：第三人稱也要看得出按 V 的時機——手臂跟第一人稱一樣從斜下抬到平（20 度＝姿勢表原本的角度）
    const B0 = (!!walk.crouch || !!globalThis.document?.body?.classList.contains('touch-ui')) ? AVP.bump : AVP.bumpStand, da = walk.recv.dive ? 0 : ((vbRecvArmDeg() - RECV_ARM.best) * Math.PI) / 180;
    const Bp = da ? { ...B0, sh: [[B0.sh[0][0] + da, B0.sh[0][1]], [B0.sh[1][0] + da, B0.sh[1][1]]] } : B0;
    return [avRecvPose(Bp, walk.recv.hold ? walk.recvTilt || 0 : 0), 0.4];   // 站著接（V）／蹲低接（Ctrl＋V）
  }   // 站著接（V）／蹲低接（Ctrl＋V）
  if (walk.hold) return [AVP.hold, k];
  if (walk.crouch) return [AVP.crouch, 0.35];   // 按住 Ctrl：蹲低
  const ak = vbApproachK(); if (ak > 0) return [avMix(AVP.idle, AVP.approach, ak), 0.35];
  // 比賽中：在網前、對面有人要攻擊＝攔網準備；球在場上＝低重心準備姿勢
  // 比賽中：球正往你這邊來（會落在你 3.5 m 內）才壓低準備接；在網前、對面要攻擊才舉手準備攔網；其他時候自然站
  if (game && VM.phase === 'rally') {
    const ct = vbCourt(), B = VM.ball && balls.includes(VM.ball) ? VM.ball : null;
    if (ct && Math.abs(ct.lx) < 1.3 && B && !vbOwnSide(B)) return [AVP.blockReady, k];
    if (VB.target && VB.target.t < 1.6) return [AVP.ready, k];
  }
  if (VB.npc && VB.target) return [AVP.ready, k];
  return [AVP.idle, k];
}
function tpBegin(dt) {
  const tp = tpActive(), fb = !tp && fpbWant(), on = tp || fb; $('walk-ui').classList.toggle('tp', tp);   /* fb：第一人稱也畫自己的身體（11-z-fp-body.js） */
  FPBODY.act = fb;
  if (!on) { if (TP.av) { TP.av.g.visible = false; TP.ball.visible = false; } return false; }
  const kit = teamKit(VM.on ? vmTeamOf(vmMe()) : -1);
  if (TP.av && (TP.avCh !== myChar() || TP.av.gameKit !== kit)) { scene.remove(TP.av.g); TP.av = null; }   // 換了角色就重做
  if (!TP.av) { TP.avCh = myChar(); TP.av = vbWarmTakeMe(VM.on ? vmTeamOf(vmMe()) : -1) || makeAvatar(NET.color || '#F2B705', TP.avCh, VM.on ? vmTeamOf(vmMe()) : -1, readWornJersey() /* 12-07 比賽中也穿自己的球衣 */, true); scene.add(TP.av.g); if (!TP.ball) { TP.ball = newBallMesh(); scene.add(TP.ball); } }
  const av = TP.av, k = 1 - Math.exp(-dt * 14), E = camera.position.clone(), air = walk.air ? walk.air.y : 0;
  // 我的人形：位置、朝向、跑步擺腿、手臂姿勢（跟別人看到的一樣）
  av.g.visible = true; av.g.position.set(walk.sit ? walk.sit.x : walk.x, 0, walk.sit ? walk.sit.z : walk.z);   /* 坐著：畫在座位上（裁判椅、沙發），不是站起來前的位置 */
  av.realSeat = walk.sit ? walk.sit.eye - 0.62 : null;   /* 坐著：新角色的髖放在座位高度（眼睛高度往下約 62 cm） */ av.g.rotation.order = 'YXZ'; av.g.rotation.y = (walk.bodyYaw ?? walk.yaw) + Math.PI; /* 撲救倒地時身體方向鎖住 */ av.g.rotation.x = 0; av.fall = walk.dive || walk.down > 0 ? { a: 1, d: walk.diveDir || 0, fish: walk.diveFish === 'slip' ? 'slip' : !!walk.diveFish, t: walk.diveFish === 'slip' ? (performance.now() - (walk.slipT0 || 0)) / 1000 : walk.dive ? walk.dive.t : 0.45 + ((walk.down0 || 0.75) - walk.down) } : null; av.body.position.y += (air - av.body.position.y) * 0.6;
  const v = typeof HG !== 'undefined' && HG.on ? HG.v : walk.vel || [0, 0], sp = walk.air ? 0 : Math.hypot(v[0], v[1]); av.phase += dt * Math.min(12, sp * 5.5);
  if (VM.on) lifeFace(av, dt, v[0], v[1], fb || !!walk.air || !!av.fall || !!walk.recv || !!walk.setAim || !!walk.setQ || !!walk.swing || !!walk.jumpPrep || !!walk.emote, vmTeamOf(vmMe()));   // 第三人稱：轉身追球
  else lifeSolo(av);   // 練習模式：防守墊步
  av._quick = !fb; av._fpv = !!fb; const [mP, mk] = myAvPose(); avDrive(av, mP, !fb && dt > 1 / 60 ? 1 - Math.pow(1 - mk, Math.min(dt, 0.05) * 60) : mk, sp, air > 0.05);   // 12-26 姿勢是「每格走幾成」：手機張數低就比電腦慢 → 低於 60 張時照時間補回來
  { const js = walk.jserve, b = js && js.ball; av._srvBall = null;   // 12-10 發球（第三人稱）：球掉到手邊、或按下打的那一下，揮臂手伸到球後面（js/avatar-real.js spikeOnBall）；打出去後 0.15 秒手還跟著球
    if (b && !js.hit && js.t > 0.3) { const P = b.position, S = av.arms ? av.arms[av.left ? 1 : 0].getWorldPosition(new THREE.Vector3()) : null; if (S && (walk.swing || (P.y < S.y + 1.9 && P.y > S.y + 0.3 && Math.hypot(P.x - S.x, P.z - S.z) < 1.0 && js.v0 && js.v0.y - 9.8 * (js.t - JS_REL) < 0))) av._srvBall = b; }
    else if (b && js.hit && js.t - js.hitT < 0.15) av._srvBall = b; }
  { const js = walk.jserve; avTossHand(av, js && js.free && !js.hit && !walk.air && !walk.swing ? js.ball : null, js ? js.t : 9, JS_REL, js && !js.spin); }   // 拋球：手掌托著球往上送
  // 手上的球：第一人稱掛在鏡頭上，第三人稱改畫在人的手上
  TP.ball.visible = !!walk.hold; av._held = walk.hold && !skill.mode && av.hands ? TP.ball : null; TP.ball.userData.held = true; if (walk.hold) { if (!av._held) walk.hold.getWorldPosition(TP.ball.position); else avHeldBall(av, TP.ball.position); }   // 拿著球：畫在人的兩手中間（不跟鏡頭上下跑）
  TP.saved = { p: E, q: camera.quaternion.clone(), hv: hands.visible };
  hands.visible = false; if (walk.hold) walk.hold.visible = false;
  if (!tp) { camera.updateMatrixWorld(true); return true; }   // 第一人稱畫自己的身體：鏡頭不動
  // 鏡頭：在你右肩後上方（人不會擋住畫面中間），看你前方；不跑出建物
  const cp = Math.cos(walk.pitch), f = new THREE.Vector3(-Math.sin(walk.yaw) * cp, Math.sin(walk.pitch), -Math.cos(walk.yaw) * cp);
  const V = E.clone(); V.y += walk.jv || 0;   /* 起跳那一下補順的高度，只有畫面（06-interact.js jumpEase） */
  const pos = V.clone().addScaledVector(f, -3.0); pos.y += 0.85; pos.x += Math.cos(walk.yaw) * 0.6; pos.z -= Math.sin(walk.yaw) * 0.6;
  const cb = mapCamBox(), P = cb ? [[-cb[0], cb[1]], [cb[0], cb[2]]] : outlinePoly(), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);   /* 大型體育館：鏡頭到場邊擋板為止；沙灘、雪地、稻田：比人走得到的地方再外面一點（03-z-map-scene.js mapCamBox） */
  const inX = (x) => clamp(x, Math.min(...xs) + 0.3, Math.max(...xs) - 0.3), inZ = (z) => clamp(z, Math.min(...zs) + 0.3, Math.max(...zs) - 0.3);
  // 坐著、背後就是牆（靠牆的沙發）：鏡頭擺到前面看著自己，不然會卡在牆裡什麼都看不到（2026-11-25 使用者回報）
  if (walk.sit && Math.hypot(inX(pos.x) - pos.x, inZ(pos.z) - pos.z) > 0.4) {
    const fh = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw));
    pos.copy(E).addScaledVector(fh, 2.6); pos.y = E.y + 0.35; pos.x += Math.cos(walk.yaw) * 0.5; pos.z -= Math.sin(walk.yaw) * 0.5;
    pos.x = inX(pos.x); pos.z = inZ(pos.z); camera.position.copy(pos); camera.lookAt(E.x, E.y - 0.45, E.z); camera.updateMatrixWorld(true);
    return true;
  }
  if (typeof pfCam === 'function' && pfCam()) { pfPlace(dt, inX, inZ); pfBlend(dt); camera.updateMatrixWorld(true); return true; }
  if (okCam()) {   // 手機簡單操作：底線後面高處看全場（11-y-one-key.js）
    const c = okCamPlace(dt); camera.position.set(inX(c.x), Math.min(c.y, state.building.H - 0.3), inZ(c.z)); camera.lookAt(c.lx, c.ly, c.lz); camera.updateMatrixWorld(true); return true;
  }
  pos.x = inX(pos.x); pos.z = inZ(pos.z); { const lo = mapCamLow(pos.x, pos.z); if (walk.jserve) pos.y = lo + Math.log1p(Math.exp(4 * (pos.y - lo))) / 4; /* 發球抬頭：鏡頭沉到最低時慢慢停，不是撞到底 */ pos.y = clamp(pos.y, lo, state.building.H - 0.3); }
  const to = V.clone().addScaledVector(f, 2.5); camera.position.copy(pos); camera.lookAt(to); if (typeof pcFocus === 'function') pcFocus(dt, to);   /* 電腦：做動作時推近（11-y-z-pc-focus.js） */
  if (typeof pfBlend === 'function' && PF.bl) pfBlend(dt); camera.updateMatrixWorld(true);
  return true;
}
function tpEnd() {
  const S0 = TP.saved; if (!S0) return;
  camera.position.copy(S0.p); camera.quaternion.copy(S0.q); if (S0.fov) { camera.fov = S0.fov; camera.updateProjectionMatrix(); } hands.visible = S0.hv; if (walk.hold) walk.hold.visible = true; camera.updateMatrixWorld(true); TP.saved = null;
}
function vbStop() { VB.land = null; vbManualSetCancel(); if (TP.av) { TP.av.g.visible = false; TP.ball.visible = false; } TP.manual = null; vbClearAir(); walk.swing = null; walk.recv = null; walk.jumpPrep = null; walk.ohQ = null; walk.setQ = null; VB.setSpot = null; VB.target = null; if (VB.ringLand) { VB.ringLand.visible = VB.ringSet.visible = false; if (VB.ringFar) VB.ringFar.visible = false; } VB.ringEnd = VB.flyLand = VB.setSeen = null; if (VB.npc) vbNpcToggle(); }
// ---- 旁觀：別人的羽球／匹克球對戰，球照同一套物理飛給大家看
const RKV = new Map();
function rkSpectate(d) {
  // 球場：先用代號找；找不到（例如規劃還沒同步）就用訊息帶來的位置和方向
  const c = rkCourts().find((q) => q.key === d.key) || (d.cw ? { key: d.key, cx: d.cw[0], cz: d.cw[1], yaw: d.cw[2], k: d.cw[3] } : null); if (!c) return;
  let e = RKV.get(d.key);
  if (!e) { const m = rkBallMesh(c.k), sh = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false, ...FLOOR_PO })); sh.rotation.x = -Math.PI / 2; scene.add(m); scene.add(sh); e = { m, sh }; RKV.set(d.key, e); }
  e.c = c; e.path = rkPath(RK_SPEC[c.k], d.p, d.v); e.t = 0.05; e.p0 = d.p;
}
// 別人跟 AI 打：AI 的位置跟著他的狀態一起送過來，旁觀的人也看得到 AI 球員
function rkAiState() { if (!RK.on || RK.netOp) return undefined; const P = RK.P[-RK.my]; if (!P || !P.av) return undefined; const [x, z] = rkW(RK.c, P.x, P.z); return [+x.toFixed(2), +z.toFixed(2), +P.av.g.rotation.y.toFixed(2), P.swing ? (P.swing.over ? 7 : 8) : 6, RK.k]; }
function rkPeerAi(p2, a) {
  if (!a) { if (p2.aiAv) { scene.remove(p2.aiAv.g); p2.aiTag.element.remove(); p2.aiAv = null; } return; }
  if (!p2.aiAv) {
    const av = makeAvatar('#E5484D'), rk = makeRacket(a[4]); av.hands[0].add(rk);
    const el = document.createElement('div'); el.className = 'mp-tag'; el.textContent = `AI（${p2.n} 的對手）`; const tag = new CSS2DObject(el); tag.position.set(0, 2.05, 0); av.g.add(tag);
    av.g.position.set(a[0], 0, a[1]); scene.add(av.g); p2.aiAv = av; p2.aiTag = tag;
  }
  p2.aiT = a;
}
function rkSpecStep(dt) {
  for (const [key, e] of RKV) {
    e.t += dt; const pts = e.path.pts, last = pts[pts.length - 1];
    if (!last || e.t > last.t + 2.5) { scene.remove(e.m); scene.remove(e.sh); RKV.delete(key); continue; }
    let a = pts[0], b = last; for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1].t >= e.t) { a = pts[i]; b = pts[i + 1]; break; }
    const f = e.t >= last.t ? 1 : clamp((e.t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f;
    const [wx, wz] = rkW(e.c, x, z); e.m.position.set(wx, y, wz); e.sh.position.set(wx, 0.012, wz);
    if (e.c.k === 'bd' && b !== a) { const [bx, bz] = rkW(e.c, b.x, b.z); e.m.lookAt(bx, b.y, bz); }
  }
}

