# bash gabung.sh id nama : gambar + teks + suara + outro -> MP4 akhir
set -e; cd ~/w/r; S=out/suara; [ -f out/penuh/outro-teks.mov ] || node src/teks.mjs outro out/penuh/outro-teks.mov
node src/teks.mjs $1 out/penuh/$1-teks.mov
ffmpeg -y -loglevel error -i out/penuh/$1.mp4 -i out/penuh/$1-teks.mov -i out/penuh/outro.mp4 -i out/penuh/outro-teks.mov -i $S/$1/campur.wav -i $S/outro/campur.wav -filter_complex "[0][1]overlay=format=auto[a];[2][3]overlay=format=auto[b];[a][b]concat=n=2:v=1:a=0,format=yuv420p[v];[5]volume=4.5dB[z];[4][z]concat=n=2:v=0:a=1,loudnorm=I=-14:TP=-1.2:LRA=11,aresample=48000[s]" -map "[v]" -map "[s]" -c:v libx264 -preset medium -crf 18 -profile:v high -r 30 -c:a aac -b:a 192k -movflags +faststart "$2"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration,sample_rate,channels -of csv=p=0 "$2"; ls -la "$2"
