// Entrada de sonido (micrófono, directo, mezcladora) y detector de una sola voz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, constraints, DEFAULT, problems } from "../src/audio/entrada";
import { decodePcm } from "../src/audio/nativa";
import { hearNotes, downsample, finishPoly } from "../src/compose/oir";
import { onsets } from "../src/compose/notas";

const sr = 16000, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Cuerda pulsada con armónicos. `weak`: cuánto queda de la fundamental (el micrófono de un teléfono casi no la oye). */
function bass(ns: [number, number, number][], secs: number, weak = 1, hum = 0) {
  const x = new Float32Array(secs * sr);
  for (const [t, d, m] of ns) { const a = Math.round(t * sr), n = Math.round(d * sr); for (let i = 0; i < n; i++) { const s = i / sr; let v = 0; for (let k = 1; k <= 10; k++) v += Math.sin(2 * Math.PI * hz(m) * k * s) * Math.exp(-s * (0.8 + 0.6 * k)) * (k === 1 ? weak : 0.8 / k); x[a + i] += 0.25 * v * Math.min(1, s / 0.005) * Math.min(1, (n - i) / 200); } }
  for (let i = 0; i < x.length; i++) x[i] += hum * Math.sin((2 * Math.PI * 60 * i) / sr);
  return x;
}
const line = (l: number[], step = 0.3): [number, number, number][] => l.map((m, i) => [0.4 + i * step, step * 0.95, m]);
test("bajo: no brinca de octava aunque la fundamental casi no llegue", () => {
  const l = [28, 40, 28, 33, 45, 33, 31, 43, 38, 50];
  for (const weak of [1, 0.15, 0.05]) assert.deepEqual(hearNotes(bass(line(l), 4.5, weak), sr, "bajo").map((n) => n.p), l, `fundamental ${weak}`);
});
test("bajo: notas iguales seguidas se cuentan todas y empiezan a tiempo", () => {
  const l = Array(12).fill(33), r = hearNotes(bass(line(l, 0.2), 3.6), sr, "bajo", { direct: true });
  assert.equal(r.length, 12); r.forEach((n, i) => assert.ok(Math.abs(n.s - (0.4 + i * 0.2)) < 0.04, `${i}: ${n.s}`));
});
test("directo: un bajo sostenido no se confunde con zumbido", () => {
  const l = Array(10).fill(35), x = bass(line(l, 0.5), 6);
  assert.equal(hearNotes(x, sr, "bajo", { direct: true }).length, 10);
});
test("ataques: vibrato no inventa notas", () => {
  const x = Float32Array.from({ length: sr * 3 }, (_, i) => { const t = i / sr; return t < 0.5 ? 0 : 0.3 * Math.min(1, (t - 0.5) / 0.02) * Math.sin(2 * Math.PI * 440 * t + 4 * Math.sin(2 * Math.PI * 5.5 * t)); });
  assert.equal(hearNotes(x, sr, "melodia").length, 1); assert.ok(onsets(x, sr, 0.001).some((o) => Math.abs(o.at - 50) < 5));
});
test("entrada: ajustes sanos, restricciones y avisos", () => {
  assert.deepEqual(clean(null), DEFAULT); assert.deepEqual(clean({ kind: "x" as never, channel: 9 as never, hp: 33, monitor: 7 }), { ...DEFAULT, monitor: 1 });
  const e = clean({ kind: "directo", device: "abc", label: "Scarlett" }), c = constraints(e, true);
  assert.deepEqual(c.deviceId, { exact: "abc" }); assert.equal(c.echoCancellation, false); assert.equal(c.autoGainControl, false); assert.equal(constraints(DEFAULT, true).echoCancellation, true);
  assert.equal(constraints(clean({ device: "n:7" })).deviceId, undefined);
  assert.match(problems(e, { label: "Built-in Microphone", channels: 1, lost: 0, secs: 0, wrong: true }).join(" "), /Pediste «Scarlett».*micrófono del aparato/);
  assert.deepEqual(problems(e, { label: "Scarlett Solo USB", channels: 2, lost: 0, secs: 9, wrong: false }), []);
  assert.match(problems({ ...e, channel: 2 }, { label: "USB", channels: 1, lost: 0.2, secs: 9, wrong: false }).join(" "), /un solo canal.*Se perdieron 0\.20/);
});
test("captura propia: 16 bits a muestras; bajar conserva el largo", () => {
  const b = Buffer.alloc(6); b.writeInt16LE(16384, 0); b.writeInt16LE(-32768, 2); b.writeInt16LE(-1, 4);
  assert.deepEqual([...decodePcm(b.toString("base64"))].map((v) => +v.toFixed(4)), [0.5, -1, -0]);
  assert.equal(downsample(new Float32Array(48000), 48000).length, 16000); assert.deepEqual(finishPoly([], new Float32Array(sr), sr, true), []);
});
