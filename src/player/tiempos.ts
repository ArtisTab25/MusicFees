// De ticks de la partitura a segundos, y dónde cae cada pulso del metrónomo.
import * as at from "@coderline/alphatab";
import { groupsAt } from "../score/metrica";

export interface Beat { t: number; down: boolean; num: number; /** empieza un grupo dentro del compás */ acc?: boolean }
/** Convierte el orden de compases de alphaTab (con repeticiones) en tiempos reales usando los cambios de tempo del MIDI. */
/** Convierte ticks de la canción en segundos con los cambios de tempo del MIDI (incluye el corrimiento de alphaTab). */
export function tickToSeconds(mf: at.midi.MidiFile): (tick: number) => number {
  const ppq = 960;
  const tempos: { tick: number; bpm: number }[] = [];
  for (const tr of mf.tracks) for (const e of tr.events) {
    const bpm = (e as unknown as { beatsPerMinute?: number }).beatsPerMinute;
    if (bpm) tempos.push({ tick: e.tick, bpm });
  }
  tempos.sort((a, b) => a.tick - b.tick);
  if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, bpm: tempos[0]?.bpm ?? 120 });
  // Segundos acumulados al inicio de cada tramo de tempo.
  const acc: number[] = [0];
  for (let i = 1; i < tempos.length; i++) acc.push(acc[i - 1] + ((tempos[i].tick - tempos[i - 1].tick) / ppq) * (60 / tempos[i - 1].bpm));
  // alphaTab corre todos los eventos del MIDI unos ticks (tickShift); los ticks de la partitura no.
  const shift = (mf as unknown as { tickShift?: number }).tickShift ?? 0;
  let j = 0;
  return (scoreTick: number) => {
    const tick = scoreTick + shift;
    while (j + 1 < tempos.length && tempos[j + 1].tick <= tick) j++;
    while (j > 0 && tempos[j].tick > tick) j--;
    return acc[j] + ((tick - tempos[j].tick) / ppq) * (60 / tempos[j].bpm);
  };
}
/** Convierte el orden de compases de alphaTab (con repeticiones) en tiempos reales usando los cambios de tempo del MIDI. */
export function beatTimes(mf: at.midi.MidiFile, bars: { start: number; end: number; masterBar: at.model.MasterBar }[]): Beat[] {
  const ppq = 960, toSec = tickToSeconds(mf);
  const out: Beat[] = [];
  for (const b of bars) {
    const num = b.masterBar.timeSignatureNumerator, step = (ppq * 4) / b.masterBar.timeSignatureDenominator;
    // En compases por grupos (6/8, 7/8 como 2+2+3) también se marca dónde empieza cada grupo.
    const sc = b.masterBar.score, g = sc ? groupsAt(sc, b.masterBar.index).groups : [], heads = new Set<number>(); if (g.some((x) => x > 1)) g.reduce((p, x) => { heads.add(p); return p + x; }, 0);
    for (let k = 0; k < num; k++) { const tick = b.start + k * step; if (tick < b.end) out.push({ t: toSec(tick), down: k === 0, num, ...(k && heads.has(k) ? { acc: true } : {}) }); }
  }
  return out;
}
/** Clics con acento para el sintetizador sencillo, en pares tick (ya corrido) y nivel: 2 = primer tiempo, 1 = inicio de grupo. */
export function clickLevels(bars: { start: number; end: number; masterBar: at.model.MasterBar }[], shift: number): number[] {
  const out: number[] = [];
  for (const b of bars) {
    const mb = b.masterBar, step = 3840 / mb.timeSignatureDenominator, g = groupsAt(mb.score, mb.index).groups; let k = 0;
    g.forEach((x, i) => { const t = b.start + k * step; if (t < b.end && (i === 0 || g.some((y) => y > 1))) out.push(Math.round(t + shift), i ? 1 : 2); k += x; });
  }
  return out;
}
