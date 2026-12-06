// ---- 比賽氣氛音效（2026-12-06 使用者選 1／2／4／5）：球館環境底噪、觀眾反應、哨音種類＋記分板＋賽末點提示、死球時間 DJ 音樂、練習模式 lo-fi
//   全部在自己電腦用 WebAudio 合成（不下載音檔、不多傳任何連線訊息）：只靠現有的發球哨、得分事件、碰球聲觸發
//   音量：主音量 ×「觀眾與環境」（底噪、觀眾、記分板）或 ×「音樂」（DJ、緊張鼓點、lo-fi），在設定的音效分頁調
const AMB = { ac: null, out: null, mus: null, B: {}, P: {}, bed: null, mur: null, murG: -1, lofi: null, dj: null, djEnd: 0, djI: 0, clapT: 0, rally: 0, hush: false, lastSpk: 0, wowT: 0, oohN: 0, swapSet: -1 };
function ambPct(v) { return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100; }
function ambApplyVol() {
  if (!AMB.ac) return;
  const p = VBSettings.values, on = !p.mute && !document.hidden, t = AMB.ac.currentTime;   // 切到別的分頁：循環的底噪、音樂先關掉
  AMB.out.gain.setTargetAtTime(on ? ambPct(p.volume) * ambPct(p.crowd) : 0, t, 0.08);
  AMB.mus.gain.setTargetAtTime(on ? 0.55 * ambPct(p.volume) * ambPct(p.music) : 0, t, 0.08);
}
function ambInit() {
  if (AMB.ac || LOBBY_MODE) return;
  try {
    const ac = SFX.ctx; if (!ac) return;
    AMB.out = ac.createGain(); AMB.mus = ac.createGain(); AMB.out.gain.value = 0; AMB.mus.gain.value = 0;
    AMB.out.connect(ac.destination); AMB.mus.connect(ac.destination); AMB.ac = ac; ambApplyVol();
    addEventListener('vb-settings-change', ambApplyVol); document.addEventListener('visibilitychange', ambApplyVol);
  } catch (e) { AMB.ac = null; }
}
function ambRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ambMidi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// 離線合成一段聲音。loop：'fold'＝尾巴（殘響、餘音）疊回開頭（音樂）；'xfade'＝頭尾交叉淡化（連續的底噪、人聲）
async function ambRender(def) {
  const { sec, tail = 0, ch = 2, sr = 24000, verb = 0, rt = 1.8, seed = 1, peak = 0.9, loop = '', lp = 0, noiseSec = 2 } = def;
  const L = Math.round(sr * sec), T = Math.round(sr * tail), oc = new OfflineAudioContext(ch, L + T, sr), R = ambRng(seed);
  const nb = oc.createBuffer(1, Math.round(sr * noiseSec), sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
  let dest = oc.destination; if (lp) { const f = oc.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.5; f.connect(dest); dest = f; }
  const inp = oc.createGain(); inp.connect(dest);
  if (verb) { const cv = oc.createConvolver(), g = oc.createGain(); cv.buffer = sfxIR(oc, rt); g.gain.value = verb; inp.connect(g).connect(cv).connect(dest); }
  const X = ambKit(oc, inp, R, nb, ch);
  def.build(X, sec);
  const buf = await oc.startRendering(), out = AMB.ac.createBuffer(ch, L, sr);
  let pk = 0;
  for (let c = 0; c < ch; c++) {
    const d = buf.getChannelData(c), o = out.getChannelData(c); o.set(d.subarray(0, L));
    if (loop === 'fold') for (let i = L; i < d.length; i++) o[i - L] += d[i];
    else if (loop === 'xfade') for (let i = 0; i < T && i < L; i++) { const k = i / T; o[i] = o[i] * Math.sqrt(k) + d[L + i] * Math.sqrt(1 - k); }
    for (const x of o) pk = Math.max(pk, Math.abs(x));
  }
  const k = peak / (pk || 1); for (let c = 0; c < ch; c++) { const o = out.getChannelData(c); for (let i = 0; i < o.length; i++) o[i] *= k; }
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
  X.crowd = (o) => {
    for (let i = 0; i < o.n; i++) {
      const at = (o.at || 0) + R() * o.spread, f0 = o.lo + R() * (o.hi - o.lo), dur = o.len * (0.7 + R() * 0.5);
      X.voice({ at, dur, f0, F: [o.vowel[0] * (0.88 + R() * 0.24), o.vowel[1] * (0.88 + R() * 0.24)], g: o.glide.map((x) => x * (0.97 + R() * 0.06)), amp: o.amp * (0.45 + R() * 0.55), pan: R() * 1.6 - 0.8, att: o.att, rel: o.rel });
      if (R() < 0.5) { const s = X.noise(at, at + dur + 0.1), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 1500 + R() * 1500; f.Q.value = 1; X.env(g, at, o.amp * 0.12, 0.08, Math.max(0, dur - 0.5), 0.4); s.connect(f).connect(g); X.out(g, R() * 1.4 - 0.7); }   // 喊的氣音
    }
  };
  X.clap = (at, amp, p) => {
    const s = X.noise(at, at + 0.12), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 900 + R() * 1600; f.Q.value = 0.9 + R() * 0.8;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.001); g.gain.setTargetAtTime(0, at + 0.001, 0.006 + R() * 0.01); s.connect(f).connect(g); X.out(g, p);
  };
  X.applause = (at, len, n, amp) => {
    for (let i = 0; i < n; i++) {
      const rate = 3.2 + R() * 2.2, p = R() * 1.6 - 0.8, a0 = amp * (0.4 + R() * 0.6); let t = at + R() * 0.35;
      while (t < at + len) { const k = (t - at) / len, env = k < 0.12 ? k / 0.12 : 1 - Math.pow((k - 0.12) / 0.88, 1.4); X.clap(t, a0 * Math.max(0, env), p); t += (1 / rate) * (0.85 + R() * 0.3); }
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
  // 球館底噪：很低的空調、空間的轟轟聲，左右各一道（10 秒循環）
  bed: { sec: 10, tail: 1.5, loop: 'xfade', noiseSec: 12, peak: 0.12, build(X, sec) {
    const { oc } = X, end = sec + 1.5;
    for (const p of [-0.6, 0.6]) { const s = X.noise(0, end), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'lowpass'; f.frequency.value = 160; g.gain.value = 1; s.connect(f).connect(g); X.out(g, p); }
    { const s = X.noise(0, end), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7; g.gain.value = 0.06; s.connect(f).connect(g); X.out(g, 0); }
    { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 120; g.gain.value = 0.015; o.connect(g); X.out(g, 0); o.start(0); o.stop(end); }
  } },
  // 觀眾席的交談聲：22 個人各說各的（一句 1～3 秒、停一下），很多殘響、濾掉高音＝遠遠的（8 秒循環）
  murmur: { sec: 8, tail: 1.5, loop: 'xfade', verb: 1.6, rt: 2.2, lp: 2200, peak: 0.5, seed: 7, build(X, sec) {
    const { oc, R } = X, end = sec + 1.5, VOW = [[730, 1090], [530, 1840], [300, 2200], [570, 840], [440, 1020], [660, 1700]];
    for (let i = 0; i < 22; i++) {
      const o = oc.createOscillator(), f1 = oc.createBiquadFilter(), f2 = oc.createBiquadFilter(), g2 = oc.createGain(), e = oc.createGain(), f0 = 100 + R() * 150;
      o.type = 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 4; f2.Q.value = 6; g2.gain.value = 0.5;
      o.connect(f1).connect(e); o.connect(f2).connect(g2).connect(e); e.gain.value = 0; X.out(e, R() * 1.6 - 0.8);
      let t = R() * 1.2;
      while (t < end) {
        const phrase = t + 0.8 + R() * 2.2;
        while (t < phrase && t < end) {
          const d = 0.08 + R() * 0.17, v = VOW[Math.floor(R() * VOW.length)], a = 0.25 + R() * 0.75;
          f1.frequency.setValueAtTime(v[0], t); f2.frequency.setValueAtTime(v[1], t); o.frequency.setValueAtTime(f0 * (0.9 + R() * 0.25), t);
          e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * 0.05, t + d * 0.3); e.gain.linearRampToValueAtTime(0, t + d);
          t += d + R() * 0.05;
        }
        t += 0.3 + R() * 1.4;
      }
      o.start(0); o.stop(end);
    }
  } },
  // 得分歡呼：「耶～」一起喊、音高先往上
  cheer: { sec: 2.6, tail: 1.2, ch: 2, verb: 0.9, rt: 2.0, lp: 4500, peak: 0.7, seed: 11, build(X) {
    X.crowd({ n: 18, at: 0.02, spread: 0.25, lo: 170, hi: 380, len: 1.5, vowel: [730, 1150], glide: [0.9, 1.12, 0.95], amp: 0.06, att: 0.12, rel: 0.5 });
  } },
  cheerBig: { sec: 3.4, tail: 1.4, ch: 2, verb: 1.0, rt: 2.2, lp: 4800, peak: 0.85, seed: 13, build(X) {
    X.crowd({ n: 40, at: 0.02, spread: 0.2, lo: 160, hi: 420, len: 2.2, vowel: [740, 1180], glide: [0.88, 1.18, 1.0], amp: 0.05, att: 0.1, rel: 0.7 });
    X.crowd({ n: 10, at: 0.9, spread: 0.6, lo: 220, hi: 450, len: 0.9, vowel: [600, 1700], glide: [1, 1.1, 0.9], amp: 0.04, att: 0.06, rel: 0.3 });
  } },
  applause: { sec: 3.2, tail: 1, ch: 2, verb: 0.5, rt: 1.6, peak: 0.6, seed: 17, build(X) { X.applause(0, 3.0, 28, 0.25); } },
  // 失誤：「唉～」音高往下掉
  aww: { sec: 2.0, tail: 1, ch: 2, verb: 0.9, rt: 2.0, lp: 3000, peak: 0.6, seed: 19, build(X) {
    X.crowd({ n: 24, at: 0.02, spread: 0.2, lo: 150, hi: 320, len: 1.4, vowel: [570, 860], glide: [1.08, 1.0, 0.72], amp: 0.05, att: 0.1, rel: 0.6 });
  } },
  // 長回合：「喔～」慢慢變大
  ooh: { sec: 2.2, tail: 1, ch: 2, verb: 1.0, rt: 2.0, lp: 2500, peak: 0.5, seed: 23, build(X) {
    X.crowd({ n: 22, at: 0.02, spread: 0.3, lo: 140, hi: 330, len: 1.8, vowel: [320, 870], glide: [0.92, 1.1, 1.05], amp: 0.05, att: 0.6, rel: 0.6 });
  } },
  // 漂亮救球：短促的「哇！」
  wow: { sec: 1.4, tail: 1, ch: 2, verb: 0.9, rt: 2.0, lp: 3500, peak: 0.55, seed: 29, build(X) {
    X.crowd({ n: 20, at: 0.02, spread: 0.15, lo: 170, hi: 400, len: 0.75, vowel: [700, 1200], glide: [0.85, 1.2, 1.0], amp: 0.06, att: 0.05, rel: 0.35 });
  } },
  // 賽末點全場一起拍的一下
  clapU: { sec: 0.35, tail: 0.6, ch: 2, verb: 0.6, rt: 1.6, peak: 0.6, seed: 31, build(X) { for (let i = 0; i < 26; i++) X.clap(0.01 + X.R() * 0.035, 0.3 * (0.5 + X.R() * 0.5), X.R() * 1.6 - 0.8); } },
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
  // ---- 音樂（自己寫的，不是主題曲）：死球時間的 DJ 三種、賽末點的緊張鼓點、練習模式的 lo-fi
  //   DJ 1：浩室（124 BPM），Am F C G，反拍貝斯＋和弦短打，最後一小節拍手加花
  dj0: { sec: 4 * 4 * 60 / 124, tail: 1.5, loop: 'fold', verb: 0.25, rt: 1.4, peak: 0.85, seed: 51, build(X) {
    const b = 60 / 124, s = b / 4, CH = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], RT = [45, 41, 48, 43];
    for (let bar = 0; bar < 4; bar++) {
      const t0 = bar * 16 * s;
      for (let i = 0; i < 16; i++) {
        const t = t0 + i * s;
        if (i % 4 === 0) X.kick(t, 0.9);
        if (i === 4 || i === 12) X.clapD(t, 0.5);
        if (i % 4 === 2) { X.hat(t, 0.16, true, 0.2); X.bass(t, s * 1.6, RT[bar], 0.4); }
        else X.hat(t, 0.05, false, -0.2);
        if ([0, 3, 6, 10].includes(i)) X.stab(t, s * 0.9, CH[bar].map((n) => n + 12), 0.1, 2600, false, i % 2 ? 0.3 : -0.3);
        if (bar === 3 && i >= 12) X.clapD(t, 0.2 + (i - 12) * 0.1);
      }
    }
  } },
  //   DJ 2：放克碎拍（104 BPM），Dm7－G7，銅管短打
  dj1: { sec: 4 * 4 * 60 / 104, tail: 1.5, loop: 'fold', verb: 0.25, rt: 1.4, peak: 0.85, seed: 53, build(X) {
    const b = 60 / 104, s = b / 4, CH = [[62, 65, 69, 72], [62, 65, 69, 72], [59, 62, 65, 67], [62, 65, 69, 72]], RT = [38, 38, 43, 38];
    for (let bar = 0; bar < 4; bar++) {
      const t0 = bar * 16 * s;
      for (const i of [0, 7, 10]) X.kick(t0 + i * s, 0.85);
      for (const i of [4, 12]) X.snare(t0 + i * s, 0.6);
      if (bar % 2) X.snare(t0 + 15 * s, 0.25);
      for (let i = 0; i < 16; i += 2) X.hat(t0 + i * s, i % 4 ? 0.12 : 0.07, i === 14, 0.25);
      for (const [i, d, o] of [[0, 2, 0], [3, 1, 12], [6, 2, 0], [10, 1, 7], [11, 1, 12], [14, 2, 10]]) X.bass(t0 + i * s, s * d * 0.9, RT[bar] + o, 0.45, 520);
      for (const i of [6, 14]) X.stab(t0 + i * s, s * 1.6, CH[bar], 0.12, 3200, true);
    }
  } },
  //   DJ 3：電子（128 BPM），Em C G D，十六分音符琶音
  dj2: { sec: 4 * 4 * 60 / 128, tail: 1.5, loop: 'fold', verb: 0.3, rt: 1.4, peak: 0.85, seed: 59, build(X) {
    const b = 60 / 128, s = b / 4, CH = [[64, 67, 71], [60, 64, 67], [67, 71, 74], [62, 66, 69]], RT = [40, 36, 43, 38];
    for (let bar = 0; bar < 4; bar++) {
      const t0 = bar * 16 * s;
      for (let i = 0; i < 16; i++) {
        const t = t0 + i * s;
        if (i % 4 === 0) X.kick(t, 0.9);
        if (i === 4 || i === 12) X.clapD(t, 0.45);
        X.hat(t, i % 2 ? 0.09 : 0.04, false, i % 2 ? 0.3 : -0.3);
        if (i % 2 === 0) X.bass(t, s * 1.7, RT[bar], 0.38, 380);
        const arp = CH[bar], n = arp[i % 3] + (i % 6 < 3 ? 12 : 24);
        X.stab(t, s * 0.7, [n], 0.06, 3000 + 1500 * Math.sin(i / 16 * Math.PI), false, (i % 3 - 1) * 0.4);
      }
    }
  } },
  //   賽末點：心跳般的低鼓＋低音持續＋滴答（92 BPM，兩小節循環）
  tense: { sec: 2 * 4 * 60 / 92, tail: 1.5, loop: 'fold', verb: 0.35, rt: 2.0, peak: 0.8, seed: 61, build(X, sec) {
    const b = 60 / 92;
    X.pad(0, sec + 0.4, [33, 40, 45], 0.12, 260);
    for (let i = 0; i < 8; i++) { const t = i * b; if (i % 2 === 0) { X.kick(t, 0.9, 40); X.kick(t + b * 0.28, 0.55, 40); } X.hat(t, 0.08, false, 0.3); X.hat(t + b / 2, 0.05, false, -0.3); }
    X.stab(6 * b, b * 2, [57, 58], 0.04, 1200, true);
  } },
  //   練習模式 lo-fi（76 BPM、四小節）：電鋼琴 Fmaj7 Em7 Dm7 Cmaj7、輕的鼓、黑膠沙沙聲
  lofi: { sec: 4 * 4 * 60 / 76, tail: 2, loop: 'fold', verb: 0.3, rt: 1.6, lp: 3400, peak: 0.7, seed: 67, noiseSec: 4, build(X, sec) {
    const { oc, R } = X, b = 60 / 76, s = b / 4, sw = s * 0.28, CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], RT = [41, 40, 38, 36];
    for (let bar = 0; bar < 4; bar++) {
      const t0 = bar * 16 * s;
      X.ep(t0, b * 2.6, CH[bar], 0.22); X.ep(t0 + 10 * s + sw, b * 1.4, CH[bar].slice(1), 0.12);
      X.bass(t0, b * 1.8, RT[bar], 0.3, 260, 'triangle'); X.bass(t0 + 10 * s + sw, b * 1.2, RT[bar] + 7, 0.22, 260, 'triangle');
      for (const i of [0, 7, 10]) X.kick(t0 + i * s + (i % 2 ? sw : 0), 0.55, 44);
      for (const i of [4, 12]) X.snare(t0 + i * s, 0.22, 1500, 0.05);
      for (let i = 0; i < 16; i += 2) X.hat(t0 + i * s + (i % 4 ? sw : 0), i % 4 ? 0.06 : 0.035, false, 0.2);
    }
    { const s2 = X.noise(0, sec + 2), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 3000; f.Q.value = 0.5; g.gain.value = 0.012; s2.connect(f).connect(g); X.out(g, 0); }   // 沙沙聲
    for (let t = 0; t < sec; t += 0.02 + R() * 0.12) X.hat(t, 0.02 + R() * 0.05, false, R() - 0.5);   // 黑膠的小爆音
  } },
};
const AMB_CROWD = ['murmur', 'cheer', 'cheerBig', 'applause', 'aww', 'beep', 'wow', 'ooh', 'boom', 'clapU', 'horn', 'dj0', 'tense', 'dj1', 'dj2'];
// 要用某段聲音：已經做好就回傳，沒有就開始做（一次只做一段，不要一進場就卡）
function ambWant(name) {
  if (AMB.B[name]) return AMB.B[name];
  if (!AMB.P[name] && AMB_DEF[name] && AMB.ac) {
    const prev = AMB.chain || Promise.resolve();
    AMB.P[name] = AMB.chain = prev.then(() => ambRender(AMB_DEF[name])).then((b) => { AMB.B[name] = b; }).catch((e) => { console.warn('[氣氛音效] 合成失敗', name, e); });
  }
  return null;
}
function ambPlay(name, o = {}) {
  const b = ambWant(name); if (!b) return null;
  const ac = AMB.ac, s = ac.createBufferSource(), g = ac.createGain(), at = ac.currentTime + 0.01 + (o.at || 0), gain = o.gain ?? 1;
  s.buffer = b; s.loop = !!o.loop; if (o.rate) s.playbackRate.value = o.rate;
  if (o.fade) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + o.fade); } else g.gain.value = gain;
  s.connect(g).connect(o.mus ? AMB.mus : AMB.out); s.start(at);
  return { s, g, stop(fade = 0.4) { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { s.stop(t + fade + 0.05); } catch (e) { /* 還沒開始 */ } } };
}
function ambStopDj(fade = 0.5) { if (AMB.dj) { AMB.dj.stop(fade); AMB.dj = null; } }
function ambClapStop() { clearInterval(AMB.clapT); AMB.clapT = 0; }
// 賽末點全場拍手：「啪、啪、啪啪啪」每 2 秒一輪，發球哨一響就停
function ambClapStart(delay) {
  ambClapStop(); if (!ambWant('clapU')) return;
  let n = 0; const go = () => { if (++n > 8) { ambClapStop(); return; } for (const t of [0, 0.5, 1.0, 1.25, 1.5]) ambPlay('clapU', { at: t, gain: 0.55 + Math.min(0.3, n * 0.04) }); };
  AMB.clapT = setTimeout(() => { go(); AMB.clapT = setInterval(go, 2000); }, delay * 1000);
}
// 觀眾交談的大小：發球前安靜一點、回合越長越吵
function ambMurmurLevel() { if (VM.phase === 'rally') return Math.min(0.95, 0.4 + AMB.rally * 0.06); return AMB.hush ? 0.3 : 0.55; }
// 每一格：照現在在哪裡（比賽／練習／其他）開關循環的聲音
function ambTick() {
  if (LOBBY_MODE) return;
  if (!AMB.ac) { if (!SFX.ctx || !walk.on) return; ambInit(); if (!AMB.ac) return; }
  if (AMB.ac.state !== 'running') return;
  const inGym = walk.on, match = inGym && VM.on && !vmIsPractice(), prac = inGym && vmIsPractice();
  if (inGym && !AMB.bed) AMB.bed = ambPlay('bed', { loop: true, fade: 2, gain: 0.9 });
  else if (!inGym && AMB.bed) { AMB.bed.stop(1); AMB.bed = null; }
  if (match && !AMB.mur) { AMB.mur = ambPlay('murmur', { loop: true, fade: 2, gain: 0.5 }); AMB.murG = 0.5; if (AMB.mur) for (const k of AMB_CROWD) ambWant(k); }
  else if (!match && AMB.mur) { AMB.mur.stop(1.5); AMB.mur = null; }
  if (AMB.mur) { const tgt = ambMurmurLevel(); if (Math.abs(tgt - AMB.murG) > 0.01) { AMB.murG = tgt; AMB.mur.g.gain.setTargetAtTime(tgt, AMB.ac.currentTime, 0.7); } }
  if (prac && !AMB.lofi) AMB.lofi = ambPlay('lofi', { loop: true, mus: true, fade: 3, gain: 0.6 });
  else if (!prac && AMB.lofi) { AMB.lofi.stop(1.2); AMB.lofi = null; }
  if (!match) { if (AMB.dj) ambStopDj(0.8); if (AMB.clapT) ambClapStop(); AMB.rally = 0; }
  else if (AMB.dj && performance.now() > AMB.djEnd) ambStopDj(1.2);
}
// 碰到球（sfx 每一下碰球都會叫）：算回合長度；扣球被接起來＝「哇！」；長回合＝「喔～」
function ambTouch(kind, q) {
  if (!AMB.mur || (typeof RP !== 'undefined' && RP.on)) return;
  const now = performance.now(); AMB.rally++;
  if (AMB.lastSpk && now - AMB.lastSpk < 1400 && (kind === 'bump' || kind === 'set') && now - AMB.wowT > 5000) { AMB.wowT = now; ambPlay('wow', { gain: 0.6 }); }
  AMB.lastSpk = kind === 'spike' && q >= 0.6 ? now : 0;
  if (AMB.rally >= 8 && AMB.rally - AMB.oohN >= 5) { AMB.oohN = AMB.rally; ambPlay('ooh', { gain: 0.5 }); }
}
// 從比分推算：這一分拿下這局？比賽結束？有人局末點／賽末點？Deuce？決勝局 8 分換場？（房主、加入者都看得到同樣的比分）
function ambScoreState() {
  const sc = VM.sc || [0, 0], sets = VM.sets || [0, 0], bo = VM.bestOf || 1, six = !!VM.six, multi = six || bo > 1, need = Math.ceil(bo / 2), to0 = VM.to || (six ? 25 : 15);
  const toOf = (n) => { const dec = bo > 1 && n === bo - 1; return dec ? (six ? 15 : Math.min(15, to0)) : to0; };
  const qual = (to) => { const hi = Math.max(sc[0], sc[1]); return (hi >= to && Math.abs(sc[0] - sc[1]) >= 2) || (!six && hi >= to + 2); };
  const n = sets[0] + sets[1], won = multi ? qual(toOf(n)) || (n > 0 && qual(toOf(n - 1))) : qual(to0), over = won && (!multi || Math.max(sets[0], sets[1]) >= need), to = toOf(n);
  let sp = false, mp = false;
  if (!won) for (const t of [0, 1]) { const a = sc[t], b = sc[1 - t]; if ((a >= to - 1 && a > b) || (!six && a >= to + 1)) { sp = true; if (!multi || sets[t] === need - 1) mp = true; } }
  return { won, over, sp, mp, deuce: !won && sc[0] === sc[1] && sc[0] >= to - 1, swap: six && bo > 1 && n === bo - 1 && !won && Math.max(sc[0], sc[1]) === 8 };
}
// 比賽事件（伺服器的比賽核心裡是空殼）：'serve'＝發球哨、'point'＝得分（win, why, by, kind；by＝null 是對手失誤送分）
function vbAudioEvent(type, win, why, by, kind) {
  try {
    if (type === 'serve') { ambStopDj(0.6); ambClapStop(); AMB.rally = 0; AMB.oohN = 0; AMB.hush = true; AMB.lastSpk = 0; return; }
    if (type !== 'point') return;
    const S = ambScoreState();
    // 哨音：一般得分短哨、局末長哨、比賽結束兩聲長哨
    sfx(S.won ? 'whistleL' : 'whistle', 1); if (S.over) setTimeout(() => sfx('whistleL', 1), 1400);
    if (!AMB.mur) return;
    const rally = AMB.rally; AMB.hush = false; AMB.rally = 0; AMB.lastSpk = 0;
    const err = by === null, big = S.won || rally >= 8 || kind === 'block' || kind === 'serve';
    if (err) { ambPlay('aww', { gain: 0.65 }); ambPlay('applause', { at: 0.7, gain: 0.3 }); }
    else { ambPlay(big ? 'cheerBig' : 'cheer', { gain: big ? 0.85 : 0.65 }); ambPlay('applause', { at: 0.25, gain: big ? 0.6 : 0.4 }); }
    ambPlay('beep', { at: 0.6, gain: 0.4 });
    if (S.swap && AMB.swapSet !== VM.setNo) { AMB.swapSet = VM.setNo; ambPlay('horn', { at: 1.2, gain: 0.6 }); }
    ambStopDj(0.3); ambClapStop();
    const now = performance.now();
    if (S.over) { AMB.dj = ambPlay('dj' + (AMB.djI++ % 3), { mus: true, at: 1.8, fade: 0.8, loop: true, gain: 0.7 }); AMB.djEnd = now + 16000; }
    else if (S.sp || S.deuce) { ambPlay('boom', { at: 0.9, gain: 0.75 }); AMB.dj = ambPlay('tense', { mus: true, at: 1.3, fade: 0.6, loop: true, gain: 0.6 }); AMB.djEnd = now + 25000; ambClapStart(1.6); }
    else { AMB.dj = ambPlay('dj' + (AMB.djI++ % 3), { mus: true, at: 1.2, fade: 0.5, loop: true, gain: 0.55 }); AMB.djEnd = now + (S.won ? 24000 : 10000); }
  } catch (e) { console.warn('[氣氛音效]', e); }
}
