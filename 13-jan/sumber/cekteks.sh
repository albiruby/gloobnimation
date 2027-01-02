# bash cekteks.sh id awal akhir out : satu gambar per frasa, dengan teksnya
cd ~/w/r; rm -rf /tmp/ct-$2; mkdir -p /tmp/ct-$2
T=$(python3 -c "
import json,sys
L=json.load(open('/root/w/vo/out/$1/data.json'))['lines'][$2:$3]; print(','.join(str(round((l[0][1]+l[-1][2])/2,2)) for l in L))")
BERSIH=1 node src/render.mjs ./$1.mjs 180 320 sheet $T /tmp/ct-$2/s.png 9 2>/dev/null; i=0
for t in ${T//,/ }; do node src/teks.mjs $1 /tmp/ct-$2/$i.png $t; i=$((i+1)); done
python3 - $2 $4 <<'P'
import sys,glob
from PIL import Image
d='/tmp/ct-'+sys.argv[1]; s=Image.open(d+'/s.png').convert('RGBA'); n=len(glob.glob(d+'/[0-9]*.png'))
for i in range(n):
    t=Image.open(f'{d}/{i}.png').convert('RGBA').resize((180,320)); s.alpha_composite(t,((i%9)*180,(i//9)*320))
s.convert('RGB').save(sys.argv[2])
P
