// ---- 道具模式第二批（2026-12-08 使用者）：以卡丁車／爆爆王／賽車遊戲的「玩法類型」當參考，模型、名字都自己做，不照抄
//   不做跟球有關的道具（會打亂節奏、不公平）。新道具：
//   冰凍彈（丟到對面，地上結冰：真人走上去停不下來、滑來滑去；電腦踩到滑倒）、縮小光線（把對面一個人縮小 SHRINK_MS：碰球範圍、身高都變小）、
//   煙霧彈（丟到網子上，沿著網子整個寬度一道煙牆擋住視線；球穿過去就衝破消失）、衝刺鞋（DASH_MS 內衝刺不耗體力）、
//   彈簧鞋（下一次起跳特別高）、磁鐵（隊友接噴／攔網碰手飛遠時，準心對準球按 R：吸到手上原地打高，算自己碰一下）
//   香蕉改成真的滑倒：腳往前飛、整個人往後摔躺在地上、頭上轉星星、再坐起來（姿勢碼 24，網路、重播、電腦都用這個）
//   畫風統一（2026-12-08 使用者：道具畫風需要統一）：全部道具改卡通上色（三階明暗）＋黑色描邊，特效用卡通煙霧球
const ICE_R = 1.8, ICE_MS = 10000, SMOKE_MS = 15000, SHRINK_MS = 8000, SHRINK_K = 0.6, DASH_MS = 8000, MAG_R = 9, MAG_ANG = 0.45, SPRING_K = 1.3;
IT_KINDS.push('ice', 'shrink', 'smoke', 'dash', 'spring', 'magnet'); IT_AI_KINDS.push('ice', 'shrink', 'smoke', 'pan', 'dash', 'spring');   /* 12-08 使用者：電腦要會用全部道具（磁鐵另外看 itAiGive） */
// 道具圖示（12-08 使用者：道具格不要 emoji，換正式圖示）：跟 3D 道具同一套卡通畫風——深色粗描邊、平塗、白色反光
const IT_SVG_ST = 'stroke="#241B2F" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';
const IT_SVG = {
  water: `<path d="M32 7C46 7 54 19 52 31C50 44 41 52 32 52C23 52 14 44 12 31C10 19 18 7 32 7Z" fill="#3BA7FF"/><path d="M28 52L36 52L32 59Z" fill="#1E7FE0"/><ellipse cx="23" cy="22" rx="4.5" ry="8" fill="#fff" opacity=".75" stroke="none" transform="rotate(-25 23 22)"/>`,
  shield: `<path d="M32 6L52 13V30C52 44 43 53 32 58C21 53 12 44 12 30V13Z" fill="#5FD9F7"/><path d="M32 13L45 18V30C45 40 40 46 32 50Z" fill="#B9F5FF" stroke="none"/><path d="M19 18L26 15.5V24L19 27Z" fill="#fff" opacity=".7" stroke="none"/>`,
  banana: `<path d="M14 19C14 41 30 55 51 50C53 49 53 46 51 46C36 46 25 36 23 19C22 14 15 14 14 19Z" fill="#FFD93B"/><path d="M19 22C21 37 31 46 45 48" fill="none" stroke="#F2B500" stroke-width="3"/><path d="M14 19L12.5 11L19 10L21 17Z" fill="#7A5A2B"/>`,
  pan: `<path d="M40 27L55 12C56.5 10.5 59 11 60 12.5C61 14 60.5 16 59 17L44 31Z" fill="#9A6532"/><circle cx="26" cy="37" r="18" fill="#8A93A3"/><circle cx="26" cy="37" r="12.5" fill="#4A5160" stroke="none"/><path d="M17 31A11 11 0 0 1 25 26" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>`,
  ice: `<path d="M32 6L50 17V41L32 58L14 41V17Z" fill="#8FE3FF"/><path d="M32 6V58M14 17L50 41M50 17L14 41" stroke="#fff" stroke-width="2" opacity=".75"/><path d="M32 22L39 26V36L32 41L25 36V26Z" fill="#DDF8FF" stroke="none"/>`,
  shrink: `<rect x="7" y="21" width="34" height="17" rx="7" fill="#FF5FD2"/><path d="M41 25H51V34H41Z" fill="#FFB3EC"/><path d="M15 38H23L21 53H12Z" fill="#C03AA0"/><circle cx="56" cy="29.5" r="4.5" fill="#FFE14D"/><ellipse cx="18" cy="26" rx="6" ry="2.2" fill="#fff" opacity=".7" stroke="none"/>`,
  smoke: `<circle cx="45" cy="13" r="7" fill="#E6E9EF"/><circle cx="54" cy="20" r="5.5" fill="#E6E9EF"/><rect x="19" y="23" width="22" height="32" rx="6" fill="#5B6270"/><rect x="19" y="35" width="22" height="7" fill="#FF5A3C"/><rect x="23" y="16" width="14" height="8" rx="2.5" fill="#2E323B"/><circle cx="39" cy="15" r="3.5" fill="none" stroke="#FFD54A" stroke-width="3"/>`,
  dash: `<path d="M3 24H13M2 31H11M4 38H12" stroke="#FFB15C" stroke-width="3.5"/><path d="M15 41C15 35 19 31 24 31H33L39 22C41 20 44 20 46 22L54 34C58 36 61 38 61 42V45H15Z" fill="#FF8A2A"/><rect x="15" y="44" width="46" height="7" rx="3.5" fill="#fff"/><path d="M33 31L37 35M38 27L42 31" stroke="#fff" stroke-width="2.5"/>`,
  spring: `<rect x="16" y="7" width="32" height="7" rx="3.5" fill="#FF5A3C"/><g fill="none"><ellipse cx="32" cy="21" rx="14" ry="4.5" stroke="#241B2F" stroke-width="7.5"/><ellipse cx="32" cy="21" rx="14" ry="4.5" stroke="#D3D9E3" stroke-width="3.5"/><ellipse cx="32" cy="31" rx="14" ry="4.5" stroke="#241B2F" stroke-width="7.5"/><ellipse cx="32" cy="31" rx="14" ry="4.5" stroke="#D3D9E3" stroke-width="3.5"/><ellipse cx="32" cy="41" rx="14" ry="4.5" stroke="#241B2F" stroke-width="7.5"/><ellipse cx="32" cy="41" rx="14" ry="4.5" stroke="#D3D9E3" stroke-width="3.5"/></g><rect x="16" y="50" width="32" height="7" rx="3.5" fill="#5B6270"/>`,
  magnet: `<path d="M13 13H26V34C26 38 29 40.5 32 40.5C35 40.5 38 38 38 34V13H51V34C51 46 43 55 32 55C21 55 13 46 13 34Z" fill="#E8334A"/><path d="M13 7H26V15H13ZM38 7H51V15H38Z" fill="#E6E9EF"/><path d="M17 36C18 43 22 47 27 49" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>`,
};
for (const k in IT_SVG) IT_ICON[k] = `<svg class="fi-ic" viewBox="0 0 64 64" aria-hidden="true" ${IT_SVG_ST}>${IT_SVG[k]}</svg>`;
{ const st = document.createElement('style'); st.textContent = '#fun-items .fi-ic{width:80%;height:80%;display:block;overflow:visible}#fun-items .fi-act .fi-ic{width:26px;height:26px}#fun-items .fi-act{display:inline-grid;place-items:center}'; document.head.append(st); }
const IT2_DOWN = new THREE.Vector3(0, -1, 0);
const IT2 = { roll: null, popT: 0, ice: new Map(), smoke: null, small: new Map(), dash: new Map(), spring: new Map(), mag: new Map(), vis: new Map(), fx: [], foot: new Map(), sk: new Map(), scaled: [],
  me: { dash: 0, spring: false, mag: 0, small: 0 }, iceV: null, ballLx: null, reach0: null, hs: null, f: -1, t: 0, aiNext: 0 };
const IT2_V = new THREE.Vector3(), IT2_V2 = new THREE.Vector3(), IT2_V3 = new THREE.Vector3();
// ---- 卡通材質：三階明暗（NearestFilter 才不會被抹成平滑漸層）＋外擴背面當描邊
const IT_GRAD = (() => { const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 235, 235, 235, 255, 255, 255, 255, 255]), t = new THREE.DataTexture(d, 4, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
const IT_TOON = new Map(), IT_LINE = new THREE.MeshBasicMaterial({ color: '#1A1426', side: THREE.BackSide });
function itToonMat(color, o = {}) {
  const k = color + '|' + JSON.stringify(o); let m = IT_TOON.get(k);
  if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: IT_GRAD }); for (const [a, v] of Object.entries(o)) { if (a === 'emissive') m.emissive.set(v); else m[a] = v; } IT_TOON.set(k, m); }
  return m;
}
function itOutline(g, w = 0.012) {   // 每個夠大的零件加一層放大一點、只畫背面的深色殼＝描邊（小零件、細長的不加）
  const add = [];
  g.traverse((o) => { if (!o.isMesh || o.userData.line || o.userData.noLine || o.material === IT_LINE) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z); if (r >= 0.025) add.push(o); });
  for (const o of add) { const l = new THREE.Mesh(o.geometry, IT_LINE), r = o.geometry.boundingSphere.radius; l.userData.line = 1; l.position.copy(o.geometry.boundingSphere.center).multiplyScalar(-w / Math.max(0.01, r)); l.scale.setScalar(1 + w / Math.max(0.01, r)); o.add(l); }
  return g;
}
function itToonify(g) {   // 舊的道具（水球、香蕉、平底鍋）：寫實材質換成同顏色的卡通材質
  g.traverse((o) => {
    if (!o.isMesh || o.userData.line) return; const m = o.material;
    if (m && m.isMeshStandardMaterial) { const o2 = { side: m.side }; if (m.transparent) Object.assign(o2, { transparent: true, opacity: m.opacity }); if (m.emissive && m.emissive.getHex()) o2.emissive = '#' + m.emissive.getHexString(); o.material = itToonMat('#' + m.color.getHexString(), o2); }
    if (m && m.side === THREE.BackSide) o.userData.noLine = 1;   // 平底鍋鍋子裡面那層
    if (m && m.isMeshBasicMaterial) o.userData.noLine = 1;   // 反光點
  });
  return itOutline(g);
}
// ---- 新道具的模型
const IT2_SPIKES = [[1, 0.2, 0.1], [-1, 0.1, 0.3], [0.2, 1, -0.1], [-0.1, -1, 0.2], [0.3, -0.1, 1], [0.1, 0.3, -1]].map((a) => new THREE.Vector3(...a).normalize());
const IT2_MESH = {
  ice() {   // 冰凍彈：淡藍多面體冰晶，六根白色冰刺
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), itToonMat('#7FDDFF', { flatShading: true })));
    for (const d of IT2_SPIKES) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 5), itToonMat('#E8FBFF', { flatShading: true })); s.position.copy(d).multiplyScalar(0.1); s.quaternion.setFromUnitVectors(IT2_V.set(0, 1, 0), d); s.userData.noLine = 1; g.add(s); }
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), IT_MAT.shine); sh.position.set(-0.04, 0.05, 0.07); sh.userData.noLine = 1; g.add(sh); return g;
  },
  magnet() {   // 磁鐵（12-08 使用者：磁鐵要拿在手上）：紅色馬蹄磁鐵、兩隻腳尖銀色，開口朝 -y（拿著時轉成朝準星）
    const g = new THREE.Group(), red = itToonMat('#E8334A'), tip = itToonMat('#E6E9EF'), R = 0.075, W = 0.026;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, W, 8, 20, Math.PI), red); g.add(arc);
    for (const x of [-R, R]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(W, W, 0.07, 10), red); leg.position.set(x, -0.035, 0); const t = new THREE.Mesh(new THREE.CylinderGeometry(W * 1.03, W * 1.03, 0.04, 10), tip); t.position.set(x, -0.09, 0); g.add(leg, t); }
    return g;
  },
  smoke() {   // 煙霧彈：灰色罐子＋紅色帶子＋黃色拉環
    const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 14), itToonMat('#5B6270'));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.053, 0.035, 14), itToonMat('#FF5A3C')); band.userData.noLine = 1;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.03, 12), itToonMat('#2E323B')); cap.position.y = 0.09;
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12), itToonMat('#FFD54A')); pin.position.set(0.03, 0.11, 0);
    g.add(body, band, cap, pin); return g;
  },
};
{ const prev = itMesh; itMesh = function (kind) { return itToonify(IT2_MESH[kind] ? IT2_MESH[kind]() : prev.call(this, kind)); }; }
// 護盾泡泡也換成卡通：淡青半透明、邊緣亮（菲涅耳），不再是網格
IT_MAT.shield = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color('#7FE8FF') } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 c; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), vV)); float a = f > 0.72 ? 0.85 : f > 0.45 ? 0.32 : 0.1; gl_FragColor = vec4(mix(c, vec3(1.0), f > 0.72 ? 0.4 : 0.0), a); }' });
IT_GEO.bubble = new THREE.IcosahedronGeometry(1.2, 3);   /* 12-08 使用者：泡泡不夠大、第三人稱頭被切到 → 半徑 1.2，中心放低（07-z-fun-items 的 itVisuals） */
// ---- 卡通特效：煙霧球（膨脹後淡掉）、光束、星星
const IT2_PUFF = new THREE.IcosahedronGeometry(1, 2);
function itPoof(p, color, n, size, spread = 0.6, up = 0.6, life = 0.55) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(IT2_PUFF, new THREE.MeshToonMaterial({ color, gradientMap: IT_GRAD, transparent: true })), a = Math.random() * 6.28, r = Math.random();
    m.position.copy(p); m.scale.setScalar(size * 0.4); scene.add(m);
    IT2.fx.push({ m, v: new THREE.Vector3(Math.cos(a) * spread * (0.4 + r), up * (0.4 + Math.random()), Math.sin(a) * spread * (0.4 + r)), s0: size * (0.7 + Math.random() * 0.6), life, life0: life });
  }
}
function itBeam(A, B, color, life = 0.4) {   // 鋸齒狀光束：外層發光、內層白芯
  const n = 12, pts = []; for (let i = 0; i <= n; i++) { const p = A.clone().lerp(B, i / n); if (i && i < n) p.add(IT2_V.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.22)); pts.push(p); }
  const c = new THREE.CatmullRomCurve3(pts), g = new THREE.Group();
  const glow = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.08, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  const core = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.028, 6), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true }));
  g.add(glow, core); scene.add(g); IT2.fx.push({ beam: g, life, life0: life });
}
const IT2_STAR = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.035 : 0.08, a = (i / 10) * Math.PI * 2 + Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false }); g.center(); return g; })();
function itFxTick2(dt) {
  for (let i = IT2.fx.length - 1; i >= 0; i--) {
    const q = IT2.fx[i]; q.life -= dt; const u = 1 - Math.max(0, q.life) / q.life0;
    if (q.follow) { const b = VM.ball && VM.ball.m; if (b) q.beam.position.copy(b.position); q.beam.lookAt(camera.position); q.beam.scale.setScalar(1 + u * 0.6); q.beam.material.opacity = 1 - u; }
    else if (q.beam) { q.beam.children.forEach((m) => (m.material.opacity = (m.material.blending === THREE.AdditiveBlending ? 0.6 : 1) * (1 - u * u))); }
    else { q.m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.pow(0.12, dt)); q.m.scale.setScalar(q.s0 * (0.4 + 0.8 * (1 - (1 - u) * (1 - u)))); q.m.material.opacity = 1 - u * u; }
    if (q.life <= 0) { const o = q.beam || q.m; scene.remove(o); o.traverse((m) => { if (m.isMesh) { m.material.dispose(); if (q.beam) m.geometry.dispose(); } }); IT2.fx.splice(i, 1); }
  }
}
// ---- 音效
{ const prev = itSynth; itSynth = function (ac, out, t, kind) {
  const T = (...a) => itTone(ac, out, t, ...a), N = (...a) => itNoise(ac, out, t, ...a);
  if (kind === 'zap') { T('sawtooth', 1800, 300, 0.3, 0.1); T('square', 2400, 600, 0.25, 0.04); }   // 縮小光線：「啾～」往下
  else if (kind === 'shrink') { T('sine', 900, 1800, 0.22, 0.2); itTone(ac, out, t + 0.12, 'sine', 1400, 2800, 0.2, 0.14); }   // 被縮小：「咻咻」往上
  else if (kind === 'ice') { N(0.35, 0.3, 'highpass', 3000); for (let i = 0; i < 6; i++) { const f = 2000 + Math.random() * 2500; itTone(ac, out, t + Math.random() * 0.3, 'sine', f, f * 1.02, 0.12, 0.1); } }   // 結冰：碎冰「叮叮」
  else if (kind === 'smoke') N(1.1, 0.32, 'bandpass', 1800, 500, 0.6);   // 噴煙「嘶～」
  else if (kind === 'poof') { N(0.35, 0.4, 'lowpass', 2500, 300); T('sine', 300, 120, 0.2, 0.2); }   // 煙被衝破「噗」
  else if (kind === 'boing') { T('sine', 180, 720, 0.18, 0.4); itTone(ac, out, t + 0.1, 'triangle', 720, 400, 0.25, 0.14); }   // 彈簧「啵嚶」
  else if (kind === 'magnet') { T('sawtooth', 120, 480, 0.45, 0.1); T('sine', 240, 960, 0.45, 0.18); }   // 磁力「嗡↑」
  else if (kind === 'dash') { N(0.3, 0.3, 'bandpass', 600, 3000, 1.2); T('square', 300, 900, 0.2, 0.05); }   // 穿上衝刺鞋
  else return prev.apply(this, arguments);
}; }
// ---- 自己按 R 用道具：冰凍彈照舊拿出來瞄準丟；煙霧彈直接丟到網子上；縮小光線打向「看的方向」最近的對手；鞋子、手套直接穿上
function itZapPick(team) {
  const [fx, fz] = vbFwd(); let best = null, bs = -9;
  for (const id of VM.team[1 - team] || []) { const h = itHead(id, new THREE.Vector3()); if (!h) continue; const dx = h.x - walk.x, dz = h.z - walk.z, d = Math.hypot(dx, dz) || 1, sc = (dx * fx + dz * fz) / d - d * 0.01; if (sc > bs) { bs = sc; best = id; } }
  return best;
}
const SMOKE_LX = 0.9;   // 煙牆中心離網子多遠（對面那一側）
function itSmokeThrow(by, team, S) {   // 12-08 使用者：丟到「對面」網子前（對面送嗆司球過來、我們組織進攻時用，讓對面看不到我們怎麼攻）
  const s = vmSide(team), a = VM.ai.get(by), P = by === vmMe() ? [walk.x, walk.z] : a && a.av ? [a.av.g.position.x, a.av.g.position.z] : [S.x, S.z];
  const [, pz] = vmL(P[0], P[1]), [wx, wz] = vmW(-s * SMOKE_LX, clamp(pz, -4, 4)), T = new THREE.Vector3(wx, (NETS[state.net] ? NETS[state.net].h : 2.43) + 0.45, wz), { h, dur } = itArc(S, T);
  itSend({ k: 'throw', by, id: by + ':' + ++IT.seq, it: 'smoke', s: itV3(S), t: itV3(T), h: itR2(h), dur: itR2(dur) });
}
{ const prev = itUse; itUse = function () {
  if (IT.hold || !itOn() || itMyTeam() < 0 || !IT.have.length || walk.hold || RP.on) return prev.apply(this, arguments);
  const kind = IT.have[0], now = performance.now();
  if (kind === 'dash') { IT.have.shift(); IT2.me.dash = now + DASH_MS; itSend({ k: 'dash' }); return; }
  if (kind === 'spring') { IT.have.shift(); IT2.me.spring = true; itSend({ k: 'spring' }); return; }
  if (kind === 'shrink') { const tgt = itZapPick(itMyTeam()); if (!tgt) return; IT.have.shift(); IT.thrT = now; IT.thrK = 'shrink'; itSend({ k: 'zap', tgt }); return; }
  if (kind === 'smoke') { if (IT.pan > now) return; IT.have.shift(); IT.thrT = now; IT.thrK = 'smoke'; itSmokeThrow(vmMe(), itMyTeam(), itStart()); return; }
  return prev.apply(this, arguments);   // 水球、香蕉、冰凍彈：拿出來瞄準；護盾、平底鍋直接用
}; }
// 第三人稱拿磁鐵：右手往前伸（拿著瞄準、吸的時候都是），左手扶在旁邊
IT_POSE.magAim = { sh: [[-1.35, 0.2], [-1.15, 0.35]], el: [0.15, 0.5], hip: [0.03, 0.03], kn: [0.1, 0.1], sp: 0, tw: 0, arm: 0 };
{ const prev = myAvPose; myAvPose = function () {
  const r = prev.apply(this, arguments); if (FUN.mode !== 'items' || !r || walk.air || walk.dive || walk.down > 0) return r;
  if (IT.hold === 'magnet' && r[0] === IT_POSE.aim) return [IT_POSE.magAim, 0.3];
  if (IT.thrK === 'magnet' && performance.now() - (IT.thrT || 0) < (MAG_PULL + MAG_HOLD) * 1000) return [IT_POSE.magAim, 0.5];
  return r;
}; }
{ const prev = itThrow; itThrow = function () {   // 拿著磁鐵按左鍵（手機再按一次道具鈕）＝吸；吸不到＝「喀」一聲，繼續拿著
  if (IT.hold !== 'magnet') return prev.apply(this, arguments);
  const hp = IT.handP ? IT.handP.clone() : null; if (!itMagUse(hp)) { itSfx('tick'); return; }
  const i = IT.have.indexOf('magnet'); if (i >= 0) IT.have.splice(i, 1); itStow(); IT.thrT = performance.now(); IT.thrK = 'magnet';
}; }
{ const prev = itAimTick; itAimTick = function () {   // 冰凍彈的落點圈＝結冰範圍；磁鐵不畫圈、開口朝準星
  prev.apply(this, arguments); if (!itAimObj) return; const r = itAimObj.ring, ice = IT.hold === 'ice', mag = IT.hold === 'magnet'; r.visible = !mag;
  if (mag) { const m = itAimObj.hand.magnet; if (m) { camera.getWorldDirection(IT2_V); m.quaternion.setFromUnitVectors(IT2_DOWN, IT2_V.addScaledVector(camera.up, 0.6).normalize()); if (itFP()) m.scale.multiplyScalar(0.5); } }   // 第一人稱離鏡頭很近：縮小、開口往前上翹一點才看得出馬蹄形
  if (ice) { r.geometry = IT_GEO.splash; r.userData.disc.visible = true; r.userData.disc.material.color.set('#BFF3FF'); r.scale.setScalar(ICE_R / SPLASH_R); }
  else { r.scale.setScalar(1); r.userData.disc.material.color.set('#9FE3FF'); }
}; }
// ---- 收到訊息
const IT2_K = new Set(['zap', 'small', 'dash', 'spring', 'mag']), IT2_THROW = ['ice', 'smoke'];
function itFeet(id, out) { const h = itHead(id, out); return h ? h.setY(Math.max(0, h.y - 1.6)) : null; }
{ const prev = itRecv; itRecv = function (d, from) {
  if (!d || typeof d.k !== 'string' || FUN.mode !== 'items' || !(IT2_K.has(d.k) || (d.k === 'throw' && IT2_THROW.includes(d.it)))) return prev.apply(this, arguments);
  if (from !== vmMe() && !VM.ai.has(d.by)) d.by = from;   // 真人只能代表自己
  if (IT.dbg) IT.dbg.push(d.k + ' ' + d.by + (d.it ? ' ' + d.it : '') + (d.tgt ? ' →' + d.tgt : ''));
  const now = performance.now(), me = vmMe();
  if (d.k === 'throw') {
    if (typeof d.id !== 'string' || IT.fly.has(d.id) || !itOkV(d.s) || !itOkV(d.t)) return;
    const f = { id: d.id, it: d.it, by: d.by, team: vmTeamOf(d.by), S: new THREE.Vector3(...d.s), T: new THREE.Vector3(...d.t), h: clamp(+d.h || 1, 0.5, 8), dur: clamp(+d.dur || 1, 0.3, 3), t0: now, m: itMesh(d.it) };
    itNetPlan(f); itPos(f, 0, f.m.position); scene.add(f.m); IT.fly.set(d.id, f); itSfx('throw', f.S);
  } else if (d.k === 'zap') {   // 縮小光線：每台畫光束；被打的人自己判斷（電腦由房主判斷），護盾擋得掉
    const A = itHead(d.by, new THREE.Vector3()), B = typeof d.tgt === 'string' && itHead(d.tgt, new THREE.Vector3()); if (!A || !B) return;
    A.y -= 0.35; B.y -= 0.3; itBeam(A, B, '#FF4FD8'); itPoof(B, '#FFB3F0', 5, 0.12, 0.8, 0.4, 0.4); itSfx('zap', A);
    if (d.tgt === me) { if (itTeamShield(itMyTeam(), now)) itSend({ k: 'pop' }); else itSend({ k: 'small' }); }   // 同隊有護盾＝擋掉（12-08 護盾保護全隊）
    else if (VM.ai.has(d.tgt) && itAiOwner()) { if (itTeamShield(vmTeamOf(d.tgt), now)) itSend({ k: 'pop', by: d.tgt }); else itSend({ k: 'small', by: d.tgt }); }
  } else if (d.k === 'small') {
    IT2.small.set(d.by, now + SHRINK_MS); if (d.by === me) IT2.me.small = now + SHRINK_MS;
    if (VM.host && VM.ai.has(d.by)) VM.ai.get(d.by).smallT = VM.t + SHRINK_MS / 1000;   // 電腦縮小：跳得低、碰球不準（engine/ai.js aiSmall；伺服器裁判由 host.mjs 設）
    const h = itHead(d.by, new THREE.Vector3()); if (h) itPoof(h.setY(h.y - 0.6), '#FFD6F6', 8, 0.18, 1, 0.5); itSfx('shrink', d.by === me ? null : h);
  } else if (d.k === 'dash') {
    if (d.off) IT2.dash.delete(d.by); else { IT2.dash.set(d.by, now + DASH_MS); const p = itFeet(d.by, new THREE.Vector3()); if (p) itPoof(p, '#FFB15C', 6, 0.12, 1, 0.3); itSfx('dash', d.by === me ? null : p); }
  } else if (d.k === 'spring') {
    const p = itFeet(d.by, new THREE.Vector3());
    if (d.off) { IT2.spring.delete(d.by); if (p) itPoof(p, '#FFFFFF', 8, 0.16, 1.4, 0.2); itSfx('boing', d.by === me ? null : p); }
    else { IT2.spring.set(d.by, 1); itSfx('springOn', p); }
  } else if (d.k === 'mag') {
    if (!d.off || !itOkV(d.p) || !itOkV(d.h)) return;
    (VM.magAt || (VM.magAt = new Map())).set(d.by, now);   // 主機（裁判）記下：這個人剛用磁鐵，接著的擊球請求放寬檢查
    const h = new THREE.Vector3(...d.h), c = d.by === me && IT2.magC ? IT2.magC.clone() : h.clone();   // c＝畫面上磁鐵的位置（自己：剛剛手上那支）
    itMagHeldGone(); IT2.magVis = { p: new THREE.Vector3(...d.p), h, c, at: now, t0: 0, by: d.by, m: itMagHeld(d.by === me && itFP() ? 0.5 : 1.25) }; itMagFx(d.by, d.p);
  }
}; }
{ const prev = itFlyEnd; itFlyEnd = function (f, landed) {
  if (!IT2_THROW.includes(f.it)) return prev.apply(this, arguments);
  if (f.m.parent) f.m.parent.remove(f.m); IT.fly.delete(f.id); if (!landed) return;
  if (f.it === 'ice') itIceLand(f); else itSmokeWall(f);
}; }
// ---- 冰凍彈：落地一片冰（半徑 ICE_R、ICE_MS 後融化；死球就清掉）
function itIceTex() {
  if (IT2.iceTex) return IT2.iceTex; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, 'rgba(230,250,255,.92)'); gr.addColorStop(0.72, 'rgba(150,225,255,.82)'); gr.addColorStop(0.96, 'rgba(95,190,245,.9)'); gr.addColorStop(1, 'rgba(95,190,245,0)');
  x.fillStyle = gr; x.beginPath(); x.arc(128, 128, 128, 0, 7); x.fill();
  let sd = 7; const R = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.lineJoin = 'round';
  for (let i = 0; i < 9; i++) { let a = (i / 9) * 6.28 + R() * 0.4, r = 14; x.beginPath(); x.moveTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); while (r < 112) { r += 14 + R() * 18; a += (R() - 0.5) * 0.5; x.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } x.stroke(); }   // 冰裂紋
  x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(88, 80, 42, 10, -0.6, 0, 7); x.fill(); x.beginPath(); x.ellipse(150, 170, 22, 6, -0.6, 0, 7); x.fill();   // 反光
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (IT2.iceTex = t);
}
function itIceLand(f) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: itIceTex(), transparent: true, depthWrite: false }), rim = new THREE.MeshBasicMaterial({ color: '#2A5C8C', transparent: true, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(ICE_R, 48), mat); disc.rotation.x = -Math.PI / 2; disc.renderOrder = 3;
  const ring = new THREE.Mesh(new THREE.RingGeometry(ICE_R - 0.02, ICE_R + 0.05, 48), rim); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3;
  g.add(disc, ring);
  for (let i = 0; i < 7; i++) {   // 冰柱：邊緣一圈小冰晶翹起來
    const a = (i / 7) * 6.28 + Math.random() * 0.5, r = ICE_R * (0.55 + Math.random() * 0.4), h = 0.12 + Math.random() * 0.14;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, h, 5), itToonMat('#BDF0FF', { flatShading: true })); c.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); c.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); g.add(c);
  }
  itOutline(g); g.position.set(f.T.x, 0.035, f.T.z);   /* 場邊地面比 0 高約 2 cm：太低會被蓋住半邊 */ g.scale.setScalar(0.2); scene.add(g);
  IT2.ice.set(f.id, { g, mats: [mat, rim], x: f.T.x, z: f.T.z, t0: performance.now(), k: 0.2, cd: new Map() });
  { const [lx, lz] = vmL(f.T.x, f.T.z); (VM.funIce || (VM.funIce = [])).push({ id: f.id, x: lx, z: lz, r: ICE_R, t0: VM.t, t1: VM.t + ICE_MS / 1000, key: `${VM.setNo || 1}:${VM.sc}` }); }   // 電腦踩到會滑（engine/ai.js aiOnIce，本機在跑電腦時才有用；伺服器裁判由 host.mjs 自己算）
  itPoof(IT2_V.set(f.T.x, 0.2, f.T.z), '#DFF8FF', 10, 0.22, 2.2, 0.5); itBurst(IT2_V.clone(), '#BFF3FF', 18); itSfx('ice', IT2_V.clone());
}
function itIceGone(id) { if (VM.funIce) VM.funIce = VM.funIce.filter((q) => q.id !== id); const p = IT2.ice.get(id); if (!p) return; scene.remove(p.g); p.mats.forEach((m) => m.dispose()); IT2.ice.delete(id); }
function itIceTick(now) {
  for (const [id, p] of IT2.ice) {
    const t = now - p.t0, u = Math.min(1, t / 250); p.k = 0.2 + 0.8 * (1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2)); p.g.scale.setScalar(p.k);   // 彈一下長出來
    const left = ICE_MS - t; if (left <= 0) { itIceGone(id); continue; }
    const a = Math.min(1, left / 600); p.mats[0].opacity = a; p.mats[1].opacity = a; p.g.children.forEach((c, i) => { if (i > 1) c.visible = a > 0.3; });
  }
}
// 12-08 使用者：冰不會讓人跌倒，只是走上去會滑（停不住、轉不了彎，可能因此錯過接球位置）——電腦也一樣（engine/ai.js aiOnIce，伺服器裁判時也有效）
// 05-walk 每格算完想走的速度後呼叫：站在冰上＝速度慢慢才跟上（停不下來、轉不了彎），在空中、撲救、倒地不管
function funWalkVel(vx, vz, dt) {
  if (FUN.mode !== 'items' || !IT2.ice.size || walk.air || walk.dive || walk.down > 0 || !itOn()) { IT2.iceV = null; return null; }
  let on = false; for (const p of IT2.ice.values()) if (Math.hypot(walk.x - p.x, walk.z - p.z) < ICE_R * p.k) { on = true; break; }
  if (!on) { IT2.iceV = null; return null; }
  const v = IT2.iceV || (IT2.iceV = (walk.pv || [vx, vz]).slice()), k = Math.min(1, dt * 1.1);
  v[0] += (vx - v[0]) * k; v[1] += (vz - v[1]) * k; const sp = Math.hypot(v[0], v[1]); if (sp > 5.5) { v[0] *= 5.5 / sp; v[1] *= 5.5 / sp; }
  return v;
}
// ---- 煙霧彈：對面那一側沿著網子（兩根標誌桿之間）一道卡通煙牆，球穿過網子那一刻整片被衝散
function itSmokeWall(f) {
  itSmokeGone(true); if (!VM.c) return;
  const g = new THREE.Group(), mats = [new THREE.MeshToonMaterial({ color: '#EEF1F6', gradientMap: IT_GRAD, transparent: true }), new THREE.MeshToonMaterial({ color: '#CDD3DD', gradientMap: IT_GRAD, transparent: true })], line = new THREE.MeshBasicMaterial({ color: '#58606E', side: THREE.BackSide, transparent: true });
  const [x0, z0] = vmL(f.T.x, f.T.z), cx = Math.sign(x0 || -vmSide(f.team)) * SMOKE_LX, puffs = [], top = (NETS[state.net] ? NETS[state.net].h : 2.43) + 1.9;
  for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) {
    const lz = -4.7 + (9.4 * (i + 0.2 + Math.random() * 0.6)) / 12, y = 0.5 + (row / 4) * (top - 0.5) + (Math.random() - 0.5) * 0.3, lx = cx + (Math.random() - 0.5) * 0.7, r = 0.55 + Math.random() * 0.35;
    const [wx, wz] = vmW(lx, lz), m = new THREE.Mesh(IT2_PUFF, mats[(i + row) % 2]); m.position.set(wx, y, wz);
    const l = new THREE.Mesh(IT2_PUFF, line); l.scale.setScalar(1.05); m.add(l);
    m.scale.setScalar(0.01); g.add(m); puffs.push({ m, r, y, d: Math.abs(lz - z0) / 9.4 * 0.5 + row * 0.04, ph: Math.random() * 6.28, v: new THREE.Vector3() });
  }
  scene.add(g); IT2.smoke = { g, mats: [...mats, line], puffs, t0: performance.now(), broke: 0, lx: cx }; IT2.ballLx = null;
  itPoof(f.T, '#FFFFFF', 8, 0.35, 2, 0.6); itSfx('smoke', f.T);
}
function itSmokeGone(now) { const s = IT2.smoke; if (!s) return; scene.remove(s.g); s.mats.forEach((m) => m.dispose()); IT2.smoke = null; }
function itSmokeBreak(p) {   // 被球衝破（p＝球的位置）：每團煙往外噴、變大、淡掉；時間到（p＝null）就原地慢慢散
  const s = IT2.smoke; if (!s || s.broke) return; s.broke = performance.now();
  for (const q of s.puffs) { if (p) q.v.subVectors(q.m.position, p).setY(0.4).normalize().multiplyScalar(3 + Math.random() * 3); else q.v.set(0, 0.4, 0); }
  if (p) { itSfx('poof', p); itPoof(p, '#FFFFFF', 8, 0.3, 2.5, 0.8); }
}
function itSmokeTick(now, dt) {
  const s = IT2.smoke; if (!s) return; const t = (now - s.t0) / 1000;
  if (!s.broke) {
    const b = VM.ball && VM.ball.m;   // 球從網子一邊到另一邊（在標誌桿裡面、煙的高度內）＝衝破
    if (b && VM.c) { const [lx, lz] = vmL(b.position.x, b.position.z); if (IT2.ballLx != null && Math.sign(lx) !== Math.sign(IT2.ballLx) && Math.abs(lz) < 4.9 && b.position.y < 5) itSmokeBreak(b.position.clone()); IT2.ballLx = lx; }
    if (now - s.t0 > SMOKE_MS) itSmokeBreak(null);
  }
  const bt = s.broke ? (now - s.broke) / 1000 : 0, a = s.broke ? Math.max(0, 1 - bt / 0.7) : 1;
  for (const q of s.puffs) {
    const u = clamp((t - q.d) / 0.35, 0, 1), e = u >= 1 ? 1 : 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2);   // 一團一團彈出來
    if (s.broke) { q.m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.pow(0.2, dt)); }
    else q.m.position.y = q.y + Math.sin(t * 1.3 + q.ph) * 0.06;
    q.m.scale.setScalar(Math.max(0.01, q.r * e * (1 + Math.sin(t * 1.7 + q.ph) * 0.04) * (1 + bt * 0.8)));
  }
  s.mats.forEach((m) => (m.opacity = a)); if (s.broke && a <= 0) itSmokeGone();
}
// ---- 縮小光線：被縮小的人（每台都畫）模型縮成 SHRINK_K；自己被縮小＝碰球範圍跟著變小、鏡頭變矮
function it2Scale() {
  it2Unscale(); if (FUN.mode !== 'items') return; const now = performance.now();
  for (const [id, t] of IT2.small) {
    const on = t > now, k0 = IT2.sk.get(id) ?? 1, k = k0 + ((on ? SHRINK_K : 1) - k0) * 0.12; IT2.sk.set(id, k);
    if (!on && k > 0.995) { IT2.small.delete(id); IT2.sk.delete(id); continue; }
    const av = itAv(id); if (!av || !av.g) continue; IT2.scaled.push([av.g, av.g.scale.clone()]); av.g.scale.multiplyScalar(k); av.g.updateMatrixWorld(true);   /* three 先算好位置矩陣才呼叫 onBeforeRender：要自己更新，不然這一格看不到 */
  }
}
function it2Unscale() { for (const [g, s] of IT2.scaled) { g.scale.copy(s); g.updateMatrixWorld(true); } IT2.scaled.length = 0; }
// 自己被縮小時扣球（2026-12-08 使用者：縮小了還能扣過網，應該通常會掛網）：七成五改成打進網子
function itSmallSpike(p, v, ct) {
  if (!(IT2.me.small > performance.now() && itOn()) || Math.random() >= 0.75) return null;
  const sg = Math.sign(ct.lx) || 1, [, lz] = toLocalOf(ct.c, p.x + v.x * 0.3, p.z + v.z * 0.3), [tx, tz] = toWorldOf(ct.c, -sg * 0.3, clamp(lz, -4.2, 4.2));   // 瞄網面中間（網子上緣往下 0.7 m）：太陡會從網子底下穿過去
  const ty = NETS[state.net].h - 0.7, T = Math.max(0.04, Math.hypot(tx - p.x, tz - p.z) / (v.length() * 0.85));
  return new THREE.Vector3((tx - p.x) / T, (ty - p.y) / T + 4.9 * T, (tz - p.z) / T);
}
function itSmallMe(now, dt) {
  const on = IT2.me.small > now && itOn();
  if (on && !IT2.reach0) { IT2.reach0 = { ...VB_REACH }; for (const k of Object.keys(VB_REACH)) VB_REACH[k] *= SHRINK_K; }
  else if (!on && IT2.reach0) { Object.assign(VB_REACH, IT2.reach0); IT2.reach0 = null; }
  walk.shrink = (walk.shrink || 0) + ((on ? 0.6 : 0) - (walk.shrink || 0)) * Math.min(1, dt * 6); if (walk.shrink < 0.002) walk.shrink = 0;
}
// ---- 衝刺鞋：衝刺不耗體力（也不會因為沒體力被鎖住）
{ const prev = staSprint; staSprint = function (want, dt) { if (want && FUN.mode === 'items' && IT2.me.dash > performance.now() && itOn()) { STA.lock = false; return true; } return prev.apply(this, arguments); }; }
// ---- 彈簧鞋：下一次起跳（不是攔網）速度 ×SPRING_K（高度約 1.7 倍），用完就沒了
{ const prev = vbJump; vbJump = function (kind, held, go) {
  const r = prev.apply(this, arguments), a = walk.air;
  if (go && kind !== 'block' && IT2.me.spring && FUN.mode === 'items' && itOn() && a && !a.block && !a.pan && !a.spr) {
    a.spr = 1; a.vy *= SPRING_K; a.camT = (2 * a.vy) / a.g; if (NET.on && NET.jp) { NET.jp.vy = +a.vy.toFixed(2); NET.forceSt = true; }
    IT2.me.spring = false; itSend({ k: 'spring', off: 1 });
  }
  return r;
}; }
// ---- 磁鐵（12-08 使用者第二版）：隊友接噴、或攔網碰手飛太遠 → 準心對準球按 R，球被吸到自己手上，原地打高（算自己碰一下）
//   可以吸的時機：自己這隊碰過 1 下、不是自己碰的（自己剛碰過再碰＝連擊），或剛攔網碰手（攔網不算一下）；第三球吸了也打不回去，不吸
//   球要在自己場地這邊（含場外）、離自己 MAG_R 內、跟準心方向差 MAG_ANG 內；不符合＝按了沒反應，道具留著
//   連線：先送 fun-item mag（伺服器記下「這個人剛用磁鐵」），再送擊球請求，請求帶 mag＝球原本的位置，裁判照那個位置對球路、人離球放寬到 MAG_R
function itMagOk() {
  if (!itOn() || VM.phase !== 'rally' || walk.hold || walk.dive || walk.down > 0) return null;
  const b = VM.ball, team = itMyTeam(), me = vmMe(), T = itTouch(); if (!b || !b.m || !b.v || b.rest > 0.3 || !T || T.serve || T.team !== team) return null;
  if (!((T.n === 1 && T.last !== me) || (T.blk && T.n === 0))) return null;
  const p = b.m.position, [blx] = vmL(p.x, p.z); if (blx * vmSide(team) < 0.3 || p.y < 0.25 || p.y > 7 || Math.hypot(p.x - walk.x, p.z - walk.z) > MAG_R) return null;
  camera.getWorldPosition(IT2_V); camera.getWorldDirection(IT2_V2); const d = IT2_V.subVectors(p, IT2_V).normalize(); if (d.dot(IT2_V2) < Math.cos(MAG_ANG)) return null;
  return b;
}
function itMagUse(hp) {
  const b = itMagOk(); if (!b) return false;
  const me = vmMe(), team = itMyTeam(), s = vmSide(team), p = b.m.position.clone(), now = performance.now();
  const [fx, fz] = vbFwd(), H = new THREE.Vector3(walk.x + fx * 0.45, 1.1 * (IT2.sk.get(me) ?? 1), walk.z + fz * 0.45);   // 手在胸前
  const [mx, mz] = vmL(walk.x, walk.z), [tx, tz] = vmW(clamp(Math.abs(mx) - 0.8, 1.5, 8.5) * s, mz);   // 原地打高：落點在自己前面一點（往網子 0.8 m）
  const peak = H.y + 3.4, vy = Math.sqrt(2 * 9.8 * 3.4), Tt = vy / 9.8 + Math.sqrt((2 * (peak - 1.0)) / 9.8);
  IT2.magC = hp; itSend({ k: 'mag', off: 1, p: itV3(p), h: itV3(H) }); IT2.magC = null;
  VM.magHint = itV3(p); if (typeof vbMine === 'function') vbMine(b);
  b.m.position.copy(H); VM.magNoSim = true; try { vbLaunch(b, H, new THREE.Vector3((tx - H.x) / Tt, vy, (tz - H.z) / Tt), 'bump', 0.9, false, me); vmOnTouch(b, me, 'bump'); } finally { VM.magNoSim = false; } VM.magHint = null;   // magNoSim：旁邊的隊友不算一起碰
  return true;
}
// 球被吸過來的樣子（12-08 使用者：要先吸到胸前、停一下才打高；磁鐵拿在手上）：每台都畫，球真的位置（裁判、AI 用的）一按就已經從胸前往上飛
//   畫面上：MAG_PULL 秒從原本的位置「咻」地飛到手上的磁鐵前（越來越快）→ 貼在磁鐵上 MAG_HOLD 秒 → 磁鐵「啵」不見、球被打高（畫面球路慢慢追上真的球路，MAG_CATCH 秒時重合）
const MAG_PULL = 0.3, MAG_HOLD = 0.22, MAG_CATCH = 1.15;
function itMagHeld(k = 1.25) { const m = itMesh('magnet'); m.scale.setScalar(k); scene.add(m); return m; }
function itMagHeldGone(pop) { const v = IT2.magVis, m = v && v.m; if (!m) return; if (pop && m.parent) itPoof(m.position.clone(), '#FFC2CC', 6, 0.12, 0.8, 0.4); scene.remove(m); v.m = null; }
function itMagVisTick(now) {
  const v = IT2.magVis, bl = VM.ball, b = bl && bl.m; if (!v) return;
  if (!b || now - v.at > 2500) { itMagHeldGone(); IT2.magVis = null; return; }
  if (!v.t0) {   // 等球真的到手上（別台：主機的球路傳過來之後）
    if (v.m) { v.m.position.copy(v.c); v.m.quaternion.setFromUnitVectors(IT2_DOWN, IT2_V.subVectors(v.p, v.c).normalize()); }
    if (b.position.distanceTo(v.h) > 1.6 || !bl.v) return; v.t0 = now; v.P0 = b.position.clone(); v.V0 = bl.v.clone(); v.ts = VB.ts || 1;
    v.dir = IT2_V.subVectors(v.p, v.c).normalize().clone(); v.S = v.c.clone().addScaledVector(v.dir, 0.17);   // 球停在磁鐵開口前
  }
  const e = (now - v.t0) / 1000, P = IT2_V2;
  if (v.m) { v.m.position.copy(v.c); v.m.quaternion.setFromUnitVectors(IT2_DOWN, v.dir); if (e < MAG_PULL + MAG_HOLD) v.m.position.addScaledVector(v.dir, -0.03 * Math.sin(e * 60)); }   // 吸住時磁鐵抖一下
  if (e < MAG_PULL) { const u = e / MAG_PULL; P.lerpVectors(v.p, v.S, u * u); }   // 越吸越快
  else if (e < MAG_PULL + MAG_HOLD) P.copy(v.S);
  else if (e < MAG_CATCH) {
    if (v.m) itMagHeldGone(true);
    const k = (e - MAG_PULL - MAG_HOLD) / (MAG_CATCH - MAG_PULL - MAG_HOLD), tau = k * MAG_CATCH, f = (t) => { const st = t * v.ts; return IT2_V3.copy(v.P0).addScaledVector(v.V0, st).setY(v.P0.y + v.V0.y * st - 4.9 * st * st); };
    const lag = f(tau).clone(), cur = f(e);   // 畫面＝真的球＋（晚一點的球路 − 現在的球路）＋（停的位置跟真的出手點的差，慢慢歸零）
    P.copy(b.position).add(lag.sub(cur)).addScaledVector(IT2_V3.subVectors(v.S, v.P0), 1 - k);
  } else { itMagHeldGone(true); IT2.magVis = null; return; }
  IT2.magOrig = b.position.clone(); IT2.magShow = P.clone(); b.position.copy(P); b.updateMatrixWorld(true);   // magShow：精華重播記球畫在哪（07-z-fun-items3）
}
// 吸到的那一刻：自己第一人稱也看得到——光束從自己右手前面出去、球被一圈紅光包著飛一下、畫面邊緣閃一下紅
function itMagFx(by, p) {
  const me = by === vmMe(), A = me && itFP() ? camera.localToWorld(new THREE.Vector3(0.2, -0.25, -0.45)) : itHead(by, new THREE.Vector3()); if (!A) return;
  if (!(me && itFP())) A.y -= 0.3; const B = new THREE.Vector3(...p);
  itBeam(A, B, '#FF3B5C', 0.6); itPoof(B, '#FFE0E6', 6, 0.14, 0.8, 0.4); itSfx('magnet', me ? null : B);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: '#FF5C7A', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(ring); IT2.fx.push({ beam: ring, life: 0.9, life0: 0.9, follow: 1 });
  if (me && itFP()) { let f = document.getElementById('fun-mag'); if (!f) { f = document.createElement('div'); f.id = 'fun-mag'; f.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:29;box-shadow:inset 0 0 80px 20px rgba(255,70,100,.55)'; document.body.append(f); } f.hidden = false; f.style.opacity = '1'; IT2.magFlash = performance.now(); }
}
// ---- 身上的東西：衝刺鞋（腳下橘色光圈；12-08 使用者：揚起的煙不用）、彈簧鞋（腳下兩個彈簧）、磁力手套（頭上一塊馬蹄磁鐵）、滑倒（頭上轉星星）
const IT2_HELIX = (() => { const pts = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 8; pts.push(new THREE.Vector3(Math.cos(a) * 0.06, (i / 64) * 0.14, Math.sin(a) * 0.06)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.012, 5); })();
const IT2_MAKE = {
  d: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 32), itToonMat('#FF8A2A', { emissive: '#6A2A00' })); m.rotation.x = -Math.PI / 2; m.userData.noLine = 1; const g = new THREE.Group(); g.add(m); return g; },
  s: () => { const g = new THREE.Group(); for (const x of [-0.11, 0.11]) { const m = new THREE.Mesh(IT2_HELIX, itToonMat('#D9DEE8', { metalness: 0 })); m.position.x = x; g.add(m); } return g; },
  m: () => {
    const g = new THREE.Group(), red = itToonMat('#E8334A'), tip = itToonMat('#E6E9EF');
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.032, 8, 20, Math.PI), red); g.add(arc);
    for (const x of [-0.09, 0.09]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 10), red); leg.position.set(x, -0.035, 0); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.04, 10), tip); t.position.set(x, -0.09, 0); g.add(leg, t); }
    return itOutline(g);
  },
  z: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(IT2_STAR, itToonMat('#FFD84A', { emissive: '#4A3A00' })); g.add(m); } return itOutline(g, 0.008); },
};
function itSlipping(id) {
  if (id === vmMe()) return walk.diveFish === 'slip' && (!!walk.dive || walk.down > 0.2);
  const st = IT.slip.get(id); if (st && st.pose === 24) return performance.now() - st.t0 < SLIP_MS - 600;
  const p = NET.peers.get(id); return !!(p && p.pose === 24);
}
function itVis2(now, dt) {
  const want = new Map(), rp = typeof RP !== 'undefined' && RP.on, fp = itFP(), me = vmMe();
  for (const [id, t] of IT2.dash) if (t < now) IT2.dash.delete(id); else want.set(id + '|d', id);
  for (const id of IT2.spring.keys()) want.set(id + '|s', id);
  for (const [id, t] of IT2.mag) if (t < now) IT2.mag.delete(id); else want.set(id + '|m', id);
  if (VM.c) for (const id of [...(VM.team[0] || []), ...(VM.team[1] || [])]) if (itSlipping(id)) want.set(id + '|z', id);
  for (const [k, m] of IT2.vis) if (!want.has(k)) { scene.remove(m); IT2.vis.delete(k); }
  for (const [k, id] of want) {
    const t = k.slice(-1); let m = IT2.vis.get(k); if (!m) { m = IT2_MAKE[t](); scene.add(m); IT2.vis.set(k, m); }
    const h = itHead(id, IT2_V); if (!h || rp || (id === me && fp && t !== 'd')) { m.visible = false; continue; }
    m.visible = true; const sk = IT2.sk.get(id) ?? 1, av = itAv(id), feet = Math.max(0, h.y - 1.6);
    if (av) av.g.getWorldDirection(IT2_V2); else IT2_V2.set(0, 0, 1);
    if (t === 'd') { m.position.set(h.x, feet + 0.03, h.z); m.scale.setScalar(sk * (1 + Math.sin(now / 90) * 0.06)); }
    else if (t === 's') { m.position.set(h.x, feet, h.z); m.rotation.y = Math.atan2(IT2_V2.x, IT2_V2.z); m.scale.setScalar(sk); }
    else if (t === 'm') { m.position.set(h.x, feet + (1.6 + 0.45) * sk + Math.sin(now / 300) * 0.04, h.z); m.rotation.y = now / 500; m.scale.setScalar(sk * 1.2); }
    else {   // 星星：倒地時頭在地上，照角色的頭骨頭；沒有就放在躺下的位置
      const B = av && av.real && av.real.B, hb = B && (B.head || B.neck_01); if (hb) hb.getWorldPosition(IT2_V); else IT2_V.set(h.x, feet + 0.25, h.z);
      m.position.copy(IT2_V).y += 0.28; m.children.forEach((c, i) => { if (c.userData.line) return; const a = now / 260 + (i * Math.PI * 2) / 3; c.position.set(Math.cos(a) * 0.22, Math.sin(a * 2) * 0.03, Math.sin(a) * 0.22); c.rotation.set(0, -a, 0); });
    }
  }
}
// ---- 香蕉：真的滑倒（不用撲救動作）——身體朝滑的方向、腳往前飛、往後摔平躺、躺一下、坐起來、單膝跪、弓箭步、站起來（共約 2.7 秒）
Object.assign(AVP, {
  slipKick: { sh: [[-2.7, 0.7], [-2.2, 1.0]], el: [0.5, 0.9], hip: [1.5, 0.9], kn: [0.15, 0.6], hab: [0.1, 0.15], sp: -0.15, tw: 0.1, arm: 0, gait: 0, head: [0.4, 0] },
  slipBack: { sh: [[-0.6, 1.3], [-0.6, 1.3]], el: [0.3, 0.4], hip: [0.7, 0.35], kn: [0.5, 1.1], hab: [0.15, 0.15], sp: 0.05, tw: 0, arm: 0, gait: 0, head: [0.35, 0] },
  slipBounce: { sh: [[-1.2, 1.1], [-1.0, 1.2]], el: [0.5, 0.5], hip: [1.1, 0.6], kn: [0.3, 0.8], hab: [0.15, 0.15], sp: 0.05, tw: 0, arm: 0, gait: 0, head: [0.5, 0] },
  slipSit: { sh: [[0.5, 0.3], [0.5, 0.3]], el: [0.1, 0.1], hip: [1.0, 1.0], kn: [0.2, 0.9], hab: [0.1, 0.1], sp: 0.2, tw: 0, arm: 0, gait: 0, head: [0.2, 0] },
});
//   [時間 s, 前後, 髖高, 前傾（負＝往後倒）, 側滾, 姿勢, 貼地方式]
DIVE_KF.slip = [[0, 0, 0.98, 0, 0, 'idle', 1], [0.14, 0, 0.95, -0.3, 0, 'slipKick', 1], [0.32, 0, 0.6, -1.0, 0, 'slipKick', 1], [0.48, 0, 0.12, -1.5, 0, 'slipBack', 2], [0.62, 0, 0.16, -1.42, 0, 'slipBounce', 2],
  [1.6, 0, 0.12, -1.5, 0, 'slipBack', 2], [1.9, 0, 0.35, -0.6, 0, 'slipSit', 1], [2.15, 0, 0.42, 0.7, 0, 'getKnee', 1], [2.42, 0, 0.62, 0.35, 0, 'getLunge', 1], [2.7, 0, 0.9, 0.1, 0, 'ready', 1], [9, 0, 0.98, 0, 0, 'ready', 1]];   /* 12-08 使用者：起身要先弓箭步（跟撲救起身一樣 getKnee → getLunge）才站直 */
itSlipMe = function () {
  const v = walk.vel || [0, 0], sp = Math.hypot(v[0], v[1]), dx = sp > 0.3 ? v[0] / sp : -Math.sin(walk.yaw), dz = sp > 0.3 ? v[1] / sp : -Math.cos(walk.yaw), k = Math.max(1.2, sp * 0.8);
  walk.dive = { t: 0, vx: dx * k, vz: dz * k }; walk.bodyYaw = Math.atan2(-dx, -dz); walk.diveDir = 0; walk.diveFish = 'slip'; walk.slipT0 = performance.now();
  walk.slipDown = 2.25;   // 撲救那段 0.45 秒＋躺 2.25 秒＝2.7 秒，跟關鍵格一樣長（05-walk 撲出去結束時接上；以前用 setTimeout，時間不準會提早站起來）
};
{ const prev = itAiSlipStart; itAiSlipStart = function (id) { prev.apply(this, arguments); const st = IT.slip.get(id); if (st) st.pose = 24; }; }
// ---- 電腦用新道具：冰凍彈照水球香蕉的時機丟（prev）；縮小光線＝球正飛往對面時打要接球的人；煙霧彈＝自己這隊在組織進攻時丟
{ const prev = itAiGive; itAiGive = function (id) {
  if (FUN.mode !== 'items') return prev.apply(this, arguments);
  const s = itAi(id); if (s.have.length >= IT_MAX) return; const L = itAiOwner() ? [...IT_AI_KINDS, 'magnet'] : IT_AI_KINDS; s.have.push(L[Math.floor(Math.random() * L.length)]);
}; }
// 電腦用衝刺鞋／彈簧鞋／平底鍋：效果寫在電腦身上（engine/ai.js 的 a.dashT／a.springN、12-match vmBlockTest 的 a.panT）；自己這台在跑電腦才設，伺服器裁判時伺服器 host.mjs 收到房主送的同一則訊息自己設
{ const prev = itRecv; itRecv = function (d, from) {
  const r = prev.apply(this, arguments);
  if (d && FUN.mode === 'items' && VM.host && from === vmMe() && typeof d.by === 'string' && VM.ai.has(d.by) && !d.off) {
    const a = VM.ai.get(d.by);
    if (d.k === 'dash') a.dashT = VM.t + DASH_MS / 1000; else if (d.k === 'spring') a.springN = 1; else if (d.k === 'pan') a.panT = VM.t + PAN_MS / 1000;
  }
  return r;
}; }
// 電腦用磁鐵（12-08）：跟玩家一樣——球吸到胸前、原地打高、算自己碰一下（只有自己這台在跑電腦時）
function itMagAi(id) {
  const a = VM.ai.get(id), bl = VM.ball, team = vmTeamOf(id); if (!a || !a.av || !bl || !bl.m || !bl.v || team < 0) return false;
  const P = a.av.g.position, p = bl.m.position.clone(), dx = p.x - P.x, dz = p.z - P.z, dl = Math.hypot(dx, dz) || 1, s = vmSide(team);
  const H = new THREE.Vector3(P.x + (dx / dl) * 0.45, 1.1 * (IT2.sk.get(id) ?? 1), P.z + (dz / dl) * 0.45);
  const [mx, mz] = vmL(P.x, P.z), [tx, tz] = vmW(clamp(Math.abs(mx) - 0.8, 1.5, 8.5) * s, mz);
  const vy = Math.sqrt(2 * 9.8 * 3.4), Tt = vy / 9.8 + Math.sqrt((2 * (H.y + 3.4 - 1.0)) / 9.8);
  itSend({ k: 'mag', by: id, off: 1, p: itV3(p), h: itV3(H) });
  if (!VM.host) return true;   // 伺服器裁判：伺服器收到這則（房主送、by 電腦）自己把球吸過來打高（server/match/host.mjs），這台只畫動畫
  bl.m.position.copy(H); VM.magNoSim = true; try { vbLaunch(bl, H, new THREE.Vector3((tx - H.x) / Tt, vy, (tz - H.z) / Tt), 'bump', 0.9, false, id); vmOnTouch(bl, id, 'bump'); } finally { VM.magNoSim = false; }
  a.vx = 0; a.vz = 0; a.tx = a.x; a.tz = a.z; return true;
}
{ const prev = itAiTick; itAiTick = function (now) {
  const hide = [];
  if (itOn() && itAiOwner()) {
    if (IT2.aiSpringT) for (const [id, t] of IT2.aiSpringT) if (now > t) { IT2.aiSpringT.delete(id); itSend({ k: 'spring', off: 1, by: id }); }   // 電腦的彈簧鞋：4 秒內沒扣到也收掉（畫面上的彈簧）
    for (const [id, s] of IT.ai) if (IT2_AI_SELF.includes(s.have[0])) hide.push([s, s.have]);
    if (now >= IT2.aiNext) {
      IT2.aiNext = now + 250; const bl = VM.ball, bm = bl && bl.m, P = VM.phase === 'rally' && bm && bl.v ? vbPredict(bm.position, bl.v, 1.0) : null;
      for (const [s] of hide) {
        const id = [...IT.ai].find(([, v]) => v === s)[0], a = VM.ai.get(id), team = vmTeamOf(id), kind = s.have[0];
        const TT = itTouch(); if (!a || !a.av || team < 0 || TT.serve) continue;
        if (['pan', 'dash', 'spring', 'magnet'].includes(kind)) { itAiUse2(id, a, s, team, kind, P, now); continue; }
        if (!P) continue;   // 12-10：對面在傳球時也可以射縮小、丟煙（以前只有自己這隊碰過才用）
        //   12-08 看電腦 6 打 6：同一隊好幾個人同時丟煙、三個人一起射同一個人 → 同一隊 1.5 秒內只用一個；每個時機只擲一次骰（以前每 0.25 秒擲 30%，幾乎一定丟）
        const tt = IT2.aiTeamT || (IT2.aiTeamT = [0, 0]), key = `${id}|${kind}|${TT.team}|${TT.n}|${VM.sc}`;
        if (!IT2.aiTried) IT2.aiTried = new Set(); if (now < tt[team] || IT2.aiTried.has(key)) continue;
        const [blx] = vmL(P.x, P.z), sd = vmSide(team);
        if (kind === 'smoke' && blx * sd > 0.5 && !IT2.smoke) {   // 自己這隊接到對面送來的球、要組織進攻：煙丟到對面網前（場上已經有煙就不丟）
          IT2.aiTried.add(key); if (Math.random() > 0.7) continue;
          s.have.shift(); tt[team] = now + 900; itSmokeThrow(id, team, itHandR(a.av, new THREE.Vector3()) || a.av.g.position.clone().setY(1.95));
        } else if (kind === 'shrink' && blx * sd < -0.5 && P.t > 0.5 && P.t < 2.6) {   // 球飛往對面：射要接球的人（已經被縮小的不射）
          let tgt = null, td = 1e9; for (const oid of VM.team[1 - team] || []) { if ((IT2.small.get(oid) || 0) > now) continue; const h = itHead(oid, IT2_V); if (!h) continue; const d = Math.hypot(h.x - P.x, h.z - P.z); if (d < td) { td = d; tgt = oid; } }
          IT2.aiTried.add(key); if (!tgt || Math.random() > 0.7) continue;
          s.have.shift(); tt[team] = now + 900; itSend({ k: 'zap', by: id, tgt });
        }
      }
    }
    for (const h of hide) { h[0].have = []; }   // prev 不認得這兩種，先藏起來
  }
  try { return prev.apply(this, arguments); } finally { for (const [s, have] of hide) s.have = have; }
}; }
const IT2_AI_SELF = ['shrink', 'smoke', 'pan', 'dash', 'spring', 'magnet'];   // 原本的電腦道具程式（只會丟水球、香蕉）不認得的，由這裡處理
//   平底鍋：對面在組織進攻（碰了 1～2 下）、自己在網前 → 舉鍋等著攔
//   衝刺鞋：球要落在自己這邊、自己是隊上離落點最近的、還差 2.5 m 以上 → 穿上去追
//   彈簧鞋：自己這隊碰了 2 下（舉球了）、球往自己這邊來、自己在前排 → 穿上去扣
//   磁鐵：隊友第一下接噴（或攔網碰手）球要飛出場、離自己 MAG_R 內 → 吸過來打高
function itAiUse2(id, a, s, team, kind, P, now) {
  const T = itTouch(), tt = IT2.aiTeamT || (IT2.aiTeamT = [0, 0]), key = `${id}|${kind}|${T.team}|${T.n}|${VM.sc}`; if (!IT2.aiTried) IT2.aiTried = new Set();
  if (now < tt[team] || IT2.aiTried.has(key)) return;
  const sd = vmSide(team), pos = a.av.g.position, [ax] = vmL(pos.x, pos.z); let go = false, rate = 0.8;   /* 12-10 使用者：電腦丟道具太少 → 機率 0.55→0.8、同隊間隔 1.5→0.9 秒 */
  if (kind === 'pan') go = T.team === 1 - team && T.n >= 1 && Math.abs(ax) < 3 && !(IT.pans.get(id) > now);
  else if (kind === 'dash') { if (P && P.t > 0.3 && P.t < 2.2) { const [blx] = vmL(P.x, P.z); if (blx * sd > 0) { let best = null, bd = 1e9; for (const m of VM.team[team] || []) { const h = itHead(m, IT2_V); if (!h) continue; const dd = Math.hypot(h.x - P.x, h.z - P.z); if (dd < bd) { bd = dd; best = m; } } go = best === id && bd > 1.0; rate = 0.75; } } }
  else if (kind === 'spring') { if (T.team === team && T.n === 2 && Math.abs(ax) < 3.5 && P) { go = Math.hypot(P.x - pos.x, P.z - pos.z) < 3; rate = 0.75; } }
  else if (kind === 'magnet') {
    const bm = VM.ball && VM.ball.m; if (!itAiOwner() || !bm || !P) return;
    const [plx, plz] = vmL(P.x, P.z), [blx] = vmL(bm.position.x, bm.position.z), near = blx * sd > 0.3 && bm.position.y > 0.4 && bm.position.y < 6 && Math.hypot(bm.position.x - pos.x, bm.position.z - pos.z) < MAG_R;
    if (!near) return;
    if (T.team === team && T.n >= 1 && T.last !== id) go = Math.abs(plx) > 9.3 || Math.abs(plz) > 4.8 || plx * sd < 0;   // 自己人接壞了：要出界／飛回對面
    else if (T.team !== team && plx * sd > 0 && Math.abs(plz) < 4.6 && P.t < 1.2) {   // 對面打過來、快落地、自己隊沒人追得到
      let bd = 1e9; for (const m of VM.team[team] || []) { const h = itHead(m, IT2_V); if (h) bd = Math.min(bd, Math.hypot(h.x - P.x, h.z - P.z)); } go = bd > 1.8;
    }
    rate = 0.8;
  }
  if (!go) return; IT2.aiTried.add(key); if (Math.random() > rate) return;
  if (kind === 'magnet') { if (!itMagAi(id)) return; s.have.shift(); tt[team] = now + 900; return; }
  s.have.shift(); tt[team] = now + 900; itSend({ k: kind, by: id });
  if (kind === 'spring') (IT2.aiSpringT || (IT2.aiSpringT = new Map())).set(id, now + 4000);
}
// ---- 水球（12-08 使用者）：被噴到＝整個螢幕都糊，然後慢慢變清楚（不再只糊幾塊）
{ const prev = itWet; itWet = function () {
  prev.apply(this, arguments); const el = document.getElementById('fun-wet'); if (!el) return;
  el.style.maskImage = el.style.webkitMaskImage = 'none'; el.style.background = 'rgba(220,238,255,.22)'; IT2.wet0 = performance.now(); itWetTick(IT2.wet0);
}; }
function itMagFlashTick(now) {   // 磁力手套吸到時畫面邊緣的紅光：0.6 秒淡掉
  if (!IT2.magFlash) return; const f = document.getElementById('fun-mag'), a = 1 - (now - IT2.magFlash) / 600;
  if (!f || a <= 0) { if (f) f.hidden = true; IT2.magFlash = 0; return; } f.style.opacity = a.toFixed(3);
}
function itWetTick(now) {
  if (!IT2.wet0) return; const el = document.getElementById('fun-wet'), u = (now - IT2.wet0) / WET_MS;
  if (!el || u >= 1 || el.style.opacity === '0') { IT2.wet0 = 0; return; }
  const k = Math.pow(1 - u, 1.4), f = `blur(${(24 * k).toFixed(1)}px) saturate(${(1 + 0.2 * k).toFixed(2)}) brightness(${(1 + 0.08 * k).toFixed(3)})`;   // 一開始 24px 幾乎看不見，越來越清楚
  el.style.backdropFilter = el.style.webkitBackdropFilter = f; el.style.background = `rgba(220,238,255,${(0.22 * k).toFixed(3)})`;
}
// ---- 死球、開關道具模式：全部清掉
function it2Clear() {
  IT2.roll = null; IT2.q = false; itMagHeldGone(); IT2.magVis = null;
  for (const id of [...IT2.ice.keys()]) itIceGone(id); itSmokeGone();
  for (const k of ['small', 'dash', 'spring', 'mag', 'sk', 'foot']) IT2[k].clear(); if (IT2.aiTried) IT2.aiTried.clear();
  for (const m of IT2.vis.values()) scene.remove(m); IT2.vis.clear();
  Object.assign(IT2.me, { dash: 0, spring: false, mag: 0, small: 0 }); IT2.iceV = null;
  if (IT2.reach0) { Object.assign(VB_REACH, IT2.reach0); IT2.reach0 = null; } it2Unscale();
}
{ const prev = itNewRally; itNewRally = function () { it2Clear(); return prev.apply(this, arguments); }; }
{ const prev = funItems; funItems = function () { it2Clear(); walk.shrink = 0; return prev.apply(this, arguments); }; }
// ---- 每格
function it2Tick() {
  if (!walk.dive) walk.slipDown = 0;   // 滑倒被打斷（換球等）：下一次撲救不要躺那麼久
  if (IT2.f === frameNo) return; IT2.f = frameNo; if (FUN.mode !== 'items') { if (walk.shrink) walk.shrink = 0; return; }
  const now = performance.now(), dt = Math.min(0.05, IT2.t ? (now - IT2.t) / 1000 : 0); IT2.t = now;
  itIceTick(now); itWetTick(now); itMagFlashTick(now); itSmokeTick(now, dt); itRollTick(now); itSmallMe(now, dt); itVis2(now, dt); itFxTick2(dt);
}
{ const prev = itHud; itHud = function (now) {   // 道具欄旁邊：自己身上正在生效的（衝刺鞋、彈簧鞋、磁力手套、被縮小）
  prev.apply(this, arguments); const el = IT.el; if (!el || el.hidden) return;
  let x = el.querySelector('.fi-x'); if (!x) { x = document.createElement('span'); x.className = 'fi-x'; x.style.cssText = 'display:flex;gap:6px'; el.append(x); IT2.hs = null; }
  const m = IT2.me, sig = [m.dash > now, m.spring, m.mag > now, m.small > now].join(); if (sig === IT2.hs) return; IT2.hs = sig;
  x.innerHTML = (m.dash > now ? `<span class="fi-act">${IT_ICON.dash}</span>` : '') + (m.spring ? `<span class="fi-act">${IT_ICON.spring}</span>` : '') + (m.mag > now ? `<span class="fi-act">${IT_ICON.magnet}</span>` : '') + (m.small > now ? `<span class="fi-act">${IT_ICON.shrink}</span>` : '');
}; }
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); try { it2Tick(); it2Scale(); itMagVisTick(performance.now()); } catch (e) { if (IT.dbg) console.error(e); } }; }
{ const prev = scene.onAfterRender; scene.onAfterRender = function (...a) { if (prev) prev.apply(this, a); it2Unscale(); if (IT2.magOrig) { const b = VM.ball && VM.ball.m; if (b) { b.position.copy(IT2.magOrig); b.updateMatrixWorld(true); } IT2.magOrig = null; } }; }
// ---- 拉霸骰道具（2026-12-08 使用者：不要去拿箱子；死球後每個人的道具欄變問號箱，發球拋球那一下開始用拉霸轉，轉出來的道具只能用一次）
//   itNewRally（比分一變）→ IT2.q＝等著轉（道具欄畫問號箱）；拋球（自己／連線的人正在拋、電腦把球拋高）或球已經發出去 → 轉 ROLL_MS
//   轉輪往下捲、越轉越慢，每過一格「喀」一聲，停下「叮」一聲才真的拿到；轉的時候不能用。電腦照舊死球就直接拿（itAiGive），反正它們發球後才會用
const ROLL_MS = 1600;
function itRollStart() {
  const kind = IT2.force || IT_KINDS[Math.floor(Math.random() * IT_KINDS.length)]; IT2.force = null; IT2.q = false;   /* force：錄示範影片指定骰到什麼 */
  const reel = []; for (let i = 0, n = 16 + Math.floor(Math.random() * 4); i < n; i++) { let k; do k = IT_KINDS[Math.floor(Math.random() * IT_KINDS.length)]; while (k === reel[i - 1]); reel.push(k); }
  if (reel[reel.length - 1] === kind) reel.pop(); reel.push(kind);
  IT2.roll = { t0: performance.now(), kind, reel, i: 0, pos: 0 };
}
function itTossed() {   // 這一球已經拋起來（或發出去）了嗎
  if (VM.phase === 'rally') return true; if (VM.phase !== 'serve') return false;
  if (walk.serve || walk.jserve) return true;
  for (const q of NET.peers.values()) if (q && q.tossing) return true;
  return balls.some((b) => b.m.position.y > 2.2);
}
function itRollTick(now) {
  if (IT2.q && !IT2.roll && itOn() && itMyTeam() >= 0 && !RP.on && itTossed()) itRollStart();
  const r = IT2.roll; if (!r) return; const t = now - r.t0;
  if (t >= ROLL_MS) { IT2.roll = null; if (IT.have.length < IT_MAX) IT.have.push(r.kind); IT.sig = ''; IT2.popT = now; itSfx('ding', null); return; }
  const u = t / ROLL_MS; r.pos = (1 - Math.pow(1 - u, 3)) * (r.reel.length - 1);   // 先快後慢停在最後一格
  const i = Math.floor(r.pos + 0.5); if (i !== r.i) { r.i = i; itSfx('tick', null); }
}
{ const prev = itGive; itGive = function () { if (FUN.mode === 'items' && itOn()) return; return prev.apply(this, arguments); }; }   // 真人改成拉霸轉出來才拿到
{ const prev = itNewRally; itNewRally = function () { const r = prev.apply(this, arguments); IT2.roll = null; IT2.q = itOn() && itMyTeam() >= 0; IT.sig = ''; return r; }; }
{ const prev = itSynth; itSynth = function (ac, out, t, kind) {
  if (kind === 'tick') itTone(ac, out, t, 'square', 1500, 1300, 0.03, 0.05);   // 轉輪一格「喀」
  else if (kind === 'ding') { itTone(ac, out, t, 'sine', 1320, 1320, 0.5, 0.22); itTone(ac, out, t + 0.07, 'sine', 1980, 1980, 0.5, 0.16); itTone(ac, out, t, 'triangle', 660, 660, 0.3, 0.08); }   // 轉到「叮～」
  else return prev.apply(this, arguments);
}; }
// 道具欄：等著轉＝橘色問號箱；轉的時候＝拉霸轉輪（圖示由上往下捲、外框發光）；停下來彈一下
{ const st = document.createElement('style'); st.textContent = '#fun-items .fi-slot.q{background:linear-gradient(135deg,#FFE066,#FF9F1C 50%,#FF5E3A);box-shadow:0 0 0 2px #FFF6D0,0 0 10px rgba(255,160,40,.7);font:900 30px/1 "Arial Black",Arial,sans-serif;color:#fff;-webkit-text-stroke:1.5px #3A1A00;opacity:1}#fun-items .fi-slot.roll{overflow:hidden;box-shadow:0 0 0 3px #FFB020,0 0 22px #FFB020}#fun-items .fi-reel{position:absolute;left:0;top:0;width:100%;will-change:transform}#fun-items .fi-reel i{display:grid;place-items:center;font-style:normal}#fun-items .fi-slot.roll:after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(10,18,30,.75),rgba(10,18,30,0) 30%,rgba(10,18,30,0) 70%,rgba(10,18,30,.75));pointer-events:none}#fun-items .fi-slot.pop{animation:fiPop .35s ease-out}@keyframes fiPop{0%{transform:scale(1.6)}60%{transform:scale(.9)}100%{transform:scale(1)}}'; document.head.append(st); }
{ const prev = itHud; itHud = function (now) {
  prev.apply(this, arguments); const el = IT.el; if (!el || el.hidden) return; const s = el.querySelector('.fi-slot'); if (!s) return;
  const r = IT2.roll, q = !r && IT2.q && !IT.have.length;
  if (r) {
    const H = s.clientHeight || 48;
    if (s.dataset.r !== String(r.t0)) { s.dataset.r = String(r.t0); s.classList.remove('q', 'empty'); s.classList.add('roll'); s.innerHTML = '<div class="fi-reel">' + r.reel.map((k) => `<i style="height:${H}px">${IT_ICON[k] || '?'}</i>`).join('') + '</div>'; }
    const rl = s.firstElementChild; if (rl) rl.style.transform = `translateY(${(-r.pos * H).toFixed(1)}px)`;
  } else if (s.classList.contains('roll')) { s.classList.remove('roll'); delete s.dataset.r; IT.sig = ''; }
  else if (q) { if (!s.classList.contains('q')) { s.classList.add('q'); s.classList.remove('empty'); s.textContent = '?'; } }
  else if (s.classList.contains('q')) { s.classList.remove('q'); IT.sig = ''; }
  if (IT2.popT && now - IT2.popT < 30 && !s.classList.contains('pop')) { s.classList.add('pop'); setTimeout(() => s.classList.remove('pop'), 400); }
}; }
if (window.__funIT) Object.assign(window.__funIT, { IT2, give: (k) => { IT.have = [k]; IT.sig = ''; }, itSmokeBreak, fun: (m) => funModeChanged({ flow: { phase: 'playing' }, fun: m }), FUN: () => FUN, VM: () => VM, recv: (d, f) => itRecv(d, f), use: () => itUse(), frame: () => frameNo, TP: () => TP, roll: (k) => { IT2.force = k || null; itRollStart(); }, vmW: (x, z) => vmW(x, z), vmL: (x, z) => vmL(x, z), side: (t) => vmSide(t), aim: () => itAimTarget(IT.hold), thr: () => itThrow(), panBlock: () => itPanBlock(), itSynthW: (...a) => itSynth(...a), newRally: () => itNewRally(), POSE: () => POSE, fists: () => { const a = new THREE.Vector3(), b = new THREE.Vector3(); if (!itFpFists(a, b)) return null; camera.updateMatrixWorld(); return [camera.worldToLocal(a).toArray().map((v) => +v.toFixed(3)), camera.worldToLocal(b).toArray().map((v) => +v.toFixed(3))]; } });   /* 本機測試用 */
