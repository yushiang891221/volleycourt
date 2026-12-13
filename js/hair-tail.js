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
function scalp(cap, C) {
  const p = cap.attributes.position, ix = cap.index.array, ray = new THREE.Ray(C.clone(), V(0, 1, 0)), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), hit = V(0, 0, 0);
  return (dir) => {
    ray.direction.copy(dir).normalize(); let best = 0;
    for (let t = 0; t < ix.length; t += 3) { a.fromBufferAttribute(p, ix[t]); b.fromBufferAttribute(p, ix[t + 1]); c.fromBufferAttribute(p, ix[t + 2]); if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.max(best, hit.distanceTo(C)); }
    return best || null;
  };
}

// 形狀（照短平頭那顆頭量的，H＝臉皮高度 0.233）：tie＝綁點方向（從頭中心看，x 右、y 上、z 後）、out＝綁點離頭皮多遠
const KIND = {
  high: { tie: [0, 0.62, 0.79], out: 0.014, len: 1, bow: 0 },
  low: { tie: [0, -0.5, 0.87], out: 0.016, len: 1, bow: 1 },
};
const CACHE = {};
// D＝loadVroid 讀好的短平頭（base_female／base_male）；回傳 { sweep, tail, tie, map }（男生短髮只有 sweep）
export function buildTail(kind, D) {
  if (CACHE[kind]) return CACHE[kind];
  if (!KIND[kind]) return (CACHE[kind] = buildShort(kind, D));
  const K = KIND[kind], low = kind === 'low', sb = D.skinBox, cap = D.hair.find((h) => h.cap).geo, r = rng(low ? 21 : 11);
  cap.computeBoundingBox(); const cb = cap.boundingBox, S = (sb.max.y - sb.min.y) / 0.233;   // 大小比例
  const C = V(0, cb.max.y - 0.105 * S, (cb.min.z + cb.max.z) / 2 + 0.002 * S), R = scalp(cap, C);
  const rad = (dir) => R(dir) || 0.1 * S, onHead = (dir, off) => C.clone().addScaledVector(dir, rad(dir) + off * S);
  const onHeadAt = (az, e, off) => { const d = V(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)); return C.clone().addScaledVector(d, (R(d) || 0.104 * S) + off * S); };
  const tieD = V(...K.tie).normalize(), tieP = onHead(tieD, K.out);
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
    const lift = low && Math.abs(az) < 1.9 ? 0.12 : 0.02, over = 0.1 * r();
    const A = Math.abs(az), via = low && A < 2.3 ? V(Math.sin(az) * 1.15, 1.15 * Math.cos(A * 0.62), 0.5).multiplyScalar(1.1) : null;   // 低馬尾：先往上翻過頭頂再往後（直接走最短路會從兩邊繞，後腦空一塊）
    const ang = d0.angleTo(tieD), pts = [], N = 9, jit = (r() - 0.5) * 0.05;
    for (let k = 0; k <= N; k++) {
      const t = k / N, d = via ? d0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(tieD, t * t) : d0.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).addScaledVector(tieD, Math.sin(t * ang) / Math.sin(ang));
      const b = Math.sin(t * Math.PI); d.y += lift * b; d.x += side * jit * b; d.normalize(); overEar(d, over);
      const ease = t > 0.8 ? (t - 0.8) / 0.2 : 0, o = (k === 0 ? -0.002 : off) + (K.out - off) * ease * ease;
      pts.push(onHead(d, o));
    }
    pts[N].copy(tieP).addScaledVector(V(Math.sin(az) * 0.5, (1 - Math.abs(Math.cos(az))) * 0.3, 0), 0.006 * S);
    const long = Math.min(1, ang / 1.2);
    sweep.add(pts, (c) => c.clone().sub(C), (t) => w0 * S * (0.25 + 0.75 * Math.min(1, t / 0.18)) * (1 - 0.72 * Math.max(0, (t - 0.45) / 0.55)) * (0.6 + 0.4 * long), (t) => 0.0032 * S * Math.min(1, 0.25 + t / 0.15), 14, r());
  }

  // ---- 馬尾：一條主線＋很多撮，根部擠在髮圈裡、中間散開、尾端收尖 ----
  const b = (x, y, z) => tieP.clone().add(V(x * S, y * S, z * S));
  const spine = low ? [b(0, 0, 0), b(0, -0.006, 0.022), b(0, -0.045, 0.034), b(0, -0.11, 0.033), b(0, -0.19, 0.04), b(0, -0.28, 0.034)]
    : [b(0, 0, 0), b(0, 0.022, 0.018), b(0, 0.026, 0.044), b(0, -0.012, 0.072), b(0, -0.08, 0.083), b(0, -0.16, 0.086), b(0, -0.235, 0.1)];
  const sp = new THREE.CatmullRomCurve3(spine, false, 'centripetal');
  const full = (t) => (low ? 0.0075 + 0.031 * Math.sin(Math.min(1, t / 0.75) * Math.PI * 0.62) : 0.0075 + 0.031 * Math.sin(Math.min(1, t / 0.7) * Math.PI * 0.6)) * (t > 0.7 ? 1 - (t - 0.7) * 1.35 : 1) * S;   // 馬尾多粗
  const NT = 30;
  for (let i = 0; i < NT; i++) {
    const an = i * 2.39996, ring = Math.sqrt((i + 0.5) / NT), end = 0.8 + r() * 0.2 - (ring > 0.8 ? r() * 0.12 : 0), pts = [], N = 10, ph = r() * 6, wav = (low ? 0.011 : 0.0028) * S;
    const cen = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N * end, c = sp.getPoint(t), T = sp.getTangent(t), X = V(1, 0, 0), Y = new THREE.Vector3().crossVectors(T, X).normalize(), f = full(t) * ring;
      const wv = wav * Math.min(1, t * 2.5) * Math.sin(t * (low ? 15 : 8) + ph);
      cen.push(c); pts.push(c.clone().addScaledVector(X, Math.cos(an) * f * 1.1 + wv).addScaledVector(Y, Math.sin(an) * f + wv * 0.5));
    }
    const cc = new THREE.CatmullRomCurve3(cen), wMax = (0.0125 + r() * 0.005) * S;
    tail.add(pts, (c, t) => { const q = c.clone().sub(cc.getPoint(t)); return q.lengthSq() < 1e-8 ? V(0, 0, 1) : q; }, (t) => wMax * (0.4 + 0.6 * Math.min(1, t / 0.2)) * (t > 0.55 ? Math.max(0.03, 1 - ((t - 0.55) / 0.45) ** 1.6) : 1), (t) => 0.0036 * S * (t > 0.6 ? Math.max(0.1, 1 - (t - 0.6) / 0.42) : 1), 22, r());
  }

  // ---- 低馬尾：中間分開、往兩邊散下來的瀏海和臉旁邊的髮絲 ----
  if (low) {
    const fr = sb.min.z, top = cb.max.y, ey = sb.min.y + (sb.max.y - sb.min.y) * 0.42, P = (x, y, z) => V(x * S, top + y * S, fr + z * S);
    const bang = (s, i) => {   // i：0＝最靠中間（短，到眉尾）→ 5＝最外面（長，到下巴旁邊）
      const k = i / 5, L = (u, v) => u + (v - u) * k;
      return [P(s * L(0.004, 0.012), L(-0.03, -0.014), L(0.03, 0.058)), P(s * L(0.016, 0.034), L(-0.034, -0.028), L(0.002, 0.016)), P(s * L(0.034, 0.062), L(-0.058, -0.07), L(-0.008, 0.008)),
        P(s * L(0.052, 0.086), L(-0.084, -0.112), L(-0.002, 0.022)), P(s * L(0.067, 0.1), L(-0.104, -0.15), L(0.01, 0.036)), P(s * L(0.079, 0.094), L(-0.116, -0.2), L(0.024, 0.036))];
    };
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
      const pts = bang(s, i).map((q) => q.add(V((r() - 0.5) * 0.004, (r() - 0.5) * 0.004, 0))), w = (0.0115 - 0.001 * i) * S;
      sweep.add(pts, (c) => c.clone().sub(V(0, C.y, C.z)).setY((c.y - ey) * 0.6), (t) => w * Math.min(1, 0.35 + t * 2.4) * (t > 0.45 ? Math.max(0.03, 1 - ((t - 0.45) / 0.55) ** 1.4) : 1), (t) => 0.0034 * S * (t > 0.7 ? Math.max(0.12, 1 - (t - 0.7) / 0.32) : 1), 20, r());
    }
  }
  // ---- 耳朵前面的鬢角髮絲（兩款都有）：從鬢角貼著臉頰垂下來，尾端微微往前彎 ----
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const a = 0.98 + i * 0.1, at = (az, e, off) => onHeadAt(s * az, e, off), drop = (0.05 + 0.024 * ((i * 2) % 3)) * S, p3 = at(a + 0.1, -0.42, 0.006);
    const pts = [at(a + 0.12, 0.3, -0.003), at(a + 0.02, 0.12, 0.004), at(a + 0.05, -0.08, 0.007), p3, p3.clone().add(V(s * 0.001 * S, -drop * 0.5, 0.002 * S)), p3.clone().add(V(-s * 0.005 * S, -drop, -0.006 * S))];
    sweep.add(pts, (c) => c.clone().sub(V(0, c.y, C.z)), (t) => 0.0068 * S * Math.min(1, 0.1 + t * 2.6) * (t > 0.4 ? Math.max(0.03, 1 - ((t - 0.4) / 0.6) ** 1.3) : 1), () => 0.0022 * S, 16, r());
  }

  // ---- 髮圈 ----
  const tr = new THREE.TorusGeometry(0.0125 * S, 0.0052 * S, 10, 28); tr.scale(1.08, 1, 1.5);
  const T0 = sp.getTangent(0.03); tr.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), T0)); const c0 = sp.getPoint(0.035); tr.translate(c0.x, c0.y, c0.z);
  return (CACHE[kind] = { sweep: sweep.geo(), tail: tail.geo(), tie: tr, map: strandMap(), pivot: tieP.clone(), dir: spine[spine.length - 1].clone().sub(tieP) });   // pivot、dir：綁點和馬尾往哪裡垂（js/hair-sway.js 甩動用）
}

// ---------- 男生短髮：從頭頂的髮旋往四周蓋下來，兩側和後面剪短；前面照款式 ----------
function buildShort(kind, D) {
  const sb = D.skinBox, cap = D.hair.find((h) => h.cap).geo, r = rng({ fringe: 5, part: 8, slick: 13 }[kind]); cap.computeBoundingBox();
  const cb = cap.boundingBox, S = (sb.max.y - sb.min.y) / 0.233, C = V(0, cb.max.y - 0.105 * S, (cb.min.z + cb.max.z) / 2 + 0.002 * S), R = scalp(cap, C);
  const dirOf = (az, e) => V(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e));
  const onHead = (d, off) => C.clone().addScaledVector(d, (R(d) || 0.107 * S) + off * S);
  const st = new Strands(), up = (c) => c.clone().sub(C);
  const tip = (k) => (t) => Math.min(1, 0.3 + t * 3) * (t > k ? Math.max(0.03, 1 - ((t - k) / (1 - k)) ** 1.5) : 1);
  const lock = (pts, w, h = 0.0042, k = 0.5, seg = 14) => { const f = tip(k); st.add(pts, up, (t) => w * S * f(t), (t) => h * S * Math.max(0.15, f(t)), seg, r()); };
  // 沿著頭皮從 a 方向走到 b 方向；off(t)＝離頭皮多遠
  const along = (a, b, off, n = 7) => { const g = a.angleTo(b), out = []; for (let k = 0; k <= n; k++) { const t = k / n; out.push(onHead(a.clone().multiplyScalar(Math.sin((1 - t) * g) / Math.sin(g)).addScaledVector(b, Math.sin(t * g) / Math.sin(g)).normalize(), off(t))); } return out; };
  const whorl = V(0, 0.86, 0.5).normalize(), slick = kind === 'slick';
  // 兩側、後面：外層長一點、內層短一點，尾端參差；耳朵上面收住
  const endE = (A) => (A < 1.25 ? -0.02 - 0.22 * Math.max(0, A - 0.8) : A < 1.95 ? -0.1 : -0.1 - 0.62 * Math.min(1, (A - 1.95) / 0.6));
  const A0 = slick ? 1.0 : 0.82;
  for (const [n, lift, sh, cut] of [[17, 0.006, 0, 0], [16, 0.01, 0.5, 0.16]]) for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const A = A0 + (Math.PI - A0) * (i + sh) / n, e = endE(A) + cut + (r() - 0.5) * 0.12;
    const a = whorl.clone().add(V(s * Math.sin(A) * 0.16, 0, -Math.cos(A) * 0.12)).normalize(), b = dirOf(s * (A + (r() - 0.5) * 0.08), e);
    lock(along(a, b, (t) => lift * (0.25 + 1.1 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.72)) + (t === 1 ? 0.002 : 0)), 0.0155, 0.0045, 0.55);
  }
  const fz = sb.min.z, top = cb.max.y, P = (x, y, z) => V(x * S, top + y * S, fz + z * S);
  if (slick) {   // 額頭髮際線往上梳、往後倒：前面高、往後服貼
    for (const [n, hgt, sh] of [[17, 0.015, 0], [16, 0.02, 0.5]]) for (let i = 0; i < n; i++) {
      const az = ((i + sh) / (n - 1) * 2 - 1) * 1.02; if (Math.abs(az) > 1.06) continue;
      const A = Math.abs(az), e = 0.45 - 0.42 * A * A, a = dirOf(az, e + sh * 0.12), b = dirOf(Math.PI - az * 0.75, 0.62 + r() * 0.2), h = hgt * (1 - 0.6 * A) + r() * 0.003;
      lock(along(a, b, (t) => (t === 0 ? -0.002 : 0.004 + h * Math.sin(Math.min(1, t * 1.7 + 0.12) * Math.PI * 0.82)), 9), 0.0135, 0.005, 0.62, 18);
    }
  } else {
    // 頭頂往前蓋（瀏海的根）
    for (const [n, lift, sh] of [[13, 0.009, 0], [12, 0.014, 0.5]]) for (let i = 0; i < n; i++) {
      const x = ((i + sh) / (n - 1) * 2 - 1); if (Math.abs(x) > 1) continue;
      const az = x * 1.0, drop = (r() - 0.5) * 0.012;
      if (kind === 'fringe') {   // 自然瀏海：往前蓋、稍微往一邊撥，尾端到眉毛上下
        const a = along(whorl.clone().add(V(x * 0.14, 0, -0.12)).normalize(), dirOf(az * 0.92, 0.66 - 0.22 * x * x), (t) => lift * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.75) + 0.005 * t, 4);
        const sw = 0.012 * (1 - x * x), X = x * 0.074 + sw, len = -0.112 - 0.012 * x * x + drop * 1.6, zf = (q) => 0.004 + 0.05 * q * q * q * q + 0.022 * q * q;
        a.push(P(x * 0.068 + sw * 0.3, -0.052 - 0.012 * x * x, zf(x) - 0.009), P(X, -0.083 - 0.012 * x * x, zf(x) - 0.009), P(X + sw * 0.7, len, zf(x) - 0.003));
        lock(a, 0.0125, 0.0042, 0.62, 18);
      } else {   // 中分：從中線往兩邊彎下來，到眼尾旁邊
        const s = x >= 0 ? 1 : -1, k = Math.abs(x), z0 = 0.026 + 0.07 * k;   // k：0＝最前面 → 1＝靠頭頂
        const L = (u, v) => u + (v - u) * k;
        lock([P(s * 0.003, L(-0.026, -0.002) + 0.004, z0 + 0.004), P(s * L(0.014, 0.026), L(-0.02, 0.006) + lift * 0.3, L(0.01, 0.06)), P(s * L(0.036, 0.062), L(-0.036, -0.016), L(-0.002, 0.034)),
          P(s * L(0.056, 0.09), L(-0.064, -0.054), L(-0.001, 0.034)), P(s * L(0.073, 0.103), L(-0.09, -0.092), L(0.012, 0.04)), P(s * L(0.08, 0.1), L(-0.112, -0.122) + drop, L(0.026, 0.046))], 0.0135, 0.0045, 0.55, 20);
      }
    }
  }
  return { sweep: st.geo(), tail: null, tie: null, map: strandMap() };
}
