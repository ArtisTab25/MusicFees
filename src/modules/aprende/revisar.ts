// Revisor del modelo: mide si la mano de verdad llega a cada nota y arma pruebas para cualquier instrumento, sin canción.
// No dibuja nada: lo usan Aprender (revisar la canción), el Laboratorio y las pruebas automáticas.
import { barrePoints, barreZone, fretSide, fretTargets, keySide, keyTargets, measure, poseFret, poseKeys, type Fault, type FretArgs, type Hand, type KeyArgs } from "./mano";
import { bowNeck, bowPoint, fretPoint, handUnit, isBlack, keyAt, KEY_W, neckOf, stringZ } from "./medidas";
import { asGroups, pianoHands } from "./dosmanos";
import { fingerFrets, fingerKeys, type Fingered, type KeyFingered } from "./fingers";
import { bestHarp, BOWED, bowFingering, fingeringOf, harpString, INSTS, isBowed, NAMES, nameOf, type BowedId, type Fingering, type InstId } from "./digitacion";
import { bestTone, sayPress, squeeze } from "./acordeon";
import { isLuth, LUTHS, type LuthId } from "./cuerdas3d";
import { tuningFor } from "./registro";
import { fretEvents } from "../../transcribe/fretting";

export type FretKind = "acoustic" | "electric" | "single" | "twin" | "bass" | LuthId;
export type Kind = FretKind | "keys" | InstId;
export const isFret = (k: string): k is FretKind => k === "acoustic" || k === "electric" || k === "single" || k === "twin" || k === "bass" || isLuth(k);
export interface Hands { L: Hand; R: Hand }
export interface Problem { kind: Fault["kind"] | "sindedo" | "repetido" | "fuera"; text: string; /** dedo que falla (1 índice … 4 meñique) y, si choca con otro, cuál */ finger?: number; other?: number }
type FHit = Pick<Fingered, "string" | "fret" | "finger" | "barre" | "out">;
type KHit = Pick<KeyFingered, "midi" | "finger" | "hand">;

/** Posición de la mano y qué pisa cada dedo. Con solo cuerdas al aire la mano se queda donde estaba. */
export function handOf(hits: FHit[], prev: number, pos?: number): { pos: number; press: FretArgs["press"]; barre: number[] } {
  const on = hits.filter((h) => h.fret > 0 && h.finger > 0), bar = on.find((h) => h.barre), press: FretArgs["press"] = new Map();
  for (const h of on) if (!h.barre || h.finger !== 1) press.set(h.finger, { s: h.string - 1, f: h.fret });
  return { pos: pos || (on.length ? (bar ? bar.fret : Math.max(1, Math.min(...on.map((h) => h.fret - h.finger + 1)))) : prev), press, barre: on.filter((h) => h.barre).map((h) => h.string - 1) };
}
const DEDO = ["", "índice", "medio", "anular", "meñique"], DEDO5 = ["", "pulgar", "índice", "medio", "anular", "meñique"];
const say = (f: Fault, names: string[]): Problem => ({ kind: f.kind, finger: f.finger, other: f.other, text: f.kind === "lejos" ? `el ${names[f.finger]} queda a ${f.d.toFixed(1).replace(".", ",")} cm de su nota` : `el ${names[f.finger]} y el ${names[f.other!]} se enciman` });
const pick = (h: Hands, side: number) => (h.L.thumbSide === side ? h.L : h.R);

/** Devuelve la función que revisa golpes en un mástil (con trastes o de arco). */
export function fretChecker(kind: FretKind | BowedId, strings: number, frets: number, hands: Hands, size = 1): (hits: FHit[], pos?: number) => Problem[] {
  const bow = isBowed(kind as InstId), g = bow ? bowNeck(kind as BowedId) : neckOf(strings, frets, kind === "bass"), unit = handUnit(kind, g.L), u = unit * size * 0.01, zOf = (s: number, x: number) => stringZ(strings, s, g.widthAt(Math.max(0, x))), side = Math.sign(zOf(strings - 1, 0)) || -1, hand = pick(hands, fretSide(side));
  const fretX = (f: number) => (bow ? bowPoint(g.L, f) : fretPoint(g.L, f)); let prev = 1; const memo = new Map<string, Problem[]>();
  return (hits, pos) => {
    const to = handOf(hits, prev, pos); prev = to.pos; const key = JSON.stringify([to.pos, [...to.press], to.barre, hits.map((h) => [h.string, h.fret, h.out])]); const had = memo.get(key); if (had) return had;
    const out: Problem[] = hits.filter((h) => h.out).map((h) => ({ kind: "sindedo", text: `ningún dedo alcanza el traste ${h.fret} de la cuerda ${strings + 1 - h.string}` }));
    if (to.press.size || to.barre.length) {
      const o: FretArgs = { fretX, zOf, halfW: (x) => g.widthAt(x) / 2, side, pos: to.pos, press: to.press, barre: to.barre, strings, unit }, p = poseFret(hand, o, size);
      const r = measure(hand, p, [...fretTargets(o, u)].map(([finger, z]) => ({ finger, at: z.t, x: [z.x0, z.x1] as [number, number] })), to.barre.length > 1 ? { at: barrePoints(o, u), x: barreZone(o, u) } : undefined);
      const seen = new Set<string>(); for (const f of r.faults) { const t = say(f, DEDO); if (!seen.has(`${f.kind}${f.finger}${f.other}`)) out.push(t); seen.add(`${f.kind}${f.finger}${f.other}`); }
      const on = hits.filter((h) => h.fret > 0 && h.finger > 0 && !h.barre), dup = on.find((h, i) => on.some((x, k) => k < i && x.finger === h.finger && !(bow && x.fret === h.fret && Math.abs(x.string - h.string) === 1))); if (dup) out.push({ kind: "repetido", finger: dup.finger, text: `el ${DEDO[dup.finger]} está en dos notas a la vez` });
    }
    memo.set(key, out); return out;
  };
}
/** Lo mismo en el teclado, para las dos manos. */
export function keyChecker(hands: Hands, size = 1): (hits: KHit[]) => Problem[] {
  const memo = new Map<string, Problem[]>(), u = (KEY_W / 0.0235) * size * 0.01;
  return (hits) => {
    const key = hits.map((h) => `${h.hand}${h.finger}${h.midi}`).join(); const had = memo.get(key); if (had) return had; const out: Problem[] = [];
    for (const h of hits) if (h.midi < 21 || h.midi > 108) out.push({ kind: "fuera", text: `${nameOf(h.midi)} no existe en un piano de 88 teclas` });
    for (const right of [true, false]) {
      const on = hits.filter((h) => (h.hand === "R") === right && h.midi >= 21 && h.midi <= 108), name = right ? "derecha" : "izquierda", fg = on.filter((h) => h.finger > 0); if (!on.length) continue;
      if (fg.length < on.length) out.push({ kind: "sindedo", text: `mano ${name}: más de cinco notas a la vez` });
      if (new Set(fg.map((h) => h.finger)).size < fg.length) out.push({ kind: "repetido", text: `mano ${name}: un dedo en dos teclas` });
      const press = new Map(fg.map((h) => [h.finger, h.midi])), last = fg[fg.length - 1]; if (!last) continue;
      const o: KeyArgs = { keyW: KEY_W, xOf: keyAt, isBlack, press, anchor: keyAt(last.midi) - (right ? 1 : -1) * (last.finger - 1) * KEY_W * 1.05 }, hand = pick(hands, keySide(right)), p = poseKeys(hand, o, right, size);
      for (const f of measure(hand, p, [...keyTargets(o, u)].map(([finger, z]) => ({ finger: finger - 1, at: z.t, z: [z.z0, z.z1] as [number, number] }))).faults) out.push({ ...say(f, DEDO5.slice(1)), text: `mano ${name}: ${say(f, DEDO5.slice(1)).text}` });
    }
    memo.set(key, out); return out;
  };
}

// ---------- pruebas sin canción ----------
export type Mode = "nota" | "acorde" | "escala";
export const MODES: [Mode, string][] = [["nota", "Notas"], ["acorde", "Acordes"], ["escala", "Escalas"]];
export const CHORDS: Record<string, [string, number[]]> = { mayor: ["mayor", [0, 4, 7]], menor: ["menor", [0, 3, 7]], septima: ["séptima", [0, 4, 7, 10]], maj7: ["mayor séptima", [0, 4, 7, 11]], sus4: ["sus4", [0, 5, 7]], dis: ["disminuido", [0, 3, 6]] };
export const SCALE: Record<string, [string, number[]]> = { mayor: ["mayor", [0, 2, 4, 5, 7, 9, 11]], menor: ["menor", [0, 2, 3, 5, 7, 8, 10]], penta: ["pentatónica menor", [0, 3, 5, 7, 10]], blues: ["blues", [0, 3, 5, 6, 7, 10]] };
/** Tres zonas del instrumento: grave, media y aguda (o tramos del mástil). */
export const placesOf = (k: Kind): string[] => (isFret(k) ? ["Trastes 1–4", "Trastes 5–8", "Trastes 9–12"] : isBowed(k as InstId) ? ["Primera posición", "Media", "Aguda"] : k === "keys" ? ["Izquierda", "Derecha", "Derecha aguda"] : ["Graves", "Medias", "Agudas"]);
export interface Step { text: string; frets?: Fingered[]; pos?: number; keys?: KeyFingered[]; inst?: { p: number; f: Fingering | null }[]; mark?: string }
const uniq = (a: number[]) => [...new Set(a)];
const POLY = ["harp", "bars", "harmonica", "keysmall", "buttons"];

/** Cómo se tocan esas notas en un instrumento de arco, de viento, de láminas o arpa. */
function arrangeInst(id: InstId, evs: number[][]): Step[] {
  if (isBowed(id)) return bowFingering(id, evs).map((x, i) => ({ pos: x.pos, frets: x.notes.map((n) => ({ string: n.string + 1, fret: n.semi, finger: n.finger })), inst: x.notes.length ? undefined : evs[i].map((p) => ({ p, f: null })), text: x.notes.length ? x.notes.map((n) => `${nameOf(n.midi)}: ${n.finger ? DEDO[n.finger] : "al aire"}`).join(" + ") : `${evs[i].map(nameOf).join(" + ")}: no se puede tocar junto` }));
  if (id === "accordion_btn") { const t = bestTone(evs), pr = squeeze(evs, t); return pr.map((x, i) => ({ text: `${evs[i].map(nameOf).join(" + ")}: ${sayPress(x)}`, inst: evs[i].map((p, k) => ({ p, f: x.btns.length && !(k && x.missing) ? { keys: k ? [] : [x.push ? "push" : "pull", ...x.btns.map((q) => `B${q.row}-${q.col}`)], text: "" } : null })), mark: x.push ? "cerrando" : "abriendo" })); }
  const hk = id === "harmonica" ? bestHarp(evs.flat()) : 0;
  return evs.map((e) => { const inst = e.map((p) => ({ p, f: id === "harp" ? { keys: [`N${harpString(p, false).string}`], text: "" } : fingeringOf(id, p, hk) })), ks = inst.flatMap((x) => x.f?.keys ?? []); return { inst, mark: ks.includes("blow") ? "sopla" : ks.includes("draw") ? "aspira" : "", text: inst.map((x) => `${nameOf(x.p)}${x.f?.text ? `: ${x.f.text}` : x.f ? "" : ": sin digitación"}`).join(" + ") }; });
}
/** Acomoda una melodía (o cualquier serie de golpes) en un instrumento: cuerda, traste, dedos o llaves. Nada cambia de altura. */
export function arrange(kind: Kind, evs: number[][], maxFret = 14): (Step & { midis: number[] })[] {
  if (isFret(kind)) { const T = tuningFor(kind)!, low = T.slice().reverse(), n = T.length, put = fretEvents(evs, T, maxFret).placed; return fingerFrets(put.map((l) => l.map((x) => ({ string: x.str, fret: x.fret })))).map((frets) => ({ frets, midis: frets.map((x) => low[x.string - 1] + x.fret), text: frets.map((x) => `${nameOf(low[x.string - 1] + x.fret)}: cuerda ${n + 1 - x.string}, ${x.fret ? `traste ${x.fret}${x.finger ? `, ${DEDO[x.finger]}` : ""}` : "al aire"}`).join(" + ") })); }
  if (kind === "keys") return pianoHands(asGroups(evs)).map((keys, i) => ({ keys, midis: evs[i], text: keys.map((k) => `${nameOf(k.midi)}: ${DEDO5[k.finger] ?? ""} de la ${k.hand === "R" ? "derecha" : "izquierda"}`).join(" + ") }));
  return arrangeInst(kind as InstId, evs).map((s, i) => ({ ...s, midis: evs[i] }));
}

/** Los golpes de una prueba. `root` 0–11 (Do = 0); `q` = tipo de acorde o de escala. */
export function stepsFor(kind: Kind, mode: Mode, place: number, root = 0, q = "mayor"): Step[] {
  const ivs = (mode === "acorde" ? CHORDS : SCALE)[q]?.[1] ?? [0, 4, 7], pcs = ivs.map((i) => (root + i) % 12), inPcs = (m: number) => pcs.includes(((m % 12) + 12) % 12);
  if (isFret(kind)) {
    const tuning = tuningFor(kind)!.slice().reverse(), n = tuning.length, pos = [1, 5, 9][place], evs: { string: number; fret: number }[][] = [];
    if (mode === "nota") for (let s = 1; s <= n; s++) for (let f = pos; f < pos + 4; f++) evs.push([{ string: s, fret: f }]);
    else if (mode === "escala") { const all = tuning.flatMap((t, i) => [0, 1, 2, 3].map((k) => ({ string: i + 1, fret: pos + k, m: t + pos + k })).concat(pos === 1 ? [{ string: i + 1, fret: 0, m: t }] : []).filter((x) => inPcs(x.m))).sort((a, b) => a.m - b.m || b.string - a.string); all.forEach((x, i) => { if (!i || all[i - 1].m !== x.m) evs.push([{ string: x.string, fret: x.fret }]); }); }
    else {
      // El acorde que cabe en ese tramo: en cada cuerda la nota más cercana al índice, desde el bajo. Se queda el que alcanza la mano.
      const max = kind === "bass" ? 2 : n, tries: { string: number; fret: number }[][] = [];
      // Primero con la raíz en el bajo; si no se puede (mandolina, ukulele…), en otra inversión.
      const good = (l: typeof tries) => l.filter((c) => fingerFrets([c])[0].every((x) => !x.out) && new Set(c.map((x) => (tuning[x.string - 1] + x.fret) % 12)).size >= Math.min(max, 3, pcs.length)).sort((a, b) => b.length - a.length)[0];
      for (const rooted of [true, false]) if (!good(tries)) for (let from = 0; from <= n - 2; from++) for (const span of [2, 3]) { const c: { string: number; fret: number }[] = []; for (let s = from; s < n && c.length < max; s++) { const fs = (pos === 1 ? [0] : []).concat(Array.from({ length: span + 1 }, (_, k) => pos + k)).filter((f) => inPcs(tuning[s] + f)); if (!fs.length) continue; const bass = rooted && !c.length ? fs.find((f) => (tuning[s] + f) % 12 === root) : fs[0]; if (bass === undefined) break; c.push({ string: s + 1, fret: bass }); } if (c.length >= Math.min(max, 3)) tries.push(c); }
      const ok = good(tries); if (ok) evs.push(ok);
    }
    const fg = fingerFrets(evs); return fg.map((frets) => ({ frets, text: mode === "acorde" ? `${NAMES[root]} ${CHORDS[q][0]}: ${frets.map((x) => (x.fret ? `cuerda ${n + 1 - x.string}, traste ${x.fret}${x.finger ? ` (${DEDO[x.finger]})` : ""}` : `cuerda ${n + 1 - x.string} al aire`)).join(" · ")}` : `${nameOf(tuning[frets[0].string - 1] + frets[0].fret)}: cuerda ${n + 1 - frets[0].string}, ${frets[0].fret ? `traste ${frets[0].fret}${frets[0].finger ? `, ${DEDO[frets[0].finger]}` : ""}` : "al aire"}` }));
  }
  if (kind === "keys") {
    const hand = place ? "R" as const : "L" as const, lo = [36, 60, 84][place], evs = mode === "nota" ? Array.from({ length: 24 }, (_, i) => [lo + i]) : mode === "acorde" ? [ivs.map((i) => lo + root + i), ivs.slice(1).map((i) => lo + root + i).concat(lo + root + 12)] : uniq([...ivs, 12]).map((i) => [lo + root + i]);
    return fingerKeys(evs.map((e) => e.map((midi) => ({ midi, hand })))).map((keys) => ({ keys, text: keys.map((k) => `${nameOf(k.midi)} con ${DEDO5[k.finger] ?? "ningún dedo"}`).join(" · ") }));
  }
  const id = kind as InstId, I = INSTS[id], third = (I.hi - I.lo) / 3, a = Math.ceil(I.lo + third * place), b = place === 2 ? I.hi : Math.floor(I.lo + third * (place + 1)), range = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (isBowed(id)) {
    const top = BOWED[id][3] + [7, 14, 21][place], from = BOWED[id][0] + [0, 5, 12][place], r = Array.from({ length: top - from + 1 }, (_, i) => from + i), evs = mode === "nota" ? r.map((m) => [m]) : mode === "escala" ? r.filter(inPcs).map((m) => [m]) : r.filter((m) => (m % 12) === root).flatMap((m) => ivs.slice(1).filter((i) => m + i <= top).map((i) => [m, m + i]));
    return arrangeInst(id, evs).filter((x) => mode !== "acorde" || x.frets!.length);
  }
  const poly = POLY.includes(I.family), chord = range.filter((m) => m % 12 === root).map((m) => ivs.map((i) => m + i).filter((m) => m <= I.hi)).filter((c) => c.length === ivs.length)[0] ?? range.filter(inPcs).slice(0, 3), evs = mode === "nota" ? range.map((m) => [m]) : mode === "escala" ? range.filter(inPcs).map((m) => [m]) : poly ? [chord] : chord.map((m) => [m]);
  return arrangeInst(id, evs);
}
/** Revisa un golpe del Laboratorio. */
export function checker(kind: Kind, hands: Hands, size = 1): (s: Step) => Problem[] {
  const fuera = (s: Step): Problem[] => (s.inst ?? []).filter((x) => !x.f).map((x) => ({ kind: "fuera", text: `no hay digitación para ${nameOf(x.p)}` }));
  if (kind === "keys") { const c = keyChecker(hands, size); return (s) => c(s.keys ?? []); }
  if (isFret(kind)) { const c = fretChecker(kind, tuningFor(kind)!.length, isLuth(kind) ? LUTHS[kind].frets : 22, hands, size); return (s) => c(s.frets ?? []); }
  if (isBowed(kind)) { const c = fretChecker(kind, 4, 24, hands, size); return (s) => [...fuera(s), ...(s.frets?.length ? c(s.frets, s.pos) : [])]; }
  return fuera;
}
export interface Cell { total: number; bad: { step: string; root: number; q: string; why: string }[] }
/** Una casilla del Laboratorio: ese modo en esa zona, en todos los tonos. */
export function runCell(kind: Kind, mode: Mode, place: number, check: (s: Step) => Problem[]): Cell {
  const c: Cell = { total: 0, bad: [] }, qs = mode === "nota" ? [""] : Object.keys(mode === "acorde" ? CHORDS : SCALE);
  for (const q of qs) for (let root = 0; root < (mode === "nota" ? 1 : 12); root++) for (const s of stepsFor(kind, mode, place, root, q)) { c.total++; const p = check(s); if (p.length) c.bad.push({ step: s.text, root, q, why: p[0].text }); }
  return c;
}
/** Todos los instrumentos con digitación que se pueden revisar solos, en el orden del Laboratorio. */
export const KINDS: Kind[] = ["acoustic", "electric", "single", "twin", "bass", ...(["classical", "requinto", "bajosexto", "vihuela", "guitarron", "jarana", "tres", "cuatro", "cuatropr", "charango", "ukulele", "mandolin", "banjo"] as LuthId[]), "keys", ...(Object.keys(INSTS) as InstId[])];
export const kindName = (k: Kind) => (k === "acoustic" ? "Guitarra acústica" : k === "electric" ? "Guitarra eléctrica" : k === "single" ? "Eléctrica de un corte" : k === "twin" ? "Eléctrica de dos cuernos" : k === "bass" ? "Bajo eléctrico" : k === "keys" ? "Piano / teclado" : isLuth(k) ? LUTHS[k].name : INSTS[k].name);
