// 12-29 比賽氣氛音效一小段一小段做：慢手機（一個人聲要 5 毫秒）以前一口氣做 20～60 毫秒，開打後每次少畫 2～3 張
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/11-z-ambience.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const run = async (on, rally) => { let T = 1000, from = 1000, worst = 0, rests = 0, inRally = 0; const VM = { on, phase: 'serve' };
  const param = () => new Proxy({ value: 0 }, { get: (o, k) => k in o ? o[k] : () => {}, set: () => true });
  const node = (cost = 0) => { T += cost; if (VM.phase === 'rally' && T - VM.t > 25) inRally += cost; const N = { connect: (x) => x, start() {}, stop() {} }; for (const k of ['gain', 'frequency', 'Q', 'pan', 'detune']) N[k] = param(); return new Proxy(N, { set(o, k, v) { if (k === 'buffer' && v?.ir) T += 20; o[k] = v; return true; } }); };   // 殘響交給瀏覽器 20 毫秒（切不開）
  const buffer = (ch, len, sr) => { const d = Array.from({ length: ch }, () => new Float32Array(len).fill(0.5)); return { ir: len > sr * 1.5 && ch === 2, duration: len / sr, sampleRate: sr, numberOfChannels: ch, getChannelData: (c) => d[c] }; };
  class OAC { constructor(ch, len, sr) { this.ch = ch; this.len = len; this.sampleRate = sr; this.destination = node(); } createBuffer(...a) { return buffer(...a); } createGain() { return node(); } createBiquadFilter() { return node(); } createOscillator() { return node(2.5); } createBufferSource() { return node(1); } createConvolver() { return node(); } createStereoPanner() { return node(); } async startRendering() { const b = buffer(this.ch, this.len, this.sampleRate); seg(); from = T; return b; } }
  const seg = () => { worst = Math.max(worst, T - from); };
  const env = { OfflineAudioContext: OAC, performance: { now: () => T }, setTimeout: (f, ms) => { seg(); rests++; Promise.resolve().then(() => { T += ms; from = T; if (rally) { const p = Math.floor(T / 700) % 2 ? 'rally' : 'dead'; if (p !== VM.phase) { VM.phase = p; VM.t = T; } } f(); }); }, fxRandom: Math.random, sfxIR: (ac, rt) => buffer(2, ac.sampleRate * rt, ac.sampleRate), LOBBY_MODE: false, VM, RP: { on: false }, SFX: {}, VBSettings: { values: {} }, MAPX: {} };
  const A = new Function(...Object.keys(env), src + ';return { AMB, AMB_DEF, ambRender, ambIdle };')(...Object.values(env)); A.AMB.ac = new OAC(2, 1, 48000);
  for (const k of ['cheer', 'applause', 'clapU', 'aww']) { await A.ambIdle(); const b = await A.ambRender(A.AMB_DEF[k]); if (!b.getChannelData(0).length) ok(false, k + ' 沒做出來'); }
  return { worst, rests, inRally }; };
(async () => {
  const m = await run(true), w = await run(false);
  ok(m.worst <= 21, `開打後：一口氣最久 ${m.worst} 毫秒（切不開的殘響那一步 20 毫秒）`);
  ok(w.worst <= 30 && w.rests < m.rests, `還沒開打：一口氣最久 ${w.worst} 毫秒，早點做好（休息 ${w.rests} 次，開打後 ${m.rests} 次）`);
  const y = await run(true, true); ok(y.inRally === 0 && y.worst <= 21, `做到一半開始來回：停著，死球再接著做（來回中做了 ${y.inRally} 毫秒）`);
  process.exit(bad ? 1 : 0);
})();
