// En MIDI toda la percusión va al canal 10, así que dos pistas de percusión compartían volumen, silencio, «solo» y kit:
// con la batería callada también callaban las congas. En el motor de estudio cada pista de percusión lleva su canal.
import type * as at from "@coderline/alphatab";
type Score = at.model.Score;
const drum = (t: at.model.Track) => !!t.staves[0]?.isPercussion;
/** Bends, palanca y vibrato mueven la afinación de todo el canal: alphaTab los manda al canal secundario de la pista. */
const mueve = (t: at.model.Track) => t.staves.some((s) => s.bars.some((b) => b.voices.some((v) => v.beats.some((x) => x.hasWhammyBar || x.vibrato !== 0 || x.notes.some((n) => n.hasBend)))));
const toca = (t: at.model.Track) => t.staves.some((s) => s.bars.some((b) => b.voices.some((v) => v.beats.some((x) => x.notes.length > 0))));
/** Canales [notas, bends] de cada pista, sin que dos sonidos distintos caigan en el mismo.
 *  En MIDI hay 16 y cada pista pedía dos: desde la octava daban la vuelta, y la guitarra sonaba con el piano de otra pista.
 *  Primero uno para cada pista que toca, luego las percusiones, y lo que sobre para los bends de quien los tiene. Sin canal
 *  propio, los bends van en el de sus notas. Si ni así caben, comparte con una pista del mismo sonido. */
export function reparte(score: Score): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>(), used = new Set([9]), libre = () => { for (let c = 0; c < 16; c++) if (!used.has(c)) { used.add(c); return c; } return -1; };
  const mel = score.tracks.filter((t) => !drum(t)), son = (t: at.model.Track) => `${t.playbackInfo.bank}/${t.playbackInfo.program}`, suena = new Set(mel.filter(toca)), orden = [...suena, ...mel.filter((t) => !suena.has(t))], sin: at.model.Track[] = [];
  // Quien ya tiene uno bueno se lo queda.
  for (const t of orden) { const c = t.playbackInfo.primaryChannel; if (c >= 0 && c < 16 && !used.has(c)) { used.add(c); out.set(t.index, [c, c]); } else sin.push(t); }
  for (const t of sin) { const c = libre(); if (c >= 0) out.set(t.index, [c, c]); else { const o = orden.find((x) => out.has(x.index) && son(x) === son(t)) ?? orden.find((x) => out.has(x.index) && !suena.has(x)) ?? orden.find((x) => out.has(x.index))!; const k = out.get(o.index)![0]; out.set(t.index, [k, k]); } }
  let first = true; for (const t of score.tracks) if (drum(t)) { const c = first ? 9 : libre(); first = false; out.set(t.index, c < 0 ? [9, 9] : [c, c]); }
  for (const t of orden) if (suena.has(t) && mueve(t)) { const k = out.get(t.index)!, w = t.playbackInfo.secondaryChannel, c = w >= 0 && w < 16 && !used.has(w) ? w : -1; if (c >= 0) { used.add(c); k[1] = c; } else { const f = libre(); if (f >= 0) k[1] = f; } }
  return out;
}
/** Hace algo con cada pista en su canal repartido (generar un MIDI) y deja la canción como estaba. */
export function conCanales<T>(score: Score, fn: () => T): T {
  const back = [...reparte(score)].map(([t, c]) => { const p = score.tracks[t].playbackInfo, was = [p.primaryChannel, p.secondaryChannel]; [p.primaryChannel, p.secondaryChannel] = c; return () => { [p.primaryChannel, p.secondaryChannel] = was; }; });
  try { return fn(); } finally { for (const f of back) f(); }
}
/** Canal de cada pista de percusión. La primera se queda en el 9; si ya no hay canales libres, las demás lo comparten. */
export function drumChannels(score: Score): Map<number, number> { const m = reparte(score); return new Map(score.tracks.filter(drum).map((t) => [t.index, m.get(t.index)![0]])); }
export const channelsOf = (score: Score, t: at.model.Track): number[] => (drum(t) ? reparte(score).get(t.index)?.slice(0, 1) : reparte(score).get(t.index)) ?? [t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel];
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
