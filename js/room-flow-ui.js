/* Room flow presentation; authority and membership live in room-settings.js. */
(() => {
  'use strict';
  window.createRoomFlowUI=({getRoom,me,name,release,ready,start})=>{
    const $=id=>document.getElementById(id);
    const ranked=new URLSearchParams(location.search).get('ranked')==='1';
    let rankedPlan=null;
    if(ranked){
      try { const saved=JSON.parse(sessionStorage.getItem('vb.ranked')); if(saved?.room===new URLSearchParams(location.search).get('room') && saved.me===new URLSearchParams(location.search).get('me'))rankedPlan=saved.plan; } catch (_) {}
      const style=document.createElement('style');
      style.textContent='#room-ready,#room-start,#room-shuffle,#w-host,#room-panel{display:none!important}';   /* 2026-11-20：積分賽也要選位置（#room-pick 不再藏） */document.head.append(style);
    }
    const panel=document.createElement('dialog');panel.id='room-pick';panel.setAttribute('aria-labelledby','pick-title');
    /* 12-30 使用者「重作我的選位面板」：跟大廳同一套海報風，看顏色和圖就懂。黃＝我、米白＝有人、虛線＝空的、機器人＝電腦補 */
    const svg=(d,w=2.2)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const PLUS=svg('<path d="M12 5v14M5 12h14"/>',3), BOT=svg('<rect x="4.5" y="8.5" width="15" height="11" rx="2.5"/><path d="M12 8.5V4.5M9.5 13v1.5M14.5 13v1.5M2 13v3M22 13v3"/><circle cx="12" cy="3.4" r="1"/>'), WHO=svg('<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.9-4.6 3.8-7 8-7s7.1 2.4 8 7"/>'),
      COURT=svg('<path d="M3 5h18v14H3zM12 3v18M8 5v14M16 5v14"/>',2), MIX=svg('<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>');
    panel.innerHTML=`<header><i class="pk-ic">${COURT}</i><h2 id="pick-title">選位置</h2><div class="pk-tags"></div><strong id="pick-clock"><i></i><b data-raw></b><span></span></strong></header><div class="pick-court"><div class="pick-half" data-team="0"><b class="pk-team"><span></span><em data-raw></em></b></div><div class="pick-net" aria-hidden="true"></div><div class="pick-half" data-team="1"><b class="pk-team"><span></span><em data-raw></em></b></div></div><p class="pick-foot"><span class="pk-bot">${BOT}<span>空位電腦補</span></span><span class="pk-rule">發球前要站對前後左右</span></p>`;
    document.body.append(panel);
    panel.addEventListener('cancel',e=>e.preventDefault());
    // 面板每秒會重畫（倒數），按下去就算選，不等放開，避免 click 因為重畫而丟失
    panel.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-slot]');if(b&&!b.disabled&&e.button===0){e.preventDefault();take(b);}});
    panel.addEventListener('keydown',e=>{const b=e.target.closest?.('[data-slot]');if(b&&!b.disabled&&(e.key==='Enter'||e.key===' ')){e.preventDefault();take(b);}});
    // 按下去馬上看得到選到哪格，不等房主回；1.2 秒還沒算數（別人先選走）就收掉
    let wish=null;
    function take(b){const k=Number(b.dataset.slot);if(b.classList.contains('mine'))return;wish={k,at:Date.now()};getRoom()?.pick(k);render();}
    /* 12-30 隨機分隊：房主按一下就分，再按重分；分好的兩隊每個人都看得到（規則在 js/room-settings.js shuffle） */
    const shuf=document.createElement('button');shuf.type='button';shuf.id='room-shuffle';shuf.hidden=true;shuf.innerHTML=MIX+'<span>隨機分隊</span>';$('room-start').before(shuf);
    const split=document.createElement('div');split.id='room-split';split.hidden=true;split.innerHTML=[0,1].map(t=>`<div data-team="${t}"><b>${t?'右隊':'左隊'}</b><p data-raw></p></div>`).join('');$('room-flow').append(split);
    let say='',sayT=0;
    shuf.addEventListener('click',()=>{if(!getRoom()?.shuffle?.()){say='有人準備才能分隊';clearTimeout(sayT);sayT=setTimeout(()=>{say='';render();},2500);}render();});
    $('room-ready').addEventListener('click',ready);$('room-start').addEventListener('click',start);
    $('room-size').addEventListener('input',e=>{getRoom()?.setCount(Number(e.target.value));render();});
    const tactics=document.createElement('label');tactics.id='room-tactics-wrap';
    tactics.innerHTML='6 人模式 <select id="room-tactics"><option value="roles">跑位模式（固定角色）</option><option value="rotation">輪轉模式（3 號位舉球）</option></select><p id="room-tactics-note"></p>';
    $('room-size').closest('label').after(tactics);
    $('room-tactics').addEventListener('change',e=>{getRoom()?.setTactics(e.target.value);render();});
    // 房主設定：AI 強度（隊友和對手一樣；開房有企聯／校隊／高手／新手，練習模式五級都有）、每局分數、局數
    const practice=new URLSearchParams(location.search).has('practice'), LV=practice?[[1,'新手'],[2,'球友'],[3,'高手'],[4,'校隊'],[5,'企聯']]:[[5,'企聯'],[4,'校隊'],[3,'高手'],[1,'新手']];
    const rules=document.createElement('div');rules.id='room-match-rules';
    rules.innerHTML=`<label>AI 強度 <select id="room-lv">${LV.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label><label>每局分數 <select id="room-to">${[15,20,25].map(n=>`<option value="${n}">${n} 分</option>`).join('')}</select></label><label>局數 <select id="room-best"><option value="1">一局</option><option value="3">三戰兩勝</option><option value="5">五戰三勝</option></select></label><label>場地 <select id="room-map"><option value="">室內</option><option value="beach">沙灘</option><option value="snow">雪地</option>${window.VB_PADDY_ON?'<option value="paddy">稻田</option>':''}</select></label><label>比賽視角 <select id="room-view"><option value="free">自由選擇</option><option value="first">只能第一人稱</option><option value="third">只能第三人稱</option></select></label><p id="room-rules-note">AI 隊友和對手同一個強度${practice?'':'・開房只能選企聯、校隊、高手'}</p>`;
    tactics.after(rules);
    $('room-lv').addEventListener('change',e=>{getRoom()?.setLevel(Number(e.target.value));render();});
    $('room-to').addEventListener('change',e=>{getRoom()?.setPoints(Number(e.target.value));render();});
    $('room-best').addEventListener('change',e=>{getRoom()?.setBestOf(Number(e.target.value));render();});
    $('room-view').addEventListener('change',e=>{getRoom()?.setView(e.target.value);render();});
    $('room-map').addEventListener('change',e=>{getRoom()?.setMap(e.target.value);render();});   /* 12-12 場地：只有一般模式能選 */
    // 12-07 使用者：娛樂模式改成封底圖卡（像大廳公告封底），點圖就是選，不用下拉選單；圖在 assets/img/room-fun/
    const roomPanel=$('room-panel'), rpTitle=document.createElement('h2');rpTitle.className='rp-title';rpTitle.innerHTML='<i class="rp-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 21V4l9-1v18M14 6h5v15M3 21h18M11 12v1"/></svg></i><span>房主設定</span><button type="button" class="rp-x" aria-label="關閉"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';   /* 12-26 使用者「這個面板都還沒重新設計過 跟隨新的面板」：跟大廳「開房間」同一套（樣式在 src/gym/style.css 最下面） */
    rpTitle.querySelector('.rp-x').addEventListener('click',()=>$('room-close').click());
    const funBox=document.createElement('div');funBox.id='room-fun';funBox.className='fun-cards';funBox.setAttribute('role','radiogroup');funBox.setAttribute('aria-label','娛樂模式');
    funBox.innerHTML=[['none','一般'],['dark','關燈'],['cloth','黑布'],['items','道具']].map(([v,t])=>`<button type="button" role="radio" aria-checked="false" data-fun="${v}"><span>${t}</span></button>`).join('');
    for(const b of funBox.children)b.style.backgroundImage=`url(assets/img/lobby2/${b.dataset.fun}.webp)`;   /* 跟大廳「開房間」同一組圖 */
    funBox.addEventListener('click',e=>{const b=e.target.closest('[data-fun]');if(!b||b.disabled)return;if(getRoom()?.setFun(b.dataset.fun)===false&&getRoom()?.snapshot?.isHost)b.classList.add('soon');render();});   /* 這版還沒有的模式（例如道具還在做）：房主按了沒反應 → 標成「準備中」 */
    if(window.VB_FUN_ON===false)funBox.hidden=true;   /* 12-07：正式站還沒開放娛樂模式（js/room-settings.js FUN_ON） */
    // 12-07 使用者：房主設定不要一堆下拉選單 → 每一項換成一排按鈕，按了就是選；原本的 select／拉桿留著藏起來（按鈕改它的值再觸發 change／input，遊戲那邊照舊）
    const ROWS=[['room-size','每隊人數'],['room-tactics','6 人模式',{roles:'跑位',rotation:'輪轉'}],['room-lv','AI 強度'],['room-to','每局分數'],['room-best','局數'],['room-map','場地',{'':'室內',beach:'沙灘',snow:'雪地',...(window.VB_PADDY_ON?{paddy:'稻田'}:{})}],['room-view','比賽視角',{free:'自由',first:'第一人稱',third:'第三人稱'}]];   /* 12-16 球速統一 70%，拿掉球速這排 */
    const hold=document.createElement('div');hold.hidden=true;hold.className='rp-hold';
    hold.append(...[...roomPanel.children].filter(el=>el.id!=='room-close'));roomPanel.prepend(hold);   /* 先放回面板裡，下面 $(id) 才找得到 */
    const rows=document.createElement('div');rows.className='ro-rows';
    const segs=ROWS.map(([id,title,names])=>{
      const el=$(id),row=document.createElement('div');row.className='ro-row';row.dataset.for=id;row.innerHTML=`<b>${title}</b><div class="seg" role="radiogroup" aria-label="${title}"></div>`;
      const seg=row.lastChild, opts=el.tagName==='SELECT'?[...el.options].map(o=>[o.value,names?.[o.value]??o.textContent]):[1,2,3,4,5,6].map(n=>[String(n),`${n}v${n}`]);
      seg.innerHTML=opts.map(([v,t])=>`<button type="button" role="radio" data-v="${v}">${t}</button>`).join('');
      seg.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b||b.disabled)return;el.value=b.dataset.v;el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));syncSegs();});
      rows.append(row);return {el,row,seg};
    });
    function syncSegs(){for(const {el,row,seg} of segs){row.hidden=!!el.closest('[hidden]:not(.rp-hold)');for(const b of seg.children){b.setAttribute('aria-checked',String(b.dataset.v===String(el.value)));b.disabled=el.disabled;}}}
    const rpBody=document.createElement('div');rpBody.className='rp-b';rpBody.append(funBox,rows,hold);roomPanel.prepend(rpTitle,rpBody);
    setInterval(()=>{if(!roomPanel.hidden)syncSegs();},400);   // 球速是遊戲那邊改的（VB.ts），面板開著時跟著更新
    // 12-07 使用者：自由練習不能跟 AI 比賽（要跟 AI 打就去自訂房間自己開）→ 練習模式不顯示準備／開始那條，房主設定只剩球速
    if(practice){roomPanel.classList.add('rp-practice');const st=document.createElement('style');st.textContent='#room-flow{display:none!important}';document.head.append(st);}
    // 從大廳開房時選好的設定（js/room-options.js 存在 sessionStorage），房主一進房就套上
    let initDone=practice||ranked||new URLSearchParams(location.search).get('host')!=='1';
    function applyInit(){
      initDone=true;let o=null;try{o=JSON.parse(sessionStorage.getItem('vb.roomInit')||'null');sessionStorage.removeItem('vb.roomInit');}catch{}
      if(!o||!(Date.now()-o.at<5*60e3))return;const r=getRoom();if(!r)return;
      if(o.count)r.setCount(o.count);if(o.tactics)r.setTactics(o.tactics);if(o.lv)r.setLevel(o.lv);if(o.to)r.setPoints(o.to);if(o.bestOf)r.setBestOf(o.bestOf);if(o.view)r.setView(o.view);if(o.fun)r.setFun(o.fun);if(o.map)r.setMap(o.map);
      /* 12-16 球速統一 70%：沒有 room-speed 了 */
    }
    // 12-25 維修前打不完：「開始」變灰，寫明幾點能開（js/room-settings.js VBMaintLock）；時間往前走、維修結束、改分數局數都會自己變
    let maintAt='';
    const maintWhy=()=>{const s=getRoom()?.snapshot,m=!ranked&&!practice&&s&&window.VBMaintLock?.(s);if(!m)return '';const h=new Date(m.at).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});return m.less?`${h} 維修前打不完，請改少分數或局數`:`${h} 維修後再開`;};
    setInterval(()=>{if(maintWhy()!==maintAt)render();},1000);
    function render(){
      const was=panel.open;draw();if(panel.open!==was||panel.open)$('room-flow').classList.toggle('rf-pick',panel.open);
    }
    function draw(){
      const s=getRoom()?.snapshot;if(!s)return;
      const {flow:f,count:n}=s, mine=f.ready.includes(me()), locked=f.phase!=='waiting';
      if(ranked && f.phase!=='pick'){
        shuf.hidden=split.hidden=true;if(f.phase==='playing')window.vbHeads=null;
        if(panel.open)panel.close();
        const count=rankedPlan?.count||n, humans=(rankedPlan?.picks||[]).filter(Boolean), arrived=humans.filter(id=>s.order.includes(id)).length;
        const head=rankedPlan?.cup?`${String(rankedPlan.cup.name||'盃賽').slice(0,20)}・${String(rankedPlan.cup.round||'').slice(0,16)}`:`積分賽 ${count} 對 ${count}`;   /* 12-21 盃賽：寫盃名＋場次 */
        $('room-title').textContent=head;
        $('room-flow').classList.toggle('rf-off',f.phase==='playing');   /* 12-07 比賽打起來就收起準備列 */
        $('room-flow-note').textContent=f.phase==='playing'?'比賽中':`${head}・等待所有球員進場…（已到 ${arrived}/${humans.length}）`;
        const ai='AI '+(['新手','球友','高手','校隊','企聯'][Math.min(4,Math.max(0,Math.round(rankedPlan?.lv??3)-1))]);
        $('room-ready-list').textContent=f.phase==='playing'?'':rankedPlan?.picks?.map((id,i)=>(i===count?'｜ ':'')+(id?(rankedPlan.names?.[id]||'球友'):ai)).join('、')||'正在讀取配對名單…';
        return;
      }
      $('room-size').value=n;$('room-size').disabled=locked||!s.isHost;$('room-size-value').textContent=`${n} 對 ${n}`;
      $('room-size-note').textContent=locked?'比賽結束後才能改':'兩隊人數相同，空位補 AI';
      const rotation=s.tactics==='rotation';
      tactics.hidden=n!==6;$('room-tactics').value=s.tactics||'roles';$('room-tactics').disabled=locked||!s.isHost;
      if(!LV.some(([v])=>v===s.lv) && s.isHost && !locked)getRoom()?.setLevel(3);   // 開房不能選的等級：改成高手
      $('room-lv').value=String(s.lv??3);$('room-to').value=String(s.to??25);$('room-best').value=String(s.bestOf??1);$('room-view').value=s.fun==='cloth'?'first':s.view||'free';   /* 黑布模式一律第一人稱 */
      for(const b of funBox.children){const on=b.dataset.fun===(s.fun||'none');b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));b.disabled=locked||!s.isHost;}
      const view=[{first:'只能用第一人稱',third:'只能用第三人稱'}[s.fun==='cloth'?'first':s.view],{dark:'關燈',cloth:'網子蓋黑布',items:'道具'}[s.fun]].filter(Boolean).join('・');   // 大家在準備、選位時就看得到，不用等開場才知道
      for(const k of ['room-lv','room-to','room-best','room-view','room-fun'])$(k).disabled=locked||!s.isHost;
      $('room-map').disabled=locked||!s.isHost;$('room-map').value=s.map||'';$('room-map').closest('label').hidden=(s.fun||'none')!=='none';   /* 娛樂模式一律室內：不顯示場地 */
      if(s.fun==='cloth')$('room-view').disabled=true;
      syncSegs();if(!initDone&&s.isHost&&!locked){initDone=true;setTimeout(applyInit,0);}   /* 12-22 使用者「選了雪地進去先進體育館、按準備才切去雪地」：這裡是在 roomRulesChanged 裡面被叫的，同步套設定會讓外面那層接著用舊設定（室內）把場地換回去 → 等這一輪跑完再套 */
      $('room-tactics-note').textContent=rotation?'當輪 3 號位舉球；依號位輪轉，不判越位。後排攻擊與攔網限制保留。':'固定 S／OH／OP／MB，發球後跑到專職位置；接發球時判越位。';
      $('room-ready').hidden=locked;$('room-ready').textContent=mine?'取消準備':'準備';$('room-ready').setAttribute('aria-pressed',String(mine));
      $('room-start').hidden=!s.isHost||locked;$('room-start').disabled=!f.ready.length||!!maintWhy();
      if(f.ready.length)say='';shuf.hidden=ranked||practice||!s.isHost||locked;shuf.classList.toggle('dim',!f.ready.length);
      drawSplit(locked?null:f.split,f.ready);
      const wait=f.phase==='playing'&&window.__srvWait===f.round;   /* 12-25 開賽時台北還沒回應：留一句話，不要像當掉 */
      $('room-flow').classList.toggle('rf-off',f.phase==='playing'&&!wait);   /* 12-07 準備列搬到下方中間：自己上場打球時收起來；12-18 使用者「不用寫比賽中。你是觀眾吧」→ 觀眾也收起來 */
      const why=f.phase==='waiting'?maintWhy():'';maintAt=maintWhy();$('room-flow').classList.toggle('rf-maint',!!why);
      $('room-flow-note').textContent=why?why:say?say:wait?'等台北伺服器回應':f.phase==='playing'?'':[f.phase==='pick'?'選位中…':'',view&&('開始後'+view)].filter(Boolean).join('・');   /* 拿掉「走到球場上按準備…」長說明，只留選位中、房主規定的視角／模式 */
      $('room-ready-list').textContent=wait?'':`${f.ready.length} 人準備／需要 ${2*n} 人`+(f.ready.length?'：'+f.ready.map(name).join('、'):'');
      if(f.phase!=='pick'||!mine){if(panel.open)panel.close();return;}
      if(!panel.open){const cover=document.getElementById('game-loading');if(cover&&!cover.hidden)return;release();panel.showModal();}   /* 2026-12-06 使用者：進場動畫還在播就跳出選位面板——等載入畫面收掉才打開 */
      const myTeam=f.lock&&f.lock[me()]!=null?f.lock[me()]:null, vert=myTeam!=null, NOW=Date.now();
      if(wish&&(NOW-wish.at>1200||f.picks[wish.k]))wish=null;
      const seat=wish?wish.k:f.picks.indexOf(me()), mySide=vert?myTeam:seat<0?null:Math.floor(seat/n);
      // 倒數；自訂房間還有人沒選＝等幾個人（12-11），都選好才倒數
      const left=f.deadline?Math.max(0,Math.ceil((f.deadline-NOW)/1000)):-1, ck=$('pick-clock'), [ic,num,unit]=ck.children, need=f.ready.filter(x=>!f.picks.includes(x)).length;
      if(ck.dataset.k!==`${left}:${need}`){
        ck.dataset.k=`${left}:${need}`;ck.classList.toggle('hot',left>=0&&left<=5);ck.classList.toggle('wait',left<0);
        ic.innerHTML=left<0?WHO:'';num.textContent=left<0?need:left;unit.textContent=left<0?'人還沒選':'秒';
      }
      const tags=[`${n} 對 ${n}`,n===6?rotation?'輪轉':'跑位':'',{first:'第一人稱',third:'第三人稱'}[s.fun==='cloth'?'first':s.view],{dark:'關燈',cloth:'黑布',items:'道具'}[s.fun]].filter(Boolean), tg=panel.querySelector('.pk-tags');
      if(tg.dataset.k!==tags.join()){tg.dataset.k=tags.join();tg.replaceChildren(...tags.map(t=>{const e=document.createElement('span');e.textContent=t;return e;}));}
      panel.querySelector('.pk-rule').hidden=n<3;panel.querySelector('.pk-bot').hidden=(vert?f.picks.slice(myTeam*n,(myTeam+1)*n):f.picks).every(Boolean);
      // 12-07 使用者：自訂房間橫的、兩隊都能選；天梯（有分好隊）直的、像小地圖：對手在上面、看不到他們怎麼選，我們在下面；格子不寫幾號位
      panel.classList.toggle('pick-vert',vert);panel.dataset.n=n;
      for(const half of panel.querySelectorAll('.pick-half')){
        const team=Number(half.dataset.team), side=!vert?'':team===myTeam?'me':'opp', hide=side==='opp';
        // pos(離網距離, 面向網子的左手邊)→[x%, y%]
        const pos=(d,l)=>!vert?[team===0?(9-d)/9*100:d/9*100,50+(team===0?-l:l)/9*100]:side==='me'?[50-l/9*100,d/9*100]:[50+l/9*100,(9-d)/9*100];
        const key=`${n}:${s.tactics}:${side}`, tag=half.querySelector('.pk-team');
        if(half.dataset.count!==key){
          half.querySelectorAll('button,.pick-zone').forEach(b=>b.remove());half.dataset.count=key;half.dataset.side=side;
          tag.firstChild.textContent=!vert?(team===0?'左隊':'右隊'):side==='me'?'我們':'對手';
          const zones=CourtFormations.get(n);half.classList.toggle('plain',!zones);
          if(zones&&n>1)for(const z of zones){
            const line=document.createElement('div');line.className='pick-zone';
            const [x0,y0]=pos(z.d0,z.l0),[x1,y1]=pos(z.d1,z.l1);
            Object.assign(line.style,{left:Math.min(x0,x1)+'%',top:Math.min(y0,y1)+'%',width:Math.abs(x1-x0)+'%',height:Math.abs(y1-y0)+'%'});half.append(line);
          }
          for(let k=0;k<n;k++){
            const b=document.createElement('button');b.type='button';b.dataset.slot=team*n+k;
            const setter=window.VBI18n&&VBI18n.lang!=='zh'?'舉球員':'舉球', role=['S','OH','MB','OP','OH','MB'][k], label={S:setter,OH:'主攻',MB:'副攻',OP:'舉對'}[role];
            const [depth,left]=n===6?[[6.8,-3],[2.2,-3],[2.2,0],[2.2,3],[6.8,3],[7.4,0]][k]:n===2?[4.5,k===0?2.2:-2.2]:n===3&&k<2?[7,CourtFormations.home(n,k)[1]]:CourtFormations.home(n,k);   /* 3 對 3 後排畫後面一點，手機上才不會碰到前排 */
            const [x,y]=pos(depth,left);b.style.setProperty('--x',x+'%');b.style.setProperty('--y',y+'%');   /* 樣式會夾在半場裡面，卡片不會超出去 */
            b.className='pick-slot';
            b.innerHTML='<span class="pick-avatar" data-raw></span><span class="pk-tx"><span class="pick-person"><i></i></span><span class="pick-role"><i></i></span></span>';
            b.querySelector('.pick-role i').textContent=n===6?(rotation?['後排右','前排右',setter,'前排左','後排左','後排中'][k]:label):zones&&n>1?zones[k].name:'';
            b.querySelector('.pick-role').hidden=!b.querySelector('.pick-role').textContent;half.append(b);
          }
        }
        // 這一隊還有沒有真人沒選（積分賽連還沒進場的隊友也算）；都選好了，剩下的空位就是電腦
        const more=(f.lock?Object.keys(f.lock).filter(x=>f.lock[x]===team):f.ready).some(x=>!f.picks.includes(x)), full=f.picks.slice(team*n,(team+1)*n).filter(Boolean).length;
        half.classList.toggle('here',team===mySide);half.classList.toggle('away',mySide!=null&&team!==mySide);
        const cnt=hide?'':`${full}/${n}`;if(tag.lastChild.textContent!==cnt)tag.lastChild.textContent=cnt;
        for(const b of half.querySelectorAll('button')){
          const k=Number(b.dataset.slot), who=hide?null:wish&&k===wish.k?me():wish&&f.picks[k]===me()?null:f.picks[k], self=!!who&&who===me(), bot=!who&&!hide&&!more, dead=hide||(!!who&&!self)||(vert&&team!==myTeam), nm=who?name(who):'', face=who&&window.vbHeads?.get(self?'me':who);
          const st=[hide,self,who,nm,bot,dead,!!face].join('|');if(b._st===st){squeeze(b);continue;}b._st=st;   /* 沒變的格子不重畫 */
          b.disabled=dead;b.classList.toggle('mine',self);b.classList.toggle('on',!!who);b.classList.toggle('bot',bot);
          const av=b.querySelector('.pick-avatar'), pn=b.querySelector('.pick-person');
          if(hide)av.replaceChildren();else if(face)av.replaceChildren(headPic(face));else if(who)av.textContent=[...nm][0]||'';else av.innerHTML=bot?BOT:PLUS;
          b.classList.toggle('bare',!who&&!b.querySelector('.pick-role').textContent);pn.hidden=!nm;pn.firstChild.textContent=nm;b._fit='';
          squeeze(b);
          b.setAttribute('aria-label',[b.querySelector('.pick-role').textContent,nm||(bot?'電腦':'')].filter(Boolean).join(' '));
        }
      }
    }
    // 積分賽、盃賽的載入畫面已經拍好每個人的臉（js/match-loading.js 留在 window.vbHeads）：縮小貼上，不用再開 3D
    function headPic(src){const c=document.createElement('canvas');c.width=c.height=96;c.getContext('2d').drawImage(src,0,0,96,96);return c;}
    // 名字、位置名放不下就壓窄，不切字（跟載入畫面一樣）；位置名翻成英日文是晚一步換上的，換了再量一次
    function squeeze(b){const tx=b.lastChild,k=tx.textContent;if(b._fit===k||!tx.clientWidth)return;b._fit=k;for(const e of tx.children){const i=e.firstChild;i.style.transform='';const w=i.offsetWidth,room=e.clientWidth;if(room&&w>room)i.style.transform=`scaleX(${Math.max(.6,room/w)})`;}}
    function drawSplit(v,ready){
      const key=v?JSON.stringify([v,ready,ready.map(name)]):'';if(split.dataset.k===key)return;split.dataset.k=key;split.hidden=!v;if(!v)return;
      for(const box of split.children){
        const ids=ready.filter(x=>v[x]===Number(box.dataset.team));box.classList.toggle('here',ids.includes(me()));
        box.lastChild.replaceChildren(...(ids.length?ids:[null]).map(x=>{const e=document.createElement('span');if(x){e.textContent=name(x);e.classList.toggle('me',x===me());}else{e.className='ai';e.innerHTML=BOT;}return e;}));
      }
    }
    setInterval(()=>{if(panel.open)render();},200);
    return {render,get picking(){return panel.open;}};
  };
})();
