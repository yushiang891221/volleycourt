const assert=require('node:assert/strict'),vm=require('node:vm');
const {engine,source}=require('./tutorial-engine.cjs'),{spikeBot}=require('./spike-bot.cjs');
const { blockBot } = require('./block-bot.cjs');
// 球往下掉到高度 y 的時間和位置（照遊戲的拋物線、沒有空氣阻力；跟 tests/tut-lowfps.js whenAt 一樣）
function whenAt(b,y){const p=b.m.position,v=b.v,a=4.9,disc=v.y*v.y+4*a*(p.y-y);if(disc<0)return null;const t=(v.y+Math.sqrt(disc))/(2*a);return {t,x:p.x+v.x*t,z:p.z+v.z*t};}
function lesson(id,index){const f=engine();f.api.start(id);for(let i=0;i<index;i++){f.api.skip();f.advance();}return f;}
for(const side of [-1,1])for(const rotation of [0,37,90]){
 const f=engine(),c=f.c;c.state.items[0].rot=rotation;
 [c.walk.x,c.walk.z]=c.toWorldOf(c.state.items[0],side*5,0);f.api.startFull();
 assert(Math.abs(c.toLocalOf(c.coach.court,c.walk.x,c.walk.z)[0]-side*12)<1e-8);
 f.api.stop();
}
{
 const f=lesson('move',4);assert.equal(f.c.coach.ring,null);assert.equal(f.api.view().required,1);
 f.api.stop();
}
// A real serve must finish its trajectory; a first floor hit outside the goal never counts.
// 12-16 470190c：發球第一步改成瞄準（不用發），真的發球從第 1 步（原地拋站著打）開始
for(const miss of [false,true]){
 const f=lesson('serve',1),c=f.c;
 c.vbServeAim=()=>({tx:c.coach.zone.p.x+(miss?20:0),tz:c.coach.zone.p.z,court:c.coach.court,sg:c.coach.sg});
 f.until(()=>!!c.walk.hold);   // 從第 0 步跳過來：教練過一下才把球交到手上
 c.startServe('std');f.until(()=>!!c.coach.pending);
 assert.equal(f.api.view().reps,0);const ball=c.coach.ball;
 f.until(()=>c.coach.settled);
 assert(ball.floorHit);assert.equal(f.api.view().reps,miss?0:1);
 assert.equal(c.coach.ball,ball,'landing remains visible before the next feed');f.api.stop();
}
for(const id of ['atk','serve','block']){
 const f=lesson(id,0),c=f.c,bot=id==='atk'&&spikeBot(f),blk=id==='block'&&blockBot(f);
 c.vbServeAim=()=>({tx:c.coach.zone.p.x,tz:c.coach.zone.p.z,court:c.coach.court,sg:c.coach.sg});
 while(f.api.view().phase!=='complete'){
  const index=f.api.view().step;let lastHit=0,fed=null,spot=null;
  f.until(()=>f.api.view().phase==='success',()=>{
   const b=c.coach.ball;
   if(id==='atk'){
    if(index<3){bot.step(null);return;}   // 前三步＝助跑扣球（12-27）：自己跑、跳、放開，照畫面做就會過；做錯的情況在 verify-spike-teach.cjs
    if(!b||c.coach.settled||c.coach.pending)return;
    // 每顆都從離網 4 公尺開始、球舉到網前 → 像 tests/tut-lowfps.js 的 spikeBot：球一舉出來就站到擊球點後面（等於跑到位）
    if(b!==fed&&b.v.length()>1){fed=b;spot=null;const at=whenAt(b,c.EYE+.8+.75-.05);if(at){const Z=c.coach.zone.p,yaw=Math.atan2(at.x-Z.x,at.z-Z.z),fx=-Math.sin(yaw),fz=-Math.cos(yaw);spot={x:at.x-fx*.35+fz*.12,z:at.z-fz*.35-fx*.12};}}
    if(spot&&!c.walk.air&&!c.walk.jumpPrep){c.walk.x=spot.x;c.walk.z=spot.z;}
    const p=c.coach.zone.p;c.walk.yaw=Math.atan2(-(p.x-c.walk.x),-(p.z-c.walk.z));
    if(b.v.y<0&&b.m.position.y<4&&!c.walk.air){c.walk.vel=[0,0];c.vbJump('attack');}
    if(c.walk.air&&!c.walk.swing&&b.m.position.distanceTo(c.vbHand())<1)c.vbAttack(true,.5);
   }else if(id==='serve'){
    if(index===0)return;   // 瞄準：拿著球、落點圈在藍圈裡停 0.5 秒就算（vbServeAim 指著藍圈中心），不用發
    if(c.walk.hold&&!c.walk.serve&&!c.walk.jserve){if(index>=2)c.startJumpServe();else c.startServe('std');}
    if(index>=2&&c.walk.air&&c.walk.jserve?.ball.position.distanceTo(c.vbHand())<.7)c.jumpServeHit(index===3?'float':'jump',.8);
   }else{
    blk.step(null);   // 12-28 教練真的跳：走到、他跳了才跳、手移過去；做錯的情況在 verify-block-teach.cjs
   }
  },3000);
  assert.equal(f.api.view().reps,id==='serve'&&index===0||id==='atk'&&index===2||id==='block'&&index===1?2:1);   /* 2026-12-02：攻擊、發球、攔網每步一次（12-16 發球瞄準：近、遠各一次） */
  if(id!=='block')if(id!=='atk'||index===3)if(id!=='serve'||index>0)assert(c.coach.ball.floorHit);
  f.advance();
 }
 assert(f.api.progress().done[id]);assert.equal(c.balls.length,0);assert.equal(c.coach.objects.length,0);
}
{ // 12-28 使用者「至少要知道什麼時候要去舉球 怎麼去」：球傳到網前的黃圈，人在後面 → 要先跑過去；手機自動跑一秒 2.6 公尺也來得及；沒舉到，下一顆前回到後面
 const f=lesson('set',0),c=f.c,W=c.walk,local=(x,z)=>c.toLocalOf(c.coach.court,x,z);
 f.until(()=>c.coach.ball&&c.coach.ball.v.length()>1);
 const b=c.coach.ball,at=whenAt(b,2.3),R=c.coach.ring.position,d=Math.hypot(at.x-W.x,at.z-W.z);
 assert(Math.hypot(at.x-R.x,at.z-R.z)<.5,'球落在黃圈上');assert(d>2.2&&d<3.6,'要跑過去才舉得到（'+d.toFixed(2)+' 公尺）');assert(at.t/.7>d/2.6+.6,'看到球再跑來得及');
 W.x=R.x;W.z=R.z;f.until(()=>c.coach.settled);f.until(()=>c.coach.ball!==b&&c.coach.ball.v.length()>1);
 assert(Math.abs(local(W.x,W.z)[0])>4,'下一顆從後面再跑一次');f.api.stop();
}
// 12-16 舉球教學只剩 4／3／2 號位三步，第二球吊球那步拿掉了
assert.equal(require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/tutorial.js'),'utf8').match(/id: 'set', name: '舉球', count: (\d+)/)?.[1],'3');
// Shared action and sprint costs retain 70%, including role discounts.
{
 const c={VM:{on:false},staCfg:()=>({sprint:21,dive:39,spec:30}),STA_SPEC:{S:['dive']},clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};vm.createContext(c);vm.runInContext(source('staCost'),c);
 assert.equal(c.staCost('sprint','me'),.21);c.VM.on=true;assert(Math.abs(c.staCost('sprint','me')-.147)<1e-9);
 assert(Math.abs(c.staCost('dive','me')-.273)<1e-9);c.VM.six=true;c.VM.role={me:'S'};assert(Math.abs(c.staCost('dive','me')-.1911)<1e-9);
}
console.log('PASS tutorial v3: start position, stamina stage, landing-gated targets and misses, all attack/serve/block stages, five combined blocks, set lesson 3 steps, 30% lower match costs');
{
 const f=lesson('recv',2),c=f.c;c.coach.feed();const b=c.coach.ball;
 const goal=c.coach.zone.p;c.walk.yaw=Math.atan2(-(goal.x-c.walk.x),-(goal.z-c.walk.z));
 const [fx,fz]=c.vbFwd();b.m.position.set(c.walk.x+fx*.4,.8,c.walk.z+fz*.4);b.v.set(-fx*22,-5,-fz*22);
 c.vbDoReceive({b,dx:fx*.4,dz:fz*.4},false);
 assert(b.v.length()>10,'standing heavy reception actually sprays');
 f.until(()=>c.coach.settled);assert.equal(f.api.view().reps,0);f.api.stop();
}
{
 const f=lesson('recv',3),c=f.c;c.coach.feed();assert.equal(c.coach.zone,null);
 const b=c.coach.ball,[fx,fz]=c.vbFwd();b.m.position.set(c.walk.x+fx*.4,.25,c.walk.z+fz*.4);b.v.set(-fx*14,-6,-fz*14);
 c.vbDoReceive({b,dx:fx*.4,dz:fz*.4},true);
 assert(b.v.y>8);assert(b.m.position.y+b.v.y*b.v.y/19.6>3.5,'rescue has height for the next player');f.api.stop();
}
{ // 12-28 接球段沒接過一顆發球 → 第 2 步第一顆是對面底線發過來的，第二顆照舊近的教練輕拋；沒接到再發一次
 const f=lesson('recv',1),c=f.c,L=(b)=>c.toLocalOf(c.coach.court,b.m.position.x,b.m.position.z)[0]*c.coach.sg;
 for(const k of [0,1]){const was=c.coach.ball;f.until(()=>c.coach.ball&&c.coach.ball!==was&&c.coach.ball.v.length()>1);const b=c.coach.ball;assert(L(b)<-8.5,'從對面底線後面發');assert(b.m.position.y>2,'發球的高度');f.until(()=>L(b)>0);assert(b.m.position.y>2.43,'要過網');f.until(()=>c.coach.settled);assert(L(b)>2&&L(b)<9,'落在玩家這邊 '+L(b));}
 c.coach.repeat('recv',1,1);const was=c.coach.ball;f.until(()=>c.coach.ball&&c.coach.ball!==was&&c.coach.ball.v.length()>1);assert(L(c.coach.ball)>-5,'第二顆近的教練拋');f.api.stop();
}
console.log('PASS heavy standing reception misses the target; dive has no target and rises above 3.5m');
{ // 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：手機舉球課教比賽那一套：點一下快攻、按久平快和高球、往左右滑；舊版、電腦照舊的說法
 const {create}=require('../js/tutorial.js'),old=globalThis.document;let touch=true,neu=true;
 globalThis.document={body:{classList:{contains:()=>touch}}};
 const run=()=>{let now=0;const t=create({storage:null,now:()=>now,settings:()=>null,coach:{step:()=>null,start:()=>true,pv:{set4:()=>neu}}}),r=[];t.start('set');for(let i=0;i<3;i++){r.push(t.view().instruction);t.skip();now+=900;t.frame({});}return r;};
 const a=run();assert.match(a[0],/點一下「舉球」 低又快的快攻/);assert.match(a[1],/按久一點再放/);assert.match(a[2],/往左滑/);
 { // 真的照做會過關，做錯不會過、也不會退回去
  let now=0,did=null;const t=create({storage:null,now:()=>now,settings:()=>null,coach:{step:()=>null,start:()=>true,pv:{set4:()=>true,setDid:()=>did}}});t.start('set');
  const go=(d,w)=>{did=d;t.emit('set',{n:2});const v=t.view();assert.deepEqual([v.step,v.reps,v.phase],w,JSON.stringify([d,v.step,v.reps,v.phase]));for(let i=0;i<2;i++){now+=2000;t.frame({});}};
  go({k:3,qw:'',dir:''},[0,0,'running']);go({k:0,qw:'A',dir:''},[0,1,'success']);go({k:0,qw:'A',dir:''},[1,0,'running']);go({k:2,qw:'',dir:''},[1,1,'running']);go({k:2,qw:'',dir:''},[1,1,'running']);assert.match(t.view().instruction,/高球/);go({k:3,qw:'',dir:''},[1,2,'success']);go({k:3,qw:'',dir:'R'},[2,0,'running']);go({k:3,qw:'',dir:'L'},[2,1,'running']);go({k:0,qw:'C',dir:'R'},[2,2,'success']);}
 { // 12-30 舉球輔助三段：半輔助、關各教各的，關的教完說一次哪裡打開；字教舊的、照舊的算；上到一半換，那一步馬上照新選的重教
  let now=0,o=true,routed=null;const t=create({storage:null,now:()=>now,settings:()=>null,coach:{step:()=>null,start:()=>true,route:r=>{routed=r;},pv:{set4:()=>!o,setOld:()=>o,setDid:()=>({k:0,qw:'A',dir:''})}}});t.start('set');
  assert.match(t.view().instruction,/面向 4 號位 球到手上放開/);assert.equal(routed[2],'4 號位');t.emit('set',{n:2});assert.equal(t.view().phase,'running','舊的看舉到幾號位');
  o=false;now+=100;t.frame({});assert.match(t.view().instruction,/點一下「舉球」/);assert.equal(routed[2],'快攻');t.emit('set',{n:2});assert.equal(t.view().phase,'success');}
 { let now=0;const t=create({storage:null,now:()=>now,settings:()=>null,coach:{step:()=>null,start:()=>true,pv:{set4:()=>false,setOld:()=>true,setRaw:()=>true}}}),r=[];t.start('set');for(let i=0;i<3;i++){r.push(t.view().instruction);t.skip();now+=900;t.frame({});}assert.match(r[0],/跑到球下會面向左邊/);assert.match(r[1],/往右拖/);assert.match(r[2],/再往右拖/); }
 neu=false;for(const x of run())assert.match(x,/力道到亮色區/);
 neu=true;touch=false;for(const x of run())assert.doesNotMatch(x,/往左滑|「舉球」/);
 globalThis.document=old;console.log('PASS 舉球課：手機新版教比賽那一套（點一下、按久、往哪滑），照做會過；舊版和電腦照舊');
}
