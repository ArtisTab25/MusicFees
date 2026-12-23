// Arcos, aire y articulación (función 22): propone hacia dónde va el arco, dónde respirar y qué notas ligar.
// Solo pone marcas; no cambia ninguna nota ni ritmo. Las reglas son las de cualquier método, y cada marca dice su porqué.
import type * as at from "@coderline/alphatab";
import { tempoAt, voiceAt, type Op } from "../score/model";
import { INSTS, instOf, isBowed, type InstId } from "../modules/aprende/digitacion";
import { barLen, type Score } from "./base";

export const BREATH = "’";
export type Style = "cantado" | "mixto" | "marcado";
export type MarkKind = "abajo" | "arriba" | "ligar" | "aire";
export interface Mark { kind: MarkKind; b: number; i: number; /** Tiempos que abarca la ligadura. */ n?: number; why: string }
export interface Plan { marks: Mark[]; /** Lo que no se puede resolver con marcas. */ warn: string[]; /** Segundos del tramo más largo sin respirar. */ longest: number }
interface B { b: number; i: number; s: number; e: number; p: number; tied: boolean; text: string | null; pos: number; len: number }

/** Cuánto aguanta un aire cómodo (segundos), según el instrumento. */
const AIR: Partial<Record<InstId, number>> = { flute: 6, piccolo: 7, recorder: 8, panflute: 5, clarinet: 9, sax_sop: 9, sax_alto: 8, sax_tenor: 7, sax_bari: 6, trumpet: 8, horn: 7, trombone: 6, tuba: 4.5, harmonica: 20 };
/** Qué instrumento es la pista para estas marcas: arco, aire o ninguno. */
export function playerOf(tr: at.model.Track): { id: InstId; how: "arco" | "aire" } | null {
  const ps = tr.staves[0].bars.flatMap((b) => b.voices[0]?.beats ?? []).flatMap((x) => x.notes.map((n) => n.realValue)), id = tr.staves[0].isPercussion || tr.staves[0].isStringed ? null : instOf(tr.playbackInfo.program, ps);
  if (id) return isBowed(id) ? { id, how: "arco" } : AIR[id] && id !== "harmonica" ? { id, how: "aire" } : null;
  return [52, 53, 54].includes(tr.playbackInfo.program) ? { id: "flute", how: "aire" } : null; // voz: respira parecido
}
export function beatsOf(sc: Score, t: number, a: number, z: number): B[] {
  const out: B[] = []; let base = 0;
  for (let b = a; b <= z; b++) { const L = barLen(sc, b); for (const x of voiceAt(sc.tracks[t], b, 0)?.beats ?? []) if (x.notes.length) out.push({ b, i: x.index, s: base + x.playbackStart, e: base + x.playbackStart + x.playbackDuration, p: Math.max(...x.notes.map((n) => n.realValue)), tied: x.notes.every((n) => n.isTieDestination), text: x.text, pos: x.playbackStart, len: L }); base += L; }
  return out;
}
const near = (a: number, b: number) => Math.abs(a - b) < 6;
/** Largo del pulso: negra, o negra con puntillo en 6/8, 9/8 y 12/8. */
const pulse = (sc: Score, b: number) => { const m = sc.masterBars[b]; return m.timeSignatureDenominator === 8 && m.timeSignatureNumerator % 3 === 0 && m.timeSignatureNumerator > 3 ? 1440 : 960; };

/** Grupos de notas cortas que se ligan dentro de un pulso. `cut` = lugares donde no se puede cruzar (respiros). */
export function slurs(sc: Score, l: B[], style: Style, bpm: number, cut = new Set<number>()): Mark[] {
  const out: Mark[] = [], fast = (x: B) => ((x.e - x.s) / 960) * (60 / bpm) < 0.16;
  for (let k = 0; k < l.length;) {
    const pl = pulse(sc, l[k].b), g = [l[k]]; let j = k + 1;
    while (j < l.length && l[j].b === l[k].b && Math.floor((l[j].pos + 1) / pl) === Math.floor((l[k].pos + 1) / pl) && near(l[j].s, g[g.length - 1].e) && !cut.has(j)) { g.push(l[j]); j++; }
    const short = g.filter((x) => x.e - x.s < pl - 5);
    if (g.length >= 2 && short.length === g.length) {
      const steps = g.slice(1).map((x, i) => Math.abs(x.p - g[i].p)), same = steps.some((d) => d === 0), walk = steps.every((d) => d <= 2), quick = g.some(fast);
      if (!same && !g.slice(1).some((x) => x.tied)) {
        if (style === "cantado" ? steps.every((d) => d <= 7) : style === "mixto" ? walk && g.length <= 4 : quick && walk && g.length >= 3) out.push({ kind: "ligar", b: g[0].b, i: g[0].i, n: g[g.length - 1].i - g[0].i, why: quick ? "van muy rápido para soltarlas una por una" : walk ? "caminan por grado: una sola inflexión" : "mismo pulso, estilo cantado" });
        else if (style === "mixto" && g.length === 4 && steps[0] <= 2) out.push({ kind: "ligar", b: g[0].b, i: g[0].i, n: g[1].i - g[0].i, why: "dos ligadas y dos sueltas: da impulso" });
      }
    }
    k = j;
  }
  return out;
}
/** Cada pasada de arco: las notas que caen en una misma ligadura (o ligadas a la anterior) cuentan como una. */
function strokes(l: B[], sl: Mark[]): B[][] {
  const end = new Map<string, number>(); for (const m of sl) end.set(`${m.b}:${m.i}`, m.i + (m.n ?? 0));
  const out: B[][] = []; let till: { b: number; i: number } | null = null;
  for (const x of l) { if (out.length && (x.tied || (till && x.b === till.b && x.i <= till.i))) out[out.length - 1].push(x); else out.push([x]); const e = end.get(`${x.b}:${x.i}`); if (e != null) till = { b: x.b, i: e }; }
  return out;
}
export function planBow(sc: Score, t: number, a: number, z: number, style: Style, all = false): Plan {
  const l = beatsOf(sc, t, a, z), bpm = tempoAt(sc, a) || 100, sl = slurs(sc, l, style, bpm), marks: Mark[] = [], warn: string[] = [];
  if (!l.length) return { marks, warn, longest: 0 };
  // Que cada compás empiece hacia abajo: si no cae solo, se ligan dos notas del compás anterior.
  for (let pass = 0; pass < 60; pass++) {
    const st = strokes(l, sl), dir = directions(st); let fixed = false;
    for (let k = 1; k < st.length && !fixed; k++) {
      const f = st[k][0]; if (f.pos > 5 || dir[k] || !near(f.s, st[k - 1][st[k - 1].length - 1].e)) continue;
      // Pasadas seguidas de ese compás: la mejor pareja para juntar es corta, por grado y no repite nota.
      let best = -1, cost = 6;
      for (let j = k - 1; j > 0 && st[j][0].b === f.b - 1 && st[j - 1][0].b === f.b - 1; j--) {
        const A = st[j - 1], Z = st[j], u = A[A.length - 1], v = Z[0], d = Math.abs(u.p - v.p); if (!near(u.e, v.s) || d === 0 || A.length + Z.length > 5) continue;
        const c = d * 0.4 + (v.e - v.s) / 960 + (v.pos % pulse(sc, v.b) < 5 ? 1.2 : 0) + (k - 1 - j) * 0.15 + (A.length > 1 && Z.length > 1 ? 1.5 : 0);
        if (c < cost) { cost = c; best = j; }
      }
      if (best < 0) continue;
      const A = st[best - 1], Z = st[best], i0 = A[0].i, i1 = Z[Z.length - 1].i;
      for (let q = sl.length - 1; q >= 0; q--) if (sl[q].b === A[0].b && sl[q].i >= i0 && sl[q].i <= i1) sl.splice(q, 1);
      sl.push({ kind: "ligar", b: A[0].b, i: i0, n: i1 - i0, why: `así el compás ${f.b + 1} empieza con el arco hacia abajo` }); fixed = true;
    }
    if (!fixed) break;
  }
  const st = strokes(l, sl), dir = directions(st);
  st.forEach((s, k) => {
    const f = s[0], prev = st[k - 1], fresh = !prev || !near(f.s, prev[prev.length - 1].e), retake = !!prev && dir[k] === dir[k - 1], first = f.pos < 5;
    if (all || fresh || retake || (first && prev && prev[0].b !== f.b && (f.b - a) % 4 === 0)) marks.push({ kind: dir[k] ? "abajo" : "arriba", b: f.b, i: f.i, why: fresh ? (dir[k] ? "empieza la frase con peso" : "anacrusa: sube para caer en el tiempo fuerte") : retake ? "retoma el arco" : first ? "tiempo fuerte" : dir[k] ? "le toca bajar" : "le toca subir" });
  });
  const long = st.filter((s) => ((s[s.length - 1].e - s[0].s) / 960) * (60 / bpm) > 6); for (const s of long.slice(0, 4)) warn.push(`Compás ${s[0].b + 1}: esa nota dura ${Math.round(((s[s.length - 1].e - s[0].s) / 960) * (60 / bpm))} segundos en un solo arco; cámbialo a la mitad sin que se note.`);
  sl.sort((x, y) => x.b - y.b || x.i - y.i);
  return { marks: [...marks, ...sl].sort((x, y) => x.b - y.b || x.i - y.i), warn, longest: 0 };
}
/** true = abajo. Tras un silencio: abajo si cae en tiempo fuerte, arriba si es anacrusa. */
function directions(st: B[][]): boolean[] {
  const out: boolean[] = [];
  st.forEach((s, k) => {
    const prev = st[k - 1], f = s[0], gap = !prev || !near(f.s, prev[prev.length - 1].e);
    if (!gap) { out.push(!out[k - 1]); return; }
    // Cuántas pasadas faltan para el siguiente compás: así la anacrusa sale sola.
    let n = 0; while (k + n < st.length && st[k + n][0].b === f.b) n++;
    const reaches = k + n < st.length && near(st[k + n][0].s, st[k + n - 1][st[k + n - 1].length - 1].e);
    out.push(f.pos < 5 || !reaches || f.pos < f.len / 2 ? true : n % 2 === 0);
  });
  return out;
}

export function planAir(sc: Score, t: number, a: number, z: number, id: InstId, style: Style, air = 1): Plan {
  const l = beatsOf(sc, t, a, z), bpm = tempoAt(sc, a) || 100, sec = (x: number) => (x / 960) * (60 / bpm), cap = (AIR[id] ?? 7) * air, marks: Mark[] = [], warn: string[] = [], cut = new Set<number>();
  let longest = 0;
  // Los silencios de un cuarto de segundo o más ya son respiros; cada tramo entre ellos se resuelve aparte.
  for (let k = 0; k < l.length;) {
    let j = k + 1; while (j < l.length && sec(l[j].s - l[j - 1].e) < 0.25) j++;
    const seg = l.slice(k, j), n = seg.length, tail = (i: number) => sec(seg[i].e), head = (i: number) => sec(seg[i].s);
    if (tail(n - 1) - head(0) > cap) {
      const bad = (i: number): number => { // respirar justo antes de la nota i
        const u = seg[i - 1], v = seg[i]; if (v.tied) return Infinity;
        const d = u.e - u.s, m = v.pos < 5, bars = v.b - seg[0].b, step = Math.abs(v.p - u.p);
        return (d >= 1900 ? 0 : d >= 960 ? 0.5 : d >= 480 ? 1.3 : 3) + (m ? (bars % 4 === 0 ? -0.6 : bars % 2 === 0 ? -0.35 : 0) : 0.5) + (step >= 5 ? -0.2 : 0) + (m && step === 1 ? 0.6 : 0) + (v.text ? 4 : 0) + 1.6;
      };
      const D = Array(n + 1).fill(Infinity) as number[], from = Array(n + 1).fill(0) as number[]; D[0] = 0;
      for (let i = 1; i <= n; i++) for (let q = 0; q < i; q++) { if (D[q] === Infinity) continue; const dur = tail(i - 1) - head(q), over = Math.max(0, dur - cap), c = D[q] + (i < n ? bad(i) : 0) + over * 12 + (dur / cap) ** 2 * 0.8; if (c < D[i]) { D[i] = c; from[i] = q; } }
      const br: number[] = []; for (let i = from[n]; i > 0; i = from[i]) br.unshift(i);
      const edges = [0, ...br, n];
      for (let e = 1; e < edges.length; e++) { const d = tail(edges[e] - 1) - head(edges[e - 1]); longest = Math.max(longest, d); if (d > cap * 1.15) warn.push(`Compases ${seg[edges[e - 1]].b + 1} a ${seg[edges[e] - 1].b + 1}: ${Math.round(d)} segundos seguidos sin un buen lugar para respirar. Quita una nota o deja un silencio.`); }
      for (const i of br) {
        const u = seg[i - 1], v = seg[i]; cut.add(k + i);
        if (v.text) { warn.push(`Compás ${v.b + 1}: respira antes de «${v.text}»; no pongo la coma para no tapar ese texto.`); continue; }
        marks.push({ kind: "aire", b: v.b, i: v.i, why: u.e - u.s >= 960 ? "después de una nota larga: recórtala tantito" : v.pos < 5 ? "entre compases, sin romper la frase" : "el lugar que menos corta la frase" });
      }
    } else longest = Math.max(longest, tail(n - 1) - head(0));
    k = j;
  }
  // El trombón liga con la lengua (si no, se oye la vara): ahí solo se marcan ligaduras cortas por grado.
  const sl = slurs(sc, l, id === "trombone" && style === "cantado" ? "mixto" : style, bpm, cut);
  return { marks: [...marks, ...sl].sort((x, y) => x.b - y.b || x.i - y.i), warn, longest };
}
export function markOps(t: number, l: Mark[]): Op[] {
  return l.map((m): Op => { const r = { t, b: m.b, v: 0, i: m.i }; return m.kind === "ligar" ? { k: "slur", ...r, to: m.n ?? 1 } : m.kind === "aire" ? { k: "beatFx", ...r, fx: "text", val: BREATH } : { k: "beatFx", ...r, fx: "pickStroke", val: m.kind === "abajo" ? 2 : 1 }; });
}
/** Quita arcos, ligaduras y respiros del rango. */
export function clearOps(sc: Score, t: number, a: number, z: number): Op[] {
  const out: Op[] = [];
  for (let b = a; b <= z; b++) for (const x of voiceAt(sc.tracks[t], b, 0)?.beats ?? []) { const r = { t, b, v: 0, i: x.index }; if (x.notes.some((n) => n.slurDestination)) out.push({ k: "slur", ...r, to: 0 }); if (x.pickStroke) out.push({ k: "beatFx", ...r, fx: "pickStroke", val: 0 }); if (x.text === BREATH) out.push({ k: "beatFx", ...r, fx: "text", val: null }); }
  return out;
}
export const nameFor = (id: InstId) => INSTS[id].name;
