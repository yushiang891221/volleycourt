'use strict';
const $ = id => document.getElementById(id);
const paths = {
  ball: '<circle cx="12" cy="12" r="10"/><path d="M3 8q10 1 16 11M11 2q-4 9 0 20M4 18q6-9 18-8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  court: '<path d="M3 5h18v14H3zM12 5v14M3 9h18M3 15h18"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>',
  refresh: '<path d="M20 8a9 9 0 1 0 0 8M20 3v5h-5"/>',
  game: '<path d="M7 7h10q4 0 5 10-1 5-6-1H8q-5 6-6 1Q3 7 7 7ZM7 10v5M4.5 12.5h5M16 11h.1M19 14h.1"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6M19 14q3 1 3 7"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
  signal: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>',
  link: '<path d="m9 15 6-6M9 7l3-3a5 5 0 0 1 7 7l-3 3M15 17l-3 3a5 5 0 0 1-7-7l3-3"/>',
  chat: '<path d="M3 3h18v14H9l-6 5z"/><path d="M7 8h10M7 12h7"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  megaphone: '<path d="m3 9 17-5v16L3 15zM6 16l2 6h4l-2-5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>',
  send: '<path d="m2 3 20 9-20 9 4-9zM6 12h16"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM17 9l5 6M22 9l-5 6"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q8 8 0 16"/>',
  trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3q0 4 4 4M17 5h4v3q0 4-4 4M12 15v6M7 21h10"/>',
  rank: '<path d="M2 21V12h6v9M9 21V3h6v18M16 21v-6h6v6"/>',
  shirt: '<path d="m8 3-6 4 3 5 3-2v12h8V10l3 2 3-5-6-4q-4 5-8 0z"/>',
  settings: '<circle cx="12" cy="12" r="4"/><path d="m10 2-1 3-3 1-3-1-2 4 3 2v3l-2 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 1 2-4-3-2v-3l2-2-2-4-3 1-3-1-1-3z"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.user}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
﻿let nickname=VBSettings.values.nickname, rooms=[], players=[], roomPage=0, playerPage=0, connected=false, selectedRoom=null;
const ACCOUNT_PAGE_SIZE=24;   /* 12-16 省 Supabase 流量：一次 100 人（約 9 KB，6 小時 1200 多次＝資料量最大的一項）→ 24 人（一頁只顯示 8 人，在線的又排前面，大多用不到後面）；往後翻才讀下一批 */
let accountChunks=new Map(), accountTotal=null, accountFailures=new Map(), accountRequests=new Map(), accountUnavailable=false, accountListStarted=false, accountTimer=null;
let sound=false, audioContext;
const demo=new URLSearchParams(location.search).get('demo')==='1';
const samples=Array.from({length:8},(_,i)=>({no:101+i,name:`開發示範練球室 ${i+1}`,mode:i%2?'6v6':'2v2',count:i+1,max:20,status:i%3?'waiting':'playing',locked:i===2,latency:20+i}));
function notify(message){
 $('toast').textContent=message;$('toast').hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').hidden=true,4000);
 // Native dialogs occupy the top layer; display errors inside them too.
 for(const dialog of document.querySelectorAll('dialog[open]')){
  if(!dialog.matches(':modal'))continue;   // 12-24 新大廳的介面不蓋全畫面，上面的提示看得到，不用再寫一次
  let error=dialog.querySelector('.form-error');
  if(!error){const host=dialog.querySelector('form')||dialog.querySelector('.pi-main');if(!host)continue;error=document.createElement('p');error.className='form-error';error.setAttribute('role','alert');host.append(error);}   /* 12-07：邀請隊友視窗沒有 form，以前這裡出錯 → 顯示成「組隊畫面更新失敗」 */
  error.textContent=message;
 }
}
function page(prefix,index,total,size){
 const pages=Math.max(1,Math.ceil(total/size)), current=Math.min(index,pages-1);
 $(prefix+'-page').textContent=`${current+1} / ${pages}`;
 $(prefix+'-prev').disabled=current===0;$(prefix+'-next').disabled=current===pages-1;return current;
}
function offlineStatus(lastSeen, now=Date.now()){
 if(!lastSeen || !Number.isFinite(Date.parse(lastSeen)))return '離線';
 const minutes=Math.max(0,Math.floor((now-Date.parse(lastSeen))/60000));
 return '離線・'+(minutes<5?'剛剛':minutes<60?`${minutes} 分鐘前`:minutes<1440?`${Math.floor(minutes/60)} 小時前`:`${Math.floor(minutes/1440)} 天前`);
}
function mergePlayers(online, accounts, selfId, selfName, now=Date.now()){
 const onlineByName=new Map(online.map(p=>[p.name,p]));
 return (accounts||[]).map(a=>{
  const active=onlineByName.get(a.nickname);
  return active
   ? {...active,last_seen_at:a.last_seen_at||active.last_seen_at,offline:false,self:active.id===selfId||a.nickname===selfName}
   : {name:a.nickname,last_seen_at:a.last_seen_at,status:offlineStatus(a.last_seen_at,now),offline:true,self:a.nickname===selfName};
 });
}
function loadAccountPage(offset,force=false){
 if(!accountListStarted)return;
 if(accountRequests.has(offset))return accountRequests.get(offset);
 if(!force&&accountChunks.has(offset))return;
 const failedAt=accountFailures.get(offset)||0;
 if(!force&&Date.now()-failedAt<30000)return;
 const request=(async()=>{
  try{
   const {getAccountService}=await import('./auth.js');
   const service=await getAccountService();
   const rows=service?await service.rpc('lobby_accounts_page',{p_limit:ACCOUNT_PAGE_SIZE,p_offset:offset}):[];
   const totalRow=Array.isArray(rows)?rows.find(row=>row.total_count!==null&&row.total_count!==undefined):null;
   if(totalRow)accountTotal=Math.max(0,Number(totalRow.total_count)||0);
   const pageRows=Array.isArray(rows)?rows.filter(row=>row.nickname):[];
   accountChunks.delete(offset);accountChunks.set(offset,{rows:pageRows,loadedAt:Date.now()});
   while(accountChunks.size>30)accountChunks.delete(accountChunks.keys().next().value);
   accountFailures.delete(offset);accountUnavailable=false;
   try{const c=JSON.parse(sessionStorage.getItem(ACCOUNT_CACHE)||'{}');c[offset]={rows:pageRows,at:Date.now()};c.total=accountTotal;sessionStorage.setItem(ACCOUNT_CACHE,JSON.stringify(c));}catch{}   /* 12-11 存在這個分頁：打完比賽回大廳 5 分鐘內不重讀 */
   if(accountTotal!==null)playerPage=Math.min(playerPage,Math.max(0,Math.ceil((accountTotal+players.length)/playersPerPage)-1));
  }catch{
   accountFailures.set(offset,Date.now());accountUnavailable=true;
  }finally{
   accountRequests.delete(offset);
   if(accountListStarted)renderPlayers();
  }
 })();
 accountRequests.set(offset,request);
 return request;
}
function refreshAccounts(auto){
 if(auto&&(document.hidden||!$('players')?.offsetParent))return;
 refreshAccounts.at=Date.now();   /* 12-07 省資料庫流量：分頁在背景、名單沒顯示（手機切到別的分頁）就不自動更新；回來時再補 */
 const first=Math.max(0,playerPage*playersPerPage-players.length),end=accountTotal===null?first+1:Math.min(accountTotal,first+playersPerPage),offsets=new Set();   /* 名單前面先列在線的人 */
 for(let i=first;i<end;){const offset=Math.floor(i/ACCOUNT_PAGE_SIZE)*ACCOUNT_PAGE_SIZE;offsets.add(offset);i=offset+ACCOUNT_PAGE_SIZE;}
 return Promise.all([...offsets].map(offset=>loadAccountPage(offset,true)));
}
/* 12-11 省資料庫流量：名單（一次 100 人）每回大廳都重讀 → 這個分頁 5 分鐘內讀過就先用存著的，之後照常每 10 分鐘更新 */
const ACCOUNT_CACHE='vb.lobby.accounts2';   /* 12-16 一批人數改了：換新名字，不拿舊的 100 人那份 */
function restoreAccounts(){
 try{
  const c=JSON.parse(sessionStorage.getItem(ACCOUNT_CACHE)||'null'),first=c&&c[0];
  if(!first||!Array.isArray(first.rows)||Date.now()-first.at>5*60*1000)return false;
  for(const [k,v] of Object.entries(c))if(/^\d+$/.test(k)&&Array.isArray(v?.rows)&&Date.now()-v.at<5*60*1000)accountChunks.set(+k,{rows:v.rows,loadedAt:v.at});
  if(Number.isFinite(c.total))accountTotal=c.total;
  refreshAccounts.at=first.at;renderPlayers();return true;
 }catch{return false;}
}
function startAccountList(){
 if(accountListStarted)return;
 accountListStarted=true;
 import('./last-seen.js').then(({startLastSeen})=>startLastSeen()).catch(()=>{});
 if(!restoreAccounts())refreshAccounts();
 accountTimer=setInterval(()=>refreshAccounts(true),10*60*1000);   /* 12-07 使用者：名單更新再放慢，10 分鐘一次（按重新整理照樣馬上更新） */
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-(refreshAccounts.at||0)>10*60*1000)refreshAccounts(true);});
 setInterval(renderPlayers,60*1000);
}
let playersPerPage=8,playerRowH=0,playerListH=0;
function fitPlayerPage(){
 const list=$('players'), rows=list.querySelectorAll('.player');
 if(!rows.length || !list.clientHeight)return;
 /* 12-09 使用者：名單換頁卡在第 1 頁。以前照「這頁第一列」的高度算一頁幾人，有的列比較高（在房間裡多一行 NO.、名字換行）→
    換到第 2 頁變成多放一人、頁碼照比例算回第 1 頁、又變回少一人，永遠換不過去。改成照看過最高的那列算，名單框大小變了才重算 */
 if(list.clientHeight!==playerListH){playerListH=list.clientHeight;playerRowH=0;}
 for(const r of rows)playerRowH=Math.max(playerRowH,r.offsetHeight);
 if(!playerRowH)return;
 const css=getComputedStyle(list), gap=parseFloat(css.rowGap)||0;
 const height=list.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
 /* 12-24 使用者：「怎麼一頁3個人」：好友面板的「在線」排成兩欄，以前只當一欄算 → 乘上實際欄數 */
 const cols=css.display==='grid'?Math.max(1,css.gridTemplateColumns.split(' ').length):1;
 const size=cols*Math.max(1,Math.floor((height+gap)/(playerRowH+gap)));
 if(size===playersPerPage)return;
 playerPage=Math.floor(playerPage*playersPerPage/size);
 playersPerPage=size;
 renderPlayers();
}
function renderPlayers(){
 const list=$('players');list.replaceChildren();
 /* 12-07 使用者：在線的人要排最上面（分批載入後只照資料庫最後上線時間排，在線的會夾在離線中間）→ 先列在線（自己第一），再列帳號名單裡不在線的 */
 const on=[...players].sort((a,b)=>Number(b.id===VBLobby.id)-Number(a.id===VBLobby.id)||a.name.localeCompare(b.name)),onNames=new Set(on.map(p=>p.name)),nOn=on.length;
 /* 12-07 修正：帳號名單本來就含在線的人（照最後上線排，通常就在最前面），以前直接按位置切、遇到在線的就拿掉 → 第一頁只剩在線的人、總數也重複算。
    改成：照順序走帳號名單、跳過在線的，取這一頁需要的第幾到第幾個離線帳號；還沒載到的那批先去載，載好會再畫一次 */
 let dup=0;for(const [,c] of accountChunks)for(const r of c.rows||[])if(onNames.has(r.nickname))dup++;
 const total=nOn+Math.max(0,(accountTotal??0)-dup);
 playerPage=page('players',playerPage,total,playersPerPage);
 const first=playerPage*playersPerPage,end=accountTotal===null?first+playersPerPage:Math.min(total,first+playersPerPage);
 const o0=Math.max(0,first-nOn),o1=Math.max(0,end-nOn),offsets=new Set(),visibleRows=[];
 for(let i=0,k=0;k<o1&&(accountTotal===null||i<accountTotal);i++){
  const offset=Math.floor(i/ACCOUNT_PAGE_SIZE)*ACCOUNT_PAGE_SIZE,chunk=accountChunks.get(offset);
  if(!chunk){offsets.add(offset);break;}
  const row=chunk.rows[i-offset];if(!row){if(chunk.rows.length<ACCOUNT_PAGE_SIZE)break;continue;}
  if(onNames.has(row.nickname))continue;
  if(k>=o0)visibleRows.push(row);k++;
 }
 if(o1>0&&!accountChunks.size)offsets.add(0);
 if(accountListStarted)for(const offset of offsets)if(!accountChunks.has(offset)&&!accountRequests.has(offset))loadAccountPage(offset);
 const pageUnavailable=[...offsets].some(offset=>accountFailures.has(offset)&&!accountChunks.has(offset));
 const all=on.slice(first,Math.min(end,nOn)).map(p=>({...p,offline:false,self:p.id===VBLobby.id})).concat(mergePlayers([],visibleRows,VBLobby.id,nickname));
 for(const p of all){
  const row=document.createElement('div');row.className='player'+(p.self?' self':'')+(p.offline?' offline':'');
  row.innerHTML=`<span class="avatar">${icon('user')}</span><div class="player-identity"><strong></strong><div class="player-level"></div></div><span class="state"></span>`;
  const label=p.name+(p.self?'（你）':'');row.querySelector('strong').textContent=label;row.querySelector('strong').title=p.self?'點一下看自己的個人檔案':'點一下查看更多';row.querySelector('strong').dataset.player=p.name;/* 12-09 使用者：大廳點自己也能看個人檔案 */
  row.querySelector('.player-level').textContent=p.no?`NO.${p.no}`:'';
  const state=row.querySelector('.state');state.textContent=p.status;
  state.classList.toggle('busy',p.status==='比賽中');state.classList.toggle('practice',p.status==='練習中');state.classList.toggle('in-room',p.status==='房間中');state.classList.toggle('matching',p.status==='匹配中');list.append(row);
 }
 $('player-count').textContent=accountTotal===null?(accountUnavailable?`在線 ${players.length} 人`:`在線 ${players.length} 人・名單載入中`):`在線 ${players.length} 人・共 ${accountTotal} 人`;
 $('player-note').textContent=pageUnavailable?'名單載入失敗，請點重新整理重試':connected?'':'正在重新連線，名單可能尚未更新';
 fitPlayerPage();
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitPlayerPage).observe($('players'));
/* 12-18 使用者：「下面還有很多空間為何不顯示要分到第二頁」：電腦版以前固定一頁 3 排 6 間 → 照房間框的高度放幾排（每排最高 84 px），
   被留言板蓋住的那段不算（留言板打開、收起、整個收掉都會重算）；最少 3 排（跟以前一樣），最多 10 排 */
let roomRowsN=3;
function fitRoomRows(){
 if(document.documentElement.classList.contains('m-touch'))return;
 const g=$('rooms');if(!g||!g.clientHeight)return;
 const r=g.getBoundingClientRect();let bottom=r.bottom;
 const chat=document.querySelector('#lobby-shell .chat');
 if(chat){const c=chat.getBoundingClientRect();if(c.height&&c.left<r.right&&c.right>r.left&&c.top<bottom)bottom=Math.max(r.top,c.top-8);}
 /* 12-21 使用者「明明還有很多空間…還切到房名」：電腦版 body 有 zoom（1.12／1.25），量到的是放大後的高度、每排 84 是放大前 → 排太多排、每排被壓扁切到房名；換回放大前的高度再算 */
 const k=r.height?g.clientHeight/r.height:1;
 const gap=parseFloat(getComputedStyle(g).rowGap)||8,n=Math.max(3,Math.min(10,Math.floor(((bottom-r.top)*k+gap)/(84+gap))));
 if(n===roomRowsN&&g.style.gridTemplateRows)return;
 roomRowsN=n;g.style.gridTemplateRows=`repeat(${n}, minmax(64px, 84px))`;renderRooms();
}
if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(()=>fitRoomRows());ro.observe($('rooms'));const watchChat=()=>{const c=document.querySelector('#lobby-shell .chat');if(c)ro.observe(c);else setTimeout(watchChat,1000);};watchChat();}
function renderRooms(){
 if(window.VBLobbyNew){dispatchEvent(new CustomEvent('vb-rooms',{detail:{rooms:demo&&!connected?samples:rooms,connected}}));return;}   /* 12-24 新大廳自己畫（js/lobby-panels.js） */
 const target=$('rooms');target.replaceChildren();
 const all=(demo&&!connected?samples:rooms).filter(r=>$('filter').value==='all'||r.mode===$('filter').value);
 const per=document.documentElement.classList.contains('m-touch')?4:roomRowsN*2;   /* 12-16 使用者：手機版好擠、房間名稱被壓 → 手機一頁 4 間（2×2），卡片高一點；電腦版照空間放幾排（fitRoomRows） */
 roomPage=page('rooms',roomPage,all.length,per);$('room-count').textContent=`（${all.length} / —）`;
 $('list-note').textContent=demo&&!connected?'開發示範 · 非真實房間':connected?'公開房間 · 每房最多 20 人':'尚未連線，房間清單可能已過期';
 if(!all.length){target.innerHTML=`<div class="empty">${icon('ball')}<strong>球場準備好了，等你開局</strong><span>開啟房間，邀請球友一起打球。</span></div>`;return;}
 for(const r of all.slice(roomPage*per,roomPage*per+per)){
  const busy=r.status==='playing',full=r.count>=r.max;
  const card=document.createElement('button');card.className=`room-card${busy?' busy':''}${full?' full':''}`;card.disabled=full;
  // Only fixed template markup; every field received from the server uses textContent.
  card.innerHTML=`<span class="card-top"><b class="card-number"></b><span class="badge"></span><span class="muted">[室內球場]</span>${r.locked?`<span class="lock" aria-label="密碼房">${icon('lock')}</span>`:''}<span class="state${busy?' busy':''}"></span></span><span class="room-name"></span><span class="card-bottom"><span class="occupancy"></span><span class="latency"></span></span>`;
  card.querySelector('.card-number').textContent=`NO.${r.no}`;card.querySelector('.badge').textContent=r.mode;
  card.querySelector('.state').textContent=full?'已滿':busy?'比賽中 · 可觀戰':'等待中';card.querySelector('.room-name').textContent=r.name;
  card.querySelector('.occupancy').textContent=`${r.count} / ${r.max}`;card.querySelector('.latency').textContent=r.latency===null?'延遲待測':`${r.latency}ms`;
  card.title=`房主：${r.hostName||'示範'}${busy?' · 可加入觀戰':''}`;
  card.addEventListener('click',()=>{if(demo&&!connected)return notify('這是示範房間');if(r.locked){selectedRoom=r.no;$('join-password').value='';$('password-dialog').showModal();}else send({k:'join',no:r.no});});target.append(card);
 }
}
// 12-16 使用者「組隊的話會有組隊訊息框可以講，結束隊伍就是對話清空」：留言板頻道多一個「隊伍頻道」（有隊友才出現），
//   用組隊連線的 party-walk 轉給隊友（伺服器原本就會轉，台北不用換）；只存在這個分頁，換隊伍／離開隊伍就清空
const partyChat=(()=>{let pid=null,log=[],last=0;const sel=()=>$('chat').querySelector('select');
 const on=()=>{const p=window.VBPartyBridge?.party;return !!(p&&p.id&&(p.members||[]).length>1);};
 const nameOf=id=>{const p=window.VBPartyBridge?.party;return (p?.members||[]).find(x=>x.id===id)?.name||'隊友';};
 const line=m=>{const p=document.createElement('p');p.className='chat-line party'+(m.mine?' self':'');p.textContent=`[隊伍] ${m.mine?'你':m.n}：${m.t}`;return p;};
 const trim=()=>{const lines=$('messages').querySelectorAll('.chat-line');if(lines.length>50)lines[0].remove();$('messages').scrollTop=$('messages').scrollHeight;};
 const opt=()=>{const s=sel();if(!s)return;let o=s.querySelector('option[value=party]');if(on()&&!o){s.querySelector('option:not([value])')?.setAttribute('value','lobby');o=document.createElement('option');o.value='party';o.textContent='隊伍頻道';s.append(o);s.value='party';}else if(!on()&&o){o.remove();s.value='lobby';}$('chat').classList.toggle('party-on',on());tabs();};
 /* 12-17 使用者「感覺是要隊伍大廳分TAB」：組隊時訊息框上面兩個分頁「大廳／隊伍」，各看各的、在哪頁打字就送哪個頻道；隊伍有新訊息而你在大廳頁 → 隊伍分頁亮點 */
 const tab=v=>{const s=sel();if(s&&on())s.value=v;const bar=$('chat-tabs');bar?.querySelectorAll('button').forEach(b=>{const me=b.dataset.ch===v;b.classList.toggle('on',me);b.setAttribute('aria-selected',me);if(me)b.classList.remove('new');});$('messages').classList.toggle('tab-party',on()&&v==='party');$('messages').classList.toggle('tab-lobby',on()&&v!=='party');$('messages').scrollTop=$('messages').scrollHeight;};
 const tabs=()=>{let bar=$('chat-tabs');if(!bar){bar=document.createElement('div');bar.id='chat-tabs';bar.setAttribute('role','tablist');bar.innerHTML='<button type="button" role="tab" data-ch="lobby">大廳</button><button type="button" role="tab" data-ch="party">隊伍</button>';bar.addEventListener('click',e=>{const b=e.target.closest('button[data-ch]');if(b){e.stopPropagation();tab(b.dataset.ch);$('message')?.focus();}});$('messages').before(bar);}bar.hidden=!on();tab(on()?(sel()?.value==='party'?'party':'lobby'):'lobby');};   /* 12-17 使用者截圖「這裡沒有可以在房間打字的地方」：電腦 HUD、手機都把頻道選單藏起來了 → 組隊時才顯示 */
 const clear=()=>{log=[];$('messages').querySelectorAll('.chat-line.party').forEach(p=>p.remove());};
 const add=m=>{log.push(m);if(log.length>50)log.shift();$('messages').append(line(m));trim();};
 return{on,
  send(t){const now=Date.now();if(now-last<1000){notify('每秒最多發送一則');return false;}t=[...t].slice(0,120).join('');if(!window.VBPartyBridge.send({k:'party-walk',t:'pchat',d:{t}}))return notify('還沒連上，請稍後再試'),false;last=now;add({n:'你',t,mine:true});return true;},
  recv(m){if(m.k==='party'){const id=m.id||null;if(id!==pid){pid=id;clear();}opt();return;}
   if(m.t!=='pchat'||!on()||typeof m.d?.t!=='string')return;const t=[...m.d.t.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,'').trim()].slice(0,120).join('');if(!t)return;
   const mask=window.VBProfanity?.maskText||(s=>s);add({n:mask(nameOf(m.id)),t:mask(t)});if(sel()?.value!=='party')$('chat-tabs')?.querySelector('[data-ch=party]')?.classList.add('new');if(sound)ding();},
  redraw(){log.forEach(m=>$('messages').append(line(m)));trim();}};})();
function appendChat(c,play=false){
 const bad=globalThis.VBProfanity;if(bad)c={...c,name:bad.maskText(c.name),text:bad.maskText(c.text)};   /* 12-11 髒話打星號（js/profanity.js） */
 if(c.lfg)return lfgLine(c,play);
 const ann=!!c.gm&&c.text.startsWith('【公告】'),p=document.createElement('p');p.className='chat-line'+(ann?' gm':'');p.textContent=ann?`公告：${c.text.slice(4)}`:`[大廳] ${c.name}：${c.text}`;$('messages').append(p);   /* 12-11 gm＝伺服器認出的管理員帳號（server.mjs VOLLEY_ADMINS），顯眼樣式；12-14 使用者：只有「/公告」發的才顯眼，管理員一般打字跟大家一樣 */
 const lines=$('messages').querySelectorAll('.chat-line');if(lines.length>50)lines[0].remove();$('messages').scrollTop=$('messages').scrollHeight;
 if(play)ding();
}
// 12-16 使用者「常常有玩家在頻道問有沒有人要一起玩，但都找不到人」：留言板「揪團」鈕 → 伺服器開隊伍（server.mjs lfg），大家看到可以直接按「加入」的卡（跟開房小卡同一套樣子）
//   卡片 10 分鐘內有效（隊伍代碼的期限）；自己的卡不顯示加入；舊伺服器（state 沒有 lfg:1）不顯示揪團鈕
const LFG_MS=10*60e3;
function lfgButton(on){
 let b=$('lfg-post');if(!on){b?.remove();return;}if(b)return;
 b=document.createElement('button');b.type='button';b.id='lfg-post';b.className='lfg-post';b.textContent='揪團';b.title='找人一起組隊：留言板會出現一張大家可以直接按「加入」的卡';
 b.onclick=()=>{if(!window.VBLfg)return notify('組隊還沒準備好，請稍後再試');window.VBLfg.post();};
 $('chat').querySelector('button.orange')?.before(b);
}
function lfgLine(c,play){
 const mode=c.lfg.mode==='6v6'?'6 對 6':'2 對 2',mine=c.name===nickname,fresh=Date.now()-(c.at||0)<LFG_MS;
 const go=cls=>{const b=document.createElement('button');b.type='button';if(cls)b.className=cls;b.textContent='加入';b.onclick=()=>{$('room-alert')?.remove();if(Date.now()-(c.at||0)>=LFG_MS)return notify('這個揪團已經過期了');window.VBLfg?.join(c.lfg.code);};return b;};
 const p=document.createElement('p');p.className='chat-line room-open lfg';p.dataset.at=c.at||Date.now();if(mine)p.dataset.mine='1';p.textContent=`[揪團] ${c.name} 找人打 ${mode}，還缺 ${c.lfg.need} 人`;if(!mine&&fresh)p.append(go());$('messages').append(p);
 const lines=$('messages').querySelectorAll('.chat-line');if(lines.length>50)lines[0].remove();$('messages').scrollTop=$('messages').scrollHeight;
 if(!play||mine||!globalThis.VBIntro?.entered)return;
 $('room-alert')?.remove();clearTimeout(roomCardT);   // 右上小卡（跟有人開房一樣）
 const k=document.createElement('div');k.id='room-alert';k.className='room-alert';k.setAttribute('role','status');
 k.innerHTML='<span class="ra-mode"></span><span class="ra-t"><b></b><small></small></span>';
 k.querySelector('.ra-mode').textContent=mode.replace(/ /g,'');k.querySelector('b').textContent=`${c.name} 在揪團`;k.querySelector('small').textContent=`還缺 ${c.lfg.need} 人・按加入直接組隊`;
 const x=document.createElement('button');x.type='button';x.className='ra-x';x.textContent='✕';x.setAttribute('aria-label','關閉');x.onclick=()=>k.remove();
 k.append(go('ra-go'),x);
 k.style.top=`${(document.querySelector('header.top')?.getBoundingClientRect().bottom||60)+(document.documentElement.classList.contains('m-touch')?8:40)}px`;
 const hide=()=>{clearTimeout(roomCardT);roomCardT=setTimeout(()=>k.remove(),12000);};k.onmouseenter=()=>clearTimeout(roomCardT);k.onmouseleave=hide;
 document.body.append(k);hide();ding();
}
function ding(){
 if(sound&&!VBSettings.values.mute&&VBSettings.values.volume>0)try{
  audioContext||=new AudioContext();audioContext.resume();const osc=audioContext.createOscillator(),gain=audioContext.createGain();
  gain.gain.setValueAtTime(.035*VBSettings.values.volume/100,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.12);osc.frequency.value=640;osc.connect(gain).connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.12);
 }catch(_){}
}
// 12-09 使用者：有人開自訂房間 → 在大廳的每個人右上跳小卡＋聊天一行，按「加入」直接進房（密碼房不通知；只比對大廳本來就會收到的房間清單，不多送訊息）
let seenRooms=null,roomCardT=0;
function joinRoom(no){const r=rooms.find(x=>x.no===no);if(!r)return notify('房間已經關了');if(r.count>=r.max)return notify('房間已滿');send({k:'join',no});}
function trackRooms(list,fresh){if(fresh||!seenRooms){seenRooms=new Set(list.map(r=>r.no));return;}for(const r of list)if(!seenRooms.has(r.no)){seenRooms.add(r.no);roomOpened(r);}}
function roomOpened(r){
 if(r.locked||r.hostName===nickname||!globalThis.VBIntro?.entered)return;
 const host=r.hostName||'球友',mode=String(r.mode||'').replace(/v/i,'對');
 const go=cls=>{const b=document.createElement('button');b.type='button';if(cls)b.className=cls;b.textContent='加入';b.onclick=()=>{$('room-alert')?.remove();joinRoom(r.no);};return b;};
 const p=document.createElement('p');p.className='chat-line room-open';p.textContent=`[開房] ${host} 開了「${r.name}」${mode}`;p.append(go());$('messages').append(p);
 const lines=$('messages').querySelectorAll('.chat-line');if(lines.length>50)lines[0].remove();$('messages').scrollTop=$('messages').scrollHeight;
 $('room-alert')?.remove();clearTimeout(roomCardT);
 const c=document.createElement('div');c.id='room-alert';c.className='room-alert';c.setAttribute('role','status');
 c.innerHTML='<span class="ra-mode"></span><span class="ra-t"><b></b><small></small></span>';
 c.querySelector('.ra-mode').textContent=mode;c.querySelector('b').textContent=`${host} 開房了`;c.querySelector('small').textContent=`${r.name} · ${r.count} / ${r.max}`;
 const x=document.createElement('button');x.type='button';x.className='ra-x';x.textContent='✕';x.setAttribute('aria-label','關閉');x.onclick=()=>c.remove();
 c.append(go('ra-go'),x);
 c.style.top=`${(document.querySelector('header.top')?.getBoundingClientRect().bottom||60)+(document.documentElement.classList.contains('m-touch')?8:40)}px`;
 const hide=()=>{clearTimeout(roomCardT);roomCardT=setTimeout(()=>c.remove(),10000);};c.onmouseenter=()=>clearTimeout(roomCardT);c.onmouseleave=hide;
 document.body.append(c);hide();ding();
}
// 12-19 使用者「自訂房間邀請好友」：房間裡的好友邀你（伺服器 room-invite）→ 右上邀請卡＋聊天一行，按加入直接進房（密碼房也免密碼）；卡片停 30 秒
function roomInvited(m){
 if(!globalThis.VBIntro?.entered)return;
 const from=m.from||'好友',mode=String(m.mode||'').replace(/v/i,'對');
 const go=cls=>{const b=document.createElement('button');b.type='button';if(cls)b.className=cls;b.textContent='加入';b.onclick=()=>{$('room-alert')?.remove();send({k:'join',no:m.no});};return b;};
 const p=document.createElement('p');p.className='chat-line room-open';p.textContent=`[邀請] ${from} 邀你進「${m.name||'房間'}」${mode}`;p.append(go());$('messages').append(p);
 const lines=$('messages').querySelectorAll('.chat-line');if(lines.length>50)lines[0].remove();$('messages').scrollTop=$('messages').scrollHeight;
 $('room-alert')?.remove();clearTimeout(roomCardT);
 const c=document.createElement('div');c.id='room-alert';c.className='room-alert ra-inv';c.setAttribute('role','status');
 c.innerHTML='<span class="ra-mode"></span><span class="ra-t"><b></b><small></small></span>';
 c.querySelector('.ra-mode').textContent=mode;c.querySelector('b').textContent=`${from} 邀你進房間`;c.querySelector('small').textContent=m.name||'';
 const x=document.createElement('button');x.type='button';x.className='ra-x';x.textContent='✕';x.setAttribute('aria-label','關閉');x.onclick=()=>c.remove();
 c.append(go('ra-go'),x);
 c.style.top=`${(document.querySelector('header.top')?.getBoundingClientRect().bottom||60)+(document.documentElement.classList.contains('m-touch')?8:40)}px`;
 const hide=()=>{clearTimeout(roomCardT);roomCardT=setTimeout(()=>c.remove(),30000);};c.onmouseenter=()=>clearTimeout(roomCardT);c.onmouseleave=hide;
 document.body.append(c);hide();ding();
}
function enter(m){const q=new URLSearchParams({site:'bs-shenjing',room:m.code,mode:m.mode});if(m.host)q.set('host','1');VBLobby.carry(q);location.href=`gym.html?${q}`;}
// 真的進到大廳（登入、取好暱稱之後）才連上大廳名單：被別處登入踢回首頁的分頁、還沒登入的人不會掛在在線名單上
let client=null;
const guest=()=>!!window.VBGuest?.on;   // 12-24 訪客（沒登入）：不連大廳、不讀寫帳號資料、不問暱稱（js/guest.js）
window.VBPartyBridge = { ready:false, party:null, get online(){ return connected; }, get players(){ return connected ? players : []; }, send(m){ return !!client?.send(m); }, notify };
const lobbyHello = status => ({name:nickname||'球友',status:status||'大廳中',title:window.PlayOneLobby?.getTitle?.()||''});
function connectLobby(){if(client||guest())return;startAccountList();client=VBLobby.connect({idle:5*60*1000,busy:()=>window.__mmShown==='匹配中'||!!window.__cupWait,   /* 12-23 切到背景 5 分鐘就離線，配對中、盃賽等候室除外 */ hello:()=>lobbyHello('大廳中'),onstate:state=>{
 connected=state==='online';window.VBPartyBridge.ready=false;
 // socket 在 onstate 返回後送 hello；微任務確保 party-sync 排在 hello 後。
 if(connected)queueMicrotask(()=>{if(client?.send({k:'party-sync'})){window.VBPartyBridge.ready=true;dispatchEvent(new Event('vb-party-ready'));}});$('connection-status').textContent=({online:'已連線',connecting:'連線中…',offline:'連不上 · 自動重試中'})[state];$('connection-dot').dataset.state=state;renderRooms();renderPlayers();
},onmessage:m=>{
 if(m.k==='mm-status'){window.PlayOneLobby?.setMatchState(m);{const st=m.state==='searching'?'匹配中':'大廳中';if(st!==window.__mmShown){window.__mmShown=st;if(typeof client!=='undefined')client?.send({k:'hello',...lobbyHello(st)});}}   /* 配對中：在線名單顯示「匹配中」 */if(m.reason)notify(m.reason);}
 if(m.k==='mm-error')notify(m.reason);if(m.k==='mm-mates')window.PlayOneLobby?.setMates?.(m);
 if(m.k==='rating')window.PlayOneLobby?.setRatings(m.ratings);   /* WEB-030：自己的積分與段位 */
 if(m.k==='likes')window.PlayOneLobby?.setLikes?.(m.likes);   /* 12-16 自己的讚數（積分賽點讚） */
 if(m.k==='rk-active'){   /* 2026-12-10 使用者：積分賽還沒打完、關掉網頁又回來 → 直接帶回那場（電腦正在代打，回去就換回自己） */
  try { sessionStorage.setItem('vb.ranked',JSON.stringify({room:m.room,mode:m.mode,me:m.me,plan:m.plan})); } catch (_) { return; }
  notify(m.plan?.cup?'你的比賽還在進行，帶你回到比賽…':'你的積分賽還在進行，帶你回到比賽…');
  const q=new URLSearchParams({site:'bs-shenjing',room:m.room,mode:m.mode,ranked:'1',me:m.me,back:'1'});
  if(m.plan?.cup?.id)q.set('cup',String(m.plan.cup.id|0));   /* 12-17 盃賽 */
  VBLobby.carry(q);setTimeout(()=>{location.href=`gym.html?${q}`;},1200);
 }
 if(m.k==='mm-found'){
  try { sessionStorage.setItem('vb.ranked',JSON.stringify({room:m.room,mode:m.mode,me:m.me,plan:m.plan})); }
  catch (_) { notify('無法保存配對資料，請允許此網站使用工作階段儲存空間'); return; }
  try { localStorage.setItem('po.lobby.page','home'); } catch (_) {}
  const q=new URLSearchParams({site:'bs-shenjing',room:m.room,mode:m.mode,ranked:'1',me:m.me});
  if(m.plan?.cup?.id)q.set('cup',String(m.plan.cup.id|0));   /* 12-17 盃賽：比賽頁知道這場是盃賽（結算顯示冠亞軍、沒有再打一場） */
  if(m.host)q.set('host','1');VBLobby.carry(q);location.href=`gym.html?${q}`;
 }
 if(m.k==='party')window.VBPartyBridge.party=m;
 if(m.k==='state'){window.VBPartyBridge.dm=!!m.dm;lfgButton(!!m.lfg);}
 if(m.k==='cup')dispatchEvent(new CustomEvent('vb-cup',{detail:m}));   // 12-17 盃賽提醒（報到開放、分隊好了；js/cup.js 收）
 if(m.k==='dm-new')dispatchEvent(new CustomEvent('vb-dm',{detail:m}));   // 12-16 好友傳私訊來了（台北通知，js/friends.js 收）
 if(m.k==='party'||m.k==='party-walk')partyChat.recv(m);
 if(m.k==='party'||m.k.startsWith('party-'))dispatchEvent(new CustomEvent('vb-party-message',{detail:m}));
 if(m.k==='state'){rooms=m.rooms;trackRooms(rooms,true);players=m.players;$('messages').querySelectorAll('.chat-line').forEach(p=>p.remove());m.chats.forEach(c=>appendChat(c));partyChat.redraw();renderRooms();renderPlayers();}
 if(m.k==='rooms'){rooms=m.rooms;trackRooms(rooms);renderRooms();}if(m.k==='players'){players=m.players;renderPlayers();}
 if(m.k==='chat')appendChat(m.chat,true);if(m.k==='error')notify(m.reason);if(m.k==='joined')enter(m);if(m.k==='room-invited')roomInvited(m);
}});}
if(globalThis.VBIntro?.entered)connectLobby();else addEventListener('vb-lobby-enter',connectLobby,{once:true});
function send(m){if(guest())return;if(!client||!client.send(m))notify('大廳尚未連線，請稍後再試');}
// 12-24 新大廳的「自訂房間」面板用（js/lobby-panels.js）
window.VBRooms={get list(){return demo&&!connected?samples:rooms;},get connected(){return connected;},join(r){if(demo&&!connected)return notify('這是示範房間');if(r.locked){selectedRoom=r.no;$('join-password').value='';$('password-dialog').showModal();}else send({k:'join',no:r.no});},quick:mode=>send({k:'quick',mode:mode||'all'}),refresh:()=>send({k:'refresh'})};
// WEB-011 好友：底下按鈕開好友面板（在大廳的好友會亮綠點）、在線玩家清單上可以直接加好友
window.VBOpenFriends = (name = null) => import('./friends.js').then(({ openFriendsPanel }) => openFriendsPanel(() => players.map(p => p.name), name)).catch(() => {});   // 12-19 私訊小卡「看訊息」直接打開那位好友
$('friends-open').addEventListener('click', () => import('./friends.js').then(({ openFriendsPanel }) => openFriendsPanel(() => players.map(p => p.name))).catch(() => notify('好友載入失敗，請稍後重試')));
addEventListener('vb-lobby-enter', () => guest() || import('./friends.js').then(({ startBadge }) => startBadge()).catch(() => {}), { once: true });
/* 12-10 使用者：底下「成就系統」鈕拿掉（成就系統在「個人檔案」的分頁裡） */
$('team-open').addEventListener('click', () => import('./character-panel.js').then(({ openTeamPanel }) => openTeamPanel()).catch(() => notify('球隊載入失敗，請稍後重試')));
$('equip-open').addEventListener('click', () => import('./character-panel.js').then(({ openEquipPanel }) => openEquipPanel()).catch(() => notify('裝備載入失敗，請稍後重試')));
$('news-open').addEventListener('click', () => $('lobby-news').showModal());
$('system-settings').addEventListener('click',()=>VBSettings.open());
$('feedback-open').addEventListener('click',()=>import('./feedback.js').then(m=>m.openFeedback()).catch(()=>notify('建議信箱暫時無法開啟，請稍後再試')));
$('mail-open').addEventListener('click',()=>import('./system-mail.js').then(m=>m.openSystemMail()).catch(()=>notify('系統郵件暫時無法開啟，請稍後再試')));
$('about-open').addEventListener('click',()=>import('./about-game.js?v=1222').then(m=>m.openAboutGame()).catch(()=>notify('暫時無法開啟，請稍後再試')));
const initMailBadge=()=>guest()||import('./system-mail.js').then(m=>m.initMailNotifications()).catch(()=>{});
if(globalThis.VBIntro?.entered)initMailBadge();else addEventListener('vb-lobby-enter',initMailBadge,{once:true});
/* 12-17 邀請好友送噴漆（js/invite.js）：點 ?ref= 連結進來先記下；進大廳時記邀請人、玩完新手教學就回報 */
import('./invite.js').then(m=>m.catchRef()).catch(()=>{});
const initInvite=()=>guest()||import('./invite.js').then(m=>m.syncInvite()).catch(()=>{});
if(globalThis.VBIntro?.entered)initInvite();else addEventListener('vb-lobby-enter',initInvite,{once:true});
addEventListener('vb-settings-change',()=>{nickname=VBSettings.values.nickname;send({k:'hello',name:nickname,status:'大廳中'});});
// 2026-12-24 使用者：「只擋新的 也不提醒」：以前取的長名字、有符號的名字照用、不跳建議改名（名條上的字會壓窄塞進去）
let tutorialWelcomeHandled=false;
function offerTutorial(){
 if(tutorialWelcomeHandled)return;
 try {
  if(localStorage.getItem('vb.tutorial.welcome')==='1' || localStorage.getItem('vb.tutorial.graduated')==='1')return;
 } catch {}
 tutorialWelcomeHandled=true;
 $('tutorial-welcome').showModal();
}
function dismissTutorial(){
 try { localStorage.setItem('vb.tutorial.welcome','1'); } catch {}
 $('tutorial-welcome').close();
}
function enterPractice(tutorial=false){
 const q=new URLSearchParams({site:'bs-shenjing',practice:'1'});
 if(tutorial)q.set('tutorial','1');
 VBLobby.carry(q);location.href=`gym.html?${q}`;
}
$('tutorial-dismiss').addEventListener('click',dismissTutorial);
$('tutorial-start').addEventListener('click',()=>{dismissTutorial();enterPractice(true);});
$('tutorial-welcome').addEventListener('cancel',e=>{e.preventDefault();dismissTutorial();});
$('nickname').addEventListener('close',()=>{if(nickname)offerTutorial();});
function welcome(){
 if(guest())return;
 const news=$('lobby-news');
 const askForNickname=()=>{if(!nickname)$('nickname').showModal();else offerTutorial();};
 let seen;
 try { seen=sessionStorage.getItem('vb-lobby-news-seen')==='1'; }
 catch { seen=location.hash==='#lobby'; }
 if(seen){askForNickname();return;}
 news.addEventListener('close',askForNickname,{once:true});
 news.showModal();
 try { sessionStorage.setItem('vb-lobby-news-seen','1'); } catch {}
}
if(globalThis.VBIntro?.entered)welcome();else addEventListener('vb-lobby-enter',welcome,{once:true});
$('nickname').addEventListener('cancel',e=>e.preventDefault());
$('name-form').addEventListener('submit',e=>{e.preventDefault();nickname=$('name').value.trim();const error=VBSettings.nicknameError(nickname);if(error){$('name').setCustomValidity(error);$('name').reportValidity();return;}if(!VBSettings.update({nickname}))notify('瀏覽器無法儲存暱稱');send({k:'hello',name:nickname,status:'大廳中'});$('nickname').close();});
$('name').addEventListener('input',()=>$('name').setCustomValidity(''));
addEventListener('vb-progress-change',()=>{if(client)client.send({k:'hello',...lobbyHello(window.__mmShown||'大廳中')});});
 $('filter').addEventListener('change',()=>{roomPage=0;renderRooms();});$('refresh').addEventListener('click',()=>{send({k:'refresh'});refreshAccounts();});
for(const [prefix,render] of [['rooms',renderRooms],['players',renderPlayers]])for(const [direction,step] of [['prev',-1],['next',1]])$(prefix+'-'+direction).addEventListener('click',()=>{if(prefix==='rooms')roomPage+=step;else playerPage+=step;render();});
$('create').addEventListener('click',()=>$('room-dialog').showModal());$('cancel').addEventListener('click',()=>$('room-dialog').close());
$('room-form').addEventListener('submit',e=>{e.preventDefault();const P=globalThis.VBProfanity;if(P?.hasEmoji($('room-name').value)){notify(P.EMOJI_NAME_MSG);return;}   /* 12-24 房名不能有表情符號（台北也會拿掉） */ send({k:'create',name:$('room-name').value.trim(),mode:$('mode').value,password:$('password').value});$('password').value='';});
$('password-form').addEventListener('submit',e=>{e.preventDefault();send({k:'join',no:selectedRoom,password:$('join-password').value});$('join-password').value='';});$('password-cancel').addEventListener('click',()=>$('password-dialog').close());
$('practice').addEventListener('click',()=>enterPractice());
$('quick').addEventListener('click',()=>send({k:'quick',mode:$('filter').value}));
document.querySelectorAll('[data-soon]').forEach(b=>b.addEventListener('click',()=>notify(`${b.textContent.trim()}：即將開放`)));
$('sound').addEventListener('click',()=>{sound=!sound;const b=$('sound');b.setAttribute('aria-pressed',String(sound));b.innerHTML=icon(sound?'sound':'mute');b.title=sound?'關閉留言音效':'開啟留言音效';b.setAttribute('aria-label',b.title);});
$('chat').addEventListener('submit',e=>{e.preventDefault();const text=$('message').value.trim();if(text&&partyChat.on()&&$('chat').querySelector('select').value==='party'){if(partyChat.send(text))$('message').value='';return;}if(text&&client&&client.send({k:'chat',text}))$('message').value='';else if(text)notify('大廳尚未連線，請稍後再試');});
addEventListener('pagehide',()=>client?.close());renderRooms();renderPlayers();

// WEB-027B：收合時由 CSS 顯示最新一則，保留原訊息及表單。
$('chat-toggle').addEventListener('click', () => {
 const collapsed = document.querySelector('.chat').classList.toggle('is-collapsed');
 $('chat-toggle').setAttribute('aria-expanded', String(!collapsed));
 $('chat-toggle').textContent = collapsed ? '展開' : '收合';
 $('messages').scrollTop = $('messages').scrollHeight;
});
