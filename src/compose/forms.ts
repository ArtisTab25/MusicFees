// Plantillas de forma de canción (función 15 del plan 2): secciones ya marcadas, con su número de compases
// y la duración total al tempo del estilo.
export interface FormPart { name: string; bars: number }
export interface SongForm { id: string; name: string; parts: FormPart[] }
const p = (name: string, bars: number): FormPart => ({ name, bars });
export const FORMS: SongForm[] = [
  { id: "libre", name: "Libre (sin secciones)", parts: [] },
  { id: "pop", name: "Pop / rock", parts: [p("Intro", 4), p("Verso", 8), p("Pre-coro", 4), p("Coro", 8), p("Verso", 8), p("Pre-coro", 4), p("Coro", 8), p("Puente", 8), p("Coro", 8), p("Outro", 4)] },
  { id: "balada", name: "Balada", parts: [p("Intro", 4), p("Verso", 8), p("Coro", 8), p("Verso", 8), p("Coro", 8), p("Solo", 8), p("Coro", 8), p("Outro", 4)] },
  { id: "corrido", name: "Corrido", parts: [p("Intro", 4), p("Verso", 16), p("Instrumental", 4), p("Verso", 16), p("Instrumental", 4), p("Verso", 16), p("Final", 4)] },
  { id: "cumbia", name: "Cumbia", parts: [p("Intro", 8), p("Verso", 16), p("Coro", 8), p("Instrumental", 8), p("Verso", 16), p("Coro", 8), p("Final", 4)] },
  { id: "blues", name: "Blues de 12 compases", parts: [p("Intro", 4), p("Coro 1", 12), p("Coro 2", 12), p("Solo", 12), p("Coro 3", 12), p("Final", 2)] },
  { id: "aaba", name: "AABA (estándar de jazz)", parts: [p("A", 8), p("A", 8), p("B", 8), p("A", 8)] },
];
export const formBars = (f: SongForm) => f.parts.reduce((s, x) => s + x.bars, 0);
/** Secciones como [compás inicial, «letra|nombre»] (la letra va de A en adelante, como en el editor). */
export function formSections(f: SongForm): [number, string][] {
  let b = 0;
  return f.parts.map((x, i) => { const r: [number, string] = [b, `${String.fromCharCode(65 + i)}|${x.name}`]; b += x.bars; return r; });
}
/** «32 compases · 1:16 a 100» (compases de 4 tiempos). */
export function formSummary(f: SongForm, bpm: number, beats = 4): string {
  const n = formBars(f), s = Math.round((n * beats * 60) / bpm);
  return `${n} compases · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} a ${bpm}`;
}
