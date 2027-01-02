import json; from scripts import S
D='/mnt/project-files/GLOOBNIMATION/13-jan'; import os
J={'goalkeeper':('Peep the Goalkeeper','13 Januari 2027, 07.00 WIB','Stadion bola','Peep jadi kiper tapi cuma ngeliatin. Semua bola malah ditahan muka Zib yang cuma dateng buat makan hot dog. Pas Zib akhirnya bisa nunduk, bolanya mantul ke pantatnya dan masuk.'),
'job':('Gumpo Gets the Job','13 Januari 2027, 12.00 WIB','Kantor','Zib wawancara kerja sambil bawa Gumpo. Gumpo diem aja, tapi malah gajinya digandain dan jadi CEO. Zib dapet posisi juga: kursinya.'),
'treasure':('Zib Finds the Treasure','13 Januari 2027, 19.00 WIB','Laut, dasar laut kering, pulau','Peta krayon bikinan Peep bawa mereka ke pulau, naik Gumpo sebagai kapalnya. Tanda X-nya nggak ketemu, karena ada di jidat Zib di balik topinya. Bobble udah pegang sekop.')}
for i,(t,w,lok,c) in J.items():
    os.makedirs(f'{D}/{i}',exist_ok=True); d=json.load(open(f'out/{i}/data.json'))
    o=[f'# {t}','',f'Slot: {w}. Lokasi: {lok}. Cerita {d["dur"]:.0f} detik, tanpa outro.','',c,'','`{kata}` = di-beep di suara, ditulis penuh di teks layar. Detik di bawah ikut suara sementara.','','| Detik | VO (siap tempel ke AI Studio, suara Elio) | Gambar | SFX |','|---|---|---|---|']
    for (n,f,ai,s),(a,b) in zip(S[i],d['rows']): o.append(f'| {a:.1f} | {ai} | {n} | {f} |')
    o+=['','## VO saja, buat ditempel sekaligus','','```text']+[r[2] for r in S[i]]+['```']
    open(f'{D}/{i}/naskah.md','w').write('\n'.join(o)+'\n')
