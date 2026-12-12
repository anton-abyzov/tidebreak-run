"""Generate a seamless 1K OpenGL normal tile from periodic wind-wave spectra."""
from pathlib import Path
import numpy as np
from PIL import Image
n=1024
rand=np.random.default_rng(3184)
u=np.fft.rfftfreq(n)[None,:]*n
v=np.fft.fftfreq(n)[:,None]*n
def waves(x,y,angle):
 c,s=np.cos(angle),np.sin(angle)
 k=((c*u+s*v)/x)**2+((-s*u+c*v)/y)**2
 spectrum=np.fft.rfft2(rand.standard_normal((n,n)))*np.exp(-k)*np.sqrt(k)
 surface=np.fft.irfft2(spectrum)
 return surface/surface.std()
height=waves(8,19,.14)+.4*waves(19,51,-.19)+.13*waves(36,99,.08)+.033*waves(90,188,.31)
def gradient(axis,sigma):
 slope=np.roll(height,1,axis)-np.roll(height,-1,axis)
 return slope*(sigma/slope.std())
normals=np.stack([gradient(1,.052),-gradient(0,.105),np.ones_like(height)],axis=-1)
normals/=np.linalg.norm(normals,axis=-1,keepdims=True)
im=Image.fromarray(np.round((normals+1)*127.5).astype('uint8'))
out=Path(__file__).with_name('water-normal.jpg')
im.save(out,quality=99,subsampling=0,optimize=True)
tile=np.array(Image.open(out),float)
for axis in range(2):
 seam=np.abs(np.take(tile,0,axis)-np.take(tile,-1,axis)).mean()
 typical=np.abs(np.diff(tile,axis=axis)).mean()
 assert seam<typical*1.2
 print('axis',axis,'mean seam step',round(seam,2),'typical',round(typical,2))
print(im.size,im.mode,out.stat().st_size)
