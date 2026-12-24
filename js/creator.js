// 建角色畫面（2026-11-24 起是新角色：寫實身體＋日系頭）：建帳號、舊角色要重建時進來，之後從「角色資訊 → 調整外觀」進來。
// 男生、女生是兩套分開的樣子（looks＝[男生代碼, 女生代碼]，沒設定過是 null）：切換性別＝換到那一套，兩套都會保留。
// openCreator({ look, looks, background, mode: 'create' | 'edit', onDone(look, other), onCancel() }) → 回傳 close()；other＝另一個性別那套的代碼（沒有就 null）。
//   look／onDone 的 look 都是 decodeLook() 的格式（look.real＝新角色外觀），存檔用 saveLook(look) 會變成 r1 代碼。
// 左邊：排球場上的角色（可以拖曳轉身、滾輪拉近）；右邊：部位格子 → 樣式格子，直接點選。
// 人物：看不見的公仔骨架擺姿勢，新角色跟著它（js/avatar-real.js），縮成跟以前公仔差不多高，鏡頭、背景照片不用改。
import * as THREE from 'three';
import { uiIcon } from './ui-icons.js';
import { preloadAvatars, KITS, PREVIEW_POSES, applyStaticPose, lookFromReal } from './avatar-toy.js';
import { preloadReal, makePlayer, syncReal, realReadyOf, dropPlayer } from './avatar-real.js';
import { trackUses } from './gl-safe.js';
import { REAL_OPTIONS, REAL_DEFAULTS, encodeReal, decodeReal, faceList, hairList, eyeList, browList, normReal, randomReal } from './real-look.js';

const CATS = [
  { k: 'sex', name: '性別', shot: 'bust' },
  { k: 'face', name: '臉型', shot: 'face' },
  { k: 'eye', name: '眼型', shot: 'eyes' },
  { k: 'brow', name: '眉型', shot: 'eyes' },
  { k: 'hair', name: '髮型', shot: 'head' },
  { k: 'hairColor', name: '髮色', swatch: true, shot: 'head', names: ['黑', '深棕', '棕', '淺棕', '金棕', '金', '灰', '紅', '藍', '粉紅'] },
  { k: 'browColor', name: '眉毛顏色', swatch: true, shot: 'face', names: ['跟髮色', '黑', '深棕', '棕', '淺棕', '金棕', '金', '灰', '紅', '藍', '粉紅'] },
  { k: 'skin', name: '膚色', swatch: true, shot: 'head', names: ['很淺', '淺', '自然', '小麥', '深', '很深', '淺粉', '淺小麥'] },
  { k: 'eyeColor', name: '瞳孔', swatch: true, shot: 'face', names: ['棕', '深棕', '琥珀', '灰', '藍', '綠', '紅', '紫'] },
  { k: 'mark', name: '臉上特徵', shot: 'face', tshot: 'mark' },
  { k: 'hand', name: '慣用手', shot: 'full', tshot: 'hit', pose: 'spikeHit' },
  { k: 'knee', name: '護膝', shot: 'legs' },
  { k: 'sock', name: '襪子', shot: 'legs' },
  { k: 'sockColor', name: '襪子顏色', swatch: true, shot: 'legs', names: ['白', '黑', '紅', '藍', '橘'] },
  { k: 'num', name: '背號', shot: 'back' },
  { k: 'preview', name: '預覽', shot: 'full' },
];
const OPTS = { sex: REAL_OPTIONS.sex, hand: REAL_OPTIONS.hand, mark: REAL_OPTIONS.mark, knee: REAL_OPTIONS.knee, sock: REAL_OPTIONS.sock };
const swatchOf = (k, i, L) => REAL_OPTIONS[k][i] || REAL_OPTIONS.hairColor[L.hairColor];   // 眉毛 0＝跟髮色
// 鏡頭：[相機位置, 看的點]（角色站在原點、面向 +z；新角色縮成約 1.45 公尺高，頭在 1.4）
const SHOTS = {
  full: [[0, 1.1, 4.2], [0, 0.85, 0]], head: [[0.45, 1.5, 1.4], [0, 1.43, 0]], face: [[0.12, 1.45, 0.9], [0, 1.44, 0]], mark: [[0.12, 1.45, 0.9], [0, 1.44, 0]], eyes: [[0.04, 1.46, 0.5], [0, 1.45, 0]],
  bust: [[0.5, 1.3, 2.3], [0, 1.2, 0]], torso: [[0.6, 1.05, 2.0], [0, 0.98, 0]], legs: [[0.55, 0.45, 1.6], [0, 0.32, 0]],
  hit: [[0, 1.3, 2.5], [0, 1.22, 0]], shoe: [[0.55, 0.28, 0.95], [0, 0.07, 0.05]], back: [[-0.4, 1.05, -2.4], [0, 0.95, 0]],
};
// 女生比較矮（174 比 188）：鏡頭高度跟著降（全身照不變，跟背景照片對齊）
const shotFor = (key, sex) => { const [p, t] = SHOTS[key], k = sex && key !== 'full' ? 0.925 : 1; return [[p[0], p[1] * k, p[2]], [t[0], t[1] * k, t[2]]]; };

const CSS = `
.cc{position:fixed;inset:0;z-index:50;display:flex;font:15px "Microsoft JhengHei","PingFang TC",sans-serif;color:#3B2A1E;background:#E8DCCB;user-select:none}
.cc-stage{position:relative;flex:1 1 auto;min-width:0;background-size:cover;background-position:center;background-repeat:no-repeat}
.cc-stage canvas{display:block;width:100%;height:100%;cursor:grab}
.cc-stage canvas:active{cursor:grabbing}
.cc-title{position:absolute;left:28px;top:22px;font-size:30px;font-weight:800;letter-spacing:2px;color:#4A3424;text-shadow:0 2px 0 #fff8}
.cc-tip{position:absolute;left:28px;bottom:22px;font-size:13px;color:#6B5545;background:#FFF8EEcc;padding:6px 12px;border-radius:999px}
.cc-panel{width:min(520px,42vw);display:flex;flex-direction:column;background:#FBF4EA;box-shadow:-8px 0 30px #0002;padding:18px 18px 14px}
.cc-cats{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.cc-cat{background:#fff;border:2px solid #EADBC6;border-radius:12px;padding:6px 2px 5px;text-align:center;cursor:pointer;font-size:13px;transition:.12s}
.cc-cat img,.cc-cat .ic{width:44px;height:44px;display:block;margin:0 auto 2px;border-radius:8px;object-fit:cover}
.cc-cat .ic{display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#C2671F}
.cc-cat:hover{border-color:#F3B27A}
.cc-cat.on{border-color:#F07C24;background:#FFF0E2;box-shadow:0 2px 0 #F07C2455}
.cc-h{margin:16px 2px 8px;font-size:17px;font-weight:800;display:flex;justify-content:space-between;align-items:baseline}
.cc-h small{font-size:12px;font-weight:400;color:#8A7362}
.cc-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px;align-content:start;padding:2px 4px 8px 2px}
.cc-opt{position:relative;background:#fff;border:2px solid #EADBC6;border-radius:14px;padding:6px;text-align:center;cursor:pointer;transition:.12s}
.cc-opt:hover{border-color:#F3B27A;transform:translateY(-1px)}
.cc-opt.on{border-color:#F07C24;background:#FFF3E6}
.cc-opt.on::after{content:"✓";position:absolute;right:6px;top:4px;width:20px;height:20px;border-radius:50%;background:#F07C24;color:#fff;font-size:13px;line-height:20px}
.cc-opt img{width:100%;aspect-ratio:1;display:block;border-radius:10px;background:#F4ECE1}
.cc-opt .sw{width:100%;aspect-ratio:1;border-radius:50%;box-shadow:inset 0 -6px 12px #0002,0 2px 4px #0001}
.cc-opt .tx{width:100%;aspect-ratio:1;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#4A3424;background:#F4ECE1;border-radius:10px}
.cc-opt span{display:block;margin-top:5px;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-opt.off{opacity:.35;pointer-events:none}
.cc-num{grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:12px}
.cc-num .big{font:900 64px Bahnschrift,"Arial Narrow",Arial,sans-serif;color:#F07C24;background:#fff;border:2px solid #EADBC6;border-radius:16px;width:150px;text-align:center}
.cc-pad{display:grid;grid-template-columns:repeat(3,72px);gap:8px}
.cc-pad b{background:#fff;border:2px solid #EADBC6;border-radius:12px;height:52px;display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer}
.cc-pad b:hover{border-color:#F07C24}
.cc-sub{grid-column:1/-1;font-size:13px;color:#8A7362;margin-top:6px}
.cc-foot{display:flex;gap:10px;margin-top:10px}
.cc-foot button{flex:1;height:48px;border:0;border-radius:12px;font-family:inherit;font-size:17px;font-weight:700;cursor:pointer}
.cc-rand{background:#fff;border:2px solid #EADBC6 !important;color:#4A3424}
.cc-cancel{background:#E9DFD2;color:#4A3424}
.cc-done{background:#F07C24;color:#fff;box-shadow:0 3px 0 #C2671F}
.cc-done:hover{filter:brightness(1.06)}
/* 手機橫向（畫面很矮）：分類排成一排左右滑，空間留給下面的樣式 */
@media (max-height:560px){
.cc-title{left:16px;top:10px;font-size:20px}.cc-tip{left:16px;bottom:10px;font-size:11px;padding:4px 10px}
.cc-panel{padding:8px 10px;width:min(520px,52vw);box-sizing:border-box}
.cc-cats{display:flex;flex:none;gap:6px;overflow-x:auto;padding-bottom:4px}
.cc-cat{flex:0 0 62px;box-sizing:border-box;padding:3px 2px;font-size:11px;white-space:nowrap}
.cc-cat img,.cc-cat .ic{width:30px;height:30px}
.cc-h{margin:6px 2px 4px;font-size:14px}
.cc-grid{min-height:0;gap:6px;grid-template-columns:repeat(auto-fill,minmax(82px,1fr))}
.cc-opt{padding:4px}.cc-opt span{margin-top:2px;font-size:11px}
.cc-foot{margin-top:6px}.cc-foot button{height:40px;font-size:15px}
}
`;

// ---------- 背景：排球場 ----------
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const base = ['#D9A86C', '#D3A064', '#DDAE74', '#CF9B60'];
  for (let i = 0; i < 16; i++) { x.fillStyle = base[i % 4]; x.fillRect(0, i * 64, 1024, 64); for (let k = 0; k < 4; k++) { x.fillStyle = '#0000000d'; x.fillRect(((i * 397 + k * 263) % 1024), i * 64, 2, 64); } x.fillStyle = '#00000018'; x.fillRect(0, i * 64, 1024, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function buildCourt(scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.45 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // 場地：角色站在自己半場中間偏網子，網子在後面
  const court = new THREE.Mesh(new THREE.PlaneGeometry(9, 18), new THREE.MeshStandardMaterial({ color: '#E58A4A', roughness: 0.5 }));
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0.002, -3); court.receiveShadow = true; scene.add(court);
  const lineM = new THREE.MeshBasicMaterial({ color: '#FFFFFF' }), line = (w, d, px, pz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineM); m.rotation.x = -Math.PI / 2; m.position.set(px, 0.004, pz); scene.add(m); };
  line(9, 0.05, 0, 6); line(9, 0.05, 0, -12); line(0.05, 18, -4.5, -3); line(0.05, 18, 4.5, -3); line(9, 0.05, 0, -3); line(9, 0.05, 0, 0); line(9, 0.05, 0, -6);
  // 網子
  const netZ = -3, top = 2.43;
  const pm = new THREE.MeshStandardMaterial({ color: '#E6E6E6', roughness: 0.4, metalness: 0.3 });
  for (const sx of [-5.2, 5.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 12), pm); p.position.set(sx, 1.3, netZ); p.castShadow = true; scene.add(p); }
  const nc = document.createElement('canvas'); nc.width = 512; nc.height = 64; const nx = nc.getContext('2d'); nx.strokeStyle = '#1D1D22'; nx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 8) { nx.beginPath(); nx.moveTo(i, 0); nx.lineTo(i, 64); nx.stroke(); } for (let j = 0; j <= 64; j += 8) { nx.beginPath(); nx.moveTo(0, j); nx.lineTo(512, j); nx.stroke(); }
  const nt = new THREE.CanvasTexture(nc); nt.wrapS = THREE.RepeatWrapping; nt.repeat.set(5, 1);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 1), new THREE.MeshBasicMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 }));
  net.position.set(0, top - 0.5, netZ); scene.add(net);
  for (const [y, h] of [[top - 0.035, 0.07], [top - 1, 0.05]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(10.2, h, 0.01), new THREE.MeshStandardMaterial({ color: '#F4F4F4' })); b.position.set(0, y, netZ); scene.add(b); }
  // 牆、看板
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshStandardMaterial({ color: '#EFE6D8', roughness: 0.9 })); wall.position.set(0, 5, -16); scene.add(wall);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.2), new THREE.MeshStandardMaterial({ color: '#2E5E9E', roughness: 0.8 })); band.position.set(0, 0.6, -15.99); scene.add(band);
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), wall.material); w.position.set(sx * 14, 5, 0); w.rotation.y = -sx * Math.PI / 2; scene.add(w); }
}
function lights(scene, shadow) {
  scene.add(new THREE.HemisphereLight(shadow ? '#FFFAF0' : '#FFF6EA', shadow ? '#B9AD9A' : '#A98458', 1.5));
  const sun = new THREE.DirectionalLight(shadow ? '#FFF4E2' : '#FFFFFF', shadow ? 1.6 : 2.3); sun.position.set(2.5, 6, 4);
  if (shadow) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 15 }); sun.shadow.bias = -0.0004; }
  scene.add(sun); const fill = new THREE.DirectionalLight(shadow ? '#E8EEFC' : '#FFE6CC', 0.8); fill.position.set(-3, 2, 3); scene.add(fill);
}

// ---------- 格子縮圖：離屏畫一次，存成圖片（新角色的頭是另外載的，要等它好了才拍） ----------
class Thumbs {   // 用主畫面的畫布畫縮圖（只開一個 3D 畫布），畫完複製到小圖；一張一張排隊畫
  constructor(renderer, note) {
    this.r = renderer; this.note = note; this.S = 192; this.c = document.createElement('canvas'); this.c.width = this.c.height = this.S; this.x = this.c.getContext('2d');
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#F4ECE1'); lights(this.scene, false); this.cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20); this.cache = new Map(); this.q = Promise.resolve();
  }
  shot(look, kit, shotKey, pose, bald) {   // bald＝不畫頭髮（眼型、眉型、臉上特徵的小圖，瀏海才不會擋住）
    const key = JSON.stringify([look, kit, shotKey, pose || '', bald ? 1 : 0]); if (this.cache.has(key)) return this.cache.get(key);
    const job = this.q.then(async () => {
      if (this.dead) throw new Error('關掉了');
      const av = makePlayer(lookFromReal(look), kit); applyStaticPose(av, PREVIEW_POSES[pose || 'idle'], look.hand); this.scene.add(av.g);
      syncReal(av); await realReadyOf(av); if (this.dead) { dropPlayer(av); throw new Error('關掉了'); } syncReal(av);
      if (bald) av.g.traverse((o) => { if (o.userData.hair) o.visible = false; });
      const [p, t] = shotFor(shotKey, look.sex); this.cam.position.set(...p); this.cam.lookAt(...t);
      if (shotKey === 'eyes' || shotKey === 'head' || shotKey === 'mark') {   // 眼型、眉型：對準眼睛拍特寫；臉上特徵：對準鼻子拍整張臉；髮型：從斜側面拍整顆頭（看得到後面的馬尾）
        const c = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0; av.g.updateMatrixWorld(true);
        av.g.traverse((o) => { if (o.userData.kind === 'iris') { o.geometry.computeBoundingBox(); c.add(o.geometry.boundingBox.getCenter(v).applyMatrix4(o.matrixWorld)); n++; } });
        if (n) { c.multiplyScalar(1 / n); const eyes = shotKey === 'eyes'; if (shotKey === 'mark') { this.cam.position.copy(c).add(v.set(0, -0.012, 0.33)); this.cam.lookAt(c.add(v.set(0, -0.012, 0))); } else { this.cam.position.copy(c).add(eyes ? v.set(0, 0.012, 0.27) : v.set(0.62, 0.06, 0.48)); this.cam.lookAt(eyes ? c.add(v.set(0, 0.012, 0)) : c.add(v.set(0, -0.015, -0.1))); } }
      }
      const r = this.r, dpr = r.getPixelRatio(), S = this.S, sz = r.getSize(new THREE.Vector2());
      const small = r.domElement.width < S || r.domElement.height < S;   // 視窗太小（最小化、隱藏）時先把畫布撐開，不然複製會出錯
      if (small) r.setSize(Math.max(sz.x, S / dpr), Math.max(sz.y, S / dpr), false);
      r.setScissorTest(true); r.setViewport(0, 0, S / dpr, S / dpr); r.setScissor(0, 0, S / dpr, S / dpr);
      r.render(this.scene, this.cam);
      this.x.clearRect(0, 0, S, S); this.x.drawImage(r.domElement, 0, r.domElement.height - S, S, S, 0, 0, S, S);
      r.setScissorTest(false); if (small) r.setSize(sz.x, sz.y, false); r.setViewport(0, 0, sz.x, sz.y);
      this.scene.remove(av.g); this.note(av.g); dropPlayer(av); return this.c.toDataURL('image/png');
    });
    this.q = job.catch(() => {}); this.cache.set(key, job); return job;
  }
  dispose() { this.dead = true; }
}
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const img = (url, cls = '') => { const i = document.createElement('img'); i.src = BLANK; if (cls) i.className = cls; url.then((u) => { i.src = u; }, () => {}); return i; };

export function openCreator({ look = null, looks = null, background = 'assets/img/creator-bg.jpg', mode = 'create', onDone, onCancel } = {}) {
  const sex0 = look && look.sex ? 1 : 0;
  let L = normReal(look && look.real ? { ...look.real, num: look.num ?? look.real.num } : { ...REAL_DEFAULTS[sex0], num: look && look.num != null ? look.num : REAL_DEFAULTS[sex0].num });
  const slots = [0, 1].map((s) => { const R = looks && decodeReal(looks[s]); return R && R.sex === s ? R : null; });   // 兩個性別各自的樣子；L＝正在改的那套
  const slotOf = (s) => (s === L.sex ? L : normReal({ ...(slots[s] || REAL_DEFAULTS[s]), hand: L.hand, num: L.num, top: L.top }));   // 背號、袖型、慣用手兩套共用
  let kit = 'orange', pose = 'idle', cat = 'face', av = null, yaw = 0.35, zoom = 0;
  if (!document.getElementById('cc-css')) { const st = document.createElement('style'); st.id = 'cc-css'; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.className = 'cc';
  root.innerHTML = `<div class="cc-stage"><div class="cc-title">${mode === 'create' ? '建立你的角色' : '調整外觀'}</div><div class="cc-tip">拖曳可以轉動角色・滾輪拉近</div></div>
    <div class="cc-panel"><div class="cc-cats"></div><div class="cc-h"></div><div class="cc-grid"></div>
    <div class="cc-foot"><button class="cc-rand">隨機</button>${mode === 'edit' ? '<button class="cc-cancel">取消</button>' : ''}<button class="cc-done">${mode === 'create' ? '完成，開始遊戲' : '儲存'}</button></div></div>`;
  document.body.appendChild(root);
  const stage = root.querySelector('.cc-stage'), catsEl = root.querySelector('.cc-cats'), gridEl = root.querySelector('.cc-grid'), hEl = root.querySelector('.cc-h');

  // 主畫面
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = null;
  lights(scene, true);
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.25 }));
  shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.receiveShadow = true; scene.add(shadowFloor);
  const backgroundImage = new Image();
  backgroundImage.onload = () => { if (!root.isConnected) return; stage.style.backgroundImage = `url(${JSON.stringify(backgroundImage.src)})`; stage.dataset.background = 'photo'; };
  backgroundImage.onerror = () => {
    if (!root.isConnected) return;
    stage.dataset.background = 'fallback'; scene.remove(shadowFloor);
    scene.background = new THREE.Color('#E8DCCB'); scene.fog = new THREE.Fog('#E8DCCB', 12, 30); buildCourt(scene);
  };
  backgroundImage.src = background || '';
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
  const resize = () => { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();
  const note = trackUses(THREE, renderer), thumbs = new Thumbs(renderer, note);
  // 所有主舞台鏡頭沿用拍照位置，以同一個裁切窗同步放大照片與 3D
  const photoCamera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 60);
  photoCamera.position.set(...SHOTS.full[0]); photoCamera.lookAt(...SHOTS.full[1]); photoCamera.updateMatrixWorld();
  const focus = new THREE.Vector3();
  let photoZoom = 1, focusY = 0.5;

  const rebuild = () => {
    if (av) { note(av.g); scene.remove(av.g); dropPlayer(av); }
    av = makePlayer(lookFromReal(L), kit); applyStaticPose(av, PREVIEW_POSES[CATS.find((c) => c.k === cat).pose || pose], L.hand);   /* 選慣用手時擺扣球的樣子 */
    av.g.traverse((o) => { if (o.isMesh && o.visible) o.castShadow = true; }); scene.add(av.g);
  };
  const shotOf = () => (zoom > 0.5 ? 'head' : CATS.find((c) => c.k === cat).shot);
  // 拖曳轉身、滾輪拉近
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', (e) => { if (drag != null) { yaw += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  renderer.domElement.addEventListener('pointerup', () => (drag = null));
  renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0, Math.min(1, zoom + (e.deltaY < 0 ? 0.5 : -0.5))); }, { passive: false });

  const set = (k, v) => { if (k === 'sex') { if (v === L.sex) return; const next = slotOf(v); slots[L.sex] = L; L = next; } else L = normReal({ ...L, [k]: v }); rebuild(); drawCats(); drawGrid(); };   /* 換性別＝換到那個性別自己的那套，原本那套留著；其他選項只改自己那一項 */
  function cellsFor(c) {
    if (c.k === 'preview' || c.k === 'num') return null;
    const list = c.k === 'face' ? faceList(L.sex) : c.k === 'hair' ? hairList(L.sex) : c.k === 'eye' ? eyeList() : c.k === 'brow' ? browList() : (c.swatch ? REAL_OPTIONS[c.k] : OPTS[c.k]).map((n, i) => [n, i]);
    return list.map(([label, i]) => {
      const lk = c.k === 'sex' ? slotOf(i) : normReal({ ...L, [c.k]: i });   /* 小圖＝現在的樣子只換這一項；性別的小圖＝那個性別自己的那套 */
      return { i, label: c.swatch ? c.names[i] : label, color: c.swatch ? swatchOf(c.k, i, L) : null, img: c.swatch ? null : () => thumbs.shot(lk, kit, c.tshot || c.shot, c.pose || '', c.k === 'eye' || c.k === 'brow' || c.k === 'mark'), off: c.k === 'sockColor' && !L.sock };
    });
  }
  function drawCats() {
    const left = catsEl.scrollLeft; catsEl.innerHTML = '';
    for (const c of CATS) {
      const el = document.createElement('div'); el.className = 'cc-cat' + (c.k === cat ? ' on' : '');
      if (c.k === 'num') el.innerHTML = `<div class="ic">${L.num}</div>`;
      else if (c.k === 'preview') el.innerHTML = `<div class="ic">${uiIcon('play')}</div>`;
      else if (c.swatch) el.innerHTML = `<div class="ic"><div style="width:30px;height:30px;border-radius:50%;background:${swatchOf(c.k, L[c.k], L)};box-shadow:inset 0 -4px 8px #0002"></div></div>`;
      else el.appendChild(img(thumbs.shot(L, kit, c.tshot || c.shot, c.pose || '', c.k === 'eye' || c.k === 'brow' || c.k === 'mark')));
      el.append(c.name); el.onclick = () => { const p0 = CATS.find((x) => x.k === cat).pose; cat = c.k; zoom = 0; if (p0 !== c.pose) rebuild(); drawCats(); drawGrid(); };
      catsEl.appendChild(el);
    }
    catsEl.scrollLeft = left;   // 手機版分類是一排左右滑：重畫後留在原本的位置
  }
  function cell(content, on, onclick, off) { const el = document.createElement('div'); el.className = 'cc-opt' + (on ? ' on' : '') + (off ? ' off' : ''); if (typeof content === 'string') el.innerHTML = content; else el.append(...content); el.onclick = onclick; gridEl.appendChild(el); return el; }
  const label = (t) => { const s = document.createElement('span'); s.textContent = t; return s; };
  let gridCat = '';
  function drawGrid() {   // 同一類重畫（選了一款）：捲動位置不變
    const top = gridCat === cat ? gridEl.scrollTop : 0; gridCat = cat; fillGrid(); gridEl.scrollTop = top;
  }
  function fillGrid() {
    const c = CATS.find((x) => x.k === cat); gridEl.innerHTML = '';
    hEl.innerHTML = `${c.name}<small>${c.k === 'sex' ? '' : c.k === 'preview' ? '遊戲中按 T 換動作' : c.k === 'face' ? '' : c.k === 'eye' ? '' : c.k === 'brow' ? '' : c.k === 'hair' ? (L.sex ? '女生髮型' : '男生髮型') : c.k === 'sockColor' && !L.sock ? '沒穿襪子' : ''}</small>`;
    if (c.k === 'num') {
      const box = document.createElement('div'); box.className = 'cc-num';
      box.innerHTML = `<div class="big">${L.num}</div><div class="cc-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '清除', 0, '⌫'].map((d) => `<b data-d="${d}">${d}</b>`).join('')}</div><div class="cc-sub">背號 0～99，印在球衣前後</div>`;
      box.onclick = (e) => { const d = e.target.dataset && e.target.dataset.d; if (d == null) return; let s = String(L.num);
        if (d === '清除') s = '0'; else if (d === '⌫') s = s.length > 1 ? s.slice(0, -1) : '0'; else s = s === '0' ? d : (s + d).slice(-2);
        set('num', +s); };
      gridEl.appendChild(box); return;
    }
    if (c.k === 'preview') {
      const sub = (t) => { const d = document.createElement('div'); d.className = 'cc-sub'; d.textContent = t; gridEl.appendChild(d); };
      sub('隊服（開賽時自動分配，這裡只是看看）');
      for (const k in KITS) cell([img(thumbs.shot(L, k, 'torso')), label(KITS[k].name)], kit === k, () => { kit = k; rebuild(); drawCats(); drawGrid(); });
      sub('動作');
      for (const k in PREVIEW_POSES) cell([img(thumbs.shot(L, kit, 'full', k)), label(PREVIEW_POSES[k].name)], pose === k, () => { pose = k; rebuild(); drawGrid(); });
      return;
    }
    for (const o of cellsFor(c)) cell(o.color ? `<div class="sw" style="background:${o.color}"></div><span>${o.label}</span>` : [img(o.img()), label(o.label)], L[c.k] === o.i, () => set(c.k, o.i), o.off);
  }
  root.querySelector('.cc-rand').onclick = () => { const hand = L.hand; L = { ...normReal({ ...randomReal(Math.floor(Math.random() * 1e9), L.sex), num: L.num, top: L.top }), hand, mark: Math.random() < 0.35 ? 1 + Math.floor(Math.random() * (REAL_OPTIONS.mark.length - 1)) : 0 }; /* 只隨機現在這個性別的樣子，背號、袖型、慣用手不變 */ rebuild(); drawCats(); drawGrid(); };
  root.querySelector('.cc-done').onclick = () => { const o = 1 - L.sex, other = slots[o] ? encodeReal(slotOf(o)) : null; close(); onDone && onDone(lookFromReal(L), other); };
  const cancel = root.querySelector('.cc-cancel'); if (cancel) cancel.onclick = () => { close(); onCancel && onCancel(); };

  const panel = root.querySelector('.cc-panel'); panel.inert = true;
  hEl.textContent = '角色載入中…';
  (async () => {
    await preloadAvatars(); await preloadReal();
    if (!alive) return;
    rebuild(); drawCats(); drawGrid(); panel.inert = false;
  })();
  // 鏡頭跟著選的部位移動（角色放在畫面中間偏左一點）
  let alive = true, last = performance.now();
  (function loop(now) {
    if (!alive) return; requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0)); last = now;
    const [p, t] = shotFor(shotOf(), L.sex), k = 1 - Math.exp(-dt * 6);
    const shot = shotOf();
    const targetZoom = shot === 'full' ? 1 : 4.2 / Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]);
    focus.set(...t).project(photoCamera);
    photoZoom += (targetZoom - photoZoom) * k;
    focusY += ((shot === 'full' ? 0.5 : (1 - focus.y) / 2) - focusY) * k;
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    const scale = Math.max(w / 2560, h / 1440) * photoZoom;
    const ox = 1280 - w / (2 * scale), oy = focusY * 1440 - h / (2 * scale);
    camera.position.copy(photoCamera.position); camera.quaternion.copy(photoCamera.quaternion);
    camera.setViewOffset(2560, 1440, ox, oy, w / scale, h / scale);
    stage.style.backgroundSize = `${2560 * scale}px ${1440 * scale}px`;
    stage.style.backgroundPosition = `${-ox * scale}px ${-oy * scale}px`;
    if (av) { av.g.rotation.y += (yaw + (shot === 'back' ? Math.PI : 0) - av.g.rotation.y) * k; av.spine.rotation.z = Math.sin(now / 900) * 0.012; syncReal(av, dt); }
    renderer.render(scene, camera);
  })(last);

  window.__cc = { renderer, scene, camera, get av() { return av; }, get look() { return L; } };
  function close() { alive = false; backgroundImage.onload = backgroundImage.onerror = null; shadowFloor.geometry.dispose(); shadowFloor.material.dispose(); ro.disconnect(); if (av) { note(av.g); dropPlayer(av); } thumbs.dispose(); renderer._forget(); renderer.dispose(); renderer.forceContextLoss(); root.remove(); delete window.__cc; }
  return close;
}
