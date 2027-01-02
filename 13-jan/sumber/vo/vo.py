# python3 vo.py wifi  -> out/<id>/vo.wav (48k mono), data.json. Suara: SVOX Pico (en-GB) diturunkan jadi suara makhluk.
import subprocess as sp, sys, json, os, re, wave, numpy as np
from scipy.signal import resample_poly, butter, sosfilt, lfilter
from pocketsphinx import Decoder
from scripts import S
ID=sys.argv[1]; RT,GP=dict(goalkeeper=(1.3,.78),job=(1.28,.8),treasure=(1.3,.78))[ID]; LANG=os.environ.get('L','en-GB'); K=float(os.environ.get('K','0.80')); out=f'out/{ID}'; os.makedirs(out,exist_ok=True); SR=48000
def rd(f):
    w=wave.open(f); return np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768, w.getframerate()
def wr(f,x,r):
    o=wave.open(f,'w'); o.setparams((1,2,r,0,'NONE','')); o.writeframes((np.clip(x,-1,1)*32767).astype('<i2').tobytes()); o.close()
dec=Decoder(samprate=16000, loglevel='FATAL')
ADD={'bobble':'B AA B AH L','gumpo':'G AH M P OW','zib':'Z IH B','fye':'F AY','toaster':'T OW S T ER','router':'R AW T ER','antennas':'AE N T EH N AH Z','beep':'B IY P','visionary':'V IH ZH AH N EH R IY','peep':'P IY P','guys':'G AY Z','filth':'F IH L TH','munch':'M AH N CH','disgusted':'D IH S G AH S T AH D','scrubbed':'S K R AH B D','beeping':'B IY P IH NG','goggles':'G AA G AH L Z','craters':'K R EY T ER Z','gnome':'N OW M','negotiator':'N IH G OW SH IY EY T ER','whisk':'W IH S K','whisking':'W IH S K IH NG','snip':'S N IH P','countdown':'K AW N T D AW N','scissors':'S IH Z ER Z','dessert':'D IH Z ER T','neighbor':'N EY B ER','alien':'EY L IY AH N','ding':'D IH NG','goalkeeper':'G OW L K IY P ER','hexagons':'HH EH K S AH G AA N Z','stapler':'S T EY P L ER','rezumay':'R EH Z UW M EY','digesting':'D AY JH EH S T IH NG','negotiating':'N IH G OW SH IY EY T IH NG','clink':'K L IH NG K','parrot':'P EH R AH T','crayon':'K R EY AA N','ducked':'D AH K T','goalie':'G OW L IY','peep\'s':'P IY P S','bobble\'s':'B AA B AH L Z','gumpo\'s':'G AH M P OW Z','munch\'s':'M AH N CH IH Z','doubled':'D AH B AH L D'}
for w,p in ADD.items():
    if dec.lookup_word(w) is None: dec.add_word(w,p,True)
def seg(txt,p,s,i):
    f=f'/tmp/p{ID}{i}.wav'
    sp.run(['pico2wave','-l',LANG,'-w',f,f"<pitch level='{p}'><speed level='{int(s*RT)}'>{txt}</speed></pitch>"],check=True)
    x,r=rd(f); e=np.abs(x); on=np.where(e>.012)[0]; a=max(0,on[0]-160); b=min(len(x),on[-1]+640); x=x[a:b]
    ws=re.findall(r"[a-z']+",txt.lower()); T=[]
    dec.set_align_text(' '.join(ws)); dec.start_utt(); pad=np.zeros(3200); y=np.concatenate([pad,x,pad]); dec.process_raw((y*32767*.9).astype('<i2').tobytes(),full_utt=True); dec.end_utt()
    for g in dec.seg() or []:
        if g.word.startswith('<') or g.word.startswith('('): T.append(None); T.pop(); 
        if re.match(r"[a-z']",g.word): T.append([g.start_frame/100-.2,(g.end_frame+1)/100-.2])
    if len(T)!=len(ws):
        L=[len(w)+1 for w in ws]; c=np.cumsum([0]+L)/sum(L)*len(x)/r; T=[[c[j],c[j+1]] for j in range(len(ws))]; print('  align kira-kira:',txt)
    # turunkan nada + formant: main lebih lambat, lalu waktunya dikembalikan
    wr(f,x,int(r*K)); g=f[:-4]+'b.wav'; sp.run(['rubberband','-q','-3','-t',str(K*1.0),f,g],check=True)
    y,r2=rd(g); d0=len(x)/r; tmp=f[:-4]+'c.wav'; sp.run(['sox',g,'-r',str(SR),tmp,'rate','-v'],check=True); y,_=rd(tmp); q=(len(y)/SR)/d0
    return y,[[max(0,a*q),b*q] for a,b in T]
RT0=0;t=.12; X=[np.zeros(int(.12*SR))]; rows=[]; lines=[]; n=0; words=[]
BL=[]
for note,_sfx,_ai,segs in S[ID]:
    r0=None
    for sg in segs:
        raw,gap,p,s=sg[:4]; bad=[k for k,w in enumerate(raw.split()) if '{' in w]; txt=raw.replace('{','').replace('}',''); tts=sg[4].replace('{','').replace('}','') if len(sg)>4 else txt; y,T=seg(tts,p,s,n); n+=1
        for k in bad: # bip menutup kata kasar, hanya di suara
            a,b=T[k]; i0,i1=int(max(0,a-.01)*SR),int(min(len(y)/SR,b+.005)*SR); L=i1-i0; tt=np.arange(L)/SR; en=np.minimum(1,np.minimum(tt,tt[::-1])*250); y=y.copy(); y[i0:i1]=0; BL.append((t+i0/SR,np.sin(2*np.pi*1000*tt)*en))
        cap=txt.split(); 
        if len(T)>len(cap): # C E O -> CEO
            k=[j for j,w in enumerate(re.findall(r"[a-z']+",tts.lower())) if w=='c'][0]; T=T[:k]+[[T[k][0],T[k+2][1]]]+T[k+3:]
        assert len(cap)==len(T),(txt,T); cur=[]
        for w,(a,b) in zip(cap,T):
            if cur and (len(cur)==3 or len(' '.join(c[0] for c in cur))+len(w)>15): lines.append(cur); cur=[]
            cur.append([w.upper(),round(t+a,3),round(t+b,3)]); words.append(w)
            if re.search(r'[.?!,]$',w): lines.append(cur); cur=[]
        if cur: lines.append(cur)
        r0=r0 if r0 is not None else t; X+= [y,np.zeros(int(gap*GP*SR))]; t+=len(y)/SR; e=t; t+=gap*GP
    rows.append([round(r0,3),round(e,3)])
x=np.concatenate(X)
# warna suara: potong rendah, tonjolkan sengau, rapikan level
x=sosfilt(butter(2,95,'hp',fs=SR,output='sos'),x)
def pk(x,f,g,q):
    A=10**(g/40); w=2*np.pi*f/SR; al=np.sin(w)/2/q; b=np.array([1+al*A,-2*np.cos(w),1-al*A]); a=np.array([1+al/A,-2*np.cos(w),1-al/A]); return lfilter(b/a[0],a/a[0],x)
x=pk(x,1150,3.5,1.1); x=pk(x,2900,4,1.0); x=pk(x,320,-2,1)
hi=sosfilt(butter(2,3000,'hp',fs=SR,output='sos'),x); x=x+.35*sosfilt(butter(2,5000,'hp',fs=SR,output='sos'),np.tanh(hi*9)/9*2.2)
env=np.sqrt(np.maximum(1e-9,sosfilt(butter(1,12,fs=SR,output='sos'),x*x).clip(0))); x=x*(.16/np.maximum(env,.035))**.5; x=np.tanh(x/np.abs(x).max()*1.5)*.8
for t0,b in BL:
    i=int(t0*SR); x[i:i+len(b)]=b*.34
wr(f'{out}/vo.wav',x,SR)
h=SR//30; e=np.sqrt((x[:len(x)//h*h].reshape(-1,h)**2).mean(1)); e=np.minimum(1,e/np.percentile(e,95))
json.dump(dict(dur=round(len(x)/SR,2),env=[round(float(k),3) for k in e],lines=lines,rows=rows,bip=[[round(a,3),round(a+len(b)/SR,3)] for a,b in BL]),open(f'{out}/data.json','w'))
print(ID,'dur',round(len(x)/SR,2),'kata',len(words))
for i,(a,b) in enumerate(rows): print(i,' '.join(f'{c[0]}@{c[1]:.2f}' for L in lines for c in L if a-1e-3<=c[1]<=b),'->',b)
