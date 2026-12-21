// ---- 12-21 比賽語音（使用者「比賽可以做語音系統嗎」→ 範圍：積分賽組隊、自訂房間、盃賽，三種都只跟隊友講）
// 做法（為什麼這樣做見 server/shared/voice.mjs）：
//   - 隊友之間 WebRTC 直接連，聲音不經過台北；台北只把牽線訊息轉給那一個隊友、發轉接通行證（直連不上才走 Cloudflare 轉接）
//   - 預設關閉；打開後先只聽，第一次按住講話才跟瀏覽器要麥克風（iPhone 一開麥克風遊戲聲音會變，只聽的人不受影響）
//   - 按住才送聲音：放開就整個停送（replaceTrack(null)），不是送靜音，省流量
//   - 積分賽只跟同一個組隊的隊友（隨機配到的陌生人沒有語音）；盃賽同隊都可以；自訂房間照比賽隊伍
//   - 走 Ably 備用線路時不開（那條是廣播，牽線訊息裡有網路位址，不能讓全房間看到）
// 這個檔的函式只被畫面用到：收訊息走 globalThis.vbVoice（07-net.js netJoin／netLeave），伺服器比賽核心（build-headless）不會抓進去
const VC = { want: false, info: null, infoAsk: 0, infoN: 0, ice: null, iceAsk: 0, iceN: 0, relay: 0, pcs: new Map(), hiAt: new Map(), mic: null, micAsk: null, talk: false, mute: new Set(), ui: null, failNoted: false };
try { VC.want = localStorage.getItem('vb.voice') === '1'; } catch (e) { /* 存不了就每次預設關 */ }
const VC_ICON = {
  head: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="3" y="13" width="5" height="7" rx="2" fill="currentColor"/><rect x="16" y="13" width="5" height="7" rx="2" fill="currentColor"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="3" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  spk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path class="vc-w" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="vc-x" d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};
const vcLocal = () => !!(NET.tx && !NET.tx.kind && new URLSearchParams(location.search).has('localnet'));   // 本機兩個分頁測試（BroadcastChannel）
const vcLink = () => NET.on && !!NET.tx && (/^cf/.test(NET.tx.kind || '') || vcLocal());
const vcTeams = () => (window.__gym && window.__vcTeams) || (VM.on ? VM.team : null);   // __vcTeams：除錯網址（&debug）測試用，兩個分頁不用真的開一場
const vcMyTeam = () => { const T = vcTeams(); return !T ? -1 : T[0].includes(NET.me) ? 0 : T[1].includes(NET.me) ? 1 : -1; };
function vcCan() { return !LOBBY_MODE && !CUP_WATCH && typeof RTCPeerConnection === 'function' && vcLink() && vcMyTeam() >= 0; }
function vcMates() {
  const t = vcMyTeam(); if (t < 0 || !VC.info) return [];
  return vcTeams()[t].filter((id) => id !== NET.me && NET.peers.has(id) && (!VC.info.mates || VC.info.mates.has(id)));
}
const vcName = (id) => (VM.names && VM.names[id]) || (NET.peers.get(id) || {}).n || '隊友';
function vcSend(id, s) { if (NET.on && NET.tx) NET.tx.publish('vc', { to: id, s }); }

// ---- 連線（一個隊友一條）：id 小的那邊發起，另一邊只回答，不會兩邊同時發起撞在一起
function vcClose(id, bye) {
  const P = VC.pcs.get(id); if (!P) return;
  VC.pcs.delete(id);
  try { P.pc.close(); } catch (e) { /* ignore */ }
  if (P.audio) { P.audio.srcObject = null; P.audio.remove(); }
  const p2 = NET.peers.get(id); if (p2 && p2.tag) p2.tag.element.classList.remove('vc-talk');
  if (bye) vcSend(id, { bye: 1 });
}
function vcFail(id, why) {
  const P = VC.pcs.get(id);
  if (P && !VC.failNoted && !netQuiet()) { VC.failNoted = true; globalThis.errReport?.note('net', '語音連不上', { why: String((why && why.message) || why || '').slice(0, 60), relay: VC.relay, ok: P.ok ? 1 : 0 }); }
  vcClose(id, true); VC.hiAt.set(id, Date.now());   // 5 秒後再打招呼重連
}
function vcPc(id, n) {
  vcClose(id, false);
  const pc = new RTCPeerConnection({ iceServers: VC.ice || [], bundlePolicy: 'max-bundle' });
  const P = { id, n, pc, q: [], out: [], sent: false, audio: null, at: performance.now(), tx: null, ok: false, talking: false };   // out：自己的位址先排著，等描述送出去才送（不然對方還不認得這條連線，會丟掉）
  VC.pcs.set(id, P);
  pc.onicecandidate = (e) => { if (!e.candidate || VC.pcs.get(id) !== P) return; const c = e.candidate.toJSON(); if (P.sent) vcSend(id, { c, n }); else P.out.push(c); };
  pc.ontrack = (e) => {
    const a = P.audio || (P.audio = document.createElement('audio'));
    a.autoplay = true; a.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]); a.muted = VC.mute.has(id);
    if (!a.isConnected) document.body.appendChild(a);
    a.play().catch(() => { VC.blocked = true; });   // 還沒點過畫面：瀏覽器不准自動播，下一次點畫面／按鍵再播
  };
  pc.onconnectionstatechange = () => {
    if (VC.pcs.get(id) !== P) return;
    const st = pc.connectionState;
    if (st === 'connected') { P.ok = true; P.lost = 0; if (P.tx) vcBitrate(P); }
    else if (st === 'disconnected') P.lost = P.lost || performance.now();
    else if (st === 'failed') vcFail(id, 'failed');
  };
  return P;
}
function vcBitrate(P) {   // 單聲道 24 kbps 以內（講話夠清楚、流量小）
  try { const s = P.tx.sender, p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; p.encodings[0].maxBitrate = 24000; s.setParameters(p).catch(() => {}); } catch (e) { /* 舊瀏覽器不支援就用預設 */ }
}
const vcTrack = () => (VC.talk && VC.mic ? VC.mic.getAudioTracks()[0] || null : null);
async function vcOffer(id) {
  const P = vcPc(id, (Math.random() * 1e9) | 0);
  P.tx = P.pc.addTransceiver('audio', { direction: 'sendrecv' });
  const tr = vcTrack(); if (tr) P.tx.sender.replaceTrack(tr).catch(() => {});
  try {
    await P.pc.setLocalDescription(await P.pc.createOffer());
    if (VC.pcs.get(id) === P) vcSdp(P, 'offer');
  } catch (e) { vcFail(id, e); }
}
async function vcAnswer(id, s) {
  const P = vcPc(id, s.n);
  try {
    await P.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
    P.tx = P.pc.getTransceivers()[0] || null;
    if (P.tx) { P.tx.direction = 'sendrecv'; const tr = vcTrack(); if (tr) P.tx.sender.replaceTrack(tr).catch(() => {}); }
    await P.pc.setLocalDescription(await P.pc.createAnswer());
    if (VC.pcs.get(id) !== P) return;
    vcSdp(P, 'answer');
    vcFlush(P);
  } catch (e) { vcFail(id, e); }
}
function vcSdp(P, type) { vcSend(P.id, { sdp: P.pc.localDescription.sdp, type, n: P.n }); P.sent = true; for (const c of P.out.splice(0)) vcSend(P.id, { c, n: P.n }); }
function vcFlush(P) { for (const c of P.q.splice(0)) P.pc.addIceCandidate(c).catch(() => {}); }
function vcSignal(from, s) {
  if (!s || typeof s !== 'object' || !vcCan() || !vcMates().includes(from)) return;   // 收的這邊也檢查是不是隊友（自訂房間伺服器不知道隊伍）
  if (s.bye) { vcClose(from, false); return; }
  if (!VC.want || !VC.ice) return;
  if (s.hi) {
    if (VC.pcs.has(from)) return;
    if (NET.me < from) vcOffer(from);
    else if (Date.now() - (VC.hiAt.get(from) || 0) > 1500) { VC.hiAt.set(from, Date.now()); vcSend(from, { hi: 1 }); }   // 我是回答的那邊：回一聲，讓對方發起
    return;
  }
  if (s.sdp && s.type === 'offer') { if (from < NET.me) vcAnswer(from, s); return; }
  const P = VC.pcs.get(from); if (!P || (s.n != null && s.n !== P.n)) return;   // 舊連線的訊息
  if (s.sdp && s.type === 'answer') { if (P.pc.signalingState === 'have-local-offer') P.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }).then(() => vcFlush(P)).catch((e) => vcFail(from, e)); return; }
  if (s.c) { if (P.pc.remoteDescription) P.pc.addIceCandidate(s.c).catch(() => {}); else if (P.q.length < 40) P.q.push(s.c); }
}

// ---- 麥克風：第一次按住講話才要；之後留著（每次重新要會慢、iPhone 會一直問）
function vcMic() {
  if (VC.mic) return Promise.resolve(VC.mic);
  if (!VC.micAsk) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('這個瀏覽器不能用麥克風', 2500); return Promise.resolve(null); }
    VC.micAsk = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then((s) => { VC.micAsk = null; if (!VC.want) { s.getTracks().forEach((t) => t.stop()); return null; } VC.mic = s; return s; },
        (e) => { VC.micAsk = null; toast(e && e.name === 'NotAllowedError' ? '麥克風沒有開放，隊友聽不到你' : '找不到麥克風', 2500); return null; });
  }
  return VC.micAsk;
}
async function vcTalk(on) {
  if (on && (!VC.want || !VC.pcs.size && !vcMates().length)) return;
  if (on === VC.talk) return;
  VC.talk = on; vcUiState();
  if (on && !(await vcMic())) { VC.talk = false; vcUiState(); return; }
  const tr = vcTrack();
  for (const P of VC.pcs.values()) if (P.tx) P.tx.sender.replaceTrack(tr).catch(() => {});
}
function vcSetWant(on) {
  VC.want = on; try { localStorage.setItem('vb.voice', on ? '1' : '0'); } catch (e) { /* ignore */ }
  if (!on) vcDown(); else VC.hiAt.clear();
  vcUiState();
}
function vcDown() {   // 關掉語音、離開房間、不能用了：連線全斷、麥克風還給系統
  VC.talk = false;
  for (const id of [...VC.pcs.keys()]) vcClose(id, vcLink());
  if (VC.mic) { VC.mic.getTracks().forEach((t) => t.stop()); VC.mic = null; }
  VC.hiAt.clear();
}

// ---- 畫面：左邊一顆耳機鍵（開／關）；打開後多一顆麥克風（按住講話）＋隊友名單（點名字單獨靜音，講話時亮）
function vcUiBuild() {
  const root = document.createElement('div'); root.className = 'vc'; root.hidden = true;
  root.innerHTML = `<button type="button" class="vc-on" aria-label="語音">${VC_ICON.head}</button><button type="button" class="vc-mic" aria-label="按住講話">${VC_ICON.mic}<b></b></button><ul class="vc-list"></ul>`;
  const on = root.querySelector('.vc-on'), mic = root.querySelector('.vc-mic'), list = root.querySelector('.vc-list');
  on.addEventListener('click', (e) => { e.stopPropagation(); vcSetWant(!VC.want); toast(VC.want ? '語音開啟：只有隊友聽得到' : '語音關閉', 1600); });
  const up = (e) => { e.stopPropagation(); vcTalk(false); };
  mic.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { mic.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } vcTalk(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) mic.addEventListener(ev, up);
  mic.addEventListener('contextmenu', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return; e.stopPropagation();
    const id = b.dataset.id; if (VC.mute.has(id)) VC.mute.delete(id); else VC.mute.add(id);
    const P = VC.pcs.get(id); if (P && P.audio) P.audio.muted = VC.mute.has(id);
    VC.ui.key = ''; vcUiState();
  });
  for (const ev of ['pointerdown', 'touchstart']) root.addEventListener(ev, (e) => e.stopPropagation());   // 不要當成點場地／搖桿
  ($('walk-ui') || document.body).appendChild(root);
  VC.ui = { root, mic, list, key: '' };
}
function vcUiState() {
  const u = VC.ui; if (!u) return;
  u.root.dataset.on = VC.want ? '1' : '0'; u.root.classList.toggle('talk', VC.talk);
  const k = typeof VBSettings !== 'undefined' && VBSettings.values?.keys?.talk;
  u.mic.querySelector('b').textContent = matchMedia('(pointer: coarse)').matches || !k ? '' : VBSettings.keyName(k);
}
function vcUi(show, mates) {
  if (!show) { if (VC.ui && !VC.ui.root.hidden) VC.ui.root.hidden = true; return; }
  if (!VC.ui) { vcUiBuild(); vcUiState(); }
  const u = VC.ui; if (u.root.hidden) { u.root.hidden = false; vcUiState(); }
  { const tm = document.getElementById('team-map'), r = tm && !tm.hidden ? tm.getBoundingClientRect() : null, top = r && r.height ? Math.round(r.bottom + 12) + 'px' : '';   // 有隊友小地圖：排在它下面（小地圖大小可以調）
    if (u.root.style.top !== top) u.root.style.top = top; }
  const key = mates.map((id) => `${id}|${vcName(id)}|${VC.mute.has(id) ? 1 : 0}|${VC.pcs.get(id)?.ok ? 1 : 0}`).join(',');
  if (key !== u.key) {
    u.key = key; u.list.textContent = '';
    for (const id of mates) {
      const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.dataset.id = id; b.className = (VC.pcs.get(id)?.ok ? 'on' : '') + (VC.mute.has(id) ? ' mute' : '');
      b.setAttribute('aria-label', (VC.mute.has(id) ? '取消靜音 ' : '靜音 ') + vcName(id));
      b.innerHTML = VC_ICON.spk; s.textContent = vcName(id); b.appendChild(s); li.appendChild(b); u.list.appendChild(li);
    }
  }
  for (const b of u.list.querySelectorAll('button[data-id]')) b.classList.toggle('talk', !!VC.pcs.get(b.dataset.id)?.talking);
}

// 誰在講話：看收到的聲音最近 0.6 秒有沒有音量（不另外送「我在講」的訊息）
function vcLevels() {
  const now = Date.now();
  for (const P of VC.pcs.values()) {
    let talking = false;
    try { const r = P.pc.getReceivers()[0], src = r && r.getSynchronizationSources ? r.getSynchronizationSources()[0] : null; talking = !!src && now - src.timestamp < 600 && (src.audioLevel || 0) > 0.015 && !VC.mute.has(P.id); } catch (e) { /* ignore */ }
    if (talking !== P.talking) { P.talking = talking; const p2 = NET.peers.get(P.id); if (p2 && p2.tag) p2.tag.element.classList.toggle('vc-talk', talking); }
  }
}
function vcTick() {
  if (!vcCan()) { if (VC.pcs.size || VC.mic || VC.talk) vcDown(); vcUi(false); return; }
  if (!VC.info && vcLocal()) VC.info = { mates: null };
  if (!VC.info) { if (VC.infoN < 4 && Date.now() - VC.infoAsk > 6000) { VC.infoAsk = Date.now(); VC.infoN++; NET.tx.publish('vc-ice', {}); } vcUi(false); return; }   // 先問伺服器能跟誰講（不拿通行證）；問 4 次都沒回＝台北還是舊版，這間房就不開語音
  const mates = vcMates();
  for (const id of [...VC.pcs.keys()]) if (!mates.includes(id)) vcClose(id, true);   // 換隊、離開了
  vcUi(mates.length > 0, mates);
  if (!VC.want || !mates.length) { if (VC.talk) vcTalk(false); return; }
  if (!VC.ice) { if (vcLocal()) VC.ice = []; else if (VC.iceN < 4 && Date.now() - VC.iceAsk > 8000) { VC.iceAsk = Date.now(); VC.iceN++; NET.tx.publish('vc-ice', { ice: 1 }); } return; }
  const now = Date.now(), t = performance.now();
  for (const id of mates) {
    const P = VC.pcs.get(id);
    if (P && ((P.lost && t - P.lost > 8000) || (!P.ok && t - P.at > 20000))) { vcFail(id, P.lost ? 'lost' : 'timeout'); continue; }   // 斷了 8 秒、20 秒都連不上：重來
    if (!P && now - (VC.hiAt.get(id) || 0) > 5000) { VC.hiAt.set(id, now); vcSend(id, { hi: 1 }); }   // 還沒連上：每 5 秒打一次招呼（對方剛打開語音、剛連回來）
  }
  vcLevels();
  if (VC.blocked) { VC.blocked = false; for (const P of VC.pcs.values()) if (P.audio && P.audio.paused) P.audio.play().catch(() => { VC.blocked = true; }); }
}
setInterval(vcTick, 250);
globalThis.vbVoice = {
  msg(t, d, from) {
    if (!d || typeof d !== 'object') return;
    if (t === 'vc-ice') {
      if (from !== SRV_ID) return;
      VC.info = { mates: Array.isArray(d.mates) ? new Set(d.mates) : null };
      if (Array.isArray(d.ice)) { VC.ice = d.ice; VC.relay = d.relay ? 1 : 0; }
      return;
    }
    if (t === 'vc') { if (d.to && d.to !== NET.me) return; vcSignal(from, d.s); }   // 台北已經只送給我；本機測試是廣播，自己挑
  },
  stop() { vcDown(); VC.info = null; VC.ice = null; VC.infoAsk = 0; VC.iceAsk = 0; VC.infoN = 0; VC.iceN = 0; vcUi(false); },
  state: () => ({ want: VC.want, can: vcCan(), mates: vcMates(), info: !!VC.info, ice: VC.ice ? VC.ice.length : -1, relay: VC.relay, talk: VC.talk, mic: !!VC.mic, pcs: [...VC.pcs.values()].map((P) => ({ id: P.id, st: P.pc.connectionState, ok: P.ok, talking: P.talking })) }),
};
// 按住講話鍵（預設 Z，設定裡可以換）：語音還沒開時按一下＝打開
const vcKeyIs = (e) => typeof VBSettings !== 'undefined' && VBSettings.key && VBSettings.key(e) === 'talk';
addEventListener('keydown', (e) => {
  if (!vcKeyIs(e) || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') || (typeof VBSettings !== 'undefined' && VBSettings.isOpen)) return;
  if (!vcCan() || !vcMates().length) return;
  e.preventDefault();
  if (e.repeat) return;
  if (!VC.want) { vcSetWant(true); toast('語音開啟：只有隊友聽得到', 1600); return; }
  vcTalk(true);
}, true);
addEventListener('keyup', (e) => { if (vcKeyIs(e) && VC.talk) vcTalk(false); }, true);
addEventListener('blur', () => { if (VC.talk) vcTalk(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden && VC.talk) vcTalk(false); });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (VC.blocked) { VC.blocked = false; for (const P of VC.pcs.values()) if (P.audio && P.audio.paused) P.audio.play().catch(() => {}); } }, true);
addEventListener('vb-settings-change', vcUiState);
