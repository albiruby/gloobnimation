# python3 lihat.py ep W H t1,t2,.. out.jpg kolom [teks]  : 4 proses paralel lalu dijahit
import sys,subprocess as sp,os
from PIL import Image
ep,W,H,ts,out,c=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4].split(','),sys.argv[5],int(sys.argv[6]); teks=len(sys.argv)>7
n=min(4,len(ts)); k=[list(range(i*len(ts)//n,(i+1)*len(ts)//n)) for i in range(n)]; P=[]; tag=os.path.basename(out).split('.')[0]; env=dict(os.environ); 
if teks: env['BERSIH']='1'
for i,b in enumerate(k): P.append(sp.Popen(['node','src/render.mjs',f'./{ep}.mjs',str(W),str(H),'sheet',','.join(ts[j] for j in b),f'/tmp/_{tag}{i}.png',str(len(b))],cwd=os.environ.get('RD','/root/w/r2'),env=env,stdout=sp.DEVNULL,stderr=open(f'/tmp/_{tag}{i}.err','w')))
for i,p in enumerate(P):
    if p.wait(): print('\n'.join(l for l in open(f'/tmp/_{tag}{i}.err') if 'Error' in l or 'src/' in l)[:1500]); sys.exit(1)
S=Image.new('RGB',(W*c,H*((len(ts)+c-1)//c)))
for i,b in enumerate(k):
    im=Image.open(f'/tmp/_{tag}{i}.png').convert('RGB')
    for q,j in enumerate(b):
        f=im.crop((q*W,0,q*W+W,H))
        if teks:
            sp.run(['node','src/teks.mjs',ep,f'/tmp/_t{tag}{j}.png',ts[j]],cwd=os.environ.get('RD','/root/w/r2')); t=Image.open(f'/tmp/_t{tag}{j}.png').convert('RGBA').resize((W,H)); f=f.convert('RGBA'); f.alpha_composite(t); f=f.convert('RGB')
        S.paste(f,((j%c)*W,(j//c)*H))
S.save(out,quality=90)
