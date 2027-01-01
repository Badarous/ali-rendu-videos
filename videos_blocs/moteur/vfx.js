// Effets « cinéma » réutilisables (Ali 21/12 : « VFX très très stylés et bien codés »).
// Tous sont pilotés par le temps : on crée l'effet une fois, puis fx.at(t) à chaque image (rendu image par image, pas de hasard).
import { THREE, scene, texCanvas } from '/moteur/blocs.js';

let s0 = 99; const r = () => { s0 = (s0 * 16807) % 2147483647; return s0 / 2147483647; };
export const glowMat = (c, k = 3, o = {}) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, ...o });
const grainTex = texCanvas(32, 32, g => { const d = g.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(.4, 'rgba(255,255,255,.5)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 32, 32); }, false);

// nuage de particules générique : place(i, t, out) écrit la position du grain i au temps t dans out (Vector3) ; renvoie false pour le cacher
export function particules(n, { couleur = 0xffffff, taille = .2, additif = true, opacite = 1 } = {}, place) {
  const pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: couleur, size: taille, map: grainTex, transparent: true, opacity: opacite, depthWrite: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending });
  // 01/01 : un grain à moins de 0,9 de l'objectif (ou derrière) devenait un énorme carré, rendu NOIR par le Chrome logiciel de GitHub
  // (« grand rectangle noir » 1-3 images, surtout après un changement de plan). Filtré dans le shader avec la vraie caméra de l'image,
  // quelle que soit la direction du plan ; taille plafonnée à 48 px.
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>',
    'if ( mvPosition.z > -0.9 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = 0.0; }\n  gl_PointSize = min( gl_PointSize, 48.0 );\n#include <logdepthbuf_vertex>'); };
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p);
  const v = new THREE.Vector3(), seeds = Array.from({ length: n }, () => [r(), r(), r(), r()]);
  return { obj: p, mat: m, at(t) { for (let i = 0; i < n; i++) { if (place(i, t, v, seeds[i]) === false) v.set(0, -999, 0); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; } g.attributes.position.needsUpdate = true; } };
}

// éclair ramifié de a vers b : variantes pré-calculées (tubes lumineux), une seule visible à la fois
export function eclair(a, b, { couleur = 0xbfa8ff, rayon = .06, variantes = 4, branches = 3 } = {}) {
  const grp = new THREE.Group(); scene.add(grp); const m = glowMat(couleur, 2.5), coeur = glowMat(0xffffff, 3);
  const zig = (p, q, n, amp) => { const pts = [p.clone()]; for (let i = 1; i < n; i++) { const k = i / n, c = p.clone().lerp(q, k); c.x += (r() - .5) * amp; c.y += (r() - .5) * amp * .6; c.z += (r() - .5) * amp; pts.push(c); } pts.push(q.clone()); return pts; };
  const tube = (pts, rr, mm) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .1), pts.length * 3, rr, 5), mm);
  const vs = [];
  for (let v = 0; v < variantes; v++) { const g = new THREE.Group(), d = a.distanceTo(b), main = zig(a, b, 14, d * .18);
    g.add(tube(main, rayon * 1.8, m)); g.add(tube(main, rayon * .6, coeur));
    for (let k = 0; k < branches; k++) { const i = 3 + Math.floor(r() * 9), o = main[i], q = o.clone().add(new THREE.Vector3((r() - .5) * d * .5, -r() * d * .3, (r() - .5) * d * .5)); g.add(tube(zig(o, q, 6, d * .08), rayon * .9, m)); }
    g.visible = false; grp.add(g); vs.push(g); }
  return { grp, mat: m, at(t, actif) { vs.forEach((g, i) => g.visible = actif && Math.floor(t * 24) % vs.length === i); } };
}

// onde de choc : anneau qui grandit et s'efface (début t0, durée d)
export function onde(x, y, z, { couleur = 0xffffff, rmax = 8, d = .6 } = {}) {
  const m = glowMat(couleur, 4, { transparent: true }), o = new THREE.Mesh(new THREE.TorusGeometry(1, .08, 8, 64), m);
  o.rotation.x = Math.PI / 2; o.position.set(x, y, z); o.visible = false; scene.add(o);
  return { obj: o, at(t, t0) { const k = (t - t0) / d; o.visible = k >= 0 && k < 1; if (!o.visible) return; o.scale.setScalar(.2 + k * rmax); m.opacity = 1 - k; o.scale.z = 1 + 4 * (1 - k); } };
}

// débris : blocs qui jaillissent d'un point (t0) avec gravité
export function debris(n, x, y, z, { couleur = 0x8a8494, force = 9, taille = .5 } = {}) {
  const bs = [];
  for (let i = 0; i < n; i++) { const s = taille * (.4 + r()), b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: couleur, roughness: .9, flatShading: true }));
    b.castShadow = true; b.visible = false; scene.add(b); const a = r() * 6.283, e = .3 + r() * 1.1;
    bs.push({ b, v: new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(force * (.5 + r())), w: new THREE.Vector3(r() * 9, r() * 9, r() * 9) }); }
  return { at(t, t0) { const k = t - t0; bs.forEach(({ b, v, w }) => { b.visible = k >= 0 && k < 3; if (!b.visible) return;
    b.position.set(x + v.x * k, Math.max(taille * .3, y + v.y * k - 9.8 * k * k / 2), z + v.z * k); b.rotation.set(w.x * k, w.y * k, w.z * k); }); } };
}

// feu : flammes en particules qui montent depuis une zone (cx, cz, rayon), intensité 0..1
export function feu(cx, y, cz, { rayon = 1, n = 600, hauteur = 3, couleur = 0xff7a1a } = {}) {
  let I = 0;
  const p = particules(n, { couleur, taille: .35 }, (i, t, v, [a, b, c, d]) => { if (b > I) return false; const life = (t * (.8 + c) + a * 3) % 1, rr = rayon * Math.sqrt(d) * (1 - life * .6), ang = a * 6.283 + t * 2;
    v.set(cx + Math.cos(ang) * rr, y + life * hauteur * (.6 + c * .6), cz + Math.sin(ang) * rr); });
  const coeur = particules(Math.floor(n / 3), { couleur: 0xffe27a, taille: .25 }, (i, t, v, [a, b, c, d]) => { if (b > I) return false; const life = (t * 1.4 + a * 3) % 1, rr = rayon * .5 * Math.sqrt(d);
    v.set(cx + Math.cos(a * 6.283) * rr, y + life * hauteur * .5, cz + Math.sin(a * 6.283) * rr); });
  return { at(t, i = 1) { I = i; p.at(t); coeur.at(t); } };
}

// pics de glace qui sortent du sol en ligne de a vers b (t0, durée d)
export function picsGlace(a, b, { n = 14, d = .8, h = 3 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x4fc3ff, emissiveIntensity: .25, roughness: .1, transparent: true, opacity: .9 }), ps = [];
  for (let i = 0; i < n; i++) { const k = i / (n - 1), c = new THREE.Mesh(new THREE.ConeGeometry(.35 + r() * .3, 1, 6), m); c.position.copy(a.clone().lerp(b, k)).add(new THREE.Vector3((r() - .5) * .8, 0, (r() - .5) * .8));
    c.rotation.set((r() - .5) * .5, 0, (r() - .5) * .5); c.userData = { k, h: h * (.6 + r() * .7) }; c.visible = false; scene.add(c); ps.push(c); }
  return { at(t, t0) { ps.forEach(c => { const k = (t - t0 - c.userData.k * d * .6) / .25; c.visible = k > 0; const s = Math.min(1, k); c.scale.set(1, c.userData.h * s, 1); c.position.y = c.userData.h * s / 2; }); } };
}

// traînée lumineuse derrière un objet (positions passées calculées par pos(t))
export function trainee(pos, { couleur = 0xffffff, n = 24, pas = .015, rayon = .12 } = {}) {
  const ms = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(rayon * (1 - i / n), 8, 6), glowMat(couleur, 4 * (1 - i / n), { transparent: true, opacity: 1 - i / n })); m.visible = false; scene.add(m); ms.push(m); }
  return { at(t, actif) { ms.forEach((m, i) => { m.visible = actif; if (actif) m.position.copy(pos(t - i * pas)); }); } };
}
