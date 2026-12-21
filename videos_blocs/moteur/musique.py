# usage : python musique.py <dossier_episode> <secondes> [mystere|joyeux|danse] [couper=28.5-41]   (danse : 112 bpm, calé sur moteur/danse.js ; couper = silence)
# Fabrique une musique de fond originale (aucun téléchargement, aucun droit d'auteur) -> musique.wav
import sys, numpy as np, wave

d, dur = sys.argv[1], float(sys.argv[2]); style = sys.argv[3] if len(sys.argv) > 3 else 'mystere'
SR = 48000; n = int(SR * (dur + 1)); out = np.zeros(n)
note = lambda m: 440 * 2 ** ((m - 69) / 12)
if style == 'joyeux':
    bpm, prog = 104, [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]]   # C Am F G
else:
    bpm, prog = 84, [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]    # Am F C G
beat = 60 / bpm; bar = beat * 4

def add(sig, t0):
    i = int(t0 * SR); j = min(n, i + len(sig))
    if i < n: out[i:j] += sig[: j - i]

def tone(f, length, kind='pad', vol=.1):
    t = np.arange(int(length * SR)) / SR
    if kind == 'pad':   # deux sinus un peu désaccordés, attaque et fin douces
        s = np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 1.003 * t) + .25 * np.sin(2 * np.pi * f * 2 * t)
        env = np.minimum(1, t / .8) * np.minimum(1, (length - t) / .8)
    else:               # pincé (arpège) : décroissance rapide
        s = np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 8)
        env = np.exp(-t * 4.5)
    return s * env * vol

if style == 'danse':   # afro-dance 112 bpm : grosse caisse, claps, shaker, basse sautillante, petite mélodie de marimba
    bpm, prog = 112, [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]]; beat = 60 / bpm; rng = np.random.default_rng(4)
    tt = np.arange(int(.3 * SR)) / SR
    kick = np.sin(2 * np.pi * np.cumsum(48 + 120 * np.exp(-tt * 30)) / SR) * np.exp(-tt * 11) * .5
    clap = np.diff(rng.normal(0, 1, tt.size + 1)) * np.exp(-tt * 26) * .11
    shak = np.diff(rng.normal(0, 1, tt.size + 1)) * np.exp(-tt * 70) * .035
    mel = [0, None, 7, 12, None, 7, 10, None, 12, None, 7, 5, None, 3, 5, None]
    for k in range(int((dur + 1) / beat)):
        t0 = k * beat; ch = prog[(k // 4) % 4]
        add(kick, t0)
        if k % 2: add(clap, t0)
        for j in range(4): add(shak * (1.5 if j == 2 else 1), t0 + j * beat / 4)
        for j, u in ((0, 0), (1.5, 12), (2.5, 7)): add(tone(note(ch[0] - 24 + u), .28, 'pluck', .22), t0 + j * beat / 4)
        for j in (1, 2): add(tone(note(ch[j]), .22, 'pluck', .07), t0 + beat / 2)
        for j in range(4):
            m = mel[(k % 4) * 4 + j]
            if m is not None: add(tone(note(69 + m), .5, 'pluck', .085), t0 + j * beat / 4)

t, b = (dur + 2 if style == 'danse' else 0.0), 0
while t < dur + 1:
    ch = prog[b % 4]
    for m in ch: add(tone(note(m - 12), bar + .6, 'pad', .05), t)
    add(tone(note(ch[0] - 24), bar, 'pad', .06), t)                        # basse
    arp = [ch[0], ch[1], ch[2], ch[1] + 12 if style == 'joyeux' else ch[2] + 12]
    for k in range(8):                                                       # croches
        if style == 'mystere' and k % 2: continue
        add(tone(note(arp[k % 4] + 12), .9, 'pluck', .06), t + k * beat / 2)
    if style == 'mystere':                                                   # battement de cœur grave
        for k in (0, 2): add(tone(55, .35, 'pluck', .18) * np.exp(-np.arange(int(.35 * SR)) / SR * 12), t + k * beat)
    t += bar; b += 1

out = out[: int(SR * dur)]
fade = int(SR * 2); out[-fade:] *= np.linspace(1, 0, fade); out[: int(SR * .5)] *= np.linspace(0, 1, int(SR * .5))
out = out / (np.abs(out).max() + 1e-9) * .8
for a in sys.argv[4:]:
    if a.startswith('couper='): x, y = map(float, a[7:].split('-')); out[int(x * SR):int(y * SR)] = 0
with wave.open(f'{d}/musique.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes())
print('musique.wav', round(dur, 1), 's', style)
