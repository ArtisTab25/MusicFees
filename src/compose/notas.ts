// De una toma de una sola voz a notas. Dos preguntas por separado, porque fallan por razones distintas:
//  · ¿qué altura suena?  Diferencia normalizada (como YIN), pero sin decidir cuadro por cuadro: se guardan varias
//    candidatas y se elige el camino completo más creíble (Viterbi). Así un bajo no brinca de octava.
//  · ¿cuándo empieza?    Por el cambio del espectro (con el filtro de máximos de SuperFlux, que no se engaña con el
//    vibrato). Así dos notas iguales seguidas no se juntan, y una nota grave no se escribe tarde porque su altura tarde
//    en asentarse.
// Puro: sin DOM, corre en un worker y se prueba en Node.
import type { RawHum } from "./hum";

const HOP = 0.01, BETA = 0.1;
/** Transformada rápida de Fourier (potencia de 2), sobre los mismos arreglos. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let L = 2; L <= n; L <<= 1) {
    const a = (-2 * Math.PI) / L, wr = Math.cos(a), wi = Math.sin(a), H = L >> 1;
    for (let i = 0; i < n; i += L) { let cr = 1, ci = 0; for (let k = i; k < i + H; k++) { const r = re[k + H] * cr - im[k + H] * ci, m = re[k + H] * ci + im[k + H] * cr; re[k + H] = re[k] - r; im[k + H] = im[k] - m; re[k] += r; im[k] += m; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
/** Ataques: cuadro (de 10 ms) y qué tan claro es cada uno (1 = apenas). */
export function onsets(x: Float32Array, sr: number, floor: number): { at: number; k: number }[] {
  const N = 1024, step = Math.round(HOP * sr), n = Math.floor(x.length / step), w = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  // Bandas de un cuarto de octava aprox. desde 60 Hz: una nota pesa igual en el bajo que en la flauta.
  const edges: number[] = []; for (let f = 60; f < sr / 2 - 200; f *= 1.075) { const b = Math.round((f * N) / sr); if (b !== edges[edges.length - 1]) edges.push(b); }
  const B = edges.length - 1, hist: Float32Array[] = [], flux = new Float32Array(n), re = new Float64Array(N), im = new Float64Array(N), eps = Math.max(1e-3, floor * N * 0.12);
  for (let i = 0; i < n; i++) {
    // Ventana corrida hacia adelante: el cambio aparece cuando la nota ya empezó, no antes.
    const o = i * step - (N >> 1); for (let k = 0; k < N; k++) { re[k] = (x[o + k] ?? 0) * w[k]; im[k] = 0; } fft(re, im);
    const m = new Float32Array(B); for (let b = 0; b < B; b++) { let s = 0; for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) s = Math.max(s, Math.hypot(re[k], im[k])); m[b] = Math.log(eps + s); }
    hist.push(m); const p = hist[i - 3]; if (!p) continue;
    let s = 0; for (let b = 0; b < B; b++) { const d = m[b] - Math.max(p[b - 1] ?? -99, p[b], p[b + 1] ?? -99); if (d > 0) s += d; } flux[i] = s / B; hist[i - 3] = undefined as never; hist[i - 3] = p;
  }
  const out: { at: number; k: number }[] = [];
  for (let i = 2; i < n - 2; i++) {
    const v = flux[i]; let top = true; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) if (flux[k] > v || (flux[k] === v && k < i)) { top = false; break; } if (!top) continue;
    const near = Array.from(flux.subarray(Math.max(0, i - 25), Math.min(n, i + 26))).sort((a, b) => a - b), thr = 0.045 + near[near.length >> 1] * 1.6;
    if (v > thr) { const last = out[out.length - 1]; if (last && i - last.at < 6) { if (v / thr > last.k) out[out.length - 1] = { at: i, k: v / thr }; } else out.push({ at: i, k: v / thr }); }
  }
  // El ataque es donde empieza a subir, no donde más sube (en un trombón hay mucha distancia).
  return out.map((q, i) => { let a = q.at; const min = Math.max((out[i - 1]?.at ?? -9) + 4, q.at - 7); while (a > min && flux[a - 1] < flux[a] && flux[a - 1] > flux[q.at] * 0.3) a--; return { at: a, k: q.k }; });
}
/** Mitad de muestras, con filtro. */
function half(x: Float32Array): Float32Array { const H = [0.0102, 0, -0.0508, 0, 0.2906, 0.5, 0.2906, 0, -0.0508, 0, 0.0102], n = x.length >> 1, y = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 11; k++) s += (x[2 * i + k - 5] ?? 0) * H[k]; y[i] = s; } return y; }
export interface Track { /** altura MIDI de cada cuadro; 0 = sin altura */ p: Float32Array; /** 0–1: qué tan periódica es */ c: Float32Array; rms: Float32Array; floor: number }
/** Altura cada 10 ms entre `lo` y `hi` Hz, eligiendo el camino completo. */
export function pitchPath(x: Float32Array, sr: number, lo: number, hi: number, onPct?: (p: number) => void): Track {
  while (sr > 9000 && hi < 700) { x = half(x); sr /= 2; }
  const step = HOP * sr, n = Math.floor(x.length / step), maxT = Math.ceil(sr / lo) + 2, minT = Math.max(2, Math.floor(sr / hi) - 1), W = Math.round(Math.max(sr / lo * 1.15, 0.028 * sr)), rms = new Float32Array(n), rw = Math.round(0.02 * sr);
  for (let i = 0; i < n; i++) { const c = Math.round(i * step); let s = 0; for (let k = c - (rw >> 1); k < c + (rw >> 1); k++) s += (x[k] ?? 0) ** 2; rms[i] = Math.sqrt(s / rw); }
  const sorted = Array.from(rms).sort((a, b) => a - b), top = sorted[Math.floor(n * 0.95)] ?? 0, low = sorted[Math.floor(n * 0.08)] ?? 0;
  // Piso: el ruido del cuarto si hubo silencio; nunca más de una fracción de lo fuerte (una toma sin pausas no tiene silencio).
  const floor = Math.max(0.0008, Math.min(low * 1.9, top * 0.07));
  const K = 5, cp = new Float32Array(n * K), cc = new Float32Array(n * K).fill(9), d = new Float64Array(maxT + 2);
  for (let i = 0; i < n; i++) {
    if (i % 200 === 0) onPct?.((i / n) * 100);
    if (rms[i] < floor) continue;
    const c = Math.round(i * step); let run = 0; d[0] = 1;
    for (let t = 1; t <= maxT; t++) { const a = c - ((W + t) >> 1); let s = 0; if (a >= 0 && a + W + t < x.length) for (let k = a, e = a + W; k < e; k++) { const v = x[k] - x[k + t]; s += v * v; } else for (let k = a, e = a + W; k < e; k++) { const v = (x[k] ?? 0) - (x[k + t] ?? 0); s += v * v; } run += s; d[t] = run > 0 ? (s * t) / run : 1; }
    let m = 0;
    for (let t = minT; t < maxT; t++) {
      if (!(d[t] <= d[t - 1] && d[t] < d[t + 1]) || d[t] > 0.55) continue;
      const fine = (q: number) => { const a = d[q - 1], b = d[q], e = d[q + 1], den = a + e - 2 * b; return den > 0 ? q + (a - e) / (2 * den) : q; };
      let tt = fine(t);
      // Agudos: pocos puntos por ciclo. Se mide sobre varios ciclos juntos y se reparte.
      if (tt < 24) { let j = 1; while (tt * (j + 1) < Math.min(maxT - 2, 90)) { j++; let q = Math.round(tt * j); if (d[q + 1] < d[q]) q++; else if (d[q - 1] < d[q]) q--; if (d[q] > d[q - 1] || d[q] > d[q + 1]) break; tt = fine(q) / j; } }
      const den = d[t - 1] + d[t + 1] - 2 * d[t], val = den > 0 ? Math.max(0, d[t] - (d[t - 1] - d[t + 1]) ** 2 / (8 * den) - (t < 40 ? den * 0.06 : 0)) : d[t];
      // Si no caben todas, sale la peor contando que las largas (múltiplos del periodo) valen menos.
      const q = 69 + 12 * Math.log2(sr / tt / 440), key = (k: number) => cc[i * K + k] - (BETA * cp[i * K + k]) / 12; let z = m < K ? m++ : -1;
      if (z < 0) { let w = 0; for (let k = 1; k < K; k++) if (key(k) > key(w)) w = k; if (key(w) > val - (BETA * q) / 12) z = w; }
      if (z >= 0) { cp[i * K + z] = q; cc[i * K + z] = val; }
    }
    // Un periodo doble también cuadra siempre: entre dos que cuadran casi igual, el largo paga un poco.
    let best = 9, first = 0; for (let k = 0; k < m; k++) best = Math.min(best, cc[i * K + k]); for (let k = 0; k < m; k++) if (cc[i * K + k] < best + 0.2) first = Math.max(first, cp[i * K + k]);
    for (let k = 0; k < m; k++) if (cp[i * K + k] < first) cc[i * K + k] += (BETA * (first - cp[i * K + k])) / 12;
  }
  // Camino más barato. El estado K es «sin altura».
  const S = K + 1, back = new Int8Array(n * S); let prev = new Float64Array(S).fill(0), cur = new Float64Array(S); const NO = 0.42;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < S; j++) {
      const own = j === K ? (rms[i] < floor ? 0 : NO) : cc[i * K + j]; let b = Infinity, bi = 0;
      for (let q = 0; q < S; q++) { let c = prev[q]; if (q === K || j === K) c += q === j ? 0 : 0.12; else if (i) { const a = Math.abs(cp[i * K + j] - cp[(i - 1) * K + q]); c += a < 0.6 ? a * 0.05 : 0.22 + Math.min(0.12, a * 0.006); } if (c < b) { b = c; bi = q; } }
      cur[j] = b + own; back[i * S + j] = bi;
    }
    const t = prev; prev = cur; cur = t;
  }
  const p = new Float32Array(n), c = new Float32Array(n); let j = 0; for (let k = 1; k < S; k++) if (prev[k] < prev[j]) j = k;
  for (let i = n - 1; i >= 0; i--) { if (j < K && cc[i * K + j] < 9) { p[i] = cp[i * K + j]; c[i] = Math.max(0, 1 - cc[i * K + j] * 1.6); } j = back[i * S + j]; }
  return { p, c, rms, floor };
}
const med = (v: number[]) => { const s = v.slice().sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
/** Notas de una toma de una sola voz. */
export function monoNotes(x: Float32Array, sr: number, o: { lo: number; hi: number }, onPct?: (p: number) => void): RawHum[] {
  const tr = pitchPath(x, sr, o.lo, o.hi, onPct), { p, rms } = tr, n = p.length, on = onsets(x, sr, tr.floor);
  // 1. Tramos de altura estable.
  const seg: { a: number; z: number; ps: number[] }[] = [];
  for (let i = 0; i < n; i++) {
    if (!p[i]) continue; const s = seg[seg.length - 1];
    if (s && i - s.z <= 2) { const ref = med(s.ps.slice(-19)); if (Math.abs(p[i] - ref) < 0.75) { s.z = i; s.ps.push(p[i]); continue; } let go = 0, lo = 999, hi = 0; for (let k = i; k < Math.min(n, i + 7); k++) if (p[k] && Math.abs(p[k] - ref) >= 0.75) { go++; if (k > i + 1) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } }
      // Otra nota se queda quieta; un vibrato ancho pasa de largo y regresa.
      if (go < 4 || (Math.abs(p[i] - ref) < 1.3 && (go < 6 || hi - lo > 0.45))) { s.z = i; s.ps.push(p[i]); continue; } }
    seg.push({ a: i, z: i, ps: [p[i]] });
  }
  // Vibrato muy ancho: sube y baja menos de dos semitonos, parejo y sin ataques. Es una sola nota (un trino sí trae ataques).
  for (let i = 0; i < seg.length; i++) {
    let j = i; const wave = (u: number) => { const a = seg[u], b = seg[u + 1]; if (!b || b.a - a.z > 3 || b.z - b.a > 14 || on.some((q) => q.at >= b.a - 3 && q.at <= b.a + 3 && q.k > 2.5)) return 0; const d = med(b.ps) - med(a.ps); return Math.abs(d) <= 2.2 ? Math.sign(d) : 0; };
    for (let w = 0; ; ) { const d = wave(j); if (!d || d === w) break; w = d; j++; }
    if (j - i >= 3) { const all = seg.slice(i, j + 1); seg.splice(i, j - i + 1, { a: all[0].a, z: all[all.length - 1].z, ps: all.flatMap((q) => q.ps) }); }
  }
  // 2. Un ataque claro dentro de un tramo empieza otra nota igual: el volumen tiene que levantarse.
  const cut: typeof seg = [];
  for (const s of seg) {
    let a = s.a;
    for (const q of on) {
      if (q.at <= a + 6 || q.at >= s.z - 4) continue;
      let dip = Infinity, up = 0; for (let k = q.at - 6; k <= q.at; k++) dip = Math.min(dip, rms[k]); for (let k = q.at; k <= Math.min(n - 1, q.at + 6); k++) up = Math.max(up, rms[k]);
      if (up / Math.max(1e-5, dip) > (q.k > 2 ? 1.15 : 1.45)) { cut.push({ a, z: q.at - 1, ps: s.ps.slice(a - s.a, q.at - s.a) }); a = q.at; }
    }
    cut.push({ a, z: s.z, ps: s.ps.slice(a - s.a) });
  }
  // Un arranque muy corto, a una octava o mucho más abajo de lo que sigue, es la misma nota que aún no se asentaba.
  for (let i = cut.length - 2; i >= 0; i--) { const a = cut[i], b = cut[i + 1], gap = Math.abs(med(a.ps) - med(b.ps)); if (b.a - a.z <= 3 && a.z - a.a < 14 && (Math.abs(gap - 12) < 0.6 || med(b.ps) - med(a.ps) > 8) && !on.some((q) => q.at >= b.a - 2 && q.at <= b.a + 3 && q.at > a.a + 5 && q.k > 1.5)) { b.a = a.a; cut.splice(i, 1); } }
  // 3. La nota empieza en su ataque aunque la altura haya tardado en asentarse.
  const out: RawHum[] = []; let end = -1;
  cut.forEach((s, i) => {
    if (!s.ps.length) return; const m = med(s.ps.length > 6 ? s.ps.slice(2) : s.ps), firm = s.ps.filter((v) => Math.abs(v - m) < 0.45).length / s.ps.length;
    let a = s.a, best = -1; for (const q of on) if (q.at >= Math.max(end + 1, s.a - 32) && q.at <= s.a + 4 && best < 0) best = q.at;
    if (best >= 0) a = best;
    const next = cut[i + 1]?.a ?? n, z = Math.min(s.z + 1, next);
    if ((z - a) * HOP < 0.06 || s.ps.length < 4) return; // un titubeo del ataque no le quita su inicio a la nota
    end = z - 1;
    let amp = 0; for (let k = a; k < z; k++) amp = Math.max(amp, rms[k]);
    out.push({ t: a * HOP, d: (z - a) * HOP, midi: Math.round(m), amp, conf: firm * Math.min(1, (z - a) * HOP / 0.12) });
  });
  return out;
}
