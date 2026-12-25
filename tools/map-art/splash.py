# 泥水花：真的丟幾千顆水珠照拋物線飛，黏在一起的算成一片水（metaball），打光後存成 8 格連續圖（4x2，每格 256）
import numpy as np, sys
from PIL import Image

def gf(a,s):
    k=np.exp(-np.arange(-4,5)**2/(2*s*s)); k/=k.sum()
    for ax in (0,1): a=sum(np.roll(a,i-4,ax)*k[i] for i in range(9))
    return a
r=np.random.default_rng(4); N=2600; F=256; SS=2; W=F*SS
# 一圈往外斜的水冠＋中間一柱＋零星水珠；單位公尺，畫面寬 1.6、高 1.6（底部留 8%）
J=38; M=46; az=np.linspace(0,2*np.pi,J,endpoint=False)+r.normal(0,.1,J); lo=r.random(J)<.45; ej=np.where(lo,r.uniform(.38,.8,J),r.uniform(.95,1.45,J)); vj=np.where(lo,r.uniform(1.9,3.3,J),r.uniform(2.6,4.5,J)); wj=r.uniform(.6,1.25,J)
s=np.tile(np.linspace(.1,1,M)**.8,J); j=np.repeat(np.arange(J),M); wob=np.sin(s*r.uniform(6,12,J)[j]+j)*.05; e=ej[j]+wob*.5; aa=az[j]+wob; v=vj[j]*s; vx=np.cos(aa)*np.cos(e)*v; vz=np.sin(aa)*np.cos(e)*v; up=np.sin(e)*v
rad=(.0135*(1-s)**.6+.0048)*wj[j]*r.uniform(.8,1.2,J*M); rad=np.where(s>.985,.0105*wj[j],rad); gap=np.sin(s*r.uniform(26,44,J)[j]+j*2.1)*.5+.5; x0=np.cos(aa)*.1; z0=np.sin(aa)*.1
D0=1000; a=r.uniform(0,6.283,D0); de=np.clip(r.normal(1.12,.27,D0),.35,1.5); dv=4.7*r.beta(2.2,2.0,D0)*(.72+.28*np.sin(a*5+1)); q=np.cos(de)*dv*1.15; s=np.concatenate([s,np.full(D0,2.)]); gap=np.concatenate([gap,np.ones(D0)]); vx=np.concatenate([vx,np.cos(a)*q]); vz=np.concatenate([vz,np.sin(a)*q]); up=np.concatenate([up,np.sin(de)*dv]); rad=np.concatenate([rad,r.uniform(.0025,.0105,D0)*r.uniform(.6,1.15,D0)]); x0=np.concatenate([x0,np.cos(a)*.08]); z0=np.concatenate([z0,np.sin(a)*.08]); N=len(s); kind=np.zeros(N)
sheet=out=Image.new('RGBA',(F*4,F*2))
for f in range(8):
    t=[.045,.1,.17,.25,.34,.44,.55,.68][f]; x=x0+vx*t; y=up*t-4.9*t*t; z=z0+vz*t; ok=(y>-.03)&((gap>np.clip((t-.05)*3.0,0,.95)*np.clip(s*1.6,.5,1))|(s>1)); rr=rad*np.where(s>1,1,np.clip(1.25-t*.55,.7,1.3))
    H=np.zeros((W,W),np.float32); D=np.full((W,W),-9,np.float32); S=W/1.6
    for i in np.nonzero(ok)[0]:
        R=max(1.3,rr[i]*S*1.75); cx=(x[i]/1.6+.5)*W; cy=W*.92-y[i]*S; x1,x2,y1,y2=int(max(0,cx-R)),int(min(W,cx+R+1)),int(max(0,cy-R*1.35)),int(min(W,cy+R*1.35+1))
        if x2<=x1 or y2<=y1: continue
        X,Y=np.meshgrid(np.arange(x1,x2)-cx,(np.arange(y1,y2)-cy)/1.25); q=np.clip(1-(X*X+Y*Y)/(R*R),0,1)**2; H[y1:y2,x1:x2]+=q; D[y1:y2,x1:x2]=np.where(q>.2,np.maximum(D[y1:y2,x1:x2],z[i]),D[y1:y2,x1:x2])
    h=np.minimum(H,5); al=np.clip((H-.34)/.3,0,1); hh=gf(np.log1p(np.clip(H,0,14)),1.0)*8.5; gy,gx=np.gradient(hh); n=np.stack([-gx,-gy,np.full_like(gx,1.0)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    L=np.array([.45,-.72,.53]); d=np.clip((n*L).sum(-1),0,1); hv=np.array([.25,-.45,.86]); sp2=np.clip((n*hv/np.linalg.norm(hv)).sum(-1),0,1)**38; thick=np.clip(H/3.2,0,1)[...,None]
    c=np.array([.62,.53,.41])*(1-thick)+np.array([.40,.32,.225])*thick; c=c*(.5+.75*d[...,None])+np.array([.95,.93,.88])*sp2[...,None]*.7; al*=.58+.28*np.clip(H/2.5,0,1)
    m=H.copy()
    for _ in range(9): m=gf(m,3.2)
    hz=np.clip(m*.8-.04,0,.34)*[1,1,1,.9,.7,.5,.3,.15][f]; hc=np.array([.45,.365,.265]); a0=al[...,None]; a1=a0+hz[...,None]*(1-a0); c=(np.clip(c,0,1)*a0+hc*(hz[...,None]*(1-a0)))/np.maximum(a1,1e-3); al=a1[...,0]
    im=np.concatenate([np.clip(c,0,1),al[...,None]],-1); im=(im*255).astype(np.uint8); cell=Image.fromarray(im,'RGBA')
    A=np.asarray(cell,np.float32)/255; A[...,:3]*=A[...,3:]; A=A.reshape(F,SS,F,SS,4).mean((1,3)); A[...,:3]/=np.maximum(A[...,3:],1e-3); A[...,:3]=np.where(A[...,3:]<.02,np.array([.36,.27,.17]),A[...,:3]); A[:2]=[.36,.27,.17,0]; A[-2:]=[.36,.27,.17,0]; A[:,:2]=[.36,.27,.17,0]; A[:,-2:]=[.36,.27,.17,0]
    sheet.paste(Image.fromarray((np.clip(A,0,1)*255).astype(np.uint8),'RGBA'),((f%4)*F,(f//4)*F))
sheet.save(sys.argv[1],quality=86,method=6,exact=True); bg=Image.new('RGBA',sheet.size,(92,78,62,255)); bg.alpha_composite(sheet); bg.convert('RGB').save(sys.argv[2],quality=90)
