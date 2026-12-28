// Digitaciones de vientos, metales y cuerdas frotadas (fase 18). Todo son tablas y cuentas: sin pantalla ni 3D.
// Maderas: digitaciones básicas de las tablas públicas del Woodwind Fingering Guide (wfg.woodwind.org).
// Metales: salen de la serie de armónicos (cada pistón baja la nota 2, 1 o 3 semitonos; la vara, 1 por posición).

import { sayPress, squeeze } from "./acordeon";

export type InstId =
  | "flute" | "piccolo" | "recorder" | "clarinet" | "sax_sop" | "sax_alto" | "sax_tenor" | "sax_bari"
  | "trumpet" | "horn" | "tuba" | "trombone" | "panflute" | "harmonica"
  | "violin" | "viola" | "cello" | "contrabass" | "harp" | "marimba" | "vibes" | "xylophone" | "glock"
  | "oboe" | "english_horn" | "bassoon" | "charcheta" | "sousaphone" | "accordion" | "accordion_btn" | "melodica";
export type Family = "wood" | "valves" | "slide" | "pipes" | "harmonica" | "bowed" | "harp" | "bars" | "keysmall" | "buttons";
export interface Inst { id: InstId; name: string; family: Family; /** Escrita = suena + write. */ write: number; tone: string; lo: number; hi: number }

const I = (id: InstId, name: string, family: Family, write: number, tone: string, lo: number, hi: number): Inst => ({ id, name, family, write, tone, lo, hi });
/** `lo`–`hi`: lo que la tabla sabe digitar, en alturas que suenan (MIDI). */
export const INSTS: Record<InstId, Inst> = {
  flute: I("flute", "Flauta traversa", "wood", 0, "do", 59, 96),
  piccolo: I("piccolo", "Flautín (píccolo)", "wood", -12, "do", 74, 108),
  recorder: I("recorder", "Flauta dulce soprano", "wood", -12, "do", 72, 96),
  clarinet: I("clarinet", "Clarinete en si♭", "wood", 2, "si♭", 50, 89),
  sax_sop: I("sax_sop", "Saxofón soprano", "wood", 2, "si♭", 56, 88),
  sax_alto: I("sax_alto", "Saxofón alto", "wood", 9, "mi♭", 49, 81),
  sax_tenor: I("sax_tenor", "Saxofón tenor", "wood", 14, "si♭", 44, 76),
  sax_bari: I("sax_bari", "Saxofón barítono", "wood", 21, "mi♭", 36, 69),
  trumpet: I("trumpet", "Trompeta en si♭", "valves", 2, "si♭", 52, 86),
  horn: I("horn", "Corno francés (doble)", "valves", 7, "fa", 35, 77),
  tuba: I("tuba", "Tuba en si♭", "valves", 0, "do", 28, 65),
  trombone: I("trombone", "Trombón de vara", "slide", 0, "do", 40, 77),
  panflute: I("panflute", "Flauta de pan", "pipes", 0, "do", 55, 96),
  harmonica: I("harmonica", "Armónica diatónica", "harmonica", 0, "do", 55, 101),
  oboe: I("oboe", "Oboe", "wood", 0, "do", 58, 89), english_horn: I("english_horn", "Corno inglés", "wood", 7, "fa", 51, 82), bassoon: I("bassoon", "Fagot", "wood", 0, "do", 34, 70),
  charcheta: I("charcheta", "Charcheta (saxor en mi♭)", "valves", 9, "mi♭", 45, 77), sousaphone: I("sousaphone", "Sousafón", "valves", 0, "do", 28, 65),
  accordion: I("accordion", "Acordeón de teclas", "keysmall", 0, "do", 53, 93), accordion_btn: I("accordion_btn", "Acordeón de botones", "buttons", 0, "do", 52, 95), melodica: I("melodica", "Melódica", "keysmall", 0, "do", 53, 84),
  violin: I("violin", "Violín", "bowed", 0, "do", 55, 103),
  viola: I("viola", "Viola", "bowed", 0, "do", 48, 91),
  cello: I("cello", "Violonchelo", "bowed", 0, "do", 36, 81),
  contrabass: I("contrabass", "Contrabajo", "bowed", 0, "do", 28, 67),
  harp: I("harp", "Arpa", "harp", 0, "do", 24, 103),
  marimba: I("marimba", "Marimba", "bars", 0, "do", 36, 96),
  vibes: I("vibes", "Vibráfono", "bars", 0, "do", 53, 89),
  xylophone: I("xylophone", "Xilófono", "bars", 0, "do", 65, 108),
  glock: I("glock", "Carillón", "bars", 0, "do", 79, 108),
};
const BY_PROGRAM: Record<number, InstId> = { 9: "glock", 11: "vibes", 12: "marimba", 13: "xylophone", 21: "accordion", 68: "oboe", 69: "english_horn", 70: "bassoon", 22: "harmonica", 40: "violin", 41: "viola", 42: "cello", 43: "contrabass", 46: "harp", 56: "trumpet", 57: "trombone", 58: "tuba", 59: "trumpet", 60: "horn", 64: "sax_sop", 65: "sax_alto", 66: "sax_tenor", 67: "sax_bari", 71: "clarinet", 72: "piccolo", 73: "flute", 74: "recorder", 75: "panflute" };
/** Instrumento para un sonido General MIDI. Las secciones de arcos (44, 45, 48–51) se eligen por su registro, si van a una voz. */
export function instOf(program: number, pitches: number[] = [], maxAtOnce = 1, name = ""): InstId | null {
  // Varios instrumentos comparten sonido: el nombre de la pista dice cuál es.
  const n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), by = ([[/charchet|saxor|armonia de banda/, "charcheta"], [/sousaf/, "sousaphone"], [/melodica/, "melodica"], [/botones|norteno|diatonic/, "accordion_btn"]] as [RegExp, InstId][]).find(([r]) => r.test(n))?.[1];
  if (by && ({ charcheta: [60, 58, 57], sousaphone: [58], melodica: [22, 21], accordion_btn: [21] } as Record<string, number[]>)[by].includes(program)) return by;
  if (BY_PROGRAM[program]) return BY_PROGRAM[program];
  if ([44, 45, 48, 49].includes(program) && pitches.length && maxAtOnce <= 2) { const lo = Math.min(...pitches); return lo >= 55 ? "violin" : lo >= 48 ? "viola" : lo >= 36 ? "cello" : "contrabass"; }
  if (program === 61 && pitches.length && maxAtOnce === 1) return Math.min(...pitches) >= 52 ? "trumpet" : "trombone";
  return null;
}

export interface Fingering { /** Piezas que se aprietan, por su nombre en el modelo 3D. */ keys: string[]; text: string; /** Otra forma común de la misma nota. */ alt?: string }

// ---------- maderas ----------
// Escritura corta: «T 123|123Eb» = pulgar, izquierda 1-2-3, derecha 1-2-3 y la llave de mi♭.
const parse = (code: string): string[] => {
  const [l, r = ""] = code.split("|"), out: string[] = [];
  const side = (s: string, h: "L" | "R") => { let rest = s; for (const k of ["II", "tD#", "tD", "s4", "sE", "sBb", "hF#", "pEb", "pD", "pF", "T½", "7½", "6½", "½", "C#", "F#", "G#", "Bb", "Eb"]) if (rest.includes(k)) { rest = rest.replace(k, " "); out.push(k === "½" ? "L½" : k); } for (const ch of rest) if (/\d/.test(ch)) out.push(h + ch); else if (/[A-Za-z]/.test(ch)) out.push(ch); };
  side(l, "L"); side(r, "R");
  return out;
};
type Table = Record<number, string>;
const run = (from: number, codes: string[]): Table => Object.fromEntries(codes.map((c, i) => [from + i, c]));
const FLUTE1 = ["T 123|---Eb", "T 123G#|---Eb", "T 12-|---Eb", "T 1--|1--Eb", "T 1--|---Eb", " 1--|---Eb", " ---|---Eb"]; // sol a do♯
const FLUTE: Table = {
  ...run(59, ["T 123|123B", "T 123|123C", "T 123|123C#", "T 123|123", "T 123|123Eb", "T 123|12-Eb", "T 123|1--Eb", "T 123|--3Eb", ...FLUTE1]),
  ...run(74, ["T -23|123", "T -23|123Eb", "T 123|12-Eb", "T 123|1--Eb", "T 123|--3Eb", ...FLUTE1]),
  ...run(86, ["T -23|---Eb", "T 123G#|123Eb", "T 12-|12-Eb", "T 1-3|1--Eb", "T 1-3|--3Eb", " 123|---Eb", " -23G#|---Eb", "T -2-|1--Eb", "T ---|1--tD", "T 1-3|---tD#", " 123G#|1--"]),
};
const CLAR: Table = {
  ...run(52, ["T 123|123E", "T 123|123F", "T 123|123F#", "T 123|123", "T 123|123G#", "T 123|12-", "T 123|1--", "T 123|-2-", "T 123|---", "T 123C#|---", "T 12-|---", "T 12-|---s4", "T 1--|---", "T ---|---", " 1--|---", " ---|---", " g---|---", " A---|---", "O A---|---"]),
  ...run(71, ["OT 123|123E", "OT 123|123F", "OT 123|123F#", "OT 123|123", "OT 123|123G#", "OT 123|12-", "OT 123|1--", "OT 123|-2-", "OT 123|---", "OT 123C#|---", "OT 12-|---", "OT 12-|---s4", "OT 1--|---", "OT ---|---"]),
  ...run(85, ["OT -23|12-", "OT -23|1--G#", "OT -23|1-bG#", "OT -23|---G#", "OT -23C#|---G#", "OT -2-|---G#", "OT -2-|12-G#"]),
};
const SAX_BODY = ["123|123", "123|123Eb", "123|12-", "123|1--", "123|-2-", "123|---", "123G#|---", "12-|---", "12-|---sBb", "1--|---", "-2-|---", "---|---"]; // re a do♯
const SAX: Table = {
  ...run(57, ["a123|123C", "123Bb|123C", "123B|123C", "123|123C", "123C#|123C", ...SAX_BODY]),
  ...run(74, SAX_BODY.map((c) => "O" + c)),
  ...run(86, ["OpD---|---", "OpDpEb---|---", "OpDpEb---|sE---", "OpDpEbpF---|sE---", "OpDpEbpF---|sEhF#---"]),
};
const REC: Table = run(60, ["T 123|4567", "T 123|4567½", "T 123|456-", "T 123|456½-", "T 123|45--", "T 123|4-67", "T 123|-56-", "T 123|----", "T 12-|456½-", "T 12-|----", "T 1-3|4---", "T 1--|----", "T -2-|----", " 12-|----", " -2-|----", " -23|456-", "T½ 123|45--", "T½ 123|4-6-", "T½ 123|-5--", "T½ 123|----", "T½ 12-|4---", "T½ 12-|----", "T½ 12-|456-", "T½ 12-|45--", "T½ 1--|45--"]);
// Oboe (sistema de conservatorio): «½» = medio hoyo del índice; I y II, llaves de octava.
const OBOE: Table = run(58, ["123Bb|123C", "123B|123C", "123|123C", "123|123C#", "123|123", "123|123Eb", "123|12-", "123|12F-", "123|1--", "123|---", "123G#|---", "12-|---", "12-|1--", "1--|---", "1--|1--", "½23|123C#", "½23|123", "½23|123Eb", "I123|12-", "I123|12F-", "I123|1--", "I123|---", "I123G#|---", "II12-|---", "II12-|1--", "II1--|---", "II1--|1--", "-23|1--C", "½23|-2-C", "½23|-23Eb", "I½23G#|-23Eb", "I½2-G#|-23Eb"]);
// Fagot (sistema Heckel): pulgar izquierdo : hoyos izquierda : hoyos derecha : otras llaves.
const BSN = ["tBb tB tC tD:123:123:rE F", "tB tC tD:123:123:rE F", "tC tD:123:123:rE F", "tC tD:123:123:lC# rE F", "tD:123:123:rE F", "tD:123:123:lEb rE F", "W:123:123:rE F", "W:123:123:F", "W:123:123:rF# F", "W:123:123:", "W:123:123:G#", "W:123:12-:", "W:123:12-:rBb", "W:123:1--:", "W:123:---:", "tD tC# W:123:---:", "W:12-:---:", "W:1-3:---:", "W:1--:---:", "W:---:---:", "W:½23:123:rF# F", "W:½23:123:lEb", "W:½23:123:G#", ":123:12-:", ":123:12-:rBb", ":123:1--:", ":123:---:", "tD tC#:123:---:", ":12-:---:", ":12-:123:", ":1-3:123:lEb", ":1-3:12-:lEb", ":-23:12-:lEb rBb", "W:½23:1--:lEb F", "W:½23:--3:lEb", "ta tC#:123:--3:lEb", "ta tC#:123:12-:lEb F"];
const bassoon = (p: number): string[] | null => { const c = BSN[p - 34]; if (!c) return null; const [t, l, r, x] = c.split(":"), sp = (s: string) => s.split(" ").filter(Boolean), hol = (s: string, h: string) => [...s].flatMap((ch) => (ch === "-" ? [] : [ch === "½" ? "L½" : h + ch])); return [...sp(t), ...hol(l, "L"), ...hol(r, "R"), ...sp(x)]; };
const WOOD: Partial<Record<InstId, Table>> = { flute: FLUTE, piccolo: FLUTE, clarinet: CLAR, sax_sop: SAX, sax_alto: SAX, sax_tenor: SAX, sax_bari: SAX, recorder: REC, oboe: OBOE, english_horn: OBOE };
const KEYNAME: Record<string, string> = {
  T: "pulgar", "T½": "pulgar a medio hoyo", O: "llave de octava", g: "llave de la♭", A: "llave de la", "C#": "llave de do♯", "F#": "llave de fa♯", "G#": "llave de sol♯", Bb: "llave de si♭", Eb: "llave de mi♭",
  C: "llave de do", B: "llave de si", E: "llave de mi", F: "llave de fa", a: "llave de la grave", b: "llavecita entre 1 y 2", s4: "llave lateral de abajo", tD: "llave de trino de re", "tD#": "llave de trino de re♯",
  pD: "palma de re", pEb: "palma de mi♭", pF: "palma de fa", sE: "lateral de mi", sBb: "lateral de si♭", I: "primera llave de octava", II: "segunda llave de octava", "L½": "índice izquierdo a medio hoyo", W: "llave de susurro (pulgar)", tBb: "pulgar: si♭ grave", tB: "pulgar: si grave", tC: "pulgar: do grave", tD2: "", "tC#": "pulgar: do♯", ta: "pulgar: llave de la", "lC#": "meñique: do♯", lEb: "meñique: mi♭", rE: "pulgar derecho: mi", rBb: "pulgar derecho: si♭", "rF#": "pulgar derecho: fa♯", "hF#": "llave de fa♯ agudo", "7½": "último hoyo doble a la mitad", "6½": "sexto hoyo doble a la mitad",
} as Record<string, string>;
/** Otras digitaciones estándar de las maderas, por nota escrita. Solo las que traen las tablas y afinan bien. */
const ALT_FLUTE: Record<number, string[]> = { 70: ["TBb 1--|---Eb"], 82: ["TBb 1--|---Eb"], 66: ["T 123|-2-Eb"], 78: ["T 123|-2-Eb"] };
const ALT_CLAR: Record<number, string[]> = { 63: ["T 1--|1--"], 82: ["OT 1--|1--"], 59: ["T 123|1-b"], 78: ["OT 123|1-b"] };
const ALT_SAX: Record<number, string[]> = { 70: ["1b-|---", "1--|1--"], 82: ["O1b-|---", "O1--|1--"] };
const ALT_REC: Record<number, string[]> = { 71: ["T -23|----"] };
const ALT_OBOE: Record<number, string[]> = { 65: ["123|1-3"], 77: ["I123|1-3"] };
export function woodAlts(id: InstId, p: number): Fingering[] {
  const w = p + INSTS[id].write, T = id === "flute" || (id === "piccolo" && w >= 62) ? ALT_FLUTE : id === "clarinet" ? ALT_CLAR : id.startsWith("sax") ? ALT_SAX : id === "recorder" ? ALT_REC : id === "oboe" || id === "english_horn" ? ALT_OBOE : null;
  return (T?.[w] ?? []).map((c) => { const keys = parse(c); return { keys, text: woodText(keys, id).replace("llavecita entre 1 y 2", id.startsWith("sax") ? "llavecita bis" : "llavecita entre 1 y 2").replace("llave de si♭", id === "flute" || id === "piccolo" ? "palanca de si♭ (pulgar)" : "llave de si♭") }; });
}
function woodText(keys: string[], id: InstId): string {
  const hand = (h: string) => keys.filter((k) => k[0] === h && /\d/.test(k[1] ?? "") && k.length === 2).map((k) => k[1]).join("-"), l = hand("L"), r = hand("R"), extra = keys.filter((k) => !/^[LR]\d$/.test(k)).map((k) => (k === "O" && id === "clarinet" ? "llave de registro" : id === "bassoon" && k === "tD" ? "pulgar: re grave" : KEYNAME[k] ?? k));
  if (!keys.length) return "todo abierto";
  if (id === "recorder") return [`hoyos ${[l, r].filter(Boolean).join(" y ") || "abiertos"}`, ...extra].join(", ");
  return [l && `izquierda ${l}`, r && `derecha ${r}`, ...extra].filter(Boolean).join(", ");
}

// ---------- metales ----------
const VALVES = [[], ["2"], ["1"], ["1", "2"], ["2", "3"], ["1", "3"], ["1", "2", "3"]] as string[][];
/** Armónico más cercano hacia arriba (en `parts`) y cuántos semitonos hay que bajar. */
const down = (p: number, parts: number[], from = 0) => { for (const x of parts) if (x - p >= from && x - p <= 6) return x - p; return -1; };
const HARM = (base: number) => [12, 19, 24, 28, 31, 36, 40, 43].map((x) => base + x);
const TBN = [34, 46, 53, 58, 62, 65, 70, 74, 77];
/** Posiciones de la vara (1–7) que dan la nota, de la más usada a la menos. */
export function slidePositions(p: number): number[] {
  const all = TBN.filter((x) => x - p >= 0 && x - p <= 6).map((x) => x - p + 1);
  if (p === 66) return [3, 5]; // fa♯4 se toca en 3.ª (alta), sobre el armónico de la♭
  return all;
}
export function valvesOf(id: "trumpet" | "horn" | "tuba" | "charcheta" | "sousaphone", p: number): string[] | null {
  const w = p + INSTS[id].write;
  if (id === "horn" && w >= 68) { const d = down(w, [72, 77, 79, 84]); return d < 0 ? null : ["T", ...VALVES[d]]; }
  const d = down(w, id === "horn" ? [48, 55, 60, 64, 67] : id === "tuba" || id === "sousaphone" ? [34, 41, 46, 50, 53, 58, 62, 65] : HARM(48));
  return d < 0 ? null : VALVES[d];
}

// ---------- armónica ----------
const BLOW = [0, 4, 7, 12, 16, 19, 24, 28, 31, 36], DRAW = [2, 7, 11, 14, 17, 21, 23, 26, 29, 33];
const BENDS: Record<string, number> = { "1d": 1, "2d": 2, "3d": 3, "4d": 1, "6d": 1, "8b": 1, "9b": 1, "10b": 2 };
/** Hoyo de la armónica en el tono `key` (0 = do … 11 = si): sopla o aspira, y cuánto se dobla. */
export function harpHole(p: number, key: number): { hole: number; blow: boolean; bend: number } | null {
  const lo = key >= 7 ? 48 + key : 60 + key; // sol es la más grave; fa♯, la más aguda
  let best: { hole: number; blow: boolean; bend: number } | null = null;
  for (let i = 0; i < 10; i++) for (const blow of [true, false]) {
    const base = lo + (blow ? BLOW : DRAW)[i], b = base - p;
    if (b < 0 || b > (BENDS[`${i + 1}${blow ? "b" : "d"}`] ?? 0)) continue;
    if (!best || b < best.bend) best = { hole: i + 1, blow, bend: b };
  }
  return best;
}
/** El tono de armónica con el que salen más notas (y con menos bends). */
export function bestHarp(pitches: number[]): number {
  let best = 0, cost = Infinity;
  for (const k of [0, 7, 2, 9, 5, 10, 4, 3, 8, 11, 1, 6]) { let c = 0; for (const p of pitches) { const h = harpHole(p, k); c += h ? h.bend * 0.6 : 5; } if (c < cost - 0.01) { cost = c; best = k; } }
  return best;
}

export const NAMES = ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"];
export const nameOf = (m: number) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

/** Digitación de una nota (altura que suena). null = fuera de lo que la tabla sabe. */
export function fingeringOf(id: InstId, p: number, harpKey = 0, shift = 0): Fingering | null {
  const inst = INSTS[id], w = p + inst.write;
  if (id === "bassoon") { const keys = bassoon(p); return keys && { keys, text: woodText(keys, id) }; }
  if (WOOD[id]) {
    const code = WOOD[id]![w]; if (code === undefined || (id === "piccolo" && w < 62) || (w === 57 && id !== "sax_bari" && WOOD[id] === SAX)) return null;
    const keys = parse(code), f: Fingering = { keys, text: woodText(keys, id) };
    if (WOOD[id] === FLUTE && (w === 70 || w === 82)) f.alt = "o izquierda 1 con el pulgar en la palanca de si♭";
    if (WOOD[id] === SAX && (w === 70 || w === 82)) f.alt = "o izquierda 1 con la llavecita bis";
    if (id === "recorder" && (w === 65)) f.alt = "en la flauta escolar «alemana»: 1-2-3 y 4";
    return f;
  }
  if (id === "trumpet" || id === "horn" || id === "tuba" || id === "charcheta" || id === "sousaphone") {
    const v = valvesOf(id, p); if (!v || p > inst.hi || p < inst.lo) return null;
    const n = v.filter((x) => x !== "T").join("-");
    return { keys: v.map((x) => (x === "T" ? "T" : `V${x}`)), text: `${v[0] === "T" ? "pulgar (lado de si♭) y " : ""}${n ? `${id === "horn" ? "cilindro" : "pistón"} ${n}` : v[0] === "T" ? "nada más" : "al aire, sin pistones"}` };
  }
  if (id === "trombone") { const l = slidePositions(p); return l.length ? { keys: [`P${l[0]}`], text: `vara en ${l[0]}.ª posición`, alt: l[1] ? `también en ${l[1]}.ª` : undefined } : null; }
  if (id === "harmonica") { const h = harpHole(p, harpKey); return h ? { keys: [`H${h.hole}`, h.blow ? "blow" : "draw"], text: `hoyo ${h.hole}, ${h.blow ? "sopla" : "aspira"}${h.bend ? ` y dobla ${h.bend === 1 ? "medio tono" : h.bend === 2 ? "un tono" : "tono y medio"}` : ""}` } : null; }
  if (p < inst.lo || p > inst.hi) return null;
  if (id === "panflute") return { keys: [`N${p}`], text: "sopla en el tubo marcado" };
  if (id === "accordion_btn") { const x = squeeze([[p]], shift)[0]; return x.btns.length ? { keys: [x.push ? "push" : "pull", ...x.btns.map((b) => `B${b.row}-${b.col}`)], text: sayPress(x) } : null; }
  if (inst.family === "bars" || inst.family === "keysmall") return { keys: [`N${p}`], text: "" };
  return null;
}

// ---------- arpa ----------
const NAT = [0, 2, 4, 5, 7, 9, 11];
/** Cuerda del arpa (nota natural) y el pedal que la sube o la baja. */
export function harpString(p: number, flats: boolean): { string: number; alt: -1 | 0 | 1 } { const pc = p % 12; return NAT.includes(pc) ? { string: p, alt: 0 } : flats ? { string: p + 1, alt: -1 } : { string: p - 1, alt: 1 }; }

// ---------- arcos ----------
export const BOWED: Record<"violin" | "viola" | "cello" | "contrabass", number[]> = { violin: [55, 62, 69, 76], viola: [48, 55, 62, 69], cello: [36, 43, 50, 57], contrabass: [28, 33, 38, 43] }; // grave → aguda
export type BowedId = keyof typeof BOWED;
export const isBowed = (id: InstId | null): id is BowedId => !!id && id in BOWED;
export interface BowNote { /** 0 = la cuerda más grave. */ string: number; /** Semitonos desde la cuerda al aire. */ semi: number; finger: number; midi: number }
const POS = ["", "½", "1.ª", "2.ª baja", "2.ª", "3.ª", "4.ª baja", "4.ª", "5.ª baja", "5.ª", "6.ª", "7.ª baja", "7.ª"];
/** Nombre de la posición según a cuántos semitonos de la cejuela queda el dedo 1. */
export const positionName = (b: number) => POS[b] ?? `alta (${b} semitonos)`;
/** Dedo para `r` semitonos arriba del dedo 1, y lo que cuesta ese estiramiento. */
function fingerFor(id: BowedId, r: number): [number, number] | null {
  if (id === "violin" || id === "viola") return ({ [-1]: [1, 0.5], 0: [1, 0], 1: [2, 0.1], 2: [2, 0], 3: [3, 0], 4: [3, 0.4], 5: [4, 0.3], 6: [4, 1.2] } as Record<number, [number, number]>)[r] ?? null;
  if (id === "cello") return ({ [-1]: [1, 0.8], 0: [1, 0], 1: [2, 0], 2: [3, 0], 3: [4, 0], 4: [4, 1.6] } as Record<number, [number, number]>)[r] ?? null;
  return ({ 0: [1, 0], 1: [2, 0], 2: [4, 0] } as Record<number, [number, number]>)[r] ?? null;
}
const reachOn = (id: BowedId) => ({ violin: 27, viola: 22, cello: 24, contrabass: 24 })[id];
/** Todas las formas de tocar un golpe (1 a 4 notas) con el dedo 1 en `b`. */
/** Lo que ya está decidido de una nota: la cuerda y, si el músico lo eligió, el dedo. */
export type BowFixed = { string: number; semi?: number; finger?: number } | null;
function ways(id: BowedId, midis: number[], b: number, fixed?: BowFixed[]): { notes: BowNote[]; cost: number } | null {
  const open = BOWED[id];
  let best: { notes: BowNote[]; cost: number } | null = null;
  const go = (i: number, used: BowNote[], cost: number) => {
    if (best && cost >= best.cost) return;
    if (i === midis.length) {
      const s = used.map((n) => n.string).sort((x, y) => x - y);
      if (s.length > 1 && s[s.length - 1] - s[0] !== s.length - 1) return; // las dobles cuerdas van juntas
      best = { notes: used, cost }; return;
    }
    for (let s = 0; s < open.length; s++) {
      if (used.some((u) => u.string === s) || (fixed?.[i] && fixed[i]!.string !== s)) continue;
      const semi = midis[i] - open[s];
      if (semi < 0 || semi > reachOn(id)) continue;
      if (semi === 0) { go(i + 1, [...used, { string: s, semi, finger: 0, midi: midis[i] }], cost + (b > 4 ? 0.6 : 0.05)); continue; }
      const f = fingerFor(id, semi - b); if (!f || (fixed?.[i]?.finger && fixed[i]!.finger !== f[0])) continue;
      if (used.some((u) => u.finger === f[0] && u.finger > 0 && u.semi !== semi)) continue;
      go(i + 1, [...used, { string: s, semi, finger: f[0], midi: midis[i] }], cost + f[1]);
    }
  };
  go(0, [], 0);
  return best;
}
/** Digita toda una melodía: cuerdas, dedos y posiciones, con los menos cambios de posición posibles. `fixed` = cuerda ya escrita (tablatura). */
export function bowFingering(id: BowedId, events: number[][], fixed?: (BowFixed[] | null)[]): { notes: BowNote[]; pos: number }[] {
  const maxB = reachOn(id), out: { notes: BowNote[]; pos: number }[] = [];
  const st = events.map((m, i) => { const l: ({ notes: BowNote[]; cost: number } | null)[] = []; for (let b = 0; b <= maxB; b++) { const pitches = [...new Set(m)]; l.push(b < 1 || !pitches.length ? null : ways(id, pitches, b, fixed?.[i] ?? undefined)); } return l; });
  const height = (b: number) => (b === 2 ? 0 : b === 1 ? 0.5 : b <= 5 ? 0.35 : 0.35 + (b - 5) * 0.12);
  const D: number[][] = [], from: number[][] = [];
  let last = -1;
  st.forEach((l, i) => {
    D[i] = []; from[i] = [];
    if (l.every((x) => !x)) return; // fuera del instrumento: no corta la digitación
    for (let b = 0; b <= maxB; b++) {
      const w = l[b]; if (!w) { D[i][b] = Infinity; continue; }
      let bc = last < 0 ? Math.abs(b - 2) * 0.2 : Infinity, bf = -1;
      if (last >= 0) for (let q = 0; q <= maxB; q++) {
        if (D[last][q] === Infinity) continue;
        const pre = st[last][q]!, air = pre.notes.every((n) => n.finger === 0), move = q === b ? 0 : (air ? 0.5 : 1) * (1.1 + Math.abs(q - b) * 0.16);
        const cross = Math.abs(pre.notes[0].string - w.notes[0].string), c = D[last][q] + move + Math.max(0, cross - 1) * 0.5 + cross * 0.05;
        if (c < bc) { bc = c; bf = q; }
      }
      D[i][b] = bc + w.cost + height(b); from[i][b] = bf;
    }
    last = i;
  });
  let b = -1, i = last;
  if (last >= 0) b = D[last].indexOf(Math.min(...D[last]));
  for (let k = 0; k < events.length; k++) out.push({ notes: [], pos: 0 });
  while (i >= 0 && b >= 0) { out[i] = { notes: st[i][b]!.notes, pos: b }; const q = from[i][b]; let j = i - 1; while (j >= 0 && !D[j].length) j--; i = j; b = q; }
  return out;
}
