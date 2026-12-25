// Banco de versos: guardas renglones sueltos y la app te ofrece los que caben por medida y por rima.
import { lastWord, meter, rhymeKey } from "../compose/letra";

export interface Verse { id: string; text: string; at: number; /** en qué canción se usó */ used?: string }
const KEY = "mf:versos", MAX = 2000;
const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 200);
export function loadVerses(): Verse[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? l.filter((v) => v && typeof v.id === "string" && typeof v.text === "string") : []; } catch { return []; } }
export function saveVerses(l: Verse[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); return true; } catch { return false; } }
/** Agrega los renglones que no estén ya. */
export function addVerses(l: Verse[], text: string, now = Date.now()): { list: Verse[]; added: number } {
  const have = new Set(l.map((v) => v.text.toLowerCase())), nw: Verse[] = []; for (const r of text.split("\n")) { const t = clean(r); if (!t || /^\[.*\]$/.test(t) || have.has(t.toLowerCase())) continue; have.add(t.toLowerCase()); nw.push({ id: `${now.toString(36)}${nw.length}${Math.random().toString(36).slice(2, 6)}`, text: t, at: now }); } return { list: [...nw, ...l], added: nw.length };
}
export interface Fit { v: Verse; n: number; rhyme: "consonante" | "asonante" | ""; diff: number }
/** Versos que caben después de los que ya hay: misma medida (una sílaba de margen) y, si se puede, que rimen. */
export function versesFor(l: Verse[], o: { count: number; rhymeWith: string; not?: string[] }): Fit[] {
  const w = lastWord(o.rhymeWith), k = w ? rhymeKey(w) : null, no = new Set((o.not ?? []).map((x) => clean(x).toLowerCase()));
  return l.filter((v) => !no.has(v.text.toLowerCase())).map((v): Fit => { const n = meter(v.text).count, x = lastWord(v.text), r = x ? rhymeKey(x) : null; return { v, n, diff: n - o.count, rhyme: !k || !r || x === w ? "" : r.cons === k.cons ? "consonante" : r.ason === k.ason ? "asonante" : "" }; }).filter((f) => Math.abs(f.diff) <= 1 && (!k || f.rhyme || !f.diff)).sort((a, b) => (b.rhyme === "consonante" ? 2 : b.rhyme ? 1 : 0) - (a.rhyme === "consonante" ? 2 : a.rhyme ? 1 : 0) || Math.abs(a.diff) - Math.abs(b.diff) || b.v.at - a.v.at);
}
