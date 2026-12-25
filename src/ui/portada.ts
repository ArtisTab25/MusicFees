// Ficha de cada canción: tono, tempo, duración, qué le falta, y una portada que sale de su propia música.
// `cardOf` es puro (lee la canción); la ficha se guarda en el índice de la biblioteca cada vez que se guarda.
import { keyOfHum } from "../compose/hum";

export interface SongCard { key: string; bpm: number; secs: number; bars: number; /** contorno de la melodía, 0–9 por tramo; «-» = silencio */ line: string; parts: number; miss: string[] }
const PC = ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"];
export const N = 32;

/* eslint-disable @typescript-eslint/no-explicit-any */
export function cardOf(score: any): SongCard {
  const mbs: any[] = score.masterBars ?? [], tracks: any[] = score.tracks ?? [], notes: { midi: number; d: number }[] = [], slots: number[][] = Array.from({ length: N }, () => []); let filled = 0, words = 0, chords = 0; const has = new Set<number>();
  let best: any = null, most = 0;
  for (const tr of tracks) {
    const drums = (tr.staves ?? []).some((s: any) => s.isPercussion); let n = 0;
    for (const st of tr.staves ?? []) for (const bar of st.bars ?? []) for (const v of bar.voices ?? []) for (const b of v.beats ?? []) { if (b.lyrics?.some(Boolean)) words++; if (b.chordId) chords++; if (b.notes?.length) { has.add(bar.index); n++; if (!drums && notes.length < 4000) for (const x of b.notes) notes.push({ midi: x.realValue, d: 4 / (b.duration > 0 ? b.duration : 1) }); } }
    if (!drums && n > most) { most = n; best = tr; }
  }
  filled = has.size;
  if (best) for (const bar of best.staves[0].bars) for (const b of bar.voices[0]?.beats ?? []) if (b.notes?.length) { const len = Math.max(1, mbs.length), i = Math.min(N - 1, Math.floor(((bar.index + b.index / Math.max(1, bar.voices[0].beats.length)) / len) * N)); slots[i].push(Math.max(...b.notes.map((x: any) => x.realValue))); }
  const ps = slots.map((s) => (s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN)), ok = ps.filter((x) => !Number.isNaN(x)), lo = Math.min(...ok), hi = Math.max(...ok);
  const line = ps.map((p) => (Number.isNaN(p) ? "-" : String(hi > lo ? Math.round(((p - lo) / (hi - lo)) * 9) : 5))).join("");
  let bpm = score.tempo || 120, secs = 0; const first = mbs[0]?.tempoAutomations?.[0]?.value ?? bpm; bpm = first;
  for (const mb of mbs) { const t = mb.tempoAutomations ?? []; if (t.length) bpm = t[t.length - 1].value; secs += ((mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator) * (60 / Math.max(20, bpm)); }
  const k = notes.length >= 8 ? keyOfHum(notes) : null, sect = mbs.filter((m) => m.section).length, miss: string[] = [];
  if (!filled) miss.push("notas"); else if (filled < mbs.length * 0.6) miss.push(`${mbs.length - filled} compases vacíos`);
  if (sect < 2) miss.push("secciones"); if (!chords) miss.push("acordes"); if (!words) miss.push("letra"); if (tracks.length < 2) miss.push("más instrumentos");
  return { key: k ? `${PC[k.pc]} ${k.minor ? "menor" : "mayor"}` : "", bpm: Math.round(first), secs: Math.round(secs), bars: mbs.length, line, parts: tracks.length, miss };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
/** Colores de Atril: fondo, figura y detalle. */
const PAL = [["#4b2e23", "#e3b765", "#f1e9df"], ["#24402f", "#cfe3b4", "#d9a441"], ["#5a2a2a", "#f0b9a0", "#f1e9df"], ["#2f3c40", "#c9d6cf", "#e07a5f"], ["#6a4a1f", "#f6deab", "#2a2320"], ["#3d2f45", "#dcc3dd", "#d9a441"]];
export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0; };
/** Dibujo de la portada (SVG): el contorno de su melodía; sin notas todavía, solo el papel pautado. */
export function coverSvg(title: string, line = ""): string {
  const s = hash(title.trim().toLowerCase() || "x"), [bg, fg, dot] = PAL[s % PAL.length], form = (s >>> 4) % 3, vals = [...(line || "")].map((c) => (c === "-" ? -1 : Number(c))), W = 96; let art = "";
  if (!vals.some((v) => v >= 0)) for (let i = 0; i < 5; i++) art += `<path d="M10 ${32 + i * 8}H86" stroke="${fg}" stroke-width="1.5" opacity=".55"/>`;
  else if (form === 0) vals.forEach((v, i) => { if (v >= 0) { const h = 10 + v * 6; art += `<rect x="${8 + (i * 80) / vals.length}" y="${50 - h / 2}" width="${(80 / vals.length) * 0.62}" height="${h}" rx="1" fill="${i % 8 ? fg : dot}"/>`; } });
  else if (form === 1) { let d = "", up = true; vals.forEach((v, i) => { if (v < 0) { up = true; return; } d += `${up ? "M" : "L"}${(8 + (i * 80) / (vals.length - 1)).toFixed(1)} ${(78 - v * 6).toFixed(1)}`; up = false; }); art = `<path d="${d}" fill="none" stroke="${fg}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`; vals.forEach((v, i) => { if (v >= 0 && i % 8 === 0) art += `<circle cx="${8 + (i * 80) / (vals.length - 1)}" cy="${78 - v * 6}" r="4.2" fill="${dot}"/>`; }); }
  else vals.forEach((v, i) => { if (v >= 0) { const a = (i / vals.length) * Math.PI * 2 - Math.PI / 2, r0 = 15, r1 = 20 + v * 2.4; art += `<path d="M${(48 + Math.cos(a) * r0).toFixed(1)} ${(48 + Math.sin(a) * r0).toFixed(1)}L${(48 + Math.cos(a) * r1).toFixed(1)} ${(48 + Math.sin(a) * r1).toFixed(1)}" stroke="${i % 8 ? fg : dot}" stroke-width="3.4" stroke-linecap="round"/>`; } });
  return `<svg viewBox="0 0 ${W} ${W}" aria-hidden="true" focusable="false"><rect width="${W}" height="${W}" fill="${bg}"/>${art}</svg>`;
}
export type Order = "fecha" | "titulo" | "tono" | "tempo" | "duracion" | "falta";
export const ORDERS: [Order, string][] = [["fecha", "Lo más reciente"], ["titulo", "Título"], ["tono", "Tono"], ["tempo", "Tempo"], ["duracion", "Duración"], ["falta", "Le falta menos"]];
/** Ordena; las canciones sin ficha todavía van al final. */
export function sortBy<X>(list: X[], by: Order, get: (x: X) => { title: string; at: number; card?: SongCard | null }): X[] {
  const v = (x: X): string | number | null => { const g = get(x), c = g.card; return by === "fecha" ? -g.at : by === "titulo" ? g.title.toLocaleLowerCase("es") : !c ? null : by === "tono" ? c.key || null : by === "tempo" ? c.bpm : by === "duracion" ? c.secs : c.miss.length; };
  return list.map((x, i) => ({ x, i, k: v(x) })).sort((a, b) => (a.k === null || b.k === null ? Number(a.k === null) - Number(b.k === null) : typeof a.k === "string" ? a.k.localeCompare(b.k as string, "es") : a.k - (b.k as number)) || a.i - b.i).map((y) => y.x);
}
