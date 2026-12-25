// Fase 23: tocar el modelo, que se escriba, galería y lecciones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Hands, isToggle } from "../src/modules/aprende/tocar";
import { fingeringOf, INSTS, type InstId } from "../src/modules/aprende/digitacion";
import { Lesson } from "../src/modules/aprende/leccion";
import { advice, playable, rhythmFor, SONGS, songFor, type AnyKind } from "../src/modules/aprende/lecciones";
import { arrange, KINDS } from "../src/modules/aprende/revisar";
import { pluck, timbreOf } from "../src/modules/aprende/sonido";
import { yinHz } from "../src/modules/aprende/listen";
import { SOLO } from "../src/modules/aprende/percusion3d";
import { undoTouched, writeTouched } from "../src/editor/tocado";
import { Editor } from "../src/editor/editor";
import { createSong } from "../src/score/model";

const mk = (bars = 4) => new Editor(createSong("blank_gtr", bars, "X"), { render() {}, playNote() {}, syncFx() {}, tint: null } as never);

test("sonido: las cuerdas pulsadas salen afinadas", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const sr of [44100, 48000]) for (const m of [40, 45, 52, 59, 64, 71, 76]) { const b = pluck(m, sr, 1, 0.5, 0.06, rnd), hz = yinHz(b.subarray(sr / 10, sr / 10 + 4096), sr), c = 1200 * Math.log2(hz / (440 * 2 ** ((m - 69) / 12))); assert.ok(Math.abs(c) < 8, `${m} a ${sr}: ${c.toFixed(1)} centésimas`); }
  for (const k of KINDS) assert.ok(timbreOf(k), k);
});
test("llaves: apretar la digitación de una nota da esa nota, en todos los vientos de llaves", () => {
  for (const id of Object.keys(INSTS).filter((k) => isToggle(k as InstId)) as InstId[]) for (let p = INSTS[id].lo; p <= INSTS[id].hi; p++) {
    const f = fingeringOf(id, p); if (!f) continue; const h = new Hands(id); h.last = p; let o = h.now(); for (const k of f.keys) o = h.touch(k); assert.equal(o.midi, p, `${id} ${p}`);
    if (f.keys.length) { h.touch(f.keys[0]); h.touch(f.keys[0]); assert.equal(h.now().midi, p, "soltar y volver a apretar"); }
  }
});
test("llaves: más aire sube a la siguiente nota con las mismas llaves y una combinación falsa lo dice", () => {
  const h = new Hands("trumpet"); h.last = 58; const a = h.now(); assert.equal(a.midi, 58); assert.equal(h.air(true).midi, 65); assert.equal(h.air(false).midi, 58);
  const f = new Hands("flute"); f.touch("R3"); assert.equal(f.now().midi, null); assert.match(f.now().text, /no está en la tabla/);
});
test("vara, armónica, botones y láminas suenan con un toque", () => {
  const t = new Hands("trombone"); t.last = 58; assert.equal(t.touch("P1").midi, 58); assert.equal(t.touch("P3").midi, 56); const m = new Hands("marimba"); assert.equal(m.touch("N60").midi, 60);
  const a = new Hands("harmonica"); a.last = 60; assert.equal(a.touch("H4").midi, 72); a.blow = false; assert.equal(a.touch("H4").midi, 74);
  const b = new Hands("accordion_btn"), f = arrange("accordion_btn", [[72]])[0].inst![0].f!; b.push = f.keys[0] === "push"; const o = b.touch(f.keys[1]); assert.ok(o.midi !== null && o.midi % 12 >= 0);
});
test("lecciones: todas las melodías salen completas en todos los instrumentos", () => {
  for (const k of KINDS) for (const s of SONGS) { const l = songFor(k, s); assert.equal(l.length, s.notes.length, `${k} ${s.id}: ${l.length}`); assert.ok(l.every(playable)); const d = (n: number[]) => n.slice(1).map((x, i) => x - n[i]).join(); assert.equal(d(l.map((x) => x.midis[0])), d(s.notes), `${k} ${s.id} cambia la melodía`); }
  for (const k of ["kit", "handperc", ...Object.keys(SOLO).map((x) => `solo:${x}`)] as AnyKind[]) for (const r of ["basico", "variado"]) assert.ok(rhythmFor(k as "kit", r).length >= 6, `${k} ${r}`);
});
test("lección: enseña, pide de memoria, corrige y termina", () => {
  const S = [60, 62, 64, 65, 67, 65].map((m) => ({ midis: [m], text: "" })), L = new Lesson(S); assert.equal(L.phase, "repite"); assert.ok(L.hint);
  const v = L.hear([61]); assert.deepEqual(v, { kind: "mal", heard: [61], want: [60] }); assert.equal(L.i, 0, "no avanza con la equivocada");
  for (const m of [60, 62, 64, 65]) L.hear([m]); assert.equal(L.phase, "memoria"); assert.ok(!L.hint); L.hear([60]); L.hear([99]); assert.ok(L.hint, "tras fallar, se enseña"); for (const m of [62, 64, 65]) L.hear([m]);
  assert.equal(L.phase, "repite"); assert.equal(L.i, 4); for (let r = 0; r < 2; r++) for (const m of [67, 65]) L.hear([m]); assert.equal(L.phase, "fin"); assert.equal(L.clean, 5); assert.equal(L.errors, 2); assert.equal(L.done, 1);
  const M = new Lesson(S.slice(0, 4)); for (const m of [60, 62, 64, 65]) M.hear([m]); for (const m of [60, 62, 64, 65]) { M.hear([1]); M.hear([m]); } assert.equal(M.phase, "memoria", "con muchas fallas se repite el tramo"); assert.equal(M.clean, 0); for (const m of [60, 62, 64, 65]) M.hear([m]); assert.equal(M.phase, "fin"); assert.equal(M.clean, 4);
});
test("lección: un acorde se puede tocar nota por nota", () => {
  const L = new Lesson([{ midis: [60, 64, 67], text: "" }]); assert.deepEqual(L.hear([64]), { kind: "falta", left: [60, 67] }); L.hear([60]); assert.equal(L.hear([67]).kind, "bien");
});
test("la corrección dice cuánto te falta", () => {
  assert.equal(advice(60, [61]), "medio tono más agudo"); assert.equal(advice(64, [60]), "2 tonos más grave"); assert.equal(advice(60, [63]), "1 tono y medio más agudo"); assert.match(advice(60, [72]), /misma nota.*una octava más agudo/);
});
test("escribir tocando: ocho notas quedan en la partitura, con su cuerda y su traste", () => {
  const e = mk(4); e.curDur = 4; const l = songFor("acoustic", SONGS[0]); for (const s of l) assert.equal(writeTouched(e, 0, { midis: s.midis, drum: false, string: s.frets![0].string, fret: s.frets![0].fret }, false), null);
  const got = e.score.tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.map((n) => [n.realValue, n.string, n.fret]))); assert.deepEqual(got, l.map((s) => [s.midis[0], s.frets![0].string, s.frets![0].fret]));
  assert.equal(e.score.tracks[0].staves[0].bars[0].voices[0].beats.length, 4); assert.equal(e.cursor.b, 2);
});
test("escribir tocando: reemplaza la nota, junta el acorde y busca cuerda si el modelo es otro", () => {
  const e = mk(2), notes = () => e.score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes.map((n) => n.realValue).sort((a, b) => a - b); writeTouched(e, 0, { midis: [60], drum: false }, false); assert.deepEqual(notes(), [60]);
  e.setCursor({ b: 0, i: 0 }); writeTouched(e, 0, { midis: [64], drum: false }, false); assert.deepEqual(notes(), [64]); e.setCursor({ b: 0, i: 0 }); for (const m of [60, 67]) writeTouched(e, 0, { midis: [m], drum: false }, true); assert.deepEqual(notes(), [60, 64, 67]); assert.equal(e.cursor.i, 0, "el acorde no avanza solo");
  const m = mk(2), cnt = () => m.score.tracks[0].staves[0].bars.reduce((n, b) => n + b.voices[0].beats.filter((x) => x.notes.length).length, 0); for (let i = 0; i < 10; i++) writeTouched(m, 0, { midis: [60 + (i % 5)], drum: false }, false); for (let i = 9; i >= 0; i--) { undoTouched(m); assert.equal(cnt(), i); } assert.equal(m.score.masterBars.length, 2); assert.equal(m.cursor.b, 0);
  assert.match(writeTouched(e, 0, { midis: [20], drum: false }, false)!, /no cabe/); assert.match(writeTouched(e, 0, { midis: [36], drum: true }, false)!, /lleva notas/);
});
