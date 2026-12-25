import numpy as np, os
from PIL import Image
O='bl/out/'; D='D:/開排球場/_wt/map-paddy/assets/img/paddy/'
b=Image.open(O+'band.png').convert('RGB'); f=Image.open(O+'full.png').convert('RGB'); r=Image.open(O+'refl.png').convert('RGB'); L=Image.LANCZOS
b.save(D+'far.webp',quality=80,method=6); b.resize((4096,256),L).save(D+'far-s.webp',quality=78,method=6)
f.save(D+'sky2.webp',quality=82,method=6); f.resize((2048,1024),L).save(D+'sky2-s.webp',quality=80,method=6)
r.save(D+'mirror.webp',quality=82,method=6); r.resize((512,256),L).save(D+'mirror-s.webp',quality=82,method=6)
c=np.asarray(Image.open(O+'rice.png').convert('RGB'),np.float32); a=np.load(O+'rice_a.npy'); h,w=a.shape
# 透明的地方補上旁邊的顏色，縮小時邊緣才不會黑
acc=c*a[...,None]; wt=a.copy()
for s in (1,2,4,8,16,32):
    for ax in (0,1): acc=acc+np.roll(acc,s,ax)*.5+np.roll(acc,-s,ax)*.5; wt=wt+np.roll(wt,s,ax)*.5+np.roll(wt,-s,ax)*.5
fill=acc/np.maximum(wt,1e-4)[...,None]; c=np.where(a[...,None]>.05,c,fill)
im=Image.fromarray(np.dstack([np.clip(c,0,255),a*255]).astype(np.uint8),'RGBA'); print('稻子',im.size); im=im.resize((1024,256),L); im.save(D+'rice2.webp',quality=84,method=6,exact=True)
p=Image.new('RGBA',(1024,560),(150,180,200,255)); p.alpha_composite(im,(0,0)); p.paste(r.resize((600,300)),(0,258)); p.convert('RGB').save(O+'prev4.jpg',quality=88)
for n in ('far','far-s','sky2','sky2-s','mirror','mirror-s','rice2'): print(n,os.path.getsize(D+n+'.webp')//1024,'KB')
