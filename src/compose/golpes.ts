// Boca y palmas a batería (función 5) y «Enséñale tu percusión» (función 38). De cada golpe se saca una huella corta:
// energía por bandas al atacar, cómo se apaga y qué tan ruidoso es. Todo se queda en el dispositivo.
import type { Heard } from "./captura";

const BANDS = [60, 110, 180, 280, 420, 620, 900, 1300, 1900, 2700, 3800, 5300, 7600];
/** Huella del golpe que empieza en `t`. Funciona a 16 kHz. */
export function strikePrint(x: Float32Array, sr: number, t: number): number[] {
  const N = 1024, i0 = Math.max(0, Math.round((t - 0.004) * sr)), out: number[] = [];
  const spec = (at: number) => {
    // DFT solo en las bandas que interesan: tres frecuencias por banda.
    const e: number[] = [];
    for (let b = 0; b + 1 < BANDS.length; b++) { let s = 0; for (const f of [0.17, 0.5, 0.83]) { const hz = BANDS[b] * (BANDS[b + 1] / BANDS[b]) ** f; if (hz > sr / 2.1) continue; const k = 2 * Math.cos((2 * Math.PI * hz) / sr); let p = 0, q = 0; for (let i = 0; i < N; i++) { const v = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)) + k * p - q; q = p; p = v; } s += p * p + q * q - k * p * q; } e.push(Math.log10(s + 1e-7)); }
    return e;
  };
  const a = spec(i0), b = spec(i0 + Math.round(sr * 0.07)), mean = a.reduce((p, q) => p + q, 0) / a.length;
  for (const v of a) out.push(v - mean); // forma del ataque, sin importar la fuerza
  for (let k = 0; k < a.length; k += 3) out.push(Math.max(-3, Math.min(1, (b[k] + b[k + 1] + b[k + 2] - a[k] - a[k + 1] - a[k + 2]) / 3)));
  let z = 0; const n = Math.round(sr * 0.04); for (let i = 1; i < n; i++) if ((x[i0 + i] ?? 0) >= 0 !== (x[i0 + i - 1] ?? 0) >= 0) z++;
  out.push((z / n) * 6);
  return out;
}

export interface Stroke { name: string; gm: number; ex: number[][] }
export interface Kit { id: string; name: string; strokes: Stroke[] }
/** Compara con los ejemplos de cada golpe (los 3 más parecidos), pesando más lo que de verdad los distingue. */
export function classify(kit: Kit, f: number[]): { k: number; conf: number } {
  const all = kit.strokes.flatMap((s) => s.ex), D = f.length, w = new Array(D).fill(1);
  if (kit.strokes.length > 1) for (let d = 0; d < D; d++) {
    let within = 0; const cs = kit.strokes.map((s) => { const m = s.ex.reduce((a, e) => a + e[d], 0) / s.ex.length; within += s.ex.reduce((a, e) => a + (e[d] - m) ** 2, 0); return m; });
    const g = cs.reduce((a, b) => a + b, 0) / cs.length, between = cs.reduce((a, b) => a + (b - g) ** 2, 0) / cs.length; w[d] = Math.min(6, 0.2 + between / (within / all.length + 0.02));
  }
  const ds = kit.strokes.map((s) => { const l = s.ex.map((e) => { let q = 0; for (let d = 0; d < D; d++) q += w[d] * (e[d] - f[d]) ** 2; return Math.sqrt(q); }).sort((a, b) => a - b).slice(0, 3); return l.reduce((a, b) => a + b, 0) / l.length; });
  let k = 0; ds.forEach((d, i) => { if (d < ds[k]) k = i; });
  const next = Math.min(...ds.filter((_, i) => i !== k), Infinity);
  return { k, conf: next === Infinity ? 1 : Math.max(0, Math.min(1, (next - ds[k]) / (next + 1e-6) * 2)) };
}
/** Qué tan bien se distinguen los golpes enseñados: cada ejemplo se adivina sin contarlo. Regresa los pares que se confunden. */
export function checkKit(kit: Kit): { right: number; total: number; mixed: [string, string][] } {
  let right = 0, total = 0; const mixed = new Set<string>();
  kit.strokes.forEach((s, i) => s.ex.forEach((e, j) => { if (s.ex.length < 3) return; total++; const c = classify({ ...kit, strokes: kit.strokes.map((y, k) => (k === i ? { ...y, ex: y.ex.filter((_, q) => q !== j) } : y)) }, e); if (c.k === i) right++; else mixed.add([i, c.k].sort((a, b) => a - b).join()); }));
  return { right, total, mixed: [...mixed].map((m) => m.split(",").map((i) => kit.strokes[Number(i)].name) as [string, string]) };
}
/**
 * Boca y palmas sin enseñar nada: grave → bombo, siseo → hi-hat (largo: abierto), lo de en medio → caja. Cada boca y cada
 * teléfono suenan distinto, así que primero se separan los golpes entre sí y luego se nombran de grave a agudo.
 */
export function mouth(x: Float32Array, sr: number, ns: Heard[]): Heard[] {
  const v = ns.map((n) => { const f = strikePrint(x, sr, n.s); return (f[8] + f[9] + f[10] + f[11]) / 4 - (f[0] + f[1] + f[2] + f[3]) / 4; });
  const s = v.slice().sort((a, b) => a - b), gaps = s.slice(1).map((y, i) => ({ g: y - s[i], at: (y + s[i]) / 2 })).filter((q) => q.g > 0.35).sort((a, b) => b.g - a.g).slice(0, 2).map((q) => q.at).sort((a, b) => a - b);
  // Sin separación clara mandan los valores de siempre: menos de −1 es grave; más de 1, siseo.
  const abs = (y: number) => (y < -1 ? 36 : y > 1 ? 42 : 38), group = (y: number) => gaps.filter((g) => y > g).length, means = Array.from({ length: gaps.length + 1 }, (_, k) => { const l = v.filter((y) => group(y) === k); return l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); });
  const name = gaps.length === 2 ? [36, 38, 42] : gaps.length === 1 ? (() => { const [a, b] = means.map(abs); return a !== b ? [a, b] : a === 36 ? [36, 38] : a === 42 ? [38, 42] : [36, 38]; })() : [abs(means[0])];
  return ns.map((n, i) => { const gm = name[group(v[i])], edge = Math.min(...(gaps.length ? gaps : [-1, 1]).map((g) => Math.abs(v[i] - g))); return { ...n, p: gm === 42 && n.e - n.s > 0.2 ? 46 : gm, c: Math.min(1, 0.4 + edge) }; });
}
export function useKit(kit: Kit, x: Float32Array, sr: number, ns: Heard[]): Heard[] { return ns.map((n) => { const r = classify(kit, strikePrint(x, sr, n.s)); return { ...n, p: kit.strokes[r.k].gm, c: 0.3 + r.conf * 0.7 }; }); }

const KEY = "mf:golpes";
export function kits(): Kit[] { try { const l = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(l) ? l.filter((k) => k?.id && Array.isArray(k.strokes)) : []; } catch { return []; } }
/** Guarda (o borra, sin golpes). Va en el respaldo .zip con las preferencias. */
export function saveKit(k: Kit) { const l = kits().filter((x) => x.id !== k.id); if (k.strokes.length) l.unshift({ ...k, strokes: k.strokes.map((s) => ({ ...s, ex: s.ex.slice(-12).map((e) => e.map((v) => Math.round(v * 1000) / 1000)) })) }); localStorage.setItem(KEY, JSON.stringify(l.slice(0, 20))); }
