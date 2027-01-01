/* 教學只消費事件與快照。Three.js 場景操作由 coach 注入。 */
(function (root) {
  'use strict';
  const sections = [
    { id: 'move', name: '移動與視角', count: 7, enabled: true },
    { id: 'recv', name: '接球', count: 4, enabled: true },
    { id: 'set', name: '舉球', count: 3, enabled: true },
    { id: 'atk', name: '攻擊', count: 4, enabled: true },
    { id: 'serve', name: '發球', count: 4, enabled: true },
    { id: 'block', name: '攔網', count: 2, enabled: true }
  ];
  const empty = () => ({ v: 3, done: {}, at: {}, sk: {}, updated: 0 });   // sk＝這段按過略過（12-28：略過不算學會）
  const copy = value => JSON.parse(JSON.stringify(value));
  const T = s => { const t = root.VBI18n ? root.VBI18n.t(s) : s; return root.VBSettings?.atkSwap ? root.VBSettings.atkSwap(t) : t; };   /* atkSwap：自己設了攻擊鍵，「左鍵」換成那顆 */   // 12-23 日文、英文：句子中間夾著按鍵標籤，整句先翻好再放上畫面（中文原樣）
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function create(options = {}) {
    const now = options.now || Date.now;
    const coach = options.coach || {};
    const settings = options.settings || (() => root.VBSettings);
    let storage;
    try { storage = options.storage === undefined ? root.localStorage : options.storage; } catch (_) { /* 儲存可能被瀏覽器封鎖。 */ }
    let saved = empty();
    try {
      const raw = JSON.parse(storage?.getItem('vb.tutorial') || 'null');
      if (raw && raw.v === 3 && raw.done && raw.at && !Array.isArray(raw.done) && !Array.isArray(raw.at)) {
        for (const section of sections) {
          if (raw.done[section.id] === true) saved.done[section.id] = true;
          if (raw.sk?.[section.id] === true) saved.sk[section.id] = true;
          const at = raw.at[section.id];
          if (Number.isInteger(at) && at >= 0 && at <= section.count) saved.at[section.id] = at;
        }
        saved.updated = Number.isFinite(raw.updated) ? raw.updated : 0;
      }
    } catch (_) { /* 壞資料當成空進度。 */ }
    let section = null, step = 0, phase = 'closed', since = 0, successAt = 0;
    let snapshot = null, previous = null, target = null, turn = 0, crouchTime = 0;
    let misses = 0, seen = new Set(), failures = 0, dived = false, hint = '', skipped = false, passed = true;
    let menu, panel, button, dots, hud, lastMarkup = '';
    let reps=0, fraction=0, holdTime=0, turnMin=0, turnMax=0, looked=false, sprintSeen=false, repeatAt=0;
    // 12-16 使用者「把新手教學舉後排的教學拿掉 然後前排就是234位置各舉一個成功這樣就好 後面就讓大家自己摸索了」：只剩 4、3、2 號位各一顆（快攻、後排、快球、第二球吊球都拿掉）
    const routes=[[[1,'high','4 號位']],[[2,'high3','3 號位']],[[3,'high','2 號位']]];
    // 每種球路怎麼舉（Q／E）：正面的點用 Q；在身後的點可以背對它用 E
    // 手機（2026-12-02 使用者）：操作跟電腦不一樣的步驟用手機的說法；手機做不到的（鎖滑鼠、蹲下）直接跳過
    const touch=()=>!!root.document?.body?.classList.contains('touch-ui');
    const touchSkip=()=>touch() && ({move:[0,5]}[section?.id]||[]).includes(step);   // 12-16 手機矮拋就能打飄球：發球四步都要做
    const TOUCH_KEY={sf:'舉',oh:'舉',v:'接',b:'攔',' ':'扣',p:'視角',shift:'搖桿推出圈外'};
    // 2026-12-05 使用者：看板廢話太多 → 只寫要做什麼
    const routeHow=()=>{const w=route()||[],hold=touch()?'按住「舉」拖曳瞄準，':'跑到黃圈，按住 '+key('sf')+'（背對用 '+key('oh')+'），',name=String(w[2]||'').replace(/(高球|快球)$/,'');
      return (w[1]==='wheelQuick'?hold+'看中間網前、稍抬頭。':w[1]==='flat'?hold+'看'+name+'、稍微抬頭看著球（別抬太高）。':w[0]===3?'跑到黃圈，面向 4 號位按住 '+key('oh')+' 背舉、抬頭。':w[1]==='line3'?hold+'看'+w[2]+'。':hold+'看'+name+'、抬頭。')+'力道到亮色區，球到手上放開。';};
    // 次數（2026-12-02 使用者：簡單的一次就好，容易失敗的才多做）：舉球每個球路一顆、接球兩顆，其餘一次
    // 2026-12-09 使用者：手機教學字太小 → 每一步開始時畫面中間大字＋按鍵圖示（2.6 秒），練習時收起來不擋畫面；💡 可以再看一次
    const CUE={move:{1:['','走進黃圈|各站 1 秒'],2:['','右半邊滑動|轉一圈'],3:['','看向黃圈|走進去'],4:['','搖桿推到底|衝刺'],6:['','點「視角」|切換']},
      recv:{0:['','走到球的|落點圈'],1:['bump','一顆按「接」|一顆按「舉」上手接'],2:['bump','按住「接」|接扣球'],3:['dive','搖桿推向球|按「撲」']},
      atk:{0:['','先看球上去|停住再動'],1:['','這次不停|看提示做'],2:['','自己來|3 顆中 2 顆'],3:['spike','點「扣」起跳|空中再點＝吊球']},
      serve:{0:['','右半邊上下拖＝遠近|落點圈移進藍圈'],1:['spike','點一下「扣」拋球|按住左右滑換線，放開打'],2:['spike','按住過一半＝高拋|自動跳發'],3:['spike','按住不到一半＝矮拋|自動跳飄']},
      block:{0:['','對面要扣了|你去攔'],1:['','這次不停|看提示做']}};
    // 12-16 電腦版也在每一步開始時閃大字（以前只有手機）；按鍵照玩家設定
    const kn=a=>String(key(a)).replace(/<[^>]+>/g,'');
    const PC_CUE=()=>({move:{0:'點畫面|鎖定滑鼠',1:'走進黃圈|各站 1 秒',2:'移動滑鼠|轉一圈',3:'看向黃圈|走進去',4:'按住 '+kn('shift')+'|衝刺跑光體力',5:'黃圈裡|按住 '+kn('crouch')+' 蹲',6:'按 '+kn('p')+'|切換視角'},
      recv:{0:'走到球的|落點圈',1:'一顆 '+kn('v')+'|一顆 '+kn('sf')+' 上手接',2:'按住 '+kn('crouch')+'＋'+kn('v')+'|接扣球',3:kn('shift')+'＋'+kn('v')+'|撲救'},
      atk:{0:'先看球上去|停住再動',1:'這次不停|看提示做',2:'自己來|3 顆中 2 顆',3:'空中按右鍵|吊球'},
      serve:{0:'滾輪＝遠近|落點圈移進藍圈',1:'點一下左鍵拋球|左右移滑鼠換線，再點',2:'按住過一半＝高拋|起跳空中打',3:'按住不到一半＝矮拋|起跳空中打'},
      block:{0:'對面要扣了|你去攔',1:'這次不停|看提示做'}})[section?.id]?.[step];
    // 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：舉球課改教比賽那一套（11-y-z-set-hold.js）：點一下快攻 → 按久平快、高球 → 往哪滑就往哪去（往右＝背舉）。電腦、舊版照舊教 4、3、2 號位
    const neu=()=>section?.id==='set' && !!routes[step] && touch() && !!coach.pv?.set4?.();
    let wasNeu=0; const how=()=>neu()?1:coach.pv?.setRaw?.()?2:0;
    const routesN=[[[2,'wheelQuick','快攻']],[[1,'flat','平快'],[1,'high','高球']],[[1,'high','4 號位'],[3,'high','2 號位（背舉）']]];
    const SET4=[['點一下「舉球」|低又快的快攻'],['按久一點再放|快又平的球','按到寫「高球」再放|又高又慢'],['按住「舉球」往左滑|球往左邊去','按住「舉球」往右滑|背舉到右邊']];
    const SET4O=['按住「舉球」面向 4 號位|球到手上放開','按住「舉球」往右拖一點|舉給 3 號位','按住「舉球」，另一指點「背舉」|舉給 2 號位'], SET4R=['跑到球下會面向左邊|按住「舉球」給 4 號位','按住「舉球」往右拖|落點對準 3 號位','按住「舉球」再往右拖|落點對準 2 號位'], oldS=()=>(coach.pv?.setRaw?.()?SET4R:SET4O)[step], old=()=>section?.id==='set' && !!routes[step] && touch() && !!coach.pv?.setOld?.();   /* 12-30 舉球輔助三段（設定）：半輔助（沒選過的人）教 SET4O、關教 SET4R，全輔助教 SET4 */
    const setTip=()=>phase==='complete' && section?.id==='set' && touch() && !!coach.pv?.setRaw?.();   /* 舉球課教完、輔助是關的：說一次在哪裡打開 */
    const set4=()=>{const a=SET4[step];return a[Math.min(a.length-1,reps)];};
    const did=d=>step===0?!!d.qw:step===1?(reps?d.k===3:d.k>=2):d.dir===(reps?'R':'L');
    const spkHow=()=>section?.id==='atk' && step===2 && touch() ? {gyro:'轉手機瞄準',drag:'滑按鈕瞄準'}[coach.pv?.spk?.()] : '';   /* 12-30 扣球瞄準二選一：照他選的教 */
    const cueOf=()=>{ if(spkHow())return ['spike','按住「扣」'+spkHow()+'|3 顆中 2 顆']; if(neu())return ['set',set4()]; if(old())return ['set',oldS()]; if(!touch()){const c=section?.id==='set'&&!!routes[step]?'先跑到黃圈|按住 '+kn('sf')+' 看'+String(route()?.[2]||''):PC_CUE();return ['',c||String(instruction()).replace(/<[^>]+>/g,'')];}
      return section?.id==='set'&&!!routes[step]?['set','按住「舉」瞄準|'+String(route()?.[2]||'')]:CUE[section?.id]?.[step]||['',String(instruction()).replace(/<[^>]+>/g,'')]; };
    let cue=null,cueKey='',cueTimer=0;
    function showCue(text,ic,ms=2600,ok=false){
      if(!cue)return; clearTimeout(cueTimer);
      cue.className='vb-tut-cue on'+(ok?' ok':'');
      text=T(text);
      cue.innerHTML='<b>'+escape(text).split('|').join('<br>')+'</b>';
      cueTimer=setTimeout(()=>{cue.className='vb-tut-cue';},ms);
    }
    const route=()=>{const r=(neu()?routesN:routes)[step];return r?.[Math.min(r.length-1,reps)];};
    const required=()=>section?.id==='serve' && step===0 ? 2 : section?.id==='move' ? (step===1?3:1) : section?.id==='set' && routes[step] ? (neu()?routesN:routes)[step].length : section?.id==='recv' && [1,2].includes(step) || section?.id==='atk' && step===2 || section?.id==='block' && step===1 ? 2 : 1;   /* 12-27 助跑扣球最後一步：3 顆中 2 顆 */
    // 12-19 使用者「專項練習改成挑戰模式」：四種一分鐘挑戰＋排行榜（代號 defense 沿用，送伺服器時叫 recv）
    const drills = { atk: '攻擊', block: '攔網', set: '舉球', defense: '接球' };
    const CHG = { atk: ['atk', '扣倒寶特瓶', '支'], block: ['block', 'Monster Block', '顆'], set: ['set', '舉進籃框', '顆'], defense: ['recv', '接起來', '顆'] };
    const drillHints = { atk: '舉球員會舉各種球，扣倒越多寶特瓶越好。', block: '對面輪流扣球，攔死越多越好。', set: '把電腦傳來的球舉進 4 號位的籃框。', defense: '對面輪流扣球，接起來越多越好。' };
    const sets = { '1-high': '1｜左前高球', '1-flat': '1｜左前平球', '2-quick': '2｜中間快攻', '2-high3': '2｜3 號位高球', '3-high': '3｜右前高球', '3-flat': '3｜右前平球', '4-high': '4｜後排中間', '5-high': '5｜後排右側', '6-high': '6｜後排左側' };
    // 12-23 使用者「放進自由練習裡面有練習接發、練習發球、不同攻擊球路這些」：自由練習先選要練什麼，電腦一直餵；自己玩＝原本的自由練習
    const FREE = { self: ['自己玩', 'drill'], atk: ['固定球路', 'atk'], fset: ['跑動舉球', 'set'], srecv: ['接發球', 'def'], serve: ['發球', 'free'], own: ['自己發自己接', 'own'] };   // own＝12-29 使用者「自己發自己接」（13-z-self-rally.js）
    const SRVS = { mix: '隨機', std: '一般', float: '飄球', jfloat: '跳飄', jump: '跳發' };
    let freeK = 'self', srvK = 'mix', srvZone = 0, freeRun = false;
    let recvFirst = '', drill = 'atk', setType = '1-high', interval = 5, menuMarkup = '';
    // 挑戰：自己的最佳（本機）、排行榜快取、這次結果
    const weekKey = () => { const t = new Date(Date.now() + 8 * 3600e3), d = (t.getUTCDay() + 6) % 7; return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - d)).toISOString().slice(0, 10); };   // 台灣時間這週一
    let chBest = {}; try { chBest = JSON.parse(storage?.getItem('vb.challenge') || '{}') || {}; } catch (_) { chBest = {}; }
    const best = (k) => { const b = chBest[k] || {}; return { all: b.all || 0, week: b.wk === weekKey() ? b.week || 0 : 0, km: b.km || 0, hh: b.hh || 0 }; };
    const boards = {}, boardBusy = {}; let period = 'week', result = null, hudKey = '';
    function loadBoard(k, per = period, force = false) {
      const id = k + ':' + per; if (!coach.chBoard || boardBusy[id] || (boards[id] && !force)) return;
      boardBusy[id] = true;
      Promise.resolve(coach.chBoard(CHG[k][0], per)).then((r) => { boards[id] = r && Array.isArray(r.rows) ? r : 'na'; }, () => { boards[id] = 'na'; }).finally(() => { boardBusy[id] = false; render(); });
    }
    function boardHtml(k) {
      const b = boards[k + ':' + period], tab = (id, t) => `<button type="button" data-period="${id}" aria-pressed="${id === period}">${t}</button>`;
      const head = `<div class="pt-bhead"><span>排行榜</span>${tab('week', '本週')}${tab('all', '歷史')}</div>`;
      if (!coach.chBoard) return '';
      if (!b) return `<div class="pt-board">${head}<p class="pt-bnote">讀取中</p></div>`;
      if (b === 'na') return `<div class="pt-board">${head}<p class="pt-bnote">排行榜還沒開放</p></div>`;
      const rows = b.rows.slice(0, 10).map((r) => `<li class="${b.me && r.rank === b.me.rank ? 'me' : ''}"><b>${r.rank}</b><span data-raw>${escape(r.name || '球友')}</span><em>${r.v}</em></li>`).join('') || '<li class="pt-bempty"><span>還沒有人挑戰</span></li>';
      const me = b.me && b.me.rank > 10 ? `<li class="me"><b>${b.me.rank}</b><span>你</span><em>${b.me.v}</em></li>` : '';
      return `<div class="pt-board">${head}<ol>${rows}${me}</ol></div>`;
    }
    function chFinish(info) {
      const k = drill, prev = best(k), score = info.score, wk = weekKey(), km = info.km || 0, hh = info.hh || 0;
      chBest[k] = { all: Math.max(prev.all, score), week: Math.max(prev.week, score), wk, km: Math.max(prev.km, km), hh: Math.max(prev.hh, hh) };
      try { storage?.setItem('vb.challenge', JSON.stringify(chBest)); } catch (_) { /* 存不下就只顯示這次 */ }
      result = { k, score, km, hh, kmRec: km > prev.km && km > 0, hhRec: hh > prev.hh && hh > 0, record: score > prev.all && score > 0, weekRecord: score > prev.week && score > 0, rank: null };
      phase = 'result'; coach.release?.(); render();
      Promise.resolve(coach.chSubmit?.(CHG[k][0], score, km, hh)).then((r) => {
        if (result && result.k === k && r) result.rank = r.rank ?? null;
        loadBoard(k, 'week', true); loadBoard(k, 'all', true); render();
      }, () => {});
    }
    // 計時中的上方計分板＋中間大字（倒數、暫停、時間到）
    function chTick() {
      const info = coach.chInfo?.(); if (!info || !hud) return;
      if (info.state === 'done') { hud.hidden = true; hudKey = ''; chFinish(info); return; }
      const sec = Math.ceil(info.left / 1000), big = info.paused ? (touch() ? '暫停' : '點畫面繼續') : info.state === 'count' ? String(info.count) : info.state === 'over' ? '時間到' : info.added ? `+${info.added} 秒` : info.since < 1000 ? '開始' : '';
      const key = [info.score, sec, big, info.paused, info.km, info.hh, info.need].join('|'); if (key === hudKey) return; hudKey = key;
      const [, goal, unit] = CHG[drill];
      hud.hidden = false; hud.classList.toggle('paused', !!info.paused); hud.classList.toggle('hurry', info.state === 'run' && sec <= 10);
      hud.innerHTML = `<div class="pt-ch-bar"><span class="pt-ch-k">${drills[drill]}<small>${goal}</small></span><b class="pt-ch-t">${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b><strong class="pt-ch-s">${info.score}<small>${unit}</small></strong></div>`
        + (info.state === 'run' && info.need ? `<div class="pt-ch-n">${T(`再 <b>${info.need}</b> ${unit} +${info.nextAdd} 秒`)}</div>` : '')   /* 12-22 過關加時間：下一關還差幾顆 */
        + (drill === 'atk' && (info.km || info.hh) ? `<div class="pt-ch-x"><span>最快 <b>${info.km}</b> km/h</span><span>最高 <b>${info.hh.toFixed(2)}</b> m</span></div>` : '')
        + (big ? `<div class="pt-ch-big${info.state === 'count' ? ' n' : ''}">${big}</div>` : '')
        + (info.paused || touch() ? '<button type="button" class="pt-ch-quit" data-action="setup">結束挑戰</button>' : '');
    }
    // 自己發自己接：現在這一段、第幾顆；五段都打完就換成結果
    let ownRes = null;
    function ownTick(info) {
      if (info.done) { ownRes = info.done; hud.hidden = true; hudKey = ''; phase = 'own'; coach.stop?.(); coach.release?.(); render(); return; }
      const key = ['o', info.k, info.n, info.paused, touch()].join('|'); if (key === hudKey) return; hudKey = key;
      hud.hidden = false; hud.classList.toggle('paused', !!info.paused); hud.classList.remove('hurry');
      hud.innerHTML = `<div class="pt-ch-bar"><span class="pt-ch-k">${T(info.k)}</span><strong class="pt-ch-s">${info.n}<small>／${info.of}</small></strong></div>`
        + (info.paused ? `<div class="pt-ch-big">${T('點畫面繼續')}</div>` : '')
        + (info.paused || touch() ? `<button type="button" class="pt-ch-quit" data-action="freeMenu">${T('換練習')}</button>` : '');
    }
    // 自由練習的上方小列：練什麼、成功幾顆、發球落在哪
    function freeTick() {
      const info = coach.drillInfo?.(); if (!info || !hud) return;
      if (info.own) { ownTick(info); return; }
      const key = ['f', freeK, info.n, info.ok, info.note, info.paused, touch()].join('|'); if (key === hudKey) return; hudKey = key;
      const sub = freeK === 'atk' ? sets[setType].split('｜')[1] : freeK === 'fset' ? '' : freeK === 'srecv' ? SRVS[srvK] : srvZone ? srvZone + ' 號位' : '不指定';
      hud.hidden = false; hud.classList.toggle('paused', !!info.paused); hud.classList.remove('hurry');
      hud.innerHTML = `<div class="pt-ch-bar"><span class="pt-ch-k">${T(FREE[freeK][0])}${sub && `<small>${T(sub)}</small>`}</span><strong class="pt-ch-s">${info.ok}<small>／${info.n}</small></strong></div>`
        + (info.note ? `<div class="pt-ch-n">${T(info.note)}</div>` : '')
        + (info.paused ? `<div class="pt-ch-big">${T('點畫面繼續')}</div>` : '')
        + (info.paused || touch() ? `<button type="button" class="pt-ch-quit" data-action="freeMenu">${T('換練習')}</button>` : '');
    }
    const oneDone = () => { try { return storage?.getItem('vb.tutorial.one') === '1'; } catch { return false; } };
    let full = false, nextTimer = 0;   // full＝「新手教學」從頭走完六段（一段做完自動接下一段）
    const persist = () => {
      saved.updated = now();
      if (sections.every(s => saved.done[s.id])) {
        try { storage?.setItem('vb.tutorial.graduated','1'); } catch {}
      }
      try { storage?.setItem('vb.tutorial', JSON.stringify(saved)); } catch (_) { /* 本次工作階段仍可繼續。 */ }
    };
    const key = action => {
      if (touch() && TOUCH_KEY[action]) return '<kbd>' + TOUCH_KEY[action] + '</kbd>';
      const config = settings();
      return '<kbd>' + escape(config?.keyName(config.values.keys[action]) || '未設定') + '</kbd>';
    };
    // 說明文字的重點（秒數、次數、顏色目標、角度…）用黃色粗體；只改標籤外的文字
    const HL = /(\d+(?:\.\d+)?\s*(?:秒|顆|次|球|公尺|米|°|%|號位?)|[一二三五六]\s*(?:顆|次|個位置|處)|[黃藍紅綠金]色(?:圈|區域|區|線)?|[黃藍紅綠金](?:圈|區域|區|線)|發球線|六米|三米線|甜蜜點|完整轉一圈|落地進區)|(?:yellow|blue|gold|bright) (?:circles?|zone|bar)|end line|3 m line|[黄青金明]\S?色?い?(?:円|エリア|所)/g;
    function highlight(html) { return String(html).split(/(<[^>]+>)/).map((t, i) => i % 2 ? t : t.replace(HL, '<b class="vb-hl">$1</b>')).join(''); }
    function instruction() {
      if (!section) return '';
      const movement = ['w', 'a', 's', 'd'].map(key).join(' ');
      const texts = {
        move: [
          '點畫面鎖定滑鼠。',
          '用 '+movement+' 走進黃圈：發球線 → 六米 → 三米線，各站 1 秒。',
          '轉一圈 360°。',
          '看向黃圈，走進去站 1 秒。',
          '按住 '+key('shift')+' 衝刺，把體力跑光。',
          '在黃圈裡按住 '+key('crouch')+' 蹲 1 秒。',
          '按 '+key('p')+' 切換視角。'
        ],
        recv: [
          '走進球的落點圈（不用接）。',
          '接 2 顆球：一顆按住 '+key('v')+'，另一顆按住 '+key('sf')+' 上手接，球到時放開。',
          '教練扣球：按住 '+key('crouch')+' 再按 '+key('v')+'，接起 2 顆。',
          '按住 '+key('shift')+' ＋ '+key('v')+' 撲救 1 顆。'
        ],
        set: [],
        atk: [
          `球會停三次：按住左鍵往前跑、按 ${key(' ')} 跳、變金色放開。`,
          `不停了，看提示：按住左鍵往前跑、按 ${key(' ')} 跳、變金色放開。`,
          '沒有提示，自己跑、跳、扣。3 顆中 2 顆。',
          '起跳後空中按右鍵吊球。'
        ],
        serve: [   // 12-16 玩家回報教學沒教發球距離 → 第一步先教瞄準（轉頭＝方向、滾輪＝遠近），之後每一步藍圈換位置
          '拿著球，把落點圈移進藍圈：轉頭＝方向，滾輪＝遠近（先近、再遠）。',
          '點一下左鍵＝原地拋。球在空中時左右移滑鼠，把圓點移進藍色那段，再點左鍵打。',
          `按住左鍵過一半放開＝高拋，自己助跑按 ${key(' ')} 起跳，空中按住左鍵、放開＝跳發。`,
          `按住左鍵不到一半放開＝矮拋，按 ${key(' ')} 起跳，空中按住左鍵、放開＝跳飄。拋出後左右轉滑鼠還能轉線。`
        ],
        block: [
          `球會停三次：走到黃圈、他跳了按 ${key('b')}、手往球移。`,
          `不停了，看提示：走到黃圈、他一跳就按 ${key('b')}、手往球移。`
        ]
      };
      const touchTexts = {
        move: { 1: '用搖桿走進黃圈：發球線 → 六米 → 三米線，各站 1 秒。', 2: '右半邊拖曳手指，轉一圈 360°。', 4: '手指拖出搖桿圈外衝刺，把體力跑光。', 6: '按右上「視角」切換。' },
        recv: { 1: '接 2 顆球：一顆按住「接」（會自己跑過去），另一顆按住「舉」上手接，球到時放開。', 2: '教練扣球：按住「接」，接起 2 顆。', 3: '接一顆快落地的球：按「撲」往球那邊滑，或推著搖桿按。' },
        atk: { 0: '球會停三次：搖桿往前推、按住「扣球」跳、變金色放開。', 1: '不停了，看提示：跑、按住「扣球」跳、變金色放開。', 3: '點一下「扣」起跳，空中再點一下「扣」吊球。' },
        serve: { 0: '拿著球，右半邊左右拖＝方向、上下拖＝遠近，把落點圈移進藍圈（先近、再遠）。', 1: '點一下「扣」＝原地拋。球在空中時按住「扣」左右滑，把圓點移進藍色那段，放開打。', 2: '按住「扣」過一半放開＝高拋，會自動助跑起跳，空中按住「扣」、放開＝跳發。', 3: '按住「扣」不到一半放開＝矮拋，會自動起跳，空中按住「扣」、放開＝跳飄。拋出後按著「扣」左右滑還能轉線。' },
        block: { 0: '球會停三次：搖桿走到黃圈、他跳了按「攔」、按住「攔」往球滑。', 1: '不停了，看提示：走到黃圈、他一跳就按住「攔」、往球滑。' }
      };
      const goal = ['atk','serve'].includes(section.id) && !(section.id==='atk' && step<3) && !(section.id==='serve' && step===0) ? ' 打進對面藍區。' : section.id==='recv' && [1,2].includes(step) ? ' 傳進藍區。' : '';
      if(section.id==='set')return '<strong class="vb-tut-route">本球：'+route()[2]+(required()>1?'（'+(reps+1)+'／'+required()+'）':'')+'</strong>'+(neu()||old()?T(old()?oldS():set4()).replace('|',' '):T(routeHow()));
      if(spkHow())return T('按住「扣」'+spkHow()+'。3 顆中 2 顆。');
      if (touch() && touchTexts[section.id]?.[step]) return T(touchTexts[section.id][step]) + (goal && ' ' + T(goal.trim()));
      return T(texts[section.id]?.[step] || '') + (goal && ' ' + T(goal.trim()));
    }
    function view() {
      return { phase, section: section?.id || null, name: section?.name || '', step, count: section?.count || 0,
        instruction: instruction(), hint, reps, required:required(), fraction, target: target && { ...target }, failures, full,
        completed: [...seen], allDone: sections.every(s => saved.done[s.id]) };
    }
    function render() {
      options.changed?.(view());
      if(panel)panel.ownerDocument.body.classList.toggle('vb-tut-stamina',section?.id==='move' && step===4 && phase==='running');
      if(dots){dots.hidden=!['running','success'].includes(phase);dots.innerHTML=Array.from({length:required()},(_,i)=>'<i class="'+(i<reps?'done':'')+'"></i>').join('')+'<span class="vb-tut-count">'+reps+' / '+required()+(fraction>0 && phase==='running'?' · '+Math.round(fraction*100)+'%':'')+'</span>';}
      if (!panel) return;
      if(cue){   // 12-16 電腦版也閃大字
        const k=['running','success'].includes(phase)&&section?section.id+':'+step+':'+(section.id==='set'?reps:'')+':'+phase:'';
        if(k&&k!==cueKey){ if(phase==='running'){const [ic,t]=cueOf();showCue(t,ic);} else if(!skipped)showCue('做到了！','',1300,true); }
        if(!k&&setTip()){if(cueKey!=='tip')showCue('覺得難|可以到設定打開舉球輔助','',3800);cueKey='tip';}
        else {cueKey=k; if(!k&&cue.classList.contains('on')){clearTimeout(cueTimer);cue.className='vb-tut-cue';}}
      }
      { const act=touch()&&phase==='running'&&section?cueOf()[0]:''; for(const b of panel.ownerDocument.querySelectorAll('.vpad button[data-act]'))b.classList.toggle('tut-glow',!!act&&b.dataset.act===act); }
      panel.classList.toggle('vb-tut-mini',touch()&&['running','success'].includes(phase));
      menu.hidden = !['menu','lessons','setup','result','free','vsai','own'].includes(phase);
      panel.hidden = !['running', 'success', 'complete'].includes(phase);
      if (hud && phase !== 'drill') { hud.hidden = true; hudKey = ''; }
      // 12-19 練習面板改版（使用者「網頁感太重」）：背景球館不暗掉、剪影大圖卡、斜切色塊，跟大廳同一套
      const pic = n => `--pic:url('assets/img/practice/${n}.webp')`;   // 12-19 使用者「剪影不好看」→ 遊戲角色實拍（電腦對打時碰球那一格的特寫）
      const back = (act, t) => `<button type="button" class="pt-back" data-action="${act}"><i></i>${t}</button>`;
      const ptHead = (eye, t, extra = '') => `<header class="pt-head"><span class="pt-eye">${eye}</span><h2>${t}</h2>${extra}</header>`;
      const paint = (view, html) => { menu.dataset.view = view; if (html !== menuMarkup) { menu.innerHTML = html; menuMarkup = html; } };
      if (phase === 'drill') return;
      if (phase === 'own' && ownRes) {
        paint('own', back('freeMenu', '自由練習') + ptHead('RESULT', '自己發自己接')
          + `<div class="pt-res"><div class="pt-res-n"><b>${ownRes.recv}</b><small>／5<br>接起來</small></div><div class="pt-res-n"><b>${ownRes.block}</b><small>／5<br>攔死</small></div><div class="pt-res-x"><span><small>最快發球</small><b>${ownRes.km || '—'}</b><i>km/h</i></span><span><small>最快扣球</small><b>${ownRes.spk || '—'}</b><i>km/h</i></span></div></div>`
          + '<div class="pt-foot"><button type="button" class="pt-go" data-action="beginFree">再挑戰</button></div>');
        return;
      }
      if (phase === 'free') {
        const opts = (list, on, attr) => '<div class="pt-sets">' + list.map(([id, t, n = '']) => `<button type="button" data-${attr}="${id}" aria-pressed="${String(id) === String(on)}">${n ? `<b>${n}</b>` : ''}${t}</button>`).join('') + '</div>';
        const row = (t, html) => `<div class="pt-row"><span class="pt-lab">${t}</span>${html}</div>`;
        const gap = row('每球間隔', `<label class="pt-slide" style="--k:${(interval - 3) / 12}"><input type="range" name="gap" min="3" max="15" step="1" value="${interval}" aria-label="每球間隔"><b><span>${interval}</span><small>秒</small></b></label>`);   // 12-23 使用者「時間間隔不要用打字填入，用拉桿，才不會有網頁感」
        paint('free', back('open', '練習模式') + ptHead('FREE', '自由練習')
          + '<div class="pt-drills">' + Object.entries(FREE).map(([id, [label, img]]) => `<button type="button" class="pt-drill" data-free="${id}" aria-pressed="${id === freeK}" style="${pic(img)}"><span class="pt-pic"></span><b>${label}</b></button>`).join('') + '</div>'
          + '<div class="pt-opts">' + (freeK === 'atk' ? row('選一種球路', opts(Object.entries(sets).map(([id, t]) => { const [n, name] = t.split('｜'); return [id, name, n]; }), setType, 'set')) + gap
            : freeK === 'fset' ? gap
            : freeK === 'srecv' ? row('對面發球', opts(Object.entries(SRVS), srvK, 'srv')) + gap
            : freeK === 'serve' ? row('發到', opts([[0, '不指定'], ...[1, 2, 3, 4, 5, 6].map(n => [n, n + ' 號位'])], srvZone, 'zone')) : '') + '</div>'
          + '<div class="pt-foot"><button type="button" class="pt-go" data-action="beginFree">開始練習</button></div>');
        return;
      }
      if (phase === 'setup' || phase === 'result') {
        const DPIC = { atk: 'atk', set: 'set', block: 'block', defense: 'def' };
        loadBoard(phase === 'result' && result ? result.k : drill);
        if (phase === 'result' && result) {
          const [, goal, unit] = CHG[result.k], b = best(result.k);
          paint('result', '<div class="pt-chmain">' + back('setup', '挑戰模式') + ptHead('RESULT', drills[result.k] + '挑戰')
            + `<div class="pt-res"><div class="pt-res-n"><b>${result.score}</b><small>${unit}<br>${goal}</small>${result.record ? '<em>新紀錄</em>' : result.weekRecord ? '<em>本週最佳</em>' : ''}</div>`
            + `<p class="pt-res-sub"><span>最佳 <b>${b.all}</b></span><span>本週 <b>${b.week}</b></span>${result.rank ? `<span>${T(`本週第 <b>${result.rank}</b> 名`)}</span>` : ''}</p>`
            + (result.k === 'atk' ? `<div class="pt-res-x"><span><small>最快球速</small><b>${result.km || '—'}</b><i>km/h</i>${result.kmRec ? '<em>新紀錄</em>' : ''}<small class="pt-res-pb">最佳 ${b.km || '—'}</small></span><span><small>最高打點</small><b>${result.hh ? result.hh.toFixed(2) : '—'}</b><i>m</i>${result.hhRec ? '<em>新紀錄</em>' : ''}<small class="pt-res-pb">最佳 ${b.hh ? b.hh.toFixed(2) : '—'}</small></span></div>` : '') + '</div>'
            + '<div class="pt-foot"><button type="button" class="pt-go" data-action="beginDrill">再挑戰</button><button type="button" class="pt-link" data-action="setup">換項目</button></div></div>'
            + boardHtml(result.k));
          return;
        }
        paint('setup', '<div class="pt-chmain">' + back('open', '練習模式') + ptHead('CHALLENGE', '挑戰模式', '<span class="pt-min">60<small>秒</small></span>')
          + '<div class="pt-drills">' + Object.entries(drills).map(([id, label]) => { const b = best(id); return `<button type="button" class="pt-drill" data-drill="${id}" aria-pressed="${id === drill}" style="${pic(DPIC[id])}"><span class="pt-pic"></span>${b.all ? `<em class="pt-best">${b.all}</em>` : ''}<b>${label}<small>${CHG[id][1]}</small></b></button>`; }).join('') + '</div>'
          + `<p class="pt-hint">${drill==='set'&&touch()&&coach.pv?.set4?.()?'按住「舉球」往籃框滑，寫「高球」再放。':drillHints[drill]}</p>`
          + '<div class="pt-foot"><button type="button" class="pt-go" data-action="beginDrill">開始挑戰</button></div></div>'
          + boardHtml(drill));
        return;
      }
      if (phase === 'lessons') {
        const doneCount = sections.filter(s => saved.done[s.id]).length, first = sections.find(s => !saved.done[s.id]);
        const fullLabel = !doneCount ? '開始完整教學' : first ? `繼續：${first.name}` : '再走一次完整教學';
        paint('lessons', back('open', '練習模式')
          + ptHead('TUTORIAL', '新手教學', `<div class="pt-prog">${sections.map(s => `<i class="${saved.done[s.id] ? 'on' : ''}"></i>`).join('')}<span>${doneCount}/${sections.length}</span></div>`)
          + '<div class="pt-lessons">' + sections.map((s, i) => `<button type="button" class="pt-lesson${saved.done[s.id] ? ' done' : ''}" data-start="${s.id}" ${s.enabled ? '' : 'disabled'}><b>${String(i + 1).padStart(2, '0')}</b><span>${s.name}</span></button>`).join('') + `<button type="button" class="pt-lesson${oneDone() ? ' done' : ''}" data-action="one" style="grid-column:1/-1"><b>07</b><span>打一球</span></button></div>`   // 12-28 六段學完，連著打一次（13-z-one-rally.js）
          + `<div class="pt-foot"><button type="button" class="pt-go" data-action="full">${fullLabel}</button>${doneCount || Object.keys(saved.at).length ? '<button type="button" class="pt-link" data-action="reset">重設進度</button>' : ''}</div>`);
        return;
      }
      if (phase === 'vsai') {
        paint('vsai', back('open', '練習模式') + ptHead('VS AI', '跟電腦打')
          + '<div class="pt-lessons">' + ['新手', '球友', '高手', '校隊', '企聯'].map((t, i) => `<button type="button" class="pt-lesson" data-lv="${i + 1}"><b>${i + 1}</b><span>${t}</span></button>`).join('') + '</div>'
          + '<p class="pt-hint">2 對 2，不算戰績</p>');
        return;
      }
      if (phase === 'menu') {
        const doneCount = sections.filter(s => saved.done[s.id]).length;
        const card = (act, tone, img, t, sub, badge = '') => `<button type="button" class="pt-card pt-${tone}" data-action="${act}" style="${pic(img)}"><span class="pt-pic"></span>${badge}<span class="pt-tx"><b>${t}</b><small>${sub}</small></span></button>`;
        paint('menu', back('exit', '回大廳') + ptHead('PRACTICE', '練習模式')
          + '<div class="pt-cards">'
          + card('lessons', 'clay', 'tut', '新手教學', '六段基本操作', `<em class="pt-badge">${doneCount}/${sections.length}</em>`)
          + card('freeMenu', 'teal', 'free', '自由練習', '固定球路、舉球、接發球、發球')
          + (root.VBGuest?.blocked('challenge') ? card('setup', 'blue', 'drill', '挑戰模式', root.VBGuest.LOCK_TEXT, `<em class="pt-badge">${root.VBGuest.LOCK_ICON}</em>`) : card('setup', 'blue', 'drill', '挑戰模式', '一分鐘挑戰・排行榜'))   // 12-24 訪客鎖住：成績要寫排行榜
          + (root.VBClassStage ? card('classroom', 'sun', 'class', '排球小教室', '輪轉、防守、球路、規則') : '')   // 12-23 使用者「做一個排球小教室」：場景在 13-z-classroom.js、畫面在 js/classroom.js
          + card('vsai', 'clay', 'block', '跟電腦打', '2 對 2，選強度')   // 12-26 使用者「練習模式少了一個」：大廳有、這裡沒有
          + '</div>');
        return;
      }
      const next = sections[sections.indexOf(section) + 1];
      const body = phase === 'complete'
        ? full && next?.enabled
          ? `<p>${passed ? '這段完成！馬上進入下一段：' : '這段有略過，還不算會。下一段：'}${next.name}</p><button data-action="next">現在就開始</button> <button data-action="stop">離開教學</button>`
          : `<p>${passed ? '這段完成！' : '這段有略過，還不算會。'}${view().allDone ? '六個動作都會了，最後連起來打一球。' : ''}</p>${view().allDone ? '<button data-action="one">打一球</button>' : ''}${!full && next?.enabled ? `<button data-start="${next.id}">下一段</button>` : ''} <button data-action="open">回選單</button> <button data-action="stop">自由練習</button>`
        : `<p>${highlight(instruction())}</p><p role="status">${phase === 'success' ? skipped ? '已略過這步' : '做到了！' + (section?.id === 'block' ? ' ' + T(hint) : '') : T(hint)}</p>${touch()?'<button data-action="cue">提示</button> ':''}<button data-action="skip">略過這步</button> <button data-action="stop">離開教學</button>`;
      const tip = setTip() ? '<p>覺得難，可以到設定打開舉球輔助。</p>' : '';
      const head = full && section ? `新手教學 第 ${sections.indexOf(section) + 1}／${sections.length} 段・` : '';
      const markup = `<strong>${head}${T(section?.name || '')} ${step + 1}／${section?.count || 0}</strong>${tip}${body}`;
      panel.dataset.phase = phase;
      if (markup !== lastMarkup) { panel.innerHTML = markup; lastMarkup = markup; }
    }
    function enter() {
      phase = 'running'; since = now(); previous = null; turn = 0; crouchTime = 0; wasNeu = how();
      misses = 0; seen = new Set(); failures = 0; dived = false; hint = ''; skipped = false;
      reps=0;fraction=0;holdTime=0;turnMin=0;turnMax=0;looked=false;sprintSeen=false;repeatAt=0;
      if (touchSkip()) { advance(); return; }
      target = coach.step?.(section.id, step, snapshot) || null;
      if (section.id === 'set') coach.route?.(route());   // 空中黃圈＋示範球路
      coach.demo?.(section.id, step);   // 12-09：示範員先做一次
      saved.at[section.id] = step; persist(); render();
    }
    function start(id) {
      const chosen = sections.find(s => s.id === id && s.enabled);
      if (!chosen) return false;
      stop();
      if (coach.start?.(id) === false) return false;
      section = chosen; step = saved.done[id] ? 0 : Math.min(saved.at[id] || 0, chosen.count - 1);
      enter(); return true;
    }
    function startOne(id) { full = false; return start(id); }   // 單獨練一段
    function startFull() {   // 新手教學：從第一段還沒做完的開始（都做完就從頭），一段做完自動接下一段
      const first = sections.find(s => s.enabled && !saved.done[s.id]) || sections[0];
      full = true; if (!start(first.id)) full = false;
    }
    function nextSection() {
      const next = sections[sections.indexOf(section) + 1];
      if (full && next) start(next.id);
    }
    function quit() { full = false; stop(); }
    function stop() {
      clearTimeout(nextTimer); coach.stop?.(); section = null; phase = 'closed'; target = null; previous = null; snapshot = null; render();
    }
    let quick = {};   // 直接進某一項練習（go）；下面 mount 組好選單才填，沒填到就開練習選單
    function open() { full = false; stop(); phase = 'menu'; coach.release?.(); render(); }
    function reset() { stop(); persist(); saved = empty(); persist(); open(); }
    function missHint() {   // 每段自己的失敗提示（按鍵照玩家設定）
      const id = section?.id;
      if (id === 'recv') return step === 3 ? touch() ? '球快掉到地上時才按「撲」，太早撲會撲空。' : `球快掉到地上時才按住 ${key('shift')} 再按 ${key('v')} 撲過去，太早撲會撲空。` : (touch() && step >= 1 ? '按住接球會自己跑過去，跑到了等球亮起來再放開。' : '等球靠近身體、亮起來再按，先看落點站好。');   // 12-22 接球輔助（比賽核心 95913dd：按住接球才自動跑，12-24 起手機一律開、固定 5 公尺；12-22 電腦版拿掉輔助，只手機提示）
      if (id === 'set' && neu()) return '放開以後不用再按，球到手上會自己舉出去。';
      if (id === 'set') return '照「'+(route()?.[2]||'')+'」的方向看過去，力道條到亮色區塊、球到手上時放開 '+key('sf')+'／'+key('oh')+'。';
      if (id === 'atk') return '等球掉到頭頂前上方再起跳，起跳後再按左鍵。';
      if (id === 'block') return `他一跳就按 ${key('b')}，手往球移。`;
      if (id === 'serve') return '拿著球再按，發完等下一顆球回到手上。';
      return '再試一次。';
    }
    function succeed(skip = false) {
      if (phase !== 'running') return;
      if(!skip && coach.deferSuccess?.(()=>succeed()))return;
      if (!(section?.id === 'block' && /攔網成功/.test(hint))) hint = '';   // 做到了：清掉舊的失敗提示（攔網保留成功的那句）
      if(!skip){
        if(repeatAt)return;
        reps++;fraction=1;coach.progress?.(1);coach.roundComplete?.();
        if(reps<required()){repeatAt=now()+850;hint='完成第 '+reps+' 次，準備下一次。';render();return;}
      }
      skipped = skip; if (skip) saved.sk[section.id] = true; phase = 'success'; successAt = now(); coach.pause?.(); render();
    }
    function advance() {
      saved.at[section.id] = step + 1;
      if (step + 1 === section.count) {
        const all = !saved.sk[section.id]; delete saved.sk[section.id]; if (all) saved.done[section.id] = true; else saved.at[section.id] = 0;   // 有略過：不算學會，下次從頭練這段（以前學會的照算）
        passed = all; phase = 'complete'; coach.stop?.(); persist();
        const next = sections[sections.indexOf(section) + 1];
        if (full && next?.enabled) { clearTimeout(nextTimer); nextTimer = setTimeout(() => { if (phase === 'complete' && full) nextSection(); }, setTip() ? 4000 : 2500); }   // 新手教學：2.5 秒後自動進下一段（滑鼠不放開，接著練）
        else coach.release?.();
        render();
      } else { step++; enter(); }
    }
    function emit(name, data = {}) {
      if (phase !== 'running' || repeatAt) return;
      if (name === 'recvMiss' || name === 'whiff' || name === 'feedMiss') {
        if (name !== 'whiff') failures++;
        hint = data.reason || missHint();

      }
      if (section.id === 'recv') {
        if (name === 'dive') dived = true;
        // 12-19 使用者：玩家說「接球沒有高手可以用」（教學只用 V 接兩顆也過，很多人沒試過 Q）→ 兩顆要一顆 V、一顆 Q 上手接
        if (name === 'recv' && step === 1) { const k = data.overhead ? 'q' : 'v'; if (reps === 0) recvFirst = k; if (reps === 0 || k !== recvFirst) succeed(); else hint = k === 'q' ? '這顆換按住 ' + key('v') + ' 接球' : '這顆換按住 ' + key('sf') + ' 上手接'; }
        else if (name === 'recv' && (step === 2 && data.crouch || step === 3 && dived && data.dive)) succeed();
      }
      if (section.id === 'set' && name === 'set') {
        const wanted=route(),mine=neu()?coach.pv.setDid?.():null;
        // 2026-12-02 使用者：中間快攻舉進去了沒算——快攻只看號位（2 號、不是 3 號位高球），球種代號不一定是 wheelQuick
        const hit=w=>w && data.n===w[0];   /* 12-16 只剩前排三個號位：舉到那個號位就算（高球、平球、快攻都算） */   /* 12-09 使用者：舉進圈了但抬頭角度不同（平／高）就不算 → 電腦也只看號位 */
        if(mine?did(mine):hit(wanted))succeed();
        else if(mine){ hint=set4().replace('|','　'); const [ic,t]=cueOf(); showCue(t,ic); }
        else { hint='這顆要舉到「'+(wanted?.[2]||'')+'」，請照提示再試一次。'; if(neu()){ const [ic,t]=cueOf(); showCue(t,ic); } }   /* 手機看不到這行字：舉錯地方就把大字再秀一次 */
      }
      if (section.id === 'atk') {
        if (name === 'whiff' && step === 3) hint = '等球發亮、掉到身前上方再放開左鍵，太早揮會打不到。';
        // 12-27 前三步＝助跑扣球（自己跑、自己跳、自己放開，13-z-spike-teach.js 判好才送 spike）；第三步 3 顆中 2 顆：做到一顆後連兩顆沒做到就重算
        if (step < 3 && name === 'spike') { misses = 0; succeed(); }
        else if (step < 3 && name === 'spikeMiss') { hint = data.reason || ''; if (++misses >= 2) reps = 0; }
        if (name === 'atk' && step === 3 && data.tip) succeed();
      }
      if (section.id === 'serve' && (step === 0 ? name === 'aim' : name === 'serve' && [null, ['std', 'float'], ['jump'], ['jfloat']][step].includes(data.type))) succeed();   // 12-16：①瞄準 ②站著打（原地拋或高拋都算）③跳發 ④跳飄
      if (section.id === 'block') {   // 12-28 自己走到、他跳才跳、手移過去（13-z-block-teach.js 判好才送）；第二步 3 顆中 2 顆
        if (name === 'block') { misses = 0; hint = '攔網成功！'; succeed(); }
        else if (name === 'blockMiss') { hint = data.reason || ''; if (++misses >= 2) reps = 0; }
      }
      render();
    }
    function frame(state) {
      if (phase === 'running' && section?.id === 'set' && how() !== wasNeu) { enter(); return; }   // 上課中換舉球輔助：這一步照新選的重教
      if (phase === 'drill') { coach.frame(); if (freeRun) freeTick(); else chTick(); return; }
      snapshot = state;
      if (phase === 'success') { if (now() - successAt >= (skipped ? 800 : 1800)) advance(); return; }   // 做到了：停 1.8 秒讓球飛完、看清楚結果再換下一步（按跳過不用等）
      if (phase !== 'running') return;
      if(state.focused===false){holdTime=0;fraction=0;previous=null;coach.progress?.(0);render();return;}
      if(repeatAt){
        if(now()<repeatAt){previous={...state,time:now()};return;}
        repeatAt=0;fraction=0;holdTime=0;turn=0;turnMin=0;turnMax=0;looked=false;sprintSeen=false;seen.clear();dived=false;hint='';
        target=coach.repeat?.(section.id,step,reps) || target;coach.progress?.(0);previous=null;
        if(section.id==='set')coach.route?.(route());
      }
      coach.frame?.(state);
      const dt = previous ? Math.max(0, Math.min(0.1, (now() - previous.time) / 1000)) : 0;
      if (section.id === 'move') {
        const inCircle=target && Math.hypot(state.x-target.x,state.z-target.z)<=.8;
        if(step===0 && state.locked)succeed();
        if(step===2){
          if(previous)turn+=Math.atan2(Math.sin(state.yaw-previous.yaw),Math.cos(state.yaw-previous.yaw));
          turnMin=Math.min(turnMin,turn);turnMax=Math.max(turnMax,turn);fraction=Math.min(1,(turnMax-turnMin)/(Math.PI*2));
          if(fraction>=1-1e-6)succeed();
        }
        if([1,3,5].includes(step)){
          if(step===3 && target && !inCircle){const bearing=Math.atan2(-(target.x-state.x),-(target.z-state.z));if(Math.abs(Math.atan2(Math.sin(bearing-state.yaw),Math.cos(bearing-state.yaw)))<.3)looked=true;}
          const valid=inCircle && (step!==5 || state.crouch) && (step!==3 || looked);
          holdTime=valid?holdTime+dt:0;fraction=Math.min(1,holdTime/1);
          hint=valid?'持續 '+holdTime.toFixed(1)+' / 1.0 秒':step===5?'走入圈內並按住蹲下，放開就重新計時。':step===3&&!looked?'先轉頭看向目標圈。':'走進圈內停留，離開會重新計時。';
          if(holdTime>=1-1e-6)succeed();
        }
        if(step===4){sprintSeen=sprintSeen||state.sprint;fraction=Math.max(0,Math.min(1,1-(state.stamina??1)));hint='體力 '+Math.round((state.stamina??1)*100)+'% · 持續衝刺直到耗盡';if(sprintSeen && state.stamina<=0)succeed();}
        if(step===6 && previous && state.tp!==previous.tp)succeed();
        coach.progress?.(fraction);
      }
      if (section.id === 'recv' && step === 0 && state.incoming && Math.hypot(state.x - state.incoming.x, state.z - state.incoming.z) <= 0.8) succeed();
      if (now() - since > 12000 && !hint) hint = '可以再試一次，或放開滑鼠後按「略過這步」。';
      previous = { ...state, time: now() }; render();
    }
    function mount(document) {
      if (panel) return;
      const style = document.createElement('style');
      style.textContent = '.vb-tut-panel,.vb-tut-menu{position:fixed;z-index:150;background:#172431;color:#fff;border:1px solid #7b8e9c;border-radius:12px;padding:16px;box-shadow:0 8px 30px #0006;font:15px/1.5 sans-serif}.vb-tut-menu{top:50%;left:50%;transform:translate(-50%,-50%);width:min(780px,calc(100vw - 48px));box-sizing:border-box;padding:24px 26px;box-shadow:0 0 0 100vmax #0007,0 12px 40px #000a}.vb-tut-menu h2{margin:0;font-size:24px}.vb-tut-lead{margin:4px 0 16px;color:#b7c6d3}.vb-tut-cards{display:grid;grid-template-columns:1fr 1fr;gap:16px}.vb-tut-card{background:#1f3142;border:1px solid #3b5368;border-radius:12px;padding:16px 18px;display:flex;flex-direction:column}.vb-tut-card h3{margin:0 0 6px;font-size:20px}.vb-tut-card p{margin:0 0 12px;color:#d6e0e8}.vb-tut-main{border-color:#f2b705;background:#2a3424}.vb-tut-menu .vb-tut-big{display:block;width:100%;margin:4px 0 12px;padding:12px;border:0;border-radius:10px;background:#30a46c;color:#fff;font-size:17px;font-weight:700}.vb-tut-main .vb-tut-big{background:#f2b705;color:#1b2638;margin-top:auto}.vb-tut-sub{font-size:13px;color:#9fb3c4!important;margin-bottom:6px!important}.vb-tut-chips{display:flex;flex-wrap:wrap;gap:6px}.vb-tut-menu .vb-tut-chips button{margin:0;padding:6px 10px;border-radius:999px;border:1px solid #5d7a92;background:#26394b;color:#fff}.vb-tut-menu .vb-tut-link{margin:14px 0 0;padding:0;border:0;background:none;color:#8fb3d0;text-decoration:underline;font-size:13px}.vb-tut-panel[data-phase=success]{background:#172431}.vb-tut-panel kbd{border:1px solid #93a7ba;border-radius:4px;padding:1px 5px}.vb-tut-panel button,.vb-tut-menu button{cursor:pointer;margin:3px;padding:5px 9px}.vb-tut-entry{position:fixed;right:20px;bottom:22px;z-index:149}.vb-tut-menu[hidden],.vb-tut-panel[hidden]{display:none}';
      style.textContent += '.vb-tut-menu{width:min(1000px,calc(100vw - 32px));max-height:92dvh;overflow:auto}.vb-tut-menu:has(select){width:min(460px,calc(100vw - 32px))}.vb-tut-menu label{display:block;margin:16px 0}.vb-tut-menu select,.vb-tut-menu input{font:inherit;padding:5px}.vb-tut-menu input{width:70px}.vb-tut-cards{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:720px){.vb-tut-cards{grid-template-columns:1fr}}';
      style.textContent += '.vb-tut-card .vb-tut-big{margin:auto 0 0}.vb-tut-menu:has(.vb-tut-chips){width:min(480px,calc(100vw - 32px))}.vb-tut-chips{margin:8px 0 16px}';
      style.textContent += `
        .vb-tut-panel {
          /* 放在畫面左側中段：人物和球會在畫面中間，左側中段大多是牆和地板，不擋接球；左下角留給按鍵面板 */
          top: 30vh;
          left: max(16px, env(safe-area-inset-left));
          box-sizing: border-box;
          width: min(440px, calc(100vw - 32px));
          max-height: calc(70vh - 290px);
          min-height: 0;
          overflow: auto;
          padding: 14px 18px;
          border-radius: 10px;
          background: #172431e8;
          font-size: 19px;
          line-height: 1.55;
        }
        .vb-tut-panel > strong { font-size: 17px; color: #b7c6d3; }
        .vb-tut-panel p { margin: 6px 0 8px; }
        .vb-tut-panel button { margin: 0; padding: 5px 10px; font-size: 15px; }
        .vb-tut-panel .vb-hl, .vb-tut-panel kbd { color: #ffd44b; font-weight: 800; }
        @media (max-height: 760px) { .vb-tut-panel { top: 12vh; max-height: calc(88vh - 290px); } }
      `;
      style.textContent+='.vb-tut-progress{position:fixed;top:auto;bottom:calc(100px + env(safe-area-inset-bottom,0px) + 48px);left:50%;transform:translateX(-50%);z-index:151;display:flex;align-items:center;gap:10px;padding:0;background:transparent;border-radius:0;color:#fff;font:13px sans-serif;pointer-events:none}.vb-tut-progress[hidden]{display:none}.vb-tut-progress i{width:15px;height:15px;border:2px solid #f5cd4f;border-radius:50%;background:#263646}.vb-tut-progress i.done{background:#45d58a;border-color:#78f5b4}.vb-tut-progress .vb-tut-count{font:400 clamp(24px,3vw,38px)/1 Anton,"Noto Sans TC",sans-serif;color:#fff1d2;letter-spacing:.03em;text-shadow:2px 2px 0 #d65b3d,4px 4px 0 #102345;white-space:nowrap}@media(pointer:coarse){.vb-tut-progress{bottom:calc(max(12px,env(safe-area-inset-bottom,0px)) + 38px)}.vb-tut-progress .vb-tut-count{font-size:25px}}';
      style.textContent+='.vb-tut-exit{display:none}';   // 只有手機顯示（src/gym/style.css 的 body.touch-ui）
      style.textContent+='.vb-tut-route{display:block;font-size:21px;color:#ffdc68;padding:8px 0}.vb-tut-stamina .sta{width:min(560px,70vw);height:32px;bottom:100px}.vb-tut-stamina .sta b{font-size:19px}';
      style.textContent += `
        .pt-menu { position: fixed; inset: 0; z-index: 150; box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; padding: 24px 56px 44px; overflow: auto; color: #FFF4DF; font: 500 15px/1.45 'Noto Sans TC', system-ui, sans-serif;
          background: radial-gradient(rgba(255,244,223,.07) 1.3px, transparent 1.7px) 0 0 / 11px 11px, linear-gradient(90deg, rgba(11,27,58,.8), rgba(11,27,58,.42) 48%, rgba(11,27,58,.1)); }
        .pt-menu[hidden] { display: none; }
        .pt-menu button { font: inherit; color: inherit; cursor: pointer; border: 0; margin: 0; }
        .pt-menu button:disabled { cursor: default; opacity: .4; }
        .pt-back { display: flex; align-items: center; gap: 9px; padding: 8px 22px 8px 14px; background: rgba(16,23,35,.75); font-weight: 800 !important; font-size: 14px !important; clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }
        .pt-back i { width: 8px; height: 8px; border: solid currentColor; border-width: 0 0 2.5px 2.5px; transform: rotate(45deg); }
        .pt-back:hover { background: #D8583A; }
        .pt-head { margin-top: auto; }
        .pt-eye { display: inline-block; padding: 3px 13px; background: #1E9489; font: 400 13px/1.25 Anton, sans-serif; letter-spacing: .24em; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
        .pt-head h2 { margin: 6px 0 0; font: 900 58px/1.05 'Noto Sans TC', sans-serif; letter-spacing: .04em; text-shadow: 4px 4px 0 #D8583A, 7px 7px 0 #101723; }
        .pt-card, .pt-drill { position: relative; overflow: hidden; text-align: left; background: radial-gradient(rgba(255,244,223,.13) 1.4px, transparent 1.8px) 0 0 / 12px 12px, var(--bg, rgba(16,23,35,.75)); transition: transform .15s, filter .15s; }
        .pt-card::before, .pt-drill::before { content: ''; position: absolute; z-index: 2; inset: 0; border: 4px solid #FFB81C; clip-path: inherit; opacity: 0; transition: opacity .15s; pointer-events: none; }
        .pt-card::after, .pt-drill::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(16,23,35,0) 40%, rgba(16,23,35,.9)); box-shadow: inset 0 -6px 0 var(--tone, #FFB81C); }
        .pt-clay { --tone: #D8583A; } .pt-teal { --tone: #1E9489; } .pt-blue { --tone: #2D55D0; }
        .pt-pic { position: absolute; inset: 0; background: var(--pic) center / cover no-repeat; transition: transform .25s; }
        .pt-card:hover .pt-pic, .pt-drill:hover .pt-pic { transform: scale(1.05); }
        .pt-cards { display: flex; gap: 18px; width: 100%; }
        .pt-card.pt-sun { --bg: rgba(255,184,28,.82); --tone: #FFB81C; }
        .pt-card { flex: 0 1 300px; min-width: 0; height: min(46vh, 400px); clip-path: polygon(22px 0, 100% 0, calc(100% - 22px) 100%, 0 100%); }
        .pt-clay { --bg: linear-gradient(160deg, #E36C48, #B4402A); }
        .pt-teal { --bg: linear-gradient(160deg, #27A89A, #12695F); }
        .pt-blue { --bg: linear-gradient(160deg, #2D55D0, #152C80); }
        .pt-tx { position: absolute; z-index: 1; left: 34px; right: 22px; bottom: 18px; display: grid; gap: 10px; }   /* 12-26 五張比較窄：小字變兩行時把標題往上推，不會疊在一起 */
        .pt-card b { font: 900 min(38px, 2.35vw)/1 'Noto Sans TC', sans-serif; letter-spacing: .02em; text-shadow: 3px 3px 0 #101723; }
        .pt-card small { font-weight: 700; font-size: 14px; opacity: .92; }
        .pt-badge { position: absolute; z-index: 1; left: 32px; top: 18px; padding: 5px 14px; background: #FFB81C; color: #101723; font: 400 20px/1 Anton, sans-serif; font-style: normal; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
        .pt-card:hover, .pt-card:focus-visible { transform: translateY(-6px); filter: brightness(1.08); outline: none; }
        .pt-card:hover::before, .pt-card:focus-visible::before, .pt-drill:hover::before, .pt-drill[aria-pressed=true]::before { opacity: 1; }
        .pt-prog { display: flex; align-items: center; gap: 6px; margin-top: 14px; }
        .pt-prog i { width: 34px; height: 8px; background: rgba(255,244,223,.25); transform: skewX(-24deg); }
        .pt-prog i.on { background: #FFB81C; }
        .pt-prog span { margin-left: 10px; font: 400 20px/1 Anton, sans-serif; }
        .pt-lessons { display: grid; grid-template-columns: repeat(3, 270px); gap: 14px; }
        .pt-lesson { position: relative; height: 112px; padding: 0 20px 0 28px; display: flex; align-items: center; gap: 14px; text-align: left; background: rgba(16,23,35,.75); clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); transition: background .15s; }
        .pt-lesson b { font: 400 48px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-lesson span { font-weight: 900; font-size: 23px; }
        .pt-lesson.done { background: linear-gradient(120deg, #1E9489, #14736B); }
        .pt-lesson.done b { color: #FFF4DF; }
        .pt-lesson.done::after { content: ''; position: absolute; right: 28px; top: 16px; width: 8px; height: 15px; border: solid #FFF4DF; border-width: 0 3px 3px 0; transform: rotate(45deg); }
        .pt-lesson:not(:disabled):hover { background: #D8583A; }
        .pt-foot { display: flex; align-items: center; gap: 22px; margin-top: 4px; }
        .pt-go { padding: 16px 56px 16px 48px; background: #FFB81C !important; color: #101723 !important; font: 900 22px/1 'Noto Sans TC', sans-serif !important; letter-spacing: .12em; clip-path: polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%); box-shadow: inset 0 -5px 0 rgba(16,23,35,.2); }
        .pt-go:hover { background: #FFC94A !important; }
        .pt-link { background: none; font-size: 13px !important; opacity: .7; text-decoration: underline; }
        .pt-opts { display: flex; flex-direction: column; gap: 12px; min-height: 112px; }
        .pt-row { display: flex; align-items: center; gap: 16px; }
        .pt-lab { flex: none; min-width: 80px; font-weight: 900; font-size: 15px; color: #FFB81C; text-shadow: 0 1px 3px #0009; }
        .pt-sets { display: flex; flex-wrap: wrap; gap: 8px; max-width: 1200px; }
        .pt-sets button { display: flex; align-items: center; gap: 6px; padding: 9px 18px 9px 14px; background: rgba(16,23,35,.8); font-weight: 700 !important; font-size: 15px !important; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
        .pt-sets b { font: 400 17px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-sets button:hover { background: rgba(216,88,58,.9); }
        .pt-sets [aria-pressed=true], .pt-sets [aria-pressed=true]:hover { background: #FFF4DF; color: #101723; }
        .pt-sets [aria-pressed=true] b { color: #D8583A; }
        .pt-slide { display: flex; align-items: center; gap: 20px; }
        .pt-slide input { -webkit-appearance: none; appearance: none; width: clamp(240px, 30vw, 460px); height: 48px; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; touch-action: none; }
        .pt-slide input::-webkit-slider-runnable-track { height: 14px; background: linear-gradient(#FFB81C, #FFB81C) 0 0 / calc(var(--k) * 100%) 100% no-repeat, rgba(16,23,35,.85); clip-path: none; transform: skewX(-20deg); }
        .pt-slide input::-moz-range-track { height: 14px; background: linear-gradient(#FFB81C, #FFB81C) 0 0 / calc(var(--k) * 100%) 100% no-repeat, rgba(16,23,35,.85); transform: skewX(-20deg); }
        .pt-slide input::-webkit-slider-thumb { -webkit-appearance: none; width: 26px; height: 42px; margin-top: -14px; border: 3px solid #101723; border-radius: 3px; background: #FFF4DF; }
        .pt-slide input::-moz-range-thumb { width: 22px; height: 38px; border: 3px solid #101723; border-radius: 3px; background: #FFF4DF; }
        .pt-slide input:focus-visible { outline: 3px solid #FFB81C; outline-offset: 2px; }
        .pt-slide b { min-width: 74px; font: 400 32px/1 Anton, sans-serif; } .pt-slide small { margin-left: 5px; font: 700 14px 'Noto Sans TC', sans-serif; }
        .pt-drills { display: flex; gap: 14px; }
        .pt-drill { flex: 0 0 170px; height: 188px; clip-path: polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%); }
        .pt-drill .pt-pic { filter: grayscale(.7) brightness(.7); }
        .pt-drill b { position: absolute; z-index: 1; left: 0; right: 0; bottom: 12px; text-align: center; font: 900 24px/1 'Noto Sans TC', sans-serif; text-shadow: 2px 2px 0 #101723; }
        .pt-drill:hover .pt-pic { filter: grayscale(.3) brightness(.85); }
        .pt-drill[aria-pressed=true] { --bg: linear-gradient(160deg, #2D55D0, #152C80); }
        .pt-drill[aria-pressed=true] .pt-pic { filter: none; }
        .pt-hint { margin: 0; max-width: 760px; font-size: 15px; color: rgba(255,244,223,.86); text-shadow: 0 1px 3px #0009; }
        .pt-drill { flex-basis: 196px; height: 216px; }
        .pt-drill b small { display: block; margin-top: 5px; font: 800 13px/1 'Noto Sans TC', sans-serif; letter-spacing: .04em; color: #FFB81C; }
        .pt-best { position: absolute; z-index: 1; right: 22px; top: 12px; padding: 3px 12px; background: #FFB81C; color: #101723; font: 400 20px/1 Anton, sans-serif; font-style: normal; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
        .pt-head:has(.pt-min) { display: grid; grid-template-columns: auto auto; justify-content: start; align-items: end; column-gap: 18px; }
        .pt-head:has(.pt-min) .pt-eye { grid-column: 1 / -1; justify-self: start; }
        .pt-min { margin-bottom: 8px; padding: 4px 16px; background: #D8583A; font: 400 30px/1 Anton, sans-serif; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
        .pt-min small { margin-left: 3px; font: 900 14px 'Noto Sans TC', sans-serif; }
        .pt-board { width: min(520px, 100%); background: rgba(16,23,35,.72); clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%); padding: 10px 26px 12px 22px; box-sizing: border-box; }
        /* 12-20 使用者「專項排行榜不要放在中間下面／放在左右就可以顯示完整的」：挑戰選單、挑戰結果改成兩欄——左邊卡片／成績＋按鈕，右邊排行榜一整欄（前 10 名＋自己） */
        .pt-menu[data-view="setup"]:not([hidden]), .pt-menu[data-view="result"]:not([hidden]) { display: grid !important; grid-template-columns: minmax(0, 1fr) clamp(230px, 27vw, 380px); column-gap: clamp(14px, 3vw, 48px); align-items: center; }
        .pt-chmain { display: flex; flex-direction: column; align-items: inherit; gap: inherit; min-width: 0; }
        .pt-menu[data-view="setup"] .pt-board, .pt-menu[data-view="result"] .pt-board { width: auto !important; align-self: center; max-height: calc(100% - 64px); overflow-y: auto; clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); padding-top: 12px; padding-bottom: 14px; }
        .pt-chmain > .pt-back { align-self: flex-start; }
        /* 12-20 使用者手機截圖：兩欄後左邊放不下四張固定寬的卡片，第四張「接球」跑到排行榜底下被蓋住 → 卡片在左欄裡等寬縮到放得下（不超過原本大小） */
        .pt-menu[data-view="setup"] .pt-drills { width: 100%; max-width: 100%; justify-content: center; }
        .pt-menu[data-view="setup"] .pt-drill { flex-shrink: 1; min-width: 0; }
        .pt-menu[data-view="free"] .pt-drills { width: 100%; } .pt-menu[data-view="free"] .pt-drill { flex-shrink: 1; min-width: 0; } .pt-menu[data-view="free"] .pt-drill b { padding: 0 clamp(14px, 1.7vw, 26px); text-wrap: balance; }   /* 12-29 多一張「自己發自己接」：放不下就等寬縮小，長的名字分兩行 */
        @media (min-height: 561px) {   /* 電腦：右邊排行榜字放大 */
          .pt-menu[data-view="setup"] .pt-bhead span, .pt-menu[data-view="result"] .pt-bhead span { font-size: 19px; }
          .pt-menu[data-view="setup"] .pt-board li, .pt-menu[data-view="result"] .pt-board li { padding: 6px 0; font-size: 17px; }
          .pt-menu[data-view="setup"] .pt-board li b, .pt-menu[data-view="result"] .pt-board li b { font-size: 22px; width: 36px; }
          .pt-menu[data-view="setup"] .pt-board li em, .pt-menu[data-view="result"] .pt-board li em { font-size: 24px; }
        }
        .pt-bhead { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
        .pt-bhead span { margin-right: auto; font-weight: 900; font-size: 15px; color: #FFB81C; letter-spacing: .1em; }
        .pt-bhead button { padding: 3px 14px; background: rgba(255,244,223,.12); font-weight: 800 !important; font-size: 13px !important; clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%); }
        .pt-bhead button[aria-pressed=true] { background: #FFF4DF; color: #101723; }
        .pt-board ol { margin: 0; padding: 0; list-style: none; }
        .pt-board li { display: flex; align-items: center; gap: 12px; padding: 3px 0; border-top: 1px solid rgba(255,244,223,.1); }
        .pt-board li b { width: 30px; font: 400 18px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-board li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
        .pt-board li em { font: 400 20px/1 Anton, sans-serif; font-style: normal; }
        .pt-board li.me { background: linear-gradient(90deg, rgba(30,148,137,.6), transparent); }
        .pt-bnote, .pt-bempty span { margin: 4px 0; font-size: 13px; opacity: .7; }
        .pt-res { display: flex; flex-direction: column; gap: 8px; }
        .pt-res-n { display: flex; align-items: flex-end; gap: 16px; }
        .pt-res-n b { font: 400 150px/.85 Anton, sans-serif; color: #FFB81C; text-shadow: 6px 6px 0 #D8583A, 10px 10px 0 #101723; }
        .pt-res-n small { padding-bottom: 8px; font-weight: 900; font-size: 20px; line-height: 1.3; }
        .pt-res-n em { align-self: flex-start; margin-top: 10px; padding: 5px 16px; background: #D8583A; font: 900 18px/1 'Noto Sans TC', sans-serif; font-style: normal; letter-spacing: .1em; clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%); animation: ptPop .5s cubic-bezier(.3,1.6,.5,1); }
        @keyframes ptPop { from { transform: scale(.4); opacity: 0; } }
        .pt-res-sub { display: flex; gap: 22px; margin: 0; font-weight: 800; font-size: 15px; }
        .pt-res-x { display: flex; gap: 12px; } .pt-res-x > span { position: relative; display: grid; grid-template-columns: auto auto; align-items: end; column-gap: 6px; padding: 8px 26px 8px 20px; background: rgba(16,23,35,.72); clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }
        .pt-res-x small { grid-column: 1 / -1; font-weight: 800; font-size: 12px; color: #FFB81C; } .pt-res-x b { font: 400 40px/1 Anton, sans-serif; } .pt-res-x i { font: 900 14px/1.6 'Noto Sans TC', sans-serif; font-style: normal; }
        .pt-res-x em { position: absolute; right: 18px; top: 8px; padding: 2px 8px; background: #D8583A; font: 900 11px/1.2 'Noto Sans TC', sans-serif; font-style: normal; } .pt-res-x .pt-res-pb { color: rgba(255,244,223,.65); font-size: 11px; }
        .pt-ch-n { padding: 2px 18px; background: rgba(11,27,58,.85); font-weight: 800; font-size: 13px; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); } .pt-ch-n b { font: 400 18px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-ch-x { display: flex; gap: 8px; } .pt-ch-x span { padding: 3px 16px; background: rgba(11,27,58,.85); font-weight: 800; font-size: 13px; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); } .pt-ch-x b { font: 400 18px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-res-sub b { margin-left: 4px; font: 400 22px/1 Anton, sans-serif; color: #FFB81C; }
        .pt-ch { position: fixed; z-index: 151; left: 0; right: 0; top: max(14px, env(safe-area-inset-top, 0px)); display: flex; flex-direction: column; align-items: center; gap: 10px; pointer-events: none; color: #FFF4DF; font-family: 'Noto Sans TC', system-ui, sans-serif; }
        .pt-ch[hidden] { display: none; }
        .pt-ch-bar { display: flex; align-items: stretch; filter: drop-shadow(0 6px 14px rgba(0,0,0,.4)); }
        .pt-ch-bar > * { display: flex; align-items: center; justify-content: center; margin-left: -10px; clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); }
        .pt-ch-k { flex-direction: column; align-items: flex-start !important; padding: 0 30px 0 34px; background: rgba(11,27,58,.92); font-weight: 900; font-size: 22px; line-height: 1.1; }
        .pt-ch-k small { font-size: 12px; color: #FFB81C; letter-spacing: .06em; }
        .pt-ch-t { min-width: 150px; padding: 4px 26px; background: #FFB81C; color: #101723; font: 400 54px/1 Anton, sans-serif; }
        .pt-ch.hurry .pt-ch-t { background: #D8583A; color: #FFF4DF; animation: ptHurry 1s steps(2) infinite; }
        @keyframes ptHurry { 50% { filter: brightness(1.25); } }
        .pt-ch-s { min-width: 120px; padding: 4px 30px 4px 26px; background: #1E9489; font: 400 54px/1 Anton, sans-serif; }
        .pt-ch-s small { margin-left: 6px; font: 900 16px 'Noto Sans TC', sans-serif; }
        .pt-ch-big { position: fixed; left: 50%; top: 42%; transform: translate(-50%, -50%); white-space: nowrap; font: 900 10vh/1 'Noto Sans TC', sans-serif; color: #FFB81C; text-shadow: .5vh .5vh 0 #D8583A, 1vh 1vh 0 #101723; animation: ptPop .35s cubic-bezier(.3,1.6,.5,1); }
        .pt-ch-big.n { font: 400 30vh/1 Anton, sans-serif; }
        .pt-ch.paused::before { content: ''; position: fixed; inset: 0; z-index: -1; background: rgba(11,27,58,.45); }
        .pt-ch-quit { pointer-events: auto; padding: 8px 24px; border: 0; cursor: pointer; background: rgba(16,23,35,.85); color: #FFF4DF; font: 800 14px 'Noto Sans TC', sans-serif; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
        .pt-ch-quit:hover { background: #D8583A; }
        .pt-ch.paused .pt-ch-quit { position: fixed; left: 50%; top: calc(42% + 9vh); transform: translateX(-50%); padding: 12px 34px; font-size: 17px; }
        body:is([data-show~="pt-ch"], #_[hidden]) .vb-tut-entry { visibility: hidden; }
        body:is([data-show~="pt-menu"], #_[hidden]) :is(#wk-keys, .sta, #vpad, #joy, #joy-zone, #po-testdock, .vb-tut-progress, #temo, #tview, .tgyro, .rc-fab) { visibility: hidden !important; }
        /* 12-19 使用者「練習模式進去全部都縮在左下角、右邊全部空白 → 大一點放正中間」：畫面夠高時整組置中、跟著畫面放大（手機照下面的規則） */
        @media (min-height: 561px) {
          .pt-menu { align-items: center; justify-content: safe center; gap: 22px; background: radial-gradient(rgba(255,244,223,.07) 1.3px, transparent 1.7px) 0 0 / 11px 11px, radial-gradient(ellipse at 50% 55%, rgba(11,27,58,.78), rgba(11,27,58,.55) 70%, rgba(11,27,58,.4)); }
          .pt-back { position: absolute; left: 56px; top: 24px; padding: 10px 26px 10px 16px; font-size: 16px !important; }
          .pt-head { margin-top: 0; text-align: center; }
          .pt-head .pt-prog { justify-content: center; }
          .pt-head:has(.pt-min) { justify-content: center; } .pt-head:has(.pt-min) .pt-eye { justify-self: center; }
          .pt-eye { font-size: 15px; padding: 4px 16px; }
          .pt-head h2 { font-size: clamp(58px, 5.4vw, 92px); text-shadow: 5px 5px 0 #D8583A, 9px 9px 0 #101723; }
          .pt-cards { gap: 24px; justify-content: center; }
          .pt-card { flex-basis: clamp(300px, 24vw, 440px); height: min(56vh, 600px); }
          .pt-tx { left: 40px; bottom: 22px; } .pt-card b { font-size: clamp(26px, 2.3vw, 54px); }
          .pt-card small { font-size: 16px; }
          .pt-badge { font-size: 24px; }
          .pt-lessons { grid-template-columns: repeat(3, clamp(270px, 21vw, 380px)); gap: 18px; }
          .pt-lesson { height: clamp(112px, 14vh, 150px); padding: 0 24px 0 34px; }
          .pt-lesson b { font-size: clamp(48px, 4vw, 66px); } .pt-lesson span { font-size: clamp(23px, 1.8vw, 30px); }
          .pt-drills { gap: 18px; justify-content: center; }
          .pt-drill { flex-basis: clamp(196px, 15vw, 270px); height: clamp(216px, 30vh, 310px); }
          .pt-drill b { font-size: clamp(24px, 2vw, 32px); bottom: 18px; }
          .pt-foot { justify-content: center; }
          .pt-go { padding: 18px 64px 18px 56px; font-size: 26px !important; }
          .pt-hint { text-align: center; font-size: 17px; }
          .pt-res { align-items: center; text-align: center; }
          .pt-res-n b { font-size: clamp(150px, 13vw, 220px); }
          .pt-board { width: min(640px, 100%); }
        }
        /* 12-24 筆電加上瀏覽器的列，畫面只剩 570～700 高：自由練習多一排球路和拉桿，「開始練習」會被切掉一半 → 標題和圖卡縮一點，整頁放得下 */
        @media (min-height: 561px) and (max-height: 700px) {
          .pt-menu[data-view="free"] { gap: 13px; padding-top: 18px; padding-bottom: 18px; }
          .pt-menu[data-view="free"] .pt-back { top: 18px; }
          .pt-menu[data-view="free"] .pt-eye { font-size: 13px; padding: 3px 13px; }
          .pt-menu[data-view="free"] .pt-head h2 { margin-top: 3px; font-size: 46px; text-shadow: 4px 4px 0 #D8583A, 7px 7px 0 #101723; }
          .pt-menu[data-view="free"] .pt-drill { height: clamp(150px, 28vh, 196px); }
          .pt-menu[data-view="free"] .pt-opts { gap: 6px; }
          .pt-menu[data-view="free"] .pt-foot { margin-top: 0; }
          .pt-menu[data-view="free"] .pt-go { padding: 14px 56px 14px 48px; font-size: 22px !important; }
        }
        @media (max-height: 560px) {
          .pt-menu { gap: 8px; padding: max(10px, env(safe-area-inset-top, 0px)) max(22px, env(safe-area-inset-right, 0px)) max(12px, env(safe-area-inset-bottom, 0px)) max(22px, env(safe-area-inset-left, 0px)); font-size: 12px; }
          .pt-back { padding: 6px 16px 6px 11px; font-size: 12px !important; }
          .pt-eye { padding: 2px 9px; font-size: 10px; }
          .pt-head h2 { margin-top: 3px; font-size: 30px; text-shadow: 3px 3px 0 #D8583A, 5px 5px 0 #101723; }
          .pt-cards { gap: 10px; width: 100%; }
          .pt-card { flex: 1 1 0; height: min(54vh, 220px); clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); }
          .pt-tx { left: 20px; right: 12px; bottom: 10px; gap: 6px; } .pt-card b { font-size: min(24px, 2.4vw); }
          .pt-card small { font-size: 11px; }
          .pt-badge { left: 20px; top: 10px; padding: 3px 10px; font-size: 14px; }
          .pt-prog { margin-top: 8px; } .pt-prog i { width: 22px; height: 6px; } .pt-prog span { font-size: 15px; }
          .pt-lessons { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; width: min(100%, 620px); }
          .pt-lesson { height: 56px; padding: 0 12px 0 18px; gap: 10px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }
          .pt-lesson b { font-size: 26px; } .pt-lesson span { font-size: 15px; }
          .pt-lesson.done::after { right: 16px; top: 9px; width: 6px; height: 11px; }
          .pt-go { padding: 11px 36px 11px 32px; font-size: 16px !important; }
          .pt-foot { margin-top: 0; }
          .pt-drills { gap: 8px; }
          .pt-opts { gap: 6px; min-height: 66px; } .pt-row { gap: 10px; } .pt-lab { min-width: 56px; font-size: 12px; }
          .pt-sets { gap: 5px; } .pt-sets button { min-height: 30px; padding: 4px 12px 4px 9px; gap: 4px; font-size: 12px !important; } .pt-sets b { font-size: 13px; }
          .pt-slide { gap: 12px; } .pt-slide input { width: min(44vw, 340px); height: 44px; } .pt-slide b { min-width: 56px; font-size: 24px; } .pt-slide small { font-size: 12px; }
          .pt-drill { flex: 0 0 104px; height: 96px; }
          .pt-drill b { bottom: 6px; font-size: 16px; }
          .pt-hint { font-size: 11px; }
          .pt-drill { flex-basis: 118px; height: 104px; } .pt-drill b small { margin-top: 3px; font-size: 10px; }
          .pt-best { right: 12px; top: 6px; padding: 2px 8px; font-size: 14px; }
          .pt-min { margin-bottom: 4px; padding: 2px 10px; font-size: 18px; }
          .pt-board { width: min(420px, 100%); padding: 5px 18px 6px 14px; } .pt-bhead { margin-bottom: 2px; } .pt-bhead span { font-size: 12px; } .pt-bhead button { padding: 2px 10px; font-size: 11px !important; }
          .pt-board li { gap: 8px; padding: 1px 0; font-size: 11px; } .pt-board li b { width: 22px; font-size: 13px; } .pt-board li em { font-size: 14px; }
          .pt-res-n b { font-size: 84px; text-shadow: 4px 4px 0 #D8583A, 6px 6px 0 #101723; } .pt-res-n small { font-size: 13px; padding-bottom: 4px; } .pt-res-n em { font-size: 13px; margin-top: 4px; }
          .pt-res-sub { font-size: 12px; gap: 14px; } .pt-res-sub b { font-size: 16px; }
          .pt-res-x > span { padding: 4px 18px 4px 14px; } .pt-res-x b { font-size: 24px; } .pt-res-x small { font-size: 10px; } .pt-ch-x span { padding: 2px 10px; font-size: 10px; } .pt-ch-x b { font-size: 13px; } .pt-ch-n { padding: 1px 10px; font-size: 10px; } .pt-ch-n b { font-size: 13px; }
          .pt-ch { gap: 6px; } .pt-ch-k { padding: 0 20px 0 24px; font-size: 15px; } .pt-ch-k small { font-size: 9px; }
          .pt-ch-t { min-width: 92px; padding: 2px 16px; font-size: 34px; } .pt-ch-s { min-width: 78px; padding: 2px 20px 2px 16px; font-size: 34px; } .pt-ch-s small { font-size: 12px; }
          .pt-ch-quit { padding: 5px 16px; font-size: 12px; }
        }
        /* 12-29 玩家「上方會有幾顆球之類的…練跳發的時候都看不到球下落的狀態」、使用者指的是這塊牌子：手機、平板縮小，靠左排在聊天、炫技那一欄旁邊，上方正中間留給球 */
        body.touch-ui .pt-ch { left: calc(max(12px, calc(env(safe-area-inset-left, 0px) + 8px)) + 54px); right: auto; top: max(10px, env(safe-area-inset-top, 0px)); flex-flow: row wrap; align-items: center; gap: 4px; max-width: calc(50vw - max(12px, calc(env(safe-area-inset-left, 0px) + 8px)) - 114px); }
        body.touch-ui .pt-ch-bar { flex: none; filter: none; } body.touch-ui .pt-ch-bar > * { margin-left: -5px; clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%); } body.touch-ui .pt-ch-bar > :first-child { margin-left: 0; }
        body.touch-ui .pt-ch-k { padding: 3px 13px; font-size: 13px; line-height: 1.15; } body.touch-ui .pt-ch-k small { font-size: 10px; letter-spacing: 0; }
        body.touch-ui .pt-ch-t { min-width: 0; padding: 0 12px; font-size: 22px; } body.touch-ui .pt-ch-s { min-width: 0; padding: 0 14px 0 12px; font-size: 22px; } body.touch-ui .pt-ch-s small { margin-left: 2px; font-size: 11px; }
        body.touch-ui .pt-ch-n, body.touch-ui .pt-ch-x span { padding: 2px 10px; font-size: 11px; } body.touch-ui :is(.pt-ch-n, .pt-ch-x) b { font-size: 13px; } body.touch-ui .pt-ch-x { gap: 4px; }
        body.touch-ui .pt-ch:not(.paused) .pt-ch-quit { min-height: 30px; padding: 4px 13px; font-size: 12px; }
      `;
      document.head.append(style);
      menu = document.createElement('section'); menu.className = menu.id = 'pt-menu'; menu.setAttribute('aria-label', '新手教學選單');
      panel = document.createElement('section'); panel.className = 'vb-tut-panel'; panel.setAttribute('aria-label', '教學步驟');
      button = document.createElement('button'); button.type = 'button'; button.className = 'vb-tut-entry'; button.textContent = '練習模式'; button.dataset.ic = '◎'; button.onclick = open;
      cue=document.createElement('div');cue.className='vb-tut-cue';cue.setAttribute('aria-live','polite');document.body.append(cue);
      style.textContent+='.vb-tut-cue{position:fixed;left:50%;top:40%;z-index:152;transform:translate(-50%,-50%) scale(.9);display:flex;align-items:center;gap:3vh;pointer-events:none;opacity:0;transition:opacity .25s,transform .25s;white-space:nowrap}'
        +'.vb-tut-cue.on{opacity:1;transform:translate(-50%,-50%) scale(1)}'
        +'.vb-tut-cue b{font:900 8vh/1.15 sans-serif;color:#fff;text-shadow:0 0 1.2vh #000,0 .5vh 0 #000,.4vh .4vh 0 #000,-.4vh .4vh 0 #000}'
        +'.vb-tut-cue.ok b{color:#ffd44b;font-size:11vh}'
        +'body.touch-ui .vb-tut-panel.vb-tut-mini{width:auto;max-height:none;padding:4px 6px}'
        +'body.touch-ui .vb-tut-panel.vb-tut-mini>strong,body.touch-ui .vb-tut-panel.vb-tut-mini p{display:none}'
        +'body.touch-ui .vb-tut-panel.vb-tut-mini button{font-size:12px;padding:4px 9px}'
        +'body.touch-ui .vpad button.tut-glow{box-shadow:0 0 0 .6vh #ffd34e,0 0 3vh 1vh #ffd34ecc!important;animation:vbTutGlow 1s ease-in-out infinite}'
        +'@keyframes vbTutGlow{50%{box-shadow:0 0 0 .3vh #ffd34e,0 0 1.2vh .3vh #ffd34e66}}'
        +'body.touch-ui .vpad button.tut-press{filter:brightness(1.6);box-shadow:0 0 0 .8vh #fff,0 0 4vh 1.5vh #fff!important;animation:none}'
        +'body.touch-ui .vpad button.tut-press::after{content:"▲";color:#fff;position:absolute;right:-1.5vh;bottom:-3.5vh;font-size:7vh;line-height:1;pointer-events:none;filter:drop-shadow(0 0 .6vh #000)}';
      dots=document.createElement('div');dots.className='vb-tut-progress';dots.setAttribute('aria-label','本項練習完成次數');
      hud = document.createElement('div'); hud.className = hud.id = 'pt-ch'; hud.hidden = true;
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) hud.addEventListener(type, (e) => { if (e.target.closest('button')) e.stopPropagation(); });
      document.body.append(menu, panel, dots, hud);
      const toolbar = document.querySelector('.walk-top');
      if (toolbar) toolbar.insertBefore(button, toolbar.querySelector('#w-host') || toolbar.firstChild);   // 放在「房主設定」左邊
      else document.body.append(button);
      if (toolbar) button.style.cssText = 'position:static;pointer-events:auto';
      for (const element of [menu, panel, button]) {
        for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu', 'wheel']) {
          element.addEventListener(type, event => event.stopPropagation());
        }
      }
      button.addEventListener('click', event => event.stopPropagation());
      menu.setAttribute('aria-label','練習模式');
      menu.addEventListener('input', ({ target }) => {   // 拉桿：拉的時候只改旁邊的數字，不重畫整頁（不然手指會被斷掉）
        if (target.name !== 'gap') return; interval = Number(target.value);
        const box = target.parentElement; box.style.setProperty('--k', (interval - 3) / 12); box.querySelector('span').textContent = interval;
      });
      menu.addEventListener('change', ({target}) => {
        if (target.name === 'gap') { render(); return; }
        if (target.name === 'drill') { drill = target.value; render(); }
        if (target.name === 'setType') setType = target.value;
        if (target.name === 'interval' && target.validity.valid) interval = target.valueAsNumber;
      });
      const setup = () => { if (root.VBGuest?.ask('challenge')) return; stop(); coach.release?.(); phase = 'setup'; render(); };
      const beginDrill = () => {
        coach.stop?.(); result = null; freeRun = false;
        const ok = coach.startChallenge ? coach.startChallenge(CHG[drill][0]) : coach.startDrill(drill, setType, interval);
        if (!ok) return;
        phase = 'drill'; hudKey = ''; render();
      };
      const freeMenu = () => { stop(); coach.release?.(); phase = 'free'; render(); };
      const beginFree = () => {
        if (freeK === 'self') { quit(); return; }
        coach.stop?.();
        if (!coach.startDrill(freeK, freeK === 'atk' ? setType : freeK === 'fset' ? '0-fset' : freeK === 'srecv' ? '0-' + srvK : srvZone + '-serve', freeK === 'serve' ? 3 : interval)) return;
        freeRun = true; phase = 'drill'; hudKey = ''; render();
      };
      const lessons = () => { phase = 'lessons'; render(); };
      const vsai = () => { stop(); coach.release?.(); phase = 'vsai'; render(); };
      const playAi = (lv, one) => import('./guest.js').then(m => { root.__leavingOk = true; root.location.href = m.vsAiUrl(lv, '2v2', one); });   // 跟大廳同一個網址
      const toPlay = () => { try { sessionStorage.setItem('vb.next', '6v6'); } catch { /* 不能存：回大廳自己選 */ } root.__leavingOk = true; const u = root.VBLobby?.home?.() || 'index.html#lobby'; root.VBExit ? root.VBExit(u) : (root.location.href = u); };   // 大廳看到 vb.next 就直接停在 6 對 6
      const classroom = (_, six) => {   // 點了才下載；上完回到這個選單
        const go = () => root.VBClassroom?.open(open, six === true ? toPlay : null);
        if (root.VBClassroom) { go(); return; }
        if (classroom.busy) return; classroom.busy = true;
        const s = document.createElement('script'); s.src = 'js/classroom.js'; s.onload = () => { classroom.busy = false; go(); }; s.onerror = () => { classroom.busy = false; s.remove(); }; document.head.append(s);
      };
      quick = { free: freeMenu, drill: setup, class: classroom, six: () => classroom(null, true) /* 第一次打 6 對 6 先看站位 */, atk: () => startOne('atk') /* 結算的「練扣球」 */ };
      const actions = { open, one: () => playAi(1, true), classroom, vsai, lessons, setup, beginDrill, stop: quit, freeMenu, beginFree, full: startFull, next: nextSection, reset, exit: () => document.querySelector('#w-exit')?.click(), skip: () => succeed(true), cue: () => { const [ic,t]=cueOf(); showCue(t,ic,3200); if(phase==='running')coach.demo?.(section.id, step); } };
      const click = event => {
        event.stopPropagation();
        const b = event.target.closest('button');
        if (b?.dataset.start) startOne(b.dataset.start);
        else if (b?.dataset.lv) playAi(Number(b.dataset.lv));
        else if (b?.dataset.drill) { drill = b.dataset.drill; render(); }
        else if (b?.dataset.period) { period = b.dataset.period; render(); }
        else if (b?.dataset.free) { freeK = b.dataset.free; render(); }
        else if (b?.dataset.srv) { srvK = b.dataset.srv; render(); }
        else if (b?.dataset.zone) { srvZone = Number(b.dataset.zone); render(); }
        else if (b?.dataset.set) { setType = b.dataset.set; render(); }
        else actions[b?.dataset.action]?.();
      };
      menu.addEventListener('click', click); panel.addEventListener('click', click); hud.addEventListener('click', click);
      root.addEventListener?.('vb-settings-change', render); root.addEventListener?.('vb-guest', render); render();
    }
    return { open, start: startOne, startFull, go: k => (Object.hasOwn(quick, k) ? quick[k] : open)(),   /* 12-24 新大廳先選好練什麼 */
      stop: quit, reset, emit, frame, mount, skip: () => succeed(true), view,
      get active() { return phase === 'running' || phase === 'success' || phase === 'drill'; },
      progress: () => copy(saved), sections: copy(sections) };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { create, sections };
  else root.VBTutorialFactory = { create, sections };
})(typeof window === 'undefined' ? globalThis : window);
