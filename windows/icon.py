from PIL import Image, ImageDraw
from pathlib import Path
from math import sin, cos, radians
import numpy as np
n=1024
y,x=np.mgrid[0:n,0:n]/n
glow=np.exp(-((x-.68)**2+(y-.25)**2)*4.5)
a=np.stack((8+12*glow,23+55*glow,40+63*glow),2).astype('uint8')
im=Image.fromarray(a)
mask=Image.new('L',(n,n))
ImageDraw.Draw(mask).rounded_rectangle((26,26,998,998),220,255)
im.putalpha(mask);d=ImageDraw.Draw(im)
def pt(deg,r):
 u=radians(deg-90)
 return round(512+r*cos(u)),round(512+r*sin(u))
c='#58f5cf'
for start,stop in [(53,132),(142,222),(231,313),(322,400)]:
 d.arc((130,130,894,894),start-90,stop-90,c,53)
for j in range(0,360,90):
 d.line([pt(j,322),pt(j,423)],'#eaffff',52)
for r in [272,216]:
 d.arc((512-r,512-r,512+r,512+r),-81,59,'#57b3bc',22)
 d.arc((512-r,512-r,512+r,512+r),99,231,'#57b3bc',22)
d.polygon([pt(36,318),pt(135,133),pt(216,318),pt(315,133)],'#defaff')
d.polygon([pt(36,318),pt(135,133),pt(226,40),pt(315,133)],'#ffb855')
d.ellipse((448,448,576,576),'#0b2c42')
im.save(Path(__file__).with_name('wheel.ico'),sizes=[(i,i) for i in (16,20,24,32,40,48,64,96,128,256)])
