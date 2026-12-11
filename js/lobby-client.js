/* Independent lobby socket: never changes or waits on the gameplay transport. */
(() => {
  'use strict';
  // 12-11 管理員公告（伺服器 k:'notice'，大廳留言打「/公告 內容」）：大廳和比賽頁（練習、自訂房、積分賽）都顯示在畫面上方偏中、記分板下面，
  //   半透明小橫幅、點不到（不擋操作），幾秒後自己淡掉；同一則公告換頁後不重複跳
  function showNotice(n) {
    const text = String(n?.text || '').slice(0, 120), at = String(+n?.at || 0);
    if (!text || !document.body) return;
    try { if (sessionStorage.getItem('vbNoticeAt') === at) return; sessionStorage.setItem('vbNoticeAt', at); } catch (_) {}
    document.getElementById('vb-notice')?.remove();
    const el = document.createElement('div'); el.id = 'vb-notice'; el.setAttribute('role', 'status'); el.textContent = '📢 ' + text;
    Object.assign(el.style, { position: 'fixed', left: '50%', top: 'calc(env(safe-area-inset-top, 0px) + 17vh)', transform: 'translate(-50%,-8px)', zIndex: '2147483000',
      maxWidth: 'min(80vw, 560px)', padding: '7px 16px', borderRadius: '999px', background: 'rgba(11,27,58,.78)', color: '#FFE7A8', border: '1px solid rgba(255,184,28,.75)',
      font: '700 15px/1.35 system-ui, "Microsoft JhengHei", "PingFang TC", sans-serif', textAlign: 'center', pointerEvents: 'none', opacity: '0',
      transition: 'opacity .35s, transform .35s', textShadow: '0 1px 2px rgba(0,0,0,.6)', boxShadow: '0 4px 14px rgba(0,0,0,.35)', overflowWrap: 'anywhere' });
    document.body.append(el);
    setTimeout(() => { el.style.opacity = '1'; el.style.transform = 'translate(-50%,0)'; }, 30);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, Math.min(12000, 5000 + text.length * 120));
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
  async function endpoint() {
    let base=null;
    try{const S=await import('./servers.js');base=S.pickServer(await S.serverList())?.url||null;}catch(_){base=null;}   /* 選伺服器：連使用者選的那台 */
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
  window.VBLobby={id:user.id,carry(query){const value=override();if(value)query.set('lobby',value);},home(){const q=new URLSearchParams();const value=override();if(value)q.set('lobby',value);return 'index.html'+(q.size?'?'+q:'')+'#lobby';},connect({hello,onmessage=()=>{},onstate=()=>{}}) {
    let ws,retry,timeout,ping,attempt=0,stopped=false,lastPong=0;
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
      return m;
    };
    const send=m=>{if(ws?.readyState!==WebSocket.OPEN)return false;ws.send(JSON.stringify(m));return true;};
    const clear=()=>{clearTimeout(timeout);clearInterval(ping);};
    function again(){clear();if(stopped)return;onstate('offline');clearTimeout(retry);retry=setTimeout(start,Math.min(30000,1000*2**Math.min(attempt++,5))+Math.random()*300);}
    async function start(){
      if(stopped)return;onstate('connecting');
      try{
        const url=await endpoint();const {getAccountService}=await import('./auth.js');
        const token=await (await getAccountService()).accessToken();
        if(stopped)return;ws=new WebSocket(url, ['volleycourt', token]);
        timeout=setTimeout(()=>ws.close(),10000);
        ws.onopen=()=>{clearTimeout(timeout);attempt=0;lastPong=Date.now();onstate('online');send({k:'hello',...hello()});ping=setInterval(()=>{if(Date.now()-lastPong>45000){ws.close();return;}if(ws.readyState===WebSocket.OPEN)ws.send('ping');},15000);};
        ws.onmessage=e=>{if(e.data==='pong'){lastPong=Date.now();return;}try{onmessage(patch(JSON.parse(e.data)));}catch(error){console.warn('大廳訊息處理失敗',error);}};
        ws.onerror=()=>ws.close();ws.onclose=e=>{if(e.code===4001){stopped=true;clear();onstate('offline');}else again();};
      }catch(_){again();}
    }
    start();
    return {send,close(){stopped=true;clearTimeout(retry);clear();ws?.close();}};
  }};
})();
