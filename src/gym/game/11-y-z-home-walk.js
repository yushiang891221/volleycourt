// ---- 死球換下一球：自己用走的到位置（2027-01-02 使用者「玩家視角更舒服」）
//   以前一格就把人搬到新位置（量了 69 次都是，多半 4 公尺、常常同時轉 30 度以上），中間還有一格鏡頭和人對不上。電腦球員 1-2 起已經用走的（engine/ai.js vmDeadStep）
//   最後站的位置和角度都不變：先照原本的算好（vm2HomeGo、vmPrepServe、vm6GoSpot），人放回原地，差的那一段分成每一格慢慢補；自己走、自己轉的照樣加上去，按了都有反應
//   走到一半按炫技、擊掌：先停，記住要站的地方（HG.g），做完再從那裡走過去；離吹哨不夠久就走快一點，吹哨了、球拋了就直接到
//   最久 2 秒，吹哨（2.5 秒）前一定站好。換邊、重播蓋著、剛進場、教學：照舊直接到，鏡頭那一格一起到
const HG = { on: false, t: 0, T: 0, d: null, v: [0, 0], g: null, s: 0 };   // d＝還差多少 [x, z, 左右, 上下, 手機畫面左右, 手機畫面上下]
const HG_C = { sp: 4.6, turn: 2.4, up: 0.25, down: 0.35, min: 0.6, max: 2, cap: 7 };   // 每秒幾公尺（衝刺是 4.9）、每秒轉多少、起步和停下各幾秒、最短最久、被人擋到時最快補多少
function hgPart(t, T) {   // 走到第 t 秒時走完幾成：起步、等速、停下
  const a = HG_C.up, b = HG_C.down, v = 1 / (T - (a + b) / 2); if (t >= T) return 1;
  return t < a ? v * t * t / (2 * a) : t < T - b ? v * (t - a / 2) : 1 - v * (T - t) ** 2 / (2 * b);
}
const hgCut = (x, z) => !walk.on || !VM.on || !VM.c || RP.on || CLS.on || TEACH || window.VBTutorial?.active || document.hidden || entryCovered() || hlCovered()
  || Math.hypot(walk.x - x, walk.z - z) > 14 || toLocalOf(VM.c, x, z)[0] * toLocalOf(VM.c, walk.x, walk.z)[0] <= 0;   // 最後一項：在網子另一邊
const hgLeft = () => (emoTossed() ? 0 : (VM.host ? VM.whT : (HG.s || performance.now()) + 2500) - performance.now()) / 1000;   // 離吹哨還有幾秒。加入的人 VM.whT 還是上一球的，照換發球的時間算
const hgBusy = () => walk.emote?.keyframes || BONK.on.has(vmMe()) || [...EMO.hi5.values()].some((H) => H.stage !== 'off' && H.members.has(vmMe()));   // 會把人固定住或帶走的動作
function hgFrom(x, z, yaw, pitch, cut) {   // 剛排好新位置；x…pitch＝排之前
  const dx = walk.x - x, dz = walk.z - z, dy = okAng(walk.yaw - yaw), dp = walk.pitch - pitch, l = Math.hypot(dx, dz); if (!dx && !dz && !dy && !dp) return;   // 正在做動作：還沒排
  const pf = pfCam() && PF.live, T = clamp(Math.max(0.3 + l / HG_C.sp, 0.35 + Math.abs(pf ? PF.off : dy) / HG_C.turn), HG_C.min, HG_C.max), L = hgLeft(); HG.on = false; HG.g = null;
  if (cut || hgCut(x, z) || L < HG_C.min || (L < T && l > HG_C.cap * (L - 0.3))) { camera.position.x += dx; camera.position.z += dz; camera.rotation.set(walk.pitch, walk.yaw, 0); return; }
  const body = pf && !pfKeep();   // 手機新視角：身體方向 pfBody 自己會慢慢轉，這裡只管畫面
  HG.d = [dx, dz, body ? 0 : dy, body ? 0 : dp, pf ? -PF.off : 0, pf ? -PF.tilt : 0]; HG.v = [0, 0]; HG.t = 0; HG.on = true;
  HG.T = Math.min(T, L);
  walk.x = x; walk.z = z; if (pf) PF.gy = 0; walk.yaw = yaw; walk.pitch = pitch;
}
function hgBack(cut) { const { x, z, yaw, pitch } = walk; [walk.x, walk.z, walk.yaw, walk.pitch] = HG.g; hgFrom(x, z, yaw, pitch, cut); }   // 動作做完：從現在的地方接著走
function hgStep(dt, vx, vz) {   // updateWalk 每格，自己走完之後
  if (!(dt > 0)) return;
  if (!VM.on || VM.phase === 'rally' || VM.phase === 'over' || RP.on) { HG.on = false; return; }   // 已經開打：不再帶著走
  if (hgBusy()) { const d = HG.d; HG.g ||= [walk.x + d[0], walk.z + d[1], walk.yaw + d[2], walk.pitch + d[3]]; HG.v = [vx, vz]; vbBodyPush(dt, vx, vz); return; }
  if (HG.g) { hgBack(); if (!HG.on) return; }
  const D = HG.d, p0 = hgPart(HG.t, HG.T), k = p0 >= 1 ? 1 : (hgPart(HG.t + dt, HG.T) - p0) / (1 - p0); HG.t += dt;
  let gx = D[0] * k, gz = D[1] * k; const s = Math.hypot(gx, gz) / (HG_C.cap * dt); if (s > 1) { gx /= s; gz /= s; }
  walk.x += gx; walk.z += gz; D[0] -= gx; D[1] -= gz;
  const x = walk.x, z = walk.z; vbBodyPush(dt, vx + gx / dt, vz + gz / dt); walk.knock = null; D[0] += x - walk.x; D[1] += z - walk.z;   // 路上碰到人：繞過去，最後還是站到原本的位置
  PF.px += walk.x - x + gx; PF.pz += walk.z - z + gz; PCR.x += gx; PCR.z += gz;   // 這一段不是搖桿推的：別當成撞牆
  walk.yaw += D[2] * k; walk.pitch += D[3] * k; PF.off += D[4] * k; PF.tilt += D[5] * k; for (let i = 2; i < 6; i++) D[i] *= 1 - k;
  HG.v = [vx + gx / dt, vz + gz / dt];   // 腳照真的速度踏
  walk.x += D[0]; walk.z += D[1]; const ex = walk.x, ez = walk.z; vbServeZone(); D[0] += walk.x - ex; D[1] += walk.z - ez; walk.x -= D[0]; walk.z -= D[1];   // 發球區看的是最後站的地方，不是路上
  if (HG.t >= HG.T && (Math.hypot(D[0], D[1]) < 0.01 || HG.t > HG.T + 0.6)) HG.on = false;
}
const hgWrap = (go) => function (...a) { const { x, z, yaw, pitch } = walk, r = go.apply(this, a); hgFrom(x, z, yaw, pitch); return r; };
vm2HomeGo = hgWrap(vm2HomeGo); vmPrepServe = hgWrap(vmPrepServe); vm6GoSpot = hgWrap(vm6GoSpot);
emoServeGo = ((go) => () => { const r = go(); if (r && HG.on && HG.g) hgBack(true); return r; })(emoServeGo);   // 炫技到一半按發球：動作停、直接站到發球的地方
vm2Home = ((go) => () => { HG.s = VM.on && VM.phase === 'serve' ? HG.s || performance.now() : 0; go(); })(vm2Home);   // 每格：記這一球什麼時候換發球
