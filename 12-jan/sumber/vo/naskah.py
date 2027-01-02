import json; from scripts import S
D='/mnt/project-files/GLOOBNIMATION/12-jan'; import os
J={'cooking':("Zib's Cooking Show",'12 Januari 2027, 07.00 WIB','Studio TV','Zib jadi host acara masak, Gumpo nelen semua bahan sampai ovennya. Kuenya malah jadi di dalam perut, lalu para juri minta hidangan penutup: Zib.'),
'trim':('Just a Trim','12 Januari 2027, 12.00 WIB','Salon','Rambut Zib cuma tujuh helai dan Bobble yang pegang gunting. Helai terakhir nggak habis-habis ditarik, karena ternyata itu sumbat kepalanya.'),
'rocket':('Bobble Builds a Rocket','12 Januari 2027, 19.00 WIB','Halaman rumah, langit, halaman tetangga','Bobble bikin roket dari pemanas air dengan Gumpo sebagai mesinnya. Zib mendarat di bulan dan mengklaim semuanya, padahal itu halaman tetangga, jadi dia didenda dan kena pajak tanah.')}
for i,(t,w,lok,c) in J.items():
    os.makedirs(f'{D}/{i}',exist_ok=True); d=json.load(open(f'out/{i}/data.json'))
    o=[f'# {t}','',f'Slot: {w}. Lokasi: {lok}. Cerita {d["dur"]:.0f} detik, tanpa outro.','',c,'','`{kata}` = di-beep di suara, ditulis penuh di teks layar. Detik di bawah ikut suara sementara.','','| Detik | VO (siap tempel ke AI Studio, suara Elio) | Gambar | SFX |','|---|---|---|---|']
    for (n,f,ai,s),(a,b) in zip(S[i],d['rows']): o.append(f'| {a:.1f} | {ai} | {n} | {f} |')
    o+=['','## VO saja, buat ditempel sekaligus','','```text']+[r[2] for r in S[i]]+['```']
    open(f'{D}/{i}/naskah.md','w').write('\n'.join(o)+'\n')
