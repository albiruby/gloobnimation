# adegan versus untuk cover: Gumpo kiri, Peep kanan, garis miring. hasil 1080x1920
import sys
from PIL import Image, ImageDraw
g,p,out=sys.argv[1:4]; gs,gx,gy,ps,px,py=map(float,sys.argv[4:10])
def put(f,s,x,y):
    im=Image.open(f).convert('RGB'); im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    c=Image.new('RGB',(1080,1920),'#ff00ff'); c.paste(im,(round(x),round(y))); return c
a=put(g,gs,gx,gy); b=put(p,ps,px,py); S=3
m=Image.new('L',(1080*S,1920*S),0); d=ImageDraw.Draw(m); X0,X1=640,440
d.polygon([(X0*S,0),(1080*S,0),(1080*S,1920*S),(X1*S,1920*S*1),(X1*S,1290*S)],fill=255); a.paste(b,(0,0),m.resize((1080,1920),Image.LANCZOS))
l=Image.new('L',(1080*S,1920*S),0); d=ImageDraw.Draw(l); d.line([(X0*S+30,-90),(X1*S-10,1350*S)],fill=255,width=22*S); a.paste(Image.new('RGB',a.size,'#1d1420'),(0,0),l.resize((1080,1920),Image.LANCZOS)); a.save(out)
