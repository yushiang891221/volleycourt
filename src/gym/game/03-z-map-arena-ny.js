// ---------------------------------------------------------------- 體育館過年換裝（2026-12-24 使用者選「體育館換裝」）
// 只換看得到的東西：場邊看板和二樓燈帶換紅金色、屋頂鋼架掛燈籠、大記分板加紅金框、得分灑紅金紙花。地板、燈光、觀眾、球怎麼彈都不動。
// 照台灣日期自動換上、自動收掉；日期寫死（電腦內建的農曆會把 2027 初一算成 2/7，香港天文台是 2/6）。
// 省效能：全部多 4 次繪製；紙花在顯示卡裡算，平常不畫。12-26 起測試站也看平常的樣子（要看新的燈光和地板），想看過年的，測試站、本機加 ?ny=1。
const ARENA_NY_DAYS = [['2027-01-28', '2027-02-21']];   // 頭尾都算：初一 2/6 前九天～元宵 2/20 隔天
const ARENA_NY_C = { red: '#B3161B', deep: '#7E0C12', gold: '#FFCB57', cream: '#FFF1CF' };
function arenaNyDay(ms) { const d = new Date(ms + 8 * 3600e3).toISOString().slice(0, 10); return ARENA_NY_DAYS.some(([a, b]) => d >= a && d <= b); }
const ARENA_NY_LIVE = false;   // 12-24 使用者看過測試站「這個先不能上正式 因為還沒過年」：1 月下旬問過他，他說可以才改成 true（那時照上面的日期自動換上、收掉）
const ARENA_NY_ON = (() => {
  const pv = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$/.test(location.hostname), lo = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), q = pv || lo ? new URLSearchParams(location.search).get('ny') : null;
  return q === '1' || (q !== '0' && ARENA_NY_LIVE && arenaNyDay(Date.now()));
})();
// 看板（big＝場邊擋板、不是 big＝二樓燈帶）：尺寸跟平常的一樣，直接換圖
function arenaNyLed(h, big) {
  return canvasTex(2048, h, (c, W, H) => {
    const { red, deep, gold, cream } = ARENA_NY_C, zh = (px) => `900 ${px}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`, en = (px) => `italic 900 ${px}px "Anton", "Arial Black", sans-serif`;
    const T = big ? [['PLAY ONE', gold, deep, 1], ['新春盃', red, gold], ['PLAY ONE', deep, cream, 1], ['恭賀新禧', red, gold]] : [['新春盃', deep, gold], ['PLAY ONE', deep, cream, 1], ['恭賀新禧', deep, gold], ['PLAY ONE', deep, cream, 1]];
    c.fillStyle = red; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
    T.forEach(([, bg], i) => { const x = i * 512, k = big ? H * 0.35 : 0; c.fillStyle = bg; c.beginPath(); c.moveTo(x + k, 0); c.lineTo(x + 512 + k, 0); c.lineTo(x + 512 - k, H); c.lineTo(x - k, H); c.fill(); });
    T.forEach(([t, , fg, e], i) => {
      const x = i * 512; c.fillStyle = fg; c.font = e ? en(Math.round(H * 0.64)) : zh(Math.round(H * 0.62)); c.fillText(t, x + 256, H * 0.54, 400);
      if (big && !e) { c.strokeStyle = 'rgba(255,203,87,0.75)'; c.lineWidth = 4; for (const q of [66, 410]) { const s = H * 0.36, a = x + q, y = H * 0.32; c.beginPath(); c.moveTo(a, y + s); c.lineTo(a, y); c.lineTo(a + s, y); c.lineTo(a + s, y + s * 0.72); c.lineTo(a + s * 0.36, y + s * 0.72); c.lineTo(a + s * 0.36, y + s * 0.38); c.lineTo(a + s * 0.68, y + s * 0.38); c.stroke(); } }   // 回字紋
    });
    const b = Math.max(3, H * 0.05); c.fillStyle = gold; c.fillRect(0, 0, W, b); c.fillRect(0, H - b, W, b);
    c.fillStyle = 'rgba(0,0,0,0.16)'; for (let x = 0; x < W; x += 8) c.fillRect(x, 0, 1, H);
  });
}
// 掛在屋頂下面的東西（跟屋頂一起收起來）：燈籠最低離地 11.7 公尺，打不到；場地正中間不掛
function arenaNyRoof() {
  const g = new THREE.Group(), at = [], P = [], up = 15.2, big = MAP_LITE ? [12, 8] : [20, 14];
  for (const z of [-9.6, 9.6]) for (let i = 0; i < 9; i++) at.push([-15 + 3.75 * i, i % 2 ? 13.7 : 12.9, z]);
  for (const x of [-17, 17]) for (let i = 0; i < 6; i++) at.push([x, i % 2 ? 13.7 : 12.9, -9 + 3.6 * i]);
  const lg = new THREE.SphereGeometry(0.62, ...big).scale(1, 0.8, 1), p = lg.attributes.position, C = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.5, k = (1 - y * y * 0.5) * (0.84 + 0.16 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 10)); C.push(1.05 * k, 0.13 * k * (1.35 - Math.abs(y)), 0.04 * k); }
  lg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const lan = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true }), at.length), glow = [];
  at.forEach(([x, y, z], i) => {
    lan.setMatrixAt(i, mapM4(x, y, z)); glow.push(x, y, z);
    for (const s of [0.45, -0.55]) mapCyl(P, 0.26, 0.26, 0.1, '#D9A23C', x, y + s, z, 10);
    mapCyl(P, 0.03, 0.09, 0.62, '#E2451D', x, y - 1.17, z, 6); mapBox(P, 0.025, up - y - 0.55, 0.025, '#4A382C', x, (up + y + 0.55) / 2, z);
  });
  for (const y of [14, 11.2]) { mapBox(P, 5.5, 0.34, 5.5, '#8E1016', 0, y, 0); for (const s of [-0.17, 0.17]) mapBox(P, 5.56, 0.07, 5.56, '#B8862B', 0, y + s, 0); }   // 大記分板上下的框
  const halo = canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 2, 64, 64, 64); for (let i = 0; i <= 10; i++) { const u = i / 10; q.addColorStop(u, `rgba(255,90,40,${(0.7 * Math.pow(1 - u, 2.4)).toFixed(4)})`); } c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
  g.add(lan, new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshBasicMaterial({ vertexColors: true })), new THREE.Points(pg, new THREE.PointsMaterial({ map: halo, size: 4, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));
  lan.computeBoundingSphere(); for (const o of g.children) o.raycast = () => {};
  return g;
}
// 得分的紙花：從上面飄下來、躺在地上再淡掉；下一球一開打就馬上收掉，不擋球
const ARENA_NY_FALL = 6.5;   // 秒
function arenaNyPaper() {
  const n = MAP_LITE ? 160 : 420, r = rnd32(31), G = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(0.075, 0.13), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 3), col = new THREE.Color();
  G.index = q.index; G.setAttribute('position', q.attributes.position); G.instanceCount = n;
  for (let i = 0; i < n; i++) {
    A.set([(r() - 0.5) * 25, 6.5 + r() * 4, (r() - 0.5) * 17, r() * 0.9], i * 4); B.set([1.7 + r() * 1.1, r() * 6.283, 3 + r() * 5, r() * 6.283], i * 4);   // 位置、晚多久；落下快慢、相位、翻轉快慢、方向
    const t = r(); col.set(t < 0.52 ? '#D8201C' : t < 0.92 ? '#F2B733' : '#FFF0C8').multiplyScalar(0.72 + 0.28 * r()); C.set([col.r, col.g, col.b], i * 3);
  }
  G.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); G.setAttribute('aV', new THREE.InstancedBufferAttribute(B, 4)); G.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3));
  const m = new THREE.Mesh(G, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: `attribute vec4 aP, aV; attribute vec3 aC; uniform float uT; varying vec3 vC; varying float vS;
      void main() {
        float t = max(0.0, uT - aP.w), y = aP.y - aV.x * t, on = step(0.0001, t), land = aP.y / aV.x, f = min(t, land), a = aV.z * f + aV.y, g = smoothstep(0.25, 0.0, y);
        vec3 p = position; float b = mix(a, 1.5708, g), s = sin(b), c = cos(b);
        p = vec3(p.x, p.y * c, p.y * s); float w = aV.w + f * 0.7; p = vec3(p.x * cos(w) - p.z * sin(w), p.y, p.x * sin(w) + p.z * cos(w));
        p += vec3(aP.x + sin(f * 1.9 + aV.y) * 0.35, max(y, 0.02), aP.z + cos(f * 1.6 + aV.w) * 0.35);
        vC = aC; vS = 0.75 + 0.25 * abs(s); gl_Position = on * (projectionMatrix * modelViewMatrix * vec4(p, 1.0));
      }`,
    fragmentShader: `uniform float uA; varying vec3 vC; varying float vS;
      void main() { gl_FragColor = vec4(vC * vS, uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.visible = false; m.raycast = () => {}; m.renderOrder = 4;
  ARENA.ny = { m, t: -1, a: 1, sum: null }; return m;
}
function arenaNyTick(dt) {
  const N = ARENA.ny; if (!N) return;
  const sum = VM.on && VM.sc ? VM.sc[0] + VM.sc[1] : null;
  if (sum !== null && N.sum !== null && sum === N.sum + 1) { N.t = 0; N.a = 1; }   // 剛好多一分才灑；中途加入、重新開局不灑
  N.sum = sum; if (N.t < 0) return;
  N.t += dt; if (VM.phase === 'rally' || !VM.on) N.a -= dt * 4;
  const a = Math.min(N.a, (ARENA_NY_FALL - N.t) / 0.8);
  if (a <= 0) { N.t = -1; N.m.visible = false; return; }
  N.m.visible = true; N.m.material.uniforms.uT.value = N.t; N.m.material.uniforms.uA.value = Math.min(1, a);
}
