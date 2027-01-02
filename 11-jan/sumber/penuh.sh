# bash penuh.sh episode frame bagian : render 1080x1920 tanpa teks ke out/penuh/<ep>-<i>.mp4
cd ~/w/r; mkdir -p out/penuh; for ((i=0;i<$3;i++)); do nice -n 12 node src/render.mjs ./$1.mjs 1080 1920 video $(($2*i/$3)) $(($2*(i+1)/$3)) out/penuh/$1-$i.mp4 > out/penuh/$1-$i.log 2>&1 & done; wait
for ((i=0;i<$3;i++)); do echo "file $1-$i.mp4"; done > out/penuh/$1.txt; ffmpeg -y -loglevel error -f concat -i out/penuh/$1.txt -c copy out/penuh/$1.mp4; echo SELESAI $1
