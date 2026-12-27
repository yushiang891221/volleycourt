/* Independent lobby socket: never changes or waits on the gameplay transport. */
(() => {
  'use strict';
  // 12-11 管理員公告（伺服器 k:'notice'，大廳留言打「/公告 內容」）：大廳和比賽頁（練習、自訂房、積分賽）都顯示在畫面上方偏中、記分板下面，
  //   點不到（不擋操作），幾秒後自己淡掉；同一則公告換頁後不重複跳
  function showNotice(n) {
    const text = String(n?.text || '').slice(0, 120), at = String(+n?.at || 0);
    if (!text || !document.body) return;
    try { if (sessionStorage.getItem('vbNoticeAt') === at) return; sessionStorage.setItem('vbNoticeAt', at); } catch (_) {}
    document.getElementById('vb-notice')?.remove();
    // 12-13 使用者「讓我發的公告明顯一點」：亮黃底大橫幅＋橘紅「公告」標籤，從上面彈進來、閃三下；停 9～16 秒（照字數）
    //   比賽頁先大大地出現 4 秒，再縮小變淡，不擋看球；掛在 html 底下（大廳 body 有 zoom，掛 body 位置會跑掉）
    const game = !!document.getElementById('w-exit'), stay = Math.min(16000, 9000 + text.length * 120);
    const font = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif';
    const el = document.createElement('div'); el.id = 'vb-notice'; el.setAttribute('role', 'status');
    const tag = document.createElement('b'), msg = document.createElement('span'); tag.textContent = '公告'; msg.textContent = text;
    Object.assign(el.style, { position: 'fixed', left: '50%', right: 'auto', bottom: 'auto', top: 'calc(env(safe-area-inset-top, 0px) + 17vh)', margin: '0', padding: '0', overflow: 'visible', transform: 'translateX(-50%)', transformOrigin: '50% 0', zIndex: '2147483000',
      display: 'flex', alignItems: 'stretch', boxSizing: 'border-box', width: 'max-content', maxWidth: 'min(88vw, 820px)', background: '#FFB81C', color: '#0B1B3A', border: '3px solid #0B1B3A',
      boxShadow: '0 0 0 3px #FFB81C, 0 12px 34px rgba(0,0,0,.5)', pointerEvents: 'none', transition: 'transform .45s, opacity .45s' });
    Object.assign(tag.style, { display: 'flex', alignItems: 'center', flex: 'none', padding: '0 .8em', background: '#E8452C', color: '#fff', font: '900 clamp(14px, 1.5vw, 21px)/1.2 ' + font, whiteSpace: 'nowrap' });
    Object.assign(msg.style, { padding: '.5em .85em', font: '900 clamp(16px, 1.9vw, 27px)/1.35 ' + font, overflowWrap: 'anywhere' });
    el.append(tag, msg); document.documentElement.append(el);
    try { if (el.showPopover) { el.popover = 'manual'; el.showPopover(); } } catch (_) { el.removeAttribute('popover'); }   /* 設定、邀請這類視窗開著時也疊在最上面 */
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el.animate && !calm) {
      el.animate([{ transform: 'translateX(-50%) translateY(-28vh) scale(.8)', opacity: 0 }, { transform: 'translateX(-50%) translateY(10px) scale(1.07)', opacity: 1, offset: .6 }, { transform: 'translateX(-50%)', opacity: 1 }], { duration: 560, easing: 'ease-out' });
      const s0 = el.style.boxShadow; el.animate([{ boxShadow: s0 }, { boxShadow: '0 0 0 9px #fff, 0 0 46px 14px rgba(255,184,28,.95)' }, { boxShadow: s0 }], { duration: 800, iterations: 3, delay: 560, easing: 'ease-in-out' });
    }
    if (game) setTimeout(() => { el.style.transform = 'translateX(-50%) scale(.68)'; el.style.opacity = '.88'; }, 4000);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 500); }, stay);
  }
  window.VBShowNotice = showNotice;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  function identity() {
    let value;
    try { value=JSON.parse(sessionStorage.getItem('vb.lobby.identity')); } catch (_) {}
    if(!value || !value.id || !value.token) {
      value={id:crypto.randomUUID(),token:crypto.randomUUID()};
      try{sessionStorage.setItem('vb.lobby.identity',JSON.stringify(value));}catch(_){}
    }
    return value;
  }
  const user=identity();
  function override() { return local ? new URLSearchParams(location.search).get('lobby') : null; }
  async function endpoint(again=false) {   /* again：連三次都連不上 → 重新問網址（12-28 平常用這台記住的） */
    let base=null;
    try{const S=await import('./servers.js');base=S.pickServer(await S.serverList(again))?.url||null;}catch(_){base=null;}   /* 選伺服器：連使用者選的那台 */
    if(!base) {
      const response=await fetch('/api/rt-config',{signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('config');base=(await response.json()).cf;
    }
    const url=new URL(base);
    if(!['ws:','wss:'].includes(url.protocol))throw new Error('protocol');
    url.pathname=url.pathname.replace(/\/room(?:\/.*)?\/?$/, '').replace(/\/$/, '') + '/lobby';
    if(url.pathname.endsWith('/lobby/lobby'))url.pathname=url.pathname.slice(0,-6);
    url.search='';url.searchParams.set('id',user.id);url.searchParams.set('token',user.token);url.searchParams.set('pd','1');   /* 12-07：告訴伺服器這版看得懂「只送有變的名單」 */
    return url;
  }
  window.VBLobby={id:user.id,carry(query){const value=override();if(value)query.set('lobby',value);},home(){const q=new URLSearchParams();const value=override();if(value)q.set('lobby',value);return 'index.html'+(q.size?'?'+q:'')+'#lobby';},connect({hello,onmessage=()=>{},onstate=()=>{},idle=0,busy=()=>false}) {
    let ws,retry,timeout,ping,attempt=0,stopped=false,lastPong=0,gen=0,nap=false,napT=0;
    // 12-07 容量：伺服器只送有變的玩家（pl）和房間（rl）；這裡接回整份，再照舊交給大廳畫面（k:'players'／'rooms'）
    const pl=new Map(),rl=new Map();
    const apply=(map,key,m)=>{for(const x of m.up||[])map.set(x[key],x);for(const k of m.rm||[])map.delete(k);return [...map.values()];};
    const patch=m=>{
      if(m.k==='state'){pl.clear();rl.clear();for(const x of m.players||[])pl.set(x.id,x);for(const x of m.rooms||[])rl.set(x.no,x);}
      else if(m.k==='players'){pl.clear();for(const x of m.players||[])pl.set(x.id,x);}
      else if(m.k==='rooms'){rl.clear();for(const x of m.rooms||[])rl.set(x.no,x);}
      else if(m.k==='pl')return {k:'players',players:apply(pl,'id',m)};
      else if(m.k==='rl')return {k:'rooms',rooms:apply(rl,'no',m)};
      else if(m.k==='notice')showNotice(m.notice);
      else if(m.k==='maint'){window.VB_MAINT=m.maint||null;dispatchEvent(new Event('vb-maint'));}   /* 12-18 維修時間由伺服器給（js/maint-banner.js 倒數） */
      return m;
    };
    const send=m=>{if(ws?.readyState!==WebSocket.OPEN)return false;ws.send(JSON.stringify(m));return true;};
    const clear=()=>{clearTimeout(timeout);clearInterval(ping);};
    function again(){clear();if(stopped||nap)return;onstate('offline');clearTimeout(retry);retry=setTimeout(start,Math.min(30000,1000*2**Math.min(attempt++,5))+Math.random()*300);}
    async function start(){
      if(stopped||nap)return;const g=++gen;onstate('connecting');
      try{
        await window.VBGuest?.ready;if(window.VBGuest?.on){stopped=true;onstate('guest');return;}   /* 12-24 訪客不連有帳號的人的大廳（在線名單、聊天、房間） */
        const url=await endpoint(attempt>2);const {getAccountService}=await import('./auth.js');
        const token=await (await getAccountService()).accessToken();
        if(stopped||nap||g!==gen)return;ws=new WebSocket(url, ['volleycourt', token]);
        timeout=setTimeout(()=>ws.close(),10000);
        ws.onopen=()=>{clearTimeout(timeout);attempt=0;lastPong=Date.now();onstate('online');send({k:'hello',...hello()});ping=setInterval(()=>{if(Date.now()-lastPong>45000){ws.close();return;}if(ws.readyState===WebSocket.OPEN)ws.send('ping');},15000);};
        ws.onmessage=e=>{if(e.data==='pong'){lastPong=Date.now();return;}try{onmessage(patch(JSON.parse(e.data)));}catch(error){console.warn('大廳訊息處理失敗',error);}};
        ws.onerror=()=>ws.close();ws.onclose=e=>{if(e.code===4001){stopped=true;clear();onstate('offline');}else again();};
      }catch(_){if(g===gen)again();}
    }
    // 12-23 使用者「大廳中切到背景過久就讓他離線」：畫面看不到連續 idle 毫秒 → 自己斷線（在線名單、監控頁就沒有他）；切回來馬上連回。
    //   busy()（配對中、盃賽等候室）時不斷，每分鐘再看一次。手機把分頁凍住（freeze）後計時器不會跑，凍住前先斷。
    //   舊連線的事件先拿掉：晚到的 onclose 會再開一條，兩條同身分會被伺服器當成別處登入、整個停掉
    function rest(){
      clearTimeout(napT);if(stopped||nap||document.visibilityState!=='hidden')return;
      if(busy()){napT=setTimeout(rest,60000);return;}
      nap=true;clearTimeout(retry);clear();if(ws){ws.onopen=ws.onmessage=ws.onerror=ws.onclose=null;ws.close();}onstate('offline');
    }
    function wake(){if(document.visibilityState==='hidden')return;clearTimeout(napT);if(nap&&!stopped){nap=false;attempt=0;start();}}
    if(idle){
      const seen=()=>{if(document.visibilityState==='hidden'){clearTimeout(napT);napT=setTimeout(rest,idle);}else wake();};
      document.addEventListener('visibilitychange',seen);document.addEventListener('freeze',rest);addEventListener('pageshow',wake);seen();
    }
    start();
    return {send,close(){stopped=true;clearTimeout(retry);clearTimeout(napT);clear();ws?.close();}};
  }};
})();
