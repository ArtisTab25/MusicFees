#!/usr/bin/env python3
"""Arma la mano de Aprender a partir de la malla base de MakeHuman (CC0).

Uso: git clone --depth 1 https://github.com/makehumancommunity/makehuman /tmp/mh && python3 scripts/mano/armar.py /tmp/mh/makehuman/data
Toma solo los datos CC0 (base.obj, default.mhskel, default_weights.mhw), recorta mano y muñeca, la lleva a 18,5 cm,
la subdivide (Catmull-Clark) y escribe izquierda y derecha con los nombres de hueso de WebXR y huesos sueltos.
"""
import json, re, struct, sys, os, numpy as np
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../src/modules/aprende/hands'); LARGO = 0.185
V, F, g = [], [], None
for l in open(f'{D}/3dobjs/base.obj'):
    t = l.split()
    if not t: continue
    if t[0] == 'v': V.append([float(x) for x in t[1:4]])
    elif t[0] == 'g': g = t[1]
    elif t[0] == 'f' and g == 'body': F.append([int(x.split('/')[0]) - 1 for x in t[1:]])
V = np.array(V); sk = json.load(open(f'{D}/rigs/default.mhskel')); W = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
J = lambda n: V[sk['joints'][n]].mean(0); H = lambda b: J(sk['bones'][b + '.L']['head']); T = lambda b: J(sk['bones'][b + '.L']['tail'])
FIN = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
names, src, pos = ['wrist'], [['wrist', 'lowerarm01', 'lowerarm02']], [H('wrist')]
for i, f in enumerate(FIN):
    n = i + 1
    if i == 0: parts = [('metacarpal', 'finger1-1'), ('phalanx-proximal', 'finger1-2'), ('phalanx-distal', 'finger1-3')]
    else: parts = [('metacarpal', f'metacarpal{i}'), ('phalanx-proximal', f'finger{n}-1'), ('phalanx-intermediate', f'finger{n}-2'), ('phalanx-distal', f'finger{n}-3')]
    for p, b in parts: names.append(f'{f}-{p}'); src.append([b]); pos.append(H(b))
    names.append(f'{f}-tip'); src.append([]); pos.append(T(parts[-1][1]))
pos = np.array(pos); nb = len(names); wt = np.zeros((len(V), nb))
for k, l in enumerate(src):
    for b in l:
        for i, a in W[b + '.L']: wt[i, k] += a
# Recorte: mano y 4,5 cm de antebrazo.
wrist = pos[0]; arm = H('lowerarm02') - wrist; arm /= np.linalg.norm(arm)
esc = LARGO / 1.53; tot = wt.sum(1); corte = 0.05 / esc
ok = lambda i: tot[i] > 0.5 and (V[i] - wrist) @ arm < corte
F = [f for f in F if all(ok(i) for i in f)]
def limpia(V, W, F):
    u = sorted({i for f in F for i in f}); m = {a: b for b, a in enumerate(u)}; return V[u], W[u], [[m[i] for i in f] for f in F]
V, wt, F = limpia(V, wt / np.maximum(tot, 1e-9)[:, None], F)
# Orilla pareja: los puntos del borde van al mismo plano.
cu = {}
for f in F:
    for x, y in zip(f, f[1:] + f[:1]): cu[(min(x, y), max(x, y))] = cu.get((min(x, y), max(x, y)), 0) + 1
for i in {i for e, n in cu.items() if n == 1 for i in e}: V[i] += arm * (corte * .8 - (V[i] - wrist) @ arm)
def catmull(V, W, F):
    A = np.hstack([V, W]); n = len(A); fp = np.array([A[f].mean(0) for f in F]); E = {}; vf = [[] for _ in range(n)]
    for k, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]): E.setdefault((min(a, b), max(a, b)), []).append(k); 
        for a in f: vf[a].append(k)
    ei, ep, ve, borde = {}, [], [[] for _ in range(n)], [[] for _ in range(n)]
    for (a, b), fs in E.items():
        m = (A[a] + A[b]) / 2; ei[(a, b)] = len(ep); ep.append(m if len(fs) < 2 else (A[a] + A[b] + fp[fs[0]] + fp[fs[1]]) / 4)
        for x in (a, b): ve[x].append(m); 
        if len(fs) < 2: borde[a].append(m); borde[b].append(m)
    N = np.empty_like(A)
    for i in range(n):
        if borde[i]: N[i] = A[i] * .5 + sum(borde[i]) / len(borde[i]) * .5
        else: k = len(vf[i]); N[i] = (fp[vf[i]].mean(0) + 2 * np.mean(ve[i], 0) + (k - 3) * A[i]) / k
    out = []; o1, o2 = n, n + len(ep)
    for k, f in enumerate(F):
        for i, a in enumerate(f):
            b, z = f[(i + 1) % len(f)], f[i - 1]
            out.append([a, o1 + ei[(min(a, b), max(a, b))], o2 + k, o1 + ei[(min(a, z), max(a, z))]])
    R = np.vstack([N, np.array(ep), fp]); return R[:, :3], R[:, 3:], out
V, wt, F = catmull(V, wt, F)
V = (V - wrist) * esc; pos = (pos - wrist) * esc
tri = np.array([t for a, b, c, d in F for t in ((a, b, c), (a, c, d))])
ix = {n: i for i, n in enumerate(names)}; ejes = [None] * nb
nz = lambda v: v / np.linalg.norm(v)
# Ejes: −Z hacia la punta, +Y al dorso, X el de flexión (como WebXR).
for f in FIN:
    ch = [i for i, n in enumerate(names) if n.startswith(f)]; P = pos[ch]; d = [nz(P[k + 1] - P[k]) for k in range(len(P) - 1)]
    j = 0 if f == 'thumb' else 1; palm = nz(d[-1] - d[j] * (d[-1] @ d[j]))
    # La punta se mide en la malla: 6 mm antes de la orilla de la yema.
    k = ch[-2]; m = wt[:, k] > .5; ex = ((V[m] - P[-2]) @ d[-1]).max(); pos[ch[-1]] = P[-2] + d[-1] * (ex - .006)
    for q, i in enumerate(ch):
        z = -d[min(q, len(d) - 1)]; y = -(palm - z * (palm @ z)); y = nz(y); ejes[i] = np.column_stack([np.cross(y, z), y, z])
mm = 'middle-finger-metacarpal'; ejes[0] = ejes[ix[mm]]
def quat(M):
    w = np.sqrt(max(0, 1 + M[0, 0] + M[1, 1] + M[2, 2])) / 2
    if w > 1e-3: return [(M[2, 1] - M[1, 2]) / (4 * w), (M[0, 2] - M[2, 0]) / (4 * w), (M[1, 0] - M[0, 1]) / (4 * w), w]
    e, v = np.linalg.eigh(M + M.T); a = v[:, -1]; return [*a, 0.0]
def escribe(archivo, espejo):
    S = np.diag([-1., 1, 1]) if espejo else np.eye(3); v = V @ S; p = pos @ S; t = tri[:, ::-1] if espejo else tri
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, t[:, k], fn)
    n /= np.linalg.norm(n, axis=1)[:, None]
    X = np.diag([-1., 1, 1]); R = [S @ e @ X if espejo else e for e in ejes]
    o = np.argsort(-wt, 1)[:, :4]; w = np.take_along_axis(wt, o, 1); w = np.round(w / w.sum(1)[:, None] * 255).astype(int); w[:, 0] += 255 - w.sum(1)
    ibm = []
    for r, q in zip(R, p): M = np.eye(4); M[:3, :3] = r.T; M[:3, 3] = -r.T @ q; ibm.append(M.T)
    blobs = [v.astype('<f4').tobytes(), np.hstack([np.round(n * 127), np.zeros((len(n), 1))]).astype('i1').tobytes(), o.astype('u1').tobytes(), w.astype('u1').tobytes(), np.array(ibm).astype('<f4').tobytes(), t.astype('<u2').tobytes()]
    views, off, data = [], 0, b''
    for k, b in enumerate(blobs):
        q = {'buffer': 0, 'byteOffset': off, 'byteLength': len(b)}; 
        if k in (0, 1, 2, 3): q.update(target=34962, byteStride=12 if k == 0 else 4)
        if k == 5: q['target'] = 34963
        views.append(q); b += b'\0' * (-len(b) % 4); data += b; off += len(b)
    A = lambda bv, ct, c, ty, **e: {'bufferView': bv, 'componentType': ct, 'count': c, 'type': ty, **e}; N = len(v)
    js = {'asset': {'version': '2.0', 'generator': 'MusicFees scripts/mano/armar.py', 'copyright': 'MakeHuman (CC0)'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [nb + 1]}],
        'nodes': [{'name': a, 'translation': [round(float(x), 6) for x in q], 'rotation': [round(float(x), 6) for x in quat(r)]} for a, q, r in zip(names, p, R)] + [{'name': 'mano', 'mesh': 0, 'skin': 0}, {'name': 'Armature', 'children': list(range(nb + 1))}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'JOINTS_0': 2, 'WEIGHTS_0': 3}, 'indices': 5}]}], 'skins': [{'joints': list(range(nb)), 'inverseBindMatrices': 4}],
        'accessors': [A(0, 5126, N, 'VEC3', min=v.min(0).tolist(), max=v.max(0).tolist()), A(1, 5120, N, 'VEC3', normalized=True), A(2, 5121, N, 'VEC4'), A(3, 5121, N, 'VEC4', normalized=True), A(4, 5126, nb, 'MAT4'), A(5, 5123, t.size, 'SCALAR')], 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(archivo, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)
    print(archivo, N, 'vértices', len(t), 'triángulos', (28 + len(j) + len(data)) // 1024, 'KB')
escribe(f'{OUT}/mano-izq.glb', False); escribe(f'{OUT}/mano-der.glb', True)
for f in FIN: ch = [i for i, n in enumerate(names) if n.startswith(f)]; print(f, [round(float(np.linalg.norm(pos[b] - pos[a])) * 100, 1) for a, b in zip(ch, ch[1:])], 'cm')
