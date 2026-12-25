'use strict';
// 2 對 2 電腦舉給真人：看他往哪跑，舉到他會跑到的地方；不背舉、不要他繞過舉球員（12-26 使用者「2vs2 好像不太會刻意背舉…不然隊友還會要繞去另一邊」「要，先量再改」）
//   真的比賽核心打，真人那位接第一球、過一下子才斜斜往網前跑。用法：node tests/verify-ai-set-run.cjs（W＝接完幾秒起跑、R＝哪種跑法、SEED）
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');const D=path.join(__dirname,'../server/match/');let bad=0,all=0,round=0;
(async()=>{const {createGameCore}=await import(pathToFileURL(D+'game-core.mjs').href),venue=fs.readFileSync(D+'venue-bs-shenjing.json','utf8');
const runs={'直直往前':z=>z,'往中間切 1.5 m':z=>z-Math.sign(z||1)*1.5,'往外拉 1.5 m':z=>Math.max(-3.8,Math.min(3.8,z+Math.sign(z||1)*1.5)),'跑到另一邊 3 m':z=>z-Math.sign(z||1)*3};
for(const [nm,goal] of Object.entries(runs).filter((_,i)=>!process.env.R||process.env.R.includes(i)))for(const wait of (process.env.W||"1.1,1.4").split(",").map(Number)){const L=[];for(const seed of (process.env.SEED||"11,222").split(",").map(Number)){let clock=1e5,ph='',k0='',plan=null,pass=0;const H='hum',g=createGameCore({env:{performance:{now:()=>clock}}}),V=g.VM;g.setState(JSON.parse(venue));g.walk.x=40;g.walk.z=40;g.GAME_RNG.s=seed;g.NET.peers.set(H,{x:0,z:0,y:0,ball:null,pose:0});const me=g.NET.peers.get(H);g.vmApplyRoomRules({lv:3,to:99,bestOf:1,tactics:'roles'});
 const BL=(b)=>{const p=b.m.position,[x,z]=g.vmL(p.x,p.z),[x1,z1]=g.vmL(p.x+b.v.x,p.z+b.v.z);return{x,z,y:p.y,vx:x1-x,vz:z1-z,vy:b.v.y,g:9.8-(b.acc?b.acc.y:0)}},PR=(B,y)=>{const d=B.vy*B.vy+2*B.g*(B.y-y);if(d<0)return null;const t=(B.vy+Math.sqrt(d))/B.g;return t>0?{x:B.x+B.vx*t,z:B.z+B.vz*t,t}:null};
 const c=g.state.items.find(i=>i.type==='vb');g.vmStart(c,-1,null,[],[[H,null],[null,null]]);let P={x:6,z:2},v={x:0,z:0};const put=()=>{const [x,z]=g.vmW(P.x,P.z);me.x=x;me.z=z};
 for(let i=0;i<60*150&&V.phase!=='over';i++){clock+=1000/60;const sd=g.vmSide(0);if(V.phase==='serve'&&ph!=='serve'){V.whT=clock;V.serveAt=V.t+.5;const s=(pass%2?1:-1);P={x:sd*5.5,z:s*2};plan=null}ph=V.phase;if(V.next)V.next.at=Math.min(V.next.at,V.t+.3);
  let to=null;const b=V.phase==='rally'?V.ball:null,T=V.touch;if(b){const B=BL(b);if(T.team!==0||T.blk){const p=PR(B,.9);if(p&&p.x*sd>.5&&B.vx*sd>0&&Math.abs(p.z)<4.8)to={x:p.x,z:p.z}}
    else if(plan){if(V.t-plan.t>=wait)to={x:sd*2.2,z:plan.z}}
    if((T.team!==0||T.blk)&&B.x*sd>.3&&b.v.y<0&&B.y<1.05&&B.y>.25&&Math.hypot(P.x-B.x,P.z-B.z)<1.3){const p=b.m.position,TT=[1.25,1.5,1.75][pass++%3],[tx,tz]=g.vmW(sd*1.9,-B.z*.3),V3=p.constructor;g.vbLaunch(b,p.clone(),new V3((tx-p.x)/TT,(2.5-p.y)/TT+4.9*TT,(tz-p.z)/TT),'bump',.9,false,H);g.vmOnTouch(b,H,'bump');plan={t:V.t,z:goal(P.z)}}}
  const dx=to?to.x-P.x:0,dz=to?to.z-P.z:0,l=Math.hypot(dx,dz),sp=Math.min(5,l*8),wx=l>.02?dx/l*sp:0,wz=l>.02?dz/l*sp:0,kk=Math.min(1,8/60);v.x+=(wx-v.x)*kk;v.z+=(wz-v.z)*kk;P.x+=v.x/60;P.z+=v.z/60;put();
  g.step(1/60);const k=V.srvSeq+'|'+T.team+'|'+T.n+'|'+T.last;
  if(V.phase==='rally'&&V.touch.team===0&&V.touch.n===2&&V.ai.has(V.touch.last)&&plan&&!plan.done&&V.ball){plan.done=1;const a=V.ai.get(V.touch.last);if(a.pose===2||a.pose===23||a.pose===3){const q=BL(V.ball),p=PR(q,2.9);if(p)L.push({gap:(p.z-plan.z),d:Math.abs(p.z-plan.z),run:Math.abs(v.z),back:a.pose===23||(P.z-a.z)*(p.z-a.z)<0&&Math.abs(P.z-a.z)>.4&&Math.abs(p.z-a.z)>.4,out:Math.abs(p.z)>4.3})}}}
 }
 all+=L.length;bad+=L.filter(r=>r.d>1).length;round+=L.filter(r=>r.back).length;const m=L.map(r=>r.d).sort((a,b)=>a-b);console.log(`${nm.padEnd(12)}　接完 ${wait} 秒才起跑：${L.length} 球｜舉球那一刻還在左右跑 ${L.filter(r=>r.run>.8).length}｜球離他的打點左右差 中間 ${m.length?m[m.length>>1].toFixed(1):'-'} m、差 1 m 以上 ${L.filter(r=>r.d>1).length}｜要繞過舉球員 ${L.filter(r=>r.back).length}｜太貼邊 ${L.filter(r=>r.out).length}`)}
if(all<80)throw new Error('量到的球太少 '+all);if(bad>all*.06)throw new Error(`球離真人要去的地方 1 m 以上的太多：${bad}／${all}`);if(round>1)throw new Error('要真人繞過舉球員 '+round+' 球');console.log(`PASS 2 對 2 舉到真人跑的方向：${all} 球，差 1 m 以上 ${bad}，要繞過舉球員 ${round}`);
})().catch(e=>{console.error(e);process.exit(1)});
