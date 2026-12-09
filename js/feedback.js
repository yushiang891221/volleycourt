import { getAccountService } from './auth.js';
import { loadProgress } from './progress.js';
import { DEVICES, MODES, SCREENS, MAX_TEXT as MAX } from './feedback-options.js';
// 12-10 使用者：建議信箱上面先選 1 遊玩裝置（必填）2 遊玩模式（可複選、可不選）3 哪個介面有問題（可複選、可不選）→ 4 描述
let dialog, busy = false;
const chips = (name, list, type) => list.map(v => `<label class="fb-chip"><input type="${type}" name="${name}" value="${v}"><span>${v}</span></label>`).join('');
export async function openFeedback() {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'feedback-panel';
    dialog.setAttribute('aria-labelledby','feedback-title');
    dialog.innerHTML = `<style>
      #feedback-panel fieldset{border:0;margin:0 0 10px;padding:0}
      #feedback-panel legend{padding:0;margin-bottom:6px;font-weight:700}
      #feedback-panel legend small{font-weight:400;opacity:.7}
      #feedback-panel .fb-chips{display:flex;flex-wrap:wrap;gap:6px}
      #feedback-panel .fb-chip{position:relative;cursor:pointer}
      #feedback-panel .fb-chip input{position:absolute;opacity:0;pointer-events:none}
      #feedback-panel .fb-chip span{display:inline-block;padding:5px 11px;border:1px solid #748778;border-radius:999px;background:rgba(0,0,0,.2);font-size:13px;line-height:1.3}
      #feedback-panel .fb-chip input:checked+span{background:#ff6a2b;border-color:#ff6a2b;color:#fff;font-weight:700}
      #feedback-panel .fb-chip input:focus-visible+span{outline:2px solid #fff;outline-offset:1px}
      #feedback-panel .fb-chip input:disabled+span{opacity:.5;cursor:default}
      html.m-touch #feedback-panel fieldset{margin-bottom:6px}
      html.m-touch #feedback-panel .fb-chip span{padding:4px 9px;font-size:12px}
    </style><form>
      <span class="eyebrow">YOUR VOICE MATTERS</span>
      <h2 id="feedback-title">匿名建議信箱</h2>
      <p><b>成功送出可獲得 500 金幣，每個帳號每週限一次。</b>台灣時間每週一 00:00 重置。</p>
      <fieldset><legend>1. 遊玩裝置 <small>（必填）</small></legend><div class="fb-chips">${chips('device', DEVICES, 'radio')}</div></fieldset>
      <fieldset><legend>2. 遊玩模式 <small>（可複選，也可不選）</small></legend><div class="fb-chips">${chips('mode', MODES, 'checkbox')}</div></fieldset>
      <fieldset><legend>3. 介面有問題 <small>（可複選，也可不選）</small></legend><div class="fb-chips">${chips('screen', SCREENS, 'checkbox')}</div></fieldset>
      <label for="feedback-body"><b>4. 描述</b>（10～${MAX} 字）</label>
      <textarea id="feedback-body" rows="5" maxlength="4000" required placeholder="發生了什麼事？或想改善什麼？例如：手機在比賽中按跳，角色沒有跳起來……" style="display:block;box-sizing:border-box;width:100%;resize:vertical;padding:12px;font:inherit;color:inherit;background:rgba(0,0,0,.2);border:1px solid #748778;border-radius:10px"></textarea>
      <p data-count class="muted">0 / ${MAX} 字</p>
      <p data-status role="status" aria-live="polite"></p>
      <div class="buttons"><button type="button" data-close>關閉</button><button class="orange" data-submit disabled>送出建議，領取 500 金幣</button></div>
    </form>`;
    document.body.append(dialog);
    const input = dialog.querySelector('textarea');
    input.addEventListener('input',()=>{input.setCustomValidity('');dialog.querySelector('[data-count]').textContent=`${[...input.value.trim()].length} / ${MAX} 字`;});
    dialog.querySelectorAll('[name=device]').forEach(r=>r.addEventListener('change',()=>dialog.querySelector('[name=device]').setCustomValidity('')));
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.querySelector('form').addEventListener('submit',submit);
  }
  if (dialog.open) return;
  dialog.showModal();
  const status = dialog.querySelector('[data-status]'), button = dialog.querySelector('[data-submit]');
  button.disabled=true;status.textContent='正在確認本週資格…';
  try {
    const service = await getAccountService(), state = await service.feedbackStatus();
    status.textContent=state.submitted ? '本週已送出建議並領取獎勵，下週一再來分享！' : '本週尚未送出建議，成功送出即可領取 500 金幣。';
    setLocked(state.submitted);
  } catch(error) { status.textContent=error.message; }
}
function setLocked(on) {
  dialog.querySelector('[data-submit]').disabled=on;
  dialog.querySelectorAll('textarea, input').forEach(el=>{el.disabled=on;});
}
const picked = name => [...dialog.querySelectorAll(`[name=${name}]:checked`)].map(el=>el.value);
async function submit(event) {
  event.preventDefault();
  if(busy)return;
  const input=dialog.querySelector('textarea'), status=dialog.querySelector('[data-status]');
  const button=dialog.querySelector('[data-submit]'), close=dialog.querySelector('[data-close]');
  const device=picked('device')[0], modes=picked('mode'), screens=picked('screen');
  if(!device){const first=dialog.querySelector('[name=device]');first.setCustomValidity('請選擇遊玩裝置。');first.reportValidity();return;}
  const body=input.value.trim(), length=[...body].length;
  if(length<10 || length>MAX){input.setCustomValidity(`請填寫 10～${MAX} 字的描述。`);input.reportValidity();return;}
  busy=true;setLocked(true);close.disabled=true;status.textContent='正在送出，請稍候…';
  let accepted=false;
  try {
    const service=await getAccountService();
    const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${await service.accessToken()}`},body:JSON.stringify({device,modes,screens,body}),signal:AbortSignal.timeout(30000)});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error || '送出失敗，請稍後再試。');
    if(!result.submitted && !result.alreadySubmitted)throw new Error('無法確認結果，請重新開啟面板查詢。');
    accepted=true;
    status.textContent=result.alreadySubmitted ? '本週已送出並領取過獎勵，不會重複扣除資格或發獎。' : '謝謝你的建議！已成功收件，500 金幣已入帳。';
    if (result.mailQueued) status.textContent+=' 通知信暫時待寄，建議已保存，不必重新送出。';
    input.value='';dialog.querySelectorAll('input:checked').forEach(el=>{el.checked=false;});
    dialog.querySelector('[data-count]').textContent=`0 / ${MAX} 字`;
    await loadProgress();
  } catch(error) { status.textContent=error.name==='TimeoutError' ? '連線逾時，請重新開啟面板確認本週是否已送出。重試不會重複發獎。' : error.message; }
  finally { busy=false;close.disabled=false;setLocked(accepted);button.disabled=accepted; }
}
