# usage : python bruits.py <dossier> MOT=son [MOT=son ...]   (après voix.py et cris.py)
# Pose un vrai bruitage, fabriqué ici (aucun téléchargement), sur chaque mot de mots.json, au lieu de laisser la voix le jouer.
# Sons : poele (DONG métallique), plouf (eau), boum (choc sourd), pouet (klaxon de clown), boing (ressort), ventre (gargouillis), tchip (bruit de bouche), clac (lunettes).  Ex. : python bruits.py quartier_16 DONG=poele
# Repart toujours de voix_avant_bruits.mp3 (on peut relancer).
import json, os, sys, shutil, subprocess, unicodedata, numpy as np, imageio_ffmpeg
FF, SR = imageio_ffmpeg.get_ffmpeg_exe(), 48000
d = sys.argv[1].rstrip('/\\'); regles = dict(a.split('=') for a in sys.argv[2:])
norm = lambda s: ''.join(ch for ch in unicodedata.normalize('NFD', s.lower()) if ch.isalnum())

def son(nom):
    t = np.arange(int(SR * 1.6)) / SR; rng = np.random.default_rng(7)
    if nom == 'poele':   # partiels inharmoniques d'une poêle frappée + petit claquement
        s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in [(310, 1, 3.2), (742, .7, 4.5), (1187, .5, 6), (1663, .35, 8), (2410, .2, 11)])
        s += rng.normal(0, 1, t.size) * np.exp(-t * 60) * .8
    elif nom == 'plouf':
        s = np.convolve(rng.normal(0, 1, t.size), np.ones(40) / 40, 'same') * np.exp(-t * 5) * np.sin(2 * np.pi * (180 + 300 * np.exp(-t * 8)) * t)
    elif nom == 'pouet':   # poire de klaxon : dent de scie nasale, la note monte puis retombe, 0,4 s
        f = 430 + 60 * np.sin(np.pi * np.clip(t / .4, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR
        s = sum(np.sin(k * ph) / k for k in range(1, 12)) * np.clip(t / .015, 0, 1) * (t < .4) * np.exp(-np.clip(t - .3, 0, None) * 30)
    elif nom == 'boing':   # ressort : la note glisse vers l'aigu en vibrant, 0,7 s
        f = 140 + 260 * (1 - np.exp(-t * 6)) + 40 * np.sin(2 * np.pi * 14 * t) * np.exp(-t * 3); ph = 2 * np.pi * np.cumsum(f) / SR
        s = (np.sin(ph) + .3 * np.sin(2 * ph)) * np.clip(t / .01, 0, 1) * np.exp(-t * 4.5)
    elif nom == 'ventre':   # gargouillis : grave qui roule et monte, bulles, 0,9 s
        f = 70 + 50 * np.sin(2 * np.pi * 3 * t) + 60 * t; ph = 2 * np.pi * np.cumsum(f) / SR
        bulles = np.sin(2 * np.pi * 9 * t) ** 8
        s = (np.sin(ph) + .5 * np.sin(2.1 * ph) + .25 * np.sign(np.sin(ph))) * (.6 + .6 * bulles) * np.clip(t / .05, 0, 1) * np.exp(-np.clip(t - .6, 0, None) * 8)
    elif nom == 'tchip':   # tchip : souffle aigu qui glisse vers le grave, avec un petit clic au début, 0,45 s
        rng2 = np.random.default_rng(3); n = rng2.normal(0, 1, t.size); f = 2600 * np.exp(-t * 3) + 700
        car = np.sin(2 * np.pi * np.cumsum(f) / SR); s = (n * .55 + car * .7) * car * np.clip(t / .02, 0, 1) * (t < .45) * np.exp(-t * 4)
        s[:int(.006 * SR)] += 1.2 * np.hanning(int(.006 * SR))
    elif nom == 'clac':   # lunettes qui tombent et se posent : deux claquements secs rapprochés + petit tintement, 0,3 s
        s = np.zeros(t.size)
        for t0, a in [(0, 1), (.07, .7)]:
            i = int(t0 * SR); n = int(.03 * SR); s[i:i + n] += a * rng.normal(0, 1, n) * np.exp(-np.arange(n) / SR * 180)
        s += .35 * np.sin(2 * np.pi * 2900 * t) * np.exp(-t * 25)
    elif nom == 'pouf':   # apparition magique : souffle rond et sourd + petite note qui monte, 0,5 s
        b = np.convolve(rng.normal(0, 1, t.size), np.ones(40) / 40, 'same')
        s = b * 5 * (1 - np.exp(-t * 120)) * np.exp(-t * 11) + .35 * np.sin(2 * np.pi * (500 * t + 700 * t * t)) * np.exp(-t * 9)
    elif nom == 'sifflet':   # sifflet d'arbitre : deux notes proches qui roulent, 0,5 s
        s = np.sin(2 * np.pi * 2900 * t + 4 * np.sin(2 * np.pi * 38 * t)) * (.6 + .4 * np.sin(2 * np.pi * 38 * t)) * np.clip((.5 - t) * 12, 0, 1) * (1 - np.exp(-t * 90))
    elif nom == 'ding':   # clochette : trois partiels clairs qui résonnent, 0,9 s
        s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in [(1568, 1, 5), (3136, .5, 8), (4704, .25, 12)])
    elif nom == 'plop':   # bulle qui éclate : note ronde qui monte très vite, 0,2 s
        s = np.sin(2 * np.pi * np.cumsum(260 + 900 * np.clip(t / .09, 0, 1) ** 2) / SR) * np.exp(-t * 22) * (1 - np.exp(-t * 400))
    elif nom == 'dring':   # sonnette de porte : marteau rapide sur un timbre, 0,6 s
        s = (np.sin(2 * np.pi * 1850 * t) + .6 * np.sin(2 * np.pi * 2790 * t)) * (.35 + .65 * np.abs(np.sin(np.pi * 24 * t))) * np.clip((.62 - t) * 9, 0, 1) * (1 - np.exp(-t * 300))
    elif nom == 'clic':   # bouton de télécommande : petit clic sec + bip court, 0,25 s
        s = rng.normal(0, 1, t.size) * np.exp(-t * 500) + .6 * np.sin(2 * np.pi * 1320 * t) * ((t > .05) & (t < .16)) * np.clip((.16 - t) * 60, 0, 1)
    else:   # boum
        s = np.sin(2 * np.pi * (55 + 90 * np.exp(-t * 20)) * t) * np.exp(-t * 6) + rng.normal(0, 1, t.size) * np.exp(-t * 40) * .5
    return s / np.abs(s).max()

avant = os.path.join(d, 'voix_avant_bruits.mp3')
if not os.path.exists(avant): shutil.copyfile(os.path.join(d, 'voix.mp3'), avant)
pcm = subprocess.run([FF, '-v', 'error', '-i', avant, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
v = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
mots = json.load(open(os.path.join(d, 'mots.json'), encoding='utf-8')); n = 0
for m in mots:
    for mot, nom in regles.items():
        if norm(m['t']) == norm(mot):
            b = son(nom) * .55; i = int(m['a'] * SR); j = min(v.size, i + b.size); v[i:j] += b[:j - i]; n += 1
assert n, 'aucun mot trouvé pour ' + str(regles)
v = np.clip(v, -1, 1); out = (v * 32767).astype(np.int16).tobytes()
subprocess.run([FF, '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', '-', '-b:a', '160k', os.path.join(d, 'voix.mp3')], input=out, check=True)
print(os.path.basename(d), ':', n, 'bruitages posés')
