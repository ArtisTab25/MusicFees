#!/usr/bin/env python3
"""Arma public/soundfont/propios.sf3: cajón, djembé, tambora y jarana.
Uso: arma.py CARPETA  (con los repositorios freepats/world-percussion, freepats/spanish-classical-guitar y sgossner/VCSL, los tres CC0 1.0)."""
import sys, os, re, glob, struct, subprocess, tempfile, numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt, iirpeak, lfilter
from fractions import Fraction
SR = 32000; B = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "../../public/soundfont/propios.sf3")
WP = f"{B}/world-percussion/samples/"; VC = f"{B}/VCSL/Membranophones/Struck Membranophones/"; GT = f"{B}/spanish-classical-guitar/samples/"
def load(f, semis=0.0):
    x, r = sf.read(f); x = x.mean(1) if x.ndim > 1 else x
    q = Fraction(SR / (r * 2 ** (semis / 12))).limit_denominator(400); x = resample_poly(x, q.numerator, q.denominator)
    return x[max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * 0.06)) - int(0.002 * SR)):]
sos = lambda x, f, kind, n=2: sosfilt(butter(n, f, kind, fs=SR, output="sos"), x)
def bell(x, f, q, g):  # realce suave de una banda
    b, a = iirpeak(f, q, fs=SR); return x + g * lfilter(b, a, x)
def fin(x, dur, decay=0.0, peak=0.89):
    x = x[: int(dur * SR)].copy(); t = np.arange(len(x)) / SR; x *= np.exp(-t * decay); n = int(0.03 * SR); x[-n:] *= np.linspace(1, 0, n); x[:32] *= np.linspace(0, 1, 32); return x * peak / np.abs(x).max()
soft = lambda x, f: sos(x, f, "low", 1)
S = {}  # nombre -> onda
# ---- cajón: tomas reales ----
for n, a, b, dur in (("grave", "209", "205", 0.4), ("medio", "106", "204", 0.34), ("agudo", "221", "201", 0.34), ("toque", "101", "102", 0.2), ("lado", "217", "218", 0.28)):
    for v, f in ((2, a), (1, b)): x = load(f"{WP}CajonFlamenco/{f}.flac"); S[f"cajon_{n}{v}"] = fin(x if v == 2 else soft(x, 1800), dur)
# ---- djembé: no hay uno grabado con licencia libre; sale de darbuka y quinto reales, afinados a su registro ----
D = VC + "Darbuka/Darbuka_1_hit_vl2_rr"; Q = VC + "Conga/Quinto_HitN_v"
for v in (1, 2): S[f"djembe_grave{v}"] = fin((lambda x: x if v == 2 else soft(x, 900))(load(f"{D}{v}.wav", -10)), 0.7, 1.5)
for v, f in ((2, "3_rr1"), (1, "2_rr1")): S[f"djembe_tono{v}"] = fin(bell(load(f"{Q}{f}_Sum.wav", 8), 700, 2, 0.5), 0.4, 3)
for v, f in ((2, "tak_02_02"), (1, "tak_02_06")): S[f"djembe_slap{v}"] = fin(sos(load(f"{WP}Darbuka/{f}.flac", 1), 260, "high"), 0.32, 5)
S["djembe_toque1"] = fin(soft(load(f"{WP}Darbuka/pa_03_02.flac", -2), 2500), 0.16, 8)
# ---- tambora (de merengue): parche grave a mano, parche a palo y madera; de tumba, tom y aro reales ----
for v, f in ((2, "4_rr2"), (1, "3_rr2")): S[f"tambora_mano{v}"] = fin(load(f"{VC}Conga/Tumba_HitFM_v{f}_Sum.wav", 1), 0.4, 2)
for v, f in ((2, "4_rr1"), (1, "3_rr1")): S[f"tambora_palo{v}"] = fin(bell(load(f"{VC}Tom 1/Stick/TomH_HitS_v{f}_Mid.wav", 6), 900, 1.5, 0.8), 0.5, 5)
for v, f in ((2, 3), (1, 1)): x = load(f"{VC}Legacy Snares/drum1/snare1_click{f if f > 1 else ''}.wav", -17); S[f"tambora_madera{v}"] = fin(bell(sos(x, 300, "high"), 900, 3, 1.2), 0.16, 14)
# ---- jarana: guitarra española real, en órdenes dobles y con caja chica ----
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
have = {NOTE[m[1]] + 12 * (int(m[2]) + 1): f for f in glob.glob(GT + "*.flac") if (m := re.match(r"([A-G]#?)(\d)", os.path.basename(f)))}
JAR = list(range(55, 92, 3))
def jarana(p):
    src = min(have, key=lambda k: (abs(k - p), k)); a = load(have[src], p - src - 0.03); b = load(have[src], p - src + 0.05); d = int(0.011 * SR); b = np.r_[np.zeros(d), b]; n = min(len(a), len(b)); x = a[:n] + 0.8 * b[:n]
    x = sos(x, 170, "high"); x = bell(bell(x, 430, 1.6, 0.6), 1250, 1.2, 0.5); return x + 0.7 * sos(x, 2600, "high", 1)
for p in JAR: S[f"jarana_{p}"] = fin(jarana(p), 1.5 - (p - 55) * 0.012, 2.0 + (p - 55) * 0.05)
# ---------- SF3 ----------
G, M, A, T, L = "grave medio agudo toque lado".split()
LOW = {35, 36, 41, 43, 45, 61, 64, 66, 68, 77}; MID = {47, 48, 50, 63, 65, 67, 76, 79}; TOUCH = {42, 44, 46, 54, 69, 70, 73, 74, 82}; SIDE = {31, 32, 37, 49, 51, 52, 53, 55, 56, 57, 59, 75, 80, 81}
def pieza(k): return G if k in LOW else M if k in MID else T if k in TOUCH else L if k in SIDE else A
KITS = [("Cajon", 100, {G: "cajon_grave", M: "cajon_medio", A: "cajon_agudo", T: "cajon_toque", L: "cajon_lado"}, {T: 90, L: 40}),
        ("Djembe", 101, {G: "djembe_grave", M: "djembe_tono", A: "djembe_slap", T: "djembe_toque", L: "djembe_slap"}, {T: 100, L: 60}),
        ("Tambora", 102, {G: "tambora_mano", M: "tambora_palo", A: "tambora_palo", T: "tambora_madera", L: "tambora_madera"}, {T: 90, L: 30})]
names = list(S); idx = {n: i for i, n in enumerate(names)}
def ogg(x):
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + "/a.wav", x, SR, subtype="PCM_16"); subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", d + "/a.wav", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", "4", d + "/a.ogg"], check=True); return open(d + "/a.ogg", "rb").read()
smpl = b""; shdr = b""
for n in names: o = ogg(S[n]); a = len(smpl); smpl += o; shdr += struct.pack("<20sIIIIIBbHH", n.encode(), a, a + len(o), 0, len(S[n]) - 1, SR, int(n.split("_")[1]) if n.startswith("jarana") else 60, 0, 0, 0x11)
shdr += struct.pack("<20sIIIIIBbHH", b"EOS", 0, 0, 0, 0, 0, 0, 0, 0, 0)
ins = []  # (nombre, zonas); zona = lista de (generador, valor)
for nm, _, m, att in KITS:
    z = []
    for k in range(27, 88):
        w = pieza(k); lay = [v for v in (1, 2) if m[w] + str(v) in idx]
        for v in lay: lo, hi = (0, 127) if len(lay) == 1 else (0, 84) if v == 1 else (85, 127); z.append([(43, k | k << 8), (44, lo | hi << 8), (48, att.get(w, 0)), (38, -1000), (56, 0), (58, 60), (54, 0), (53, idx[m[w] + str(v)])])
    ins.append((nm, z))
ins.append(("Jarana", [[(43, (JAR[i - 1] + 2 if i else 40) | (p + 1 if i < len(JAR) - 1 else 103) << 8), (48, 0), (38, -2800), (58, p), (54, 0), (53, idx[f"jarana_{p}"])] for i, p in enumerate(JAR)]))
inst = ibag = igen = b""; nb = ng = 0
for nm, zs in ins:
    inst += struct.pack("<20sH", nm.encode(), nb)
    for z in zs:
        ibag += struct.pack("<HH", ng, 0); nb += 1
        for g, v in z: igen += struct.pack("<Hh" if v < 0 else "<HH", g, v); ng += 1
inst += struct.pack("<20sH", b"EOI", nb); ibag += struct.pack("<HH", ng, 0); igen += struct.pack("<HH", 0, 0)
PRE = [("Jarana", 25, 90)] + [(n, p, 128) for n, p, *_ in KITS]; phdr = pbag = pgen = b""
for i, (nm, prog, bank) in enumerate(PRE): phdr += struct.pack("<20sHHHIII", nm.encode(), prog, bank, i, 0, 0, 0); pbag += struct.pack("<HH", i, 0); pgen += struct.pack("<HH", 41, 3 if nm == "Jarana" else i - 1)
phdr += struct.pack("<20sHHHIII", b"EOP", 0, 0, len(PRE), 0, 0, 0); pbag += struct.pack("<HH", len(PRE), 0); pgen += struct.pack("<HH", 0, 0)
# alphaTab no salta el byte de relleno: todo va en largo par.
def ck(i, d):
    if len(d) % 2: d += b"\0"
    return i + struct.pack("<I", len(d)) + d
mod = struct.pack("<HHhHH", 0, 0, 0, 0, 0)
z = lambda s: (s + b"\0" * (2 - len(s) % 2))
info = ck(b"LIST", b"INFO" + ck(b"ifil", struct.pack("<HH", 3, 1)) + ck(b"isng", z(b"EMU8000")) + ck(b"INAM", z(b"MusicFees: percusion y jarana")) + ck(b"ICOP", z(b"CC0 1.0")))
sdta = ck(b"LIST", b"sdta" + ck(b"smpl", smpl)); pdta = ck(b"LIST", b"pdta" + b"".join(ck(a, b) for a, b in ((b"phdr", phdr), (b"pbag", pbag), (b"pmod", mod), (b"pgen", pgen), (b"inst", inst), (b"ibag", ibag), (b"imod", mod), (b"igen", igen), (b"shdr", shdr))))
open(OUT, "wb").write(ck(b"RIFF", b"sfbk" + info + sdta + pdta)); print(len(names), "sonidos", sum(len(x) for x in S.values()) / SR, "s", os.path.getsize(OUT), "bytes")
if len(sys.argv) > 3:
    os.makedirs(sys.argv[3], exist_ok=True)
    for n in names: sf.write(f"{sys.argv[3]}/{n}.wav", S[n], SR)
