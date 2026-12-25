// Tocar el modelo: qué nota sale de lo que aprietas. Las llaves de un viento se quedan puestas (como con los dedos) y la
// nota sale de la misma tabla con la que la app enseña la digitación.
import { fingeringOf, INSTS, nameOf, slidePositions, type InstId } from "./digitacion";
import { PULL, PUSH } from "./acordeon";

export interface Out { midi: number | null; /** piezas que quedan apretadas */ keys: string[]; text: string; /** otras notas con la misma digitación (se elige con el aire) */ others: number[] }
const SOLID = ["pipes", "bars", "keysmall", "harp"];
/** Instrumento de llaves: cada una se aprieta y se suelta. Los demás suenan con un toque. */
export const isToggle = (id: InstId) => INSTS[id].family === "wood" || INSTS[id].family === "valves";
const same = (a: Set<string>, b: string[]) => a.size === b.length && b.every((k) => a.has(k));

export class Hands {
  down = new Set<string>(); /** la última nota soplada: la octava se busca cerca de ella */ last: number; /** la que saldría ahora */ private cur = 0; blow = true; push = true; shift = 0; harp = 0;
  constructor(readonly id: InstId) { this.last = Math.round((INSTS[id].lo + INSTS[id].hi) / 2); }
  /** Notas que salen con lo que está apretado. */
  notes(keys = this.down): number[] { const out: number[] = [], I = INSTS[this.id]; for (let p = I.lo; p <= I.hi; p++) { const f = fingeringOf(this.id, p, this.harp); if (f && same(keys, f.keys)) out.push(p); } return out; }
  private out(list: number[], keys: string[], miss: string): Out {
    if (!list.length) return { midi: null, keys, text: miss, others: [] }; const m = list.reduce((a, b) => (Math.abs(b - this.last) < Math.abs(a - this.last) ? b : a)); this.cur = m; const f = fingeringOf(this.id, m, this.harp); return { midi: m, keys, text: `${nameOf(m)}${f?.text ? `: ${f.text}` : ""}`, others: list.filter((x) => x !== m) };
  }
  touch(id: string): Out {
    const fam = INSTS[this.id].family;
    if (SOLID.includes(fam)) { const m = Number(id.replace(/^N/, "")); this.last = m; return { midi: m, keys: [id], text: nameOf(m), others: [] }; }
    if (fam === "slide") { const pos = Number(id.slice(1)), l: number[] = []; for (let p = INSTS[this.id].lo; p <= INSTS[this.id].hi; p++) if (slidePositions(p).includes(pos)) l.push(p); this.down = new Set([id]); const o = this.out(l, [id], ""); if (o.midi) this.last = o.midi; return { ...o, text: o.midi ? `${nameOf(o.midi)}: vara en ${pos}.ª posición` : "" }; }
    if (fam === "harmonica") { const l: number[] = [], hole = Number(id.slice(1)); for (let p = INSTS[this.id].lo; p <= INSTS[this.id].hi; p++) { const f = fingeringOf(this.id, p, this.harp); if (f && f.keys[0] === `H${hole}` && f.keys[1] === (this.blow ? "blow" : "draw") && !/dobla/.test(f.text)) l.push(p); } const o = this.out(l, [id, this.blow ? "blow" : "draw"], "Ese hoyo no suena así"); if (o.midi) this.last = o.midi; return o; }
    if (fam === "buttons") { const g = /^B(\d+)-(\d+)$/.exec(id); if (!g) return { midi: null, keys: [], text: "", others: [] }; const T = this.push ? PUSH : PULL, row = Number(g[1]), v = T.map((r) => r[Number(g[2]) - 1]), at = T[row] ? row : 0, m = (v[at] ?? null) as number | null; if (m === null) return { midi: null, keys: [id], text: "", others: [] }; const n = m + this.shift; this.last = n; return { midi: n, keys: [this.push ? "push" : "pull", id], text: `${nameOf(n)}: ${this.push ? "cerrando" : "abriendo"}`, others: [] }; }
    if (this.down.has(id)) this.down.delete(id); else this.down.add(id); return this.now();
  }
  /** Con lo que está puesto ahora. */
  now(): Out { return this.out(this.notes(), [...this.down], "Esa combinación no está en la tabla. Suelta o agrega una llave."); }
  /** Más aire o menos: otra nota con la misma digitación. */
  air(up: boolean): Out { const l = this.down.size || INSTS[this.id].family === "valves" ? (INSTS[this.id].family === "slide" ? this.slideNotes() : this.notes()) : this.notes(), at = l.includes(this.cur) ? this.cur : this.last, n = up ? l.filter((x) => x > at)[0] : l.filter((x) => x < at).at(-1); if (n !== undefined) this.last = n; const o = this.out(l, [...this.down], ""); return INSTS[this.id].family === "slide" && o.midi ? { ...o, text: `${nameOf(o.midi)}: ${[...this.down][0]?.slice(1) ?? 1}.ª posición` } : o; }
  private slideNotes() { const pos = Number([...this.down][0]?.slice(1) ?? 1), l: number[] = []; for (let p = INSTS[this.id].lo; p <= INSTS[this.id].hi; p++) if (slidePositions(p).includes(pos)) l.push(p); return l; }
  clear() { this.down.clear(); }
}
