# Cover 1080x1920 mengikuti pola cover.py di laptop: adegan di atas, lendir di bawah, judul miring, logo.
import math, sys
from PIL import Image, ImageDraw, ImageFont
W,H,TOP=1080,1920,1215
raw,title,cx,cy,z,out=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5]),sys.argv[6]
from fontTools.ttLib import TTFont
import os
if not os.path.exists('/tmp/big.ttf'):
    f=TTFont('/root/w/node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2'); f.flavor=None; f.save('/tmp/big.ttf')
im=Image.open(raw).convert('RGB'); s=z*max(W/im.width,H/im.height); im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
x=min(max(cx*im.width-W/2,0),im.width-W); y=min(max(cy*im.height-730,0),im.height-TOP-60); c=Image.new('RGB',(W,H)); c.paste(im,(-round(x),-round(y)))
S=2; m=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(m); d.polygon([(0,H*S)]+[(q*S,(TOP+22*math.sin(q/95)+12*math.sin(q/41+1))*S) for q in range(0,W+9,8)]+[(W*S,H*S)],fill=255); SL=m.resize((W,H),Image.LANCZOS)
c.paste(Image.new('RGB',(W,H),'#1d1420'),(0,-16),SL); g=Image.new('RGB',(1,H)); g.putdata([tuple(round(a+(b-a)*min(1,max(0,(j-TOP)/620))) for a,b in zip((150,226,40),(70,150,20))) for j in range(H)]); c.paste(g.resize((W,H)),(0,0),SL)
L=title.split('|'); n=230 if len(L)==1 else 178; F=lambda q: ImageFont.truetype('/tmp/big.ttf',q)
while max(F(n).getlength(l) for l in L)>940: n-=4
T=Image.new('RGBA',(W,700),(0,0,0,0)); d=ImageDraw.Draw(T); h=n*1.04; y0=350-h*(len(L)-1)/2
for dy,col in ((12,'#1d1420'),(0,None)):
    for i,l in enumerate(L): d.text((W/2,y0+i*h+dy),l,font=F(n),anchor='mm',fill=col or ('#ffffff' if i==0 and len(L)>1 else '#ffe14a'),stroke_width=round(n*.085),stroke_fill='#1d1420')
T=T.rotate(2.5,Image.BICUBIC); c.paste(T,(0,1450-350),T)
o=Image.open('/tmp/o.png'); b=o.crop((60,380,1020,880)); b=b.resize((400,round(400*b.height/b.width)),Image.LANCZOS); c.paste(b,(W//2-200,1672),b); c.save(out,quality=93)
