// De golpes a cifrado: un acorde nuevo empieza donde cambian las notas, no donde cambia el compás.
import type { Hit } from "./captura";
import { nameChord } from "../score/chordName";
import { pcName } from "../score/chords";

export function chordSpans(hs: Hit[], bpm: number, offset: number): { q: number; name: string }[] {
  const q = 60 / bpm, groups: { s: number; w: Map<number, number> }[] = [];
  const pcs = (ps: Iterable<number>) => new Set([...ps].map((p) => p % 12));
  for (const h of hs) {
    const g = groups[groups.length - 1], mine = pcs(h.ps);
    if (g) {
      // Las notas firmes del grupo: las que pesan al menos un tercio de la más larga.
      const top = Math.max(...g.w.values()), theirs = pcs([...g.w].filter(([, v]) => v > top * 0.34).map(([p]) => p));
      const both = [...mine].filter((x) => theirs.has(x)).length;
      const same = mine.size < 3 ? both >= mine.size / 2 : both / new Set([...mine, ...theirs]).size >= 0.6;
      if (same) { for (const p of h.ps) g.w.set(p, (g.w.get(p) ?? 0) + (h.e - h.s)); continue; }
      if (mine.size < 3 && h.e - h.s < q) continue; // adorno entre acordes
    }
    groups.push({ s: h.s, w: new Map(h.ps.map((p) => [p, h.e - h.s])) });
  }
  const out: { q: number; name: string }[] = [];
  for (const g of groups) {
    const top = Math.max(...g.w.values()); let list = [...g.w].filter(([, v]) => v > top * 0.25).map(([p]) => p).sort((a, b) => a - b);
    let n = nameChord(list, 1)[0];
    // Si sobra una nota y no hay nombre, se quita la que menos sonó.
    while (!n && list.length > 2) { const weak = list.reduce((m, p) => (g.w.get(p)! < g.w.get(m)! ? p : m), list[0]); list = list.filter((p) => p !== weak); n = nameChord(list, 1)[0]; }
    if (!n) continue;
    const name = pcName(n.root) + n.type.k + (n.bass != null ? `/${pcName(n.bass)}` : ""), at = Math.max(0, Math.round((g.s - offset) / q));
    const last = out[out.length - 1];
    if (last?.name === name) continue;
    if (last && at <= last.q) { if (list.length >= 3) last.name = name; continue; }
    out.push({ q: at, name });
  }
  return out;
}
