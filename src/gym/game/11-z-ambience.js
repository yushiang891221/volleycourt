// ---- 比賽氣氛音效（2026-12-06 使用者選 1／2／4／5）：球館環境底噪、觀眾反應、哨音種類＋記分板＋賽末點提示、死球時間 DJ 音樂、練習模式 lo-fi
//   不多傳任何連線訊息：只靠現有的發球哨、得分事件、碰球聲觸發；聲音來源是真實錄音（AMB_FILES、AMB_MUSIC）
//   音量：主音量 ×「觀眾與環境」（底噪、觀眾、記分板）或 ×「音樂」（DJ、緊張鼓點、lo-fi），在設定的音效分頁調
const AMB = { ac: null, out: null, mus: null, B: {}, P: {}, bed: null, mur: null, murG: -1, lofi: null, dj: null, djEnd: 0, match: false, clapT: 0, rally: 0, hush: false, lastSpk: 0, wowT: 0, oohN: 0, swapSet: -1 };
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
// 2026-12-06 使用者：合成的觀眾、底噪「太吵太假」、合成的音樂「不好聽」→ 全部改成真實錄音／真實音樂（可免費商用的素材，使用者挑過才放）。
//   音檔還沒放進來的項目就不出聲（清單空著＝這一種先關掉）。觀眾、底噪這類短音檔解碼成 AudioBuffer；音樂整首很長，用 <audio> 邊下邊播
const AMB_FILES = {
  // bed: ['assets/sfx/amb/gym-room.mp3'], murmur: ['assets/sfx/amb/crowd-murmur.mp3'],
  // cheer: [...], cheerBig: [...], applause: [...], aww: [...], ooh: [...], wow: [...], clapU: [...], beep: [...], boom: [...], horn: [...]
};
const AMB_MUSIC = { dj: [], tense: [], lofi: [] };   // 例：dj: ['assets/bgm/dj-1.mp3', …]
const AMB_CROWD = ['murmur', 'cheer', 'cheerBig', 'applause', 'aww', 'beep', 'wow', 'ooh', 'boom', 'clapU', 'horn'];
// 要用某段聲音：已經載好就回傳，沒有就開始載（同一種有幾個檔就隨機挑一個播）
function ambWant(name) {
  const list = AMB_FILES[name]; if (!list || !list.length || !AMB.ac) return null;
  if (AMB.B[name]) return AMB.B[name][Math.floor(fxRandom() * AMB.B[name].length)];
  if (!AMB.P[name]) AMB.P[name] = Promise.all(list.map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => AMB.ac.decodeAudioData(b)).catch((e) => { console.warn('[氣氛音效] 載入失敗', f, e); return null; })))
    .then((bufs) => { const ok = bufs.filter(Boolean); if (ok.length) AMB.B[name] = ok; });
  return null;
}
// 播一首音樂（<audio> 接到音樂音量）：from＝從整首的哪裡開始（0～1，DJ 隨機挑一段）
function ambMusic(kind, o = {}) {
  const list = AMB_MUSIC[kind]; if (!list || !list.length || !AMB.ac) return null;
  try {
    const ac = AMB.ac, el = new Audio(list[Math.floor(fxRandom() * list.length)]), g = ac.createGain(), gain = o.gain ?? 1;
    el.loop = !!o.loop; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    const src = ac.createMediaElementSource(el); src.connect(g).connect(AMB.mus); g.gain.value = 0;
    let dead = false;
    const go = () => { if (dead) return; if (o.from && isFinite(el.duration)) el.currentTime = el.duration * o.from * fxRandom(); el.play().then(() => { const t = ac.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + (o.fade || 0.5)); }).catch(() => {}); };
    const timer = setTimeout(() => { if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true }); }, (o.at || 0) * 1000);
    return { g, stop(fade = 0.6) { dead = true; clearTimeout(timer); const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); try { src.disconnect(); } catch (e) { /* 已拔掉 */ } }, fade * 1000 + 100); } };
  } catch (e) { return null; }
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
  if (match && !AMB.match) for (const k of AMB_CROWD) ambWant(k);   // 一進比賽就先載觀眾的聲音
  AMB.match = match;
  if (match && !AMB.mur) { AMB.mur = ambPlay('murmur', { loop: true, fade: 2, gain: 0.5 }); AMB.murG = 0.5; }
  else if (!match && AMB.mur) { AMB.mur.stop(1.5); AMB.mur = null; }
  if (AMB.mur) { const tgt = ambMurmurLevel(); if (Math.abs(tgt - AMB.murG) > 0.01) { AMB.murG = tgt; AMB.mur.g.gain.setTargetAtTime(tgt, AMB.ac.currentTime, 0.7); } }
  if (prac && !AMB.lofi) AMB.lofi = ambMusic('lofi', { loop: true, fade: 3, gain: 0.6 });
  else if (!prac && AMB.lofi) { AMB.lofi.stop(1.2); AMB.lofi = null; }
  if (!match) { if (AMB.dj) ambStopDj(0.8); if (AMB.clapT) ambClapStop(); AMB.rally = 0; }
  else if (AMB.dj && performance.now() > AMB.djEnd) ambStopDj(1.2);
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
    if (!AMB.match) return;
    const rally = AMB.rally; AMB.hush = false; AMB.rally = 0; AMB.lastSpk = 0;
    const err = by === null, big = S.won || rally >= 8 || kind === 'block' || kind === 'serve';
    if (err) { ambPlay('aww', { gain: 0.65 }); ambPlay('applause', { at: 0.7, gain: 0.3 }); }
    else { ambPlay(big ? 'cheerBig' : 'cheer', { gain: big ? 0.85 : 0.65 }); ambPlay('applause', { at: 0.25, gain: big ? 0.6 : 0.4 }); }
    ambPlay('beep', { at: 0.6, gain: 0.4 });
    if (S.swap && AMB.swapSet !== VM.setNo) { AMB.swapSet = VM.setNo; ambPlay('horn', { at: 1.2, gain: 0.6 }); }
    ambStopDj(0.3); ambClapStop();
    const now = performance.now();
    if (S.over) { AMB.dj = ambMusic('dj', { at: 1.8, fade: 0.8, from: 0.6, gain: 0.7 }); AMB.djEnd = now + 16000; }
    else if (S.sp || S.deuce) { ambPlay('boom', { at: 0.9, gain: 0.75 }); AMB.dj = ambMusic(AMB_MUSIC.tense.length ? 'tense' : 'dj', { at: 1.3, fade: 0.6, loop: true, from: 0.6, gain: 0.6 }); AMB.djEnd = now + 25000; ambClapStart(1.6); }
    else { AMB.dj = ambMusic('dj', { at: 1.2, fade: 0.5, from: 0.6, gain: 0.55 }); AMB.djEnd = now + (S.won ? 24000 : 10000); }
  } catch (e) { console.warn('[氣氛音效]', e); }
}
