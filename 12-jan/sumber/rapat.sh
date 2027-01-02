# bash rapat.sh episode awal akhir selang  -> /tmp/da.jpg /tmp/db.jpg
cd ~/w/r; python3 -c "
import sys; a,b,s=map(float,sys.argv[1:]); n=int((b-a)/s); t=[round(a+i*s,2) for i in range(n)]
h=(n+1)//2; open('/tmp/ta.txt','w').write(','.join(map(str,t[:h]))); open('/tmp/tb.txt','w').write(','.join(map(str,t[h:])))" $2 $3 $4
for k in a b; do timeout ${5:-170} node src/render.mjs ./$1.mjs 180 320 sheet $(cat /tmp/t$k.txt) /tmp/d$k.jpg 10 & done 2>/dev/null; wait
