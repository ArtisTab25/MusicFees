// Qué cuenta como bien al contestar un ejercicio de oído tocando el instrumento.
export type EarTask = { topic: "intervalos" | "acordes" | "melodia"; /** alturas del ejercicio; la primera se da */ notes: number[] };
const pc = (m: number) => ((m % 12) + 12) % 12;
/** Revisa lo tocado. `null` = todavía faltan notas. La octava solo importa cuando el ejercicio es justo una octava. */
export function judge(t: EarTask, played: number[]): boolean | null {
  const N = t.notes; if (t.topic === "intervalos") { const x = played.filter((m) => m !== N[0])[0]; if (x === undefined) return null; return pc(N[1] - N[0]) === 0 ? x === N[1] : pc(x) === pc(N[1]); }
  if (t.topic === "acordes") { const want = new Set(N.map(pc)), got = new Set([pc(N[0]), ...played.map(pc)]); if (got.size < want.size) return null; return [...want].every((x) => got.has(x)); }
  if (played.length < N.length) return null; return played.every((m, i) => pc(m) === pc(N[i]));
}
