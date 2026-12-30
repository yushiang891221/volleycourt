/* Additional room-settings message only; existing game/presence payloads stay unchanged. */
(() => {
  'use strict';
  /* 12-25 使用者「測試站現在我準備好之後按開始 不會開始欸會被斷掉比賽」：維修前打不完 → 房間的「開始」先按不下去、寫明幾點能開。
     算法跟台北的 server/shared/maint.mjs（maxMatchMs、roomLock）同一套，那邊改了這裡要一起改（tests/verify-room-maint.cjs 會比對每一種設定）。
     window.VB_MAINT＝大廳連線給的維修時間（js/lobby-client.js）。打得完回 null；打不完回 { at 維修時間, less 改少分數或局數就打得完 } */
  const maxMatchMs = r => ((r.bestOf||1)*(2*(r.to||25)+2)*24+120)*1000;
  window.VBMaintLock = r => {const at=window.VB_MAINT?.at,left=at-Date.now();return !(left>0)||maxMatchMs(r)<=left?null:{at,less:left>=maxMatchMs({to:15,bestOf:1})};};
  window.createRoomSettings = ({id, creator=false, preferredHost='', send, changed, speed=.7, count=2, courtOf=()=>null, mainCourt=()=>null, sideOf=()=>null, keepPlaying=()=>false}) => {   /* keepPlaying()：比賽由伺服器裁判時回 true（房主斷線不結束比賽） */   /* sideOf(id)：站在哪個半場（0＝左隊、1＝右隊、不在場上＝null） */
    let order=[], settled=false, revision=0, term=0, timer, retry, beat=0, tactics='roles', lv=3, to=25, bestOf=1, view='free', fun='none', map='';   // lv＝AI 強度（隊友和對手一樣）、to＝每局分數、bestOf＝局數、view＝比賽中的視角（free 自由、first 只能第一人稱、third 只能第三人稱）
    count = Number.isInteger(count) && count>=1 && count<=6 ? count : 2;
    let flow={phase:'waiting',ready:[],picks:[],court:null,deadline:0,round:0};
    const copy=v=>JSON.parse(JSON.stringify(v));
    const members=new Map([[id,{at:Date.now(),creator}]]), departed=new Set();
    const validSpeed = n => [.55,.7,.8,1].includes(n);   // 12-16 統一 70%（舊版本送來的舊值照收，比賽一律用 0.7）
    const validLv = n => Number.isFinite(n) && n>=0.5 && n<=5 && Math.abs(n*20-Math.round(n*20))<1e-6,   /* 積分賽的 AI 強度照分數內插，可以是 0.05 一格的小數 */ validTo = n => [15,20,25].includes(n), validBest = n => [1,3,5].includes(n);
    const validView = v => ['free','first','third'].includes(v);
    /* 2026-12-07 娛樂模式（自訂房間，一次選一個）：none 一般、dark 關燈、cloth 黑布；之後還有 items 道具。看不懂的值當一般，不整包丟掉（新版房主送新模式給舊版網頁也不會壞） */
    /* 12-07 使用者：娛樂模式先只開在測試站（和本機、伺服器），正式站只有一般；要開放時把 FUN_ON 改成 true */
    const FUN_ON = true;   /* 12-08 使用者：娛樂模式開放到正式站 */
    if (typeof window !== 'undefined') window.VB_FUN_ON = FUN_ON;
    /* 稻田：12-25 使用者「全部都可以現在上」→ 開放（要關時跟 js/room-options.js、03-z-map-paddy.js 的 PADDY_ON 一起改） */
    if (typeof window !== 'undefined') window.VB_PADDY_ON = true;
    const FUN = ['none','dark','cloth','items'], validFun = v => FUN.includes(v) && (FUN_ON || v === 'none'), funOf = v => validFun(v) ? v : 'none';
    /* 12-12 場地（自訂房間一般模式）：'' 室內、beach 沙灘；看不懂的值當室內 */
    const MAPS=['','beach','snow','paddy'], validMap=v=>MAPS.includes(v), mapOf=v=>validMap(v)?v:'';
    const host=()=>order[0] || '';
    const snapshot=()=>({host:host(),isHost:settled && host()===id,speed,count,tactics,lv,to,bestOf,view,fun,map,order:[...order],flow:copy(flow)});
    const notify=()=>changed(snapshot());
    /* 12-24 使用者「不是只有我 是所有人」「現在整個當掉了」：房主斷線又回來，他的網頁還以為自己是房主 → 一間房兩個房主，舊的那個一按結束就把大家的比賽停掉。
       term＝這間房換過幾次房主，每次房主走掉就加一；兩個人都說自己是房主時，換得比較多次的才是現在的。一樣多次：打過比較多場的、開房的人、代號小的。積分賽有指定開場的人，照舊 */
    const newer=(d,from)=>{
      if(preferredHost)return false;
      const t=Number.isInteger(d.term)&&d.term>=0&&d.term<1e6?d.term:0;if(t!==term)return t>term;
      if(host()!==id)return false;
      const r=Number.isInteger(d.flow?.round)?d.flow.round:0;if(r!==flow.round)return r>flow.round;
      const mine=!!members.get(id)?.creator;if(mine!==(d.cr===1))return !mine;
      return 'term' in d && from<id;   /* 舊版網頁不會讓：代號一樣條件時不換，免得互相讓 */
    };
    const state=()=>send({e:'state',term,cr:members.get(id)?.creator?1:0,order:[...order],speed,count,tactics,lv,to,bestOf,view,fun,map,flow:copy(flow),revision});
    const commit=()=>{revision++;state();notify();};
    const waiting=()=>{flow={phase:'waiting',ready:[],picks:[],court:null,deadline:0,round:flow.round};};
    /* 12-30 使用者「自訂房間按開始遊戲的地方新增一個按鈕叫隨機分隊 按下去就隨機分」：flow.split＝{ 代號: 0 左隊、1 右隊 }，只在自訂房間等開始的時候有；大家都看得到，按開始就照這個先坐好。
       分完才準備的補到人少的那隊；有人取消、離開讓兩隊差到 2 個，最晚準備的那個換邊。舊版網頁不認得這欄，照舊自己選位 */
    const splitOk=(v,ready)=>{const o={};if(!v||typeof v!=='object'||Array.isArray(v))return null;for(const x of ready)if(Object.hasOwn(v,x)&&(v[x]===0||v[x]===1))o[x]=v[x];return Object.keys(o).length?o:null;};
    function fixSplit(){
      if(!flow.split)return;const s=splitOk(flow.split,flow.ready);if(!s||flow.phase!=='waiting'){delete flow.split;return;}
      const size=t=>flow.ready.filter(x=>s[x]===t).length;
      for(const x of flow.ready)if(s[x]==null){const d=size(0)-size(1);s[x]=d?(d>0?1:0):Math.random()<.5?0:1;}
      for(let d;Math.abs(d=size(0)-size(1))>1;){const t=d>0?0:1;s[flow.ready.findLast?flow.ready.findLast(x=>s[x]===t):[...flow.ready].reverse().find(x=>s[x]===t)]=1-t;}
      flow.split=s;
    }
    const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
    function finishPick(){
      if(flow.phase!=='pick')return;
      if(!flow.ready.length||(!flow.lock&&window.VBMaintLock({to,bestOf}))){waiting();commit();return;}   /* 12-25 選位選太久、維修前已經打不完：回到準備，不要進球場又被退出來（積分賽、盃賽有 lock，不擋） */
      for(const who of flow.ready)if(!flow.picks.includes(who)){
        const totals=[0,1].map(t=>flow.picks.slice(t*count,(t+1)*count).filter(Boolean).length);
        const free=t=>flow.picks.some((x,k)=>!x && Math.floor(k/count)===t), side=sideOf(who);
        /* 積分賽：隊伍是配對分好的，只補到自己隊上；自訂房間：沒點位置的人照他站的半場（2026-12-07 使用者：4 人進場被亂分隊——以前一律塞到人少的那隊） */
        const team=flow.lock&&flow.lock[who]!=null?flow.lock[who]:(side===0||side===1)&&free(side)?side:totals[0]<=totals[1]?0:1;
        const slot=flow.picks.findIndex((x,k)=>!x && Math.floor(k/count)===team);
        if(slot>=0)flow.picks[slot]=who;
      }
      flow.phase='playing';flow.deadline=0;delete flow.pre;delete flow.spl;commit();
    }
    function request(d,from){
      if(!settled||host()!==id||!order.includes(from))return false;
      if(d.e==='ready' && flow.phase==='waiting'){
        if(flow.ready.includes(from))flow.ready=flow.ready.filter(x=>x!==from);
        /* 12-17 使用者「準備了然後走下場，結果被踢掉比賽……要改成不用走上場就可以準備」：不在球場上也能準備（用正在準備的那面、或館裡的球場） */
        else {const c=courtOf(from)||flow.court||mainCourt();if(!c || flow.ready.length>=count*2 || (flow.ready.length && c!==flow.court))return false;flow.court=c;flow.ready.push(from);}
        if(!flow.ready.length)flow.court=null;fixSplit();
      } else if(d.e==='pick' && flow.phase==='pick' && flow.ready.includes(from)){
        if(flow.deadline && Date.now()>=flow.deadline){finishPick();return false;}
        const k=d.slot;if(!Number.isInteger(k)||k<0||k>=count*2||(flow.picks[k] && flow.picks[k]!==from))return false;
        if(flow.lock&&flow.lock[from]!=null&&Math.floor(k/count)!==flow.lock[from])return false;   /* 積分賽：只能選自己隊上的位置 */
        flow.picks=flow.picks.map(x=>x===from?null:x);flow.picks[k]=from;
        if(flow.spl&&flow.deadline)flow.deadline=Math.max(flow.deadline,Date.now()+4000);   /* 隨機分隊後在換位置：最後一刻換的至少再給 4 秒 */
        if(flow.ready.every(x=>flow.picks.includes(x))){if(flow.lock&&!flow.pre){finishPick();return true;}if(flow.lock)flow.deadline=Math.min(flow.deadline,Date.now()+6000);/* 12-25 先選好的：有人換位置不馬上開打，再給 6 秒 */else if(!flow.deadline)flow.deadline=Date.now()+5000;}   /* 12-11 使用者：自訂房間真人都自己選好才倒數 5 秒開始（倒數中還能換）；積分賽照舊選完直接開 */
      } else return false;
      commit();return true;
    }
    function command(d){if(host()===id)return request(d,id);send(d);return true;}
    const hello=()=>send({e:'hello',...members.get(id)});
    function elect(){
      order=order.filter(x=>members.has(x));
      if(!order.length) order=[...members].sort((a,b)=>Number(b[1].creator)-Number(a[1].creator)||a[1].at-b[1].at||a[0].localeCompare(b[0])).map(([x])=>x);
      settled=true;revision=0;if(host()===id)state();notify();
    }
    function receive(d,from){
      if(!d || from===id || departed.has(from) || typeof from!=='string')return;
      if(d.e==='ready'||d.e==='pick'){request(d,from);return;}
      if(d.e==='hello'){
        if(!Number.isFinite(d.at))return;
        members.set(from,{at:d.at,creator:d.creator===true});
        if(settled && host()===id){if(!order.includes(from)){order.push(from);revision++;}state();notify();}
        // Reply to requests with our identity during discovery, without a hello loop.
        if(d.request) hello();
      } else if(d.e==='state'){
        if(!Array.isArray(d.order)||d.order.length>20||d.order[0]!==from||!d.order.includes(id)||new Set(d.order).size!==d.order.length||!d.order.every(x=>typeof x==='string' && !departed.has(x))||!validSpeed(d.speed)||!Number.isInteger(d.revision))return;
        // Once discovered, only the current host can author rules or membership order.
        const take=settled && host()!==from && newer(d,from);
        if(settled && host()!==from && from!==preferredHost && !take)return;
        if(settled && !take && d.revision<revision)return;
        if(d.count!==undefined && (!Number.isInteger(d.count)||d.count<1||d.count>6))return;
        if(d.tactics!==undefined && !['roles','rotation'].includes(d.tactics))return;
        if((d.lv!==undefined && !validLv(d.lv))||(d.to!==undefined && !validTo(d.to))||(d.bestOf!==undefined && !validBest(d.bestOf))||(d.view!==undefined && !validView(d.view)))return;
        if(d.flow){
          const f=d.flow,n=d.count||count;
          if(!['waiting','pick','playing'].includes(f.phase)||!Array.isArray(f.ready)||f.ready.length>n*2||new Set(f.ready).size!==f.ready.length||!f.ready.every(x=>d.order.includes(x)||f.phase==='playing'&&typeof x==='string')||!Array.isArray(f.picks)||!Number.isFinite(f.deadline)||!Number.isInteger(f.round))return;
          if(f.phase!=='waiting' && (f.picks.length!==n*2||typeof f.court!=='string'||!f.picks.every(x=>x===null||f.ready.includes(x))||new Set(f.picks.filter(Boolean)).size!==f.picks.filter(Boolean).length))return;
          flow=copy(f);if(f.phase!=='pick'||!Array.isArray(f.pre)||f.pre.length!==n*2||!f.pre.every(x=>x===null||typeof x==='string'))delete flow.pre;{const s=f.phase==='waiting'?splitOk(f.split,f.ready):null;if(s)flow.split=s;else delete flow.split;}if(f.phase!=='pick'||f.spl!==1)delete flow.spl;   /* 預選位置跟著流程一起同步：選位中房主離開，新房主也知道 */
        }
        order=[...d.order];for(const x of order)if(!members.has(x))members.set(x,{at:Infinity,creator:false});
        speed=d.speed;count=d.count||count;tactics=d.tactics||'roles';if(d.lv!==undefined)lv=d.lv;if(d.to!==undefined)to=d.to;if(d.bestOf!==undefined)bestOf=d.bestOf;view=d.view||'free';fun=funOf(d.fun);map=fun==='none'?mapOf(d.map):'';   /* 舊版網頁的房主不會送 view＝自由 */ revision=d.revision;if(Number.isInteger(d.term)&&d.term>=0&&d.term<1e6)term=d.term;settled=true;clearTimeout(timer);notify();
      }
    }
    function join(peer){departed.delete(peer);if(settled && host()===id){if(!members.has(peer))members.set(peer,{at:Date.now(),creator:false});if(!order.includes(peer)){order.push(peer);revision++;}state();notify();}}
    function leave(peer){
      departed.add(peer);members.delete(peer);const wasHost=host()===peer;order=order.filter(x=>x!==peer);
      /* 2026-12-09 使用者：6v6 選好位置後房主斷線 2 秒又回來，大家的房間退回「準備 (3/3)」、AI 全部不見，伺服器那場卻還在等 →
         伺服器裁判的比賽：房主斷線只換下一位當房主，比賽照打、座位保留（斷線的人 60 秒沒回來由伺服器的電腦接手） */
      const keep=flow.phase==='playing' && keepPlaying();
      if(!keep){flow.ready=flow.ready.filter(x=>x!==peer);flow.picks=flow.picks.map(x=>x===peer?null:x);fixSplit();}
      if(flow.phase==='pick' && !flow.ready.length || flow.phase==='playing' && wasHost && !keep)waiting();
      if(wasHost){term++;elect();}else{if(host()===id){revision++;state();}notify();}
      if(host()===id && flow.phase==='pick' && flow.ready.every(x=>flow.picks.includes(x))){if(flow.lock&&!flow.pre)finishPick();else if(!flow.deadline){flow.deadline=Date.now()+5000;commit();}}   /* 還沒選的人走了、剩下的都選好 → 自訂房間開始倒數 */
    }
    /* 12-16 使用者「配對到了但沒辦法打，剩兩個人在裡面」：配對指定開場的人一直沒進房（連不上），其他人照 12-02 規則不能自己選房主 → 沒人開場、大家卡在等待；
       12-10 的「15 秒沒來就代開」也要先是房主才會動。→ 進房 15 秒還沒有房主就照平常規則選一個（開場的人晚到，他送的設定大家照樣收） */
    function start(){const began=Date.now();send({e:'hello',...members.get(id),request:true});timer=setTimeout(()=>{if(!settled && (!preferredHost || preferredHost===id))elect();},1200);retry=setInterval(()=>{if(!settled && Date.now()-began>=15000)elect();if(settled && host()===id && flow.phase==='pick' && flow.deadline && Date.now()>=flow.deadline)finishPick();if(Date.now()-beat>=5000){beat=Date.now();if(settled && host()===id)state();else if(!settled)send({e:'hello',...members.get(id),request:true});}},250);}
    /* 12-25 房裡只有我一個真人，當掉重開網頁：伺服器還留著那場，把房主最後一次送的設定和座位還給我 → 回到「比賽中」，接著跟伺服器要比賽資料。
       當成房主 srv 剛送完設定就離開：檢查規則、換房主都走原本那一套 */
    function resume(d){
      if(settled||!d||d.flow?.phase!=='playing')return false;
      receive({...d,e:'state',order:['srv',id]},'srv');if(host()!=='srv')return false;
      leave('srv');return true;
    }
    return {start,receive,join,leave,resume,get host(){return host();},get isHost(){return settled && host()===id;},get speed(){return speed;},
      get snapshot(){return snapshot();},get count(){return count;},
      setCount(n){if(!settled||host()!==id||flow.phase!=='waiting'||!Number.isInteger(n)||n<1||n>6)return false;count=n;flow.ready=flow.ready.slice(0,2*n);fixSplit();commit();return true;},
      /* 隨機分隊：人數差最多 1，再按一次一定跟剛才不一樣；沒人準備回 false */
      shuffle(){
        if(!settled||host()!==id||preferredHost||flow.phase!=='waiting'||!flow.ready.length)return false;
        const was=flow.split;let s;
        for(let i=0;i<30;i++){const a=mix(flow.ready),big=Math.random()<.5?0:1,half=Math.ceil(a.length/2);s=Object.fromEntries(a.map((x,k)=>[x,k<half?big:1-big]));if(!was||flow.ready.some(x=>was[x]!==s[x]))break;}
        flow.split=s;commit();return true;
      },
      setLevel(n){if(!settled||host()!==id||flow.phase!=='waiting'||!validLv(n))return false;lv=n;commit();return true;},
      setPoints(n){if(!settled||host()!==id||flow.phase!=='waiting'||!validTo(n))return false;to=n;commit();return true;},
      setBestOf(n){if(!settled||host()!==id||flow.phase!=='waiting'||!validBest(n))return false;bestOf=n;commit();return true;},
      setView(v){if(!settled||host()!==id||flow.phase!=='waiting'||!validView(v))return false;view=v;commit();return true;},
      setFun(v){if(!settled||host()!==id||flow.phase!=='waiting'||!validFun(v))return false;fun=v;if(v!=='none')map='';commit();return true;},   /* 娛樂模式一律室內 */
      setMap(v){if(!settled||host()!==id||flow.phase!=='waiting'||!validMap(v)||fun!=='none')return false;map=v;commit();return true;},
      setTactics(mode){if(!settled||host()!==id||flow.phase!=='waiting'||count!==6||!['roles','rotation'].includes(mode))return false;tactics=mode;commit();return true;},
      toggleReady(){return command({e:'ready'});},pick(slot){return command({e:'pick',slot});},
      // WEB-029 積分賽：伺服器配好的座位表，房主直接開賽（不走準備、選位）；picks 裡的真人都必須已經在房間
      startPlanned({picks,court,count:n,lv:level,to:points,bestOf:best}={}){
        if(!settled||host()!==id||flow.phase!=='waiting'||!Number.isInteger(n)||n<1||n>6||!validLv(level)||!validTo(points)||!validBest(best)||typeof court!=='string'||!court||!Array.isArray(picks)||picks.length!==n*2)return false;
        const ready=picks.filter(x=>x!==null);
        if(!ready.length||new Set(ready).size!==ready.length||!ready.every(x=>typeof x==='string'&&order.includes(x)))return false;
        count=n;lv=level;to=points;bestOf=best;view='free';fun='none';map='';   /* 積分賽：視角一律自由、沒有娛樂模式 */
        flow={phase:'playing',ready,picks:[...picks],court,deadline:0,round:flow.round+1};commit();return true;
      },
      // 2026-11-20 積分賽：進場後大家站上場、選自己隊上的位置（lock＝每個真人在哪一隊，配對時分好的）；選位中才到的隊友用 addReady 加進來
      // 12-25 pre：盃賽開賽前在隊伍空間先選好的位置（12 格代號），選位一開就先坐好，照樣可以換
      startPlannedPick({lock,court,count:n,lv:level,to:points,bestOf:best,secs=15,pre=null}={}){
        if(!settled||host()!==id||flow.phase!=='waiting'||!Number.isInteger(n)||n<1||n>6||!validLv(level)||!validTo(points)||!validBest(best)||typeof court!=='string'||!court||!lock||typeof lock!=='object')return false;
        const ready=Object.keys(lock).filter(x=>order.includes(x)&&(lock[x]===0||lock[x]===1));
        if(!ready.length)return false;
        count=n;lv=level;to=points;bestOf=best;view='free';fun='none';map='';
        const seat=Array.isArray(pre)&&pre.length===n*2&&pre.some(Boolean)?pre.map((x,k)=>x&&lock[x]===Math.floor(k/n)&&pre.indexOf(x)===k?x:null):null;
        flow={phase:'pick',ready,picks:Array(n*2).fill(null).map((_,k)=>seat&&ready.includes(seat[k])?seat[k]:null),court,deadline:Date.now()+secs*1000,round:flow.round+1,lock:{...lock},...(seat?{pre:seat}:{})};commit();return true;
      },
      addReady(x){
        if(!settled||host()!==id||flow.phase!=='pick'||!flow.lock||flow.lock[x]==null||!order.includes(x)||flow.ready.includes(x))return false;
        flow.ready=[...flow.ready,x];flow.deadline=Math.max(flow.deadline,Date.now()+8000);
        {const k=flow.pre?flow.pre.indexOf(x):-1;if(k>=0&&!flow.picks[k])flow.picks=flow.picks.map((v,i)=>i===k?x:v);}   /* 晚到的人先選好的位置還空著：一樣先坐好 */
        commit();return true;
      },
      begin(){
        if(!settled||host()!==id||flow.phase!=='waiting'||window.VBMaintLock({to,bestOf}))return false;
        flow.ready=flow.ready.filter(x=>order.includes(x));   /* 12-17：準備後走下場也不踢掉（以前只留站在球場上的人）；開賽會把大家移到自己選的位置 */
        if(!flow.ready.length){flow.court=null;commit();return false;}
        fixSplit();const split=flow.split;delete flow.split;delete flow.spl;
        flow.phase='pick';flow.picks=Array(count*2).fill(null);delete flow.lock;delete flow.pre;
        /* 12-11 使用者：每場都要重新選、不要先幫忙排（以前照站的半場先排好＝大家都算選好，有人一點或 15 秒到就直接開打）；
           deadline＝0：還有真人沒選就一直等，全部選好才設成 5 秒後開始 */
        flow.deadline=0;flow.round++;
        if(split){   /* 隨機分過隊：先坐在分好的那隊（六人先坐主攻、副攻，舉球留到後面），10 秒內可以換 */
          const seat=count===6?(tactics==='rotation'?[3,1,4,2,0,5]:[1,4,3,2,0,5]):Array.from({length:count},(_,k)=>k);
          for(const t of [0,1])mix(flow.ready.filter(x=>split[x]===t)).forEach((x,k)=>{flow.picks[t*count+seat[k]]=x;});
          flow.spl=1;flow.deadline=Date.now()+10000;
        }
        commit();return true;
      },
      end(){if(host()!==id)return false;waiting();commit();return true;},
      setSpeed(n){if(!settled||host()!==id||!validSpeed(n))return false;speed=n;commit();return true;},
      close(){clearTimeout(timer);clearInterval(retry);}};
  };
})();
