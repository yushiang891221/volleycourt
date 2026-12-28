// ---- 比賽氣氛音效（2026-12-06 使用者選 1／2／4／5）：觀眾反應、哨音種類＋記分板＋賽末點提示、死球時間 DJ 音樂、練習模式 lo-fi（音樂 12-06 改成真實曲子）
//   全部在自己電腦用 WebAudio 合成（不下載音檔、不多傳任何連線訊息）：只靠現有的發球哨、得分事件、碰球聲觸發
//   音量：主音量 ×「觀眾與環境」（觀眾、記分板）或 ×「音樂」（DJ、緊張鼓點、lo-fi），在設定的音效分頁調
const AMB = { ac: null, out: null, mus: null, B: {}, P: {}, match: false, lofi: null, dj: null, djEnd: 0, clapT: 0, rally: 0, lastSpk: 0, wowT: 0, oohN: 0, swapSet: -1 };
function ambPct(v) { return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100; }
function ambApplyVol() {
  if (!AMB.ac) return;
  const p = VBSettings.values, on = !p.mute && !document.hidden, t = AMB.ac.currentTime;   // 切到別的分頁：循環的底噪、音樂先關掉
  for (const g of [AMB.out, AMB.crowd]) g.gain.setTargetAtTime(on ? ambPct(p.volume) * ambPct(p.crowd) : 0, t, 0.08);
  AMB.mus.gain.setTargetAtTime(on ? 0.55 * ambPct(p.volume) * ambPct(p.music) : 0, t, 0.08);
}
function ambInit() {
  if (AMB.ac || LOBBY_MODE) return;
  try {
    const ac = SFX.ctx; if (!ac) return;
    AMB.out = ac.createGain(); AMB.mus = ac.createGain(); AMB.crowd = ac.createGain(); AMB.out.gain.value = AMB.mus.gain.value = AMB.crowd.gain.value = 0;
    // 音樂、場地的聲音（海浪、海鷗）先經過 AMB.dull 再到喇叭：來回越長越悶（ambTense）；觀眾、記分板走 AMB.crowd，不受影響
    const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = ac.sampleRate / 2; AMB.dull = { f, g, lv: 0 }; f.connect(g).connect(ac.destination);
    AMB.out.connect(f); AMB.mus.connect(f); AMB.crowd.connect(ac.destination); AMB.ac = ac; ambApplyVol();
    addEventListener('vb-settings-change', ambApplyVol); document.addEventListener('visibilitychange', ambApplyVol);
  } catch (e) { AMB.ac = null; }
}
function ambRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ambMidi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// 離線合成一段聲音。loop：'fold'＝尾巴（殘響、餘音）疊回開頭（音樂）；'xfade'＝頭尾交叉淡化（連續的底噪、人聲）
// 12-13 開局卡頓：以前一開賽才連續合成 8 段聲音，手機前 1.5 秒有好幾個大停頓 → 進球館（選位時）就開始做，人聲、掌聲分小段做，比賽來回中不做；殘響同一種只算一次
/* 12-15 開局卡頓紀錄：兩次休息之間一口氣算了多久（AMB_T＝上次休息完的時間） */
let AMB_T = 0;
const ambRest = (ms = 10) => { if (AMB_T) globalThis.vbPerfJob?.('聲音', performance.now() - AMB_T); AMB_T = 0; return new Promise((r) => setTimeout(() => { AMB_T = performance.now(); r(); }, ms)); }, AMB_IR = {};
// 12-29 正式站開局停頓：聲音一口氣做 40 毫秒以上（安卓最多），每次少畫 2～3 張 → 以前每 3～4 個人聲才休息一次，不管花了多久；改成做超過 6 毫秒就先讓畫面畫（做出來的聲音一模一樣）
const ambBusy = () => RP.on || VM.on && VM.phase === 'rally', ambHold = async () => { do await ambRest(ambBusy() ? 100 : 10); while (ambBusy()); };   // 做到一半開始來回了：停著，死球再接著做
const ambPace = () => performance.now() - AMB_T > (VM.on ? 6 : 14) ? ambHold() : null;   // 還沒開打（選位、載入）放寬一點，早點做好
// 球館殘響：跟擊球聲的 sfxIR 同一個算法，分小段做
async function ambIR(ac, rt) {
  const sr = ac.sampleRate, len = Math.floor(sr * rt), b = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0;
    for (let i = 0; i < len; i++) { if (i % 4096 === 0) await ambPace(); const t = i / sr, a = 0.85 - 0.72 * Math.min(1, t / rt); y += a * ((fxRandom() * 2 - 1) - y); d[i] = y * Math.pow(10, (-3 * t) / rt) * (t < 0.012 ? t / 0.012 : 1); }
    for (const [ms, g] of [[11, 0.5], [19, 0.35], [27, 0.3], [38, 0.22], [52, 0.18]]) { const k = Math.floor((ms + ch * 3) * sr / 1000); if (k < len) d[k] += g * (ch ? -1 : 1); }
  }
  return b;
}
async function ambIdle() { AMB_T = 0; await ambRest(VM.on ? 300 : 60); while (ambBusy()) await ambRest(250); }
async function ambRender(def) {
  const { sec, tail = 0, ch = 2, sr = 24000, verb = 0, rt = 1.8, seed = 1, peak = 0.9, loop = '', lp = 0, noiseSec = 2 } = def;
  const L = Math.round(sr * sec), T = Math.round(sr * tail), oc = new OfflineAudioContext(ch, L + T, sr), R = ambRng(seed);
  const nb = oc.createBuffer(1, Math.round(sr * noiseSec), sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) { if (i % 8192 === 0) await ambPace(); nd[i] = R() * 2 - 1; }
  await ambPace();
  let dest = oc.destination; if (lp) { const f = oc.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.5; f.connect(dest); dest = f; }
  const inp = oc.createGain(); inp.connect(dest);
  if (verb) { const cv = oc.createConvolver(), g = oc.createGain(); const ir = AMB_IR[rt + '|' + sr] ||= await ambIR(oc, rt); await ambHold(); cv.buffer = ir; await ambRest(); /* 這一下瀏覽器自己要算一陣子、切不開 → 前後都讓畫面先畫 */ g.gain.value = verb; inp.connect(g).connect(cv).connect(dest); }
  const X = ambKit(oc, inp, R, nb, ch);
  await ambHold(); await def.build(X, sec); await ambHold();
  AMB_T = 0; const buf = await oc.startRendering(); AMB_T = performance.now(); const out = AMB.ac.createBuffer(ch, L, sr);
  let pk = 0;
  for (let c = 0; c < ch; c++) {
    const d = buf.getChannelData(c), o = out.getChannelData(c); o.set(d.subarray(0, L));
    if (loop === 'fold') for (let i = L; i < d.length; i++) o[i - L] += d[i];
    else if (loop === 'xfade') for (let i = 0; i < T && i < L; i++) { const k = i / T; o[i] = o[i] * Math.sqrt(k) + d[L + i] * Math.sqrt(1 - k); }
    await ambPace(); for (const x of o) pk = Math.max(pk, Math.abs(x));
    await ambPace();
  }
  const k = peak / (pk || 1); for (let c = 0; c < ch; c++) { const o = out.getChannelData(c); for (let i = 0; i < o.length; i++) o[i] *= k; await ambPace(); }
  globalThis.vbPerfJob?.('聲音', performance.now() - AMB_T); AMB_T = 0;
  return out;
}
// 合成用的小工具：人聲（鋸齒波過兩個母音共振峰）、拍手、鼓、貝斯、和弦
function ambKit(oc, inp, R, nb, ch) {
  const X = { oc, R };
  X.out = (node, p) => { if (p && ch === 2 && oc.createStereoPanner) { const pn = oc.createStereoPanner(); pn.pan.value = p; node.connect(pn).connect(inp); } else node.connect(inp); };
  X.noise = (at, stop) => { const s = oc.createBufferSource(); s.buffer = nb; s.loop = true; s.start(at, R() * (nb.duration - 0.2)); s.stop(stop); return s; };
  X.env = (g, at, amp, att, hold, rel) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + att); g.gain.setValueAtTime(amp, at + att + hold); g.gain.linearRampToValueAtTime(0, at + att + hold + rel); };
  // 一個人的聲音：f0 基頻、F 共振峰、g＝音高變化 [開始, 35% 時, 結束] 倍數
  X.voice = (v) => {
    const o = oc.createOscillator(), lfo = oc.createOscillator(), lg = oc.createGain(), mix = oc.createGain(), e = oc.createGain(), end = v.at + v.dur;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(v.f0 * v.g[0], v.at); o.frequency.linearRampToValueAtTime(v.f0 * v.g[1], v.at + v.dur * 0.35); o.frequency.linearRampToValueAtTime(v.f0 * v.g[2], end);
    lfo.frequency.value = 4.5 + R() * 2.5; lg.gain.value = v.f0 * 0.022; lfo.connect(lg).connect(o.frequency);
    for (const [f, q, g] of [[v.F[0], 5, 1], [v.F[1], 7, 0.55], [2700 + R() * 400, 9, 0.16]]) { const bp = oc.createBiquadFilter(), gg = oc.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; gg.gain.value = g; o.connect(bp).connect(gg).connect(mix); }
    const att = Math.min(v.att, v.dur * 0.4), rel = Math.min(v.rel, v.dur - att - 0.01);
    X.env(e, v.at, v.amp, att, Math.max(0, v.dur - att - rel), rel); mix.connect(e); X.out(e, v.pan);
    o.start(v.at); lfo.start(v.at); o.stop(end + 0.05); lfo.stop(end + 0.05);
  };
  // 一群人一起喊：vowel＝[F1, F2]、glide＝音高走向、spread＝大家開口的時間差
  X.crowd = async (o) => {
    for (let i = 0; i < o.n; i++) {
      if (i) await ambPace();
      const at = (o.at || 0) + R() * o.spread, f0 = o.lo + R() * (o.hi - o.lo), dur = o.len * (0.7 + R() * 0.5);
      X.voice({ at, dur, f0, F: [o.vowel[0] * (0.88 + R() * 0.24), o.vowel[1] * (0.88 + R() * 0.24)], g: o.glide.map((x) => x * (0.97 + R() * 0.06)), amp: o.amp * (0.45 + R() * 0.55), pan: R() * 1.6 - 0.8, att: o.att, rel: o.rel });
      if (R() < 0.5) { const s = X.noise(at, at + dur + 0.1), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 1500 + R() * 1500; f.Q.value = 1; X.env(g, at, o.amp * 0.12, 0.08, Math.max(0, dur - 0.5), 0.4); s.connect(f).connect(g); X.out(g, R() * 1.4 - 0.7); }   // 喊的氣音
    }
  };
  X.clap = (at, amp, p) => {
    const s = X.noise(at, at + 0.12), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 900 + R() * 1600; f.Q.value = 0.9 + R() * 0.8;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.001); g.gain.setTargetAtTime(0, at + 0.001, 0.006 + R() * 0.01); s.connect(f).connect(g); X.out(g, p);
  };
  X.applause = async (at, len, n, amp) => {
    for (let i = 0; i < n; i++) {
      const rate = 3.2 + R() * 2.2, p = R() * 1.6 - 0.8, a0 = amp * (0.4 + R() * 0.6); let t = at + R() * 0.35;
      while (t < at + len) { const k = (t - at) / len, env = k < 0.12 ? k / 0.12 : 1 - Math.pow((k - 0.12) / 0.88, 1.4); X.clap(t, a0 * Math.max(0, env), p); await ambPace(); t += (1 / rate) * (0.85 + R() * 0.3); }
    }
  };
  // ---- 鼓組、樂器（音樂用）
  X.kick = (at, amp = 1, lo = 46) => {
    const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(lo, at + 0.11);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.002); g.gain.setTargetAtTime(0, at + 0.03, 0.09); o.connect(g); X.out(g, 0); o.start(at); o.stop(at + 0.6);
  };
  X.snare = (at, amp = 0.6, fc = 1900, tau = 0.06) => {
    const s = X.noise(at, at + 0.4), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = fc; f.Q.value = 0.7;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.001); g.gain.setTargetAtTime(0, at + 0.002, tau); s.connect(f).connect(g); X.out(g, 0);
    const o = oc.createOscillator(), og = oc.createGain(); o.type = 'triangle'; o.frequency.value = 185; og.gain.setValueAtTime(amp * 0.5, at); og.gain.setTargetAtTime(0, at, 0.04); o.connect(og); X.out(og, 0); o.start(at); o.stop(at + 0.3);
  };
  X.clapD = (at, amp = 0.6) => { for (let i = 0; i < 3; i++) X.snare(at + i * 0.011, amp * (i === 2 ? 1 : 0.5), 1300, i === 2 ? 0.05 : 0.006); };
  X.hat = (at, amp = 0.2, open = false, p = 0) => {
    const s = X.noise(at, at + 0.3), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.001); g.gain.setTargetAtTime(0, at + 0.002, open ? 0.07 : 0.014); s.connect(f).connect(g); X.out(g, p);
  };
  X.bass = (at, dur, n, amp = 0.5, cut = 420, type = 'sawtooth') => {
    const o = oc.createOscillator(), f = oc.createBiquadFilter(), g = oc.createGain(); o.type = type; o.frequency.value = ambMidi(n); f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(cut * 2.2, at); f.frequency.exponentialRampToValueAtTime(cut, at + Math.min(0.15, dur)); X.env(g, at, amp, 0.005, Math.max(0, dur - 0.05), 0.04); o.connect(f).connect(g); X.out(g, 0); o.start(at); o.stop(at + dur + 0.05);
  };
  // 和弦短打（每個音兩個稍微走音的鋸齒波）；brass＝濾波器慢慢打開，像銅管
  X.stab = (at, dur, notes, amp = 0.2, cut = 2400, brass = false, p = 0) => {
    const f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'lowpass'; f.Q.value = 1.2;
    if (brass) { f.frequency.setValueAtTime(500, at); f.frequency.linearRampToValueAtTime(cut, at + 0.06); f.frequency.linearRampToValueAtTime(cut * 0.6, at + dur); } else f.frequency.value = cut;
    X.env(g, at, amp, brass ? 0.025 : 0.004, Math.max(0, dur - 0.06), 0.05); f.connect(g); X.out(g, p);
    for (const n of notes) for (const d of [-7, 7]) { const o = oc.createOscillator(); o.type = 'sawtooth'; o.frequency.value = ambMidi(n); o.detune.value = d; o.connect(f); o.start(at); o.stop(at + dur + 0.1); }
  };
  X.pad = (at, dur, notes, amp = 0.08, cut = 900) => {
    const f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'lowpass'; f.frequency.value = cut; X.env(g, at, amp, dur * 0.3, dur * 0.4, dur * 0.3); f.connect(g); X.out(g, 0);
    for (const n of notes) for (const d of [-9, 9]) { const o = oc.createOscillator(); o.type = 'sawtooth'; o.frequency.value = ambMidi(n); o.detune.value = d; o.connect(f); o.start(at); o.stop(at + dur + 0.05); }
  };
  // 電鋼琴（lo-fi）：正弦波＋一點二倍音、慢慢衰減、輕輕顫動
  X.ep = (at, dur, notes, amp = 0.1) => {
    const g = oc.createGain(), trem = oc.createOscillator(), tg = oc.createGain(); trem.frequency.value = 4.2; tg.gain.value = amp * 0.15; trem.connect(tg).connect(g.gain);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.008); g.gain.setTargetAtTime(amp * 0.35, at + 0.01, 0.5); g.gain.setTargetAtTime(0, at + dur, 0.2); X.out(g, 0); trem.start(at); trem.stop(at + dur + 1);
    for (const n of notes) for (const [m, a] of [[1, 1], [2, 0.22], [3, 0.06]]) { const o = oc.createOscillator(), og = oc.createGain(); o.frequency.value = ambMidi(n) * m; o.detune.value = (R() - 0.5) * 8; og.gain.value = a / notes.length; o.connect(og).connect(g); o.start(at + R() * 0.012); o.stop(at + dur + 1); }
  };
  return X;
}
// 每一種聲音的做法（第一次要用才合成，之後留著）
const AMB_DEF = {
  // 攔網直接得分：播報員喊「Monster block!」（2026-12-06 使用者選第二版 3 號：Piper 語音 en_US-bryce-medium〔公有領域〕、音調降一點、只有很短的空間感（第一版回音太重、ck 像念兩次））
  monsterBlock: { file: 'assets/sfx/announce-monster-block-2.mp3' },
  // 2026-12-06 使用者：觀眾交談、球館底噪不要（太吵太假）→ 拿掉；其他先留
  // 得分歡呼：「耶～」一起喊、音高先往上
  cheer: { sec: 2.6, tail: 1.2, ch: 2, verb: 0.9, rt: 2.0, lp: 4500, peak: 0.7, seed: 11, async build(X) {
    await X.crowd({ n: 18, at: 0.02, spread: 0.25, lo: 170, hi: 380, len: 1.5, vowel: [730, 1150], glide: [0.9, 1.12, 0.95], amp: 0.06, att: 0.12, rel: 0.5 });
  } },
  cheerBig: { sec: 3.4, tail: 1.4, ch: 2, verb: 1.0, rt: 2.2, lp: 4800, peak: 0.85, seed: 13, async build(X) {
    await X.crowd({ n: 40, at: 0.02, spread: 0.2, lo: 160, hi: 420, len: 2.2, vowel: [740, 1180], glide: [0.88, 1.18, 1.0], amp: 0.05, att: 0.1, rel: 0.7 });
    await X.crowd({ n: 10, at: 0.9, spread: 0.6, lo: 220, hi: 450, len: 0.9, vowel: [600, 1700], glide: [1, 1.1, 0.9], amp: 0.04, att: 0.06, rel: 0.3 });
  } },
  applause: { sec: 3.2, tail: 1, ch: 2, verb: 0.5, rt: 1.6, peak: 0.6, seed: 17, async build(X) { await X.applause(0, 3.0, 28, 0.25); } },
  // 失誤：「唉～」音高往下掉
  aww: { sec: 2.0, tail: 1, ch: 2, verb: 0.9, rt: 2.0, lp: 3000, peak: 0.6, seed: 19, async build(X) {
    await X.crowd({ n: 24, at: 0.02, spread: 0.2, lo: 150, hi: 320, len: 1.4, vowel: [570, 860], glide: [1.08, 1.0, 0.72], amp: 0.05, att: 0.1, rel: 0.6 });
  } },
  // 長回合：「喔～」慢慢變大
  ooh: { sec: 2.2, tail: 1, ch: 2, verb: 1.0, rt: 2.0, lp: 2500, peak: 0.5, seed: 23, async build(X) {
    await X.crowd({ n: 22, at: 0.02, spread: 0.3, lo: 140, hi: 330, len: 1.8, vowel: [320, 870], glide: [0.92, 1.1, 1.05], amp: 0.05, att: 0.6, rel: 0.6 });
  } },
  // 漂亮救球：短促的「哇！」
  wow: { sec: 1.4, tail: 1, ch: 2, verb: 0.9, rt: 2.0, lp: 3500, peak: 0.55, seed: 29, async build(X) {
    await X.crowd({ n: 20, at: 0.02, spread: 0.15, lo: 170, hi: 400, len: 0.75, vowel: [700, 1200], glide: [0.85, 1.2, 1.0], amp: 0.06, att: 0.05, rel: 0.35 });
  } },
  // 賽末點全場一起拍的一下
  clapU: { sec: 0.35, tail: 0.6, ch: 2, verb: 0.6, rt: 1.6, peak: 0.6, seed: 31, async build(X) { for (let i = 0; i < 26; i++) { await ambPace(); X.clap(0.01 + X.R() * 0.035, 0.3 * (0.5 + X.R() * 0.5), X.R() * 1.6 - 0.8); } } },
  // 賽末點／Deuce 提示：低沉的「咚」
  boom: { sec: 1.6, tail: 1.4, ch: 2, verb: 0.7, rt: 2.4, peak: 0.8, seed: 37, build(X) {
    const { oc } = X, o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(80, 0); o.frequency.exponentialRampToValueAtTime(36, 1.2); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, 0.01); g.gain.setTargetAtTime(0, 0.05, 0.4); o.connect(g); X.out(g, 0); o.start(0); o.stop(1.6);
    X.snare(0, 0.3, 300, 0.12);
  } },
  // 記分板翻分數的「嗶」
  beep: { sec: 0.35, ch: 1, peak: 0.35, seed: 41, build(X) {
    const { oc } = X;
    for (const [at, f] of [[0, 1760], [0.1, 2093]]) { const o = oc.createOscillator(), lp = oc.createBiquadFilter(), g = oc.createGain(); o.type = 'square'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 3500; X.env(g, at, 0.3, 0.004, 0.06, 0.02); o.connect(lp).connect(g); X.out(g, 0); o.start(at); o.stop(at + 0.1); }
  } },
  // 換場的電子喇叭
  horn: { sec: 1.0, tail: 1, ch: 2, verb: 0.5, rt: 2.0, peak: 0.5, seed: 43, build(X) { X.stab(0, 0.85, [46, 53, 58], 0.3, 1800, true); } },
};
const AMB_CROWD = ['applause', 'aww', 'beep', 'wow', 'ooh', 'boom', 'clapU', 'horn'];
// 音樂（2026-12-06 使用者：合成的音樂不好聽 → 換成使用者在 Pixabay 挑的兩首，Pixabay 授權，兩首都有 YouTube Content ID）
//   DJ：ikoliks〈Uplifting Action Sport Energetic Rock〉；練習：ZephiraMusic〈Chill Lofi〉。整首很長，用 <audio> 邊下邊播（不解碼成整段）
const AMB_MUSIC = { dj: ['assets/bgm/match-dj-rock.mp3'], lofi: ['assets/bgm/practice-lofi.mp3'] };
// 播一首音樂（接到音樂音量）：from＝隨機從整首前面多少比例的地方開始（DJ 每次放不同段）
// 戴耳機（七天任務第 1 天禮物）：練習的背景音樂換成那個顏色的歌（只有自己聽得到）；vb.phones＝1～6，順序跟 avatar-real.js 的 PHONE_COLORS 一樣
// 比賽 DJ 每個顏色另外一首比較快的（12-07 使用者選好：白 Piano House、藍 Acid Jazz Groove、黑 Disco Funk Rock、粉 Kawaii Friends、綠 Upbeat Energetic Indie Rock、紫 Synthwave Driving）
const AMB_PHONES = ['white', 'blue', 'black', 'pink', 'green', 'purple'], AMB_PHONES_DJ = true;
function ambPhonesTrack(kind) {
  let n = 0; try { n = +localStorage.getItem('vb.phones') || 0; } catch (e) { /* 不能用本機儲存就當沒戴 */ }
  if (!(n >= 1 && n <= AMB_PHONES.length)) return null;
  if (kind === 'dj') return AMB_PHONES_DJ ? `assets/bgm/phones-dj-${AMB_PHONES[n - 1]}.mp3` : null;
  return `assets/bgm/phones-${AMB_PHONES[n - 1]}.mp3`;
}
// 12-07 省流量：DJ 每得一分都會開一個新的播放器，以前每次都重新下載整首（1～2.5 MB）→ 一首只抓一次、存在記憶體，之後每分都用同一份
const AMB_SONG = {};
function ambSong(url) {
  return AMB_SONG[url] || (AMB_SONG[url] = fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then((b) => URL.createObjectURL(b)).catch((e) => { delete AMB_SONG[url]; console.warn('[amb] 音樂下載失敗，這次直接播', url, e); return url; }));
}
// 12-22 雪地放聖誕歌（使用者：「雪地的音樂可以放聖誕節的歌嗎」→ 傳統聖誕曲）：曲子是公有領域、自己編曲合成（不用別人的錄音）；雪地蓋過耳機的歌
//   12-22 使用者「音樂我想要搖滾電音那種版本」→ 破音電吉他＋超級鋸齒波主旋律＋電音鼓（四拍大鼓、側鏈抽吸）＋雪橇鈴
//   死球 DJ＝前奏堆疊 → Jingle Bells → Deck the Halls → Jingle Bells 升調；使用者「只要第一首就好了 因為練習場不會進到雪地」→ 只有比賽 DJ，練習照舊
const AMB_SNOW = { dj: ['assets/bgm/snow-rock-dj.mp3'] }, ambSnow = () => MAPX.kind === 'snow';
function ambMusicList(kind) { if (ambSnow() && AMB_SNOW[kind]) return AMB_SNOW[kind]; const ph = ambPhonesTrack(kind); return ph ? [ph] : AMB_MUSIC[kind]; }
function ambMusic(kind, o = {}) {
  const list = ambMusicList(kind); if (!list || !list.length || !AMB.ac) return null;
  try {
    const ac = AMB.ac, el = new Audio(), g = ac.createGain(), gain = o.gain ?? 1;
    ambSong(list[Math.floor(fxRandom() * list.length)]).then((u) => { if (!el.dataset.dead) el.src = u; });
    el.loop = !!o.loop || (kind === 'dj' && !ambSnow() && !!ambPhonesTrack(kind));   /* 紫 43 秒、綠 67 秒：播到尾巴就接回開頭（12-22：以前寫成沒定義的 ph，比賽 DJ 一播就出錯、整個沒聲音） */ el.preload = 'auto';
    const src = ac.createMediaElementSource(el); src.connect(g).connect(AMB.mus); g.gain.value = 0;
    let dead = false, want = gain, on = false;
    const go = () => { if (dead || on) return; if (o.from && isFinite(el.duration)) el.currentTime = el.duration * o.from * fxRandom(); el.play().then(() => { on = true; const t = ac.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(want, t + (o.fade || 0.5)); }).catch((e) => { if (!dead && e && e.name === 'NotAllowedError') for (const k of ['pointerup', 'keydown']) addEventListener(k, go, { capture: true, once: true }); }); };   /* 12-25 手機不准自己播就等下一次點畫面再播，以前這場就沒音樂了 */
    const timer = setTimeout(() => { if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true }); }, (o.at || 0) * 1000);
    return { vol(v, fade = 0.8, at = 0) { want = v; if (!on || dead) return; const t = ac.currentTime, v0 = g.gain.value; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v0, t); if (at) g.gain.setValueAtTime(v0, t + at); g.gain.linearRampToValueAtTime(v, t + at + fade); },
      stop(fade = 0.6) { dead = true; el.dataset.dead = '1'; clearTimeout(timer); const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); try { src.disconnect(); } catch (e) { /* 已拔掉 */ } }, fade * 1000 + 100); } };
  } catch (e) { return null; }
}
// 要用某段聲音：已經做好就回傳，沒有就開始做（一次只做一段，不要一進場就卡）
function ambWant(name) {
  if (AMB.B[name]) return AMB.B[name];
  if (!AMB.P[name] && AMB_DEF[name] && AMB.ac) {
    const prev = AMB.chain || Promise.resolve(), D = AMB_DEF[name];
    AMB.P[name] = AMB.chain = prev.then(ambIdle).then(() => D.file ? fetch(D.file).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => AMB.ac.decodeAudioData(b)) : ambRender(D)).then((b) => { AMB.B[name] = b; }).catch((e) => { console.warn('[氣氛音效] 合成失敗', name, e); });
  }
  return null;
}
function ambPlay(name, o = {}) {
  const b = ambWant(name); if (!b) return null;
  const ac = AMB.ac, s = ac.createBufferSource(), g = ac.createGain(), at = ac.currentTime + 0.01 + (o.at || 0), gain = o.gain ?? 1;
  s.buffer = b; s.loop = !!o.loop; if (o.rate) s.playbackRate.value = o.rate;
  if (o.fade) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + o.fade); } else g.gain.value = gain;
  s.connect(g).connect(o.mus ? AMB.mus : AMB.crowd); s.start(at);
  return { s, g, stop(fade = 0.4) { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { s.stop(t + fade + 0.05); } catch (e) { /* 還沒開始 */ } } };
}
// 12-22 使用者「比賽中的音樂就都是小小聲 最小聲在放那種」「落地就可以稍微調大」：整場比賽一直放（以前只有得分後放 10 秒），
//   打球時 AMB_DJ_LO、落地後 1 秒慢慢調到 AMB_DJ_HI，下一球發球哨（或時間到）再慢慢降回去
const AMB_DJ_LO = 0.1, AMB_DJ_HI = 0.3;
function ambStopDj(fade = 0.5) { if (AMB.dj) { AMB.dj.stop(fade); AMB.dj = null; } }
function ambClapStop() { clearInterval(AMB.clapT); AMB.clapT = 0; }
// 賽末點全場拍手：「啪、啪、啪啪啪」每 2 秒一輪，發球哨一響就停
function ambClapStart(delay) {
  ambClapStop(); if (!ambWant('clapU')) return;
  let n = 0; const go = () => { if (++n > 8) { ambClapStop(); return; } for (const t of [0, 0.5, 1.0, 1.25, 1.5]) ambPlay('clapU', { at: t, gain: 0.55 + Math.min(0.3, n * 0.04) }); };
  AMB.clapT = setTimeout(() => { go(); AMB.clapT = setInterval(go, 2000); }, delay * 1000);
}
// 12-28 來回越長越緊張（使用者看過四周變黑、變色：「可是這樣沒有緊張感」）：背景慢慢變悶變小聲，底下有很小聲的心跳。什麼時候跳、多緊張由畫面那邊算（07-z-edge-cue.js）
// 每一格都會叫：lv 0～1，越高背景越悶；0＝完全照原樣（濾波器開到最高等於沒有）
function ambTense(lv) {
  const D = AMB.dull; if (!D || lv === D.lv || (lv > 0 && lv < 1 && Math.abs(lv - D.lv) < 0.02)) return;   // 變一點點就不用改
  const t = AMB.ac.currentTime, top = AMB.ac.sampleRate / 2; D.lv = lv;
  for (const [p, v] of [[D.f.frequency, lv > 0 ? top * Math.pow(500 / top, Math.sqrt(lv)) : top], [D.g.gain, 1 - 0.55 * lv]]) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.1); if (!lv) p.setValueAtTime(v, t + 0.8); }
}
// 一下心跳的聲音：最低那層是耳機聽的「咚」；手機喇叭放不出來，所以上面疊兩層輕的，手機也隱約聽得到。每一層：[開頭音高, 結尾音高, 多大聲, 多快消失（秒）]
const AMB_HEART = 0.24, AMB_HEART_TONE = [[72, 46, 0.55, 0.075], [165, 105, 0.36, 0.055], [430, 260, 0.25, 0.035]];
function ambHeartBuf(ac, dub) {
  const sr = 24000, k = dub ? 1.18 : 1, n = Math.floor(sr * 0.36), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0);
  for (const [f0, f1, a, tau] of AMB_HEART_TONE) { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * k * (f1 + (f0 - f1) * Math.exp(-t / 0.05)) / sr; d[i] += a * Math.sin(ph) * (1 - Math.exp(-t / 0.006)) * Math.exp(-t * k / tau) * Math.min(1, (n - i) / (sr * 0.02)); } }
  return b;
}
// 一進比賽就先算好（只算一次），不要在打球途中算
function ambHeartReady(ac) { return AMB.heart && AMB.heart.ac === ac ? AMB.heart : (AMB.heart = { ac, b: [ambHeartBuf(ac, false), ambHeartBuf(ac, true)], g: null }); }
// 每一下心跳叫一次；dub＝後面比較輕的第二下。同時只有一下：上一下還沒完就先收掉，不會疊成變大聲；音量跟擊球聲同一個設定
function ambHeart(lv, dub) {
  const ac = SFX.ctx; if (!(lv > 0) || !SFX.on || document.hidden || !ac || ac.state !== 'running') return;
  try {
    const H = ambHeartReady(ac), t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain();
    if (H.g) { H.g.gain.cancelScheduledValues(t); H.g.gain.setTargetAtTime(0, t, 0.006); }
    s.buffer = H.b[dub ? 1 : 0]; g.gain.value = AMB_HEART * (0.35 + 0.65 * Math.min(1, lv)) * (dub ? 0.6 : 1); s.connect(g).connect(sfxBus(ac).out); s.start(t + 0.012); H.g = g; s.onended = () => { g.disconnect(); if (H.g === g) H.g = null; };
  } catch (e) { /* 不支援就安靜 */ }
}
// 每一格：照現在在哪裡（比賽／練習／其他）開關循環的聲音
function ambTick() {
  if (LOBBY_MODE) return;
  if (!AMB.ac) { if (!SFX.ctx || !walk.on) return; ambInit(); if (!AMB.ac) return; }
  if (!AMB.prep && walk.on && NET.on && !vmIsPractice()) { AMB.prep = true; for (const k of AMB_CROWD) ambWant(k); }   // 還沒開賽就先做（聲音還沒解鎖也能做）
  if (AMB.ac.state !== 'running') return;
  const inGym = walk.on, match = inGym && VM.on && !vmIsPractice(), prac = inGym && vmIsPractice();
  if (match && !AMB.match) { for (const k of AMB_CROWD) ambWant(k); for (const u of ambMusicList('dj') || []) ambSong(u); }   // 12-29 心跳不先算：緊張的部分先不做、沒地方會播，用到時 ambHeart 自己算。一進比賽就先在背景做好觀眾的聲音、抓好 DJ 音樂（只抓一次）
  AMB.match = match; if (!match) ambTense(0);
  if (prac && !AMB.lofi) AMB.lofi = ambMusic('lofi', { loop: true, fade: 3, gain: 0.5 });
  else if (!prac && AMB.lofi) { AMB.lofi.stop(1.2); AMB.lofi = null; }
  if (!match) { if (AMB.dj) ambStopDj(0.8); if (AMB.clapT) ambClapStop(); AMB.rally = 0; AMB.djEnd = 0; AMB.djFail = false; }
  else if (!AMB.dj && !AMB.djFail) AMB.djFail = !(AMB.dj = ambMusic('dj', { loop: true, fade: 2.5, from: ambSnow() ? 0 : 0.6, gain: AMB_DJ_LO }));   // 雪地從頭放整首（12-22 使用者「snow-rock-dj.mp3 放這首就好了」：以前每分隨機切 10 秒，常切到前奏、吉他間奏，聽起來不像 DJ）； 比賽一開始就小小聲一直放（同一個播放器，不是每分重開）
  else if (AMB.djEnd && (performance.now() > AMB.djEnd || (VM.phase === 'rally' && performance.now() > AMB.djAt + 3000))) { AMB.dj.vol(AMB_DJ_LO, VM.phase === 'rally' ? 1.2 : 2); AMB.djEnd = 0; }   // 自訂房間、積分賽是伺服器在打：加入者收不到發球哨，看到下一球開打就降
}
// 碰到球（sfx 每一下碰球都會叫）：算回合長度；扣球被接起來＝「哇！」；長回合＝「喔～」
function ambTouch(kind, q) {
  if (!AMB.match || (typeof RP !== 'undefined' && RP.on)) return;
  const now = performance.now(); AMB.rally++;
  if (AMB.lastSpk && now - AMB.lastSpk < 1400 && (kind === 'bump' || kind === 'set') && now - AMB.wowT > 5000) { AMB.wowT = now; ambPlay('wow', { gain: 0.6 }); }
  AMB.lastSpk = kind === 'spike' && q >= 0.6 ? now : 0;
  if (AMB.rally >= 8 && AMB.rally - AMB.oohN >= 5) { AMB.oohN = AMB.rally; ambPlay('ooh', { gain: 0.5 }); }
}
// 從比分推算：這一分拿下這局？比賽結束？有人局末點／賽末點？Deuce？決勝局 8 分換場？（房主、加入者都看得到同樣的比分）
function ambScoreState() {
  const sc = VM.sc || [0, 0], sets = VM.sets || [0, 0], bo = VM.bestOf || 1, six = !!VM.six, multi = six || bo > 1, need = Math.ceil(bo / 2), to0 = VM.to || (six ? 25 : 15);
  const toOf = (n) => { const dec = bo > 1 && n === bo - 1; return dec ? (six ? 15 : Math.min(15, to0)) : to0; };
  const qual = (to) => { const hi = Math.max(sc[0], sc[1]); return hi >= to && Math.abs(sc[0] - sc[1]) >= 2; };   /* 12-18 2 對 2 也 Deuce 到贏 2 分（engine/rules.js） */
  const n = sets[0] + sets[1], won = multi ? qual(toOf(n)) || (n > 0 && qual(toOf(n - 1))) : qual(to0), over = won && (!multi || Math.max(sets[0], sets[1]) >= need), to = toOf(n);
  let sp = false, mp = false;
  if (!won) for (const t of [0, 1]) { const a = sc[t], b = sc[1 - t]; if (a >= to - 1 && a > b) { sp = true; if (!multi || sets[t] === need - 1) mp = true; } }
  return { won, over, sp, mp, deuce: !won && sc[0] === sc[1] && sc[0] >= to - 1, swap: six && bo > 1 && n === bo - 1 && !won && Math.max(sc[0], sc[1]) === 8 };
}
// 比賽事件（伺服器的比賽核心裡是空殼）：'serve'＝發球哨、'point'＝得分（win, why, by, kind；by＝null 是對手失誤送分）
function vbAudioEvent(type, win, why, by, kind) {
  try {
    if (type === 'serve') { AMB.dj?.vol(AMB_DJ_LO, 1.2); AMB.djEnd = 0; ambClapStop(); AMB.rally = 0; AMB.oohN = 0; AMB.lastSpk = 0; return; }
    if (type !== 'point') return;
    const S = ambScoreState();
    // 哨音：一般得分短哨、局末長哨、比賽結束兩聲長哨
    sfx(S.won ? 'whistleL' : 'whistle', 1); if (S.over) setTimeout(() => sfx('whistleL', 1), 1400);
    if (!AMB.match) return;
    const rally = AMB.rally; AMB.rally = 0; AMB.lastSpk = 0;
    const err = by === null, big = S.won || rally >= 8 || kind === 'block' || kind === 'serve';
    if (err) { ambPlay('aww', { gain: 0.65 }); ambPlay('applause', { at: 0.7, gain: 0.3 }); }
    else { ambPlay('applause', { at: 0.25, gain: big ? 0.6 : 0.4 }); }
    ambPlay('beep', { at: 0.6, gain: 0.4 });
    if (S.swap && AMB.swapSet !== VM.setNo) { AMB.swapSet = VM.setNo; ambPlay('horn', { at: 1.2, gain: 0.6 }); }
    ambClapStop();
    const now = performance.now(); AMB.djAt = now;
    if (S.over) { AMB.dj?.vol(AMB_DJ_HI + 0.08, 1, 1.6); AMB.djEnd = now + 16000; }
    else if (S.sp || S.deuce) { ambPlay('boom', { at: 0.9, gain: 0.75 }); AMB.dj?.vol(AMB_DJ_HI, 0.8, 1.1); AMB.djEnd = now + 25000; ambClapStart(1.6); }
    else { AMB.dj?.vol(AMB_DJ_HI, 0.8, 1.0); AMB.djEnd = now + (S.won ? 24000 : 10000); }
  } catch (e) { console.warn('[氣氛音效]', e); }
}
