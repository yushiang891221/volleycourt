'use strict';
// 12-26 第一人稱推開手臂（fpbArmClear）：整條手臂都在鏡頭後面（看不到）就不要推 —— 以前扣偏左的球，碰球時手被推離球 25～50 公分；看得到又太近的照舊推開
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const THREE = await import(pathToFileURL(path.join(path.dirname(require.resolve('three', { paths: [path.join(__dirname, '../server'), path.join(__dirname, '..'), ...(process.env.NODE_PATH || '').split(path.delimiter)] })), 'three.module.js')));
  const src = fs.readFileSync(process.env.FPB_SRC || path.join(__dirname, '../src/gym/game/11-z-fp-body.js'), 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf('const FPB_AC = {'), b = src.indexOf('\nfunction fpbWant()', a); assert(a > 0 && b > a);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.7, 0); cam.updateMatrixWorld(true);   // 往 -z 看
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const clear = new Function('THREE', 'clamp', 'camera', 'walk', 'FPBODY', 'FPB_Q1', 'FPB_Q2', src.slice(a, b) + '\nreturn fpbArmClear;')(THREE, clamp, cam, { yaw: 0 }, { dn: 0 }, new THREE.Quaternion(), new THREE.Quaternion());
  const arm = (S, E, H) => { const root = new THREE.Object3D(), up = new THREE.Object3D(), lo = new THREE.Object3D(), ha = new THREE.Object3D(); root.add(up); up.add(lo); lo.add(ha); up.position.set(...S); lo.position.set(E[0] - S[0], E[1] - S[1], E[2] - S[2]); ha.position.set(H[0] - E[0], H[1] - E[1], H[2] - E[2]); root.updateMatrixWorld(true); return { B: { upperarm_r: up, lowerarm_r: lo, hand_r: ha }, hand: () => ha.getWorldPosition(new THREE.Vector3()) }; };
  const moved = (S, E, H, ...keep) => { const A = arm(S, E, H), h = A.hand(); clear(A.B, cam.position, ...keep); return A.hand().distanceTo(h) * 100; };
  const B0 = [[0.17, 1.5, 0.18], [0.08, 1.78, 0.17], [0, 2.05, 0.15]], back = moved(...B0, 0, 0, 'r', 1), same = moved(...B0), front = moved([0.17, 1.5, 0], [0.12, 1.65, -0.15], [0.05, 1.75, -0.4]);
  const hit = [[0.17, 1.5, 0.05], [0.06, 1.74, 0.02], [-0.1, 1.97, -0.08]], off = moved(...hit), on = moved(...hit, 0, 0, 'r', 1);   // 碰球前一格：手臂離眼睛只剩幾公分，一定要推開，但前臂要轉回去指著球
  assert(off > 8 && on < off * 0.5 && on < 10, `扣球那隻手沒有留在球上：不留 ${off.toFixed(0)}、留 ${on.toFixed(0)} 公分`);
  assert(same > 5, '沒說是扣球碰球（攔網、接球、精華重播）時要跟以前一樣推');
  assert(back < 0.5, `手臂在鏡頭後面還是被推開 ${back.toFixed(0)} 公分`); assert(front > 3, '鏡頭前面太近的手臂沒有推開（會破圖）');
  console.log(`PASS 第一人稱推開手臂：後面的不動（${back.toFixed(1)} 公分）、前面太近的推開 ${front.toFixed(0)} 公分；扣球的手留在球上（差 ${off.toFixed(0)} → ${on.toFixed(0)} 公分）`);
})().catch((e) => { console.error(e); process.exit(1); });
