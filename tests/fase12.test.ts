// Fase 12: acordes compuestos, micrófono en los registros grave y agudo, identidad por compás.
import { rank } from "../src/ui/buscar";
import test from "node:test";
import assert from "node:assert/strict";
import { parseChord, transposeChord } from "../src/modules/escenario/chart";
import { voicings, keysVoicing } from "../src/score/chords";
import { normalizeTake } from "../src/compose/hum";
import { rawMono } from "../src/compose/oir";
import { createSong, applyOp, barIds, barOfId, finishScore, fromJson, toJson } from "../src/score/model";

const pcs = (n: string) => { const c = parseChord(n)!; return [...new Set(c.type.iv.map((i) => (c.root + i) % 12))].sort((a, b) => a - b).join(" "); };

test("acordes complejos: cada tensión se conserva", () => {
  const want: Record<string, string> = {
    C13: "0 2 4 7 9 10", C13sus4: "0 2 5 7 9 10", G9sus4: "0 2 5 7 9", "C7(b9,#11)": "0 1 4 6 7 10", "C7b9#5": "0 1 4 8 10",
    "Cmaj7#5": "0 4 8 11", "Cmaj9#11": "0 2 4 6 7 11", Bbmaj13: "0 2 5 7 9 10", "Am(maj9)": "0 4 8 9 11", "Ddim(maj7)": "1 2 5 8",
    "C7#9b13": "0 3 4 7 8 10", "E7sus4(b9)": "2 4 5 9 11", "Gm6/9": "2 4 7 9 10", A7b13: "1 4 5 7 9", "Fmaj7(add13)": "0 2 4 5 9",
    Csus2sus4: "0 2 5 7", C7alt: "0 1 3 4 6 8 10", "Dm7(11)": "0 2 5 7 9", "Em7b5": "2 4 7 10", "Cmaj13#11": "0 2 4 6 7 9 11", "C7#11": "0 4 6 7 10",
  };
  for (const [n, w] of Object.entries(want)) assert.equal(pcs(n), w, n);
});
test("acordes: bajo, poliacorde y transposición", () => {
  assert.equal(parseChord("Dm7/G")!.bass, 7);
  const p = parseChord("D/C7")!;
  assert.equal(p.root, 0); assert.equal(pcs("D/C7"), "0 2 4 6 7 9 10");
  assert.equal(transposeChord("Gm6/9", 2), "Am69");
  assert.equal(pcs(transposeChord("D/C7", 5)), [...new Set("0 2 4 6 7 9 10".split(" ").map((x) => (+x + 5) % 12))].sort((a, b) => a - b).join(" "));
  // Los comunes siguen siendo los de siempre y lo que no se entiende no cambia mayor por menor.
  assert.equal(parseChord("Am7")!.type.k, "m7"); assert.equal(parseChord("Cmaj7")!.type.g, "Séptimas");
  assert.equal(parseChord("Cmaj7zz")!.type.k, "maj7");
});
test("acordes complejos: hay posición de guitarra y de teclado", () => {
  for (const n of ["C7alt", "C13sus4", "Cmaj9#11", "Bbmaj13", "C7(b9,#11)", "D/C7", "A7b13"]) {
    const c = parseChord(n)!;
    assert.ok(voicings(c.root, c.type).length > 0, `guitarra: ${n}`);
    assert.ok(keysVoicing(c.root, c.type, 5).length >= 4, `teclado: ${n}`);
  }
});

const sr = 16000;
function pluck(ms: number[], step = 0.3, gain = 0.18) {
  const x = new Float32Array(Math.ceil((ms.length * step + 0.8) * sr));
  ms.forEach((m, k) => {
    const f = 440 * 2 ** ((m - 69) / 12), s = Math.round((0.3 + k * step) * sr), L = Math.round(step * 0.95 * sr);
    for (let i = 0; i < L; i++) { const t = i / sr; let y = 0; for (let h = 1; h <= 8 && f * h < sr / 2; h++) y += (Math.sin(2 * Math.PI * f * h * t) / h) * Math.exp(-t * (1.2 + h * 0.5)); x[s + i] += y * Math.min(1, t / 0.004) * Math.min(1, (L - i) / (0.02 * sr)) * gain; }
  });
  return x;
}
for (const [name, ms] of [
  ["bajo de 4 cuerdas", [28, 28, 31, 33, 28, 31, 33, 35]], ["bajo de 5 cuerdas", [23, 24, 26, 28, 23, 24, 26, 28]],
  ["guitarra", [57, 60, 64, 69, 67, 64, 60, 57]], ["violín agudo", [88, 91, 93, 95, 93, 91, 88, 86]], ["flauta aguda", [91, 93, 95, 96, 95, 93, 91]],
] as [string, number[]][]) test(`micrófono: ${name}`, () => {
  assert.deepEqual(rawMono(pluck(ms), sr).map((n) => n.midi), ms);
});
test("micrófono: una toma muy baja se sigue oyendo, y el silencio no inventa notas", () => {
  assert.equal(rawMono(pluck([57, 60, 64, 69], 0.3, 0.01), sr).length, 4);
  const q = new Float32Array(sr); for (let i = 0; i < q.length; i++) q[i] = Math.sin(i * 12.9898) * 0.001;
  assert.equal(normalizeTake(q), q); assert.equal(rawMono(q, sr).length, 0);
});

test("identidad por compás: sobrevive a insertar, borrar y guardar", () => {
  const s = createSong("blank_gtr", 6, "x"); finishScore(s);
  assert.deepEqual(barIds(s), [0, 1, 2, 3, 4, 5]);
  applyOp(s, { k: "barIns", at: 2 }); applyOp(s, { k: "barIns", at: 0 });
  assert.deepEqual(barIds(s), [7, 0, 1, 6, 2, 3, 4, 5]);
  applyOp(s, { k: "barDel", at: 2 });
  assert.equal(barOfId(s, 1), -1); assert.equal(barOfId(s, 5), 6);
  const r = fromJson(toJson(s));
  assert.deepEqual(barIds(r), barIds(s));
  applyOp(r, { k: "barIns", at: 7 }); assert.equal(barIds(r)[7], 8, "un número borrado no se reutiliza");
});

test("buscador: sin acentos, todas las palabras y el nombre pesa más que la explicación", () => {
  const l = [{ name: "Exportar", sub: "MP3, metrónomo incluido", group: "Archivo" }, { name: "Metrónomo y entrenador", sub: "Compases mixtos", group: "Practicar" }, { name: "Segunda voz", sub: "Terceras", group: "Ideas" }];
  assert.deepEqual(rank(l, "metronomo"), [1, 0]);
  assert.deepEqual(rank(l, "METRÓNOMO mixtos"), [1]);
  assert.deepEqual(rank(l, "nada de esto"), []);
});

test("buscador: encuentra con otras palabras y otras formas del verbo", () => {
  const l = [["Escribir tocando", "Toca o canta y queda escrito"], ["Práctica del día", "Rutina"], ["Mezclador", "Volumen, paneo, solo"], ["Tomas: la mejor de cada compás", "Grabas varias sobre la canción"], ["Exportar", "MP3, WAV, PDF"]].map(([name, sub]) => ({ name, sub, group: "" }));
  const r = (q: string) => rank(l, q).map((i) => l[i].name);
  assert.ok(r("grabar").includes("Escribir tocando") && r("grabar").includes("Tomas: la mejor de cada compás"));
  assert.equal(r("diario")[0], "Práctica del día"); assert.equal(r("pistas")[0], "Mezclador"); assert.equal(r("imprimir")[0], "Exportar"); assert.deepEqual(r("xilofonista"), []);
});
