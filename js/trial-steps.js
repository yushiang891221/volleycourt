// 12-23 使用者「要做」：訪客試玩走到哪一步，看新玩家在哪裡離開。用法：走到那一步就叫 trialStep('done')，重複叫沒關係
//   open 打開體驗場、start 可以動了、taught 接舉扣攔都教完、skip 按了跳過教學、done 打完一場（要在 markTrialDone 之後叫）、
//   login 體驗過的裝置第一次登入、real 登入後第一次進真的比賽（練習、體驗場不要叫）
//   12-24 記細一點（開場 3 分鐘，資料庫要貼 085；沒貼之前新的八步存不進去，其他照舊）：move、recv、set、spike、block 教學裡第一次做到、
//   free 教完或跳過後自己第一次碰到球（發球不算）、doneT 教完的人打完、doneS 按跳過的人打完（done 照送；沒教完也沒按跳過就打完的只有 done）
//   每台裝置每一步只送一次；只送「哪一步、哪種裝置」，沒有帳號和代號。送不出去就算了，永遠不丟錯、不用等。
//   不送：本機、爬蟲、測試站的「用訪客身分測試」（可以一直重來）
const SENT = 'vb.trial.steps', STEPS = ['open', 'start', 'move', 'recv', 'set', 'spike', 'block', 'taught', 'skip', 'free', 'done', 'doneT', 'doneS', 'login', 'real'];
let here = [];   // 不能存檔的瀏覽器：至少這一頁不重複送
//   12-28 省網站後台次數（一天 10 萬次，試玩佔四成）：open、start 馬上送（12-30：start 排著會漏，離開體驗場回首頁那一刻常常沒送到），其他的先排著，20 秒或離開頁面時合成一包；當掉來不及送的存在 WAIT，下次開頁補送
const WAIT = 'vb.trial.wait', PACK = 8;   // 測試站送到正式站的接口，那邊可能還是舊版（只收一步）→ 一步一包
const site = () => { const host = location.hostname; return /(^|\.)volleycourt-static\.pages\.dev$/.test(host) ? 'test' : /(^|\.)playone\.fyi$/.test(host) ? 'real' : ''; };
let mem = [], timer = 0;
const waiting = () => { let w = mem; try { w = [...(localStorage.getItem(WAIT) || '').split(','), ...mem]; } catch { /* 用這一頁記得的 */ } return STEPS.filter((s) => w.includes(s)); };
export function flushSteps() {
  try {
    clearTimeout(timer); timer = 0; const w = waiting(); if (!w.length) return;   // 沒東西就不寫：離開頁面時亂寫，會把測試站「重新測」剛清空的存檔蓋回去
    mem = []; try { localStorage.setItem(WAIT, ''); } catch { /* 不能存 */ }
    const test = site() === 'test', d = !matchMedia('(pointer: coarse)').matches ? 'pc' : Math.min(screen.width, screen.height) >= 700 ? 'pad' : 'phone';
    for (let i = 0, k = test ? 1 : PACK; i < w.length; i += k) { const p = w.slice(i, i + k);
      // 測試站自己沒有資料庫金鑰 → 送正式站的接口（那邊看來源記成測試站）
      fetch((test ? 'https://playone.fyi' : '') + '/api/trial', { method: 'POST', mode: test ? 'no-cors' : 'same-origin', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ s: p.length > 1 ? p : p[0], d }) }).catch(() => {});
    }
  } catch { /* 不影響遊戲 */ }
}
function queue(step) {
  try { localStorage.setItem(WAIT, [...waiting(), step].join(',')); } catch { mem.push(step); }
  if (step === 'open' || step === 'start') flushSteps(); else if (!timer) timer = setTimeout(flushSteps, 20000);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSteps(); }); addEventListener('pagehide', flushSteps);
  if (waiting().length) timer = setTimeout(flushSteps, 5000);
}

export function trialStep(step) {
  try {
    if (!STEPS.includes(step)) return false;
    if (!site()) return false;
    if (/bot\b|bot\/|crawl|spider|Google-InspectionTool|GoogleOther|Lighthouse|HeadlessChrome/i.test(navigator.userAgent)) return false;   // 跟 js/err-report.js 同一條
    try { if (sessionStorage.getItem('vb.guest.test')) return false; } catch { /* 讀不到就當沒開 */ }
    let sent = here, tried = false;
    try { sent = [...here, ...(localStorage.getItem(SENT) || '').split(',')]; tried = localStorage.getItem('vb.trial.done') === '1'; } catch { /* 用這一頁記得的 */ }
    if (sent.includes(step)) return false;
    if (step === 'login' && !tried && !here.includes('done')) return false;   // 沒體驗過的人登入不算
    if (step === 'real' && !sent.includes('login')) return false;             // 只算體驗完才登入的人
    here.push(step); sent = STEPS.filter((s) => sent.includes(s) || here.includes(s));
    try { localStorage.setItem(SENT, sent.join(',')); } catch { /* 不能存：這一頁記得就好 */ }
    queue(step);
    return true;
  } catch { return false; }
}
