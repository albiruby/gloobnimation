// Isi perut Gumpo yang dibawa dari video sebelumnya. Akhir "Bobble Builds a Rocket": remote, pengocok, oven, dua kaleng kacang.
import { isi, THREE } from './eng.mjs'; import * as P from './props12.mjs'; import * as L from './luar.mjs';
export const perut = (G, tambah = []) => { const w = P.whisk(), o = P.oven(); w.position.y = -0.1; o.position.y = -0.3; return isi(G, [[P.remote(), [-0.36, 0.34, 0.44], -0.9, 0.5], [w, [-0.14, 0.74, 0.42], -2.5, 0.5, 3], [o, [0.12, 0.42, 0.3], 0.06, 0.42, 4], [L.kaleng(), [-0.2, 0.5, 0.48], 0.7, 0.5, 5], [L.kaleng(), [0.4, 0.58, 0.38], -0.5, 0.5, 6], ...tambah]); };

// Isi tambahan paket 13 Januari: bola (kiper), stapler (kantor).
import * as S from './stadion.mjs'; import * as K from './kantor.mjs';
export const BOLA = () => [S.bola(), [-0.4, 0.68, 0.36], 0.4, 0.66, 7], STAPLER = () => { const g = new THREE.Group(), k = K.stapler(); k.rotation.y = Math.PI / 2; g.add(k); return [g, [0.57, 0.4, 0.4], -1.2, 0.66, 8]; };
