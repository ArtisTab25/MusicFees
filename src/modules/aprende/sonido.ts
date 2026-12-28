// Sonido propio para tocar los modelos sin canción: cuerdas por Karplus-Strong y lo demás por suma de armónicos.
// Es una guía de altura y carácter; con una canción abierta suena el banco de sonidos de la pista.
import { ctx, hitGm } from "../../band/synth";
import { hitOwn, playJarana, prepareOwn } from "../../sonido/propios";

export type Timbre = "nylon" | "steel" | "electric" | "bass" | "harp" | "piano" | "flute" | "reed" | "sax" | "brass" | "bow" | "box" | "bars" | "metal";
export const timbreOf = (k: string): Timbre => (/^(classical|requinto|vihuela|guitarron|jarana|cuatro|charango|ukulele)$/.test(k) ? "nylon" : k === "electric" || k === "single" || k === "twin" ? "electric" : k === "bass" || k === "contrabass_pizz" ? "bass" : /^(acoustic|bajosexto|tres|cuatropr|mandolin|banjo)$/.test(k) ? "steel" : k === "harp" ? "harp" : k === "keys" ? "piano"
  : /^(flute|piccolo|recorder|panflute)$/.test(k) ? "flute" : /^(clarinet|oboe|english_horn|bassoon)$/.test(k) ? "reed" : /^sax/.test(k) ? "sax" : /^(trumpet|trombone|horn|tuba|charcheta|sousaphone)$/.test(k) ? "brass" : /^(violin|viola|cello|contrabass)$/.test(k) ? "bow" : /^(accordion|accordion_btn|melodica|harmonica)$/.test(k) ? "box" : /^(vibes|glock)$/.test(k) ? "metal" : "bars");
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Cuerda pulsada (Karplus-Strong): ruido que da vueltas en un retardo del largo del periodo y se va apagando.
 *  `soft` 0–1 = qué tan opaco empieza; `keep` = cuánto dura. Afina con un retardo fraccionario. */
export function pluck(midi: number, sr: number, secs: number, soft: number, keep: number, rnd: () => number = Math.random): Float32Array {
  const f = hz(midi), per = sr / f - 0.5, n = Math.floor(per), fr = per - n, buf = new Float32Array(n + 2), out = new Float32Array(Math.floor(sr * secs)); let lp = 0; for (let i = 0; i < buf.length; i++) { lp += (rnd() * 2 - 1 - lp) * (1 - soft); buf[i] = lp; }
  const len = buf.length, g = Math.pow(keep, 1 / f); let w = 0, prev = 0, peak = 1e-6;
  for (let i = 0; i < out.length; i++) { const a = buf[(w - n + len * 2) % len], b = buf[(w - n - 1 + len * 2) % len], x = a * (1 - fr) + b * fr, y = g * 0.5 * (x + prev); prev = x; buf[w] = y; w = (w + 1) % len; out[i] = i < n + 2 ? x : y; peak = Math.max(peak, Math.abs(out[i])); }
  const fade = Math.min(out.length, Math.floor(sr * 0.08)); for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * Math.min(1, (out.length - i) / fade); return out;
}
const PL: Partial<Record<Timbre, [secs: number, soft: number, keep: number, vol: number]>> = { nylon: [1.8, 0.72, 0.02, 0.55], steel: [2.4, 0.35, 0.06, 0.45], electric: [2.6, 0.55, 0.12, 0.45], bass: [2.2, 0.86, 0.09, 0.8], harp: [3, 0.6, 0.14, 0.5] };
/** Armónicos (número, fuerza), ataque, duración y si se apaga sola (percutida) o se sostiene. */
const AD: Partial<Record<Timbre, { h: [number, number][]; att: number; dur: number; hit?: boolean; vib?: number; noise?: number; vol: number }>> = {
  piano: { h: [[1, 1], [2, 0.5], [3, 0.28], [4, 0.16], [5, 0.08], [6.02, 0.05]], att: 0.004, dur: 1.6, hit: true, vol: 0.32 }, bars: { h: [[1, 1], [4, 0.3], [9.2, 0.1]], att: 0.002, dur: 0.7, hit: true, vol: 0.5 }, metal: { h: [[1, 1], [4, 0.22], [6.3, 0.1]], att: 0.002, dur: 2, hit: true, vol: 0.4 },
  flute: { h: [[1, 1], [2, 0.28], [3, 0.08]], att: 0.06, dur: 0.8, vib: 4, noise: 0.03, vol: 0.34 }, reed: { h: [[1, 1], [2, 0.12], [3, 0.6], [5, 0.34], [7, 0.16]], att: 0.04, dur: 0.8, vol: 0.2 }, sax: { h: [[1, 1], [2, 0.7], [3, 0.55], [4, 0.35], [5, 0.25], [6, 0.14]], att: 0.05, dur: 0.8, vib: 5, noise: 0.015, vol: 0.17 },
  brass: { h: [[1, 0.8], [2, 1], [3, 0.8], [4, 0.6], [5, 0.4], [6, 0.26], [7, 0.16]], att: 0.05, dur: 0.75, vol: 0.13 }, bow: { h: [[1, 1], [2, 0.6], [3, 0.5], [4, 0.3], [5, 0.25], [6, 0.18], [8, 0.1]], att: 0.09, dur: 1, vib: 6, vol: 0.17 }, box: { h: [[1, 1], [1.004, 0.9], [2, 0.6], [3, 0.5], [4.01, 0.25], [6, 0.14]], att: 0.03, dur: 0.8, vol: 0.13 },
};
const cache = new Map<string, AudioBuffer>();
/** Toca una o varias notas a la vez (en cuerdas pulsadas, rasgueadas). Devuelve los segundos que dura. */
export function play(midis: number[], kind: string, at = 0): number {
  if (kind === "jarana" && !at && playJarana(midis, ctx())) return 1.5;
  const a = ctx(), tb = timbreOf(kind), t0 = a.currentTime + 0.01 + at, p = PL[tb], out = a.createGain(); out.gain.value = 1 / Math.sqrt(Math.max(1, midis.length)); out.connect(a.destination); let secs = 0;
  midis.slice().sort((x, y) => x - y).forEach((m, i) => {
    if (p) { const key = `${tb}${m}`; let b = cache.get(key); if (!b) { const d = pluck(m, a.sampleRate, p[0], p[1], p[2]); b = a.createBuffer(1, d.length, a.sampleRate); b.getChannelData(0).set(d); if (cache.size > 160) cache.delete(cache.keys().next().value!); cache.set(key, b); } const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = p[3]; s.connect(g).connect(out); s.start(t0 + i * 0.022); secs = Math.max(secs, 0.9); return; }
    const d = AD[tb]!, f = hz(m), g = a.createGain(), end = t0 + d.dur; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(d.vol, t0 + d.att); if (d.hit) g.gain.exponentialRampToValueAtTime(0.0004, end); else { g.gain.setValueAtTime(d.vol, Math.max(t0 + d.att, end - 0.12)); g.gain.exponentialRampToValueAtTime(0.0004, end); } g.connect(out);
    const lfo = d.vib ? a.createOscillator() : null, lg = lfo && a.createGain(); if (lfo && lg) { lfo.frequency.value = 5.3; lg.gain.setValueAtTime(0, t0); lg.gain.linearRampToValueAtTime(d.vib!, t0 + 0.35); lfo.connect(lg); lfo.start(t0); lfo.stop(end); }
    for (const [n, v] of d.h) { if (f * n > a.sampleRate * 0.45) continue; const o = a.createOscillator(), og = a.createGain(); o.frequency.value = f * n; og.gain.value = v; if (lg) { lg.connect(o.detune); } o.connect(og).connect(g); o.start(t0); o.stop(end + 0.02); } secs = Math.max(secs, d.dur);
  });
  return secs;
}
/** Un golpe. Con cajón, djembé y tambora suena su grabación; mientras carga, el sonido de antes. */
export const hit = (gm: number, kind = "") => { if (!hitOwn(kind.replace("solo:", ""), gm === 36, ctx())) hitGm(gm); return 0.5; };
/** Baja los sonidos propios de ese instrumento, si los tiene. */
export const prepara = (kind: string) => { if (typeof AudioContext !== "undefined") void prepareOwn(kind.replace("solo:", ""), ctx()); };
