// Kadife Sinema : salle 3D (three.js). Ali Stüdyo demo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- textes ----------
const T = {
  tr: { salon:'Salon 1 · 168 koltuk', filmbilgi:'Animasyon · 10 dk · Bugün', plan2d:'2D plan', perde:'PERDE', bos:'Boş', dolu:'Dolu', secilen:'Seçilen',
    odeme:'Ödeme', adsoyad:'Ad soyad', telefon:'Telefon', demonot:'Demo: gerçek ödeme alınmaz.', biletin:'Biletin hazır', tamam:'Tamam', al:'Biletleri al',
    yukleniyor:'Salon hazırlanıyor…', zonlar:['Ön','Orta','Arka'], sira:'sıra', no:'numara', bosKoltuk:'boş koltuk', den:"'den",
    ipucu0:'<b>Bir bölüm seç.</b> Fareyle üzerine gel: fiyat ve boş koltuklar görünür.', ipucu0d:'<b>Bir bölüm seç.</b> Koltuklara dokun.', ipucu1:'<b>Bir koltuk seç.</b> Kırmızılar boş, griler dolu.',
    ipucu2:'<b>Koltuğundan perdeye bak.</b> Etrafına bakmak için fareyi oynat (telefonda sürükle).', geri:'Geri', genel:'Tüm salon', ekle:'Bu koltuğu ekle', cikar:'Sepetten çıkar',
    isik:'Işıkları kapat', isikAc:'Işıkları aç', baska:'Başka koltuk', koltuk:'koltuk', ode:'öde', dolumsg:'Bu koltuk dolu', maks:'En fazla 4 koltuk',
    seans:'Seans', toplam:'Toplam', bilet:'Bilet', kapi:'Kapı', sec:'Seç', gorunum:'Görüş', iyi:'çok iyi', orta:'iyi', uzak:'uzak' },
  en: { salon:'Hall 1 · 168 seats', filmbilgi:'Animation · 10 min · Today', plan2d:'2D map', perde:'SCREEN', bos:'Free', dolu:'Taken', secilen:'Selected',
    odeme:'Checkout', adsoyad:'Full name', telefon:'Phone', demonot:'Demo: no real payment is taken.', biletin:'Your ticket is ready', tamam:'Done', al:'Buy tickets',
    yukleniyor:'Preparing the hall…', zonlar:['Front','Middle','Back'], sira:'row', no:'seat', bosKoltuk:'free seats', den:' from',
    ipucu0:'<b>Pick a section.</b> Hover it to see the price and free seats.', ipucu0d:'<b>Pick a section.</b> Tap the seats.', ipucu1:'<b>Pick a seat.</b> Red is free, grey is taken.',
    ipucu2:'<b>This is your view of the screen.</b> Move the mouse to look around (drag on a phone).', geri:'Back', genel:'Whole hall', ekle:'Add this seat', cikar:'Remove',
    isik:'Lights off', isikAc:'Lights on', baska:'Other seat', koltuk:'seat(s)', ode:'pay', dolumsg:'This seat is taken', maks:'4 seats max',
    seans:'Show', toplam:'Total', bilet:'Ticket', kapi:'Door', sec:'Choose', gorunum:'View', iyi:'great', orta:'good', uzak:'far' },
  fr: { salon:'Salle 1 · 168 fauteuils', filmbilgi:'Animation · 10 min · Aujourd’hui', plan2d:'Plan 2D', perde:'ÉCRAN', bos:'Libre', dolu:'Pris', secilen:'Choisi',
    odeme:'Paiement', adsoyad:'Nom et prénom', telefon:'Téléphone', demonot:'Démo : aucun paiement réel.', biletin:'Ton billet est prêt', tamam:'Terminé', al:'Acheter',
    yukleniyor:'La salle se prépare…', zonlar:['Devant','Centre','Fond'], sira:'rang', no:'place', bosKoltuk:'places libres', den:' dès',
    ipucu0:'<b>Choisis une zone.</b> Passe dessus pour voir le prix et les places libres.', ipucu0d:'<b>Choisis une zone.</b> Touche les fauteuils.', ipucu1:'<b>Choisis un fauteuil.</b> Rouge = libre, gris = pris.',
    ipucu2:'<b>Voilà l’écran depuis ta place.</b> Bouge la souris pour regarder autour (glisse sur téléphone).', geri:'Retour', genel:'Toute la salle', ekle:'Ajouter cette place', cikar:'Retirer',
    isik:'Éteindre', isikAc:'Rallumer', baska:'Autre place', koltuk:'place(s)', ode:'payer', dolumsg:'Place déjà prise', maks:'4 places maximum',
    seans:'Séance', toplam:'Total', bilet:'Billet', kapi:'Porte', sec:'Choisir', gorunum:'Vue', iyi:'très bonne', orta:'bonne', uzak:'loin' },
};
// langue : ?lang=xx, sinon celle du téléphone (évite que le traducteur du navigateur abîme les noms)
let dil = (new URLSearchParams(location.search).get('lang') || navigator.language || 'tr').slice(0, 2).toLowerCase(); if (!['tr', 'en', 'fr'].includes(dil)) dil = 'en';
const dokunmatik = matchMedia('(pointer: coarse)').matches;
const t = k => T[dil][k];
// ?tur=1 : mode film (vidéo de présentation rendue image par image, horloge pilotée par window.frame)
const TUR = new URLSearchParams(location.search).has('tur'); let saat = 0; const simdi = () => TUR ? saat : performance.now();

// ---------- salle ----------
const SIRALAR = 'ABCDEFGHIJKL'.split(''), KOLON = 14;
const ZONLAR = [ { r:[0,3], fiyat:160 }, { r:[4,7], fiyat:220 }, { r:[8,11], fiyat:190 } ];
const SEANSLAR = ['14:00','17:30','21:00'];
const DOLULUK = [0.28, 0.45, 0.62];
const ARALIK_X = 0.92, ARALIK_Z = 1.25, YUKSELME = 0.34, PERDE_Z = -12.5, ILK_Z = -4.2;
const PERDE = { w:14, h:6, y:4.6 };
const zonu = r => ZONLAR.findIndex(z => r >= z.r[0] && r <= z.r[1]);
const koltukPos = (r, c) => new THREE.Vector3((c - (KOLON - 1) / 2) * ARALIK_X + (c >= KOLON / 2 ? 0.35 : -0.35), r * YUKSELME, ILK_Z + r * ARALIK_Z);

let seans = 2, dolu = new Set(), sepet = [];
function rastgele(seed){ return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function doluHesapla(){
  const rnd = rastgele(1234 + seans * 99); dolu = new Set();
  for (let r = 0; r < 12; r++) for (let c = 0; c < KOLON; c++) {
    const merkez = 1 - Math.abs(c - 6.5) / 9 - Math.abs(r - 6) / 16;
    if (rnd() < DOLULUK[seans] * (0.55 + merkez)) dolu.add(r * KOLON + c);
  }
}

// ---------- three ----------
const canvas = document.getElementById('sahne');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: TUR || devicePixelRatio < 1.5, powerPreference: 'low-power', preserveDrawingBuffer: TUR });
renderer.setPixelRatio(TUR ? devicePixelRatio : Math.min(devicePixelRatio, 1.25)); // PC lent d'Ali : pas plus
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0809);
scene.fog = new THREE.Fog(0x0d0809, 28, 60);
const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 120);

const ambient = new THREE.AmbientLight(0xffe2cc, 0.55);
const hemi = new THREE.HemisphereLight(0xffd9b8, 0x1a0e10, 0.6);
scene.add(ambient, hemi);
const perdeIsik = new THREE.DirectionalLight(0xcfd8ff, 0.25);
perdeIsik.position.set(0, PERDE.y, PERDE_Z + 1); perdeIsik.target.position.set(0, 0, 10);
scene.add(perdeIsik, perdeIsik.target);
const duvarIsiklari = [];

// canvas -> texture
function doku(w, h, ciz){ const c = document.createElement('canvas'); c.width = w; c.height = h; ciz(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }

// halı (moquette) : grain sombre
const haliDoku = doku(256, 256, (g, w, h) => { g.fillStyle = '#2a1619'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${60 + Math.random() * 40},${20 + Math.random() * 15},${25 + Math.random() * 15},.35)`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } });
haliDoku.wrapS = haliDoku.wrapT = THREE.RepeatWrapping; haliDoku.repeat.set(6, 2);
const haliMat = new THREE.MeshStandardMaterial({ map: haliDoku, roughness: 1 });
const kenarMat = new THREE.MeshStandardMaterial({ color: 0xd4a23a, emissive: 0x6b4a12, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.6 });

// gradins
for (let r = 0; r < 12; r++) {
  const y = r * YUKSELME, z = ILK_Z + r * ARALIK_Z;
  const kat = new THREE.Mesh(new THREE.BoxGeometry(18, y + 0.02, ARALIK_Z), haliMat);
  kat.position.set(0, (y + 0.02) / 2 - 0.01, z); scene.add(kat);
  // fine bande lumineuse au bord de chaque marche (allée)
  for (const sx of [-1, 1]) { const led = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.04), kenarMat); led.position.set(sx * 7.1, y + 0.02, z - ARALIK_Z / 2 + 0.03); scene.add(led); }
}
const onZemin = new THREE.Mesh(new THREE.BoxGeometry(18, 0.02, 9), haliMat); onZemin.position.set(0, -0.01, PERDE_Z + 4); scene.add(onZemin);

// murs : panneaux acoustiques en tissu, plis verticaux
const duvarDoku = doku(512, 256, (g, w, h) => {
  for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, '#2b1a1d'); gr.addColorStop(.5, '#3a2327'); gr.addColorStop(1, '#221518'); g.fillStyle = gr; g.fillRect(x, 0, 32, h); } });
duvarDoku.wrapS = THREE.RepeatWrapping; duvarDoku.repeat.set(4, 1);
const duvarMat = new THREE.MeshStandardMaterial({ map: duvarDoku, roughness: 0.95 });
const DUVAR_BOY = 32, DUVAR_Z = 0;
for (const sx of [-1, 1]) {
  const d = new THREE.Mesh(new THREE.PlaneGeometry(DUVAR_BOY, 13), duvarMat);
  d.rotation.y = -sx * Math.PI / 2; d.position.set(sx * 9, 5.5, DUVAR_Z); scene.add(d);
}
const arka = new THREE.Mesh(new THREE.PlaneGeometry(18, 13), duvarMat); arka.rotation.y = Math.PI; arka.position.set(0, 5.5, 15.5); scene.add(arka);
const tavan = new THREE.Mesh(new THREE.PlaneGeometry(18, DUVAR_BOY), new THREE.MeshStandardMaterial({ color: 0x120b0c, roughness: 1 }));
tavan.rotation.x = Math.PI / 2; tavan.position.set(0, 12, 0); scene.add(tavan);
const onDuvar = new THREE.Mesh(new THREE.PlaneGeometry(18, 13), new THREE.MeshStandardMaterial({ color: 0x0f0a0b, roughness: 1 })); onDuvar.position.set(0, 5.5, PERDE_Z - 0.3); scene.add(onDuvar);

// appliques : bande verticale de lumière chaude (lumière vers le haut et vers le bas)
const isikDoku = doku(64, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,190,130,0)'); gr.addColorStop(.42, 'rgba(255,200,140,.85)');
  gr.addColorStop(.5, 'rgba(255,235,200,1)'); gr.addColorStop(.58, 'rgba(255,200,140,.85)'); gr.addColorStop(1, 'rgba(255,190,130,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const yan = g.createLinearGradient(0, 0, w, 0); yan.addColorStop(0, 'rgba(0,0,0,1)'); yan.addColorStop(.3, 'rgba(0,0,0,0)'); yan.addColorStop(.7, 'rgba(0,0,0,0)'); yan.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = yan; g.fillRect(0, 0, w, h); });
const isikMat = new THREE.MeshBasicMaterial({ map: isikDoku, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const apliMat = new THREE.MeshStandardMaterial({ color: 0x1a1012, metalness: 0.5, roughness: 0.5 });
for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) {
  const z = PERDE_Z + 3 + i * 3.4, y = 5.2;
  const isik = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 3.6), isikMat.clone());
  isik.rotation.y = -sx * Math.PI / 2; isik.position.set(sx * 8.97, y, z); scene.add(isik);
  const apli = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.3), apliMat); apli.position.set(sx * 8.92, y, z); scene.add(apli);
  duvarIsiklari.push(isik);
  if (i % 4 === 0) { const p = new THREE.PointLight(0xffb27a, 6, 9, 1.6); p.position.set(sx * 8.2, y, z); scene.add(p); duvarIsiklari.push(p); }
}

// écran + rideaux
const perdeCerceve = new THREE.Mesh(new THREE.PlaneGeometry(PERDE.w + 0.6, PERDE.h + 0.6), new THREE.MeshBasicMaterial({ color: 0x050304 }));
perdeCerceve.position.set(0, PERDE.y, PERDE_Z - 0.02); scene.add(perdeCerceve);
let afisDoku = afisCiz();
const perdeMat = new THREE.MeshBasicMaterial({ map: afisDoku, toneMapped: false });
const perde = new THREE.Mesh(new THREE.PlaneGeometry(PERDE.w, PERDE.h), perdeMat);
perde.position.set(0, PERDE.y, PERDE_Z); scene.add(perde);
function afisCiz(){
  return doku(1400, 600, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * .7); gr.addColorStop(0, '#f6f1ea'); gr.addColorStop(1, '#cfc6bb');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1d1f'; g.textAlign = 'center';
    g.font = '600 120px Oswald, sans-serif'; g.fillText('BIG BUCK BUNNY', w / 2, h / 2 + 10);
    g.font = '600 38px Manrope, sans-serif'; g.fillStyle = '#7a6a64'; g.fillText(`${SEANSLAR[seans]}  ·  Kadife Sinema  ·  Salon 1`, w / 2, h / 2 + 80);
  });
}
const katlanDoku = doku(256, 64, (g, w) => { for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#4a0d16'); gr.addColorStop(.5, '#8f1a28'); gr.addColorStop(1, '#3b0a12'); g.fillStyle = gr; g.fillRect(x, 0, 16, 64); } });
katlanDoku.wrapS = THREE.RepeatWrapping; katlanDoku.repeat.set(2, 1);
for (const sx of [-1, 1]) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 8.5), new THREE.MeshStandardMaterial({ map: katlanDoku, roughness: .8 }));
  p.position.set(sx * (PERDE.w / 2 + 0.9), 4.2, PERDE_Z + 0.05); scene.add(p);
}
const sahneKenar = new THREE.Mesh(new THREE.BoxGeometry(17, 0.06, 0.06), kenarMat); sahneKenar.position.set(0, 1.25, PERDE_Z + 0.4); scene.add(sahneKenar);

// fauteuils (InstancedMesh)
function kutu(w, h, d, x, y, z, rx = 0, rad = 0.05){ const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.2, h / 2.2, d / 2.2)); if (rx) g.rotateX(rx); g.translate(x, y, z); return g; }
const kadifeGeo = mergeGeometries([ kutu(.72, .2, .6, 0, .44, -.02, 0, .08), kutu(.72, .86, .2, 0, .9, .3, -.14, .09) ]);
const kolGeo = mergeGeometries([ kutu(.09, .1, .62, -.42, .66, -.02, 0, .04), kutu(.09, .1, .62, .42, .66, -.02, 0, .04), kutu(.06, .5, .5, -.42, .38, .02, 0, .02), kutu(.06, .5, .5, .42, .38, .02, 0, .02), kutu(.86, .24, .1, 0, .12, .34, 0, .02) ]);
const N = 12 * KOLON;
const kadifeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62 });
const koltuklar = new THREE.InstancedMesh(kadifeGeo, kadifeMat, N);
const kollar = new THREE.InstancedMesh(kolGeo, new THREE.MeshStandardMaterial({ color: 0x1c1315, roughness: .5, metalness: .3 }), N);
const m = new THREE.Matrix4();
for (let r = 0; r < 12; r++) for (let c = 0; c < KOLON; c++) { m.makeTranslation(koltukPos(r, c)); koltuklar.setMatrixAt(r * KOLON + c, m); kollar.setMatrixAt(r * KOLON + c, m); }
scene.add(koltuklar, kollar);

const RENK = { bos: new THREE.Color(0xa3192d), dolu: new THREE.Color(0x4a4044), sec: new THREE.Color(0xd4a23a), ust: new THREE.Color(0xe0384b), soluk: new THREE.Color(0x2a1a1c) };
let hoverKoltuk = -1, hoverZon = -1, aktifZon = -1, aktifKoltuk = -1;
function renkleri(){ kirli = true;
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / KOLON);
    let col = dolu.has(i) ? RENK.dolu : RENK.bos;
    if (sepet.includes(i) || i === aktifKoltuk) col = RENK.sec;
    else if (i === hoverKoltuk && !dolu.has(i)) col = RENK.ust;
    else if (mod === 'zon' && zonu(r) !== aktifZon) col = RENK.soluk;
    koltuklar.setColorAt(i, col);
  }
  koltuklar.instanceColor.needsUpdate = true;
}

// zones : cadre lumineux au survol + volumes invisibles pour le clic
const zonKutulari = ZONLAR.map((z, i) => {
  const a = koltukPos(z.r[0], 0), b = koltukPos(z.r[1], KOLON - 1);
  const cx = 0, cz = (a.z + b.z) / 2, w = 14.6, d = b.z - a.z + 1.3, y = (a.y + b.y) / 2 + 0.7;
  const kutuM = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2 + (b.y - a.y), d), new THREE.MeshBasicMaterial({ visible: false }));
  kutuM.position.set(cx, y, cz); kutuM.userData.zon = i; scene.add(kutuM);
  const pts = [[-w / 2, a.z - .65, a.y + 1.45], [w / 2, a.z - .65, a.y + 1.45], [w / 2, b.z + .65, b.y + 1.45], [-w / 2, b.z + .65, b.y + 1.45]]
    .map(([x, z, yy]) => new THREE.Vector3(x, yy, z));
  const cizgi = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf1e8da, transparent: true, opacity: 0 }));
  scene.add(cizgi);
  return { kutu: kutuM, cizgi, merkez: new THREE.Vector3(0, b.y + 1.8, cz) };
});

// hexagone flottant au-dessus du fauteuil survolé
const isaret = new THREE.Sprite(new THREE.SpriteMaterial({ map: doku(128, 128, (g, w) => {
  g.strokeStyle = '#f1e8da'; g.lineWidth = 7; g.beginPath();
  for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g[k ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * 52, w / 2 + Math.sin(a) * 52); }
  g.closePath(); g.stroke(); }), transparent: true, depthTest: false }));
isaret.scale.set(.95, .95, 1); isaret.visible = false; isaret.renderOrder = 5; scene.add(isaret);
// halo autour de l'écran quand la salle s'éteint
const hale = new THREE.Mesh(new THREE.PlaneGeometry(PERDE.w * 1.7, PERDE.h * 2.1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
  map: doku(256, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(210,220,255,.9)'); gr.addColorStop(.45, 'rgba(180,190,240,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }));
hale.position.set(0, PERDE.y, PERDE_Z - 0.1); scene.add(hale);

// ---------- caméra ----------
const GENEL = { pos: new THREE.Vector3(0, 10.5, 16.5), hedef: new THREE.Vector3(0, 1.2, 0.5) };
const dikey = () => innerWidth < innerHeight;
const genelPoz = () => dikey() ? { pos: new THREE.Vector3(0, 19, 27), hedef: new THREE.Vector3(0, 1, -0.5) } : GENEL;
const camHedef = GENEL.hedef.clone();
const taban = GENEL.pos.clone();           // position « de base » ; la caméra = taban + léger décalage qui suit la souris
cam.position.copy(taban); cam.lookAt(camHedef);
let ucus = null;
// vol en courbe : point de contrôle soulevé et décalé sur le côté (la caméra tourne autour de la salle au lieu d'aller tout droit)
function uc(pos, hedef, sure = 1300, yan = 1){
  const p0 = taban.clone(), p1 = pos.clone(), d = p0.distanceTo(p1);
  const ort = p0.clone().add(p1).multiplyScalar(.5), dik = new THREE.Vector3(p1.z - p0.z, 0, p0.x - p1.x).normalize();
  const kontrol = ort.add(new THREE.Vector3(0, d * .22, 0)).add(dik.multiplyScalar(d * .28 * yan));
  ucus = { p0, kontrol, p1, h0: camHedef.clone(), h1: hedef.clone(), t0: simdi(), sure };
}
const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
let bakYaw = 0, bakPitch = 0, hedefYaw = 0, hedefPitch = 0;
const fareN = new THREE.Vector2(), paralaks = new THREE.Vector3();

// ---------- état / interface ----------
let mod = 'genel';
const $ = id => document.getElementById(id);
const ipucu = $('ipucu'), etiket = $('etiket'), kEtiket = $('koltukEtiket'), panel = $('panel');
const ikon = { geri: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>',
  isik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
  ekle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 5v14M5 12h14"/></svg>' };
const koltukAdi = i => `${SIRALAR[Math.floor(i / KOLON)]}${i % KOLON + 1}`;
const fiyat = i => ZONLAR[zonu(Math.floor(i / KOLON))].fiyat;
const tl = n => `${n.toLocaleString('tr-TR')} TL`;

function genelMod(){
  mod = 'genel'; boyut(); aktifZon = -1; aktifKoltuk = -1; isikAyarla(true);
  document.body.classList.remove('panel-acik'); uc(genelPoz().pos, genelPoz().hedef); ipucu.innerHTML = t(dokunmatik ? 'ipucu0d' : 'ipucu0'); panel.hidden = true; renkleri();
}
function zonMod(z){
  mod = 'zon'; boyut(); isaret.visible = false; aktifZon = z; aktifKoltuk = -1; hoverZon = -1; isikAyarla(true);
  const Z = ZONLAR[z], a = koltukPos(Z.r[0], 0), b = koltukPos(Z.r[1], 0), cz = (a.z + b.z) / 2;
  // vue de biais, comme un spectateur debout dans l'allée de droite
  uc(dikey() ? new THREE.Vector3(5, b.y + 15, b.z + 12) : new THREE.Vector3(6.5, b.y + 9.5, b.z + 6.5),
     new THREE.Vector3(-0.6, a.y, cz - 0.4), 1400, z % 2 ? -1 : 1);
  ipucu.innerHTML = t('ipucu1'); etiket.hidden = true; zonCizgileri(-1);
  panelGoster(`${t('zonlar')[z]} · ${SIRALAR[Z.r[0]]}–${SIRALAR[Z.r[1]]}`, `${bosSay(z)} ${t('bosKoltuk')} · ${tl(Z.fiyat)}`,
    [[t('genel'), 'btn', ikon.geri, genelMod]]);
  renkleri();
}
function koltukMod(i){
  mod = 'koltuk'; aktifKoltuk = i; bakYaw = bakPitch = hedefYaw = hedefPitch = 0; isaret.visible = false;
  const p = koltukPos(Math.floor(i / KOLON), i % KOLON);
  uc(p.clone().add(new THREE.Vector3(0, 1.18, 0.08)), new THREE.Vector3(p.x * 0.35, PERDE.y - 0.3, PERDE_Z), 1700, p.x > 0 ? 1 : -1);
  ipucu.innerHTML = t('ipucu2'); kEtiket.hidden = true; filmHazirla(); boyut();
  koltukPaneli(); renkleri();
}
function koltukPaneli(){
  const i = aktifKoltuk, r = Math.floor(i / KOLON), sepette = sepet.includes(i);
  const kalite = r < 3 ? t('orta') : r < 9 ? t('iyi') : t('orta');
  panelGoster(`${SIRALAR[r]} ${t('sira')} · ${i % KOLON + 1} ${t('no')}`, `${tl(fiyat(i))} · ${t('gorunum')}: ${kalite}`, [
    [t('baska'), 'btn', ikon.geri, () => zonMod(zonu(r))],
    [isikAcik ? t('isik') : t('isikAc'), 'btn' + (isikAcik ? '' : ' acik'), ikon.isik, () => { isikAyarla(!isikAcik); koltukPaneli(); }],
    sepette ? [t('cikar'), 'btn', '', () => { sepet = sepet.filter(x => x !== i); sepetCiz(); koltukPaneli(); renkleri(); }]
            : [t('ekle'), 'ana', ikon.ekle, () => sepeteEkle(i)],
  ]);
}
function panelGoster(baslik, alt, butonlar){
  $('panelBaslik').textContent = baslik; $('panelAlt').textContent = alt;
  const kap = $('panelButonlar'); kap.innerHTML = '';
  for (const [y, cls, ik, fn] of butonlar) { const b = document.createElement('button'); b.className = cls; b.innerHTML = ik + `<span>${y}</span>`; b.onclick = fn; kap.append(b); }
  panel.hidden = false; document.body.classList.add('panel-acik'); sepetCiz();
}
function sepeteEkle(i){
  if (sepet.includes(i)) return;
  if (sepet.length >= 4) { $('panelAlt').textContent = t('maks'); return; }
  sepet.push(i); sepetCiz(); renkleri(); zonMod(zonu(Math.floor(i / KOLON)));
}
function sepetCiz(){
  const s = $('sepet'); s.hidden = sepet.length === 0;
  $('sepetSayi').textContent = `${sepet.length} ${t('koltuk')}`;
  $('sepetListe').textContent = ' ' + sepet.map(koltukAdi).join(', ');
  $('sepetToplam').textContent = tl(sepet.reduce((a, i) => a + fiyat(i), 0));
  s.classList.toggle('ust-panel', !panel.hidden);
}
const bosSay = z => { let n = 0; for (let r = ZONLAR[z].r[0]; r <= ZONLAR[z].r[1]; r++) for (let c = 0; c < KOLON; c++) if (!dolu.has(r * KOLON + c)) n++; return n; };
function zonBul(){ const h = ray.intersectObject(koltuklar)[0]; if (h) return zonu(Math.floor(h.instanceId / KOLON)); const k = ray.intersectObjects(zonKutulari.map(k => k.kutu)); return k.length ? k[k.length - 1].object.userData.zon : -1; }
function zonCizgileri(z){ zonKutulari.forEach((k, i) => k.cizgi.material.opacity = i === z ? 0.9 : 0); }

// lumières + film
let isikAcik = true, video = null;
function filmHazirla(){
  if (video) return;
      video = document.createElement('video');
      video.crossOrigin = 'anonymous'; video.loop = true; video.muted = true; video.playsInline = true; video.preload = 'auto';
      video.src = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.480p.vp9.webm';
      // on ne montre la vidéo qu'une fois une vraie image décodée (sinon écran noir sur téléphone)
      const filmGoster = () => { if (!isikAcik && video.readyState >= 2 && video.currentTime > 0) { perdeMat.map = video._tx; perdeMat.needsUpdate = kirli = true; } };
      video.addEventListener('timeupdate', filmGoster);
      const vt = TUR ? new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 854, height: 480 })) : new THREE.VideoTexture(video); vt.colorSpace = THREE.SRGBColorSpace; video._tx = vt;
      video.load();
}
function isikAyarla(ac){
  isikAcik = ac;
  if (!ac) { filmHazirla(); if (!TUR) video.play().catch(e => console.warn('film', e.name)); }
  else if (video) { video.pause(); perdeMat.map = afisDoku; perdeMat.needsUpdate = kirli = true; }
  isikHedef = ac ? 1 : 0;
}
let isikHedef = 1, isikSeviye = 1;

// ---------- pointeur ----------
const ray = new THREE.Raycaster(), fare = new THREE.Vector2();
let surukle = null, tiklama = null;
function fareAyarla(e){ fare.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(fare, cam); }
canvas.addEventListener('pointerdown', e => { tiklama = { x: e.clientX, y: e.clientY }; if (mod === 'koltuk' && e.pointerType !== 'mouse') surukle = { x: e.clientX, y: e.clientY, yaw: hedefYaw, pitch: hedefPitch }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', e => {
  const az = tiklama && Math.hypot(e.clientX - tiklama.x, e.clientY - tiklama.y) < 6; surukle = null; tiklama = null;
  if (!az || ucus) return;
  fareAyarla(e);
  if (mod === 'genel') { const z = zonBul(); if (z >= 0) zonMod(z); }
  else if (mod === 'zon') {
    const h = ray.intersectObject(koltuklar)[0];
    if (h) { const i = h.instanceId; if (dolu.has(i)) { $('panelAlt').textContent = `${koltukAdi(i)} · ${t('dolumsg')}`; } else koltukMod(i); }
    else { const z = ray.intersectObjects(zonKutulari.map(k => k.kutu))[0]; if (z && z.object.userData.zon !== aktifZon) zonMod(z.object.userData.zon); }
  }
});
canvas.addEventListener('pointermove', e => {
  fareN.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (surukle) { hedefYaw = THREE.MathUtils.clamp(surukle.yaw - (e.clientX - surukle.x) * 0.004, -0.85, 0.85); hedefPitch = THREE.MathUtils.clamp(surukle.pitch + (e.clientY - surukle.y) * 0.003, -0.3, 0.35); return; }
  // depuis le siège, à la souris : le regard suit le pointeur (pas besoin de cliquer)
  if (mod === 'koltuk' && e.pointerType === 'mouse') { hedefYaw = fareN.x * 0.75; hedefPitch = fareN.y * 0.3; }
  if (ucus || e.pointerType === 'touch') return;
  fareAyarla(e);
  if (mod === 'genel') {
    const z = zonBul();
    if (z !== hoverZon) { hoverZon = z; zonCizgileri(z); canvas.style.cursor = z >= 0 ? 'pointer' : ''; }
    if (z >= 0) { const Z = ZONLAR[z]; etiket.innerHTML = `<strong>${t('zonlar')[z]} · ${SIRALAR[Z.r[0]]}–${SIRALAR[Z.r[1]]}</strong><span>${bosSay(z)} ${t('bosKoltuk')} · <em>${tl(Z.fiyat)}</em></span>`; etiket.hidden = false; }
    else etiket.hidden = true;
  } else if (mod === 'zon') {
    const h = ray.intersectObject(koltuklar)[0], i = h ? h.instanceId : -1;
    if (i !== hoverKoltuk) { hoverKoltuk = i; renkleri(); canvas.style.cursor = i >= 0 && !dolu.has(i) ? 'pointer' : '';
      isaret.visible = i >= 0 && !dolu.has(i); if (isaret.visible) isaret.position.copy(koltukPos(Math.floor(i / KOLON), i % KOLON)).add(new THREE.Vector3(0, 1.85, 0.1)); }
    if (i >= 0) { kEtiket.innerHTML = dolu.has(i) ? `${koltukAdi(i)} · ${t('dolu')}` : `${SIRALAR[Math.floor(i / KOLON)]} ${t('sira')} · ${i % KOLON + 1} ${t('no')} · <b>${tl(fiyat(i))}</b>`;
      kEtiket.style.left = e.clientX + 'px'; kEtiket.style.top = e.clientY + 'px'; kEtiket.hidden = false; }
    else kEtiket.hidden = true;
  }
});
canvas.addEventListener('pointerleave', () => { etiket.hidden = true; kEtiket.hidden = true; });

// ---------- seances, langue ----------
function seanslariCiz(){
  const k = document.querySelector('.seanslar'); k.innerHTML = '';
  SEANSLAR.forEach((s, i) => { const b = document.createElement('button'); b.textContent = s; b.className = i === seans ? 'secili' : '';
    b.setAttribute('aria-pressed', i === seans); b.onclick = () => { seans = i; sepet = []; doluHesapla(); afisDoku = afisCiz(); if (isikAcik) { perdeMat.map = afisDoku; perdeMat.needsUpdate = kirli = true; } seanslariCiz(); sepetCiz(); genelMod(); }; k.append(b); });
}
function diliUygula(){
  document.documentElement.lang = dil;
  document.querySelectorAll('[data-t]').forEach(el => el.textContent = t(el.dataset.t));
  document.querySelectorAll('.diller button').forEach(b => b.classList.toggle('secili', b.dataset.dil === dil));
  $('odemeBtn').textContent = `${t('toplam')} ${tl(sepet.reduce((a, i) => a + fiyat(i), 0))} · ${t('ode')}`;
  if (mod === 'genel') ipucu.innerHTML = t(dokunmatik ? 'ipucu0d' : 'ipucu0'); else if (mod === 'zon') zonMod(aktifZon); else koltukPaneli();
  sepetCiz();
}
document.querySelectorAll('.diller button').forEach(b => b.onclick = () => { dil = b.dataset.dil; diliUygula(); });

// ---------- plan 2D ----------
function planCiz(){
  const iz = $('planIzgara'); iz.innerHTML = '';
  for (let r = 0; r < 12; r++) {
    const row = document.createElement('div'); row.className = 'plan-sira' + (r === 4 || r === 8 ? ' ara' : '');
    row.innerHTML = `<em>${SIRALAR[r]}</em>`;
    for (let c = 0; c < KOLON; c++) { const i = r * KOLON + c, b = document.createElement('button');
      b.disabled = dolu.has(i); b.classList.toggle('sec', sepet.includes(i));
      b.setAttribute('aria-label', `${koltukAdi(i)} ${dolu.has(i) ? t('dolu') : tl(fiyat(i))}`);
      b.onclick = () => { $('plan').hidden = true; koltukMod(i); }; row.append(b); if (c === KOLON / 2 - 1) row.append(document.createElement('span')); }
    row.insertAdjacentHTML('beforeend', `<em>${SIRALAR[r]}</em>`); iz.append(row);
  }
}
$('plan2d').onclick = () => { planCiz(); $('plan').hidden = false; };
document.querySelectorAll('[data-kapat]').forEach(b => b.addEventListener('click', () => b.closest('.ortu').hidden = true));
document.querySelectorAll('.ortu').forEach(o => o.addEventListener('click', e => { if (e.target === o) o.hidden = true; }));
addEventListener('keydown', e => { if (e.key === 'Escape') { const acik = [...document.querySelectorAll('.ortu')].find(o => !o.hidden); if (acik) acik.hidden = true; else if (mod === 'koltuk') zonMod(zonu(Math.floor(aktifKoltuk / KOLON))); else if (mod === 'zon') genelMod(); } });

// ---------- paiement + billet ----------
$('sepetAl').onclick = () => {
  const ozet = sepet.map(i => `<div><span>${koltukAdi(i)} · ${t('zonlar')[zonu(Math.floor(i / KOLON))]}</span><span>${tl(fiyat(i))}</span></div>`).join('');
  $('odemeOzet').innerHTML = `<div><span>Big Buck Bunny</span><span>${t('seans')} ${SEANSLAR[seans]}</span></div>${ozet}<div class="toplam"><span>${t('toplam')}</span><span>${tl(sepet.reduce((a, i) => a + fiyat(i), 0))}</span></div>`;
  $('odemeBtn').textContent = `${t('toplam')} ${tl(sepet.reduce((a, i) => a + fiyat(i), 0))} · ${t('ode')}`;
  $('odeme').hidden = false; $('odemeForm').ad.focus();
};
$('odemeForm').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; let ok = true;
  for (const inp of [f.ad, f.tel]) { const v = inp.checkValidity(); inp.classList.toggle('hata', !v); ok = ok && v; }
  if (!ok) return;
  const kod = 'KS' + Date.now().toString(36).toUpperCase().slice(-6);
  $('biletler').innerHTML = sepet.map((i, k) => { const r = Math.floor(i / KOLON), code = `${kod}-${koltukAdi(i)}`;
    return `<div class="bilet"><div class="bilet-sol"><small>Kadife Sinema · Salon 1 · ${f.ad.value.replace(/[<>&"]/g, '')}</small><strong>Big Buck Bunny</strong>
    <dl><dt>${t('seans')}</dt><dt>${t('sira')}</dt><dt>${t('no')}</dt><dt>${t('kapi')}</dt><dd>${SEANSLAR[seans]}</dd><dd>${SIRALAR[r]}</dd><dd>${i % KOLON + 1}</dd><dd>${i % KOLON < KOLON / 2 ? 'L' : 'R'}</dd></dl></div>
    <div class="bilet-sag"><img alt="QR ${code}" src="https://api.qrserver.com/v1/create-qr-code/?size=184x184&margin=0&data=${encodeURIComponent(code)}"><span>${code}</span></div></div>`; }).join('');
  sepet.forEach(i => dolu.add(i)); sepet = []; f.reset(); $('odeme').hidden = true; $('bilet').hidden = false; sepetCiz(); genelMod();
});

// ---------- boucle ----------
function boyut(){ const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? (mod === 'koltuk' ? 92 : 68) : (mod === 'koltuk' ? 58 : 50); cam.updateProjectionMatrix(); }
addEventListener('resize', boyut);
const v = new THREE.Vector3();
function dongu(now){
  if (ucus) { const k = Math.min(1, (now - ucus.t0) / ucus.sure), e = ease(k), u = 1 - e;
    taban.set(0, 0, 0).addScaledVector(ucus.p0, u * u).addScaledVector(ucus.kontrol, 2 * u * e).addScaledVector(ucus.p1, e * e);
    camHedef.lerpVectors(ucus.h0, ucus.h1, e); if (k === 1) ucus = null; }
  // survol : la caméra glisse doucement avec la souris (vue d'ensemble et zone)
  const pk = mod === 'koltuk' ? 0 : (mod === 'zon' ? 0.9 : 1.6);
  paralaks.x += (fareN.x * pk - paralaks.x) * 0.045; paralaks.y += (fareN.y * pk * 0.45 - paralaks.y) * 0.045;
  cam.position.copy(taban); cam.position.x += paralaks.x; cam.position.y += paralaks.y;
  bakYaw += (hedefYaw - bakYaw) * 0.07; bakPitch += (hedefPitch - bakPitch) * 0.07;
  hale.material.opacity = (1 - isikSeviye) * 0.55;
  perdeMat.color.setScalar(isikAcik ? 1 : 0.55 + 0.45 * Math.min(1, (1 - isikSeviye) * 1.3));
  if (mod === 'koltuk') {
    const yon = camHedef.clone().sub(cam.position); const uz = yon.length(); yon.normalize();
    const yaw0 = Math.atan2(yon.x, -yon.z), pitch0 = Math.asin(yon.y);
    const yw = yaw0 + bakYaw, pt = pitch0 + bakPitch;
    cam.lookAt(cam.position.x + Math.sin(yw) * Math.cos(pt) * uz, cam.position.y + Math.sin(pt) * uz, cam.position.z - Math.cos(yw) * Math.cos(pt) * uz);
  } else cam.lookAt(camHedef);
  // lumières
  isikSeviye += (isikHedef - isikSeviye) * 0.06;
  ambient.intensity = 0.08 + 0.47 * isikSeviye; hemi.intensity = 0.05 + 0.55 * isikSeviye;
  perdeIsik.intensity = 0.25 + (1 - isikSeviye) * 1.4;
  duvarIsiklari.forEach(o => { if (o.isPointLight) o.intensity = 6 * (0.15 + 0.85 * isikSeviye); else o.material.opacity = 0.2 + 0.8 * isikSeviye; });
  // étiquette de zone suit la zone
  if (mod === 'genel' && hoverZon >= 0) { v.copy(zonKutulari[hoverZon].merkez).project(cam); etiket.style.left = (v.x + 1) / 2 * innerWidth + 'px'; etiket.style.top = (1 - v.y) / 2 * innerHeight + 'px'; }
  if (TUR) { renderer.render(scene, cam); return; }
  const imza = [cam.position.x, cam.position.y, cam.position.z, camHedef.x, camHedef.z, bakYaw, bakPitch, isikSeviye, hoverKoltuk, aktifKoltuk, hoverZon].map(n => (+n).toFixed(3)).join();
  if (imza !== sonImza || (video && !video.paused) || kirli) { renderer.render(scene, cam); sonImza = imza; kirli = false; }
  requestAnimationFrame(dongu);
}
let sonImza = '', kirli = true; addEventListener('resize', () => kirli = true);

// ---------- départ ----------
doluHesapla(); seanslariCiz(); boyut(); renkleri(); diliUygula(); genelMod();
taban.set(0, 22, 38); uc(genelPoz().pos, genelPoz().hedef, 2400);
document.fonts.ready.then(() => { afisDoku = afisCiz(); perdeMat.map = afisDoku; perdeMat.needsUpdate = kirli = true; });
if (!TUR) { requestAnimationFrame(dongu); setTimeout(() => $('yukleniyor').classList.add('gitti'), 300); }

// ---------- mode film : scénario de la vidéo de présentation ----------
if (TUR) {
  document.body.classList.add('tur'); $('yukleniyor').remove();
  const W = innerWidth, H = innerHeight, yap = (tag, id) => { const e = document.createElement(tag); e.id = id; document.body.append(e); return e; };
  const imlec = yap('div', 'imlec'), yazi = yap('div', 'turYazi'), kart = yap('div', 'turKart');
  const ekran = p => { v.copy(p).project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
  const ortasi = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const buton = k => [...document.querySelectorAll('#panelButonlar button')].find(b => b.textContent.includes(t(k)));
  const koltukYeri = i => ekran(koltukPos(Math.floor(i / KOLON), i % KOLON).add(new THREE.Vector3(0, 0.55, 0)));
  const SEC = (() => { for (const c of [6, 7, 5, 8, 4, 9, 3, 10]) { const i = 6 * KOLON + c; if (!dolu.has(i)) return i; } return 6 * KOLON + 2; })();
  const KOMSU = (() => { for (let c = 0; c < KOLON; c++) { const i = 5 * KOLON + c; if (!dolu.has(i) && i !== SEC) return i; } return SEC; })();
  const Y = {
    fr: { k1: 'Billetterie de cinéma en 3D', k2: 'Vos spectateurs choisissent leur place comme s’ils étaient déjà dans la salle.',
      a: 'Toute la salle, les prix par zone', b: 'On choisit son fauteuil : rouge = libre', c: 'On voit l’écran depuis sa place',
      d: 'On éteint : la bande-annonce démarre', e: 'Paiement en une minute, sur le téléphone', f: 'Billet avec QR code, scanné à l’entrée',
      s1: 'Cinéma · Concert · Théâtre · Salle de mariage', s2: 'Votre salle, vos prix, votre billetterie.', ad: 'Awa Traoré', tel: '+223 70 00 00 00' },
    tr: { k1: 'Sinema için 3D bilet sayfası', k2: 'Seyirci koltuğunu, salona girmiş gibi seçiyor.',
      a: 'Tüm salon, bölüm bölüm fiyatlar', b: 'Koltuğunu seç: kırmızı = boş', c: 'Perdeyi kendi koltuğundan gör',
      d: 'Işıklar sönünce fragman başlıyor', e: 'Telefondan bir dakikada ödeme', f: 'QR kodlu bilet, girişte okutulur',
      s1: 'Sinema · Konser · Tiyatro · Düğün salonu', s2: 'Sizin salonunuz, sizin fiyatlarınız, sizin bilet sayfanız.', ad: 'Ayşe Demir', tel: '0532 000 00 00' },
    en: { k1: '3D cinema ticketing', k2: 'Your audience picks a seat as if they were already in the room.',
      a: 'The whole hall, prices by section', b: 'Pick a seat: red = free', c: 'See the screen from that seat',
      d: 'Lights off: the trailer starts', e: 'Pay in one minute on the phone', f: 'Ticket with a QR code, scanned at the door',
      s1: 'Cinema · Concert · Theatre · Wedding hall', s2: 'Your venue, your prices, your ticketing.', ad: 'Sarah Miller', tel: '+44 7700 900000' },
  }[dil];
  // curseur : déplacements [début, fin, cible()] ; clics ; textes [début, fin, n°, clé]
  const YOL = [[2.9, 4.1, () => koltukYeri(1 * KOLON + 4)], [4.5, 5.5, () => koltukYeri(10 * KOLON + 9)], [5.9, 6.9, () => koltukYeri(5 * KOLON + 5)],
    [9.2, 10.4, () => koltukYeri(KOMSU)], [10.7, 11.7, () => koltukYeri(SEC)], [16.9, 17.8, () => ortasi(buton('isik'))],
    [23.2, 24.1, () => ortasi(buton('ekle'))], [25.9, 26.7, () => ortasi($('sepetAl'))], [27.1, 27.5, () => ortasi($('odemeForm').ad)],
    [30.8, 31.5, () => ortasi($('odemeBtn'))], [32.2, 33.4, () => ({ x: W * 0.86, y: H * 0.9 })]];
  let imlecP = { x: W * 0.84, y: H * 1.05 }, yolBas = null, olay = 0, sonYazi = -1, isikSaat = 0, qrBekle = null;
  const tikla = () => { const p = { clientX: imlecP.x, clientY: imlecP.y, pointerType: 'mouse', pointerId: 1, bubbles: true };
    canvas.dispatchEvent(new PointerEvent('pointerdown', p)); canvas.dispatchEvent(new PointerEvent('pointerup', p)); };
  const OLAY = [[7.4, tikla], [12.0, tikla], [18.0, () => { buton('isik').click(); isikSaat = saat / 1000; }], [24.4, () => buton('ekle').click()], [26.9, () => $('sepetAl').click()],
    [31.7, () => { $('odemeForm').requestSubmit(); const img = document.querySelector('#biletler img'); if (img) qrBekle = img.decode().catch(() => {}); }], [35.6, () => { $('bilet').hidden = true; }]];
  const TIK = OLAY.map(o => o[0]);
  const YAZI = [[3.0, 7.8, 1, 'a'], [8.6, 12.3, 2, 'b'], [13.9, 17.8, 3, 'c'], [18.3, 23.4, 4, 'd'], [26.9, 31.6, 5, 'e'], [32.0, 36.0, 6, 'f']];
  const GORUN = [[2.7, 14.0], [16.6, 33.6]];   // moments où le curseur est visible
  const yum = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2, ara = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  kart.innerHTML = `<div class="k-ic"><span class="k-marka">Ali Stüdyo</span><h1>${Y.k1}</h1><p>${Y.k2}</p></div>`;
  window.END = 42;
  window.frame = async ts => {
    saat = ts * 1000;
    while (olay < OLAY.length && OLAY[olay][0] <= ts) OLAY[olay++][1]();
    // curseur
    const y = YOL.find(m => ts >= m[0] && ts <= m[1] + 0.05);
    if (y) { if (yolBas?.m !== y) yolBas = { m: y, p: { ...imlecP } }; const k = yum(ara(y[0], y[1], ts)), h = y[2](); imlecP = { x: yolBas.p.x + (h.x - yolBas.p.x) * k, y: yolBas.p.y + (h.y - yolBas.p.y) * k }; }
    const gor = GORUN.some(([a, b]) => ts >= a && ts <= b) && mod !== 'koltuk' || (ts > 16.6 && ts < 33.6) ? 1 : 0, tk = TIK.find(c => ts >= c && ts < c + 0.4);
    imlec.style.cssText = `left:${imlecP.x}px;top:${imlecP.y}px;opacity:${gor}`; imlec.classList.toggle('tik', tk !== undefined);
    imlec.style.setProperty('--tk', tk !== undefined ? ara(tk, tk + 0.4, ts) : 0);
    if (gor && mod !== 'koltuk' && !ucus) canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: imlecP.x, clientY: imlecP.y, pointerType: 'mouse', bubbles: true }));
    // regard depuis le siège
    if (mod === 'koltuk') { const on = ts > 14.1 && ts < 17.4; hedefYaw = on ? 0.62 * Math.sin((ts - 14.1) * 1.9) : 0; hedefPitch = on ? 0.06 * Math.sin((ts - 14.1) * 3.8) : 0; }
    // saisie du formulaire
    const f = $('odemeForm');
    if (ts > 27.6 && ts < 31.7) { f.ad.value = Y.ad.slice(0, Math.round(Y.ad.length * ara(27.6, 29.1, ts))); f.tel.value = Y.tel.slice(0, Math.round(Y.tel.length * ara(29.4, 30.6, ts))); }
    // film : l'image exacte du film pour ce moment
    if (video && !isikAcik) {
      const ft = 31 + (ts - isikSaat);
      if (Math.abs(video.currentTime - ft) > 0.001) { video.currentTime = ft; await new Promise(r => video.addEventListener('seeked', r, { once: true })); }
      const tv = video._tx; tv.image.getContext('2d').drawImage(video, 0, 0, tv.image.width, tv.image.height); tv.needsUpdate = true;
      if (perdeMat.map !== tv && isikSeviye < 0.75) { perdeMat.map = tv; perdeMat.needsUpdate = true; }
    }
    // bandeau numéroté en bas à gauche
    const yi = YAZI.findIndex(([a, b]) => ts >= a && ts <= b);
    if (yi !== sonYazi) { sonYazi = yi; yazi.innerHTML = yi < 0 ? '' : `<b>${YAZI[yi][2]}</b><span>${Y[YAZI[yi][3]]}</span>`; }
    if (yi >= 0) { const [a, b] = YAZI[yi], g = Math.min(ara(a, a + 0.45, ts), 1 - ara(b - 0.35, b, ts)), e = 1 - Math.pow(1 - g, 3);
      yazi.style.cssText = `opacity:${e};transform:translateY(${(1 - e) * 26}px)`; yazi.style.setProperty('--cizgi', ara(a + 0.1, a + 0.9, ts)); }
    else yazi.style.opacity = 0;
    // carte d'ouverture, puis carte de fin
    if (ts < 3.2) { kart.style.cssText = `opacity:${1 - ara(2.4, 3.1, ts)}`; kart.style.setProperty('--g', ara(0.15, 1.3, ts)); }
    else if (ts > 36.0) {
      if (!kart.classList.contains('son')) { kart.classList.add('son');
        kart.innerHTML = `<div class="k-ic"><h1>${Y.s1}</h1><p>${Y.s2}</p><div class="k-imza"><span class="k-marka">Ali Stüdyo</span><span>WhatsApp +90 507 497 04 24 · ali-studyo.pages.dev</span></div></div>`; }
      kart.style.cssText = `opacity:${ara(36.0, 36.8, ts)}`; kart.style.setProperty('--g', ara(36.3, 37.8, ts)); }
    else kart.style.cssText = 'opacity:0';
    if (qrBekle) { await qrBekle; qrBekle = null; }
    dongu(saat);
  };
  // prêt quand les polices, l'affiche et le film sont chargés
  taban.set(0, 22, 38); camHedef.copy(GENEL.hedef); uc(genelPoz().pos, genelPoz().hedef, 2900);
  filmHazirla();
  Promise.all([document.fonts.ready, new Promise(r => video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true }))])
    .then(() => { afisDoku = afisCiz(); perdeMat.map = afisDoku; perdeMat.needsUpdate = true; window.READY = true; })
    .catch(e => { window.READY_ERROR = String(e); });
}
