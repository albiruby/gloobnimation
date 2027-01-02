import json,sys; from scripts import S
D='/mnt/project-files/GLOOBNIMATION/11-jan'
J={'wifi':('Bobble Fixes the Wi-Fi','11 Januari 2027, 12.00 WIB','Wi-Fi mati, Zib sok jadi teknisi, dan sinyal cuma penuh kalau dia dilakban kebalik jadi antena. Ternyata toaster buatan Bobble yang jalan.'),'vacuum':('The Robot Vacuum','11 Januari 2027, 19.00 WIB','Robot penyedot debu murah mengira Gumpo kotoran, menyedot dia, jadi monster lendir, lalu membersihkan Zib. Di akhir, Gumpo yang nelen robotnya dari dalam.')}
for i,(t,w,c) in J.items():
    d=json.load(open(f'out/{i}/data.json')); o=[f'# {t}','',f'Slot: {w}. Cerita {d["dur"]:.0f} detik, ditambah outro 7 detik.','',c,'','| Detik | Narasi Zib | Adegan |','|---|---|---|']
    for (n,s),(a,b) in zip(S[i],d['rows']): o.append(f'| {a:.1f} | {" ".join(x[0] for x in s)} | {n} |')
    open(f'{D}/{i}/naskah.md','w').write('\n'.join(o)+'\n')
