require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const path = require('node:path'), root = path.join(__dirname, '..');
const gym = fs.readFileSync(path.join(root, 'gym.html'), 'utf8');
const { engine, Vector, source, constSource } = require('./tutorial-engine.cjs');
function preferences(raw) {
  const store = new Map(raw ? [['vb.settings',JSON.stringify(raw)]] : []);
  const c = { window:{},innerWidth:1280,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},dispatchEvent(){},CustomEvent:class{} };
  vm.runInNewContext(fs.readFileSync(path.join(root,'js/settings.js'),'utf8'),c);
  return { api:c.window.VBSettings, store };
}
{
  const p=preferences().api;
  for(const [a,code] of Object.entries({w:'KeyW',s:'KeyS',a:'KeyA',d:'KeyD',shift:'Shift',crouch:'Control',v:'KeyV',b:'KeyB',oh:'KeyE',sf:'KeyQ',interact:'KeyF',ready:'KeyH'}))assert.equal(p.values.keys[a],code);
  // 2026-12-02 使用者：1／2／3、C、J／K／L 用不到了 → 沒有這些動作，按了也沒反應
  for(const a of ['q','1','2','3','4','5','6','j','k','l']){assert(!p.bindings.some(([x])=>x===a),a+' 要拿掉');assert(!(a in p.values.keys));}
  for(const code of ['Digit1','Digit2','Digit3','KeyC','KeyJ','KeyK','KeyL'])assert.equal(p.key({key:'',code}),'',code+' 不能有動作');
  assert.equal(new Set(Object.values(p.values.keys).filter(Boolean)).size,p.bindings.filter(b=>b[2]).length,'every default has a unique key');
  const old={...p.values,controlVersion:1,volume:37,keys:{...p.values.keys,w:'KeyI',b:'KeyB',e:'KeyE',q:'KeyQ',f:'KeyF',ready:'KeyR'}};delete old.keys.interact;
  const migrated=preferences(old).api;assert.equal(migrated.values.keys.b,'KeyB');assert.equal(migrated.values.keys.ready,'KeyH');assert.equal(migrated.values.keys.w,'KeyI');assert.equal(migrated.values.volume,37);
  const saved=preferences();saved.api.bind('b','KeyZ');saved.api.update({setFast:13,setSlow:6,setCharge:1.2});
  const reloaded=preferences(JSON.parse(saved.store.get('vb.settings'))).api;
  assert.equal(reloaded.values.keys.b,'KeyZ');
  { // 以前存過的七個鍵讀進來要丟掉；自己改過的其他鍵要留著；空出來的鍵可以拿去設別的動作
    const v5={...p.values,controlVersion:5,keys:{...p.values.keys,q:'KeyC',1:'',2:'',3:'',6:'Digit1',4:'Digit2',5:'Digit3',j:'KeyJ',k:'KeyK',l:'KeyL',v:'KeyN',p:'KeyO'}};
    const now=preferences(v5).api;for(const a of ['q','1','2','3','4','5','6','j','k','l'])assert(!(a in now.values.keys),a);
    assert.equal(now.values.keys.v,'KeyN');assert.equal(now.values.keys.p,'KeyO');assert.equal(now.values.keys.sf,'KeyQ');assert.equal(now.values.keys.oh,'KeyE');
    assert(now.bind('v','KeyC'));assert.equal(now.key({key:'c',code:'KeyC'}),'v');
  }assert.equal(reloaded.values.setFast,13);
  assert(!p.bindings.some(([,label])=>label.includes('打短')));
  console.log('PASS keyboard preset, migration, no R/ready conflict, remapping and set-speed persistence');
}
// 12-07 使用者：舉球判斷結果（時機、站位）平常不顯示，只有新手教學才跳提示 → 要看提示的測試先假裝在教學中
const inTutorial=c=>{const t=c.window.VBTutorial;c.window.VBTutorial=Object.create(t,{active:{value:true},view:{value:()=>({...t.view(),section:'set'})}});};   // 舉球那一課
function fixture() {
  const f=engine(),c=f.c,elements=new Map(),events=[];
  c.$=id=>{if(!elements.has(id))elements.set(id,{hidden:true,style:{},dataset:{},textContent:'',classList:{add(){},remove(){}},querySelector:()=>({hidden:true,style:{}})});return elements.get(id);};
  c.VBSettings=preferences().api;c.roomSpectator=()=>false;c.vbChgHud=()=>{};c.vbMyRole=()=>null;
  c.SETM={};c.setWheelOpen=()=>{c.SETM.m={all:true};events.push('wheel');};c.setMenuClose=()=>{c.SETM.m=null;};c.TP={};c.RP={on:false};c.roomReady=()=>events.push('ready');c.roomStart=()=>{};
  c.doInteract=()=>events.push('interact');c.vbReceive=()=>events.push('receive');c.vbJump=kind=>events.push(kind);
  c.tutEv=(type,data)=>events.push({type,data});c.NET.on=false;
  c.walk.x=0;c.walk.z=0;c.walk.yaw=0;c.walk.pitch=.5;c.camera.position.set(0,1.62,0);
  c.coarse=()=>false;c.LOBBY_MODE=false;c.TOUCH={setId:null};c.vbTruePos=b=>b.m.position;c.vbOwnSide=()=>true;c.vmTeamOf=()=>0;c.vmW=(x,z)=>[x,z];c.vm6Front=()=>true;c.NET.peers=new Map();c.VM.team=[['me'],[]];c.VM.ai=new Map();c.thirdTouch=false;c.secondTouch=true;c.vmThird=()=>c.thirdTouch;c.vmSecond=()=>c.secondTouch;c.gameRandom=()=>.99;c.VB_REACH={atk:.5,recv:.95,set:.45};c.VB.setPath=null;c.toastLog=[];c.toast=t=>c.toastLog.push(t);
  for(const name of ['vbSetLowStep','vbManualSetOn','vbManualSetPhase','vbManualSetJumpers','vbManualSetRoute','vbManualSetOver','vbFacingOverVel','vbManualSetCancel','vbManualSetPrepare','vbManualSetShot','vbManualSetHand','vbManualSetNeed','vbManualSetSpots','vbManualSetAssist','vbManualSetAim','vbManualSetSteep','vbManualSetTap','vbManualSetName','vbManualSetVel','vbManualSetIsRecv','vbManualSetBall','vbManualSetLanding','vbManualSetMove','vbBackLook','vbManualSetRelease','vbManualSetMiss','vbManualSetStep','vbManualSetQuality','vbManualSetHud','vbSetTight','vbTightUp','vbTightCap','vbTightLean','vbTightHop','vbDoManualSet','vbOverheadTiming','vbOverheadIsAttack','vbOverheadClosest','vbMarkSet','vbPrimaryDown','vbHeldAttack','vbAttack'])vm.runInContext(source(name),c);
  vm.runInContext(constSource('OH_ATK_PERFECT'),c);   // 上手接扣球「超級準」的時間（遊戲裡的定義）
  c.vbManualSetPath=()=>{};
  c.sprayDo=()=>{};   // 噴漆（Z）：這裡只測舉球鍵，不畫噴漆
  const listeners={};c.addEventListener=(name,fn)=>(listeners[name]??=[]).push(fn);
  const begin=gym.indexOf("addEventListener('keydown', (e) => {\n  if (!walk.on"),end=gym.indexOf("addEventListener('blur', () => walk.keys.clear());",begin);
  vm.runInContext(gym.slice(begin,end),c);
  const key=(type,key,code)=>{for(const listener of listeners[type]||[])listener({key,code,target:{tagName:'CANVAS'},preventDefault(){}});};
  return {...f,c,events,elements,key};
}
{
  const {c,key,events}=fixture();
  for(const [k,code] of [['c','KeyC'],['1','Digit1'],['2','Digit2'],['3','Digit3'],['j','KeyJ'],['k','KeyK'],['l','KeyL']]){key('keydown',k,code);key('keyup',k,code);}
  assert(!c.SETM.m);assert.equal(events.length,0,'拿掉的七個鍵按了不能有反應：'+JSON.stringify(events));
  key('keydown','z','KeyZ');assert(!c.walk.setAim);assert(!events.includes('interact'));
  key('keydown','v','KeyV');assert(events.includes('receive'));
  key('keydown','b','KeyB');assert(events.includes('block'));assert(!events.includes('ready'));
  key('keydown','h','KeyH');assert(events.includes('ready'));
  key('keydown','f','KeyF');assert(events.includes('interact'));
  c.VBSettings.bind('v','KeyZ');events.length=0;key('keydown','v','KeyV');assert(!events.includes('receive'));key('keydown','z','KeyZ');assert(events.includes('receive'));
  console.log('PASS removed keys do nothing, V/B/H/F work and V can be remapped');
}
const COURT={id:'c',x:0,z:0,rot:0};
const deg=Math.PI/180;
function ballAt(c,dx=0,dy=0,dz=0,vy=-4) {   // 放在手中心旁邊的球
  const H=c.vbManualSetHand(),b={m:c.newBallMesh(),v:new Vector(0,vy,0),rest:0,lk:'bump'};
  b.m.position.set(H.x+dx,H.y+dy,H.z+dz);c.balls.push(b);return b;
}
{
  // 按鍵：Q＝正舉／上手接球、E＝背舉，放開就收手；比賽、教學都一樣；不是來回球、觀戰時不動作
  const {c,key}=fixture();
  key('keydown','q','KeyQ');assert.equal(c.walk.setAim.back,false);key('keyup','q','KeyQ');assert.equal(c.walk.setAim,null);
  key('keydown','e','KeyE');assert.equal(c.walk.setAim.back,true);key('keyup','e','KeyE');assert.equal(c.walk.setAim,null);
  c.VM.on=true;c.VM.phase='rally';
  key('keydown','q','KeyQ');assert.equal(c.walk.setAim.back,false);key('keyup','q','KeyQ');assert.equal(c.walk.setAim,null);
  key('keydown','e','KeyE');assert.equal(c.walk.setAim.back,true);key('keyup','e','KeyE');
  c.VM.phase='serve';key('keydown','q','KeyQ');assert.equal(c.walk.setAim,null);
  c.VM.phase='rally';c.roomSpectator=()=>true;assert.equal(c.vbManualSetOn(),false);c.roomSpectator=()=>false;
  c.VM.on=false;vm.runInContext("TUT_COACH.id='set'",c);assert.equal(c.vbManualSetOn(),true);
  console.log('PASS Q overhead / E back set in practice, matches and tutorial; rally only, no spectators');
}
{
  // 力道越久越大（前 0.1 秒只抬手、0.6 秒到頂就停）、抬頭 20～55 度＝35～75 度（12-06 整段往上挪，看得到球）
  const {c}=fixture(),sp=t=>c.vbManualSetShot(false,t,0,0).speed,an=p=>c.vbManualSetShot(false,0,0,p*deg).angle/deg;
  assert(Math.abs(sp(0)-4.5)<1e-9);assert.equal(sp(.1),sp(0),'hands rise first');assert(Math.abs(sp(.35)-7.5)<1e-9);assert(Math.abs(sp(.6)-10.5)<1e-9);assert.equal(sp(3),sp(.6));
  // 12-15 a1e2e14（貼網舉 3 號位高球）：抬頭超過 55 度再往上陡，62 度以上＝88 度幾乎直上
  // 12-17 修檢查：直上舉改從抬頭 60 度才開始、62.5 度＝88 度（提交 303ce1d「太容易就變成往上方舉了」）；55～60 度維持一般高球 75 度
  for(const [p,a] of [[-20,35],[0,35],[20,35],[37.5,55],[55,75],[58.5,75],[60,75],[61.25,81.5],[62.5,88],[70,88]])assert(Math.abs(an(p)-a)<1e-9,p+' 度');
  assert(Math.abs(c.vbManualSetShot(true,0,1,0).yaw-1-Math.PI)<1e-9);
  // 離 5 公尺、高 0.95 公尺：跟給使用者看的表一樣
  for(const [a,v] of [[40,8],[55,7.8],[70,9.1]])assert(Math.abs(c.vbManualSetNeed(5,.95,a*deg).speed-v)<.07);
  console.log('PASS longer hold = faster, power cap, pitch mapping and 5 m reference speeds');
}
{
  // 輔助：方向最多 8 度、力道最多 15%，角度不動；差太多就不幫；快攻是往上升的球
  const {c}=fixture();c.vbCourt=()=>({c:COURT,lx:1.5,lz:0});
  const p=new Vector(1.5,1.95,0),yawTo=(x,z)=>Math.atan2(-(x-p.x),-(z-p.z)),y4=yawTo(1,3.3);
  const need=c.vbManualSetNeed(Math.hypot(.5,3.3),1,60*deg).speed,go=(dy,k)=>c.vbManualSetAssist(p,{yaw:y4+dy*deg,angle:60*deg,speed:need*k});
  let f=go(5,1.08);assert(f.hit);assert.equal(f.spot.name,'4 號位');assert(Math.abs(f.yaw-y4)<1e-9);assert(Math.abs(f.speed-need)<1e-9);
  f=go(12,1);assert(!f.hit);assert(Math.abs(f.yaw-(y4+4*deg))<1e-9,'only 8 degrees');
  f=go(0,.8);assert(!f.hit);assert(Math.abs(f.speed-need*.8*1.15)<1e-9,'only 15 percent');
  f=c.vbManualSetAssist(p,{yaw:y4+Math.PI/2,angle:60*deg,speed:need});assert.equal(f.hit,false);
  // 修正後的球真的會經過 4 號位、高度 2.95
  f=go(5,1.08);const v=c.vbManualSetVel(f.yaw,60*deg,f.speed),pr=c.vbPredict(p,v,2.95);assert(Math.hypot(pr.x-1,pr.z-3.3)<1e-6);
  const q0=new Vector(1,1.95,-1.4),yq=Math.atan2(.3,-1.4),nq=c.vbManualSetNeed(Math.hypot(.3,1.4),1.1,48*deg);
  assert(nq.rising && nq.T<.5);f=c.vbManualSetAssist(q0,{yaw:yq,angle:48*deg,speed:nq.speed});assert.equal(f.spot.name,'快攻');assert(f.hit);
  const r=c.vbManualSetAssist(new Vector(6,1.95,0),{yaw:Math.atan2(4.2,1.2),angle:60*deg,speed:c.vbManualSetNeed(Math.hypot(4.2,1.2),.35,60*deg).speed},true);assert.equal(r.spot.name,'舉球區');assert(r.hit);
  console.log('PASS bounded assist, untouched angle, rising quick, setter target for overhead receive');
}
for(const back of [false,true]) {
  const f=fixture(),{c}=f;c.vbCourt=()=>null;if(back)inTutorial(c);c.vbManualSetPrepare(back);assert(!c.$('set-charge').hidden);
  f.setTime(1350);const b=ballAt(c);c.vbPrimaryDown();assert(c.walk.setAim,'left click does nothing while hands are up');
  assert(c.vbManualSetRelease());c.vbSetStep();assert.equal(c.walk.setAim,null);assert.equal(c.walk.setQ,null);assert.equal(c.$('set-charge').hidden,true);
  assert.equal(Math.sign(b.v.z),back?1:-1,'Q front / E back');assert(Math.abs(b.v.length()-7.5)<1e-6);assert.equal(b.setFault,null);
  assert.equal(f.events.filter(e=>e.type==='set').length,1);c.vbSetStep();assert.equal(f.events.filter(e=>e.type==='set').length,1,'one release produces one contact');
  if(back){assert(c.toastLog.at(-1).includes('時機剛好'));assert(c.toastLog.at(-1).includes('站位很準'));}
  else assert.equal(c.toastLog.length,0,'不在教學中：舉得好不跳提示');
}
console.log('PASS actual contact: front/back, power, single touch and feedback');
{
  // 提早 0.2 秒放開：等球到手才碰；提早太多＝空推；太遠、太晚＝碰不到
  const run=(setup,after)=>{const f=fixture(),{c}=f;c.vbCourt=()=>null;inTutorial(c);c.vbManualSetPrepare(false);f.setTime(1600);const b=setup(c);c.vbManualSetRelease();return after(f,c,b);};
  run(c=>ballAt(c,0,4*.14+4.9*.14*.14,0,-4),(f,c,b)=>{
    assert(c.walk.setQ);assert(Math.abs(c.walk.setQ.manual.err+.2)<.01);c.vbSetStep();assert.equal(f.events.length,0,'waits for the ball');
    for(let i=0;i<20 && c.walk.setQ;i++){const h=c.VB.ts/60;b.m.position.y+=b.v.y*h-4.9*h*h;b.v.y-=9.8*h;f.setTime(1600+i*16);c.vbSetStep();}
    assert.equal(f.events.filter(e=>e.type==='set').length,1);assert(c.toastLog.at(-1).includes('早了 0.2'));});
  run(c=>ballAt(c,0,3,0,-2),(f,c)=>{assert.equal(c.walk.setAim,null);assert(!c.walk.setQ);assert(c.toastLog.at(-1).includes('太早'));});
  run(c=>ballAt(c,.8,0,0),(f,c)=>{assert(!c.walk.setQ);assert(c.toastLog.at(-1).includes('碰不到'));});
  run(c=>ballAt(c,0,-.8,0),(f,c)=>{assert(!c.walk.setQ);assert(c.toastLog.at(-1).includes('太晚'));});
  run(()=>null,(f,c)=>{assert(!c.walk.setQ);assert.equal(c.walk.setAim,null);assert.equal(c.toastLog.length,0,'no ball: just lower the hands');});
  run(c=>ballAt(c,0,6,0,2),(f,c)=>{assert(!c.walk.setQ);assert.equal(c.walk.setAim,null);assert.equal(c.toastLog.length,0,'ball still far: just lower the hands');});
  {   // 真的按鍵：按住 Q 0.35 秒、球到手上時放開 Q 就推出去（不用左鍵）
    const f=fixture(),{c,key}=f;c.vbCourt=()=>null;key('keydown','q','KeyQ');f.setTime(1350);const b=ballAt(c);key('keyup','q','KeyQ');c.vbSetStep();
    assert.equal(f.events.filter(e=>e.type==='set').length,1);assert(Math.abs(b.v.length()-7.5)<1e-6);
  }
  {   // 手上有球：第一下只拋球，不會開始集氣
    const f=fixture(),{c}=f;let toss=null;c.releaseBall=v=>{toss=v;c.walk.hold=null;};c.walk.hold={getWorldPosition:p=>p.set(0,1.4,-.5)};
    c.vbManualSetPrepare(true);assert(toss.y>3);assert(!c.walk.setAim);c.vbManualSetPrepare(true);assert.equal(c.walk.setAim.back,true);
  }
  // 球在右邊 → 球往右偏（面向 -z，右邊＝+x）
  run(c=>ballAt(c,.35,0,0),(f,c,b)=>{assert(b.v.x>.5);assert(c.toastLog.at(-1).includes('球偏右 35'));});
  // 重球：同樣時機也比較差，而且算上手接球
  run(c=>{const b=ballAt(c,0,0,0,-1);b.lk='spike';b.v.z=17;return b;},(f)=>{assert.equal(f.events.filter(e=>e.type==='recv').length,1);assert.equal(f.events.filter(e=>e.type==='set').length,0);});
  const {c}=fixture(),Q=c.vbManualSetQuality;assert.equal(Q(.1,-.1,5,false,false),1);assert(Q(.3,0,5,true,false)<Q(.3,0,5,false,false));assert(Q(0,-.25,5,false,false)<.6);assert.equal(Q(0,-.12,5,false,false),1);assert.equal(Q(0,.06,5,false,false),1);assert(Q(0,.1,5,false,false)<.62,'late contact can be held');assert(Q(0,0,18,false,true)<.75);
  console.log('PASS timing windows, reach, off-centre drift, hot ball and quality');
}
{
  // 落點輔助：照剩下時間輕輕帶過去、有速度上限、往反方向走不拉、太遠不幫、自己舉出去的球不跟、比賽中不動作
  const {c}=fixture();c.vbCourt=()=>({c:COURT,lx:2,lz:0});c.walk.x=2;c.walk.z=0;c.camera.position.set(2,1.62,0);
  const H=c.vbManualSetHand(),put=(dx,dz,lk='bump')=>{c.balls.length=0;const b={m:c.newBallMesh(),v:new Vector(0,0,0),rest:0,lk};b.m.position.set(H.x+dx,H.y+3,H.z+dz);c.balls.push(b);return b;};
  const len=m=>m?Math.hypot(...m):0;
  put(1,0);let m=c.vbManualSetMove(0,0);assert(m[0]>0 && Math.abs(m[1])<1e-9);assert(len(m)<=1.3+1e-9);
  put(2.2,0);const idle=len(c.vbManualSetMove(0,0));c.vbManualSetPrepare(false);const held=len(c.vbManualSetMove(0,0));assert(held>idle && held<=2+1e-9,'stronger while holding Q/E, still capped');c.vbManualSetCancel();
  assert.equal(c.vbManualSetMove(-3,0),null,'never fights the player');assert(len(c.vbManualSetMove(0,3))<=.65+1e-9);
  put(3.2,0);assert.equal(c.vbManualSetMove(0,0),null,'must run there first');assert(c.vbManualSetLanding(),'still shows where to go');
  put(.02,0);assert.equal(c.vbManualSetMove(0,0),null);
  put(1,0).mine=true;assert.equal(c.vbManualSetLanding(),null);put(1,0,'spike');assert.equal(c.vbManualSetLanding(),null);
  put(-3,0);assert.equal(c.vbManualSetLanding(),null,'other side of the net');
  put(1,0);c.VB.assist=false;assert.equal(c.vbManualSetMove(0,0),null);c.VB.assist=true;
  // 比賽：輪到我舉、或按住 Q／E 才幫；別顆球不算
  c.VM.on=true;c.VM.phase='rally';const mb=put(1,0,'spike');c.VM.ball=mb;c.secondTouch=true;c.vbIsSetter=()=>true;assert(c.vbManualSetLanding());
  c.vbIsSetter=()=>false;assert.equal(c.vbManualSetLanding(),null);c.walk.setAim={back:false,chargingAt:0};assert(c.vbManualSetLanding());c.walk.setAim=null;
  c.vbIsSetter=()=>true;c.VM.ball={};assert.equal(c.vbManualSetLanding(),null);c.VM.phase='over';c.VM.ball=mb;assert.equal(c.vbManualSetLanding(),null);
  console.log('PASS landing assist: gentle, capped, yields to the player, only for my touch in matches');
}
{
  // 比賽三種碰球：第一球瞄舉球區、第二球舉球（犯規要在送出去之前記好）、第三球送過網
  const make=(second,third)=>{const f=fixture(),{c}=f;Object.assign(c.VM,{on:true,phase:'rally',ai:new Map(),team:[['me'],[]]});c.secondTouch=second;c.thirdTouch=third;
    c.vbCourt=()=>({c:COURT,lx:1.5,lz:0});c.MREC={local:{sets:{}}};
    c.walk.x=1.5;c.walk.z=0;c.walk.yaw=0;c.camera.position.set(1.5,1.62,0);const b=ballAt(c);f.sent=null;
    const launch=c.vbLaunch;c.vbLaunch=(x,...r)=>{f.sent={fault:x.setFault,kind:r[2],to:x.setTo};return launch(x,...r);};return {f,c,b};};
  const shot=(c,t,err)=>({...c.vbManualSetShot(false,t),err});
  let {f,c,b}=make(false,false);assert.equal(c.vbManualSetPhase(b),'recv');assert.equal([...c.vbManualSetSpots(true)].map(s=>s.name).join(),'舉球區');
  ({f,c,b}=make(true,false));assert.equal(c.vbManualSetPhase(b),'set');c.gameRandom=()=>0;
  c.vbDoManualSet(b,shot(c,.4,.12));assert.equal(f.sent.fault,'held','the referee receives the fault with the launch');assert.equal(f.sent.kind,'set');assert.equal(b.setFault,'held');assert.equal(c.MREC.local.sets[1].f,1);
  assert.equal(f.sent.to,null,'not a quick: no target sent');
  ({f,c,b}=make(true,false));c.vbManualSetAssist=()=>({yaw:0,speed:6,hit:true,spot:{name:'快攻',kind:'quick',id:'ai9',x:0,y:3,z:0},bands:[]});c.vbDoManualSet(b,shot(c,.4,0));assert.equal(f.sent.to,'ai9','the referee is told who the quick is for');
  ({f,c,b}=make(true,false));c.vbManualSetAssist=()=>({yaw:0,speed:6,hit:false,spot:{name:'快攻',kind:'quick',id:'ai9',x:0,y:3,z:0},bands:[]});c.vbDoManualSet(b,shot(c,.4,0));assert.equal(f.sent.to,null,'沒對準跳起來的人，不能記成給他');
  ({f,c,b}=make(false,false));c.gameRandom=()=>0;c.vbDoManualSet(b,shot(c,.4,.12));assert.equal(f.sent.fault,null,'first ball may be doubled');assert.equal(Object.keys(c.MREC.local.sets).length,0);
  ({f,c,b}=make(false,true));assert.equal(c.vbManualSetPhase(b),'over');const yaw=c.walk.yaw=Math.PI/2;   // 面向 -x＝對面
  c.vbDoManualSet(b,shot(c,0,0));assert.equal(c.walk.yaw,yaw,'aim direction is restored');
  const p=b.m.position,atNet=p.x/-b.v.x;assert(atNet>0);assert(p.y+b.v.y*atNet-4.9*atNet*atNet>2.43+.105,'third ball clears the net');
  console.log('PASS match first / second / third contact, fault recorded before launch');
}
{
  // 12-24 使用者「單手要用一定要跳，貼網的雙手一定沒辦法舉好」：第二球離網 0.55 m 內站著舉最多四成；跳起來單手舉照平常算，球往網子偏不扣；離網 0.7 m 以外、接球、第三球都不變
  const go=(lx,air,opt={})=>{const f=fixture(),{c}=f;Object.assign(c.VM,{on:true,phase:'rally',ai:new Map(),team:[['me'],[]]});c.secondTouch=opt.second!==false;c.thirdTouch=!!opt.third;c.MREC={local:{sets:{}}};c.vbCourt=()=>({c:COURT,lx:.4,lz:0});
    c.walk.x=opt.me??.4;c.walk.z=0;c.walk.yaw=0;c.camera.position.set(c.walk.x,1.62,0);c.walk.air=air?{y:.5,vy:0}:null;c.gameRandom=()=>opt.rnd??.99;const H=c.vbManualSetHand(),b=ballAt(c);b.m.position.set(lx,H.y,H.z);
    let q=null,fault=null;const launch=c.vbLaunch;c.vbLaunch=(x,...r)=>{q=r[3];fault=x.setFault;return launch(x,...r);};c.vbDoManualSet(b,{...c.vbManualSetShot(false,.4),err:0});return {q,fault,v:b.v};};
  assert(Math.abs(go(.4,false).q-.4)<1e-9,'貼網站著舉最多四成');assert.equal(go(.4,true).q,1,'跳起來單手舉照平常');
  assert.equal(go(.12,true,{me:.45}).q,1,'單手：球往網子偏 33 公分不扣');assert(Math.abs(go(.12,true,{me:.45}).v.x)<.3+Math.abs(go(.45,true,{me:.45}).v.x),'單手：不會往網子飄');
  assert(go(.9,true,{me:.4}).q<.6,'往外偏照扣');
  assert.equal(go(.75,false,{me:.75}).q,1,'離網 0.75 m 站著舉照舊');const mid=go(.62,false,{me:.62}).q;assert(mid>.4&&mid<1,'中間漸漸變：'+mid);
  assert.equal(go(.4,false,{rnd:0}).fault,null,'貼網舉不準，但不會多吹連擊');
  assert(go(.4,false,{second:false}).q>.4,'第一球接球不算');assert(go(.4,false,{second:false,third:true}).q>.4,'第三球送過網不算');
  // 手機：球會掉在貼網的地方 → 自動跳；離網遠、已經在空中、電腦版都不會
  const hop=(phone,lx,up,air)=>{const f=fixture(),{c}=f;Object.assign(c.VM,{on:true,phase:'rally',ai:new Map(),team:[['me'],[]]});c.vbSetPhone=()=>phone;c.vbSetTimeRing=()=>{};c.vbManualSetSnap=()=>0;c.vbCourt=()=>({c:COURT,lx:.4,lz:0});
    c.walk.x=.4;c.camera.position.set(.4,1.62,0);c.walk.air=air?{y:.5,vy:0}:null;c.vbManualSetPrepare(false);const H=c.vbManualSetHand(),b=ballAt(c);b.m.position.set(lx,H.y+up,H.z);b.v.set(0,-1,0);c.vbSetStep();return f.events.filter(e=>e==='attack').length;};
  assert.equal(hop(true,.35,1.4,false),1,'手機貼網自動跳');assert.equal(hop(true,1.1,1.4,false),0);assert.equal(hop(true,.35,1.4,true),0);assert.equal(hop(false,.35,1.4,false),0);assert.equal(hop(true,.35,5,false),0,'還早先不跳');
  console.log('PASS 貼網舉球：站著舉不準、跳起來單手舉照平常，手機自動跳');
}
{
  // 12-24 使用者「舉球吊球能不能決定要吊哪裡」：看左邊吊左邊、低頭越多越近、抬頭看球照舊三米線附近，都在界內
  const {c}=fixture();vm.runInContext(source('vbDumpSpot'),c);const ct={c:COURT,lx:.7,lz:0},p={x:.4,y:3,z:0};c.walk.x=.7;c.walk.z=0;
  const go=(dir,pitch)=>{c.walk.yaw=Math.PI/2+dir*Math.PI/180;c.walk.pitch=pitch;return c.vbDumpSpot(ct,p);};
  const far=go(0,0),mid=go(0,-.3),near=go(0,-.8),up=go(0,.6);assert(far.dep>6&&mid.dep<far.dep-1&&near.dep<mid.dep-1&&near.dep>=1.2,'低頭越多越近');assert(Math.abs(up.dep-3)<1e-9,'抬頭照舊三米線附近');assert(Math.abs(far.lz)<1e-6);
  const l=go(30,-.3).lz,r=go(-30,-.3).lz;assert(Math.abs(l+r)<1e-6&&Math.abs(l)>1.5,'左右照面向：'+l+' '+r);
  for(const d of [90,-90,180,75])for(const k of [0,-.8,.6]){const q=go(d,k);assert(Math.abs(q.lz)<=3.9&&q.dep<=6.7&&q.dep>=1.2,'界內 '+d);}
  console.log('PASS 舉球員吊球：看哪裡吊哪裡、落點都在界內');
}
{
  // 快攻瞄已經起跳的隊友：電腦、連線真人都算；攔網、站著、後排的不算；加入者用同步來的位置
  const {c}=fixture(),ct={c:COURT,lx:1.5,lz:0};c.vbCourt=()=>ct;
  const ai={x:1.2,z:.9,y:.5,vy:1,pose:5},peer={x:1.1,z:-2,y:0,pose:0};
  Object.assign(c.VM,{on:true,phase:'rally',host:true,six:true,team:[['me','ai1','p1'],[]],ai:new Map([['ai1',ai]])});c.NET.peers=new Map([['p1',peer]]);
  let J=c.vbManualSetJumpers(ct);assert.equal(J.length,1);assert.equal(J[0].id,'ai1');assert(Math.abs(J[0].x-1.1)<1e-9);
  const quick=()=>[...c.vbManualSetSpots(false)].filter(s=>s.kind==='quick');assert.equal(quick().length,1);assert.equal(quick()[0].id,'ai1');
  {   // 起跳的隊友：方向 15 度、力道 25% 內都幫；其他點還是 8 度、15%；角度太低舉不到＝提示抬高
    const p=new Vector(1.5,1.95,-.1),s=quick()[0],d=Math.hypot(s.x-p.x,s.z-p.z),yaw=Math.atan2(-(s.x-p.x),-(s.z-p.z)),need=c.vbManualSetNeed(d,s.y-p.y,60*deg);assert(need.rising);
    let f=c.vbManualSetAssist(p,{yaw:yaw+14*deg,angle:60*deg,speed:need.speed/1.22});assert(f.hit);assert.equal(f.spot.id,'ai1');assert(Math.abs(f.speed-need.speed)<1e-9);
    f=c.vbManualSetAssist(p,{yaw:yaw+18*deg,angle:60*deg,speed:need.speed});assert(!(f.hit&&f.spot.id));
    f=c.vbManualSetAssist(p,{yaw,angle:38*deg,speed:6});assert.equal(f.low,true);
  }
  {   // 12-24 使用者「舉給長攻但是快攻剛好可以打就把球打掉」：4 號位也對得準就算 4 號位；力道明顯是快攻才給跳起來的人
    const p=new Vector(1.5,1.95,.25),S=[...c.vbManualSetSpots(false)],o=S.find(s=>s.name==='4 號位'),m=S.find(s=>s.id),at=(s,a,k,y=0)=>{const d=Math.hypot(s.x-p.x,s.z-p.z);return c.vbManualSetAssist(p,{yaw:Math.atan2(-(s.x-p.x),-(s.z-p.z))+y*deg,angle:a*deg,speed:c.vbManualSetNeed(d,s.y-p.y,a*deg).speed*k});};
    for(const a of [63,68])for(const k of [.93,1,1.07])for(const y of [-3,0,3]){const f=at(o,a,k,y);assert(f.hit&&f.spot.name==='4 號位',`${a} 度舉 4 號位變成 ${f.spot&&f.spot.name}`);}
    for(const k of [.93,1,1.07])for(const y of [-3,0,3]){const f=at(m,68,k,y);assert(f.hit&&f.spot.id==='ai1','真的舉快攻要給跳起來的人');}
  }
  peer.y=.6;assert.equal(c.vbManualSetJumpers(ct).length,2);peer.pose=9;assert.equal(c.vbManualSetJumpers(ct).length,1);
  ai.blk={};assert.equal(c.vbManualSetJumpers(ct).length,0);ai.blk=null;
  c.VM.host=false;Object.assign(ai,{x:9,z:9,wx:1,wz:1.5});assert(Math.abs(c.vbManualSetJumpers(ct)[0].z-1.5)<1e-9,'joined players use synced positions');
  c.vm6Front=()=>false;assert.equal(c.vbManualSetJumpers(ct).length,0);assert.equal(quick().length,0,'沒有人來打快攻，就不瞄快攻點（12-25）');
  // 還沒有人跳：快攻點在球旁邊 0.9 m（往 4 號位那邊），跟著舉球的人走，換邊也一樣
  for(const sg of [1,-1])for(const z of [-1.2,.5]){const at={c:COURT,lx:sg*1.5,lz:z};c.vbCourt=()=>at;c.walk.x=sg*1.5;c.walk.z=z;c.walk.yaw=0;c.camera.position.set(sg*1.5,1.62,z);const H=c.vbManualSetHand();c.vm6Front=()=>true;c.VM.role={ai1:'MB'};c.vmSmallCount=()=>0;ai.y=0;ai.vy=0;ai.pose=0;ai.x=sg*1.4;ai.z=H.z+sg*1.2;const pos=c.vmPos;c.vmPos=()=>ai;const s=quick()[0];ai.z=H.z-sg*3;assert.equal(quick().length,0,'中間手離太遠：不瞄快攻點');c.vmPos=pos;assert(Math.abs((s.z-H.z)*sg-.9)<1e-9);assert(Math.abs(s.x)>=.7&&Math.abs(s.x)<=1.4&&Math.sign(s.x)===sg);}
  const route=(name,kind,a)=>[...c.vbManualSetRoute({name,kind},a*deg)].join();
  assert.equal(route('4 號位','set',70),'1,high');assert.equal(route('4 號位','set',40),'1,flat');assert.equal(route('3 號位','set',60),'2,high3');
  assert.equal(route('2 號位','set',70),'3,high');assert.equal(route('後排 5 號位','set',60),'7,line3');assert.equal(route('快攻','quick',60),'2,wheelQuick');
  assert.equal([...c.vbManualSetRoute(null,1)].join(),'0,');
  console.log('PASS quick set follows the jumping teammate; same route codes as the wheel');
}
{
  // 12-27 使用者「現在這樣要舉快攻要怎麼舉」「好，改」：手機新版點一下「舉」＝給跳起來的中間手；按住、沒人跳、接發球、舊版、電腦都照舊
  const {c}=fixture(),ct={c:COURT,lx:1.5,lz:0};c.vbCourt=()=>ct;c.vmSmallCount=()=>0;c.vmPos=()=>ai;
  const ai={x:1.2,z:.9,y:.5,vy:1,pose:5};Object.assign(c.VM,{on:true,phase:'rally',host:true,six:true,role:{ai1:'MB'},team:[['me','ai1'],[]],ai:new Map([['ai1',ai]])});
  const p=new Vector(1.5,1.95,-.1),J=s=>JSON.stringify(s),shot=(yaw,tap,sec=.1)=>({...c.vbManualSetShot(false,sec,yaw,.42),tap});
  for(const hy of [1.6,1.95,2.5,2.67,2.85,3])for(const z of [-1.8,-.9,.9,1.8])for(const y of [.05,.5,.9])for(const yaw of [0,1.5,-1.5,3]){p.y=hy;   // 2.5 以上＝自己也跳起來舉（貼網、球高會自動跳）
    ai.z=z;ai.y=y;const m=c.vbManualSetJumpers(ct)[0],f=c.vbManualSetAssist(p,shot(yaw,true));assert(f.hit&&f.spot.id==='ai1','看哪裡都給中間手');
    const T=Math.hypot(m.x-p.x,m.z-p.z)/(f.speed*Math.cos(f.angle)),h=p.y+f.speed*Math.sin(f.angle)*T-4.9*T*T,ex=p.x-Math.sin(f.yaw)*f.speed*Math.cos(f.angle)*T,ez=p.z-Math.cos(f.yaw)*f.speed*Math.cos(f.angle)*T;
    assert(T<.5&&Math.abs(h-m.y)<.05&&Math.hypot(ex-m.x,ez-m.z)<.02,`球要真的到他手上：${T.toFixed(2)} 秒、高差 ${(h-m.y).toFixed(2)}`);}
  p.y=1.95;ai.z=.9;ai.y=.5;const same=(why)=>{for(const yaw of [0,1.5,-1.5])assert.equal(J(c.vbManualSetAssist(p,shot(yaw,true))),J(c.vbManualSetAssist(p,shot(yaw,undefined))),why);};
  assert.equal(J(c.vbManualSetAssist(p,shot(1.5,true),true)),J(c.vbManualSetAssist(p,shot(1.5,undefined),true)),'接發球照舊');
  c.VM.role.ai1='OH';same('主攻跳起來不算');c.VM.role.ai1='MB';Object.assign(ai,{y:0,vy:0,pose:0});same('沒有人跳照舊');Object.assign(ai,{y:.5,vy:1,pose:9,blk:{}});same('攔網不算');
  const press=(sec,{phone=true,cam=true,back=false}={})=>{const f=fixture(),c=f.c;c.coarse=()=>phone;c.vbSetPhone=()=>phone;c.pfCam=()=>cam;c.vbManualSetSnap=()=>0;c.VM.on=true;c.VM.phase='rally';ballAt(c,0,.5);c.vbManualSetPrepare(back);const a=c.walk.setAim;a.snap=0;a.chargingAt=c.performance.now()-sec*1000;c.vbManualSetRelease();assert(c.walk.setQ,'有舉出去');return !!c.walk.setQ.manual.tap;};
  assert.equal(press(.12),true);assert.equal(press(.35),false,'按住放開照舊');assert.equal(press(.12,{phone:false}),false,'電腦照舊');assert.equal(press(.12,{cam:false}),false,'舊版照舊');assert.equal(press(.12,{back:true}),false,'背舉照舊');
  console.log('PASS 手機新版點一下「舉」就給跳起來的中間手，其他情況照舊');
}
{
  // 12-27 使用者「按下去後都先面4號位」：手機新版按「舉」轉到正對 4 號位，站哪裡、身體本來朝哪裡、2 對 2 或 6 對 6 都一樣；背舉、接發球、舊版照舊
  const go=({x=1.8,z=0,yaw=0,cam=true,back=false,second=true,six=false}={})=>{const f=fixture(),c=f.c;vm.runInContext(source('vbManualSetSnap'),c);c.vbSetPhone=()=>true;c.coarse=()=>true;c.pfCam=()=>cam;c.secondTouch=second;c.vbCourt=()=>({c:COURT,lx:1.8,lz:0});c.vmSmallCount=()=>0;Object.assign(c.VM,{on:true,phase:'rally',six,role:{}});Object.assign(c.walk,{x,z,yaw});ballAt(c,0,.5);
    const S=c.vbManualSetSpots(false).find(s=>s.name==='4 號位'),H=c.vbManualSetHand(),want=Math.atan2(-(S.x-H.x),-(S.z-H.z)),snap=c.vbManualSetSnap(back),d=yaw+snap-want;return {off:Math.abs(Math.atan2(Math.sin(d),Math.cos(d))),snap};};
  for(const six of [false,true])for(const x of [.4,1.8,3.2])for(const z of [-3,0,2])for(const yaw of [0,1.5,-1.5,3])assert(go({x,z,yaw,six}).off<1e-6,'按「舉」先正對 4 號位');
  for(const o of [{cam:false},{back:true},{second:false}])assert([0,1.5,-1.5,3].every(yaw=>Math.abs(go({...o,yaw}).snap)<=35*Math.PI/180+1e-9),'背舉、接發球、舊版：照舊最多轉 35 度');
  console.log('PASS 手機新版按「舉」先面向 4 號位，背舉、接發球、舊版照舊');
}
{
  // 12-30 GitHub 慢機器：放開舉球後等球碰到手的時間照遊戲走的時間數，不看時鐘。一格卡 550 毫秒時球只走 0.05 秒，放得準不能被判「沒碰到球」；球真的沒來，一樣 0.5 秒（手機 0.7 秒）就算沒碰到
  const go=(phone,raw,come)=>{const f=fixture(),c=f.c;c.coarse=()=>phone;c.vbSetPhone=()=>phone;c.pfCam=()=>phone;c.vbManualSetSnap=()=>0;c.VM.on=true;c.VM.phase='rally';let r='',now=1000,t=0;c.vbDoManualSet=()=>{r='碰到';};c.vbManualSetMiss=(k,n)=>{r=n;c.walk.setQ=null;};
    const b=ballAt(c,0,.6,0,-2),p=b.m.position;f.setTime(now);c.vbManualSetPrepare(false);c.walk.setAim.chargingAt=now-350;c.vbManualSetRelease();assert(c.walk.setQ,'放開要記著等球');
    while(!r&&t<3){const dt=Math.min(.05,raw);now+=raw*1000;f.setTime(now);t+=dt;c.VB.dt=dt;if(come){const h=dt*.7;p.y+=b.v.y*h-4.9*h*h;b.v.y-=9.8*h;}c.vbManualSetStep();}return {r,t};};
  for(const phone of [false,true]){for(const raw of [1/60,1/20,.55,.9])assert.equal(go(phone,raw,true).r,'碰到',`一格 ${raw.toFixed(2)} 秒，放得準要碰得到`);
    const n=go(phone,1/60,false);assert.equal(n.r,'沒碰到球');assert(Math.abs(n.t-(phone?.7:.5))<.04,'球沒來：等多久照舊 '+n.t);}
  console.log('PASS 機器很卡時舉球放得準也碰得到，球沒來照舊算沒碰到');
}
{
  // 背舉仰頭：只疊在畫面上，不改瞄準；0.9 秒內回正；按別的動作更快收回
  const {c}=fixture();c.walk.setAim=null;c.walk.pitch=.5;c.walk.backLook={t:0};let top=0,n=0,r;
  while((r=c.vbBackLook(1/60))&&n++<100)top=Math.max(top,r.pitch);assert(Math.abs(top-.55)<1e-9);assert.equal(c.walk.pitch,.5);assert(n>66&&n<=70);assert.equal(r?r.roll:0,0);assert.equal(c.walk.backLook,null);
  c.walk.backLook={t:0};c.walk.recv={};n=0;while(c.vbBackLook(1/60))n++;assert(n<=35);
  console.log('PASS back-set look-up never changes aim and returns');
}
{
  const f=fixture(),{c}=f;c.vbManualSetPrepare(false);f.setTime(1600);c.vbManualSetCancel();assert.equal(c.vbManualSetRelease(),false);assert(!c.walk.setQ);
  c.vbManualSetPrepare(false);c.walk.paused=true;c.vbManualSetRelease();assert.equal(c.walk.setAim,null);
  c.walk.paused=false;c.VM.on=true;c.VM.phase='serve';c.vbManualSetPrepare(false);assert.equal(c.walk.setAim,null);
  console.log('PASS cancel, pause and non-rally guards');
}
{
  const {c,events}=fixture();let grabs=0,serves=0,attacks=0;c.grabBall=()=>{grabs++;};c.vbTossStart=()=>(serves++,true);c.vbHeldAttack=()=>attacks++;c.vbChargeStart=()=>false;c.vbAtServeLine=()=>false;
  c.vbPrimaryDown();assert.equal(grabs,0,'沒有球時按扣球不會自己生球（2026-11-15 使用者要求）');
  c.walk.hold={};c.vbPrimaryDown();assert.equal(attacks,1);assert.equal(serves,0,'inside court is not serving');
  c.vbAtServeLine=()=>true;c.vbPrimaryDown();assert.equal(serves,1);
  c.walk.hold=null;c.VM.on=true;c.VM.phase='rally';c.vbPrimaryDown();assert.equal(grabs,0,'match cannot spawn another ball');
  c.vbManualSetPrepare(false);c.vbPrimaryDown();assert(c.walk.setAim);assert.equal(grabs,0);assert.equal(attacks,1);
  console.log('PASS primary click: practice pickup, held attack, baseline serve, no match ball duplication, set priority');
}
{
  const {c}=fixture();c.state.items=[{id:'court',type:'vb',x:0,z:0,rot:0}];
  for(const [x,z,expected] of [[8.9,0,false],[9.2,0,true],[-10,0,true],[10,4.6,false],[20,0,false]]) { c.walk.x=x;c.walk.z=z;assert.equal(c.vbAtServeLine(),expected); }
  assert(!source('vbHitAttack').includes("walk.keys.has('s')"));
  const tutorial=fs.readFileSync(path.join(root,'js/tutorial.js'),'utf8');assert(tutorial.includes('width: min(440px'));assert(tutorial.includes('font-size: 19px'));assert(tutorial.includes('top: 30vh'));
  console.log('PASS serve-area boundaries, S no shot modifier, larger left-middle tutorial panel');
}
{
  // 12-22 使用者「先做a,b 只給手機」B：手機提早放開（0.45～1 秒）不算失敗，記著等球到手上自動推出去；品質只照早多少扣一點。電腦照舊「太早了」
  const ts=fixture().c.VB.ts,fall=(t)=>{const g=t*ts;return 4*g+4.9*g*g;};
  const go=(phone,early)=>{const f=fixture(),{c}=f;c.PHONE_VIEW=phone;c.vbSetPhone=()=>phone;c.vbManualSetSnap=()=>0;c.vbSetTimeRing=()=>{};c.vbCourt=()=>null;inTutorial(c);c.vbManualSetPrepare(false);f.setTime(1600);const b=ballAt(c,0,fall(early),0,-4);c.vbManualSetRelease();
    const q=c.walk.setQ;for(let i=0;i<90 && c.walk.setQ;i++){const h=ts/60;b.m.position.y+=b.v.y*h-4.9*h*h;b.v.y-=9.8*h;f.setTime(1600+i*16.7);c.vbSetStep();}
    return {q,sets:f.events.filter(e=>e.type==='set').length,toast:c.toastLog.join('|')};};
  for(const e of [0.6,0.9]){const r=go(true,e);assert(r.q,'手機早 '+e+' 秒放開：記著等球');assert(Math.abs(r.q.manual.err+e)<.02,'早多少照記');assert.equal(r.sets,1,'球到手上自動推出去：'+r.toast);assert(!r.toast.includes('太早')&&!r.toast.includes('沒碰到'),r.toast);}
  { const r=go(false,0.6);assert(!r.q);assert(r.toast.includes('太早'),'電腦照舊太早就失敗'); }
  const f=fixture(),{c}=f,Q=(...a)=>c.vbManualSetQuality(...a);const pc=[Q(0,-.2,5,false,false),Q(0,-.45,5,false,false)];
  c.PHONE_VIEW=true;c.vbSetPhone=()=>true;assert.equal(Q(0,-.2,5,false,false),1);const q45=Q(0,-.45,5,false,false),q100=Q(0,-1,5,false,false);
  assert(q45>0.88 && q45<0.95,'手機早 0.45 秒約 9 折：'+q45);assert(Math.abs(q100-0.75)<0.01,'早 1 秒 75 折：'+q100);assert(Q(0,.3,5,false,false)<0.9,'手機太晚照舊扣多');
  c.PHONE_VIEW=false;c.vbSetPhone=()=>false;assert.equal(Q(0,-.2,5,false,false),pc[0]);assert.equal(Q(0,-.45,5,false,false),pc[1]);assert(pc[1]<=0.45,'電腦早 0.45 秒照舊扣很多');
  console.log('PASS 手機提早放開舉球：等球到再推、只扣一點；電腦不變');
}
