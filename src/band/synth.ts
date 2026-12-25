// Sonido de la Banda virtual sin bajar ningún banco: batería, bajo y acompañamiento sintetizados con Web Audio.
// Pensado para ensayar y como pista guía; para el sonido real, «Pasar a canción» la escribe con el banco de la app.
import type { Hit } from "./band";

let ac: AudioContext | null = null, noise: AudioBuffer | null = null;
export function ctx(): AudioContext {
  ac ??= new AudioContext({ latencyHint: "interactive" });
  if (ac.state === "suspended") void ac.resume();
  if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return ac;
}
export interface Mix { drums: number; bass: number; comp: number }
const env = (g: GainNode, t: number, peak: number, dec: number, att = 0.002) => {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
};
function noiseHit(t: number, type: BiquadFilterType, f: number, q: number, peak: number, dec: number, out: AudioNode) {
  const a = ctx(), s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q; env(g, t, peak, dec);
  s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
}
function tone(t: number, type: OscillatorType, f0: number, f1: number, peak: number, dec: number, out: AudioNode, lp?: number) {
  const a = ctx(), o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.6);
  env(g, t, peak, dec);
  if (lp) { const fl = a.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl).connect(g); } else o.connect(g);
  g.connect(out); o.start(t); o.stop(t + dec + 0.05);
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Percusión de mano sintetizada: parches con su altura, madera, metal y raspado. */
function perc(gm: number, t: number, v: number, out: AudioNode) {
  const skin = (f: number, dec: number, slap = 0) => { tone(t, "sine", f * 1.35, f, 0.7 * v, dec, out); if (slap) noiseHit(t, "bandpass", 2400, 1, slap * v, 0.03, out); };
  switch (gm) {
    case 60: skin(480, 0.09, 0.15); break; case 61: skin(340, 0.13, 0.1); break;
    case 62: skin(260, 0.05, 0.45); break; case 63: skin(230, 0.24, 0.12); break; case 64: skin(165, 0.3, 0.1); break;
    case 65: skin(420, 0.2, 0.25); tone(t, "triangle", 900, 880, 0.1 * v, 0.12, out); break; case 66: skin(300, 0.24, 0.25); break;
    case 56: tone(t, "square", 562, 562, 0.14 * v, 0.18, out, 5000); tone(t, "square", 845, 845, 0.12 * v, 0.14, out, 5000); break;
    case 75: tone(t, "sine", 2480, 2480, 0.45 * v, 0.05, out); break;
    case 73: for (let k = 0; k < 4; k++) noiseHit(t + k * 0.012, "bandpass", 3800, 4, 0.12 * v, 0.02, out); break;
    case 74: for (let k = 0; k < 14; k++) noiseHit(t + k * 0.016, "bandpass", 3400, 4, 0.1 * v, 0.02, out); break;
    case 70: noiseHit(t, "highpass", 5500, 0.8, 0.22 * v, 0.045, out); break;
    case 54: noiseHit(t, "bandpass", 8000, 2, 0.3 * v, 0.14, out); break;
    case 37: tone(t, "square", 1700, 1700, 0.15 * v, 0.03, out, 4000); break;
    default: noiseHit(t, "bandpass", 2000, 1, 0.3 * v, 0.08, out);
  }
}
/** Programa los golpes de un compás que empieza en `t0` (tiempo del AudioContext). `q` = segundos por negra. */
export function playBar(hits: Hit[], t0: number, q: number, mix: Mix, swing = false) {
  const a = ctx(), out = a.createGain(); out.gain.value = 0.7; out.connect(a.destination);
  const at = (t: number) => { const beat = Math.floor(t), f = t - beat; return t0 + (beat + (swing && Math.abs(f - 0.5) < 1e-6 ? 2 / 3 : f)) * q; };
  for (const h of hits) {
    const t = Math.max(a.currentTime, at(h.t)), v = h.vel;
    const d = mix.drums * v;
    switch (h.inst) {
      case "kick": tone(t, "sine", 140, 42, 1.1 * d, 0.32, out); break;
      case "snare": noiseHit(t, "bandpass", 1800, 0.8, 0.7 * d, 0.18, out); tone(t, "triangle", 220, 160, 0.35 * d, 0.09, out); break;
      case "rim": tone(t, "square", 1700, 1700, 0.18 * d, 0.03, out, 4000); noiseHit(t, "highpass", 3000, 1, 0.2 * d, 0.03, out); break;
      case "hat": noiseHit(t, "highpass", 7500, 0.7, 0.22 * d, 0.05, out); break;
      case "hatOpen": noiseHit(t, "highpass", 7000, 0.7, 0.2 * d, 0.32, out); break;
      case "ride": noiseHit(t, "bandpass", 6000, 3, 0.16 * d, 0.5, out); tone(t, "square", 620, 620, 0.03 * d, 0.4, out, 5000); break;
      case "crash": noiseHit(t, "highpass", 4500, 0.5, 0.35 * d, 1.4, out); break;
      case "tom1": tone(t, "sine", 260, 150, 0.8 * d, 0.25, out); break;
      case "tom2": tone(t, "sine", 190, 110, 0.8 * d, 0.28, out); break;
      case "tom3": tone(t, "sine", 140, 80, 0.85 * d, 0.32, out); break;
      case "guiro": for (let k = 0; k < 4; k++) noiseHit(t + k * 0.012, "bandpass", 3800, 4, 0.12 * d, 0.02, out); break;
      case "perc": perc(h.gm ?? 0, t, d * 0.8, out); break;
      case "bass": for (const m of h.midi ?? []) tone(t, "sawtooth", hz(m), hz(m), 0.55 * mix.bass * v, Math.max(0.12, h.len * q * 0.95), out, 650); break;
      case "comp": (h.midi ?? []).forEach((m, i) => tone(t + i * 0.012, "triangle", hz(m), hz(m), 0.16 * mix.comp * v, Math.max(0.15, h.len * q * 0.9), out, 2600)); break;
    }
  }
}

/** Un golpe suelto por su número General MIDI. */
const GM_KIT: Record<number, Hit["inst"]> = { 35: "kick", 36: "kick", 37: "rim", 38: "snare", 40: "snare", 41: "tom3", 43: "tom3", 45: "tom2", 47: "tom2", 48: "tom1", 50: "tom1", 42: "hat", 44: "hat", 46: "hatOpen", 49: "crash", 57: "crash", 51: "ride", 59: "ride" };
export function hitGm(gm: number) { playBar([{ t: 0, inst: GM_KIT[gm] ?? "perc", len: 0.25, vel: 1, gm }], ctx().currentTime + 0.005, 0.5, { drums: 0.9, bass: 0, comp: 0 }); }
