"""Shades the exact GFG mark as a chrome casting. Height comes from the distance to the outline, so the silhouette is untouched."""
import numpy as np, sys
from PIL import Image
S=4.0; PAD=6; X0,X1,Y0,Y1=-PAD,602+PAD,-PAD,176
W=int((X1-X0)*S); H=int((Y1-Y0)*S)
x,y=np.meshgrid(X0+(np.arange(W)+.5)/S, Y0+(np.arange(H)+.5)/S)
def arc(cx,flip):
    dx=(x-cx)*flip; dy=y-153
    r=np.hypot(dx,dy); side=26.5-abs(r-126)
    # cut ends: one at the opening (92.9,-85.1), one level with the bar (126,0)
    a=np.arctan2(dy,dx); a0=np.arctan2(-85.1,92.9)   # open wedge is a0..0
    inside=~((a>a0)&(a<0))
    e0=-(dx*np.sin(a0)-dy*np.cos(a0))*-1
    t0=(np.cos(a0),np.sin(a0))
    end=np.where((dx*t0[0]+dy*t0[1]>0)&(a<=a0+.6)&(a>a0-1.2), np.sin(np.clip(a0-a,-1.5,1.5))*r*2.4, 99)
    end=np.where((dx>60)&(dy>0),np.minimum(end,dy*1.2),end)
    return np.where(inside,np.minimum(side,end),np.minimum(side,-abs(end)*0-1)), r
def round_(d,R):
    q=np.clip(d/R,0,1); return R*np.sqrt(np.clip(1-(1-q)**2,0,1))
dR,_=arc(451.5,1); dL,_=arc(150.5,-1)
bar=np.minimum(24-abs(y-162),np.minimum(x-1,601-x)*2.4)
def smax(a,b,k):
    h=np.clip(.5+.5*(a-b)/k,0,1); return b+(a-b)*h+k*h*(1-h)
hR,hL,hB=round_(dR,26.5),round_(dL,26.5),round_(bar,24)*1.0
h=smax(smax(hR,hL,3),hB+ (hB>0)*3,3)
rim=np.maximum(np.maximum(dR,dL),bar)
alpha=(rim*S+.5).clip(0,1)
def blur(a,n):
    k=np.exp(-np.linspace(-2,2,2*n+1)**2); k/=k.sum()
    a=np.apply_along_axis(lambda m:np.convolve(m,k,'same'),0,a); return np.apply_along_axis(lambda m:np.convolve(m,k,'same'),1,a)
h=blur(h,3)
gy,gx=np.gradient(h,1/S)
n=np.stack([-gx,gy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
Rx=2*n[...,2]*n[...,0]; Ry=2*n[...,2]*n[...,1]; Rz=2*n[...,2]**2-1
ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def box(u,v,cu,cv,wu,wv,s=.04): return ss(wu+s,wu-s,abs(u-cu))*ss(wv+s,wv-s,abs(v-cv))
el=np.arcsin(np.clip(Ry,-1,1)); az=np.arctan2(Rx,Rz)
# room: a pearl floor, a dark wall behind the camera, a lighter ceiling
g=.20+.26*ss(-.1,-1.1,el)+.30*ss(.75,1.5,el)
g=g*(1-.75*box(el,az,.12,0,.10,9,.10))
g-=.16*ss(2.0,3.0,abs(az))*ss(1.0,.3,abs(el))
g+=.32*ss(1.1,2.0,abs(az))*(1-ss(.2,1.2,abs(el))*.4)
g+=.95*box(az,el,-.35,.72,.62,.17)          # key softbox, above left
g-=.9*box(az,el,-.42,.72,.035,.2,.02)        # its frame
g+=.7*box(az,el,.95,.55,.16,.25)
g+=.55*box(az,el,.1,-.95,1.1,.07,.05)
col=np.stack([g*.97,g*1.0,g*.985],-1)
k=box(az,el,.25,-.62,.8,.045,.03)[...,None]  # green glass next door, reflected
col=col*(1-k)+k*np.array([.05,.62,.36])
col=col*(.38+.62*ss(0,1.7,rim))[...,None]
col=np.clip(col,0.02,1)**(1/1.35)
im=np.dstack([col,alpha]); im=(im.clip(0,1)*255).astype('uint8')
Image.fromarray(im).resize((W//2,H//2),Image.LANCZOS).save(sys.argv[1],quality=86,method=6)
print(W//2,H//2)
