// Una canción, dos vistas (fase 14): la hoja en vivo se arma desde la canción cada vez que esta cambia. Aquí no se
// toca el DOM: canción → texto de la hoja, frases como referencias, trazos que siguen a su compás, diferencias y
// operaciones para escribir de regreso en la canción.
import * as at from "@coderline/alphatab";
import { analysisOf, applyOp, barIds, barOfId, beatToClip, createSong, finishScore, kindOf, voiceAt, type ClipBeat, type Op } from "../../score/model";
import { groupsAt, pulsesOf } from "../../score/metrica";
import { barsOf, isChordName, parseChart, playOrder, type Chart, type Item } from "./chart";
import type { Ink } from "./ink";

type Score = at.model.Score; type Track = at.model.Track;
export type PhraseView = "tab" | "staff" | "rhythm";
/** Frase: apunta a compases de una pista de la canción; no guarda las notas. */
export interface PhraseRef { id: string; t: number; tn: string; /** identidad del primer compás */ a: number; n: number; view: PhraseView; label?: string; /** salió sola al hacer la hoja de un músico */ auto?: boolean }
/** Dibujo guardado de una frase, para verla sin internet y sin abrir la canción. */
export interface Snip { id: string; label: string; view: PhraseView; tun?: number[]; bass?: boolean; drums?: boolean; bars: { id: number; beats: ClipBeat[] }[] }
export interface LiveLink {
  song: string; /** pista del músico, si la hoja es para uno */ part?: string; phrases: PhraseRef[];
  /** Identidad del compás de la canción que corresponde a cada compás de la hoja, en orden. */
  ids: number[]; snips: Snip[]; /** fijada para la tocada: no cambia hasta soltarla */ pin?: boolean;
  /** Lo que solo existe en la hoja (letra, rótulos, golpes, multicompases), por identidad de compás. */
  keep?: Record<string, Keep>; /** Notas de sección, por el compás donde empieza. */ notes?: Record<string, string[]>; attacca?: boolean;
  /** Frases automáticas que el músico quitó. */ hide?: string[];
  /** La hoja como estaba antes de ligarla, para poder regresar. */ old?: { text: string; ink: Ink[] };
}
export interface Keep { lyric?: string; text?: string; cell?: string; rest?: number }
type LinkIn = Pick<LiveLink, "phrases" | "part" | "keep" | "notes" | "attacca" | "hide">;
const itemText = (it: Item) => (it.k === "chord" ? it.name + (it.hit ? "!" : "") : it.k === "slash" ? "/" : it.k === "nc" ? "N.C." : it.k === "rest" ? "_" : "~");
/** Lo propio de una hoja escrita a mano, para conservarlo al ligarla. `ids`: identidad de cada compás de la hoja. */
export function extrasOf(text: string, ids: (number | undefined)[]): Pick<LiveLink, "keep" | "notes" | "attacca"> {
  const c = parseChart(text), keep: Record<string, Keep> = {}, notes: Record<string, string[]> = {}; let k = 0;
  for (const s of c.sections) barsOf(s).forEach((b, bi) => {
    const id = ids[k++]; if (id == null) return;
    if (!bi && s.notes.length) notes[id] = s.notes.slice();
    const x: Keep = {}; if (b.lyric) x.lyric = b.lyric; if (b.text) x.text = b.text; if ((b.rest ?? 1) > 1) x.rest = b.rest;
    if (b.items.some((i) => i.k === "nc" || i.k === "rest" || i.k === "hold" || (i.k === "chord" && i.hit))) x.cell = b.items.map(itemText).join(" ");
    if (Object.keys(x).length) keep[id] = x;
  });
  return { keep, notes, ...(c.meta.attacca ? { attacca: true } : {}) };
}

const DIRS: [number, string][] = [[1, "@segno"], [2, "@segno"], [3, "@coda"], [4, "@coda"], [0, "@fine"], [17, "@tocoda"], [18, "@tocoda"], [5, "@dc"], [6, "@dcalcoda"], [7, "@dcalcoda"], [8, "@dcalfine"], [9, "@ds"], [10, "@dsalcoda"], [11, "@dsalcoda"], [12, "@dsalfine"], [13, "@ds"], [14, "@dsalcoda"], [15, "@dsalcoda"], [16, "@dsalfine"]];
const barQ = (mb: at.model.MasterBar) => (mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator;
/** Pulsos visibles del compás: negras, o negras con puntillo en 6/8, 9/8 y 12/8. */
const pulses = (mb: at.model.MasterBar) => { const n = mb.timeSignatureNumerator, d = mb.timeSignatureDenominator; return d === 8 && n % 3 === 0 && n > 3 ? n / 3 : n; };
const beatName = (st: at.model.Staff, bt: at.model.Beat): string | null => {
  const n = (bt.chordId && st.chords?.get(bt.chordId)?.name) || (bt.text && isChordName(bt.text.trim()) ? bt.text : "");
  const x = n.replace(/\s+/g, ""); return x && isChordName(x) ? x : null;
};
/** Acordes escritos, por compás (en negras). En cada compás manda la primera pista que tenga; `part` va primero. */
export function writtenChords(sc: Score, part?: Track | null): Map<number, { q: number; name: string; t: number }[]> {
  const out = new Map<number, { q: number; name: string; t: number }[]>();
  const tracks = part ? [part, ...sc.tracks.filter((t) => t !== part)] : sc.tracks;
  for (let b = 0; b < sc.masterBars.length; b++) for (const tr of tracks) {
    const l: { q: number; name: string; t: number }[] = [];
    for (const st of tr.staves) for (const v of st.bars[b]?.voices ?? []) for (const bt of v.beats) { const name = beatName(st, bt); if (name && !l.some((x) => Math.abs(x.q - bt.playbackStart / 960) < 0.01)) l.push({ q: bt.playbackStart / 960, name, t: tr.index }); }
    if (l.length) { out.set(b, l.sort((x, y) => x.q - y.q)); break; }
  }
  return out;
}
/** Tiempo del análisis → negra dentro del compás (con 7/8 en 2+2+3 los tiempos no miden lo mismo). */
const beatQ = (sc: Score, b: number, beat: number, meter: number) => { const g = groupsAt(sc, b), p = pulsesOf(g.groups, g.den); return p.length === meter ? p[Math.floor(beat)]?.at ?? 0 : (beat / meter) * barQ(sc.masterBars[b]); };
const KEYS_MAJ = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"], KEYS_MIN = ["Abm", "Ebm", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "A#m"];
const songKey = (sc: Score): string => {
  const an = analysisOf(sc)?.key; if (an) return an;
  const bar = sc.tracks[0]?.staves[0]?.bars[0], k = Number(bar?.keySignature) || 0;
  return k ? (Number(bar?.keySignatureType) === 1 ? KEYS_MIN : KEYS_MAJ)[k + 7] ?? "" : "";
};
export const findTrack = (sc: Score, tn: string, t = -1): Track | null => (sc.tracks[t]?.name === tn ? sc.tracks[t] : sc.tracks.find((x) => x.name === tn) ?? null);

/** Canción → hoja: un compás de la hoja por cada compás de la canción, con repeticiones, casillas, saltos y cambios. */
export function songSheet(sc: Score, link: LinkIn): { text: string; ids: number[]; snips: Snip[]; lost: string[] } {
  const mbs = sc.masterBars, all = barIds(sc), ids: number[] = [], keep = link.keep ?? {}, part = link.part ? findTrack(sc, link.part) : null;
  let chords = writtenChords(sc, part);
  if (!chords.size) {
    // Sin ningún acorde escrito, se usa el último análisis; en cuanto escribes uno, manda lo escrito.
    const an = analysisOf(sc); chords = new Map();
    for (const [b, beat, name] of an?.chords ?? []) { const n = name.replace(/\s+/g, ""); if (mbs[b] && isChordName(n)) (chords.get(b) ?? chords.set(b, []).get(b)!).push({ q: beatQ(sc, b, beat, an!.meter || 4), name: n, t: 0 }); }
  }
  const one = (x: string) => x.replace(/[\n|]|\/\//g, " ").trim(), title = one(`${sc.title || "Sin título"}${link.part ? ` · ${link.part}` : ""}`), key = songKey(sc), tempo0 = Math.round(sc.tempo || 100);
  const ts = (m: at.model.MasterBar) => `${m.timeSignatureNumerator}/${m.timeSignatureDenominator}`;
  const lines = [`Título: ${title}`]; if (sc.artist) lines.push(`Artista: ${one(sc.artist)}`); if (key) lines.push(`Tono: ${key}`);
  lines.push(`Tempo: ${tempo0}`, `Compás: ${mbs[0] ? ts(mbs[0]) : "4/4"}`); if (link.attacca) lines.push("Encadenar: sí"); lines.push("");
  let held = "", prev = "", meter = mbs[0] ? ts(mbs[0]) : "4/4", tempo = tempo0, row = "", inRow = 0, head = "", lyr: string[] = [], skip = 0;
  const flush = () => { if (inRow) { lines.push(head + row); if (lyr.some(Boolean)) lines.push(`> ${lyr.join(" | ")}`); } row = ""; inRow = 0; head = ""; lyr = []; };
  const starts = new Set(link.phrases.flatMap((p) => { const a = barOfId(sc, p.a); return Array.from({ length: a < 0 ? 0 : p.n }, (_, i) => a + i); }));
  /** ¿Se puede dibujar como un solo multicompás de `n`? Solo si adentro no pasa nada. */
  const quiet = (b: number, n: number) => { for (let i = b; i < b + n; i++) { const m = mbs[i]; if (!m || chords.get(i)?.length || starts.has(i) || (i > b && (m.section || m.isRepeatStart || m.alternateEndings || ts(m) !== ts(mbs[b]) || m.directions?.size || keep[all[i]])) || (i < b + n - 1 && (m.repeatCount > 1 || m.isDoubleBar))) return false; } return true; };
  mbs.forEach((mb0, b) => {
    if (skip) { skip--; return; }
    let mb = mb0; const kp = keep[all[b]] ?? {}; ids.push(all[b]);
    const sec = mb.section ? (mb.section.text || mb.section.marker || "").replace(/[[\]|]/g, "").trim() : "";
    if (sec) { flush(); if (lines[lines.length - 1] !== "") lines.push(""); head = `[${sec}] `; }
    if (inRow === 4) flush();
    const l = chords.get(b) ?? [], n = Math.max(1, pulses(mb)), L = barQ(mb); let cell: string;
    if (!l.length) cell = held ? (prev === held ? "%" : held) : "/";
    else if (l.length === 1 && l[0].q < L / n / 2) cell = l[0].name;
    else if (n % l.length === 0 && l.every((x, i) => Math.abs(x.q - (i * L) / l.length) < 0.1)) cell = l.map((x) => x.name).join(" ");
    else {
      const slots: string[] = Array.from({ length: n }, () => "/");
      if (l[0].q >= L / n / 2 && held) slots[0] = held;
      for (const x of l) { let k = Math.min(n - 1, Math.round((x.q / L) * n)); while (k < n - 1 && slots[k] !== "/" && !(k === 0 && slots[0] === held && x.q > 0)) k++; slots[k] = x.name; }
      cell = slots.join(" ");
    }
    const names = (x: string) => x.split(/\s+/).map((y) => y.replace(/!$/, "")).filter(isChordName).join(" ");
    const many = kp.rest && quiet(b, kp.rest) ? kp.rest : 0, own = !many && !!kp.cell && names(kp.cell) === l.map((x) => x.name).join(" ");
    if (own) cell = kp.cell!; if (many) cell = `r${many}`;
    if (l.length) held = l[l.length - 1].name;
    if (many || own) prev = ""; else if (cell !== "%") { if (cell === prev && cell !== "/" && !sec) cell = "%"; else prev = cell; }
    const pre: string[] = [];
    const m = ts(mb); if (m !== meter) { pre.push(m); meter = m; }
    const au = mb.tempoAutomations.filter((a) => a.type === at.model.AutomationType.Tempo && a.ratioPosition < 0.01).pop();
    if (b && au && Math.round(au.value) !== tempo) { tempo = Math.round(au.value); if (tempo >= 10 && tempo <= 999) pre.push(`q=${tempo}`); }
    for (const [d, mk] of DIRS) if (mb.directions?.has(d as at.model.Direction) && !pre.includes(mk)) pre.push(mk);
    const v = mb.alternateEndings ? `${[1, 2, 3, 4, 5, 6, 7, 8].filter((k) => mb.alternateEndings & (1 << (k - 1))).join(",")}. ` : "";
    // Lo que lleva marcas o cambio de medida se escribe completo: un «%» solo no dice nada.
    if (cell === "%" && (pre.length || v)) cell = held || "/";
    if (kp.text) pre.push(`"${one(kp.text).replace(/["“”]/g, "")}"`);
    if (many) { skip = many - 1; mb = mbs[b + many - 1]; }
    const end = mb.repeatCount > 1 ? ` :||${mb.repeatCount > 2 ? ` x${mb.repeatCount}` : ""} ` : mb.isDoubleBar ? " || " : " | ";
    row += `${mb0.isRepeatStart ? "||: " : ""}${v}${pre.length ? pre.join(" ") + " " : ""}${cell}${end}`; inRow++; lyr.push(kp.lyric ? one(kp.lyric) : "");
    const nt = link.notes?.[all[b]]; if (nt?.length) { flush(); for (const x of nt) lines.push(`! ${one(x)}`); }
  });
  flush();
  const lost: string[] = [], snips: Snip[] = [];
  for (const p of phrasesOf(sc, link)) {
    const tr = findTrack(sc, p.tn, p.t), a = barOfId(sc, p.a);
    if (!tr || a < 0) { lost.push(p.label || p.tn); continue; }
    const st = tr.staves[0], k = kindOf(tr);
    snips.push({ id: p.id, label: p.label || tr.name, view: k === "tab" ? p.view : p.view === "tab" ? "staff" : p.view, ...(k === "tab" ? { tun: st.tuning.slice() } : {}), ...(k === "drums" ? { drums: true } : {}), ...(Number(st.bars[0]?.clef) === Number(at.model.Clef.F4) ? { bass: true } : {}),
      bars: Array.from({ length: Math.min(p.n, mbs.length - a) }, (_, i) => ({ id: all[a + i], beats: (voiceAt(tr, a + i, 0)?.beats ?? []).map((x) => slim(beatToClip(tr, x))) })) });
  }
  return { text: lines.join("\n").replace(/ \|? ?$/gm, (x) => x.trimEnd()).replace(/\n{3,}/g, "\n\n").trim() + "\n", ids, snips, lost };
}
/** Las frases de la hoja: las que puso el músico y, si la hoja es para uno, los tramos donde toca su pista. */
export function phrasesOf(sc: Score, link: LinkIn): PhraseRef[] {
  const tr = link.part ? findTrack(sc, link.part) : null, hide = new Set(link.hide ?? []);
  return [...link.phrases, ...(tr ? autoPhrases(sc, tr.index) : []).filter((p) => !hide.has(p.id))];
}
/** Solo lo que se dibuja (sin dinámicas ni curvas), para que la hoja pese poco. */
const slim = (b: ClipBeat): ClipBeat => ({ dur: b.dur, dots: b.dots, tup: b.tup, ...(b.tupd ? { tupd: b.tupd } : {}), ...(b.slur ? { slur: b.slur } : {}), notes: b.notes.map((n) => ({ ...(n.pitch != null ? { pitch: n.pitch } : {}), ...(n.str != null ? { str: n.str, fret: n.fret } : {}), ...(n.drum != null ? { drum: n.drum } : {}), fx: n.fx.filter((f) => f === "tie" || f === "dead" || f === "accent" || f === "ghost") })) });

/** Compases de la hoja en orden: [sección, compás dentro de la sección]. */
export const flatBars = (c: Chart): [number, number][] => c.sections.flatMap((s, si) => barsOf(s).map((_, bi) => [si, bi] as [number, number]));
/** Los trazos a mano siguen a su compás cuando la canción gana, pierde o mueve compases. Los de compases borrados se quitan. */
export function moveInk(ink: Ink[], before: string, idsBefore: number[], after: string, idsAfter: number[]): Ink[] {
  if (!ink.length) return ink;
  const a = flatBars(parseChart(before)), b = flatBars(parseChart(after)), at2 = new Map(a.map(([s, i], k) => [`${s}:${i}`, idsBefore[k]]));
  return ink.flatMap((k) => { const id = at2.get(`${k.s}:${k.b}`), p = id == null ? -1 : idsAfter.indexOf(id); return p >= 0 && b[p] ? [{ ...k, s: b[p][0], b: b[p][1] }] : []; });
}

/** Tramos de una pista donde hay notas, para la hoja de un músico. Compases iguales al anterior no cortan el tramo. */
export function autoPhrases(sc: Score, t: number, max = 8): PhraseRef[] {
  const tr = sc.tracks[t], ids = barIds(sc), out: PhraseRef[] = [], k = kindOf(tr); let a = -1;
  const has = (b: number) => !!voiceAt(tr, b, 0)?.beats.some((x) => x.notes.length);
  for (let b = 0; b <= sc.masterBars.length; b++) {
    const on = b < sc.masterBars.length && has(b), cut = b < sc.masterBars.length && !!sc.masterBars[b].section;
    if (a >= 0 && (!on || cut || b - a >= max)) { out.push({ id: `fr-${ids[a]}-${t}`, t, tn: tr.name, a: ids[a], n: b - a, view: k === "tab" ? "tab" : "staff", label: "", auto: true }); a = -1; }
    if (on && a < 0) a = b;
  }
  return out;
}

/** Identidades de `n` compases seguidos desde el que tiene esa identidad. */
export const barsLinked = (sc: Score, id: number, n: number): number[] => { const l = barIds(sc), a = l.indexOf(id); return a < 0 ? [] : l.slice(a, a + n); };

// ---------------------------------------------------------------- de la hoja a la canción
/** Pone o quita un solo acorde en el compás `b`, en la negra `q`. */
export function chordOps(sc: Score, b: number, q: number, name: string | null): Op[] {
  const now = (writtenChords(sc).get(b) ?? []).filter((x) => Math.abs(x.q - q) > 0.13).map((x) => ({ q: x.q, name: x.name }));
  return barChordOps(sc, b, (name ? [...now, { q, name }] : now).sort((x, y) => x.q - y.q));
}
/** Deja en el compás `b` exactamente estos acordes (los que ya no van se quitan). */
export function barChordOps(sc: Score, b: number, list: { q: number; name: string }[]): Op[] {
  const w = writtenChords(sc), here = w.get(b) ?? [], any = [...w.values()][0]?.[0]?.t, t = here[0]?.t ?? any ?? Math.max(0, sc.tracks.findIndex((x) => kindOf(x) !== "drums"));
  const tr = sc.tracks[t], v = voiceAt(tr, b, 0), mb = sc.masterBars[b]; if (!v || !mb) return [];
  if (v.beats.every((x) => !x.notes.length)) {
    // Compás en silencio: se parte en los tiempos del compás (más fino si un acorde cae entre dos).
    const L = barQ(mb), fine = list.some((x) => Math.abs((x.q * mb.timeSignatureDenominator) / 4 - Math.round((x.q * mb.timeSignatureDenominator) / 4)) > 0.05) ? 2 : 1, dur = mb.timeSignatureDenominator * fine, n = mb.timeSignatureNumerator * fine;
    const at0 = list.map((x) => Math.min(n - 1, Math.round((x.q / L) * n)));
    return [{ k: "setVoice", t, b, v: 0, beats: Array.from({ length: n }, (_, i) => ({ dur, dots: 0, tup: 0, notes: [], text: list[at0.lastIndexOf(i)]?.name ?? null })) }];
  }
  const ops: Op[] = [], st = tr.staves[0], used = new Map<number, string>();
  for (const x of list) { let i = v.beats.reduce((m, bt, j) => (Math.abs(bt.playbackStart / 960 - x.q) < Math.abs(v.beats[m].playbackStart / 960 - x.q) ? j : m), 0); while (used.has(i) && i < v.beats.length - 1) i++; used.set(i, x.name); }
  v.beats.forEach((bt, i) => { const old = beatName(st, bt), nw = used.get(i) ?? null; if (old === nw) return; if (bt.chordId) ops.push({ k: "beatFx", t, b, v: 0, i, fx: "chord", val: null }); if (nw || (bt.text && isChordName(bt.text.trim()))) ops.push({ k: "beatFx", t, b, v: 0, i, fx: "text", val: nw }); });
  return ops;
}
/** Los acordes de un compás escrito a mano («Am F», «G / D7 /»), en negras. null si no se entiende. */
export function readChords(txt: string, meter: string): { q: number; name: string }[] | null {
  const c = parseChart(`Compás: ${meter}\n[x] ${txt.replace(/\|/g, " ")}`); if (c.errors.length) return null;
  const words = txt.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x) && !/^(N\.?C\.?|x)$/i.test(x)); if (words.some((x) => !isChordName(x.replace(/!$/, "")))) return null;
  return (playOrder(c)[0]?.chords ?? []).map((x) => ({ q: x.at, name: x.name }));
}
/** Acorde que suena en cada compás de una hoja, ya resueltos «%» y barras: [negra, acorde]. */
function sounding(c: Chart): { q: number; name: string }[][] {
  const seen = new Map<string, { q: number; name: string }[]>();
  for (const p of playOrder(c)) { const k = `${p.si}:${p.bi}`; if (!seen.has(k)) seen.set(k, p.chords.map((x) => ({ q: x.at, name: x.name }))); }
  return flatBars(c).map(([s, b]) => seen.get(`${s}:${b}`) ?? []);
}
export interface BarDiff { b: number; mine: string; song: string; mineChords: { q: number; name: string }[] }
/** Los compases sin acorde en la hoja (esperas) no cuentan como diferencia. Compara una hoja escrita a mano con la que saldría de la canción, compás por compás. `count`: si no miden lo mismo. */
export function diffSheets(mine: string, song: string): { bars: BarDiff[]; count: [number, number] } {
  const expand = (c: Chart) => sounding(c).flatMap((x, i) => { const [s, b] = flatBars(c)[i], r = barsOf(c.sections[s])[b].rest ?? 1; return Array.from({ length: r }, () => x); });
  const a = expand(parseChart(mine)), z = expand(parseChart(song)), txt = (l: { name: string }[]) => l.map((x) => x.name).join(" ") || "—", out: BarDiff[] = [];
  for (let b = 0; b < Math.min(a.length, z.length); b++) if (a[b].length && txt(a[b]) !== txt(z[b])) out.push({ b, mine: txt(a[b]), song: txt(z[b]), mineChords: a[b] });
  return { bars: out, count: [a.length, z.length] };
}
/** Lleva a la canción los acordes de la hoja en esos compases. */
export const chordsToSong = (sc: Score, diff: BarDiff[]): Op[] => diff.flatMap((d) => barChordOps(sc, d.b, d.mineChords));
/** Hoja libre → canción nueva con su forma, medidas y acordes (una pista de guitarra en silencio). */
export function songFromChart(text: string): Score {
  const c = parseChart(text), flat = flatBars(c), src: { q: number; name: string }[][] = [], meta: Op[] = [], snd = sounding(c); let meter = "4/4", last = "";
  flat.forEach(([s, bi], k) => {
    const b = barsOf(c.sections[s])[bi], at0 = src.length, m = b.meter ?? (k ? meter : c.meta.meter || "4/4");
    for (let r = 0; r < (b.rest ?? 1); r++) { src.push(r ? [] : snd[k].filter((x, i) => !(i === 0 && x.q === 0 && x.name === last))); if (m !== "4/4") meta.push({ k: "barProp", b: at0 + r, prop: "ts", val: m }); }
    if (snd[k].length) last = snd[k][snd[k].length - 1].name; meter = m;
    if (bi === 0 && c.sections[s].name) meta.push({ k: "barProp", b: at0, prop: "section", val: `${String.fromCharCode(65 + (s % 26))}|${c.sections[s].name}` });
    if (b.repStart) meta.push({ k: "barProp", b: at0, prop: "repeatOpen", val: true });
    if (b.repEnd) meta.push({ k: "barProp", b: src.length - 1, prop: "repeatClose", val: b.repEnd });
    if (b.volta) meta.push({ k: "barProp", b: at0, prop: "alternate", val: b.volta.reduce((n, x) => n | (1 << (x - 1)), 0) });
    if (b.tempo) meta.push({ k: "barProp", b: at0, prop: "tempo", val: b.tempo });
  });
  const sc = createSong("blank_gtr", Math.max(1, src.length), c.meta.title || "Sin título"); if (c.meta.artist) sc.artist = c.meta.artist;
  if (c.meta.tempo) applyOp(sc, { k: "songProp", prop: "tempo", val: c.meta.tempo });
  for (const op of meta) applyOp(sc, op);
  src.forEach((l, b) => {
    const mb = sc.masterBars[b], n = mb.timeSignatureNumerator, d = mb.timeSignatureDenominator;
    applyOp(sc, { k: "setVoice", t: 0, b, v: 0, beats: Array.from({ length: n }, (_, i) => ({ dur: d, dots: 0, tup: 0, notes: [], text: l.find((x) => Math.abs(x.q - (i * 4) / d) < 2 / d)?.name ?? null })) });
  });
  finishScore(sc); return sc;
}
