// 4.6: ejecución de la mano. Bends, vibrato, slides, anticipación, y que la mano los alcance de verdad.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import * as THREE from "three"; import * as at from "@coderline/alphatab";
import { adelanto, bendAt, gestoDe, quiebre, slideAt, suave, vibAt, vientre } from "../src/modules/aprende/gestos"; import { Hand, place, poseFret, type Bone, type FretArgs } from "../src/modules/aprende/mano"; import { fretPoint, handUnit, neckOf, stringZ } from "../src/modules/aprende/medidas";
const tex = (s: string) => { const i = new at.importer.AlphaTexImporter(); i.initFromString(s, new at.Settings()); const sc = i.readScore(); sc.finish(new at.Settings()); return sc; };
const load = (f: string) => { const b = readFileSync(`src/modules/aprende/hands/${f}.glb`), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()) as { nodes: { name: string; translation?: number[]; rotation?: number[] }[] }, m = new Map<string, Bone>(); for (const n of j.nodes) if (n.translation) m.set(n.name, { name: n.name, p: new THREE.Vector3(...(n.translation as [number, number, number])), q: new THREE.Quaternion(...((n.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])) }); return new Hand(m); };
test("lee lo escrito: bend, vibrato, slide, muerta, palm mute, tapping y ligado", () => {
  const n = tex('. :8 7.3{b (0 4)} 7.3{v} 5.3{sl} 9.3 x.4 0.6{pm} 5.2{h} 8.2 | 12.1{tt} 5.1 r r r r r r').tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes)), g = n.map(gestoDe);
  assert.equal(bendAt(g[0]!.bend!, 1), 1); assert.equal(g[1]!.vib, 1); assert.equal(g[2]!.slide, 9); assert.equal(g[3], undefined); assert.equal(g[4]!.dead, true); assert.equal(g[5]!.pm, true); assert.equal(g[6]!.leg, "h"); assert.equal(n[8].beat.tap, g[8]?.tap ?? false);
});
test("curvas: el bend llega a su tono, el vibrato vuelve a la nota y el slide espera antes de correr", () => {
  const p: [number, number][] = [[0, 0], [0.5, 1], [1, 0]]; assert.equal(bendAt(p, 0), 0); assert.equal(bendAt(p, 0.5), 1); assert.equal(bendAt(p, 1), 0); assert.ok(bendAt(p, 0.25) > 0.4 && bendAt(p, 0.25) < 0.6);
  let lo = 9, hi = 0; for (let t = 500; t < 1500; t += 5) { const v = vibAt(t, 1); lo = Math.min(lo, v); hi = Math.max(hi, v); } assert.ok(lo < 0.01 && hi > 0.27 && hi < 0.29); assert.equal(vibAt(50, 2), 0);
  assert.equal(slideAt(0.3), 0); assert.equal(slideAt(1), 1); assert.equal(suave(0), 0); assert.equal(suave(1), 1);
});
test("anticipación: más lejos, sale antes; nunca se come más de la mitad de la nota", () => { assert.ok(adelanto(1000, 7) > adelanto(1000, 1)); assert.ok(adelanto(100, 9) <= 50); assert.ok(adelanto(5000, 20) <= 240); });
test("la cuerda se dobla en el dedo y vibra del dedo al puente", () => { assert.equal(quiebre(5, 5, 12), 1); assert.equal(quiebre(0, 5, 12), 0); assert.equal(quiebre(12, 5, 12), 0); assert.equal(quiebre(6, 0, 12), 0); assert.equal(vientre(3, 5, 12), 0); assert.ok(vientre(8.5, 5, 12) > 0.99); });
test("la mano alcanza: la yema sigue la cuerda estirada, el dedo espera arriba y el libre se coloca sobre lo que sigue", () => {
  const H = { L: load("mano-izq"), R: load("mano-der") }, g = neckOf(6, 22, false), unit = handUnit("electric", g.L), u = unit * 0.01, zOf = (s: number, x: number) => stringZ(6, s, g.widthAt(Math.max(0, x))), base: FretArgs = { fretX: (f) => fretPoint(g.L, f), zOf, halfW: (x) => g.widthAt(x) / 2, side: -1, pos: 5, press: new Map([[3, { s: 3, f: 7 }]]), barre: [], strings: 6, unit }, h = H.L, tip = (o: FretArgs, f: number) => { const p = place(h, poseFret(h, o)); return p[f].j[h.fingers[f].tip]; };
  const a = tip(base, 3), dz = zOf(2, 8) - zOf(3, 8), b = tip({ ...base, pull: new Map([[3, dz]]) }, 3); assert.ok(Math.abs(b.z - a.z - dz) < 0.12 * u, `estira ${((b.z - a.z) / u).toFixed(2)} de ${(dz / u).toFixed(2)} cm`);
  const c = tip({ ...base, up: new Map([[3, 0.5]]) }, 3); assert.ok(c.y - a.y > 0.35 * u && c.y - a.y < 0.65 * u);
  const want = new THREE.Vector3(base.fretX(5), 0, zOf(3, base.fretX(5))), d = tip({ ...base, near: new Map([[1, { s: 3, f: 5 }]]) }, 1); assert.ok(Math.hypot(d.x - want.x, d.z - want.z) < 1.1 * u, `espera a ${(Math.hypot(d.x - want.x, d.z - want.z) / u).toFixed(2)} cm`); assert.ok(d.y > 0.09 + 0.8 * u, "sin pisar");
});
