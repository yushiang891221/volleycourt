/* Shared desktop preferences. Storage and migration live here only. */
(() => {
  'use strict';
  const bindings = [
    ['w','前進','KeyW'],['s','後退','KeyS'],['a','左移','KeyA'],['d','右移','KeyD'],
    ['arrowup','前進（別名）','ArrowUp'],['arrowdown','後退（別名）','ArrowDown'],['arrowleft','左移（別名）','ArrowLeft'],['arrowright','右移（別名）','ArrowRight'],
    ['shift','衝刺／撲救修飾鍵','Shift'],['crouch','蹲下（按住；接重扣比較穩）','Control'],['v','接球','KeyV'],['sf','上手：正舉／上手接球（按住集氣，放開推出去）','KeyQ'],['oh','背舉（按住集氣，放開推出去）','KeyE'],['interact','場景互動','KeyF'],
    [' ','跳／跳發','Space'],['b','攔網','KeyB'],['t','擊掌／嘲諷選單','KeyT'],['p','切換視角','KeyP'],['f','拋給隊友','KeyX'],['item','道具（娛樂模式：拿出來／用／收回）','KeyR'],   /* 12-12 玩家：道具鍵 R 也要能自己換 */
    // 2026-12-02 使用者：1／2／3（後排直接舉）、C（舉球輪盤）、J／K／L（羽球、匹克球）都用不到了，拿掉；以前存的這幾個鍵讀進來時會自動丟掉，其他自己改過的鍵不動
    ['ready','準備／取消準備','KeyH'],['start','房主開始遊戲','KeyG']
  ];
  const defaultKeys = () => Object.fromEntries(bindings.map(([a,,k]) => [a,k]));
  const OK_OPEN = false;   // 12-14 手機簡單操作只在測試站（跟 11-y-one-key.js 的 OK_OPEN 一起改）
  const defaults = () => ({ assist:true, cameraAssist:true, landing:true, cues:true, third:true, rings:true, showFps:false, nameTags:true, keyPanel:true, bloom:true, gyroLook:true, lens:true, setLook:true, oneKey:true,
    quality: matchMedia('(pointer: coarse)').matches || innerWidth < 900 ? 'low' : 'high', fov:85,
    sensitivity:1, swap:[false,false,false], volume:100, sfx:100, crowd:100, music:100, mute:false, nickname:'', controlVersion:5, setFast:11, setSlow:5.5, setCharge:.9, keys:defaultKeys() });
  const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  function clean(raw) {
    const v=defaults(); if (!raw || typeof raw !== 'object') return v;
    if (raw.keys && ![2,3,4,5].includes(raw.controlVersion)) raw={...raw,keys:{...raw.keys,q:'KeyQ',e:'KeyE',b:'KeyR',interact:'KeyF',f:'KeyX',ready:'KeyH'}};
    if(raw.keys && ![3,4,5].includes(raw.controlVersion)) {
      const keys={...raw.keys};
      for(const [action,oldCode,newCode] of [['q','KeyQ','KeyC'],['b','KeyR','KeyB']]) if(keys[action]===oldCode && !Object.values(keys).includes(newCode))keys[action]=newCode;
      raw={...raw,keys};
    }
    // v4（2026-11-16）：直接舉球改成 Q／E／R（前排 4 號位、快攻、2 號位）與 1／2／3（後排 5 號位、後中、老三）；保留鍵 E 拿掉。
    // 只有六個舉球鍵都還是舊預設時才換，玩家自己改過的不動
    if (raw.keys && ![4,5].includes(raw.controlVersion)) {
      const keys={...raw.keys}; delete keys.e;
      const old={1:'Digit1',2:'Digit2',3:'Digit3',4:'Digit4',5:'Digit5',6:'Digit6'}, now={1:'KeyQ',2:'KeyE',3:'KeyR',6:'Digit1',4:'Digit2',5:'Digit3'};
      const others=Object.entries(keys).filter(([a])=>!(a in old)).map(([,c])=>c);
      if(Object.entries(old).every(([a,c])=>keys[a]===c) && Object.values(now).every(c=>!others.includes(c))) Object.assign(keys,now);
      raw={...raw,keys};
    }
    if(raw.keys && raw.controlVersion!==5) {
      const keys={...raw.keys}; delete keys.e;
      for(const [a,c] of [['1','KeyQ'],['2','KeyE'],['3','KeyR']]) if(keys[a]===c) keys[a]='';
      delete keys.oh;   // 背舉鍵交給下面「補沒存到的鍵」統一處理：E 沒被占就拿 E，被占了才找空鍵（12-17：以前在這裡先挑，會搶走別的動作的預設鍵，後面的鍵一路往後挪）
      raw={...raw,keys};
    }
    for (const k of ['assist','cameraAssist','landing','cues','third','rings','mute','showFps','nameTags','keyPanel','bloom','gyroLook','lens','setLook','oneKey']) if (typeof raw[k]==='boolean') v[k]=raw[k];
    for (const [k,min,max] of [['sensitivity',.1,5],['volume',0,100],['sfx',0,100],['crowd',0,100],['music',0,100]]) if (Number.isFinite(raw[k])) v[k]=Math.max(min,Math.min(max,raw[k]));
    for (const [k,min,max] of [['setFast',8,14],['setSlow',4,7],['setCharge',.4,1.6]]) if (Number.isFinite(raw[k])) v[k]=Math.max(min,Math.min(max,raw[k]));
    if (['high','low'].includes(raw.quality)) v.quality=raw.quality;
    if (typeof raw.nickname==='string' && !nicknameError(raw.nickname, 12)) v.nickname=raw.nickname.trim();
    if (Array.isArray(raw.swap)) v.swap=v.swap.map((_,i)=>raw.swap[i]===true);
    if (raw.keys) {
      const known=bindings.filter(([a])=>Object.hasOwn(raw.keys,a));
      if(known.every(([a])=>(validCode(raw.keys[a]) || raw.keys[a]==='')) && new Set(known.map(([a])=>raw.keys[a]).filter(Boolean)).size===known.filter(([a])=>raw.keys[a]).length){
        const keys=Object.fromEntries(known.map(([a])=>[a,raw.keys[a]]));
        for(const [a,,fallback] of bindings)if(!Object.hasOwn(keys,a) && (fallback==='' || !Object.values(keys).includes(fallback)))keys[a]=fallback;   // 沒存到的動作先拿回自己的預設鍵
        for(const [a] of bindings)if(!Object.hasOwn(keys,a))keys[a]=[...bindings.map(x=>x[2]),'KeyZ','KeyX','KeyC','KeyG','KeyH','KeyU','KeyI','KeyO'].find(k=>k && !Object.values(keys).includes(k))||'';   // 預設鍵被占了才找空鍵；不會搶走別的動作的預設鍵
        v.keys=keys;
      }
    }
    if (v.keys.start === 'Enter') {
      const displaced = bindings.find(([a]) => a !== 'start' && v.keys[a] === 'KeyG')?.[0];
      v.keys.start = 'KeyG';
      if (displaced) v.keys[displaced] = 'Enter';
    }
    for (const [action] of bindings) if (v.keys[action] === 'Enter') {
      v.keys[action] = [...bindings.map(b => b[2]), 'KeyZ','KeyX','KeyC','KeyH','KeyU','KeyI','KeyO'].find(k => !Object.values(v.keys).includes(k));
    }
    return v;
  }
  function validCode(c) { return typeof c==='string' && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift|Control|Space|Bracket(Left|Right)|Backquote|Minus|Equal|Backslash|Semicolon|Quote|Comma|Period|Slash|Tab|Enter|Backspace|Delete|Home|End|PageUp|PageDown|Numpad[0-9])$/.test(c); }
  function nicknameError(n, max=8) {   /* 2026-12-06 使用者：新取、改名最多 8 字；以前取的 9～12 字照用（讀取時放寬到 12） */ return /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(n) ? '暱稱不能包含控制字元' : [...n.trim()].length<2 || [...n.trim()].length>max ? `暱稱需要 2～${max} 字` : max<=8 && window.VBProfanity?.badName(n.trim()) ? window.VBProfanity.NAME_MSG : ''; }   /* 12-11 髒話暱稱擋下（讀舊名字傳 12，不擋） */
  let raw; try { raw=JSON.parse(read('vb.settings')); } catch (_) {}
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) raw={ quality:read('vb.quality'), fov:Number(read('vb.fov'))||80, mute:read('vb.sfx')==='0' };
  raw.nickname=read('vb.mp.name') || raw.nickname;
  let values=clean(raw), dialog, capture='', selectedPhysical='', previousFocus;
  function save() { try { localStorage.setItem('vb.settings',JSON.stringify(values)); localStorage.setItem('vb.mp.name',values.nickname); return true; } catch (_) { return false; } }
  function update(patch) { values=clean({...values,...patch}); const saved=save(); dispatchEvent(new CustomEvent('vb-settings-change',{detail:values})); if(dialog) dialog.querySelector('.settings-note').textContent=saved?'已儲存，立即生效':'已套用；瀏覽器無法儲存設定'; return saved; }
  const code = e => /^Shift/.test(e.code) ? 'Shift' : /^Control/.test(e.code) ? 'Control' : e.code || bindings.find(([a])=>a===e.key.toLowerCase())?.[2];
  const key = e => e.key==='Escape' ? 'escape' : bindings.find(([a])=>values.keys[a] && values.keys[a]===code(e))?.[0] || '';
  const keyName = c => ({Space:'空白鍵',Shift:'Shift',Control:'Ctrl',BracketLeft:'[',BracketRight:']',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}[c] || (c || '未綁定').replace(/^Key|^Digit/,''));
  function bind(action,c) { if (c === 'Enter' || !validCode(c) || !Object.hasOwn(values.keys,action)) return false; const keys={...values.keys}, other=bindings.find(([a])=>a!==action && keys[a]===c)?.[0]; if(other) keys[other]=keys[action]; keys[action]=c; update({keys}); return true; }
  function render() {
    for(const el of dialog.querySelectorAll('[data-pref]')) { const val=values[el.dataset.pref]; if(el.type==='checkbox') el.checked=val; else el.value=val; if(el.type==='range') el.nextElementSibling.textContent=val; }
    for(const b of dialog.querySelectorAll('[data-bind]')) b.textContent=capture===b.dataset.bind?'按下新按鍵…':keyName(values.keys[b.dataset.bind]);
    for(const b of dialog.querySelectorAll('[data-map-key]')) b.textContent=keyName(values.keys[b.dataset.mapKey]);
    for(const b of dialog.querySelectorAll('[data-physical]')) {
      const c=b.dataset.physical, normalized=/^Shift/.test(c)?'Shift':/^Control/.test(c)?'Control':c;
      const binding=bindings.find(([a])=>a!=='e' && values.keys[a]===normalized);
      const short={w:'前進',s:'後退',a:'左移',d:'右移',shift:'衝刺',crouch:'蹲下',v:'接球',sf:'正舉／上手',oh:'背舉',b:'攔網',' ':'跳躍',interact:'互動',ready:'準備',start:'開始',t:'表情',p:'切換視角',f:'拋給隊友',item:'道具',arrowup:'前進',arrowdown:'後退',arrowleft:'左移',arrowright:'右移','[':'縮小視野',']':'加大視野'};
      b.classList.toggle('assigned',!!binding);b.classList.toggle('capturing',!!binding && capture===binding[0]);b.querySelector('small').textContent=binding?(short[binding[0]] || binding[1].split('：')[0]):c==='Enter'?'聊天':'';
      b.title=binding?binding[1]:'';
    }
    for(const b of dialog.querySelectorAll('[data-swap]')) { const i=+b.dataset.swap; b.textContent=values.swap[i]?'已左右對調':'原本左右順序'; b.setAttribute('aria-pressed',String(values.swap[i])); }
    dialog.querySelector('[data-fullscreen]').textContent=document.fullscreenElement?'切回視窗':'進入全螢幕';
  }
  function build() {
    dialog=document.createElement('dialog'); dialog.className='vb-settings'; dialog.setAttribute('aria-labelledby','settings-title');
    const check=(k,t)=>`<label class="settings-row"><span>${t}</span><input type="checkbox" data-pref="${k}"></label>`;
    const slider=(k,t,min,max,step)=>`<label class="settings-row"><span>${t}</span><input type="range" data-pref="${k}" min="${min}" max="${max}" step="${step}"><output></output></label>`;
    const cap=(code,label,width=1)=>'<button type="button" class="control-key" data-physical="'+code+'" style="flex:'+width+'"><kbd>'+label+'</kbd><small></small></button>';
    const row=keys=>'<div class="keyboard-row">'+keys.map(k=>cap(...k)).join('')+'</div>';
    const letters=text=>[...text].map(c=>['Key'+c,c]);
    const main=[
      [['Escape','Esc'],...Array.from({length:12},(_,i)=>['F'+(i+1),'F'+(i+1)])],
      [['Backquote','~'],...Array.from({length:10},(_,i)=>['Digit'+((i+1)%10),String((i+1)%10)]),['Minus','−'],['Equal','='],['Backspace','⌫',2]],
      [['Tab','Tab',1.5],...letters('QWERTYUIOP'),['BracketLeft','['],['BracketRight',']'],['Backslash','\\',1.5]],
      [['CapsLock','Caps',1.75],...letters('ASDFGHJKL'),['Semicolon',';'],['Quote',"'"],['Enter','Enter',2.25]],
      [['ShiftLeft','Shift',2.25],...letters('ZXCVBNM'),['Comma',','],['Period','.'],['Slash','/'],['ShiftRight','Shift',2.75]],
      [['ControlLeft','Ctrl',1.25],['MetaLeft','Win',1.25],['AltLeft','Alt',1.25],['Space','空白鍵',6.25],['AltRight','Alt',1.25],['MetaRight','Win',1.25],['ContextMenu','☰',1.25],['ControlRight','Ctrl',1.25]]
    ];
    const nav=[['PrintScreen','PrtSc'],['ScrollLock','ScrLk'],['Pause','Pause'],['Insert','Ins'],['Home','Home'],['PageUp','PgUp'],['Delete','Del'],['End','End'],['PageDown','PgDn'],['ArrowUp','↑'],['ArrowLeft','←'],['ArrowDown','↓'],['ArrowRight','→']];
    const num=[['NumLock','Num'],['NumpadDivide','/'],['NumpadMultiply','×'],['NumpadSubtract','−'],['Numpad7','7'],['Numpad8','8'],['Numpad9','9'],['NumpadAdd','+'],['Numpad4','4'],['Numpad5','5'],['Numpad6','6'],['Numpad1','1'],['Numpad2','2'],['Numpad3','3'],['NumpadEnter','Enter'],['Numpad0','0'],['NumpadDecimal','.']];
    const keyboard='<div class="control-keyboard" aria-label="完整鍵盤配置"><div class="keyboard-full"><div class="keyboard-main">'+main.map(row).join('')+'</div><div class="keyboard-nav">'+nav.map(k=>cap(...k)).join('')+'</div><div class="keyboard-num">'+num.map(k=>cap(...k)).join('')+'</div></div><p>亮色鍵顯示目前配置，其他鍵保留完整鍵盤位置。<br>左鍵：空手拿球／攻擊來球；持球扣出；發球區發球。<br>V 接球；按住 Q 正舉（上手接球同一鍵）或 E 背舉：左右看選方向、抬頭越高球越高，按越久越大力，球到手上時放開就推出去；第三球會往看的方向送過網。</p></div>';
    const pages=[
      ['遊戲',check('assist','接球輔助：身體輕輕帶向落點')+check('cameraAssist','視角輔助')+check('setLook','背舉視角轉移')+check('landing','落點圈')+check('cues','按鍵提示')+check('third','比賽／陪練預設第三人稱')+check('lens','第一人稱廣角鏡頭（像運動攝影機，看得更廣）')+check('rings','顯示隊友耐力圈')+check('nameTags','顯示球員名牌')+check('keyPanel','顯示按鍵面板（練習房左下角）')+(matchMedia('(pointer: coarse)').matches?check('gyroLook','轉動手機轉視角（陀螺儀）'):'')],
      ['畫面','<div class="settings-row"><span>顯示模式</span><button data-fullscreen>進入全螢幕</button></div><label class="settings-row"><span>畫質</span><select data-pref="quality"><option value="high">高</option><option value="low">省電</option></select></label>'+check('showFps','顯示 FPS（畫面右上角）')+'<p>視野固定 85°；蹲下時平滑擴大到 100°。</p>'],
      ['控制',(matchMedia('(pointer: coarse)').matches?'<div class="settings-row"><span>手機按鍵位置與大小</span><button type="button" data-touch-layout>調整按鍵</button></div>'+(OK_OPEN?check('oneKey','簡單操作（四顆鍵）'):'')+'<div class="settings-row"><span>按鍵位置回到預設</span><button type="button" data-touch-reset>重設</button></div><p>按「調整按鍵位置」後拖曳每顆鍵到順手的位置，按「完成」存起來（只存在這支手機）。要在球館裡才能調。</p>':'')+keyboard+'<div class="hotkey-editor"><strong>熱鍵設置</strong><p>點已配置的鍵後，直接按新鍵；或點鍵盤上的按鍵，選擇動作後套用。重複鍵位會互換。</p><span data-hotkey-target>尚未選擇按鍵</span> <select data-hotkey-action>'+bindings.filter(([a])=>a!=='e').map(([a,label])=>'<option value="'+a+'">'+label+'</option>').join('')+'</select> <button type="button" data-hotkey-apply>套用到選取鍵</button></div>'+slider('sensitivity','滑鼠靈敏度',.1,5,.05)+'<details><summary>進階改鍵</summary><p>點按鍵，再按新鍵；重複時互換。Esc 取消。</p><div class="settings-bindings">'+bindings.map(([a,t])=>`<div class="settings-row"><span>${t}</span><button data-bind="${a}"></button></div>`).join('')+'<div class="settings-row"><span>聊天（房間中，固定按鍵）</span><span>Enter</span></div></div></details><button data-reset-keys>全部還原預設按鍵</button>'],
      ['音效',slider('volume','主音量',0,100,1)+slider('sfx','擊球等音效',0,100,1)+slider('crowd','觀眾與球館環境',0,100,1)+slider('music','音樂（大廳、比賽 DJ、練習）',0,100,1)+check('mute','靜音')],
      ['其他','<label class="settings-row"><span>暱稱（2～8 字）</span><input data-pref="nickname" maxlength="48" autocomplete="off"></label><button data-reset>還原所有設定</button><div class="settings-account" data-account hidden><h3>帳號</h3><div class="settings-row"><span data-who>目前登入：—</span><button data-switch>切換帳號</button></div><div class="settings-row"><span>登出這個 Google 帳號</span><button data-logout>登出</button></div><div class="settings-row"><span>永久刪除帳號、暱稱和角色外觀（無法復原）・<a href="privacy.html" target="_blank" rel="noopener">隱私權政策</a></span><button data-delete-account class="settings-danger">刪除帳號</button></div><p class="settings-account-err" role="status"></p></div>']
    ];
    dialog.innerHTML='<header><div><small>PLAY ONE · PREFERENCES</small><h2 id="settings-title">個人設定</h2></div><button data-close aria-label="關閉設定">✕</button></header><nav role="tablist" aria-label="設定分頁">'+pages.map(([t],i)=>`<button role="tab" id="settings-tab-${i}" aria-controls="settings-page-${i}" aria-selected="${i===0}" data-tab="${i}">${t}</button>`).join('')+'</nav><div class="settings-pages">'+pages.map(([,body],i)=>`<section role="tabpanel" id="settings-page-${i}" aria-labelledby="settings-tab-${i}" ${i?'hidden':''}>${body}</section>`).join('')+'</div><footer><span class="settings-note" role="status">變更立即生效</span>'+(window.PLAYONE_VER?'<small class="settings-ver" style="margin-left:auto;margin-right:12px;opacity:.6;font-size:12px;white-space:nowrap">版本 v'+window.PLAYONE_VER+'</small>':'')+'<button data-close>完成</button></footer>';
    document.body.append(dialog);
    // 帳號（登入模式才顯示）：登出、刪除帳號
    import('./account-flow.js').then(async m=>{ if(!m.accountEnabled()) return; dialog.querySelector('[data-account]').hidden=false; const me=await m.accountInfo(); const w=dialog.querySelector('[data-who]'); w.textContent=me?`目前登入：${me.email||me.name||'Google 帳號'}`:'目前沒有登入'; }).catch(()=>{});
    dialog.addEventListener('click',async e=>{
      const b=e.target.closest('button'); if(!b)return;
      const accErr=dialog.querySelector('.settings-account-err');
      if(b.hasAttribute('data-switch')) { b.disabled=true; try { await (await import('./account-flow.js')).switchAccount(); } catch(err) { accErr.textContent=(err&&err.message)||'切換帳號失敗'; b.disabled=false; } return; }
      if(b.hasAttribute('data-logout')) { try { await (await import('./account-flow.js')).signOut(); } catch(err) { accErr.textContent=(err&&err.message)||'登出失敗'; } return; }
      if(b.hasAttribute('data-delete-account')) {
        const ans=prompt('刪除後，帳號、暱稱和角色外觀都會永久刪除，無法復原。\n確定要刪除，請輸入「刪除」兩個字：');
        if(ans===null) return;
        if(ans.trim()!=='刪除') { accErr.textContent='沒有輸入「刪除」，帳號沒有刪除。'; return; }
        accErr.textContent='正在刪除帳號…';
        try { await (await import('./account-flow.js')).deleteAccount(); } catch(err) { accErr.textContent=(err&&err.message)||'刪除帳號失敗，請重試。'; }
        return;
      }
      if(b.hasAttribute('data-close')) close();
      if(b.dataset.tab!==undefined) { capture=''; for(const tab of dialog.querySelectorAll('[data-tab]')) tab.setAttribute('aria-selected',String(tab===b)); for(const p of dialog.querySelectorAll('[role=tabpanel]')) p.hidden=p.id!==`settings-page-${b.dataset.tab}`; }
      if(b.dataset.physical!==undefined){
        const physical=b.dataset.physical;selectedPhysical=/^Shift/.test(physical)?'Shift':/^Control/.test(physical)?'Control':physical;
        const action=bindings.find(([a])=>values.keys[a]===selectedPhysical)?.[0];capture=action||'';
        if(action)dialog.querySelector('[data-hotkey-action]').value=action;
        dialog.querySelector('[data-hotkey-target]').textContent='選取：'+keyName(selectedPhysical)+(action?'（可直接按新鍵）':'');
      }
      if(b.hasAttribute('data-hotkey-apply')){const action=dialog.querySelector('[data-hotkey-action]').value;if(!selectedPhysical || !bind(action,selectedPhysical))dialog.querySelector('.settings-note').textContent='請選擇可用按鍵；Esc、Enter、功能鍵與系統鍵保留。';capture='';}
      if(b.dataset.bind!==undefined)capture=b.dataset.bind;
      if(b.dataset.swap!==undefined) { const swap=[...values.swap]; swap[+b.dataset.swap]=!swap[+b.dataset.swap]; update({swap}); }
      if(b.hasAttribute('data-touch-layout')){if(window.vbTouchLayoutEdit){close();window.vbTouchLayoutEdit();}else b.textContent='進球館後才能調';}
      if(b.hasAttribute('data-touch-reset')){try{localStorage.removeItem('vb.touchLayout');localStorage.removeItem('vb.touchLayout2');}catch(_){}window.vbTouchLayoutApply?.();b.textContent='已重設';}
      if(b.hasAttribute('data-reset-keys')) {capture='';update({keys:defaultKeys(),swap:[false,false,false]});}
      if(b.hasAttribute('data-reset')) {capture='';update({...defaults(),nickname:values.nickname});}
      if(b.hasAttribute('data-fullscreen')) try { if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen(); }catch(_){dialog.querySelector('.settings-note').textContent='瀏覽器未允許全螢幕';}
      render();
    });
    const change=e=>{const el=e.target,k=el.dataset.pref;if(!k)return;if(k==='nickname'){const err=nicknameError(el.value);if(err){dialog.querySelector('.settings-note').textContent=err;render();return;}}
      update({[k]:el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value}); if(el.type==='range')el.nextElementSibling.textContent=values[k];};
    dialog.addEventListener('change',change); dialog.addEventListener('input',e=>{if(e.target.type==='range')change(e);});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('keydown',e=>{if(capture && !/SELECT|INPUT/.test(e.target.tagName)){e.preventDefault();e.stopPropagation();if(e.key==='Escape')capture='';else if(bind(capture,code(e)))capture='';else dialog.querySelector('.settings-note').textContent='此鍵保留給瀏覽器，請選其他鍵';render();}});
    document.addEventListener('fullscreenchange',render);
  }
  function open(){if(!dialog)build();previousFocus=document.activeElement;capture='';dispatchEvent(new Event('vb-settings-open'));render();dialog.showModal();}
  function close(){capture='';dialog.close();dispatchEvent(new Event('vb-settings-close'));previousFocus?.focus();}
  window.VBSettings={get values(){return values;},bindings,defaults,update,bind,key,keyName,open,close,nicknameError,get isOpen(){return !!dialog?.open;}};
  // Personal preferences are intentionally tab-local until reload; room rules never use storage events.
})();
