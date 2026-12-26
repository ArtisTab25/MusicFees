// En MIDI toda la percusión va al canal 10, así que dos pistas de percusión compartían volumen, silencio, «solo» y kit:
// con la batería callada también callaban las congas. En el motor de estudio cada pista de percusión lleva su canal.
import type * as at from "@coderline/alphatab";
type Score = at.model.Score;
const drum = (t: at.model.Track) => !!t.staves[0]?.isPercussion;
/** Canal de cada pista de percusión. La primera se queda en el 9; si ya no hay canales libres, las demás lo comparten. */
export function drumChannels(score: Score): Map<number, number> {
  const used = new Set([9]), out = new Map<number, number>(); for (const t of score.tracks) if (!drum(t)) { used.add(t.playbackInfo.primaryChannel % 16); used.add(t.playbackInfo.secondaryChannel % 16); }
  const free = [15, 14, 13, 12, 11, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((c) => !used.has(c)); let first = true;
  for (const t of score.tracks) if (drum(t)) { out.set(t.index, first ? 9 : free.shift() ?? 9); first = false; } return out;
}
export const channelsOf = (score: Score, t: at.model.Track): number[] => (drum(t) ? [drumChannels(score).get(t.index) ?? 9] : [t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel]);
/** Por qué no se oye una pista: null = sí se oye. */
export function callada(score: Score, i: number): "silencio" | "solo" | "volumen" | null {
  const p = score.tracks[i]?.playbackInfo; if (!p) return null; if (p.isMute) return "silencio"; if (!p.isSolo && score.tracks.some((t) => t.playbackInfo.isSolo)) return "solo"; return p.volume <= 0 ? "volumen" : null;
}
/** Percusiones que no deben sonar cuando varias comparten el canal 9 (sintetizador de alphaTab). */
export function drumsOff(score: Score): Set<number> { const l = score.tracks.filter(drum); return new Set(l.length < 2 ? [] : l.filter((t) => { const c = callada(score, t.index); return c === "silencio" || c === "solo"; }).map((t) => t.index)); }
/** Avisos GS «este canal es de percusión», puestos al principio del MIDI. */
export function markDrums(midi: Uint8Array, chans: Iterable<number>): Uint8Array {
  const add: number[] = []; for (const c of new Set(chans)) { if (c === 9) continue; const part = c === 9 ? 0 : c < 9 ? c + 1 : c, body = [0x40, 0x10 | part, 0x15, 0x02], sum = (128 - (body.reduce((a, b) => a + b, 0) % 128)) % 128; add.push(0, 0xf0, 10, 0x41, 0x10, 0x42, 0x12, ...body, sum, 0xf7); }
  if (!add.length) return midi; let at = 14; while (at + 8 < midi.length && !(midi[at] === 0x4d && midi[at + 1] === 0x54 && midi[at + 2] === 0x72 && midi[at + 3] === 0x6b)) at++;
  if (at + 8 >= midi.length) return midi; const len = ((midi[at + 4] << 24) | (midi[at + 5] << 16) | (midi[at + 6] << 8) | midi[at + 7]) + add.length, out = new Uint8Array(midi.length + add.length); out.set(midi.subarray(0, at + 8)); out.set([len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255], at + 4); out.set(add, at + 8); out.set(midi.subarray(at + 8), at + 8 + add.length); return out;
}
