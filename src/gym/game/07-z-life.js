// ---------------------------------------------------------------- 沒碰球的人也像真的在打球（12-24）
// 使用者 12-24 選「都要」：1. 對方扣球前，防守的人小跳一下、分腿壓低站穩（防守墊步）
//                        2. 球飛到身後很遠：轉身跑過去，到位再轉回來（轉身追球）
//                        3. 得分、失分後人物自己有小反應
// 只動畫面：每台自己照球和人的位置算，判定、移動速度、連線資料都不變，伺服器（台北）不用換。
//   自己、隊友、對手、電腦、別的真人都走 avDrive（07-net.js），所以都會做；第一人稱看自己時不做（鏡頭會跟著晃）
// 12-24 使用者看過測試站說「上正式站」：四件都開（防守墊步、攔網手不抖、轉身追球、得分失分反應）
const LIFE = { on: !/[?&]nolife\b/.test(location.search), turn: true, react: true,   // 使用者說哪一種不要就把那一種關掉
  air: new Map(), last: [-1e9, -1e9], bt: 9, n: { split: 0, turn: 0, react: 0 } };   // nolife＝拍前後對照用
const SPL = { wait: 0.12, dip: 0.1, hop: 0.2, h: 0.11, hold: 0.8 };   // 對方離地後幾秒開始蹲、蹲多久、離地多久、跳多高（公尺）、壓低站多久
const lifeEase = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
function lifeHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }   // 同一個人、同一分，每台算出來一樣 → 兩邊畫面做一樣的反應
AVP.splDip = { ...AVP.ready, hip: [0.5, 0.5], kn: [0.92, 0.92], hab: [0.12, 0.12], sp: 0.42 };
AVP.splAir = { ...AVP.ready, sh: [[-0.7, 0.34], [-0.7, 0.34]], el: [0.8, 0.8], hip: [0.42, 0.42], kn: [0.62, 0.62], hab: [0.38, 0.38], sp: 0.34 };
AVP.splLow = { ...AVP.ready, sh: [[-0.72, 0.42], [-0.72, 0.42]], el: [0.72, 0.72], hip: [1.1, 1.1], kn: [1.66, 1.66], hab: [0.42, 0.42], sp: 0.66 };
// 反應：[離開始幾秒, 姿勢]；得分三種、失分三種
const RX = (o) => ({ ...AVP.idle, arm: 0, ...o });
const RX_FIST0 = RX({ sh: [[-1.15, 0.2], [-0.1, 0.14]], el: [1.75, 0.45], sp: 0.02 }), RX_FIST1 = RX({ sh: [[-0.35, 0.16], [-0.1, 0.14]], el: [1.95, 0.45], sp: 0.2, hip: [0.2, 0.2], kn: [0.36, 0.36], head: [0.05, 0] });
const RX_UP = RX({ sh: [[-2.72, 0.42], [-2.72, 0.42]], el: [0.3, 0.3], sp: -0.1, head: [-0.15, 0] }), RX_UP1 = RX({ sh: [[-2.5, 0.5], [-2.5, 0.5]], el: [0.75, 0.75], sp: -0.04, head: [-0.1, 0] });
const RX_CL0 = RX({ sh: [[-1.02, 0.12], [-1.02, 0.12]], el: [1.2, 1.2], sp: 0.08 }), RX_CL1 = RX({ sh: [[-1.02, -0.2], [-1.02, -0.2]], el: [1.05, 1.05], sp: 0.08 });
const RX_DOWN = RX({ sh: [[0.02, 0.06], [0.02, 0.06]], el: [0.16, 0.16], sp: 0.24, head: [0.5, 0] });
const RX_KNEE = RX({ sh: [[-0.62, 0.12], [-0.62, 0.12]], el: [0.3, 0.3], hip: [0.62, 0.62], kn: [0.72, 0.72], hab: [0.14, 0.14], sp: 0.78, head: [0.35, 0] });
const RX_SHK = (a) => RX({ sh: [[-0.12, 0.3], [-0.12, 0.3]], el: [0.5, 0.5], sp: 0.1, head: [0.28, a] });
const LIFE_RX = {
  win: [
    [[0, RX_FIST0], [0.16, RX_FIST0], [0.3, RX_FIST1], [0.62, RX_FIST0], [0.76, RX_FIST1], [1.15, RX_FIST1]],
    [[0, RX_UP], [0.5, RX_UP], [0.72, RX_UP1], [0.94, RX_UP], [1.3, RX_UP]],
    [[0, RX_CL0], [0.16, RX_CL1], [0.3, RX_CL0], [0.44, RX_CL1], [0.58, RX_CL0], [0.72, RX_CL1], [0.86, RX_CL0], [1, RX_CL1], [1.14, RX_CL0], [1.28, RX_CL1]],
  ],
  lose: [
    [[0, RX_DOWN], [1.5, RX_DOWN]],
    [[0, RX_KNEE], [1.35, RX_KNEE]],
    [[0, RX_SHK(0)], [0.2, RX_SHK(0.4)], [0.5, RX_SHK(-0.4)], [0.8, RX_SHK(0.32)], [1.1, RX_SHK(0)], [1.3, RX_SHK(0)]],
  ],
};
LIFE.rx = LIFE_RX;
// 人在畫面上的位置（球場座標）。不能用 vmPos：連線時電腦的 a.x、a.z 停在開場那一點，只有本機當主機才會動（12-24 使用者「我沒有看到有湊效」就是這個）
function lifePos(id) { if (id === vmMe()) return vmL(walk.x, walk.z); const av = emoAvOf(id); return av ? vmL(av.g.position.x, av.g.position.z) : null; }
function lifeSplit(team, now, wait) {   // 這一隊沒在網前的人一起墊步
  for (const o of VM.team[team]) { const av = o && emoAvOf(o), w = o && lifePos(o); if (!av || !w || Math.abs(w[0]) < 1.5) continue;
    av._spl = now + (wait + 0.07 * lifeHash(o)) * 1000; }   // 每個人差一點點，不會像機器人同時跳
}
// 每格一次（vmRenderAi 開頭）：看對方有沒有人跳起來要打、球還有多久掉下來、反應該不該停
function lifeTick() {
  if (!LIFE.on || !VM.on) return;
  const now = performance.now(), b = VM.ball && balls.includes(VM.ball) ? VM.ball : null;
  LIFE.stop = emoTossed() || !(VM.phase === 'dead' || VM.phase === 'serve');   // 球拋起來、比賽中：反應一定停
  for (const p2 of NET.peers.values()) if (p2.av) p2.av._lfp = p2;   // 別的真人：轉身追球在 lifePose 裡轉（netTick 會打包進伺服器核心，不在那裡接）
  LIFE.bt = 9; LIFE.bs = 0;
  const ph0 = LIFE.ph; LIFE.ph = VM.phase; if (ph0 === 'serve' && VM.phase === 'rally') { const t = vmTeamOf(VM.srvId); if (t >= 0) { LIFE.last[t] = now; lifeSplit(1 - t, now, 0); } }   // 對方把球發出來那一刻，接發球的人也墊一下
  if (VM.phase !== 'rally' || !b) { LIFE.air.clear(); return; }
  const B = vmBallL(b), h = B.y - 1.1, d = B.vy * B.vy + 2 * B.g * h; if (d >= 0 && B.g > 0) LIFE.bt = Math.max(0, (B.vy + Math.sqrt(d)) / B.g) / (VB.ts || 1);
  { const tb = LIFE.bt * (VB.ts || 1), x = B.x + B.vx * tb; LIFE.bs = Math.sign(x); [LIFE.lx, LIFE.lz] = vmW(x, B.z + B.vz * tb); }   // 球會掉在哪（場地座標）
  for (const t of [0, 1]) for (const id of VM.team[t]) {
    if (!id) continue;
    const a = VM.ai.get(id), p2 = a ? null : NET.peers.get(id), me = id === vmMe();
    const up = me ? !!walk.air && !walk.air.block && !walk.setAim && !walk.setQ : a ? a.y > 0.05 && [4, 5, 29, 30].includes(a.pose) : !!p2 && p2.y > 0.05 && [4, 5, 29, 30].includes(p2.pose);
    const was = LIFE.air.get(id); LIFE.air.set(id, up); if (!up || was) continue;
    const q = lifePos(id), sd = vmSide(t); if (!q || B.x * sd < -0.3 || Math.hypot(B.x - q[0], B.z - q[1]) > 2.6 || B.y < 2 || now - LIFE.last[t] < 900) continue;   // 球要在他那邊、在他附近的高處
    LIFE.last[t] = now; lifeSplit(1 - t, now, SPL.wait);
  }
}
// 練習模式（12-24 使用者「練習模式接扣的時候沒有這件事」）：只有自己一個人守，第三人稱看得到
//   接扣：網前的人 0.95 秒後扣到球 → 算好在扣到那一刻落地；接發球、教學：球被打過來那一刻做
function lifeSolo(av) {
  if (!LIFE.on || VM.on || !walk.on) return; const now = performance.now(), d = TUT_COACH.drill, b = d && d.mode === 'defense' && d.strike ? TUT_COACH.ball : null;
  if (b && LIFE.sb !== b) { LIFE.sb = b; av._spl = now + (0.95 - SPL.dip - SPL.hop) * 1000; LIFE.sAt = now + 1600; }
  for (const q of balls) { const h = Math.hypot(q.v.x, q.v.z), h0 = q._lh ?? h; q._lh = h; if (h < 9 || h - h0 < 4 || now < (LIFE.sAt || 0)) continue;
    const dx = walk.x - q.m.position.x, dz = walk.z - q.m.position.z, r = Math.hypot(dx, dz); if (r > 3.5 && dx * q.v.x + dz * q.v.z > 0.8 * r * h) { av._spl = now; LIFE.sAt = now + 1000; } }
}
// 得分後約 0.9 秒畫面就換成精華，所以一得分馬上做
// 得分那一刻（09-replay.js hlOnPoint：主機和加入的人都會跑到）
function lifeOnPoint(win, by) {
  if (!LIFE.on || !LIFE.react || !VM.on || VM.phase === 'over') return;
  const now = performance.now(), key = `${VM.setNo || 1}:${(VM.sc[0] | 0) + (VM.sc[1] | 0)}`;
  for (const t of [0, 1]) for (const id of VM.team[t]) {
    const av = id && emoAvOf(id); if (!av) continue; av._spl = null;
    const r = lifeHash(`${id}|${key}`), r2 = lifeHash(`${key}|${id}`); if (id !== by && r2 < 0.3) { av._rx = null; continue; }   // 三成的人不做：不會每一分全場都一樣
    av._rx = { K: LIFE_RX[t === win ? 'win' : 'lose'][id === by ? (r < 0.5 ? 0 : 1) : Math.min(2, Math.floor(r * 3))], t0: now + 40 + r2 * 160, me: id === vmMe() || !VM.ai.has(id) }; LIFE.n.react++;
  }
}
// avDrive 選好姿勢之後：本來只是站著（或預備）的人才換；有在做別的動作一律不動
function lifePose(av, P, sp, air) {
  const now = performance.now(); av._hop = Math.max(0, (av._hop || 0) - 1.6 * Math.min(0.1, (now - (av._hopT || now)) / 1000)); av._hopT = now;   // 27-01-01 小跳到一半起跑、按接球：以前高度一格歸零，人往下掉 → 0.07 秒內落地，起跑不等
  if (av._lfp && VM.on) { const q = av._lfp, dt = Math.min(0.1, (now - (av._lft || now)) / 1000); av._lft = now; if (q.av === av) lifeFace(av, dt, q.vx || 0, q.vz || 0, !!q.keyPose || !!av.fall || air || q.pose !== 0, vmTeamOf(q.id)); }
  if (LIFE.ready) P = LIFE.ready(av, P, sp, air);   // 12-29 樣板一球（07-z-ready.js）；開關關著＝沒有這個
  if (!av._spl && !av._rx) return P;
  const idle = (P === AVP.idle || P === AVP.ready || P.rest) && !air && !av.fall && av.realSeat == null && !(av === TP.av && FPBODY.act);
  if (av._rx) {
    const X = av._rx, t = (now - X.t0) / 1000, K = X.K, end = K[K.length - 1][0];
    if (LIFE.stop || !idle || t > end + 0.35 || (t > 0 && sp > (X.me ? 0.6 : 2.4))) av._rx = null;   // 真人一移動就停；電腦慢慢走回位置時手可以繼續
    else if (t > 0) { let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = a === b ? 1 : (t - a[0]) / (b[0] - a[0]);
      return { ...avMix(P, avMix(a[1], b[1], lifeEase(u)), lifeEase(t / 0.16) * (1 - lifeEase((t - end) / 0.35))), kf: 1 }; }
  }
  if (av._spl) {
    const t = (now - av._spl) / 1000, t1 = SPL.dip, t2 = t1 + SPL.hop, t3 = t2 + SPL.hold;
    if ((VM.on && VM.phase !== 'rally') || !idle || t > t3 + 0.25 || sp > (t < t2 ? 2.4 : 1.5)) { av._spl = null; return P; }   // 要跑就馬上跑
    if (t <= 0) return P;
    if (t < t1) return { ...avMix(P, AVP.splDip, lifeEase(t / t1)), kf: 1 };
    if (t < t2) { const u = (t - t1) / SPL.hop; av._hop = SPL.h * 4 * u * (1 - u); if (!av._splN || av._splN !== av._spl) { av._splN = av._spl; LIFE.n.split++; } return { ...avMix(AVP.splDip, AVP.splAir, lifeEase(u * 1.4)), kf: 1 }; }
    return { ...avMix(avMix(AVP.splAir, AVP.splLow, lifeEase((t - t2) / 0.12)), P, lifeEase((t - t3) / 0.25)), kf: 1 };
  }
  return P;
}
// 轉身追球：往身後跑很快、球還要一陣子才掉下來 → 身體轉到跑的方向；快到了（球 0.5 秒內到）、慢下來、要做動作就轉回來。回傳要轉多少（弧度）
function lifeTurn(av, ry, vx, vz, busy, team) {
  if (!LIFE.on || !LIFE.turn || !VM.on || VM.phase !== 'rally' || busy) { av._chs = 0; return 0; }
  const sp = Math.hypot(vx, vz), rel = Math.atan2(Math.sin(Math.atan2(vx, vz) - ry), Math.cos(Math.atan2(vx, vz) - ry)), now = performance.now(), on = av._chs > 0 && now > av._chs;
  const gx = LIFE.lx - av.g.position.x, gz = LIFE.lz - av.g.position.z, gd = Math.hypot(gx, gz);   // 球離他還多遠；要真的往那裡跑（隊友補位、小碎步不轉）
  const ok = gd > (on ? 0.9 : 2.5) && (gx * vx + gz * vz) > gd * sp * (on ? 0.5 : 0.8) && LIFE.bs === vmSide(team) && LIFE.bt > (on ? 0.5 : 0.75) && sp > (on ? 1.8 : 2.6) && Math.abs(rel) > (on ? 1.2 : 1.9);
  if (!ok) { av._chs = 0; return 0; }
  if (!av._chs) av._chs = now + 150;   // 連續往後跑 0.15 秒才轉，免得抖
  if (now <= av._chs) return 0;
  if (av._chn !== av._chs) { av._chn = av._chs; LIFE.n.turn++; }
  return rel;
}
// 自己（第三人稱）、別的真人：方向每格都重設，所以轉的量自己記著慢慢轉
function lifeFace(av, dt, vx, vz, busy, team) {
  const w = lifeTurn(av, av.g.rotation.y, vx, vz, busy, team); let d = w - (av._chT || 0); d = Math.atan2(Math.sin(d), Math.cos(d));
  av._chT = (av._chT || 0) + d * Math.min(1, dt * 9); if (Math.abs(av._chT) < 1e-3 && !w) av._chT = 0; av._chT = Math.atan2(Math.sin(av._chT), Math.cos(av._chT));
  av.g.rotation.y += av._chT;
}
