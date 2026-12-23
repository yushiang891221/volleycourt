// 比賽載入畫面（2 對 2）：照宣傳片「2 對 2」那一格的做法——真的 3D 角色擺姿勢、透明背景畫出來，再貼上米白貼紙邊＋硬陰影，
// 疊在海報風的底圖（左橘紅、右青綠、斜切中線、網點、大大的 2V2 空心字）上。名條放在大腿～膝蓋的高度，跟著每個人的位置。
// 用法：const ml = await mountMatchLoading(容器, { title, sub, teams: [[球員, 球員], [球員, 球員]] })；ml.progress(0~100, '文字')；ml.destroy()
//   球員＝{ name, title, tier, rating, look（外觀代碼）, me（是不是自己）, bot }
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decodeLook } from './avatar-toy.js';
import { makePlayer, syncReal, realReadyOf, preloadReal } from './avatar-real.js';
import { teamKit, readWornJersey } from './appearance.js';
import { AVP } from './emote-keys.js';
import { emoteDrive } from './lobby-court.js';
import { loadBallTextures, makeBallMaterial } from './ball-look.js';
import { safeRenderer } from './gl-safe.js';
import { devIcon, devKind } from './device-icon.js';   // 12-18 名條旁邊的裝置小圖示

const CSS = `
.ml{position:absolute;inset:0;overflow:hidden;background:#101723;color:#FFF4DF;font-family:'Noto Sans TC','Microsoft JhengHei',sans-serif;user-select:none}
.ml-bg{position:absolute;inset:0}
.ml-left{background:#D8583A;clip-path:polygon(0 0,calc(50% - 4vw + 13vh + .5vh) 0,calc(50% - 4vw + .5vh) 100%,0 100%)}
/* 進場：橘色從左、綠色從右衝進來，在中線撞在一起（0.5 秒）→ 回彈分開一點 → 再貼回去；撞到時閃一下、整個畫面輕震 */
.ml-left{animation:ml-bg-l .95s both}.ml-right{animation:ml-bg-r .95s both}
@keyframes ml-bg-l{0%{transform:translateX(-100%);animation-timing-function:cubic-bezier(.55,0,1,.6)}52%{transform:translateX(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}66%{transform:translateX(-6%);animation-timing-function:cubic-bezier(.6,0,1,.6)}80%{transform:translateX(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}89%{transform:translateX(-1.5%);animation-timing-function:ease-in}100%{transform:translateX(0)}}
@keyframes ml-bg-r{0%{transform:translateX(100%);animation-timing-function:cubic-bezier(.55,0,1,.6)}52%{transform:translateX(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}66%{transform:translateX(6%);animation-timing-function:cubic-bezier(.6,0,1,.6)}80%{transform:translateX(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}89%{transform:translateX(1.5%);animation-timing-function:ease-in}100%{transform:translateX(0)}}
.ml-cut{animation:ml-cut .95s both}
@keyframes ml-cut{0%,78%{opacity:0;transform:scaleY(0)}100%{opacity:1;transform:scaleY(1)}}
.ml-flash{position:absolute;left:50%;top:50%;width:150vh;height:150vh;margin:-75vh 0 0 -75vh;border-radius:50%;background:radial-gradient(circle,#FFF4DF 0 6%,rgba(255,244,223,.65) 14%,transparent 45%);pointer-events:none;z-index:1;animation:ml-flash .95s both}
@keyframes ml-flash{0%,50%{opacity:0;transform:scale(.2)}55%{opacity:1;transform:scale(.6)}80%,100%{opacity:0;transform:scale(1.3)}}
.ml-fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:.75;animation:ml-fx .6s .5s both}@keyframes ml-fx{from{opacity:0}}
.ml-strips{position:absolute;inset:0;width:100%;height:100%}
.ml.six .ml-left{clip-path:polygon(0 0,100% 0,100% calc(50% - 2vh + .5vh),0 calc(50% + 2vh + .5vh));animation-name:ml-bg-t}
.ml.six .ml-right{clip-path:polygon(0 calc(50% + 2vh),100% calc(50% - 2vh),100% 100%,0 100%);animation-name:ml-bg-b}
.ml.six .ml-head{display:none}.ml.six .ml-title{font-size:min(9vh,5vw)}
.ml.six .ml-cut{display:none}
.ml.six .ml-load{left:50%;bottom:auto;top:50%;transform:translate(-50%,-50%) rotate(-1.8deg) skewX(-8deg);grid-template-columns:auto auto min(17vw,30vh);padding:.5vh 1.4vh;gap:.2vh 1.2vh}   /* 6 對 6：「6 VS 6」＋進度條合成扁扁一塊，放在正中間的分隔線上（上面只蓋到上排膝蓋） */
.ml-vs{display:none}.ml.six .ml-vs{display:block;grid-row:1/3;padding-right:1.2vh;border-right:2px solid rgba(255,244,223,.5);font:400 min(4.6vh,2.8vw)/1 Anton,sans-serif;color:#FFF4DF;text-shadow:.25vh .25vh 0 #D8583A;white-space:nowrap}
.ml.six .ml-pct{font-size:min(4vh,2.6vw)}.ml.six .ml-track{height:max(8px,1.3vh)}
.ml.solo .ml-head{left:auto;right:max(5vw,env(safe-area-inset-right));top:18vh;transform:none;text-align:right;display:grid;justify-items:end}
.ml.solo .ml-title{font-size:min(15vh,8.4vw);line-height:1.05;transform-origin:right bottom!important}
.ml.solo .ml-sub{margin-top:2.4vh;font-size:min(3.4vh,2.1vw);padding:.8vh 2vh .9vh}
.ml.solo .ml-sub b{font:400 1.15em/1 Anton,sans-serif;color:#FFB81C;letter-spacing:.06em;margin-left:.8vh}
.ml-tip{display:none}.ml.solo .ml-tip{display:block;max-width:min(46vw,80vh);margin:2vh 0 0;font:900 min(2.2vh,1.4vw)/1.5 'Noto Sans TC',sans-serif;color:#FFF4DF;text-shadow:.2vh .2vh 0 #101723;animation:ml-wipe .35s .45s ease-out both}
.ml.solo .ml-tip:empty{display:none}
/* 12-23 操作提示：一次一句、4 秒換、淡入淡出。使用者「放在場地已就緒那個位置，場地已就緒就不用寫了」→ 就放進度條下面那一行，載入步驟的字不寫（--tw＝那一格的寬度，放得下最長的一句，換句時框不會忽大忽小） */
.ml.tips{--tf:max(12px,min(2vh,1.35vw));--tw:calc(var(--tf)*15.6)}
.ml.tips.tips .ml-stage{max-width:none;font:900 var(--tf)/1.3 'Noto Sans TC',sans-serif;letter-spacing:0;transition:opacity .3s}.ml-stage.off{opacity:0}
.ml.tips .ml-load{grid-template-columns:auto minmax(max(var(--tw),min(15vw,27vh)),max-content)}
.ml.solo.tips .ml-load{grid-template-columns:auto minmax(max(var(--tw),min(26vw,46vh)),max-content)}
.ml.six.tips .ml-load{grid-template-columns:auto auto minmax(max(var(--tw),min(17vw,30vh)),max-content)}
.ml.six.tips .ml-load{padding:.3vh 1.4vh}.ml.six.tips .ml-stage{line-height:1.15}
@media (max-height:480px){.ml.tips:not(.solo){--tf:11px}.ml.tips:not(.solo) .ml-stage{line-height:1.15}.ml.tips.tips:not(.solo) .ml-load{padding:1px 1.4vh;gap:1px 1.4vh}.ml.tips:not(.solo) .ml-track{height:8px;box-sizing:border-box}.ml.tips:not(.solo):not(.six) .ml-load{bottom:max(.8vh,env(safe-area-inset-bottom))}}   /* 手機橫的：框做薄，不多蓋到名條 */
.ml.solo .ml-tip{white-space:normal;font-size:max(12px,min(2.2vh,1.4vw))}
.ml.solo .ml-load{left:auto;right:max(5vw,env(safe-area-inset-right));transform:skewX(-8deg);grid-template-columns:auto min(26vw,46vh)}
.ml.solo .ml-stage{max-width:min(26vw,46vh)}
@keyframes ml-cut6{0%,78%{opacity:0;transform:scaleX(0)}100%{opacity:1;transform:scaleX(1)}}
@keyframes ml-bg-t{0%{transform:translateY(-100%);animation-timing-function:cubic-bezier(.55,0,1,.6)}52%{transform:translateY(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}66%{transform:translateY(-8%);animation-timing-function:cubic-bezier(.6,0,1,.6)}80%{transform:translateY(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}89%{transform:translateY(-2%);animation-timing-function:ease-in}100%{transform:translateY(0)}}
@keyframes ml-bg-b{0%{transform:translateY(100%);animation-timing-function:cubic-bezier(.55,0,1,.6)}52%{transform:translateY(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}66%{transform:translateY(8%);animation-timing-function:cubic-bezier(.6,0,1,.6)}80%{transform:translateY(0);animation-timing-function:cubic-bezier(0,.6,.4,1)}89%{transform:translateY(2%);animation-timing-function:ease-in}100%{transform:translateY(0)}}
.ml.six .ml-team.home{animation-name:ml-in-t}.ml.six .ml-team.away{animation-name:ml-in-b}
@keyframes ml-in-t{from{transform:translateY(-40%);opacity:0}to{transform:none;opacity:1}}
@keyframes ml-in-b{from{transform:translateY(40%);opacity:0}to{transform:none;opacity:1}}
.ml.six .ml-plate{min-width:0;padding:.5vh .9vh .6vh .9vh;gap:0}.ml.six .ml-plate b{font-size:min(1.9vh,1.2vw)}.ml.six .ml-plate > span{display:none}.ml.six .ml-plate em{font-size:min(1.4vh,.95vw);margin-top:.25vh}.ml.six .ml-plate em i{font-size:min(1.5vh,1vw)}.ml.six .ml-you{font-size:min(1.3vh,.9vw);margin-left:.5vh}
.ml-shake{animation:ml-shake .95s both}
@keyframes ml-shake{0%,51%,72%,100%{transform:none}54%{transform:translate(-.7vh,.5vh)}58%{transform:translate(.6vh,-.6vh)}62%{transform:translate(-.4vh,.3vh)}67%{transform:translate(.2vh,-.2vh)}}

.ml-dots{position:absolute;inset:0;background:radial-gradient(circle,var(--dot) 0 34%,transparent 36%) 0 0/22px 22px}
.ml-left .ml-dots{--dot:#B9432A;-webkit-mask:linear-gradient(200deg,#000 0,transparent 55%);mask:linear-gradient(200deg,#000 0,transparent 55%)}
.ml-right{position:absolute;inset:0;background:#1E9489;clip-path:polygon(calc(50% - 4vw + 13vh) 0,100% 0,100% 100%,calc(50% - 4vw) 100%)}
.ml-right .ml-dots{--dot:#14736B;-webkit-mask:linear-gradient(20deg,transparent 40%,#000 100%);mask:linear-gradient(20deg,transparent 40%,#000 100%)}
.ml-cut{position:absolute;inset:0;background:#FFF4DF;clip-path:polygon(calc(50% - 4vw + 13vh - .9vh) 0,calc(50% - 4vw + 13vh + .3vh) 0,calc(50% - 4vw + .3vh) 100%,calc(50% - 4vw - .9vh) 100%)}
.ml-team{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ml:not(.go) .ml-team,.ml:not(.go) .ml-plate{animation-play-state:paused!important}
.ml-team.home{animation:ml-in-l .55s cubic-bezier(.2,1.4,.4,1) var(--td,.85s) both}
.ml-team.away{animation:ml-in-r .55s cubic-bezier(.2,1.4,.4,1) calc(var(--td,.85s) + .12s) both}
@keyframes ml-in-l{from{transform:translateX(-45%);opacity:0}to{transform:none;opacity:1}}
@keyframes ml-in-r{from{transform:translateX(45%);opacity:0}to{transform:none;opacity:1}}
.ml-head{position:absolute;left:50%;top:max(2.5vh,env(safe-area-inset-top));z-index:3;transform:translateX(-50%);text-align:center;white-space:nowrap}
.ml-title{margin:0;font:400 min(10vh,5.6vw)/1 Anton,'Noto Sans TC',sans-serif;transform-origin:center bottom!important;color:#FFF4DF;transform:skewX(-6deg);transform-origin:left bottom;letter-spacing:.02em;
  text-shadow:1px 1px 0 #101723,2px 2px 0 #101723,3px 3px 0 #101723,4px 4px 0 #101723,5px 5px 0 #101723,6px 6px 0 #101723,7px 7px 0 #101723,8px 8px 0 #101723;animation:ml-pop .4s cubic-bezier(.2,1.6,.4,1) .75s both}
.ml-sub[hidden]{display:none}.ml-sub{display:inline-block;margin-top:1.6vh;padding:.7vh 1.6vh .8vh;background:#101723;color:#FFF4DF;font:900 min(3.6vh,2.3vw)/1.2 'Noto Sans TC',sans-serif;clip-path:polygon(1.2vh 0,100% 0,calc(100% - 1.2vh) 100%,0 100%);animation:ml-wipe .35s .25s ease-out both}
@keyframes ml-pop{from{transform:skewX(-6deg) scale(.6);opacity:0}}
@keyframes ml-wipe{from{clip-path:polygon(1.2vh 0,1.2vh 0,0 100%,0 100%)}}
.ml-plates{position:absolute;inset:0;z-index:2;pointer-events:none}
.ml-plate{position:absolute;transform:translate(-50%,-50%);display:grid;grid-template-columns:auto auto;align-items:center;gap:0 .9vh;min-width:min(19vh,15vw);max-width:min(30vh,21vw);padding:.8vh 1.5vh .9vh 1.2vh;
  background:#101723;border:max(2px,.3vh) solid #FFF4DF;box-shadow:.7vh .8vh 0 rgba(16,23,35,.45);clip-path:polygon(1vh 0,100% 0,calc(100% - 1vh) 100%,0 100%);opacity:0;animation:ml-plate .35s cubic-bezier(.2,1.5,.4,1) forwards}
.ml-plate::before{content:'';position:absolute;left:0;top:0;bottom:0;width:1vh;background:var(--team)}
.ml-plate.home{--team:#F28A3D}.ml-plate.away{--team:#22C3B2}
.ml-plate b{grid-column:1/3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-left:.6vh;font:900 min(3vh,2vw)/1.25 'Noto Sans TC',sans-serif;color:#FFF4DF}
.ml-plate span{grid-column:1/3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-left:.6vh;font:700 min(1.8vh,1.25vw)/1.35 'Noto Sans TC',sans-serif;color:var(--team)}
.ml-plate em{grid-column:1/3;justify-self:start;margin:.4vh 0 0 .6vh;padding:.15vh .9vh;background:#FFB81C;color:#101723;font:900 min(1.7vh,1.15vw)/1.3 'Noto Sans TC',sans-serif;font-style:normal;white-space:nowrap}
.ml-plate em i{font:400 min(1.9vh,1.3vw)/1 Anton,sans-serif;font-style:normal;margin-left:.6vh;letter-spacing:.03em}
.ml-plate.me{border-color:#FFB81C}
.ml-plate{box-sizing:border-box;width:min(24vh,17vw);min-width:0;max-width:none}.ml.six .ml-plate{width:min(17vh,11vw)}   /* 2026-12-06 使用者：名條固定長度（字少也不縮短），比以前長一點 */
.ml-you{display:inline-block;vertical-align:.25em;margin-left:.8vh;padding:0 .7vh;background:#FFB81C;color:#101723;font:400 min(1.6vh,1.1vw)/1.45 Anton,sans-serif;letter-spacing:.08em}   /* 使用者 12-05：YOU 正正地放在名字旁邊 */
@keyframes ml-plate{from{opacity:0;transform:translate(-50%,-20%) scale(.7)}to{opacity:1;transform:translate(-50%,-50%)}}
.ml-load{position:absolute;left:50%;bottom:max(2.2vh,env(safe-area-inset-bottom));z-index:3;transform:translateX(-50%) skewX(-8deg);display:grid;grid-template-columns:auto min(15vw,27vh);grid-template-rows:auto auto;align-items:center;gap:.4vh 1.6vh;padding:.8vh 1.6vh;background:#101723;border:max(2px,.3vh) solid #FFF4DF;box-shadow:.7vh .8vh 0 rgba(16,23,35,.45)}
.ml-pct{grid-row:1/3;font:400 min(5vh,3.2vw)/.9 Anton,sans-serif;color:#FFF4DF;text-shadow:.3vh .3vh 0 #D8583A;white-space:nowrap}
.ml-pct small{font:inherit;font-size:.55em;color:#FFB81C}
.ml-track{height:max(10px,1.7vh);background:#22314d;border:2px solid #FFF4DF;overflow:hidden}
.ml-track i{display:block;height:100%;width:0;background:linear-gradient(90deg,#FFB81C,#D8583A);transition:width .15s linear}
.ml-stage{margin:0;max-width:min(15vw,27vh);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 min(1.6vh,1.1vw)/1.2 'Noto Sans TC',sans-serif;color:#FFF4DF;letter-spacing:.04em}
`;

// 姿勢：先用遊戲的全身姿勢（AVP 格式）擺腿和上身，再用方向直接擺手臂（人物自己的座標：+x 左手邊、+y 上、+z 前）
// arms[0]＝右手、arms[1]＝左手；inner＝靠畫面中線那隻手（左隊是左手…因為左隊面向右邊，靠中間的是左手）
const BASE = { ...AVP.idle, hip: [0.04, 0.04], kn: [0.08, 0.08], hab: [0.1, 0.1], sp: 0, head: [0, 0] };
export const POSES = {
  wave: { body: BASE, arms: { outer: [[-0.3, 0.95, 0.05], [-0.05, 1, 0.12]], inner: [[0.2, -0.85, 0.48], [-0.35, -0.05, 0.94]] }, head: [0, 0] },   // 外側的手舉高打招呼、另一手在腰前（不朝對手，免得像跟對面擊掌）
  hips: { body: { ...BASE, hab: [0.16, 0.16] }, arms: { inner: [[0.62, -0.77, -0.12], [-0.62, -0.74, 0.25]], outer: [[-0.62, -0.77, -0.12], [0.62, -0.74, 0.25]] }, head: [-0.05, 0.15] },   // 雙手叉腰
  fist: { body: { ...BASE, hab: [0.14, 0.14] }, arms: { outer: [[-0.78, 0.55, 0.15], [0.05, 0.98, 0.18]], inner: [[0.1, -0.97, 0.2], [-0.05, -0.9, 0.4]] }, head: [0, 0] },   // 外側的手握拳舉起
  cross: { body: { ...BASE, hab: [0.12, 0.12] }, arms: { right: [[-0.2, -0.93, 0.3], [0.96, 0.12, 0.25]], left: [[0.2, -0.9, 0.38], [-0.96, 0.18, 0.18]] }, head: [-0.08, 0.2] },   // 雙手抱胸
  ball: { body: BASE, arms: { right: [[-0.2, -0.93, 0.3], [0.2, -0.12, 0.97]], left: [[0.2, -0.93, 0.3], [-0.2, -0.12, 0.97]] }, ball: true, head: [0.05, 0.12] },   // 雙手在肚子前抱著球
  ready: { body: { ...AVP.ready, sp: 0.38, hip: [0.6, 0.6], kn: [0.95, 0.95] }, head: [-0.35, 0] },   // 接球準備姿勢
};
// 6 對 6：照宣傳片那一格，用遊戲裡真的排球動作；y＝跳起來多高
Object.assign(POSES, {
  block: { body: AVP.block, y: 0.18 }, spike: { body: AVP.spikeHit, y: 0.25 }, set: { body: AVP.setPush }, bump: { body: AVP.bump },
  air: { body: AVP.airUp, y: 0.28 }, takeoff: { body: AVP.takeoff, y: 0.22 }, blockReady: { body: AVP.blockReady },
});
Object.assign(POSES, {
  flex: { body: { ...BASE, hab: [0.14, 0.14] }, arms: { outer: [[-0.95, 0.28, 0.1], [0.05, 0.99, 0.12]], inner: [[0.95, 0.28, 0.1], [-0.05, 0.99, 0.12]] }, head: [0, 0] },   // 雙手比肌肉
  point: { body: BASE, arms: { outer: [[-0.15, -0.15, 0.98], [-0.05, 0.08, 1]], inner: [[0.62, -0.77, -0.12], [-0.62, -0.74, 0.25]] }, head: [0, 0] },   // 外側的手指著鏡頭、另一手叉腰
});
const SIX_POSES = [['wave', 'hips', 'ball', 'cross', 'flex', 'fist'], ['cross', 'fist', 'flex', 'hips', 'ball', 'wave']];   // 由左到右；使用者 12-05：6 對 6 也擺 pose，不要排球動作
const SIX_POS = ['OH', 'MB', 'S', 'L', 'OP', 'OH'];   // 斜條上的位置縮寫（沒給 pos 時照順序）
// 斜條顏色：我方橘紅系、對手青綠藍系（跟宣傳片一樣每條不同色，但守住隊伍色）
const STRIP = [['#D8583A', '#F28A3D', '#B9432A', '#E9733B', '#C8492F', '#F29A45'], ['#1E9489', '#14736B', '#22A99B', '#1D6FA0', '#0E8981', '#2AB3A4']];
const POSE_ORDER = [['hips', 'ball'], ['cross', 'wave']];   /* k=0 靠中間、k=1 外側 */   // [隊伍][第幾個人＝0 靠中間、1 外側] 預設的姿勢

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const wpos = (o) => o.getWorldPosition(new THREE.Vector3());
// 照方向擺一段手臂：up＝上臂方向、lo＝前臂方向（父骨頭的座標）
const AX = v3(), AY = v3(), AZ = v3(), AM = new THREE.Matrix4();
function setArm(joint, hinge, up, lo) {
  const u = v3(...up).normalize(), l = v3(...lo).normalize(), c = THREE.MathUtils.clamp(u.dot(l), -1, 1);
  AY.copy(u).negate(); AZ.copy(l).addScaledVector(u, -c); if (AZ.lengthSq() < 1e-6) AZ.set(0, 0, 1); AZ.normalize();
  AX.crossVectors(AY, AZ); joint.quaternion.setFromRotationMatrix(AM.makeBasis(AX, AY, AZ)); hinge.rotation.set(-Math.acos(c), 0, 0);
}
function pose(av, key, side) {   // side：1＝左隊（面向右）、-1＝右隊（面向左，左右鏡像）
  const P = POSES[key] || POSES.wave, m = side;
  const body = m > 0 ? P.body : { ...P.body, sh: [P.body.sh[1], P.body.sh[0]], el: [P.body.el[1], P.body.el[0]], hip: [P.body.hip[1], P.body.hip[0]], kn: [P.body.kn[1], P.body.kn[0]], tw: -(P.body.tw || 0) };
  emoteDrive(av, { ...body, head: [P.head?.[0] || 0, (P.head?.[1] || 0) * m] });
  if (!P.arms) return;
  const mir = (d) => [d[0] * m, d[1], d[2]];
  // inner/outer：左隊（m=1）靠中間的是左手 arms[1]；右隊鏡像
  const A = P.arms, pairs = [];
  if (A.inner) { pairs.push([m > 0 ? 1 : 0, A.inner]); pairs.push([m > 0 ? 0 : 1, A.outer]); }
  else { pairs.push([m > 0 ? 0 : 1, A.right]); pairs.push([m > 0 ? 1 : 0, A.left]); }
  for (const [i, [up, lo]] of pairs) {
    // 方向寫的是「右手在 -x」的座標；鏡像時 x 反過來
    setArm(av.arms[i], av.elbows[i], mir(up), mir(lo));
  }
}

// ---- 背景特效（熱血）：兩邊底部燒著卡通平面火焰（左橘紅黃、右青綠）、火星往上飄、撞擊那一下從中間爆出速度線
// 半解析度、每秒約 30 格；中線跟背景一樣斜（上面 50%−4vw+13vh、下面 50%−4vw），火只燒在自己那半邊
const FIRE = [['#C64C31', '#E0663F', '#E87A48', '#F0A15A'], ['#17837A', '#21A193', '#2BAF9F', '#5CC4B4']];   /* 低調版（使用者 12-05：火不要那麼明顯）：跟背景同色系、只深淺一點 */
function startFx(cv, t0, six = false) {
  const c = cv.getContext('2d'), K = 0.5; let raf = 0, last = 0, W = 0, H = 0, sparks = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const midX = (y) => { const vw = W / 100 / K * K, vh = H / 100; return W / 2 - 4 * vw + 13 * vh * (1 - y / H); };
  const side = (t) => { c.beginPath(); if (t === 0) { c.moveTo(0, 0); c.lineTo(midX(0), 0); c.lineTo(midX(H), H); c.lineTo(0, H); } else { c.moveTo(midX(0), 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(midX(H), H); } c.closePath(); };
  // 火舌：一排水滴形，底寬 bw、高 bh，尖端左右擺；同一層同色疊成一道火牆
  function flames(t, team, now) {
    const x0 = team ? midX(H) : 0, x1 = team ? W : midX(H), n = Math.ceil((x1 - x0) / (H * 0.075)) + 2, bw = (x1 - x0) / (n - 2) * 1.9;
    const layers = [[0.55, 1], [0.4, 0.8], [0.26, 0.62]];
    layers.forEach(([hk, wk], L) => {
      c.fillStyle = FIRE[team][L]; c.beginPath();
      for (let i = 0; i < n; i++) {
        const seed = i * 2.37 + L * 5.1 + team * 11, bx = x0 + (i - 0.5) * (x1 - x0) / (n - 2) + Math.sin(seed) * bw * 0.15;
        const bh = H * hk * (0.62 + 0.38 * (0.5 + 0.5 * Math.sin(now * (2.6 + (i % 3) * 0.7) + seed)) * (0.7 + 0.3 * Math.sin(now * 1.3 + seed * 0.7))) * (0.75 + 0.25 * Math.abs(Math.sin(seed * 3.1)));
        const sw = Math.sin(now * 3.4 + seed) * bw * 0.35, w = bw * wk, y = H + 2;
        c.moveTo(bx - w / 2, y); c.quadraticCurveTo(bx - w * 0.62, y - bh * 0.55, bx + sw, y - bh); c.quadraticCurveTo(bx + w * 0.62, y - bh * 0.55, bx + w / 2, y);
      }
      c.fill();
    });
  }
  function frame(ms) {
    raf = requestAnimationFrame(frame); if (ms - last < 33) return; const dt = Math.min(0.1, (ms - last) / 1000 || 0.033); last = ms;
    const w = Math.round(cv.clientWidth * K), h = Math.round(cv.clientHeight * K); if (!w || !h) return;
    if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; }
    const now = ms / 1000, since = (ms - t0) / 1000;
    c.clearRect(0, 0, W, H);
    // 撞擊速度線：0.5 秒撞在一起，0.5～1.2 秒從中間往外射、淡掉
    const u = (since - 0.5) / 0.7;
    if (u > 0 && u < 1) {
      const cx = six ? W / 2 : midX(H / 2), cy = H / 2, R = Math.hypot(W, H); c.save(); c.globalAlpha = 1 - u; c.fillStyle = '#FFF4DF';
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2 + i * 0.37, r0 = R * (0.08 + u * 0.55) * (0.8 + 0.4 * Math.abs(Math.sin(i * 7.3))), r1 = r0 + R * (0.12 + 0.1 * Math.abs(Math.sin(i * 3.1))), sp = 0.012 + 0.01 * Math.abs(Math.sin(i * 5.7));
        c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a + sp) * r1, cy + Math.sin(a + sp) * r1); c.lineTo(cx + Math.cos(a - sp) * r1, cy + Math.sin(a - sp) * r1); c.fill(); }
      c.restore();
    }
    if (!six) for (let t = 0; t < 2; t++) { c.save(); side(t); c.clip(); flames(t, t, now); c.restore(); }
    // 火星：菱形小點往上飄、左右晃、一閃一閃
    while (sparks.length < 24) sparks.push({ x: rnd(0, W), y: H + rnd(0, H * 0.3), v: rnd(0.12, 0.32) * H, s: rnd(1.2, 3.2) * (H / 360), ph: rnd(0, 6.28), life: rnd(0.55, 0.95) });
    sparks = sparks.filter((p) => p.y > H * (1 - p.life));
    for (const p of sparks) {
      p.y -= p.v * dt; p.x += Math.sin(now * 2 + p.ph) * 0.6; const team = six ? (p.y > H / 2 ? 1 : 0) : p.x > midX(p.y) ? 1 : 0, k = (H - p.y) / (H * p.life), a = Math.max(0, 1 - k) * (0.6 + 0.4 * Math.sin(now * 9 + p.ph));
      c.globalAlpha = a; c.fillStyle = FIRE[team][2 + (Math.sin(p.ph * 3) > 0 ? 1 : 0)]; c.beginPath(); c.moveTo(p.x, p.y - p.s * 1.8); c.lineTo(p.x + p.s, p.y); c.lineTo(p.x, p.y + p.s * 1.8); c.lineTo(p.x - p.s, p.y); c.fill();
    }
    c.globalAlpha = 1;
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

let cssDone = false;
// 單人版（練習、自訂房間共用）：mountMatchLoading(容器, { solo: true, title: '練習模式', sub: '房號 <b>ABCD</b>' 可放 HTML 的房號, tip, teams: [[自己]] })
// 2026-12-06 使用者：名條固定長度；放不下的（以前取的 9～12 字暱稱）把字壓窄塞進去，不截字（YOU 一起算）
function squeezeName(b) {
  if (!b.isConnected || !b.clientWidth) return;
  const s = document.createElement('span'); s.append(...b.childNodes); b.append(s); s.style.cssText = 'display:inline-block;white-space:nowrap';
  const cs = getComputedStyle(b), room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), w = s.offsetWidth;
  if (w > room) { s.style.transform = `scaleX(${room / w})`; s.style.transformOrigin = 'left center'; b.style.textOverflow = 'clip'; }
}
// 載入時輪播的操作提示（12-23 使用者「可以做」；規格 競品研究/規格_載入提示.md）：每句 20 字以內、只寫現在真的能做的操作、不加 emoji。
//   mode：ranked（積分、盃賽）／practice／room。電腦版的鍵名讀玩家現在設的鍵，沒綁鍵的那句不出現；手機版另一套（pointer: coarse，跟設定頁一樣）
//   道具鍵不放：進場前還不知道房主有沒有開娛樂模式
export function loadingTips(mode = 'practice', S = window.VBSettings, touch = matchMedia('(pointer: coarse)').matches) {
  let talkOn = false; try { talkOn = localStorage.getItem('vb.voice') === '1'; } catch (e) { /* 讀不到＝預設關 */ }   // 語音沒開時，講話鍵第一下是打開
  const V = S?.values || {}, K = (a) => (V.keys?.[a] ? S.keyName(V.keys[a]) : '');
  if (touch) return ['按住舉球鍵，點右邊淡色區換背舉', '空中按住扣球鍵，停在金色放開', '發球時上下拖，調落點遠近', '搖桿推出圈外就會衝刺', '衝刺中按接球鍵就會撲救', '按住攔網鍵起跳，左右拖移動雙手',
    '設定裡可以調按鍵位置和大小', '設定裡可以改接球輔助的距離', ...(V.gyroLook === false ? [] : ['開啟陀螺儀後，轉手機就能轉視角'])];
  const T = [[['sf'], (q) => `按住 ${q} 集氣，放開把球推出去`], [['oh'], (e) => `按住 ${e} 是背舉，往身後推`], [[], () => '空中按住左鍵，停在金色放開'], [[], () => '發球按久一點拋得高，適合跳發'], [[], () => '拿著球轉滾輪，調發球遠近'],
    [['crouch'], (k) => `按住 ${k} 蹲下，接重扣比較穩`], [['shift', 'v'], (a, b) => `按住 ${a} 衝刺，再按 ${b} 撲救`], [['b'], (k) => `到網前按 ${k} 起跳攔網`], [['t'], (k) => `按住 ${k} 選擊掌或嘲諷，放開送出`]];
  if (mode !== 'room') T.push([['p'], (k) => `按 ${k} 切換第一、第三人稱`]);   // 自訂房間房主可以規定視角
  if (mode !== 'practice') T.push([['talk'], (k) => (V.talkMode === 'auto' ? `按 ${k} 開關語音麥克風` : talkOn ? `按住 ${k} 跟隊友講話` : `先按 ${k} 開語音，再按住講話`)]);
  return T.filter(([a]) => a.every(K)).map(([a, f]) => f(...a.map(K)));
}
const LEAN = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // 手機、平板：3D 畫完就還
export async function mountMatchLoading(root, { title = '2 VS 2', sub = '', tip = '', tips = [], solo = false, teams = [[], []], poses = POSE_ORDER } = {}) {
  if (!cssDone) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); cssDone = true; }
  const six = Math.max(teams[0]?.length || 0, teams[1]?.length || 0) > 2;
  if (six && poses === POSE_ORDER) poses = SIX_POSES;
  if (six && title === '2 VS 2') title = '6 VS 6';
  if (solo) { teams = [[teams[0]?.[0] || teams[1]?.[0]].filter(Boolean), []]; if (title === '2 VS 2') title = '練習模式'; }
  const stage0 = solo ? '載入中' : '讀取配對資料';
  const el = document.createElement('div'); el.className = six ? 'ml six' : solo ? 'ml solo' : 'ml';
  el.innerHTML = `<div class="ml-shake ml-bg"><div class="ml-bg ml-left"><div class="ml-dots"></div><canvas class="ml-strips"></canvas></div><div class="ml-right"><div class="ml-dots"></div><canvas class="ml-strips"></canvas></div><div class="ml-cut"></div><div class="ml-flash"></div><canvas class="ml-fx"></canvas></div>
    <canvas class="ml-team home"></canvas><canvas class="ml-team away"></canvas><div class="ml-plates"></div>
    <header class="ml-head"><h1 class="ml-title"></h1><div class="ml-sub"></div><p class="ml-tip"></p></header>
    <div class="ml-load"><b class="ml-vs"></b><strong class="ml-pct"><span>0</span><small>%</small></strong><div class="ml-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><p class="ml-stage">${stage0}</p></div>`;
  root.append(el);
  const t0 = performance.now(), $ = (q) => el.querySelector(q);
  $('.ml-title').textContent = title; $('.ml-vs').textContent = title; if (solo) $('.ml-sub').innerHTML = sub; else $('.ml-sub').textContent = sub; $('.ml-tip').textContent = tip; $('.ml-sub').hidden = !sub;
  const tmp = document.createElement('canvas'), tc = tmp.getContext('2d'), tint = document.createElement('canvas'), tt = tint.getContext('2d'), one = document.createElement('canvas');   // 貼紙邊、單人拍照用的暫存畫布（closeGl 會縮小）
  let dead = false, tipIv = 0, tipT = 0, tipOn = false;   // tipOn：那一行在輪播提示，載入步驟的字不寫進去
  const setTips = (list) => {   // 從隨機一句開始往下輪，全部輪過才會再出現；destroy 時一起停
    clearInterval(tipIv); clearTimeout(tipT); const n = list?.length || 0; if (!n || dead) return; tipOn = true;
    let i = Math.floor(Math.random() * n); const p = $('.ml-stage'); el.classList.add('tips'); p.textContent = list[i];
    if (n > 1) tipIv = setInterval(() => { p.classList.add('off'); tipT = setTimeout(() => { i = (i + 1) % n; p.textContent = list[i]; p.classList.remove('off'); }, 300); }, 4000);
  };
  setTips(tips);
  const cv = [$('.ml-team.home'), $('.ml-team.away')];
  for (const c of cv) c.style.visibility = 'hidden';

  const stopFx = startFx($('.ml-fx'), t0, six);
  // 3D：跟宣傳片一樣的燈光（AgX、室內環境光、主光從左上）
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 60);
  /* 12-23 使用者「開始修」（手機當掉）：錯誤紀錄裡手機、平板的畫面被收回（記憶體不足）三分之二在進球場 45 秒內 → 這張載入畫面跟球場各開一份 3D、一直疊到進場。
     人物畫完就貼在一般畫布上，3D 其實用不到了 → 手機、平板要畫的時候才開，畫完 1.5 秒就整份還給手機；轉向、補連線玩家外觀時再開一次。電腦照舊 */
  let gl = null, envRT = null, freeT = 0;
  function openGl() {
    clearTimeout(freeT); if (gl) return;
    gl = safeRenderer(THREE, { antialias: true, alpha: true, powerPreference: 'low-power' });   /* 12-11：iPad 記憶體不夠建不起來時，畫面還回來不丟錯（js/gl-safe.js） */
    gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.2; gl.setClearColor(0, 0);
    const pm = new THREE.PMREMGenerator(gl); envRT = pm.fromScene(new RoomEnvironment(), 0.04); sc.environment = envRT.texture; pm.dispose();
  }
  function closeGl() {
    clearTimeout(freeT); if (!gl) return; const old = gl; gl = null; sc.environment = null; envRT?.dispose(); envRT = null;
    if (LEAN) for (const c of [tmp, tint, one]) c.width = c.height = 1;   // 疊貼紙邊用的暫存畫布也放掉（iPad 三張約 25 MB）
    old.dispose(); try { old.forceContextLoss(); } catch (e) { /* 已經被收回 */ }
  }
  if (!LEAN) openGl();
  const hemi = new THREE.HemisphereLight(0xfffaf0, 0xb9ad9a, 1.1), key = new THREE.DirectionalLight(0xfff4e2, 1.15), fill = new THREE.DirectionalLight(0xdfeaff, 0.25);
  key.position.set(-3, 6, 5); fill.position.set(5, 3, 2); sc.add(hemi, key, fill);

  await preloadReal();
  const people = [];   // { av, t, k, info, x, ry, ball }
  const tex = loadBallTextures(), ballMat = makeBallMaterial(tex);
  async function dress(p, look) {   // 照外觀做角色（換外觀時把舊的拿掉）
    const own = p.info.me || solo ? readWornJersey() : p.info.id ? window.rankedPeerTj?.(p.info.id) : null;   // 12-07 使用者：有自己的球衣（個人、球隊、限量 T）比賽也直接穿，不受隊服規定；沒有才穿隊服
    const av = makePlayer(decodeLook(look), own || teamKit(p.t), 1);
    await realReadyOf(av); av.g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    if (dead) return; if (p.av) sc.remove(p.av.g); sc.add(av.g); p.av = av; p.look = look;
    if (POSES[p.pose]?.ball && !p.ball) { p.ball = new THREE.Mesh(new THREE.SphereGeometry(0.118, 48, 32), ballMat); sc.add(p.ball); }
  }
  for (let t = 0; t < 2; t++) for (let k = 0; k < (teams[t] || []).length; k++) {
    const info = teams[t][k], p = { av: null, t, k, info, pose: info.pose || (solo ? 'fist' : poses[t]?.[k]) || 'wave' };
    people.push(p); if (info.look) await dress(p, info.look);
  }
  const live = () => people.filter((p) => p.av);

  const plates = people.map((p) => {
    const d = document.createElement('div'); d.className = `ml-plate ${p.t ? 'away' : 'home'}${p.info.me ? ' me' : ''}`; d.dataset.k = String(p.t * 0.12 + p.k * 0.08);
    const b = document.createElement('b'); b.textContent = p.info.name || '球員';
    const s = document.createElement('span'); s.textContent = p.info.title || (p.info.bot ? '電腦球員' : '');
    const e = document.createElement('em'); e.textContent = p.info.tier || ''; if (Number.isFinite(p.info.rating)) { const i = document.createElement('i'); i.textContent = p.info.rating.toLocaleString('zh-TW'); e.append(i); }
    d.append(b); if (s.textContent) d.append(s); if (e.textContent) d.append(e);
    { const ic = devIcon(p.info.dv || (p.info.me ? devKind() : '')); if (ic) b.append(ic); }   /* 12-18 使用者：名條旁邊顯示玩家用什麼裝置（電腦球員不顯示；連線玩家晚一點知道 → setDevice） */
    if (p.info.me) { const y = document.createElement('i'); y.className = 'ml-you'; y.textContent = 'YOU'; b.append(y); }
    $('.ml-plates').append(d); requestAnimationFrame(() => squeezeName(b)); return d;
  });

  // 貼紙邊：把 3D 畫面（透明背景）往 20 個方向各偏一點、染成米白疊在下面，再加往右下的硬陰影
  function sticker(dst, w) {
    const c = dst.getContext('2d'), W = dst.width, H = dst.height;
    for (const x of [tmp, tint]) { x.width = W; x.height = H; }
    tc.filter = 'saturate(1.2) contrast(1.06)'; tc.drawImage(gl.domElement, 0, 0, W, H); tc.filter = 'none';
    const paint = (col) => { tt.globalCompositeOperation = 'source-over'; tt.clearRect(0, 0, W, H); tt.drawImage(tmp, 0, 0); tt.globalCompositeOperation = 'source-in'; tt.fillStyle = col; tt.fillRect(0, 0, W, H); };
    c.clearRect(0, 0, W, H);
    paint('rgba(16,23,35,0.35)'); c.drawImage(tint, w * 2.4, w * 2.2);
    paint('#FFF4DF'); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; c.drawImage(tint, Math.cos(a) * w, Math.sin(a) * w); }
    c.drawImage(tmp, 0, 0);
  }

  // 3D 畫面（透明）在某個方框裡有沒有東西（含貼紙邊）：標題、進度條不可以蓋到人
  function hits(rect) {
    const box = el.getBoundingClientRect(), k = cv[0].width / Math.max(1, box.width), pad = 4;
    const x = Math.max(0, Math.floor((rect.left - box.left - pad) * k)), y = Math.max(0, Math.floor((rect.top - box.top - pad) * k));
    const w = Math.min(cv[0].width - x, Math.ceil((rect.width + pad * 2) * k)), h = Math.min(cv[0].height - y, Math.ceil((rect.height + pad * 2) * k));
    if (w <= 0 || h <= 0) return false;
    for (const c of cv) { let d; try { d = c.getContext('2d').getImageData(x, y, w, h).data; } catch (e) { return false; }   /* 12-17 錯誤紀錄：iPad 畫布還沒準備好會丟 InvalidStateError，當作沒擋到 */
      for (let i = 3; i < d.length; i += 16) if (d[i] > 10) return true; }
    return false;
  }
  function shoot(D, aspect) {
    const tan = Math.tan(THREE.MathUtils.degToRad(15));
    const ly = solo ? 1.38 : 1.32; cam.aspect = aspect; cam.position.set(0, ly + 0.14, D); cam.lookAt(0, ly, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const halfW = D * tan * aspect, back = 0;   /* 四個人站同一排（使用者 12-05：高度、前後要一樣） */
    // 每隊站在自己顏色區塊的中間（畫面 1/4、3/4 附近），兩個人靠在一起；外側的人站後面一點。
    // 看起來的位置（半寬的比例）：靠中間 0.3、外側 0.72；站後面的人照透視換算回真正的 x
    for (const p of live()) {
      const side = p.t ? -1 : 1, n = teams[p.t].length, outer = n > 1 && p.k === 1;
      const a = solo ? 0.5 : n === 1 ? 0.52 : outer ? 0.71 : 0.34, z = outer ? -back : 0, x = -side * a * halfW * (D - z) / D;
      const ry = n > 1 ? side * (outer ? 0.28 : -0.18) : side * 0.12;   // 同隊兩個人稍微往彼此轉，不朝對手
      const av = p.av; av.g.position.set(x, 0, z); av.g.rotation.set(0, ry, 0); av.body && (av.body.position.y = 0);
      if (av.real) { const r = av.real; r.ikW = 0; r.setW = 0; r.bumpW = 0; r.faceW = 0; r.faceLast = null; r.offY = null; }
      for (let i = 0; i < 8; i++) { pose(av, p.pose, side); av.g.updateMatrixWorld(true); syncReal(av, 1 / 30); }
      if (p.ball) { const B = av.real.B, h = wpos(B.middle_01_l).add(wpos(B.middle_01_r)).multiplyScalar(0.5); p.ball.position.copy(h).add(v3(0, 0.04, 0).add(v3(0, 0, 0.1).applyQuaternion(av.g.quaternion))); p.ball.rotation.set(0.4, 0.6 + p.k, 0); }
    }
    const w = Math.max(3, cv[0].height * 0.007);
    for (let t = 0; t < 2; t++) {
      for (const p of live()) { p.av.g.visible = p.t === t; if (p.ball) p.ball.visible = p.t === t; }
      gl.render(sc, cam); sticker(cv[t], w);
    }
    for (const p of live()) { p.av.g.visible = true; if (p.ball) p.ball.visible = true; }
  }
  // ---- 6 對 6：上下切（使用者 12-05）——上半部我方 6 條、下半部對手 6 條；中線橫的、左邊低右邊高（跟背景一樣）
  //      每條斜斜的（斜度跟 2 對 2 的中線一樣），每個人單獨拍、貼紙邊、剪在自己那一條裡
  function strips(W, H) {   // y0/y1＝這一排的上下、cm＝這一排中間高度的中心 x、sk＝上面比下面往右偏多少、yd(x)＝中線在 x 的高度（畫布像素）
    const vh = H / 100, hb = 0, yd = (x) => H / 2 + 2 * vh - 4 * vh * x / W, w = W / 6, sk = 0.13 * H / 2;   // hb＝中間帶子的一半高（使用者 12-05：不要帶子，上下直接貼在一起）
    return [0, 1].map((t) => Array.from({ length: 6 }, (_, i) => ({ t, i, y0: t ? H / 2 + hb : 0, y1: t ? H : H / 2 - hb, hb, bl: i * w - sk / 2 - (i ? 0 : sk), br: (i + 1) * w - sk / 2 + (i === 5 ? sk : 0), cm: (i + 0.5) * w, w, sk, yd, H })));
  }
  const sxAt = (S, y) => S.cm + S.sk * (0.5 - (y - S.y0) / (S.y1 - S.y0));   // 斜條在高度 y 的中心
  const stripPath = (c, S) => {   // 上排：上面是畫面頂、下面是中線；下排：上面是中線、下面是畫面底
    const top = (x) => (S.t ? S.yd(x) + S.hb : 0), bot = (x) => (S.t ? S.H : S.yd(x) - S.hb);
    c.beginPath(); c.moveTo(S.bl, bot(S.bl)); c.lineTo(S.br, bot(S.br)); c.lineTo(S.br + S.sk, top(S.br + S.sk)); c.lineTo(S.bl + S.sk, top(S.bl + S.sk)); c.closePath();
  };
  function paintStrips(G) {
    el.querySelectorAll('.ml-strips').forEach((cs, t) => {
      cs.width = cv[0].width; cs.height = cv[0].height; const c = cs.getContext('2d'), H = cs.height;
      c.clearRect(0, 0, cs.width, H);
      G[t].forEach((S, i) => {
        c.save(); stripPath(c, S); c.clip(); c.fillStyle = STRIP[t][i]; c.fillRect(-S.sk, 0, cs.width + S.sk * 2, H);
        c.fillStyle = 'rgba(0,0,0,0.12)'; const st = H / 40; for (let y = S.y0 + st / 2; y < S.y1 + st; y += st) for (let x = S.bl - st; x < S.br + S.sk + st; x += st) { const r = st * 0.26 * (0.4 + 0.6 * (y - S.y0) / (S.y1 - S.y0)); c.beginPath(); c.arc(x + (Math.round(y / st) % 2) * st / 2, y, r, 0, 6.29); c.fill(); }
        const info = teams[t][i] || {}, ty = S.y0 + (S.y1 - S.y0) * (t ? 0.14 : 0.06); c.font = `400 ${(S.y1 - S.y0) * 0.3}px Anton, Oswald, sans-serif`; c.fillStyle = 'rgba(255,255,255,0.22)'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(info.pos || SIX_POS[i], sxAt(S, ty), ty);
        c.restore();
        c.strokeStyle = '#FFF4DF'; c.lineWidth = Math.max(2, H * 0.006); stripPath(c, S); c.stroke();
      });
    });
  }
  function shootSix(Vh, G) {
    const W = cv[0].width, H = cv[0].height, rh = G[0][0].y1 - G[0][0].y0 + H * 0.02, tan = Math.tan(THREE.MathUtils.degToRad(15)), D = Vh / 2 / tan, lookY = 0.42 + Vh / 2;   // 每排看得到：膝蓋（0.42 公尺）以上
    const bw = Math.ceil(G[0][0].w * 1.8), w = Math.max(2, H * 0.005);
    gl.setSize(bw, rh, false); one.width = bw; one.height = rh;
    cam.aspect = bw / rh; cam.position.set(0, lookY + 0.1, D); cam.lookAt(0, lookY, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const ctx = cv.map((c) => c.getContext('2d')); ctx.forEach((c) => c.clearRect(0, 0, W, H));
    for (const p of live()) { p.av.g.visible = false; if (p.ball) p.ball.visible = false; }
    for (const p of live()) {
      const side = p.t ? -1 : 1, av = p.av, S = G[p.t][p.k]; if (!S) continue;
      av.g.visible = true; av.g.position.set(0, POSES[p.pose]?.y || 0, 0); av.g.rotation.set(0, (p.k - 2.5) * -0.08 + 0.1, 0); av.body && (av.body.position.y = 0); av._tk = null;
      if (av.real) { const r = av.real; r.ikW = 0; r.setW = 0; r.bumpW = 0; r.faceW = 0; r.faceLast = null; r.offY = null; }
      for (let i = 0; i < 8; i++) { pose(av, p.pose, side); av.g.updateMatrixWorld(true); syncReal(av, 1 / 30); }
      if (p.ball) { const B = av.real.B, h = wpos(B.middle_01_l).add(wpos(B.middle_01_r)).multiplyScalar(0.5); p.ball.position.copy(h).add(v3(0, 0.04, 0).add(v3(0, 0, 0.1).applyQuaternion(av.g.quaternion))); p.ball.rotation.set(0.4, 0.6 + p.k, 0); p.ball.visible = true; }
      gl.render(sc, cam); sticker(one, w); av.g.visible = false; if (p.ball) p.ball.visible = false;
      const RB = av.real?.B, mid = RB?.pelvis && RB?.head ? (wpos(RB.pelvis).project(cam).x + wpos(RB.head).project(cam).x) / 2 : 0;   /* 12-17 使用者截圖「有些腳色都被遮住了」：比肌肉、揮手這些姿勢身體會偏一邊，被格子邊緣切掉 → 照身體中心（屁股＋頭）擺到格子正中間 */
      const dx = sxAt(S, S.y0 + rh * 0.5) - bw / 2 - mid * bw / 2, c = ctx[p.t]; c.save(); stripPath(c, S); c.clip(); c.drawImage(one, dx, S.y0); c.restore();
      // 名條：膝蓋往上一點
      const B = av.real?.B; if (B) { const at = wpos(B.calf_l).add(wpos(B.calf_r)).multiplyScalar(0.5).lerp(wpos(B.thigh_l).add(wpos(B.thigh_r)).multiplyScalar(0.5), 0.35); at.x = 0; at.z = 0; const v = at.project(cam), px = dx + (v.x + 1 + mid) / 2 * bw, py = S.y0 + (1 - v.y) / 2 * rh; p.plate = [px / W * 100, Math.min(py, S.y1 - rh * 0.08) / H * 100]; }
    }
    for (const p of live()) p.av.g.visible = true;
  }
  function layoutSix() {
    const Wc = el.clientWidth || 1, Hc = el.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = Math.round(Wc * dpr), H = Math.round(Hc * dpr);
    gl.setPixelRatio(1); for (const c of cv) { c.width = W; c.height = H; }
    const G = strips(W, H); paintStrips(G);
    let Vh = 1.85;   // 每排看得到的高度：膝蓋到頭上一點（舉高、跳起來的手會超出上緣，跟宣傳片一樣）
    shootSix(Vh, G);   // 6 對 6 沒有另外的標題要避開（寫在中間的進度條上）
    el.dataset.cam = Vh.toFixed(2);
    people.forEach((p, i) => { plates[i].style.visibility = p.av ? '' : 'hidden'; if (p.plate) { plates[i].style.left = `clamp(${G[0][0].w / dpr * 0.45}px, ${p.plate[0]}%, calc(100% - ${G[0][0].w / dpr * 0.45}px))`;   /* 名條不跑出畫面 */ plates[i].style.top = `${p.plate[1]}%`; plates[i].style.maxWidth = `${G[0][0].w / dpr * 0.85}px`; } });
    for (const c of cv) c.style.visibility = '';
  }
  let shown = false, layT = 0;
  function layout() {
    clearTimeout(layT); if (dead) return;
    if (el.clientWidth < 8 || el.clientHeight < 8) { if (el.isConnected) setTimeout(layout, 250); return; }   // 還沒顯示（大小是 0）：畫布也會是 0，畫了會丟錯、整個進場失敗（12-12 錯誤紀錄）→ 等有大小再排
    try { openGl(); } catch (e) { if (!shown) throw e; return; }   // 重畫時 3D 開不起來：留著上一張，不要讓進場失敗
    if (six) layoutSix(); else layoutTwo();
    shown = true; if (LEAN) freeT = setTimeout(closeGl, 1500);
  }
  function layoutTwo() {
    const Wc = el.clientWidth || 1, Hc = el.clientHeight || 1, aspect = Wc / Hc, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = Math.round(Wc * dpr), H = Math.round(Hc * dpr);
    gl.setPixelRatio(1); gl.setSize(W, H, false); for (const c of cv) { c.width = W; c.height = H; }
    // 鏡頭：跟宣傳片一樣 30 度、從正面略高往前看；畫面窄就往後退（左右半寬至少 1.5 公尺）
    const tan = Math.tan(THREE.MathUtils.degToRad(15));
    let D = solo ? Math.max(2.8, 1.25 / (tan * aspect)) : Math.max(3.05, 1.5 / (tan * aspect));
    const box = el.getBoundingClientRect(), top = { left: box.left, top: box.top - 2, width: box.width * 0.62, height: 3 };   // 單人版：人（舉高的手）不可以碰到畫面頂端（男生比較高）
    const guard = solo ? [$('.ml-head'), { getBoundingClientRect: () => top }] : [$('.ml-head')];   /* 只有標題不能蓋到人；名條、進度條在膝蓋大腿附近蓋到沒關係（使用者 12-05） */
    for (let i = 0; i < 10; i++) { shoot(D, aspect); if (!guard.some((g) => hits(g.getBoundingClientRect()))) break; D *= 1.06; }
    el.dataset.cam = D.toFixed(2);
    // 名條：大腿～膝蓋之間
    people.forEach((p, i) => {
      plates[i].style.visibility = p.av ? '' : 'hidden'; const B = p.av?.real?.B; if (!B) return;
      const knee = wpos(B.calf_l).add(wpos(B.calf_r)).multiplyScalar(0.5), thigh = wpos(B.thigh_l).add(wpos(B.thigh_r)).multiplyScalar(0.5), at = knee.lerp(thigh, 0.3);
      at.x = p.av.g.position.x; at.z = p.av.g.position.z; const v = at.project(cam);
      plates[i].style.left = `${((v.x + 1) / 2) * 100}%`; plates[i].style.top = `${Math.min(84, ((1 - v.y) / 2) * 100)}%`;   /* 名條不掉出畫面 */
    });
    for (const c of cv) c.style.visibility = '';
  }
  layout();
  // 人物、名條：等模型都準備好才進場，最快在橘綠撞完（0.85 秒）之後
  { const td = Math.max(0, 0.85 - (performance.now() - t0) / 1000); el.style.setProperty('--td', `${td}s`); for (const d of plates) d.style.animationDelay = `${td + 0.5 + Number(d.dataset.k)}s`; el.classList.add('go'); }
  let rz = 0; const onResize = () => { if (LEAN) { clearTimeout(layT); layT = setTimeout(layout, 300); return; } cancelAnimationFrame(rz); rz = requestAnimationFrame(layout); };   /* 手機轉向會連續變好幾次大小：停下來才重畫一次 */
  addEventListener('resize', onResize);

  return {
    el,
    progress(n, label) { const v = Math.max(0, Math.min(100, Math.floor(Number(n) || 0))); $('.ml-pct span').textContent = String(v); $('.ml-track i').style.width = `${v}%`; $('.ml-track').setAttribute('aria-valuenow', String(v)); if (label && !tipOn) $('.ml-stage').textContent = label; },
    relayout: layout,
    // 連線玩家的外觀晚一點才知道：補上後重拍一次
    async setLook(t, k, look) { const p = people.find((q) => q.t === t && q.k === k); if (!p || !look || p.look === look || dead) return; await dress(p, look); if (dead) return; if (!LEAN) return layout(); clearTimeout(layT); layT = setTimeout(layout, people.every((q) => q.av) ? 50 : 900); },   /* 手機：好幾個人的外觀湊在一起重畫一次 */
    setDevice(t, k, dv) { const i = people.findIndex((q) => q.t === t && q.k === k), b = plates[i]?.querySelector('b'); if (!b || b.querySelector('.dev-ic')) return; const ic = devIcon(dv); if (!ic) return; const w0 = b.firstElementChild; if (b.childNodes.length === 1 && w0?.tagName === 'SPAN' && w0.style.display === 'inline-block') { b.append(...w0.childNodes); w0.remove(); } const y = b.querySelector('.ml-you'); y ? b.insertBefore(ic, y) : b.append(ic); squeezeName(b); },   /* squeezeName 包過一層：先拆掉再重算 */
    note(text) { $('.ml-tip').textContent = text; layout(); },   // 單人版標題下面那一行（自訂房間沒登入：註冊送炫技）
    stage(label) { if (label && !tipOn) $('.ml-stage').textContent = label; },
    destroy() { dead = true; clearInterval(tipIv); clearTimeout(tipT); clearTimeout(layT); stopFx(); removeEventListener('resize', onResize); for (const p of live()) sc.remove(p.av.g); closeGl(); el.remove(); },   /* 12-10 手機 6v6 閃退：載入畫面的 WebGL 馬上還給手機，不要等回收（比賽中多佔一份顯示記憶體） */
  };
}
