import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyMap, norm, label } from "../src/editor/keymap";
import { parseMeter, barClicks, barQuarters, judgeBar, rampStep, OnsetDetector } from "../src/practice/metro";
import { addPassage, practiced, weakPassages, reviewOrder, barsLabel } from "../src/practice/passages";
import { rangeFromSung, bestTranspose, capoFor } from "../src/practice/range";
import { chordScale, fretMap } from "../src/practice/scales";
import { indexScore, search, snippet } from "../src/practice/search";
import { chartSeconds, clockText, parseChart } from "../src/modules/escenario/chart";

const mem = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };

test("atajos: cambiar, intercambiar, teclas fijas y volver a fábrica", () => {
  const k = new KeyMap(mem());
  assert.equal(k.action("h"), "fx.hammer");
  assert.equal(k.action("Ctrl+l"), "app.loop");
  assert.equal(k.action("Ctrl+L"), "app.loop");
  // Poner el ligado en «q» libera la «h».
  assert.deepEqual(k.set("fx.hammer", "q"), { ok: true, swapped: undefined });
  assert.equal(k.action("q"), "fx.hammer");
  assert.equal(k.action("h"), undefined);
  // Poner el slide en «q» (ocupada): intercambian.
  const r = k.set("fx.slide", "Q");
  assert.equal(r.swapped, "fx.hammer");
  assert.equal(k.action("q"), "fx.slide");
  assert.equal(k.action("d"), "fx.hammer");
  // Fijas: no.
  assert.equal(k.set("fx.dead", "5").ok, false);
  assert.equal(k.set("app.save", "Ctrl+C").ok, false);
  assert.equal(k.changed, 2);
  k.reset();
  assert.equal(k.action("h"), "fx.hammer");
  assert.equal(norm(" "), "Espacio");
  assert.equal(label("ctrl+l"), "Ctrl + L");
});

test("metrónomo: compases, grupos, subdivisión y polirritmo", () => {
  assert.deepEqual(parseMeter("4/4")?.groups, [1, 1, 1, 1]);
  assert.deepEqual(parseMeter("6/8")?.groups, [3, 3]);
  assert.deepEqual(parseMeter("7/8")?.groups, [2, 2, 3]);
  assert.deepEqual(parseMeter("3+2+2/8")?.groups, [3, 2, 2]);
  assert.equal(parseMeter("3+2+2/8")?.text, "3+2+2/8");
  assert.equal(parseMeter("4/5"), null);
  assert.equal(parseMeter("hola"), null);
  const m44 = parseMeter("4/4")!;
  assert.equal(barQuarters(m44), 4);
  const c = barClicks(m44, 2);
  assert.equal(c.length, 8);
  assert.deepEqual(c.slice(0, 3).map((x) => [x.at, x.level]), [[0, 3], [0.5, 0], [1, 1]]);
  const m78 = parseMeter("7/8")!;
  assert.equal(barQuarters(m78), 3.5);
  assert.deepEqual(barClicks(m78).map((x) => x.level), [3, 0, 2, 0, 2, 0, 0]);
  const poly = barClicks(parseMeter("3/4")!, 1, 2).filter((x) => x.voice === "poly");
  assert.deepEqual(poly.map((x) => x.at), [0, 1.5]);
});

test("metrónomo: medir toques y subir el tempo solo con compases bien tocados", () => {
  const beats = [0, 0.5, 1, 1.5];
  const ok = judgeBar([0.01, 0.52, 1.0, 1.49], beats);
  assert.equal(ok.good, true); assert.equal(ok.hits, 4);
  assert.ok(Math.abs(ok.meanMs - 5) <= 1);
  const late = judgeBar([0.06, 0.56, 1.06, 1.56], beats);
  assert.equal(late.good, false); assert.equal(late.meanMs, 60);
  const miss = judgeBar([0, 0.5, 1], beats);
  assert.equal(miss.good, false); assert.equal(miss.hits, 3);
  const r = { from: 80, to: 90, step: 5, every: 2, needGood: true };
  let st = { bpm: 80, count: 0 };
  st = rampStep(r, st, true); assert.deepEqual(st, { bpm: 80, count: 1 });
  st = rampStep(r, st, false); assert.deepEqual(st, { bpm: 80, count: 0 });
  st = rampStep(r, rampStep(r, st, true), true); assert.equal(st.bpm, 85);
  st = rampStep(r, rampStep(r, st, true), true); assert.equal(st.bpm, 90);
  st = rampStep(r, rampStep(r, st, true), true); assert.equal(st.bpm, 90);
  // Detector: tres golpes en silencio.
  const sr = 8000, buf = new Float32Array(sr);
  for (const at of [0.1, 0.4, 0.7]) for (let i = 0; i < 300; i++) buf[Math.floor(at * sr) + i] = Math.sin(i) * Math.exp(-i / 80);
  const on = new OnsetDetector().push(buf, sr, 0);
  assert.equal(on.length, 3);
  assert.ok(Math.abs(on[0] - 0.1) < 0.04);
});

test("pasajes: marcar, repasar y sugeridos por Aprender", () => {
  let l = addPassage([], { from: 12, to: 9, track: 0, note: "cejilla" }, 1);
  assert.equal(l[0].from, 9); assert.equal(l[0].to, 12);
  l = addPassage(l, { from: 9, to: 12, track: 0, note: "cejilla del puente" }, 2);
  assert.equal(l.length, 1); assert.equal(l[0].note, "cejilla del puente");
  l = addPassage(l, { from: 0, to: 0, track: 0 }, 3);
  l = practiced(practiced(l, l[1].id, true, 4), l[0].id, false, 5);
  assert.equal(l[1].ok, 1); assert.equal(l[0].reps, 1);
  assert.equal(reviewOrder(l, 6)[0].id, l[0].id);
  const w = weakPassages({ 3: { plays: 4, clean: 1, best: 1 }, 4: { plays: 3, clean: 0, best: 1 }, 5: { plays: 5, clean: 5, best: 1 }, 9: { plays: 2, clean: 1, best: 1 } }, 1);
  assert.deepEqual(w.map((x) => [x.from, x.to]), [[3, 4], [9, 9]]);
  assert.equal(barsLabel({ from: 3, to: 4 }), "compases 4–5");
});

test("rango vocal: tono para cantar cómodo y cejilla", () => {
  assert.deepEqual(rangeFromSung([50, 51, 52, 53, 55, 57, 59, 60, 62, 64, 65, 30, 99]), { lo: 50, hi: 65 });
  assert.equal(rangeFromSung([60, 61]), null);
  // Melodía de La3 (57) a Mi5 (76) para alguien de 48 a 69: hay que bajar 7.
  const f = bestTranspose([57, 60, 64, 69, 72, 76], { lo: 48, hi: 69 });
  assert.equal(f[0].out, 0);
  assert.equal(f[0].semis, -7);
  // Si ya cabe, no se mueve.
  assert.equal(bestTranspose([60, 62, 64, 65, 67], { lo: 55, hi: 72 })[0].semis, 0);
  // Tocar en La bemol: cejilla 1 con formas de Sol, o 4 con formas de Mi.
  const cap = capoFor(8, false);
  assert.deepEqual(cap.map((c) => [c.capo, c.shapes]), [[1, 7], [4, 4], [6, 2]]);
  assert.equal(capoFor(0, false)[0].capo, 0);
  assert.equal(capoFor(11, true)[0].text, "Cejilla en el traste 2, formas de Lam");
});

test("escalas: según la tonalidad y el tipo de acorde", () => {
  assert.equal(chordScale("Dm", "C")?.main, "dorian");
  assert.equal(chordScale("Em", "C")?.main, "phrygian");
  assert.equal(chordScale("G7", "C")?.main, "mixolydian");
  assert.equal(chordScale("F", "C")?.main, "lydian");
  assert.equal(chordScale("E7", "Am")?.main, "harmMinor5");
  assert.equal(chordScale("Bm7b5")?.main, "locrian");
  assert.equal(chordScale("Am")?.penta, "minPenta");
  assert.equal(chordScale("Fa#m", "")?.root, 6);
  const pts = fretMap(chordScale("Am")!, [40, 45, 50, 55, 59, 64], 5);
  assert.ok(pts.some((p) => p.s === 0 && p.f === 5 && p.root));
  assert.ok(pts.every((p) => [9, 0, 2, 4, 7].includes((([40, 45, 50, 55, 59, 64][p.s]) + p.f) % 12)));
});

test("repertorio: duración de una hoja con repeticiones y tempo de hoy", () => {
  const c = parseChart("Tempo: 120\nCompás: 4/4\n[A] ||: G | C | D | G :||");
  assert.equal(chartSeconds(c), 16);
  assert.equal(chartSeconds(c, 60), 32);
  assert.equal(clockText(205), "3:25");
  assert.equal(clockText(3720), "1 h 02 min");
});

test("búsqueda: título, letra, secciones y acordes equivalentes", () => {
  const score = {
    title: "Cuarto de Tula", artist: "Buena Vista", masterBars: [{ section: { text: "Coro" } }, {}],
    tracks: [{ name: "Guitarra", staves: [{ chords: new Map([["a", { name: "F#m" }], ["b", { name: "C7" }]]), bars: [{ voices: [{ beats: [{ chordId: "a", lyrics: ["se", "le"] }, { chordId: "b", lyrics: ["quemó"] }] }] }] }] }],
  };
  const e = indexScore("s1", score, 1);
  assert.deepEqual(e.chords.sort(), ["C7", "F#m"]);
  assert.equal(e.words, "se le quemó");
  const other = { ...e, id: "s2", title: "Otra", chords: ["Am"], words: "nada", sections: [] };
  assert.deepEqual(search([e, other], "Fa#m").map((h) => h.e.id), ["s1"]);
  assert.deepEqual(search([e, other], "quemo").map((h) => h.e.id), ["s1"]);
  assert.deepEqual(search([e, other], "tula coro").map((h) => h.e.id), ["s1"]);
  assert.deepEqual(search([e, other], "La menor").length, 0);
  assert.deepEqual(search([e, other], "Lam").map((h) => h.e.id), ["s2"]);
  assert.equal(snippet("había una vez un barco chiquitito", "barco", 20), "…na vez un barco chiq…");
});

test("escalas: acorde a partir de las notas que suenan", async () => {
  const { guessChord } = await import("../src/practice/scales");
  assert.equal(guessChord([9, 0, 4]), "Am");
  assert.equal(guessChord([7, 11, 2, 5]), "G7");
  assert.equal(guessChord([0, 4, 7, 11], 0), "Cmaj7");
  assert.equal(guessChord([3]), null);
});
