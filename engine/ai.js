// 比賽引擎：AI 球員的大腦（B3）。網頁和台北伺服器共用。
// 由 tools 從 gym 搬過來：函式內容沒有改，只把用到的遊戲東西改成 G.名字（G 由使用的人提供，見 src/gym/game/13a-ai-engine.js）。
// G 需要提供：BALL_R、JUMP_G、NET、NETS、ROLE_SUPER、THREE、V6_BASE、V6_NAME、VM、VM_LEVELS、balls、ballsGroup、clamp、netBallHit、newBallMesh、rkGauss、serveVel、sfx、staCfg、staCost、state、toast、vbClearAir、vbHardDefl、vbImpact、vbLaunch、vbMarkSet、vbShotVel、vm6Front、vm6Idx、vm6P、vmBallL、vmL、vmLv、vmMe、vmOnTouch、vmOppPos、vmPos、vmPositionSetters、vmPredL、vmPro、vmProLv、vmRoomClamp、vmServer、vmSide、vmSmallCount、vmSmallLabel、vmTeamOf、vmW、walk、gameRandom（比賽專用亂數）
// 之後在伺服器上跑時，G 換成伺服器版本（沒有畫面，只有位置與規則）。
// 這裡能用的 G.名字 列在 engine/ai-deps.json（只有打包和檢查會讀，玩家不用下載）；要多用一個就加進去
import { applyCard, applyRookie, brainFor, DEFAULT_BRAIN } from './ai-brain.js';
import { netGate } from './rules.js';
export function createAi(G) {
  // 能力卡（a.prof＝{ style, s }，伺服器替 AI 帳號設定）套在程度上；戰術腦：訓練時 G.VM.brain[隊] 優先，再來是帳號自己的，最後是一般 AI 的
  function aiLv(a) {
    const base = G.vmLv(a); if (!a || (!a.prof && !(a.rk > 0))) return base;
    if (a._lvB !== base || a._lvR !== a.rk) { a._lvB = base; a._lvR = a.rk; a._lvC = applyRookie(a.prof ? applyCard(base, a.prof) : base, a.rk); }   // 能力卡、菜鳥程度（積分很低時更弱）
    return a._lvC;
  }
  function aiBrain(a) {
    const t = G.VM.brain && a && G.VM.brain[a.team]; if (t) return t;
    if (a && a._brain) return a._brain;
    if (a) a._brain = brainFor(a.prof || null);
    return a ? a._brain : DEFAULT_BRAIN;
  }
  // 真人的移動速度（AI 撞人要知道對方衝多快）：用比賽時間前後兩次的位置差估，瞬移（換位置、重新站位）不算
  function vmBodyVel(id, q) {
    const c = G.VM._bv || (G.VM._bv = new Map()); let e = c.get(id);
    if (!e) { e = { x: q.x, z: q.z, t: G.VM.t, vx: 0, vz: 0 }; c.set(id, e); return e; }
    const h = G.VM.t - e.t; if (h < 1e-4) return e;
    const vx = (q.x - e.x) / h, vz = (q.z - e.z) / h, ok = h < 0.5 && Math.hypot(vx, vz) < 7;
    e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; e.x = q.x; e.z = q.z; e.t = G.VM.t; return e;
  }
  function vmProSetter(team, passer, b = G.VM.ball) {
    if (!G.vmProLv() || !b || G.vmSmallCount() || G.VM.tactics === 'rotation') return null;
    const sp = G.vmPredL(G.vmBallL(b), 2.3); if (!sp) return null;
    const s0 = G.VM.team[team].find((id) => G.VM.role[id] === 'S' && id !== passer), far = (id) => { const q = G.vmPos(id); return q ? Math.hypot(q.x - sp.x, q.z - sp.z) : 99; };
    if (s0 && !G.VM.ai.has(s0)) return null;
    let best = s0 || null; for (const id of G.VM.team[team]) if (id !== passer && G.VM.ai.has(id) && (!best || far(id) < far(best) - 1.5)) best = id;
    return best;
  }
  /* 12-29 使用者「跳發的時候怎麼不是衝刺啊」：電腦跳發、跳飄也助跑——先站到底線後面，拋球、看球，越跑越快，在底線後起跳，往前飛著打。
     換誰發球那一刻就決定這球怎麼發（才知道要不要站後面），失誤率、球速、落點的算法照舊；後面沒地方跑（小場地）就照以前原地跳
     x＝離網幾公尺開始、T＝拋球到打幾秒、t0＝看球看到幾秒才起步、v＝起跳前跑多快、air＝空中往前多快（跟手機版真人的助跑 06-interact.js TOSS_RUN 同一組）；畫面拋的球在 13-match-6v6.js AI_TOSS_RUN，數字要一起改 */
  const SRV_RUN = { x: 11.9, min: 11.4, T: 1.7, t0: 0.59, up: 0.45, v: 4.8, air: 2.2 }, SRV_T = new WeakMap();
  const srvJump = function (type) { return type === 'jump' || type === 'jfloat'; };
  const vmSrvType = function (a) {
    const c = SRV_T.get(a), k = G.VM.srvSeq; if (c && c.k === k) return c;
    const L = aiLv(a), rk = aiBrain(a).srvRisk, S0 = L.serve || {}, S = { jump: (S0.jump || 0) * rk, jfloat: (S0.jfloat || 0) * rk, float: S0.float || 0 }, rt = G.gameRandom();
    const n = { k, type: a.slow ? 'std' : rt < S.jump ? 'jump' : rt < S.jump + S.jfloat ? 'jfloat' : rt < S.jump + S.jfloat + S.float ? 'float' : 'std', x: 0 };
    if (srvJump(n.type)) { const sd = G.vmSide(a.team), x = G.vmRoomClamp ? G.vmRoomClamp(sd * SRV_RUN.x, a.tz)[0] * sd : SRV_RUN.x; if (x >= SRV_RUN.min) n.x = x; }
    SRV_T.set(a, n); return n;
  };
  const vmSrvBack = function (a, sd) {   // 發球前站到後面；拋完看球時留在原地
    if (G.VM.phase !== 'serve' || G.vmServer() !== a.id) return;
    if (a.srvPlan) { if (a.srvPlan.run) { a.tx = a.x; a.tz = a.z; } return; }
    const n = vmSrvType(a); if (n.x) a.tx = sd * n.x;
    /* 2027-01-02 有人站在電腦的發球點上，電腦永遠擠不到定位、一直不發球（電腦發球沒有 8 秒規則，整場停住）→ 往旁邊讓 0.9 m 發 */
    for (const t of G.VM.team) for (const id of t) { if (id === a.id || G.VM.ai.has(id)) continue; const q = G.vmPos(id); if (!q || Math.hypot(q.x - a.tx, q.z - a.tz) > 0.8) continue; const z = q.z + (q.z > 0 ? -0.95 : 0.95); a.tz = Math.abs(z) < 4.3 ? z : q.z - Math.sign(q.z) * 0.95; }
  };
  const vmSrvReady = function (a, sd) {   // 到發球點了（平常 0.4 m 內）；該發球 1.5 秒後還到不了：人在底線外、離發球點 1.5 m 內就在原地發
    const e = Math.hypot(a.x - a.tx, a.z - a.tz), t = G.VM.t - G.VM.serveAt; return t > 0 && (e < 0.4 || (t > 1.5 && a.x * sd > 9.1 && e < 1.5));
  };
  const vmSrvRun = function (a, sd) {   // 助跑：越跑越快；起跳後往前飛
    const P = a.srvPlan; if (!P || !P.run || a.kt > 0) return;
    const e = G.VM.t - P.t0, u = G.clamp((e - SRV_RUN.t0) / (SRV_RUN.T - SRV_RUN.up - SRV_RUN.t0), 0, 1); a.vx = -sd * (P.jumped ? SRV_RUN.air : SRV_RUN.v * u); a.vz = 0;
  };
  function vmAiServe(a) {
    const sd = G.vmSide(a.team), err = G.gameRandom(), L = aiLv(a), sv = vmSrvType(a), type = sv.type, run = !!sv.x && Math.abs(a.x) > SRV_RUN.min - 0.4, sweet = srvJump(type) && G.gameRandom() < L.sweet;
    const g0 = vmPickGap(a, sd, 3, 8.3, 3.6); let tx = g0.tx, tz = g0.tz, net = false;
    const outK = type === 'jump' ? (sweet ? 1 : 1.8) : 1;   // 跳發比較容易失誤（沒打到甜蜜點更容易）
    if (err < L.out * 0.8 * outK) { if (G.gameRandom() < 0.5) tx = -sd * (9.6 + G.gameRandom() * 1.5); else tz = Math.sign(tz || 1) * (4.9 + G.gameRandom()); }
    else if (err < (L.out * 0.8 + L.net) * outK) net = true;   // 太平，掛網
    const jumpH = srvJump(type);
    // 12-10 使用者「看隊友拋球都沒看到球從手上離開到發出去」：以前打的那一刻才在空中生出球。改成先拋球（AI_TOSS 秒、pose 25／跳發 26，畫面照這個畫拋起來的球），
    //   跳發在打之前 0.45 秒起跳（跳到最高點打），時間到才真的發出去；發球的球路、失誤率照舊
    a.srvPlan = { type, sweet, tx, tz, net, run, t0: G.VM.t, jumped: false }; a.pose = jumpH ? 26 : 25; a.swingT = (run ? SRV_RUN.T : AI_TOSS[jumpH ? 1 : 0]) + 0.2;
  }
  // 12-28 使用者「積分賽爛的電腦跟體驗賽的電腦 扣球速要超慢 可能還會送嗆司回來」（12-23 體驗場固定 32 km/h＝AI_SLOW_SPK，還是太快）：對手多軟（0～1）。體驗場對面（a.slow）＝1，積分賽低分照菜鳥程度（ai-brain.js applyRookie 的 soft），其他人都是 0
  //   扣球：軟 1 約 27～30 km/h，一條高過網的弧線，揮臂照平常；球路往中後場（短球飛得太快，新手來不及）
  //   機會球：不是故意讓，是接壞、舉壞了只好送——①第一下直接彈過網 ②舉得又低又離網，攻擊的人墊過去
  const aiSoft = function (a) { return a.slow ? 1 : aiLv(a).soft || 0; };
  const SOFT = { v: [7.4, 8.4], cap: 15, pass: 0.07, set: 0.24 };   // v＝最軟的扣球球速（m/s）、cap＝軟 0 時的上限、pass／set＝最軟時第一下過網、舉壞的機率
  const AI_TOSS = [0.95, 1.05];   // 拋球到打的時間（一般、跳發）；13-match-6v6.js vmTossBall 用同一組
  function vmAiServeStep(a) {
    const P = a.srvPlan; if (!P) return;
    if (G.VM.phase !== 'serve' || G.vmServer() !== a.id) { a.srvPlan = null; a.pose = 0; a.swingT = 0; a.bs = 0; return; }
    const { type, sweet, tx: tx0, tz: tz0, net } = P, jumpH = srvJump(type), e = G.VM.t - P.t0, T = P.run ? SRV_RUN.T : AI_TOSS[jumpH ? 1 : 0];
    if (jumpH && !P.jumped && e >= T - 0.45 && a.y <= 0) { P.jumped = true; a.vy = aiJump(a, 4.2, 'jserve'); }   // 跳發／跳飄：跳起來在空中打
    a.bs = (type === 'jump' || type === 'std' ? -1 : 1) * Math.max(0.01, e);   // 拋了幾秒（負的＝會轉的高拋）：跟著位置一起送，加入者的拋球才對得上真的發出去的時間（12-14）
    if (e < T) return;
    a.bs = 0; a.srvPlan = null; const sd = G.vmSide(a.team), L = aiLv(a); let tx = tx0, tz = tz0;
    const p = new G.THREE.Vector3(...(() => { const [x, z] = G.vmW(a.x - sd * (jumpH ? 0.6 : 0.3), a.z); return [x, jumpH ? 3.25 : 2.4, z]; })()), [wx, wz] = G.vmW(tx, tz);   // 12-10 使用者選「改擊球點」：站發 2.6 → 2.4 m（手伸直搆得到；G.serveVel 照新高度算球路、照樣留過網餘裕）
    const m = G.newBallMesh(); m.position.copy(p); G.ballsGroup.add(m);
    const spd = a.slow ? 1 : type === 'jump' ? (sweet ? 28 + G.gameRandom() * 3 : 20 + G.gameRandom() * 5) : type === 'jfloat' ? 15 + G.gameRandom() * 2 : type === 'float' ? 12.5 : 13, g = type === 'jump' ? 14.3 : 9.8;
    let v = G.serveVel(p, wx, wz, spd, g, G.VM.c, 0, type === 'float' || type === 'jfloat' ? 0.45 : 0.22); if (net) v.y -= 1.6;   // 過網留餘裕：飄球會晃，留多一點
    const b = { m, v, rest: 0 }; m.userData.ball = b; G.balls.push(b);
    if (type === 'jump' || type === 'std') { const hv = Math.hypot(v.x, v.z) || 1, sq = typeof q === 'number' ? q : 0.8; b.spinW = new G.THREE.Vector3(v.z / hv, 0, -v.x / hv).multiplyScalar(type === 'jump' ? 45 + 25 * sq : 15); }   /* 跳發強上旋、一般發球輕上旋；飄球不轉 */
    if (type === 'jump') b.acc = new G.THREE.Vector3(0, -4.5, 0);   // 上旋：下墜比一般快
    if (type === 'float' || type === 'jfloat') b.float = { t: 0, w: 4.5 + G.gameRandom() * 3, ph: G.gameRandom() * 6.3, a: type === 'float' ? 4.5 : sweet ? 12 : 5 };   // 飄球
    while (G.balls.length > 8) { const old = G.balls.shift(); G.ballsGroup.remove(old.m); }
    a.pose = 4; a.swingT = 0.35; aiPay(a, 'serve');
    if (G.NET.on) G.netBallHit(b, 'serve');
    G.vbImpact(b, 'serve', 1);
    G.vmOnTouch(b, a.id, 'serve');
  }
  function vmFixSetter(team, P, p, passer) {
    if (!P.setter || !G.VM.ai.has(P.setter)) return;
    const eta = (id) => { const a = G.VM.ai.get(id); return a ? Math.hypot(a.x - p.x, a.z - p.z) / aiLv(a).speed + aiLv(a).react : 99; };
    const e0 = eta(P.setter); if (e0 <= p.t + 0.35) return;
    let best = null; for (const id of G.VM.team[team]) { if (id === passer || id === P.setter || !G.VM.ai.has(id)) continue; const e = eta(id); if (!best || e < best.e) best = { id, e }; }
    if (best && best.e < e0) { P.setter = best.id; P.fix = true; }
  }
  /* （下面幾個小工具用 const 寫：自動檢查 tests/engine-for-tests.cjs 會把 `function 名字(` 改成 __ai.名字，沒開放的函式就叫不到）
     12-22 接球輔助「按住接球＝喊我的」（使用者 12-22 要做，規格 競品研究/規格_接球輔助.md）：真人按住接球、而且照一般跑速 2.6 m/s 來得及跑到 → 電腦讓這一球。
     只在這一隊還沒碰到、對面打過來（含發球）的球；真人放開而且還沒碰到 → 交回原本要接的電腦。用本來就送的姿勢判斷（G.vmClaim），不多送訊息 */
  const vmClaimer = function (team, B) {
    if (typeof G.vmClaim !== 'function') return null;
    const p = G.vmPredL(B, 0.9); if (!p) return null;
    let best = null;
    for (const id of G.VM.team[team]) {
      if (!id || G.VM.ai.has(id) || !G.vmClaim(id)) continue;
      const q = G.vmPos(id), d = q ? Math.hypot(q.x - p.x, q.z - p.z) : 99;
      if (d <= 10 && d <= 0.8 + 2.6 * p.t && (!best || d < best.d)) best = { id, d };
    }
    return best && best.id;
  };
  const vmClaimFix = function (team, B, P, setterFor) {
    if (!P || P.stage !== 0 || G.VM.touch.team === team) return P;
    const c = vmClaimer(team, B);
    if (c && c !== P.passer && G.VM.ai.has(P.passer)) { if (!P.un) P.un = P.passer; P.passer = c; P.setter = setterFor(c); if (P.attacker != null) P.attacker = c; }
    else if (!c && P.un && P.passer !== P.un && !G.VM.ai.has(P.passer) && !(typeof G.vmClaim === 'function' && G.vmClaim(P.passer))) { const u = P.un; P.un = null; P.passer = u; P.setter = setterFor(u); if (P.attacker != null) P.attacker = u; }
    return P;
  };
  /* 12-23 使用者「全修」（健檢第 1、2 項）：
     一、球給了真人、真人沒去，旁邊的電腦也不補 → 以前一球只派一個人，派給真人就沒有備案（2 對 2、3～5 人、6 對 6 都是）。
        改成：真人正在過去、站在球旁邊、按住接球，或還來得及打舉過來的球 → 一定留給他；真人沒動、電腦再不跑就來不及了 → 換最快趕得到的電腦。真人後來自己到了球旁邊 → 還給他。
     二、沒輪到碰球的電腦離真人隊友遠一點（1.25 m；真人正要碰球時 1.7 m），準備快攻、攔網、要碰球的不受限 */
  const AI_BUSY = new WeakMap(), HV = new Map();   // AI_BUSY＝這一格正要碰球／攔網／快攻的電腦（電腦球員資料會傳到網路上，所以放旁邊）；HV＝真人這 0.15 秒的平均速度（連線的位置一格一格來，不能只看前後兩格）
  const vmHumVel = function (id, q) {
    let e = HV.get(id); const t = G.VM.t;
    if (!e || t < e.t || t - e.t > 0.6) { e = { x: q.x, z: q.z, t, vx: 0, vz: 0 }; HV.set(id, e); return e; }
    if (t - e.t >= 0.15) { const h = t - e.t, vx = (q.x - e.x) / h, vz = (q.z - e.z) / h, ok = Math.hypot(vx, vz) < 8; e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; e.x = q.x; e.z = q.z; e.t = t; }
    return e;
  };
  /* 12-26 使用者「2vs2 好像不太會刻意背舉…不然隊友還要繞去另一邊」「要，先量再改」：2 對 2 以前舉到真人「那一刻站的地方」，他還在斜斜往網前跑的話，球會落在他剛離開的地方
     （量過：接完球馬上跑的只差 0.1～0.2 m；晚起跑、舉球那一刻還在跑的差 0.3～1.7 m）→ 照他跑的路線算會跑到網前哪裡。沒在左右跑＝照舊；最多往前算 2.2 m；不會超過舉球員到另一邊（不變成背舉） */
  const vmRunTo = function (a, id, q) {
    if (!id || G.VM.ai.has(id)) return q; const v = vmHumVel(id, q), sd = G.vmSide(a.team), go = -v.vx * sd; if (Math.abs(v.vz) < 0.8) return q;
    const t = go > 1 ? G.clamp((q.x * sd - 2.1) / go, 0, 0.8) : 0.25; let z = G.clamp(q.z + G.clamp(v.vz * t, -2.2, 2.2), -3.6, 3.6);
    const side = q.z - a.z; if (Math.abs(side) > 0.3 && (z - a.z) * side < 0) z = a.z;
    return { x: q.x, z };
  };
  const vmDuty = (P) => (!P ? null : P.stage === 0 ? P.passer : P.stage === 1 ? P.setter : P.stage === 2 ? P.attacker : null);
  const vmHumCould = (id, B, P) => { if (P.stage !== 2) return false; const q = G.vmPos(id), h = G.vmPredL(B, 2.6); return !!(q && h && Math.hypot(h.x - q.x, h.z - q.z) - 0.9 <= 4.8 * h.t); };   // 舉過來的球：掉到打點以前真人還來得及
  const vmHumGoing = function (id, p, P) {   // 真人會去：在球旁邊／按住接球／正往球跑而且跑得到
    const q = G.vmPos(id); if (!q) return false;
    const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), v = vmHumVel(id, q); if (d < 1.4) return true;
    if (typeof G.vmClaim === 'function' && G.vmClaim(id) && d <= 0.8 + 3.6 * p.t) return true;
    const to = (v.vx * dx + v.vz * dz) / d; return to > 0.9 && d - 1.0 <= Math.max(3.6, to) * (p.t + 0.15);
  };
  /* 12-25 使用者「2 對 2 也蠻會搶的」：以前球一過來就照「誰離落點近」分好，分給電腦以後真人跑過去也不讓（量過：真人跑去接的 84 球被搶 35 球，都是真人已經到球旁邊）
     → 對面過來的球，真人正朝著落點跑、而且跑得到，或已經站在球旁邊（不比電腦遠）→ 換成他的，不用按住接球；他停下來、跑開，vmBackup 會再派電腦補。
     電腦已經快碰到球（0.25 秒內）就不換，免得兩個人都不接 */
  /* 12-27 玩家回報（積分賽 2 對 2）「人已經站在落點上，但ai隊友還是會跑來接球」，使用者「兩個都改」：
     一、球要落在前臂上，人本來就站在落點後面 0.8 m；以前停在 1 m 外就當他不接、把球要回去（量過：站 1 m 左右的球被搶 17～23%）→ 2 對 2 放寬到 1.25 m（2～4%，他真的不接時補位一樣多）
     二、電腦要去網前等舉球，常從他身邊 0.9 m 穿過去，看起來像要搶 → vmWide 繞開 */
  const HUM_NEAR = 1.25;
  /* 12-29 兩位玩家（積分賽 2 對 2、自訂房）「面前的也搶」「一直搶位置接球」，使用者「要」：量過，真人慢半拍才動時，電腦早就衝到球旁邊
     → 球落在真人附近（3.2 m 內、電腦沒有近 0.6 m 以上、他跑得到；貼網的球照舊電腦去）：他還沒動也先算他的，電腦停在 2 m 外，真的來不及才補（vmBackup）。
       2 對 2 量 1.5／2／2.5 m：衝過來 48% → 39／27／34%，掉球一樣多 → 選 2。
     站在落點 1 m 左右不動的照舊算他的，不補：試過最後一刻補，站好等球的人會被接走三成（12-27 使用者「人已經站在落點上，但ai隊友還是會跑來接球」） */
  const HUM_HIS = { r: 3.2, ai: 0.6, stop: 2 };
  const vmHis = function (id, p, da) {
    if (G.VM.steer) return false;   // 正在教學：誰接由教學管
    const q = G.vmPos(id); if (!q) return false; const d = Math.hypot(q.x - p.x, q.z - p.z);
    return d < HUM_HIS.r && d < da + HUM_HIS.ai && d - 1 <= 3.8 * p.t && (Math.abs(q.x) > 2 || d < 1.5);
  };
  const vmHumTake = function (team, B, P, setterFor) {
    const V = G.VM, T = V.touch; if (!P || P.stage !== 0 || T.team === team) return P;
    const give = (id) => { P.passer = id; P.setter = setterFor(id); if (P.attacker != null) P.attacker = id; return P; };
    const p = G.vmPredL(B, 0.9), key = V.srvSeq + '|' + T.team + '|' + T.n + '|' + T.last, S = V._ht || (V._ht = [null, null]); if (!p) return P;
    const still = (id) => { const q = G.vmPos(id); if (!q) return false; const v = vmHumVel(id, q), d = Math.hypot(p.x - q.x, p.z - q.z); return vmHumGoing(id, p, P) && (d < (V.six ? 1 : HUM_NEAR) || Math.hypot(v.vx, v.vz) > 0.6); };   // 站在這個距離外不動＝沒有要接
    if (!V.ai.has(P.passer)) {   // 讓給他了、他卻停下來或跑開 → 馬上還給原本要接的電腦
      if (P.ht && S[team] && S[team].id === P.passer && !(S[team].his && vmHis(P.passer, p, 99)) && !still(P.passer) && !(typeof G.vmClaim === 'function' && G.vmClaim(P.passer))) { const id = P.ht; P.ht = null; S[team] = { key, id: null, t: V.t }; return give(id); }
      return P;
    }
    const hb = V._hb && V._hb[team]; if (hb && hb.to === P.passer) return P;   // 剛剛真人沒去、已經派電腦補：照 vmBackup 的規則還
    const a = V.ai.get(P.passer), da = Math.hypot(a.x - p.x, a.z - p.z), w = S[team] && S[team].key === key ? S[team].id : null; if (!w && p.t < 0.25 && da < 1.2) return P;
    let best = null;
    for (const id of V.team[team]) {
      if (V.ai.has(id)) continue; const q = G.vmPos(id); if (!q) continue;
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01, v = vmHumVel(id, q), sp = Math.hypot(v.vx, v.vz), to = (v.vx * dx + v.vz * dz) / d, miss = sp > 0.1 ? Math.abs(v.vx * dz - v.vz * dx) / sp : 99;   // miss＝照這個方向一直跑，會從落點旁邊幾公尺過去
      const his = w === id && S[team].his ? vmHis(id, p, 99) : vmHis(id, p, da), ok = his || (w === id ? still(id) : (d < (V.six ? 1.1 : HUM_NEAR) && d < da + 0.3) || (to > 1.8 && miss < 1 && d - 0.9 <= Math.max(3.4, to) * p.t));
      if (ok && (!best || d < best.d)) best = { id, d, his };
    }
    if (!best) return P;
    S[team] = { key, id: best.id, his: best.his }; P.ht = P.passer; return give(best.id);
  };
  const vmBackup = function (team, B, P, setterFor) {
    const T = G.VM.touch, ids = G.VM.team[team]; if (!P || ids.length < 2) return P;
    const key = G.VM.srvSeq + '|' + T.n + '|' + T.team + '|' + P.stage, S = G.VM._hb || (G.VM._hb = [null, null]);
    if (S[team] && S[team].key !== key) S[team] = null;
    const give = (id, back) => {
      if (P.stage === 0) { P.passer = id; P.setter = setterFor(id); if (P.attacker != null) P.attacker = id; }
      else if (P.stage === 1) { P.setter = id; P.fix = true; }
      else { P.attacker = id; P.td = false; const a = G.VM.ai.get(id); if (a && !back) { a.runFor = P; a.run = false; a.atkLow = true; } }   // 臨時去救的攻擊球：站著打或推過去，不助跑起跳
    };
    const p = G.vmPredL(B, 0.9), hb = S[team], duty = vmDuty(P); if (!p || !duty) return P;
    if (hb && hb.to) {
      if (duty === hb.hum) { give(hb.to); return P; }   // 球還沒過網前每一格重新分工：照剛才的決定
      if (duty !== hb.to || hb.back) return P;
      const q = G.vmPos(hb.hum), a = G.VM.ai.get(hb.to), dh = q ? Math.hypot(q.x - p.x, q.z - p.z) : 99, claim = typeof G.vmClaim === 'function' && G.vmClaim(hb.hum) && dh <= 0.8 + 3.6 * p.t;
      let run = false; if (q && P.stage === 0 && dh > 0.01) { const v = vmHumVel(hb.hum, q), to = (v.vx * (p.x - q.x) + v.vz * (p.z - q.z)) / dh; run = to > 1.8 && dh - 0.9 <= Math.max(3.4, to) * p.t; }   // 剛派電腦補，他就跑過來了、而且跑得到：還他（電腦還沒到球旁邊時）
      if (T.last !== hb.hum && a && (claim || ((dh < 1.1 || run) && Math.hypot(a.x - p.x, a.z - p.z) > 1.3))) { give(hb.hum, true); hb.back = true; hb.to = null; }
      return P;
    }
    if (G.VM.ai.has(duty) || (hb && hb.back)) return P;
    if (vmHumGoing(duty, p, P)) { S[team] = null; return P; }
    let best = null;
    for (const id of ids) { if (!G.VM.ai.has(id) || T.last === id) continue; const e = vmReboundEta(team, id, p); if (!best || e < best.e) best = { id, e }; }
    if (!best) return P;
    const q = G.vmPos(duty), dh = q ? Math.hypot(q.x - p.x, q.z - p.z) : 99, lost = dh - 1.0 > 4.8 * p.t + 0.2;   // 真人用衝的也到不了
    if (best.e > p.t + 0.35 && !lost) return P;   // 電腦也來不及：不搶
    if (!vmHumCould(duty, B, P) && (lost || p.t <= best.e + 0.25)) { S[team] = { key, hum: duty, to: best.id }; give(best.id); }
    else S[team] = { key, wait: best.id, p, r: P.stage ? 1.8 : HUM_HIS.stop };   // 真人還沒動：最近的電腦先靠過來等（HUM_HIS.stop 外）
    return P;
  };
  const vmWaitSpot = function (a) {
    const w = G.VM._hb && G.VM._hb[a.team]; if (!w || w.wait !== a.id) return null;
    const dx = a.x - w.p.x, dz = a.z - w.p.z, d = Math.hypot(dx, dz); return d <= w.r ? { x: a.x, z: a.z } : { x: w.p.x + dx / d * w.r, z: w.p.z + dz / d * w.r };   /* 只有接對面來的球等在 2 m；舉球、扣球照舊 1.8（12-29：也改成 2 時，4 對 4 真人沒去打、電腦補第三下常打壞：每 100 分從 31 分變 42 分） */
  };
  const vmBrake = function (a) {   // 不要撞上真人隊友：越靠近，往他那邊衝的速度越小（1.3 m 外不管），左右照跑
    for (const id of G.VM.team[a.team]) { if (G.VM.ai.has(id)) continue; const q = G.vmPos(id); if (!q) continue;
      const dx = q.x - a.x, dz = q.z - a.z, e = Math.hypot(dx, dz); if (e > 1.3 || e < 0.01) continue;
      const vn = (a.vx * dx + a.vz * dz) / e, cap = 0.8 + Math.max(0, e - 0.7) * 4; if (vn > cap) { a.vx -= dx / e * (vn - cap); a.vz -= dz / e * (vn - cap); } }
  };
  /* 2027-01-02 使用者「AI球員亂移動 亂做一些不正常的事」：先數（交接/工具/電腦怪事.mjs），最多的是電腦隊友互撞——6 對 6 每一分撞 4～5 次，
     撞開 0.3 秒、再走、再撞，看起來就是一直抖。以前只會閃真人，電腦之間不閃。改成：
       誰先過：正要碰球、助跑、救場外球的最優先，攔網、等舉球的其次，其他人讓（rank）
       讓的人：快碰到就放慢（vmBrakeMate）；要去的地方被隊友擋住就從旁邊過、有急著過的隊友要撞上來就先站開一步（vmPassMate）
     要碰球的人完全不受影響，不會因為繞路來不及接 */
  /* 這一格每個電腦附近 3.4 公尺內的電腦隊友和先後順序：一格只算一次（台北省計算） */
  const MATES = { t: -1, v: null, m: new Map() }, NO_MATE = { r: 1, near: [] };
  const vmMatesOf = function (a) {
    const V = G.VM, M = MATES;
    if (M.t !== V.t || M.v !== V) {
      M.t = V.t; M.v = V; M.m.clear(); const all = [];
      for (const o of V.ai.values()) { const e = { o, r: vmRank(o), near: [] }; for (const q of all) { if (q.o.team !== o.team) continue; const dx = q.o.x - o.x, dz = q.o.z - o.z; if (dx * dx + dz * dz < 11.56) { q.near.push(e); e.near.push(q); } } all.push(e); M.m.set(o, e); }
    }
    return M.m.get(a) || NO_MATE;
  };
  const vmRank = function (a) { const P = G.VM.poss[a.team]; return G.VM.phase !== 'rally' ? (a.srvPlan ? 3 : 1) : a.run || a.ext || (P && vmDuty(P) === a.id && P.stage < 3) ? 3 : a.blk || (AI_BUSY.get(a) ?? -9) > G.VM.t - 0.04 ? 2 : 1; };
  /* 2027-01-02 6 對 6 死球後兩個前排換位，中間站著攔中：兩個人都從他同一側繞，面對面互相煞住 3～13 秒 → 不是來回球時，
     每個人固定從自己的右邊過、先閃迎面走來的人。還是 0.8 秒走不到 0.3 m：跟擋住的隊友比代號，後面那個先站著等、另一個繞過去（w，最多 0.8 秒，他走開了就不等）；
     等過還是過不去，才 1.2 秒不管隊友直接走過去（g，vmThru） */
  const AI_STUCK = new WeakMap(), vmThru = function (a) { const q = AI_STUCK.get(a); return !!q && q.g > G.VM.t && q.g < G.VM.t + 2 && G.VM.phase !== 'rally'; };
  const vmUnstick = function (a, d0) {   // 1＝直接走過去、2＝站著等隊友先過、0＝照常
    const t = G.VM.t, q = AI_STUCK.get(a); if (vmThru(a)) return 1;
    if (!q || t < q.t - 2 || d0 < 0.5 || G.VM.phase === 'rally' || Math.hypot(a.x - q.x, a.z - q.z) > 0.3) { AI_STUCK.set(a, { x: a.x, z: a.z, t, g: -9, w: -9, n: 0 }); return 0; }
    if (q.w > t) { if (Math.hypot(q.o.x - a.x, q.o.z - a.z) < 1.4 && Math.hypot(q.o.tx - q.o.x, q.o.tz - q.o.z) > 0.3) return 2; q.w = -9; q.t = t; }
    if (t - q.t > 0.8) {
      q.t = t; if (q.n++) { q.g = t + 1.2; return 1; }
      for (const m of vmMatesOf(a).near) { const o = m.o; if (String(o.id) < String(a.id) && Math.hypot(o.x - a.x, o.z - a.z) < 1.5 && Math.hypot(o.tx - o.x, o.tz - o.z) > 0.5) { q.o = o; q.w = q.t = t + 0.8; return 2; } }
    }
    return 0;
  };
  const vmBrakeMate = function (a) {
    if (a.vx * a.vx + a.vz * a.vz < 0.09 || vmThru(a)) return; const me = vmMatesOf(a), ra = me.r;
    for (const q of me.near) { const o = q.o, wall = a.blk && o.blk;   // 兩個攔網的要靠緊：全速靠過去，貼到剛好不撞才停（提早煞住牆就合不攏，後場重球每 100 分多掉 8 球）
      const dx = o.x - a.x, dz = o.z - a.z; const e = Math.sqrt(dx * dx + dz * dz); if (e > 1.4 || e < 0.01 || o.y > 0.05) continue;
      const nx = dx / e, nz = dz / e, va = a.vx * nx + a.vz * nz; if (va <= 0) continue;
      const ro = q.r; if (ra > ro) continue;
      const vo = Math.max(0, -(o.vx * nx + o.vz * nz)), C = wall ? Math.max(0, e - 0.72) * 14 : 0.8 + Math.max(0, e - 0.72) * 3.6, cap = ra === ro ? Math.max(C / 2, C - vo) : Math.max(0, C - vo);
      if (va > cap) { a.vx -= nx * (va - cap); a.vz -= nz * (va - cap); } }
  };
  const vmPassMate = function (a, nav) {
    if (a.run || a.ext || a.y > 0.05 || a.srvPlan || a.hi5To) return nav;
    const d0 = Math.hypot(nav.x - a.x, nav.z - a.z), calm = G.VM.phase !== 'rally'; { const u = vmUnstick(a, d0); if (u) return u > 1 ? { x: a.x, z: a.z } : nav; } const me = vmMatesOf(a); if (!me.near.length) return nav; const ra = me.r;
    if (ra === 3) { const P = G.VM.poss[a.team], p = P && P.stage === 1 && G.VM.ball ? G.vmPredL(G.vmBallL(G.VM.ball), 2.2) : null; if (!p || p.t < d0 / aiLv(a).speed + 0.8) return nav; }   // 要碰球的人直直去；只有要舉球、而且時間很夠的才繞過隊友
    const ux = d0 > 0.05 ? (nav.x - a.x) / d0 : 0, uz = d0 > 0.05 ? (nav.z - a.z) / d0 : 0; let best = null;
    for (const m of me.near) { const o = m.o; if (o.y > 0.05) continue;
      const rx = o.x - a.x, rz = o.z - a.z; if (rx * rx + rz * rz > 10.24) continue; const ro = m.r, vo = Math.sqrt(o.vx * o.vx + o.vz * o.vz);
      if (ro > ra && vo > 1.5) {   // 急著過的隊友 0.6 秒內會撞到我：往他路線的旁邊站開
        const k = -(rx * o.vx + rz * o.vz) / (vo * vo); if (k > 0 && k < 0.6) { const cx = -(rx + o.vx * k), cz = -(rz + o.vz * k), c = Math.hypot(cx, cz); if (c < 0.75) { const s = c > 0.05 ? [cx / c, cz / c] : [-o.vz / vo, o.vx / vo]; const q = { x: a.x + s[0] * 1.1, z: a.z + s[1] * 1.1 }; return q.x * G.vmSide(a.team) < 0.5 ? { x: a.x - s[0] * 1.1, z: a.z - s[1] * 1.1 } : q; } }   // 那一邊是網子就往另一邊站
      }
      if (a.blk || d0 < 0.6) continue;
      const along = rx * ux + rz * uz, lat = -rx * uz + rz * ux, same = o.vx * ux + o.vz * uz; if (along < 0.15 || along > Math.min(d0 - 0.3, 1.9) || Math.abs(lat) > 0.72 || same > 1.5) continue;   // 跟我同方向在跑的不用繞
      const k = calm && same < -0.5 ? along - 2 : along; if (!best || k < best.k) best = { o, k, lat };
    }
    if (!best) return nav;
    const s0 = calm || best.lat < 0 ? 1 : -1, s = (best.o.x - uz * s0 * 0.95) * G.vmSide(a.team) < 0.5 ? -s0 : s0; return { x: best.o.x - uz * s * 0.95 + ux * 0.3, z: best.o.z + ux * s * 0.95 + uz * 0.3 };
  };
  /* 2027-01-02 球死了還全速衝（每 100 分 43 次）：球落地以後，電腦照球落地前想去的地方一路衝完，下一球再從那裡衝去站位。
     → 球死了先煞住、愣一下（每個人 0.5～1.4 秒），再用走的走去下一球要站的地方；等發球時來得及就用小跑。擊掌照舊，打球的時候完全不經過這裡 */
  const DEAD_W = new WeakMap(), SRV_T0 = { k: -1, t: 0, v: null };
  const vmDeadStep = function (a) {   // 回傳這一格最快能跑多快，0＝不限
    const V = G.VM, go = (t) => Math.hypot(a.tx - a.x, a.tz - a.z) / Math.max(0.3, t);
    if (V.phase === 'serve') {   // 吹哨（擺位後 2.5 秒）以前要站好
      if (SRV_T0.k !== V.srvSeq || SRV_T0.v !== V) { SRV_T0.k = V.srvSeq; SRV_T0.v = V; SRV_T0.t = V.t; } const left = 2.1 - (V.t - SRV_T0.t); return a.srvPlan || a.hi5To || left < 0.3 ? 0 : Math.max(2.4, go(left));
    }
    if (V.phase !== 'dead' || a.hi5To || a.down > 0 || a.y > 0) return 0;
    let D = DEAD_W.get(a); if (!D || D.s !== V.srvSeq || V.t < D.t) { let h = V.srvSeq * 31 + 7; for (const c of String(a.id)) h = (h * 33 + c.charCodeAt(0)) % 9973; DEAD_W.set(a, D = { s: V.srvSeq, t: V.t, w: 0.5 + h / 9973 * 0.9 }); }   // 不抽比賽的亂數
    a.run = false; const M = MIND.get(a), two = !V.six, hold = V.t - D.t < D.w || (V.next && V.next.end) || (two && !(M && M.k === '走回去'));
    if (hold) { a.tx = a.x + a.vx * 0.1; a.tz = a.z + a.vz * 0.1; return 0; }
    if (!two) { const f = vm6Spot(a.team, a.id, 'serve'); a.tx = f.x; a.tz = f.z; }
    return G.clamp(go(V.next ? V.next.at - V.t : 3), 1.7, 3);
  };
  const vmGiveRoom = function (a, nav) {
    if (G.VM.phase !== 'rally' || AI_BUSY.get(a) === G.VM.t || a.run || a.y > 0.05 || a.ext || a.blk) return nav;
    const P = G.VM.poss[a.team], duty = vmDuty(P); let x = nav.x, z = nav.z;
    const off = (q, r) => { let dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d >= r) return; if (d < 0.35) { dx = a.x - q.x; dz = a.z - q.z; d = Math.hypot(dx, dz) || 1; } x = q.x + dx / d * r; z = q.z + dz / d * r; };
    for (const id of G.VM.team[a.team]) if (id !== a.id && !G.VM.ai.has(id)) { const q = G.vmPos(id); if (q) off(q, id === duty ? 1.7 : 1.25); }
    for (const id of G.VM.team[a.team]) { const o = G.VM.ai.get(id); if (o && o !== a && String(id) < String(a.id) && !o.ext) off({ x: o.tx, z: o.tz }, 1.0); }   // 健檢第 5 項：兩個電腦要去的地方太近 → 其中一個讓開
    return x === nav.x && z === nav.z ? nav : { x, z };
  };
  /* 12-24 使用者「先修隊友同時碰球」：沒輪到碰球的電腦跑位時，常常剛好經過或站在要碰球的隊友旁邊（球旁 0.75 m 內＝兩個人一起碰到，球會噴掉）
     → 球快到了（1.2 秒內），離「隊友要碰球的那一點」留 1.25 m：要去的地方在裡面就改到外面、人已經在裡面就往外走、路會穿過去就從旁邊繞。
     正要碰球、快攻、攔網、助跑、跳在空中的不受限；剛碰過球的人本來就不算一起碰 */
  const vmHumUnder = function (a, p) {   // 真人隊友已經站在球下面（0.65 m 內，而且比電腦近）→ 他的位置
    const d = Math.hypot(a.x - p.x, a.z - p.z);
    for (const id of G.VM.team[a.team]) { if (G.VM.ai.has(id) || G.VM.touch.last === id) continue; const q = G.vmPos(id), e = q ? Math.hypot(q.x - p.x, q.z - p.z) : 99; if (e < 0.65 && e < d) return q; }
    return null;
  };
  const vmWide = function (a, id) {   // 真人站好要接（沒在跑）：去網前的路離他 2 m，繞著走；他還在跑就照直線去，繞也沒差、只會慢到
    const q = G.vmPos(id); if (!q) return; const v = vmHumVel(id, q); if (Math.hypot(v.vx, v.vz) > 1) return;
    const R = 2, gx = a.tx - a.x, gz = a.tz - a.z, k = G.clamp(((q.x - a.x) * gx + (q.z - a.z) * gz) / (gx * gx + gz * gz || 1), 0, 1);
    if (Math.hypot(a.x + gx * k - q.x, a.z + gz * k - q.z) >= R - 0.15) return;
    const t0 = Math.atan2(a.z - q.z, a.x - q.x), t1 = Math.atan2(a.tz - q.z, a.tx - q.x), h = t0 + G.clamp(Math.atan2(Math.sin(t1 - t0), Math.cos(t1 - t0)), -0.7, 0.7);
    a.tx = q.x + Math.cos(h) * (R + 0.15); a.tz = G.clamp(q.z + Math.sin(h) * (R + 0.15), -5.5, 5.5);
  };
  const CLEAR_R = 1.25;
  const vmClearBall = function (a, nav) {
    const V = G.VM, b = V.ball; if (V.phase !== 'rally' || !b || AI_BUSY.get(a) === V.t || a.run || a.y > 0.05 || a.ext || a.blk || V.team[a.team].length < 2) return nav;
    const own = V.touch.team === a.team; if (own && (V.touch.last === a.id || V.touch.n >= 3)) return nav;
    const P = V.poss[a.team], B = G.vmBallL(b); if (!P || (!own && Math.sign(B.x) !== G.vmSide(a.team))) return nav;   // 對面打過來的球：過網、分好工才讓
    const duty = vmDuty(P) || (V.six && P.stage === 2 ? vm6Nearest(a.team, B) : null); if (!duty || duty === a.id) return nav;
    const p = P.stage === 1 ? G.vmPredL(B, 2.2) || G.vmPredL(B, 1.0) : G.vmPredL(B, 1.0); if (!p || p.t > 1.2) return nav;
    const sd = G.vmSide(a.team), R = CLEAR_R, out = (x, z) => x * sd >= 0.5 ? { x, z } : { x: sd * 0.5, z: p.z + (z < p.z ? -1 : 1) * Math.sqrt(Math.max(0, (R + 0.1) ** 2 - (sd * 0.5 - p.x) ** 2)) };   // 01-02 讓到網子裡面會對著網子原地跑 → 沿著網子往旁邊讓，離球一樣遠
    const hx = a.x - p.x, hz = a.z - p.z, h = Math.hypot(hx, hz);
    if (h < R - 0.1) {   // 人在裡面：往外走；剛好在正中間就往碰球的人的反方向
      let ux = hx / h, uz = hz / h; if (h < 0.25) { const q = G.vmPos(duty), e = q ? Math.hypot(p.x - q.x, p.z - q.z) : 0; if (e > 0.05) { ux = (p.x - q.x) / e; uz = (p.z - q.z) / e; } else { ux = G.vmSide(a.team); uz = 0; } }
      return out(p.x + ux * (R + 0.2), p.z + uz * (R + 0.2));
    }
    let x = nav.x, z = nav.z; const g = Math.hypot(x - p.x, z - p.z);
    if (g < R) { const ux = g > 0.25 ? (x - p.x) / g : hx / h, uz = g > 0.25 ? (z - p.z) / g : hz / h; x = p.x + ux * R; z = p.z + uz * R; }
    const dx = x - a.x, dz = z - a.z, L = Math.hypot(dx, dz), k = L > 0.05 ? -(hx * dx + hz * dz) / (L * L) : 0;   // 路上離那一點最近的地方
    if (k > 0 && k < 1) { const cx = a.x + dx * k - p.x, cz = a.z + dz * k - p.z, c = Math.hypot(cx, cz); if (c < R - 0.05) { const s = c > 0.05 ? 1 / c : 0, nx = s ? cx * s : -dz / L, nz = s ? cz * s : dx / L; x = p.x + nx * (R + 0.15); z = p.z + nz * (R + 0.15); } }
    return x === nav.x && z === nav.z ? nav : out(x, z);
  };
  /* 12-24 使用者「電腦在場上很生硬…不會死板的站著」「他們比較像自己決定會做什麼事 但不是影響玩法」：
     沒輪到碰球的電腦，自己看場上、自己從幾個都合理的做法裡挑一個；站著等的時候也會小步調整。先只做 2 對 2。
       看：只用看得到的（球現在怎麼飛、誰剛碰球、隊友和對手站哪），換情況要過一下才反應過來，每個人快慢不一樣
       挑：每種做法有分數＝看當下情況＋這個人的個性（積極／喜歡走動）＋一點隨機；原本那個做法多一點分，不會一直換
       不影響玩法：輪到接、舉、扣、攔、救球的人完全不經過這裡；趕不回該去的地方的做法不能挑；對面舉出去以後照原本的防守位置，只剩小步
     MIND 放旁邊的表：電腦球員資料會被傳到網路上 */
  const MIND = new WeakMap(), MIND_OFF = new WeakMap();
  const vmMindNew = function () { const r = () => (G.gameRandom() * 2 - 1) * 0.65; return { bold: r(), roam: r(), slow: 0.06 + G.gameRandom() * 0.22, sit: '', want: '', at: 0, k: '', why: '', x: 0, z: 0, ox: 0, oz: 0, stepAt: 0, re: 0, v: 0 }; };
  const vmMindSit = function (a, b, live) {   // 現在是什麼情況（換了就重新想）
    const V = G.VM, T = V.touch, P = V.poss[a.team]; if (V.phase === 'rally' && P && vmDuty(P) === a.id) return ''; if (V.phase === 'serve') return a.team === V.srvTeam ? '我方要發球' : '對方要發球'; if (V.phase === 'dead') return '死球'; if (!live) return '';
    if (T.team === a.team && T.n > 0) { if (T.n >= 3 || !P || Math.sign(G.vmBallL(b).x) !== G.vmSide(a.team)) return '球過去了'; return P.stage === 1 ? (T.last === a.id ? '我傳出去了' : '') : P.stage === 2 && T.last === a.id ? '我舉出去了' : ''; }
    if (P && P.stage === 0 && P.setter === a.id) return V.t < a.reactAt ? '' : T.serve ? '隊友接發球' : '隊友接球';
    return T.serve ? (a.team === V.srvTeam ? '發球過去了' : '') : T.n >= 2 ? '對面要打了' : T.n === 1 ? '對面傳起來了' : '球過去了';
  };
  const vmMindOpts = function (a, sd, b, sit) {   // 有哪些做法：[做法, 離網幾公尺, 左右, 分數, 理由]。左右＝自己面向網子，左邊是正的
    const V = G.VM, T = V.touch, M = MIND.get(a), bd = Math.abs(a.tx), bl = a.tz / sd, B = b ? G.vmBallL(b) : null, l = a.z / sd, mate = V.team[a.team].find((id) => id !== a.id), q = G.vmPos(mate), ml = q ? q.z / sd : 0, md = q ? Math.abs(q.x) : 9;
    const opp = V.team[1 - a.team].map((id) => ({ id, p: G.vmPos(id) })).filter((o) => o.p), front = vmFront2(a.team) === a.id;
    if (sit === '我方要發球') return [['靠網準備攔', 1.3, bl * 0.8, 0.4 + M.bold * 0.35, '發球過去就要攔'], ['先站後面看', 2.9, bl, 0.5 - M.bold * 0.35, '球還沒過網，不急著上'], ['站中間看兩邊', 2.2, bl * 0.2, 0.45 + M.roam * 0.3, '不知道對面會給誰']];
    if (sit === '對方要發球') { const s = G.vmPos(G.vmServer()), sl = s ? s.z / sd : 0, hard = s && Math.abs(s.x) > 10.2, c = Math.sign(sl) || 1;
      return [['站原位', bd, bl, 0.4, '這裡兩邊都顧得到'], ['退一點', bd + 0.45, bl, (hard ? 0.7 : 0.25) - M.bold * 0.3, hard ? '他站很後面，可能是重發球' : '怕發深球'], ['往前一點', bd - 0.4, bl, (hard ? 0 : 0.3) + M.bold * 0.35, '防短球'], ['往發球那邊靠', bd, bl + c * 0.35, 0.3 + M.roam * 0.25, '直線球比較快到']]; }
    if (sit === '隊友接發球' || sit === '隊友接球') {   // 原本：球還在飛就先跑去網前。趕得到就先看隊友接不接得到
      const p = B && G.vmPredL(B, 0.9), off = p ? G.clamp(p.z / sd * 0.35, -1.2, 1.2) : 0;
      return [['先站中間一點', bd + 0.8, 0, 0.4 - M.roam * 0.2, '還不知道會接去哪一邊'], ['直接去網前', bd, bl, 0.35 + M.bold * 0.4, '隊友接得到，先去等舉球'], ['往隊友那邊的網前', bd + 0.3, off, 0.4 + M.roam * 0.2, '他在那邊接，球多半往那邊來'], ['先看隊友接', Math.max(2.8, Math.abs(a.x) * 0.72), l * 0.75, 0.55 - M.bold * 0.4 + (sit === '隊友接球' ? 0.15 : 0), '怕他接噴，先不走遠']];
    }
    if (sit === '我傳出去了') { const c = Math.sign(l) || 1, near = Math.abs(l) > 1.6;
      return [['直直退開準備助跑', 4.3, G.clamp(l, -3.4, 3.4), 0.45, '從這裡就能助跑'], ['拉到邊線助跑', 4.2, c * 3.3, (near ? 0.55 : 0.2) + M.roam * 0.3, '邊邊比較空'], ['往中間助跑', 4.4, l * 0.35, 0.3 - M.roam * 0.25, '離舉球的人近，球比較好打'], ['退深一點衝進來', 4.8, G.clamp(l, -3.2, 3.2), 0.25 + M.bold * 0.4, '多跑一步，跳得順']]; }
    if (sit === '我舉出去了') { const h = q || a, hl = h.z / sd, c = hl > 0 ? -1 : 1, w = V.ai.has(mate) ? 2.3 : 2.6, off = md > 3.4 ? 0.12 : 0;
      return [['靠過去保護', 2.8 + 0.4 * M.roam, G.clamp(hl + c * w, -3.6, 3.6), 0.52 + off, '被攔回來有人撿'], ['站後面一點保護', 4.6, G.clamp(hl + c * 2.8, -2.4, 2.4), 0.55 - M.bold * 0.2, '彈遠的也顧得到'], ['留在網前', 1.9, G.clamp(hl + c * 2.4, -3.4, 3.4), 0.36 + M.bold * 0.35, '打過去馬上能攔']]; }
    // 球在對面
    const at = T.n === 1 && T.team !== a.team ? opp.find((o) => o.id === T.last) : null, al = at ? at.p.z / sd : B ? B.z / sd : 0, ph = B && T.n === 1 ? G.vmPredL(B, 2.2) : null, bad = T.n === 1 && T.team !== a.team && (!ph || Math.abs(ph.x) > 4);
    const bz = B ? B.z / sd : 0;   // 左右只對到六成（跟原本一樣）：對太準會一直用手擦到球、彈出界外送分（量過：高強度勝率 50% → 38%）
    if (front) return [['跟著球靠網', 1.5, G.clamp(bz * 0.6, -3.2, 3.2), 0.45 + M.bold * 0.3, '離網近，跳起來就能攔'], ['對準要打的人', 1.7, G.clamp(al * 0.6, -3.2, 3.2), (at ? 0.5 : 0.1), '剛傳球的人等一下要打'], ['退一步防吊球', 2.8, G.clamp(al * 0.4, -2, 2), (bad ? 0.7 : 0.33) - M.bold * 0.3, bad ? '他們傳壞了，會隨便推過來' : '怕第二下就吊過來'], ['守中間看', 1.9, 0, 0.3 + M.roam * 0.2, '還看不出來要給誰']];
    return [['站原位', bd, bl, 0.4, '這裡離兩邊一樣遠'], ['補隊友空的那邊', bd - 0.2, G.clamp(-ml * 0.5, -1.8, 1.8), 0.4 + M.roam * 0.25, '隊友顧那邊，我顧這邊'], ['往前接輕球', bd - 0.9, bl * 0.7, (bad ? 0.75 : 0.1) + M.bold * 0.3, bad ? '他們傳壞了，球不會重' : '先守前面'], ['退深一點', bd + 0.8, bl * 0.7, (at && !bad ? 0.5 : 0.2) - M.bold * 0.3, '他們傳得好，等一下是重扣'], ['對準要打的人', bd, G.clamp(-al * 0.35, -2, 2), at ? 0.5 : 0.1, '守他的大斜線']];
  };
  const vmMindNear = function (a, b, live, want) { if (!live || !want.startsWith('隊友')) return false; const p = G.vmPredL(G.vmBallL(b), 0.9); return !!p && Math.hypot(a.x - p.x, a.z - p.z) < 2; };   // 隊友要接的球就在我旁邊：馬上讓開，不等反應
  // 比「高手」強的（校隊、企聯、積分賽換算超過 3 的）球快，離原位一點就慢一步：等發球站原位（只小步調整）、發球過去和傳完球照原本的路跑。
  // 量過（12-24，新對舊 192 場）：全部自己決定只贏 39%，這幾種照舊就打平
  const vmMind = function (a, sd, b, live) {
    const V = G.VM; if (V.six || V.team[a.team].length !== 2 || a.down > 0 || a.ext || a.blk || a.run || a.y > 0 || a.vy > 0 || a.srvPlan || a.hi5To || a.kt > 0 || a.swingT > 0.1 || AI_BUSY.get(a) === V.t || MIND_OFF.get(a) === V.t || (V.phase === 'serve' && G.vmServer() === a.id)) { const M = MIND.get(a); if (M) { M.v = 0; M.sit = ''; M.k = ''; if (a.swingT > 0.1 && live) { const w = vmMindSit(a, b, live); if (w && w !== M.want) { M.want = w; M.at = V.t + M.slow + G.gameRandom() * 0.12; } } } return; }   // 手還在收：先想好下一步，收完就走
    let M = MIND.get(a); if (!M) MIND.set(a, M = vmMindNew());
    if (V.phase === 'serve') { if (M.hs !== V.srvSeq) { M.hs = V.srvSeq; M.hx = a.tx; M.hz = a.tz; } a.tx = M.hx; a.tz = M.hz; }   // 等發球的位置只在發球前設一次（vmSetupServe）：先記住，下面都從這裡想
    const want = vmMindSit(a, b, live), t = V.t, pro = G.vmLv(a).speed > G.VM_LEVELS[3].speed, home = pro && V.phase === 'serve'; M.v = 0; if (!want || (pro && (want === '我傳出去了' || want === '發球過去了'))) { M.sit = ''; M.k = ''; return; }
    if (want !== M.want) { M.want = want; M.at = t + M.slow + G.gameRandom() * 0.12 + (want === '死球' ? 0.3 + G.gameRandom() * 0.9 : 0); }
    const L = aiLv(a), set = want === '對面要打了', rush = (x, z) => Math.hypot(x - a.x, z - a.z) / L.speed + 0.35;   // rush：從那裡趕過去要多久（起步算 0.35 秒）
    const hm = (want === '球過去了' || want === '對面傳起來了') && V.team[a.team].find((id) => id !== a.id && !V.ai.has(id));
    if (hm && Math.hypot(a.tx - a.x, a.tz - a.z) > (M.k === '回防守位置' ? 0.6 : 1.8)) { M.sit = want; M.k = '回防守位置'; M.why = '先把自己那一區站好'; M.x = a.tx; M.z = a.tz; M.re = t; M.stepAt = 0; return; }   // 隊友是真人：先照原本的路回到自己那一區，不拖
    if (want.startsWith('隊友') && V.team[a.team].some((id) => !V.ai.has(id))) { M.want = M.sit = want; M.k = '直接去網前'; M.why = '隊友在接，先去等舉球'; M.x = a.tx; M.z = a.tz; M.re = t; return; }   // 真人在接球：照原本的馬上去網前。留在旁邊看的話，真人動得慢一點電腦就會回頭一起搶
    if (home) { M.sit = want; M.k = '站原位'; M.why = '先站好，等發球'; M.x = a.tx; M.z = a.tz; }
    else if (set) { M.sit = want; M.k = '照防守位置'; M.why = '對面要打了'; M.x = a.tx; M.z = a.tz; }   // 位置照原本的防守，下面只加小步
    else if (want === '死球') { if (t < M.at) return; M.sit = want; if (M.k !== '走回去') { M.k = '走回去'; M.why = '這一分打完了'; M.x = sd * (3.2 + G.gameRandom() * 2.4); M.z = G.clamp(a.z * 0.7, -2.8, 2.8); } M.v = 1.5 + 0.4 * M.bold; }
    else if ((M.sit !== want && (t >= M.at || vmMindNear(a, b, live, want))) || (M.sit === want && t >= M.re)) {
      const same = M.sit === want, vv = Math.hypot(a.vx, a.vz), mate = V.team[a.team].find((id) => id !== a.id), P = V.poss[a.team], p = b && live ? G.vmPredL(G.vmBallL(b), 0.9) : null, hum = mate && !V.ai.has(mate) ? G.vmPos(mate) : null; let best = null;
      const goal = { x: a.tx, z: a.tz }, left = want === '隊友接發球' || want === '隊友接球' ? (p ? p.t : 0) + 1.15 : want === '發球過去了' ? 2.4 : want === '對面傳起來了' ? 1.3 : want === '我舉出去了' ? 1.4 : 9;   // 還有多久一定要到原本該去的地方
      for (const o of vmMindOpts(a, sd, b, want)) {
        let x = sd * G.clamp(o[1], 0.9, 8.2), z = sd * G.clamp(o[2], -4, 4); if (want === '我舉出去了') { const D = Math.hypot(x - a.x, z - a.z); if (D > 2.2) { x = a.x + (x - a.x) / D * 2.2; z = a.z + (z - a.z) / D * 2.2; } }   // 球一秒多就打過去了：只靠過去幾步
        if (hum && want === '對方要發球') { x = goal.x + (x - goal.x) * 0.3; z = goal.z; }   // 隊友是真人：照原本的分界站（前後只差一點），才不會兩個人搶同一顆發球
        const gd = Math.hypot(x - goal.x, z - goal.z), back = gd / L.speed + 0.35, go = Math.hypot(x - a.x, z - a.z) / L.speed;
        if (want !== '我舉出去了' && want !== '我傳出去了' && gd > 1 && back + Math.min(go, 0.5) > left) continue;   // 去了就趕不回來：不挑
        const hq = hum; if (hq && (Math.hypot(x - hq.x, z - hq.z) < 1.7 || o[0] === '往中間助跑' || (want === '我傳出去了' && Math.abs(z - hq.z) < 1.3 && Math.abs(hq.x) < 3.5))) continue;   // 不去擠真人、不往舉球的真人那邊助跑
        if (hq && (want === '球過去了' || want === '對面傳起來了') && Math.hypot(x - goal.x, z - goal.z) > 1.1) continue;   // 隊友是真人：待在自己負責的那一區，等一下不用穿過他趕回來
        const mo = mate && V.ai.get(mate); const md = mo ? Math.hypot(x - mo.tx, z - mo.tz) : 9; if (md < 1.2) continue; const full = md < 1.9 ? 0.45 : 0;   // 隊友要去那裡了：太近不挑，有點近比較不想去
        if (want.startsWith('隊友') && ((p && Math.hypot(x - p.x, z - p.z) < 1.8) || (mo && Math.hypot(x - mo.x, z - mo.z) < 1.4))) continue;   // 隊友要在那裡接球：離遠一點
        const dx = x - a.x, dz = z - a.z, dd = Math.hypot(dx, dz), al = dd > 0.4 && vv > 1 ? (dx * a.vx + dz * a.vz) / dd / vv * Math.min(1, vv / 3) * 0.35 : 0;   // 正在跑：順著方向的比較想去，不會急轉回頭
        const mp = mo || hq, mk = mp && dd > 0.1 ? G.clamp(((mp.x - a.x) * dx + (mp.z - a.z) * dz) / dd / dd, 0, 1) : 0, thru = mp && mk > 0.1 && Math.hypot(a.x + dx * mk - mp.x, a.z + dz * mk - mp.z) < (hq ? 1.3 : 1) ? 0.6 : 0; if (thru && hq) continue;   // 路上會穿過隊友：比較不想去；真人就不去
        const s = o[3] + al - thru - full + (G.gameRandom() + G.gameRandom() - 1) * 0.75 + (same && o[0] === M.k ? 0.45 : 0); if (!best || s > best.s) best = { s, x, z, k: o[0], why: o[4] };
      }
      M.left = t + left; M.sit = want; M.re = t + 0.9 + G.gameRandom() * 0.9; if (P && want.startsWith('隊友')) M.re = Math.min(M.re, t + 0.35);   // 隊友接球那段很短，常看
      if (best) { if (best.k !== M.k || Math.hypot(best.x - M.x, best.z - M.z) > 0.7) { M.x = best.x; M.z = best.z; M.stepAt = 0; } M.k = best.k; M.why = best.why; } else if (p && want.startsWith('隊友') && Math.hypot(goal.x - p.x, goal.z - p.z) < 1.6) { const h = Math.hypot(a.x - p.x, a.z - p.z), u = h > 0.1 ? [(a.x - p.x) / h, (a.z - p.z) / h] : [sd, 0]; M.k = '讓開給隊友接'; M.why = '球就掉在這裡'; M.x = sd * G.clamp((p.x + u[0] * 2) * sd, 0.9, 8.2); M.z = p.z + u[1] * 2; }
      else { M.k = '照原本的位置'; M.why = '再晚就來不及'; M.x = goal.x; M.z = goal.z; M.left = t; }
    } else if (M.sit !== want) { if (V.phase === 'serve') { if (M.sit !== '死球' && M.sit) return; a.tx = M.k ? M.x : a.x; a.tz = M.k ? M.z : a.z; } else if (M.k) { a.tx = M.x; a.tz = M.z; } else { a.tx = a.x; a.tz = a.z; } return; }   // 還沒反應過來：先照剛才想的做
    if (M.sit === '隊友接發球' || M.sit === '隊友接球') { const p = b && live ? G.vmPredL(G.vmBallL(b), 0.9) : null; if (M.k === '先看隊友接' && (!p || p.t + 1.0 < rush(a.tx, a.tz))) { M.k = '去網前'; M.why = '該去等舉球了'; M.x = a.tx; M.z = a.tz; } }
    // 站定了：重心換腳、小步調整，不是釘在地上。對面打的人跳起來那一下停住、壓低
    const near = Math.hypot(M.x - a.x, M.z - a.z), th = set ? vmThreat(a.team) : null;
    if (th && th.air) { M.ox = M.oz = 0; a.tx = M.x; a.tz = M.z; return; }
    if (near < 0.5) {
      if (t >= M.stepAt) { const B = b && live ? G.vmBallL(b) : null, r = (0.1 + 0.16 * G.gameRandom() + 0.05 * M.roam) * (home || (want === '對方要發球' && V.team[a.team].some((id) => !V.ai.has(id))) ? 0.4 : 1), w = B ? Math.atan2(B.z - a.z, B.x - a.x) + (G.gameRandom() < 0.5 ? 1 : -1) * (0.9 + G.gameRandom() * 1.1) : G.gameRandom() * 6.283; M.ox = Math.cos(w) * r; M.oz = Math.sin(w) * r; M.stepAt = t + 0.4 + G.gameRandom() * (live ? 0.45 : 0.6); }
      a.tx = M.x + M.ox; a.tz = M.z + M.oz; M.v = 0.9;
    } else {
      a.tx = M.x; a.tz = M.z; if (set || home || M.v || vmMindNear(a, b, live, want)) return;   // 球就在我旁邊、隊友要來接：全速讓開
      const vv = Math.hypot(a.vx, a.vz), dot = vv > 0.1 ? (a.vx * (M.x - a.x) + a.vz * (M.z - a.z)) / vv / near : 1, tl = Math.max(0.2, (M.left || 0) - t);
      const mt = V.ai.get(V.team[a.team].find((id) => id !== a.id)), tight = mt && Math.hypot(mt.x - a.x, mt.z - a.z) < 1.2;
      M.v = tight ? 0 : Math.max(2.5 + 0.4 * M.bold, near / tl * 1.6);   // 不趕：用小跑的；來不及了就照平常全速
      if (dot < -0.2 && vv > 0.9 && near / L.speed + 1 < tl) M.hold = t + 0.3 + G.gameRandom() * 0.25;
      if (M.hold > t && near / L.speed + 0.5 < tl) { a.tx = a.x + a.vx * 0.06; a.tz = a.z + a.vz * 0.06; }   // 要回頭：先煞住再轉，不急轉
    }
  };
  const vmMindOf = (a) => { const M = MIND.get(a); return M && M.k ? { sit: M.sit, k: M.k, why: M.why } : null; };   // 檢查用：現在在做什麼、為什麼
  function vmPossession(team, B) {
    const P = vmPossession0(team, B), ids = G.VM.team[team], st = (id) => ids.find((i) => i !== id);
    return vmBackup(team, B, vmHumTake(team, B, vmClaimFix(team, B, P, st), st), st);
  }
  const vmPossession0 = function (team, B) {
    const P0 = G.VM.poss[team];
    if (P0) {
      /* 12-16 使用者「很短的跳發 AI都會接不到，一個人跑位一個人要接，結果跑位的人比較接近，另一個人就判斷不接」：
         接發球、還沒有人碰到時，每一格看落點（一般來回球換人反而變差，只用在接發球）：要去跑位（舉球）的電腦比該接的電腦近 1 m 以上＝兩個人換工作（只換一次，免得兩個人來回換；有真人就不換） */
      if (P0.stage === 0 && !P0.sw && G.VM.touch.serve && G.VM.touch.team !== team && G.VM.ai.has(P0.passer) && G.VM.ai.has(P0.setter)) {
        const p = G.vmPredL(B, 0.9), q1 = G.vmPos(P0.passer), q2 = G.vmPos(P0.setter);
        if (p && q1 && q2 && Math.hypot(q2.x - p.x, q2.z - p.z) + 1 < Math.hypot(q1.x - p.x, q1.z - p.z)) { const s = P0.setter; P0.setter = P0.passer; P0.passer = s; P0.attacker = s; P0.sw = true; }
      }
      return P0;
    }
    const p = G.vmPredL(B, 0.9); if (!p) return null;
    /* 2026-12-11 使用者：我攔網，電腦站在後面發呆不接球——以前選離落點最近的人，球落在網子附近就派給在網前攔網的真人，電腦以為自己要舉球、跑去網前；
       改成對面打過來的球（或攔網碰到的），網前 2 m 內的真人多算 3 m（他在攔網、來不及回頭接），電腦會去接 */
    const fromOpp = G.VM.touch.team !== team || G.VM.touch.blk;
    const ids = G.VM.team[team], d = ids.map((id) => { const q = G.vmPos(id); return q ? Math.hypot(q.x - p.x, q.z - p.z) + (fromOpp && !G.VM.ai.has(id) && Math.abs(q.x) < 2 ? 3 : 0) + (G.VM.touch.blk && G.VM.ai.has(id) && vmJustHit(G.VM.ai.get(id)) ? COVER.mate : 0) : 99; });
    const passer = d[0] <= d[1] ? ids[0] : ids[1], setter = ids.find((i) => i !== passer);
    G.VM.poss[team] = { stage: 0, passer, setter, attacker: passer };
    return G.VM.poss[team];
  };
  /* 12-25 使用者「很誇張地站在一米直接不攔網把我們扣在三米內的球接起來」：人在網前（3 m 內，越近越明顯）手舉著準備攔，重球來不及放下來墊
     → 比平常多 0.25 秒才能接（誰扣的都算）。後排的反應照舊：電腦扣的重球多 0.16 秒是 12-06 就有的，真人扣的沒有加（加了新手連正對自己打的球都接不到） */
  const vmNetLate = (o, vs) => 0.25 * G.clamp((3 - Math.abs(o.x)) / 1.2, 0, 1) * G.clamp((vs - 9) / 5, 0, 1);
  const COVER = { base: 0.08, low: 0.2, k: 1, land: 0.15, mate: 1.5 };   // 被攔回來：至少慢多少秒、程度低再慢多少、反應時間乘幾倍、扣的人落地後站穩幾秒；mate＝2 對 2 扣的人多算幾公尺（隊友救得到就給隊友）
  const SPK_AT = new WeakMap(), vmJustHit = function (a) { return G.VM.t - (SPK_AT.get(a) ?? -9) < 1.2; };   // 剛剛扣的人是不是他
  const AI_HIT = new WeakMap();   // 這個電腦看過的上一次碰球（每碰一下就換一個新的 touch）
  const vmSeeHit = function (a, b, live) {
    const T = G.VM.touch; if (!live || !T || AI_HIT.get(a) === T) return; AI_HIT.set(a, T);
    if (T.blk && T.team !== a.team) {   // 12-28 使用者「現在電腦cover的能力太強了 也都會一直自己接自己打」：自己隊扣球被攔回來，以前看都不用看就救（剛扣完、人還在空中的也是）→ 要先反應過來；扣的人還要先落地站穩
      const L = aiLv(a), air = a.y > 0 || a.vy > 0 ? (a.vy + Math.sqrt(a.vy * a.vy + 2 * G.JUMP_G * Math.max(0, a.y))) / G.JUMP_G : 0;
      a.reactAt = Math.max(a.reactAt || 0, G.VM.t + (vmJustHit(a) ? air + COVER.land : 0) + L.react * COVER.k + COVER.base + COVER.low * (1 - L.blockSkill)); return;
    }
    if (T.team === a.team || T.team < 0 || T.serve || T.blk || (b.lk !== 'spike' && b.lk !== 'hit')) return;
    const late = vmNetLate(a, b.v.length()); if (late > 0) a.reactAt = Math.max(a.reactAt || 0, G.VM.t + aiLv(a).react) + late;
  };
  /* 12-25 使用者「電腦舉球的時候都不用像我們玩家要面向球」：電腦也有身體方向（跟畫面一樣慢慢轉），舉球時沒面向球、或還在跑，就舉不準 */
  const AI_YAW = new WeakMap();
  const vmAiTurn = function (a, sd, b, live, dt) {
    let ry = Math.atan2(-sd, 0); if (live) { const B = G.vmBallL(b), dx = B.x - a.x, dz = B.z - a.z, d = Math.hypot(dx, dz); if (Math.sign(B.x) === sd && d > 0.3 && d < 10) ry = Math.atan2(dx, dz); else if (d <= 0.3) return; }
    const y = AI_YAW.get(a) ?? ry, d = Math.atan2(Math.sin(ry - y), Math.cos(ry - y)); AI_YAW.set(a, y + d * Math.min(1, dt * 8));
  };
  const vmSetRush = function (a) {   // 0＝站好、面向球；1＝完全沒準備好
    const B = G.vmBallL(G.VM.ball), y = AI_YAW.get(a), dx = B.x - a.x, dz = B.z - a.z, e = y == null || Math.hypot(dx, dz) < 0.12 ? 0 : Math.atan2(dx, dz) - y;
    const off = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) * 180 / Math.PI;
    return Math.min(1, G.clamp((off - 40) / 70, 0, 1) + 0.6 * G.clamp((Math.hypot(a.vx, a.vz) - 1.5) / 2.5, 0, 1));
  };
  // 娛樂模式：隔著黑布或煙看球，反應慢一點（2026-12-25 使用者選的；以前電腦隔著布也知道球在哪）。一般模式這兩個都沒有，第一行就離開：不加時間、不抽亂數
  //   G.VM.funCloth＝黑布模式；G.VM.funSmoke＝{ x 煙牆離網幾公尺（帶正負）, t0, t1, key 哪一球 }。網頁由 07-z-fun-mode／07-z-fun-items2 設，伺服器裁判由 server/match/host.mjs 設
  const VEIL_T = 0.35, VEIL_K = new WeakMap();   // 慢多少秒（比賽時間；電腦對打量過：一球少來回一點、偶爾來不及攔，發球得分沒變多）；每個電腦看過的是哪一下 { k, until }
  const vmVeil = function (a) {   // 從電腦的眼睛到球畫一條線，中間被布（離地 0.8 m 到網子上緣、兩根標誌桿之間）或煙擋住＝看不到；高過網子的球看得到
    const V = G.VM, S = V.funSmoke; if ((!V.funCloth && !S) || !V.ball || !V.ball.m) return 0;
    const B = G.vmBallL(V.ball), ey = 1.65 + (a.y || 0), h = G.NETS[G.state.net].h;
    const cut = (x, lo, hi, w) => { if ((a.x - x) * (B.x - x) >= 0) return false; const k = (x - a.x) / (B.x - a.x), y = ey + (B.y - ey) * k; return y > lo && y < hi && Math.abs(a.z + (B.z - a.z) * k) < w; };
    return (V.funCloth && cut(0, 0.8, h, 4.5)) || (S && S.key === aiRallyKey() && V.t >= S.t0 && V.t < S.t1 && cut(S.x, 0, h + 1.9, 4.9)) ? VEIL_T : 0;
  };
  const vmVeilStep = function (a) {
    const V = G.VM, S = V.funSmoke; if (!V.funCloth && !S) return false;   // 回傳：對面剛碰球、還沒看清楚球往哪去
    if (S && V.ball && V.ball.m) { const B = G.vmBallL(V.ball), s = Math.sign(B.x); if (V.t >= S.t0) { if (S.s && s && s !== S.s && Math.abs(B.z) < 4.9 && B.y < 5) V.funSmoke = null; else S.s = s || S.s; } }   // 球穿過去，煙就散了（跟網頁 itSmokeTick 一樣）
    if (V.phase !== 'rally') return false;
    const T = V.touch, k = V.srvSeq + '|' + T.team + '|' + T.n + '|' + T.last; let e = VEIL_K.get(a);
    if (!e || e.k !== k) { VEIL_K.set(a, e = { k, until: 0 }); const d = T.team !== a.team && !T.blk ? vmVeil(a) : 0; if (d) { e.until = V.t + d; a.reactAt = Math.max(a.reactAt || 0, V.t) + d; } }   // 對面碰到球（接、舉、發球、打過來）那一下看不到；攔網彈回來的不算，不然會變成沒人接
    return V.t < e.until;
  };
  function vmAiStep(a, dt) {
    const sd = G.vmSide(a.team), b = G.VM.ball, live = G.VM.phase === 'rally' && b && G.balls.includes(b);
    a.swingT = Math.max(0, a.swingT - dt); aiFlopStep(a);
    // 道具模式踩到香蕉滑倒（2026-12-07 使用者）：a.down 秒內躺在地上——不能移動、不能碰球、不能攔網；姿勢 a.downPose（10 魚躍／11、12 側倒）
    const downNow = a.down > 0; if (downNow) { a.down = Math.max(0, a.down - dt); a.kt = Math.max(a.kt || 0, 0.05); a.appr = false; a.tx = a.x; a.tz = a.z; if (a.down > 0) { a.pose = a.downPose || 10; a.swingT = Math.max(a.swingT, 0.02); } else { a.pose = 0; a.swingT = 0; } }
    const blind = vmVeilStep(a), bx = a.tx, bz = a.tz;
    if (a.srvPlan) vmAiServeStep(a);   // 拋球中：時間到才發
    if (!downNow && G.VM.phase === 'serve' && G.vmServer() === a.id && vmSrvReady(a, sd)) { vmAiServe(a); G.VM.serveAt = 1e9; }
    a.extGo = false;
    if (downNow) { /* 滑倒躺在地上：什麼都不做 */ }
    else if (live && vmAiExt(a, sd)) { /* 正在救標誌桿外側的球（或對方在救，我不能碰） */ }
    else if (G.VM.six) vm6Brain(a, sd, b, live);
    else if (live && vmAiBlock(a, sd, b)) { /* 正在攔網 */ }
    else if (live) {
      // 自己隊友剛打向對面、還在我這邊飛的球（扣球、推過去）不要去碰
      const B = G.vmBallL(b), onMine = Math.sign(B.x) === sd, land = G.vmPredL(B, G.BALL_R), outgoing = G.VM.touch.team === a.team && G.VM.touch.last !== a.id && (G.VM.touch.n >= 3 || ['spike', 'tip', 'hit'].includes(b.lk)) && Math.sign(B.vx) === -sd && land && Math.sign(land.x) === -sd;   // 隊友打出去、會落在對面的球才不碰（傳給我的球要接）
      // 球要過來＝已經在我這邊，或往我這邊飛而且會落在我這邊（對方還在自己場內接、舉的球不算：以前舉球的人會先衝到網前，兩個人都擠在網前）
      const coming = !outgoing && (onMine || (Math.sign(B.vx) === sd && land && Math.sign(land.x) === sd)) && !vmLetGo(a.team, b);   // 會出界的球放掉
      const myTurn = G.VM.touch.team !== a.team || G.VM.touch.n < 3;
      if (coming && myTurn && !(G.VM.touch.team === a.team && G.VM.touch.n >= 3)) {
        if (G.VM.touch.team !== a.team && G.VM.poss[a.team] && G.VM.poss[a.team].stage > 0) G.VM.poss[a.team] = null;   // 球剛從對面過來：重新分工
        const P = vmPossession(a.team, B);
        const w = P && vmDuty(P) !== a.id ? vmWaitSpot(a) : null; if (w) { a.tx = w.x; a.tz = w.z; MIND_OFF.set(a, G.VM.t); }
        else if (P && vmMateQuick(a, P, B, sd)) { /* 真人要舉：靠過去準備、選了快攻就跳 */ }
        else if (P && G.VM.t >= a.reactAt) { if (vmDuty(P) === a.id) AI_BUSY.set(a, G.VM.t); vmAiRole(a, P, B, sd); }
      } else {
        // 球在對面：回防守位置；隊友在網前（AI 在攔網、或真人站在網前 2.2 m 內）→ 我退到後排中間補位，偏向攔網擋不到的斜線
        //   2 對 2 分工：一個站網前準備攔網（vmFront2），另一個在後排中間防守
        const k = G.VM.team[a.team].indexOf(a.id), mate = G.VM.team[a.team].find((id) => id !== a.id), mp = G.vmPos(mate), ma = G.VM.ai.get(mate), fid = vmFront2(a.team);
        const mateFront = (fid && fid !== a.id) || (ma && ma.blk) || (!ma && mp && Math.abs(mp.x) < 2.2), th = mateFront || fid === a.id ? vmThreat(a.team) : null;
        if (fid === a.id) {   // 我在網前：跟著對面的球左右移；對方要攻擊了、但這球我決定不跳（程度低比較常這樣）→ 退到 3 m 防吊球
          const pull = th && a.blkRoll === vmBlkKey() && !a.blkGo, B0 = b ? G.vmBallL(b) : null, setP = B0 && G.VM.touch.team !== a.team && G.VM.touch.n >= 2 ? G.vmPredL(B0, 2.9) : null, bz = setP ? setP.z / 0.6 : B0 ? B0.z : 0;   // 12-11：球舉出去了 → 先跟到球會被打的位置（下面 ×0.6 抵掉）
          a.tx = sd * (pull ? 3.0 : 1.5); a.tz = G.clamp(th ? th.z * (pull ? 0.6 : 1) : bz * 0.6, -3.2, 3.2);
        }
        else if (mateFront) { const base = { x: sd * 6.5, z: G.clamp(th ? -th.z * 0.35 : 0, -2.2, 2.2) }, f = th ? vmDefSpot(a, th, (id) => id === a.id, base) : base; a.tx = f.x; a.tz = f.z; }   // 對方要攻擊了：站到隊友攔網擋不到的空位
        else { a.tx = sd * (aiLv(a).block > 0.8 ? 5.5 : 6); a.tz = sd * (k === 0 ? 2 : -2); }   /* 面向網子的左右：兩隊都一樣（以前左隊顛倒，AI 會站到真人的位置） */
        a.reactAt = G.VM.t + aiLv(a).react;
        if (G.VM.touch.team !== a.team) G.VM.poss[a.team] = null;
      }
    }
    vmSeeHit(a, b, live); vmAiTurn(a, sd, b, live, dt);
    vmMind(a, sd, b, live);   // 沒輪到碰球：自己決定（12-24）
    vmSrvBack(a, sd); const calm = vmDeadStep(a);
    if (blind && !downNow && a.y <= 0) { a.tx = bx; a.tz = bz; }   // 隔著布、煙：照原本要去的地方走，還不知道要改去哪
    // 動作狀態由引擎收尾，不能依賴網頁繪圖（伺服器不執行 vmRenderAi）。
    const possession = G.VM.poss[a.team];
    if (a.run && a.y <= 0 && !a.ext && (!live || !possession || possession.stage < 1 || (G.VM.touch.team === a.team && (G.VM.touch.n >= 3 || b.lk === 'spike' || b.lk === 'tip' || b.lk === 'hit')))) a.run = false;   // 2027-01-02 助跑到一半，球被真人先打過網：以前會一直衝、停不住
    if (!live || a.y > 0 || !possession || possession.stage !== 2 || (possession.attacker !== a.id && possession.qk !== a.id)) a.appr = false;
    // AI 球員急停、急轉：球鞋吱一聲
    { const ps = Math.hypot(a.pvx || 0, a.pvz || 0), cs = Math.hypot(a.vx, a.vz), cosA = ps > 0.1 && cs > 0.1 ? ((a.pvx || 0) * a.vx + (a.pvz || 0) * a.vz) / (ps * cs) : 1;
      if (a.y <= 0 && ((ps > 2 && (cs < ps * 0.55 || cosA < 0.6)) || (ps < 1 && cs > 3.2)) && G.VM.t - (a.sqT || 0) > 0.5) { a.sqT = G.VM.t; const [wx, wz] = G.vmW(a.x, a.z); G.sfx('squeak', 0.6 + G.gameRandom() * 0.3, new G.THREE.Vector3(wx, 0.05, wz)); }
      const kf = Math.min(1, dt * 4); a.pvx = (a.pvx || 0) + (a.vx - (a.pvx || 0)) * kf; a.pvz = (a.pvz || 0) + (a.vz - (a.pvz || 0)) * kf; }   // 跟著慢慢走的速度：跟現在差很多＝剛急停／急轉
    // 移動、跳
    { const v0 = Math.hypot(a.vx, a.vz); const c = G.staCfg(); if (v0 > 3.6 && a.y <= 0 && !(a.dashT > G.VM.t)) a.sta = Math.max(0, (a.sta ?? 1) - G.staCost('sprint', a.id) * 0.6 * dt); else a.sta = Math.min(1, (a.sta ?? 1) + ((G.VM.phase === 'rally' ? (v0 < 0.5 ? c.regStill : c.regMove) : c.regDead) / 100) * dt); }   // AI 體力：全速跑會耗、停下來慢慢回
    const dashK = a.dashT > G.VM.t ? 1.35 : 1;   // 道具模式衝刺鞋（a.dashT＝穿到什麼時候，07-z-fun-items2／server host.mjs 設）：跑快 35%、不耗體力
    const spMax = aiLv(a).speed * dashK * (0.85 + 0.15 * G.clamp((a.sta ?? 1) / 0.3, 0, 1)), spCalm = calm ? Math.min(calm, spMax) : spMax;   // 累了跑比較慢
    const hi = a.hi5To && !live && !downNow ? [a.tx, a.tz] : null; if (hi) { a.tx = a.hi5To.x; a.tz = a.hi5To.z; }   // 擊掌：跑到隊友旁邊（07-net.js emoAiTo）；原本要站的位置留著，擊完掌自己跑回去
    const nav = vmPassMate(a, vmAvoidBodies(a, vmExtNav(a, sd, vmClearBall(a, vmGiveRoom(a, vmAiYieldRoute(a)))))), x0 = a.x * sd;
    if (hi) [a.tx, a.tz] = hi;
    const gx = a.x, gz = a.z;   // 12-25 這一格原本的位置（最後檢查有沒有過網）
    const dx = nav.x - a.x, dz = nav.z - a.z, d = Math.hypot(dx, dz), sp = d > 0.05 ? (a.run ? Math.max(spMax, 4.8 * dashK * (0.85 + 0.15 * G.clamp((a.sta ?? 1) / 0.3, 0, 1))) : Math.min((nav.x === a.tx && nav.z === a.tz && MIND.get(a)?.v) || spCalm, spCalm, d * 5, vmMatesOf(a).r < 3 ? Math.sqrt(1.4 * (8.5 + 2 * (aiLv(a).speed - 4)) * d) : 99)) : 0, kk = 1 - Math.exp(-dt * (a.run ? 12 : 9));   // 助跑：不減速一路衝到起跳點。2027-01-02 沒輪到碰球的人用「煞得住」的速度靠近（以前每次都衝過頭 0.3 m 再退回來；要碰球的人照舊，不然會晚到）
    if (a.kt > 0) { a.kt -= dt; if (a.y <= 0) { const fr = Math.exp(-dt * 4); a.vx *= fr; a.vz *= fr; } }   // 被撞開：站不穩的這一下不能控制，慢慢停住
    else if (a.y <= 0) {   /* 2026-12-06 起步要時間：以前 0.1 秒就到全速（像瞬間移動，重扣幾乎都救得到）；改成加速度上限，快的人起步也比較快（助跑不限）。12-11 使用者：回頭追接噴的球太慢 → 加速度上限放鬆約 30%（6.5＋1.6×→8.5＋2.0×，高手 0～全速約 0.6→0.45 秒） */
      const ice = aiOnIce(a), ki = Math.min(1, dt * 1.1);   // 道具模式冰凍彈：站在冰上＝速度慢慢才跟上（停不下來、轉不了彎），跟玩家 funWalkVel 一樣
      let ex = ((d > 0.05 ? dx / d : 0) * sp - a.vx) * (ice ? ki : kk), ez = ((d > 0.05 ? dz / d : 0) * sp - a.vz) * (ice ? ki : kk);
      const am = (8.5 + 2.0 * (aiLv(a).speed - 4)) * dt, e = Math.hypot(ex, ez); if (!ice && e > am && !a.run) { ex *= am / e; ez *= am / e; }
      a.vx += ex; a.vz += ez;
      if (ice) { const v = Math.hypot(a.vx, a.vz); if (v > 5.5) { a.vx *= 5.5 / v; a.vz *= 5.5 / v; } }
    }
    if (a.y <= 0 && !(a.kt > 0)) { vmBrake(a); vmBrakeMate(a); }
    vmSrvRun(a, sd);
    a.x += a.vx * dt; a.z += a.vz * dt; if (a.ext) vmExtClamp(a, sd, x0); else { vmAiInRoom(a, 12, 7); a.x = sd * Math.max(a.x * sd, 0.35); }
    {   // 人跟人不能重疊：AI 跟其他 AI、真人至少隔 0.6 m（互相撞到就被推開，不會兩個人疊著接同一顆球）
      // 2026-12-06 使用者：人撞人要被撞開 → 兩個人互相靠近的速度夠快（1.6 m/s 以上）就往反方向彈開、站不穩 0.3 秒；跳起來的人不算
      // 12-29 台北省計算：直接一個一個看，不再每人每格先列一張清單（順序、算式一樣）
      const bump = (ox, oz, ovx, ovz, oid, oAir) => {
        const ex = a.x - ox, ez = a.z - oz; if (ex > 0.9 || ex < -0.9 || ez > 0.9 || ez < -0.9) return; const e = Math.hypot(ex, ez); if (!(e > 0.001 && e < 0.9)) return;
        const nx = ex / e, nz = ez / e; if (e < 0.62) { a.x += nx * (0.62 - e) * 0.6; a.z += nz * (0.62 - e) * 0.6; }
        const vc = -((a.vx - (ovx || 0)) * nx + (a.vz - (ovz || 0)) * nz), bk = G.VM._bump || (G.VM._bump = new Map()), key = a.id + '>' + oid;
        // 撞到＝已經貼在一起（0.68 內），或照兩人靠近的速度、兩格內就會撞上（對方那邊可能先算到、先彈開了，這邊也要算得到）
        if (e > 0.68 && e - vc * dt * 2 > 0.62) return;
        if (a.y > 0 || oAir || vc < 1.6 || G.VM.t - (bk.get(key) ?? -9) < 0.6) return;
        bk.set(key, G.VM.t); const k = Math.min(3, 0.55 * vc + 0.4), vn = a.vx * nx + a.vz * nz; if (vn < 0) { a.vx -= nx * vn; a.vz -= nz * vn; } a.vx += nx * k; a.vz += nz * k; a.kt = 0.3;   // 往對方衝的那部分速度先歸零，再往反方向彈
        if (G.VM.ai.has(oid) && String(a.id) < String(oid)) { const [wx, wz] = G.vmW((a.x + ox) / 2, (a.z + oz) / 2); G.sfx('body', Math.min(1.3, vc / 4), new G.THREE.Vector3(wx, 1, wz)); }   // 兩個 AI 撞在一起：只出一次聲；真人被撞的聲音由真人那邊出
      };
      for (const o of G.VM.ai.values()) if (o !== a && !(vmThru(a) || vmThru(o))) bump(o.x, o.z, o.vx, o.vz, o.id, o.y > 0);
      for (const T of G.VM.team) for (const id of T) if (!G.VM.ai.has(id)) { const q = G.vmPos(id); if (q) { const v = vmBodyVel(id, q); bump(q.x, q.z, v.vx, v.vz, id, false); } }
    }
    // 12-25 使用者「人穿過網子」：上面被人推開是在擋網子之後才算，會被推到網子上甚至過網 → 最後再擋一次（救標誌桿外側的球從柱子外面繞，不擋）
    if (a.ext) { const q = netGate(gx, gz, a.x, a.z, [[0, -5.5, 0, 5.5]], gx * sd > 0 ? 0.35 : 0.5); if (q) [a.x, a.z] = q; }   /* 自己這邊 0.35、在對面 0.5：再近的話下一步 vmExtClamp 會把他一次搬到柱子外面 */ else a.x = sd * Math.max(a.x * sd, 0.35);
    if (a.y > 0 || a.vy > 0) { a.vy -= G.JUMP_G * (a.vy < 0 && G.VM.six && G.VM.role[a.id] === 'MB' && G.vmPro(a) ? 0.6 : 1) * dt; a.y += a.vy * dt;   /* 企聯中間手：下降比較慢＝滯空久 */ if (a.y <= 0) { a.y = 0; a.vy = 0; } }
    { const want = a.blk && a.y > 0.05 ? a.blk.bsZ || 0 : 0, d = want - (a.bs || 0); a.bs = (a.bs || 0) + G.clamp(d, -1.6 * dt, 1.6 * dt); }   // 攔網雙手往左右移（跟你一樣有速度上限）
  }
  // ---- 救標誌桿外側的球（規則在 engine/rules.js 的 judgeCross）
  // 這一隊要不要追：已經飛過去了，或第一球看起來會從標誌桿外側飛過去（先起跑才來得及）。回傳哪一側（1、-1），0＝不用
  function vmExtPlan(team) {
    const V = G.VM, T = V.touch, sd = G.vmSide(team);
    if (V.ext) return V.ext.team === team ? V.ext.out : 0;
    if (T.team !== team || T.n > 1 || T.serve || V.team[team].length < 2 || !V.ball) return 0;
    const B = G.vmBallL(V.ball); if (B.x * sd <= 0 || B.vx * sd > -0.3) return 0;
    const t = -B.x / B.vx, y = B.y + B.vy * t - 4.9 * t * t, z = B.z + B.vz * t, top = G.NETS[G.state.net].h;
    if (y < 0.3 || Math.abs(z) < 4.65 + G.BALL_R || (Math.abs(z) < 5.3 && y < top + G.BALL_R)) return 0;   // 中間過網、會打到標誌桿或網子
    const p = G.vmPredL(B, 0.9); return p && p.x * sd < -0.1 ? Math.sign(z) : 0;
  }
  // 從對面把球救回來：從同一側的標誌桿外側過網，落在自己這邊網前（球場座標）
  function vmExtShot(B, sd, out) {
    const d = Math.max(0.3, Math.abs(B.x)), z = B.z * out, y = 2.6, T = 1.6, top = G.NETS[G.state.net].h;
    let tx = G.clamp(d * 0.8 + 0.8, 1.2, 3);
    const f = d / (d + tx), yc = B.y + (y - B.y) * f + 4.9 * T * T * f * (1 - f);   // 過網那一刻的高度
    const zc = yc > top + 1 ? 5.6 : 6.1;   // 比標誌桿高就不用繞那麼遠；低的要繞過網柱
    if (zc > z) tx = G.clamp(tx, 0.5, Math.max(0.5, ((7 - zc) / (zc - z)) * d));   // 球離場內很近：落點近一點，才不會飛太外面
    return { x: sd * tx, z: out * (zc + (zc - z) * (tx / d)), y, T };
  }
  // 這一格有沒有事要做（回傳 true＝不用再跑平常的想法）
  function vmAiExt(a, sd) {
    const V = G.VM, T = V.touch, e = V.ext;
    const wait = (mode) => {
      const k = V.team[a.team].indexOf(a.id), f = V.six ? vm6Spot(a.team, a.id, mode) : { x: sd * (mode === 'attack' ? 4 : 6), z: sd * (k === 0 ? 2 : -2) };
      a.run = false; a.appr = false; if (f) { a.tx = f.x; a.tz = f.z; } return true;
    };
    if (e && e.team !== a.team) { V.poss[a.team] = null; if (a.y <= 0) a.blk = null; a.reactAt = V.t + aiLv(a).react; return wait('defense'); }   // 對方在救：不能碰，回防守位置
    if (T.team !== a.team || T.n > 1) return false;   // 已經救出去了：照平常準備第三球
    const out = vmExtPlan(a.team); if (!out) return false;
    const B = G.vmBallL(V.ball), p = G.vmPredL(B, 0.9) || { x: B.x, z: B.z }, can = (id) => !(T.last === id && !T.blk);
    if (!V.extCh || V.extCh.T !== T || V.extCh.n !== T.n || V.extCh.last !== T.last) {   // 一隊只派一個：從場外繞過去最快的人
      let best = null; const gx = sd * 0.9, gz = out * 6.1;
      for (const id of V.team[a.team]) {
        const q = V.ai.get(id); if (!q || !can(id)) continue;
        const d = Math.hypot(q.x - gx, q.z - gz) + Math.hypot(p.x - gx, p.z - gz); if (!best || d < best.d) best = { id, d };
      }
      V.extCh = { T, n: T.n, last: T.last, id: best && best.id };
    }
    if (V.extCh.id !== a.id) return e ? wait('attack') : false;
    if (!a.ext && V.t < a.reactAt) return true;
    const P = V.poss[a.team]; if (P && P.stage === 1) { P.setter = a.id; P.fix = true; }
    a.ext = out; a.extGo = true; a.appr = false; a.tx = p.x; a.tz = p.z + out * 0.2; a.run = Math.hypot(a.tx - a.x, a.tz - a.z) > 1;
    if (Math.hypot(B.x - a.x, B.z - a.z) < 1.2 && B.y < 1.6 && B.y > 0.3 && B.vy < 2) {
      if (B.y > 0.7) for (const id of V.team[a.team]) { if (V.ai.has(id) || !can(id)) continue; const q = G.vmPos(id); if (q && Math.hypot(q.x - B.x, q.z - B.z) < 1.5) return true; }   // 真人隊友也追到了：讓他打，快落地才補救
      if (e) { const s = vmExtShot(B, sd, out); vmAiTouch(a, s.x, s.z, s.y, s.T, aiLv(a).passErr * 0.6, 'bump', 3, true); }
      else if (B.x * sd > 0) vmAiTouch(a, sd * 1.8, out * 2, 2.6, 1.5, aiLv(a).passErr, 'bump', 3);
    }
    return true;
  }
  // 去對面、回來都走場外：先到網柱外側（z＝6.1），不踩進對方球場
  function vmExtNav(a, sd, goal) {
    if (!a.ext) return goal;
    const o = a.ext, x = a.x * sd, z = a.z * o, gate = { x: sd * 0.9, z: o * 6.1 };
    if (a.extGo) {
      if (goal.x * sd >= 0.35 && x >= 0.35) return goal;   // 球還在自己這邊
      if (x >= 0.35 && z < 5.8) return gate;
      return goal.x * sd > -9.3 ? { x: goal.x, z: o * Math.max(4.9, goal.z * o) } : goal;
    }
    if (x >= 0.35) { a.ext = 0; return goal; }
    return z < 5.8 ? { x: a.x, z: o * 6.1 } : gate;
  }
  // 2026-12-14 使用者「外圈木板、沙灘上電腦會被限制住不能走」：以前寫死離網 12 m、離中線 7 m，改成整個場地都能走（牆、家具、海邊才擋：G.vmRoomClamp）
  //   遊戲還是舊版、沒有 G.vmRoomClamp 時照舊的框（mx、mz）
  function vmAiInRoom(a, mx, mz) {
    if (G.vmRoomClamp) [a.x, a.z] = G.vmRoomClamp(a.x, a.z); else { a.x = G.clamp(a.x, -mx, mx); a.z = G.clamp(a.z, -mz, mz); }
  }
  // x0＝這一格移動前的位置（自己這邊為正）：網柱旁邊只能從 z 5.75 以外通過，對方球場裡面不能踩
  function vmExtClamp(a, sd, x0) {
    const o = a.ext; vmAiInRoom(a, 12, 7.5);
    let x = a.x * sd; const z = a.z * o;
    if (z < 5.75) { if (x0 >= 0.35 || (x0 > 0 && z < 5.4)) x = Math.max(x, 0.35);   /* 12-13：貼網時被隊友擠到 0.34 m，以前會被一次搬到 5.75 m 外（瞬移） */
      else if (x0 <= -0.5) x = Math.min(x, -0.5); else a.z = o * 5.75; }
    if (z < 4.9 && x0 <= -9.3) x = Math.min(x, -9.3);
    else if (z < 4.9 && x < 0 && x > -9.3) a.z = o * 4.9;
    a.x = sd * x;
  }
  // 2 對 2：球在對面時誰站網前（另一個後排防守）。兩個 AI：比較靠網的那個，換人要另一個近 1.5 m 以上（不會一直交換）；
  //   真人隊友在後排（離網 4.5 m 以上）→ AI 上網前；真人在網前或中間 → 沒有指定（AI 照舊在後排、真人自己攔）
  function vmFront2(team) {
    const V = G.VM; if (V.six) return null;
    const ids = V.team[team] || [], ais = ids.filter((id) => V.ai.has(id)); if (!ais.length) return null;
    const hum = ids.find((id) => !V.ai.has(id));
    /* 2026-12-06 使用者：隊友發完球也不攔網——以前真人要退到 4.5 m 後 AI 才上網，真人站 2.2～4.5 m 時兩個人都不在網前；
       改成真人沒有貼網（3.2 m 外）AI 就上網，等真人走到 2.2 m 內才換他攔（中間留緩衝，不會來回換） */
    if (hum) { const q = G.vmPos(hum), f = V.f2h || (V.f2h = [false, false]); if (q) f[team] = f[team] ? Math.abs(q.x) > 2.2 : Math.abs(q.x) > 3.2; return f[team] ? ais[0] : null; }
    if (ais.length < 2) return ais[0];
    const f = V.f2 || (V.f2 = [null, null]), [p, q] = ais.map((id) => V.ai.get(id)), near = Math.abs(p.x) <= Math.abs(q.x) ? p : q;
    let cur = ais.includes(f[team]) ? f[team] : null;
    if (!cur || (cur !== near.id && Math.abs(V.ai.get(cur).x) - Math.abs(near.x) > 1.5)) cur = near.id;
    f[team] = cur; return cur;
  }
  // ---- 攔網後面的防守站位（2026-12-06 使用者：隊友攔網時，後面的人不會找空位接球）
  // 從攻擊手擊球點往我方場地每一格畫直線，過網那一點被攔網的手（每人約 ±0.5 m）擋到＝攔網影子，扣不過來；
  // 其他格子是「扣得到的地方」，後排的人一個一個挑能顧到最多空位的點（已經站好的真人、網前不攔的人先算進去）
  /* 6 對 6 防守：攔直線、守斜線。使用者 12-24 看過圖說「好了完美」（交接/防守範圍_分區圖.png），小教室「對方從哪裡打」畫的是同一套。d＝離網公尺，a＝左右公尺
     邊線打（攻擊那一側 a 是正的，左右相反）：兩人攔網；沒攔網的前排守小斜線、小球；斜線那邊的後排守斜線；後中「剛好貼到那條斜線」守大斜線和後場 touch；直線那邊的後排守小球和那一側 touch
     中間打：「對面中間打只做三摳跟單摳的版本」（摳＝攔網）。單摳＝中間手一個人攔，兩邊前排退下來守小球；三摳＝前排都攔，兩邊後排往前，小球也由他們守
     以前後排各自找空位，後中常跑到離網 3.9 m、後場沒人 */
  const DEF6 = { off: [3.0, -3.7], cross: [5.1, -3.3], deep: [7.6, -1.55], line: [4.3, 3.35], midOff: [2.7, 3.3], midBack1: [5.2, 3.3], midBack3: [4.4, 3.3], midDeep: [8.0, 0], step: 1.4 };
  /* 2027-01-01 使用者「4打4的電腦都不會守自己的位置 然後前排攔網應該是誰打都要雙摳 讓1號位守攔網的右邊 5守攔網的左邊」（只有 4 對 4）
     量過：以前雙人攔網只有 1%（離攻擊點 3.4 m 外的前排不去攔、退下來顧短球）；後排各自找空位，對面從我們右邊打時 1 號位會跑到場中間，後面右邊整片沒人
     → 前排：球在對面就上網、往中間靠，誰打都兩個人一起併過去（左邊的人永遠在左）。後排：1 號位守攔網右邊、5 號位守攔網左邊
     mid＝中間打、line＝攻擊在自己這一側（守直線）、cross＝攻擊在另一側（守斜線）：[離網幾公尺, 往自己那一側幾公尺] */
  const D4 = (team) => G.vmSmallCount() === 4;
  const DEF4 = { net: 1.2, wide: 1.4, gap: 0.42, mid: [6.0, 2.6], line: [4.7, 3.4], cross: [4.7, 1.6], slow: [6.8, 3.2, 6.6, 1.0], late: 0.2, lateLow: 0.45, tip: 1.6 };   // slow＝跑得比新手還慢的：[守直線離網, 左右, 守斜線離網, 左右]；late＝隊友在前面攔、後排看不清楚慢幾秒（程度越低加 lateLow 越多）：調到打死率跟以前一樣，不然一分打不完
  const vm4Side = (id) => (G.vm6Idx(id) === 1 || G.vm6Idx(id) === 2 ? 1 : -1);   // 1＝左半邊（5 號位、前排左）、-1＝右半邊（1 號位、前排右）
  const vm4HitL = function (team, th) {   // 對面會從哪裡打（左右幾公尺）：球舉出去了看球會掉到哪，跳起來了看人
    const T = G.VM.touch, B = G.VM.ball && G.vmBallL(G.VM.ball), sp = B && T.team !== team && T.n === 2 && !(th && th.air) ? G.vmPredL(B, 2.8) : null;
    return sp ? sp.z / G.vmSide(team) : th ? th.z / G.vmSide(team) : null;
  };
  const vm4Spot = function (a, th) {
    const s = vm4Side(a.id), L = vm4HitL(a.team, th);
    if (G.vm6Front(a.id)) return G.vm6P(a.team, DEF4.net, L == null ? s * DEF4.wide : G.clamp(L, -3.6, 3.6) + s * DEF4.gap);   // 還沒舉：站網前中間一點，兩邊都趕得到
    if (L == null || !th) return null;
    const u = G.clamp(L / 3, -1, 1) * s, k = Math.abs(u), m = DEF4.mid, w = G.clamp((4.2 - aiLv(a).speed) / 1.5, 0, 1), [d0, l0] = u > 0 ? DEF4.line : DEF4.cross, d1 = DEF4.slow[u > 0 ? 0 : 2], l1 = DEF4.slow[u > 0 ? 1 : 3], q = [d0 + (d1 - d0) * w, l0 + (l1 - l0) * w];   // 跑得慢的（比新手還慢）站深一點、兩人靠近一點，還是一人一邊
    return G.vm6P(a.team, m[0] + (q[0] - m[0]) * k, s * (m[1] + (q[1] - m[1]) * k));
  };
  const SCR4 = new WeakMap();
  const vm4Screen = function (a, b) {   // 兩個隊友跳在前面攔，後排被擋住、晚一點才看清楚扣球往哪去（一波攻擊只算一次）；只有一個人跳就只慢一半
    const V = G.VM, T = V.touch; if (SCR4.get(a) === T || T.team === a.team || T.serve || T.blk || (b.lk !== 'spike' && b.lk !== 'tip')) return; SCR4.set(a, T); if (G.vm6Front(a.id)) return;
    let n = 0; for (const id of V.team[a.team]) { const o = V.ai.get(id), q = o || G.vmPos(id); if (q && G.vm6Front(id) && Math.abs(q.x) < 1.5 && (o ? o.y > 0.1 : (G.NET.peers.get(id)?.y || (id === G.vmMe() && G.walk.air?.y) || 0) > 0.1)) n++; }
    if (!n) return; const g = G.vmPredL(G.vmBallL(b), G.BALL_R), near = b.lk === 'tip' ? DEF4.tip : g && Math.abs(g.x) < 4.6 ? 0 : 1;   // 扣在攔網後面的短球從手上面過來，看得到，不慢；吊球是騙人的，看懂比較慢
    a.reactAt = Math.max(a.reactAt || 0, V.t + aiLv(a).react) + (DEF4.late + DEF4.lateLow * (1 - aiLv(a).blockSkill)) * near * n / 2;
  };
  const vm6Col = (team, id) => { const L = vm6Spot(team, id, 'defense').z / G.vmSide(team); return Math.abs(L) < 1.5 ? 0 : Math.sign(L); };   // 1＝左、0＝中、-1＝右（自己面向網子）
  const vm6Hit = function (team, th) {   // 對方從哪裡打：side 1＝我們的左邊、-1＝右邊、0＝中間；wall＝中間打時幾個人攔。球舉出去了看球會在哪裡被打，還沒舉、或攻擊手已經跳起來（快攻的球半路就被打掉，照球飛會猜到邊線去）就看攻擊手。記起來，球打過來以後分「誰去接」也要用
    const T = G.VM.touch || {}, B = G.VM.ball && G.vmBallL(G.VM.ball), sp = B && T.team !== team && T.n === 2 && !th.air ? G.vmPredL(B, 2.8) : null, L = (sp ? sp.z : th.z) / G.vmSide(team);
    const M = G.VM._hit || (G.VM._hit = [null, null]); { const q = M[team]; if (T.n >= 3 && q && q.key === G.VM.srvSeq + '|2' && G.VM.t - q.t < 1) return q; }   // 打出去了：沿用打之前的判斷，不要重算（以前會把三摳變回單摳）
    const key = G.VM.srvSeq + '|' + T.n, o = M[team] && M[team].key === key && G.VM.t - M[team].t < 0.5 ? M[team] : null, side = Math.abs(L) < (o && o.side ? 1.2 : 1.6) ? 0 : Math.sign(L);   // 在界線附近不要一直換
    const back = G.vm6Idx(th.id) >= 0 && !G.vm6Front(th.id);   // 使用者 12-24「高球或對方後排打用三摳」：高球＝舉出來 0.8 秒以上才打；其他（快攻）＝單摳
    return M[team] = { key, side, wall: back || (o ? o.wall === 3 : sp && sp.t > 0.8) ? 3 : 1, t: G.VM.t };
  };
  const vm6Zone = function (team, d, L) {   // 對方剛打過來的球落在誰那一區：front＝前排的人、col＝哪一邊；不是剛被攻擊＝null
    const h = G.VM._hit && G.VM._hit[team]; if (!h || G.VM.t - h.t > 2 || G.VM.touch.serve) return null;
    if (!h.side) {
      const w = Math.abs(L), c = Math.sign(L) || 1;
      return d > 5.9 + 0.46 * w ? { front: false, col: 0 } : { front: h.wall === 1 && w > 0.5 + 0.07 * d && d < 2.9 + 0.16 * w, col: c };
    }
    const a = L * h.side, x = Math.max(0, 1.05 - a), y = -0.25 - a;
    if (d > 5.7 + (y > 0 ? 0.4 * y + 0.036 * y * y : -0.46 * y)) return { front: false, col: 0 };
    if (a > 2.3 - 0.45 * d) return { front: false, col: h.side };   // 攔網線裡面漏過來的小球、touch
    return { front: d < 2.7 + 0.1 * x + 0.016 * x * x, col: -h.side };
  };
  function vmDefPlan(team, th, isDef) {
    const V = G.VM, sd = G.vmSide(team), walls = [], fixed = [], ais = [];
    for (const id of V.team[team]) {
      const o = V.ai.get(id);
      if (o) { if (o.blk) walls.push(o.tz + (o.blk.bsZ || 0) * 0.5); else if (isDef(id)) ais.push(o); else fixed.push({ x: o.tx, z: o.tz }); continue; }
      const q = G.vmPos(id); if (!q) continue;
      if (Math.abs(q.x) < 1.3) walls.push(q.z); else fixed.push(q);
    }
    if (!ais.length) return {};
    if (V.six && !G.vmSmallCount()) {   // 6 對 6：固定分區，每個人只守自己那一區（真人那一區也不會被電腦擠掉，12-17 使用者）
      const h = vm6Hit(team, th), m = {};
      for (const o of ais) {
        const c = vm6Col(team, o.id), z = h.side ? (c === 0 ? DEF6.deep : c === h.side ? DEF6.line : DEF6.cross) : c === 0 ? DEF6.midDeep : h.wall === 3 ? DEF6.midBack3 : DEF6.midBack1;
        // 使用者 12-24「用起跳才靠一步那種」：平常照圖站，看到對方起跳，斜線後排和後中才往攔網線邊上（離網 4.6 m）靠一步——那裡離三個後排都 3 m，站著等接不到
        const k = h.side && th.air && z !== DEF6.line ? DEF6.step / Math.hypot(4.6 - z[0], -0.5 - z[1]) : 0;
        m[o.id] = { ...G.vm6P(team, z[0] + (4.6 - z[0]) * k, (z[1] + (-0.5 - z[1]) * k) * (h.side || c)), fix: true };
      }
      return m;
    }
    const Bn = aiBrain(ais[0]), cx = -sd * G.clamp(Math.abs(th.x), 0.5, 4), cz = th.z, T = [], R = Bn.defR;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const d = 1 + i * 0.7, z = -4.2 + j * (8.4 / 11), zn = cz + (z - cz) * (Math.abs(cx) / (Math.abs(cx) + d));
      let w = d < 2.6 ? Bn.defShort : 1;   // 網前短球（吊球）比較少、也有網前的人顧
      if (walls.some((wz) => Math.abs(zn - wz) < 0.5)) w *= 0.15;   // 攔網影子：只剩碰手、吊過攔網
      T.push({ x: sd * d, z, w });
    }
    /* 12-23 健檢第 5 項「隊友抖來抖去」：左右兩個差不多好的空位每 0.1～0.2 秒換一次 → 上一次選的點附近（0.8 m 內）加分，新的點要明顯比較好才換 */
    const DK = V.defK || (V.defK = [null, null]), dk = th.id + '|' + V.srvSeq + '|' + V.touch.n, old = DK[team] && DK[team].k === dk ? Object.values(DK[team].map) : [];
    const keep = (x, z) => (old.some((o) => Math.hypot(o.x - x, o.z - z) < 0.8) ? 1.12 : 1);
    const cover = (p) => { for (const t of T) { const e = Math.hypot(t.x - p.x, t.z - p.z); if (e < R) t.w *= e / R; } };
    for (const q of fixed) cover(q);
    const map = {};
    const picks = [];
    for (let n = 0; n < ais.length; n++) {
      let best = null;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 16; j++) {
        const px = sd * (2.5 + i * 0.5), pz = -3.75 + j * 0.5; let s = 0;
        for (const t of T) { const ex = t.x - px, ez = t.z - pz, e2 = ex * ex + ez * ez; if (e2 < R * R) s += t.w * (1 - Math.sqrt(e2) / R); }
        s *= keep(px, pz); if (!best || s > best.s) best = { x: px, z: pz, s };
      }
      picks.push(best); cover(best);
    }
    let rest = ais.slice();
    while (rest.length) {   // 每次挑人跟點最近的一組配對（不會兩個人交叉跑）
      let b = null; for (const o of rest) for (const p of picks) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (!b || d < b.d) b = { o, p, d }; }
      map[b.o.id] = { x: b.p.x, z: b.p.z }; rest = rest.filter((o) => o !== b.o); picks.splice(picks.indexOf(b.p), 1);
    }
    DK[team] = { k: dk, map };
    return map;
  }
  // 這個 AI 的防守點：程度低的判斷差，會偏回原本的固定位置（新手偏一半、企聯幾乎完全照算出來的空位）
  function vmDefSpot(a, th, isDef, base) {
    const V = G.VM, C = V.defC || (V.defC = [null, null]), key = Math.floor(V.t * 8) + '|' + th.id + '|' + V.srvSeq;
    if (!C[a.team] || C[a.team].key !== key) C[a.team] = { key, map: vmDefPlan(a.team, th, isDef) };
    const p = C[a.team].map[a.id]; if (!p) return base;
    if (p.fix) return p;   // 固定分區：程度低的也照站
    const k = G.clamp((aiLv(a).judge ?? 0.3) * 0.8, 0, 0.6);
    return { x: p.x + (base.x - p.x) * k, z: p.z + (base.z - p.z) * k };
  }
  function vmBlkKey() { return G.VM.srvSeq * 100 + G.VM.touch.n + G.VM.touch.team * 10; }   // 每一波攻擊重新決定要不要跳
  // 6 對 6 後排攻擊：打的人助跑前在離網 5 m 外，以前打之前 0.3 秒才看到他，三個人攔來不及到 → 球舉給他了就看得到（離網 8.5 m 內）
  const vm6BackHit = (opp, id) => { const P = G.VM.poss[opp]; return !!(G.VM.six && (!G.vmSmallCount() || D4(1 - opp)) && P && P.stage === 2 && P.attacker === id && G.VM.touch.n === 2 && !G.vm6Front(id)); };
  /* 12-25 使用者「玩家隨便去前面跳一下電腦就被騙走了」：以前真人在球 3.5 m 內跳起來就當他要打，而且認第一個看到的人。
     改成看球：0.6 秒內球會到他打得到的地方（高 2.2 m 以上、離他 1.7 m 內）才算；好幾個人都像要打時，挑離球最近的 */
  const HUM_AIR = new Map();   // 每個真人這次是什麼時候離地的 { t0, t }
  const vmAirFor = function (id, air) { const t = G.VM.t, o = HUM_AIR.get(id); if (!air) { HUM_AIR.delete(id); return 0; } if (!o || t < o.t || t - o.t > 0.3) { HUM_AIR.set(id, { t0: t, t }); return 0; } o.t = t; return t - o.t0; };
  const vmHitGap = function (B, pos, up) {   // up＝已經在空中幾秒：跳起來最多 0.95 秒就落地，太早跳、球到的時候已經落地的不算
    const y = B.y + B.vy * 0.12; let d = y > 2.2 && y < 3.4 && (B.vy <= 0 || B.y + B.vy * B.vy / 19.6 < 3.7) ? Math.hypot(B.x + B.vx * 0.12 - pos.x, B.z + B.vz * 0.12 - pos.z) : 99;   // 正要飛走、舉高飛過頭的不算
    for (const h of [3.2, 2.9, 2.6, 2.3]) { const q = G.vmPredL(B, h); if (q && q.t < 0.6 && q.t + up < 0.95) d = Math.min(d, Math.hypot(q.x - pos.x, q.z - pos.z)); }
    return d;
  };
  function vmThreat(team) {
    const opp = 1 - team, B = G.VM.ball && G.vmBallL(G.VM.ball); if (!B) return null;
    const sdO = G.vmSide(opp); if (Math.sign(B.x) !== sdO && !(Math.abs(B.x) < 1.5 && Math.sign(B.vx) === sdO)) return null;   // 球要在對面（或剛要過網過去）
    if (G.VM.phase !== 'rally' || G.VM.touch.team !== opp || G.VM.touch.serve) return null;   // 球要是對面的（他們碰過、正在組織）：只是有人站在網前不算要攻擊
    let best = null, bd = 99; const see = (th, d) => { if (!best || d < bd) { best = th; bd = d; } };
    for (const id of G.VM.team[opp]) {
      if (G.VM.ai.has(id)) { const q = G.VM.ai.get(id), P = G.VM.poss[opp]; if (P && P.attacker === id && P.stage === 2 && Math.abs(q.x) < (vm6BackHit(opp, id) ? 8.5 : 5)) see({ x: q.x, z: q.z, air: q.y > 0.05, id }, 1); continue; }   // 球舉給電腦：真人要離球 1 m 內（搶著打）才改盯真人
      const pos = G.vmPos(id); if (!pos) continue;
      const peer = id === G.vmMe() ? null : G.NET?.peers?.get(id), air = id === G.vmMe() ? !!(G.walk.air && !G.walk.air.block) : !!peer && (peer.y || 0) > 0.15, up = vmAirFor(id, air);
      if (Math.abs(pos.x) > 4.5) { if (Math.abs(pos.x) < 8.5 && vm6BackHit(opp, id)) see({ x: pos.x, z: pos.z, air: false, id }, 1); continue; }
      /* 2026-12-11 使用者：電腦沒有跟著球去攔網、在錯的地方亂跳好幾次——以前對面真人只要離球近（接球、舉球）、或跳起來（跳舉）就當他要攻擊，
         電腦跟著真人接球員、舉球員跑和跳；改成球舉出去了（對面碰第二下以後）才盯真人攻擊手，剛碰過球的人（不能連碰）不算；
         例外：對面第一下就傳到網前、真人在網前跳起來（第二下直接攻擊／吊） */
      if (id === G.VM.touch.last) continue;
      if (G.VM.touch.n < 2 && !(Math.abs(B.x) < 1.6 && B.y > 2.3)) continue;
      /* 2026-12-02 使用者：AI 都不攔網、站網前發呆——伺服器當裁判時真人都是「別人」，以前只看得到自己跳，別人一律當沒跳 → AI 永遠不起跳；改看連線玩家的跳躍 */
      const ballNear = Math.hypot(B.x - pos.x, B.z - pos.z) < 3 && B.y > 1.8;
      /* 2026-12-10 使用者：電腦還是會不攔網、在奇怪的地方一直亂跳——伺服器上真人的起跳記錄（peer.jump）落地不會清掉（清的程式只在網頁播放），
         跳過一次就永遠當他在空中 → 他一靠近網、他們隊拿球，電腦就一直跳，也會盯錯人；改看他實際離地多高 */
      const gap = vmHitGap(B, pos, up);   // 2026-12-09：真人跳起來但球離他很遠（不是要打）＝不算攻擊
      const go = air && gap < 1.7, sp = gap < 9 ? null : G.vmPredL(B, 2.9) || B;   // 亂跳的只當他站在那裡（人先跟過去，不跳）；還早的時候挑離球落點最近的人
      if (go || (ballNear && Math.abs(pos.x) < 4)) see({ x: pos.x, z: pos.z, air: go, id }, sp ? 5 + Math.hypot(sp.x - pos.x, sp.z - pos.z) : gap);
    }
    return best;
  }
  /* 12-25 使用者「還是可以被騙但是不會這麼誇張：攔中跳快攻還是可以騙到對面攔中，但是不會連要攔大砲的那個都一起被騙」
     → 6 對 6：對面的攔中在舉球員旁邊、照快攻的時間跳起來（球快到舉球員手上或剛舉出去），我們的攔中有時會跟著跳，邊翼不會。使用者「強一點的比較不會被騙，會更傾向於看球去哪再攔」→ 新手約七成、球友五成、高手三成、校隊一成五、企聯不到一成；被騙了這一波就不能再跳 */
  const vm6Mid = (id) => G.vm6Front(id) && (G.VM.tactics === 'rotation' ? G.vm6Idx(id) === 2 : G.VM.role[id] === 'MB');
  const AI_FOOL = new WeakMap();   // 這個攔中對「這一次起跳」的決定 { k, go, until }
  const vmQuickFake = function (a) {
    const V = G.VM, T = V.touch, opp = 1 - a.team; if (!V.six || G.vmSmallCount() || V.phase !== 'rally' || T.team !== opp || T.serve || T.n < 1 || T.n > 2 || !V.ball || !vm6Mid(a.id)) return null;
    const B = G.vmBallL(V.ball), id = V.team[opp].find((q) => q !== T.last && vm6Mid(q)); if (id == null) return null;
    const me = id === G.vmMe(), q = V.ai.get(id), pos = G.vmPos(id); if (!pos || Math.abs(pos.x) > 2.6) return null;
    if (!(q ? q.y > 0.05 && q.pose !== 9 : me ? G.walk.air && !G.walk.air.block : (G.NET?.peers?.get(id)?.y || 0) > 0.15)) return null;
    const pr = T.n === 1 ? G.vmPredL(B, 2.2) : null, near = T.n === 1 ? !!pr && pr.t < 0.35 && Math.hypot(pr.x - pos.x, pr.z - pos.z) < 2.4 : B.y < 3.3 && Math.hypot(B.x - pos.x, B.z - pos.z) < 1.6;
    if (!near) return null;
    const k = V.srvSeq + '|' + id, f = AI_FOOL.get(a); if (!f || f.k !== k || V.t > f.until) AI_FOOL.set(a, { k, until: V.t + 1.2, go: G.gameRandom() < G.clamp(1.12 - 1.04 * aiLv(a).blockSkill, 0.05, 0.75) });
    return AI_FOOL.get(a).go ? pos : null;
  };
  function vmAiBlock(a, sd, b) {
    if (a.blk && a.y <= 0 && a.vy <= 0 && G.VM.t > a.blk.until) a.blk = null;
    const th = vmThreat(a.team), fk = th && th.air ? null : a.blk && a.blk.jumped ? null : vmQuickFake(a);
    if (fk && Math.abs(a.z - fk.z) < 1.2 && Math.abs(a.x) < 1.6 && a.y <= 0 && a.vy <= 0) {
      if (!a.blk) a.blk = { until: G.VM.t + 3 }; a.tx = sd * 0.45; a.tz = G.clamp(fk.z, -4.2, 4.2); a.blk.jumpAt = a.blk.jumpAt || G.VM.t + aiLv(a).react * 0.6;
      if (G.VM.t >= a.blk.jumpAt) { a.vy = aiJump(a, 4.0, 'block', 0.1); a.pose = 9; a.swingT = 0.9; a.blk.jumped = a.blk.fool = true; a.blk.until = G.VM.t + 1.2; }
      return true;
    }
    if (a.blk && a.blk.fool && G.VM.touch.team !== a.team && (!th || a.y > 0)) return true;   // 被騙跳了：這一波不能再跳，落地後才補過去
    if (!th) { if (a.blk && a.y <= 0) a.blk = null; return !!a.blk; }
    // 一隊只派一個人攔：離攻擊手左右比較近、而且這一球還沒碰的人
    let lane = 0;
    if (G.VM.six) { if (!vm6BlockPick(a, th)) { if (a.blk && !a.blk.jumped && a.y <= 0 && !G.vmSmallCount()) a.blk = null; return false; } lane = vmBlockLane(a, th); }   // 攔中固定在內側，邊翼固定在外側，不依當下誰站哪一邊交換
    else if (vmFront2(a.team)) { if (vmFront2(a.team) !== a.id) return false; }   // 2 對 2：固定由網前那位攔
    else {
      if (G.VM.team[a.team].some((id) => !G.VM.ai.has(id) && (() => { const q = G.vmPos(id); return q && Math.abs(q.x) < 1.8; })())) return false;   // 真人隊友在網前：他攔，我退後防守
      const mates = G.VM.team[a.team].filter((id) => G.VM.ai.has(id)).map((id) => G.VM.ai.get(id));
      const pick = mates.sort((p, q) => Math.abs(p.z - th.z) + Math.abs(p.x) * 0.3 - (Math.abs(q.z - th.z) + Math.abs(q.x) * 0.3))[0];
      if (pick !== a) return false;
    }
    const L = aiLv(a);
    /* 2026-12-06 使用者：AI 不攔網、看起來不會想——以前每一波攻擊擲骰子決定要不要跳（新手一半不攔）；
       改成一定會攔，程度只影響「攔得準不準」：站位偏差（blkErr）、起跳時機、手封哪邊、會不會被假動作騙。
       只有看懂了才不攔：2 對 2 舉得離網太遠（攻擊手要在 3 m 外打），網前的人退下來守吊球和後場 */
    if (a.blkRoll !== vmBlkKey()) { a.blkRoll = vmBlkKey(); a.blkErr = G.rkGauss() * (1 - L.blockSkill) * 0.7; if (D4(a.team)) { const E = G.VM.be4 || (G.VM.be4 = [null, null]), e = E[a.team]; if (e && e.k === a.blkRoll) a.blkErr = e.v; else E[a.team] = { k: a.blkRoll, v: a.blkErr }; } }   // 4 對 4：兩個人看錯也一起看錯，中間才不會開一個洞
    { const B0 = G.VM.ball && G.vmBallL(G.VM.ball), sp = B0 && G.VM.poss[1 - a.team]?.stage === 2 ? G.vmPredL(B0, 2.9) : null;
      a.blkGo = !!(a.blk && a.blk.jumped) || G.VM.six || !sp || Math.abs(sp.x) < aiBrain(a).pullX || (th.air && Math.abs(a.x) < 1.4 && Math.abs(a.z - th.z) < 1.2 && Math.abs(th.x) < 3.6); }   // 12-25：對手都跳起來了、自己還站在他正對面的網前 → 來不及退，就跳起來攔（以前站著不動）；旁邊離太遠的照舊退下去防守
    if (!a.blkGo) return false;
    if (!a.blk) a.blk = { until: G.VM.t + 3 };
    a.tx = sd * 0.45; a.tz = G.clamp(th.z + lane + (a.blkErr || 0), -4.2, 4.2);
    if (G.VM.six && !G.vmSmallCount()) for (const id of G.VM.team[a.team]) {   // 12-17：站位誤差也不能把電腦推到網前真人身上（至少隔 0.75 m，往自己原本那一側讓）
      if (G.VM.ai.has(id) || !G.vm6Front(id)) continue; const q = G.vmPos(id); if (!q || Math.abs(q.x) > 1.5) continue;
      const want = th.z + lane; if (Math.abs(a.tz - q.z) < 0.75) a.tz = G.clamp(q.z + (Math.sign(want - q.z) || Math.sign(a.z - q.z) || 1) * 0.75, -4.2, 4.2);
    }
    if (a.blk.bsZ == null) { const cross = -Math.sign(th.z || (G.gameRandom() < 0.5 ? 1 : -1)); a.blk.bsZ = (G.gameRandom() < aiBrain(a).blkCross ? cross : -cross) * (0.15 + G.gameRandom() * 0.3); if (D4(a.team)) { const e = G.VM.be4 && G.VM.be4[a.team]; if (e) { if (e.b == null) e.b = a.blk.bsZ; else a.blk.bsZ = e.b; } } }   // 雙手要往哪邊（球場座標的左右）：多半封往場中間的斜線
    // 攻擊手起跳後，過反應時間就跟著跳
    /* 2026-12-09 使用者：電腦在標誌桿外、或旁邊根本沒人攻擊的地方跳攔網——以前看到攻擊手起跳就跳，人還在半路（離攔網點好幾公尺）也照跳；
       改成要跑到攔網點附近（1.2 m 內）才跳，來不及就不跳（下去防守）；攻擊手在標誌桿外（打不過來）也不跳 */
    const atSpot = Math.abs(a.z - a.tz) < 1.2 && Math.abs(a.x) < 1.6, inAnt = Math.abs(th.z) < 4.7;
    if (th.air && atSpot && inAnt && a.y <= 0 && a.vy <= 0 && !a.blk.jumped) { a.blk.jumpAt = a.blk.jumpAt || G.VM.t + Math.max(0, L.react * 0.6 + G.rkGauss() * (0.16 - 0.12 * L.blockSkill)) + vmVeil(a) / 2; if (G.VM.t >= a.blk.jumpAt) { a.vy = aiJump(a, 4.0, 'block', 0.1); a.pose = 9; a.swingT = 0.9; a.blk.jumped = true; a.blk.until = G.VM.t + 1.2; } }   // 起跳時機有誤差：程度低的常常跳早或跳晚
    if (!th.air) a.blk.jumpAt = 0;
    return true;
  }
  const AI_RCV = new WeakMap();   // 電腦球員「等球到前臂再接」（12-10）
  //   撲救：結果先決定好（亂數照以前的時間點抽），撲出去的手搆到球（球掉到約 0.5 m、或最靠近身體）才真的碰；撲的動作馬上開始
  function aiDiveWait(a, B, go, pose, chase = false, tA = 0.4) {
    a.pose = pose; a.swingT = 1.25;
    //   12-10 使用者「電腦撲救搆不到的也修」：以前身體不動、只有畫面倒下去，球偏 0.5～0.9 m 手就搆不到 → 跟玩家撲救（vbDive）一樣真的撲出去：
    //   往球掉到 0.5 m 高的地方衝（手在撲的方向前 0.55 m），速度＝距離／0.4 秒（每秒 3.5～7.5 m），撲出去那一下不能控制、慢慢滑停
    { const pr = G.vmPredL(B, 0.5) || { x: B.x, z: B.z }; let dx = pr.x - a.x, dz = pr.z - a.z; const d0 = Math.hypot(dx, dz) || 1; dx /= d0; dz /= d0;
      const d = Math.max(0, d0 - 0.55), sp = G.clamp(d / Math.max(0.15, tA), 3.5, 7.5);   /* tA：追球撲（12-12）照球還有多久落地撲出去 */ a.vx = dx * sp; a.vz = dz * sp; a.kt = Math.max(a.kt || 0, 0.45); a.tx = pr.x - dx * 0.55; a.tz = pr.z - dz * 0.55; }
    AI_RCV.set(a, { go: () => { const st = a.swingT; go(); a.swingT = Math.max(0.4, st); a.pose = pose; }, dive: true, chase, t0: G.VM.t, dq: null, b: G.VM.touch.n + ':' + G.VM.touch.team }); }
  // 12-10 使用者「舉球、扣球手有沒有真的碰到球」：電腦以前球一掉到 2.6 m 就舉，真人模型兩手在額頭前上方約 2.15 m（球高了 40 多 cm、手搆不到）。
  //   改成等球到手（身體往球的方向 0.25 m、離腳 2.15 m）：下一格會變遠＝現在最近就舉；球掉太低、等太久也直接舉。只改什麼時候碰，舉出去的球路照舊算
  const AI_SET = new WeakMap();
  function aiSetReady(a, B) {
    const key = G.VM.touch.n + ':' + G.VM.touch.team; let w = AI_SET.get(a); if (!w || w.b !== key || G.VM.t - w.tl > 0.1) { w = { b: key, t0: G.VM.t }; AI_SET.set(a, w); } w.tl = G.VM.t;   // 中間斷掉（別球、換回合）就重新計時
    const dx = B.x - a.x, dz = B.z - a.z, dh = Math.hypot(dx, dz) || 1, hx = a.x + dx / dh * Math.min(0.25, dh), hz = a.z + dz / dh * Math.min(0.25, dh), hy = a.y + 2.15, h = 1 / 60;
    const f = (x, y, z) => Math.hypot(x - hx, y - hy, z - hz), dq = f(B.x, B.y, B.z), dn = f(B.x + B.vx * h, B.y + B.vy * h, B.z + B.vz * h);
    return dq < 0.1 || dn > dq || B.y < hy - 0.2 || G.VM.t - w.t0 > 0.6;
  }
  //   扣球也一樣：以前球在水平 1 m 內、掉到手的高度就扣，實測球還在肩膀前 95 cm（手臂才 64 cm）。改成等球到手前面（往球 0.35 m、離腳 2.35 m）最近那一格才扣
  const AI_SPK = new WeakMap();
  function aiSpkReady(a, B) {
    const key = G.VM.touch.n + ':' + G.VM.touch.team; let w = AI_SPK.get(a); if (!w || w.b !== key || G.VM.t - w.tl > 0.1) { w = { b: key, t0: G.VM.t }; AI_SPK.set(a, w); } w.tl = G.VM.t;
    const dx = B.x - a.x, dz = B.z - a.z, dh = Math.hypot(dx, dz) || 1, hx = a.x + dx / dh * Math.min(0.35, dh), hz = a.z + dz / dh * Math.min(0.35, dh), hy = a.y + 2.35, h = 1 / 60;
    const f = (x, y, z) => Math.hypot(x - hx, y - hy, z - hz), dq = f(B.x, B.y, B.z), dn = f(B.x + B.vx * h, B.y + (B.vy - 9.8 * h) * h, B.z + B.vz * h);
    return dq < 0.12 || dn > dq || B.y < 2.1 || G.VM.t - w.t0 > 0.3;
  }
  // 2026-12-12 使用者「AI 也要撲球、也要會背舉——跑到已經掉下來的球那裡卻可以神奇的用下手丟回來不合理」：
  //   追球（第二、三球、第一球沒接到位）：球在身後（比人離網遠＝電腦面向球就是背對網）還在頭上 → 背舉往網前送（第三球就背舉送過網）；
  //   球在身後又太低 → 只能往上撈（不能直接送回網前）；球在 0.85～2.4 m 外、快落地 → 撲出去救，球往上彈給隊友。所有程度都會做，差別在準不準
  function aiRescue(a, B, sd, P) {
    if (B.vy > 1 || B.y < 0.15 || !vmAiOwnSide(a)) return false;
    const n = G.VM.touch.team === a.team ? G.VM.touch.n + 1 : 1, third = n >= 3, L = aiLv(a);
    const dh = Math.hypot(B.x - a.x, B.z - a.z), back = (B.x - a.x) * sd > 0.2 && B.vx * sd > 0.3 && !(n === 1 && Math.abs(a.x) < 3 && (a.y > 0.05 || Math.hypot(B.vx, B.vy, B.vz) > 9));   /* 12-25：在網前 3 m 內，對面扣過來從頭邊飛過去的重球、或自己還跳在空中，不能背舉或撈起來（以前 0.2 秒就把扣球背舉起來） */   // 球在身後、而且還在往後飛（電腦在追）：隊友傳過來的球是往網前飛，不算
    const mate = () => { const id = P && P.attacker && P.attacker !== a.id ? P.attacker : (G.VM.team[a.team] || []).find((q) => q !== a.id); return (id && G.vmPos(id)) || { z: 0 }; };
    if (back && dh < 1.0 && B.y > 1.55 && B.y < 2.5) {   // 背舉：球從頭上往身後掉
      if (third) vmAiTouch(a, -sd * (2.5 + G.gameRandom() * 4.5), (G.gameRandom() - 0.5) * 6, G.BALL_R, 1.5, L.setErr * 3 + 0.3, 'set', 23, true, false, true);
      else vmAiTouch(a, sd * 1.6, G.clamp(mate().z, -3.3, 3.3), 3.0, 1.4, L.setErr * 2.2 + 0.15, 'set', 23);
      return true;
    }
    const land = B.y < 1.6 ? G.vmPredL(B, 0.35) : null, dl = land ? Math.hypot(land.x - a.x, land.z - a.z) : 0;
    const bsp = Math.hypot(B.vx, B.vy, B.vz), reach = bsp > 12 ? 1.8 : 2.6;   // 重球撲得到的範圍小
    const hard = n === 1 && G.VM.touch.team !== a.team && bsp > 13;   // 對面扣過來的重球：照原本的接重球規則（偏一點會撲），這裡不再多撲
    if (!hard && land && land.t < 0.45 && dl > 1.0 && dl < reach && dl - 1.05 > (L.speed || 5) * land.t * 1.1) {   // 撲球：照球多久落地、跑多快算——跑過去站著接不到才撲（撲得到 1～2.6 m，重球 1.8 m）
      // 12-16 使用者「弓箭步那隻腳＝球在那邊、手往那側伸」：dz > 0＝球在電腦的左手邊 → 12（往左撲，跟玩家 myPoseCode 一樣 sin>0＝12）；以前寫反，弓箭步和手都在球的另一邊、手穿過身體去碰球
      const dz = (B.z - a.z) * sd, pose = Math.abs(dz) < 0.35 ? 10 : dz > 0 ? 12 : 11, r1 = G.gameRandom(), r2 = G.gameRandom();
      let go;
      if (third) go = () => vmAiTouch(a, -sd * (3 + r1 * 3.5), a.z + (r2 - 0.5) * 4, G.BALL_R, 1.55, L.passErr * 2 + 0.5, 'bump', pose, true, false, true);   // 第三球：撲到就高高撈過網（12-23 起背對網也是；以前只救起來）
      else go = () => vmAiTouch(a, sd * G.clamp(a.x * sd * 0.6, 1.5, 6), a.z * 0.6 + (r2 - 0.5), 2.3, 1.2, L.passErr * 2.5 + 0.6, 'bump', pose, true);   // 往上彈，給隊友修
      const whiff = G.gameRandom() < G.clamp(0.15 + 1.2 * L.passErr + (bsp > 8 ? 0.1 : 0) + 0.3 * (dl - 1) / (reach - 1), 0, 0.92);   // 撲了沒撲到：程度越低、越遠、球越重越常撲空
      a.wf = whiff ? G.VM.t + 1.2 : 0;   // 1/1 這次是撲空：跟著位置一起送，別人的畫面才不會把球停在他手邊（07-z-dive-lead.js）
      aiDiveWait(a, B, whiff ? () => { a.down = 0.9; a.downPose = pose; } : go, pose, true, land.t); return true;   // 撲空：趴在地上 0.9 秒（以前撲空後人就在球旁邊，下一格又用一般接球接起來）
    }
    if (back && dh < 1.0 && B.y < 1.55 && B.y > 0.3) {   // 球在身後、太低不能背舉：往上撈（不往網前丟）
      if (third) vmAiTouch(a, -sd * (3 + G.gameRandom() * 3.5), a.z + (G.gameRandom() - 0.5) * 4, G.BALL_R, 1.55, L.passErr * 2 + 0.5, 'bump', 3, true, false, true);   // 12-23 第三球：往上撈過網（以前只救起來）
      else vmAiTouch(a, a.x - sd * (0.3 + G.gameRandom() * 1.2), a.z + (G.gameRandom() - 0.5) * 1.5, 2.8, 1.2, L.passErr * 1.5 + 0.2, 'bump', 3, true);
      return true;
    }
    return false;
  }
  /* 1/2 玩家「對方打過來的第一球 AI 是不是不會撲接」，使用者「可以撲但不一定鋪得到」：重球（發球、扣球）落在負責接的人旁邊 1～2 公尺，以前只會跑過去、站著看球落地
       → 算過「用最快的速度跑也碰不到」才撲，撲出去就是沒撲到：接起來的比例、強弱、一分多長都不變（量過：200 次只有 6 次不撲其實接得到；偶爾撲到的是原本那幾種撲救）。
       只有負責接的那個人撲；還沒反應過來、太遠、會出界放掉的不撲。要不要撲看這一球算出來的固定數字，不抽比賽的亂數。程度高的比較常撲 */
  const AI_FLOP = new WeakMap(), FLOP = { near: 0.95, far: 2.05, max: 2.7, t0: 0.34, t1: 0.05, lie: 0.9 };   // 球落地時還差幾公尺才撲（照現在的速度跑過去算）、起撲那一刻最遠幾公尺、落地前幾秒內才撲、趴多久
  const flopKey = function () { const T = G.VM.touch; return T.n + ':' + T.team + ':' + T.last + ':' + G.VM.srvSeq; };
  const aiFlop = function (a, B, sd) {
    const T = G.VM.touch; if (T.team === a.team || T.blk || a.y > 0 || a.vy > 0 || a.blk || a.kt > 0 || a.ext || B.x * sd <= 0 || Math.hypot(B.vx, B.vy, B.vz) <= 13) return false;
    const land = G.vmPredL(B, 0.35); if (!land || land.t > FLOP.t0 || land.t < FLOP.t1 || land.x * sd < 0.6) return false;
    const dl = Math.hypot(land.x - a.x, land.z - a.z), de = Math.hypot(land.x - a.x - a.vx * land.t, land.z - a.z - a.vz * land.t); if (dl < FLOP.near || dl > FLOP.max || de > FLOP.far) return false;
    const L = aiLv(a), am = 8.5 + 2 * (L.speed - 4), ox = a.x - sd * 0.4, hi = G.vmPredL(B, 1.5), t0 = B.y < 1.5 ? 0 : hi ? hi.t : 0;
    for (let i = 0; i <= 6; i++) { const t = t0 + (land.t + 0.02 - t0) * i / 6, x = B.x + (land.x - B.x) * t / land.t, z = B.z + (land.z - B.z) * t / land.t;   // 接得到的規則：球掉到 1.5 m 以下時離身體 1.05 m 內。從現在全力跑，任何一刻都搆不到才撲
      if (Math.hypot(x - ox - a.vx * t, z - a.z - a.vz * t) < 1.06 + am * t * t / 2) return false; }
    const k = flopKey(); let h = 2166136261; for (const c of a.id + k) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = ((h ^ h >>> 13) >>> 0) % 1000 / 1000;
    if (h > G.clamp(1.05 - 1.5 * L.passErr, 0.5, 0.92) * (de > 1.7 ? 0.85 : 1)) { AI_FLOP.set(a, { k, no: true }); return false; }
    const dz = (land.z - a.z) * sd, pose = Math.abs(dz) < 0.35 ? 10 : dz > 0 ? 12 : 11;
    a.wf = G.VM.t + 1.2; aiDiveWait(a, B, () => {}, pose, true, land.t); AI_RCV.delete(a); AI_FLOP.set(a, { k, pose, t: G.VM.t }); return true;
  };
  const aiFlopStep = function (a) {   // 球落地（或別人先碰到）以後人還趴著，趴完自己起來
    const f = AI_FLOP.get(a); if (!f || f.no) return; if (f.k === flopKey() && !(G.VM.ball && G.VM.ball.floorHit) && G.VM.phase === 'rally' && G.VM.t - f.t < 0.5) return;
    AI_FLOP.delete(a); a.down = FLOP.lie; a.downPose = f.pose;
  };
  function vmAiRole(a, P, B, sd) {
    const st = P.stage;
    { const f = AI_FLOP.get(a); if (f && !f.no && f.k === flopKey()) return; }   // 已經撲出去了
    { const rc = AI_RCV.get(a); if (rc && rc.chase) { if (rc.b !== G.VM.touch.n + ':' + G.VM.touch.team || G.VM.t - rc.t0 > 1) AI_RCV.delete(a); else { const dd = Math.hypot(B.x - a.x, B.z - a.z) - 0.55; if (B.y < 0.5 || G.VM.t - rc.t0 > 0.55 || (B.y < 0.9 && dd < 0.75)) { AI_RCV.delete(a); if (dd < 1.1) rc.go(); /* 撲出去手還搆不到（離身體 1.1 m 以上）＝沒撲到 */ } return; } } }   // 追球撲出去：等球掉到撲出去的手那麼低
    if (G.VM.touch.team === a.team && G.VM.touch.last === a.id && G.VM.touch.n > 0 && G.vmSmallCount() !== 1) { if (G.VM.six) { const f = vm6Spot(a.team, a.id, 'attack'); a.tx = f.x; a.tz = f.z; } else if (st === 1 && P.setter !== a.id) { a.tx = G.vmSide(a.team) * 4.0; a.tz = G.clamp(a.z, -3.5, 3.5); } return; }   // 接完球退到網後 4 m 準備助跑
    const hand = () => { const [x, z] = G.vmW(a.x, a.z); return new G.THREE.Vector3(x, a.y + 2.4, z); };
    if (st === 0 && P.passer === a.id) {           // 接球：跑到球落到 1 m 高的時候、球在自己前方 0.8 m（伸直的前臂上）的地方
      /* 2026-12-10 使用者「電腦接球也要確實打在前臂平台上」：以前站在球後面 0.4 m、球一進身邊 1.05 m 就算碰到（球常在胸口前或還離很遠）→
         人往後站 0.4 m（球對到前臂），接不接得到、接噴、撲救的判斷全部照以前（距離改從「以前會站的位置」＝身體往前 0.4 m 量，強度不變），
         只是一般接球等球真的來到前臂那一點（離前臂點最近、或掉到 0.45 m）才碰 */
      const p = G.vmPredL(B, 1.0); if (p) { a.tx = p.x + sd * 0.8; a.tz = p.z; }
      const ox = a.x - sd * 0.4, dh = Math.hypot(B.x - ox, B.z - a.z);
      let rc = AI_RCV.get(a); if (rc && (rc.b !== G.VM.touch.n + ':' + G.VM.touch.team || G.VM.t - rc.t0 > 1 || dh > 1.8)) { AI_RCV.delete(a); rc = null; }   // 別顆球（換觸球）、放太久、球跑掉了就重來
      if (rc) {   // 已經判定要好好接：等球到前臂（撲救：等球掉到撲出去的手那麼低、或最靠近身體）
        const r = rc, h = 1 / 60, f = (x, y, z) => r.dive ? Math.hypot(x - a.x, z - a.z) + (y > 0.65 ? 1 : 0) : Math.abs(Math.hypot(x - a.x, z - a.z) - 0.8) + Math.abs(y - 1.0) * 0.6;   // 電腦會轉身面向球 → 前臂＝朝球方向 0.8 m、1 m 高；撲救＝球掉到撲出去的手那麼低（約 0.65 m）
        const dq = f(B.x, B.y, B.z), dn = f(B.x + B.vx * h, B.y + B.vy * h, B.z + B.vz * h);   // 下一格會變遠＝現在就是最近（快球一格飛 20 多 cm，等到變遠才碰就已經飛過手臂）
        if (r.dive && (B.y < 0.5 || (dn > dq && B.y < 0.9) || G.VM.t - r.t0 > 0.55)) { AI_RCV.delete(a); r.go(); return; }
        if (!r.dive && (dq < 0.12 || dn > dq + 0.001 || B.y < 0.45 || G.VM.t - r.t0 > 0.6)) { AI_RCV.delete(a); r.go(); return; }
        r.dq = dq; return;
      }
      if (dh < (G.VM.six && G.VM.touch.blk && G.VM.touch.team !== a.team ? 1.4 : 1.05) && B.y < 1.5 && B.y > 0.3) {   // 被攔回來的球：蹲在旁邊 cover 的人撲得比較遠
        const vin = Math.hypot(B.vx, B.vy, B.vz), fast = vin > 15, L = aiLv(a), onLine = dh < 0.55 - 0.25 * G.clamp((vin - 10) / 15, 0, 1);   // 有沒有站在球路上（越重容許偏差越小）
        if (fast && G.gameRandom() < L.miss * (onLine ? 0.7 : 1.3)) {   /* 接噴（2026-12-06 使用者：AI 不接球）：以前擲到就原地僵住 1.2 秒；改成有去接、手也碰到，只是球彈飛 */
          const dz = (B.z - a.z) * sd, m1 = G.gameRandom(), m2 = G.rkGauss(), m3 = G.gameRandom(), m4 = G.gameRandom(), pose = Math.abs(dz) < 0.35 ? 10 : dz > 0 ? 12 : 11;
          const go = () => { vmAiTouch(a, sd * (2 + m1 * 8.5), a.z + m2 * 3.5, 0.4 + m3 * 2.6, 0.8 + m4 * 0.7, 1.2, 'bump', pose, true); a.swingT = 1.25; };   // 12-10：也等球到前臂才碰（看起來是打在手上噴掉）
          a.pose = 21; a.swingT = 0.7; AI_RCV.set(a, { go, t0: G.VM.t, dq: null, b: G.VM.touch.n + ':' + G.VM.touch.team }); return;
        }
        if (fast && !onLine) {   // 沒對到球路：撲過去撈，球高高的落在自己附近（往場中間一點），讓隊友修正
          const dz = (B.z - a.z) * sd;
          // 2026-12-10 使用者「電腦撲救也照玩家的規則」（11-volley-control.js vbReceiveTarget）：撈起來往撲的方向（往球那邊）偏 2.6～3.6 m、1.4 m 高；
          //   球已經過頭（比人離網更遠＝撲太晚）→ 往「撲的方向＋後面」噴、又低又遠；偶爾撲得很準（程度越好越常，約 3～7%）→ 送到舉球區旁邊 0.8～1.6 m
          const pose = Math.abs(dz) < 0.35 ? 10 : dz > 0 ? 12 : 11, ml = Math.hypot(B.x - a.x, B.z - a.z) || 1, mx = (B.x - a.x) / ml, mz = (B.z - a.z) / ml;
          const lateK = G.clamp(((B.x - ox) * sd - 0.12) / 0.4, 0, 1) * (0.7 + G.gameRandom() * 0.3);
          let tlx, tlz, ty = 1.4, T = 1.65 + G.gameRandom() * 0.2, err = 0.4 + L.passErr;
          if (lateK > 0.05) { let bx = mx + sd * (0.6 + 1.2 * lateK), bz = mz; const bl = Math.hypot(bx, bz) || 1, w = Math.min(1, lateK * 1.6), L2 = 2.6 + G.gameRandom() + 3 * lateK;
            tlx = a.x + (mx * (1 - w) + bx / bl * w) * L2; tlz = a.z + (mz * (1 - w) + bz / bl * w) * L2; ty = 1.4 - 0.5 * lateK; T = 1.65 - 0.45 * lateK; err += 0.5 * lateK;
            aiDiveWait(a, B, () => vmAiTouch(a, tlx, tlz, ty, T, err, 'bump', pose, true), pose); return; }   /* 往後噴：可以噴出場、不硬拉回自己場上 */
          const L1 = 2.6 + G.gameRandom(); tlx = a.x + mx * L1; tlz = G.clamp(a.z + mz * L1, -4.2, 4.2);
          if (G.gameRandom() < 0.03 + 0.04 * (1 - G.clamp(L.passErr, 0, 1))) { const w = 0.3;   /* 12-11 使用者「魚躍方向優先，時機很好只往回補一點點」：撲得準只往舉球區拉 30%（以前直接送到舉球區旁） */
            tlx = tlx * (1 - w) + sd * 1.8 * w; tlz = tlz * (1 - w) + (G.VM.six ? -sd * 0.9 : 0) * w; ty = 2.2; err = L.passErr; }
          aiDiveWait(a, B, () => vmAiTouch(a, tlx, tlz, ty, T, err, 'bump', pose), pose); return;
        }
        const L0 = L, flt0 = G.VM.ball && G.VM.ball.float ? 1 + G.VM.ball.float.a / 8 : 1;
        const r0 = G.gameRandom(), r1 = G.gameRandom(), r2 = G.gameRandom(), r3 = G.gameRandom(), r4 = G.gameRandom(), gz = G.rkGauss();   // 亂數先抽好（跟以前同一個時間點抽，等球到前臂才用）
        const go = () => {
        const L = L0, flt = flt0, gr = [r0, r1, r2, r3, r4]; let gi = 0; const rnd = () => gr[gi++] ?? G.gameRandom();
        let tlx = sd * 1.8, tlz = G.VM.six ? -sd * 0.9 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 2, ty = 2.4, T = 1.35;   // 6 對 6 傳到舉球點（網前偏右）
        //   飄球：越飄越難接（flt）
        const d = dv;   // 重球被推走（站到位也會，程度越高越會卸力）
        if (r4 < SOFT.pass * aiSoft(a)) { vmAiFree(a, sd); return; }   // 12-28 軟的對手：接壞了，第一下就彈過網
        if (rnd() < 0.012 + 0.05 * L.passErr) { vmAiTouch(a, sd * 0.05, a.z * 0.5 + gz * 0.6, 1.8, 0.8, 0.2, 'bump', 3, true); return; }   // 接過頭：撞到網子
        if (d && 1.8 + d.dx < 0.3) { vmAiTouch(a, -sd * (2 + rnd() * 4), (rnd() - 0.5) * 5, G.BALL_R, 1.5, 0.5, 'bump', 3); return; }   // 太衝：直接回對面
        if (d) { tlx = sd * (1.8 + d.dx); tlz += d.dz; ty += d.dy; T += d.dT; }
        vmAiTouch(a, tlx, tlz, ty, T, L.passErr * (fast ? 1.3 : 1) * flt, 'bump', 3);
        };
        const dv = G.vbHardDefl(vin, 1 - L.passErr * 0.5, onLine, B.vz, 0.6 + 0.6 * L.passErr);   // 球路判斷（重球被推走）照以前在進身邊那一刻算
        a.pose = 21; a.swingT = 0.7; AI_RCV.set(a, { go, t0: G.VM.t, dq: null, b: G.VM.touch.n + ':' + G.VM.touch.team });   // 先擺好墊球平台等球（跟玩家按住 V 一樣）；放在旁邊的表（不放進電腦球員資料：那份會被傳到網路上）
      } else if (dh >= 1.05 && aiRescue(a, B, sd, P)) return;   // 12-12：搆不到又快落地 → 撲
      else if (dh >= 1.05 && AI_FLOP.get(a)?.k !== flopKey() && aiFlop(a, B, sd)) return;   // 1/2 重球救不到也撲出去
    } else if (P.setter === a.id && st <= 1) {      // 舉球：先到網前，球傳過來就跑到它下面
      if (st === 0) { a.tx = sd * (G.VM.six ? 1.1 : 1.4); a.tz = G.VM.six ? -sd * 1.0 : 0; if (!G.VM.six && !G.VM.ai.has(P.passer) && G.VM.touch.team !== a.team) vmWide(a, P.passer); return; }
      const pHi = G.vmPredL(B, 2.2), pLo = pHi ? null : G.vmPredL(B, 1.0), p = pHi || pLo; if (p) { a.tx = p.x + sd * 0.25; a.tz = p.z; }
      { const h = p && vmHumUnder(a, p); if (h && !(B.y < 1.1 && B.vy < 0)) { let ex = a.x - p.x, ez = a.z - p.z, e = Math.hypot(ex, ez); if (e < 0.3) { ex = p.x - h.x || sd; ez = p.z - h.z; e = Math.hypot(ex, ez); } a.tx = p.x + ex / e * 1.2; a.tz = p.z + ez / e * 1.2; a.run = false; return; } }   // 12-24：真人已經站在球下面＝他要舉，電腦退到旁邊；球掉到 1.1 m 還沒人碰才去救（擠在一起伸手，球會噴掉）
      const dh = Math.hypot(B.x - a.x, B.z - a.z);
      if (!pHi && aiRescue(a, B, sd, P)) return;   // 12-12：球在身後、太遠太低 → 背舉／撲／往上撈
      if (!pHi && dh < 1.2 && B.y < 1.5 && B.y > 0.35 && B.vy < 0 && G.VM.six) {
        vmAiSetAttack(a, P, B, vm6ChooseSet(a, B, true), true); return;
      }
      const hum = !G.VM.six && P.attacker && !G.VM.ai.has(P.attacker) ? G.vmPos(P.attacker) : null; if (hum) vmHumVel(P.attacker, hum);   // 2 對 2：每一格記真人往哪跑
      if (!pHi && dh < 1.2 && B.y < 1.5 && B.y > 0.35 && B.vy < 0) { let ap = G.vmPos(P.attacker) || { z: 0 }; if (hum) ap = vmRunTo(a, P.attacker, ap); vmAiTouch(a, sd * 1.2, G.clamp(ap.z, -3.6, 3.6), 2.9, 1.3, aiLv(a).setErr * 1.5, 'set', 3); return; }   // 傳得太低：低手墊舉
      const activeCall = a.team === G.vmTeamOf(G.vmMe()) && G.VM.call && G.VM.t - G.VM.call.t < 8 ? G.VM.call : null;
      if (G.VM.six) for (const id of G.VM.team[a.team]) if (!G.VM.ai.has(id) && id !== G.vmMe()) vmHumAir(id);   // 每一格記真人正在往上還是往下（舉快攻要用）
      const qmb = G.VM.six && !G.vmSmallCount() && (!activeCall || (activeCall.n === 2 && activeCall.v !== 'high3')) && !P.fix && (!P.grade || P.grade === 'A') ? vm6AirMB(a.team, a.id) : null, early = !!qmb && dh < 1.45 && B.y < 3.8 && B.y > 1.8;
      if (early && B.y > 2.9 && a.y <= 0 && a.vy <= 0) { a.vy = aiJump(a, 2.6, 'set'); }   // 球還很高：舉球員跳起來舉（跳離地 0.2 m 以上或球掉到 2.6 m 以下才碰球，畫面上手摸得到）
      if (dh < 1.25 && B.y < 3.1 && B.y > 2.6 && B.vy < 1.5 && G.vmPro(a) && !P.dumpChk && !P.fix && Math.abs(a.x) < 1.8 && (!G.VM.six || G.vm6Front(a.id))) {   /* 吊球維持在球還高（2.6～3.1 m）時跳起來吊，不跟著舉球降到額頭高度，才不會從網子高度往上挑 */   // 企聯技能：舉球員跳起來雙手往右推，貼網吊到對面三米線中間（每波最多想一次）
        P.dumpChk = true;
        if (G.gameRandom() < 0.14) {
          if (a.y <= 0 && a.vy <= 0) a.vy = aiJump(a, 2.6, 'set');
          const netH = G.NETS[G.state.net].h, f = G.clamp(Math.abs(B.x) / (Math.abs(B.x) + 3), 0.05, 0.95), base = B.y + (G.BALL_R - B.y) * f, T = Math.max(0.55, Math.sqrt(Math.max(0.02, netH + G.BALL_R + 0.12 - base) / (4.9 * f * (1 - f))));
          vmAiTouch(a, -sd * 3, (G.gameRandom() - 0.5) * 0.6, G.BALL_R, T, 0.05, 'tip', 2, true); return;
        }
      }
      if (((early && (B.y < 2.6 || a.y > 0.2)) || (dh < 1.25 && B.y < 2.6 && B.y > 1.5 && B.vy < 1.5)) && !aiSetReady(a, B)) { a.pose = 20; a.swingT = Math.max(a.swingT, 0.15); return; }   // 12-10：先擺好手等球掉到額頭前上方的手
      if ((early && (B.y < 2.6 || a.y > 0.2)) || (dh < 1.25 && B.y < 2.6 && B.y > 1.5 && B.vy < 1.5))   /* 2026-11-19 使用者：舉球在額頭前上方（2.6 m 以下）碰球，以前 3.1 m 一掉下來就舉，畫面上的人摸不到 */ {
        let ap = G.vmPos(P.attacker) || { z: 0 }, call = a.team === 0 && G.VM.call && G.VM.t - G.VM.call.t < 8 ? G.VM.call.n : 0, pick = null;
        if (hum) ap = vmRunTo(a, P.attacker, ap);
        const callV = call ? G.VM.call.v : null, mb3 = callV === 'high3' && G.VM.six ? G.VM.team[a.team].find((id) => id !== a.id && G.VM.role[id] === 'MB' && G.vm6Front(id)) : null;   // 喊平球／3 號位高球
        if (G.VM.six) { pick = mb3 ? { n: 2, id: mb3 } : early ? { n: 2, id: qmb.id } : vm6ChooseSet(a, B); if (mb3) G.VM.call = null; call = pick.n; ap = G.vmPos(pick.id) || ap; if (early && G.VM.call) G.VM.call = null; } else if (call) G.VM.call = null;
        if (G.VM.six && pick && (G.vmSmallCount() || !G.vm6Front(pick.id))) { vmAiSetAttack(a, P, B, pick, false); return; }
        // 修正球：傳得不到位（C）、離網太遠、或不是舉球員在舉（舉球員追不到、第一球是他接的）→ 又高又慢的高球到兩邊（大多 4 號位），比較不準
        const far = Math.max(0, Math.abs(a.x) - 2.6), fixS = !early && call !== 2 && (P.fix || far > 0.8 || (G.VM.six && !G.vmSmallCount() && G.VM.role[a.id] !== 'S' && !G.vmPro(a)));   // 小人數沒有專職舉球員：誰舉都照正常舉
        if (fixS) {
          /* 12-23 健檢第 3 項「攔中跑去打 4 號位的球」：修正球一律高高舉到兩邊，攻擊手卻還是原本挑的人（攔中、後排）→ 球去 4 號位、名字寫攔中。改成舉到哪邊就給哪邊的人 */
          if (G.VM.six && !G.vmSmallCount() && pick && call !== 1 && call !== 3) { const w1 = vm6AttackerByCall(a.team, 1, a.id), w3 = w1 ? null : vm6AttackerByCall(a.team, 3, a.id); if (w1 || w3) { call = w1 ? 1 : 3; pick = { n: call, id: w1 || w3 }; } }
          const e = aiLv(a).setErr * (G.VM.six && !G.vmSmallCount() && G.VM.role[a.id] !== 'S' ? 2.2 : 1.3) * (1 + 0.15 * far), lz = G.VM.six ? (call === 3 ? -sd : sd) * 3.0 : G.clamp(ap.z, -3.3, 3.3);
          vmAiTouch(a, sd * 1.3, lz, 3.1, 1.45 + far * 0.06, e, 'set', far > 2.5 || B.y < 1.6 ? 3 : 2);
          P.fix = true; if (pick && P.stage === 2) P.attacker = pick.id;
          return;
        }
        // 有喊球就照喊的舉：快攻＝在舉球員旁邊、又低又快；4 號位／2 號位＝高球到兩邊；沒喊就舉到攻擊手那邊
        if (call === 2 && callV === 'high3') { vmAiTouch(a, sd * 1.0, G.VM.six ? G.clamp(ap.z, -1.2, 1.2) : 0, 2.95, 1.1, aiLv(a).setErr, 'set', 2); P.td = true; }   // 3 號位高球：
        else if (call === 2 && G.VM.six) {
          // 2026-12-13：電腦的快攻常常沒人打到、球直接落地（每 4～5 分就一次）——中間手跳到最高點手在 3.4 m，球只送到 3.05 m，12-10 打點改成 0.6 m 內之後剛好差一點。
          //   12-24：最遠從離網 2.2 m 放寬到 3.2 m——傳球離網遠時他跳在 2.5～3 m，球停在 2.2 m 差一點打不到，只好落地再跳一次
          //   電腦中間手：照球到的那一刻他手的位置和高度送（最高 3.3 m）；真人照舊
          const m = G.VM.ai.get(pick?.id), Tq = setArcT(0.19), hy = m ? Math.max(0, m.y + m.vy * Tq - 0.5 * G.JUMP_G * Tq * Tq) + 2.4 : 0;
          const hq = !m && pick ? vmHumQuick(pick.id) : null;
          if (hq) vmAiTouch(a, sd * G.clamp(Math.abs(ap.x) - 0.2, 0.7, 1.8), G.clamp(ap.z, a.z - 1.8, a.z + 1.8), G.clamp(hq.y + 2.35, 2.85, 3.3), HQ_T, aiLv(a).setErr * 0.4, 'set', 2);   // 真人中間手
          else
          vmAiTouch(a, sd * G.clamp(Math.abs(m ? m.x + m.vx * Tq : ap.x ?? 1) - 0.1, 0.7, m ? 3.2 : 1.4), G.clamp(m ? m.z + m.vz * Tq : ap.z, a.z - (m ? 2.2 : 1.6), a.z + (m ? 2.2 : 1.6)), m ? G.clamp(hy - 0.1, 2.9, 3.3) : 3.05, 0.19, aiLv(a).setErr * 0.4, 'set', 2);
        }   // 6 對 6 快攻：又低又快直接送到已經跳起來的中間手手上
        else if (call === 2) vmAiTouch(a, sd * 0.75, G.clamp(ap.z, a.z - 1.5, a.z + 1.5), 2.95, 0.32, aiLv(a).setErr * 0.6, 'set', 2);
        else if (call === 1 || call === 3) { const flat = callV ? callV === 'flat' : G.gameRandom() < (aiLv(a).flat || 0); vmAiTouch(a, sd * 1.0, (call === 1 ? sd : -sd) * 3.3, 2.95, flat ? 0.82 : 1.2, aiLv(a).setErr, 'set', 2); }   // 平球：又平又快（喊的照喊，沒喊照程度自己選）
        else if (call === 6) { vmAiTouch(a, sd * 1.0, G.clamp(ap.z, -1.2, 1.2), 2.95, 1.1, aiLv(a).setErr, 'set', 2); P.td = true; }   // 3 號位高球：
        else if (call === 4) vmAiTouch(a, sd * 3.6, 0, 3.0, 1.2, aiLv(a).setErr, 'set', 2);
        else if (call === 5) vmAiTouch(a, sd * 3.6, -sd * 3.0, 3.0, 1.3, aiLv(a).setErr, 'set', 2);
        else if (call === 7) vmAiTouch(a, sd * 3.6, sd * 3.0, 3.0, 1.3, aiLv(a).setErr, 'set', 2);   // 後排 5 號位（左邊後排攻擊）   // 右邊後排攻擊（舉對在後排時）
        else vmAiTouch(a, sd * 1.0, G.clamp(ap.z, -3.6, 3.6), 2.85, G.gameRandom() < (aiLv(a).flat || 0) ? 0.85 : 1.25, aiLv(a).setErr, 'set', 2);   // 2 對 2：照程度有時舉平球
        if (pick && G.VM.poss[a.team] && G.VM.poss[a.team].stage === 2) G.VM.poss[a.team].attacker = pick.id;
      }
    } else if (P.attacker === a.id && st === 2) {
      /* 12-24 使用者「只要跳一次就好」：拿掉時間差的假跳（先小跳騙攔網、落地再跳），3 號位高球一次助跑起跳就打 */
      // 攻擊：照球掉到擊球高度（ATK.hitY）的時間倒推——先在助跑起點等，時間到就三步衝進去，踩到起跳點剛好起跳（不會跑進去站著等）
      // AI 攻擊（2026-11-30 使用者：AI 擊球點太高，攔網根本碰不到。以前一般在 4.0～4.3 m 打，攔網手頂最高才約 3.65 m）
      //   2026-12-01 使用者：要跟專項練習攔網的扣球（3.25 m）差不多，頂多再高一點點 → 3.5 m 再降到約 3.3 m
      //   vy＝起跳初速（最高約跳 0.87 m）、hitY＝對準球掉到這個高度時跳到最高點、above＝球最多比手高多少才打得到（以前手上方將近 1 m 也算打到）
      const ATK = { vy: 3.82, hitY: 3.2, above: 0.12 };   // 放在函式裡：檢查程式會把單一函式抽出來跑
      if (a.runFor !== P) { a.runFor = P; a.run = false; a.atkLow = false; }
      /* 2026-12-10 使用者：電腦前排不扣球、送一堆分——舉球頂點不到約 3.6 m（真人常舉這麼低）就完全不扣：3.0 m 一半掉地、2.7 m 以下全部掉地沒人碰。
         改成：高的照舊助跑起跳；頂點不到 3.1 m → 直接衝到球那邊站著打，高過網就扣、不夠高就推到對面空位；連這個都到不了就去把球救過去 */
      if (P.free) {   // 舉壞的球：不跳，跑到球後面用前臂墊過去（跟接球一樣先擺好平台等球）
        const q = G.vmPredL(B, 1.0), dh = Math.hypot(B.x - a.x, B.z - a.z); a.run = a.appr = false; if (q) { a.tx = q.x + sd * 0.8; a.tz = q.z; }
        if (q && q.t < 0.45 && dh < 2.2 && a.y === 0) { a.pose = 21; a.swingT = Math.max(a.swingT, 0.15); }
        if (dh < 1.25 && B.y < 1.15 && B.y > 0.3 && B.vy < 0) vmAiFree(a, sd); else if (B.y < 0.8 && B.vy < 0) aiRescue(a, B, sd, P);
        return;
      }
      const hiP = G.vmPredL(B, ATK.hitY) || G.vmPredL(B, 2.8), sdx = (q) => q.x + sd * 0.55;
      if (!a.run && !a.atkLow && a.y === 0 && (!hiP || B.y + Math.max(0, B.vy) ** 2 / 19.6 < 3.1)) a.atkLow = true;   // 球頂點不到 3.1 m：跳起來的打法接不到（實測 3.0 m 一半掉地）
      const loP = a.atkLow ? G.vmPredL(B, 2.25) : null;   // 站著打（手頂約 2.5 m）
      if (a.atkLow && a.y === 0) {
        if (loP) { a.tx = sdx(loP); a.tz = loP.z; a.appr = true; }
        else { const q = G.vmPredL(B, 1.0); if (q) { a.tx = q.x + sd * 0.4; a.tz = q.z; } }   // 低到打不了：跑去救
      }
      const p = a.atkLow ? null : hiP;
      if (p && a.y === 0) {
        let tx = p.x + sd * 0.55; if (G.VM.six && !G.vm6Front(a.id)) tx = sd * Math.max(3.25, tx * sd);   // 後排攻擊（6 對 6）：在 3 公尺線後起跳
        const tz = p.z, uz = G.clamp((a.z - tz) * 0.35, -0.6, 0.6), un = Math.hypot(1, uz), sx = tx + (sd / un) * 2.8, sz = tz + (uz / un) * 2.8;   // 助跑起點：起跳點往後（斜斜的從場內）2.8 m＝三步
        const dT = Math.hypot(a.x - tx, a.z - tz), tUp = ATK.vy / G.JUMP_G, wait = p.t - tUp - dT / 4.8;   // 起跳到最高點的時間（約 0.5 秒）；助跑約每秒 4.8 m
        if (!a.run && wait > 0.04) { a.tx = sx; a.tz = sz; a.appr = false; }
        else { a.run = true; a.tx = tx; a.tz = tz; a.appr = true; }
        if (a.run && (dT < 0.45 || p.t < tUp)) { a.vy = aiJump(a, ATK.vy, 'jump', 0.25); a.pose = 5; a.appr = false; a.run = false; }   // 踩到起跳點就跳：衝的速度大多變成高度，空中只往前飄一點
      }
      const H = hand();
      const netH = G.NETS[G.state.net].h;
      if (b2d(H) < 0.6 && B.y > 2.0 && B.y <= H.y + ATK.above && aiSpkReady(a, B)) {   /* 12-10 使用者同意改規則：水平 1 m → 0.6 m（遠的手臂伸直也碰不到球） */
        if (!a.atkLow || B.y > netH + 0.35) vmAiSpike(a, sd);
        else { const g = vmPickGap(a, sd, 3.5, 7.5, 3.6); vmAiTouch(a, Math.abs(g.tx) * -sd, g.tz, G.BALL_R, 1.0, aiLv(a).setErr, 'tip', 2); }   // 低球：推到對面空位（比送過去的球快）
      }
      else if (a.atkLow && !loP && aiRescue(a, B, sd, P)) return;   // 12-12：在身後、搆不到 → 背舉過網／撲
      else if (a.atkLow && B.y < 1.6 && B.y > 0.3 && Math.hypot(B.x - a.x, B.z - a.z) < 1.2) vmAiFree(a, sd);   // 舉得太低：推過去
    } else if (st >= 1 && st < 3 && G.VM.touch.last !== a.id && (!G.VM.six || (st === 2 && !P.attacker))) {   // 其他情況（例如隊友沒接好）：不是剛碰過球的人去救（同一人不能連碰兩下）
      MIND_OFF.set(a, G.VM.t); const p = G.vmPredL(B, 1.0); if (p) { a.tx = p.x + sd * 0.4; a.tz = p.z; }
      if (aiRescue(a, B, sd, P)) return;   // 12-12：背舉／撲／往上撈
      if (Math.hypot(B.x - a.x, B.z - a.z) < 1.0 && B.y < 1.3 && B.y > 0.3 && B.vy < 0) vmAiFree(a, sd);
    }
    function b2d(H) { return G.VM.ball.m.position.distanceTo(H); }
  }
  function vmAiOwnSide(a) { const e = G.VM.ext; if (e && (e.team !== a.team || G.VM.touch.n <= 1)) return e.team === a.team && !!a.extGo;   /* 救球：只有追過去的人能碰；已經碰過第二球就等球回到自己這邊，不能在對面把第三球打掉 */ const [lx] = G.vmL(G.VM.ball.m.position.x, G.VM.ball.m.position.z); return lx * G.vmSide(a.team) > -0.02; }
  function aiEff(a) { return 0.8 + 0.2 * G.clamp((a.sta ?? 1) / 0.3, 0, 1); }
  function aiPay(a, kind) { const f = aiEff(a); a.sta = Math.max(0, (a.sta ?? 1) - G.staCost(kind, a.id)); return f; }
  // 道具模式（2026-12-08）：G.VM.funIce＝地上的冰 [{x, z, r, t0, t1, key}]（本地座標；t0～t1 用 G.VM.t；key＝哪一球，死球就不算）
  //   網頁本機當主機由 07-z-fun-items2 itIceLand 設，伺服器裁判由 server/match/host.mjs 收到冰凍彈自己算落點設
  const aiRallyKey = () => `${G.VM.setNo || 1}:${G.VM.sc}`;
  function aiOnIce(a) {
    const L = G.VM.funIce; if (!L || !L.length || a.y > 0.05 || a.down > 0) return false; const t = G.VM.t, k = aiRallyKey();
    return L.some((p) => p.key === k && t >= p.t0 && t < p.t1 && Math.hypot(a.x - p.x, a.z - p.z) < p.r);
  }
  const aiSmall = (a) => a.smallT > G.VM.t;   // 被縮小光線打到（a.smallT＝縮到什麼時候）：跳得低、碰球比較不準
  function aiJump(a, vy, kind, keep = 1) {
    let v = vy * (0.4 + 0.6 * aiPay(a, kind));
    if (v > 0 && keep < 1) { a.vx *= keep; a.vz *= keep; }   // 起跳：跑的速度大多變成高度，空中只飄一點（攔網幾乎原地跳）
    if (kind === 'jump' && a.springN && v > 0) { v *= 1.3; a.springN = 0; }   // 道具模式彈簧鞋：下一次扣球起跳特別高
    if (aiSmall(a) && v > 0) v *= 0.8;
    if (G.VM.host && a.y <= 0 && a.vy <= 0 && v > 0) {
      const [jx, jz] = G.vmW(a.x, a.z);
      const [jx1, jz1] = G.vmW(a.x + a.vx, a.z + a.vz);   /* 2026-12-09 使用者：電腦跳攔網時、落地後左右瞬移——網頁以前把人釘在起跳點，空中還在飄的距離落地才一次拉回；改成帶空中水平速度，網頁照著播 */
      a.jp = { s: (a.jp?.s || 0) + 1, vy: v, g: G.JUMP_G, down: G.VM.six && G.VM.role[a.id] === 'MB' && G.vmPro(a) ? 0.6 : 1, t: G.VM.t, x: +jx.toFixed(2), z: +jz.toFixed(2), vx: +(jx1 - jx).toFixed(2), vz: +(jz1 - jz).toFixed(2) };
      if (G.NET.on) G.NET.forceSt = true;
    }
    return v;
  }
  // 舉球弧線拉高（2026-11-19 使用者：舉出去都太矮；落點、目標高度不變，只拉長飛行時間）：快攻 ×1.25、平快 ×1.2、高球 ×1.3；網頁玩家舉球的 vbSpot 用同一組數字
  // 2026-11-20 使用者：高球太高（矮一點點點）、修正舉超高超難打 → 高球 ×1.3 改 ×1.22；本來就很長的修正舉（1.4 秒以上）只 ×1.05；平球、快攻不變
  const setArcT = (T) => T * (T < 0.45 ? 1.25 : T < 0.98 ? 1.2 : T < 1.4 ? 1.22 : 1.05);
  // 道具模式平底鍋（2026-12-10 使用者：電腦也照「手上拿著道具就不能碰球」）：兩手拿著鍋子（a.panT，同一球才算）就碰不到球，這一下鍋子放掉
  //   房主那台會在球過網到自己這邊時先替電腦收掉鍋子（07-z-fun-items4），這裡是來不及收時的保險
  function aiPanBusy(a) { if (!(a.panT > G.VM.t) || (a.panSeq != null && a.panSeq !== G.VM.srvSeq)) return false; a.panT = 0; return true; }
  function vmAiTouch(a, tlx, tlz, ty, T, err, kind, pose, free = false, backSet = false, over = false) {
    if (G.VM.ball?.floorHit || G.VM.foul) return;   // 1/1 使用者「球已經落地了又跑起來繼續打」：裁判在等真人的救球消息時，電腦不能再碰已經落地（或已經過網犯規）的球
    if (!vmAiOwnSide(a) || aiPanBusy(a)) return;
    if (aiSmall(a)) err = err * 1.7 + 0.25;   // 縮小了：碰球歪掉比較多
    if (kind === 'set') T = setArcT(T);
    if (kind === 'set' && pose !== 23) { const BL = G.vmBallL(G.VM.ball), fx = BL.x - a.x, fz = BL.z - a.z, gx = tlx - a.x, gz = tlz - a.z, fl = Math.hypot(fx, fz), gl = Math.hypot(gx, gz); if (BL.vx * G.vmSide(a.team) > 0.3 && fl > 0.3 && gl > 0.5 && (fx * gx + fz * gz) / (fl * gl) < -0.3) { pose = 23; err *= 1.3; } }   // 12-12：球在身後（電腦面向球）、要送往前面 → 背舉
    if (kind === 'set') { const k = vmSetRush(a); err = err * (1 + 1.5 * k) + 0.2 * k; }   // 12-25 沒面向球、邊跑邊舉：舉不準（跟玩家一樣）
    if (!free && (kind === 'set' || (kind === 'bump' && ty > 1)) && tlx * G.vmSide(a.team) < 0.7) tlx = G.vmSide(a.team) * 0.7;   // 傳、舉都留在自己這邊（free＝接過頭撞網那種）
    const sfS = kind === 'set' && !free && !over ? aiSoft(a) : 0, bad = sfS > 0 && G.gameRandom() < SOFT.set * sfS;   // 12-28 軟的對手：舉壞了（又低又離網），攻擊的人打不了，只好墊過去
    if (bad) { tlx = G.vmSide(a.team) * (3.4 + G.gameRandom() * 1.2); ty = 2.2; T = 0.95; }
    let targetX = tlx + G.rkGauss() * err * 0.5, targetZ = tlz + G.rkGauss() * err;
    if (kind === 'set' && (backSet || G.vmSmallCount() === 3)) { targetX = G.vmSide(a.team) * G.clamp(targetX * G.vmSide(a.team), 4.2, 8.0); targetZ = G.clamp(targetZ, -3.3, 3.3); }   // 所有人數的後排舉球：誤差也不能把球帶進 3 公尺線
    const b = G.VM.ball, [ax0, az0] = G.vmW(a.x, a.z); let [wx, wz] = G.vmW(targetX, targetZ);
    const p = kind === 'bump' ? b.m.position.clone() : b.m.position.clone().lerp(new G.THREE.Vector3(ax0, a.y + (kind === 'set' ? 2.35 : 0.75), az0).lerp(b.m.position, 0.25), 0.65);   /* 12-10：下手接球（含撲救）碰球點已經是前臂上 → 球從碰到的地方出發（以前往身體拉 65%，現在會看到球瞬間跳向胸口） */
    // 12-23 使用者「第三球只要碰到一定會回對方場上」→「一定送回對面」：over＝第三下救球，落點收在對面場內、時間照網高算（至少高過網 60 cm），跟玩家的 vbThirdOverVel 一樣
    if (over) { const sd = G.vmSide(a.team), A = G.vbNetArc(Math.abs(G.vmL(p.x, p.z)[0]), p.y, G.clamp(-targetX * sd, 2.5, 8.4), G.NETS[G.state.net].h + G.BALL_R + 0.6, 1.55), dep = A.dep, [ox, oz] = G.vmW(-sd * dep, G.clamp(targetZ, -4.1, 4.1));
      wx = ox; wz = oz; T = A.T; }   // 12-29 貼網時落點拉近，不再飛 5～12 公尺高
    b.mine = false; b.setT = kind === 'set' ? performance.now() : 0; aiPay(a, kind === 'set' ? 'set' : 'bump');
    if (kind === 'bump' && (pose === 3 || pose === 19) && b.m.position.y - a.y > 1.95) pose = 2;   // 12-10 使用者「電腦也要用正確部位碰球」：頭頂以上的球用下手墊，前臂（腰的高度）碰不到、手離球 30～55 cm → 畫成上手傳（姿勢 2）；球路、品質照舊
    a.pose = pose; a.swingT = 0.4; a.reactAt = G.VM.t + 0.25;
    G.vbLaunch(b, p, new G.THREE.Vector3((wx - p.x) / T, (ty - p.y) / T + 4.9 * T, (wz - p.z) / T), kind, 0.85, false, a.id);   // a.id：誰碰的（隊友同時碰到會接噴）
    if (kind === 'set') G.vbMarkSet(b);
    G.vmOnTouch(b, a.id, kind);
    if (bad && G.VM.poss[a.team]?.stage === 2 && b.m.position.y + Math.max(0, b.v.y) ** 2 / 19.6 < 4) G.VM.poss[a.team].free = true;   // 看碰球後真的飛的球：體驗場教攔網時會把這一舉改成高高的好球（13-z-trial-teach.js），那就照常扣給他攔
  }
  // 2026-12-13 使用者「低等 AI 找洞打的能力不能那麼高」：以前每一級都看 12 個落點挑最空的（新手跟企聯差不多準）。
  //   現在看 aim（找空檔能力 0～1）：0＝完全不看對面站哪、隨便打進場內；1＝照舊看 12 個點。扣球、發球、吊球、送球都一樣
  function vmPickGap(a, sd, x0, x1, zMax) {
    const opp = G.vmOppPos(a.team), L = aiLv(a), looks = 1 + Math.round(11 * G.clamp(L.aim ?? 1, 0, 1)); let best = null;
    for (let i = 0; i < looks; i++) {
      const tx = -sd * (x0 + G.gameRandom() * (x1 - x0)), tz = (G.gameRandom() - 0.5) * 2 * zMax, d = Math.min(9, ...opp.map((q) => Math.hypot(q.x - tx, q.z - tz)));
      const score = d + G.rkGauss() * (1.2 - L.blockSkill) * 1.5;
      if (!best || score > best.score) best = { tx, tz, score, d };
    }
    return best;
  }
  function vmAiSpike(a, sd) {
    if (G.VM.ball?.floorHit || G.VM.foul) return;   // 同上
    if (!vmAiOwnSide(a) || aiPanBusy(a)) return;
    const b = G.VM.ball, r = G.gameRandom(), L = aiLv(a), [ax0, az0] = G.vmW(a.x - sd * 0.25, a.z), p = b.m.position.clone().lerp(new G.THREE.Vector3(ax0, a.y + 2.45, az0), 0.7);
    { const p0 = b.m.position; if (p.distanceTo(p0) > 0.06) p.copy(p0.clone().add(p.clone().sub(p0).setLength(0.06))); }   /* 出手點跟 G.vbLaunch 一樣（球最多被拉 6 cm）：以前用手的位置算過網高度，比實際高了快 10 cm，以為過得去其實掛網 */
    const BR = aiBrain(a), sf = aiSoft(a), gap = vmPickGap(a, sd, Math.max(BR.spkMinX, 5 * sf), 8.3 - 0.6 * sf, 3.9 - 0.6 * sf), netGuard = G.vmOppPos(a.team).some((q) => Math.abs(q.x) < 2.5);
    const fixB = !!(G.VM.poss[a.team] && G.VM.poss[a.team].fix), Lo = L.out * (fixB ? 1.6 : 1), Lt = (L.tip * BR.tipK + (fixB ? 0.08 : 0)) * (1 - 0.7 * sf), Ln = L.net * (fixB ? 1.6 : 1);   // 修正球：打不重、出界掛網多、常常吊
    let laneOk = false, rolled = false, lob = false, overTip = false, tx = gap.tx, tz = gap.tz, spd = (L.spike[0] + G.gameRandom() * (L.spike[1] - L.spike[0])) * (0.6 + 0.4 * aiEff(a)) * (fixB ? 0.85 : 1), tip = false;
    const mix = G.gameRandom();
    const sup = L.pro && !fixB && G.VM.six && G.ROLE_SUPER[G.VM.role[a.id]] && G.gameRandom() < 0.12 ?   /* 12-16 偶爾才打出 135 以上（以前 25%） */ G.ROLE_SUPER[G.VM.role[a.id]] : null;   // 企聯技能：大砲／舉對打到紫色區
    if (sup) { spd = L.spike[1] * 1.12 * (0.6 + 0.4 * aiEff(a));   /* 12-16 大砲／舉對紫色區＝最快那一檔（約 139 km/h），不再×1.3 */ const g2 = vmPickGap(a, sd, 2.5, 6.5, 3.9); tx = g2.tx; tz = g2.tz; }
    else if (!fixB && mix < L.sweet * 0.6) { spd = L.spike[1] * 1.08 * (0.6 + 0.4 * aiEff(a)); const g2 = vmPickGap(a, sd, 2.5, 6, 3.9); tx = g2.tx; tz = g2.tz; }   // 蓄到甜蜜點的重扣：又重又釘
    else if (mix > 0.9) { spd = 12 + G.gameRandom() * 2.5; const g2 = vmPickGap(a, sd, 6.5, 8.2, 3.9); tx = g2.tx; tz = g2.tz; }   // 輕打：吊到後場深角
    // 2026-12-13 使用者「低等 AI 都能打完全避開攔網的超斜線，太誇張」：斜線角度照找空檔能力限制——新手約 31 度、企聯約 56 度（以前沒限制，斜到 70 度）
    const aim = G.clamp(L.aim ?? 1, 0, 1), maxSlope = 0.6 + 0.9 * aim, capZ = (x0, z0) => { const w = maxSlope * (Math.abs(a.x) + Math.abs(x0)); return G.clamp(z0, a.z - w, a.z + w); };
    tz = capZ(tx, tz);
    if (r < Lo) { if (G.gameRandom() < 0.5) tx = -sd * (9.5 + G.gameRandom() * 1.8); else tz = Math.sign(tz || 1) * (4.8 + G.gameRandom() * 1.2); }
    else if (!netGuard && r < Lo + Lt) { tip = true; tx = -sd * (1.5 + G.gameRandom() * 1.5); }   // 網前沒人才吊，吊在網後
    /* 2026-12-06 看攔網再打（6 對 6 一半的扣球打進攔網手裡）：網前準備攔的人（跳起來的、正在攔的 AI、貼網的真人）擋住的線路先避開，
       看得懂才換方向（程度低常看不懂、照打）；整個都被封住才照下面的打手出界／繞手 */
    if (!tip && r >= Lo) {
      const walls = []; for (const id of G.VM.team[1 - a.team]) { const o = G.VM.ai.get(id), q = o ? null : G.vmPos(id);
        if (o) { if ((o.blk || o.y > 0.05) && Math.abs(o.x) < 1.5) walls.push((o.blk && o.y <= 0.05 ? o.tz : o.z) + (o.bs || 0)); } else if (q && Math.abs(q.x) < 1.3) walls.push(q.z); }
      const ax = Math.max(0.3, Math.abs(a.x)), into = (x0, z0) => { const f = ax / (ax + Math.abs(x0)), zn = a.z + (z0 - a.z) * f; return walls.some((w) => Math.abs(zn - w) < 0.45 + G.BALL_R + 0.03); };
      if (walls.length && !into(tx, tz)) laneOk = true;
      else if (walls.length && G.gameRandom() > L.judge && G.gameRandom() < 0.1 + 0.9 * aim) {   // 看得懂攔網才換線：低等級大多照打、被攔
        // 整個場地照格子找一遍沒被手擋住的線路（斜線、直線、深角），挑離對方防守最遠的（程度低的判斷有雜訊）
        const opp = G.vmOppPos(a.team); let best = null;
        for (let i = 0; i < 6; i++) for (let j = 0; j < 25; j++) {
          const cx = -sd * (Math.max(2.5, BR.spkMinX) + i * 1.15), cz = -4.2 + j * 0.35; if (Math.abs(cx) > 8.6 || capZ(cx, cz) !== cz || into(cx, cz)) continue;
          const sc = Math.min(9, ...opp.map((q) => Math.hypot(q.x - cx, q.z - cz))) + G.rkGauss() * L.judge * 1.5;
          if (!best || sc > best.score) best = { tx: cx, tz: cz, score: sc };
        }
        if (best) { tx = best.tx; tz = best.tz; laneOk = true; }
        else {   // 整個被封住：吊過攔網落在他身後，或輕打越過手到後場深角；剩下的硬打（交給下面的打手出界／繞手）
          const u = G.gameRandom(), wz = walls[0], away = Math.sign(a.z - wz) || (G.gameRandom() < 0.5 ? 1 : -1);
          if (u < 0.15 * BR.tipK) { overTip = true; tip = true; tx = -sd * (2.0 + G.gameRandom() * 1.6); tz = G.clamp(wz + away * (0.8 + G.gameRandom() * 1.2), -4.0, 4.0); }
          else if (u < 0.15 * BR.tipK + 0.2) { lob = true; const g4 = vmPickGap(a, sd, 6.0, 8.4, 3.9); tx = g4.tx; tz = g4.tz; }
        }
      }
    }
    if (!tip && !lob && !laneOk && r >= Lo) {   // 有空檔就照空檔打；被封住才打手出界／繞手
      const bl = vmBlockerFacing(a);
      if (bl) {
        const rc = G.gameRandom(), side = Math.sign(bl.z) || (G.gameRandom() < 0.5 ? 1 : -1), f = Math.max(0.15, Math.abs(a.x) / (Math.abs(a.x) + Math.abs(tx)));
        if (rc < (0.1 + 0.4 * aim) * BR.tool) { tz = G.clamp(a.z + (bl.z + side * 0.55 - a.z) / f, -4.4, 4.4); spd = Math.max(spd, L.spike[1] * 0.95); }   // 打手出界：瞄外側那隻手、用力，落點壓邊線
        else if (rc < (0.1 + 0.7 * aim) * BR.tool) tz = capZ(tx, G.clamp(a.z + (bl.z - side * 1.0 - a.z) / f, -4.2, 4.2));   // 繞手：打攔網沒封到的裡面那邊
      }
    }
    if (sf > 0) spd = Math.min(spd, SOFT.cap + (SOFT.v[0] + (SOFT.v[1] - SOFT.v[0]) * G.gameRandom() - SOFT.cap) * sf);   // 軟的對手：不管上面挑了重扣、輕打還是打手，都不超過這個速度
    spd = Math.min(spd, 139 / 3.6);   // 12-16 電腦扣球最快 139 km/h（跟真人一樣）
    /* 12-23 玩家「舉四號道標誌桿附近 ai直接炸標誌桿」：以前只看球過不過得了網，沒看過網那一刻會不會撞到標誌桿（離中線 4.5 m）。
       模擬舉到離中線 4.7 m：高手 22%、2 對 2 高手 41% 打到標誌桿 → 目標點往場內收，過網那一刻離中線不超過 4.22 m（球在標誌桿外也一樣，斜斜打進來） */
    const inAnt = (x0, z0) => { const B0 = G.vmBallL(b), px = Math.max(0.05, Math.abs(B0.x)), f = px / (px + Math.abs(x0)); let z = z0; for (const e of [1, -1]) { const lim = B0.z * e + (4.22 - B0.z * e) / f; if (z * e > lim) z = lim * e; } return z; };
    tz = inAnt(tx, tz);
    const [wx, wz] = G.vmW(tx, tz);
    let v;
    if (tip || lob) { const T = lob ? 1.45 : overTip ? 1.2 : 0.85; v = new G.THREE.Vector3((wx - p.x) / T, (G.BALL_R - p.y) / T + 4.9 * T, (wz - p.z) / T); }   // 吊過攔網、輕打越過手：弧線拉高
    else {
      v = G.vbShotVel(p, wx, wz, spd);
      const netY = (vv) => { for (let t = 0.01; t < 2; t += 0.01) { const [l] = G.vmL(p.x + vv.x * t, p.z + vv.z * t); if (Math.sign(l) !== sd) return p.y + vv.y * t - 4.9 * t * t; } return 99; };
      // 過網：先往深處打（速度不變），還不夠才放慢一點；不會變成慢慢飄過去的球
      if (r > Lo + Lt + Ln || (netGuard && r >= Lo && r < Lo + Lt)) { let sp2 = spd; for (let i = 0; i < 12 && netY(v) < G.NETS[G.state.net].h + G.BALL_R + 0.08; i++) { if (i < 6 && Math.abs(tx) < 8.4) tx -= sd * 0.6; else sp2 *= 0.92; tz = inAnt(tx, tz); const w2 = G.vmW(tx, tz); v = G.vbShotVel(p, w2[0], w2[1], sp2); }
        /* 2026-12-06：球太低（離網近、只比網高一點）硬扣一定掛網（6 對 6 每 100 分有 45 分是這樣丟的）→ 跟真人一樣改輕打：往上帶過網、落到後場空檔 */
        if (netY(v) < G.NETS[G.state.net].h + G.BALL_R + 0.06) { rolled = true; const g3 = vmPickGap(a, sd, 4.5, 8.2, 3.6), w3 = G.vmW(g3.tx, inAnt(g3.tx, g3.tz)), T = 0.95 + 0.25 * G.gameRandom(); v = new G.THREE.Vector3((w3[0] - p.x) / T, (G.BALL_R - p.y) / T + 4.9 * T, (w3[1] - p.z) / T); } }
    }
    // 被縮小光線打到（2026-12-08 使用者：縮小了還能扣過網，應該通常會掛網）：手搆得低，硬扣七成五打進網子
    if (!tip && !lob && aiSmall(a) && G.gameRandom() < 0.75) {   // 瞄網面中間（網子上緣往下 0.7 m、網後 0.3 m）：太陡會從網子底下穿過去
      const [, lz] = G.vmL(p.x + v.x * 0.3, p.z + v.z * 0.3), w4 = G.vmW(-sd * 0.3, G.clamp(lz, -4.2, 4.2)), ty = G.NETS[G.state.net].h - 0.7, T = Math.max(0.04, Math.hypot(w4[0] - p.x, w4[1] - p.z) / (spd * 0.85));
      v = new G.THREE.Vector3((w4[0] - p.x) / T, (ty - p.y) / T + 4.9 * T, (w4[1] - p.z) / T); rolled = false;
    }
    b.mine = false; a.pose = 4; a.swingT = 0.35; aiPay(a, tip ? 'tip' : 'spike');
    G.vbLaunch(b, p, v, tip ? 'tip' : 'spike', 0.85);
    b.shot = tip ? (overTip ? 'overTip' : 'tip') : lob ? 'lob' : rolled ? 'roll' : 'hard';   // 量測用：這一球是哪種攻擊
    // 重扣：對面防守的人要一點時間才反應得過來（球越快越久；以前企聯 0.06 秒就開始跑到落點，幾乎每球都救得起來）
    const vs = v.length(); if (!tip && vs > 14) for (const id of G.VM.team[1 - a.team]) { const o = G.VM.ai.get(id); if (o) o.reactAt = Math.max(o.reactAt || 0, G.VM.t + aiLv(o).react + 0.16 * G.clamp((vs - 12) / 14, 0, 1)); }
    SPK_AT.set(a, G.VM.t); G.vmOnTouch(b, a.id, tip ? 'tip' : 'spike');
  }
  function vmLetGo(team, b) {
    if (!b) return false;
    const B = G.vmBallL(b), gE = 9.8 - (b.acc ? b.acc.y : 0), d = B.vy * B.vy + 2 * gE * (B.y - G.BALL_R); if (d < 0) return false;
    const t = (B.vy + Math.sqrt(d)) / gE, lx = B.x + B.vx * t, lz = B.z + B.vz * t;   // 落地點（有上旋的下墜比較快）
    if (Math.sign(lx) !== G.vmSide(team)) return false;
    const key = G.VM.srvSeq * 1000 + G.VM.touch.n * 10 + (G.VM.touch.team + 1) + (G.VM.touch.blk ? 500 : 0);
    const C = G.VM.letGo || (G.VM.letGo = [{}, {}]);
    if (C[team].key !== key) { const ids = G.VM.team[team].filter((id) => G.VM.ai.has(id)), L = ids.length ? aiLv(G.VM.ai.get(ids[0])) : G.VM_LEVELS[2]; C[team] = { key, noise: G.rkGauss() * (L.judge ?? 0.3) * 0.5, v: false }; }
    const c = C[team], outBy = Math.max(Math.abs(lx) - 9, Math.abs(lz) - 4.5) - G.BALL_R + c.noise - (b.float ? 0.6 : 0);   // 飄球不好預測：靠近邊線的保守接
    c.v = outBy > 0 && G.VM.touch.team !== team;   // 對面打的／發球（含被對方攔網碰回來的）：放掉；自己隊碰過的（含自己攔網碰出去的 touch out）：去追救
    return c.v;
  }
  function vmBlockerFacing(a) {
    for (const id of G.VM.team[1 - a.team]) {
      const o = G.VM.ai.get(id), q = o ? { x: o.x, z: o.z } : G.vmPos(id); if (!q || Math.abs(q.x) > 1.5 || Math.abs(q.z - a.z) > 1.4) continue;
      if (o ? o.y > 0.05 : id === G.vmMe() ? !!(G.walk.air && G.walk.air.block) : ((G.NET.peers.get(id) || {}).y || 0) > 0.3) return q;   // 真的跳起來攔網才算
    }
    return null;
  }
  function vmAiFree(a, sd) { if (aiSoft(a) > 0) { vmAiTouch(a, -sd * (4.4 + G.gameRandom() * 2.4), (G.gameRandom() - 0.5) * 5, G.BALL_R, 1.65, 0.5, 'bump', 3, true, false, true); return; }   // 軟的對手：高高送到場中間（over：一定過網）
    const g = vmPickGap(a, sd, 5.5, 8.2, 3.6); vmAiTouch(a, Math.abs(g.tx) * -sd, g.tz, G.BALL_R, 1.45, 0.8, 'bump', 3); }
  // 2026-12-15 使用者：「6vs6 的時候讓前排電腦一開始就會去靠網準備攔網（我方發球時）」
  //   以前發球時站離網 2.2 m、發完還在 2 m，對面要打了才上網；改成我方發球的這一球，從站位到對面打過來為止前排電腦都貼著網（0.9 m）。
  //   自己隊碰過球以後（接起來、攔到）照原本的站位，退出來準備進攻、顧吊球
  const V6_NETD = 0.9;
  function vm6SrvNet(team, id) { const V = G.VM; return team === V.srvTeam && V.srvBk !== V.srvSeq && V.ai.has(id) && G.vm6Front(id); }
  // 2026-12-15 使用者：「電腦舉球如果在後排會守好 1 號位的防守區域」：後排的電腦舉球員（照位置站的打法才有專職舉球）
  function vm6BackS(team, id) { const V = G.VM; return !!V.six && !G.vmSmallCount() && V.tactics !== 'rotation' && V.ai.has(id) && V.role[id] === 'S' && !G.vm6Front(id); }
  function vm6Spot(team, id, mode) {
    if (G.vmSmallCount() > 1 && mode === 'attack') { const k = Math.max(0, G.vm6Idx(id)), z = CourtFormations.get(G.vmSmallCount())[k], P = G.VM.poss[team]; if (P && P.setter === id) return G.vm6P(team, 0.9, -1.0); return z.front ? G.vm6P(team, 3.6, G.clamp(z.L, -3.4, 3.4)) : G.vm6P(team, 6.3, G.clamp(z.L, -3.2, 3.2)); }   // 小人數：舉球的人到舉球點，前排退到 3.6 m、後排退到 6.3 m 準備攻擊
    if (G.vmSmallCount()) { const k = G.vm6Idx(id); return mode === "serve" && team === G.VM.srvTeam && k === 0 ? G.vm6P(team,9.8,G.vmSmallCount() === 1 ? 0 : CourtFormations.get(G.vmSmallCount())[0].L) : G.vm6P(team,...CourtFormations.home(G.vmSmallCount(),Math.max(0,k))); } // WEB003B
  
    const k = G.vm6Idx(id), r = G.VM.role[id], front = k >= 1 && k <= 3;
    if (k < 0) return G.vm6P(team, 6, 0);
    if (G.VM.tactics === 'rotation') {
      if (mode === 'serve') return G.vm6P(team, ...(team === G.VM.srvTeam && k === 0 ? [9.8,-2.2] : vm6SrvNet(team, id) ? [V6_NETD, G.V6_BASE[k][1]] : G.V6_BASE[k]));
      if (mode === 'attack' && G.VM.poss[team]?.setter === id) return G.vm6P(team,.9,0);
      return G.vm6P(team, front ? (mode === 'attack' ? 3.8 : mode === 'cover' ? 3.4 : vm6SrvNet(team, id) ? V6_NETD : 1.8) : 6.8, G.V6_BASE[k][1]);
    }
    if (mode === 'serve') {
      if (team === G.VM.srvTeam) return k === 0 ? G.vm6P(team, 9.8, -2.2) : vm6SrvNet(team, id) ? G.vm6P(team, V6_NETD, G.V6_BASE[k][1]) : G.vm6P(team, ...G.V6_BASE[k]);
      return vm6RecvForm(team)[id] || G.vm6P(team, ...G.V6_BASE[k]);
    }
    if (mode === 'attack') {   // 舉球員到舉球點；前排攻擊手退到助跑起點（主攻左、中間手在舉球員旁、舉對右）；後排主攻準備後排攻擊；其他人補位
      if (G.VM.poss[team]?.setter === id) return G.vm6P(team, 0.9, -1.0);
      if (r === 'S') return G.vm6P(team, front ? 3.8 : 5.8, -2.4);   // S 接了第一球、交給 OP 舉：退開，不能再搶舉球點
      if (front) return r === 'MB' ? G.vm6P(team, 2.6, 0.6) : r === 'OH' ? G.vm6P(team, 3.8, 3.2) : G.vm6P(team, 3.8, -3.2);   // 中間手在舉球員左後方準備快攻（不擋舉球員跑位）
      if (r === 'OH') return G.vm6P(team, 6.4, 0);
      return r === 'MB' ? G.vm6P(team, 5.4, 2.4) : G.vm6P(team, 5.4, -2.4);
    }
    // 防守：前排照專長站（主攻左、中間手中、舉對或前排的舉球員右）；後排：主攻中後、中間手左後、舉球員和舉對右後
    if (front) { const L = r === 'OH' ? 3 : r === 'MB' ? 0 : -3; return G.vm6P(team, mode === 'cover' && r !== 'MB' ? 3.4 : vm6SrvNet(team, id) ? V6_NETD : r === 'MB' ? 1.2 : 2.0, L); }
    return r === 'S' ? G.vm6P(team, 6.6, -2.6) : r === 'OH' ? G.vm6P(team, 7.6, 0) : r === 'MB' ? G.vm6P(team, 6.9, 2.8) : G.vm6P(team, 6.9, -2.8);
  }
  function vm6RecvForm(team) {
    const key = G.VM.srvSeq * 2 + team; if (G.VM.formC && G.VM.formC[key]) return G.VM.formC[key];
    const rot = G.VM.rot[team], out = {}, P = [];
    for (let k = 0; k < 6; k++) {
      const id = rot[k], r = G.VM.role[id], front = k >= 1 && k <= 3;
      if (r === 'S') { out[id] = { d: front ? 0.8 : 0, L: G.V6_BASE[k][1] * 0.5 }; continue; }
      if (front && (r === 'MB' || r === 'OPP')) { out[id] = { d: 1.0, L: G.V6_BASE[k][1] }; continue; }
      P.push(k);
    }
    P.sort((p, q) => G.V6_BASE[q][1] - G.V6_BASE[p][1] || p - q);
    P.forEach((k, i) => { out[rot[k]] = { d: k >= 1 && k <= 3 ? 4.6 : 6.9, L: P.length > 1 ? 3.2 - (6.4 * i) / (P.length - 1) : 0 }; });
    for (const [b, f] of [[0, 1], [5, 2], [4, 3]]) { const B = out[rot[b]], F = out[rot[f]]; if (B.d < F.d + 0.5) B.d = F.d + 0.6; }   // 前後不能越位
    for (const row of [[1, 2, 3], [0, 5, 4]]) {   // 左右不能越位：同一排的左右位置照號位由右到左重新分配（2→3→4、1→6→5）
      const Ls = row.map((k) => out[rot[k]].L).sort((x, y) => x - y); row.forEach((k, i) => { out[rot[k]].L = Ls[i]; });
      for (let i = 1; i < 3; i++) if (out[rot[row[i]]].L < out[rot[row[i - 1]]].L + 0.4) out[rot[row[i]]].L = out[rot[row[i - 1]]].L + 0.4;
    }
    const m = {}; for (const id of rot) m[id] = G.vm6P(team, out[id].d, out[id].L);
    if (!G.VM.formC) G.VM.formC = {}; G.VM.formC[key] = m; return m;
  }
  function vm6GoSpot(sp) {
    if (!sp || !G.VM.on) return;
    const [x, z] = G.vmW(sp[0], sp[1]), [ax, az] = G.vmW(0, sp[1]); G.walk.x = x; G.walk.z = z; G.vbClearAir(); G.walk.vel = [0, 0];
    G.walk.yaw = Math.atan2(-(ax - x), -(az - z)); G.walk.pitch = 0.05;
    if (G.vmSmallCount()) { G.toast(G.vmSmallLabel(G.vmMe()),1600); return; } // WEB003B
    const k = G.vm6Idx(G.vmMe()); if (k >= 0) G.toast(`你在 ${k + 1} 號位（${k >= 1 && k <= 3 ? '前排' : '後排'}・${G.V6_NAME[G.VM.role[G.vmMe()]]}）`, 1600);
  }
  function vm6Possession(team, B) { const st = (id) => vm6SetterFor(team, id); return vmBackup(team, B, vmHumTake(team, B, vmClaimFix(team, B, vmReboundFix(team, B, vm6Possession0(team, B)), st), st), st); }   /* 12-22 真人按住接球＝電腦讓（vmClaimFix） */
  /* 12-23 玩家建議「打到我們對舉球或舉對的手彈到舉球和舉對中間時會你看我我看你沒人要接球」：以前只派一個人，常派給還在空中的攔網人或比較遠的主攻，舉球員又盡量不接第一球，旁邊的人都站著看
     → 攔網彈回自己場內的球：用「幾秒趕得到」（還在空中的時間＋反應＋跑過去）選人，舉球員也可以接（一樣快才讓別人）；派了以後真的趕不到、別人趕得到 → 換人（最多一次）。真人接得到就照舊給真人 */
  const vmReboundEta = function (team, id, p) {
    const a = G.VM.ai.get(id), q = G.vmPos(id); if (!q) return 99;
    const d = Math.max(0, Math.hypot(q.x - p.x, q.z - p.z) - 0.9);
    if (!a) return d / 3.6 + 0.3 + (G.VM.touch.last === id ? 0.45 : 0);   // 真人：一般到衝刺之間；剛攔到球的還沒落地
    if (a.down > 0) return 99;
    const air = a.y > 0.02 || a.vy > 0 ? (a.vy + Math.sqrt(Math.max(0, a.vy * a.vy + 2 * G.JUMP_G * a.y))) / G.JUMP_G : 0;
    return Math.max(air, a.kt || 0, (a.reactAt || 0) - G.VM.t) + 0.12 + d / aiLv(a).speed + (Math.abs(a.x) < 1.6 && Math.abs(p.x) > Math.abs(a.x) + 0.8 ? 0.35 : 0);   // 在網前、球落在身後：要轉身跑到球後面
  };
  const vmReboundFix = function (team, B, P) {
    const T = G.VM.touch; if (!P || P.stage !== 0 || !T.blk || T.team !== team || P.un || P.rb > 1) return P;
    const p = G.vmPredL(B, 0.9) || G.vmPredL(B, 0.45); if (!p || p.x * G.vmSide(team) < 0) return P;
    const eta = {}; for (const id of G.VM.team[team]) eta[id] = vmReboundEta(team, id, p) + (G.VM.role && G.VM.role[id] === 'S' ? 0.05 : 0);
    /* 12-23 使用者「對方打one touch的時候 球落在中場 然後沒有人要接 尤其是玩家是籃網的人更常發生」：球算給剛攔完網的真人（4 對 4 照區域分、6 對 6 照距離），電腦就都站著看
       → 真人在網前（2 m 內）、球落在他 1.5 m 外：交給最快趕得到的電腦；真人想接，按住接球就換回他（vmClaimFix） */
    const busy = (id) => { if (G.VM.ai.has(id)) return false; const q = G.vmPos(id); return !q || (Math.abs(q.x) < 2 && Math.hypot(q.x - p.x, q.z - p.z) > 1.5); };
    for (const id in eta) if (busy(id)) eta[id] += 9;
    let best = P.passer; for (const id in eta) if (eta[id] < eta[best]) best = id;
    const cur = eta[P.passer], first = !P.rb;
    P.rb = P.rb || 1;
    if (best === P.passer || (first ? cur - eta[best] < 0.1 : cur < p.t + 0.1 || cur - eta[best] < 0.25)) return P;
    if (cur < p.t && !(G.VM.ai.has(P.passer) && G.VM.ai.has(best))) return P;   // 真人接得到就給真人；電腦接得到也不丟給真人
    P.passer = best; P.setter = vm6SetterFor(team, best); if (!first) P.rb = 2;
    return P;
  };
  const vm6Possession0 = function (team, B) {
    if (G.vmSmallCount()) return vmSmallPossession(team,B); // WEB003B
  
    if (G.VM.poss[team]) return G.VM.poss[team];
    const p = G.vmPredL(B, 0.9); if (!p) return null;
    const sd1 = G.vmSide(team), s1 = !G.VM.touch.serve && G.VM.touch.team !== team && p.x * sd1 > 4.5 && p.z / sd1 < -1.2;   // 12-15 對面打到 1 號位的球：後排電腦舉球員要自己接（平常他盡量不接第一球），接了換舉對舉
    /* 12-23 誰去接也照上面的分區：是自己那一區的，舉球員和沒攔網的前排也要接；不是自己那一區的後排多算 1.8 m（離球近很多還是可以接） */
    const gp = G.vmPredL(B, G.BALL_R) || p, zn = G.VM.touch.team !== team || G.VM.touch.blk ? vm6Zone(team, gp.x * sd1, gp.z / sd1) : null;   // 分區照落地點算
    const own = (id) => (zn ? zn.front === !!G.vm6Front(id) && vm6Col(team, id) === zn.col : null);
    let best = null;
    for (const id of G.VM.team[team]) {
      const a = G.VM.ai.get(id), q = a ? { x: a.x, z: a.z } : G.vmPos(id); if (!q) continue;
      const r = G.VM.role[id], dq = Math.hypot(q.x - p.x, q.z - p.z), mine = own(id), cost = dq + (r === 'S' && dq > 1.3 && !mine && !(s1 && vm6BackS(team, id)) ? 3 : 0) + (G.vm6Front(id) && (r === 'MB' || r === 'OPP') && !mine ? 1.2 : 0) + (mine === false ? 1.8 : 0) + (a && (a.blk || a.y > 0.05) ? 6 : 0);
      if (!best || cost < best.cost) best = { id, cost };
    }
    if (!best) return null; best.id = vmSrvKeep(team, B, best.id);
    G.VM.poss[team] = { stage: 0, passer: best.id, setter: vm6SetterFor(team, best.id), attacker: null };
    return G.VM.poss[team];
  };
  function vm6SetterFor(team, passer) {
    { const pr = vmProSetter(team, passer); if (pr) return pr; }   // 企聯：誰離舉球點近誰舉
    if (G.vmSmallCount() > 1 || G.VM.tactics === 'rotation') {
      const order = G.vmPositionSetters(team);
      return order.find(id => id !== passer) || null;
    }
    const s = G.VM.team[team].find((id) => G.VM.role[id] === 'S'); if (s && s !== passer) return s;
    return G.VM.team[team].find((id) => id !== passer && G.VM.role[id] === 'OPP') || G.VM.team[team].find((id) => id !== passer && G.vm6Front(id)) || G.VM.team[team].find((id) => id !== passer);   // 舉球員自己接了第一球：舉對或前排的人來舉
  }
  // 12-23 使用者「舉 4 號位的時候攔中會一直跑過去搶，但是他打不到」「大砲就不會動」「舉對還會跑到 4 號位搶大砲的球」：
  //   真人舉的球（電腦舉的本來就指定給誰）以前誰離落點近誰打，攔中準備快攻站得比大砲近就被選走。改成先看球在哪一區（左 4 號位／中 3 號位／右 2 號位）：不是自己那區的前排多算距離，
  //   還在空中的（攔中假跑快攻）、跑不到的也多算。真人就站在球旁邊（1.5 m 內）＝他想打，照舊給他
  const vm6LanePen = function (team, id, sp, d) {
    if (G.vmSmallCount() || !G.vm6Front(id) || (!G.VM.ai.has(id) && d < 1.5)) return 0;
    const L = sp.z / G.vmSide(team), want = L > 1.5 ? 1 : L < -1.5 ? -1 : 0, r = G.VM.role[id], k = G.vm6Idx(id);
    const mine = G.VM.tactics === 'rotation' ? k - 2 : r === 'OH' ? 1 : r === 'MB' ? 0 : -1;
    const q = G.VM.ai.get(id);
    return [0, 6, 7][Math.abs(mine - want)] + (q && q.y > 0.05 && sp.t > 0.5 ? 2.5 : 0) + (d > Math.min(5.5, 0.8 + 3.6 * sp.t) ? 5 : 0);   // 12-23 健檢第 3 項：原本那區的人跑得到就一定給他（4、5→6、7），真的跑不到才換人
  };
  function vm6AttackerFor(team, b, setterId) {
    // 真人舉快攻：球往上升時就打，照「掉到 2.8 m 的地方」找會找錯人 → 舉球的人瞄的是哪個已經起跳的隊友，跟著擊球資料一起送來（b.setTo）
    //   不能用球路猜：中間手假跑時就站在舉球員旁邊，舉去 4 號位的球也會從他旁邊經過，會被他搶走（2026-12-01 上線前實測抓到）
    if (b.setTo && !G.VM.ai.has(setterId) && b.setTo !== setterId && G.VM.team[team].includes(b.setTo) && G.vm6Front(b.setTo)) return b.setTo;
    const sp = G.vmPredL(G.vmBallL(b), 2.8); if (!sp) return null;
    const sd = G.vmSide(team); let best = null;
    for (const id of G.VM.team[team]) {
      if (id === setterId) continue;
      const q = G.vmPos(id); if (!q) continue;
      if (!G.vm6Front(id) && sp.x * sd < 2.9) continue;
      const dq = Math.hypot(q.x - sp.x, q.z - sp.z), cost = dq * (G.VM.ai.has(id) ? 1 : 0.6) + vm6LanePen(team, id, sp, dq) + (G.VM.role[id] === 'S' ? 4 : 0);
      if (G.VM.role[id] === 'S' && G.vmProLv()) { if (!best || cost - 4 < best.cost) best = { id, cost: cost - 4 }; continue; }   // 企聯：舉球員也會打（不再避開 S）
      if (!best || cost < best.cost) best = { id, cost };
    }
    return best ? best.id : null;
  }
  const vm6BackSet = (team, id) => [5, 4, 7][vm6Col(team, id) + 1];   // 後排的人負責哪裡，球就舉哪裡：右＝5、中＝4、左＝7
  function vm6AttackerByCall(team, n, setterId) {
    const ids = G.VM.team[team].filter((id) => id !== setterId), at = (role, front) => ids.find((id) => G.VM.role[id] === role && G.vm6Front(id) === front);
    if (n === 1) return at('OH', true) || null;
    if (n === 2 || n === 6) return at('MB', true) || null;
    if (n === 3) return at('OPP', true) || ids.find((id) => G.vm6Idx(id) === 1) || null;   // 2 號位（右前）
    if (n === 4 || n === 5 || n === 7) return ids.find((id) => !G.vm6Front(id) && G.VM.role[id] !== 'S' && vm6BackSet(team, id) === n) || null;   // 後排：找負責那個位置的人，不看輪轉到幾號位
    return null;
  }
  // 12-10 使用者：電腦比較常舉給真人打 → 80%（以前 55%、而且有好幾個真人時永遠給同一個），幾個真人照權重抽
  /* 12-24 使用者「感覺快攻都會打不太到」：電腦舉快攻給真人，以前要離地 0.3 m 以上才舉（跟舉球員同時起跳就完全拿不到），球又照電腦的速度平平飛過去，手邊只留 0.25 秒。
     改成剛離地就算，並估他的手 0.34 秒後在多高（真人只知道離地多高，用一般起跳 4.1 m/s 反推還在往上或往下） */
  const HUP = new Map(), HQ_T = 0.27;   // HQ_T 會被 setArcT 拉長成約 0.34 秒
  const vmHumAir = function (id) {
    if (id === G.vmMe()) { const w = G.walk.air; return w && !w.block && (w.y > 0 || w.vy > 0) ? { y: w.y, vy: w.vy } : null; }
    const p = G.NET.peers.get(id), y = (p && p.y) || 0, t = G.VM.t; let e = HUP.get(id); if (!e || t < e.t || t - e.t > 0.3) { e = { y, t, up: true }; HUP.set(id, e); }
    if (Math.abs(y - e.y) > 0.01) { e.up = y > e.y; e.y = y; } e.t = t;
    if (!p || p.pose === 9 || y <= 0.03) return null;
    return { y, vy: (e.up ? 1 : -1) * Math.sqrt(Math.max(0, 16.8 - 2 * G.JUMP_G * y)) };
  };
  const vmHumQuick = function (id) { const o = vmHumAir(id), T = HQ_T * 1.25, y = o ? o.y + o.vy * T - 0.5 * G.JUMP_G * T * T : 0; return y > 0.35 ? { y } : null; };   // 球到的時候手還夠高才舉
  const HUMAN_SET = 0.8;
  function vmPickHuman(opt, p = HUMAN_SET) {
    const human = opt.filter((q) => !G.VM.ai.has(q[1]));
    if (!human.length || G.gameRandom() >= p) return null;
    let r = G.gameRandom() * human.reduce((sum, q) => sum + q[2], 0);
    for (const q of human) { r -= q[2]; if (r <= 0) return { n: q[0], id: q[1] }; }
    return { n: human[0][0], id: human[0][1] };
  }
  function vm6ChooseSet(a, B, low = false) {
    if (G.vmSmallCount()) return vmSmallChooseSet(a,B); // WEB003B
  
    const ids = G.VM.team[a.team].filter((id) => id !== a.id), at = (role, front) => ids.find((id) => G.VM.role[id] === role && G.vm6Front(id) === front);
    const Pg = G.VM.poss[a.team] || {}, oh = at('OH', true), mb = at('MB', true), opp = at('OPP', true), pipe = at('OH', false), good = Math.abs(B.x) < 2.6 && (!Pg.grade || Pg.grade === 'A'), opt = [];   // 快攻、後排攻擊只有到位球
    const oppB = opp ? null : at('OPP', false);   // 舉對在後排：右邊後排攻擊（3 公尺線後起跳）
    const mbAir = mb && (G.VM.ai.has(mb) ? G.VM.ai.get(mb).y > 0.02 || G.VM.ai.get(mb).vy > 0 : !!vmHumQuick(mb));   // 快攻要中間手先跳：舉球那一刻已經在空中才舉
    if (oh) opt.push([1, oh, 4]);
    if (mb && good && mbAir && !low) opt.push([2, mb, G.VM.ai.has(mb) ? 9 : 4]);   // low＝低手墊舉的高球：不給已經跳起來打快攻的人（他得落地再跳一次，12-24 使用者「只要跳一次就好」）
    if (mb && good && !mbAir && !Pg.qkJ) opt.push([6, mb, 1.5]);   // 6＝3 號位高球（中間手沒先跳時）；12-24 使用者「要」：真人中間手沒先跳也舉給他
    if (opp) opt.push([3, opp, 3]);
    /* 12-24 使用者「路人玩家打大砲，在後排負責守後中，結果電腦舉球舉後排大砲，那裏是沒有人打的」「你要看真人玩家負責的是甚麼位置」：
       大砲輪到 5 號位那一輪，「後排左邊」是照輪轉位置挑人 → 挑到守後中的大砲，球卻舉到左邊 → 後排舉哪裡一律照他負責的位置（vm6BackSet） */
    if (oppB && good) opt.push([vm6BackSet(a.team, oppB), oppB, 2]);
    if (pipe && good) opt.push([vm6BackSet(a.team, pipe), pipe, 1.5]);
    { const p5 = vm6AttackerByCall(a.team, 7, a.id); if (p5 && good && !opt.some((q) => q[1] === p5)) opt.push([7, p5, 0.35]); }   // 後排 5 號位：少量變化球，不能取代 OP／後排中間／老三
    if (G.vmPro(a)) for (const id of ids) if (G.vm6Front(id) && !opt.some((q) => q[1] === id)) { const k = G.vm6Idx(id); opt.push([k === 3 ? 1 : k === 1 ? 3 : 6, id, 1.5]); }   // 企聯：前排每個人都可能被舉（包含平常不攻擊的位置）
    if (Pg.fix || Math.abs(B.x) > 3.4) { const o2 = opt.filter((q) => q[0] === 1 || q[0] === 3).map((q) => [q[0], q[1], q[0] === 1 ? 5 : 2]); if (o2.length) opt.splice(0, opt.length, ...o2); }   // 修正球：只舉兩邊高球（大多 4 號位）
    if (!opt.length) return { n: 1, id: ids.find((id) => G.vm6Front(id)) || ids[0] };
    const call = a.team === G.vmTeamOf(G.vmMe()) && G.VM.call && G.VM.t - G.VM.call.t < 8 ? G.VM.call : null;
    if (call) { G.VM.call = null; const o = opt.find((q) => q[0] === call.n); if (o) return { n: o[0], id: o[1] }; }   // 喊的那球沒辦法舉（例如喊快攻但沒跳起來）就照平常選
    { const h = vmPickHuman(opt); if (h) return h; }
    let r = G.gameRandom() * opt.reduce((sum, q) => sum + q[2], 0);
    for (const q of opt) { r -= q[2]; if (r <= 0) return { n: q[0], id: q[1] }; }
    return { n: opt[0][0], id: opt[0][1] };
  }
  const vmHumAtNet = (id, th) => { const q = G.vmPos(id); return !!q && Math.abs(q.x) < 2.2 && Math.abs(q.z - th.z) < 2.6; };
  const vm6Sides = (team, th) => G.VM.rot[team].slice(1, 4).filter((id) => G.VM.ai.has(id) && G.vmPos(id)).map((id) => ({ id, d: Math.abs(G.vmPos(id).z - th.z) })).sort((p, q) => p.d - q.d).filter((o, i) => o.d < (i ? 3.4 : 5)).map((o) => o.id);
  function vm6BlockPick(a, th) {
    if (D4(a.team)) return !!G.vm6Front(a.id);   // 4 對 4：誰打都兩個前排一起攔
    if (G.vmSmallCount()) return vmSmallBlockers(a.team, th).includes(a.id); // WEB003B
  
    if (!G.vm6Front(a.id)) return false;
    // 前排三個人照現在站的位置：中間的人（中間手）一定上；再加攻擊手那一側的人——對面 4 號位打＝我方 2 號位＋3 號位，對面 2 號位打＝我方 4 號位＋3 號位
    const fr = G.VM.rot[a.team].slice(1, 4).map((id) => ({ id, q: G.vmPos(id) })).filter((o) => o.q);
    const mid = (G.VM.tactics === 'rotation' ? fr.find(o=>G.vm6Idx(o.id)===2) : fr.find((o) => G.VM.role[o.id] === 'MB')) || [...fr].sort((p, q) => Math.abs(p.q.z) - Math.abs(q.q.z))[0];
    if (!mid) return false; if (mid.id === a.id) return true;
    const hit = vm6Hit(a.team, th);
    if (!hit.side && hit.wall === 3) return Math.abs(G.vmPos(a.id).z - th.z) < 4.6;   // 中間打、三摳：前排都去
    if (!hit.side) return !G.VM.ai.has(mid.id) && !vmHumAtNet(mid.id, th) && vm6Sides(a.team, th)[0] === a.id;   // 單摳：只有中間手；真人攔中不在就由最近的電腦補
    /* 12-23 健檢第 4 項「對面扣球沒人攔」：真人攔中不在網前時，以前還是算他一個、只剩邊翼（離遠一點就沒人）→ 改由最近的兩個電腦上 */
    if (!G.VM.ai.has(mid.id) && !vmHumAtNet(mid.id, th)) return vm6Sides(a.team, th).includes(a.id);
    /* 12-17 使用者「我靠過去要三攔，結果他會後退跑去很怪的地方」：以前邊翼挑「離攻擊手最近的前排」，真人靠過去就變成真人、原本在攔的電腦被換下來退後
       → 邊翼只從電腦裡挑；真人自己上來攔就是多一個人（三人攔），電腦照樣攔、位置由 vm6BlockSlots 讓開真人 */
    const side = fr.filter((o) => o.id !== mid.id && G.VM.ai.has(o.id)).sort((p, q) => Math.abs(p.q.z - th.z) - Math.abs(q.q.z - th.z))[0];
    return !!side && side.id === a.id && Math.abs(side.q.z - th.z) < 3.4;
  }
  // 6 對 6 攔網的三個位置（從自己面向網子看的左右）：外側（攻擊手打球那隻手前面）、中間、再往內一格；網前的真人先佔最近的那格，電腦攔中、邊翼再挑剩下的
  //   以前只在真人站在攔中「外側」時讓 0.7 m，真人從中間或內側靠過來就跟電腦撞在一起，電腦被擠到奇怪的位置
  function vm6BlockSlots(team, th) {
    const V = G.VM, sd = G.vmSide(team), L = th.z / sd, edge = Math.sign(L) || 1;
    const hit = vm6Hit(team, th), midHit = !hit.side;
    const slots = (midHit ? [L, L + 0.85, L - 0.85] : [L + edge * 0.4, L - edge * 0.4, L - edge * 1.2]).map((z) => G.clamp(z, -4.2, 4.2)), used = [false, false, false], map = {};
    const fr = V.rot[team].slice(1, 4), hz = [], take = (id, pref) => { const i = pref.find((k) => !used[k]); if (i == null) return; used[i] = true; let z = slots[i];
      for (let n = 0; n < 4; n++) for (const h of hz) if (Math.abs(z - h) < 0.79) z = h + (Math.sign(z - h) || -edge) * 0.8;   // 跟網前的人（真人、已經排好的電腦）至少隔 0.8 m（真人站在兩格中間時，旁邊那格只差 0.4 m 會撞）
      map[id] = G.clamp(z, -4.2, 4.2); hz.push(map[id]); };
    for (const id of fr) {   // 網前、靠近攻擊手的真人先佔位置
      if (V.ai.has(id)) continue; const q = G.vmPos(id); if (!q || Math.abs(q.x) > 1.5 || Math.abs(q.z / sd - L) > 2.2) continue;
      const hl = q.z / sd, i = [0, 1, 2].filter((k) => !used[k]).sort((p, r) => Math.abs(slots[p] - hl) - Math.abs(slots[r] - hl))[0]; if (i != null) used[i] = true; hz.push(hl);
    }
    const mid = V.tactics === 'rotation' ? fr.find((id) => G.vm6Idx(id) === 2) : fr.find((id) => V.role[id] === 'MB');
    if (midHit) {   // 中間打：攔中正對攻擊手，三摳時兩邊各隔 0.85 m
      if (mid && V.ai.has(mid)) take(mid, [0, 1, 2]);
      const gone = mid && !V.ai.has(mid) && !vmHumAtNet(mid, th);
      if (gone && hit.wall === 1) { const id = vm6Sides(team, th)[0]; if (id) take(id, [0, 1, 2]); return map; }
      for (const id of fr) if (V.ai.has(id) && id !== mid) take(id, vm6Col(team, id) > 0 ? [1, 0, 2] : [2, 0, 1]);
      return map;
    }
    if (mid && V.ai.has(mid)) take(mid, [1, 2, 0]);   // 攔中：中間，被佔了就再往內一格（留在中間那一帶，不跑到外面）
    if (mid && !V.ai.has(mid) && !vmHumAtNet(mid, th)) { vm6Sides(team, th).forEach((id, i) => take(id, i ? [1, 2, 0] : [0, 1, 2])); return map; }   // 真人攔中不在：兩個電腦一外一內
    const u0 = used.slice(), h0 = hz.slice();
    for (const id of fr) if (V.ai.has(id) && id !== mid) { used.splice(0, 3, ...u0); hz.splice(0, hz.length, ...h0); take(id, [0, 1, 2]); }   // 邊翼：外側，被佔了就挑剩下的（實際只有 vm6BlockPick 挑到的那一位會攔，每位都照「自己是那一位」算）
    return map;
  }
  function vm6Nearest(team, B) {
    const p = G.vmPredL(B, 1.0) || B; let best = null;
    for (const id of G.VM.team[team]) { const a = G.VM.ai.get(id); if (!a || G.VM.touch.last === id) continue; const d = Math.hypot(a.x - p.x, a.z - p.z); if (!best || d < best.d) best = { id, d }; }
    return best ? best.id : null;
  }
  const DEF_AT = new WeakMap();   // 每個電腦最後一次的防守位置
  /* 2027-01-02 飄球左右晃，落點一過區界就換人接：甲跑兩步停住換乙、再換回甲 → 同一顆發球，新的人要早 0.3 秒以上才換，最多換一次。只管電腦之間，真人讓球照舊 */
  const vmSrvKeep = function (team, B, id) {
    const V = G.VM, T = V.touch; if (!T.serve || T.team === team || !V.ai.has(id)) return id;
    const S = V._sk || (V._sk = [null, null]), w = S[team]; if (!w || w.k !== V.srvSeq || !V.ai.has(w.id)) { S[team] = { k: V.srvSeq, id, n: 0 }; return id; }
    if (w.id === id) return id;
    const q = G.vmPredL(B, 0.9); if (w.n || !q || vmReboundEta(team, w.id, q) - vmReboundEta(team, id, q) < 0.3) return w.id;
    w.id = id; w.n = 1; return id;
  };
  function vm6Brain(a, sd, b, live) {
    if (G.vmSmallCount() === 1) { vmSoloBrain(a,sd,b,live); return; } // WEB003B
  
    if (!live) return;
    if (G.VM.touch.team === G.VM.srvTeam && !G.VM.touch.serve) G.VM.srvBk = G.VM.srvSeq;   // 發球那隊自己碰過球了：前排不用再一直貼網（vm6SrvNet）
    if (vmAiBlock(a, sd, b)) return;
    const B = G.vmBallL(b), onMine = Math.sign(B.x) === sd, land = G.vmPredL(B, G.BALL_R);
    const sent = G.VM.touch.n >= 3 || b.lk === 'spike' || b.lk === 'tip' || b.lk === 'hit';   // 已經打過去了（第三下、攻擊）；舉球再快也還是自己的球
    const outgoing = G.VM.touch.team === a.team && sent && Math.sign(B.vx) === -sd && land && Math.sign(land.x) === -sd;
    // 球在對面時，只有「會落在我們這邊」的球（攻擊、推過來、發球）才算過來了；對面在傳、在舉的球不算
    const coming = !outgoing && (onMine || (Math.sign(B.vx) === sd && land && Math.sign(land.x) === sd)) && !(G.VM.touch.team === a.team && G.VM.touch.n >= 3) && !vmLetGo(a.team, b);   // 會出界的球放掉
    if (coming && D4(a.team)) vm4Screen(a, b);
    if (coming && !onMine && G.VM.touch.team !== a.team) G.VM.poss[a.team] = null;   // 還沒過網：誰接每一格照最新的落點重算，過網才定
    if (!coming) {
      const th = vmThreat(a.team), base = vm6Spot(a.team, a.id, 'defense');
      const f = (D4(a.team) && vm4Spot(a, th)) || (th && G.vm6Front(a.id) ? vm6OffBlock(a, th) : th ? vmDefSpot(a, th, (id) => !G.vm6Front(id), base) : vm6SwapPath(a, base, sd)); a.tx = f.x; a.tz = f.z; if (th) DEF_AT.set(a, { x: f.x, z: f.z, t: G.VM.t });   // 後排：站到攔網擋不到的空位
      a.reactAt = G.VM.t + aiLv(a).react; if (G.VM.touch.team !== a.team) G.VM.poss[a.team] = null; return;
    }
    if (G.VM.touch.team !== a.team && G.VM.poss[a.team] && G.VM.poss[a.team].stage > 0) G.VM.poss[a.team] = null;   // 球剛從對面過來：重新分工
    const P = vm6Possession(a.team, B); if (!P) return;
    const st = P.stage, inv = (st === 0 && P.passer === a.id) || ((st === 1 || (st === 0 && G.VM.touch.serve)) && P.setter === a.id && G.VM.touch.last !== a.id) || (st === 2 && P.attacker === a.id) || (st === 2 && !P.attacker && vm6Nearest(a.team, B) === a.id);
    if (inv) { AI_BUSY.set(a, G.VM.t); if (G.VM.t >= a.reactAt) vmAiRole(a, P, B, sd); return; }
    { const w = vmWaitSpot(a); if (w) { a.run = false; a.appr = false; a.tx = w.x; a.tz = w.z; return; } }
    // 沒輪到碰球：發球還在飛＝留在接發球陣型；第一球還沒碰到＝守住位置；舉出去了＝圍到攻擊手旁邊 cover（被攔回來的球要救）；其他時候準備進攻
    if (G.vmSmallCount() && vmMateQuick(a, P, B, sd)) return;
    if (st === 1 && G.VM.role[a.id] === 'MB' && G.vm6Front(a.id) && P.setter && P.setter !== a.id && (P.passer !== a.id || !G.VM.ai.has(P.setter)) && vm6Quick(a, P, B, sd)) { AI_BUSY.set(a, G.VM.t); return; }   // 舉球員是 AI 或真人都一樣：攔中先跳
    const f = st === 2 && P.attacker && P.attacker !== a.id ? vm6CoverSpot(a, P.attacker) : vm6Spot(a.team, a.id, G.VM.touch.serve ? 'serve' : st === 0 ? 'defense' : 'attack');
    a.run = false; a.appr = false;   // 接完球／沒被選為攻擊手時取消上一段助跑，正常補位
    /* 2027-01-02 等一下要舉球的人：對面的球已經到我們這邊、隊友正要接（例如攔網彈回來的），以前還往後場的防守位置跑，接起來再急轉彎衝回網前 → 先留在原地 */
    if (f && st === 0 && P.setter === a.id && onMine) { const q = vm6Spot(a.team, a.id, 'attack'); if (q && Math.hypot(f.x - q.x, f.z - q.z) > Math.hypot(a.x - q.x, a.z - q.z) + 0.5) { a.tx = a.x; a.tz = a.z; return; } }
    /* 2027-01-02 對面一扣球，沒輪到接的人以前同一瞬間放掉守好的位置、往後跑，第一球碰到後又往前跑 → 第一球碰到以前先守著剛才的位置。
       只給 4、5 人的場：6 對 6 幾乎看不出往後退，守住反而讓強度 4 的接起率 79.7% → 76.8%（各 90 場）。
       只管重球：吊球也守住的話，攔網後面的吊球接起來 89% → 98%，吊球就沒用了 */
    if (G.vmSmallCount() && st === 0 && !G.VM.touch.serve && G.VM.touch.team !== a.team && b.v.length() > 11) { const q = DEF_AT.get(a); if (q && G.VM.t - q.t < 1) { a.tx = q.x; a.tz = q.z; return; } }
    if (f) { a.tx = f.x; a.tz = f.z; }
  }
  /* 12-23 玩家建議「我們發球時前排攔網球員會一直互相卡到」：發球後前排三個人同時換到自己的位置，都走貼網同一條線 → 534 次發球有 532 次有人被撞開。
     改成攔中貼網走，邊翼先退到自己那一條線（舉對／舉球員 1.8 m、主攻 2.7 m）從後面繞過去，中間沒有人了才上網 */
  const vm6SwapPath = function (a, base, sd) {
    if (G.vmSmallCount() || G.VM.tactics === 'rotation' || !vm6SrvNet(a.team, a.id) || G.VM.role[a.id] === 'MB') return base;
    const c = a.z / sd, t = base.z / sd, dir = Math.sign(t - c); if (Math.abs(t - c) < 0.7) return base;
    const inWay = G.VM.team[a.team].some((id) => { if (id === a.id || !G.vm6Front(id)) return false; const q = G.vmPos(id); if (!q) return false; const L = q.z / sd; return (L - c) * dir > -0.75 && (t - L) * dir > -0.3; });
    if (!inWay) return base;
    const lane = G.VM.role[a.id] === 'OH' ? 2.7 : 1.8, far = Math.abs(a.x * sd - lane) > 0.35;
    return G.vm6P(a.team, lane, far ? c + dir * Math.min(1.2, Math.abs(t - c)) : t);
  };
  function vm6OffBlock(a, th) {
    if (G.vmSmallCount()) return vm6Spot(a.team,a.id,"defense"); // WEB003B
  
    const sd = G.vmSide(a.team), r = G.VM.role[a.id];
    if (r === 'MB') return G.vm6P(a.team, 1.6, G.clamp(th.z / sd, -1.5, 1.5));
    const h = vm6Hit(a.team, th), c = vm6Col(a.team, a.id);
    if (!h.side && c) return G.vm6P(a.team, DEF6.midOff[0], DEF6.midOff[1] * c);   // 中間打、單摳：兩邊前排退下來守小球
    if (h.side && c === -h.side) return G.vm6P(a.team, DEF6.off[0], DEF6.off[1] * h.side);   // 沒攔網的前排：3 公尺線邊上
    const L = Math.sign(a.z / sd || vm6Spot(a.team, a.id, 'defense').z / sd || 1) * 3.0;
    return G.vm6P(a.team, 3.0, L);
  }
  function vm6AirMB(team, setterId) {
    const id = G.VM.team[team].find((x) => x !== setterId && G.VM.role[x] === 'MB' && G.vm6Front(x) && G.VM.touch.last !== x); if (!id) return null;
    const left = (y, vy) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G.JUMP_G * y))) / G.JUMP_G;   // 還要多久落地：至少 0.35 秒才來得及（快要落地的不算）
    const a = G.VM.ai.get(id), air = a ? (a.y > 0.02 || a.vy > 0) && left(a.y, a.vy) > 0.35 : id === G.vmMe() ? !!(G.walk.air && !G.walk.air.block) && left(G.walk.air.y, G.walk.air.vy) > 0.35 : ((G.NET.peers.get(id) || {}).y || 0) > 0.5;
    return air ? { id } : null;
  }
  /* 12-29 使用者「點一下就是給A快 長按一下下給B快」：真人舉球員選 B 快（自己的在 setAim.qb，連線的跟著狀態送來 qb）→ 中間手改跑到離舉球點約 2 m、偏 4 號位那邊起跳；
     離 4 號位太近（不到 1.4 m 的空間）、太晚才選（起跳前每秒 4 m 跑不到）就照 A 快：半路起跳會飄過頭，實測 99 球只扣到 26 球。球一律送到他跳起來的地方（vbManualSetTap） */
  const QUICK_B = { d: 2, max: 2.3, min: 1.4, run: 4 };
  /* 12-29 使用者「我只點一下而已還是沒有舉出A B 直接是高球」：量過，點一下時沒有人跳起來有三種——傳球離網 3 m 外整球取消、時間到了還差 1.6 m 就不跳、2～5 人的場根本沒有人會跑
     → 真人舉球（電腦當舉球手的照舊）：離網 4.5 m 內都先跑，快攻點最遠離網 2.4 m；只要離球不到 3.2 m 就跳，球會送到他跳起來的地方。
       C＝背後的快攻，跑到舉球點往 2 號位 1 m；選晚了跑不到就留在前面 */
  const QUICK_H = { net: 4.5, near: 0.95, deep: 2.4, d: 3.2, c: 1, cMin: -3.3, tJ: 0.25, wait: 2.2, far: 3.1, side: 2.3, max: 3.4 };
  const vmWantQ = function (id) {   // 真人舉球手選了哪一種快攻：A、B、C，沒選＝空字串（舊版只送 qb＝B 快）
    const m = id === G.vmMe() ? { qw: G.walk.setAim?.qw || G.walk.setQ?.manual?.qw, qb: G.walk.setAim?.qb || G.walk.setQ?.manual?.qb } : G.NET.peers.get(id) || {};
    return m.qw === 'A' || m.qw === 'B' || m.qw === 'C' ? m.qw : m.qb ? 'B' : '';
  };
  const vmQuickPt = function (a, P, pr, sd, mate) {   // 真人舉球：這一下快攻在哪裡跳；mate＝2～5 人的場：沒有「中間手別跑到 4 號位」的限制，一律從舉球的人左手邊跳（舉球點太靠左 QUICK_H.side 才換右邊），不然他等在左邊、要跳右邊，會從舉球的人身上穿過去：離球 0.75 m 內又還沒跳＝兩個人同時碰球，球會噴掉（vmSimMate）
    const tx = sd * G.clamp(Math.abs(pr.x) - 0.1, QUICK_H.near, QUICK_H.deep), pL = pr.z / sd, w = vmWantQ(P.setter), go = (L) => Math.hypot(a.x - tx, a.z - sd * L) < (pr.t - 0.25) * QUICK_B.run + 0.35;
    const bL = Math.min(pL + QUICK_B.d, mate ? QUICK_H.max : QUICK_B.max), cL = pL - (mate ? 1.15 : QUICK_H.c), B = w === 'B' && bL - pL >= QUICK_B.min && (P.qb === true || go(bL)), C = w === 'C' && cL >= QUICK_H.cMin && (P.qc === true || go(cL));
    P.qb = B; P.qc = C; const qL = mate ? pL + (pL > QUICK_H.side ? -1.1 : 1.1) : G.clamp(pL + 0.9, -2, 1.7);
    return { x: tx, z: sd * (B ? bL : C ? cL : Math.abs(qL - pL) < 0.75 ? pL - 0.9 : qL) };
  };
  function vm6Quick(a, P, B, sd) {
    if (P.qk === undefined) P.qk = !G.VM.ai.has(P.setter) || G.gameRandom() < 0.5 ? a.id : null;   // 真人舉球時攔中一定先跳，讓你有快攻可以舉（12-25 使用者「舉快攻給 AI 他都來不及」：以前四次有一次不跳，球舉到中間沒有人）
    if (P.qk !== a.id) return false;
    const hum = !G.VM.ai.has(P.setter), hj = hum ? vmHumAir(P.setter) : null;   // 真人跳起來舉：碰球點跟著變高，攔中也要早一點跳
    const pr = G.vmPredL(B, hum ? 2.0 + (hj ? G.clamp(hj.y, 0, 0.9) : 0) : 2.3); if (!pr || Math.abs(pr.x) > (hum ? QUICK_H.net : 2.6)) { P.qk = null; return false; }   // 真人舉球員在額頭前碰球（比較低）   // 傳得不到位：不打快攻
    /* 12-18 玩家 Yolin「他很常跑到大砲位跳快攻」（大砲位＝4 號位）：快攻點＝舉球點往 4 號位那邊 0.9 m，第一球傳偏到左邊（真人接發常這樣）中間手就跟著跑到 4 號位起跳
       → 舉球點左右超出 -2.8～0.8 m（快攻點會超過 1.7 m）就不打快攻，照平常當誘敵、準備 */
    { const pL = pr.z / sd; if (!hum && (pL > 0.8 || pL < -2.8)) { if (a.y <= 0) { P.qk = null; return false; } } }
    if (a.y > 0) return true;
    if (P.qkJ) return false;   // 跳過了、落地了（舉球員沒舉給他）：照平常當誘敵、準備
    const pt = hum ? vmQuickPt(a, P, pr, sd) : null, tx = hum ? pt.x : sd * Math.max(0.95, Math.abs(pr.x) - 0.1), tz = hum ? pt.z : G.clamp(pr.z + sd * 0.9, -4, 4), D = Math.hypot(a.x - tx, a.z - tz);
    const tJ = QUICK_H.tJ;   // 球到舉球員手上前多久起跳（起跳到最高點約 0.48 秒、快攻球飛約 0.27 秒：舉出去時剛好快到最高點）
    // 真人舉球（2026-12-01 實測：起跳時離該站的地方 1.1～1.2 m、左右差 0.4～1.6 m，還沒跑到就跳了，真人沒辦法瞄）：早一點起跑，跑到定點就停住等起跳
    if (!a.run && pr.t - tJ > D / (hum ? 3.6 : 4.5) + (hum ? 0.2 : 0.05)) { a.tx = tx + sd * (hum ? 1.4 : 2.0); a.tz = tz; a.appr = false; }
    else { a.run = true; a.tx = tx; a.tz = tz; a.appr = true; if (hum && D < 0.3) { a.vx *= 0.6; a.vz *= 0.6; a.tx = a.x; a.tz = a.z; } }
    if (a.run && pr.t < tJ && (hum ? !vmQuickIn(a, pr, sd) : D > 1.6)) { P.qk = null; a.run = false; a.appr = false; return false; }   // 12-18：時間到了還離快攻點 1.6 m 以上（跑不到）就不跳，以前在半路原地起跳（實測約一成的快攻離快攻點 2～2.6 m）；1～1.5 m 是正常助跑最後一步，照跳
    if (a.run && pr.t < tJ) { a.vy = aiJump(a, 4.2, 'jump', 0.25); a.pose = 5; a.run = false; a.appr = false; P.qkJ = true; }
    return true;
  }
  const vmQuickIn = function (a, pr, sd) { return a.x * sd < QUICK_H.far && Math.hypot(a.x - pr.x, a.z - pr.z) < QUICK_H.d; };   // 從這裡跳，低快球送得到、也扣得過網
  /* 2～5 人的場沒有中間手：真人要舉第二球時，最近的前排電腦（剛接完球的也可以）先靠到舉球點往 4 號位 2.2 m、離網 3～4 m 準備助跑（1.5 m 太近，4 對 4 平快會跑不到）；真人選了快攻（qw）才衝進去跳，沒選就留著打平快、高球 */
  const vmMateQuick = function (a, P, B, sd) {
    const V = G.VM, ids = V.team[a.team]; if (V.steer || (V.six ? G.vmSmallCount() < 2 : ids.length !== 2)) return false;   // steer＝正在教學：那裡不能選快攻，隊友照舊站位（12-29 先靠過去時，教舉球那一課隊友常打不到）
    if (P.stage !== 1 || !P.setter || P.setter === a.id || V.ai.has(P.setter) || !ids.includes(P.setter)) return false;
    const hj = vmHumAir(P.setter), pr = G.vmPredL(B, 2.0 + (hj ? G.clamp(hj.y, 0, 0.9) : 0)); if (!pr || pr.x * sd < 0 || Math.abs(pr.x) > QUICK_H.net) return a.y > 0 && P.qk === a.id;
    if (P.qk === undefined) { let best = null; for (const id of ids) { const o = V.ai.get(id); if (!o || id === P.setter || (V.six && !G.vm6Front(id))) continue; const d = Math.hypot(o.x - pr.x, o.z - pr.z); if (!best || d < best.d) best = { id, d }; } P.qk = best ? best.id : null; }
    if (P.qk !== a.id) return false; if (a.y > 0) return true; if (P.qkJ) return false;
    AI_BUSY.set(a, V.t); const pt = vmQuickPt(a, P, pr, sd, true), want = vmWantQ(P.setter);
    if (!want) { const pL = pr.z / sd, L = pL + (pL > QUICK_H.side ? -1 : 1) * QUICK_H.wait; a.run = a.appr = false; a.tx = sd * G.clamp(Math.abs(pr.x) + 1.6, 3, 4); a.tz = sd * L; return true; }
    if ((a.z - pr.z) * (pt.z - pr.z) < 0 && Math.abs(a.x) < Math.abs(pr.x) + 1.1 + Math.abs(a.z - pr.z)) {   // 要換到舉球的人另一邊（背後快攻）：從他後面 1.2 m 繞過去，不要穿過他
      a.run = true; a.appr = true; a.tx = pr.x + sd * 1.2; a.tz = pr.z + Math.sign(pt.z - pr.z) * 0.3; if (pr.t >= QUICK_H.tJ) return true;
    }
    const D = Math.hypot(a.x - pt.x, a.z - pt.z);
    if (!a.run && pr.t - QUICK_H.tJ > D / 3.6 + 0.2) { a.tx = pt.x + sd * 1.4; a.tz = pt.z; a.appr = false; }
    else { a.run = true; a.tx = pt.x; a.tz = pt.z; a.appr = true; if (D < 0.3) { a.vx *= 0.6; a.vz *= 0.6; a.tx = a.x; a.tz = a.z; } }
    if (pr.t < 0.45 && Math.hypot(a.x - pr.x, a.z - pr.z) < 1) { const e = Math.hypot(a.x - pr.x, a.z - pr.z) || 1; a.tx = pr.x + (a.x - pr.x) / e * 1.15; a.tz = pr.z + (a.z - pr.z) / e * 1.15; }   // 離球太近：先讓開，不要一起碰到
    if (pr.t < QUICK_H.tJ) { if (!vmQuickIn(a, pr, sd)) return true; a.vy = aiJump(a, 4.2, 'jump', 0.25); a.pose = 5; a.run = a.appr = false; P.qkJ = true; }
    return true;
  };
  function vm6CoverPlan(team, attId) {
    const P = G.VM.poss[team]; if (P?.cover?.att === attId && G.VM.t - P.cover.at < 0.15) return P.cover.map;
    const at = G.vmPos(attId); if (!at) return null;
    const sd = G.vmSide(team), lane = vmAttackLane(team, attId), contact = lane ? lane.b : at;
    const d0 = Math.abs(contact.x), L0 = contact.z / sd, back = !G.vm6Front(attId), mid = L0 >= 0 ? -1 : 1;
    const spots = back ? [[2.0, L0 + 2.1], [2.0, L0 - 2.1], [5.2, L0 + mid * 2.6], [7.3, 2.6], [7.3, -2.6]]
      : [[d0 + 1.3, L0 + 1.9], [d0 + 1.3, L0 - 1.9], [d0 + 3.4, L0 + mid * 2.4], [7.2, 2.6], [7.2, -2.6]];
    const edge = Math.abs(L0) >= 1.5 ? Math.sign(L0) : 0;
    const pts = spots.map(([d, L], i) => {
      // 邊翼攻擊只在場內側與後方掩護：OH 左外側、OP 右外側不站人。
      if (edge) L = edge * Math.min(edge * L, Math.abs(L0) - (i === (edge > 0 ? 1 : 0) ? 2.6 : 1.4));   // 2027-01-02 以前兩個人只隔 0.5 m，站不下、一直互撞 → 一個往內 1.4、一個往內 2.6
      const q = G.vm6P(team, G.clamp(d, 1.0, 8.4), G.clamp(L, -4.2, 4.2));
      const safe = lane ? vmLaneClearPoint(q, lane) : q;
      if (edge && safe.z / sd * edge > Math.abs(L0) - .5) return G.vm6P(team, G.clamp(d, 1.0, 8.4), L0 - edge * 2.6);
      return safe;
    });
    const pos = {}; for (const id of G.VM.team[team]) if (id !== attId) { const q = G.vmPos(id); if (q) pos[id] = q; }
    const map = {}, free = pts.map((_, i) => i); let rest = Object.keys(pos);
    while (rest.length && free.length) {   // 每次挑「人到那一區」最近的一組配對
      let best = null; for (const id of rest) for (const i of free) { const d = Math.hypot(pos[id].x - pts[i].x, pos[id].z - pts[i].z); if (!best || d < best.d) best = { id, i, d }; }
      map[best.id] = pts[best.i]; rest = rest.filter((x) => x !== best.id); free.splice(free.indexOf(best.i), 1);
    }
    if (P) P.cover = { att: attId, map, at: G.VM.t };
    return map;
  }
  function vm6CoverSpot(a, attId) {
   const m = vm6CoverPlan(a.team, attId); return m && m[a.id] ? m[a.id] : null; }
  const FOUR = { gain: 0.1, late: 0.35 };   // 4 對 4 攔網後面的短球：換後排去補要快多少秒；late＝後排程度越低越晚才想到往前補
  function vmSmallPossession(team,B) {
    if(G.VM.poss[team])return G.VM.poss[team];
    const p=G.vmPredL(B,G.BALL_R)||G.vmPredL(B,0.9);if(!p)return null;
    const sd=G.vmSide(team),k=CourtFormations.owner(G.vmSmallCount(),p.x*sd,p.z/sd);let passer=G.VM.rot[team][k];
    /* 12-25：球落在兩區交界時，落點晃一下就換人接，真人已經跑過去了還改派給遠遠的電腦 → 這一球本來是真人的、他正往球跑而且跑得到，就一直算他的 */
    const T=G.VM.touch,key=G.VM.srvSeq+'|'+T.team+'|'+T.n+'|'+T.last,S=G.VM._so||(G.VM._so=[null,null]),w=S[team];
    if(w&&w.key===key&&w.id!==passer&&!G.VM.ai.has(w.id)&&vmHumGoing(w.id,G.vmPredL(B,0.9)||p,null))passer=w.id;
    /* 4 對 4：對面打過來、落在前排那兩格的球，以前一定叫前排接（剛跳完攔網也是），後排站著看 → 後排的電腦明顯比較快到就由他往前補。真人的球照舊不動 */
    if(G.vmSmallCount()===4&&T.team!==team&&!T.serve&&G.VM.ai.has(passer)&&G.vm6Front(passer)){
      const q=G.vmPredL(B,0.9)||p,was=w&&w.key===key?w.id:null,eta=(id)=>vmReboundEta(team,id,q)-(id===was?0.15:0)+(G.vm6Front(id)?0:FOUR.gain+FOUR.late*(aiLv(G.VM.ai.get(id)).judge??0.3));let e0=eta(passer);
      for(const id of G.VM.team[team])if(id!==passer&&G.VM.ai.has(id)){const e=eta(id);if(e<e0-(G.vm6Front(id)?FOUR.gain:0)){e0=e;passer=id;}}
    }
    /* 4 對 4 後排兩個電腦：分界跟著攔網走（1 號位顧攔網右邊、5 號位顧左邊），不是固定場地中線 */
    if(D4(team)&&T.team!==team&&!T.serve&&G.VM.ai.has(passer)&&!G.vm6Front(passer)){
      const o=G.VM.rot[team][1-G.vm6Idx(passer)],q=G.vmPredL(B,0.9)||p;
      if(G.VM.ai.has(o)&&vmReboundEta(team,o,q)<vmReboundEta(team,passer,q)-(w&&w.key===key&&w.id===o?0:0.15))passer=o;
    }
    passer=vmSrvKeep(team,B,passer);S[team]={key,id:passer};
    return G.VM.poss[team]={stage:0,passer,setter:vm6SetterFor(team,passer),attacker:null};
  }
  function vmBlockLane(a, th) {
    const sd = G.vmSide(a.team), L = th.z / sd, edge = Math.sign(L) || 1;
    if (D4(a.team)) {   // 左邊的人在左、右邊的人在右；真人隊友已經在網前就貼在他旁邊，真人沒來就自己擋正中間
      const s = vm4Side(a.id), mate = G.VM.team[a.team].find((id) => id !== a.id && G.vm6Front(id)); let t = L + s * DEF4.gap;
      if (mate && !G.VM.ai.has(mate)) { if (!vmHumAtNet(mate, th)) t = L; else { const h = G.vmPos(mate).z / sd; if (Math.abs(t - h) < 0.8) t = h + s * 0.8; } }
      return sd * t - th.z;
    }
    const small = G.vmSmallCount(), pair = small ? vmSmallBlockers(a.team, th) : null;
    if (pair?.length === 1) return 0;
    if (!small) { const z = vm6BlockSlots(a.team, th)[a.id]; if (z != null) return sd * z - th.z; }   // 12-17：照 vm6BlockSlots 的位置（真人先佔）
    const inner = small ? pair[1] === a.id : G.VM.tactics === 'rotation' ? G.vm6Idx(a.id) === 2 : G.VM.role[a.id] === 'MB';
    if (!inner) return sd * edge * .4;
    let target = L - edge * .4;
    // 真人邊翼已經在網前時，攔中也不能跨過他的外側；保留約 0.7 m 接縫距離。
    for (const id of G.VM.team[a.team]) {
      if (id === a.id || G.VM.ai.has(id) || !G.vm6Front(id)) continue;
      const q = G.vmPos(id); if (!q || Math.abs(q.x) > 1.8 || q.z / sd * edge < .5 || Math.abs(q.z / sd - L) > 1.3) continue;
      target = edge * Math.min(target * edge, q.z / sd * edge - .7);
    }
    return sd * target - th.z;
  }
  function vmSmallBlockers(team, th) {
    const fr = G.VM.team[team].filter(id => G.vm6Front(id) && G.vmPos(id)), out = fr.some(id => !G.VM.ai.has(id) && !vmHumAtNet(id, th));   // 12-23 健檢第 4 項：前排真人沒在網前 → 不算他，電腦跑遠一點也去攔
    const ids = fr.filter(id => (G.VM.ai.has(id) || vmHumAtNet(id, th)) && Math.abs(G.vmPos(id).z - th.z) < (out ? 5 : 3.4));
    ids.sort((a, b) => Math.abs(G.vmPos(a).z - th.z) - Math.abs(G.vmPos(b).z - th.z));
    return ids.slice(0, 2);   // 小人數沒有專職攔中：靠攻擊邊的在外側，另一位在內側
  }
  function vmAttackLane(team, id) {
    const at = G.vmPos(id); if (!at) return null;
    const sd = G.vmSide(team), P = G.VM.poss[team], ball = G.VM.ball && G.vmBallL(G.VM.ball);
    const pred = P?.stage === 2 && P.attacker === id && ball ? G.vmPredL(ball, 2.8) : null;
    const back = G.VM.six && !G.vm6Front(id);
    const L = G.VM.six && !G.vmSmallCount() ? (G.VM.tactics === 'rotation' ? G.V6_BASE[G.vm6Idx(id)]?.[1] || 0 : G.VM.role[id] === 'OH' ? (back ? 0 : 3.3) : G.VM.role[id] === 'OPP' ? -3.3 : 0) : at.z / sd;
    const b = { x: sd * (pred ? Math.max(back ? 3.5 : 0.7, pred.x * sd + .55) : back ? 4.4 : 1.2), z: pred ? G.clamp(pred.z, -4, 4) : sd * L };
    let dx = at.x - b.x, dz = at.z - b.z, len = Math.hypot(dx, dz);
    if (len < .5) { dx = sd; dz = 0; len = 1; }
    const run = Math.max(3.4, len);
    return { a: { x: b.x + dx / len * run, z: b.z + dz / len * run }, b, r: 1.1, id };
  }
  function vmLaneProject(q, lane) {
    const dx = lane.b.x - lane.a.x, dz = lane.b.z - lane.a.z, len = Math.hypot(dx, dz) || 1;
    const t = G.clamp(((q.x - lane.a.x) * dx + (q.z - lane.a.z) * dz) / (len * len), 0, 1);
    const x = lane.a.x + dx * t, z = lane.a.z + dz * t;
    return { x, z, d: Math.hypot(q.x - x, q.z - z), side: ((q.x - x) * -dz + (q.z - z) * dx) / len, ux: dx / len, uz: dz / len };
  }
  function vmLaneClearPoint(q, lane, sg = 0) {   // sg：指定要讓到哪一邊（沒給就讓到自己這一邊）
    const p = vmLaneProject(q, lane); if (p.d >= lane.r + .15 && !sg) return q;
    const sign = sg || Math.sign(p.side) || (q.z > 0 ? -1 : 1), step = lane.r + .3;
    return { x: p.x - p.uz * sign * step, z: p.z + p.ux * sign * step };
  }
  function vmLanePathHits(a, b, lane) {
    const path = { a, b }, side = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
    const crosses = side(a, b, lane.a) * side(a, b, lane.b) < 0 && side(lane.a, lane.b, a) * side(lane.a, lane.b, b) < 0;
    return crosses || Math.min(vmLaneProject(a, lane).d, vmLaneProject(b, lane).d, vmLaneProject(lane.a, path).d, vmLaneProject(lane.b, path).d) < lane.r;
  }
  // 12-11 使用者：真人接噴，電腦隊友連跑都不跑——真人站在電腦和球中間，電腦直直撞上去被「人撞人」彈開（站不穩 0.3 秒），一直撞一直彈，看起來像沒在跑
  //   跑的路上（前方 2.2 m 內、左右 0.75 m 內）有真人 → 先繞到那個人旁邊 0.9 m，過了再直直跑向目標；助跑、空中不繞
  function vmAvoidBodies(a, nav) {
    const d0 = Math.hypot(nav.x - a.x, nav.z - a.z); if (d0 < 0.6 || a.run || a.y > 0.05) return nav;
    const ux = (nav.x - a.x) / d0, uz = (nav.z - a.z) / d0; let best = null;
    for (const id of [...G.VM.team[0], ...G.VM.team[1]]) {
      if (id === a.id || G.VM.ai.has(id)) continue; const q = G.vmPos(id); if (!q) continue;   // 只繞真人（電腦之間照以前：全電腦 6 打 6 試過連電腦一起繞，人擠的時候繞路反而來不及接）
      const rx = q.x - a.x, rz = q.z - a.z, along = rx * ux + rz * uz, lat = -rx * uz + rz * ux;   // along＝往目標方向多遠、lat＝偏左右多少
      if (along < 0.15 || along > Math.min(d0 - 0.3, 2.2) || Math.abs(lat) > 0.75) continue;
      if (!best || along < best.along) best = { q, along, lat };
    }
    if (!best) return nav;
    const s = best.lat >= 0 ? -1 : 1;   // 繞到人的另一邊（人偏左就從右邊過）
    return { x: best.q.x - uz * s * 0.9 + ux * 0.3, z: best.q.z + ux * s * 0.9 + uz * 0.3 };
  }
  function vmAiYieldRoute(a) {
    const goal = { x: a.tx, z: a.tz }, P = G.VM.poss[a.team];
    if (G.VM.phase !== 'rally' || !P || G.VM.touch.team !== a.team || a.y > .05) return goal;
    if ((P.stage === 1 && P.setter === a.id) || (P.stage === 2 && P.attacker === a.id) || P.stage < 1 || P.stage > 2) return goal;
    if (P.stage === 1 && P.qk === a.id && !G.VM.ai.has(P.setter)) return goal;   // 要打快攻的人本來就要站在舉球員旁邊 0.9 m，不是掩護者：讓路（0.85 m）會把他繞到後面，真人舉不到（2026-12-01）
    const lanes = [];
    if (P.stage === 1 && P.setter) {
      const q = G.vmPos(P.setter), b = G.VM.ball && G.vmBallL(G.VM.ball), p = b && (G.vmPredL(b, 2.2) || G.vmPredL(b, 1));
      if (q && p) lanes.push({ a: q, b: p, r: .85, id: P.setter });
      // 球還沒舉出去時，真人 OH 也需要先助跑，掩護者不能卡住他的起步。
      for (const id of G.VM.team[a.team]) if (id !== a.id && id !== P.setter && !G.VM.ai.has(id)) { const lane = vmAttackLane(a.team, id); if (lane) lanes.push(lane); }
    } else if (P.attacker && P.attacker !== a.id) { const lane = vmAttackLane(a.team, P.attacker); if (lane) lanes.push(lane); }
    /* 2027-01-02 電腦對著網子原地跑一秒多：讓路的點算到網子上、甚至對面去，人就一直往網子跑；有真人要打的時候，兩個電腦還會一起卡在網柱旁邊
       → 讓路的點要在自己這邊（離網 0.6 m 外）：這一邊沒有位子就讓到助跑線的另一邊；起跳點前面過不去就先留在自己這一側，等他打完再過去 */
    const sd = G.vmSide(a.team), own = (p) => p.x * sd >= 0.6; let nav = goal;
    for (const lane of lanes) {
      const here = vmLaneProject(a, lane);
      if (here.d < lane.r) { nav = vmLaneClearPoint(a, lane); if (!own(nav) && lane.id === P.setter) nav = { x: sd * 0.6, z: nav.z }; else if (!own(nav)) { const q = vmLaneClearPoint(a, lane, -(Math.sign(here.side) || (a.z > 0 ? -1 : 1))); nav = own(q) ? q : { x: sd * 0.9, z: a.z }; } continue; }
      nav = vmLaneClearPoint(nav, lane);
      // 跑位兩端在助跑線不同側：從起跳點前方繞過，不直穿攻擊手的路。
      if (vmLanePathHits(a, nav, lane)) {
        const sign = Math.sign(here.side) || 1, pad = lane.r + .45;
        nav = { x: lane.b.x + here.ux * pad - here.uz * sign * pad, z: lane.b.z + here.uz * pad + here.ux * sign * pad };
        if (!own(nav) && lane.id === P.setter) nav = { x: sd * 0.6, z: nav.z }; else if (!own(nav)) { const q = vmLaneClearPoint(goal, lane, sign); nav = own(q) ? q : { x: a.x, z: a.z }; }
      }
    }
    return nav;
  }
  function vmAiSetAttack(a, P, B, pick, low) {
    if (!pick.id || pick.id === a.id) { vmAiFree(a, G.vmSide(a.team)); return; }
    const sd = G.vmSide(a.team), back = !G.vm6Front(pick.id), far = Math.max(0, Math.abs(a.x) - 2.6);
    const fix = low || !!P.fix || far > 0.8;
    const zone = G.vmSmallCount() ? CourtFormations.get(G.vmSmallCount())[G.vm6Idx(pick.id)] : null;
    const L = zone ? G.clamp(zone.L, -3.0, 3.0) : pick.n === 7 || pick.n === 1 ? 3 : pick.n === 5 || pick.n === 3 ? -3 : 0;
    // 所有人數共用：依選中的攻擊手是否在後排決定球深度，修正球與低手舉球也不能強制送到網前。
    const T = (low ? 1.65 : fix ? 1.5 : 1.3) + Math.min(far, 4) * 0.06;
    vmAiTouch(a, sd * (back ? 4.4 : 1.2), sd * L, 3.1, T, Math.min(aiLv(a).setErr * (fix ? 1.5 : 1), 0.5), 'set', low ? 3 : 2, false, back);
    if (G.VM.poss[a.team]?.stage === 2) { G.VM.poss[a.team].attacker = pick.id; G.VM.poss[a.team].fix = fix; G.VM.poss[a.team].td = false; }
  }
  function vmSmallChooseSet(a,B) {
    // 沒有固定分工：舉球的人以外每個人都可以打，照他現在的區域選球路（前排左＝1、前排右＝3、後排左＝7、後排中＝4、後排右＝5）
    const n=G.vmSmallCount(),zones=CourtFormations.get(n),P=G.VM.poss[a.team]||{},opt=[];
    for(const id of G.VM.team[a.team]){
      if(id===a.id)continue;const k=G.vm6Idx(id),z=k>=0?zones[k]:null;if(!z)continue;
      if(n===3&&z.front)continue;   // 3 對 3：球都舉給後排的兩個人打（前排那位負責舉）
      const kind=z.front?(z.L<-1?3:1):(z.L>1.5?7:z.L<-1.5?5:4),w=(G.VM.ai.has(id)?2:3)*(id===P.passer?0.6:1);
      opt.push([kind,id,w]);
    }
    if(!opt.length)return {id:a.id,n:4};
    // 12-23 使用者「5vs5 的時候明明前排有人卻一直舉後排」：以前每個人機會一樣，後排人多就大多舉後排（實測 73%）→ 前排有人可以打時，前排合起來占 FRONT_SET；3 對 3 照舊只給後排
    const isF=q=>q[0]===1||q[0]===3,FRONT_SET=0.75,sum=f=>opt.reduce((s,q)=>s+(isF(q)===f?q[2]:0),0),wf=sum(true),wb=sum(false),mix=wf>0&&wb>0;
    if(mix)for(const q of opt)q[2]*=isF(q)?FRONT_SET/wf:(1-FRONT_SET)/wb;
    const call=a.team===G.vmTeamOf(G.vmMe())&&G.VM.call&&G.VM.t-G.VM.call.t<8?G.VM.call:null;
    if(call){G.VM.call=null;const o=opt.find(q=>q[0]===call.n);if(o)return {n:o[0],id:o[1]};}
    {const f=opt.filter(isF),h=(mix&&vmPickHuman(f))||vmPickHuman(mix?opt.filter(q=>!isF(q)):opt,mix?0.4:undefined);if(h)return h;}   // 真人照樣比較常拿到球；真人在後排、前排也有人時減半（0.8 → 0.4），不然還是一直舉後排
    let r=G.gameRandom()*opt.reduce((s,q)=>s+q[2],0);for(const q of opt){r-=q[2];if(r<=0)return {n:q[0],id:q[1]};}
    return {n:opt[0][0],id:opt[0][1]};
  }
  // 1 打 1（2026-12-11 使用者「一個人不是只能碰 1 球」→ 規則改成自己可以連碰最多 3 下）：電腦自己接 → 舉給自己 → 助跑扣
  //   以前只能碰一下，電腦都直接救過去；第一下、第三下照 2 打 2 的接球、攻擊，第二下舉高一點、離網遠一點，留時間退後助跑
  const SOLO = new WeakMap();   // 這一下的分工（放旁邊的表：電腦球員資料會被傳到網路上）
  function vmSoloBrain(a,sd,b,live) {
    if(!live)return;
    const B=G.vmBallL(b),land=G.vmPredL(B,G.BALL_R),T=G.VM.touch;
    const sent=T.team===a.team&&(T.n>=3||['spike','tip','hit'].includes(b.lk)||(Math.sign(B.vx)===-sd&&land&&Math.sign(land.x)===-sd));   // 自己已經打過去了
    const coming=T.team===a.team?!T.serve&&T.n<3&&!sent:(Math.sign(B.x)===sd||(Math.sign(B.vx)===sd&&land&&Math.sign(land.x)===sd))&&!vmLetGo(a.team,b);
    if(!coming){SOLO.delete(a);const f=vm6Spot(a.team,a.id,'defense');a.tx=f.x;a.tz=f.z;a.reactAt=G.VM.t+aiLv(a).react;return;}
    const st=T.team===a.team?T.n:0,key=aiRallyKey()+'|'+T.team+'|'+T.n;
    let s=SOLO.get(a);if(!s||s.key!==key){s={key,P:{stage:st,passer:a.id,setter:a.id,attacker:a.id}};SOLO.set(a,s);}
    if(st===0){if(G.VM.t>=a.reactAt)vmAiRole(a,s.P,B,sd);return;}
    if(st===2){vmAiRole(a,s.P,B,sd);return;}
    // 第二下：舉給自己
    const pHi=G.vmPredL(B,2.2),p=pHi||G.vmPredL(B,1.0);if(p){a.tx=p.x+sd*0.25;a.tz=p.z;}
    const dh=Math.hypot(B.x-a.x,B.z-a.z),z=G.clamp(a.z,-3,3),e=aiLv(a).setErr;
    if(!pHi&&dh<1.2&&B.y<1.5&&B.y>0.35&&B.vy<0){vmAiTouch(a,sd*1.8,z,3.0,1.6,e*1.5,'set',3);return;}   // 接得太低：低手墊給自己
    if(dh<1.25&&B.y<2.6&&B.y>1.5&&B.vy<1.5){
      if(!aiSetReady(a,B)){a.pose=20;a.swingT=Math.max(a.swingT,0.15);return;}   // 先擺好手等球掉到額頭前上方
      vmAiTouch(a,sd*1.8,z,3.0,1.7,e,'set',2);
    }
  }
  return { vmProSetter, vmAiServe, vmFixSetter, vmPossession, vmAiStep, vmExtPlan, vmExtShot, vmAiExt, vmExtNav, vmExtClamp, vmThreat, vmAiBlock, vmAiRole, vmAiOwnSide, aiEff, aiPay, aiJump, vmAiTouch, vmPickGap, vmAiSpike, vmLetGo, vmBlockerFacing, vmAiFree, vm6Spot, vm6RecvForm, vm6GoSpot, vm6Possession, vm6SetterFor, vm6AttackerFor, vm6AttackerByCall, vm6ChooseSet, vm6BlockPick, vm6Nearest, vm6Brain, vm6OffBlock, vm6AirMB, vm6Quick, vm6CoverPlan, vm6CoverSpot, vmSmallPossession, vmBlockLane, vmSmallBlockers, vmAttackLane, vmLaneProject, vmLaneClearPoint, vmLanePathHits, vmAiYieldRoute, vmAiSetAttack, vmSmallChooseSet, vmSoloBrain, vmMindOf };
}
