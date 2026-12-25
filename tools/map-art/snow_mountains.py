# 雪地的遠山（2026-12-26 使用者：「沒有厚度 這樣會感覺就是薄薄一片」＝雪山）：只用 numpy，不用 Blender
#   山形：snow_mountains_erode.mjs 先長好（h.f32，放在輸出資料夾）；月光跟天上那顆月亮同方向、低低照過來 → 亮面、暗面、投在旁邊山上的影子；越遠越淡；矮坡有樹林
#   輸出：<資料夾>/mt.npy（一圈的線性顏色＋透明度，高 34.5 度、寬 W）；樹和近處雪地另外由 far_snow.py 畫，pack_far.py 疊起來
# 用法：python tools/map-art/snow_mountains.py <輸出資料夾> [寬 8192]
import numpy as np, sys, time, os
f4=np.float32; EL0,EL1=-4.5,30.0; T0=time.time()
_r=np.random.default_rng(11); HV=_r.random((256,256)).astype(f4)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def nd(x,y):   # 平滑雜訊＋斜率
    ix,iy=np.floor(x).astype(np.int32),np.floor(y).astype(np.int32); fx,fy=(x-ix).astype(f4),(y-iy).astype(f4); a,b,c,d=(HV[(iy+j)&255,(ix+i)&255] for i,j in ((0,0),(1,0),(0,1),(1,1)))
    u=fx**3*(fx*(fx*6-15)+10); v=fy**3*(fy*(fy*6-15)+10); du=30*fx*fx*(fx*(fx-2)+1); dv=30*fy*fy*(fy*(fy-2)+1); k=a-b-c+d; return a+(b-a)*u+(c-a)*v+k*u*v,du*((b-a)+k*v),dv*((c-a)+k*u)
def box(a,r):   # 模糊（看凹凸用）
    for ax in (0,1):
        c=np.cumsum(np.pad(a.astype(np.float64),[(r+1,r) if k==ax else (0,0) for k in (0,1)],mode='edge'),ax); a=((np.take(c,range(2*r+1,c.shape[ax]),ax)-np.take(c,range(0,c.shape[ax]-2*r-1),ax))/(2*r+1)).astype(f4)
    return a
def bil(M,u,v):
    n,m=M.shape[:2]; u=np.clip(u,0,m-1.01); v=np.clip(v,0,n-1.01); i,j=u.astype(np.int32),v.astype(np.int32); a,b=(u-i).astype(f4),(v-j).astype(f4)
    if M.ndim==3: a,b=a[...,None],b[...,None]
    return (M[j,i]*(1-a)+M[j,i+1]*a)*(1-b)+(M[j+1,i]*(1-a)+M[j+1,i+1]*a)*b
MA,ME=np.radians(float(os.environ.get('MOON','-106'))),np.radians(24.)   # 月光：方位（圖上 0＝+x、往右＝+z）、仰角低 → 影子長
def main():
    D=sys.argv[1]; W=int(sys.argv[2]) if len(sys.argv)>2 else 8192; h0=np.fromfile(os.path.join(D,'h.f32'),f4); N=int(len(h0)**.5); h0=h0.reshape(N,N); EXT=14000.; c,s=np.cos(MA),np.sin(MA)
    ax=np.linspace(-EXT,EXT,N,dtype=f4); cell=float(ax[1]-ax[0]); h=np.empty((N,N),f4)   # 格子轉成朝月亮的方向：u＝往月亮那邊 → 影子只要沿一個方向掃
    for k in range(0,N,64): U,V=np.meshgrid(ax,ax[k:k+64]); h[k:k+64]=bil(h0,(U*c-V*s+EXT)/cell,(U*s+V*c+EXT)/cell)*1.6+(nd(U/21+3,V/21)[0]-.5)*5+(nd(U/420,V/420)[0])*22*ss(700,1700,np.hypot(U,V))
    print('山形',round(time.time()-T0,1),h.max())
    gv,gu=np.gradient(h,cell); nz=1/np.sqrt(1+gu*gu+gv*gv); nu,nv=-gu*nz,-gv*nz; R=np.hypot(*np.meshgrid(ax,ax))
    run=h-ax[None]*np.tan(ME); top=np.maximum.accumulate(run[:,::-1],1)[:,::-1]; sh=1-ss(2,34,top-run)   # 影子：往月亮那邊有沒有更高的；邊緣軟一點
    lam=np.clip(nu*np.cos(ME)+nz*np.sin(ME),0,1)*sh; curv=np.clip((h-box(h,int(60/cell)+1))/38,-1,1)*.5+np.clip((h-box(h,int(320/cell)))/190,-1,1)*.5; ao=np.clip(.62+.5*curv,.18,1.15)*(.45+.55*nz)
    U,V=np.meshgrid(ax,ax); g=lambda sc,o:nd(U/sc+o,V/sc+o*1.7)[0]; tex=g(70,3)*.5+g(27,9)*.3+g(13,5)*.2
    snow=ss(.40,.60,nz+(tex-.5)*.34-.10*np.clip(curv,-.5,1))[...,None]; rock=np.array([.060,.062,.072],f4)*(.55+.9*g(33,31))[...,None]; alb=rock*(1-snow)+np.array([.80,.85,.93],f4)*snow
    wood=(ss(.46,.56,g(260,12)*.6+g(90,44)*.4+.10-(h-230)/900)*ss(.60,.74,nz)*(1-ss(380,640,h)))[...,None]; alb=alb*(1-wood)+np.array([.030,.044,.050],f4)*(.5+1.1*g(17,8))[...,None]*wood   # 矮坡上的樹林
    col=(alb*(lam[...,None]*np.array([.80,.96,1.22],f4)*0.56+ao[...,None]*np.array([.050,.098,.215],f4)*.95)).astype(f4); print('上色',round(time.time()-T0,1))
    H=round(W*(EL1-EL0)/360); SS=2; el=np.radians(EL1-(np.arange(H*SS)+.5)/(H*SS)*(EL1-EL0)); rr=(700*(EXT*.985/700)**(np.arange(1500)/1499)).astype(f4); out=np.zeros((H,W,4),f4); haze=np.array([.050,.098,.225],f4)
    for x0 in range(0,W,256):
        az=((np.arange(x0*SS,min(W,x0+256)*SS)+.5)/(W*SS)-.5)*2*np.pi; ca,sa=np.cos(az-MA),np.sin(az-MA); q=lambda M,r:bil(M,(r*ca+EXT)/cell,(r*sa+EXT)/cell)
        e=np.arctan((q(h,rr[:,None])-2)/rr[:,None]); M=np.maximum.accumulate(e,0); rh=np.empty((H*SS,len(az)),f4)
        for k in range(len(az)): rh[:,k]=np.interp(el,M[:,k]+np.arange(1500)*1e-9,rr,right=np.nan,left=rr[0])
        hit=~np.isnan(rh); rh=np.where(hit,rh,1000.); C=q(col,rh); hz=1-np.exp(-(rh/11500.)**1.35)[...,None]; C=C*(1+.42*np.clip(np.cos(az-MA),-.62,1))[None,:,None].astype(f4)*(1-hz)+haze*hz;   # 背光那側提亮、正對光那側壓暗一點：轉頭看不會像兩座不同顏色的山
        C=np.concatenate([C*hit[...,None],hit[...,None]],2); out[:,x0:x0+256]=C.reshape(H,SS,-1,SS,4).mean((1,3))
    np.save(os.path.join(D,'mt.npy'),out.astype(np.float16)); print('完成',round(time.time()-T0,1),out.shape)
if __name__=='__main__': main()
