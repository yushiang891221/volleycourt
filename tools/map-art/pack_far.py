# 雪地、沙灘遠景圖打包（far_snow.py、snow_mountains.py、far_beach.py 算完之後）：倒著調色 → 存成 assets/img/far/*.webp，手機的 -s 是一半大
# 用法（在專案根目錄）：python tools/map-art/pack_far.py <算圖輸出的 out 資料夾>
import numpy as np, os, sys
from PIL import Image
O=sys.argv[1]+'/'; D='assets/img/far/'
# 遊戲最後會對整張畫面調色（three.js 0.160 的 AgX、曝光 1.05）。這裡把想要的樣子倒著算回去再存：遊戲調完就正好是這個樣子，電腦手機一致。
SC=4.0   # 存的時候除以這個數，遊戲裡（03-z-map-far.js 的 MAP_FAR_SC）乘回來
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

# 雪地兩層：前面＝雪坡和樹（far_snow.py 的 winter.png／winter_a.npy），後面＝遠山（snow_mountains.py 的 mt.npy，已經是遊戲裡的亮度）
c=np.asarray(Image.open(O+'winter.png').convert('RGB'),np.float32); a=np.load(O+'winter_a.npy').astype(np.float32); h,w=a.shape
acc=c*(a[...,None]>.98); wt=(a>.98).astype(np.float32)   # 樹的邊緣：顏色往外補，免得沾到天空的顏色
for s in (1,2,4,8):
    for d in (s,-s): acc=acc+np.roll(acc,d,0)*.5; wt=wt+np.roll(wt,d,0)*.5
f=acc/np.maximum(wt,1e-4)[...,None]; c=np.where((a[...,None]>.98)|(wt[...,None]<1e-3),c,f); m=np.load(O+'mt.npy').astype(np.float32); assert m.shape[:2]==(h,w),(m.shape,h,w)
t=lin(back(np.clip(c,0,255))/255.)*SC; ma=m[...,3:]; A=a[...,None]+ma*(1-a[...,None]); L=(t*a[...,None]+m[...,:3]*(1-a[...,None]))/np.maximum(A,1e-3)
im=np.dstack([np.clip(enc(np.clip(L/SC,0,1))*255+.5,0,255),np.clip(A*255,0,255)]).astype(np.uint8)
def save(im,n,**k):
    im.save(D+n+'.webp',quality=86 if n!='snow' else 84,method=4,**k); w,h=im.size; im.resize((w//2,round(h/2)),Image.LANCZOS).save(D+n+'-s.webp',quality=82,method=6,**({'exact':True} if im.mode=='RGBA' else {})); print(n,im.size,os.path.getsize(D+n+'.webp')//1024,'KB')
save(Image.fromarray(im,'RGBA'),'snow',exact=False)
for src,n,sat in (('bband','beach',1.22),('bfull','beach-sky',1.22)): save(Image.fromarray(back(np.asarray(Image.open(O+src+'.png').convert('RGB')),sat)),n)
