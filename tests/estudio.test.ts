// Estudio de grabación: las condiciones cambian lo que se oye, y a la mitad no cambian nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { advise, baseCond, denoise, fixCond, joiner, PRESETS, prepare, sameCond, softer, spectrum } from "../src/compose/lab";
import { hearNotes } from "../src/compose/oir";
const sr = 16000, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
function play(ns: [number, number, number, number?][], secs: number, noise = 0) {
  const x = new Float32Array(secs * sr); let r = 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 1073741824 - 1; };
  for (const [t, d, m, v = 0.25] of ns) { const a = Math.round(t * sr), n = Math.round(d * sr); for (let i = 0; i < n; i++) { const s = i / sr; let y = 0; for (let k = 1; k < 8 && hz(m) * k < 7500; k++) y += (Math.sin(2 * Math.PI * hz(m) * k * s) / k) * Math.exp(-s * (1 + k * 0.5)); x[a + i] += v * y * Math.min(1, s / 0.004) * Math.min(1, (n - i) / 200); } }
  if (noise) for (let i = 0; i < x.length; i++) x[i] += noise * rnd(); return x;
}
test("condiciones: lo normal equivale a no tener ninguna, y lo guardado raro se corrige", () => {
  const b = baseCond("melodia"); assert.equal(softer(b), 1); assert.equal(joiner(b), 1); assert.ok(sameCond(fixCond({}, "bajo"), baseCond("bajo")));
  const f = fixCond({ lo: 90, hi: 20, sens: 9, min: -1, room: "x" as never, hp: "abc" as never }, "melodia"); assert.ok(f.hi >= f.lo + 5 && f.sens === 1 && f.min === 0.03 && f.room === "auto" && f.hp === 0);
  for (const p of PRESETS) assert.ok(p.why.length > 15 && fixCond(p.set, "melodia"));
});
test("registro y notas suaves: la misma toma da otro resultado", () => {
  const x = play([[0.3, 0.5, 45], [0.9, 0.5, 69], [1.5, 0.5, 72], [2.1, 0.5, 76, 0.012]], 3), hear = (o = {}) => hearNotes(x, sr, "melodia", { direct: true, cond: fixCond(o, "melodia") }).map((n) => n.p);
  assert.deepEqual(hear({ lo: 60 }), [69, 72, 76]); assert.deepEqual(hear({ sens: 0.05 }), [45, 69, 72]);
});
test("nota más corta: las cortas se ignoran", () => {
  const x = play([[0.3, 0.5, 60], [0.9, 0.09, 64], [1.1, 0.5, 67]], 2); assert.deepEqual(hearNotes(x, sr, "melodia", { direct: true, cond: fixCond({ min: 0.2 }, "melodia") }).map((n) => n.p), [60, 67]);
});
test("restar el fondo: baja el ruido y conserva la nota", () => {
  const n = play([], 2, 0.05), y = denoise(n), e = (v: Float32Array) => Math.sqrt(v.reduce((s, q) => s + q * q, 0) / v.length); assert.ok(e(y) < e(n) * 0.35, `${e(y) / e(n)}`);
  const t = play([[0.5, 0.6, 60]], 2), z = denoise(t), seg = (v: Float32Array) => e(v.subarray(0.55 * sr, 0.9 * sr)); assert.ok(Math.abs(seg(z) / seg(t) - 1) < 0.12, `${seg(z) / seg(t)}`);
  const c = fixCond({ hp: 200 }, "melodia"), hum = Float32Array.from({ length: sr }, (_, i) => 0.6 * Math.sin((2 * Math.PI * 60 * i) / sr)); assert.ok(e(prepare(hum, sr, c)) < e(hum) * 0.02);
});
test("espectro: el eje va en notas y la nota queda en su renglón", () => {
  for (const m of [33, 57, 81]) { const s = spectrum(play([[0.2, 1, m]], 1.5), sr), col = Math.round(0.5 / s.dt); let b = 0; for (let r = 0; r < s.rows; r++) if (s.d[r * s.cols + col] > s.d[b * s.cols + col]) b = r; assert.ok(Math.abs(s.lo + b / s.per - m) <= 0.67, `${m}: ${s.lo + b / s.per}`); assert.equal(s.d.length, s.rows * s.cols); }
});
test("consejo: ruido, señal limpia y notas seguidas", () => {
  const l: [number, number, number][] = [60, 62, 64, 65].map((m, i) => [0.4 + i * 0.5, 0.4, m]), ns = l.map(([s, d, p]) => ({ s, e: s + d, p }));
  assert.equal(advise(play(l, 3, 0.09), sr, ns, "melodia").id, "ruido"); assert.equal(advise(play(l, 3), sr, ns, "melodia").id, "cable");
  const f = Array.from({ length: 16 }, (_, i): [number, number, number] => [0.4 + i * 0.1, 0.09, 60 + (i % 5)]); assert.match(advise(play([[0, 1.9, 60]], 1.9), sr, [{ s: 0, e: 1.9, p: 60 }], "melodia").text, /silencio/); assert.equal(advise(play(f, 2.8, 0.004), sr, f.map(([s, d, p]) => ({ s, e: s + d, p })), "melodia").id, "rapido");
});
