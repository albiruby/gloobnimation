# bash gabung.sh id nama.mp4 : gambar + teks + suara -> MP4 akhir, tanpa outro
set -e; cd ${RD:-~/w/r}; S=out/suara
[ -f out/penuh/$1-teks.mov ] || node src/teks.mjs $1 out/penuh/$1-teks.mov
ffmpeg -y -loglevel error -i out/penuh/$1.mp4 -i out/penuh/$1-teks.mov -i $S/$1/campur.wav -filter_complex "[0][1]overlay=format=auto,format=yuv420p[v];[2]loudnorm=I=-14:TP=-1.2:LRA=11,aresample=48000[s]" -map "[v]" -map "[s]" -c:v libx264 -preset medium -crf 18 -profile:v high -r 30 -c:a aac -b:a 192k -movflags +faststart "$2"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration,sample_rate,channels -of csv=p=0 "$2"; ls -la "$2"
