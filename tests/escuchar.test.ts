// 4.11: compases irregulares, la red de la batería y las cuerdas apagadas. Todo con sonidos inventados.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { metricaRara } from "../src/transcribe/metrica"; import { analyzeNotes } from "../src/transcribe/analyze"; import { marcaApagadas } from "../src/transcribe/apagadas"; import { transcribeDrums } from "../src/transcribe/drums"; import { dibujo, piezas } from "../src/transcribe/oidoBateria"; import { abrirRed } from "../src/leer/mano/red"; import { buildScore } from "../src/transcribe/build"; import type { RawNote } from "../src/transcribe/types";
const FPS = 22050 / 512; let sem = 1; const azar = () => { sem = (sem * 1103515245 + 12345) & 0x7fffffff; return sem / 0x7fffffff; };
/** Un patrón de `n` corcheas, tantos compases: bombo y caja donde se diga, platillo en todas, bajo con el bombo. */
function toca(n: number, k: number[], s: number[], bars: number, e = 0.25) {
  const dr: RawNote[] = [], ba: RawNote[] = [], no: RawNote[] = [], pr = [0, 5, 7, 9], env = new Float32Array(Math.ceil((n * bars * e + 2) * FPS)), on = (t: number, v: number) => { const i = Math.round(t * FPS); for (let d = -1; d < 2; d++) env[i + d] = Math.max(env[i + d] ?? 0, v * (d ? 0.4 : 1)); };
  for (let b = 0; b < bars; b++) for (let i = 0; i < n; i++) { const t = (b * n + i) * e + 0.1 + (azar() - 0.5) * 0.01, N = (p: number, l = 0.1) => ({ s: t, e: t + l, p, a: 0.7 }); dr.push(N(42)); on(t, 0.4); if (k.includes(i)) { dr.push(N(36)); ba.push(N(33 + pr[b % 4], 0.3)); on(t, 1); } if (s.includes(i)) { dr.push(N(38)); on(t, 1); } if (!i) for (const c of [0, 4, 7]) no.push(N(57 + pr[b % 4] + c, 0.5)); }
  return { dr, ba, no, env, dur: n * bars * e + 1 };
}
const pulsos = (dur: number, p: number) => Array.from({ length: Math.floor(dur / p) }, (_, i) => 0.1 + i * p);
test("compases: 5/4, 7/8 y 6/8 por lo que se repite; 4/4 y 3/4 se quedan como están", () => {
  const pide = (n: number, k: number[], s: number[], bars: number, por = 0.5) => { const x = toca(n, k, s, bars); return metricaRara(pulsos(x.dur, por), x.dr, x.ba, x.no, x.env, FPS); };
  assert.equal(pide(10, [0, 3, 6], [4, 8], 14)?.ts, "5/4"); assert.equal(pide(7, [0, 3], [4], 22)?.ts, "7/8"); assert.equal(pide(6, [0], [3], 24)?.ts, "6/8"); assert.equal(pide(7, [0, 3], [4], 22, 0.75)?.ts, "7/8", "aunque el pulso venga mal");
  assert.equal(pide(8, [0, 5], [2, 6], 18), null); assert.equal(pide(8, [0, 3, 4], [2, 6], 18), null); assert.equal(pide(6, [0], [2, 4], 24), null); assert.equal(metricaRara([0, 1, 2], [], [], [], new Float32Array(9), FPS), null);
});
test("7/8 llega a la partitura con su métrica y las notas en su lugar", () => {
  const x = toca(7, [0, 3], [4], 20), a = analyzeNotes({ notes: [...x.ba, ...x.no], drums: x.dr, beats: pulsos(x.dur, 0.5), duration: x.dur, tempo: 120, mode: "mix", audio: { onset: x.env, bassOnset: x.env, fps: FPS, rms: new Float32Array(60).fill(0.2) } });
  assert.equal(a.ts, "7/8"); assert.equal(a.meter, 3.5); assert.ok(Math.abs(a.tempo - 120) < 2, `${a.tempo}`); assert.match(a.notesForUser[0], /7\/8/);
  const s = buildScore(a, { mode: "mix", presets: {}, drums: true, sensitivity: 0.5, markDoubtful: false, title: "Prueba" }), mb = s.masterBars[3]; assert.equal(`${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`, "7/8"); assert.ok(Math.abs(s.masterBars.length - 20) <= 1, `${s.masterBars.length}`);
  const d = s.tracks.find((t) => t.staves[0].isPercussion)!, bar = d.staves[0].bars[5].voices[0].beats; assert.equal(bar.reduce((q, b) => q + b.playbackDuration, 0), 3360); const cs = bar.filter((b) => b.notes.some((n) => d.percussionArticulations[n.percussionArticulation]?.outputMidiNumber === 38)); assert.deepEqual(cs.map((b) => b.playbackStart), [1920]);
});
const SR = 22050, B = readFileSync("src/transcribe/bateria.bin"), red = abrirRed(B.buffer.slice(B.byteOffset, B.byteOffset + B.length) as ArrayBuffer);
test("la red de la batería abre, da siete respuestas por cuadro y oye bombo y platillo", () => {
  const x = new Float32Array(SR * 6); for (let k = 0; k < 10; k++) { const a = Math.round((0.3 + k * 0.5) * SR); for (let i = 0; i < 6000; i++) x[a + i] += k % 2 ? (azar() - 0.5) * 0.5 * Math.exp(-i / 700) * (i % 2 ? 1 : -1) : Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-i / 350)) * (i / SR)) * Math.exp(-i / 2200); }
  const g = dibujo(x); assert.equal(g.d.length, g.n * 48); assert.ok(g.d.every((v) => Number.isFinite(v))); const p = piezas(x, red); assert.equal(p.p.length, p.n * 7); assert.ok(p.p.every((v) => v >= 0 && v <= 1));
  const r = transcribeDrums(x, SR, red), cerca = (t: number, ps: number[]) => r.some((n) => ps.includes(n.p) && Math.abs(n.s - t) < 0.05); let k = 0, h = 0; for (let i = 0; i < 10; i += 2) { if (cerca(0.3 + i * 0.5, [36])) k++; if (cerca(0.8 + i * 0.5, [42, 46, 38, 51, 49])) h++; } assert.ok(k >= 4, `bombo ${k}`); assert.ok(h >= 4, `agudo ${h}`); assert.ok(r.every((n, i) => !i || n.s >= r[i - 1].s));
  assert.deepEqual(transcribeDrums(new Float32Array(SR), SR, red).length, 0);
});
test("cuerdas: la libre queda igual, la apagada lleva palm mute y la que no tiene altura, ×", () => {
  // Cuerda apagada de verdad: grabación CC0 de Karoryfer (emilyguitar).
  const raw = readFileSync("tests/datos/cuerda-muerta-cc0.pcm"), M = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const x = Float32Array.from({ length: SR * 9 }, () => (azar() - 0.5) * 0.004), hz = 110, notes: RawNote[] = [], pon = (t: number, tau: number, ruido: boolean) => { const a = Math.round(t * SR), k3 = Math.round(t * 10) % 3; for (let i = 0; i < SR * 0.45; i++) { const s = i / SR; if (ruido) { x[a + i] += i < 5600 ? (M[k3 * 5600 + i] / 32768) * 0.7 : 0; } else for (let h = 1; h < 9; h++) x[a + i] += (0.4 / h) * Math.sin(2 * Math.PI * hz * h * s) * Math.exp(-s / (tau / (1 + (tau < 0.2 ? h * 0.25 : h * 0.03)))); } if (!ruido) notes.push({ s: t, e: t + 0.3, p: 45, a: 0.6 }); };
  for (let i = 0; i < 6; i++) pon(0.2 + i * 0.45, 1.6, false); for (let i = 0; i < 6; i++) pon(2.9 + i * 0.45, 0.07, false); for (let i = 0; i < 5; i++) pon(5.6 + i * 0.45, 1, true);
  const r = marcaApagadas(x, SR, notes), en = (a: number, z: number, f?: string) => r.filter((n) => n.s >= a && n.s < z && (f ? n.fx?.includes(f as "dead") : !n.fx?.length)).length; assert.ok(en(0, 2.7) >= 5, `libres ${en(0, 2.7)}`); assert.ok(en(2.8, 5.4, "palmMute") >= 4, `palma ${en(2.8, 5.4, "palmMute")}`); assert.ok(en(5.5, 8, "dead") >= 4, `muertas ${en(5.5, 8, "dead")}`); assert.deepEqual(marcaApagadas(x, SR, []), []);
});
