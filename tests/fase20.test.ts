// Fase 20: cámara libre y cualquier instrumento en cualquier pista.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { applyOrbit, clampOrbit, easeOrbit, HOME, isHome } from "../src/modules/aprende/orbita";
import { octaveFor, tuningFor } from "../src/modules/aprende/registro";
import { LUTHS } from "../src/modules/aprende/cuerdas3d";
import { fretEvents } from "../src/transcribe/fretting";

const cam = () => new THREE.PerspectiveCamera(26, 1, 0.1, 300), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
test("cámara: sin tocarla queda igual que la automática, y girarla conserva la distancia", () => {
  for (const [base, up] of [[v(2, 9, 1), v(0, 0, -1)], [v(0, 3, 8), v(0, 1, 0)]]) {
    const look = v(2, 0, 0), a = cam(), b = cam(); a.position.copy(base); a.up.copy(up); a.lookAt(look); applyOrbit(b, base, look, up, { ...HOME });
    assert.ok(a.position.distanceTo(b.position) < 1e-6 && a.quaternion.angleTo(b.quaternion) < 1e-5);
    for (let yaw = -3; yaw <= 3; yaw += 0.5) for (const pitch of [-1.5, -0.6, 0, 0.7, 1.5]) { applyOrbit(b, base, look, up, { ...HOME, yaw, pitch }); assert.ok(Math.abs(b.position.distanceTo(look) - base.distanceTo(look)) < 1e-5); assert.ok(Number.isFinite(b.quaternion.w)); }
    applyOrbit(b, base, look, up, { ...HOME, zoom: 0.5 }); assert.ok(Math.abs(b.position.distanceTo(look) - base.distanceTo(look) / 2) < 1e-5);
  }
});
test("cámara: límites y datos guardados dañados", () => {
  assert.deepEqual(clampOrbit({ yaw: NaN, pitch: 9, zoom: 0, px: 1e9, py: "x" } as never), { yaw: 0, pitch: 1.5, zoom: 0.15, px: 14, py: 0 });
  let o = { ...HOME, yaw: 3 }; for (let i = 0; i < 60; i++) o = easeOrbit(o, { ...HOME, yaw: -3 }, 0.25); assert.ok(Math.abs(Math.sin(o.yaw) - Math.sin(-3)) < 1e-3 && Math.abs(o.yaw) > 2.9, "gira por el lado corto");
  assert.ok(isHome({ ...HOME })); assert.ok(!isHome({ ...HOME, zoom: 0.8 }));
});
test("cualquier instrumento: afinación para pistas sin tablatura y octava que cabe", () => {
  for (const m of ["acoustic", "electric", "bass", ...Object.keys(LUTHS)]) { const t = tuningFor(m); assert.ok(t && t.length >= 3, m); const { placed } = fretEvents([[60], [64], [67]], t!, 17); assert.ok(placed.every((l) => l.length === 1 && l[0].str >= 1 && l[0].str <= t!.length), m); }
  assert.equal(tuningFor("flute"), null);
  assert.equal(octaveFor([40, 45, 52], 60, 96), 24); assert.equal(octaveFor([64, 67], 60, 96), 0); assert.equal(octaveFor([90], 28, 60), -36);
});
