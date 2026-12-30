// 12-25 盃賽隊伍空間：網頁的收送和語音（window.VBCupRoom）。畫面在 js/cup-room.js，台北在 server/shared/cup-room.mjs，格式：交接\盃賽隊伍空間_格式.md
//   走大廳連線（VBPartyBridge）；自己畫的、拖的、選的先變，之後以台北為準
//   語音：隊友之間直接連（跟比賽語音 07-z-voice.js 同一套做法），台北只牽線。預設只聽，按了才跟瀏覽器要麥克風
const HOMES = { 2: [[750, 600], [250, 600]], 4: [[750, 750], [250, 750], [250, 250], [750, 250]], 6: [[820, 780], [820, 260], [500, 220], [180, 260], [180, 780], [500, 800]] };   // 幾人制的站位（台北 cup-room.mjs 一樣）；幾人制＝台北送來幾個球員
let HOME = HOMES[6];
const SEG = 40, TICK = 250, HOLD = 1200, clamp = (v) => Math.max(0, Math.min(1000, Math.round(+v || 0)));
const br = () => window.VBPartyBridge, send = (m) => !!br()?.online && !!br().send({ k: 'cr', id, ...m });

let seen, id = null, asked = 0, tick = 0, seq = Date.now() % 1e9 * 100, cur = null, n = 0, pend = null, clearing = null;
const subs = [], out = new Map() /* 線號 → 還沒送的點 */, moved = new Map() /* 第幾個球員 → 還沒送的位置 */, held = new Map() /* 剛拖過：先不聽台北的 */, srvTok = HOME.map((p) => p.slice());
const state = { ok: false, why: '', me: null, bench: false, team: [], strokes: [], tokens: HOME.map((p) => p.slice()), pos: Array(HOME.length).fill(null), chat: [] };
const tell = (k) => { for (const f of subs) try { f(k); } catch (e) { console.error(e); } };
const sidOf = (s) => state.me + '.' + s, numOf = (sid) => +sid.slice(sid.lastIndexOf('.') + 1);

function reset() { state.ok = false; state.me = null; state.bench = false; state.team = []; state.strokes = []; state.tokens = HOME.map((p) => p.slice()); state.pos = Array(HOME.length).fill(null); state.chat = []; srvTok.length = 0; HOME.forEach((p, k) => { srvTok[k] = p.slice(); }); out.clear(); moved.clear(); held.clear(); cur = pend = clearing = null; }
function ask() { asked = Date.now(); if (!br()?.online) { state.why = 'offline'; return; } if (!br().cr) { state.why = br().cr === undefined ? '' : 'old-server'; return; } state.why = ''; send({ e: 'open' }); }
function open(v) { if (!Number.isInteger(v) || v <= 0) return; if (id !== null && id !== v) close(); if (id === v && state.ok) return; id = v; ask(); if (!tick) tick = setInterval(step, TICK); tell('state'); }
function close() { if (id === null) return; vcOff(); send({ e: 'close' }); id = null; clearInterval(tick); tick = 0; reset(); state.why = ''; tell('state'); }
function lost(why) { if (!state.ok && state.why === why) return; state.ok = false; state.why = why; cur = null; out.clear(); moved.clear(); vcDrop(); tell('state'); }   // 畫面先留著原本的樣子，連回來台北會送整份

// ── 每 0.25 秒：把畫的、拖的合成一則送出去；順便看連線 ──
function step() {
  if (id === null) return;
  if (!br()?.online) { lost('offline'); return; }
  if (!state.ok) { const flag = seen; seen = br().cr; if (state.why !== 'not-member' && state.why !== 'ended' && (Date.now() - asked > 6000 && (br().cr || state.why === 'old-server') || flag !== br().cr)) { ask(); tell('state'); } return; }
  const d = [], t = [...moved].map(([k, p]) => [k, ...p]); moved.clear();
  for (const [s, o] of out) {
    if (d.length >= 4) break;
    if (o.p.length > SEG * 4) { const keep = []; for (let i = 0; i < o.p.length; i += 4) keep.push(o.p[i], o.p[i + 1]); keep.push(...o.p.slice(-2)); o.p = keep; }   // 畫太快：隔一點送，免得別人看到的越來越慢
    const p = o.p.splice(0, SEG * 2), z = o.end && !o.p.length; if (!p.length && !z) continue; d.push([s, o.c, p, ...(z ? [1] : [])]); if (z) out.delete(s);
  }
  if (d.length || t.length) send({ e: 'w', ...(d.length ? { d } : {}), ...(t.length ? { t } : {}) });
  for (const [k, at] of held) if (Date.now() - at > HOLD) { held.delete(k); if (String(state.tokens[k]) !== String(srvTok[k])) { state.tokens[k] = srvTok[k].slice(); tell('token'); } }
  if (pend && Date.now() - pend.at > 3000) { pend = null; }
  vcStep();
}

// ── 畫 ──
function penStart(c) { if (!state.ok) return; if (cur) penEnd(); const s = ++seq; cur = { s, id: sidOf(s), m: state.me, c: [0, 1, 2, 3].includes(c) ? c : 0, p: [] }; }
function penMove(x, y) {
  if (!cur || !state.ok || cur.p.length >= 800) return; x = clamp(x); y = clamp(y);
  if (!cur.p.length) { state.strokes.push(cur); if (clearing) clearing.add(cur.id); out.set(cur.s, { c: cur.c, p: [], end: false }); }
  cur.p.push(x, y); out.get(cur.s)?.p.push(x, y); tell('draw');
}
function penEnd() { if (!cur) return; const o = out.get(cur.s); if (o) o.end = true; cur = null; }
function undo() { if (!state.ok) return; const i = state.strokes.findLastIndex((s) => s.m === state.me); if (i < 0) return; const s = state.strokes[i]; if (s === cur) cur = null; state.strokes.splice(i, 1); const k = numOf(s.id); out.delete(k); send({ e: 'u', s: k }); tell('draw'); }
function clear() { if (!state.ok) return; cur = null; out.clear(); moved.clear(); held.clear(); state.strokes = []; HOME.forEach((p, k) => { state.tokens[k] = p.slice(); srvTok[k] = p.slice(); }); clearing = new Set(); send({ e: 'x' }); tell('draw'); tell('token'); }
function token(k, x, y) { if (!state.ok || !(k >= 0 && k < HOME.length)) return; state.tokens[k] = [clamp(x), clamp(y)]; moved.set(k, state.tokens[k].slice()); held.set(k, Date.now()); tell('token'); }
function pick(k) {
  if (!state.ok || state.bench || !Number.isInteger(k) || k < -1 || k >= HOME.length || (k >= 0 && state.pos[k] && state.pos[k] !== state.me)) return;
  pend = { k, n: ++n, at: Date.now() }; overlay(state.pos); send({ e: 'p', s: k, n }); tell('pos');
}
function overlay(pos) { state.pos = pos.slice(); if (!pend) return; if (pend.k >= 0 && pos[pend.k] && pos[pend.k] !== state.me) return; state.pos = state.pos.map((m) => (m === state.me ? null : m)); if (pend.k >= 0) state.pos[pend.k] = state.me; }
let said = 0;
function say(t) { t = String(t || '').trim(); if (!state.ok || !t || [...t].length > 80 || Date.now() - said < 850) return false; if (!send({ e: 'c', t })) return false; said = Date.now(); return true; }

// ── 收 ──
const line = ([sid, c, p]) => ({ id: sid, m: sid.slice(0, sid.lastIndexOf('.')), c, p: p.slice() });
function team(t) { state.team = t; state.bench = !!t.find((x) => x.m === state.me)?.bench; if (state.bench) pend = null; }
const mineNow = (k) => moved.has(k) || Date.now() - (held.get(k) || 0) < 400;   // 我正在拖這個球員
function op(o, ch) {
  const [k, a, b, c, by] = o;
  if (k === 'd') { let s = state.strokes.find((x) => x.id === a); if (a.startsWith(state.me + '.')) return; if (!s) state.strokes.push(s = line([a, b, []])); s.p.push(...c); ch.add('draw'); }
  if (k === 'u') { const i = state.strokes.findIndex((x) => x.id === a); if (i >= 0) { if (state.strokes[i] === cur) cur = null; state.strokes.splice(i, 1); out.delete(numOf(a)); ch.add('draw'); } }
  if (k === 'x') {
    if (a === state.me && clearing) { state.strokes = state.strokes.filter((s) => clearing.has(s.id)); clearing = null; }   // 自己清的：按完又畫的留著
    else { out.clear(); state.strokes = []; if (cur) { cur.p = cur.p.slice(-2); state.strokes.push(cur); out.set(cur.s, { c: cur.c, p: cur.p.slice(), end: false }); } HOME.forEach((p, i) => { srvTok[i] = p.slice(); if (!mineNow(i)) { held.delete(i); state.tokens[i] = p.slice(); } }); ch.add('token'); }
    ch.add('draw');
  }
  if (k === 's') { state.strokes = a.map(line); clearing = null; cur = null; out.clear(); b.forEach((p, i) => { srvTok[i] = p.slice(); state.tokens[i] = p.slice(); }); ch.add('draw').add('token'); }   // 清太多次台北不收：照台北的樣子
  if (k === 't') { srvTok[a] = [b, c]; if (!held.has(a) || by !== state.me && !mineNow(a)) { held.delete(a); state.tokens[a] = [b, c]; ch.add('token'); } }
  if (k === 'p') { overlay(a); ch.add('pos'); }
  if (k === 'c') { state.chat.push(a); state.chat = state.chat.slice(-20); ch.add('chat'); }
  if (k === 'w') { team(a); ch.add('state'); }
  if (k === 'v') { VC.list = new Map(a); vcSync(); ch.add('voice'); }
}
addEventListener('vb-cr', (ev) => {
  const m = ev.detail; if (!m) return;
  if (m.e === 'hint') { tell('hint'); return; }
  if (id === null || m.id !== id) return;
  if (m.e === 'all') {
    const back = VC.on; HOME = HOMES[m.tokens.length] || HOMES[6]; reset(); Object.assign(state, { ok: true, why: '', me: m.me, strokes: m.strokes.map(line), tokens: m.tokens.map((p) => p.slice()), pos: m.pos, chat: m.chat }); team(m.team); m.tokens.forEach((p, k) => { srvTok[k] = p.slice(); });
    VC.list = new Map(m.voice || []); if (back) vcJoin(); tell('state');
  } else if (m.e === 'b') { if (!state.ok) return; const ch = new Set(); for (const o of m.o) op(o, ch); for (const k of ch) tell(k); }
  else if (m.e === 'pa') { if (pend && m.n === pend.n) pend = null; overlay(m.pos); tell('pos'); }
  else if (m.e === 'gone') { const net = m.why === 'offline'; vcDrop(); if (!net) { vcOff(); reset(); } state.ok = false; state.why = m.why; asked = Date.now(); tell(net ? 'state' : 'gone'); }
  else if (m.e === 'ice') { VC.ice = Array.isArray(m.ice) ? m.ice : []; voice.relay = !!m.relay; vcSync(); tell('voice'); }
  else if (m.e === 'voff') { vcOff(true); }   // 同一個帳號在別的分頁開了語音
  else if (m.e === 'v') vcSignal(m.f, m.s);
});
addEventListener('vb-party-ready', () => { if (id !== null) { state.ok = false; ask(); tell('state'); } });   // 大廳連線重新接上：重新打開（台北只認那條連線）

// ── 語音 ──
const VC = { on: false, ice: null, list: new Map(), pcs: new Map(), fails: new Map(), q: [], mic: null, micAsk: 0, at: 0, blocked: false };
const voice = { listening: false, micOn: false, peers: [], relay: true, on: (v) => { if (v) vcOn(); else vcOff(); }, mic: (v) => vcMic(!!v) };
function vcOn() { if (VC.on || !state.ok) return; if (typeof RTCPeerConnection !== 'function') { br()?.notify?.('這個瀏覽器不能用語音'); return; } VC.on = voice.listening = true; vcJoin(); tell('voice'); }
function vcJoin() { VC.fails.clear(); send({ e: 'v', on: 1, mic: voice.micOn ? 1 : 0, ...(VC.ice && Date.now() - VC.at < 3600e3 ? {} : { ice: 1 }) }); if (!VC.ice || Date.now() - VC.at >= 3600e3) VC.at = Date.now(); vcSync(); }
function vcDrop() { for (const m of [...VC.pcs.keys()]) vcClose(m); VC.q = []; VC.list = new Map(); vcPeers(); }   // 大廳連線斷了：語音先停，接回來再重連
function vcOff(quiet) { if (!VC.on) return; VC.on = voice.listening = voice.micOn = false; VC.micAsk++; if (!quiet) send({ e: 'v', on: 0 }); vcDrop(); stopMic(); tell('voice'); }
function stopMic() { VC.mic?.getTracks().forEach((t) => t.stop()); VC.mic = null; }
async function vcMic(on) {
  const k = ++VC.micAsk;
  if (!on) { voice.micOn = false; apply(); stopMic(); vcTell(); return; }
  if (!VC.on) vcOn(); if (!VC.on) return; voice.micOn = true; tell('voice');
  globalThis.VBSettings?.audioMic?.();   // 12-25 iPhone：用麥克風前先放掉「只播放」
  let s = null, e0 = null; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { e0 = e; }
  if (k !== VC.micAsk || !VC.on) { s?.getTracks().forEach((t) => t.stop()); return; }   // 等的時候又關掉了
  if (!s) { voice.micOn = false; br()?.notify?.(e0?.name === 'NotAllowedError' ? '麥克風沒有開放，隊友聽不到你' : '找不到麥克風'); tell('voice'); return; }
  stopMic(); VC.mic = s; const tr = s.getAudioTracks()[0]; if (tr) tr.onended = () => { if (VC.mic === s) vcMic(false); }; apply(); vcTell();
}
const track = () => (voice.micOn && VC.mic?.getAudioTracks()[0]) || null;
function apply() { for (const P of VC.pcs.values()) P.tx?.sender.replaceTrack(track()).catch(() => {}); }
function vcTell() { if (VC.on) send({ e: 'v', on: 1, mic: voice.micOn ? 1 : 0 }); tell('voice'); }
const sig = (m, s) => VC.q.push([m, s]);
function vcClose(m) { const P = VC.pcs.get(m); if (!P) return; VC.pcs.delete(m); try { P.pc.close(); } catch { /* 已關 */ } if (P.a) { P.a.srcObject = null; P.a.remove(); } }
function vcFail(P) { if (VC.pcs.get(P.m) !== P) return; vcClose(P.m); const f = VC.fails.get(P.m) || { n: 0 }; f.n++; f.at = Date.now(); VC.fails.set(P.m, f); sig(P.m, { bye: 1 }); vcPeers(); }   // 8 秒後再試；連兩次才寫「連不到」
function pcOf(m, num) {
  vcClose(m); const pc = new RTCPeerConnection({ iceServers: VC.ice || [], bundlePolicy: 'max-bundle' }), P = { m, n: num, pc, q: [], out: [], sent: false, at: Date.now(), tx: null, a: null, ok: false, talk: false, lost: 0 }; VC.pcs.set(m, P);
  pc.onicecandidate = (e) => { if (!e.candidate || VC.pcs.get(m) !== P) return; const c = e.candidate.toJSON(); if (P.sent) sig(m, { c, n: num }); else P.out.push(c); };
  pc.ontrack = (e) => { const a = P.a || (P.a = document.createElement('audio')); a.autoplay = true; a.srcObject = e.streams?.[0] || new MediaStream([e.track]); if (!a.isConnected) document.body.append(a); a.play().catch(() => { VC.blocked = true; }); };
  pc.onconnectionstatechange = () => { if (VC.pcs.get(m) !== P) return; const s = pc.connectionState; if (s === 'connected') { P.ok = true; P.lost = 0; VC.fails.delete(m); slim(P); } else if (s === 'disconnected') P.lost ||= Date.now(); else if (s === 'failed') vcFail(P); vcPeers(); };
  return P;
}
function slim(P) { try { const s = P.tx.sender, p = s.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; p.encodings[0].maxBitrate = 24000; s.setParameters(p).catch(() => {}); } catch { /* 舊瀏覽器用預設 */ } }
function sdp(P, type) { sig(P.m, { sdp: P.pc.localDescription.sdp, type, n: P.n }); P.sent = true; for (const c of P.out.splice(0)) sig(P.m, { c, n: P.n }); }
const drain = (P) => { for (const c of P.q.splice(0)) P.pc.addIceCandidate(c).catch(() => {}); };
async function offer(m) { const P = pcOf(m, Math.random() * 1e9 | 0); try { P.tx = P.pc.addTransceiver('audio', { direction: 'sendrecv' }); if (track()) P.tx.sender.replaceTrack(track()).catch(() => {}); await P.pc.setLocalDescription(await P.pc.createOffer()); if (VC.pcs.get(m) === P) sdp(P, 'offer'); } catch { vcFail(P); } }
async function answer(m, s) {
  const P = pcOf(m, s.n); try { await P.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp }); P.tx = P.pc.getTransceivers()[0] || null; if (P.tx) { P.tx.direction = 'sendrecv'; if (track()) P.tx.sender.replaceTrack(track()).catch(() => {}); }
    await P.pc.setLocalDescription(await P.pc.createAnswer()); if (VC.pcs.get(m) !== P) return; sdp(P, 'answer'); drain(P); } catch { vcFail(P); }
}
function vcSignal(m, s) {
  if (!VC.on || !VC.ice || !s || !VC.list.has(m)) return;
  if (s.bye) { const P = VC.pcs.get(m); if (P && !P.ok) { const f = VC.fails.get(m) || { n: 0 }; f.n++; f.at = Date.now(); VC.fails.set(m, f); } vcClose(m); vcPeers(); return; }   // 對方說連不上：兩邊都要寫得出來
  if (s.hi) { const P = VC.pcs.get(m); if (state.me < m && P && Date.now() - P.at > 5000) { vcClose(m); vcSync(); } return; }   // 對方那邊已經沒有這條了、我還以為連著：重連（失敗次數不清，才寫得出「連不到」）
  if (s.sdp && s.type === 'offer') { if (m < state.me) { answer(m, s); vcPeers(); } return; }
  const P = VC.pcs.get(m); if (!P || (s.n != null && s.n !== P.n)) return;   // 舊連線的
  if (s.sdp && s.type === 'answer') { if (P.pc.signalingState === 'have-local-offer') P.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }).then(() => drain(P)).catch(() => vcFail(P)); return; }
  if (s.c) { if (P.pc.remoteDescription) P.pc.addIceCandidate(s.c).catch(() => {}); else if (P.q.length < 40) P.q.push(s.c); }
}
// 誰該連誰：代號小的發起；一次只發起一個，不同時連七個（牽線訊息很大）
function vcSync() {
  if (!VC.on || !state.ok) { vcPeers(); return; }
  for (const m of [...VC.pcs.keys()]) if (!VC.list.has(m)) vcClose(m);
  for (const m of [...VC.fails.keys()]) if (!VC.list.has(m)) VC.fails.delete(m);
  if (VC.ice && VC.list.has(state.me) && ![...VC.pcs.values()].some((P) => !P.sent && state.me < P.m)) for (const m of VC.list.keys()) { const f = VC.fails.get(m); if (m > state.me && !VC.pcs.has(m) && (!f || Date.now() - f.at > 8000)) { offer(m); break; } }
  vcPeers();
}
function vcPeers() {
  const list = !VC.on ? [] : [...VC.list.keys()].filter((m) => m !== state.me).map((m) => { const P = VC.pcs.get(m), f = VC.fails.get(m); return { m, st: P?.ok && !P.lost ? '通了' : f?.n >= 2 ? '連不到' : '連線中', talk: !!P?.talk }; });
  if (JSON.stringify(list) !== JSON.stringify(voice.peers)) { voice.peers = list; tell('voice'); }
}
let nth = 0;
function vcStep() {
  if (!VC.on) return; const t = Date.now();
  if (!VC.ice && t - VC.at > 10000) { VC.at = t; send({ e: 'v', on: 1, mic: voice.micOn ? 1 : 0, ice: 1 }); }   // 通行證沒回來：再要一次
  if (VC.q.length) { const v = []; let size = 0; while (VC.q.length && v.length < 20) { const s = JSON.stringify(VC.q[0]).length; if (v.length && size + s > 12000) break; size += s; v.push(VC.q.shift()); } send({ e: 'v', v }); }
  for (const P of [...VC.pcs.values()]) {
    if (!P.ok && t - P.at > 15000 || P.lost && t - P.lost > 6000) { vcFail(P); continue; }
    try { const r = P.pc.getReceivers()[0]?.getSynchronizationSources?.()[0]; P.talk = !!r && performance.timeOrigin + performance.now() - (r.timestamp > 1e12 ? r.timestamp : performance.timeOrigin + r.timestamp) < 600 && (r.audioLevel || 0) > .015; } catch { P.talk = false; }
  }
  if (++nth % 4 === 0) { vcSync(); for (const m of VC.list.keys()) if (m < state.me && !VC.pcs.has(m) && nth % 24 === 0) sig(m, { hi: 1 }); }   // 我是回答的那邊、對方一直沒發起：叫他一聲
  else vcPeers();
}
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { if (!VC.blocked) return; VC.blocked = false; for (const P of VC.pcs.values()) P.a?.play().catch(() => { VC.blocked = true; }); }, true);   // 瀏覽器不准自動播：下一次點畫面再播

export const VBCupRoom = window.VBCupRoom = { open, close, on: (f) => { subs.push(f); }, state, penStart, penMove, penEnd, undo, clear, token, pick, say, voice };
