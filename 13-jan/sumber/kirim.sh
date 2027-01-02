# bash kirim.sh id Nama-File cover.jpg : susun folder 13-jan/<id>
set -e; R=${RD:-/root/w/r}; O=/mnt/project-files/GLOOBNIMATION/13-jan/$1; mkdir -p $O/suara $O/gambar $O/checkpoints
cp $R/out/penuh/$2.mp4 $O/; cp $3 $O/Cover-$2.jpg
cp ~/w/vo/out/$1/vo.wav $O/suara/01-narasi.wav; cp $R/out/suara/$1/musik.wav $O/suara/02-musik.wav; cp $R/out/suara/$1/efek.wav $O/suara/03-efek.wav; cp $R/out/suara/$1/campur.wav $O/suara/04-campuran.wav; cp ~/w/vo/out/$1/data.json $O/suara/waktu-kata.json
cp $R/out/penuh/$1.mp4 $O/gambar/01-tanpa-teks.mp4; cp $R/out/penuh/$1-teks.mov $O/gambar/02-teks-transparan.mov
ffmpeg -y -loglevel error -i $R/out/penuh/$2.mp4 -vf "fps=1.25,scale=216:384,tile=10x7" -frames:v 1 -update 1 -q:v 3 $O/checkpoints/02-video-jadi.jpg; find $O -type f | xargs ls -la
