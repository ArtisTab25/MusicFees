// Fase 24: digitaciones a elegir, mano derecha, manos en los demás instrumentos, esfuerzo, tu mano y visto bueno.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Hand, measure, poseGrip, type Bone, type GripArgs } from "../src/modules/aprende/mano";
import { fingerFrets, fingerKeys, reachFrom } from "../src/modules/aprende/fingers";
import { bowFingering, fingeringOf, INSTS, type InstId } from "../src/modules/aprende/digitacion";
import { bowChoices, bowCode, buttonChoices, digHash, digKey, digOf, digOp, windChoices, windCode, windFrom } from "../src/modules/aprende/opciones";
import { planRight, type RightEvent } from "../src/modules/aprende/derecha";
import { effort, hardest, type Move } from "../src/modules/aprende/esfuerzo";
import { Editor } from "../src/editor/editor";
import { applyOp, barIds, createSong, finishScore, fromJson, metaMap, refOf, toJson, type Op } from "../src/score/model";
import { validOps } from "../src/collab/guard";

const mk = (style = "blank_gtr", bars = 4) => new Editor(createSong(style, bars, "X"), { render() {}, playNote() {}, syncFx() {}, tint: null } as never);
const beat = (e: Editor, b = 0, i = 0) => e.score.tracks[0].staves[0].bars[b].voices[0].beats[i];
const load = (f: string) => { const b = readFileSync(`src/modules/aprende/hands/${f}.glb`), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()) as { nodes: { name: string; translation?: number[]; rotation?: number[] }[] }, m = new Map<string, Bone>(); for (const n of j.nodes) if (n.translation) m.set(n.name, { name: n.name, p: new THREE.Vector3(...(n.translation as [number, number, number])), q: new THREE.Quaternion(...((n.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])) }); return new Hand(m); };

test("dedo elegido: manda en la guitarra y la mano se acomoda a él", () => {
  assert.equal(fingerFrets([[{ string: 4, fret: 5 }]])[0][0].finger, 1); const f = fingerFrets([[{ string: 4, fret: 5, want: 3 }]])[0][0]; assert.equal(f.finger, 3); assert.ok(!f.out);
  const G = fingerFrets([[{ string: 1, fret: 3, want: 3 }, { string: 2, fret: 2 }, { string: 6, fret: 3 }]])[0]; assert.equal(G[0].finger, 3); assert.equal(new Set(G.map((x) => x.finger)).size, 3, "cada nota con su dedo"); assert.ok(G.every((x) => !x.out && x.finger > 0));
  assert.deepEqual(fingerKeys([[{ midi: 60, hand: "R", want: 3 }], [{ midi: 62, hand: "R" }]]).map((x) => x[0].finger), [3, 4]); assert.equal(fingerKeys([[{ midi: 60, hand: "R" }, { midi: 64, hand: "R", want: 2 }, { midi: 67, hand: "R" }]])[0][1].finger, 2);
});
test("tu mano: el alcance crece hacia los trastes agudos y el piano respeta lo que alcanzas", () => {
  const r = reachFrom(8); assert.equal(r(5), 3); assert.ok(r(1) < 3 + 1 && r(12) >= 4, `${r(1)} ${r(5)} ${r(12)}`); assert.equal(reachFrom()(5), 4);
  assert.ok(fingerFrets([[{ string: 1, fret: 5 }, { string: 3, fret: 9 }]], reachFrom(8))[0].some((x) => x.out)); assert.ok(fingerFrets([[{ string: 1, fret: 5 }, { string: 3, fret: 9 }]], reachFrom(9))[0].every((x) => !x.out));
  const k = fingerKeys([[60, 64, 76].map((midi) => ({ midi, hand: "R" as const }))], 12)[0]; assert.deepEqual(k.filter((x) => !x.finger).map((x) => x.midi), [60]);
});
test("otras digitaciones: arcos, pistones, vara, armónica y botones", () => {
  const v = bowChoices("violin", 69); assert.ok(v.some((x) => /al aire/.test(x.text)) && v.length > 3); for (const m of [57, 64, 69, 72, 76, 81]) for (const c of bowChoices("violin", m)) { const q = bowCode(c.code)!, r = bowFingering("violin", [[m]], [[q]])[0].notes; assert.equal(r.length, 1, `${m} ${c.code}`); assert.equal(r[0].string, q.string); assert.equal(r[0].finger, q.finger); }
  assert.ok(windChoices("trumpet", 62).some((f) => f.keys.join() === "V3"), "mi con el tercero"); assert.ok(windChoices("trombone", 65).length >= 2); assert.equal(windChoices("harmonica", 67).length, 2); assert.ok(buttonChoices(72, 0).length >= 2);
  for (const id of Object.keys(INSTS) as InstId[]) for (let p = INSTS[id].lo; p <= INSTS[id].hi; p++) { const l = windChoices(id, p), m = fingeringOf(id, p); if (!m) continue; assert.deepEqual(l[0].keys, m.keys); assert.equal(new Set(l.map((f) => [...f.keys].sort().join())).size, l.length); assert.ok(l.every((f) => windFrom(l, windCode(f)) === f)); }
});
test("la digitación elegida se conserva al guardar, copiar, deshacer y mover compases", () => {
  const e = mk(); e.setCursor({ b: 1, i: 0, row: 2 }); e.writeFret(5); const r = refOf(beat(e, 1)), str = beat(e, 1).notes[0].string; e.commit([{ k: "finger", ...r, str, f: 3 }]); assert.equal(beat(e, 1).notes[0].leftHandFinger, 3);
  const back = fromJson(toJson(e.score)); assert.equal(back.tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0].leftHandFinger, 3, "al guardar y abrir");
  e.commit([{ k: "barIns", at: 0 }]); assert.equal(beat(e, 2).notes[0].leftHandFinger, 3); e.undo(); e.undo(); assert.ok(beat(e, 1).notes[0].leftHandFinger < 0, "se deshace"); e.redo(); assert.equal(beat(e, 1).notes[0].leftHandFinger, 3);
  const n0 = beat(e, 1).notes[0], pitch = n0.realValue, T = e.track.staves[0].tuning, to = str - 1, fret = pitch - T[T.length - to]; e.commit([{ k: "noteFx", ...r, str, fx: "vibrato", on: true }]); e.commit([{ k: "restring", ...r, str, to, fret }]);
  const n = beat(e, 1).notes[0]; assert.equal(n.realValue, pitch, "misma altura"); assert.equal(n.string, to); assert.ok(n.vibrato, "conserva sus efectos"); assert.ok(n.leftHandFinger < 0, "el dedo viejo ya no aplica");
  assert.ok(validOps([{ k: "finger", ...r, str, f: 3 }, { k: "restring", ...r, str, to, fret }])); 
});
test("arcos y vientos: la opción va con la canción y sigue a su compás", () => {
  const e = mk("blank_gtr"), s0 = e.score; let s = s0; e.setCursor({ b: 2, i: 0, row: 1 }); e.writeFret(3); const b = beat(e, 2), key = digKey(barIds(e.score), refOf(b), b, b.notes[0].realValue); e.commit([digOp(e.score, 0, key, "V3")]); assert.equal(digOf(e.score, 0)[key], "V3");
  e.commit([{ k: "barIns", at: 0 }]); const b2 = beat(e, 3); assert.equal(digOf(e.score, 0)[digKey(barIds(e.score), refOf(b2), b2, b2.notes[0].realValue)], "V3", "al insertar un compás antes"); assert.equal(digOf(fromJson(toJson(e.score)), 0)[key], "V3");
  s = applyOp(e.score, JSON.parse(JSON.stringify(digOp(e.score, 0, key, ""))) as Op); finishScore(s); assert.deepEqual(digOf(s, 0), {}, "quitarla también llega por el dúo");
});
test("visto bueno: vale mientras no cambien las notas ni los dedos", () => {
  const e = mk(); e.setCursor({ b: 0, i: 0, row: 1 }); e.writeFret(3); const h = digHash(e.score, 0); e.commit([{ k: "trackMeta", t: 0, meta: { sello: { by: "Ana", inst: "guitarra", at: 1, h, ok: 1, fix: 0 } } }]); assert.equal(metaMap(e.score)[0].sello!.h, digHash(e.score, 0)); assert.equal(digHash(fromJson(toJson(e.score)), 0), h);
  e.commit([{ k: "finger", ...refOf(beat(e)), str: beat(e).notes[0].string, f: 2 }]); assert.notEqual(digHash(e.score, 0), h); e.undo(); assert.equal(digHash(e.score, 0), h);
});
test("mano derecha: púa alternada, lo escrito manda, dedos sin repetir y rasgueo", () => {
  const ev = (strings: number[], tick: number, dur: number, x: Partial<RightEvent> = {}): RightEvent => ({ strings, tick, dur, ...x }), run = [0, 1, 2, 3].map((i) => ev([6], i * 480, 480));
  assert.deepEqual(planRight(run, 6, "pua").map((h) => h.down), [true, false, true, false]); assert.equal(planRight([ev([6], 0, 480, { pick: 1 })], 6, "pua")[0].down, false); const f = planRight(run, 6, "dedos").map((h) => h.fingers[0]); for (let i = 1; i < f.length; i++) assert.notEqual(f[i], f[i - 1]);
  assert.deepEqual(planRight([ev([2, 4, 5, 6], 0, 960)], 6, "dedos")[0].fingers, ["p", "i", "m", "a"]); assert.equal(planRight([ev([1, 2, 3, 4, 5, 6], 0, 960)], 6, "dedos")[0].how, "rasgueo"); assert.deepEqual(planRight([ev([1], 0, 960, { rf: [2] })], 6, "dedos")[0].fingers, ["m"]); assert.deepEqual(planRight([ev([1], 0, 480), ev([1], 480, 480)], 4, "dedos").map((h) => h.fingers[0]), ["i", "m"]);
});
test("esfuerzo: el salto rápido pesa más que el lento y la mano quieta no pesa", () => {
  const m = (bar: number, t: number, pos: number, x: Partial<Move> = {}): Move => ({ bar, t, pos, span: 2, easy: 3, ...x }), still = effort([m(0, 0, 5), m(0, 0.5, 5), m(1, 1, 5)], "trastes", 7); assert.ok(still.every((x) => x.level === 0));
  const fast = effort([m(0, 0, 1), m(1, 0.15, 12)], "trastes", 7)[1], slow = effort([m(0, 0, 1), m(1, 3, 12)], "trastes", 7)[1]; assert.ok(fast.v > slow.v && fast.level >= 2, `${fast.v} ${slow.v}`); assert.match(fast.why, /salto de 11 trastes en 0,15 s/); const h = hardest(effort([m(0, 0, 1), m(1, 0.1, 12), m(2, 0.2, 1), m(3, 2, 1), m(4, 4, 1)], "trastes", 7)); assert.deepEqual([h[0].s, h[0].e], [1, 2]);
});
test("agarre: las yemas llegan a su punto en llaves, pistones y cuerdas pulsadas", () => {
  const L = load("mano-izq"), R = load("mano-der"), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), side = (o: GripArgs) => Math.sign(o.F.clone().cross(o.N).dot(o.thumb)) || 1, u = 0.2;
  const cases: Record<string, GripArgs> = { cuerdas: { tips: [{ f: 0, t: V(9.4, 0.2, 0.3) }, { f: 1, t: V(9.7, 0.2, -0.02) }, { f: 2, t: V(10, 0.2, -0.22) }, { f: 3, t: V(10.3, 0.2, -0.42) }], F: V(-0.62, -0.12, -1), N: V(0, -1, 0.12), thumb: V(-1, 0, 0), unit: u * 100 }, pistones: { tips: [1, 2, 3].map((f) => ({ f, t: V((f - 1) * 0.62, 1.7, 0) })), F: V(0.55, 0.45, -0.75), N: V(0.1, -1, -0.45), thumb: V(-1, 0, 0), unit: 27, floor: 99 }, llaves: { tips: [1, 2, 3].map((f) => ({ f, t: V(f * 0.65, 0, 0.3) })), F: V(0.05, 1, 0.05), N: V(0, 0, -1), thumb: V(-1, 0, 0), unit: 28, floor: 99 } };
  for (const [k, o] of Object.entries(cases)) { const h = L.thumbSide === side(o) ? L : R, p = poseGrip(h, o), m = measure(h, p, o.tips.map((t) => ({ finger: t.f, at: t.t }))); assert.ok(m.err.every((x) => x < 0.5), `${k}: ${m.err.map((x) => x.toFixed(2))} cm`); }
});
