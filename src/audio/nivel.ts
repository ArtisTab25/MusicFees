// Nivelador de entrada: decide si la app te está oyendo bien. Puro (sin DOM ni audio), se prueba en Node.
export type Zone = "off" | "low" | "good" | "hot" | "clip";
export const ZONE_TEXT: Record<Zone, string> = {
  off: "No llega sonido. Acércate o revisa la entrada.", low: "Llega bajo: puedo perder notas suaves.", good: "Nivel correcto.",
  hot: "Fuerte, cerca del límite. Aléjate un poco.", clip: "Saturado: el sonido llega roto. Baja el volumen o aléjate.",
};
export const GAIN_MIN = 0.5, GAIN_MAX = 16;
const clampGain = (g: number) => Math.max(GAIN_MIN, Math.min(GAIN_MAX, g));

/** Medidor: se le dan bloques de audio crudo (antes de la sensibilidad) y dice la zona y el nivel de 0 a 1. */
export class Meter {
  gain = 1; auto = true;
  /** Ruido del cuarto (RMS), aprendido de los momentos más callados. */
  noise = 0.002;
  zone: Zone = "off"; level = 0; peak = 0;
  /** Momentos (segundos del medidor) en que llegó saturado. */
  clips: number[] = [];
  private clipUntil = -1; private held = 0; private heldAt = -9; private lowFor = 0; private hotFor = 0; private last = 0;
  /** `t`: segundos. `locked`: se está grabando y la sensibilidad no se mueve (cambiaría la dinámica). */
  push(b: Float32Array, t: number, locked = false): Zone {
    let p = 0, e = 0; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > p) p = v; e += v * v; }
    const rms = Math.sqrt(e / Math.max(1, b.length)), dt = Math.max(0, Math.min(0.2, t - this.last)); this.last = t;
    this.noise = rms < this.noise ? this.noise * 0.7 + rms * 0.3 : Math.min(0.02, this.noise * (1 + 0.04 * dt));
    if (p >= 0.985) { this.clipUntil = t + 1.2; if (!this.clips.length || t - this.clips[this.clips.length - 1] > 0.1) this.clips.push(t); }
    // Pico sostenido: entre nota y nota la zona no debe caer a gris.
    if (p >= this.held || t - this.heldAt > 0.9) { this.held = p; this.heldAt = t; }
    this.peak = this.held;
    const g = this.held * this.gain;
    // Escala en decibelios: −48 dB a 0 dB ocupa toda la barra.
    this.level = Math.max(0, Math.min(1, 1 + (20 * Math.log10(Math.max(1e-6, p * this.gain))) / 48));
    this.zone = t < this.clipUntil ? "clip" : this.held < Math.max(0.0035, this.noise * 4) ? "off" : g < 0.07 ? "low" : g > 0.8 ? "hot" : "good";
    if (this.auto && !locked) {
      this.lowFor = this.zone === "low" ? this.lowFor + dt : 0; this.hotFor = this.zone === "hot" ? this.hotFor + dt : 0;
      if (this.lowFor > 1.2) { this.gain = clampGain(this.gain * 1.5); this.lowFor = 0.6; }
      if (this.hotFor > 0.4) { this.gain = clampGain(this.gain / 1.4); this.hotFor = 0; }
    }
    return this.zone;
  }
}
/** Resultado de la prueba de 5 segundos: ruido del cuarto (RMS) y pico al tocar fuerte. */
export function calibrate(noise: number, peak: number): { gain: number; ok: boolean; text: string } {
  if (peak < Math.max(0.004, noise * 4)) return { gain: 1, ok: false, text: "No te oí por encima del ruido del cuarto. Acércate al micrófono y repite la prueba." };
  const gain = clampGain(0.5 / peak), snr = 20 * Math.log10(peak / Math.max(1e-5, noise * 1.4));
  const room = snr < 26 ? " El cuarto tiene bastante ruido: acércate más al micrófono." : "";
  return { gain, ok: true, text: `${peak >= 0.985 ? "Llegó saturado: baja el volumen o aléjate, y repite." : "Listo: sensibilidad ajustada."}${room}` };
}
