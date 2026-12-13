# usage : python bruits.py <dossier> MOT=son [MOT=son ...]   (après voix.py et cris.py)
# Pose un vrai bruitage, fabriqué ici (aucun téléchargement), sur chaque mot de mots.json, au lieu de laisser la voix le jouer.
# Sons : poele (DONG métallique), plouf (eau), boum (choc sourd).  Ex. : python bruits.py quartier_16 DONG=poele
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
