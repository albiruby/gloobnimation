# bash zoom.sh ep "detik x,y,faktor" ... -> /tmp/z.jpg
ep=$1; shift; i=0; cd ${RD:-/root/w/r}
for z in "$@"; do set -- $z; ZOOM=$2 BERSIH=1 node src/render.mjs ./$ep.mjs 450 600 sheet $1 /tmp/_z$i.png 1 2>/tmp/_z$i.err >/dev/null & i=$((i+1)); [ $((i%4)) = 0 ] && wait; done; wait
python3 - $i <<'P'
import sys; from PIL import Image
n=int(sys.argv[1]); c=min(4,n); S=Image.new('RGB',(450*c,600*((n+c-1)//c)))
for i in range(n): S.paste(Image.open(f'/tmp/_z{i}.png').convert('RGB'),((i%c)*450,i//c*600))
S.save('/tmp/z.jpg')
P
