import { getAccountService } from './auth.js';
import { loadProgress } from './progress.js';
import { DEVICES, MODES, SCREENS, STARS, MAX_TEXT as MAX } from './feedback-options.js';
// 12-10 使用者：最上面點星星給遊戲評分 1～5（必選）；再選 1 遊玩裝置（必填）2 遊玩模式（可複選、可不選）3 哪個介面有問題（可複選、可不選）→ 4 描述
//   樣式照開房面板（css/room-options.css 的 .ro-row／.seg：深藍按鈕、選到變黃）
// 12-27 使用者「像是公投議題的感覺」：新大廳打開先看「公開議題」（js/issues.js），這個信箱照舊；議題還沒開放、讀不到就只有信箱
// 12-28 使用者「要變成議題嗎還是要匿名寄給作者的選項 可以去點選」：寫的時候最上面兩顆大按鈕選要給誰看，寄給作者＝這個信箱
let dialog, busy = false, askedAt = 0;
const SEND = '送出建議，領取 500 金幣';
const isNew = document.documentElement.classList.contains('lb2');
const ROWS = [['device', '遊玩裝置', DEVICES, 'radio', '必選'], ['mode', '遊玩模式', MODES, 'checkbox', '可複選'], ['screen', '介面有問題', SCREENS, 'checkbox', '可複選']];
const row = ([k, t, list, role, note]) => `<div class="ro-row" data-for="${k}"><b>${t}<small>${note}</small></b><div class="seg" role="${role === 'radio' ? 'radiogroup' : 'group'}" aria-label="${t}">${list.map(v => `<button type="button" role="${role}" aria-checked="false" data-k="${k}" data-v="${v}">${v}</button>`).join('')}</div></div>`;
export async function openFeedback() {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'feedback-panel';
    dialog.setAttribute('aria-labelledby','feedback-title');
    if (isNew) dialog.classList.add('iq-on');
    dialog.innerHTML = `<style>
      @layer kit{#feedback-panel.iq-on>form,#feedback-panel .iq-tabs[hidden],#feedback-panel .iq-new[hidden],#feedback-panel .iq-pick[hidden]{display:none!important}}
      html #feedback-panel{width:min(640px,94vw);max-height:calc((100dvh - 24px) / var(--z,1));overflow-y:auto;box-sizing:border-box;padding:18px 22px;scrollbar-width:thin}
      #feedback-panel h2{margin:4px 0 6px}
      #feedback-panel>form>p{margin:0 0 8px}
      #feedback-panel .ro-row>b small{display:block;font-weight:400;font-size:11px;color:#9bafc0}
      #feedback-panel .seg{min-width:0}
      #feedback-panel .fb-stars{display:flex;gap:2px}
      #feedback-panel .fb-stars button{padding:0 3px;background:none;border:0;color:rgba(255,244,223,.25);font:32px/1 sans-serif;cursor:pointer;transition:transform .1s,color .1s}
      #feedback-panel .fb-stars button.on{color:#FFB81C;text-shadow:0 0 10px rgba(255,184,28,.45)}
      #feedback-panel .fb-stars button:hover:not(:disabled){transform:scale(1.15)}
      #feedback-panel .fb-stars button:disabled{cursor:default}
      #feedback-panel .seg button{flex:0 1 auto;padding:7px 10px}
      #feedback-panel .fb-text{display:block;margin:10px 0 0;font:700 13px 'Noto Sans TC',sans-serif;color:#EADFC8}
      #feedback-panel .fb-text small{font-weight:400;font-size:11px;color:#9bafc0;margin-left:6px}
      #feedback-panel textarea{display:block;box-sizing:border-box;width:100%;margin-top:6px;resize:vertical;padding:10px 12px;font:14px/1.6 'Noto Sans TC',sans-serif;color:#FFF4DF;background:#0A1733;border:1.5px solid rgba(255,244,223,.2);border-radius:0}
      #feedback-panel textarea:focus{outline:none;border-color:#FFB81C}
      #feedback-panel [data-count]{margin:2px 0 0;text-align:right}
      html.m-touch #feedback-panel{width:min(680px,96vw)!important;padding:10px 14px 12px!important}
      html.m-touch #feedback-panel .seg,body.touch-ui #feedback-panel .seg{flex-wrap:wrap;gap:4px}
      html.m-touch #feedback-panel .seg button,body.touch-ui #feedback-panel .seg button{flex:0 1 auto;padding:5px 8px;font-size:12px}
      html.m-touch #feedback-panel textarea{height:80px}
    </style>${isNew ? '<nav class="iq-tabs" hidden><button type="button" data-tab="pub" aria-pressed="true">公開議題</button></nav><button type="button" class="k-bt iq-new" data-g="feedback">寫建議</button><div class="iq-pick" role="radiogroup" aria-label="要給誰看" hidden></div><section class="iq-wrap"></section>' : ''}<form>
      <span class="eyebrow">YOUR VOICE MATTERS</span>
      <h2 id="feedback-title">匿名建議信箱</h2>
      <p><b>成功送出 +500 金幣，每週一次</b>（台灣時間週一 00:00 重置）</p>
      <div class="ro-rows"><div class="ro-row" data-for="rating"><b>遊戲評分<small>必選</small></b><div class="fb-stars" role="radiogroup" aria-label="遊戲評分">${Array.from({length:STARS},(_,i)=>`<button type="button" role="radio" aria-checked="false" aria-label="${i+1} 顆星" data-star="${i+1}">★</button>`).join('')}</div></div>${ROWS.map(row).join('')}</div>
      <label class="fb-text" for="feedback-body">描述<small>10～${MAX} 字</small></label>
      <textarea id="feedback-body" rows="4" maxlength="4000" required placeholder="發生了什麼事？或想改善什麼？"></textarea>
      <p data-count class="muted">0 / ${MAX}</p>
      <p data-status role="status" aria-live="polite"></p>
      <div class="buttons"><button type="button" data-close>關閉</button><button class="orange" data-submit disabled>${SEND}</button></div>
    </form>`;
    document.body.append(dialog);
    const input = dialog.querySelector('#feedback-body');
    input.addEventListener('input',()=>{input.setCustomValidity('');dialog.querySelector('[data-count]').textContent=`${[...input.value.trim()].length} / ${MAX}`;});
    dialog.querySelector('.ro-rows').addEventListener('click',e=>{
      const star=e.target.closest('[data-star]');
      if(star && !star.disabled){const n=Number(star.dataset.star);dialog.querySelectorAll('[data-star]').forEach(x=>{const k=Number(x.dataset.star);x.classList.toggle('on',k<=n);x.setAttribute('aria-checked',String(k===n));});return;}
      const b=e.target.closest('[data-k]'); if(!b || b.disabled) return;
      if(b.getAttribute('role')==='radio') dialog.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x=>x.setAttribute('aria-checked',String(x===b)));
      else b.setAttribute('aria-checked',String(b.getAttribute('aria-checked')!=='true'));
    });
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.querySelector(':scope > form').addEventListener('submit',submit);
  }
  if (dialog.open) return;
  dialog.showModal(); askedAt = 0;
  if (isNew) {
    const ok = await import('./issues.js?v=1228b').then((m) => m.openIssues(dialog, pick)).catch(() => false);
    dialog.classList.toggle('iq-off', !ok); if (ok) return;
    if (window.VBGuest?.on) { dialog.close(); window.VBGuest.ask('feedback'); return; }
    dialog.classList.remove('iq-on'); dialog.querySelector('[data-submit]').textContent = SEND;
  }
  return mailbox();
}
// 新大廳：true＝看議題、寫公開的；false＝寫給作者（這個信箱）。正在寄的時候不能換
function pick(pub) {
  if (busy) return false;
  dialog.classList.toggle('iq-on', pub); if (!pub) { dialog.querySelector('[data-submit]').textContent = '寄給作者'; mailbox(); }
  return true;
}
async function mailbox() {
  if (Date.now() - askedAt < 300e3) return;   // 兩邊換來換去不用一直問資料庫
  const status = dialog.querySelector('[data-status]');
  dialog.querySelector('[data-submit]').disabled=true;status.textContent='正在確認本週資格…';
  try {
    const service = await getAccountService(), state = await service.feedbackStatus();
    status.textContent=state.submitted ? '本週已送出建議並領取獎勵，下週一再來分享！' : '';
    setLocked(state.submitted); askedAt = Date.now();
  } catch(error) { status.textContent=error.message; }
}
function setLocked(on) {   // 只鎖信箱這一半：這週寄過了還是可以公開提議題
  dialog.querySelector('[data-submit]').disabled=on;
  dialog.querySelectorAll('#feedback-body, .ro-rows button').forEach(el=>{el.disabled=on;});
}
const picked = k => [...dialog.querySelectorAll(`[data-k="${k}"][aria-checked="true"]`)].map(el=>el.dataset.v);
async function submit(event) {
  event.preventDefault();
  if(busy)return;
  const input=dialog.querySelector('#feedback-body'), status=dialog.querySelector('[data-status]');
  const button=dialog.querySelector('[data-submit]'), close=dialog.querySelector('[data-close]');
  const rating=Number(dialog.querySelector('[data-star][aria-checked="true"]')?.dataset.star || 0);
  const device=picked('device')[0], modes=picked('mode'), screens=picked('screen');
  if(!rating){status.textContent='請點星星給遊戲評分（1～5 顆）。';return;}
  if(!device){status.textContent='請選擇遊玩裝置（電腦或手機）。';dialog.querySelector('[data-for="device"]').scrollIntoView({block:'nearest'});return;}
  const body=input.value.trim(), length=[...body].length;
  if(length<10 || length>MAX){input.setCustomValidity(`請填寫 10～${MAX} 字的描述。`);input.reportValidity();return;}
  busy=true;setLocked(true);close.disabled=true;status.textContent='正在送出，請稍候…';
  let accepted=false;
  try {
    const service=await getAccountService();
    const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${await service.accessToken()}`},body:JSON.stringify({rating,device,modes,screens,body}),signal:AbortSignal.timeout(30000)});
    const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{};}catch{}
    if(!raw && !response.ok)throw new Error(`伺服器沒有回應內容（${response.status}），請重新開啟面板確認本週是否已送出。重試不會重複發獎。`);
    if(!response.ok)throw new Error(result.error || '送出失敗，請稍後再試。');
    if(!result.submitted && !result.alreadySubmitted)throw new Error('無法確認結果，請重新開啟面板查詢。');
    accepted=true;
    status.textContent=result.alreadySubmitted ? '本週已送出並領取過獎勵，不會重複扣除資格或發獎。' : '謝謝你的建議！已成功收件，500 金幣已入帳。';
    if (result.mailQueued) status.textContent+=' 通知信暫時待寄，建議已保存，不必重新送出。';
    input.value='';dialog.querySelectorAll('.seg button, [data-star]').forEach(el=>{el.setAttribute('aria-checked','false');el.classList.remove('on');});
    dialog.querySelector('[data-count]').textContent=`0 / ${MAX}`;
    await loadProgress();
  } catch(error) { status.textContent=error.name==='TimeoutError' ? '連線逾時，請重新開啟面板確認本週是否已送出。重試不會重複發獎。' : error.message; }
  finally { busy=false;close.disabled=false;setLocked(accepted); }
}
