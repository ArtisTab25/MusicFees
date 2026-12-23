// Fase 17: desarrollar y arreglar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, createSong, finishScore, fromJson, kindOf, toJson, type ClipBeat, type Op } from "../src/score/model";
import { songFromChart, writtenChords } from "../src/modules/escenario/live";
import { parseChord } from "../src/modules/escenario/chart";
import { degree, lens, line, mod, oddTuplet, pitchOf, read, readAll, spans, sum, toEv, write, type Key, type N, type Score } from "../src/arreglo/base";
import { continuations, variants } from "../src/arreglo/motivo";
import { apply, fromAudio, fromTrack } from "../src/arreglo/groove";
import { adapt, arrange, ENSEMBLES, partsOps, replies } from "../src/arreglo/arreglar";
import { bring, density, hush, TRANS, transition } from "../src/arreglo/seccion";
import { chordPull, tension, zones } from "../src/arreglo/tension";
import { choose, listOf, more, placeOf, start, swap } from "../src/arreglo/ramas";

const C: Key = { pc: 0, minor: false }, Am: Key = { pc: 9, minor: true };
const go = (sc: Score, ops: Op[]) => { let s = sc; for (const o of ops) s = applyOp(s, o); finishScore(s); return s; };
const beat = (dur: number, p: number | number[] | null, o: Partial<ClipBeat> = {}): ClipBeat => ({ dur, dots: 0, tup: 0, notes: (p == null ? [] : Array.isArray(p) ? p : [p]).map((x) => ({ pitch: x, fx: [] })), ...o });
/** Canción con acordes en la pista 1 y melodía en la 2 (piano). */
function song(chords = "C | Am | F | G7 | C | Am | Dm G7 | C"): Score {
  let sc = songFromChart(`Compás: 4/4\n[Verso] ${chords.split(" | ").slice(0, 4).join(" | ")}\n[Coro] ${chords.split(" | ").slice(4).join(" | ")}`); sc = go(sc, [{ k: "trackAdd", preset: "piano", name: "Melodía" }]); const t = sc.tracks.length - 1;
  const M = [[67, 69, 67, 64], [69, 72, 71, 69], [69, 67, 65, 69], [71, 74, 71, 67], [72, 71, 69, 67], [69, 67, 64, 60], [62, 65, 67, 71], [72]]; return go(sc, M.map((m, b) => ({ k: "setVoice", t, b, v: 0, beats: m.length === 1 ? [beat(1, m[0])] : m.map((p) => beat(4, p)) })));
}
const T = (sc: Score) => sc.tracks.length - 1;
test("leer y escribir: ida y vuelta con ligaduras, tresillos, puntillos y acordes escritos", () => {
  let sc = song(); const ch = writtenChords(sc), t0 = [...ch.values()][0][0].t;
  const evs = toEv([{ s: 0, e: 720, p: 60 }, { s: 720, e: 960, p: 62 }, { s: 960, e: 1280, p: 64 }, { s: 1280, e: 1600, p: 65 }, { s: 1600, e: 1920, p: 67 }, { s: 2880, e: 4800, p: 69 }]);
  sc = go(sc, write(sc, T(sc), 0, lens(sc, 0, 1), evs)); assert.deepEqual(line(read(sc, T(sc), 0, 1)).map((n) => [n.s, n.e, n.p]), evs.map((x) => [x.s, x.e, x.ns[0].pitch]));
  // En la pista que lleva el cifrado, reescribir no se lleva los acordes, ni aunque caigan a media nota.
  sc = go(sc, write(sc, t0, 6, lens(sc, 6, 6), toEv([{ s: 0, e: 3840, p: 60 }]))); assert.deepEqual(writtenChords(sc).get(6)!.map((x) => [x.q, x.name]), [[0, "Dm"], [2, "G7"]]); assert.equal(line(read(sc, t0, 6, 6)).length, 1, "la nota partida queda ligada");
  assert.deepEqual(spans(sc, 5, 7).map((x) => [x.s, x.e, x.name]), [[0, 3840, "Am"], [3840, 5760, "Dm"], [5760, 7680, "G7"], [7680, 11520, "C"]]); assert.equal(oddTuplet(sc, T(sc), 0, 7), false);
});
test("grados: subir y bajar por la escala, mayor y menor", () => { for (const k of [C, Am, { pc: 6, minor: false }]) for (let p = 40; p < 90; p++) { const x = degree(p, k); assert.equal(pitchOf(x.d, k, x.alt), p); } assert.equal(pitchOf(degree(64, C).d + 2, C), 67); });
test("motivo: no sale del tono, el espejo del espejo es el original y todo cabe en su largo", () => {
  const m: N[] = [[0, 480, 60], [480, 960, 64], [960, 1920, 67], [1920, 3840, 65]].map(([s, e, p]) => ({ s, e, p })), vs = variants(m, C, 3840), by = (id: string) => vs.find((v) => v.id === id)!; assert.ok(vs.length >= 8, `${vs.length}`);
  for (const v of vs) { assert.ok(v.notes.every((n) => [0, 2, 4, 5, 7, 9, 11].includes(mod(n.p)) && n.e > n.s && n.s >= 0 && n.e <= v.len), `${v.id} ${JSON.stringify(v.notes)}`); assert.equal(v.len % 3840, 0); }
  assert.deepEqual(by("espejo").notes.map((n) => n.p), [60, 57, 53, 55]); assert.deepEqual(variants(by("espejo").notes, C, 3840)[0].notes.map((n) => n.p), m.map((n) => n.p)); assert.deepEqual(by("reves").notes.map((n) => n.p), [65, 67, 64, 60]); assert.deepEqual(by("arriba").notes.slice(4).map((n) => n.p), [62, 65, 69, 67]);
});
test("continuar: la pregunta queda abierta, la respuesta llega a casa y respetan los acordes", () => {
  for (const k of [C, { pc: 7, minor: false }, Am]) { const m: N[] = [0, 2, 4, 3].map((d, i) => ({ s: i * 960, e: (i + 1) * 960, p: pitchOf(35 + d, k) })), xs = continuations(m, k, 3840, []); assert.deepEqual(xs.map((x) => x.id), ["pregunta", "respuesta", "sorpresa"]); const end = (i: number) => mod(degree(xs[i].notes.at(-1)!.p, k).d); const d7 = (x: number) => ((degree(x, k).d % 7) + 7) % 7; void end;
    assert.ok([1, 4, 6].includes(d7(xs[0].notes.at(-1)!.p))); assert.equal(d7(xs[1].notes.at(-1)!.p), 0); assert.ok(new Set(xs.map((x) => x.notes.map((n) => n.p).join())).size === 3); for (const x of xs) assert.ok(x.notes.every((n, i, l) => n.e <= (l[i + 1]?.s ?? 3840) && n.e - n.s >= 100)); }
  const sc = song(), l = line(read(sc, T(sc), 4, 5)), sp = spans(sc, 6, 7); for (const x of continuations(l, C, 7680, sp)) { const last = x.notes.at(-1)!, c = sp.find((q) => q.s <= last.s && q.e > last.s)!; assert.ok(c.pcs.includes(mod(last.p)), `${x.id} termina en ${last.p} sobre ${c.name}`); }
});
test("groove: fuerza y swing de una grabación, y ritmo de una pista a otra", () => {
  const q = 0.5, h = Array.from({ length: 32 }, (_, i) => ({ s: 0.2 + Math.floor(i / 2) * q + (i % 2 ? q * 0.665 : 0), e: 0, p: 60, a: i % 8 === 0 ? 0.5 : i % 2 ? 0.1 : 0.2 })), g = fromAudio(h, 120, 0.2, 3840)!; assert.equal(g.feel, 2); assert.ok(g.on[0] > 0.9 && g.on[2] > 0.9 && g.on[1] === 0); assert.ok(g.dyn[0] > g.dyn[2]); assert.equal(fromAudio(h.map((x, i) => ({ ...x, s: 0.2 + i * 0.25 })), 120, 0.2, 3840)!.feel, 0);
  let sc = song(); sc = go(sc, [{ k: "trackAdd", preset: "drums", name: "B" }]); const d = T(sc), m = d - 1; sc = go(sc, Array.from({ length: 8 }, (_, b) => ({ k: "setVoice", t: d, b, v: 0, beats: [6, 3, 3, 0, 3, 3].map((v, i) => ({ dur: [4, 8, 8, 4, 8, 8][i], dots: 0, tup: 0, dyn: v || 5, notes: v ? [{ drum: 38, fx: [] }] : [] })) }) as Op)); const gg = fromTrack(sc, d, 0, 7)!; assert.deepEqual(gg.on.map(Number), [1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0]);
  const s2 = go(sc, apply(sc, m, 0, 7, gg, { dyn: true, feel: false, rhythm: true })), r = read(s2, m, 0, 0); assert.deepEqual(r.map((x) => x.s), [0, 960, 1440, 2880, 3360]); assert.ok(r[0].dyn! > r[1].dyn!); assert.deepEqual(line(r).map((n) => n.p), [67, 69, 69, 64, 64]);
});
test("arreglador: voces en su registro, sin cruces, con la tercera y casi sin quintas u octavas paralelas", () => {
  const sc = song(), t = T(sc); for (const e of ENSEMBLES) for (const tx of ["largo", "melodia"] as const) {
    const { parts, guessed } = arrange(sc, t, 0, 7, e.id, tx, C); assert.equal(guessed, false); assert.ok(parts.length >= 4, `${e.id} ${parts.length}`); const s2 = go(fromJson(toJson(sc)), partsOps(sc, 0, 7, parts)); assert.equal(s2.tracks.length, sc.tracks.length + parts.length);
    parts.forEach((p, i) => { const got = readAll(s2, sc.tracks.length + i, 0, 7); assert.equal(sum(got.map((x) => x.ns.length)), sum(p.evs.map((x) => x.ns.length)), `${e.id} ${p.name}: se escribe completo`); });
    if (e.kind !== "voces") continue; const at = (i: number, q: number) => parts[i].evs.find((x) => x.s <= q && x.e > q)?.ns[0].pitch ?? null, sp = spans(sc, 0, 7); let par = 0, thirds = 0, n = 0, prev: number[] | null = null;
    for (let q = 0; q < 8 * 3840; q += 960) { const v = [0, 1, 2, 3].map((i) => at(i, q)); if (v.some((x) => x == null)) continue; const w = v as number[]; w.forEach((p, i) => assert.ok(p >= e.v[i][2] && p <= e.v[i][3], `${e.id} ${e.v[i][1]} ${p}`)); if (tx === "melodia") for (let i = 0; i < 3; i++) assert.ok(w[i] >= w[i + 1], `${e.id} cruce en ${q}: ${w}`); const c = sp.find((x) => x.s <= q && x.e > q)!; w.slice(1).forEach((p) => assert.ok(c.pcs.includes(mod(p)), `${p} no es de ${c.name}`)); n++; if (w.some((p) => [3, 4].includes(mod(p - c.root)))) thirds++; if (prev) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (prev[i] !== w[i] && prev[j] !== w[j] && mod(prev[i] - prev[j]) === mod(w[i] - w[j]) && [0, 7].includes(mod(w[i] - w[j])) && Math.sign(w[i] - prev[i]) === Math.sign(w[j] - prev[j])) par++; prev = w; }
    assert.ok(thirds / n > 0.95, `${e.id} terceras ${thirds}/${n}`); assert.ok(par <= 3, `${e.id} ${tx}: ${par} paralelas`);
  }
  const no = go(createSong("blank_gtr", 4, "N"), [0, 1, 2, 3].map((b) => ({ k: "setVoice", t: 0, b, v: 0, beats: [beat(2, 64), beat(2, 67)] }))); assert.equal(arrange(no, 0, 0, 3, "cuerdas", "largo", C).guessed, true); assert.equal(replies([{ s: 0, e: 960, p: 60 }], spans(sc, 0, 0), 3840, [57, 79]).length, 6);
});
test("adaptar: cada nivel cabe en el instrumento y el fácil es más fácil", () => {
  let sc = song(); const t = T(sc); sc = go(sc, [{ k: "setVoice", t, b: 0, v: 0, beats: [beat(8, [48, 55, 64, 67, 72]), beat(16, 69), beat(16, 71), beat(4, [50, 57, 65]), beat(2, [36, 60, 64, 67])] }]);
  for (const id of ["gtr_nylon", "violin", "bass_finger", "piano", "ukulele", "trumpet", "sax_tenor", "requinto"]) { const n: number[] = []; for (const lv of [1, 2, 3] as const) { const r = adapt(sc, t, 0, 7, id, lv); assert.ok(!r.error && r.evs.length > 5, `${id} ${r.error}`); n.push(sum([...r.evs, ...r.low].map((x) => x.ns.length))); const s2 = go(fromJson(toJson(sc)), r.ops), k = s2.tracks[T(s2)]; assert.equal(sum(readAll(s2, T(s2), 0, 7).map((x) => x.ns.length)), n[n.length - 1], `${id} ${lv} se escribe completo`); if (kindOf(k) === "tab") assert.ok(r.evs.every((x) => x.ns.every((q) => (q.fret ?? -1) >= 0 && q.fret! <= [0, 5, 12, 20][lv])), `${id} ${lv}`); if (["violin", "trumpet", "bass_finger"].includes(id)) assert.ok(r.evs.every((x) => x.ns.length === 1)); if (lv === 1) assert.ok(r.evs.every((x) => x.ns.length <= 2 && x.s % 480 === 0)); } assert.ok(n[0] <= n[1] && n[1] <= n[2], `${id} ${n}`); }
  assert.match(adapt(sc, t, 0, 7, "drums", 2).error!, /alturas/);
});
test("densidad: ve quién toca, calla y trae", () => {
  let sc = song(); const t = T(sc); let d = density(sc); assert.deepEqual(d.secs.map((s) => s.name), ["Verso", "Coro"]); assert.ok(d.cells[0][t].on > 0.95); sc = go(sc, hush(sc, t, d.secs[1])); d = density(sc); assert.equal(d.cells[1][t].on, 0); const x = d.tips.find((q) => q.act === "traer")!; assert.ok(x && x.sec === 1 && x.t === t, JSON.stringify(d.tips)); sc = go(sc, bring(sc, t, d.secs[x.from!], d.secs[1])!); assert.ok(density(sc).cells[1][t].on > 0.95); assert.equal([...writtenChords(sc).values()].flat().length, 9, "los acordes siguen");
});
test("transiciones: todas escriben, dentro de su compás, y no tocan lo de antes", () => {
  let sc = song(); const t = T(sc); sc = go(sc, [{ k: "trackAdd", preset: "bass_finger", name: "Bajo" }]); sc = go(sc, [{ k: "setVoice", t: T(sc), b: 3, v: 0, beats: [beat(1, 31)] }]);
  for (const x of TRANS) { const r = transition(sc, 3, x.id, "cumbia", t, C); assert.equal(r.error, undefined, x.id); const s2 = go(fromJson(toJson(sc)), r.ops); for (const m of s2.tracks) for (const st of m.staves) for (const v of st.bars[3].voices) if (!v.isEmpty) assert.equal(v.beats.reduce((a, q) => a + q.playbackDuration, 0), 3840, x.id); assert.equal(line(read(s2, t, 0, 1)).length, 8); if (x.id === "subida") { const l = line(read(s2, t, 3, 4)); assert.equal(l.find((n) => n.s === 3840)!.p - l.filter((n) => n.s < 3840).at(-1)!.p, 1); } if (x.id === "camina") { const l = line(read(s2, T(sc), 3, 3)); assert.equal(l.length, 5); assert.ok(Math.abs(l.at(-1)!.p - 36) === 1, `${l.map((n) => n.p)}`); } }
  assert.match(transition(song(), 3, "camina", "pop", t, C).error!, /bajo/);
});
test("tensión: la dominante pide más que la tónica, y las palancas mueven la curva hacia donde se pidió", () => {
  assert.ok(chordPull("G7", C) > chordPull("Dm", C) && chordPull("Dm", C) > chordPull("C", C) && chordPull("Bdim7", C) > chordPull("F", C)); const sc = song(), t = T(sc), now = tension(sc, C); assert.equal(now.length, 8); assert.ok(now.every((x) => x.v >= 0 && x.v <= 1));
  for (const up of [true, false]) { const z = zones(sc, now, now.map((x) => Math.max(0, Math.min(1, x.v + (up ? 0.3 : -0.25)))), C, t); assert.ok(z.length && z[0].levers.length >= 2, `${up} ${z.length}`); let moved = 0; for (const l of z[0].levers) { const v = tension(go(fromJson(toJson(sc)), l.ops), C), m = (q: typeof v) => sum(q.slice(z[0].a, z[0].z + 1).map((x) => x.v)); if (up ? m(v) > m(now) + 0.001 : m(v) < m(now) - 0.001) moved++; else assert.fail(`${l.id} no mueve la curva`); } assert.ok(moved >= 2); }
  assert.equal(zones(sc, now, now.map((x) => x.v), C, t).length, 0);
});
test("versiones: A y B conservan lo suyo, siguen a sus compases y sobreviven al guardado", () => {
  let sc = song(); const t = T(sc), A = line(read(sc, t, 4, 7)).map((n) => n.p); sc = go(sc, start(sc, 4, 7, "Coro")); sc = go(sc, write(sc, t, 4, lens(sc, 4, 4), toEv([{ s: 0, e: 3840, p: 84 }]))); const g = () => listOf(sc)[0]; assert.deepEqual(placeOf(sc, g()), [4, 5, 6, 7]);
  sc = go(sc, swap(sc, g(), 0)!); assert.deepEqual(line(read(sc, t, 4, 7)).map((n) => n.p), A); assert.equal(g().on, 0); sc = fromJson(toJson(sc)); sc = go(sc, [{ k: "barIns", at: 0 }]); assert.deepEqual(placeOf(sc, g()), [5, 6, 7, 8]); sc = go(sc, swap(sc, g(), 1)!); assert.equal(line(read(sc, t, 5, 5))[0].p, 84); assert.deepEqual([...writtenChords(sc).keys()], [1, 2, 3, 4, 5, 6, 7, 8]);
  sc = go(sc, more(sc, g())!); assert.equal(g().alts.length, 3); assert.equal(swap(sc, g(), 2), null); const cut = go(fromJson(toJson(sc)), [{ k: "barDel", at: 6 }]); assert.equal(placeOf(cut, listOf(cut)[0]), null); sc = go(sc, choose(g())); assert.equal(listOf(sc).length, 0); assert.equal(line(read(sc, t, 5, 5))[0].p, 84); void parseChord;
});
test("violín, viola, chelo y bajo de sinte son partitura: caben los agudos, y las pistas viejas se corrigen sin cambiar de altura", async () => {
  const at = await import("@coderline/alphatab"); let s = createSong("blank_gtr", 1, "V"); for (const p of ["violin", "viola", "cello", "strings", "synbass"]) { s = go(s, [{ k: "trackAdd", preset: p, name: p }]); assert.equal(kindOf(s.tracks[T(s)]), "notation", p); }
  s = go(s, [{ k: "setVoice", t: 1, b: 0, v: 0, beats: [beat(1, 91)] }]); assert.equal(line(read(s, 1, 0, 0))[0].p, 91);
  const st = s.tracks[2].staves[0]; st.stringTuning = new at.model.Tuning("", [57, 50, 43, 36], false); s = applyOp(s, { k: "setVoice", t: 2, b: 0, v: 0, beats: [beat(1, 64)] }); assert.equal(kindOf(s.tracks[2]), "tab"); finishScore(s); s = fromJson(toJson(s)); finishScore(s); assert.equal(kindOf(s.tracks[2]), "notation"); assert.equal(line(read(s, 2, 0, 0))[0].p, 64);
});
