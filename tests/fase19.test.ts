// Fase 19: buscar tarareando, banda que te sigue y pídelo con palabras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, createSong, finishScore, fromJson, kindOf, tempoAt, toJson, type Op } from "../src/score/model";
import { find, linesOf, matchLine, queryOf, sure, type Line, type Tune } from "../src/viva/buscar";
import { Follower, gridOf, paceText, playOrder, wantsOf, type Want } from "../src/viva/seguir";
import { ask, build, EXAMPLES, useful, type Ctx } from "../src/viva/pedir";
import { songBars } from "../src/band/cancion";
import { writtenChords } from "../src/modules/escenario/live";

type S = ReturnType<typeof createSong>;
const run = (s: S, l: Op[]) => { const r = l.reduce((a, o) => applyOp(a, o), s); finishScore(r); return r; };
let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mel = (n: number): Line => { const l: Line = { name: "m", p: [], on: [], bar: [] }; let d = 9, on = 0; for (let i = 0; i < n; i++) { d = Math.max(0, Math.min(20, d + Math.floor(R() * 7) - 3)); l.p.push(50 + Math.floor(d / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][d % 7]); l.on.push(on); l.bar.push(Math.floor(on / 4)); on += [0.5, 0.5, 1, 1, 0.25, 2, 1.5][Math.floor(R() * 7)]; } return l; };

test("tarareo: encuentra la canción en otro tono, a otra velocidad y con errores", () => {
  const tunes: Tune[] = Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, kind: "song", title: `${i}`, t: i, lines: [mel(90)] })); let first = 0; const N = 25;
  for (let k = 0; k < N; k++) { const t = Math.floor(R() * 40), l = tunes[t].lines[0], a = Math.floor(R() * 76), q = Array.from({ length: 12 }, (_, i) => ({ p: l.p[a + i] + 5, on: l.on[a + i] * 0.43 + R() * 0.04 })); q[4].p++; q.splice(8, 1); const f = find(q, tunes); if (f[0]?.tune.id === `${t}`) first++; }
  assert.ok(first >= N * 0.9, `${first} de ${N}`);
  const m = matchLine([60, 62, 64, 65, 67].map((p, i) => ({ p: p + 3, on: i * 0.4 })), { name: "", p: [48, 60, 62, 64, 65, 67, 50], on: [0, 1, 2, 3, 4, 5, 6], bar: [0, 0, 0, 0, 1, 1, 1] })!; assert.deepEqual([m.from, m.to, m.shift], [1, 5, -3]); assert.ok(m.score > 0.99); assert.ok(sure(8) > sure(12));
  assert.equal(queryOf([{ t: 0, d: 0.03, midi: 60 }, { t: 0.1, d: 0.3, midi: 61.6 }]).length, 1);
});
const song = () => {
  let s = createSong("blank_gtr", 8); s = run(s, [{ k: "trackAdd", preset: "piano", name: "Melodía" }, { k: "trackAdd", preset: "piano", name: "Piano" }, { k: "trackAdd", preset: "drums", name: "Batería" }, { k: "barProp", b: 0, prop: "tempo", val: 100 }, { k: "barProp", b: 0, prop: "section", val: "A|Verso" }, { k: "barProp", b: 4, prop: "section", val: "B|Coro" }] as Op[]);
  const ch: [string, number[]][] = [["C", [48, 60, 64, 67, 72]], ["F", [41, 60, 65, 69, 72]], ["G", [43, 59, 62, 67, 71]], ["C", [48, 60, 64, 67, 72]]], M = [[72, 74, 76, 77], [81, 79, 77, 76], [74, 71, 74, 77], [76, 72, 72, 72]];
  return run(s, Array.from({ length: 8 }, (_, b): Op[] => [{ k: "setVoice", t: 1, b, v: 0, beats: M[b % 4].map((p) => ({ dur: 4, dots: 0, tup: 0, notes: [{ pitch: p, fx: [] }] })) }, { k: "setVoice", t: 2, b, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, text: ch[b % 4][0], notes: ch[b % 4][1].map((p) => ({ pitch: p, fx: [] })) }] }, { k: "setVoice", t: 3, b, v: 0, beats: [36, 42, 38, 42].map((p) => ({ dur: 4, dots: 0, tup: 0, notes: [{ drum: p, fx: [] }] })) }] as unknown as Op[]).flat());
};
const C = (o: Partial<Ctx> = {}): Ctx => ({ key: { pc: 0, minor: false }, mel: 1, sel: null, cursor: 0, ...o });
const notes = (s: S, t: number, b: number) => s.tracks[t].staves[0].bars[b].voices[0].beats.flatMap((x) => x.notes.map((n) => n.realValue));
const chords = (s: S, b: number) => (writtenChords(s).get(b) ?? []).map((x) => x.name).join(" ");
test("líneas de una canción: sin batería, con su compás", () => { const l = linesOf(song()); assert.equal(l.length, 2); assert.equal(l[0].p.length, 32); assert.equal(l[0].bar[4], 1); });

test("orden de compases con repetición y casillas", () => {
  let s = createSong("blank_gtr", 5); s = run(s, [{ k: "barProp", b: 1, prop: "repeatOpen", val: true }, { k: "barProp", b: 2, prop: "alternate", val: 1 }, { k: "barProp", b: 2, prop: "repeatClose", val: 2 }, { k: "barProp", b: 3, prop: "alternate", val: 2 }] as Op[]);
  assert.deepEqual(playOrder(s).map((x) => x.b), [0, 1, 2, 1, 3, 4]); assert.deepEqual(playOrder(s).map((x) => x.q), [0, 4, 8, 12, 16, 20]); assert.deepEqual(playOrder(song(), 4, 5).map((x) => x.b), [4, 5]);
});
// Toca la melodía con su propio pulso; devuelve el error mediano y el p90 (ms) de la banda contra quien toca.
function play(o: { v: (q: number) => number; notes: boolean; wrong?: number; miss?: number }) {
  const errs: number[] = []; let k = 0;
  for (let r = 0; r < 12; r++) {
    const w: Want[] = []; let q = 0, p = 60; while (q < 64) { w.push({ q, p: [p] }); p = Math.max(50, Math.min(76, p + Math.floor(R() * 9) - 4)); q += [0.5, 0.5, 1, 1, 1.5, 2][Math.floor(R() * 6)]; }
    const f = new Follower(o.notes ? w : [], Array.from({ length: 128 }, (_, i) => ({ q: i / 2, w: i % 2 ? 0.5 : 1, bar: i % 8 === 0 })), { speed: () => 2, wait: true, end: 64 }); f.begin(0); let t = 0; q = 0;
    for (const x of w) { while (q < x.q - 1e-9) { const d = Math.min(0.05, x.q - q); t += d / (2 * o.v(q)); q += d; } const th = t + (R() - 0.5) * 0.04; if (x.q > 6) errs.push(Math.abs(f.at(th) - x.q) * 500); if (R() < (o.miss ?? 0)) continue; f.hear(th, [R() < (o.wrong ?? 0) ? x.p[0] + 3 : x.p[0]]); } k += f.k / 12;
  }
  errs.sort((a, b) => a - b); return { mid: errs[errs.length >> 1], p90: errs[Math.floor(errs.length * 0.9)], k };
}
test("banda: te sigue al acelerar y al frenar, con notas o solo con tu pulso", () => {
  const up = play({ v: (q) => 1 + (q / 64) * 0.3, notes: true, wrong: 0.04, miss: 0.04 }); assert.ok(up.mid < 30 && up.p90 < 120 && up.k > 1.2, JSON.stringify(up));
  const down = play({ v: (q) => 1 - (q / 64) * 0.25, notes: true }); assert.ok(down.mid < 30 && down.k < 0.82, JSON.stringify(down));
  const pulse = play({ v: (q) => 1 + (q / 64) * 0.2, notes: false }); assert.ok(pulse.mid < 35 && pulse.p90 < 120, JSON.stringify(pulse));
});
test("banda: espera si te callas, sigue contigo y se reubica si saltas de lugar", () => {
  const w: Want[] = [60, 62, 64, 65, 67, 69, 71, 72, 74, 71, 67, 64].map((p, i) => ({ q: i, p: [p] })), f = new Follower(w, [], { speed: () => 2, wait: true, end: 12 }); f.begin(0);
  for (let i = 0; i < 4; i++) f.hear(i / 2, [w[i].p[0]]); assert.ok(f.at(1.9) < 4); const h = f.at(9); assert.equal(h, 5); assert.ok(f.waiting); assert.equal(f.at(20), 5);
  f.hear(20, [67]); assert.ok(!f.waiting && Math.abs(f.at(20) - 4) < 0.01); assert.ok(Math.abs(f.at(20.5) - 5) < 0.15);
  let t = 20.5; for (const p of [74, 71, 67, 64]) { f.hear(t, [p]); t += 0.5; } assert.ok(Math.abs(f.at(t - 0.5) - 11) < 0.3, `${f.at(t - 0.5)}`);
  const s = song(), o = playOrder(s), g = new Follower([], gridOf(s, o), { speed: () => 2, wait: true, end: 32 }); g.begin(0); for (let i = 0; i < 4; i++) g.hear(i / 2); assert.equal(g.at(30), 8); g.hear(30); assert.ok(Math.abs(g.at(30.5) - 9) < 0.15);
  assert.equal(wantsOf(s, 1, o).length, 32); assert.equal(paceText(1.01), "a la velocidad escrita"); assert.equal(paceText(0.9), "10 % más lento");
});

test("palabras: «haz el coro más triste»", () => {
  const s = song(), a = ask(s, "Haz el coro más triste", C()); assert.equal(a.where, "«Coro»"); assert.deepEqual([a.ranges[0].a, a.ranges[0].z], [4, 7]); assert.ok(a.props.find((p) => p.id === "modo")!.on);
  const { ops, failed } = build(s, a, ["modo", "tempo"]); assert.deepEqual(failed, []); const r = run(fromJson(toJson(s)), ops);
  assert.deepEqual(notes(r, 1, 0), notes(s, 1, 0)); assert.deepEqual(notes(r, 1, 4), [72, 74, 75, 77]); assert.equal(chords(r, 4), "Cm"); assert.equal(chords(r, 5), "Fm"); assert.equal(chords(r, 6), "G"); assert.ok(notes(r, 2, 6).includes(71)); // el dominante conserva su si natural
  assert.equal(Math.round(tempoAt(r, 4)), 90); assert.equal(Math.round(tempoAt(r, 3)), 100); assert.equal(Number(r.tracks[1].staves[0].bars[4].keySignature), -3); assert.equal(Number(r.tracks[1].staves[0].bars[3].keySignature), 0);
});
test("palabras: dónde, a quién y pedidos exactos", () => {
  const s = song(), ids = (q: string, c = C()) => ask(s, q, c).props.map((p) => p.id), where = (q: string, c = C()) => ask(s, q, c).ranges.map((r) => `${r.a}-${r.z}`).join();
  assert.equal(where("compases 2 a 3 más fuerte"), "1-2"); assert.equal(where("más fuerte toda la canción"), "0-7"); assert.equal(where("más fuerte", C({ sel: { a: 2, z: 2 } })), "2-2"); assert.equal(where("más fuerte", C({ cursor: 5 })), "4-7"); assert.match(ask(s, "el puente más triste", C()).error!, /puente/); assert.match(ask(s, "compás 40 más triste", C()).error!, /8 compases/);
  assert.deepEqual(ids("quita la batería en el verso"), ["callar"]); let r = run(fromJson(toJson(s)), build(s, ask(s, "quita la batería en el verso", C()), ["callar"]).ops); assert.equal(notes(r, 3, 0).length, 0); assert.ok(notes(r, 3, 4).length); assert.ok(notes(r, 1, 0).length);
  r = run(fromJson(toJson(s)), build(s, ask(s, "sube un tono toda la canción", C()), ["altura"]).ops); assert.equal(chords(r, 0), "D"); assert.equal(notes(r, 1, 0)[0], 74); assert.equal(chords(r, 1), "G");
  r = run(fromJson(toJson(s)), build(s, ask(s, "baja una octava la melodía", C()), ["altura"]).ops); assert.equal(notes(r, 1, 0)[0], 60); assert.deepEqual(notes(r, 2, 0), notes(s, 2, 0));
  assert.equal(Math.round(tempoAt(run(fromJson(toJson(s)), build(s, ask(s, "toda la canción a 120", C()), ["tempo"]).ops), 0)), 120);
  r = run(fromJson(toJson(s)), build(s, ask(s, "repite el coro", C()), ["doble"]).ops); assert.equal(r.masterBars.length, 12);
  assert.ok(ids("no tan rápido").includes("tempo")); assert.match(ask(s, "no tan rápido", C()).props[0].title, /a 90/); assert.match(ask(s, "20 % más lento", C()).props[0].title, /a 80/); assert.match(ask(s, "prepara café", C()).error!, /No entendí/);
});
test("palabras: jazz, cumbia y cuerdas suman lo que dicen", () => {
  const s = song(); let a = ask(s, "más jazz toda la canción", C()), r = run(fromJson(toJson(s)), build(s, a, ["septimas"]).ops); assert.equal(chords(r, 0), "Cmaj7"); assert.equal(chords(r, 2), "G7"); assert.ok(notes(r, 2, 0).includes(71)); assert.ok(notes(r, 2, 0).includes(48));
  a = ask(s, "hazlo cumbia", C({ sel: { a: 0, z: 7 } })); const b = build(s, a, a.props.filter((p) => p.on).map((p) => p.id)); assert.deepEqual(b.failed, []); r = run(fromJson(toJson(s)), b.ops); assert.ok(r.tracks.length >= s.tracks.length + 5); assert.ok(r.tracks.slice(4).every((t) => t.staves[0].bars[0].voices[0].beats.some((x) => x.notes.length) || kindOf(t) !== "drums"));
  a = ask(s, "agrega cuerdas al coro", C()); assert.equal(a.where, "«Coro»"); r = run(fromJson(toJson(s)), build(s, a, ["grupo-cuerdas"]).ops); assert.equal(r.tracks.length, 7); assert.equal(notes(r, 5, 0).length, 0); assert.ok(notes(r, 5, 4).length);
  assert.equal(songBars(s).withChords, 8);
});
test("palabras: todos los ejemplos proponen algo y se pueden aplicar juntos", () => {
  const s = song(); for (const e of EXAMPLES) { const a = ask(s, e, C()); assert.ok(!a.error, `${e}: ${a.error}`); const u = useful(s, a); assert.ok(u.length, e); const { ops, failed } = build(s, a, u.map((p) => p.id)); assert.deepEqual(failed, [], e); assert.ok(ops.length, e); const r = run(fromJson(toJson(s)), ops); fromJson(toJson(r)); r.masterBars.forEach((m, b) => { for (const t of r.tracks) { const L = t.staves[0].bars[b].voices[0].beats.reduce((x, y) => x + y.playbackDuration, 0); assert.ok(L <= m.calculateDuration() + 5, `${e}: compás ${b + 1} de ${t.name}`); } }); }
});
test("oído en vivo: nota y momento, con ataques y con notas ligadas", async () => {
  const { NoteEar } = await import("../src/viva/entrada"); const sr = 48000, got: { t: number; p: number }[] = [], ear = new NoteEar(sr, (t, ps) => got.push({ t, p: ps[0] ?? -1 }));
  const seq: [number, number, boolean][] = [[0.5, 45, true], [1, 52, true], [1.5, 57, true], [2, 57, true], [2.5, 60, true], [3, 64, false], [3.5, 62, false]], x = new Float32Array(sr * 4.4); let ph = 0;
  for (let i = 0; i < x.length; i++) { const s = i / sr, k = seq.filter((q) => q[0] <= s).pop(); if (!k) { x[i] = (R() - 0.5) * 0.002; continue; } let a0 = k[0]; if (!k[2]) a0 = 2.5; ph += (2 * Math.PI * 440 * 2 ** ((k[1] - 69) / 12)) / sr; const a = Math.min(1, (s - a0) / 0.004) * (k[1] > 58 && k[0] >= 2.5 ? 0.35 : 0.4 * Math.exp(-(s - a0) * 5)); x[i] = a * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) + (R() - 0.5) * 0.002; }
  for (let i = 0; i + 512 <= x.length; i += 512) ear.push(x.slice(i, i + 512), i / sr);
  assert.deepEqual(got.map((g) => g.p), seq.map((s) => s[1]), JSON.stringify(got)); got.forEach((g, i) => assert.ok(Math.abs(g.t - seq[i][0]) < (seq[i][2] ? 0.05 : 0.09), `${i}: ${g.t}`));
});
