// alphaTab fuerza el programa 0 en las pistas de batería (Track.finish), así que el kit elegido
// (cuarto, power, jazz, cajón…) nunca llegaba al MIDI y siempre sonaba el estándar. Se corrige al generar el MIDI:
// el cambio de programa de una pista de batería usa su kit. Vale en los dos motores y al exportar.
import * as at from "@coderline/alphatab";
import { drumKit } from "../score/model";
import { own } from "../sonido/propios";
let kitScore: at.model.Score | null = null;
export const setKitScore = (s: at.model.Score | null) => { kitScore = s; };
const C = at.midi.AlphaSynthMidiFileHandler.prototype as unknown as { addControlChange(...a: number[]): void }, cc = C.addControlChange;
// Sin el banco propio, su número de banco dejaría muda a la pista.
C.addControlChange = function (...a: number[]) { if (own.missing && (a[3] === 0 || a[3] === 32) && a[4] === 90) a[4] = 0; cc.apply(this, a); };
const H = at.midi.AlphaSynthMidiFileHandler.prototype as unknown as { addProgramChange(track: number, tick: number, channel: number, program: number): void }, orig = H.addProgramChange;
H.addProgramChange = function (track, tick, channel, program) {
  const kit = kitScore ? drumKit(kitScore, track) : undefined;
  // Al inicio manda el kit elegido. Las pistas creadas con alphaTex traen además un «sonido 25» escrito en el primer tiempo
  // (su valor de fábrica): en una batería ese número es la TR-808 y tapaba al kit elegido.
  if (tick === 0 && kitScore?.tracks[track]?.isPercussion) return orig.call(this, track, tick, channel, kit ?? (program === 25 ? 0 : program));
  // Un cambio de kit escrito más adelante (programa distinto de 0) se respeta.
  return orig.call(this, track, tick, channel, (program === 0 ? kit : undefined) ?? program);
};
