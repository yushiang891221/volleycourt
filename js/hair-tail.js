// 12-15 加：男生短髮整個重做（寸頭、刺蝟、捲髮、逗號、兩側推短、旁分、狼尾）、女生丸子頭、麻花辮、低雙馬尾、運動短髮。
// 程式做的髮型（2026-11-30）：VRoid 的頭沒有綁在後面的馬尾，男生髮型也只有三款，這裡用程式做：low 低馬尾、high 高馬尾（女生）；fringe 自然瀏海、part 中分、slick 後梳油頭（男生）。
// 底是短平頭那顆頭的「頭皮髮層」（HairBack），上面加：往後梳到綁點的髮束 → 綁點的髮圈 → 馬尾；低馬尾另外有兩邊散下來的瀏海。
// 每一撮是扁扁的實心髮束（兩頭收尖），座標是那顆頭自己的座標（朝 -Z、公尺）。同一款只做一次，所有角色共用。
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 髮絲貼圖（灰階，顏色由材質給）：直的細線，頭尾暗一點、中間一段亮光
let MAP = null;
function strandMap() {
  if (MAP) return MAP;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), r = rng(7);
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#c4c4c4'); g.addColorStop(0.25, '#ececec'); g.addColorStop(0.42, '#ffffff'); g.addColorStop(0.6, '#eaeaea'); g.addColorStop(1, '#b4b4b4');
  x.fillStyle = g; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 90; i++) { const px = r() * 128; x.strokeStyle = r() < 0.65 ? `rgba(70,70,70,${0.06 + r() * 0.16})` : `rgba(255,255,255,${0.1 + r() * 0.2})`; x.lineWidth = 0.6 + r() * 1.4; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 256); x.stroke(); }
  MAP = new THREE.CanvasTexture(c); MAP.colorSpace = THREE.SRGBColorSpace; MAP.wrapS = MAP.wrapT = THREE.RepeatWrapping; MAP.anisotropy = 4; MAP.flipY = false;
  return MAP;
}

// 很多撮髮束合成一個網格。path＝一串點；up(點,t)＝髮束扁的那一面朝哪；w(t)／h(t)＝寬、厚（半徑）
class Strands {
  constructor() { this.p = []; this.uv = []; this.ix = []; this.n = []; }
  add(pts, up, w, h, seg = 14, u0 = 0) {
    const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), M = 8, base = this.p.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = cv.getPoint(t), T = cv.getTangent(t), N = up(c, t).clone(); N.addScaledVector(T, -N.dot(T)).normalize();
      const S = new THREE.Vector3().crossVectors(T, N).normalize(), a = w(t), b = h(t);
      for (let k = 0; k < M; k++) {
        const an = k / M * Math.PI * 2, x = Math.cos(an), y = Math.sin(an);
        this.p.push(c.x + S.x * x * a + N.x * y * b, c.y + S.y * x * a + N.y * y * b, c.z + S.z * x * a + N.z * y * b);
        const nn = S.clone().multiplyScalar(x * 0.55).addScaledVector(N, y).normalize(); this.n.push(nn.x, nn.y, nn.z);   // 法線偏向扁面：一撮一撮的明暗比較柔
        this.uv.push(u0 + (x * 0.5 + 0.5) * 0.35, t);
      }
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < M; k++) { const a = base + i * M + k, b = base + i * M + (k + 1) % M, c = a + M, d = b + M; this.ix.push(a, c, b, b, c, d); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.ix);
    return g;
  }
}

// 頭皮：從頭中心往外看，髮層（HairBack）離中心多遠
// 12-15 開局卡頓：一款髮型要問幾千次、每次跟頭皮每個三角形都算一遍，手機上一款要卡 0.3～0.5 秒（新髮型的電腦球員一上場就卡一下）。
//   先記下每個三角形「從頭中心看過去」的方向範圍（中心方向＋最大夾角）：射線方向在範圍外就一定打不到，直接跳過。結果跟全部算一遍完全一樣
function scalp(cap, C) {
  const p = cap.attributes.position, ix = cap.index.array, ray = new THREE.Ray(C.clone(), V(0, 1, 0)), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), hit = V(0, 0, 0);
  const nT = ix.length / 3, cone = new Float32Array(nT * 4), m = V(0, 0, 0);
  for (let t = 0; t < nT; t++) {
    a.fromBufferAttribute(p, ix[t * 3]).sub(C); b.fromBufferAttribute(p, ix[t * 3 + 1]).sub(C); c.fromBufferAttribute(p, ix[t * 3 + 2]).sub(C);
    let k = -2;   // 範圍太大（貼著頭中心、或超過 80 度）就每次都算
    if (a.lengthSq() > 1e-12 && b.lengthSq() > 1e-12 && c.lengthSq() > 1e-12) { a.normalize(); b.normalize(); c.normalize(); m.copy(a).add(b).add(c); if (m.lengthSq() > 1e-12) { m.normalize(); const q = Math.min(m.dot(a), m.dot(b), m.dot(c)); if (q > 0.17) k = q - 1e-4; } }
    cone[t * 4] = m.x; cone[t * 4 + 1] = m.y; cone[t * 4 + 2] = m.z; cone[t * 4 + 3] = k;
  }
  // 再照方向分格（緯度 NR 列 × 經度 NC 欄）：每格只記方向範圍碰得到這一格的三角形，問的時候只看那一格
  const NR = 24, NC = 48, cells = Array.from({ length: NR * NC }, () => []), all = [], PI = Math.PI;
  const rowOf = (th) => Math.min(NR - 1, Math.max(0, Math.floor(th / PI * NR))), colOf = (ph) => ((Math.floor((ph + PI) / (2 * PI) * NC) % NC) + NC) % NC;
  for (let t = 0; t < nT; t++) {
    const j = t * 4, k = cone[j + 3]; if (k < -1) { all.push(t); continue; }
    const r = Math.acos(Math.min(1, k)) + 1e-3, th = Math.acos(Math.max(-1, Math.min(1, cone[j + 1]))), ph = Math.atan2(cone[j + 2], cone[j]);
    const r0 = rowOf(th - r), r1 = rowOf(th + r), st = Math.sin(th), wide = th - r <= 0 || th + r >= PI || Math.sin(r) >= st;
    const dp = wide ? PI : Math.asin(Math.sin(r) / st) + 1e-3, c0 = wide ? 0 : Math.floor((ph - dp + PI) / (2 * PI) * NC), c1 = wide ? NC - 1 : Math.floor((ph + dp + PI) / (2 * PI) * NC);
    for (let ro = r0; ro <= r1; ro++) for (let co = c0; co <= Math.min(c1, c0 + NC - 1); co++) cells[ro * NC + ((co % NC) + NC) % NC].push(t);
  }
  const test = (t, d) => { const j = t * 4; if (d.x * cone[j] + d.y * cone[j + 1] + d.z * cone[j + 2] < cone[j + 3]) return 0; a.fromBufferAttribute(p, ix[t * 3]); b.fromBufferAttribute(p, ix[t * 3 + 1]); c.fromBufferAttribute(p, ix[t * 3 + 2]); return ray.intersectTriangle(a, b, c, false, hit) ? hit.distanceTo(C) : 0; };
  return (dir) => {
    ray.direction.copy(dir).normalize(); const d = ray.direction; let best = 0;
    const list = cells[rowOf(Math.acos(Math.max(-1, Math.min(1, d.y)))) * NC + colOf(Math.atan2(d.z, d.x))];
    for (const t of list) best = Math.max(best, test(t, d));
    for (const t of all) best = Math.max(best, test(t, d));
    return best || null;
  };
}

// 形狀（照短平頭那顆頭量的，H＝臉皮高度 0.233）：tie＝綁點方向（從頭中心看，x 右、y 上、z 後）、out＝綁點離頭皮多遠
const KIND = {
  high: { tie: [0, 0.62, 0.79], out: 0.014, len: 1, bow: 0 },
  low: { tie: [0, -0.5, 0.87], out: 0.016, len: 1, bow: 1 },
  // 12-15 女生新髮型：bun 丸子頭（綁在頭頂後面、捲成一顆）、braid 麻花辮（低綁、三股編）、twin 低雙馬尾（耳朵後面各綁一束，中分）
  bun: { tie: [0, 0.74, 0.67], out: 0.014, seed: 41 },
  braid: { tie: [0, -0.5, 0.87], out: 0.016, seed: 43, low: 1 },
  twin: { tie: [0.8, -0.45, 0.4], out: 0.014, seed: 47, low: 1, twin: 1 },
};
const CACHE = {};
// 幾個髮圈合成一個網格（都是 TorusGeometry：有 position、normal、uv、index）
function mergeGeo(list) {
  if (list.length === 1) return list[0];
  const g = new THREE.BufferGeometry(), at = {}, ix = []; let base = 0;
  for (const k of ['position', 'normal', 'uv']) at[k] = [];
  for (const q of list) { for (const k in at) at[k].push(...q.attributes[k].array); ix.push(...[...q.index.array].map((i) => i + base)); base += q.attributes.position.count; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at.uv, 2)); g.setIndex(ix);
  return g;
}
// D＝loadVroid 讀好的短平頭（base_female／base_male）；回傳 { sweep, tail, tie, map }（男生短髮只有 sweep）
export function buildTail(kind, D) {
  if (CACHE[kind]) return CACHE[kind];
  if (!KIND[kind]) return (CACHE[kind] = buildShort(kind, D));
  const K = KIND[kind], low = kind === 'low' || !!K.low, sb = D.skinBox, cap = D.hair.find((h) => h.cap).geo, r = rng(K.seed || (low ? 21 : 11));
  cap.computeBoundingBox(); const cb = cap.boundingBox, S = (sb.max.y - sb.min.y) / 0.233;   // 大小比例
  const C = V(0, cb.max.y - 0.105 * S, (cb.min.z + cb.max.z) / 2 + 0.002 * S), R = scalp(cap, C);
  const rad = (dir) => R(dir) || 0.1 * S, onHead = (dir, off) => C.clone().addScaledVector(dir, rad(dir) + off * S);
  const onHeadAt = (az, e, off) => { const d = V(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)); return C.clone().addScaledVector(d, (R(d) || 0.104 * S) + off * S); };
  const tieD = V(...K.tie).normalize(), tieP = onHead(tieD, K.out);
  const tieL = V(-K.tie[0], K.tie[1], K.tie[2]).normalize(), tiePL = onHead(tieL, K.out);   // 雙馬尾左邊那個
  const sweep = new Strands(), tail = new Strands();

  // ---- 往後梳：髮際線一圈（角度 0＝額頭正中間，繞過鬢角、耳朵上面到後頸）每個點一撮，沿著頭皮到綁點 ----
  const hairline = (a) => {   // a：0～π（左右對稱）→ 髮際線的方向：額頭高、鬢角往下、耳朵上面、耳後往下到後頸
    const key = [[0, 0.47], [0.35, 0.43], [0.7, 0.24], [0.95, -0.02], [1.15, -0.3], [1.3, -0.36], [1.5, -0.12], [1.8, -0.12], [2.0, -0.55], [2.3, -0.92], [Math.PI, -0.98]];
    let i = 1; while (i < key.length - 1 && key[i][0] < a) i++; const [a0, e0] = key[i - 1], [a1, e1] = key[i], t = Math.min(1, Math.max(0, (a - a0) / (a1 - a0))), e = e0 + (e1 - e0) * t * t * (3 - 2 * t);
    return e;   // 仰角（弧度）
  };
  // 耳朵（左右約 83～112 度、仰角 -0.15 以下）：髮束一律從耳朵上面、後面繞過去
  const overEar = (d, up) => {
    const az = Math.atan2(d.x, -d.z), e = Math.asin(Math.max(-1, Math.min(1, d.y))), x = (Math.abs(az) - 1.68) / 0.62, f = -0.1 + up - 1.1 * x * x * x * x - 0.12 * x * x;
    if (Math.abs(x) > 1.3 || e > f) return; d.set(Math.sin(az) * Math.cos(f), Math.sin(f), -Math.cos(az) * Math.cos(f));
  };
  const layers = [[34, 0.0035, 0.0135, 0], [30, 0.006, 0.012, 0.5]];   // [撮數, 離頭皮, 半寬, 錯開]
  for (const [n, off, w0, sh] of layers) for (let i = 0; i < n; i++) {
    const az = ((i + sh) / n) * Math.PI * 2 - Math.PI, side = Math.sign(az) || 1, e = hairline(Math.abs(az)) + (r() - 0.5) * 0.04 + sh * 0.1;
    const d0 = V(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize();
    const lift = low && !K.twin && Math.abs(az) < 1.9 ? 0.12 : 0.02, over = 0.1 * r(), TD = K.twin && side < 0 ? tieL : tieD, TP = K.twin && side < 0 ? tiePL : tieP;
    const A = Math.abs(az), via = low && !K.twin && A < 2.3 ? V(Math.sin(az) * 1.15, 1.15 * Math.cos(A * 0.62), 0.5).multiplyScalar(1.1) : null;   // 低馬尾：先往上翻過頭頂再往後（直接走最短路會從兩邊繞，後腦空一塊）
    const ang = d0.angleTo(TD), pts = [], N = 9, jit = (r() - 0.5) * 0.05;
    for (let k = 0; k <= N; k++) {
      const t = k / N, d = via ? d0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(TD, t * t) : d0.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).addScaledVector(TD, Math.sin(t * ang) / Math.sin(ang));
      const b = Math.sin(t * Math.PI); d.y += lift * b; d.x += side * jit * b; d.normalize(); overEar(d, over);
      const ease = t > 0.8 ? (t - 0.8) / 0.2 : 0, o = (k === 0 ? -0.002 : off) + (K.out - off) * ease * ease;
      pts.push(onHead(d, o));
    }
    pts[N].copy(TP).addScaledVector(V(K.twin ? 0 : Math.sin(az) * 0.5, (1 - Math.abs(Math.cos(az))) * 0.3, 0), 0.006 * S);
    const long = Math.min(1, ang / 1.2);
    sweep.add(pts, (c) => c.clone().sub(C), (t) => w0 * S * (0.25 + 0.75 * Math.min(1, t / 0.18)) * (1 - 0.72 * Math.max(0, (t - 0.45) / 0.55)) * (0.6 + 0.4 * long), (t) => 0.0032 * S * Math.min(1, 0.25 + t / 0.15), 14, r());
  }

  // ---- 馬尾：一條主線＋很多撮，根部擠在髮圈裡、中間散開、尾端收尖 ----
  const b = (x, y, z) => tieP.clone().add(V(x * S, y * S, z * S));
  let spine = low ? [b(0, 0, 0), b(0, -0.006, 0.022), b(0, -0.045, 0.034), b(0, -0.11, 0.033), b(0, -0.19, 0.04), b(0, -0.28, 0.034)]
    : [b(0, 0, 0), b(0, 0.022, 0.018), b(0, 0.026, 0.044), b(0, -0.012, 0.072), b(0, -0.08, 0.083), b(0, -0.16, 0.086), b(0, -0.235, 0.1)];
  let sp = new THREE.CatmullRomCurve3(spine, false, 'centripetal');
  let full = (t) => (low ? 0.0075 + 0.031 * Math.sin(Math.min(1, t / 0.75) * Math.PI * 0.62) : 0.0075 + 0.031 * Math.sin(Math.min(1, t / 0.7) * Math.PI * 0.6)) * (t > 0.7 ? 1 - (t - 0.7) * 1.35 : 1) * S;   // 馬尾多粗
  const pony = (sp, full, out, NT = 30, wavA = (low ? 0.011 : 0.0028), wavF = (low ? 15 : 8), wk = 1) => { for (let i = 0; i < NT; i++) {
    const an = i * 2.39996, ring = Math.sqrt((i + 0.5) / NT), end = 0.8 + r() * 0.2 - (ring > 0.8 ? r() * 0.12 : 0), pts = [], N = 10, ph = r() * 6, wav = wavA * S;
    const cen = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N * end, c = sp.getPoint(t), T = sp.getTangent(t), X = V(1, 0, 0), Y = new THREE.Vector3().crossVectors(T, X).normalize(), f = full(t) * ring;
      const wv = wav * Math.min(1, t * 2.5) * Math.sin(t * wavF + ph);
      cen.push(c); pts.push(c.clone().addScaledVector(X, Math.cos(an) * f * 1.1 + wv).addScaledVector(Y, Math.sin(an) * f + wv * 0.5));
    }
    const cc = new THREE.CatmullRomCurve3(cen), wMax = (0.0125 + r() * 0.005) * S * wk;
    out.add(pts, (c, t) => { const q = c.clone().sub(cc.getPoint(t)); return q.lengthSq() < 1e-8 ? V(0, 0, 1) : q; }, (t) => wMax * (0.4 + 0.6 * Math.min(1, t / 0.2)) * (t > 0.55 ? Math.max(0.03, 1 - ((t - 0.55) / 0.45) ** 1.6) : 1), (t) => 0.0036 * S * (t > 0.6 ? Math.max(0.1, 1 - (t - 0.6) / 0.42) : 1), 22, r());
  } };
  const ties = [], torus = (sp0, at, R0 = 0.0125, r0 = 0.0052) => { const tr = new THREE.TorusGeometry(R0 * S, r0 * S, 10, 28); tr.scale(1.08, 1, 1.5); tr.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), sp0.getTangent(at))); const c0 = sp0.getPoint(at); tr.translate(c0.x, c0.y, c0.z); ties.push(tr); };
  let pivot = tieP.clone(), sway = null;
  if (kind === 'low' || kind === 'high') { pony(sp, full, tail); torus(sp, 0.035); }
  else if (K.twin) {   // 低雙馬尾：耳朵後面各一束，垂在肩膀前後；放在 sweep 裡跟著頭髮一起輕輕晃（不另外算馬尾甩動）
    for (const s of [1, -1]) {
      const P0 = s > 0 ? tieP : tiePL, bb = (x, y, z) => P0.clone().add(V(s * x * S, y * S, z * S));
      const sp2 = new THREE.CatmullRomCurve3([bb(0, 0, 0), bb(0.012, -0.018, 0.006), bb(0.022, -0.07, 0.0), bb(0.026, -0.13, -0.008), bb(0.022, -0.19, -0.014)], false, 'centripetal');
      pony(sp2, (t) => (0.006 + 0.021 * Math.sin(Math.min(1, t / 0.7) * Math.PI * 0.6)) * (t > 0.7 ? 1 - (t - 0.7) * 1.35 : 1) * S, sweep, 18, 0.006, 12, 0.85); torus(sp2, 0.04, 0.0105, 0.0045);
    }
    spine = [tieP, tieP.clone().add(V(0, -0.1 * S, 0))]; pivot = null;
  } else if (kind === 'bun') {   // 丸子頭：綁點外面一顆扁扁的球，髮束一圈一圈捲上去
    const n = tieD.clone(), u = V(1, 0, 0), v = new THREE.Vector3().crossVectors(n, u).normalize(), Cb = tieP.clone().addScaledVector(n, 0.024 * S), rb = 0.037 * S, rz = 0.03 * S, NB = 18;
    for (let j = 0; j < NB; j++) {
      const a0 = j * 2.39996, la = -0.35 + 1.5 * (j / NB), lb = la + 0.5 + r() * 0.15, turns = 1.1 + r() * 0.3, pts = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, th = a0 + t * Math.PI * 2 * turns, lat = Math.min(1.45, la + (lb - la) * t), q = Math.cos(lat); pts.push(Cb.clone().addScaledVector(u, Math.cos(th) * rb * q).addScaledVector(v, Math.sin(th) * rb * q).addScaledVector(n, rz * Math.sin(lat))); }
      const w = (0.012 + r() * 0.003) * S;
      tail.add(pts, (c) => c.clone().sub(Cb), (t) => w * Math.min(1, 0.2 + t * 4) * Math.min(1, 0.15 + (1 - t) * 3.5), (t) => 0.0055 * S * Math.min(1, 0.3 + t * 4) * Math.min(1, 0.3 + (1 - t) * 3), 24, r());
    }
    const bsp = new THREE.CatmullRomCurve3([tieP.clone().addScaledVector(n, -0.004 * S), tieP.clone().addScaledVector(n, 0.02 * S)]); torus(bsp, 0.12, 0.021, 0.0055);
    spine = [tieP, Cb]; pivot = null;
  } else if (kind === 'braid') {   // 麻花辮：三股交錯往下編，尾巴一小撮散開
    spine = [b(0, 0, 0), b(0, -0.01, 0.024), b(0, -0.06, 0.036), b(0, -0.14, 0.036), b(0, -0.23, 0.042), b(0, -0.31, 0.038)];
    sp = new THREE.CatmullRomCurve3(spine, false, 'centripetal');
    const E = 0.86, cyc = 5.2;
    for (let k = 0; k < 3; k++) {
      const pts = [];
      for (let i = 0; i <= 90; i++) {
        const s0 = i / 90 * E, c = sp.getPoint(s0), T = sp.getTangent(s0), X = V(1, 0, 0), Yb = new THREE.Vector3().crossVectors(T, X).normalize(), ph = s0 * cyc * Math.PI * 2 + k * Math.PI * 2 / 3, g = Math.min(1, s0 / 0.07) * (1 - 0.35 * s0 / E);
        pts.push(c.clone().addScaledVector(X, 0.0145 * S * g * Math.sin(ph)).addScaledVector(Yb, 0.0072 * S * g * Math.sin(2 * ph)));
      }
      tail.add(pts, (c, t) => { const q = c.clone().sub(sp.getPoint(t * E)); return q.lengthSq() < 1e-10 ? V(0, 0, 1) : q; }, (t) => (0.0125 - 0.0035 * t) * S * Math.min(1, 0.4 + t * 12), (t) => 0.0075 * S * (1 - 0.3 * t), 140, r());
    }
    const tsp = new THREE.CatmullRomCurve3(spine.slice(-3).map((q, i) => i ? q : sp.getPoint(E - 0.02)), false, 'centripetal');
    pony(new THREE.CatmullRomCurve3([sp.getPoint(E - 0.03), sp.getPoint(E), spine[spine.length - 1].clone().add(V(0, -0.02 * S, 0))]), (t) => (0.006 + 0.012 * Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5)) * (t > 0.6 ? 1 - (t - 0.6) * 1.6 : 1) * S, tail, 14, 0.003, 10, 0.75);
    torus(sp, 0.03, 0.0115, 0.005); torus(sp, E - 0.015, 0.0085, 0.0042); sway = 'low'; void tsp;
  }

  // ---- 低馬尾：中間分開、往兩邊散下來的瀏海和臉旁邊的髮絲 ----
  if (low) {   // 麻花辮、雙馬尾也有
    const fr = sb.min.z, top = cb.max.y, ey = sb.min.y + (sb.max.y - sb.min.y) * 0.42, P = (x, y, z) => V(x * S, top + y * S, fr + z * S);
    const bang = (s, i) => {   // i：0＝最靠中間（短，到眉尾）→ 5＝最外面（長，到下巴旁邊）
      const k = i / 5, L = (u, v) => u + (v - u) * k;
      return [P(s * L(0.004, 0.012), L(-0.03, -0.014), L(0.03, 0.058)), P(s * L(0.016, 0.034), L(-0.034, -0.028), L(0.002, 0.016)), P(s * L(0.034, 0.062), L(-0.058, -0.07), L(-0.008, 0.008)),
        P(s * L(0.052, 0.086), L(-0.084, -0.112), L(-0.002, 0.022)), P(s * L(0.067, 0.1), L(-0.104, -0.15), L(0.01, 0.036)), P(s * L(0.079, 0.094), L(-0.116, -0.2), L(0.024, 0.036))];
    };
    // 12-16 使用者「只有兩根鬚鬚的感覺、不夠像」：一邊 6 撮 → 11 撮（中間的插在縫裡、稍微往前一層），寬一點、厚一點，尾端晚一點才收、長短參差 → 看起來是一片有份量的瀏海
    const NB = 11;
    for (const s of [1, -1]) for (let j = 0; j < NB; j++) {
      const i = j / (NB - 1) * 5, pts = bang(s, i).map((q) => q.add(V((r() - 0.5) * 0.004 * S, (r() - 0.5) * 0.004 * S, (j % 2 ? -0.0018 : 0) * S)));
      const tip = (r() - 0.35) * 0.022 * S; pts[5].y -= tip; pts[4].y -= tip * 0.4;   // 髮尾長短參差
      const w = (0.0128 - 0.0007 * i) * S * (0.9 + 0.2 * r());
      sweep.add(pts, (c) => c.clone().sub(V(0, C.y, C.z)).setY((c.y - ey) * 0.6), (t) => w * Math.min(1, 0.4 + t * 2.4) * (t > 0.55 ? Math.max(0.05, 1 - ((t - 0.55) / 0.45) ** 1.3) : 1), (t) => 0.0042 * S * (t > 0.7 ? Math.max(0.15, 1 - (t - 0.7) / 0.32) : 1), 20, r());
    }
  }
  // ---- 耳朵前面的鬢角髮絲（兩款都有）：從鬢角貼著臉頰垂下來，尾端微微往前彎 ----
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const a = 0.98 + i * 0.1, at = (az, e, off) => onHeadAt(s * az, e, off), drop = (0.05 + 0.024 * ((i * 2) % 3)) * S, p3 = at(a + 0.1, -0.42, 0.006);
    const pts = [at(a + 0.12, 0.3, -0.003), at(a + 0.02, 0.12, 0.004), at(a + 0.05, -0.08, 0.007), p3, p3.clone().add(V(s * 0.001 * S, -drop * 0.5, 0.002 * S)), p3.clone().add(V(-s * 0.005 * S, -drop, -0.006 * S))];
    sweep.add(pts, (c) => c.clone().sub(V(0, c.y, C.z)), (t) => 0.0068 * S * Math.min(1, 0.1 + t * 2.6) * (t > 0.4 ? Math.max(0.03, 1 - ((t - 0.4) / 0.6) ** 1.3) : 1), (t) => 0.0022 * S * (t > 0.5 ? Math.max(0.15, 1 - (t - 0.5) / 0.55) : 1), 16, r());   // 尾端厚度也收（12-15：以前收成一片薄板，看起來像小木棍）
  }

  // ---- 髮圈 ----
  const tg = tail.p.length ? tail.geo() : null;
  return (CACHE[kind] = { sweep: sweep.geo(), tail: tg, tie: mergeGeo(ties), map: strandMap(), pivot, sway, dir: spine[spine.length - 1].clone().sub(tieP) });   // pivot、dir：綁點和馬尾往哪裡垂（js/hair-sway.js 甩動用）
}

// ---------- 男生短髮（12-15 重做，使用者：短髮太薄、像貼在頭皮上）----------
// 從頭頂髮旋往外長的尖髮束，分幾圈，外圈的根藏在內圈的髮尾下面：頭頂蓬、兩側和後面服貼，髮尾參差不會像安全帽。
// 瀏海就是最外圈額頭那幾撮直接往下長過髮際線（不另外拼一段）。寸頭、兩側推短是一整層貼頭的短髮殼。
// 髮旋座標：rho＝離髮旋多遠（弧度）、phi＝往哪個方向（0 額頭、+π/2 右邊、π 後頸）；髮際線照短平頭那層頭皮量（頭皮沒蓋到的就是沒頭髮）
const MALE = {
  buzz: { seed: 3, shell: 9 },   // 寸頭：全部都是短髮殼
  fringe: { seed: 5, vol: 0.02, side: 0.004, front: 'fringe' },   // 自然瀏海
  part: { seed: 8, vol: 0.019, side: 0.004, front: 'part' },   // 中分
  slick: { seed: 13, vol: 0.017, side: 0.003, front: 'slick' },   // 後梳油頭
  spiky: { seed: 17, vol: 0.02, side: 0.005, front: 'spiky', spike: 1 },   // 刺蝟頭
  curly: { seed: 19, vol: 0.026, side: 0.012, front: 'curly', curl: 1 },   // 捲髮
  comma: { seed: 23, vol: 0.022, side: 0.004, front: 'comma' },   // 逗號瀏海
  twoblock: { seed: 29, vol: 0.024, side: 0.006, front: 'fringe', shell: 1.05 },   // 兩側推短：這條線以下是短髮殼
  sidepart: { seed: 31, vol: 0.022, side: 0.004, front: 'side' },   // 旁分
  pixie: { seed: 53, vol: 0.022, side: 0.007, front: 'side', nape: 0.2 },   // 女生運動短髮（女生的短平頭當底）
  wolf: { seed: 37, vol: 0.024, side: 0.006, front: 'fringe', nape: 0.5 },   // 狼尾：後面留長蓋到脖子
};
export const MALE_KINDS = Object.keys(MALE);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function buildShort(kind, D) {
  const Y = MALE[kind] || MALE.fringe, sb = D.skinBox, cap = D.hair.find((h) => h.cap).geo, r = rng(Y.seed); cap.computeBoundingBox();
  const cb = cap.boundingBox, S = (sb.max.y - sb.min.y) / 0.233, C = V(0, cb.max.y - 0.105 * S, (cb.min.z + cb.max.z) / 2 + 0.002 * S), R = scalp(cap, C);
  const W = V(0, 0.86, 0.5).normalize(), F = V(0, 0, -1).addScaledVector(W, W.z).normalize(), X = V(1, 0, 0);   // 髮旋、從髮旋往額頭、往右
  const dirAt = (rho, phi) => W.clone().multiplyScalar(Math.cos(rho)).addScaledVector(F, Math.sin(rho) * Math.cos(phi)).addScaledVector(X, Math.sin(rho) * Math.sin(phi)).normalize();
  // 髮際線：每個方向往外走到頭皮沒了為止；頭皮外面（瀏海蓋到額頭）的半徑用髮際線那裡的
  const HL = [], HR = [], NP = 96;
  for (let i = 0; i < NP; i++) { const phi = i / NP * Math.PI * 2; let rho = 0.3; while (rho < 2.6 && R(dirAt(rho + 0.015, phi))) rho += 0.015; HL.push(rho); HR.push(R(dirAt(rho, phi)) || 0.107 * S); }
  const lerpT = (T, phi) => { const u = ((phi / (Math.PI * 2)) % 1 + 1) % 1 * NP, i = Math.floor(u), f = u - i; return T[i % NP] * (1 - f) + T[(i + 1) % NP] * f; };
  const hl = (phi) => lerpT(HL, phi);
  const at = (rho, phi, off) => { const d = dirAt(rho, phi), x = rho < hl(phi) ? R(d) : null; return C.clone().addScaledVector(d, (x || lerpT(HR, phi) - 0.004 * S * Math.min(1, (rho - hl(phi)) / 0.2)) + off * S); };
  const st = new Strands(), up = (c) => c.clone().sub(C);
  const vol = (rho, phi) => Y.side + (Y.vol - Y.side) * Math.pow(1 - smooth(0.15, hl(phi), rho), 0.8);   // 頭頂蓬、越往外越服貼
  const tipF = (k) => (t) => Math.min(1, 0.35 + t * 4) * (t > k ? Math.max(0.02, 1 - ((t - k) / (1 - k)) ** 1.15) : 1);
  const lock = (path, w, h, k = 0.45, seg = 14) => { const pts = path.map(([a, b, o]) => at(a, b, o)), f = tipF(k); st.add(pts, up, (t) => w * S * f(t), (t) => h * S * Math.max(0.25, f(t)), seg, r()); };
  const frontW = (phi) => smooth(Math.cos(1.0), Math.cos(0.55), Math.cos(phi));   // 額頭那一片（0～1）
  // ---- 短髮殼：髮際線往內一整層，邊緣收到頭皮；貼圖的髮絲順著從髮旋往外 ----
  const shellF = (from, off) => {
    const NR = 22, g = { p: [], uv: [], n: [], ix: [] }, cols = NP + 1;
    for (let j = 0; j < cols; j++) { const phi = j / NP * Math.PI * 2, H = hl(phi) + 0.01, a = Math.min(from, H - 0.05);
      for (let i = 0; i <= NR; i++) { const rho = a + (H - a) * i / NR, edge = 1 - smooth(H - 0.12, H, rho), p = at(Math.min(rho, H - 0.004), phi, off(rho, phi, edge)), nn = p.clone().sub(C).normalize();
        g.p.push(p.x, p.y, p.z); g.n.push(nn.x, nn.y, nn.z); g.uv.push(j / NP * 9, 0.05 + 0.9 * i / NR); } }
    for (let j = 0; j < NP; j++) for (let i = 0; i < NR; i++) { const a = j * (NR + 1) + i, b = a + NR + 1; g.ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const base = st.p.length / 3; st.p.push(...g.p); st.n.push(...g.n); st.uv.push(...g.uv); st.ix.push(...g.ix.map((i) => i + base));
  };
  const shell = (from, th) => shellF(from, (rho, phi, edge) => th * (0.35 + 0.65 * edge) + 0.0006);
  if (Y.shell === 9) { shell(0, 0.0032); return { sweep: st.geo(), tail: null, tie: null, map: strandMap() }; }
  if (Y.shell) shell(Y.shell - 0.15, 0.0026);
  // 12-16 內層：髮束浮在頭皮上（頭頂約 2 公分），撮跟撮的縫從低角度看得穿（使用者「中間是空心的會看到裡面」）→ 底下墊一層頭髮色的殼，高度到髮束中間（從側面貼著頭頂看也沒有縫），推短的地方收回頭皮
  shellF(0, (rho, phi, edge) => (vol(rho, phi) - 0.0006) * (0.25 + 0.75 * edge) * (Y.shell ? 1 - smooth(Y.shell - 0.22, Y.shell - 0.05, rho) : 1) + 0.0008);
  // ---- 一圈一圈：[根離髮旋多遠, 長度, 撮數] ----
  const rings = [[0, 1.0, 11], [0.42, 0.95, 17], [0.85, 0.85, 23], [1.25, 0.8, 25]], fr = Y.front;
  rings.forEach(([r0, len, n], ri) => {
    const bias = 0.0018 * (rings.length - ri);
    for (let i = 0; i < n; i++) {
      if (Y.spike && i >= Math.round(n * 0.62)) continue;
      const phi = (i + (ri % 2) * 0.5 + (r() - 0.5) * 0.35) / Math.round(Y.spike ? n * 0.62 : n) * Math.PI * 2, H = hl(phi), fw = frontW(phi), back = Math.cos(phi) < -0.3;
      if (r0 > H - 0.15) continue;
      const nape = Y.nape ? Y.nape * smooth(-0.1, -0.75, Math.cos(phi)) : 0;
      let end = Math.min(r0 + len * (0.82 + r() * 0.3) + nape * (ri >= 2 ? 1 : 0.4), H + (back ? 0.12 : 0.02) + nape * (0.85 + 0.3 * r()));
      if (Y.shell && !fw && r0 + 0.25 > Y.shell) continue;   // 推短的地方不長長髮
      if (Y.shell && fw < 0.5) end = Math.min(end, Y.shell + 0.12 + r() * 0.08);
      // 瀏海：額頭那一片的最外兩圈往下長過髮際線
      let fl = 0, sw = 0, hook = 0, rise = 0;
      if (fw > 0 && ri >= 2 && fr !== 'slick') {
        const x = Math.sin(phi);   // -1 左 ～ 1 右
        if (fr === 'fringe') { fl = 0.32 + 0.06 * r(); sw = 0.12 * (1 - x * x); }
        else if (fr === 'comma') { fl = 0.36 + 0.05 * r(); sw = 0.38; hook = 1; }
        else if (fr === 'side') { if (x < -0.35) { fl = 0.3; sw = -0.3; } else { fl = 0.3 + 0.1 * (x + 0.35); sw = 0.55; } }
        else if (fr === 'part') { fl = 0.32 + 0.08 * Math.abs(x); sw = (x >= 0 ? 1 : -1) * (0.35 + 0.25 * (1 - Math.abs(x))); }
        else if (fr === 'curly') { fl = 0.14 + 0.06 * r(); }
        else if (fr === 'spiky') { fl = 0.06; }
        fl *= fw; end = H + fl;
      }
      if (fr === 'slick' && fw > 0.3 && ri >= 2) continue;   // 油頭的額頭另外做
      const N = 11, p = [];
      for (let k = 0; k <= N; k++) {
        const t = k / N, rho = r0 + (end - r0) * t, over = Math.max(0, rho - H), ph = phi + sw * smooth(0.45, 1, t) * fw;
        let o = vol(Math.min(rho, H), ph) + bias;
        if (k === 0) o = -0.002; else if (t < 0.2) o *= 0.3 + 0.7 * smooth(0, 0.2, t);
        o += over * 0.03 + (hook ? 0.006 * smooth(0.7, 1, t) : 0);   // 蓋過額頭時慢慢離開皮膚；逗號尾端往內勾
        if (rise) o += 0.042 * rise * (1 - ri * 0.12) * smooth(0.35, 1, t) ** 1.6;   // 刺蝟：髮尾翹起來
        if (Y.curl) o += 0.006 * Math.sin(t * Math.PI * 3 + i * 1.7) * smooth(0, 0.3, t);
        p.push([rho - (hook ? 0.05 * smooth(0.82, 1, t) : 0), ph + (Y.curl ? 0.07 * Math.cos(t * Math.PI * 3 + i * 1.7) * smooth(0, 0.3, t) : 0), o]);
      }
      if (rise) for (let k = 4; k <= N; k++) { const t = k / N; p[k][0] = r0 + (p[k][0] - r0) * (1 - 0.55 * smooth(0.4, 1, t) * rise); }   // 翹起來的不要往外伸那麼遠
      const wide = (Y.curl ? 0.013 : Y.spike ? 0.026 : 0.016) * (0.85 + r() * 0.3) * (ri === 0 ? 0.85 : 1) * (fl > 0 ? 0.92 : 1);
      lock(p, wide, Y.curl ? 0.0068 : Y.spike ? 0.007 : 0.0048, Y.spike ? 0.3 : fl > 0 ? 0.5 : 0.38, Y.curl ? 22 : 16);
    }
  });
  // ---- 刺蝟頭：一根根往外往上翹的尖錐（根貼頭皮，往「離開髮旋」和「往上」的方向伸出去）----
  if (Y.spike) {
    const UP = V(0, 1, 0), list = [[0.12, 5, 0.06], [0.5, 9, 0.058], [0.9, 13, 0.052], [1.3, 15, 0.042]];
    for (const [r0, n, L0] of list) for (let i = 0; i < n; i++) {
      const phi = (i + (r0 * 7 % 1) + (r() - 0.5) * 0.4) / n * Math.PI * 2, H = hl(phi); if (r0 > H - 0.2) continue;
      const fw = frontW(phi), back = Math.cos(phi) < -0.2, d0 = dirAt(r0, phi), d1 = dirAt(r0 + 0.05, phi), tg = d1.clone().sub(d0).normalize();
      const B = at(r0, phi, vol(r0, phi) - 0.002), L = L0 * S * (0.72 + r() * 0.3) * (back ? 0.8 : 1);
      const dir = d0.clone().multiplyScalar(0.6).addScaledVector(tg, back ? 1.1 : 0.75).addScaledVector(UP, fw ? 0.55 : 0.25).normalize();
      const pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(B.clone().addScaledVector(tg, L * 0.35 * Math.sin(t * Math.PI / 2) * (1 - t)).addScaledVector(dir, L * t).addScaledVector(d0, -0.006 * S * (1 - t) ** 2)); }
      const w = (0.024 + 0.005 * r()) * S;   // 12-24 使用者看照片：側面的刺太細像針 → 根部寬、厚一點，尖端收得慢
      st.add(pts, (c) => c.clone().sub(C), (t) => w * Math.min(1, 0.6 + t * 3) * (1 - t) ** 0.8 + 0.0004 * S, (t) => 0.013 * S * (1 - t) ** 0.8 + 0.0003 * S, 10, r());
    }
  }
  // ---- 油頭：額頭髮際線往上梳、往後倒，前面高 ----
  if (fr === 'slick') for (const [n, sh] of [[15, 0], [14, 0.5]]) for (let i = 0; i < n; i++) {
    const x = (i + sh) / (n - 1) * 2 - 1; if (Math.abs(x) > 1) continue;
    const phi = x * 1.05, H = hl(phi), p = [];
    for (let k = 0; k <= 9; k++) { const t = k / 9, rho = H - 0.015 - (H - 0.2) * t; p.push([rho, phi * (1 - 0.25 * t), k === 0 ? -0.002 : vol(rho, phi) + 0.003 + (0.022 * (1 - 0.6 * Math.abs(x)) + sh * 0.004) * Math.sin(Math.min(1, t * 1.5 + 0.18) * Math.PI * 0.85)]); }
    lock(p, 0.0155, 0.0052, 0.6, 18);
  }
  return { sweep: st.geo(), tail: null, tie: null, map: strandMap() };
}
