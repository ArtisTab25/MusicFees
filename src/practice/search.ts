// Búsqueda en toda la biblioteca (mejora 7 del plan 2): canciones, hojas del Escenario, letras y acordes
// («todas las que usan Fa#m»). Cada canción deja un índice pequeño al guardarse; las hojas se leen de su texto.
import { parseChord } from "../modules/escenario/chart";

export interface IndexEntry { id: string; kind: "song" | "chart"; title: string; artist?: string; chords: string[]; words: string; sections: string[]; tracks: string[]; t: number; /** ficha para la biblioteca */ card?: import("../ui/portada").SongCard }
const KEY = "mf:index";

type Store = { get(k: string): string | null; set(k: string, v: string): void };
const ls: Store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin espacio */ } },
};
export function loadIndex(store: Store = ls): Record<string, IndexEntry> {
  try { return JSON.parse(store.get(KEY) || "{}") ?? {}; } catch { return {}; }
}
export function putIndex(e: IndexEntry, store: Store = ls) { const all = loadIndex(store); all[e.id] = e; store.set(KEY, JSON.stringify(all)); }
export function dropIndex(id: string, store: Store = ls) { const all = loadIndex(store); delete all[id]; store.set(KEY, JSON.stringify(all)); }

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Índice de un Score de alphaTab (sin importar alphaTab: solo se leen sus campos). */
export function indexScore(id: string, score: any, t = Date.now()): IndexEntry {
  const chords = new Set<string>(), words: string[] = [], sections: string[] = [];
  for (const mb of score.masterBars ?? []) if (mb.section?.text) sections.push(String(mb.section.text));
  for (const tr of score.tracks ?? []) for (const st of tr.staves ?? []) {
    const map = st.chords as Map<string, { name: string }> | undefined;
    for (const bar of st.bars ?? []) for (const v of bar.voices ?? []) for (const b of v.beats ?? []) {
      if (b.chordId && map?.get?.(b.chordId)?.name) chords.add(map.get(b.chordId)!.name);
      if (b.lyrics?.length) words.push(...b.lyrics.filter(Boolean));
      if (b.text) words.push(String(b.text));
    }
  }
  return {
    id, kind: "song", title: score.title || "Sin título", artist: score.artist || "", chords: [...chords],
    words: words.join(" ").replace(/\s+/g, " ").slice(0, 4000), sections: [...new Set(sections)], tracks: (score.tracks ?? []).map((x: any) => x.name), t,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** ¿Es un acorde? Empieza con mayúscula de nota (A–G o Do/Re/Mi/Fa/Sol/La/Si) y el lector lo entiende. */
function asChord(tok: string) {
  if (!/^(Do|Re|Mi|Fa(?!dd|ug)|Sol|La|Si|[A-G])/.test(tok)) return null;
  const c = parseChord(tok);
  return c ? `${c.root}:${c.type.k}` : null;
}

export interface Hit { e: IndexEntry; score: number; why: string[] }
/** Busca: cada palabra debe aparecer (título, artista, secciones, pistas, letra) o, si es acorde, entre sus acordes. */
export function search(entries: IndexEntry[], q: string): Hit[] {
  const toks = q.trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const out: Hit[] = [];
  for (const e of entries) {
    const keys = new Set(e.chords.map(asChord).filter(Boolean) as string[]);
    const hay = { t: fold(`${e.title} ${e.artist ?? ""}`), s: fold(e.sections.join(" ")), k: fold(e.tracks.join(" ")), w: fold(e.words) };
    let score = 0; const why: string[] = []; let all = true;
    for (const tok of toks) {
      const ck = asChord(tok);
      if (ck && keys.has(ck)) { score += 3; why.push(`usa ${tok}`); continue; }
      const f = fold(tok);
      if (hay.t.includes(f)) { score += 5; continue; }
      if (hay.s.includes(f)) { score += 2; why.push(`sección «${tok}»`); continue; }
      if (hay.k.includes(f)) { score += 2; why.push(`pista «${tok}»`); continue; }
      if (hay.w.includes(f)) { score += 1; why.push("en la letra"); continue; }
      all = false; break;
    }
    if (all) out.push({ e, score, why: [...new Set(why)] });
  }
  return out.sort((a, b) => b.score - a.score || b.e.t - a.e.t);
}
/** Un renglón de letra alrededor de la palabra buscada. */
export function snippet(words: string, q: string, span = 60): string {
  const f = fold(words), i = q.trim().split(/\s+/).map(fold).map((t) => f.indexOf(t)).find((x) => x >= 0) ?? -1;
  if (i < 0) return "";
  const a = Math.max(0, i - span / 2);
  return (a > 0 ? "…" : "") + words.slice(a, a + span).trim() + (a + span < words.length ? "…" : "");
}
