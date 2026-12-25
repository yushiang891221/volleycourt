import numpy as np, os
from PIL import Image, ImageFilter
def box(x,r):
    for ax in (0,1):
        n=x.shape[ax]; c=np.concatenate([np.zeros_like(np.take(x,[0],ax)),np.cumsum(x,ax)],ax); i=np.arange(n); hi=np.minimum(n,i+r+1); lo=np.maximum(0,i-r); x=(np.take(c,hi,ax)-np.take(c,lo,ax))/(2*r+1)
    return x
D=os.path.dirname(os.path.abspath(__file__))+'/out/'; a=np.load(D+'palm.npy').astype(np.float64); al=np.clip(a[...,3],0,1); rgb=a[...,:3]/np.maximum(al,1e-3)[...,None]; m=al>.6
lum=rgb@[.21,.72,.07]; rgb*=.125/lum[m].mean(); rgb[al<.35]=0; s=np.where(rgb<=.0031308,rgb*12.92,1.055*np.clip(rgb,1e-9,1)**(1/2.4)-.055); s=np.clip(s,0,1)
w=(al>.35).astype(float); c=s*w[...,None]   # 邊緣往外擴，縮小時不會出現黑邊
for r in (1,2,4,8,16,40):
    f=lambda x:box(x,r); ww=f(w); cc=np.stack([f(c[...,i]) for i in range(3)],-1)/np.maximum(ww,1e-4)[...,None]; q=(w<.5)&(ww>.004); c[q]=cc[q]; w[q]=1
c[w<.5]=c[w>.5].mean(0); A=np.clip((al-.08)*1.25,0,1); im=Image.fromarray((np.dstack([c,A])*255+.5).astype(np.uint8),'RGBA'); im.save(D+'palm.webp',quality=80,alpha_quality=80,method=5); im.save(D+'palm.png'); print(im.size,os.path.getsize(D+'palm.webp')//1024,'KB')
# 樹皮：一圈一圈的葉痕、直的細裂紋（左右、上下都接得起來）。平均亮度約 .8，拿來乘原本的樹幹顏色
r=np.random.default_rng(4); H,W=512,256; fx=np.fft.fftfreq(W)[None]*W; fy=np.fft.fftfreq(H)[:,None]*H
def nz(sx,sy): n=np.fft.ifft2(np.fft.fft2(r.normal(size=(H,W)))*np.exp(-((fx/sx)**2+(fy/sy)**2))).real; return n/n.std()
y=np.arange(H)[:,None]/H*9+nz(3,4)*.09; k=np.floor(y); f=y-k; ring=np.exp(-(np.minimum(f,1-f)/.07)**2); lip=np.exp(-((f-.16)/.1)**2); cr=np.clip(nz(40,5)-.9,0,2); b=.80+.05*nz(5,7)+.045*nz(60,60)+.13*lip-.36*ring-.16*cr; b=np.clip(b,.2,1); t=np.dstack([b,b*(.985-.02*ring),b*(.96-.05*ring)]); Image.fromarray((t*255).astype(np.uint8)).save(D+'bark.webp',quality=80,method=5); print('bark',b.mean().round(3),os.path.getsize(D+'bark.webp')//1024,'KB')
