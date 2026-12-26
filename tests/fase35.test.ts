// 4.4: la tira que se lee dentro de la escena 3D.
import { test } from "node:test"; import assert from "node:assert/strict";
import * as at from "@coderline/alphatab";
import { actual, ancho, armar, cerca, desde, forma, orden, Reloj, tecnica, tonos, type Marca } from "../src/modules/aprende/tira"; import { aTick, cabeza, grado } from "../src/modules/aprende/pintar";
const tex = (s: string) => { const i = new at.importer.AlphaTexImporter(); i.initFromString(s, new at.Settings()); const sc = i.readScore(); sc.finish(new at.Settings()); return sc; };
const notas = (b: at.model.Beat): Marca[] => b.notes.map((n) => ({ l: 6 - n.string, s: String(n.fret), pitch: n.realValue, ...tecnica(n) }));
const beats = (sc: at.model.Score) => sc.tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats.filter((x) => x.notes.length));
const REP = "\\tempo 100 . :8 5.1 {h} 7.1 5.2 7.2 {v} 5.3 7.3 {sl} 9.3 x.4 | \\ro 3.1.4 3.2 3.3 3.4 | \\rc 2 8.1.2 (3.1 0.2 0.3).2 |";
test("orden escrito y técnicas: ligado, slide, vibrato, muerta", () => {
  const sc = tex(REP), t = armar(sc, beats(sc), notas, { lines: ["E", "B", "G", "D", "A", "E"], order: orden(sc) }); assert.equal(t.played, false); assert.equal(t.cels.length, 14); assert.equal(t.end, 3840 * 3); assert.deepEqual(t.bars.map((b) => b.n), [1, 2, 3]);
  const n = t.cels.map((c) => c.notes[0]); assert.equal(n[0].link, "h"); assert.equal(n[3].vib, true); assert.equal(n[5].link, "sl"); assert.equal(n[7].dead, true); assert.equal(t.cels[1].t, 480);
});
test("con repeticiones la tira va en el orden en que suena, y un golpe se busca en la vuelta más cercana", () => {
  const sc = tex(REP), mb = sc.masterBars, vueltas = [0, 1, 2, 1, 2].map((i, k) => ({ masterBar: mb[i], start: k * 3840, end: (k + 1) * 3840 })), o = orden(sc, { masterBars: vueltas }); assert.equal(o.played, true);
  const t = armar(sc, beats(sc), notas, { lines: [], order: o, chords: [{ t: 0, name: "Am" }, { t: 7680, name: "G" }] }); assert.deepEqual(t.bars.map((b) => b.n), [1, 2, 3, 2, 3]); assert.equal(t.cels.length, 8 + 6 + 6);
  assert.deepEqual(t.chords.map((c) => [c.name, c.t]), [["Am", 0], ["G", 7680], ["Am", 11520], ["G", 15360]]);
  const b = sc.tracks[0].staves[0].bars[1].voices[0].beats[0]; assert.equal(cerca(t, b, 0)!.t, 3840); assert.equal(cerca(t, b, 13000)!.t, 11520);
  // Un reproductor viejo (canción ya editada) no se usa.
  assert.equal(orden(sc, { masterBars: [{ masterBar: mb[0], start: 0, end: 1920 }] }).played, false); assert.equal(orden(tex(REP), { masterBars: vueltas }).played, false);
});
test("buscar en la tira, acordes por forma, tonos del bend y lugar de la nota", () => {
  const l = [0, 480, 480, 960].map((t) => ({ t })); assert.equal(desde(l, 480), 1); assert.equal(actual(l, 480), 2); assert.equal(actual(l, 479), 0); assert.equal(actual([{ t: 100 }], 50), -1);
  assert.deepEqual(forma([{ l: 0, s: "3", pitch: 67 }, { l: 1, s: "0", pitch: 59 }, { l: 5, s: "3", pitch: 43 }], 6), [3, -1, -1, -1, 0, 3]); assert.equal(forma([{ l: 0, s: "3", pitch: 67 }], 6), undefined);
  assert.deepEqual([0.25, 0.5, 1, 1.5, 2].map(tonos), ["¼", "½", "1", "1½", "2"]); assert.deepEqual(grado(66, false), [38, 1]); assert.deepEqual(grado(66, true), [39, -1]); assert.deepEqual(grado(60), [35, 0]);
  const sc = tex(REP), t = armar(sc, beats(sc), notas, { lines: [], order: orden(sc) }); assert.ok(ancho(t) >= 60 && ancho(t) <= 170); assert.equal(Math.round(aTick(t, 375, 1000, cabeza(375))), 1000); assert.ok(aTick(t, 375, 1000, 300) > 1000);
});
test("el reloj avanza parejo entre avisos, no se dispara si faltan y salta cuando se le pide", () => {
  const r = new Reloj(); r.fija(100, 0); assert.equal(r.en(5000), 100); r.aviso(0, 0); r.aviso(80, 50); r.aviso(160, 100); assert.ok(Math.abs(r.en(125) - 200) < 3); assert.ok(r.en(9000) <= 160 + 1.6 * 251); r.aviso(4000, 150, true); assert.ok(Math.abs(r.en(150) - 4000) < 1); r.aviso(0, 200); assert.equal(r.en(200), 0); r.para(); assert.equal(r.en(900), 0);
});
