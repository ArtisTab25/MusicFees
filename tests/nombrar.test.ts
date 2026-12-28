// 4.9: nombrar acordes, insertar, partir y juntar tiempos, y que nada de lo que va arriba se pierda al copiar o deshacer.
import { test } from "node:test"; import assert from "node:assert/strict";
import * as at from "@coderline/alphatab";
import { applyOp, beatToClip, finishScore, type Op } from "../src/score/model";
import { copy, planPaste, planTranspose, clipTicks } from "../src/score/clip"; import { chordUp } from "../src/score/cifrado";
import { acordesUsados, nombrarTodo, nombreEn, nombresDe, notaEn, ponerNombre, sugiere } from "../src/score/nombrar"; import { planInsertar, planJuntar, planPartir } from "../src/score/insertar"; import { KeyMap } from "../src/editor/keymap"; import { formaEn } from "../src/editor/acorde";
type Sc = at.model.Score; const tex = (s: string) => { const i = new at.importer.AlphaTexImporter(); i.initFromString(s, new at.Settings()); const sc = i.readScore(); finishScore(sc); return sc; };
const otra = (sc: Sc) => at.model.JsonConverter.jsonToScore(at.model.JsonConverter.scoreToJson(sc), new at.Settings()), hacer = (sc: Sc, ops: Op[]) => { sc = otra(sc); for (const o of ops) sc = applyOp(sc, o); finishScore(sc); return sc; }, bar = (sc: Sc, b: number, t = 0, v = 0) => sc.tracks[t].staves[0].bars[b].voices[v].beats, r = (b: number, i: number, t = 0, v = 0) => ({ t, b, v, i });
const nombres = (sc: Sc, t = 0) => sc.tracks[t].staves[0].bars.map((x) => x.voices[0].beats.map((y) => nombreEn(y) ?? "-").join(" "));
const figs = (sc: Sc, b: number) => bar(sc, b).map((x) => `${x.duration}${".".repeat(x.dots)}${x.notes.length ? "" : "r"}`).join(" ");
const AM = "(0.1 1.2 2.3 2.4 0.5)", G = "(3.1 0.2 0.3 0.4 2.5 3.6)", F = "(1.1 1.2 2.3 3.4 3.5 1.6)", C = "(0.1 1.2 0.3 2.4 3.5)";
test("nombre con la armadura: sostenidos o bemoles según el tono", () => {
  assert.equal(notaEn(3, "en", 4), "D♯"); assert.equal(notaEn(3, "en", -3), "E♭"); assert.equal(notaEn(6, "es", -5), "Sol♭"); assert.equal(notaEn(10), "B♭");
  assert.equal(nombresDe([56, 59, 63], { ks: 4 })[0], "G♯m"); assert.equal(nombresDe([57, 60, 64])[0], "Am"); assert.deepEqual(nombresDe([60]), []);
});
test("sugiere por las notas del tiempo, y por el arpegio si es una nota sola", () => {
  const sc = tex(`. :4 ${AM} r r r | :8 0.5 2.4 2.3 1.2 0.1 1.2 2.3 2.4 | 3.1.1 |`), a = sugiere(sc, r(0, 0))!; assert.equal(a.names[0], "Am"); assert.deepEqual(a.frets, [0, 1, 2, 2, 0, -1]); assert.equal(a.de, "tiempo");
  const b = sugiere(sc, r(1, 0))!; assert.equal(b.names[0], "Am"); assert.equal(b.de, "arpegio"); assert.deepEqual(b.frets, [0, 1, 2, 2, 0, -1]); assert.equal(sugiere(sc, r(2, 0)), null);
});
test("poner, cambiar y quitar el nombre, con diagrama en cualquier afinación; dos formas del mismo acorde no se pisan", () => {
  let sc = tex(`\\tuning D4 A3 G3 D3 A2 D2 . :2 (0.4 0.5 0.6) (5.4 5.5 5.6) |`); const s = sugiere(sc, r(0, 0))!; assert.equal(s.names[0], "D5");
  sc = hacer(sc, ponerNombre(sc, r(0, 0), "D5", s.frets)); sc = hacer(sc, ponerNombre(sc, r(0, 1), "D5", [-1, -1, -1, 12, 12, 12])); const st = sc.tracks[0].staves[0];
  assert.deepEqual(nombres(sc), ["D5 D5"]); assert.equal(st.chords!.size, 2); assert.deepEqual(bar(sc, 0)[0].chord!.strings, [-1, -1, -1, 0, 0, 0]); assert.equal(bar(sc, 0)[0].chord!.showDiagram, true); assert.equal(ponerNombre(sc, r(0, 0), "D5", s.frets).length, 1);
  sc = hacer(sc, ponerNombre(sc, r(0, 0), null)); assert.deepEqual(nombres(sc), ["- D5"]);
  let t = tex(`. :1 ${AM} |`); t = hacer(t, [{ k: "beatFx", ...r(0, 0), fx: "text", val: "C6" }]); assert.equal(nombreEn(bar(t, 0)[0]), "C6"); t = hacer(t, ponerNombre(t, r(0, 0), "Am")); assert.equal(bar(t, 0)[0].text, null); assert.equal(nombreEn(bar(t, 0)[0]), "Am"); assert.equal(bar(t, 0)[0].chord!.showDiagram, false);
});
test("nombrar todo: solo donde cambia, respeta lo que ya tenía nombre y lee arpegios", () => {
  let sc = tex(`. :2 ${AM} ${AM} | ${F} ${G} | :8 3.5 2.4 0.3 1.2 0.1 1.2 0.3 2.4 | :1 ${C} | :4 3.1 5.1 r r |`); const x = nombrarTodo(sc, 0, 0, 4); sc = hacer(sc, x.ops);
  assert.deepEqual(nombres(sc), ["Am -", "F G", "C - - - - - - -", "-", "- - - -"]); assert.equal(x.n, 4); assert.equal(x.sin, 1); assert.equal(sc.tracks[0].staves[0].chords!.size, 4); assert.equal(nombrarTodo(sc, 0, 0, 4).n, 0); assert.deepEqual(acordesUsados(sc, 0).map((q) => q.name).sort(), ["Am", "C", "F", "G"]);
  let p = hacer(tex(`. :2 ${AM} ${G} |`), []); p = hacer(p, ponerNombre(p, r(0, 0), "La menor".slice(0, 2) + "m")); p = hacer(p, nombrarTodo(p, 0, 0, 0).ops); assert.deepEqual(nombres(p), ["Lam G"]);
});
test("piano: junta las dos manos y el nombre queda en el pentagrama de arriba", () => {
  let sc = tex(`\\track "P" \\staff{score} . :1 (c5 e5 g5) | \\staff{score} \\clef f4 :1 a2 |`); const s = sugiere(sc, { t: 0, b: 0, v: 4, i: 0 })!; assert.equal(s.names[0], "Am7"); assert.deepEqual(s.frets, []);
  sc = hacer(sc, ponerNombre(sc, { t: 0, b: 0, v: 4, i: 0 }, "Am7")); assert.equal(nombreEn(bar(sc, 0)[0]), "Am7");
});
test("copiar, pegar y transponer conservan acorde, rasgueo y letra; antes se perdían", () => {
  let sc = tex(`. :2 ${AM} ${G} | r.1 |`); sc = hacer(sc, [...ponerNombre(sc, r(0, 0), "Am", [0, 1, 2, 2, 0, -1]), { k: "beatFx", ...r(0, 0), fx: "brush", val: 1 }, { k: "lyrics", t: 0, text: "sol luna" }]);
  const c = beatToClip(sc.tracks[0], bar(sc, 0)[0]); assert.equal(c.ch!.n, "Am"); assert.equal(c.bx!.brushType, 1); assert.deepEqual(c.ly, ["sol"]);
  // Lo que hace deshacer: volver a poner la voz tal como estaba.
  const u = hacer(sc, [{ k: "setVoice", ...r(0, 0), beats: bar(sc, 0).map((x) => beatToClip(sc.tracks[0], x)) } as Op]); assert.deepEqual(nombres(u)[0], "Am -"); assert.equal(Number(bar(u, 0)[0].brushType), 1); assert.deepEqual(bar(u, 0)[1].lyrics, ["luna"]); assert.equal(u.tracks[0].staves[0].chords!.size, 1);
  const clip = { ...copy(sc, { t: 0, v: 0, a: { b: 0, i: 0 }, z: { b: 0, i: 0 } }), whole: false }, p = hacer(sc, planPaste(sc, 0, 0, { b: 1, i: 0 }, clip)); assert.equal(nombreEn(bar(p, 1)[0]), "Am"); assert.ok(!bar(p, 1)[0].lyrics?.[0]);
  const q = hacer(p, planTranspose(p, { t: 0, v: 0, a: { b: 0, i: 0 }, z: { b: 0, i: 1 } }, 2).ops); assert.equal(nombreEn(bar(q, 0)[0]), "Bm"); assert.deepEqual(bar(q, 0)[0].chord!.strings, [2, 3, 4, 4, 2, -1]); assert.equal(nombreEn(bar(q, 1)[0]), "Am");
  assert.equal(chordUp("Fa♯m7/Do", 2), "Sol♯m7/Re".replace("Sol♯", "Lab")); assert.equal(chordUp("Dm7/A", 2), "Em7/B");
});
test("insertar: el compás lleno se come los silencios del final; si no hay, avisa cuánto sobra", () => {
  let sc = tex(`. :4 3.1 5.1 r r | 3.1 5.1 7.1 8.1 | r.1 | :4 3.1 r.2 {d} |`); let p = planInsertar(sc, r(0, 0), 4, 0, true); assert.equal(p.i, 1); assert.equal(p.over, 0); let q = hacer(sc, p.ops); assert.equal(figs(q, 0), "4 4r 4 4r");
  p = planInsertar(sc, r(0, 0), 8, 0, false); q = hacer(sc, p.ops); assert.equal(p.i, 0); assert.equal(figs(q, 0), "8r 4 4 4r 8r"); assert.equal(bar(q, 0).reduce((s, x) => s + clipTicks(beatToClip(q.tracks[0], x)), 0), 3840);
  p = planInsertar(sc, r(1, 3), 4, 0, true); assert.equal(p.over, 960); assert.equal(figs(hacer(sc, p.ops), 1), "4 4 4 4 4r");
  sc = applyOp(sc, { k: "setVoice", ...r(2, 0), beats: [] } as Op); p = planInsertar(sc, r(2, 0), 8, 1, true); assert.equal(figs(hacer(sc, p.ops), 2), "8.r");
});
test("partir y juntar: mismas notas, misma duración total", () => {
  let sc = tex(`. :4 ${AM} 5.1 r.2 |`); sc = hacer(sc, ponerNombre(sc, r(0, 0), "Am", [0, 1, 2, 2, 0, -1])); let q = hacer(sc, planPartir(sc, r(0, 0), 2).ops); assert.equal(figs(q, 0), "8 8 4 2r"); assert.deepEqual(nombres(q), ["Am - - -"]); assert.equal(bar(q, 0)[1].notes.length, 5);
  q = hacer(q, planJuntar(q, r(0, 0)).ops); assert.equal(figs(q, 0), "4 4 2r"); assert.deepEqual(nombres(q), ["Am - -"]); q = hacer(q, planJuntar(q, r(0, 1)).ops); assert.equal(figs(q, 0), "4 2.");
  const t = hacer(sc, planPartir(sc, r(0, 1), 3).ops); assert.equal(bar(t, 0).filter((x) => x.hasTuplet).length, 3); assert.equal(planJuntar(t, r(0, 1)).why, "Los tresillos no se juntan."); assert.ok(planJuntar(sc, r(0, 2)).why);
});
test("un acorde con nombre y sin diagrama sobrevive a guardar y abrir en Guitar Pro", () => {
  let sc = tex(`\\track "P" \\staff{score} . :1 (c5 e5 a4) |`); sc = hacer(sc, ponerNombre(sc, r(0, 0), "Am")); const o = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(new at.exporter.Gp7Exporter().export(sc, new at.Settings()))); assert.equal(nombreEn(bar(o, 0)[0]), "Am");
});
test("una forma para cada acorde en cualquier afinación: con todas sus notas importantes y el bajo donde va", () => {
  const af = { drop: [64, 59, 55, 50, 45, 38], dadgad: [62, 57, 55, 50, 45, 38], bajada: [63, 58, 54, 49, 44, 39], siete: [64, 59, 55, 50, 45, 40, 35], uke: [69, 64, 60, 67] }, m = (x: number) => ((x % 12) + 12) % 12;
  for (const [k, t] of Object.entries(af)) for (const [n, root, pcs] of [["Am", 9, [9, 0, 4]], ["G7", 7, [7, 11, 5]], ["C/E", 4, [0, 4, 7]], ["F♯m7", 6, [6, 9, 4]]] as [string, number, number[]][]) {
    const f = formaEn(t, 0, n)!; assert.ok(f, `${k} ${n}`); const on = t.map((x, i) => (f[i] >= 0 ? x + f[i] : -1)).filter((x) => x >= 0); if (k === "uke") continue; for (const p of pcs) assert.ok(on.some((x) => m(x) === p), `${k} ${n} ${f}`); assert.equal(m(Math.min(...on)), root, `${k} ${n} ${f}`); const p = f.filter((x) => x > 0); assert.ok(!p.length || Math.max(...p) - Math.min(...p) <= 4, `${k} ${n} ${f}`);
  }
  assert.deepEqual(formaEn([43, 38, 33, 28], 0, "Am7"), [-1, -1, 0, -1]); assert.equal(formaEn([64, 59], 0, "zzz"), null);
});
test("un atajo que ya habías puesto en Q sigue siendo tuyo", () => {
  const m = new Map([["mf:keys", JSON.stringify({ "fx.hammer": "q", "fx.accent": "o" })]]), k = new KeyMap({ get: (x) => m.get(x) ?? null, set: (x, v) => { m.set(x, v); } }); assert.equal(k.action("q"), "fx.hammer"); assert.equal(k.action("o"), "fx.accent"); assert.equal(k.action("y"), "ed.join");
});
