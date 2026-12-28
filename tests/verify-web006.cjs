const assert=require('node:assert/strict'),fs=require('node:fs');
const {create,sections}=require('../js/tutorial.js');
const {engine:baseEngine,Vector,source}=require('./tutorial-engine.cjs');
// 12-17 修檢查：接球判定後來改看接球平台那一圈（vbRecvZone，提交 7d740ba「自己的手跟球互動更即時」），vbRecvStep 會用到，
//   共用的教學環境沒抽這個函式 → 這裡照遊戲原樣補抽進去
function engine(){const f=baseEngine();require('node:vm').runInContext(source('vbRecvZone'),f.c);return f;}
function whenAt(b,y){const p=b.m.position,v=b.v,a=4.9,disc=v.y*v.y+4*a*(p.y-y);if(disc<0)return null;const t=(v.y+Math.sqrt(disc))/(2*a);return {t,x:p.x+v.x*t,z:p.z+v.z*t};}
function fixture(id,step=0){
 let time=1000;const memory=new Map();let rounds=0;const progress=[];
 const api=create({now:()=>time,storage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},coach:{step:()=>({x:4,z:0}),repeat:()=>({x:4,z:0}),progress:v=>progress.push(v),roundComplete:()=>rounds++}});
 const state={x:0,z:0,yaw:0,locked:true,focused:true,crouch:false,sprint:false,stamina:1,air:false};
 function tick(patch={},ms=100){Object.assign(state,patch);time+=ms;api.frame({...state});}
 function wait(ms=900){for(let i=0;i<Math.ceil(ms/100);i++)tick();}
 api.start(id);for(let i=0;i<step;i++){api.skip();tick({},800);}
 return {api,tick,wait,progress,memory,state};
}
{
 const f=fixture('move',1);f.tick({x:4});assert.equal(f.api.view().reps,0);
 f.wait(500);assert(f.api.view().fraction>.4);f.tick({x:0});assert.equal(f.api.view().fraction,0);
 for(let r=0;r<3;r++){f.tick({x:4});f.wait(1000);assert.equal(f.api.view().reps,r+1);if(r<2)f.wait();}
 assert.equal(f.api.view().phase,'success');assert(f.progress.includes(1));
}
{
 const f=fixture('move',5);f.tick({x:4,crouch:true});f.wait(500);f.tick({crouch:false});assert.equal(f.api.view().fraction,0);
 f.tick({x:0,crouch:true});f.wait(3500);assert.equal(f.api.view().reps,0);
 f.tick({x:4});f.wait(500);f.tick({focused:false});assert.equal(f.api.view().fraction,0);
 f.tick({focused:true});f.wait(1000);assert.equal(f.api.view().reps,1);
}
{
 const f=fixture('move',2);for(let i=0;i<100;i++)f.tick({yaw:i%2?.4:0});assert.equal(f.api.view().reps,0,'wiggling does not substitute for 360 degrees');
 for(let r=0;r<1;r++){for(let i=0;i<64;i++)f.tick({yaw:f.state.yaw+.1});assert.equal(f.api.view().reps,r+1);if(r<0)f.wait();}
 assert.equal(f.api.view().phase,'success');
}
{
 const f=fixture('move',3);f.tick({x:4});f.wait(4000);assert.equal(f.api.view().reps,0,'must look before walking');
 f.tick({x:0,yaw:-Math.PI/2});f.tick({x:4});f.wait(1000);assert.equal(f.api.view().reps,1);
 const sprint=fixture('move',4);sprint.tick({x:4,sprint:true,stamina:1});assert.equal(sprint.api.view().reps,0);
 sprint.tick({stamina:.5});assert.equal(sprint.api.view().fraction,.5);sprint.tick({stamina:0});assert.equal(sprint.api.view().reps,1);
}
for(const [id,step,event,data] of [['recv',1,'recv',{}],['recv',2,'recv',{crouch:true}],['recv',3,'recv',{dive:true}],['atk',0,'spike',{}],['atk',1,'spike',{}],['atk',2,'spike',{}],['atk',3,'atk',{tip:true}],['serve',0,'aim',{}],['serve',1,'serve',{type:'std'}],['serve',1,'serve',{type:'float'}],['serve',2,'serve',{type:'jump'}],['serve',3,'serve',{type:'jfloat'}]]){
 const f=fixture(id,step),count=f.api.view().required;
 for(let r=0;r<count;r++){
  if(id==='recv'&&step===3){for(let n=0;n<3;n++)f.api.emit('recvMiss');f.api.emit('dive');assert.equal(f.api.view().reps,r,'dive alone never counts');}
  const two=id==='recv'&&step===1&&r===1;   // 12-19 接 2 顆要一顆 V、一顆 Q 上手接：兩顆都用 V 不算
  if(two){f.api.emit(event,data);assert.equal(f.api.view().reps,1,'兩顆都用 V 不算');}
  const d=two?{...data,overhead:true}:data;
  f.api.emit(event,d);assert.equal(f.api.view().reps,r+1);
  f.api.emit(event,d);assert.equal(f.api.view().reps,r+1,'one attempt cannot count twice');
  if(r<count-1){assert.equal(f.api.view().phase,'running');f.wait();}
 }
 assert.equal(f.api.view().phase,'success');
}
const routeGroups=[[[1,'high']],[[2,'high3']],[[3,'high']]];   // 12-16 舉球只剩 4、3、2 號位各一顆
for(const [step,group] of routeGroups.entries()){
 const f=fixture('set',step);let done=0;
 for(const [n,v] of group)for(let i=0;i<1;i++){assert(f.api.view().instruction.includes('本球'));f.api.emit('set',{n,v});assert.equal(f.api.view().reps,++done);if(done<group.length)f.wait();}
 assert.equal(f.api.view().phase,'success');
}
for(const section of sections){const f=fixture(section.id);for(let i=0;i<section.count;i++){f.api.skip();f.tick({},800);}assert.equal(f.api.progress().done[section.id],undefined,'按略過不算學會');assert.equal(f.api.view().phase,'complete');f.api.stop();f.api.emit('recv');assert.equal(f.api.view().phase,'closed');}
console.log('PASS 1-second continuous holds, leave/release/focus resets, one 360-degree turn, look-before-walk, exhaustion, three valid repetitions and no failure bypass');
// Real game coordinates, geometry, ball physics and contact paths.
for(const side of [-1,1])for(const rotation of [0,37,90]){
 const f=engine(),c=f.c;c.state.items[0].rot=rotation;[c.walk.x,c.walk.z]=c.toWorldOf(c.state.items[0],side*5,0);f.api.start('move');
 for(const [rep,d] of [[0,9],[1,6],[2,3]]){const p=c.coach.moveTarget(1,rep),[x,z]=c.toLocalOf(c.state.items[0],p.x,p.z);assert(Math.abs(x-side*d)<1e-8);assert(Math.abs(z)<1e-8);}
 c.coach.progress(.5);assert.equal(c.coach.ring.userData.progress.geometry.drawRange.count,360);c.coach.progress(0);assert.equal(c.coach.ring.userData.progress.visible,false);f.api.stop();assert.equal(c.coach.objects.length,0);
}
for(const index of [1,2,3]){
 const f=engine(),c=f.c;f.api.start('recv');for(let i=0;i<index;i++){f.api.skip();f.advance();}
 let contacts=0;c.tutEv=(name,data,ball)=>{if(name==='recv'){contacts++;if(c.walk.recv)c.vbReceiveEnd();}if(c.coach.event(name,data,ball))f.api.emit(name,data);};
 {const real=c.window.VBTutorial.emit;c.window.VBTutorial.emit=(n,d)=>real(n,index===1&&n==='recv'&&c.window.VBTutorial.view().reps===1?{...d,overhead:true}:d);}   /* 12-19 接球第二步要一顆 V、一顆 Q：這裡只驗 V 接球的物理，第二顆當作 Q 上手接（規則本身上面單獨驗） */
 f.until(()=>f.api.view().phase==='success',()=>{
  const b=c.coach.ball;if(!b || c.coach.settled || c.coach.pending)return;
  const incoming=c.coach.incoming();
  c.walk.crouch=index===2;
  if(index===3){if(c.coach.toss)return;const pr=c.vbPredict(b.m.position,b.v,c.BALL_R);if(pr && pr.t<.5 && !c.walk.dive && !c.walk.down){c.walk.keys.add('shift');c.vbReceive();}}
  else if(incoming && !c.coach.toss && b.v.length()>1){   /* 12-16 接球時機決定球路：站到碰球點後面、面向舉球區，球到前 0.32 秒按（同 tests/tut-lowfps.js recvBot） */
   const at=whenAt(b,index===2?.56:.91);if(!at)return;const Z=c.coach.zone.p,yaw=Math.atan2(at.x-Z.x,at.z-Z.z),fx=-Math.sin(yaw),fz=-Math.cos(yaw);
   c.walk.x=at.x-fx*.42;c.walk.z=at.z-fz*.42;c.camera.position.x=c.walk.x;c.camera.position.z=c.walk.z;c.walk.yaw=yaw;
   if(at.t<=.32 && !c.walk.recv)c.vbReceive();
  }
 },2400);
 {const need=index===3?1:2;assert.equal(f.api.view().reps,need);assert.equal(contacts,need);}   /* 2026-12-02：接球兩顆、撲球一顆 */assert(c.coach.path,'trajectory hint exists');
 if(index>=2){assert.equal(c.coach.coach.g.position.y,.85,'hitter stands on platform');assert.equal(c.coach.ball.lk,'bump','spike was actually received');}
 f.api.stop();assert.equal(c.balls.length,0);assert.equal(c.coach.objects.length,0);
}
console.log('PASS actual physics: three chance balls, three crouched spike receptions and three successful spike dives, platform and trajectory hints, cleanup');
module.exports={engine,Vector,source};

{
 const f=engine(),c=f.c;f.api.start('set');
 for(let step=0;step<routeGroups.length;step++){
  f.until(()=>f.api.view().phase==='success',()=>{
   const b=c.coach.ball;if(!b || c.coach.settled || b.v.y>=0 || b.m.position.y>=2.6 || c.walk.setQ || c.coach.pending)return;
   const [n,v]=routeGroups[step][f.api.view().reps];
   const at=c.coach.world(1.8,c.coach.setZ);c.walk.x=at.x;c.walk.z=at.z;   // 12-28 球傳到網前的黃圈，要先跑過去
   c.vbSet(n,v,true);
  },6000);assert.equal(f.api.view().reps,routeGroups[step].length);f.advance();
 }
 assert.equal(f.api.view().phase,'complete');f.api.stop();   /* 12-16 舉球只剩三步（第二球吊球拿掉了） */
}
{
 const f=engine(),c=f.c;f.api.start('move');for(let i=0;i<4;i++){f.api.skip();f.advance();}
 assert.equal(c.STA.v,1);
 f.until(()=>f.api.view().phase==='success',()=>{c.walk.keys.add('shift');c.walk.vel=[3,0];c.staSprint(true,1/60);},1800);
 assert.equal(f.api.view().reps,1);assert.equal(c.STA.v,0);f.api.stop();
}
console.log('PASS actual wheel setting contacts complete all three stages; real stamina drains from full to empty for one sprint round');
