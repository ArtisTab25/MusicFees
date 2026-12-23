// La liga entre una hoja en vivo y su canción: ponerla al día, ligar una hoja vieja, y escribir en la canción lo que se
// cambia o se graba desde la hoja. Sin pantalla.
import type * as at from "@coderline/alphatab";
import { barIds, barOfId, finishScore, kindOf, voiceAt, type Op } from "../../score/model";
import { PRESETS } from "../../score/instruments";
import { chordSpans } from "../../compose/cifrar";
import { isBeat, planTake, toHits, type Heard1, type What } from "../../compose/escribir";
import { barChordOps, barsLinked, chordsToSong, diffSheets, extrasOf, findTrack, moveInk, songSheet, type BarDiff, type LiveLink, type PhraseRef, type PhraseView } from "./live";
import { parseChart, playOrder } from "./chart";
import { charts, newChartId, putChart, type ChartDoc } from "./store";

type Score = at.model.Score;
/** Lo que Tocar en vivo le pide al editor. */
export interface SongPort {
  /** Lee la canción sin abrirla (la abierta, la nube o este dispositivo). */
  read: (id: string) => Promise<Score | null>;
  /** Escribe en la canción con el mismo historial, nube y dúo del editor. La abre si hace falta. */
  edit: (id: string, make: (sc: Score) => Op[]) => Promise<Score>;
  undo: () => Score; create: (sc: Score) => Promise<string>; openEditor: (id: string) => void;
  openId: () => string | null; onChange: (fn: () => void) => () => void;
}
export const isLinked = (d: ChartDoc): d is ChartDoc & { link: LiveLink } => !!d.link?.song;

/** La hoja como debe verse hoy según su canción. `changed`: si algo cambió; `lost`: frases cuyo compás o pista ya no existe. */
export function derive(d: ChartDoc, sc: Score): { doc: ChartDoc; changed: boolean; lost: string[] } {
  if (!isLinked(d)) return { doc: d, changed: false, lost: [] };
  const r = songSheet(sc, d.link), changed = r.text !== d.text || JSON.stringify(r.ids) !== JSON.stringify(d.link.ids) || JSON.stringify(r.snips) !== JSON.stringify(d.link.snips);
  if (!changed) return { doc: d, changed, lost: r.lost };
  return { changed, lost: r.lost, doc: { ...d, text: r.text, ink: d.ink?.length ? moveInk(d.ink, d.text, d.link.ids, r.text, r.ids) : d.ink, link: { ...d.link, ids: r.ids, snips: r.snips } } };
}
/** Al día con su canción (si no está fijada). Sin canción a la mano, se queda lo guardado. */
export async function refresh(port: SongPort, d: ChartDoc): Promise<{ doc: ChartDoc; changed: boolean; lost: string[] }> {
  const same = { doc: d, changed: false, lost: [] };
  if (!isLinked(d) || d.link.pin) return same;
  const sc = await port.read(d.link.song).catch(() => null);
  return sc ? derive(d, sc) : same;
}
/** Hoja nueva ligada. Si ya hay una igual (misma canción y mismo músico), regresa esa. */
export async function linkedSheet(sc: Score, song: string, part?: string): Promise<ChartDoc> {
  const have = (await charts()).find((x) => isLinked(x) && x.link.song === song && (x.link.part ?? "") === (part ?? ""));
  if (have) return have;
  const base: ChartDoc = { id: newChartId(), text: "", notes: "", shapes: {}, title: "", t: 0, from: song, transpose: 0, link: { song, ...(part ? { part } : {}), phrases: [], ids: [], snips: [] } };
  return putChart({ ...derive(base, sc).doc, t: Date.now() });
}
/** Compás de la canción (posición) de cada compás de una hoja escrita a mano, contando los multicompases. */
function barMap(text: string): number[] { let n = 0; return parseChart(text).sections.flatMap((s) => s.rows.flatMap((r) => r.bars)).map((b) => { const at = n; n += b.rest ?? 1; return at; }); }
export const compare = (d: ChartDoc, sc: Score) => diffSheets(d.text, songSheet(sc, { phrases: [] }).text);
/**
 * Liga una hoja que ya existía. `mine`: compases donde se quedan los acordes de la hoja (se escriben en la canción);
 * en los demás manda la canción. Letra, rótulos, golpes y trazos se conservan en su compás.
 */
export async function linkChart(port: SongPort, d: ChartDoc, song: string, mine: BarDiff[] = []): Promise<ChartDoc> {
  const sc = mine.length ? await port.edit(song, (x) => chordsToSong(x, mine)) : await port.read(song);
  if (!sc) throw new Error("No pude leer esa canción.");
  const all = barIds(sc), ids = barMap(d.text).map((b) => all[b]);
  const link: LiveLink = { song, phrases: [], ids: ids.map((x) => x ?? -1), snips: [], ...extrasOf(d.text, ids), old: { text: d.text, ink: d.ink ?? [] } };
  return putChart({ ...derive({ ...d, from: song, link }, sc).doc, t: Date.now() });
}
/** Deja de seguir a la canción: la hoja queda como está, libre para editarse como texto. */
export const unlink = (d: ChartDoc, back = false) => putChart({ ...d, ...(back && d.link?.old ? { text: d.link.old.text, ink: d.link.old.ink } : {}), link: undefined, t: Date.now() });

/** Cambia la liga (frases, letra, rótulo…) y rehace la hoja. */
export async function setLink(port: SongPort, d: ChartDoc, ch: Partial<LiveLink>, sc?: Score | null): Promise<ChartDoc> {
  const next = { ...d, link: { ...d.link!, ...ch } }; sc ??= await port.read(d.link!.song);
  return putChart({ ...(sc ? derive(next, sc).doc : next), t: Date.now() });
}
export const songBar = (sc: Score, d: ChartDoc, k: number) => { const b = barOfId(sc, d.link!.ids[k]); if (b < 0) throw new Error("Ese compás ya no está en la canción."); return b; };
export async function setBarChords(port: SongPort, d: ChartDoc, k: number, list: { q: number; name: string }[]): Promise<ChartDoc> {
  const sc = await port.edit(d.link!.song, (x) => barChordOps(x, songBar(x, d, k), list));
  return putChart({ ...derive(d, sc).doc, t: Date.now() });
}

export const defaultView = (tr: at.model.Track, what?: What): PhraseView => ((what && isBeat(what)) || kindOf(tr) === "drums" ? "rhythm" : kindOf(tr) === "tab" ? "tab" : "staff");
export const trackEmpty = (tr: at.model.Track, b: number, n: number) => { for (let i = b; i < b + n; i++) if (voiceAt(tr, i, 0)?.beats.some((x) => x.notes.length)) return false; return true; };
const GOLPES = "Golpes", PERCU = "Percusión";
/** Pistas donde puede caer lo grabado, y cuál se propone: la primera vacía ahí; si no hay, una nueva. */
export function targets(sc: Score, d: ChartDoc | null, b: number, n: number, what: What): { list: { t: number; name: string; empty: boolean }[]; pick: number } {
  const list = sc.tracks.filter((tr) => (what === "ritmo" ? true : (kindOf(tr) === "drums") === (what === "percu"))).map((tr) => ({ t: tr.index, name: tr.name, empty: trackEmpty(tr, b, n) }));
  const part = d?.link?.part ? findTrack(sc, d.link.part) : null, want = isBeat(what) ? list.find((x) => x.name === (what === "percu" ? PERCU : GOLPES)) : list.find((x) => x.t === part?.index) ?? list.find((x) => x.name.startsWith("Frases")) ?? list.find((x) => x.empty);
  return { list, pick: want?.empty ? want.t : -1 };
}
/**
 * Escribe en la canción lo que se grabó desde la hoja y lo deja a la vista. `t`: pista, o -1 para una nueva.
 * Devuelve la hoja al día y qué quedó escrito.
 */
export async function writePhrase(port: SongPort, d: ChartDoc, barId: number, n: number, k: Heard1, t: number): Promise<{ doc: ChartDoc; said: string }> {
  if (!toHits(k).length) throw new Error("No oí notas claras. Acércate al micrófono y vuelve a intentar.");
  if (k.what === "cifrado") {
    let names: string[] = [];
    const sc = await port.edit(d.link!.song, (x) => {
      const b0 = barOfId(x, barId), mb = x.masterBars[b0]; if (!mb) throw new Error("Ese compás ya no está en la canción.");
      const L = (mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator, spans = chordSpans(toHits(k), k.bpm, k.offset).filter((c) => c.q >= -0.5 && c.q < n * L - 0.1); names = spans.map((c) => c.name);
      if (!names.length) throw new Error("No reconocí acordes claros. Toca cada uno completo y déjalo sonar.");
      return Array.from({ length: Math.min(n, x.masterBars.length - b0) }, (_, i) => i).flatMap((i) => { const here = spans.filter((c) => Math.floor(Math.max(0, c.q) / L + 1e-6) === i).map((c) => ({ q: Math.max(0, c.q) - i * L, name: c.name })); return here.length ? barChordOps(x, b0 + i, here) : []; });
    });
    return { doc: await putChart({ ...derive(d, sc).doc, t: Date.now() }), said: `Acordes: ${names.join(" · ")}` };
  }
  let at0 = -1, len = n, golpes = false;
  const sc = await port.edit(d.link!.song, (x) => {
    const b = barOfId(x, barId), ops: Op[] = []; if (b < 0) throw new Error("Ese compás ya no está en la canción.");
    golpes = t < 0 && isBeat(k.what);
    const tpl = (d.link!.part && findTrack(x, d.link!.part)) || x.tracks.find((y) => kindOf(y) !== "drums") || x.tracks[0]; at0 = t;
    if (t < 0) {
      at0 = x.tracks.length; const kd = kindOf(tpl), pr = golpes ? PRESETS.find((p) => p.id === "drums")! : PRESETS.find((p) => p.kind === kd && p.program === tpl.playbackInfo.program) ?? PRESETS.find((p) => p.kind === kd) ?? PRESETS[0];
      ops.push({ k: "trackAdd", preset: pr.id, name: golpes ? (k.what === "percu" ? PERCU : GOLPES) : "Frases", ...(kd === "tab" && !golpes ? { tuning: tpl.staves[0].tuning.slice() } : {}) });
    }
    const like = t < 0 ? tpl : x.tracks[t], w = planTake(x, k, b, golpes ? "drums" : like, { min: n, max: n, hand: k.what === "ritmo" && (golpes || like.name === GOLPES) }).w; len = w.bars.length;
    for (let i = x.masterBars.length; i < b + len; i++) ops.push({ k: "barIns", at: i });
    w.bars.forEach((beats, i) => ops.push({ k: "setVoice", t: at0, b: b + i, v: 0, beats }));
    return ops;
  });
  const tr = sc.tracks[at0], ids = new Set(barsLinked(sc, barId, len)), l = d.link!;
  // Una frase por lugar y pista: grabar de nuevo la reemplaza en vez de encimarla.
  const phrases = l.phrases.filter((p) => !(p.tn === tr.name && barsLinked(sc, p.a, p.n).some((x) => ids.has(x)))), f: PhraseRef = { id: `fr-${crypto.randomUUID()}`, t: at0, tn: tr.name, a: barId, n: len, view: defaultView(tr, k.what), label: isBeat(k.what) ? "Ritmo" : "" };
  const covered = l.part === tr.name; // en la hoja de un músico su pista ya se ve sola
  return { doc: await setLink(port, d, { phrases: covered ? l.phrases : [...phrases, f] }, sc), said: `${toHits(k).length} ${isBeat(k.what) ? "golpes" : "notas"} en la pista «${tr.name}»` };
}
/** Tempo de la canción al llegar al compás `b`. */
export function tempoAt(sc: Score, b: number): number { let v = sc.tempo || 100; for (let i = 0; i <= b; i++) for (const a of sc.masterBars[i]?.tempoAutomations ?? []) if (a.type === 0) v = a.value; return v; }
/** Desde el editor: la selección se ve en la hoja en vivo de esta canción (se crea si no hay). */
export async function showLive(sc: Score, song: string, t: number, b0: number, b1: number): Promise<{ title: string; id: string }> {
  finishScore(sc);
  const mine = (await charts()).filter((x) => isLinked(x) && x.link.song === song), d = mine.find((x) => !x.link!.part) ?? await linkedSheet(sc, song), tr = sc.tracks[t], ids = barIds(sc), l = d.link!;
  const f: PhraseRef = { id: `fr-${crypto.randomUUID()}`, t, tn: tr.name, a: ids[b0], n: b1 - b0 + 1, view: defaultView(tr) };
  const next = { ...d, link: { ...l, phrases: [...l.phrases.filter((p) => !(p.tn === tr.name && p.a === f.a)), f] } }, r = await putChart({ ...derive(next, sc).doc, t: Date.now() });
  return { title: r.title, id: r.id };
}
export const chartOrder = (d: ChartDoc) => playOrder(parseChart(d.text));
