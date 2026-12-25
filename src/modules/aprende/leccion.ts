// Lección sobre el modelo: te enseña un paso, lo repites y al final de cada tramo lo tocas de memoria. Pura: no dibuja ni suena.
export interface LStep { midis: number[]; text: string }
export type Phase = "repite" | "memoria" | "fin";
export type Verdict = { kind: "bien"; next: boolean } | { kind: "falta"; left: number[] } | { kind: "mal"; heard: number[]; want: number[] } | { kind: "nada" };

export class Lesson {
  phase: Phase = "repite"; i = 0; /** errores del tramo que se toca de memoria */ slips = 0; errors = 0; /** pasos que salieron de memoria a la primera */ clean = 0; private from = 0; private got = new Set<number>(); private missed = false;
  constructor(readonly steps: LStep[], readonly size = 4) { if (!steps.length) this.phase = "fin"; }
  get step(): LStep | null { return this.phase === "fin" ? null : this.steps[this.i]; }
  get to() { return Math.min(this.steps.length, this.from + this.size); }
  /** De memoria no se enseña el paso, salvo que ya te hayas equivocado en él. */
  get hint() { return this.phase === "repite" || this.missed; }
  /** Pidió ver el paso: ya no cuenta como «de memoria a la primera». */
  peek() { if (this.phase === "memoria" && !this.missed) { this.missed = true; this.slips++; } }
  get done() { return this.phase === "fin" ? 1 : (this.from * 2 + (this.phase === "memoria" ? this.to - this.from : 0) + (this.i - this.from)) / (this.steps.length * 2); }
  hear(midis: number[]): Verdict {
    const s = this.step; if (!s || !midis.length) return { kind: "nada" }; const want = s.midis, bad = midis.filter((m) => !want.includes(m));
    if (bad.length) { this.errors++; if (this.phase === "memoria" && !this.missed) this.slips++; this.missed = true; this.got.clear(); return { kind: "mal", heard: bad, want }; }
    for (const m of midis) this.got.add(m); const left = want.filter((m) => !this.got.has(m)); if (left.length) return { kind: "falta", left };
    this.got.clear(); if (this.phase === "memoria" && !this.missed) this.clean++; this.missed = false; this.i++; let next = false;
    if (this.i >= this.to) { if (this.phase === "repite") { this.phase = "memoria"; this.i = this.from; this.slips = 0; next = true; } else if (this.slips > 1) { this.i = this.from; this.clean -= Math.max(0, this.to - this.from - this.slips); this.slips = 0; next = true; } else { this.from = this.to; next = true; if (this.from >= this.steps.length) this.phase = "fin"; else { this.phase = "repite"; this.i = this.from; } } }
    return { kind: "bien", next };
  }
}
