// Callar una voz de una pista (la hoja 2 de la guitarra, la mano izquierda del piano) sin borrarla: se ve igual y no
// suena. alphaTab no lo ofrece, así que al armar el sonido se saltan sus notas; los tiempos se quedan, para que el
// cursor siga caminando sobre ella. Como todo pasa por el mismo generador, vale en vivo, congelada y al exportar audio.
import * as at from "@coderline/alphatab";
import { metaMap, VOICES_PER_STAFF } from "../score/model";

type Gen = { _generateVoice(v: at.model.Voice, ...r: unknown[]): void; _generateNote(n: at.model.Note, ...r: unknown[]): void; mfMudas?: Record<number, Set<number>>; mfCalla?: boolean };
/** Voces calladas de una pista, solo números válidos (la canción puede venir de otro dispositivo). */
export const mutedVoices = (score: at.model.Score, t: number): number[] => { const l = metaMap(score)[t]?.mudas; return Array.isArray(l) ? [...new Set(l.filter((v) => Number.isInteger(v) && v >= 0 && v < VOICES_PER_STAFF * 2))].sort((a, b) => a - b) : []; };
let full = false;
/** Arma el MIDI con todas las voces, también las calladas (para el archivo .mid). */
export function withAllVoices<T>(f: () => T): T { full = true; try { return f(); } finally { full = false; } }

const P = at.midi.MidiFileGenerator.prototype as unknown as Gen, voice = P._generateVoice, note = P._generateNote;
if (voice && note) {
  P._generateVoice = function (v, ...r) {
    const st = v.bar.staff, tr = st.track;
    this.mfMudas ??= Object.fromEntries(tr.score.tracks.map((x) => [x.index, new Set(mutedVoices(tr.score, x.index))]));
    this.mfCalla = !full && !!this.mfMudas[tr.index]?.has(st.index * VOICES_PER_STAFF + v.index);
    try { voice.call(this, v, ...r); } finally { this.mfCalla = false; }
  };
  P._generateNote = function (n, ...r) { if (!this.mfCalla) note.call(this, n, ...r); };
}
