// De probabilidades a acordes de verdad: se busca la mejor cadena de acordes que existen, y los que ya salieron claros en la
// misma hoja pesan más (una canción usa pocos acordes y los repite).
import { NC, SIGNOS } from "./red";
import type { Ficha } from "./armado";

interface Voz { s: string; k: Ficha["k"]; y: number[]; base: number }
const ix = new Map(SIGNOS.map((s, i) => [s, i])), RARAS = new Set(["B#", "E#", "Cb", "Fb"]), COLA: [string, string, number][] = [["", "", 0], ["m", "m", 0.7], ["7", "7", 0.9], ["m7", "m7", 2.2], ["maj7", "M7", 3], ["6", "6", 3.4], ["9", "9", 3.4], ["m6", "m6", 4], ["sus4", "s4", 3.6], ["sus2", "s2", 4], ["dim", "d", 3.6], ["°", "°", 3.8], ["m7b5", "m7b5", 4]];
const VOCES: Voz[] = (() => {
  const out: Voz[] = [], y = (s: string) => [...s].map((c) => ix.get(c)!);
  for (const r of "ABCDEFG") for (const a of ["", "#", "b"]) for (const [n, c, p] of COLA) out.push({ s: r + a + n, k: "acorde", y: y(r + a + c), base: p + (a ? 0.9 : 0) + (RARAS.has(r + a) ? 3 : 0) });
  // El bajo escrito con diagonal, solo con tríadas y séptimas.
  for (const r of "ABCDEFG") for (const a of ["", "b", "#"]) for (const m of ["", "m"]) for (const b of "ABCDEFG") for (const e of ["", "#", "b"]) if (b !== r && !RARAS.has(b + e) && !RARAS.has(r + a)) out.push({ s: `${r + a + m}/${b + e}`, k: "acorde", y: y(`${r + a + m}/${b + e}`), base: 4.5 });
  out.push({ s: "%", k: "igual", y: y("%"), base: 0.2 }); for (const n of "234568") out.push({ s: `x${n}`, k: "veces", y: y(`x${n}`), base: 1.6 }); out.push({ s: "@segno", k: "marca", y: y("S"), base: 2 }, { s: "@coda", k: "marca", y: y("O"), base: 2 }, { s: "", k: "texto", y: y("T"), base: 0.8 }); return out;
})();
/** Cuánto pesa lo que se espera contra lo que se ve. */
const PESO = 0.5;
export type Cuenta = Map<string, number>;
/** Lee un renglón. `paso`: columnas del renglón por paso; `visto`: lo que ya salió en la hoja. */
export function leerFichas(P: Float32Array, n: number, paso: number, visto?: Cuenta): Ficha[] {
  let tot = 0; if (visto) for (const v of visto.values()) tot += v;
  const cost = VOCES.map((v) => 0.1 + PESO * (visto && tot > 3 && (v.k === "acorde") ? Math.min(v.base + 1.2, 2.6 - Math.log2(1 + (24 * (visto.get(v.s) ?? 0)) / (tot + 4)) * 0.75 + (visto.get(v.s) ? 0 : v.base * 0.8)) : v.base * 0.8)), lp = new Float32Array(P.length); for (let i = 0; i < P.length; i++) lp[i] = Math.log(P[i] + 1e-7);
  // Un paso de Viterbi por columna: cada voz es su cadena de signos con vacíos entre ellos.
  const off: number[] = []; let S = 0; for (const v of VOCES) { off.push(S); S += v.y.length * 2; }
  type Fin = { sc: number; v: number; ini: number; ant: Fin | null; t: number }; const NADA: Fin = { sc: 0, v: -1, ini: 0, ant: null, t: -1 };
  let sc = new Float64Array(S).fill(-1e9), st = new Int32Array(S), from: (Fin | null)[] = new Array<Fin | null>(S).fill(null), blank: Fin = NADA, byChar: (Fin | null)[] = new Array<Fin | null>(NC).fill(null);
  for (let t = 0; t < n; t++) {
    const q = t * NC, ns = new Float64Array(S), nt = new Int32Array(S), nf = new Array<Fin | null>(S), nChar: (Fin | null)[] = new Array<Fin | null>(NC).fill(null); let a: Fin | null = null, b: Fin | null = null; for (const f of byChar) if (f) { if (!a || f.sc > a.sc) { b = a; a = f; } else if (!b || f.sc > b.sc) b = f; } const lastA = a ? byChar.indexOf(a) : -1;
    for (let k = 0; k < VOCES.length; k++) {
      const y = VOCES[k].y, o = off[k];
      for (let i = 0; i < y.length; i++) {
        const c = o + i * 2, e = c + 1; let s = sc[c], z = st[c], f = from[c];
        if (!i) { let p = blank; const w = lastA === y[0] ? b : a; if (w && w.sc > p.sc) p = w; if (p.sc - cost[k] > s) { s = p.sc - cost[k]; z = t; f = p; } }
        else { if (sc[c - 1] > s) { s = sc[c - 1]; z = st[c - 1]; f = from[c - 1]; } if (y[i] !== y[i - 1] && sc[c - 2] > s) { s = sc[c - 2]; z = st[c - 2]; f = from[c - 2]; } }
        ns[c] = s + lp[q + y[i]]; nt[c] = z; nf[c] = f;
        if (i < y.length - 1) { if (sc[c] > sc[e]) { ns[e] = sc[c] + lp[q]; nt[e] = st[c]; nf[e] = from[c]; } else { ns[e] = sc[e] + lp[q]; nt[e] = st[e]; nf[e] = from[e]; } } else ns[e] = -1e9;
      }
      const last = y[y.length - 1], c = o + (y.length - 1) * 2, was = nChar[last]; if (ns[c] > -1e8 && (!was || ns[c] > was.sc)) nChar[last] = { sc: ns[c], v: k, ini: nt[c], ant: nf[c]!, t };
    }
    let nb = blank; for (const f of byChar) if (f && f.sc > nb.sc) nb = f; blank = { ...nb, sc: nb.sc + lp[q] }; byChar = nChar; sc = ns; st = nt; from = nf as (Fin | null)[];
  }
  let end = blank; for (const f of byChar) if (f && f.sc > end.sc) end = f;
  const out: Ficha[] = []; for (let f: Fin | null = end; f && f.v >= 0; f = f.ant) {
    const v = VOCES[f.v]; let p = 1, a = f.ini; for (const y of v.y) { let m = 0, at = a; for (let t = a; t <= f.t; t++) if (P[t * NC + y] > m) { m = P[t * NC + y]; at = t; } p = Math.min(p, m); a = at; }
    // Otro signo claro dentro de lo mismo es motivo de duda.
    let x = 0; for (let t = f.ini; t <= f.t; t++) for (let c = 1; c < NC; c++) if (!v.y.includes(c)) x = Math.max(x, P[t * NC + c]); if (visto && v.k === "acorde" && !visto.get(v.s)) p *= 0.75;
    out.unshift({ s: v.s, k: v.k, x0: (f.ini - 1.5) * paso, x1: (f.t + 2.5) * paso, p: Math.min(p, 1 - x * 0.7) });
  }
  return out;
}
/** Lee todos los renglones de la hoja: primero por separado y luego sabiendo qué acordes usa la canción. */
export function leerHoja(l: { P: Float32Array; n: number; paso: number }[]): Ficha[][] {
  const uno = l.map((r) => leerFichas(r.P, r.n, r.paso)), c: Cuenta = new Map(); for (const f of uno.flat()) if (f.k === "acorde") c.set(f.s, (c.get(f.s) ?? 0) + f.p ** 2); return l.map((r) => leerFichas(r.P, r.n, r.paso, c));
}
