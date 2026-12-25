// Fase 21: mano nueva medida como mecanismo, pruebas sin canción y revisor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Hand, place, poseFret, type Bone, type FretArgs } from "../src/modules/aprende/mano";
import { fretPoint, handUnit, isBlack, keyAt, neckOf, stringZ } from "../src/modules/aprende/medidas";
import { chordFingers, fingerFrets, fingerKeys } from "../src/modules/aprende/fingers";
import { checker, fretChecker, keyChecker, KINDS, MODES, runCell, stepsFor } from "../src/modules/aprende/revisar";

const load = (f: string) => {
  const b = readFileSync(`src/modules/aprende/hands/${f}.glb`), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()) as { nodes: { name: string; translation?: number[]; rotation?: number[] }[] }, m = new Map<string, Bone>();
  for (const n of j.nodes) if (n.translation) m.set(n.name, { name: n.name, p: new THREE.Vector3(...(n.translation as [number, number, number])), q: new THREE.Quaternion(...((n.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])) }); return new Hand(m);
};
const H = { L: load("mano-izq"), R: load("mano-der") };
const shape = (s: string) => [...s].flatMap((c, i) => (c === "x" ? [] : [{ string: i + 1, fret: parseInt(c, 16) }]));

test("mano: dos manos en espejo, de tamaño de adulto", () => {
  assert.equal(H.L.thumbSide, -H.R.thumbSide);
  const w = H.L.bones.get("wrist")!.p, m = H.L.bones.get("middle-finger-tip")!.p; assert.ok(w.distanceTo(m) > 0.17 && w.distanceTo(m) < 0.215, String(w.distanceTo(m)));
});
test("mano: los acordes de siempre llegan completos y sin dedos encimados", () => {
  const check = fretChecker("electric", 6, 22, H);
  for (const s of ["x32010", "320003", "xx0232", "x02210", "022000", "022100", "x02220", "xx0231", "x21202", "320001", "x32310", "133211", "244222", "x24442", "x24432", "355xxx", "x7678x", "x5756x", "577655", "577555", "x57775", "9bba99"]) assert.deepEqual(check(fingerFrets([shape(s)])[0]), [], s);
});
test("mano: la misma postura siempre sale igual y los huesos no se estiran", () => {
  const g = neckOf(6, 22, false), unit = handUnit("electric", g.L), o: FretArgs = { fretX: (f) => fretPoint(g.L, f), zOf: (s, x) => stringZ(6, s, g.widthAt(Math.max(0, x))), halfW: (x) => g.widthAt(x) / 2, side: -1, pos: 1, press: new Map([[1, { s: 4, f: 1 }], [2, { s: 2, f: 2 }], [3, { s: 1, f: 3 }]]), barre: [], strings: 6, unit };
  const a = poseFret(H.L, o), b = poseFret(H.L, o); assert.deepEqual(a.th, b.th);
  const pl = place(H.L, a); H.L.fingers.forEach((f, i) => { for (let k = 1; k < f.p.length; k++) assert.ok(Math.abs(pl[i].j[k].distanceTo(pl[i].j[k - 1]) / unit - f.p[k].distanceTo(f.p[k - 1])) < 1e-6); f.dofs.forEach((d, k) => { const v = a.th[f.at - 6 + k]; assert.ok(v >= d.lo - 1e-9 && v <= d.hi + 1e-9, `${f.name} dentro de su límite`); }); });
});
test("laboratorio: al menos 95 % de todo lo que se mide pasa, y notas y escalas de cuerdas y teclado al 100 %", () => {
  for (const k of KINDS) {
    const c = checker(k, H); let total = 0, bad = 0;
    for (const [m] of MODES) for (let p = 0; p < 3; p++) { const r = runCell(k, m, p, c); assert.ok(r.total > 0 || m === "acorde", `${k} ${m} ${p} tiene pruebas`); total += r.total; bad += r.bad.length; if (m !== "acorde" && ["acoustic", "electric", "bass", "keys", "violin", "cello", "ukulele"].includes(k)) assert.equal(r.bad.length, 0, `${k} ${m} ${p}: ${r.bad[0]?.step} → ${r.bad[0]?.why}`); }
    if (k !== "accordion_btn") assert.ok(1 - bad / total >= 0.95, `${k}: ${total - bad}/${total}`);
  }
});
test("dedos: en el piano nunca se repite un dedo y la tríada va 1-3-5", () => {
  for (let r = 48; r < 72; r++) for (const iv of [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 3, 6, 9], [0, 12], [0, 4, 7, 11, 14]]) for (const left of [false, true]) { const f = chordFingers(iv.map((i) => r + i), left); assert.equal(new Set(f).size, f.length); assert.ok(f.every((x, i) => !i || (left ? x < f[i - 1] : x > f[i - 1]))); }
  assert.deepEqual(chordFingers([60, 64, 67]), [1, 3, 5]); assert.deepEqual(chordFingers([48, 52, 55], true), [5, 3, 1]);
});
test("dedos: cejilla chica donde toca y no donde hay cuerda al aire", () => {
  const f = (s: string) => fingerFrets([shape(s)])[0].map((x) => (x.barre ? "b" : x.finger)).join("");
  assert.equal(f("xx3211"), "32bb"); assert.equal(f("x3111"), "3bbb".replace("3", "3")); assert.equal(f("xx0232"), "0132"); assert.equal(f("x02220"), "01230");
});
test("revisor: sí encuentra lo que está mal", () => {
  const c = fretChecker("electric", 6, 22, H);
  assert.equal(c([{ string: 1, fret: 1, finger: 1 }, { string: 2, fret: 9, finger: 4 }])[0].kind, "lejos");
  assert.equal(c([{ string: 1, fret: 3, finger: 2 }, { string: 5, fret: 3, finger: 2 }]).at(-1)!.kind, "repetido");
  assert.equal(c([{ string: 1, fret: 3, finger: 0, out: true }])[0].kind, "sindedo");
  const k = keyChecker(H); assert.deepEqual(k(fingerKeys([[60, 64, 67].map((midi) => ({ midi, hand: "R" as const }))])[0]), []);
  assert.equal(k([{ midi: 60, finger: 1, hand: "R" }, { midi: 84, finger: 5, hand: "R" }])[0].kind, "lejos"); assert.equal(k([{ midi: 112, finger: 1, hand: "R" }])[0].kind, "fuera");
});
test("pruebas sin canción: los pasos son música de verdad", () => {
  const s = stepsFor("keys", "escala", 1, 0, "mayor"); assert.deepEqual(s.map((x) => x.keys![0].midi), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.match(stepsFor("acoustic", "acorde", 0, 0, "mayor")[0].text, /^Do mayor/);
  assert.equal(keyAt(60) < keyAt(61) && keyAt(61) < keyAt(62) && isBlack(61), true);
});
