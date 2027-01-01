/* Shared desktop preferences. Storage and migration live here only. */
(() => {
  'use strict';
  const bindings = [
    ['w','前進','KeyW'],['s','後退','KeyS'],['a','左移','KeyA'],['d','右移','KeyD'],
    ['arrowup','前進（別名）','ArrowUp'],['arrowdown','後退（別名）','ArrowDown'],['arrowleft','左移（別名）','ArrowLeft'],['arrowright','右移（別名）','ArrowRight'],
    ['shift','衝刺／撲救修飾鍵','Shift'],['crouch','蹲下（按住；接重扣比較穩）','Control'],['v','接球','KeyV'],['sf','上手：正舉／上手接球（按住集氣，放開推出去）','KeyQ'],['oh','背舉（按住集氣，放開推出去）','KeyE'],['interact','場景互動','KeyF'],
    [' ','跳／跳發','Space'],['atk','攻擊（滑鼠左鍵也能打）',''],   /* 12-27 玩家「攻擊鍵只能在滑鼠左右鍵，想改還改不了」→ 使用者「加」：預設不綁，滑鼠照舊 */
   ['b','攔網','KeyB'],['t','擊掌／嘲諷選單','KeyT'],['p','切換視角','KeyP'],['f','拋給隊友','KeyX'],['item','道具（娛樂模式：拿出來／用／收回）','KeyR'],   /* 12-12 玩家：道具鍵 R 也要能自己換 */
    // 2026-12-02 使用者：1／2／3（後排直接舉）、C（舉球輪盤）、J／K／L（羽球、匹克球）都用不到了，拿掉；以前存的這幾個鍵讀進來時會自動丟掉，其他自己改過的鍵不動
    ['ready','準備／取消準備','KeyH'],['start','房主開始遊戲','KeyG'],
    ['talk','語音：按住講話／自動感應時開關麥克風（只有隊友聽得到）','KeyZ']   /* 12-21 比賽語音 */
  ];
  const defaultKeys = () => Object.fromEntries(bindings.map(([a,,k]) => [a,k]));
  const OK_OPEN = false;   // 12-14 手機簡單操作只在測試站（跟 11-y-one-key.js 的 OK_OPEN 一起改）
  /* 12-26 使用者「可以給它們試用然後 再跳出去 看他們要不要 就是整個新版的第三人稱玩法」：手機第一場自動用新版，打完回大廳問一次（js/feel-ask.js）。
     feel：null＝還沒選、true＝新版、false＝舊版。12-26 使用者「其他應該可以先上正式站」：正式站也開（比賽裡的 pfGate 也看這個）；「為什麼平板無法看到」→ 平板也有，不再限短邊 700 以下 */
  const FEEL_LIVE = true;
  const feelGate = () => matchMedia('(pointer: coarse)').matches && (FEEL_LIVE || location.hostname==='private-test.volleycourt-static.pages.dev' || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]feel=[01](&|$)/.test(location.search)));
  /* 12-28 使用者「先做樣板一球」：會改變樣子、動作的都看 VBSettings.sample。正式站關、測試站開（測試站加 ?sample=0 看舊的）；本機檢查加 ?sample=1 才開。要上正式站＝SAMPLE_LIVE 改 true */
  const SAMPLE_LIVE = true;
  const sampleOn = (() => { const L=typeof location==='undefined'?{}:location, q=/[?&]sample=([01])(&|$)/.exec(L.search||''), test=L.hostname==='private-test.volleycourt-static.pages.dev';
    return q && (test || /^(localhost|127\.0\.0\.1)$/.test(L.hostname)) ? q[1]==='1' : SAMPLE_LIVE || test; })();
  /* 12-30 使用者「我覺得舉球輔助改三段 1全輔助 現在正式的 2半輔助 3關輔助 預設關輔助 玩家可以自己選」：手機才有，電腦版不加輔助。12-30 晚改「舉球沒有特別選的就預設半自動」：沒自己選過＝半。以前改別的設定會把 off 一起存進去，分不出是不是自己選的 → 只有 setHelpPick＝true 的 off 才算選過；full、half 一定是自己選的。遊戲裡看 VBSettings.setHelp：0 全、1 半、2 關（電腦一律 0，舉球的程式自己分電腦手機） */
  const phoneSet = () => matchMedia('(pointer: coarse)').matches;
  const SET_HELP = [['full','全','點一下快攻，按久變高球；往哪滑就舉到哪'],['half','半','會帶你跑到球下，方向幫你修一點；球到手上放開'],['off','關','自己跑到球下，方向和高低自己調；按越久越遠']];
  const setHelp = () => phoneSet() ? SET_HELP.findIndex(([k])=>k===values.setHelp) : 0;
  /* 12-30 使用者「扣球也可以選擇要用陀螺儀或是用右邊滑桿來決定要扣哪」「兩個要分開不會同時運作」：手機才有；''＝沒選過，有陀螺儀就用陀螺儀 */
  const SPK_AIM = [['drag','滑動'],['gyro','陀螺儀']], spkAim = () => values.spikeAim || (values.gyroLook!==false?'gyro':'drag');
  const spkSay = () => spkAim()==='drag' ? '按住扣球滑：左右選方向，上下選遠近' : gyro.state!=='ok' ? '陀螺儀還沒允許，先用滑的' : gyro.miss ? '這支手機抓不到陀螺儀，先用滑的' : '按住扣球轉手機：左右選方向，上下選遠近';
  const defaults = () => ({ spikeAim:'', setHelp:'half', setHelpPick:false, feel:null, assistPc:false, cameraAssist:true, landing:true, cues:true, third:true, rings:true, showFps:false, nameTags:true, keyPanel:true, bloom:true, gyroLook:true, lens:true, focusPc:true, oneKey:true, trailInk:true,
    quality: matchMedia('(pointer: coarse)').matches || innerWidth < 900 ? 'low' : 'high', fov:85,
    sensitivity:1, gyroSens:1, swap:[false,false,false], volume:100, sfx:100, crowd:100, music:100, mute:false, nickname:'', btnLang:'zh', mapSize:100, boardSize:100, talkMode:'key', controlVersion:5, setFast:11, setSlow:5.5, setCharge:.9, keys:defaultKeys() });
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
    /* 12-24 使用者「接球輔助就統一一個不要讓玩家選」「都五公尺」「電腦預設關」：距離固定 5 公尺（05-walk.js）；手機一律開、設定裡沒有這一項；電腦只留開關 assistPc，預設關。
       舊存檔：電腦以前選過 3／5／7／10 的＝開、0＝關；手機以前的 assist 不再讀 */
    if (typeof raw.assistPc==='number') v.assistPc=raw.assistPc>0; else if (typeof raw.assistPc==='boolean') v.assistPc=raw.assistPc;
    for (const k of ['cameraAssist','landing','cues','third','rings','mute','showFps','nameTags','keyPanel','bloom','gyroLook','lens','focusPc','oneKey','trailInk','feel']) if (typeof raw[k]==='boolean') v[k]=raw[k];
    for (const [k,min,max] of [['sensitivity',.1,5],['gyroSens',.3,3],['volume',0,100],['sfx',0,100],['crowd',0,100],['music',0,100],['mapSize',60,150],['boardSize',60,150]]) if (Number.isFinite(raw[k])) v[k]=Math.max(min,Math.min(max,raw[k]));
    for (const [k,min,max] of [['setFast',8,14],['setSlow',4,7],['setCharge',.4,1.6]]) if (Number.isFinite(raw[k])) v[k]=Math.max(min,Math.min(max,raw[k]));
    if (['high','low'].includes(raw.quality)) v.quality=raw.quality;
    if (SET_HELP.some(([k])=>k===raw.setHelp)) { const pick=raw.setHelpPick===true || raw.setHelpPick===undefined && raw.setHelp!=='off'; if(pick){v.setHelp=raw.setHelp;v.setHelpPick=true;} }
    if (['gyro','drag'].includes(raw.spikeAim)) v.spikeAim=raw.spikeAim;
    if (['en','zh'].includes(raw.btnLang)) v.btnLang=raw.btnLang;   // 12-20 使用者：手機按鍵英文 Bungee／中文 Mochiy Pop，設定裡可以選；12-21「預設要是中文」
    if (['key','auto'].includes(raw.talkMode)) v.talkMode=raw.talkMode;   // 12-22 使用者「可以去音效那裏改要用哪一種模式按按鍵或是自動感應」：比賽語音 key＝按住講話、auto＝打開麥克風後有聲音才送（07-z-voice.js）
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
      v.keys[action] = [...bindings.map(b => b[2]), 'KeyZ','KeyX','KeyC','KeyH','KeyU','KeyI','KeyO'].find(k => k && !Object.values(v.keys).includes(k));
    }
    return v;
  }
  function validCode(c) { return typeof c==='string' && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift|Control|Space|Bracket(Left|Right)|Backquote|Minus|Equal|Backslash|Semicolon|Quote|Comma|Period|Slash|Tab|Enter|Backspace|Delete|Home|End|PageUp|PageDown|Numpad[0-9]|Mouse[134])$/.test(c); }
  function nicknameError(n, max=8) {   /* 2026-12-06 使用者：新取、改名最多 8 字；以前取的 9～12 字照用（讀取時放寬到 12） */ return /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(n) ? '暱稱不能包含控制字元' : [...n.trim()].length<2 || [...n.trim()].length>max ? `暱稱需要 2～${max} 字` : max<=8 && window.VBProfanity?.badNickChars(n.trim()) ? window.VBProfanity.NICK_MSG : max<=8 && window.VBProfanity?.badName(n.trim()) ? window.VBProfanity.NAME_MSG : ''; }   /* 12-11 髒話、12-24 符號擋下（讀舊名字傳 12，不擋） */
  let raw; try { raw=JSON.parse(read('vb.settings')); } catch (_) {}
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) raw={ quality:read('vb.quality'), fov:Number(read('vb.fov'))||80, mute:read('vb.sfx')==='0' };
  raw.nickname=read('vb.mp.name') || raw.nickname;
  let values=clean(raw), dialog, capture='', selectedPhysical='', previousFocus;
  // 12-26 使用者「後續新手機玩家都給它們用新的」：第一次在這支手機打開的人直接用新版第三人稱，不試用、不問；以前開過的人照舊先試一場再問
  //   以前開過＝有設定、暱稱、登入、教學或體驗過的紀錄（vb.unmute 每個人打開過就有）。iPhone 體驗完加到主畫面（played=1）那份是空的，也算新的
  const oldHere=()=>{ try { return Object.keys(localStorage).some(k=>/^(vb\.(unmute|settings|mp\.name|account\.owner|tutorial.*|phones|vmopt)|sb-.*-auth-token)$/.test(k)) || (read('vb.trial.done')==='1' && !/[?&]played=[12]/.test(location.search)); } catch (_) { return true; } };
  if(values.feel===null && feelGate()) { if(!oldHere()) try { localStorage.setItem('vb.feelNew','1'); } catch (_) {} if(read('vb.feelNew')==='1') values.feel=true; }
  const keep={};   // 只在這一頁有效的設定（體驗場名牌預設關）：畫面照新的，存檔一直存原本的
  function session(patch) { for(const k of Object.keys(patch)) if(!(k in keep)) keep[k]=values[k]; values=clean({...values,...patch}); audioKind(); dispatchEvent(new CustomEvent('vb-settings-change',{detail:values})); }
  function save() { try { localStorage.setItem('vb.settings',JSON.stringify({...values,...keep})); localStorage.setItem('vb.mp.name',values.nickname); return true; } catch (_) { return false; } }
  function update(patch) { if(patch && 'setHelp' in patch && !('setHelpPick' in patch)) patch={...patch,setHelpPick:true}; values=clean({...values,...patch}); audioKind(); const saved=save(); dispatchEvent(new CustomEvent('vb-settings-change',{detail:values})); if(dialog) dialog.querySelector('.settings-note').textContent=saved?'已儲存，立即生效':'已套用；瀏覽器無法儲存設定'; return saved; }
  // 12-25 開始畫面的喇叭拿掉了（使用者「右上角的聲音可以不要嗎」）：那顆會把整個遊戲靜音而且一直記住，按過的人會找不到地方開 → 靜音的人恢復一次，之後照自己的設定
  if(read('vb.unmute')!=='1') { try { localStorage.setItem('vb.unmute','1'); } catch (_) {} if(values.mute && read('vb.settings')) { values.mute=false; save(); } }
  // 12-25 玩家「一進比賽就沒有聲音、手機聲音也調最大了」：iPhone 側邊切靜音時網頁的音效會整個不出聲 → 跟系統說這頁是在播放聲音。
  //   「只播放」時不能用麥克風，所以開語音前先改回自動（audioMic），這一頁之後都維持自動；自己關靜音的人也用自動，不要停掉他正在聽的音樂
  let micUsed=false;
  function audioKind() { try { const A=navigator.audioSession; if(A) { const t=micUsed||values.mute?'auto':'playback'; if(A.type!==t) A.type=t; } } catch (_) {} }
  function audioMic() { micUsed=true; audioKind(); }
  audioKind();
  // 陀螺儀的允許（iPhone 才要問）。12-25 使用者「不小心按到不允許，整場沒辦法開」：iPhone 會記住「不允許」到 App 關掉為止，網頁再問也不跳視窗、重新整理也沒用
  //   → 只在玩家自己按「開啟」時才問，不再碰一下螢幕就跳；設定裡（大廳、比賽都有）也能開。state：ask＝還沒問、busy＝問題中、ok＝可以用、no＝被拒絕
  const GY=window.DeviceMotionEvent, gyro={ need:!!GY && typeof GY.requestPermission==='function', state:'ok', miss:'',
    ask() { if(!gyro.need || gyro.state==='ok' || gyro.state==='busy') return; if(values.gyroLook===false) update({gyroLook:true}); gyroReq(); } };
  function gyroReq() {
    const set=v=>{ gyro.state=v; if(dialog) render(); }, was=gyro.state; let pr; gyro.state='busy';
    try { pr=GY.requestPermission(); } catch (_) { set(was); return; }
    Promise.resolve(pr).then(v=>set(v==='granted'?'ok':'no'), ()=>set(was));   // 失敗（沒有真的問到）＝維持原樣，下次還能問
  }
  if(gyro.need) { gyro.state='ask'; gyroReq(); }   // 沒按就問不會跳視窗，只會回之前的答案：換頁、重新整理後，允許過的直接能用
  // 12-28 玩家「安卓怎麼還不支援陀螺儀」：其實有支援，是那支手機沒有、或瀏覽器把動作感應器關了，畫面卻什麼都沒說 → 設定打開時聽 1.5 秒，收不到轉動資料就說一聲
  //   只有設定開著才聽，收到一筆就不聽了（不耗電）。平放不動時數字是 0，有數字就算有。miss：''＝沒事、none＝抓不到、off＝瀏覽器不給用
  let gyEar=0, gySeen=false;
  function gyroData(e) { const r=e.rotationRate; if(!r || ![r.alpha,r.beta,r.gamma].some(Number.isFinite)) return; gySeen=true; gyro.miss=''; render(); }
  function spkPick(k,tap) { update({spikeAim:k}); if(tap && k==='gyro' && gyro.need && !['ok','busy'].includes(gyro.state)) gyroReq(); render(); }   // 選陀螺儀：iPhone 還沒允許就當下問；不會動到「陀螺儀」總開關
  function gyroWatch() {
    const want=!!dialog?.open && !gySeen && gyro.state==='ok' && (values.gyroLook!==false || values.spikeAim==='gyro') && matchMedia('(pointer: coarse)').matches; if(want===!!gyEar) return;
    if(!want) { clearTimeout(gyEar); gyEar=0; removeEventListener('devicemotion',gyroData); return; }
    addEventListener('devicemotion',gyroData);
    const id=gyEar=setTimeout(async()=>{
      let off=false; try { off=(await navigator.permissions.query({name:'gyroscope'})).state==='denied'; } catch(_) { /* 這個瀏覽器問不到 */ }
      if(gyEar===id) { gyro.miss=off?'off':'none'; render(); }
    },1500);
  }
  const code = e => /^Shift/.test(e.code) ? 'Shift' : /^Control/.test(e.code) ? 'Control' : e.code || bindings.find(([a])=>a===e.key.toLowerCase())?.[2];
  const key = e => e.key==='Escape' ? 'escape' : bindings.find(([a])=>values.keys[a] && values.keys[a]===code(e))?.[0] || '';
  const keyName = c => ({Space:'空白鍵',Shift:'Shift',Control:'Ctrl',BracketLeft:'[',BracketRight:']',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Mouse1:'滑鼠中鍵',Mouse3:'側鍵 1',Mouse4:'側鍵 2'}[c] || (c || '未綁定').replace(/^Key|^Digit/,''));
  let bindNo='';   // 為什麼沒綁成
  function bind(action,c) { bindNo=''; if (c === 'Enter' || !validCode(c) || !Object.hasOwn(values.keys,action)) return false; const keys={...values.keys}, other=bindings.find(([a])=>a!==action && keys[a]===c)?.[0]; if(other && !keys[action]) { bindNo=`這個鍵已經是「${other===' '?'跳躍':bindings.find(([a])=>a===other)[1].split(/[（：]/)[0]}」，請換一個`; return false; }   /* 自己還沒有鍵：沒得互換，不能把別人的搶走 */ if(other) keys[other]=keys[action]; keys[action]=c; update({keys}); return true; }
  // 提示裡的「左鍵」換成玩家自己設的攻擊鍵（沒設、手機＝原樣）。放在翻譯之後做，中英日都認得
  function atkSwap(s) {
    const c=values.keys.atk; if(!c || !s || matchMedia('(pointer: coarse)').matches) return s; const n=window.VBI18n?.t(keyName(c)) ?? keyName(c);
    return String(s).replace(/滑鼠左鍵|左鍵|左クリック/g,()=>n).replace(/(hold |of |\()?(left |right )?click(:)?/gi,(m,a,b,d)=>/right/i.test(b||'')?m:a?a+n+(d||''):d?n+d:(/^[A-Z]/.test(m)?'Press ':'press ')+n);
  }
  const fill = el => el.style.setProperty('--p', ((el.value - el.min) / ((el.max - el.min) || 1) * 100) + '%');
  function render() {
    for(const el of dialog.querySelectorAll('[data-pref]')) { const val=values[el.dataset.pref]; if(el.type==='checkbox') el.checked=el.dataset.pref==='feel'?val!==false:val; else el.value=val; if(el.type==='range') { el.nextElementSibling.textContent=val; fill(el); } }
    for(const el of dialog.querySelectorAll('[data-sethelp]')) { const i=setHelp(); el.value=2-i; fill(el); for(const b of dialog.querySelectorAll('[data-helpk]')) b.style.color=b.dataset.helpk===values.setHelp?'#FFB81C':'inherit'; dialog.querySelector('[data-helpsay]').textContent=SET_HELP[i][2]; }   /* 12-30 使用者「左邊關中間半 右邊全 有一個滑桿」 */
    for(const el of dialog.querySelectorAll('[data-spkaim]')) { const k=spkAim(); el.value=SPK_AIM.findIndex(([v])=>v===k); fill(el); for(const b of dialog.querySelectorAll('[data-spkk]')) b.style.color=b.dataset.spkk===k?'#FFB81C':'inherit'; dialog.querySelector('[data-spksay]').textContent=spkSay(); }
    for(const b of dialog.querySelectorAll('[data-bind]')) b.textContent=capture===b.dataset.bind?'按下新按鍵…':keyName(values.keys[b.dataset.bind]);
    for(const b of dialog.querySelectorAll('[data-unbind]')) b.hidden=!values.keys[b.dataset.unbind];
    for(const b of dialog.querySelectorAll('[data-atk]')) { b.hidden=!values.keys.atk; b.querySelector('b').textContent=keyName(values.keys.atk); }
    for(const b of dialog.querySelectorAll('[data-map-key]')) b.textContent=keyName(values.keys[b.dataset.mapKey]);
    for(const b of dialog.querySelectorAll('[data-physical]')) {
      const c=b.dataset.physical, normalized=/^Shift/.test(c)?'Shift':/^Control/.test(c)?'Control':c;
      const binding=bindings.find(([a])=>a!=='e' && values.keys[a]===normalized);
      const short={w:'前進',s:'後退',a:'左移',d:'右移',shift:'衝刺',crouch:'蹲下',v:'接球',sf:'正舉／上手',oh:'背舉',b:'攔網',' ':'跳躍',atk:'攻擊',interact:'互動',ready:'準備',start:'開始',t:'表情',p:'切換視角',f:'拋給隊友',item:'道具',arrowup:'前進',arrowdown:'後退',arrowleft:'左移',arrowright:'右移','[':'縮小視野',']':'加大視野'};
      b.classList.toggle('assigned',!!binding);b.classList.toggle('capturing',!!binding && capture===binding[0]);b.querySelector('small').textContent=binding?(short[binding[0]] || binding[1].split('：')[0]):c==='Enter'?'聊天':'';
      b.title=binding?binding[1]:'';
    }
    for(const b of dialog.querySelectorAll('[data-swap]')) { const i=+b.dataset.swap; b.textContent=values.swap[i]?'已左右對調':'原本左右順序'; b.setAttribute('aria-pressed',String(values.swap[i])); }
    { const r=dialog.querySelector('[data-gyro-row]'); if(r) { const on=values.gyroLook!==false, no=gyro.state==='no'; r.hidden=!(on && (no || gyro.state==='ask')); dialog.querySelector('[data-gyro-no]').hidden=!(on && no); } }   /* 12-27 玩家「陀螺儀關不了」：以前多一顆按不動的「已開啟」，看起來像關不掉 → 只留一個開關，開著但還沒允許才多這一行 */
    gyroWatch(); for(const p of dialog.querySelectorAll('[data-gyro-miss]')) p.hidden=!(values.gyroLook!==false && gyro.state==='ok' && gyro.miss===p.dataset.gyroMiss);
    dialog.querySelector('[data-fullscreen]').textContent=document.fullscreenElement?'切回視窗':'進入全螢幕';
  }
  const PO_SET_CSS = '\nhtml body dialog.vb-settings.po-set.po-set.po-set { position: fixed !important; inset: 0 auto 0 0 !important; margin: 0 !important; width: min(780px, calc(62vw / var(--z, 1))) !important; height: auto !important; max-width: none !important; max-height: none !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; overflow: hidden !important; color: #FFF4DF !important; font: 500 15px/1.45 \'Noto Sans TC\', system-ui, sans-serif !important;\n  background: radial-gradient(rgba(255,244,223,.07) 1.3px, transparent 1.7px) 0 0 / 11px 11px, linear-gradient(100deg, rgba(11,27,58,.97), rgba(11,27,58,.9)) !important; clip-path: polygon(0 0, 100% 0, calc(100% - 48px) 100%, 0 100%); }\nhtml body dialog.vb-settings.po-set.po-set.po-set[open] { display: flex !important; flex-direction: column !important; animation: poSetIn .22s ease-out; }\n@keyframes poSetIn { from { transform: translateX(-48px); opacity: 0; } }\nhtml body dialog.vb-settings.po-set.po-set.po-set::backdrop { background: linear-gradient(90deg, rgba(5,10,20,.5), rgba(5,10,20,.1)) !important; backdrop-filter: none !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set:has(#settings-tab-2[aria-selected="true"]) { width: min(1320px, calc(98vw / var(--z, 1))) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > header { display: flex !important; align-items: flex-end !important; justify-content: space-between !important; gap: 16px !important; padding: 30px 84px 8px 44px !important; background: none !important; border: 0 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > header small { display: inline-block !important; padding: 3px 13px !important; background: #1E9489 !important; color: #FFF4DF !important; border-radius: 0 !important; font: 400 13px/1.25 Anton, sans-serif !important; letter-spacing: .24em !important; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }\nhtml body dialog.vb-settings.po-set.po-set.po-set > header h2 { margin: 8px 0 0 !important; color: #FFF4DF !important; font: 900 54px/1.05 \'Noto Sans TC\', sans-serif !important; letter-spacing: .06em !important; text-shadow: 4px 4px 0 #D8583A, 7px 7px 0 #101723 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > header [data-close] { flex: none !important; width: 54px !important; height: 46px !important; padding: 0 !important; background: rgba(16,23,35,.82) !important; color: #FFF4DF !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; font: 900 22px/1 sans-serif !important; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }\nhtml body dialog.vb-settings.po-set.po-set.po-set > header [data-close]:hover { background: #D8583A !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > nav { display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important; gap: 6px !important; width: auto !important; padding: 14px 84px 16px 44px !important; background: none !important; border: 0 !important; overflow-x: auto; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > nav button { flex: 0 0 auto !important; width: auto !important; min-width: 106px !important; min-height: 0 !important; padding: 12px 24px !important; background: rgba(16,23,35,.74) !important; color: #FFF4DF !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; font: 900 18px/1 \'Noto Sans TC\', sans-serif !important; letter-spacing: .1em !important; text-align: center !important; justify-content: center !important; clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%); }\nhtml body dialog.vb-settings.po-set.po-set.po-set > nav button:hover { background: rgba(216,88,58,.92) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > nav button[aria-selected=true] { background: #FFB81C !important; color: #101723 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > .settings-pages { flex: 1 1 auto !important; min-height: 0 !important; overflow-y: auto !important; padding: 4px 96px 20px 44px !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-row { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 18px !important; min-height: 58px !important; margin: 0 0 6px !important; padding: 8px 22px 8px 26px !important; background: rgba(16,23,35,.55) !important; border: 0 !important; border-radius: 0 !important; font-weight: 700 !important; font-size: 17px !important; color: #FFF4DF !important; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-row:hover { background: rgba(16,23,35,.82) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-row > span:first-child { flex: 1 1 auto; min-width: 0; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages p { margin: 10px 6px !important; color: rgba(255,244,223,.68) !important; font-size: 13px !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set input[type=checkbox] { -webkit-appearance: none !important; appearance: none !important; flex: none !important; width: 72px !important; height: 32px !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; cursor: pointer; background: linear-gradient(#FFF4DF, #FFF4DF) 5px 50% / 28px 24px no-repeat, rgba(255,244,223,.18) !important; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); transition: background-position .15s; }\nhtml body dialog.vb-settings.po-set.po-set.po-set input[type=checkbox]:checked { background: linear-gradient(#FFF4DF, #FFF4DF) calc(100% - 5px) 50% / 28px 24px no-repeat, #1E9489 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set input[type=range] { -webkit-appearance: none !important; appearance: none !important; flex: 0 0 44% !important; width: 44% !important; height: 12px !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; cursor: pointer; background: linear-gradient(90deg, #FFB81C var(--p, 50%), rgba(255,244,223,.18) var(--p, 50%)) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 30px; background: #FFF4DF; border: 3px solid #101723; transform: skewX(-14deg); box-shadow: 2px 2px 0 #101723; }\nhtml body dialog.vb-settings.po-set.po-set.po-set input[type=range]::-moz-range-thumb { width: 16px; height: 26px; background: #FFF4DF; border: 3px solid #101723; border-radius: 0; box-shadow: 2px 2px 0 #101723; }\nhtml body dialog.vb-settings.po-set.po-set.po-set output { flex: 0 0 54px !important; text-align: right !important; color: #FFB81C !important; font: 400 22px/1 Anton, sans-serif !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages button, html body dialog.vb-settings.po-set.po-set.po-set .settings-pages select, html body dialog.vb-settings.po-set.po-set.po-set .settings-pages input:not([type=range]):not([type=checkbox]) { padding: 10px 22px !important; background: #1E9489 !important; color: #FFF4DF !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; font: 800 15px/1.15 \'Noto Sans TC\', sans-serif !important; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); cursor: pointer; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages button:hover { background: #27A89A !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages select, html body dialog.vb-settings.po-set.po-set.po-set .settings-pages input:not([type=range]):not([type=checkbox]) { -webkit-appearance: none; appearance: none; flex: 0 0 auto !important; width: 240px !important; max-width: 50% !important; min-width: 0; background: rgba(16,23,35,.92) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages select { padding-right: 40px !important; background: linear-gradient(45deg, transparent 50%, #FFB81C 50%) calc(100% - 22px) 55% / 7px 7px no-repeat, linear-gradient(-45deg, transparent 50%, #FFB81C 50%) calc(100% - 16px) 55% / 7px 7px no-repeat, rgba(16,23,35,.92) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages select option { background: #101723; color: #FFF4DF; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-pages input:not([type=range]):not([type=checkbox]) { cursor: text; box-shadow: inset 0 -3px 0 #FFB81C !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-danger { background: #D8583A !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set [data-reset], html body dialog.vb-settings.po-set.po-set.po-set [data-reset-keys] { margin: 14px 0 0 !important; background: rgba(16,23,35,.85) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-account h3 { margin: 22px 0 8px !important; color: #FFB81C !important; font: 900 20px \'Noto Sans TC\', sans-serif !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .settings-account a { color: #FFB81C !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard, html body dialog.vb-settings.po-set.po-set.po-set .hotkey-editor { background: rgba(16,23,35,.6) !important; border: 0 !important; border-radius: 0 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key { background: rgba(255,244,223,.06) !important; border: 0 !important; border-bottom: 3px solid rgba(0,0,0,.35) !important; border-radius: 3px !important; color: #FFF4DF !important; clip-path: none !important; padding: 5px 2px !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key.assigned { background: #1E9489 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key.capturing, html body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key:hover { background: #FFB81C !important; color: #101723 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key.capturing small, html body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key:hover small { color: #101723 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key kbd { color: inherit !important; background: none !important; border: 0 !important; box-shadow: none !important; font: 700 12px/1 \'Noto Sans TC\', sans-serif !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .control-keyboard .control-key small { color: rgba(255,244,223,.85) !important; background: none !important; padding: 0 !important; letter-spacing: 0 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set .hotkey-editor strong, html body dialog.vb-settings.po-set.po-set.po-set summary { color: #FFB81C !important; font-weight: 900 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer { display: flex !important; align-items: center !important; gap: 16px !important; padding: 14px 96px 26px 44px !important; background: none !important; border: 0 !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer .settings-note { color: rgba(255,244,223,.75) !important; font-size: 13px !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer small { background: none !important; padding: 0 !important; color: rgba(255,244,223,.55) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer [data-close] { margin-left: auto; padding: 14px 52px 14px 46px !important; background: #FFB81C !important; color: #101723 !important; border: 0 !important; border-radius: 0 !important; font: 900 20px/1 \'Noto Sans TC\', sans-serif !important; letter-spacing: .14em !important; clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); box-shadow: inset 0 -5px 0 rgba(16,23,35,.2) !important; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer small + [data-close] { margin-left: 0; }\nhtml body dialog.vb-settings.po-set.po-set.po-set > footer [data-close]:hover { background: #FFC94A !important; }\n@media (pointer: coarse) {\n  html body dialog.vb-settings.po-set.po-set.po-set { inset: 0 !important; width: var(--m-w, 100vw) !important; height: var(--m-h, 100dvh) !important; clip-path: none !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set[open] { display: grid !important; grid-template-columns: 150px minmax(0, 1fr) !important; grid-template-rows: auto minmax(0, 1fr) !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set:has(#settings-tab-2[aria-selected="true"]) { width: var(--m-w, 100vw) !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > header { grid-column: 1 / -1 !important; align-items: center !important; padding: max(10px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) 4px max(22px, env(safe-area-inset-left, 0px)) !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > header small { padding: 2px 9px !important; font-size: 10px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > header h2 { margin-top: 3px !important; font-size: 28px !important; text-shadow: 3px 3px 0 #D8583A, 5px 5px 0 #101723 !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > header [data-close] { width: 46px !important; height: 40px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > nav { grid-row: 2 !important; grid-column: 1 !important; flex-direction: column !important; gap: 5px !important; padding: 6px 0 10px max(22px, env(safe-area-inset-left, 0px)) !important; overflow-y: auto !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > nav button { width: 100% !important; min-width: 0 !important; padding: 11px 12px !important; font-size: 15px !important; text-align: left !important; justify-content: flex-start !important; clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }\n  html body dialog.vb-settings.po-set.po-set.po-set > .settings-pages { grid-row: 2 !important; grid-column: 2 !important; padding: 6px max(16px, env(safe-area-inset-right, 0px)) 10px 14px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set .settings-row { min-height: 46px !important; margin-bottom: 5px !important; padding: 5px 14px 5px 18px !important; font-size: 14px !important; gap: 12px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set input[type=checkbox] { width: 60px !important; height: 28px !important; background-size: 24px 20px, auto !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set .settings-pages button, html body dialog.vb-settings.po-set.po-set.po-set .settings-pages select { padding: 8px 16px !important; font-size: 13px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set .settings-pages select { padding-right: 34px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set output { font-size: 18px !important; flex-basis: 40px !important; }\n  html body dialog.vb-settings.po-set.po-set.po-set > footer { display: none !important; }\n}\nhtml body.touch-ui dialog.vb-settings.po-set.po-set.po-set { zoom: 1 !important; }\n';
  function build() {
    dialog=document.createElement('dialog'); dialog.className='vb-settings po-set';
    // 12-19 設定改版（使用者「網頁感太重」）：從左邊滑出的半透明面板、斜切分頁、遊戲開關、粗條音量；舊主題規則很多層，所以這裡用很高的優先度蓋過去
    { const st=document.createElement('style'); st.id='po-set-style'; st.textContent=PO_SET_CSS; document.head.append(st); } dialog.setAttribute('aria-labelledby','settings-title');
    const check=(k,t)=>`<label class="settings-row"><span>${t}</span><input type="checkbox" data-pref="${k}"></label>`;
    const slider=(k,t,min,max,step)=>`<label class="settings-row"><span>${t}</span><input type="range" data-pref="${k}" min="${min}" max="${max}" step="${step}"><output></output></label>`;
    const say='style="margin:0;padding:0 0 9px;border-bottom:1px solid rgba(255,244,223,.2)"', stops=(n,a,k,list)=>'<div class="settings-row" style="border-bottom:0!important"><span>'+n+'</span><div style="flex:none;width:210px"><input type="range" '+a+' aria-label="'+n+'" min="0" max="'+(list.length-1)+'" step="1" style="width:100%!important;touch-action:none"><div style="display:flex;justify-content:space-between;margin:0 -11px">'+list.map(([v,t])=>'<b role="button" '+k+'="'+v+'" style="display:flex;justify-content:center;white-space:nowrap;width:44px;padding:2px 0 8px;cursor:pointer">'+t+'</b>').join('')+'</div></div></div>';   // 一條滑桿選一個，點字也能選；線畫在說明下面，才看得出說明是哪一條的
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
    const keyboard='<div class="control-keyboard" aria-label="完整鍵盤配置"><div class="keyboard-full"><div class="keyboard-main">'+main.map(row).join('')+'</div><div class="keyboard-nav">'+nav.map(k=>cap(...k)).join('')+'</div><div class="keyboard-num">'+num.map(k=>cap(...k)).join('')+'</div></div><p>亮色鍵顯示目前配置，其他鍵保留完整鍵盤位置。<br><span data-atk hidden><b></b>／</span>左鍵：空手拿球／攻擊來球；持球扣出；發球區發球。<br>V 接球；按住 Q 正舉（上手接球同一鍵）或 E 背舉：左右看選方向、抬頭越高球越高，按越久越大力，球到手上時放開就推出去；第三球會往看的方向送過網。</p></div>';
    /* 12-23 日文、英文介面：先只有大廳這頁載 js/i18n.js，比賽頁翻好之前不出現 */
    const I=window.VBI18n, langRow=I?'<label class="settings-row"><span>語言</span><select data-lang data-raw>'+Object.entries(I.LANGS).map(([k,n])=>`<option value="${k}"${k===I.lang?' selected':''}>${n}</option>`).join('')+'</select></label>':'';
    const pages=[
      ['遊戲',langRow+(matchMedia('(pointer: coarse)').matches?'':check('assistPc','接球輔助'))+check('cameraAssist','視角輔助')+check('landing','落點圈')+check('cues','按鍵提示')+check('third','預設第三人稱')+(feelGate()?check('feel','新版第三人稱'):'')+(matchMedia('(pointer: coarse)').matches?'':check('focusPc','第三人稱動作時推近'))+check('lens','第一人稱廣角鏡頭')+check('rings','顯示隊友耐力圈')+check('nameTags','顯示球員名牌')+check('keyPanel','練習按鍵面板')+(matchMedia('(pointer: coarse)').matches?check('gyroLook','陀螺儀')+(gyro.need?'<div data-gyro-row hidden><div class="settings-row"><span>iPhone 還沒允許</span><button type="button" data-gyro>允許</button></div></div><p data-gyro-no hidden>之前按了「不允許」。把遊戲整個關掉重開，再按「允許」。</p>':'')+'<p data-gyro-miss="none" hidden>這支手機抓不到陀螺儀</p><p data-gyro-miss="off" hidden>瀏覽器關掉了動作感應器，到網站設定裡打開</p>'+slider('gyroSens','陀螺儀靈敏度',.3,3,.1):'')],
      ['畫面','<div class="settings-row"><span>顯示模式</span><button data-fullscreen>進入全螢幕</button></div><label class="settings-row"><span>畫質</span><select data-pref="quality"><option value="high">高</option><option value="low">省電</option></select></label>'+slider('mapSize','小地圖大小',60,150,10)+slider('boardSize','記分板大小',60,150,10)+check('trailInk','新版球軌跡')+check('showFps','顯示 FPS（畫面右上角）')+'<p>視野固定 85°；蹲下時平滑擴大到 100°。</p>'],
      ['控制',(phoneSet()?stops('舉球輔助','data-sethelp','data-helpk',[...SET_HELP].reverse())+'<p data-helpsay '+say+'></p>'+stops('扣球瞄準','data-spkaim','data-spkk',SPK_AIM)+'<p data-spksay '+say+'></p><div class="settings-row"><span>手機按鍵位置與大小</span><button type="button" data-touch-layout>調整按鍵</button></div><label class="settings-row"><span>按鍵文字</span><select data-pref="btnLang"><option value="zh">中文</option><option value="en">英文</option></select></label>'+(OK_OPEN?check('oneKey','簡單操作（四顆鍵）'):'')+'<div class="settings-row"><span>按鍵位置回到預設</span><button type="button" data-touch-reset>重設</button></div><p>按「調整按鍵位置」後拖曳每顆鍵到順手的位置，按「完成」存起來（只存在這支手機）。要在球館裡才能調。</p>':'')+keyboard+'<div class="hotkey-editor"><strong>熱鍵設置</strong><p>點已配置的鍵後，直接按新鍵；或點鍵盤上的按鍵，選擇動作後套用。重複鍵位會互換。</p><span data-hotkey-target>尚未選擇按鍵</span> <select data-hotkey-action>'+bindings.filter(([a])=>a!=='e').map(([a,label])=>'<option value="'+a+'">'+label+'</option>').join('')+'</select> <button type="button" data-hotkey-apply>套用到選取鍵</button></div>'+slider('sensitivity','滑鼠靈敏度',.1,5,.05)+'<details><summary>進階改鍵</summary><p>點按鍵，再按新鍵；重複時互換。Esc 取消。</p><div class="settings-bindings">'+bindings.map(([a,t])=>`<div class="settings-row"><span>${t}</span>${a==='atk'?'<button data-unbind="atk" hidden>清除</button>':''}<button data-bind="${a}"></button></div>`).join('')+'<div class="settings-row"><span>聊天（房間中，固定按鍵）</span><span>Enter</span></div></div></details><button data-reset-keys>全部還原預設按鍵</button>'],
      ['音效',slider('volume','主音量',0,100,1)+slider('sfx','擊球等音效',0,100,1)+slider('crowd','觀眾與球館環境',0,100,1)+slider('music','音樂（大廳、比賽 DJ、練習）',0,100,1)+check('mute','靜音')+'<label class="settings-row"><span>比賽語音講話方式</span><select data-pref="talkMode"><option value="key">按鍵（按住講話）</option><option value="auto">自動感應（有聲音就送）</option></select></label>'],
      ['其他','<button data-reset>還原所有設定</button><div class="settings-account" data-account hidden><h3>帳號</h3><div class="settings-row"><span data-who>目前登入：—</span><button data-switch>切換帳號</button></div><div class="settings-row"><span>登出這個 Google 帳號</span><button data-logout>登出</button></div><div class="settings-row"><span>永久刪除帳號、暱稱和角色外觀（無法復原）・<a href="privacy.html" target="_blank" rel="noopener">隱私權政策</a></span><button data-delete-account class="settings-danger">刪除帳號</button></div><p class="settings-account-err" role="status"></p></div>']
    ];
    dialog.innerHTML='<header><div><small>SETTINGS</small><h2 id="settings-title">設定</h2></div><button data-close aria-label="關閉設定">✕</button></header><nav role="tablist" aria-label="設定分頁">'+pages.map(([t],i)=>`<button role="tab" id="settings-tab-${i}" aria-controls="settings-page-${i}" aria-selected="${i===0}" data-tab="${i}">${t}</button>`).join('')+'</nav><div class="settings-pages">'+pages.map(([,body],i)=>`<section role="tabpanel" id="settings-page-${i}" aria-labelledby="settings-tab-${i}" ${i?'hidden':''}>${body}</section>`).join('')+'</div><footer><span class="settings-note" role="status">變更立即生效</span>'+(window.PLAYONE_VER?'<small class="settings-ver" style="margin-left:auto;margin-right:12px;opacity:.6;font-size:12px;white-space:nowrap">版本 v'+window.PLAYONE_VER+'</small>':'')+'<button data-close>完成</button></footer>';
    document.body.append(dialog);
    // 帳號（登入模式才顯示）：登出、刪除帳號
    import('./account-flow.js').then(async m=>{ if(!m.accountEnabled()) return; dialog.querySelector('[data-account]').hidden=false; const me=await m.accountInfo(); const w=dialog.querySelector('[data-who]'); w.textContent=me?`目前登入：${me.email||me.name||'Google 帳號'}`:'目前沒有登入'; if(!me) { const s=dialog.querySelector('[data-switch]'); s.textContent='使用 Google 登入'; s.toggleAttribute('data-guest-login',true); s.removeAttribute('data-switch'); dialog.querySelectorAll('[data-logout],[data-delete-account]').forEach(x=>x.closest('.settings-row').remove()); } /* 12-24 訪客：只留登入 */ else m.offerRename(w.closest('.settings-account'),true); }).catch(()=>{});
    dialog.addEventListener('click',async e=>{
      const hk=e.target.closest('[data-helpk]'); if(hk){update({setHelp:hk.dataset.helpk});render();return;} const sk=e.target.closest('[data-spkk]'); if(sk){spkPick(sk.dataset.spkk,true);return;}   /* 點滑桿下面的字也能選 */
      const b=e.target.closest('button'); if(!b)return;
      const accErr=dialog.querySelector('.settings-account-err');
      if(b.hasAttribute('data-guest-login')) { dialog.close?.(); (await import('./guest.js')).login(); return; }
      if(b.hasAttribute('data-switch')) { b.disabled=true; try { await (await import('./account-flow.js')).switchAccount(); } catch(err) { accErr.textContent=(err&&err.message)||'切換帳號失敗'; b.disabled=false; } return; }
      if(b.hasAttribute('data-logout')) { try { await (await import('./account-flow.js')).signOut(); } catch(err) { accErr.textContent=(err&&err.message)||'登出失敗'; } return; }
      if(b.hasAttribute('data-delete-account')) {
        const ans=prompt('刪除後，帳號、暱稱和角色外觀都會永久刪除，無法復原。\n確定要刪除，請輸入「刪除」兩個字：');
        if(ans===null) return;
        if(![ '刪除', window.VBI18n?.t('刪除') ].some(w=>w && w.toLowerCase()===ans.trim().toLowerCase())) { accErr.textContent='沒有輸入「刪除」，帳號沒有刪除。'; return; }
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
      if(b.hasAttribute('data-hotkey-apply')){const action=dialog.querySelector('[data-hotkey-action]').value;if(!selectedPhysical || !bind(action,selectedPhysical))dialog.querySelector('.settings-note').textContent=bindNo||'請選擇可用按鍵；Esc、Enter、功能鍵與系統鍵保留。';capture='';}
      if(b.dataset.bind!==undefined)capture=b.dataset.bind;
      if(b.dataset.unbind!==undefined){capture='';update({keys:{...values.keys,[b.dataset.unbind]:''}});}
      if(b.dataset.swap!==undefined) { const swap=[...values.swap]; swap[+b.dataset.swap]=!swap[+b.dataset.swap]; update({swap}); }
      if(b.hasAttribute('data-gyro')) gyro.ask();
      if(b.hasAttribute('data-touch-layout')){if(window.vbTouchLayoutEdit){close();window.vbTouchLayoutEdit();}else b.textContent='進球館後才能調';}
      if(b.hasAttribute('data-touch-reset')){try{localStorage.removeItem('vb.touchLayout');localStorage.removeItem('vb.touchLayout2');}catch(_){}window.vbTouchLayoutApply?.();b.textContent='已重設';}
      if(b.hasAttribute('data-reset-keys')) {capture='';update({keys:defaultKeys(),swap:[false,false,false]});}
      if(b.hasAttribute('data-reset')) {capture='';update({...defaults(),nickname:values.nickname});}
      if(b.hasAttribute('data-fullscreen')) try { if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen(); }catch(_){dialog.querySelector('.settings-note').textContent='瀏覽器未允許全螢幕';}
      render();
    });
    const change=e=>{const el=e.target,k=el.dataset.pref;if(el.hasAttribute('data-spkaim')){spkPick(SPK_AIM[el.value][0],e.type==='change');return;}if(el.hasAttribute('data-lang')){if(e.type==='change')window.VBI18n?.set(el.value);return;}if(el.hasAttribute('data-sethelp')){update({setHelp:SET_HELP[2-el.value][0]});render();return;}if(!k)return;   /* 12-24 使用者：名字取好就不准再改，設定裡的暱稱欄拿掉 */
      update({[k]:el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value}); if(k==='gyroLook') { if(el.checked) gyro.ask(); render(); }   /* 打開時 iPhone 要允許才問（一定要在按下去的當下問） */ if(el.type==='range'){el.nextElementSibling.textContent=values[k];fill(el);}};
    dialog.addEventListener('change',change); dialog.addEventListener('input',e=>{if(e.target.type==='range')change(e);});
    dialog.addEventListener('close',gyroWatch);   // 不管怎麼關的，都不再聽感應器
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('keydown',e=>{if(capture && !/SELECT|INPUT/.test(e.target.tagName)){e.preventDefault();e.stopPropagation();if(e.key==='Escape')capture='';else if(bind(capture,code(e)))capture='';else dialog.querySelector('.settings-note').textContent=bindNo||'此鍵保留給瀏覽器，請選其他鍵';render();}});
    // 滑鼠中鍵、側鍵也能設（按了不要回上一頁）
    for(const t of ['mousedown','mouseup','auxclick']) dialog.addEventListener(t,e=>{ if(![1,3,4].includes(e.button)) return; e.preventDefault(); if(t!=='mousedown' || !capture) return; if(bind(capture,'Mouse'+e.button)) capture=''; else dialog.querySelector('.settings-note').textContent=bindNo; render(); });
    document.addEventListener('fullscreenchange',render);
  }
  function open(){if(!dialog)build();previousFocus=document.activeElement;capture='';dispatchEvent(new Event('vb-settings-open'));gySeen=false;render();dialog.showModal();gyroWatch();}
  function close(){capture='';dialog.close();dispatchEvent(new Event('vb-settings-close'));previousFocus?.focus();}
  window.VBSettings={get values(){return values;},get setHelp(){return setHelp();},get spikeAim(){return spkAim()==='gyro' && gyro.state==='ok' && !gyro.miss?'gyro':'drag';},sample:sampleOn,feelLive:FEEL_LIVE,feelAsk:()=>feelGate() && values.feel===null && read('vb.feelTried')==='1',gyro,audioMic,bindings,defaults,update,session,bind,key,keyName,atkSwap,open,close,nicknameError,get isOpen(){return !!dialog?.open;}};
  // Personal preferences are intentionally tab-local until reload; room rules never use storage events.
})();
