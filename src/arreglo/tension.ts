// Radar de tensión (12): cuánto empuja cada compás, por qué, y cómo llevarlo a donde el músico dibujó.
import { kindOf, voiceIdsIn, type Op } from "../score/model";
import { barChordOps, writtenChords } from "../modules/escenario/live";
import { parseChord } from "../modules/escenario/chart";
import { inKey, relOf } from "../ideas/armonia";
import { lens, line, mod, read, readAll, reachTrack, spans, sum, write, type Ev, type Key, type Score } from "./base";
import { chordName } from "../compose/harmonize";

export interface Bar { v: number; arm: number; den: number; reg: number; fue: number }
/** Tensión de un acorde en su tono: 0 = en casa, 1 = pide resolver. */
export function chordPull(name: string, k: Key): number {
  const r = relOf(name, k), c = parseChord(name); if (!r || !c) return 0.35; const base = r.iv === 0 ? 0.08 : [7, 11].includes(r.iv) ? 0.72 : r.iv === 5 || r.iv === 2 ? 0.42 : r.iv === 9 || r.iv === (k.minor ? 3 : 4) ? 0.24 : 0.5, iv = c.type.iv.map(mod);
  return Math.min(1, base + (inKey(r, k) ? 0 : 0.22) + (iv.includes(10) && iv.includes(4) ? 0.12 : 0) + (iv.includes(6) ? 0.12 : 0) + (iv.includes(1) || iv.includes(8) ? 0.08 : 0) + (c.bass != null && mod(c.bass) !== c.root ? 0.04 : 0));
}
export function tension(sc: Score, k: Key): Bar[] {
  const n = sc.masterBars.length, L = lens(sc, 0, n - 1), sp = spans(sc, 0, n - 1), hits = new Array(n).fill(0), top = new Array(n).fill(0), dy: number[][] = L.map(() => []), who = new Array(n).fill(0), at: number[] = []; let p = 0; for (const x of L) { at.push(p); p += x; }
  const barOf = (s: number) => { let i = at.length - 1; while (at[i] > s + 1) i--; return i; };
  sc.tracks.forEach((tr, t) => { const seen = new Set<number>(); for (const x of readAll(sc, t, 0, n - 1)) { const b = barOf(x.s); hits[b]++; dy[b].push((x.dyn ?? 5) + (x.ns.some((q) => q.fx.includes("accent") || q.fx.includes("heavyAccent")) ? 1 : 0)); for (let q = b; q < n && at[q] < x.e - 5; q++) if (!seen.has(q)) { seen.add(q); who[q]++; } if (kindOf(tr) !== "drums") for (const q of x.ns) top[b] = Math.max(top[b], q.pitch ?? 0); } });
  let reg = 0.3; return L.map((len, b) => { const c = sp.filter((x) => x.s < at[b] + len && x.e > at[b]), w = c.map((x) => Math.min(x.e, at[b] + len) - Math.max(x.s, at[b])), arm = c.length ? c.reduce((s, x, i) => s + chordPull(x.name, k) * w[i], 0) / sum(w) : 0.3; if (top[b]) reg = Math.max(0, Math.min(1, (top[b] - 48) / 42)); const den = 1 - Math.exp(-(hits[b] / (len / 960)) / 5), fue = dy[b].length ? Math.max(0, Math.min(1, (sum(dy[b]) / dy[b].length - 1) / 6)) : 0, quiet = !who[b]; return { arm, den, reg: quiet ? 0 : reg, fue, v: quiet ? arm * 0.2 : 0.34 * arm + 0.3 * den + 0.16 * reg + 0.2 * fue }; });
}
export interface Lever { id: string; name: string; why: string; ops: Op[] }
export interface Zone { a: number; z: number; now: number; want: number; levers: Lever[] }
export const each = (sc: Score, a: number, z: number, f: (x: Ev, i: number, l: Ev[], t: number) => Ev | null, tracks: number[], v0 = false): Op[] => tracks.flatMap((t) => voiceIdsIn(sc.tracks[t], a, z).filter((v) => !v0 || v === 0).flatMap((v) => { const e = read(sc, t, a, z, v); if (!e.length) return []; const o = e.map((x, i) => f(x, i, e, t)).filter((x): x is Ev => !!x); return write(sc, t, a, lens(sc, a, z), o, { v }); }));
/** Tramos donde lo dibujado se aparta de lo que hay, con maneras de llegar. */
export function zones(sc: Score, now: Bar[], want: number[], k: Key, melody: number): Zone[] {
  const out: Zone[] = []; let i = 0; const sg = (b: number) => (Math.abs(want[b] - now[b].v) < 0.07 ? 0 : Math.sign(want[b] - now[b].v));
  while (i < now.length) { const d = sg(i); if (!d) { i++; continue; } let j = i; while (j + 1 < now.length && sg(j + 1) === d && j - i < 15) j++; const avg = (f: (b: number) => number) => { let s = 0; for (let b = i; b <= j; b++) s += f(b); return s / (j - i + 1); }; out.push({ a: i, z: j, now: avg((b) => now[b].v), want: avg((b) => want[b]), levers: levers(sc, i, j, d > 0, Math.abs(avg((b) => want[b] - now[b].v)), k, melody) }); i = j + 1; }
  return out;
}
export function levers(sc: Score, a: number, z: number, up: boolean, size: number, k: Key, mel: number): Lever[] {
  const out: Lever[] = [], all = sc.tracks.map((_, t) => t), total = sum(lens(sc, a, z)), step = size > 0.18 ? 2 : 1, add = (id: string, name: string, why: string, ops: Op[]) => { if (ops.length) out.push({ id, name, why, ops }); }, pitched = all.filter((t) => kindOf(sc.tracks[t]) !== "drums"), comp = pitched.filter((t) => t !== mel && read(sc, t, a, z).length), w = writtenChords(sc);
  add("fuerza", up ? "Tocar más fuerte" : "Tocar más suave", up ? "Crece poco a poco a lo largo del tramo." : "Baja la fuerza de todos.", each(sc, a, z, (x) => ({ ...x, dyn: Math.max(1, Math.min(7, (x.dyn ?? 5) + (up ? Math.round(step * (0.4 + (0.6 * x.s) / total) + 0.3) : -step))) }), all));
  if (up) {
    // Dominante del acorde que sigue, en la segunda mitad del último compás.
    const nx = w.get(z + 1)?.[0], c = nx && parseChord(nx.name), here = w.get(z) ?? []; if (c && nx) { const V = `${chordName(mod(c.root + 7), "", k)}7`, half = lens(sc, z, z)[0] / 1920; if (here[here.length - 1]?.name !== V) { const keep = here.filter((x) => x.q < half - 0.05).map((x) => ({ q: x.q, name: x.name })); if (keep.length) add("dominante", `Poner ${V} antes de ${nx.name}`, "Es su dominante: jala hacia él. Solo cambia el cifrado; revisa las notas con «Ideas → Revisar».", barChordOps(sc, z, [...keep, { q: half, name: V }])); } }
    const ts = comp.filter((t) => read(sc, t, a, z).some((x) => x.e - x.s >= 960)); if (ts.length) add("densidad", "Repetir el acompañamiento en corcheas", `Llena las notas largas de ${ts.map((t) => `«${sc.tracks[t].name}»`).slice(0, 2).join(" y ")}.`, ts.flatMap((t) => { const L = lens(sc, a, z), e = read(sc, t, a, z).flatMap((x) => { if (x.e - x.s < 960) return [x]; const n = Math.floor((x.e - x.s) / 480); return Array.from({ length: n }, (_, i) => ({ ...x, s: x.s + i * 480, e: i === n - 1 ? x.e : x.s + (i + 1) * 480, ns: x.ns.map((q) => ({ ...q, fx: q.fx.filter((f) => f !== "slide" && f !== "hammer") })) })); }); return write(sc, t, a, L, e); }));
  } else {
    const plain: Op[] = []; for (let b = a; b <= z; b++) { const l = w.get(b); if (!l) continue; const s = l.map((x) => { const c = parseChord(x.name); if (!c || c.type.iv.length < 4) return { q: x.q, name: x.name }; const mi = c.type.iv.includes(3) && !c.type.iv.includes(4); return { q: x.q, name: chordName(c.root, mi ? "m" : "", k) }; }); if (s.some((x, i) => x.name !== l[i].name)) plain.push(...barChordOps(sc, b, s)); } add("simple", "Dejar los acordes en tríadas", "Sin séptimas ni tensiones suena más en reposo. Solo cambia el cifrado.", plain);
    const thin = comp.filter((t) => read(sc, t, a, z).length > total / 960); if (thin.length) add("densidad", "Aligerar el acompañamiento", "Deja solo los ataques en cada segundo tiempo y los sostiene.", thin.flatMap((t) => { const e = read(sc, t, a, z), o = e.filter((x) => x.s % 1920 < 5); return o.length ? write(sc, t, a, lens(sc, a, z), o.map((x, i) => ({ ...x, e: Math.max(x.e, Math.min(o[i + 1]?.s ?? total, x.s + 1920)) }))) : []; }));
    const d = all.find((t) => kindOf(sc.tracks[t]) === "drums" && readAll(sc, t, a, z).length); if (d != null) add("bateria", "Callar la batería", "Descansa este tramo y su regreso se nota.", each(sc, a, z, () => null, [d]));
  }
  if (kindOf(sc.tracks[mel]) !== "drums") { const l = line(read(sc, mel, a, z)), [lo, hi] = reachTrack(sc.tracks[mel]), s = up ? 12 : -12; if (l.length && l.every((n) => n.p + s >= lo && n.p + s <= hi)) add("registro", up ? "Subir la melodía una octava" : "Bajar la melodía una octava", `En «${sc.tracks[mel].name}».`, each(sc, a, z, (x) => ({ ...x, ns: x.ns.map((n) => ({ pitch: (n.pitch ?? 0) + s, fx: n.fx })) }), [mel], true)); }
  return out;
}
