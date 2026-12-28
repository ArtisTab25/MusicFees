// Leer y escribir notas como sucesos con inicio y fin (960 = una negra), sin perder acordes, letra de compás ni efectos.
// Lo comparten todas las herramientas de «Desarrollar» y «Arreglar».
import type * as at from "@coderline/alphatab";
import { beatToClip, kindOf, tupRatio, voiceAt, voiceIds, type ClipBeat, type ClipNote, type Op } from "../score/model";
import { fretEvents } from "../transcribe/fretting";
import { figures, writeBars } from "../compose/captura";
import { parseChord } from "../modules/escenario/chart";
import { writtenChords } from "../modules/escenario/live";

export type Score = at.model.Score;
export type Track = at.model.Track;
export type Key = { pc: number; minor: boolean };
export interface Ev { s: number; e: number; ns: ClipNote[]; dyn?: number }
/** Nota de una sola línea. */
export interface N { s: number; e: number; p: number; dyn?: number }
export const mod = (n: number) => ((n % 12) + 12) % 12;
export const barLen = (sc: Score, b: number) => { const m = sc.masterBars[Math.min(b, sc.masterBars.length - 1)]; return (m.timeSignatureNumerator * 3840) / m.timeSignatureDenominator; };
export const lens = (sc: Score, a: number, z: number) => Array.from({ length: z - a + 1 }, (_, i) => barLen(sc, a + i));
export const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Sucesos de una voz entre dos compases, contados desde el inicio de `a`. Las ligadas se unen. */
export function read(sc: Score, t: number, a: number, z: number, v = 0): Ev[] {
  const tr = sc.tracks[t], out: Ev[] = []; let base = 0;
  for (let b = a; b <= z; b++) {
    for (const bt of voiceAt(tr, b, v)?.beats ?? []) {
      if (!bt.notes.length) continue;
      const s = base + bt.playbackStart, e = s + bt.playbackDuration, last = out[out.length - 1];
      if (bt.notes.every((n) => n.isTieDestination) && last && Math.abs(last.e - s) < 5) { last.e = e; continue; }
      const c = beatToClip(tr, bt); out.push({ s, e, dyn: c.dyn, ns: c.notes.map((n) => ({ ...n, fx: n.fx.filter((f) => f !== "tie") })) });
    }
    base += barLen(sc, b);
  }
  return out;
}
/** La línea de arriba: lo que se canta. */
export const line = (evs: Ev[]): N[] => evs.map((x) => ({ s: x.s, e: x.e, dyn: x.dyn, p: Math.max(...x.ns.map((n) => n.pitch ?? -1)) })).filter((n) => n.p >= 0);
/** Todas las voces de una pista (las dos manos del piano), juntas por ataque. */
export function readAll(sc: Score, t: number, a: number, z: number): Ev[] {
  const vs = new Set<number>(), by = new Map<number, Ev>(); for (let b = a; b <= z; b++) for (const v of voiceIds(sc.tracks[t], b)) vs.add(v);
  for (const v of vs) for (const x of read(sc, t, a, z, v)) { const k = Math.round(x.s), h = by.get(k); if (!h) by.set(k, { ...x, s: k, ns: [...x.ns] }); else { h.e = Math.max(h.e, x.e); for (const n of x.ns) if (!h.ns.some((y) => (n.pitch != null ? y.pitch === n.pitch : y.drum === n.drum))) h.ns.push(n); } }
  return [...by.values()].sort((x, y) => x.s - y.s);
}
/** Grupos que estas herramientas no saben reescribir: septillos y demás, y quintillos que pasan de un tiempo a otro. */
export const oddTuplet = (sc: Score, t: number, a: number, z: number) => { for (let b = a; b <= z; b++) for (const v of voiceIds(sc.tracks[t], b)) if (voiceAt(sc.tracks[t], b, v)?.beats.some((x) => x.hasTuplet && ![3, 6].includes(x.tupletNumerator) && !(x.tupletNumerator === 5 && x.tupletDenominator === 4 && (x.playbackStart % 960) + x.playbackDuration <= 961))) return true; return false; };

/** Textos y acordes de la voz 1, con su lugar: se vuelven a poner al reescribirla. */
function texts(sc: Score, t: number, b: number): { at: number; text: string }[] {
  const tr = sc.tracks[t], st = tr?.staves[0], out: { at: number; text: string }[] = [];
  for (const bt of voiceAt(tr, b, 0)?.beats ?? []) { const x = (bt.chordId && st.chords?.get(bt.chordId)?.name) || bt.text; if (x) out.push({ at: bt.playbackStart, text: x }); }
  return out;
}
const ticksOf = (c: ClipBeat) => { let t = 3840 / c.dur; t *= c.dots === 1 ? 1.5 : c.dots === 2 ? 1.75 : 1; return t * tupRatio(c); };
/** Pone cada texto en su lugar; si ahí no empieza nada, parte la figura (ligada si suena). */
export function withTexts(beats: ClipBeat[], tx: { at: number; text: string }[]): ClipBeat[] {
  let out = beats.map((b) => ({ ...b, text: null as string | null, ch: undefined, ly: undefined }));
  for (const x of tx) {
    let p = 0;
    for (let i = 0; i < out.length; i++) {
      const L = ticksOf(out[i]);
      if (x.at < p + L - 5 || i === out.length - 1) {
        const off = Math.round(x.at - p);
        if (off > 5 && !out[i].tup && off % 120 === 0) {
          const cut = (a: number, z: number) => figures(a, z, 0, () => false).map((f) => ({ ...out[i], dur: f.dur, dots: f.dots, tup: 0, text: null as string | null })), A = cut(p, p + off), B = cut(p + off, p + L);
          const parts = [...A, ...B].map((c, k) => ({ ...c, notes: k ? c.notes.map((n) => ({ ...n, fx: [...n.fx.filter((f) => f !== "tie" && f !== "accent"), "tie" as const] })) : c.notes }));
          if (Math.abs(parts.reduce((s, c) => s + ticksOf(c), 0) - L) < 5) { parts[0].text = out[i].text; parts[A.length].text = x.text; out = [...out.slice(0, i), ...parts, ...out.slice(i + 1)]; break; }
        }
        out[i].text = out[i].text && out[i].text !== x.text ? out[i].text : x.text; break;
      }
      p += L;
    }
  }
  return out;
}
/** Reescribe una voz completa con estos sucesos. En cuerdas, lo que no trae posición se digita solo. */
export function write(sc: Score, t: number, a: number, L: number[], evs: Ev[], o: { v?: number; track?: { tuning?: number[]; maxFret?: number }; keep?: boolean } = {}): Op[] {
  const total = sum(L), tr = sc.tracks[t], tuning = o.track ? o.track.tuning : tr && kindOf(tr) === "tab" ? tr.staves[0].tuning.map((x) => x + (tr.staves[0].capo || 0)) : undefined;
  let l = evs.filter((x) => x.s < total - 60 && x.e > x.s && x.ns.length).map((x) => ({ ...x, s: Math.round(x.s), e: Math.min(Math.round(x.e), total) })).sort((x, y) => x.s - y.s);
  l = l.filter((x, i) => { const n = l[i + 1]; if (n && n.s === x.s) { n.ns = [...n.ns, ...x.ns]; n.e = Math.max(n.e, x.e); return false; } if (n && x.e > n.s) x.e = n.s; return x.e - x.s >= 100; });
  if (tuning?.length && l.some((x) => x.ns.some((n) => n.str == null && n.pitch != null))) {
    const cap = tr?.staves[0].capo || 0, pl = fretEvents(l.map((x) => x.ns.map((n) => n.pitch).filter((p): p is number => p != null)), tuning, o.track?.maxFret ?? 17).placed;
    l.forEach((x, i) => { if (!x.ns.every((n) => n.str != null)) x.ns = pl[i].map((q) => ({ pitch: q.pitch - (o.track ? 0 : cap), str: q.str, fret: q.fret, fx: x.ns.find((n) => n.pitch === q.pitch)?.fx ?? x.ns[0]?.fx ?? [] })); });
  }
  const div: number[] = []; for (const x of l) for (const p of [x.s, x.e]) { const k = Math.floor(p / 960), r = p - k * 960; if (r && r % 120) { if (r % 160 === 0) div[k] = 3; else if (r % 192 === 0) div[k] = 5; } }
  // Un quintillo corrido media negra ya no cae en ninguna figura: se acerca a la más próxima para que el compás cuadre.
  if (div.includes(5) || l.some((x) => [x.s, x.e].some((p) => p % 120 && p % 160 && (p % 960) % 192))) {
    const near = (p: number) => { const k = Math.floor(p / 960), r = p - k * 960, u = div[k] === 5 ? 192 : div[k] === 3 ? 160 : 120; return k * 960 + Math.round(r / u) * u; };
    l = l.map((x) => ({ ...x, s: near(x.s), e: near(x.e) })).filter((x) => x.e - x.s >= 100);
  }
  const { bars } = writeBars({ hits: l.map((x) => ({ s: x.s, e: x.e, ps: [], a: 1, doubt: false })), div: Array.from({ length: Math.ceil(total / 960) + 1 }, (_, i) => div[i] ?? 4) }, { bars: L, min: L.length, max: L.length, notes: (_, i) => l[i].ns, dyn: l.map((x) => ({ dyn: x.dyn ?? 5, accent: false })) });
  return bars.map((beats, i) => ({ k: "setVoice", t, b: a + i, v: o.v ?? 0, beats: o.keep === false || o.v || !tr ? beats : withTexts(beats, a + i < sc.masterBars.length ? texts(sc, t, a + i) : []) }) as Op);
}
export const toEv = (l: N[]): Ev[] => l.map((n) => ({ s: n.s, e: n.e, dyn: n.dyn, ns: [{ pitch: n.p, fx: [] }] }));

/** Acorde que suena en cada momento, en sucesos contados desde el compás `a` (arrastra el anterior). */
export interface Span { s: number; e: number; name: string; pcs: number[]; root: number; bass: number }
export function spans(sc: Score, a: number, z: number): Span[] {
  const w = writtenChords(sc), out: Span[] = []; let carry: string | null = null, p = 0;
  for (const [b, l] of [...w].sort((x, y) => x[0] - y[0])) if (b < a && l.length) carry = l[l.length - 1].name;
  const push = (s: number, e: number, name: string) => { const c = parseChord(name); if (!c || e <= s) return; const last = out[out.length - 1]; if (last && last.name === name && last.e === s) { last.e = e; return; } out.push({ s, e, name, pcs: [...new Set(c.type.iv.map((i) => mod(c.root + i)))], root: c.root, bass: mod(c.bass ?? c.root) }); };
  for (let b = a; b <= z; b++) { const L = barLen(sc, b), l = (b < sc.masterBars.length ? w.get(b) ?? [] : []).map((x) => ({ at: x.q * 960, name: x.name })); if (carry && (l[0]?.at ?? L) > 5) push(p, p + (l[0]?.at ?? L), carry); l.forEach((x, i) => { push(p + (i ? x.at : l[0].at < 6 ? 0 : x.at), p + (l[i + 1]?.at ?? L), x.name); carry = x.name; }); p += L; }
  return out;
}
export const spanAt = (l: Span[], t: number) => l.find((x) => t >= x.s - 1 && t < x.e - 1) ?? null;

// ---------- grados de la escala ----------
const scale = (k: Key) => (k.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]);
/** Altura → escalón de la escala (contando octavas) y su alteración. */
export function degree(p: number, k: Key): { d: number; alt: number } { const r = p - k.pc, o = Math.floor(r / 12), x = r - o * 12, sc = scale(k); let i = 6; while (sc[i] > x) i--; return { d: o * 7 + i, alt: x - sc[i] }; }
export function pitchOf(d: number, k: Key, alt = 0): number { const o = Math.floor(d / 7); return k.pc + o * 12 + scale(k)[d - o * 7] + alt; }

/** Alcance cómodo de cada instrumento; en cuerdas con traste sale de su afinación. */
const REACH: Record<string, [number, number]> = { violin: [55, 88], viola: [48, 79], cello: [36, 69], trumpet: [55, 82], trumpet_mute: [55, 82], trombone: [40, 70], tuba: [28, 58], horn: [41, 74], sax_alto: [49, 80], sax_tenor: [44, 75], sax_bari: [36, 68], clarinet: [50, 86], flute: [60, 93], panflute: [60, 88], harmonica: [60, 91], voice: [57, 77], choir: [48, 79], accordion: [53, 89], piano: [33, 96], marimba: [45, 96], vibes: [53, 89], harp: [36, 96], contrabass: [28, 60], piccolo: [74, 102], recorder: [72, 96], sax_sop: [56, 87], xylophone: [65, 108], glock: [79, 108], oboe: [58, 86], english_horn: [52, 79], bassoon: [34, 67], charcheta: [45, 74], sousaphone: [28, 55], accordion_btn: [53, 89], melodica: [53, 84] };
const PROGRAM: Record<number, string> = { 40: "violin", 41: "viola", 42: "cello", 56: "trumpet", 57: "trombone", 58: "tuba", 59: "trumpet_mute", 60: "horn", 65: "sax_alto", 66: "sax_tenor", 67: "sax_bari", 71: "clarinet", 73: "flute", 75: "panflute", 22: "harmonica", 53: "voice", 52: "choir", 21: "accordion", 43: "contrabass", 64: "sax_sop", 72: "piccolo", 74: "recorder", 13: "xylophone", 9: "glock", 68: "oboe", 69: "english_horn", 70: "bassoon" };
export const reachOf = (id: string): [number, number] => REACH[id] ?? [36, 96];
export function reachTrack(tr: Track): [number, number] { if (kindOf(tr) === "tab") { const t = tr.staves[0].tuning, c = tr.staves[0].capo || 0; return [Math.min(...t) + c, Math.max(...t) + 15]; } return reachOf(PROGRAM[tr.playbackInfo.program] ?? ""); }
/** Mueve la frase entera por octavas para que quepa; lo poco que aún sobre se dobla solo. */
export function fit(l: N[], [lo, hi]: [number, number], near?: number): N[] {
  if (!l.length) return l; const out = (k: number) => l.filter((n) => n.p + k < lo || n.p + k > hi).length, mid = sum(l.map((n) => n.p)) / l.length, goal = near ?? Math.max(lo + 5, Math.min(hi - 5, mid));
  const k = [0, 12, -12, 24, -24, 36, -36].reduce((a, b) => { const d = out(b) - out(a); return d < 0 || (d === 0 && Math.abs(mid + b - goal) < Math.abs(mid + a - goal) - 0.01) ? b : a; }, 0);
  return l.map((n) => { let p = n.p + k; while (p < lo) p += 12; while (p > hi) p -= 12; return { ...n, p }; });
}
/** Acomoda al acorde las notas largas o en tiempo que chocan (medio tono arriba de una nota del acorde o fuera del tono). */
export function settle(l: N[], sp: Span[], k: Key): N[] {
  const sc = new Set(scale(k).map((x) => mod(x + k.pc)));
  return l.map((n, i) => { const c = spanAt(sp, n.s), strong = n.s % 960 < 5, long = n.e - n.s >= 960; if (!c || (!strong && !long) || c.pcs.includes(mod(n.p))) return n; if (!long && !c.pcs.includes(mod(n.p - 1)) && sc.has(mod(n.p))) return n; const from = l[i - 1]?.p ?? n.p, p = [n.p - 1, n.p + 1, n.p - 2, n.p + 2, n.p - 3, n.p + 3].filter((x) => c.pcs.includes(mod(x))).sort((x, y) => Math.abs(x - n.p) - Math.abs(y - n.p) || Math.abs(x - from) - Math.abs(y - from))[0]; return p == null ? n : { ...n, p }; });
}
export const used = (sc: Score, t: number, a: number, z: number) => { let n = 0; for (let b = a; b <= Math.min(z, sc.masterBars.length - 1); b++) if (voiceAt(sc.tracks[t], b, 0)?.beats.some((x) => x.notes.length)) n++; return n; };
