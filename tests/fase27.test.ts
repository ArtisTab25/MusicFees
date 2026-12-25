// Fase 27: grabar y transcribir (afinación, unión de tomas, revisión, sesiones y práctica con grabación).
import { test } from "node:test";
import assert from "node:assert/strict";
import { drift, off, perNote, verdict, type Frame, type Target } from "../src/grabar/afinacion";
import { barScores, choose, join, quietCut, type Pass } from "../src/grabar/unir";
import { compare, fixes, put, toTicks, withDoubts } from "../src/grabar/revision";
import { about, fix } from "../src/grabar/sesiones";
import { guessStem, mix, monoPcm, silent, wav } from "../src/grabar/pista";
import { hearNotes } from "../src/compose/oir";
import { compareTake } from "../src/train/compare";
import type { Ev } from "../src/arreglo/base";

const N = (s: number, p: number): Target => ({ s, e: s + 960, p, b: 0, i: 0, v: 0 }), fr = (s: number, m: number, from = 0): Frame[] => Array.from({ length: 24 }, (_, i) => ({ k: s + i * 40, m: i * 40 < from ? null : m }));
test("afinación: arriba, abajo, otra nota, callada y tarde", () => {
  const l = perNote([N(0, 60), N(960, 62), N(1920, 64), N(2880, 65), N(3840, 67)], [...fr(0, 60.05), ...fr(960, 62.35), ...fr(1920, 63.6), ...fr(2880, 68), ...fr(3840, 67, 400)]); assert.deepEqual(l.slice(0, 4).map((x) => verdict(x)), ["bien", "arriba", "abajo", "otra"]); assert.equal(l[1].cents, 35); assert.equal(l[4].late, 400);
  assert.equal(verdict(perNote([N(0, 60)], [])[0]), "callada"); assert.equal(off(48, 60, true), 0); assert.equal(off(48, 60, false), -12);
  // Un arranque resbalado no ensucia la nota.
  assert.equal(perNote([N(0, 60)], [{ k: 20, m: 59.4 }, { k: 60, m: 59.6 }, ...fr(300, 60)])[0].cents, 0);
});
test("afinación: si todo va corrido igual, es el instrumento", () => { const mk = (c: number[]) => c.map((cents, i) => ({ n: N(i * 960, 60), cents, sway: 0, late: 0 })); assert.equal(drift(mk([22, 25, 24, 28, 23, 24])), 24); assert.equal(drift(mk([22, -25, 4, -28, 40, 0])), 0); assert.equal(drift(mk([25, 25])), 0); });
const SR = 8000, tone = (f: number, amp: number, marks: number[]): Pass => { const x = new Float32Array(Math.round((marks[marks.length - 1] + 0.3) * SR)); for (let b = 0; b + 1 < marks.length; b++) for (let i = Math.round(marks[b] * SR); i < Math.round((marks[b + 1] - 0.05) * SR); i++) x[i] = amp * Math.sin((2 * Math.PI * f * i) / SR) * Math.min(1, (i - marks[b] * SR) / 160, ((marks[b + 1] - 0.05) * SR - i) / 160); return { x, sr: SR, marks }; };
test("unir: cada compás sale de su toma, a su hora y sin chasquidos", () => {
  const A = tone(220, 0.5, [0.3, 1.3, 2.3, 3.3]), B = tone(330, 0.5, [0.5, 1.5, 2.51, 3.5]), j = join([A, B], [0, 1, 0]); const hz = (from: number) => { let n = 0; const a = Math.round((from + 0.2) * SR), z = a + SR / 2; for (let i = a + 1; i < z; i++) if (j.x[i - 1] < 0 && j.x[i] >= 0) n++; return n * 2; };
  assert.ok(Math.abs(j.marks[3] - j.marks[0] - 3) < 1e-6, "dura lo mismo"); assert.deepEqual([0, 1, 2].map((b) => Math.round(hz(j.marks[b]) / 110)), [2, 3, 2]);
  let jump = 0; for (let i = 1; i < j.x.length; i++) jump = Math.max(jump, Math.abs(j.x[i] - j.x[i - 1])); const natural = 0.5 * 2 * Math.PI * 330 / SR * 1.05; const flat = join([A, A], [0, 0, 0]); let j2 = 0; for (let i = 1; i < flat.x.length; i++) j2 = Math.max(j2, Math.abs(flat.x[i] - flat.x[i - 1])); assert.ok(jump <= Math.max(natural, j2) + 1e-6, `salto ${jump}`);
  assert.ok(quietCut(A, B, 1) < 0, "corta en el silencio de antes del compás");
});
test("unir: aun cortando a media nota no hay salto brusco", () => { const mk = (ph: number): Pass => { const x = new Float32Array(3 * SR); for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 200 * i) / SR + ph); return { x, sr: SR, marks: [0.2, 1.2, 2.2] }; }, j = join([mk(0), mk(2)], [0, 1]); let m = 0; for (let i = 1; i < j.x.length; i++) m = Math.max(m, Math.abs(j.x[i] - j.x[i - 1])); assert.ok(m < 0.12, String(m)); });
test("unir: puntaje por compás y elección con pocos cortes", () => {
  const exp = [0, 500, 1000, 1500].map((t, i) => ({ t, midi: 60 + i, bar: i < 2 ? 0 : 1 })), good = compareTake(exp, exp.map((e) => ({ t: e.t + 5, midi: e.midi }))), bad = compareTake(exp, [{ t: 0, midi: 60 }, { t: 500, midi: 66 }, { t: 1005, midi: 62 }, { t: 1505, midi: 63 }]); const s = [barScores(bad, 0, 1), barScores(good, 0, 1)]; assert.ok(s[1][0]! > s[0][0]!); assert.deepEqual(choose(s), [1, 1], "no cambia de toma si casi da igual"); assert.deepEqual(choose([[90, 10, null], [20, 80, null]]), [0, 1, 1]); assert.equal(barScores(good, 5, 5)[0], null);
});
const E = (s: number, ...p: number[]): Ev => ({ s, e: s + 960, ns: p.map((pitch) => ({ pitch, fx: [] })) });
test("revisión: encuentra lo distinto, lo que falta y lo que sobra, y respeta el cambio de octava", () => {
  const ev = [E(0, 60), E(960, 62), E(1920, 64)], h = [{ s: 10, e: 900, p: 48 }, { s: 980, e: 1800, p: 51 }, { s: 2880, e: 3700, p: 55 }], l = compare(ev, h, 12); assert.deepEqual(l.map((x) => [x.kind, x.s]), [["altura", 960], ["falta", 1920], ["sobra", 2880]]); assert.deepEqual(l[0].got, [63]); assert.equal(compare(ev, [{ s: 0, e: 900, p: 60 }, { s: 960, e: 1800, p: 74 }, { s: 1920, e: 2800, p: 64 }]).length, 0, "la octava no es error");
  const nm = (p: number) => String(p), f = fixes(l[0], nm); assert.ok(f[0].same); assert.deepEqual(f[1], { label: "Cambiar a 63", to: [63] }); assert.deepEqual(put(ev, l[0], [63])[1].ns.map((n) => n.pitch), [63]); assert.equal(put(ev, l[1], []).length, 2); const a = put(ev, l[2], [67]); assert.deepEqual(a.map((x) => x.s), [0, 960, 1920, 2880]); assert.deepEqual(withDoubts(l, ev, [0, 960]).map((x) => x.kind), ["duda", "altura", "falta", "sobra"]); assert.deepEqual(toTicks([{ s: 1.5, e: 2, p: 60, a: 1 }], 1, 120).map((x) => [x.s, x.e]), [[960, 1920]]);
});
test("sesiones: lo dañado se descarta y se describe en palabras", () => { assert.equal(fix({ name: "x" }), null); const s = fix({ id: "a", name: "Bajo", what: "bajo", entrada: { kind: "directo", device: "z", label: "UMC202HD", channel: 1, hp: 0, hum: 60, buffer: "medio", monitor: 0 }, mic: { gain: 900, auto: false }, latency: 9999 } as never)!; assert.equal(s.mic!.gain, 32); assert.equal(s.latency, 600); assert.match(about(s), /directo · UMC202HD · canal 1 · nivel ×32 · sin zumbido de 60 Hz/); assert.equal(fix({ id: "a", name: "b", what: "x" as never })!.what, "melodia"); });
test("práctica: callar una pista la quita y la mezcla no recorta", () => {
  const f = (v: number) => new Float32Array(1000).fill(v), s = { bass: monoPcm(f(0.7), f(0.7)), drums: monoPcm(f(0.6), f(0.6)) }; assert.ok(Math.abs(mix(s, { bass: 0 })[5] / 32767 - 0.6) < 0.01); assert.ok(Math.max(...mix(s, {})) <= 32000); assert.equal(guessStem("Mi rola - bajo.mp3"), "bass"); assert.equal(guessStem("x_vocals.wav"), "vocals"); assert.ok(silent(new Int16Array(5000))); assert.ok(!silent(s.bass)); assert.equal(wav(s.bass, 44100).size, 44 + 2000);
});
test("oír: una sola nota repetida no se confunde con zumbido, y el zumbido parejo sí se quita", () => {
  const sr = 16000, mk = (f: number, hum: boolean) => { const x = new Float32Array(sr * 5); for (let i = 0; i < x.length; i++) { const t = i / sr, u = t % 0.6, e = hum ? 0.3 : Math.min(1, u / 0.01) * Math.exp(-u * 2.5); let v = 0; for (let h = 1; h < (hum ? 2 : 7); h++) v += Math.sin(2 * Math.PI * f * h * t) / h; x[i] = v * e * 0.25; } return x; };
  for (const f of [110, 146.8, 220]) { const l = hearNotes(mk(f, false), sr, "melodia"); assert.ok(l.length >= 7, `${f} Hz: ${l.length}`); } assert.equal(hearNotes(mk(60, true), sr, "melodia").length, 0);
});
