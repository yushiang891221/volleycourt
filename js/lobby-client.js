/* Independent lobby socket: never changes or waits on the gameplay transport. */
(() => {
  'use strict';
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
