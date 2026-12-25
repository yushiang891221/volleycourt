require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
const assert=require('node:assert/strict'),vm=require('node:vm');
const {engine,Vector,source}=require('./tutorial-engine.cjs');
// Execute the actual setter, including both court sides and rotated courts.
for(const side of [-1,1])for(const rot of [0,37,90]){
  const {c}=engine(); const court=c.state.items[0];court.rot=rot;
  const [x,z]=c.toWorldOf(court,side*1.5,.7);c.walk.x=x;c.walk.z=z;c.camera.position.set(x,1.62,z);
  let shot;c.vbSendSet=(b,tx,tz,ty,T)=>{shot={tx,tz,ty,T};};
  const ball=()=>({m:{position:new Vector(x,1.92,z)},v:new Vector()});
  for(const [n,expectedZ] of [[7,side*3],[4,0],[5,-side*3]]){
    c.vbDoSet(ball(),n,1,.3,'line3',true);
    const [lx,lz]=c.toLocalOf(court,shot.tx,shot.tz);
    assert(Math.abs(lx-side*3)<1e-8);assert(Math.abs(lz-expectedZ)<1e-8);
  }
  c.vbDoSet(ball(),2,1,.3,'wheelQuick',true);
  assert(Math.hypot(shot.tx-x,shot.tz-z)<.3);assert.equal(shot.T,.3);assert.equal(shot.ty,2.27);
  assert.equal(c.walk.turn,null,'wheel never rotates camera on contact');
}
console.log('PASS rear 5/6/1 target three-meter line on both sides and rotated courts; A quick above setter');
for(const count of [1,2,3,4,5,6])for(const targetZ of [-2.8,2.1]){
  const {c}=engine();c.walk.x=1.2;c.walk.z=.2;c.camera.position.set(1.2,1.62,.2);
  c.VM={on:true,host:false,six:count!==2,team:[['me',...Array.from({length:count-1},(_,i)=>'a'+i)],Array.from({length:count},(_,i)=>'b'+i)],role:{a0:'MB'},poss:[null,null],ai:new Map()};
  c.vmSide=()=>1;c.VB=c.VB||{ts:.7};c.vmTeamOf=()=>0;c.vmL=(x,z)=>[x,z];c.vmW=(x,z)=>[x,z];c.vm6Front=()=>true;c.vmPos=()=>({x:1.1,z:targetZ});c.vmPosNow=id=>c.vmPos(id);
  c.MREC={local:{sets:{}}};let shot;c.vbSendSet=(b,tx,tz,ty,T)=>{shot={tx,tz,ty,T};};
  c.vbDoSet({m:{position:new Vector(1.2,1.92,.2)}},2,1,.3,'wheelQuick',true);
  if(count===6){assert.equal(shot.tx,1.1);assert.equal(shot.tz,targetZ);}
  else assert(Math.hypot(shot.tx-1.2,shot.tz-.2)<.3);
  // 12-25 使用者「舉快攻給 AI 他都來不及」：隊友是電腦 → 每種人數都舉給他。跳起來的又低又快送到手上（他離網多遠就送多遠），還在地上的給他時間跑過來
  if(count===1)continue;
  for(const air of [true,false]){
    const a={x:2.3,z:targetZ,y:air?.6:0,vy:0,pose:0};c.VM.ai=new Map([['a0',a]]);c.vmPos=id=>id==='a0'?a:{x:6,z:0};const b={m:{position:new Vector(1.2,1.92,.2)}};
    for(const v of ['wheelQuick','quick']){shot=null;c.vbDoSet(b,2,1,.3,v,true);assert.equal(b.setTo,'a0','跟裁判說給誰');
      if(air){assert(Math.abs(shot.tx-2.2)<1e-9&&shot.tz===targetZ);assert(shot.T<=.3);}
      else{assert(shot.T>=.75&&shot.ty>=3.2,'還沒跳：要給他時間');assert(Math.sign(shot.tz-.2)===Math.sign(targetZ-.2)&&Math.abs(shot.tz-.2)>=.9&&shot.tx<=1.4,'舉到他那一邊的網前');}}
    a.pose=9;c.vmQuickMate(1.2,.2)&&assert.fail('在攔網的人不能當快攻手');
  }
}
console.log('PASS 真人隊友：6 對 6 跟人、1～5 人 A 快；電腦隊友：每種人數都舉給他，還沒跳就給時間');
// Regression: stale player jump data on the ball must never determine an AI's fault.
for(const side of [-1,1])for(const rotation of [0,.65,Math.PI/2]){
  const cs=Math.cos(rotation),sn=Math.sin(rotation);
  const world=(x,z)=>[12+x*cs-z*sn,-8+x*sn+z*cs];
  const local=(x,z)=>[(x-12)*cs+(z+8)*sn,-(x-12)*sn+(z+8)*cs];
  for(const test of [
    {take:3.4,now:2.2,stale:1,fault:false},
    {take:5,now:4,stale:1,fault:false},
    {take:2,now:3.4,stale:5,fault:true},
    {take:2,now:2,stale:5,height:2.48,fault:false},
    {take:2,now:4,stale:1,ground:true,fault:false}
  ]){
    const [jx,jz]=world(test.take*side,.7),ai={x:test.now*side,z:.7,y:test.ground?0:.5,vy:0,jp:{x:jx,z:jz}};
    const b={m:{position:{x:0,z:0,y:test.height||3}},jump0:world(test.stale*side,0)};let fault='';
    const c={VM:{on:true,host:true,six:true,phase:'rally',ai:new Map([['ai',ai]]),touch:{team:0,n:2,last:'setter'},poss:[null,null]},balls:[b],NET:{on:false},state:{net:'men'},NETS:{men:{h:2.43}},BALL_R:.105,walk:{},vmTeamOf:()=>0,vmPerfTouch(){},vm6Idx:()=>4,vmSmallCount:()=>false,vmMe:()=> 'me',vmName:()=> 'AI',vmW:world,vmL:local,vmPoint:(team,why)=>{fault=why;},vm6SetterFor:()=>null,vm6AttackerFor:()=>null};
    vm.runInNewContext(require('./engine-for-tests.cjs').rulesScript(require('fs').readFileSync(require('path').join(__dirname,'..','gym.html'),'utf8'))+source('vmOnTouch'),c);   /* B2 */c.vmOnTouch(b,'ai','spike');
    assert.equal(!!fault,test.fault,JSON.stringify({side,rotation,test,fault}));
  }
}
console.log('PASS AI uses own takeoff, ignores stale ball data, permits forward drift and below-net contact; both sides/rotations');
