// Qué kit le queda a una pista de percusión, según lo que toca y cómo se llama. Y nombres con una letra dañada.
import type * as at from "@coderline/alphatab";
const HAND = new Set([54, 56, 58]), HANDS: [number, number, string][] = [[60, 61, "bongó"], [62, 64, "congas"], [65, 66, "timbal"], [67, 68, "agogó"], [70, 70, "maracas"], [73, 74, "güiro"], [75, 75, "claves"], [76, 77, "bloques"], [54, 54, "pandero"], [56, 56, "cencerro"]];
export const isHand = (m: number) => HAND.has(m) || (m >= 60 && m <= 87);
/** Notas MIDI de percusión escritas en la pista (hasta 600: alcanza para saber qué toca). */
export function drumNotes(tr: at.model.Track): number[] {
  const out: number[] = [], arts = tr.percussionArticulations; for (const b of tr.staves[0]?.bars ?? []) for (const v of b.voices) for (const x of v.beats) for (const n of x.notes) { out.push(arts[n.percussionArticulation]?.outputMidiNumber ?? n.percussionArticulation); if (out.length >= 600) return out; } return out;
}
export interface KitHint { id: string; program: number; why: string }
export function kitHint(name: string, midis: number[]): KitHint | null {
  const hand = midis.filter(isHand).length, n = name.toLowerCase(), pick = (id: string, program: number, why: string) => ({ id, program, why });
  const plain = n.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); for (const [re, id, p] of [[/cajon/, "cajon", 100], [/djemb|yembe/, "djembe", 101], [/tambora/, "tambora", 102]] as [RegExp, string, number][]) if (re.test(plain)) return pick(id, p, "por su nombre; ya tiene sonido propio");
  if (midis.length && hand / midis.length > 0.5) { const w = HANDS.filter(([a, b]) => midis.some((m) => m >= a && m <= b)).map((x) => x[2]).slice(0, 3); return pick("latin", 0, `toca ${w.length > 1 ? `${w.slice(0, -1).join(", ")} y ${w[w.length - 1]}` : w[0] ?? "percusión de mano"}`); }
  for (const [re, id, p] of [[/808|\bdj\b|trap|hip.?hop|reggaet/, "drums_808", 25], [/electr[oó]nic|techno|house|program|machine|\bsynth/, "drums_electronic", 24], [/brush|escobilla/, "drums_brush", 40], [/jazz|swing/, "drums_jazz", 32], [/metal|hard.?rock|power/, "drums_power", 16], [/\broom|cuarto/, "drums_room", 8]] as const) if (re.test(n)) return pick(id, p, "por el nombre de la pista");
  return midis.length ? pick("drums", 0, "toca una batería completa") : null;
}
const WORDS = ["percusión", "batería", "guitarra eléctrica", "guitarra acústica", "guitarra clásica", "eléctrica", "eléctrico", "acústica", "acústico", "bajo eléctrico", "acordeón", "melódica", "órgano", "violín", "trombón", "saxofón", "clásica", "distorsión", "canción", "piano eléctrico", "armónica", "bandoneón", "corazón", "sección", "introducción", "teclados", "señor", "niño", "español", "montaña", "solo"];
/** «Percusi�n» → «Percusión». null si no está dañado o no se reconoce la palabra. */
export function fixName(s: string): string | null {
  if (!s.includes("\ufffd")) return null; const out = s.replace(/[\p{L}\ufffd]+/gu, (w) => { if (!w.includes("\ufffd")) return w; const re = new RegExp(`^${w.toLowerCase().replace(/\ufffd/g, "\\P{ASCII}")}$`, "u"), m = WORDS.flatMap((x) => x.split(" ")).find((x) => re.test(x)); return !m ? w : [...m].map((c, i) => (w[i] !== "\ufffd" && w[i] === w[i].toUpperCase() ? c.toUpperCase() : w === w.toUpperCase() ? c.toUpperCase() : c)).join(""); });
  return out.includes("\ufffd") ? null : out;
}
/** ¿El archivo se leyó con el alfabeto equivocado? */
export const garbled = (s: at.model.Score) => [s.title, s.artist, s.album, s.words, s.music, s.notices, ...s.tracks.flatMap((t) => [t.name, t.shortName]), ...s.masterBars.map((m) => m.section?.text ?? "")].some((x) => x?.includes("\ufffd"));
