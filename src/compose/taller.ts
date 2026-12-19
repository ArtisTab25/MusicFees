// Taller armónico (módulo 2 del plan 2): progresiones por tonalidad y estilo, el siguiente acorde sugerido con
// su porqué, y varias armonías para una melodía. Todo con reglas de teoría, sin servicios externos.
import { diatonic, chordName, harmonize, type Harm } from "./harmonize";
import type { QNote } from "./hum";

type Key = { pc: number; minor: boolean };
export interface ProgChord { name: string; roman: string; fn: "T" | "S" | "D" | "P"; why?: string }
export interface Progression { id: string; name: string; style: string; minor: boolean; romans: string[]; note: string }
export const PROGRESSIONS: Progression[] = [
  { id: "pop", name: "I – V – vi – IV", style: "Pop", minor: false, romans: ["I", "V", "vi", "IV"], note: "La de mil canciones pop: segura y emotiva." },
  { id: "balada", name: "I – vi – IV – V", style: "Balada / doo-wop", minor: false, romans: ["I", "vi", "IV", "V"], note: "Años 50 y baladas: vuelve a casa sola." },
  { id: "rock", name: "I – IV – V – IV", style: "Rock", minor: false, romans: ["I", "IV", "V", "IV"], note: "Tres acordes, mucha energía." },
  { id: "mixo", name: "I – ♭VII – IV – I", style: "Rock / préstamo", minor: false, romans: ["I", "bVII", "IV", "I"], note: "El ♭VII prestado da sabor rockero y abierto." },
  { id: "jazz", name: "ii – V – I", style: "Jazz", minor: false, romans: ["ii7", "V7", "Imaj7", "Imaj7"], note: "La cadencia del jazz: tensión y resolución." },
  { id: "bolero", name: "I – vi – ii – V", style: "Bolero", minor: false, romans: ["Imaj7", "vi7", "ii7", "V7"], note: "Círculo del bolero y del son." },
  { id: "corrido", name: "I – V – V – I", style: "Corrido / ranchera", minor: false, romans: ["I", "V7", "V7", "I"], note: "Tónica y dominante: lo básico del corrido." },
  { id: "norteno", name: "I – IV – V – I", style: "Norteño", minor: false, romans: ["I", "IV", "V7", "I"], note: "Con el cuarto grado para el coro." },
  { id: "blues", name: "Blues de 12", style: "Blues", minor: false, romans: ["I7", "I7", "I7", "I7", "IV7", "IV7", "I7", "I7", "V7", "IV7", "I7", "V7"], note: "Doce compases con séptimas de dominante." },
  { id: "melancolia", name: "I – iii – vi – IV", style: "Pop melancólico", minor: false, romans: ["I", "iii", "vi", "IV"], note: "El iii suaviza el camino al vi." },
  { id: "prestamo", name: "I – IV – iv – I", style: "Préstamo del menor", minor: false, romans: ["I", "IV", "iv", "I"], note: "El iv menor prestado: nostalgia." },
  { id: "andaluza", name: "i – ♭VII – ♭VI – V", style: "Cadencia andaluza", minor: true, romans: ["i", "bVII", "bVI", "V"], note: "Flamenco, rock latino y boleros dramáticos." },
  { id: "cumbia", name: "i – iv – V – i", style: "Cumbia / son", minor: true, romans: ["i", "iv", "V7", "i"], note: "Menor con dominante mayor." },
  { id: "menor_pop", name: "i – ♭VI – ♭III – ♭VII", style: "Pop en menor", minor: true, romans: ["i", "bVI", "bIII", "bVII"], note: "Épica y moderna." },
  { id: "menor_jazz", name: "iiø – V – i", style: "Jazz en menor", minor: true, romans: ["ii7b5", "V7", "i7", "i7"], note: "Cadencia menor con semidisminuido." },
];

const MAJ = [0, 2, 4, 5, 7, 9, 11];
/** «bVII», «ii7», «V7/V» → acorde en la tonalidad. */
export function romanToChord(roman: string, key: Key): ProgChord | null {
  const sec = /^(.+)\/(.+)$/.exec(roman);
  if (sec) {
    const target = romanToChord(sec[2], key); if (!target) return null;
    const tr = rootOf(target.name, key);
    const inner = romanToChord(sec[1], { pc: tr, minor: false });
    return inner ? { ...inner, roman, fn: "D", why: `dominante secundaria de ${target.name}` } : null;
  }
  const m = /^(b|#)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(maj7|7b5|7|ø|°|dim)?$/.exec(roman);
  if (!m) return null;
  const deg = ["I", "II", "III", "IV", "V", "VI", "VII"].indexOf(m[2].toUpperCase());
  const minorNumeral = m[2] === m[2].toLowerCase();
  const tonic = key.pc, scale = key.minor ? [0, 2, 3, 5, 7, 8, 10] : MAJ;
  let iv = scale[deg]; if (m[1] === "b") iv = MAJ[deg] - 1; if (m[1] === "#") iv = MAJ[deg] + 1;
  if (key.minor && m[1] === "b") iv = [0, 2, 3, 5, 7, 8, 10][deg];
  const root = (tonic + iv + 12) % 12;
  const ext = m[3] ?? "";
  const q = ext === "7b5" || ext === "ø" ? "m7b5" : ext === "°" || ext === "dim" ? "dim" : minorNumeral ? (ext === "7" ? "m7" : "m") : ext === "maj7" ? "maj7" : ext === "7" ? "7" : "";
  const fn: ProgChord["fn"] = m[1] ? "P" : [0, 2, 5].includes(deg) ? "T" : [1, 3].includes(deg) ? "S" : "D";
  const name = chordName(root, "", key) + q;
  return { name, roman, fn, why: m[1] ? "prestado de la tonalidad paralela" : undefined };
}
function rootOf(name: string, key: Key) { const n = name.replace(/(m7b5|maj7|m7|dim|m|7)$/, ""); const all = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], fl = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]; const i = all.indexOf(n); return i >= 0 ? i : Math.max(0, fl.indexOf(n)) || key.pc; }

export function progressionIn(p: Progression, key: Key): ProgChord[] { return p.romans.map((r) => romanToChord(r, key)).filter(Boolean) as ProgChord[]; }

/** Grado (0–6) de un acorde en la tonalidad, o −1 si no es diatónico. */
function degreeOf(name: string, key: Key) {
  const d = diatonic(key), base = name.replace(/(maj7|m7b5|7|6|9|sus4|sus2)$/, "");
  return d.findIndex((c) => c.name === base || c.name === name);
}
export interface Suggestion { name: string; level: "común" | "interesante" | "sorpresa"; why: string }
/** Tres opciones para el siguiente acorde después de `prev`, de común a sorpresiva. */
export function nextChord(prev: string, key: Key): Suggestion[] {
  const d = diatonic(key), deg = degreeOf(prev, key);
  const N = (i: number) => d[i].name;
  const common: Record<number, [number, string][]> = key.minor
    ? { 0: [[3, "de la tónica a la subdominante"], [2, "la dominante pide volver"]], 1: [[2, "la subdominante va a la dominante"]], 2: [[0, "la dominante resuelve a la tónica"]], 3: [[0, "regresa a la tónica"]], 4: [[1, "relativa mayor hacia el iv"]], 5: [[2, "♭VII empuja a la dominante"]] }
    : { 0: [[1, "de la tónica a la subdominante"], [2, "tónica a dominante"], [3, "a la relativa menor"]], 1: [[2, "el IV va a la dominante"], [0, "cadencia plagal (amén)"]], 2: [[0, "la dominante resuelve a la tónica"], [3, "cadencia rota: engaña al oído"]], 3: [[1, "el vi va al IV"], [4, "el vi va al ii"]], 4: [[2, "ii – V: el camino del jazz"]], 5: [[3, "el iii lleva al vi"]] };
  const c = (common[deg] ?? [[0, "volver a la tónica"]]).map(([i, why]) => ({ name: N(i), why }));
  const out: Suggestion[] = [];
  if (c[0]) out.push({ name: c[0].name, level: "común", why: c[0].why });
  if (c[1]) out.push({ name: c[1].name, level: "interesante", why: c[1].why });
  // Sorpresa: dominante secundaria del siguiente común, o préstamo del paralelo.
  const target = c[0]?.name ?? N(0);
  const tr = rootOf(target, key);
  const secDom = chordName((tr + 7) % 12, "7", key);
  const borrowed = key.minor ? chordName((key.pc + 7) % 12, "", key) : chordName((key.pc + 5) % 12, "m", key);
  const surprise = secDom !== prev && secDom !== target ? { name: secDom, why: `dominante secundaria: hace que ${target} llegue con fuerza` } : { name: borrowed, why: key.minor ? "dominante mayor (armónica)" : "iv menor prestado del tono paralelo" };
  out.push({ name: surprise.name, level: "sorpresa", why: surprise.why });
  if (out.length < 3) out.splice(1, 0, { name: key.minor ? chordName((key.pc + 10) % 12, "", key) : chordName((key.pc + 10) % 12, "", key), level: "interesante", why: "♭VII prestado" });
  return out.slice(0, 3);
}

/** Tres armonías para una melodía: sencilla (I IV V), de la tonalidad y con color (séptimas y dominantes secundarias). */
export function reharmonize(notes: QNote[], key: Key, barQ: number[]): { name: string; why: string; chords: Harm[] }[] {
  const d = diatonic(key);
  const simple = [d[0], d[1], d[2]];
  const color: Harm[] = [...d.slice(0, 6)];
  // Dominantes secundarias de ii, IV/iv, V y vi (como acordes extra, con función D).
  for (const i of key.minor ? [1, 3] : [1, 2, 3, 4]) {
    const t = d[i], r = (t.root + 7) % 12;
    color.push({ name: chordName(r, "7", key), root: r, pcs: [r, (r + 4) % 12, (r + 7) % 12, (r + 10) % 12], fn: "D" });
  }
  const seventh = (h: Harm): Harm => {
    if (h.name.endsWith("7")) return h;
    const minor = /m$/.test(h.name) && !/dim$/.test(h.name);
    const isV = h.fn === "D" && !/dim|m$/.test(h.name);
    const add = isV ? 10 : minor ? 10 : h.name.endsWith("dim") ? 9 : 11;
    return { ...h, name: h.name.replace(/dim$/, "m7b5") + (h.name.endsWith("dim") ? "" : isV ? "7" : minor ? "7" : "maj7"), pcs: [...h.pcs, (h.root + add) % 12] };
  };
  return [
    { name: "Sencilla", why: "Solo tónica, subdominante y dominante: para empezar o para cantar con amigos.", chords: harmonize(notes, key, barQ, 1, simple) },
    { name: "De la tonalidad", why: "Los seis acordes de la tonalidad, cuidando que fluya T → S → D → T.", chords: harmonize(notes, key, barQ, 1) },
    { name: "Con color", why: "Séptimas y dominantes secundarias: más jazz y bolero.", chords: harmonize(notes, key, barQ, 1, color).map(seventh) },
  ];
}
