import numpy as np, sys
from PIL import Image, ImageFilter, ImageDraw
src=Image.open(sys.argv[1]).convert('RGB'); out=sys.argv[2]
W,H=src.size
# source assumed: square crop of the icon with its own rounded frame; inner content box as fraction
x0,y0,x1,y1=[round(v*W/480) for v in (44,44,436,436)]
crop=np.asarray(src.crop((x0,y0,x1,y1))).astype(float)
n=crop.shape[0]
# fit plane per channel to border band (8px)
b=max(4,n//50)
ys,xs=np.mgrid[0:n,0:n]
mask=np.zeros((n,n),bool); mask[:b,:]=mask[-b:,:]=mask[:,:b]=mask[:,-b:]=True
A=np.c_[xs[mask]/n,ys[mask]/n,(xs[mask]/n)*(ys[mask]/n),np.ones(mask.sum())]
coef=[np.linalg.lstsq(A,crop[...,c][mask],rcond=None)[0] for c in range(3)]
S=1024; vis=683; scale=vis/464*480/W   # source px -> canvas px
px=lambda v: 512+(v-W/2)*scale
cx0,cy0=px(x0),px(y0); size=(x1-x0)*scale
# background: plane evaluated in crop-normalized coords over whole canvas
gy,gx=np.mgrid[0:S,0:S]
u=(gx-cx0)/size; v=(gy-cy0)/size
bg=np.stack([np.clip(c[0]*u+c[1]*v+c[2]*u*v+c[3],0,255) for c in coef],-1).astype(np.uint8)
Image.fromarray(bg).save(out+'/icon-background.png')
# foreground: crop scaled, feathered alpha
fs=round(size)
fg=src.crop((x0,y0,x1,y1)).resize((fs,fs),Image.LANCZOS)
f=round(fs*0.07)
a=Image.new('L',(fs,fs),0); ImageDraw.Draw(a).rounded_rectangle((f,f,fs-f,fs-f),radius=f*2,fill=255)
a=a.filter(ImageFilter.GaussianBlur(f/2.2))
fg.putalpha(a)
canvas=Image.new('RGBA',(S,S),(0,0,0,0)); canvas.alpha_composite(fg,(round(cx0),round(cy0)))
canvas.save(out+'/icon-foreground.png')
comp=Image.fromarray(bg).convert('RGBA'); comp.alpha_composite(canvas); comp.convert('RGB').save(out+'/composite-1024.png')
