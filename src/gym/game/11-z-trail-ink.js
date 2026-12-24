// ---------------------------------------------------------------- 球軌跡的新樣式（12-24 使用者：光束加尾巴「還是沒有好看特別的感覺都跟大部分的遊戲一樣」→ 看了四種後「1、4試試看」）
//   1 海報網點：印刷圓點加黑邊，留在球飛過的地方，越舊的點越小；4 筆刷揮痕：像用筆刷甩出去的一筆，尾巴斷開分岔（兩邊和光圈的黑線 12-24 使用者說不要，拿掉）
//   顏色照舊（vbTrailColor：金／綠／紅），長度縮短：最多 LIFE 秒、LEN 公尺（先到的算）
//   先只在測試站給使用者切換比較（左邊「測試」裡的「軌跡 網點／筆刷／混搭／舊」，混搭＝扣球筆刷、其他網點；網址 ?trail=1／4／5／0 也可以），正式站照舊；選定後拿掉切換和舊樣式
const INK = { LIFE: 0.6, LEN: 4.6, mode: 0, NAMES: { 1: '網點', 4: '筆刷', 5: '混搭', 0: '舊' } };
(function inkInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('trail') ?? localStorage.getItem('vbTrail'); if (/^[0145]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!test) return; INK.mode = v ?? 1;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'), L = [1, 4, 5, 0], show = () => { el.textContent = '軌跡 ' + INK.NAMES[INK.mode]; }; el.type = 'button';
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 76px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); INK.mode = L[(L.indexOf(INK.mode) + 1) % L.length]; try { localStorage.setItem('vbTrail', String(INK.mode)); } catch (er) { /* ignore */ } vbTrailClear(); show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
const inkStyle = (kind) => (INK.mode === 5 ? (kind === 'spike' ? 4 : 1) : INK.mode);
// 場館的色調（AgX）會把亮色洗白，金色變米色：先加濃再壓暗一點，畫面上才是原本說好的金／綠／紅。手機直接畫、沒有那一層，不用調
function inkCol(col) {
  if (PHONE_DIRECT) return col;
  const l = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b, f = (v) => Math.max(0, l + (v - l) * 1.7) * 0.8; return new THREE.Color().setRGB(f(col.r), f(col.g), f(col.b), THREE.LinearSRGBColorSpace);
}
function inkMesh(cap) {
  const n = cap || TRAIL.max, geo = new THREE.BufferGeometry(), I = new Uint16Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) I.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n * 8), 4).setUsage(THREE.DynamicDrawUsage));   // 沿路公尺、橫向 −1～1、新舊 1～0、透明度
  geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.setDrawRange(0, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { H: { value: new THREE.Vector4() }, R: { value: 0 }, N: { value: 2 }, C: { value: new THREE.Color() }, W: { value: 0.2 }, K: { value: 1 }, S: { value: 1 }, A: { value: 1 } },
    vertexShader: 'attribute vec4 ink; uniform vec4 H; varying vec4 vI; varying vec3 vP, vH; void main() { vI = ink; vP = (modelViewMatrix * vec4(position, 1.0)).xyz; vH = (modelViewMatrix * vec4(H.xyz, 1.0)).xyz; gl_Position = projectionMatrix * vec4(vP, 1.0); }',
    fragmentShader: `uniform vec3 C; uniform float W, K, S, A, N, R; uniform vec4 H; varying vec4 vI; varying vec3 vP, vH;
      const vec3 INKC = vec3(0.005, 0.009, 0.017), CREAM = vec3(1.0, 0.905, 0.738);
      void main() {
        float s = vI.x / K, v = vI.y, u = vI.z; vec4 o;
        if (R > 0.0) { if (length(cross(normalize(vP), vH)) < R) discard; }   // 光圈還在：不疊到球身上
        else { float q = max(0.0, W - (H.w - vI.x)); if (q * q + v * v * W * W > W * W) discard; }   // 球被下一個人碰走、光圈收掉了：露出來的那頭收成圓的
        if (S < 2.0) {   // 海報網點：錯開排的圓點，黑邊
          float c = W / (N + 0.7); vec2 p = vec2(vI.x, v * W); float row = floor(p.y / c + 0.5); if (abs(row) > N + 0.5) discard;   // 剛好排滿整條，邊上不會有切半的點
          p.x += mod(abs(row), 2.0) * c * 0.5; vec2 g = (fract(vec2(p.x / c, p.y / c + 0.5)) - 0.5) * c; float k = smoothstep(0.0, 1.0, u) * (1.0 - 0.35 * abs(v)); if (k < 0.12) discard;
          float r = c * 0.78 * k, b = c * 0.15, d = length(g), aa = max(length(vec2(dFdx(vI.x), dFdy(vI.x))), 0.002);
          float e = 1.0 - smoothstep(r + b - aa, r + b + aa, d), f = 1.0 - smoothstep(r - aa, r + aa, d);
          o = vec4(mix(INKC, C, f), max(e * 0.95, f) * smoothstep(0.0, 0.18, u));
        } else {   // 筆刷揮痕：九撮筆毛，每一撮收在不同的地方，中間偶爾斷一下
          float col = (v * 0.5 + 0.5) * 9.0, id = min(floor(col), 8.0), h = fract(sin(id * 91.7) * 4375.5), end = 0.05 + 0.62 * h;
          float dry = fract(sin(floor(s * 9.0 + h * 7.0) + id * 13.0) * 917.3);
          float gap = smoothstep(0.42, 0.5, abs(fract(col) - 0.5)) * (1.0 - smoothstep(0.55, 0.95, u));
          float a = smoothstep(end, end + 0.06, u) * (1.0 - gap) * (dry < 0.32 * (1.0 - u) ? 0.0 : 1.0);
          o = vec4(id == 2.0 || id == 6.0 ? mix(C, CREAM, 0.75) : C, a);
        }
        gl_FragColor = vec4(o.rgb, o.a * vI.w * A); if (gl_FragColor.a < 0.004) discard;
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 12; m.visible = false; m.userData.noPick = true; m.userData.cap = n; m.userData.ink = true; scene.add(m); return m;
}
const INK_D = new Float32Array(1024);
// T.style＝1／4；點上有 s（沿路公尺）就用它，沒有就從頭加：圖案要黏在空中，不能跟著球滑
function inkBuild(T, m, now, replay) {
  const P = T.pts, n = Math.min(P.length, m.userData.cap); m.visible = (replay || !RP.on) && n >= 2; if (!m.visible) return;
  const geo = m.geometry, pa = geo.attributes.position.array, ia = geo.attributes.ink.array, cam = camera.position, W = TRAIL.haloR * 0.86, D = INK_D;   /* 12-24 使用者「切平球這樣很怪、延伸超過球的範圍不順暢」：以前比光圈寬，接球那頭是平的一截、上下多兩個角；改成比光圈（0.9）窄一點，切口整個藏在光圈和球後面 */
  D[0] = P[0].s ?? 0; for (let i = 1; i < n; i++) D[i] = P[i].s ?? D[i - 1] + P[i].p.distanceTo(P[i - 1].p);
  // 圖案大小在碰球那一刻照離鏡頭多遠決定，之後不變（飛到一半變大小會閃）；太遠還畫小點會糊成一片
  if (T.inkK === undefined) T.inkK = (TRAIL.haloR / 0.171) * clamp(P[0].p.distanceTo(cam) / 7, 1, 1.7);
  if (T.inkN === undefined) T.inkN = P[0].p.distanceTo(cam) < 9 ? 2 : 1;   // 網點排幾排：近的 5 排、遠的 3 排
  for (const mt of [m.material, m.userData.xray?.material]) if (mt) { mt.uniforms.C.value.copy(T.col); mt.uniforms.W.value = W; mt.uniforms.H.value.set(P[n - 1].p.x, P[n - 1].p.y, P[n - 1].p.z, D[n - 1]); mt.uniforms.R.value = T.noHalo ? 0 : TRAIL.haloR * 0.66; mt.uniforms.N.value = T.inkN; mt.uniforms.K.value = T.inkK; mt.uniforms.S.value = T.style; mt.uniforms.A.value = mt === m.material ? 1 : 0.35; }
  for (let i = 0; i < n; i++) {
    const q = P[i].p; TR_D.subVectors(P[Math.min(n - 1, i + 1)].p, P[Math.max(0, i - 1)].p); TR_V.subVectors(cam, q); TR_S.crossVectors(TR_D, TR_V);
    const L = TR_S.length(), Lr = L / ((TR_D.length() * TR_V.length()) || 1);   /* 寬度方向要連續：跟 vbTrailBuild 一樣 */
    if (Lr > 0.12) { TR_S.multiplyScalar(1 / L); if (i > 0 && TR_S.dot(TR_P) < 0) TR_S.negate(); } else if (i > 0) TR_S.copy(TR_P); else if (L > 1e-6) TR_S.multiplyScalar(1 / L); else TR_S.set(0, 1, 0);
    TR_P.copy(TR_S);
    const u = clamp(1 - Math.max((now - P[i].t) / 1000 / INK.LIFE, (D[n - 1] - D[i]) / INK.LEN), 0, 1) * (0.4 + 0.6 * T.fade), w = W * (0.55 + 0.45 * u), al = T.fade * clamp((TR_V.length() - 0.5) / 1.5, 0, 1);
    pa[i * 6] = q.x + TR_S.x * w; pa[i * 6 + 1] = q.y + TR_S.y * w; pa[i * 6 + 2] = q.z + TR_S.z * w;
    pa[i * 6 + 3] = q.x - TR_S.x * w; pa[i * 6 + 4] = q.y - TR_S.y * w; pa[i * 6 + 5] = q.z - TR_S.z * w;
    ia.set([D[i], 1, u, al, D[i], -1, u, al], i * 8);
  }
  geo.attributes.position.needsUpdate = geo.attributes.ink.needsUpdate = true; geo.setDrawRange(0, (n - 1) * 6);
}
// 光圈：網點外面多一圈黑邊（同一個畫風），筆刷沒有黑邊
function inkHaloTex(style) {
  const key = style === 4 ? 'halo4' : 'halo1'; if (INK[key]) return INK[key];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [s, v, a] of style !== 4 ? [[0, 255, 0.2], [0.58, 255, 0.3], [0.63, 255, 1], [0.84, 255, 1], [0.87, 12, 1], [0.96, 12, 1], [1, 12, 0]] : [[0, 255, 0.2], [0.58, 255, 0.3], [0.63, 255, 1], [0.9, 255, 1], [0.95, 255, 0], [1, 255, 0]]) g.addColorStop(s, `rgba(${v},${v},${v},${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (INK[key] = new THREE.CanvasTexture(c));
}
