// Análisis vivo (F8): la tonalidad, los acordes y los choques salen de la partitura como está en este momento, no de una
// foto guardada. Se recalcula solo cuando la canción cambió.
import type * as at from "@coderline/alphatab";
import { kindOf, stringPitch, type Op } from "../score/model";
import { groupsAt, pulsesOf } from "../score/metrica";
import { detectKey } from "../transcribe/harmony";
import { analyzeScore } from "../transcribe/symbolic";
import { fretEvents } from "../transcribe/fretting";
import { parseChart, parseChord, playOrder } from "../modules/escenario/chart";
import { writtenChords } from "../modules/escenario/live";
import { movesOf, relOf, type Key, type Rel } from "./armonia";

type Score = at.model.Score;
const mod = (n: number) => ((n % 12) + 12) % 12;
export interface At { b: number; q: number; name: string }
export interface Live { key: Key; conf: number; chords: At[]; /** los acordes están escritos; si no, se dedujeron de las notas */ written: boolean; moves: ReturnType<typeof movesOf> }
let memo: { sc: Score; rev: number; forced: string; v: Live } | null = null;
const hist = (sc: Score, a: number, z: number, chords: At[]) => {
  const h = new Array(12).fill(0);
  for (const tr of sc.tracks) if (kindOf(tr) !== "drums") for (const st of tr.staves) for (let b = a; b <= z; b++) for (const v of st.bars[b]?.voices ?? []) for (const bt of v.beats) for (const n of bt.notes) h[mod(n.realValue)] += bt.playbackDuration / 960;
  // Los acordes escritos dicen el tono aunque aún no haya notas.
  for (const c of chords) if (c.b >= a && c.b <= z) { const p = parseChord(c.name); p?.type.iv.slice(0, 4).forEach((iv, i) => { h[mod(p.root + iv)] += i ? 0.8 : 1.4; }); }
  return h;
};
export function live(sc: Score, rev: number, forced: Key | null = null): Live {
  const f = JSON.stringify(forced); if (memo && memo.sc === sc && memo.rev === rev && memo.forced === f) return memo.v;
  const w = writtenChords(sc); let chords: At[] = [...w].sort((a, b) => a[0] - b[0]).flatMap(([b, l]) => l.map((x) => ({ b, q: x.q, name: x.name }))); const written = chords.length > 0;
  if (!written) { const a = analyzeScore(sc); chords = a.chords.filter((c) => c.root >= 0).map((c) => { const b = Math.floor(c.b0 / a.meter), g = groupsAt(sc, Math.min(b, sc.masterBars.length - 1)), p = pulsesOf(g.groups, g.den), i = c.b0 % a.meter; return { b, q: p.length === a.meter ? p[i].at : (i * g.num * 4) / g.den / a.meter, name: c.name }; }).filter((c) => c.b < sc.masterBars.length); }
  const h = hist(sc, 0, sc.masterBars.length - 1, chords), k = detectKey(h), empty = !h.some(Boolean), last = chords[chords.length - 1], first = chords[0];
  let key: Key = forced ?? { pc: k.tonic, minor: k.mode === "minor" };
  if (!forced && empty) { const bar = sc.tracks[0]?.staves[0]?.bars[0], ks = Number(bar?.keySignature) || 0, mi = Number(bar?.keySignatureType) === 1; key = { pc: mod(ks * 7 + (mi ? 9 : 0)), minor: mi }; }
  // Relativo mayor o menor: decide dónde empieza y termina.
  if (!forced && chords.length > 1 && first && last) { const rel: Key = key.minor ? { pc: mod(key.pc + 3), minor: false } : { pc: mod(key.pc + 9), minor: true }, home = (x: Key) => [first, last].filter((c) => { const r = relOf(c.name, x); return r?.iv === 0 && r.q === (x.minor ? "m" : "M"); }).length; if (home(rel) > home(key)) key = rel; }
  const v: Live = { key, conf: forced ? 1 : k.conf, chords, written, moves: movesOf([chords.map((c) => relOf(c.name, key)).filter((x): x is Rel => !!x)]) };
  memo = { sc, rev, forced: f, v }; return v;
}
/** Tono que se siente alrededor de un compás; solo se aparta del general si de verdad moduló. */
export function keyNear(sc: Score, l: Live, b: number): Key {
  const near = l.chords.filter((c) => Math.abs(c.b - b) <= 4), out = near.filter((c) => { const r = relOf(c.name, l.key); return !r || !(l.key.minor ? ["0m", "3M", "5m", "7M", "7m", "8M", "10M", "2d"] : ["0M", "2m", "4m", "5M", "7M", "9m", "11d"]).includes(`${r.iv}${r.q}`); }).length;
  if (near.length < 4 || out / near.length < 0.5) return l.key;
  const k = detectKey(hist(sc, Math.max(0, b - 4), Math.min(sc.masterBars.length - 1, b + 4), near)); return k.conf > 0.35 ? { pc: k.tonic, minor: k.mode === "minor" } : l.key;
}
/** Acorde que suena en un punto, el anterior y el siguiente distintos. */
export function around(l: Live, b: number, q = 0): { now: At | null; prev: At | null; next: At | null; before: At | null } {
  let i = -1; l.chords.forEach((c, k) => { if (c.b < b || (c.b === b && c.q <= q + 0.01)) i = k; });
  const now = l.chords[i] ?? null; let p = i - 1; while (p >= 0 && l.chords[p].name === now?.name) p--; let n = i + 1; while (n < l.chords.length && l.chords[n].name === now?.name) n++;
  return { now, prev: l.chords[p] ?? null, next: l.chords[n] ?? null, before: l.chords[p - 1] ?? null };
}
/** Peso de cada nota en un compás (sin bajo ni batería): lo que la armonía tiene que respetar. null si no hay. */
export function melodyAt(sc: Score, b: number): number[] | null {
  const w = new Array(12).fill(0); let any = false;
  for (const tr of sc.tracks) { if (kindOf(tr) === "drums" || (tr.playbackInfo.program >= 32 && tr.playbackInfo.program < 40)) continue; for (const v of tr.staves[0].bars[b]?.voices ?? []) for (const bt of v.beats) if (bt.notes.length) { const n = bt.notes.reduce((a, x) => (x.realValue > a.realValue ? x : a)); w[mod(n.realValue)] += (bt.playbackDuration / 960) * (bt.playbackStart % 960 === 0 ? 1.4 : 1); any = true; } }
  return any ? w : null;
}
/** Cómo te mueves tú: de qué acorde a cuál en tus hojas en vivo. */
export function styleOf(texts: string[]): ReturnType<typeof movesOf> {
  const seqs: Rel[][] = [];
  for (const t of texts.slice(0, 200)) try { const names = playOrder(parseChart(t)).flatMap((b) => b.chords.map((c) => c.name)).slice(0, 400); if (names.length < 4) continue; const h = new Array(12).fill(0); for (const n of names) { const p = parseChord(n); p?.type.iv.slice(0, 4).forEach((iv, i) => { h[mod(p.root + iv)] += i ? 0.8 : 1.4; }); } const k = detectKey(h), key = { pc: k.tonic, minor: k.mode === "minor" }; seqs.push(names.map((n) => relOf(n, key)).filter((x): x is Rel => !!x)); } catch { /* hoja que no se entiende */ }
  return movesOf(seqs);
}

// ---------------------------------------------------------------- revisor (función 10)
export interface Issue { kind: "choque" | "cruce" | "mano" | "rango"; t: number; b: number; v: number; i: number; text: string; fix: { label: string; ops: Op[] } | null; weight: number }
/** Rango cómodo de instrumentos que no pueden pasarse (programa General MIDI). */
const RANGE: Record<number, [number, number, string]> = { 40: [55, 103, "violín"], 41: [48, 91, "viola"], 42: [36, 84, "chelo"], 56: [52, 86, "trompeta"], 57: [34, 77, "trombón"], 64: [56, 88, "sax soprano"], 65: [49, 81, "sax alto"], 66: [44, 76, "sax tenor"], 67: [36, 69, "sax barítono"], 71: [50, 94, "clarinete"], 73: [59, 98, "flauta"] };
const say = (m: number) => ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"][mod(m)];
/** Mueve una nota a otra altura sin tocar lo demás del compás. */
function moveNote(sc: Score, at0: { t: number; b: number; v: number; i: number }, str: number, from: number, to: number): Op[] {
  const tr = sc.tracks[at0.t]; if (kindOf(tr) !== "tab") return [{ k: "pitch", ...at0, pitch: from, on: false } as Op, { k: "pitch", ...at0, pitch: to, on: true } as Op];
  const used = new Set((tr.staves[0].bars[at0.b].voices[at0.v].beats[at0.i].notes).map((n) => n.string)), n = tr.staves[0].tuning.length, nt = tr.staves[0].bars[at0.b].voices[at0.v].beats[at0.i].notes.find((x) => x.string === str), here = (nt?.fret ?? 0) + to - from;
  if (here >= 0 && here <= 24) return [{ k: "fret", ...at0, str, fret: here } as Op];
  for (let s = 1; s <= n; s++) { const f = here + stringPitch(tr, str) - stringPitch(tr, s); if (!used.has(s) && f >= 0 && f <= 20) return [{ k: "delNote", ...at0, str } as Op, { k: "fret", ...at0, str: s, fret: f } as Op]; }
  return [];
}
export function review(sc: Score, l: Live): Issue[] {
  const out: Issue[] = [], pitched = sc.tracks.filter((t) => kindOf(t) !== "drums"), chordAt = (b: number, q: number) => around(l, b, q).now;
  for (const tr of pitched) {
    const rg = RANGE[tr.playbackInfo.program], tab = kindOf(tr) === "tab";
    for (let b = 0; b < sc.masterBars.length; b++) { const g = groupsAt(sc, b), beatsQ = pulsesOf(g.groups, g.den).map((p) => p.at); tr.staves[0].bars[b]?.voices.forEach((vo, v) => vo.beats.forEach((bt, i) => {
      if (!bt.notes.length) return; const q = bt.playbackStart / 960, d = bt.playbackDuration / 960, ref = { t: tr.index, b, v, i }, strong = beatsQ.some((x) => Math.abs(x - q) < 0.02), nx = vo.beats[i + 1] ?? tr.staves[0].bars[b + 1]?.voices[v]?.beats[0];
      for (const n of bt.notes) {
        if (n.isDead || n.isTieDestination) continue; const p = n.realValue;
        if (rg && (p < rg[0] || p > rg[1])) { const to = p < rg[0] ? p + 12 * Math.ceil((rg[0] - p) / 12) : p - 12 * Math.ceil((p - rg[1]) / 12); out.push({ kind: "rango", ...ref, weight: 2, text: `${say(p)} queda ${p < rg[0] ? "debajo" : "arriba"} de lo que alcanza ${/^(viola|trompeta|flauta)$/.test(rg[2]) ? "la" : "el"} ${rg[2]}.`, fix: { label: p < rg[0] ? "Subir una octava" : "Bajar una octava", ops: moveNote(sc, ref, n.string, p, to) } }); continue; }
        const c = l.written ? chordAt(b, q) : null, info = c ? parseChord(c.name) : null; if (!info || !c) continue;
        const pcs = new Set(info.type.iv.map((x) => mod(info.root + x))); if (info.bass != null) pcs.add(mod(info.bass)); if (pcs.has(mod(p)) || !pcs.has(mod(p - 1))) continue;
        // Medio tono arriba de una nota del acorde: duele si dura o cae en tiempo, salvo que resuelva enseguida.
        const step = nx?.notes.some((y) => Math.abs(y.realValue - p) <= 2 && y.realValue !== p && pcs.has(mod(y.realValue))); if (d < 0.5 || (d < 1 && !strong) || (step && d <= 1)) continue;
        const cand = [p - 1, p + 1, p - 2, p + 2].find((x) => pcs.has(mod(x)))!; out.push({ kind: "choque", ...ref, weight: d + (strong ? 0.5 : 0), text: `${say(p)} pelea con ${c.name}: está a medio tono de ${say(p - 1)}, que es del acorde.`, fix: { label: `Cambiar a ${say(cand)}`, ops: moveNote(sc, ref, n.string, p, cand) } });
      }
      if (tab && bt.notes.length > 1) { const fr = bt.notes.filter((n) => n.fret > 0).map((n) => n.fret), span = fr.length > 1 ? Math.max(...fr) - Math.min(...fr) : 0, low = Math.min(...fr); if (span > (low >= 9 ? 6 : low >= 5 ? 5 : 4)) { const ps = bt.notes.map((n) => n.realValue), tun = tr.staves[0].tuning.map((x) => x + (tr.staves[0].capo || 0)), pl = fretEvents([ps], tun, 20).placed[0] ?? [], f2 = pl.filter((x) => x.fret > 0).map((x) => x.fret), ok = pl.length === ps.length && (f2.length < 2 || Math.max(...f2) - Math.min(...f2) < span); out.push({ kind: "mano", ...ref, weight: 1.5, text: `Pide abrir la mano ${span} trastes.`, fix: ok ? { label: "Buscar otra posición", ops: [...bt.notes.map((n) => ({ k: "delNote", ...ref, str: n.string }) as Op), ...pl.map((x) => ({ k: "fret", ...ref, str: x.str, fret: x.fret }) as Op)] } : null }); } }
    })); }
  }
  // Cruces: otra pista se mete debajo del bajo un tiempo o más.
  const bass = pitched.find((t) => t.playbackInfo.program >= 32 && t.playbackInfo.program < 40);
  if (bass) for (const tr of pitched) if (tr !== bass) for (let b = 0; b < sc.masterBars.length; b++) { const bs = bass.staves[0].bars[b].voices[0].beats.filter((x) => x.notes.length); tr.staves[0].bars[b]?.voices[0].beats.forEach((bt, i) => { if (!bt.notes.length || bt.playbackDuration < 960) return; const lo = bt.notes.reduce((a, x) => (x.realValue < a.realValue ? x : a)), under = bs.find((x) => x.playbackStart < bt.playbackStart + bt.playbackDuration && x.playbackStart + x.playbackDuration > bt.playbackStart && Math.min(...x.notes.map((n) => n.realValue)) > lo.realValue); if (under) { const ref = { t: tr.index, b, v: 0, i }; out.push({ kind: "cruce", ...ref, weight: 1, text: `«${tr.name}» queda debajo del bajo.`, fix: { label: `Subir ${say(lo.realValue)} una octava`, ops: moveNote(sc, ref, lo.string, lo.realValue, lo.realValue + 12) } }); } }); }
  return out.filter((x) => { if (x.fix && !x.fix.ops.length) x.fix = null; return true; }).sort((a, b) => a.b - b.b || b.weight - a.weight);
}
