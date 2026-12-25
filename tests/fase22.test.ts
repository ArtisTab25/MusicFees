// Fase 22: historial con nombre y vista previa, mapa de partes, ficha y portada de cada canción, alturas de ventana.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Editor } from "../src/editor/editor";
import { describe } from "../src/editor/describir";
import { applyOp, createSong, finishScore, toJson, type Op } from "../src/score/model";
import { cardOf, clock, coverSvg, sortBy, type SongCard } from "../src/ui/portada";
import { settle } from "../src/ui/mov";
import { muestra } from "../src/ui/recorrido";

const engine = () => ({ render() {}, playNote() {}, syncFx() {}, tint: null }) as never;
const mk = (bars = 4) => new Editor(createSong("blank_gtr", bars, "X"), engine());
/** La canción sin números internos y con las notas de cada acorde en orden. */
const strip = (j: string) => JSON.stringify(JSON.parse(j), (k, v) => (k === "id" || k === "notices" ? undefined : k === "notes" ? [...v].sort((a, b) => a.string - b.string || a.fret - b.fret) : v));

test("historial: cada paso tiene nombre y lugar, y lo seguido se junta", () => {
  const e = mk(); e.setCursor({ b: 1, i: 0 }); e.writeFret(3); e.writeFret(5); e.toggleDot(); e.setCursor({ b: 0 }); e.barProp("section", "A|Verso");
  const p = e.past; assert.equal(p.at(-1)!.info.what, "Marcar sección"); assert.equal(p.at(-1)!.to, 0); assert.match(p[0].info.where, /compás 2/); assert.equal(p[0].info.what, "Escribir nota"); assert.ok(p[0].info.n >= 2, "las teclas seguidas se cuentan juntas");
  e.undo(); assert.equal(e.past.at(-1)!.to, 1, "lo deshecho queda como paso por rehacer"); e.redo(); assert.equal(e.past.at(-1)!.to, 0);
  assert.equal(describe([{ k: "barDel", at: 0 }, { k: "barIns", at: 3 }] as Op[], ["G"]).what, "Mover compases"); assert.equal(describe([{ k: "trackDel", t: 0 }] as Op[], ["Bajo"]).where, "Bajo");
});
test("historial: ver un paso no cambia nada; regresar deja la canción igual que entonces", () => {
  const e = mk(6), states = [toJson(e.score)]; let at = 0; const now = Date.now; Date.now = () => (at += 1000);
  try {
    for (let i = 0; i < 9; i++) { e.setCursor({ b: i % 4, i: 0, row: i % 6 }); if (i % 4 === 3) e.barProp("section", `A|P${i}`); else e.writeFret(i + 1); states.push(toJson(e.score)); }
    const seen: string[] = []; (e.engine as unknown as { render: (s: never) => void }).render = (s) => { seen.push(toJson(s)); };
    const before = toJson(e.score); for (let n = 1; n <= 9; n++) { seen.length = 0; e.peek(n); assert.equal(e.peeking, n); assert.ok(strip(seen.at(-1)!) === strip(states[9 - n]), `hace ${n} pasos`); }
    assert.ok(toJson(e.score) === before, "mirar no toca la canción"); let msg = ""; e.onBlocked = (m) => { msg = m; }; e.writeFret(7); assert.ok(toJson(e.score) === before); assert.match(msg, /cómo estaba/);
    e.jump(-4); assert.equal(e.peeking, null); assert.ok(strip(toJson(e.score)) === strip(states[5])); e.jump(4); assert.ok(strip(toJson(e.score)) === strip(states[9])); e.jump(-e.depth); assert.ok(strip(toJson(e.score)) === strip(states[0]));
  } finally { Date.now = now; }
});
test("mapa: una parte se puede llevar a cualquier lugar", () => {
  const e = mk(8); for (const [b, n] of [[0, "Intro"], [2, "Verso"], [4, "Coro"], [6, "Final"]] as const) e.commit([{ k: "barProp", b, prop: "section", val: `A|${n}` }]);
  const names = () => e.sections.map((s) => s.name).join(); assert.match(e.placeSection(0, 2), /parte 3 de 4/); assert.equal(names(), "Verso,Coro,Intro,Final"); e.undo(); assert.equal(names(), "Intro,Verso,Coro,Final");
  e.placeSection(3, 0); assert.equal(names(), "Final,Intro,Verso,Coro"); assert.equal(e.placeSection(1, 1), ""); assert.equal(e.score.masterBars.length, 8);
});
test("barra de la nota: sube y baja medio tono solo la nota del cursor", () => {
  const e = mk(); e.setCursor({ b: 0, i: 0, row: 1 }); e.writeFret(0); e.setCursor({ row: 2 }); e.writeFret(2); assert.equal(e.nudge(1), ""); const f = () => e.beat!.notes.map((n) => n.fret).sort().join(); assert.equal(f(), "0,3"); e.setCursor({ row: 1 }); assert.match(e.nudge(-1), /al aire/); assert.equal(f(), "0,3");
});
test("ficha: tono, tempo, duración y lo que falta", () => {
  const s = muestra(), c = cardOf(s); assert.equal(c.bars, 8); assert.equal(c.key, "Do mayor"); assert.equal(c.secs, Math.round((8 * 4 * 60) / c.bpm)); assert.deepEqual(c.miss, ["2 compases vacíos", "acordes", "letra", "más instrumentos"].filter((x) => c.miss.includes(x))); assert.ok(c.miss.includes("letra") && !c.miss.includes("secciones"));
  assert.equal(c.line.length, 32); assert.match(c.line, /-/, "los compases vacíos se ven"); assert.equal(clock(125), "2:05"); const v = cardOf(createSong("blank_gtr", 4, "")); assert.equal(v.key, ""); assert.equal(v.miss[0], "notas"); assert.match(v.line, /^-+$/);
  assert.equal(coverSvg("Hola", c.line), coverSvg("hola ", c.line)); assert.ok(!/NaN|undefined/.test(coverSvg("x", c.line) + coverSvg("y", c.line) + coverSvg("z", c.line) + coverSvg("", ""))); assert.ok(!coverSvg('"><script>', "").includes("script"));
  let six = applyOp(createSong("blank_gtr", 2, "y"), { k: "barProp", b: 0, prop: "ts", val: "6/8" } as Op); finishScore(six); assert.ok(cardOf(six).secs < cardOf(createSong("blank_gtr", 2, "y")).secs + 1);
});
test("biblioteca: se ordena por cualquier dato y lo que no tiene ficha va al final", () => {
  const C = (key: string, bpm: number, secs: number, miss: number) => ({ key, bpm, secs, miss: Array(miss).fill("x") }) as unknown as SongCard, L = [{ title: "Zeta", at: 1, card: C("La menor", 90, 200, 2) }, { title: "Árbol", at: 3, card: null }, { title: "beto", at: 2, card: C("Do mayor", 120, 100, 0) }], by = (o: never) => sortBy(L, o, (x) => x).map((x) => x.title).join();
  assert.equal(by("titulo" as never), "Árbol,beto,Zeta"); assert.equal(by("fecha" as never), "Árbol,beto,Zeta"); assert.equal(by("tempo" as never), "Zeta,beto,Árbol"); assert.equal(by("duracion" as never), "beto,Zeta,Árbol"); assert.equal(by("tono" as never), "beto,Zeta,Árbol"); assert.equal(by("falta" as never), "beto,Zeta,Árbol");
});
test("ventanas: se quedan en la altura más cercana y un jalón las cierra", () => {
  const st = [200, 400, 700]; assert.equal(settle(380, 0, st), 400); assert.equal(settle(300, -2, st), 700); assert.equal(settle(650, 1.5, st), 400); assert.equal(settle(210, 1.2, st), null); assert.equal(settle(110, 0, st), null); assert.equal(settle(190, 0, st), 200);
});
