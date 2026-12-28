(() => {
  'use strict';
  let socket,timer,read,no=null,last='',lastBeat=0,closed=false,wasHost=false;
  let chatHook=null,chats=[],chatAt=0,players=[],inviteHook=null,inviteAt=0;   /* 12-10 遊戲裡的聊天「大廳」分頁（js/room-chat.js）：用這條原本就連著的大廳連線，不另開 */
  function snapshot(){try{return read?.();}catch(_){return null;}}
  function sync(force=false){
    const s=snapshot();if(!s || closed)return;
    const status=s.practice?'練習中':s.active?(s.playing?'比賽中':'房間中'):'大廳中';
    const next=JSON.stringify([s.name,status,s.code,s.count,s.isHost,s.mode]);
    const changed=next!==last;
    if(force || changed){
      socket.send({k:'hello',v4:1,name:s.name,status,...(s.active&&!s.practice?{code:s.code}:{})});
      last=next;wasHost=s.isHost;
    }
    if(s.active && !s.practice && s.isHost && no && (force || changed || Date.now()-lastBeat>=10000)) {
      if(socket.send({k:'room-update',no,count:s.count,status:s.playing?'playing':'waiting',latency:s.latency,mode:s.mode}))lastBeat=Date.now();
    }
  }
  window.VBGameLobby={start(getState){
    read=getState;
    socket=VBLobby.connect({hello:()=>{const s=snapshot();return {name:s?.name||'球友',status:s?.practice?'練習中':'大廳中'};},onstate:state=>{if(state==='online'){last='';lastBeat=0;}},onmessage:m=>{
      if(m.k==='players' || m.k==='state') {
        players=m.players||[];const me=players.find(p=>p.id===VBLobby.id);no=me?.no||null;
      }
      if(m.k==='state' && Array.isArray(m.chats)){chats=m.chats.slice(-50);chatHook?.({k:'history',list:chats});}
      else if(m.k==='chat' && m.chat){chats=[...chats,m.chat].slice(-50);chatHook?.({k:'chat',chat:m.chat});}
      else if(m.k==='room-invite-sent'){inviteAt=0;inviteHook?.({ok:true,to:m.to,name:m.name});}
      else if(m.k==='error' && inviteAt && Date.now()-inviteAt<3000){inviteAt=0;inviteHook?.({ok:false,reason:m.reason});}
      else if(m.k==='error' && chatAt && Date.now()-chatAt<3000){chatAt=0;chatHook?.({k:'error',reason:m.reason});}
      // Lobby failures intentionally do not call any game API.
    }});
    timer=setInterval(()=>sync(),1000);
  },chat:{
    on(fn){chatHook=fn;fn({k:'history',list:chats});},
    send(text){if(closed || !socket)return false;const ok=socket.send({k:'chat',text});if(ok)chatAt=Date.now();return ok;}
  },invite:{
    players:()=>players,
    snapshot,
    on(fn){inviteHook=fn;},
    send(to){if(closed || !socket || !no)return false;const ok=socket.send({k:'room-invite',to});if(ok)inviteAt=Date.now();return ok;}
  },leave(){
    if(closed)return;closed=true;clearInterval(timer);
    const s=snapshot();if(no && (s?.isHost || wasHost))socket?.send({k:'room-close',no});
    socket?.close();
  }};
  addEventListener('pagehide',()=>window.VBGameLobby.leave());
  /* 12-19 使用者「自訂房間是不是還沒有邀請好友的功能」：☰ →「房間玩家」右上多一顆「邀請好友」，列出好友；在大廳的可以邀，
     對方大廳跳邀請卡、按加入直接進房（密碼房免密碼，伺服器 room-invite）；積分賽、練習不出現 */
  if(typeof document!=='undefined' && typeof location!=='undefined'){   // 沙盒檢查（verify-web002-state）沒有畫面：不裝邀請介面
  const RANKED=/[?&]ranked=1(&|$)/.test(location.search);
  const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let friends=null,friendsAt=0,sent=new Map(),open=false,note='';
  const fake=()=>/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?globalThis.__vbRoomInviteFake:null;   // 本機看畫面用：{ friends:[名字], players:[{id,name,status,no}] }
  const canInvite=()=>{if(fake())return true;const s=snapshot();return !RANKED && !!s?.active && !s.practice && !!no;};
  async function loadFriends(){
    if(fake()){friends=fake().friends;players=fake().players;return;}
    if(friends && Date.now()-friendsAt<60000)return;
    try{const m=await import('./friends.js');friends=(await m.friendList()).filter(f=>f.state==='friend').map(f=>f.nickname||f.name).filter(Boolean);friendsAt=Date.now();}
    catch(_){friends=friends||[];note='讀不到好友名單';}
  }
  function rows(){
    const by=new Map(players.map(p=>[p.name,p])),list=(friends||[]).map(n=>{const p=by.get(n);
      const st=!p?{t:'離線',ok:false,r:3}:p.no===no&&no?{t:'已在房間',ok:false,r:2}:p.no||p.status!=='大廳中'?{t:p.status||'忙碌中',ok:false,r:1}:{t:'在大廳',ok:true,r:0};
      return {n,p,st};});
    return list.sort((a,b)=>a.st.r-b.st.r||a.n.localeCompare(b.n,'zh-Hant'));
  }
  function draw(){
    const box=document.getElementById('rp-inv');if(!box)return;
    if(!open){box.hidden=true;return;}box.hidden=false;
    if(!friends){box.innerHTML='<p class="rpi-empty">讀取中…</p>';return;}
    const list=rows();
    box.innerHTML=(note?`<p class="rpi-empty">${esc(note)}</p>`:'')+(list.length?`<ul>${list.map(x=>{const t=sent.get(x.n),done=t&&Date.now()-t<30000;
      return `<li class="${x.st.ok?'on':''}"><i></i><b>${esc(x.n)}</b><small>${done?'已邀請':esc(x.st.t)}</small><button type="button" data-inv="${esc(x.p?.id||'')}" data-n="${esc(x.n)}"${x.st.ok&&!done?'':' disabled'}>${done?'已邀請':'邀請'}</button></li>`;}).join('')}</ul>`:'<p class="rpi-empty">還沒有好友，可以在大廳的好友頁加好友</p>');
  }
  function setup(){
    const dlg=document.getElementById('room-players');if(!dlg){setTimeout(setup,1000);return;}
    const st=document.createElement('style');st.textContent=`
#room-players header .rp-inv-btn{all:unset;box-sizing:border-box;width:auto;height:auto;white-space:nowrap;margin-left:auto;margin-right:4px;padding:8px 18px;border:0;background:#FFB81C;color:#101723;font:900 14px 'Noto Sans TC',sans-serif;letter-spacing:.06em;cursor:pointer;clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)}
#room-players header .rp-inv-btn[aria-pressed=true]{background:#D8583A;color:#FFF4DF}
#room-players header .rp-inv-btn[hidden]{display:none}
#room-players header .rp-inv-btn:not([hidden])~button{margin-left:0}
#rp-inv{margin:0 0 10px;padding:10px 12px;background:rgba(16,23,35,.6);max-height:min(46vh,320px);overflow:auto}
#rp-inv ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
#rp-inv li{display:flex;align-items:center;gap:10px;padding:6px 8px 6px 12px;background:rgba(11,27,58,.85);clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
#room-players #rp-inv li>i{box-shadow:none;width:9px;height:9px;border-radius:50%;background:#6F7DA0;flex:none}#room-players #rp-inv li.on>i{background:#5FD3C5}
#room-players #rp-inv li>b{flex:1;font-weight:900;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#FFF4DF;font:900 15px 'Noto Sans TC',sans-serif}
#room-players #rp-inv li>small{flex:none;white-space:nowrap;color:rgba(255,244,223,.62);font:700 12px 'Noto Sans TC',sans-serif}
#room-players #rp-inv li>button{all:unset;box-sizing:border-box;flex:none;width:auto;padding:6px 16px;border:0;background:#FFB81C;color:#101723;font:900 13px 'Noto Sans TC',sans-serif;cursor:pointer;clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%)}
#room-players #rp-inv li>button:disabled{background:rgba(255,244,223,.12);color:rgba(255,244,223,.5);cursor:default}
#rp-inv .rpi-empty{margin:4px 0;color:rgba(255,244,223,.7);font:700 13px 'Noto Sans TC',sans-serif}`;
    document.head.append(st);
    const head=dlg.querySelector('header'),btn=document.createElement('button');btn.type='button';btn.className='rp-inv-btn';btn.textContent='邀請好友';btn.setAttribute('aria-pressed','false');
    head.insertBefore(btn,head.querySelector('button'));
    const box=document.createElement('div');box.id='rp-inv';box.hidden=true;head.after(box);
    btn.addEventListener('click',async()=>{open=!open;btn.setAttribute('aria-pressed',String(open));draw();if(open){await loadFriends();draw();}});
    box.addEventListener('click',e=>{const b=e.target.closest('button[data-inv]');if(!b||b.disabled||!b.dataset.inv)return;
      if(window.VBGameLobby.invite.send(b.dataset.inv)){sent.set(b.dataset.n,Date.now());draw();}else toast('連線中，等一下再試');});
    window.VBGameLobby.invite.on(r=>{if(r.ok)toast(`已邀請 ${r.name}`);else{toast(r.reason||'邀請失敗');for(const [n,t] of sent)if(Date.now()-t<4000)sent.delete(n);draw();}});
    setInterval(()=>{const ok=canInvite();btn.hidden=!ok;if(!ok&&open){open=false;btn.setAttribute('aria-pressed','false');}if(dlg.open&&open)draw();},1500);
    dlg.addEventListener('close',()=>{open=false;btn.setAttribute('aria-pressed','false');draw();});
  }
  function toast(t){if(typeof window.toast==='function')return window.toast(t,1600);const d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:9999;padding:10px 22px;background:#101723;color:#FFF4DF;font:900 15px Noto Sans TC,sans-serif';document.body.append(d);setTimeout(()=>d.remove(),1600);}
  if(document.readyState==='loading')addEventListener('DOMContentLoaded',setup);else setup();
  }
})();
