// ---- 手機簡單操作（2026-12-14 使用者：手機太難玩，「左手管位置，右手只管時機」）：只有手機、設定「手機簡單操作」開著、在比賽時才跑；電腦完全不進來
//   12-14 第三輪（使用者：「用時機當作切換的方法，完全不能照自己想要的去操作」「視角會亂跳」「對不到球的位置」「看高球要一直動來動去」）：
//   四顆固定的鍵（接／舉／扣／攔），按什麼就做什麼，遊戲只幫忙抓時間（按早了等球到）和補最後一小步；鍵外圈縮到貼住＝這顆現在按
//   地上的圈＝該站的位置，縮到貼住＝球到了，變綠＝站對了，紅＝會出界；站對了忘記按，接和舉會自己碰（球比較普通）
//   鏡頭：跟在身後，方向固定朝網子，不追球、不換位置；高球只慢慢退後一點
var OK1 = { av: [0, 0], srv: null, ph: null, pr: null, yaw: 0, off: 0, sv: 0, cam: null, autoD: 0, key: '', fb: null };
const OK_CAP = 0.84, OK_RUN = 2.6, OK_GOOD = 0.1, OK_LEAD = 0.28;   // 品質上限（0.88 以上才算完美）、自動跑位每秒最多幾公尺（＝自己走路；衝刺 4.9）、早晚幾秒內算準、接球舉球要比碰到球早幾秒按（留時間滑方向；重扣來得快只早 0.1 秒）
// 12-14 使用者：正式站先換回原本的五顆鍵，新操作只在測試站（和本機）試；要開放＝這裡和 js/settings.js 的 OK_OPEN 一起改成 true
var OK_OPEN = false;   // 12-15 使用者：「不要四顆鍵玩法」→ 測試站也關掉，手機一律原本五顆鍵（程式留著，要再開改回 true；js/settings.js 一起改）
function okOn() {
  if (!OK_OPEN || !PHONE_VIEW || !OK1 || VBSettings.values.oneKey === false || !walk.on || window.__rkOn || RP.on || LOBBY_MODE || window.VBTutorial?.active || TUT_COACH.drill) return false;
  return !!VM.on && !!VM.c && !roomSpectator() && vmTeamOf(vmMe()) >= 0;   // 只在比賽裡；陪練要撿球、拋球，一顆鍵不夠，照舊五顆
}
function okCam() { return okOn() && tpActive() && !walk.sit; }   // 遠鏡頭：簡單操作＋第三人稱
function okCourt() {
  const c = VM.on ? VM.c : VB.npc.c, sg = VM.on ? vmSide(vmTeamOf(vmMe())) : VB.npc.sg, [lx, lz] = toLocalOf(c, walk.x, walk.z);
  return { c, sg, lx, lz };
}
const okAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function okYawTo(x, z) { return Math.atan2(-(x - walk.x), -(z - walk.z)); }
function okNetYaw(C) { const [ax, az] = toWorldOf(C.c, 0, 0), [bx, bz] = toWorldOf(C.c, -C.sg, 0); return Math.atan2(-(bx - ax), -(bz - az)); }
// 這顆球是不是我的：我離落點最近（讓 0.4 m）；知道是誰的（主機有排）就照排的
function okMine(x, z, who) {
  if (!VM.on) return true;
  const me = vmMe(), t = vmTeamOf(me), P = VM.host && VM.poss ? VM.poss[t] : null, id = who && P ? P[who] : null; if (id) return id === me;
  const [lx, lz] = vmL(x, z), d = (i) => { const q = vmPos(i); return q ? Math.hypot(q.x - lx, q.z - lz) : 99; }, mine = d(me);
  return !(VM.team[t] || []).some((i) => i !== me && d(i) < mine - 0.4);
}
// 起跳到最高點要多久、那時手多高（跟 vbCue 同一套公式）
function okJump() {
  const hk = vbHangK(), hv = walk.vel || [0, 0], vy = vbJumpVy(Math.min(4.2, Math.hypot(hv[0], hv[1]))) * Math.sqrt(hk) * 1.139, g = JUMP_G * hk * 1.127;
  return { up: vy / g, hand: EYE + 0.75 + (vy * vy) / (2 * g) - 0.15 };
}
function okSpike(b, C, back) {   // 扣球：站哪裡、還有幾秒該按（含起跳前搖 0.1 秒）
  const J = okJump(), p = vbTruePos(b), pr = vbPredict(p, b.v, J.hand) || vbPredict(p, b.v, 2.75); if (!pr) return null;
  const [lx] = toLocalOf(C.c, pr.x, pr.z); if (Math.sign(lx) !== C.sg || (back && Math.abs(lx) < 2.9)) return null;
  const y = okNetYaw(C), fx = -Math.sin(y), fz = -Math.cos(y);
  const hx = vbHandX(); let gx = pr.x - fx * 0.35 + fz * hx, gz = pr.z - fz * 0.35 - fx * hx; const [glx, glz] = toLocalOf(C.c, gx, gz);
  if (Math.abs(glx) < 0.6) [gx, gz] = toWorldOf(C.c, C.sg * 0.6, glz);   // 不要貼著網子跳（觸網）
  return { t: pr.t - J.up - 0.1, go: [gx, gz], x: pr.x, z: pr.z };
}
function okRecvAt(b) {   // 接球：身體站在球後面，球落在前臂平台上
  const p = vbTruePos(b), pr = vbPredict(p, b.v, vbRecvHy(), b); if (!pr) return null;
  const y = okRecvYaw(b), fx = -Math.sin(y), fz = -Math.cos(y);
  return { t: pr.t - (b.v.length() > 12 ? 0.1 : OK_LEAD), tc: pr.t, go: [pr.x - fx * RECV_PLAT.fwd, pr.z - fz * RECV_PLAT.fwd], x: pr.x, z: pr.z };
}
function okRecvYaw(b, n = okNetYaw(okCourt())) { const h = Math.hypot(b.v.x, b.v.z); return h < 1.5 ? n : n + clamp(okAng(Math.atan2(b.v.x, b.v.z) - n), -1.3, 1.3); }   // 面向來球（最多偏離網子 75 度）
// 現在該按什麼：{ act, sub, t（還有幾秒該按，null＝還不用按）, b, go（放開搖桿要跑去哪）, my }
function okPhase() {
  const C = okCourt(), none = { act: 'recv', sub: null, t: null, b: null, go: null };
  if (walk.hold) return { ...none, act: 'serve' };
  const js = walk.jserve; if (js && !js.hit) return { ...none, act: 'serve2', t: js.auto && js.auto.hit != null ? js.auto.hit - js.t - 0.05 : null };
  const rc = (b) => { const r = b && okRecvAt(b); if (!r) return none;
    const d = Math.hypot(r.go[0] - walk.x, r.go[1] - walk.z), my = okMine(r.x, r.z), far = my && d > 0.8 + OK_RUN * Math.max(0, r.tc - 0.05) && d < 4;   // 跑不到了：同一顆鍵變撲救（要早一點撲）
    return { ...none, ...r, b, go: my ? r.go : null, dive: far, t: far ? r.tc - 0.34 : r.t };
  };
  if (!VM.on) {
    const s = VB.setSpot; if (s && !s.jumped && performance.now() < s.until && balls.includes(s.b)) { const k = okSpike(s.b, C, false); if (k) return { ...none, act: 'spike', ...k, b: s.b }; }
    return rc(VB.target && VB.target.b);
  }
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : null; if (VM.phase !== 'rally' || !b) return none;
  const me = vmMe(), team = vmTeamOf(me), tc = VM.host ? (VM.touch && !VM.touch.serve && VM.touch.team >= 0 ? [VM.touch.team, VM.touch.n] : null) : VM.tc;
  const back = !!VM.six && !vm6Front(me), p = vbTruePos(b);
  if (tc && tc[0] === team && tc[1] === 1) {   // 我方第一下之後：舉球的人舉；不是我舉＝等著扣
    if (b.mine) return { ...none, act: 'spike' };
    const y = EYE + 0.3, pr = vbPredict(p, b.v, y), set = VM.host ? VM.poss[team]?.setter : VM.remoteSetters?.[team], mine = pr && (set ? set === me : okMine(pr.x, pr.z));
    if (!mine) return { ...none, act: 'spike' };
    const f = okSetYaw(C, pr), k = okSpike(b, C, back);
    return { ...none, act: 'set', t: pr.t - OK_LEAD, b, go: [pr.x + Math.sin(f) * 0.3, pr.z + Math.cos(f) * 0.3], sub: k && Math.abs(C.lx) < 4.5 ? 'spike' : null, sp: k, x: pr.x, z: pr.z };
  }
  if (tc && tc[0] === team && tc[1] === 2) {   // 第二下之後：扣；太低、後排又在前面＝下手送過網
    if (b.mine) return none;
    const k = okSpike(b, C, back); if (k && k.t > -0.3) { const my = okMine(k.x, k.z, 'attacker'); return { ...none, act: 'spike', ...k, b, go: my ? k.go : null, t: my || Math.hypot(k.x - walk.x, k.z - walk.z) < 2 ? k.t : null }; }
    if (OK1.last && OK1.last.P.act === 'spike' && OK1.last.P.b === b && p.y > 2.1 && Math.sign(toLocalOf(C.c, p.x, p.z)[0]) === C.sg) { const q = vbPredict(p, b.v, 2.3), y = okNetYaw(C); return { ...none, act: 'spike', t: -0.31, b, go: q ? [q.x + Math.sin(y) * 0.35, q.z + Math.cos(y) * 0.35] : null }; }   // 起跳晚了但球還高：照樣是「扣」（站著打），不要突然換鍵
    return { ...rc(b), dive: false };
  }
  if (VB.target) return rc(VB.target.b);   // 球往我這邊來
  if (Math.abs(C.lx) < 1.8 && !back && tc && tc[0] !== team) {   // 網前、球在對面：攔（小鍵＝接）
    const pr = tc[1] >= 2 || b.lk === 'set' ? vbPredict(p, b.v, 2.95) : null, [plx, plz] = pr ? toLocalOf(C.c, pr.x, pr.z) : [0, 0], near = pr && Math.sign(plx) === -C.sg && Math.abs(plx) < 3.2;
    return { ...none, act: 'block', sub: 'recv', t: near && Math.abs(plz - C.lz) < 3 ? pr.t - 0.3 : null, b, go: near && Math.abs(plz - C.lz) < 2.5 ? toWorldOf(C.c, C.sg * 0.55, clamp(plz, -4.2, 4.2)) : null };
  }
  return none;
}
// 某個動作對這顆球：還有幾秒該按（t）、要站哪（go）；做不到＝null
function okWhen(act, b, C) {
  if (!b || !balls.includes(b)) return null;
  if (act === 'recv') return okRecvAt(b);
  if (act === 'spike') return okSpike(b, C, false);
  if (act === 'set') { const pr = vbPredict(vbTruePos(b), b.v, EYE + 0.3); if (!pr) return null; const f = okSetYaw(C, pr); return { t: pr.t - OK_LEAD, go: [pr.x + Math.sin(f) * 0.3, pr.z + Math.cos(f) * 0.3], x: pr.x, z: pr.z }; }
  return null;
}
function okOut(b) {   // 對面打過來、會掉在界外的球
  const C = okCourt(), T = VM.host ? (VM.touch ? VM.touch.team : -1) : VM.tc ? VM.tc[0] : -1; if (T === vmTeamOf(vmMe()) && !(VM.host && VM.touch.serve)) return false;
  const q = vbPredict(vbTruePos(b), b.v, BALL_R, b); if (!q) return false; const [x, z] = toLocalOf(C.c, q.x, q.z); return Math.abs(x) > 9.15 || Math.abs(z) > 4.65;
}
// ---- 舉球：沒滑＝最好打的高球；往左右滑＝左右邊、往前滑＝中間、往後滑＝後排
function okSetSpot(C, at, sw) {
  const L = vbManualSetSpots(false).filter((s) => s.kind === 'set'); if (!L.length) return null;
  const by = (n) => L.find((s) => s.name === n) || L[0], far = (s) => Math.hypot(s.x - at.x, s.z - at.z);
  if (!sw) {
    const t = VM.on ? vmTeamOf(vmMe()) : -1, mates = VM.on ? (VM.team[t] || []).filter((i) => i !== vmMe() && (!VM.six || vm6Front(i))).map(vmPos).filter(Boolean) : [];
    if (mates.length === 1) { const F = [by('4 號位'), by('3 號位'), by('2 號位')], q = (s) => Math.abs(toLocalOf(C.c, s.x, s.z)[1] - mates[0].z) + (far(s) < 1.2 ? 2 : 0); return F.sort((a, b) => q(a) - q(b))[0]; }
    return far(by('4 號位')) > 1.5 ? by('4 號位') : by('2 號位');
  }
  if (Math.abs(sw[0]) > Math.abs(sw[1]) * 0.8) { const rx = Math.cos(OK1.yaw), rz = -Math.sin(OK1.yaw), s = Math.sign(sw[0]); return [by('4 號位'), by('2 號位')].sort((a, b) => s * ((b.x - a.x) * rx + (b.z - a.z) * rz))[0]; }
  return sw[1] < 0 ? by('3 號位') : by('後排 6 號位');
}
function okSetYaw(C, at) { const s = okSetSpot(C, at, okSw()), n = okNetYaw(C); return s ? n + clamp(okAng(Math.atan2(-(s.x - at.x), -(s.z - at.z)) - n), -1.5, 1.5) : n; }
function okDoSet(b, pr) {
  const C = okCourt(), p = b.m.position, s = okSetSpot(C, p, okSw()), deg = Math.PI / 180; if (!s) return false;
  const d = Math.hypot(s.x - p.x, s.z - p.z); let a = d < 1.5 ? 76 : d < 3 ? 70 : 64, n = vbManualSetNeed(d, s.y - p.y, a * deg); for (; n && n.speed > 11 && a > 50; a -= 4) n = vbManualSetNeed(d, s.y - p.y, (a - 4) * deg);
  const yaw = Math.atan2(-(s.x - p.x), -(s.z - p.z)), bk = Math.abs(okAng(yaw - walk.yaw)) > 1.75, e = pr.e;
  walk.setAim = null; walk.setQ = null; vbManualSetCancel();
  vbDoManualSet(b, { back: bk, auto: true /* 前後是程式選的，不是玩家按背舉：第三下照樣保證過網 */, seconds: 0.5, fraction: 0.7, yaw, angle: a * deg, speed: n ? Math.min(11.5, n.speed) : 7, err: Math.abs(e) <= OK_GOOD ? 0 : e > 0 ? -clamp(e * 0.5, 0.12, 0.21) : clamp(-e * 0.5, 0, 0.09) });   /* 按早按晚只是差一點，不會連擊連到底 */
  okFlash(e); return true;
}
// ---- 扣球落點：沒滑＝對面中間深的地方；左右滑＝左右、往上＝深、往下＝近（釘）
function okAim(C, sw) {   // x、z＝圈的位置（球真的會落的地方）；dep＝扣球公式用的深淺：往下壓時公式會自動往後補 0.5～1 m 讓球過網，所以圈要畫遠一點
  const dep = clamp(5.4 - (sw ? sw[1] : 0) * 0.035, 2.2, 6.6), show = dep + 0.3 + 0.6 * clamp((5.6 - dep) / 0.6, 0, 1), rx = Math.cos(OK1.yaw), rz = -Math.sin(OK1.yaw), [ux, uz] = toLocalOf(C.c, walk.x + rx, walk.z + rz), z = clamp(C.lz * 0.2 + (sw ? sw[0] : 0) * 0.045 * Math.sign(uz - C.lz || 1), -3.9, 3.9);
  const [x, w] = toWorldOf(C.c, -C.sg * show, z), down = clamp((6.6 - dep) / 4.6, 0, 1);
  return { x, z: w, dyaw: okAng(okYawTo(x, w) - walk.yaw), pitch: -(0.05 + 0.55 * down), down };
}
// 發球瞄準：按住發球鍵滑＝落點左右、深淺，一定留在界內
function okServeAim(dx, dy) {
  const C = okCourt(), dep = clamp(6 - dy * 0.03, 3.2, 8.2), rx = Math.cos(OK1.yaw), rz = -Math.sin(OK1.yaw), [, uz] = toLocalOf(C.c, walk.x + rx, walk.z + rz), [x, z] = toWorldOf(C.c, -C.sg * dep, clamp(dx * 0.04, -3.8, 3.8) * Math.sign(uz - C.lz || 1));
  walk.yaw = okYawTo(x, z); walk.pitch = -0.2 + ((dep - 3) / 5.6) * 0.7; walk.lookT = performance.now();
}
const okHelped = () => OK1.autoD > 0.6;   // 這一球主要是遊戲幫忙跑位的
function okFlash(e) { if (OK1.pr && OK1.pr.auto) return; OK1.fb = { good: Math.abs(e) <= OK_GOOD, t: performance.now() }; }   // 大鍵閃一下：金＝按得準、灰＝早了或晚了
// 接球那一下（vbDoReceive 呼叫）：按的時機 → 手臂角度；沒滑＝送到舉球區，有滑＝往滑的方向
function okRecvArm() { const r = OK1 && OK1.pr; if (!r || r.k !== 'recv' || !okOn()) return null; const e = r.e; return Math.abs(e) <= OK_GOOD ? RECV_ARM.best : e > 0 ? RECV_ARM.best - 13 * clamp((e - OK_GOOD) / 0.5, 0, 1) : RECV_ARM.best + 12 * clamp((-e - OK_GOOD) / 0.15, 0, 1); }
function okRecvFix(q, ay, dive, b) {
  const r = OK1 && OK1.pr; if (dive || !r || r.k !== 'recv' || !okOn()) return null;
  const C = okCourt(), n = okNetYaw(C); let y;
  if (r.sw) y = OK1.yaw + Math.atan2(-r.sw[0], -r.sw[1]);
  else if (VM.on && vmThird()) y = n;
  else if (VM.on) { const s = vmSecond() ? vbSpot({ lx: C.sg }, 1, C.lx, C.lz) : { lx: C.sg * 1.8, lz: -C.sg * 1.2 }, [x, z] = toWorldOf(C.c, s.lx, s.lz); y = okYawTo(x, z); }
  else y = ay;
  if (VM.on && vmThird()) walk.yaw = n + clamp(okAng(y - n), -0.7, 0.7);   // 送過網照身體面向
  const e = Math.abs(r.e), turn = Math.abs(okAng(y - ay)); let k = 1 - 0.3 * clamp((e - OK_GOOD) / 0.4, 0, 1); q *= k;
  const cap = okHelped() || r.auto || (!r.sw && turn > 0.55) ? OK_CAP : 1; q = Math.min(q, cap);
  okFlash(r.e); r.done = true; return { q, ay: y, cap };
}
function okSetCap(q) { return OK1 && OK1.pr && OK1.pr.k === 'set' && okOn() && (okHelped() || OK1.pr.auto) ? Math.min(q, OK_CAP) : q; }
function okAtkCap(q) { return OK1 && OK1.pr && OK1.pr.k === 'spike' && okOn() && okHelped() ? Math.min(q, OK_CAP) : q; }
// ---- 瞄準：大鍵上滑動、拖右半邊、轉手機，三種都在移動同一個落點圈（OK1.av 累積、OK1.pr.sw 是按住大鍵滑的）；還沒按就可以先瞄，換到下一球歸零
function okAiming() {
  if (!okOn() || RP.on) return false; if (walk.hold) return !!OK1.srv;
  const P = OK1.ph, r = OK1.pr, k = r ? r.k : P && P.b && P.go ? P.act : ''; return k === 'spike' || k === 'set';
}
function okAimAdd(dx, dy) { const a = OK1.av; a[0] = clamp(a[0] + dx, -130, 130); a[1] = clamp(a[1] + dy, -130, 130); }
function okSw(raw) { const r = OK1.srv || (OK1.pr && OK1.pr.sw) || [0, 0], x = clamp(OK1.av[0] + r[0], -130, 130), y = clamp(OK1.av[1] + r[1], -130, 130); return raw || Math.hypot(x, y) > 14 ? [x, y] : null; }
function okAimKeep() { okAimAdd(...(OK1.srv || [0, 0])); }
// 地上的落點圈：扣＝對面會打到的地方、舉＝球會送到的地方（06 的 vbAimRing 畫）；舉球時另外三個可以選的位置畫小灰圈
function okMark() {
  const on = OK1 && okAiming() && !walk.hold, P = on && OK1.ph, r = OK1 && OK1.pr, k = on ? (r ? r.k : P.act) : ''; let a = null, L = [];
  const C = on ? okCourt() : null;
  if (k === 'spike') { const s = okAim(C, okSw()); a = { tx: s.x, tz: s.z, inside: true, big: 1.5 }; }
  else if (k === 'set') { const at = r && r.b ? r.b.m.position : P, s = okSetSpot(C, at, okSw()); if (s) { a = { tx: s.x, tz: s.z, inside: true, big: 1.5 }; L = vbManualSetSpots(false).filter((q) => q.kind === 'set' && ['4 號位', '3 號位', '2 號位', '後排 6 號位'].includes(q.name) && Math.hypot(q.x - s.x, q.z - s.z) > 0.6); } }
  okSpots(L); return a;
}
function okSpots(L) {
  if (!OK1.spots) { if (!L.length) return; const g = OK1.spots = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1), mat = new THREE.MeshBasicMaterial({ map: vbAimTex(false), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO }); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.scale.setScalar(2); g.add(m); } scene.add(g); }
  OK1.spots.children.forEach((m, i) => { const q = L[i]; m.visible = !!q; if (q) m.position.set(q.x, 0.02, q.z); });
}
// ---- 按下、滑動、放開：按哪顆就做哪個動作，不會換成別的
function okPress(act, auto = false) {
  if (!okOn()) return;
  const P = OK1.ph || okPhase(), C = okCourt(), live = VM.on && VM.phase === 'rally' && VM.ball && balls.includes(VM.ball) && !VM.ball.floorHit ? VM.ball : null;
  const b = P.b || (act === 'set' || (act === 'spike' && P.act !== 'spike') ? live : null), w = okWhen(act, b, C), e = act === 'block' || act === 'serve2' ? P.t : w ? w.t : null;
  const far = act === 'recv' && w && w.tc < 0.7 ? Math.hypot(w.go[0] - walk.x, w.go[1] - walk.z) : 0;
  const r = { k: act, auto, dive: far > 0.8 + OK_RUN * Math.max(0, w ? w.tc - 0.05 : 0) && far < 4, e: auto ? -0.2 : e ?? 0.6, b, sw: null, t0: performance.now(), up: auto, n: 0, c: okCount() };
  if (b && b.mine && performance.now() - b.mineT < 400) return;   // 自己剛碰完那一瞬間又按到：不算
  r.now = act === 'spike' && !w && P.act !== 'spike' && (!b || Math.sign(toLocalOf(C.c, b.m.position.x, b.m.position.z)[0]) !== C.sg);   // 現在沒有球可以扣：照按的馬上跳、馬上揮
  if (act === 'serve2') { r.k = 'srv'; OK1.pr = r; return; }
  if (walk.air || walk.dive || walk.down > 0) return;
  if (act === 'set' && !b) return;
  OK1.pr = r;
  if (act === 'recv') {
    if (walk.setAim) vbManualSetCancel();
    if (r.dive && vbDive()) { OK1.pr = null; return; }
    vbReceive(); if (walk.dive) OK1.pr = null;
  }
  else if (act === 'set') { walk.recv = null; walk.setAim = { back: false, chargingAt: performance.now(), shot: true, ok: true }; pose = 'set'; hands.visible = true; }
}
function okSwipe(dx, dy) { const r = OK1.pr; if (r && r.k === 'srv') { srtPull(r, dx, false); return; }   /* 發球拋出後：左右滑＝轉線 */ if (r) r.sw = Math.hypot(dx, dy) > 22 ? [clamp(dx, -130, 130), clamp(dy, -130, 130)] : null; }
function okRelease() { const r = OK1.pr; if (r) r.up = true; }
function okCancel() { const r = OK1.pr; OK1.pr = null; if (!r) return; if (r.k === 'set' && walk.setAim) vbManualSetCancel(); if (walk.recv && walk.recv.hold) vbReceiveEnd(); if (TOUCH.aim && TOUCH.aim.ok) TOUCH.aim = null; }
// 每格：照按下的時機把動作做完
function okAct() {
  const r = OK1.pr, now = performance.now(); if (!r) { if (TOUCH.aim && TOUCH.aim.ok) TOUCH.aim = null; return; }
  const age = (now - r.t0) / 1000, C = okCourt(), gone = r.b && (!balls.includes(r.b) || r.b.rest > 0.3 || r.b.floorHit);
  if (r.k === 'recv') {   // 手擺著等球，碰到、球過去了、放開又沒球才收
    if (!walk.recv && !walk.dive) { OK1.pr = null; return; }
    if (!r.done && r.b && r.c !== okCount()) { if (walk.recv && walk.recv.hold) vbReceiveEnd(); OK1.pr = null; return; }   // 別人先碰走了
    const R = r.b && !gone ? okRecvAt(r.b) : null; if (r.done ? age > 0.25 && now - (OK1.fb ? OK1.fb.t : 0) > 200 : r.up && age > 0.25 && (!R || R.t < -0.35)) { if (walk.recv && walk.recv.hold) vbReceiveEnd(); OK1.pr = null; }
    return;
  }
  if (r.k === 'set') {
    if (gone || !walk.setAim || age > 2.2 || (r.up && age > 0.6 && !(okWhen('set', r.b, C)?.t < 1)) || r.c !== okCount()) { okCancel(); return; }
    const b = r.b, H = vbManualSetHand(), near = vbOverheadClosest(b.m.position, b.v, H), R = VB_REACH.set * (VB.assist ? 1.2 : 1), t = near.t / VB.ts, d = b.m.position.distanceTo(H);
    pose = 'set'; hands.visible = true;
    if (t <= (VB.dt || 1 / 60) * 0.6 && d <= R) { if (b.mine && now - b.mineT < 400) return; okDoSet(b, r); OK1.pr = null; return; }
    if (b.m.position.y < H.y - 0.35 || (t < 0.12 && near.dmin > R)) { vbManualSetCancel(); r.k = 'recv'; vbReceive(); }   // 手碰不到了：改用下手舉起來，不揮空
    return;
  }
  if (r.k === 'block') {
    if (!r.n) { const P = OK1.ph, t = P && P.act === 'block' ? P.t : null; if (t == null || t <= Math.min(0.1, Math.max(0, r.e) * 0.2) + 0.02) { vbJump('block'); r.n = 1; if (P && P.t != null) okFlash(r.e); } else if (age > 0.45) { vbJump('block'); r.n = 1; } return; }
    if (walk.air && walk.air.block) { if (r.sw) walk.blkAim = clamp(r.sw[0] * 0.006, -0.5, 0.5); } else if (age > 0.3) OK1.pr = null;
    return;
  }
  if (r.k === 'spike') {
    if (gone && !walk.air) { okCancel(); return; }
    if (!walk.air) walk.yaw = walk.yaw + okAng(okNetYaw(C) - walk.yaw) * 0.25;
    const a = okAim(C, okSw()); a.ok = true; TOUCH.aim = a;
    if (r.n === 0 && r.now) { vbJump('attack'); r.n = 1; r.j = now; return; }
    if (r.n === 0 && !r.b && VM.on) { const q = OK1.ph; if (q && q.act === 'spike' && q.b && q.t != null) r.b = q.b; else { if (!q || q.act !== 'spike' || age > 1.2) r.now = true; return; } }   // 隊友還沒舉出來就先按：等他舉好再跳，不會原地白跳
    if (r.n === 0) {   // 按早了先記著，時間到才跳；太晚、球已經低了＝站著打或下手送過網
      const k = r.b ? okSpike(r.b, C, false) : null, y = r.b ? r.b.m.position.y : 9;
      if (!r.b || (k && k.t <= Math.min(0.08, Math.max(0, r.e) * 0.15) + 0.01 && k.t > -0.32)) { vbJump('attack'); r.n = 1; r.j = now; }
      else if (!k || k.t <= -0.32) { if (y > 2.3 + 0.1 * Math.abs(r.b.v.y) && age < 1.6) return;   /* 太晚起跳、球還很高：等它掉到站著搆得到再揮 */ if (y < 2.1) { TOUCH.aim = null; r.k = 'recv'; r.e = -0.25; vbReceive(); } else { r.n = 2; walk.touchAim = { dyaw: a.dyaw, pitch: a.pitch }; vbAttack(false); } }
      else if (age > 1.6) okCancel();
      return;
    }
    if (r.n === 1) { if (walk.air && walk.air.t > 0.16) { const e = Math.abs(r.e), g = e <= OK_GOOD; r.n = 2; vbAttack(false, g ? (okHelped() ? 0.62 : 0.8) : e < 0.25 ? 0.5 : 0.35); okFlash(r.e); } else if (!walk.air && !walk.jumpPrep && now - r.j > 350) okCancel(); return; }
    if (!walk.air && walk.swing && !walk.swing.done && r.b && !gone && r.c === okCount() && r.b.m.position.y < 1.9) { TOUCH.aim = null; walk.touchAim = null; walk.swing = null; r.k = 'recv'; r.e = -0.25; vbReceive(); return; }   // 站著揮沒碰到、球已經低了：改用下手送過網
    if (walk.swing && !walk.swing.done) walk.touchAim = { dyaw: a.dyaw, pitch: a.pitch };
    else { TOUCH.aim = null; walk.touchAim = null; OK1.pr = null; }
    return;
  }
  if (r.k === 'srv') {   // 拋球之後：照按的時機打出去
    const s = walk.jserve; if (!s || s.hit) { OK1.pr = null; return; }
    const left = s.auto ? s.auto.hit - s.t : 0; if (left < 0.25 && !r.n) { r.n = 1; jumpServeHit('jump', Math.abs(r.e) <= OK_GOOD ? 0.8 : Math.abs(r.e) < 0.25 ? 0.5 : 0.3); okFlash(r.e); }
  }
}
// 現在是哪一隊的第幾下（換一下就變）
function okCount() { return !VM.on ? 0 : VM.host ? (VM.touch ? VM.touch.team + '/' + VM.touch.n + '/' + !!VM.touch.serve : '') : String(VM.tc); }
// 圈縮完之後 0.35 秒內，球還沒被碰到：大鍵先不要換（按晚一點點的人按到的還是同一個動作，不會變成亂跳）
function okHold(P) {
  const L = OK1.last, now = performance.now(), n = okCount();
  if (P.t != null && P.b) { OK1.last = { P, at: now, n }; return P; }
  if (!L || L.P.t > 0.2 || now - L.at > 350 || L.n !== n || !balls.includes(L.P.b) || L.P.b.floorHit || L.P.b.mine && now - L.P.b.mineT < 500 || (VM.on && VM.phase !== 'rally') || walk.hold) return P;
  return { ...L.P, t: L.P.t - (now - L.at) / 1000, sub: null };
}
// 每格（updateWalk 一開始）：判斷現在該按什麼、身體面向哪裡
function okStep(dt) {
  if (!okOn()) { if (OK1.pr) OK1.pr = null; OK1.ph = null; OK1.cam = null; return; }
  const C = okCourt(), n = okNetYaw(C), P = OK1.ph = okHold(okPhase()), key = (VM.on ? VM.phase + '|' + JSON.stringify(VM.host ? [VM.touch?.team, VM.touch?.n] : VM.tc) : '') + '|' + (P.b ? balls.indexOf(P.b) : '');
  const ak = (OK1.pr ? OK1.pr.k : P.act) + (walk.hold ? 'h' : ''); if (ak !== OK1.ak) { OK1.ak = ak; if (!walk.air) OK1.av = [0, 0]; }   // 換動作：瞄準歸零
  if (walk.hold && OK1.srv) { const s = okSw(true); okServeAim(s[0], s[1]); }
  if (key !== OK1.key && !(OK1.pr && OK1.pr.k === 'recv')) { OK1.key = key; OK1.autoD = 0; }   // 換一下觸球：幫忙的距離重新算
  if (performance.now() - (OK1.offT || 0) > 1500) OK1.off *= Math.exp(-dt * 1.5);
  OK1.yaw = n + OK1.off;
  const s = walk.jserve; if (s && !s.hit && s.auto && !OK1.pr && s.auto.hit - s.t < -0.03 && walk.air) jumpServeHit('float', 0.25);   // 發球沒按：輕輕打過去，不會掉在地上
  if (!OK1.pr && !walk.air && !walk.dive && !(walk.down > 0) && !walk.hold && !s && P.b && P.go && !P.b.mine && (P.act === 'recv' || P.act === 'set') && P.t < (P.act === 'set' ? -0.1 : 0.04) && P.t > -0.3 && Math.hypot(P.go[0] - walk.x, P.go[1] - walk.z) < 0.75 && !(P.act === 'recv' && okOut(P.b))) okPress(P.act, true);   // 站對了忘記按：自己接、自己舉
  okAct();
  if (okCam() && !walk.hold && !s && !walk.dive && !(walk.down > 0) && !walk.air) {
    let want = n; const near = P.b ? Math.hypot(P.b.m.position.x - walk.x, P.b.m.position.z - walk.z) : 9;
    const k = OK1.pr ? OK1.pr.k : P.act, kb = (OK1.pr && OK1.pr.b) || P.b;   // 照按下去的動作轉身，沒按才照現在該做的
    if (k === 'recv' && kb) want = okRecvYaw(kb); else if (k === 'set' && (P.act === 'set' || kb)) want = okSetYaw(C, P.act === 'set' ? P : kb.m.position); else if (P.act === 'recv' && VM.ball && VM.on) want = n + clamp(okAng(okYawTo(VM.ball.m.position.x, VM.ball.m.position.z) - n), -0.8, 0.8);
    if (near > 0.5) walk.yaw += okAng(want - walk.yaw) * Math.min(1, dt * 9);
    walk.pitch += (0 - walk.pitch) * Math.min(1, dt * 6);
  }
}
// 自動跑位（12-14 使用者：「移動太強了，一直把玩家要動的搶走，一停一下下又搶走」）：
//   這一球只要推過搖桿，就完全聽玩家的，直到下一個人碰到球、而且放開搖桿 1.2 秒以上；完全沒碰搖桿才慢慢幫忙走到落點。不再自己走回站位
//   按下大鍵之後只補最後一小步（1.1 m 內），手才碰得到球
function okGoal() { const P = OK1.ph, r = OK1.pr; if (!P) return null; if (!r || !r.b) return P.go; if (r.done) return null; const w = r.k === P.act ? null : okWhen(r.k, r.b, okCourt()); return w ? w.go : P.go; }
function okMove(mag, dt) {
  const now = performance.now(), g = okGoal(), dx = g ? g[0] - walk.x : 0, dz = g ? g[1] - walk.z : 0, d = Math.hypot(dx, dz);
  if (mag > 0.01) {   // 推著搖桿：往圈的方向推時，最後 2 m 幫忙對準、到圈裡自動煞車；往別的方向推＝完全不管
    OK1.manC = okCount(); OK1.manT = now; if (!g || d > 2) { OK1.inD = null; return null; }
    const v = walk.vel, sp = Math.hypot(v[0], v[1]) || 1, ux = v[0] / sp, uz = v[1] / sp, t = OK1.ph.t;
    if (d < 0.3 && OK1.inD && ux * OK1.inD[0] + uz * OK1.inD[1] > 0.3 && t != null && t < 0.8) return [dx * 6 - v[0], dz * 6 - v[1]];
    const c = d < 0.05 ? 0 : (dx * ux + dz * uz) / d; if (c < 0.55) return null; OK1.inD = [ux, uz];
    const w = clamp((c - 0.55) / 0.3, 0, 1), s2 = Math.min(sp, d * 7 + 0.3); return [((dx / d) * s2 - v[0]) * w, ((dz / d) * s2 - v[1]) * w];
  }
  if (!g) return null; const mine = okCount() === OK1.manC || now - (OK1.manT || 0) < 1200;
  if (d < 0.04 || d > (mine ? (OK1.pr ? 1.1 : 0.45) : 6)) return null;
  const sp = Math.min(OK_RUN, d * 6); OK1.autoD += Math.min(d, sp * dt); return [(dx / d) * sp, (dz / d) * sp];
}
// 地上：該站的位置（外圈縮到貼住＝球到了；綠＝站對了、紅＝會出界不用接）；離太遠時腳邊有箭頭指過去
function okStand() {
  const on = OK1 && okOn() && !RP.on && !walk.hold && !walk.air, P = on && OK1.ph, g = P && P.b && !(OK1.pr && OK1.pr.done) ? okGoal() : null;
  if (!OK1.st) {
    if (!g) return; const mk = (a, b, n) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, n), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; scene.add(m); return m; };
    OK1.st = [mk(0.42, 0.56, 40), mk(0.6, 0.66, 40), mk(0.001, 0.26, 3)];
  }
  const [a, o, w] = OK1.st; a.visible = o.visible = w.visible = !!g; if (!g) return;
  const dx = g[0] - walk.x, dz = g[1] - walk.z, d = Math.hypot(dx, dz), col = P.act === 'recv' && okOut(P.b) ? '#E5484D' : d < 0.45 ? '#3DDC84' : '#FFFFFF';
  a.position.set(g[0], 0.021, g[1]); o.position.set(g[0], 0.021, g[1]); for (const m of OK1.st) m.material.color.set(col);
  o.scale.setScalar(1 + 1.5 * clamp((P.t ?? 1) / 1.2, 0, 1)); w.visible = d > 1.1; if (w.visible) { w.position.set(walk.x + (dx / d) * 0.85, 0.021, walk.z + (dz / d) * 0.85); w.rotation.z = Math.atan2(-dz, dx); }
  if (VB.ringLand) VB.ringLand.visible = VB.ringFar.visible = VB.ringSet.visible = VB.ringPass.visible = false;   // 只留一個圈，不要好幾個疊在一起
}
// ---- 鏡頭：跟在身後 4 公尺多，方向固定朝網子（只有自己拖才轉），不追球、扣球也不換位置；這球會飛很高就慢慢退後一點，頭上的球留在畫面裡
function okCamPlace(dt) {
  const C = okCourt(), b = VM.on && VM.phase === 'rally' && VM.ball && balls.includes(VM.ball) ? VM.ball : null, n = okCount(); let up = 0;
  if (n !== OK1.apN) { OK1.apN = n; OK1.ap = 0; }
  if (b) { const p = b.m.position; OK1.ap = Math.max(OK1.ap || 0, p.y + (b.v.y > 0 ? (b.v.y * b.v.y) / 19.6 : 0)); if (Math.hypot(p.x - walk.x, p.z - walk.z) < 8) up = clamp((OK1.ap - 4) / 3, 0, 1); }
  OK1.sv += (up - OK1.sv) * (1 - Math.exp(-dt * (up > OK1.sv ? 2 : 0.9)));
  const y = OK1.yaw, fx = -Math.sin(y), fz = -Math.cos(y), D = OK_CAM.back + OK_CAM.more * OK1.sv, want = { x: walk.x - fx * D - fz * OK_CAM.side, z: walk.z - fz * D + fx * OK_CAM.side, y: OK_CAM.y + 0.3 * OK1.sv + (walk.air ? walk.air.y * 0.6 : 0) };
  const c = OK1.cam, e = 1 - Math.exp(-dt * 10); if (!c || Math.hypot(c.x - want.x, c.z - want.z) > 5) OK1.cam = want; else for (const q of ['x', 'y', 'z']) c[q] += (want[q] - c[q]) * e;
  const k = OK1.cam; k.lx = k.x + fx * 10; k.lz = k.z + fz * 10; k.ly = k.y - 10 * Math.tan(OK_CAM.down); return k;
}
const OK_CAM = { back: 5.4, more: 1.2, side: 0.5, y: 3.1, down: 0.085, fov: 64 };   // 12-14 使用者：「鏡頭可以在身後然後稍微拉遠一點」
function okFov() { return OK_CAM.fov; }
