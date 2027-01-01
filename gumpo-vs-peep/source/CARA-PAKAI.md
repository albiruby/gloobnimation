# Gumpo vs Peep: sumber adegan
Susunan folder: `<kerja>/repo` = clone albiruby/gloobnimation, `<kerja>/r/src` = file di folder ini.
`three` diarahkan ke `repo/shared/vendor/three.module.js` lewat `<kerja>/node_modules/three`. Paket npm: `gl@10.0.0-rc.4`, `@napi-rs/canvas`.
- Cek gambar: `node src/render.mjs 270 480 frames 1,2,3 out/a`
- Render: `node src/render.mjs 1080 1920 video 0 720 gambar.mp4`
- Suara: `node src/render.mjs 64 64 sfx sfx.json`, lalu `node src/audio.mjs sfx.json suara.wav`
