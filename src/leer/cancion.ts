// De los renglones ya revisados a una canción de composición: guitarra con los acordes y la letra, y cada tablatura en su
// propia pista, en el lugar donde estaba escrita. La hoja en vivo sale de esa canción.
import * as at from "@coderline/alphatab";
import { write } from "../arreglo/base";
import { isChordTok, parseChord } from "../modules/escenario/chart";
import { voicings } from "../score/chords";
import { applyOp, createSong, finishScore, type ClipBeat, type Op } from "../score/model";
import type { Row } from "./texto";
import { readTab, timesIn, type TabBlock } from "./tablatura";

export interface Opts { title?: string; artist?: string; meter: string; tempo: number; /** compases que dura cada acorde */ per: 0.5 | 1 | 2; /** escribir las guitarras rasgueando (si no, solo los nombres) */ strum?: boolean }
export interface LBar { chords: { q: number; name: string }[]; words: string; sec?: string; open?: boolean; close?: number; /** casilla */ vol?: number; /** compás de espera */ calla?: boolean; double?: boolean; /** @segno, @coda */ marks?: string[]; tab?: { k: number; b: number } }
export interface Leida { bars: LBar[]; tabs: TabBlock[]; notes: string[]; title: string; artist: string; /** renglones de tablatura que no se pudieron leer */ bad: number }
export interface Hecha { score: at.model.Score; leida: Leida; /** pistas donde quedaron las tablaturas */ tabTracks: number[]; /** compases con ritmo propuesto: pista, primero y último */ guess: { t: number; a: number; z: number }[] }

const cleanChord = (t: string) => t.replace(/^\(|\)$/g, "").replace(/♯/g, "#").replace(/♭/g, "b");
/** Acordes de un renglón con su columna. */
export const chordsOf = (l: string) => { const out: { c: number; name: string }[] = []; l.replace(/\S+/g, (m, off: number) => { if (isChordTok(m)) out.push({ c: off, name: cleanChord(m) }); return m; }); return out; };
/** Reparte la letra entre los acordes de arriba, cortando al principio de la palabra donde cae cada uno. */
export function split(words: string, cols: number[]): string[] {
  const snap = (c: number) => { let k = Math.min(c, words.length); while (k > 0 && /\S/.test(words[k - 1] ?? "") && /\S/.test(words[k] ?? "")) k--; return k; };
  const cuts = cols.map((c, i) => (i ? snap(c) : 0)); return cols.map((_, i) => words.slice(cuts[i], Math.max(cuts[i], cuts[i + 1] ?? words.length)).replace(/\s+/g, " ").trim());
}

/** Los compases de la canción, en orden, con lo que lleva cada uno. */
export function layout(rows: Row[], o: Opts): Leida {
  const [num, den] = o.meter.split("/").map(Number), L = (num * 3840) / den, Q = L / 960, bars: LBar[] = [], tabs: TabBlock[] = [], notes: string[] = []; let sec: string | undefined, bad = 0;
  const push = (b: LBar) => { if (sec) { b.sec = sec; sec = undefined; } bars.push(b); return b; }, use = rows.filter((r) => r.kind !== "nada");
  const title = o.title ?? use.find((r) => r.kind === "titulo")?.text.trim() ?? "", artist = o.artist ?? use.find((r) => r.kind === "artista")?.text.trim() ?? "";
  for (let i = 0; i < use.length; i++) {
    const r = use[i];
    if (r.kind === "titulo" || r.kind === "artista") continue;
    if (r.kind === "seccion") { sec = r.text.trim().replace(/^./, (x) => x.toUpperCase()); continue; }
    if (r.kind === "nota") { notes.push(r.text.trim()); continue; }
    if (r.kind === "tab") {
      const l = [r.text]; while (use[i + 1]?.kind === "tab" && l.length < 8 && !(l.length >= 4 && /^\s*[eE]\b/.test(use[i + 1].text) && l.length >= 6)) l.push(use[++i].text);
      // «x4» o «la repites 4 veces», en el renglón de al lado o al final de una cuerda.
      const near = use.slice(i + 1, i + 3).find((x) => x.kind === "nota"), times = Math.max(...l.map(timesIn), near ? timesIn(near.text) : 1);
      const t = readTab(l.map((x) => x.replace(/\s*\(?[x×]\s*\d+\)?\s*$|\s*\(?\d+\s*veces\)?\s*$/i, "")), L, times); if (!t) { bad += l.length; continue; }
      const k = tabs.push(t) - 1; for (let b = 0; b < t.bars; b++) push({ chords: [], words: "", tab: { k, b } });
      if (times > 1) { bars[bars.length - t.bars].open = true; bars[bars.length - 1].close = times; }
      continue;
    }
    if (r.kind === "letra") { push({ chords: [], words: r.text.trim().replace(/\s+/g, " ") }); continue; }
    // Acordes: con «|» mandan las barras escritas; si no, lo que dure cada uno.
    const next = use[i + 1]?.kind === "letra" ? use[i + 1].text : null;
    if (r.text.includes("|")) {
      const cells = r.text.split("|").map((x) => x.trim()).filter(Boolean), at0: number[] = []; let p = 0; for (const c of cells) { p = r.text.indexOf(c, p); at0.push(p); p += c.length; } const w = next ? split(next, at0) : cells.map(() => ""); if (next) i++;
      cells.forEach((c, k) => { const l = chordsOf(c); push({ chords: l.map((x, j) => ({ q: (j * Q) / l.length, name: x.name })), words: w[k] }); });
      continue;
    }
    const l = chordsOf(r.text); if (!l.length) { bad++; continue; }
    const w = next ? split(next, l.map((x) => x.c)) : l.map(() => ""); if (next) i++;
    if (o.per === 0.5) for (let k = 0; k < l.length; k += 2) push({ chords: l.slice(k, k + 2).map((x, j) => ({ q: (j * Q) / 2, name: x.name })), words: w.slice(k, k + 2).filter(Boolean).join(" ") });
    else l.forEach((x, k) => { push({ chords: [{ q: 0, name: x.name }], words: w[k] }); if (o.per === 2) push({ chords: [], words: "" }); });
  }
  return { bars, tabs, notes, title, artist, bad };
}

/** Golpes de guitarra de un compás: a la negra en 4/4 o 3/4, a la negra con puntillo en 6/8. */
const pulse = (num: number, den: number): { dur: number; dots: number; q: number }[] => (den === 8 && num % 3 === 0 ? Array.from({ length: num / 3 }, (_, i) => ({ dur: 4, dots: 1, q: i * 1.5 })) : Array.from({ length: num }, (_, i) => ({ dur: den, dots: 0, q: (i * 4) / den })));
/** Las palabras de un compás, repartidas entre sus golpes, como las pide el campo de letra de alphaTab. */
export function lyricChunks(words: string, n: number): string[] {
  const w = words.replace(/[[\]_+]/g, " ").replace(/-/g, "\u2011").split(/\s+/).filter(Boolean), out: string[] = [];
  for (let i = 0; i < n; i++) out.push(w.slice(Math.round((i * w.length) / n), Math.round(((i + 1) * w.length) / n)).join("+") || "_"); return out;
}

/** `d`: los compases ya armados, cuando vienen de una hoja de pentagramas a mano. */
export function build(rows: Row[], o: Opts, d: Leida = layout(rows, o)): Hecha {
  const n = Math.max(1, d.bars.length), [num, den] = o.meter.split("/").map(Number), P = pulse(num, den), L = (num * 3840) / den;
  const sc = createSong("blank_gtr", n, d.title || "Hoja leída"), go = (op: Op) => void applyOp(sc, op); if (d.artist) sc.artist = d.artist;
  go({ k: "songProp", prop: "tempo", val: o.tempo }); if (o.meter !== "4/4") for (let b = 0; b < n; b++) go({ k: "barProp", b, prop: "ts", val: o.meter });
  let letter = 0;
  d.bars.forEach((x, b) => { if (x.sec) go({ k: "barProp", b, prop: "section", val: `${String.fromCharCode(65 + (letter++ % 26))}|${x.sec}` }); if (x.open) go({ k: "barProp", b, prop: "repeatOpen", val: true }); if (x.close) go({ k: "barProp", b, prop: "repeatClose", val: x.close }); if (x.vol) go({ k: "barProp", b, prop: "alternate", val: 1 << (x.vol - 1) }); if (x.double) go({ k: "barProp", b, prop: "doubleBar", val: true }); for (const m of x.marks ?? []) sc.masterBars[b].addDirection(m === "@segno" ? at.model.Direction.TargetSegno : at.model.Direction.TargetCoda); });
  // Acordes y letra
  const chords = d.bars.some((x) => x.chords.length || x.words), known = new Set<string>(), chunks: string[] = []; let held = "";
  const shape = (name: string): ClipBeat["notes"] | null => { const c = parseChord(name), v = c && voicings(c.root, c.type)[0]; if (!v) return null; if (!known.has(name)) { go({ k: "chordDef", t: 0, id: name, name, frets: v.frets }); known.add(name); } const tun = sc.tracks[0].staves[0].tuning; return v.frets.flatMap((f, i) => (f >= 0 ? [{ str: tun.length - i, fret: f, pitch: tun[i] + f, fx: [] }] : [])); };
  if (chords) d.bars.forEach((x, b) => {
    if (x.tab) { go({ k: "setVoice", t: 0, b, v: 0, beats: [] }); return; }
    if (x.calla) { held = ""; go({ k: "setVoice", t: 0, b, v: 0, beats: [] }); return; }
    // Más acordes que tiempos (nota por nota): el compás se parte en figuras más cortas.
    let grid = P; for (let k = 2; x.chords.length > grid.length && k <= 4; k *= 2) grid = Array.from({ length: num * k }, (_, i) => ({ dur: den * k, dots: 0, q: (i * 4) / den / k }));
    const marks: { i: number; name: string }[] = [], beats: ClipBeat[] = grid.map((p, i) => { const c = x.chords.find((y) => Math.abs(y.q - p.q) < (grid === P ? 0.26 : 0.1) || (i === grid.length - 1 && y.q > p.q)); if (c) { held = c.name; marks.push({ i, name: c.name }); } const ns = o.strum === false || !held ? null : shape(held); return { dur: p.dur, dots: p.dots, tup: 0, notes: ns ?? [] }; });
    go({ k: "setVoice", t: 0, b, v: 0, beats }); for (const m of marks) go(known.has(m.name) ? { k: "beatFx", t: 0, b, v: 0, i: m.i, fx: "chord", val: m.name } : { k: "beatFx", t: 0, b, v: 0, i: m.i, fx: "text", val: m.name });
    const k = beats.filter((y) => y.notes.length).length; if (k) chunks.push(...lyricChunks(x.words, k));
  });
  // La letra se reparte de tiempo en tiempo: primero hay que enlazarlos.
  if (chunks.some((x) => x !== "_")) { finishScore(sc); go({ k: "lyrics", t: 0, text: chunks.join(" ") }); }
  // Tablaturas: una pista por instrumento y afinación
  const tabTracks: number[] = [], guess: Hecha["guess"] = [], byTun = new Map<string, number>();
  d.tabs.forEach((t, k) => {
    const key = t.tuning.join(); let tr = byTun.get(key);
    if (tr === undefined) {
      const six = t.strings === 6, name = t.bass ? "Bajo" : chords ? "Guitarra 2" : "Guitarra";
      go({ k: "trackAdd", preset: t.bass ? (t.strings === 5 ? "bass_5" : "bass_finger") : six ? "gtr_clean" : "gtr_7", name, tuning: t.tuning }); tr = sc.tracks.length - 1; byTun.set(key, tr); tabTracks.push(tr);
    }
    const a = d.bars.findIndex((x) => x.tab?.k === k); guess.push({ t: tr, a, z: a + t.bars - 1 });
    for (const op of write(sc, tr, a, Array(t.bars).fill(L), t.evs.map((e) => ({ s: e.s, e: e.e, ns: e.ns })), { keep: false })) go(op);
  });
  if (!chords && tabTracks.length) { go({ k: "trackDel", t: 0 }); tabTracks.forEach((_, i) => { tabTracks[i]--; }); guess.forEach((g) => { g.t--; }); }
  finishScore(sc);
  return { score: sc, leida: d, tabTracks, guess };
}

/** Compases leídos de una hoja a mano → los de la canción. Los acordes se reparten parejos en su compás. */
export function deMano(l: { items: string[]; igual?: boolean; r?: number; abre?: boolean; cierra?: number; doble?: boolean; vol?: number; marcas: string[]; sec?: string }[], meter: string, title: string): Leida {
  const [num, den] = meter.split("/").map(Number), n = den === 8 && num % 3 === 0 ? num / 3 : num, step = ((num * 4) / den) / n, bars: LBar[] = [];
  for (const b of l) {
    const k = b.items.length, slots = k <= n ? n : k <= num * 2 ? num * 2 : num * 4, w = k <= n ? step : (num * 4) / den / slots, chords = b.items.map((name, j) => ({ q: Math.min(slots - 1, Math.round((j * slots) / k)) * w, name }));
    for (let i = 0; i < Math.max(1, b.r ?? 1); i++) bars.push({ chords: i ? [] : chords, words: "", sec: i ? undefined : b.sec, open: !i && b.abre, close: i === Math.max(1, b.r ?? 1) - 1 ? b.cierra : undefined, vol: b.vol, double: b.doble, marks: i ? [] : b.marcas, calla: !!b.r });
  } return { bars, tabs: [], notes: [], title, artist: "", bad: 0 };
}
