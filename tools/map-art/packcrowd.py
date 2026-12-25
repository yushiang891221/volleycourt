from PIL import Image; import numpy as np, sys
im=Image.open('cr/crowd.png').convert('RGBA'); a=np.asarray(im,np.float32); al=a[...,3]/255
if al.max()<.5: print('觀眾圖是空的'); sys.exit(1)
acc=a[...,:3]*al[...,None]; wt=al.copy()
for s in (1,2,4,8):
    for ax in (0,1): acc=acc+(np.roll(acc,s,ax)+np.roll(acc,-s,ax))*.5; wt=wt+(np.roll(wt,s,ax)+np.roll(wt,-s,ax))*.5
c=np.where(al[...,None]>.5,a[...,:3],acc/np.maximum(wt,1e-3)[...,None]); im2=Image.fromarray(np.dstack([np.clip(c,0,255),a[...,3]]).astype(np.uint8),'RGBA'); im2.save('D:/開排球場/_wt/map-paddy/assets/img/paddy/crowd.webp',quality=86,method=6)
b=Image.new('RGBA',im.size,(120,150,110,255)); b.alpha_composite(im); b.convert('RGB').save('cr/prev.jpg',quality=88)
