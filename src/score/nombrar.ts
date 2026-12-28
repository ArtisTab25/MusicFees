// Ponerle nombre a lo que ya está escrito: qué acorde forman las notas de un tiempo (o del arpegio que empieza ahí),
// escribirlo arriba con su diagrama en cualquier afinación, y nombrar de una vez una selección o toda la pista.
import type * as at from "@coderline/alphatab";
import { beatAt, chordIdFor, kindOf, refOf, voiceAt, voiceIds, type BeatRef, type Op } from "./model";
import { NOTE_NAMES, type NameSys } from "./chords";
import { nameChord } from "./chordName";
import { guessChord } from "../practice/scales";
import { isChordName } from "../modules/escenario/chart";

type Score = at.model.Score; type Beat = at.model.Beat; type Track = at.model.Track;
const SOS: Record<NameSys, string[]> = { en: ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], es: ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"] };
const BEM: Record<NameSys, string[]> = { en: ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"], es: ["Do", "Re♭", "Re", "Mi♭", "Mi", "Fa", "Sol♭", "Sol", "La♭", "La", "Si♭", "Si"] };
/** Nombre de la nota según la armadura: con sostenidos en Mi mayor, con bemoles en La♭. Sin armadura, lo más usual. */
export const notaEn = (pc: number, sys: NameSys = "en", ks = 0) => (ks > 0 ? SOS : ks < 0 ? BEM : NOTE_NAMES)[sys][((pc % 12) + 12) % 12];
const MAYOR = [0, 2, 4, 5, 7, 9, 11], mod = (x: number) => ((x % 12) + 12) % 12;
const armadura = (sc: Score, t: number, b: number) => Number(sc.tracks[t]?.staves[0]?.bars[b]?.keySignature) || 0;

/** Hasta `max` nombres para esas notas, del más natural al menos. */
export function nombresDe(midis: number[], o: { max?: number; ks?: number; sys?: NameSys } = {}): string[] {
  const { max = 3, ks = 0, sys = "en" } = o, tono = ks ? new Set(MAYOR.map((x) => mod(ks * 7 + x))) : undefined;
  return nameChord(midis, max, tono).map((n) => notaEn(n.root, sys, ks) + n.type.k + (n.bass != null ? `/${notaEn(n.bass, sys, ks)}` : ""));
}
const clases = (l: number[]) => new Set(l.map(mod)).size, alturas = (b: Beat) => b.notes.filter((n) => !n.isDead && !n.isPercussion).map((n) => n.realValue);
const compas = (tr: Track, b: number) => voiceIds(tr, b).flatMap((v) => voiceAt(tr, b, v)?.beats ?? []);
/** Todo lo que suena en la pista cuando entra ese tiempo (también la otra mano del piano y las otras voces). */
export const sonando = (b: Beat): number[] => { const tr = b.voice.bar.staff.track, s = b.playbackStart; return compas(tr, b.voice.bar.index).filter((x) => x.playbackStart <= s && x.playbackStart + x.playbackDuration > s).flatMap(alturas); };
/** Trastes (de la cuerda aguda a la grave, -1 = no suena) de unos tiempos, o [] si no es una forma que quepa en un diagrama. */
export function formaDe(tr: Track, beats: Beat[]): number[] {
  if (kindOf(tr) !== "tab") return []; const n = tr.staves[0].tuning.length, f = Array<number>(n).fill(-1);
  for (const b of beats) for (const x of b.notes) { if (x.isDead || x.string < 1 || x.string > n) continue; const i = n - x.string; if (f[i] >= 0 && f[i] !== x.fret) return []; f[i] = x.fret; }
  const p = f.filter((x) => x > 0); return f.filter((x) => x >= 0).length < 2 || (p.length && Math.max(...p) - Math.min(...p) > 4) ? [] : f;
}
/** El acorde escrito sobre un tiempo: el de verdad o un texto que es un cifrado. */
export function nombreEn(b: Beat | null | undefined): string | null {
  if (!b) return null; const c = b.chordId ? b.voice.bar.staff.chords?.get(b.chordId)?.name : ""; return c || (b.text && isChordName(b.text) ? b.text.trim() : null);
}
export interface Sugerencia { names: string[]; frets: number[]; /** de dónde salió: las notas del tiempo o el arpegio */ de: "tiempo" | "arpegio" }
/** Qué nombre le queda a lo escrito en ese tiempo. Si es una nota sola, se lee el arpegio que empieza ahí. */
export function sugiere(sc: Score, r: BeatRef, sys: NameSys = "en", max = 3): Sugerencia | null {
  const tr = sc.tracks[r.t], b = beatAt(sc, r); if (!tr || !b || kindOf(tr) === "drums") return null; const ks = armadura(sc, r.t, r.b), o = { max, ks, sys };
  const now = sonando(b); if (!alturas(b).length) return null; if (clases(now) > 1) { const names = nombresDe(now, o); if (names.length) return { names, frets: formaDe(tr, [b]), de: "tiempo" }; if (clases(now) > 2) return null; }
  const all = compas(tr, r.b).filter((x) => alturas(x).length), from = all.filter((x) => x.playbackStart >= b.playbackStart);
  for (const l of [from, all]) { const m = l.flatMap(alturas); if (clases(m) < 3) continue; const names = nombresDe(m, o); if (names.length) return { names, frets: formaDe(tr, l), de: "arpegio" }; }
  return null;
}
/** Operaciones para escribir (o quitar, con null) el nombre sobre un tiempo. */
export function ponerNombre(sc: Score, r: BeatRef, name: string | null, frets: number[] = []): Op[] {
  const tr = sc.tracks[r.t]; let b = beatAt(sc, r); if (!tr || !b) return [];
  // Los acordes se guardan con el primer pentagrama: desde la mano izquierda se ponen arriba, en el mismo momento.
  if (b.voice.bar.staff.index) { const s = b.playbackStart, up = voiceAt(tr, r.b, 0)?.beats.find((x) => x.playbackStart === s); if (up) { b = up; r = refOf(up); } else return [{ k: "beatFx", t: r.t, b: r.b, v: r.v, i: r.i, fx: "text", val: name?.trim() || null }]; }
  const ops: Op[] = [], ref = { t: r.t, b: r.b, v: r.v, i: r.i }; name = name?.trim() || null;
  if (name) { const f = frets.length === tr.staves[0].tuning.length ? frets : [], st = b.voice.bar.staff, q = chordIdFor(st, name, f); if (!q.has) ops.push({ k: "chordDef", t: r.t, id: q.id, name, frets: f, ...(f.length ? {} : { diagram: false }) }); ops.push({ k: "beatFx", ...ref, fx: "chord", val: q.id }); }
  else if (b.chordId) ops.push({ k: "beatFx", ...ref, fx: "chord", val: null });
  if (b.text && isChordName(b.text)) ops.push({ k: "beatFx", ...ref, fx: "text", val: null }); // el mismo nombre no va dos veces
  return ops;
}
/** Nombra los compases `a`–`z` de una pista: uno cada vez que cambia el acorde. Lo que ya tenía nombre se respeta. */
export function nombrarTodo(sc: Score, t: number, a: number, z: number, sys: NameSys = "en"): { ops: Op[]; n: number; sin: number } {
  const tr = sc.tracks[t], ops: Op[] = []; let n = 0, sin = 0, last = ""; if (!tr || kindOf(tr) === "drums") return { ops, n, sin };
  const nuevos = new Map<string, string>(); // los que se crean aquí, para no repetir su definición
  const pon = (b: Beat, name: string, frets: number[]) => {
    const r = refOf(b), key = `${name}|${frets.join()}`, l = ponerNombre(sc, r, name, frets), def = l.find((o) => o.k === "chordDef"), seen = nuevos.get(key);
    if (def && def.k === "chordDef") { if (seen) { l.splice(l.indexOf(def), 1); } else { while ([...nuevos.values()].includes(def.id)) def.id += "·"; nuevos.set(key, def.id); } const id = nuevos.get(key)!; for (const o of l) if (o.k === "beatFx" && o.fx === "chord") o.val = id; }
    ops.push(...l); n++;
  };
  for (let b = Math.max(0, a); b <= Math.min(z, sc.masterBars.length - 1); b++) {
    const ks = armadura(sc, t, b), o = { max: 1, ks, sys }, all = compas(tr, b).filter((x) => alturas(x).length).sort((x, y) => x.playbackStart - y.playbackStart), hits: Beat[] = []; if (!all.length) continue;
    for (const x of all) if (!hits.some((h) => h.playbackStart === x.playbackStart)) hits.push(x); // primero la voz de arriba
    const llenos = hits.filter((x) => nombreEn(x) || clases(sonando(x)) > 2); let hizo = false;
    for (const x of llenos) { const w = nombreEn(x); if (w) { last = w; hizo = true; continue; } const nm = nombresDe(sonando(x), o)[0]; if (!nm) continue; hizo = true; if (nm !== last) { pon(x, nm, formaDe(tr, [x])); last = nm; } }
    if (hizo) continue;
    const m = all.flatMap(alturas), nm = clases(m) > 2 ? nombresDe(m, o)[0] ?? guessChord(m.map(mod), mod(Math.min(...m)))?.replace(/^[A-G][♯♭#b]?/, (x) => { const pc = NOTE_NAMES.en.indexOf(x.replace("#", "♯").replace("b", "♭")); return pc < 0 ? x : notaEn(pc, sys, ks); }) : undefined;
    if (!nm) { sin++; continue; } if (nm !== last) { pon(hits[0], nm, formaDe(tr, all)); last = nm; }
  }
  return { ops, n, sin };
}
/** Los acordes que ya se usan en la canción, del más usado al menos: para volver a ponerlos con un toque. */
export function acordesUsados(sc: Score, t: number, max = 8): { name: string; frets: number[] }[] {
  const m = new Map<string, { name: string; frets: number[]; n: number }>();
  sc.tracks.forEach((tr, k) => { for (const st of tr.staves) for (const bar of st.bars) for (const v of bar.voices) for (const b of v.beats) { const name = nombreEn(b); if (!name) continue; const c = k === t && b.chordId ? st.chords?.get(b.chordId)?.strings.slice() ?? [] : [], q = m.get(name) ?? { name, frets: [], n: 0 }; q.n++; if (!q.frets.length) q.frets = c; m.set(name, q); } });
  return [...m.values()].sort((x, y) => y.n - x.n).slice(0, max).map(({ name, frets }) => ({ name, frets }));
}
