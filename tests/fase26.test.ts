// Fase 26: crear (mapa, bloques, tablero, forma, ensayo, versos y ritmos).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chordMap, place } from "../src/crear/mapa";
import { barQ, blockOps, layout, moveBlock, readBlocks } from "../src/crear/bloques";
import { copyShape, famOf, shapeOf, toggle, type Memory } from "../src/crear/tablero";
import { density } from "../src/arreglo/seccion";
import { falls, linesOf, matchSyl, mergeOnsets, syllables } from "../src/crear/ensayo";
import { addVerses, versesFor } from "../src/crear/versos";
import { blank, demoBars, nextMark, regional, setStep, stepsOf, styleFrom, toGrid, type OwnRhythm } from "../src/crear/patrones";
import { barHits, STYLES, toPart } from "../src/band/band";
import { writtenChords } from "../src/modules/escenario/live";
import { applyOp, createSong, finishScore, fromJson, toJson, type Op } from "../src/score/model";
import { parseChord } from "../src/modules/escenario/chart";

import { asGroups, pianoHands, whichHand, type PNote } from "../src/modules/aprende/dosmanos";
type S = ReturnType<typeof createSong>;
const run = (s: S, ops: Op[]) => { for (const o of ops) s = applyOp(s, o); finishScore(s); return s; };
const Q = (l: [number, number][], text?: string) => l.map(([str, fret], i) => ({ dur: 4, dots: 0, tup: 0, notes: [{ str, fret, pitch: [0, 40, 45, 50, 55, 59, 64][str] + fret, fx: [] }], ...(text && !i ? { text } : {}) }));
const song = (bars: number, secs: Record<number, string>) => run(createSong("blank_gtr", bars, "X"), Object.entries(secs).map(([b, v]) => ({ k: "barProp", b: Number(b), prop: "section", val: v }) as Op));

test("mapa: 25 acordes que se entienden, los del tono encendidos y los que siguen más", () => {
  for (const key of [{ pc: 0, minor: false }, { pc: 9, minor: true }, { pc: 3, minor: false }, { pc: 6, minor: true }]) for (const prev of [null, "C", "Am", "G7"]) {
    const m = chordMap(key, prev); assert.equal(m.length, 25); assert.ok(m.every((x) => parseChord(x.name)), m.map((x) => x.name).join()); assert.ok(m.some((x) => x.glow >= 2), "algo sigue"); assert.ok(m.filter((x) => x.glow >= 1).length >= 6, "los del tono");
  }
  const c = chordMap({ pc: 0, minor: false }, null), top = c.find((x) => x.ring === "mayor" && x.i === 0)!; assert.equal(top.name, "C"); assert.equal(place(top).x, 50); assert.ok(place(top).y < 10, "la tónica va arriba");
  assert.deepEqual(c.filter((x) => x.glow >= 1 && x.ring !== "dis").map((x) => x.name).sort(), ["Am", "C", "Dm", "Em", "F", "G"]); assert.equal(chordMap({ pc: 0, minor: false }, "G").find((x) => x.name === "C")!.glow, 3, "la dominante vuelve a casa");
  const min = chordMap({ pc: 9, minor: true }, null).find((x) => x.i === 0 && x.ring === "menor")!; assert.equal(min.name, "Am");
});
test("bloques: caben en sus compases, agregan los que faltan y se leen igual", () => {
  const s = song(2, {}), l = [{ name: "Am", q: 4 }, { name: "F", q: 2 }, { name: "G", q: 2 }, { name: "C", q: 8 }];
  assert.deepEqual(layout(s, l, 0).map((x) => [x.b, x.list.map((y) => `${y.name}@${y.q}`).join()]), [[0, "Am@0"], [1, "F@0,G@2"], [2, "C@0"], [3, "C@0"]]);
  const o = blockOps(s, l, 0), t = run(s, o.ops); assert.equal(t.masterBars.length, 4); assert.deepEqual(readBlocks(t, 0, 3), l);
  assert.deepEqual(moveBlock(l, 0, 2).map((x) => x.name), ["F", "G", "Am", "C"]); assert.equal(barQ(t, 99), 4);
});
test("bloques: escribirlos no toca las notas y en una pista nueva suenan con su duración", () => {
  let s = song(2, {}); s = run(s, [{ k: "setVoice", t: 0, b: 0, v: 0, beats: Q([[5, 1], [5, 3], [6, 0], [6, 1]]) }]); const notes = (x: S) => x.tracks[0].staves[0].bars[0].voices[0].beats.map((b) => b.notes[0].realValue).join(), was = notes(s);
  const t = run(s, blockOps(s, [{ name: "C", q: 2 }, { name: "G7", q: 2 }], 0).ops); assert.equal(notes(t), was); assert.deepEqual(writtenChords(t).get(0)!.map((x) => [x.name, x.q]), [["C", 0], ["G7", 2]]);
  const p = run(fromJson(toJson(s)), blockOps(s, [{ name: "C", q: 6 }, { name: "G7", q: 2 }], 0, true).ops), v = p.tracks[1].staves[0].bars; assert.equal(p.tracks[1].name, "Acordes"); assert.ok(v[0].voices[0].beats[0].notes.length >= 3); assert.deepEqual(v[1].voices[0].beats.filter((b) => b.text).map((b) => b.text), ["C", "G7"]);
});
const banda = () => { let s = song(6, { 0: "Verso", 2: "Coro", 4: "Verso 2" }); s = run(s, [{ k: "trackAdd", preset: "bass_finger", name: "Bajo" }, { k: "trackAdd", preset: "drums", name: "Batería" }]); const ops: Op[] = []; for (let b = 0; b < 6; b++) ops.push({ k: "setVoice", t: 0, b, v: 0, beats: Q([[5, 1], [5, 3], [6, 0], [6, 1]], "Am") }); for (const b of [2, 3]) ops.push({ k: "setVoice", t: 1, b, v: 0, beats: Array.from({ length: 4 }, () => ({ dur: 4, dots: 0, tup: 0, notes: [{ str: 2, fret: 0, pitch: 33, fx: [] }] })) }); return run(s, ops); };
const on = (s: S, i: number, t: number) => density(s).cells[i][t].on;
test("tablero: un toque calla, otro regresa igual, y lo que no existe se toma de otra sección o de la Banda", () => {
  let s = banda(); const mem: Memory = new Map(), st = STYLES[0], go = (i: number, t: number) => { const r = toggle(s, density(s), i, t, mem, st); assert.ok("ops" in r, JSON.stringify(r)); s = run(s, r.ops); return r.said; }, pic = () => JSON.stringify(s.tracks[1].staves[0].bars.map((b) => b.voices[0].beats.map((x) => x.notes.map((n) => n.realValue))));
  const was = pic(); assert.match(go(1, 1), /calla en «Coro»/); assert.equal(on(s, 1, 1), 0); assert.match(go(1, 1), /regresa/); assert.equal(pic(), was, "vuelve nota por nota");
  assert.match(go(0, 1), /entra en «Verso» como en «Coro»/); assert.ok(on(s, 0, 1) > 0.5); assert.match(go(1, 2), /con un ritmo de rock/); assert.ok(on(s, 1, 2) > 0); assert.equal(on(s, 0, 2), 0, "solo en su sección"); assert.deepEqual(s.tracks.map(famOf), ["guitarra", "bajo", "batería"]);
  const solo = run(banda(), [{ k: "trackAdd", preset: "violin", name: "Violín" }]), r = toggle(solo, density(solo), 0, 3, new Map(), st); assert.ok("need" in r, "lo que nunca ha tocado no se inventa");
});
test("copiar la forma: dice qué entra y qué calla, sin notas ajenas", () => {
  const s = banda(), ref = shapeOf(s); assert.deepEqual(ref.map((x) => x.role), ["verse", "chorus", "verse"]); assert.ok(!JSON.stringify(ref).includes("pitch"));
  let m = banda(); m = run(m, (toggle(m, density(m), 1, 1, new Map(), STYLES[0]) as { ops: Op[] }).ops); m = run(m, (toggle(m, density(m), 0, 2, new Map(), STYLES[0]) as { ops: Op[] }).ops);
  const p = copyShape(m, ref); assert.deepEqual(p.changes.map((x) => [x.sec, x.t, x.act]), [[0, 2, "calla"], [1, 1, "entra"]]); assert.equal(copyShape(s, ref).changes.length, 0, "contra sí misma no cambia nada"); assert.deepEqual(copyShape(s, []).changes, []);
});
test("ensayo: cada sílaba en su nota y el corrimiento general no cuenta como error", () => {
  let s = song(2, {}); s = run(s, [0, 1].map((b) => ({ k: "setVoice", t: 0, b, v: 0, beats: Q([[5, 1], [5, 3], [6, 0], [6, 1]]) }) as Op)); s = run(s, [{ k: "lyrics", t: 0, text: "ca- mi- nan- te no‿hay ca- mi- no" }]); const l = syllables(s, 0);
  assert.deepEqual(l.map((x) => x.text), ["ca", "mi", "nan", "te", "no hay", "ca", "mi", "no"]); assert.deepEqual(l.map((x) => x.cont), [true, true, true, false, false, true, true, false]); assert.equal(l[4].tick, 3840); assert.equal(linesOf(l, 4).length, 2);
  const exp = [0, 500, 1000, 1500, 2000, 2500], h = exp.map((t) => t + 90); h[3] += 200; h.splice(5, 1); const f = falls(matchSyl(exp, h)); assert.equal(Math.round(f.shift), 90); assert.deepEqual(f.list.map((x) => x.mark), ["bien", "bien", "bien", "tarde", "bien", "falta"]); assert.equal(f.list[3].late, 200);
  assert.deepEqual(matchSyl([0, 100], [50]).filter((x) => x !== null).length, 1, "un ataque no cuenta para dos"); assert.deepEqual(mergeOnsets([1, 2], [1.03, 3]), [1, 2, 3]);
});
test("banco de versos: guarda sin repetir y ofrece por medida y rima", () => {
  let l = addVerses([], "[Coro]\nCamino por la ribera\n\n  Camino   por la ribera \nTraigo la noche en la espalda\nla luna sobre la ladera", 1).list; assert.equal(l.length, 3); assert.equal(addVerses(l, "camino por la ribera").added, 0);
  const f = versesFor(l, { count: 8, rhymeWith: "Se fue con la primavera" }); assert.equal(f[0].v.text, "Camino por la ribera"); assert.equal(f[0].rhyme, "consonante"); assert.ok(f.every((x) => Math.abs(x.diff) <= 1)); assert.ok(!versesFor(l, { count: 8, rhymeWith: "Se fue con la primavera", not: ["CAMINO por la ribera"] }).some((x) => x.v.text === "Camino por la ribera"));
});
test("ritmos: la cuadrícula se vuelve estilo, cada compás cuadra y suena lo dibujado", () => {
  let g = blank("6/8"); assert.equal(g.kick.length, stepsOf("6/8")); g = setStep(setStep(setStep(g, "kick", 0, "x"), "comp", 2, "d"), "comp", 4, "m"); const r: OwnRhythm = { id: "mio-1", name: "Mío", meter: "6/8", verse: g, at: 1 }, st = styleFrom(r), h = barHits(st, { meter: "6/8", chords: [{ at: 0, name: "Am" }], role: "verse", first: false, last: false });
  assert.deepEqual(h.map((x) => [x.inst, x.t]), [["kick", 0], ["comp", 0.5], ["comp", 1]]); assert.ok(h[2].len < 0.1, "apagado: corto"); assert.equal(nextMark("comp", "."), "d"); assert.equal(nextMark("comp", "m"), "."); assert.equal(nextMark("kick", "x"), ".");
  const co = styleFrom({ ...r, chorus: setStep(blank("6/8"), "snare", 6, "x") }), hc = barHits(co, { meter: "6/8", chords: [{ at: 0, name: "Am" }], role: "chorus", first: false, last: false }); assert.deepEqual(hc.map((x) => x.inst), ["snare"], "el coro toca lo suyo, no lo del verso");
});
test("ritmos de la región: marcados como propuesta, completos y escribibles", () => {
  const l = regional(); assert.deepEqual(l.map((x) => x.id), ["jarocho", "huapango", "zapateado", "tamborileros"]); assert.ok(l.every((x) => /\(propuesta\)$/.test(x.name)));
  for (const st of l) for (const [m, p] of Object.entries(st.meters)) { for (const part of [p.verse, p.chorus ?? {}]) for (const [k, v] of Object.entries(part)) if (typeof v === "string") assert.equal(v.length, stepsOf(m), `${st.id} ${m} ${k}`); const b = demoBars(st, m); assert.ok(b.every((h) => h.length > 0 && h.every((x) => x.t >= 0 && x.t < stepsOf(m) / 4))); assert.ok(toPart(b[0], "drums").length); assert.deepEqual(toGrid(p.verse, m).comp, p.verse.comp, `${st.id} ${m}: la cuadrícula no pierde nada`); assert.ok(!b[0].some((x) => x.inst === "crash")); }
  // «Café con pan»: corcheas 1, 2, 3 y 5.
  assert.deepEqual(barHits(STYLES.find((x) => x.id === "jarocho")!, { meter: "6/8", chords: [], role: "verse", first: false, last: false }).filter((x) => x.inst === "rim").map((x) => x.t * 2 + 1), [1, 2, 3, 5]);
});
const hs = (l: number[][], most?: number) => whichHand(asGroups(l), most).map((x) => x.join(""));
test("piano: un acorde que abre demasiado una mano se reparte entre las dos", () => {
  // El de la foto: Re4 La4 Do♯5 Fa♯5, 16 semitonos en una sola mano.
  const [k] = pianoHands(asGroups([[62, 69, 73, 78]])), by = (h: string) => k.filter((x) => x.hand === h).map((x) => x.midi); assert.ok(by("L").length && by("R").length, "usa las dos"); assert.ok(k.every((x) => x.finger > 0)); for (const h of ["L", "R"]) assert.ok(Math.max(...by(h)) - Math.min(...by(h)) <= 12, `${h} cómoda`);
  assert.deepEqual(hs([[60, 64, 67]]), ["RRR"], "lo que cabe en una se queda en una"); assert.deepEqual(hs([[72, 76, 79, 84]]), ["RRRR"], "una octava también"); assert.deepEqual(hs([[36, 60, 64, 67]]), ["LRRR"]); assert.deepEqual(hs([[40], [43], [47]]), ["L", "L", "L"]);
});
test("piano: nadie abre más de lo que alcanza y la melodía no brinca de mano", () => {
  let wide = 0; for (let a = 48; a < 72; a++) for (const iv of [[0, 7, 16], [0, 7, 12, 16], [0, 10, 15, 19], [0, 4, 7, 11, 14, 17], [0, 12, 16, 19, 24], [0, 16]]) { const m = iv.map((i) => a + i), [k] = pianoHands(asGroups([m])); for (const h of ["R", "L"]) { const l = k.filter((x) => x.hand === h && x.finger).map((x) => x.midi); if (l.length && Math.max(...l) - Math.min(...l) > 12) wide++; assert.equal(new Set(k.filter((x) => x.hand === h && x.finger).map((x) => x.finger)).size, l.length); } assert.ok(k.every((x) => x.finger), m.join()); } assert.equal(wide, 0);
  assert.deepEqual(hs([[67], [65], [64], [62], [60], [59], [57], [59], [60]]), new Array(9).fill("R"), "bajar un poco del do central no cambia de mano");
  assert.deepEqual(hs([[60, 76]], 16).map((x) => new Set(x).size), [2]); const far = pianoHands(asGroups([[36, 52, 70, 90]]))[0]; assert.ok(far.some((x) => !x.finger), "lo imposible se dice, no se finge");
});
test("piano: lo escrito en dos pentagramas se respeta si se puede, y el dedo elegido manda", () => {
  const g = (notes: PNote[]) => whichHand([{ t: 0, notes }])[0].join(""); assert.equal(g([{ midi: 64, staff: "L" }, { midi: 67, staff: "L" }, { midi: 72, staff: "R" }]), "LLR"); assert.equal(g([{ midi: 48, staff: "L" }, { midi: 60, staff: "R" }, { midi: 69, staff: "R" }, { midi: 77, staff: "R" }]), "LLRR", "la derecha pasa a la izquierda lo que no alcanza"); assert.equal(g([{ midi: 62, want: 1 }, { midi: 69 }, { midi: 78 }]), "RRR");
});
