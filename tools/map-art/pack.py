import numpy as np, os
from PIL import Image
O='bl/out/'; D='D:/開排球場/_wt/map-paddy/assets/img/paddy/'
# 遊戲最後會對整張畫面調色（three.js 0.160 的 AgX、曝光 1.05）。這裡把想要的樣子倒著算回去再存：遊戲調完就正好是這個樣子，電腦手機一致。
SC=4.0   # 存的時候除以這個數，遊戲裡（03-z-map-paddy.js 的 PADDY_SC）乘回來
T=lambda *r: np.array(r,np.float64).T   # GLSL 的 mat3 一欄一欄寫
I=T((.856627153315983,.137318972929847,.11189821299995),(.0951212405381588,.761241990602591,.0767994186031903),(.0482516061458583,.101439036467562,.811302368396859))
X=T((1.1271005818144368,-.1413297634984383,-.14132976349843826),(-.11060664309660323,1.157823702216272,-.11060664309660294),(-.016493938717834573,-.016493938717834257,1.2519364065950405))
A=T((1.6605,-.1246,-.0182),(-.5876,1.1329,-.1006),(-.0728,-.0083,1.1187)); B=T((.6274,.0691,.0164),(.3293,.9195,.0880),(.0433,.0113,.8956))
poly=lambda x: 15.5*x**6-40.14*x**5+31.96*x**4-6.868*x**3+.4298*x**2+.1191*x-.00232
gx=np.linspace(.02,1,8000); gy=np.maximum.accumulate(poly(gx))
def fwd(L): c=(L@B.T*1.05)@I.T; c=np.clip((np.log2(np.maximum(c,1e-10))+12.47393)/16.499999,0,1); return np.maximum(np.maximum(poly(c)@X.T,0)**2.2@A.T,0)
def inv(D): c=np.maximum(D@np.linalg.inv(A).T,0)**(1/2.2)@np.linalg.inv(X).T; c=np.interp(c,gy,gx); c=2**(c*16.499999-12.47393); return np.maximum((c@np.linalg.inv(I).T)/1.05@np.linalg.inv(B).T,0)
lin=lambda v: np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4); enc=lambda v: np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
def back(rgb,sat=1.0):   # 0～255 的圖 → 倒著調過、可以存的圖
    out=np.empty(rgb.shape,np.uint8); err=[]
    for i in range(0,rgb.shape[0],128):
        D=lin(rgb[i:i+128].astype(np.float64)/255); g=(D@[.2126,.7152,.0722])[...,None]; D=np.clip(g+(D-g)*sat,0,1); q=np.clip(np.round(enc(np.clip(inv(D)/SC,0,1))*255),0,255); out[i:i+128]=q; err.append(np.abs(enc(np.clip(fwd(lin(q/255)*SC),0,1))-enc(D)).mean())
    print('倒推後再調一次，平均差',round(float(np.mean(err))*255,2),'／255'); return out
b=Image.fromarray(back(np.asarray(Image.open(O+'band.png').convert('RGB')),1.18)); f=Image.fromarray(back(np.asarray(Image.open(O+'full.png').convert('RGB')),1.18)); r=Image.open(O+'refl.png').convert('RGB'); L=Image.LANCZOS
b.save(D+'far2.webp',quality=84,method=6); b.resize((4096,256),L).save(D+'far2-s.webp',quality=78,method=6)
f.save(D+'sky3.webp',quality=82,method=6); f.resize((2048,1024),L).save(D+'sky3-s.webp',quality=80,method=6)
r.save(D+'mirror.webp',quality=82,method=6); r.resize((512,256),L).save(D+'mirror-s.webp',quality=82,method=6)
c=np.asarray(Image.open(O+'rice.png').convert('RGB'),np.float32); a=np.load(O+'rice_a.npy'); h,w=a.shape
# 透明的地方補上旁邊的顏色，縮小時邊緣才不會黑
acc=c*a[...,None]; wt=a.copy()
for s in (1,2,4,8,16,32):
    for ax in (0,1): acc=acc+np.roll(acc,s,ax)*.5+np.roll(acc,-s,ax)*.5; wt=wt+np.roll(wt,s,ax)*.5+np.roll(wt,-s,ax)*.5
fill=acc/np.maximum(wt,1e-4)[...,None]; c=np.where(a[...,None]>.05,c,fill)
c=back(np.clip(c,0,255)); im=Image.fromarray(np.dstack([c,a*255]).astype(np.uint8),'RGBA'); print('稻子',im.size); im=im.resize((1024,256),L); im.save(D+'rice3.webp',quality=84,method=6,exact=True)
p=Image.new('RGBA',(1024,560),(150,180,200,255)); p.alpha_composite(im,(0,0)); p.paste(r.resize((600,300)),(0,258)); p.convert('RGB').save(O+'prev4.jpg',quality=88)
for n in ('far2','far2-s','sky3','sky3-s','mirror','mirror-s','rice3'): print(n,os.path.getsize(D+n+'.webp')//1024,'KB')
