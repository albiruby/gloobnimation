# bash cicil.sh episode frame pekerja : potongan 60 frame, yang sudah jadi dilewati, jadi aman kalau sesi putus
cd ~/w/r; D=out/cicil/$1; mkdir -p $D; kerja(){ s=$1; e=$2; ep=$3; D=$4; f=$D/$(printf %05d $s).mp4; [ -s $f ] && exit 0; node src/render.mjs ./$ep.mjs 1080 1920 video $s $e $D/tmp-$s.mp4 >/dev/null 2>$D/err-$s.txt && mv $D/tmp-$s.mp4 $f; }; export -f kerja
for ((s=0;s<$2;s+=60)); do e=$((s+60)); ((e>$2)) && e=$2; echo "$s $e $1 $D"; done | xargs -P $3 -L1 nice -n 12 bash -c 'kerja $0 $1 $2 $3'
ls $D/0*.mp4 $D/[1-9]*.mp4 2>/dev/null | sort -u | sed "s#.*/#file ../cicil/$1/#" > out/penuh/$1.txt; ffmpeg -y -loglevel error -f concat -safe 0 -i out/penuh/$1.txt -c copy out/penuh/$1.mp4; echo SELESAI $1; ffprobe -v error -show_entries stream=nb_frames -of csv=p=0 out/penuh/$1.mp4
