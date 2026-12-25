// Tablero de arreglo: tocas un cuadro y ese instrumento entra o calla en esa sección. Y copiar la forma de otra canción:
// quién toca en cada parte, no sus notas.
import { density, hush, bring, type Density } from "../arreglo/seccion";
import { read, write, lens, type Ev, type Score, type Track } from "../arreglo/base";
import { kindOf, voiceIdsIn, type Op } from "../score/model";
import { sections, type SectionBlock } from "../score/structure";
import { bandOps, type PartK } from "../band/cancion";
import type { BandStyle } from "../band/band";
import { roleOf } from "../band/band";

export type Fam = "batería" | "percusión" | "bajo" | "guitarra" | "teclado" | "cuerdas" | "vientos" | "otros";
export function famOf(tr: Track): Fam {
  const p = tr.playbackInfo.program; if (kindOf(tr) === "drums") return /percu|conga|bong|timbal|g[üu]iro|maraca|clave|latin/i.test(tr.name) ? "percusión" : "batería";
  return p >= 32 && p <= 39 ? "bajo" : p >= 24 && p <= 31 ? "guitarra" : p <= 23 || (p >= 80 && p <= 95) ? "teclado" : p >= 40 && p <= 55 ? "cuerdas" : p >= 56 && p <= 79 ? "vientos" : "otros";
}
export const ON = 0.05;
/** Lo que un instrumento tocaba en una sección antes de callarlo, para que regrese igual. */
export type Memory = Map<string, { v: number; evs: Ev[] }[]>;
const MEM = new Map<string, Memory>();
/** Lo callado se recuerda mientras la app siga abierta, por canción. */
export const memory = (id: string): Memory => { let m = MEM.get(id); if (!m) MEM.set(id, (m = new Map())); return m; };
const mk = (sc: Score, s: SectionBlock, t: number) => `${sc.tracks[t].name}|${s.name}|${s.b}|${s.e - s.b}`;
export type Toggle = { ops: Op[]; said: string } | { need: string };
export function toggle(sc: Score, d: Density, si: number, t: number, mem: Memory, style: BandStyle): Toggle {
  const s = d.secs[si], tr = sc.tracks[t], on = d.cells[si][t].on >= ON;
  if (on) { mem.set(mk(sc, s, t), voiceIdsIn(tr, s.b, s.e).map((v) => ({ v, evs: read(sc, t, s.b, s.e, v) })).filter((x) => x.evs.length)); return { ops: hush(sc, t, s), said: `«${tr.name}» calla en «${s.name}»` }; }
  const m = mem.get(mk(sc, s, t)); if (m?.length) return { ops: m.flatMap((x) => write(sc, t, s.b, lens(sc, s.b, s.e), x.evs, { v: x.v })), said: `«${tr.name}» regresa a «${s.name}»` };
  // De dónde sale lo que toca: primero de una sección del mismo papel, luego de la más parecida en tamaño.
  const role = roleOf(s.name), from = d.secs.map((x, i) => ({ x, i })).filter(({ i }) => i !== si && d.cells[i][t].on >= 0.12).sort((p, q) => +(roleOf(q.x.name) === role) - +(roleOf(p.x.name) === role) || Math.abs(p.x.e - p.x.b - (s.e - s.b)) - Math.abs(q.x.e - q.x.b - (s.e - s.b)));
  for (const { x } of from) { const o = bring(sc, t, x, s); if (o?.length) return { ops: o, said: `«${tr.name}» entra en «${s.name}» como en «${x.name}»` }; }
  const f = famOf(tr), part: PartK | null = f === "batería" ? "drums" : f === "bajo" ? "bass" : f === "guitarra" || f === "teclado" ? "comp" : null;
  if (part) { const o = fromBand(sc, t, part, s, style); if (o.length) return { ops: o, said: `«${tr.name}» entra en «${s.name}» con un ritmo de ${style.name.toLowerCase()}` }; }
  return { need: from.length ? `«${tr.name}» toca en secciones con otro compás. Escríbele algo aquí.` : `«${tr.name}» todavía no toca en ninguna parte. Escríbele algo primero.` };
}
/** Lo que tocaría la banda en esa sección, escrito en una pista que ya existe. */
function fromBand(sc: Score, t: number, part: PartK, s: SectionBlock, st: BandStyle): Op[] {
  const o = bandOps(sc, st, [part], [], { clave: "son", threeFirst: true }, s.b, s.e), L = lens(sc, s.b, s.e), evs: Ev[] = []; let at = 0, b = 0;
  for (const x of o) { if (x.k !== "setVoice") continue; let q = 0; for (const c of x.beats) { const T = (3840 / c.dur) * (c.dots === 1 ? 1.5 : c.dots === 2 ? 1.75 : 1) * (c.tup > 1 ? (c.tup === 3 ? 2 : 4) / c.tup : 1); if (c.notes.length) evs.push({ s: at + q, e: at + q + T, ns: c.notes.map((n) => ({ pitch: n.pitch, drum: n.drum, fx: n.fx })) }); q += T; } at += L[b++]; }
  return evs.length ? write(sc, t, s.b, L, evs, { track: { tuning: kindOf(sc.tracks[t]) === "tab" ? sc.tracks[t].staves[0].tuning : undefined } }) : [];
}

// ---------- copiar la forma ----------
export interface Shape { name: string; role: string; /** cuánto suena cada familia, 0–1 */ fam: Partial<Record<Fam, number>>; /** 0–1 */ energy: number; bars: number }
export function shapeOf(sc: Score): Shape[] {
  const d = density(sc); return d.secs.map((s, i) => { const fam: Shape["fam"] = {}; sc.tracks.forEach((tr, t) => { const f = famOf(tr); fam[f] = Math.max(fam[f] ?? 0, d.cells[i][t].on); }); const act = d.cells[i].filter((c) => c.on > 0.12), hits = act.reduce((a, c) => a + Math.min(1, c.hits / 2), 0); return { name: s.name, role: roleOf(s.name), fam, energy: sc.tracks.length ? Math.min(1, act.length / sc.tracks.length * 0.6 + (act.length ? hits / act.length : 0) * 0.4) : 0, bars: s.e - s.b + 1 }; });
}
export interface Change { sec: number; t: number; act: "entra" | "calla"; text: string }
export interface CopyPlan { pairs: { sec: number; like: number }[]; changes: Change[]; miss: string[] }
/** Qué cambiar para que tu canción respire como la otra: sección con sección del mismo papel, familia con familia. */
export function copyShape(sc: Score, ref: Shape[]): CopyPlan {
  const d = density(sc), mine = d.secs, seen = new Map<string, number>(), pairs: CopyPlan["pairs"] = [], changes: Change[] = [], miss = new Set<string>(); if (!ref.length) return { pairs, changes, miss: [] };
  mine.forEach((s, i) => { const r = roleOf(s.name), k = seen.get(r) ?? 0; seen.set(r, k + 1); const same = ref.map((x, j) => ({ x, j })).filter((y) => y.x.role === r), like = same.length ? same[Math.min(k, same.length - 1)].j : Math.round((i / Math.max(1, mine.length - 1)) * (ref.length - 1)); pairs.push({ sec: i, like }); const R = ref[like];
    sc.tracks.forEach((tr, t) => { const f = famOf(tr), want = R.fam[f]; if (want === undefined) return; const on = d.cells[i][t].on >= 0.12; if (on && want < ON) changes.push({ sec: i, t, act: "calla", text: `En «${R.name}» no hay ${f}.` }); if (!on && want > 0.3 && !sc.tracks.some((o, u) => u !== t && famOf(o) === f && d.cells[i][u].on >= 0.12)) changes.push({ sec: i, t, act: "entra", text: `En «${R.name}» sí suena ${f}.` }); });
    for (const [f, v] of Object.entries(R.fam)) if (v! > 0.3 && !sc.tracks.some((tr) => famOf(tr) === f)) miss.add(f); });
  return { pairs, changes, miss: [...miss] };
}
export { density, sections };
