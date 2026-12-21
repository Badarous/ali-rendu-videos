// Vrais pas de danse (Ali 16/12, à partir de la n°30). Persos créés avec perso({ articule: true, ronde: true }).
// danse(p, 'griddy', t, { amp, phase, y }) : à appeler après rest(p) et après avoir placé p ; calé sur musique.py « danse » (112 bpm).
import { lerp, ss } from '/moteur/blocs.js';
export const BPM = 112, temps = t => t * BPM / 60;
// pose : la/ra = bras [x (− = devant/haut), z, coude], ll/rl = jambe [x (− = genou levé), z, genou], b = buste [x, z, y], h = tête [x, y], d = [pas de côté, tour, saut]
const N = { la: [0, -.12, -.25], ra: [0, .12, -.25], ll: [-.12, -.06, .24], rl: [-.12, .06, .24], b: [0, 0, 0], h: [0, 0], d: [0, 0, 0] };
const miroir = q => { const r = {}, n = v => v && [v[0], -v[1], v[2]]; if (q.ra) r.la = n(q.ra); if (q.la) r.ra = n(q.la); if (q.rl) r.ll = n(q.rl); if (q.ll) r.rl = n(q.ll);
  if (q.b) r.b = [q.b[0], -q.b[1], -q.b[2]]; if (q.h) r.h = [q.h[0], -q.h[1]]; if (q.d) r.d = [-q.d[0], -q.d[1], q.d[2]]; return r; };
const deux = (...k) => [...k, ...k.map(miroir)];
const plie = { ll: [-.42, -.1, .8], rl: [-.42, .1, .8] };
export const PAS = {   // [durée d'une pose en temps, poses]
  coupe: [.5, deux({ ll: [-1.35, -.1, 1.7], rl: [-.1, .1, .2], ra: [-1.9, .3, -1.1], la: [.4, -.5, -.9], b: [.1, .14, .25], h: [0, -.2], d: [.12, 0, 0] }, { ...plie, la: [-.5, -.45, -1.2], ra: [-.5, .45, -1.2], b: [.16, 0, 0], h: [.15, 0] })],
  azonto: [.5, deux({ ...plie, rl: [-.2, .42, .35], ra: [-2.6, .35, -.15], la: [-.3, -.6, -1.5], b: [.05, -.18, .45], h: [-.1, .35], d: [-.14, 0, 0] }, { ...plie, ra: [-1.1, .1, -.5], la: [-.6, -.35, -1.3], b: [.12, .05, -.1] })],
  floss: [.5, deux({ la: [-.45, .55, -.05], ra: [.5, .75, -.05], ll: [-.22, -.12, .4], rl: [-.22, .12, .4], b: [.04, -.1, 0], h: [0, 0], d: [-.22, 0, 0] })],
  griddy: [.5, deux({ ll: [-.75, -.05, .1], rl: [-.35, .05, .75], la: [.7, -.15, -.6], ra: [.7, .15, -.6], b: [.12, .05, .1], d: [0, 0, 0] }, { ll: [-.2, -.05, .4], rl: [-.2, .05, .4], la: [-1.1, -.1, -.7], ra: [-1.1, .1, -.7], b: [.02, 0, 0], d: [0, 0, .12] })],
  moonwalk: [1, deux({ ll: [-.5, -.04, .12], rl: [.12, .04, .75], la: [-.45, -.15, -.5], ra: [.35, .15, -.5], b: [.14, 0, .12], h: [.18, 0] })],
  robot: [1, [{ la: [0, -.1, -1.57], ra: [-1.57, .1, 0], b: [0, 0, .5], h: [0, .6] }, { la: [-1.57, -.1, 0], ra: [0, .1, -1.57], b: [0, 0, -.5], h: [0, -.6] }, { la: [0, -1.5, 0], ra: [0, 1.5, 0], b: [.35, 0, 0], h: [.3, 0] }, { la: [0, -1.5, -1.57], ra: [0, 1.5, -1.57], b: [0, .2, 0], h: [0, .4] }]],
  hanches: [.5, deux({ ...plie, la: [-1.2, -.5, -1.1], ra: [-1.2, .5, -1.1], b: [.1, .26, .38], h: [0, -.2], d: [.2, 0, 0] })],
  course: [.5, deux({ ll: [-1.15, -.04, 1.5], rl: [.3, .04, .25], la: [.5, -.12, -1.4], ra: [-.9, .12, -1.4], b: [.12, 0, .12], d: [0, 0, .06] }, { ll: [-.5, -.04, .3], rl: [.45, .04, .5], la: [-.2, -.12, -1.4], ra: [-.2, .12, -1.4], b: [.08, 0, 0] })],
  bras: [1, deux({ ...plie, la: [-2.9, -.35, -.1], ra: [-2.9, .1, -.1], b: [0, .16, 0], h: [-.2, 0], d: [.16, 0, 0] }, { la: [-2.2, -.4, -1.2], ra: [-2.2, .4, -1.2], d: [0, 0, .16] })],
  tour: [.5, [0, 1, 2, 3].map(k => ({ la: [-1.4, -.9, -.4], ra: [-1.4, .9, -.4], ll: [-.1, -.1, .2], rl: [-.5, .1, 1.1], d: [0, k * Math.PI / 2, .05] }))],
  pied: [.5, [{ rl: [-.35, .06, .1] }, {}]],   // un seul pied qui tape
};
export const NOMS = ['coupe', 'azonto', 'floss', 'griddy', 'hanches', 'course', 'bras'];
export function danse(p, nom, t, { amp = 1, phase = 0, y = 0 } = {}) {
  const [dur, poses] = PAS[nom], n = poses.length, x = temps(t) / dur + phase, i = Math.floor(x), u = nom === 'moonwalk' ? ss(x - i) : ss((x - i) / .62);   // le mouvement arrive avant le temps suivant puis tient la pose
  const A = poses[((i - 1) % n + n) % n], B = poses[(i % n + n) % n], v = (k, j) => N[k][j] + (lerp((A[k] || N[k])[j], (B[k] || N[k])[j], u) - N[k][j]) * amp;
  for (const k of ['la', 'ra', 'll', 'rl']) { p[k].rotation.x = v(k, 0); p[k].rotation.z = v(k, 1); p[k].e.rotation.x = v(k, 2); }
  p.bu.rotation.set(v('b', 0), v('b', 2), v('b', 1)); p.head.rotation.x = v('h', 0); p.head.rotation.y = v('h', 1);
  let ry = v('d', 1); if (nom === 'tour') ry = (i + u) * Math.PI / 2;
  const s = p.g.scale.y, dx = v('d', 0) * s, a = p.g.rotation.y; p.g.position.x += Math.cos(a) * dx; p.g.position.z -= Math.sin(a) * dx; p.g.rotation.y += ry;
  pose_au_sol(p, y + Math.sin(Math.PI * u) * v('d', 2) * s);
}
// le pied le plus bas touche toujours le sol, quels que soient la hanche et le genou
export function pose_au_sol(p, y = 0) { const bas = m => .55 * Math.cos(m.rotation.x) * Math.cos(m.rotation.z) + .55 * Math.cos(m.rotation.x + m.e.rotation.x); p.g.position.y = y + (Math.max(bas(p.ll), bas(p.rl)) - 1.1) * p.g.scale.y; }
