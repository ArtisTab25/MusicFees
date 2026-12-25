// Violín, viola, chelo y contrabajo en 3D, con su arco. Medidas reales en proporción al largo de la cuerda:
// el cuerpo empieza a 0.40 de la cejuela, el puente está en 1 y el cuerpo mide 1.09 veces la cuerda.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MAT, burstTex, outline, woodTex } from "./models";
import { sweep } from "./vientos";
import type { BowedId } from "./digitacion";

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
import { BOW_L } from "./medidas";
const varnish = (map: THREE.Texture) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
/** Cuerpo, clavijero, cordal y puente. `zs`: lugar de cada cuerda en el puente; `w0` ancho en la cejuela. */
export function bowedBody(id: BowedId, zs: number[], zNut: number[], w0: number): THREE.Group {
  const g = new THREE.Group(), L = BOW_L, x0 = 0.4 * L, len = 1.09 * L, bass = id === "contrabass", top = -0.62;
  const up = (bass ? 0.235 : 0.255) * L, mid = 0.167 * L, lo = 0.317 * L;
  const half: [number, number][] = [[0, 0.03 * L], [0.004, bass ? 0.07 * L : 0.14 * L], [bass ? 0.1 : 0.06, bass ? 0.17 * L : 0.225 * L], [0.17, up], [0.29, up * 0.9], [0.335, up * 0.84], [0.35, up * 0.72], [0.42, mid * 1.02], [0.5, mid], [0.57, mid * 1.1], [0.625, mid * 1.4], [0.645, lo * 0.83], [0.69, lo * 0.93], [0.79, lo], [0.9, lo * 0.93], [0.975, lo * 0.62], [1, lo * 0.2]];
  const pts = [...half.map(([u, w]) => [u * len, w] as [number, number]), ...half.slice().reverse().map(([u, w]) => [u * len, -w] as [number, number])];
  const shape = outline(pts), depth = id === "violin" || id === "viola" ? 1.0 : 1.7;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.13, bevelSegments: 6, curveSegments: 48 });
  const t = burstTex("#d98b3e", "#a34d1b", "#4a1a0a"); t.repeat.set(1 / len, 1 / (2 * lo)); t.offset.set(0, 0.5);
  const flame = woodTex("#8a4319", "#5c260c", "#b56a30", 5);
  const body = new THREE.Mesh(geo, [varnish(t), varnish(flame)]); body.rotation.x = -Math.PI / 2; body.position.set(x0, top - depth - 0.16, 0); g.add(body);
  // Filete negro en la orilla y las efes.
  const inner = outline(pts.map(([x, z]) => [len / 2 + (x - len / 2) * 0.965, z * 0.93])).getPoints(80).map((p) => V(x0 + p.x, top + 0.006, -p.y));
  g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(inner), new THREE.LineBasicMaterial({ color: 0x1a0a04 })));
  for (const s of [1, -1]) {
    const c = 0.098 * L, f = sweep([V(L - 0.95, 0, s * (c - 0.12)), V(L - 0.72, 0, s * (c - 0.3)), V(L - 0.5, 0, s * (c - 0.1)), V(L, 0, s * (c + 0.1)), V(L + 0.5, 0, s * (c + 0.32)), V(L + 0.75, 0, s * (c + 0.55)), V(L + 0.98, 0, s * (c + 0.36))], (u) => 0.035 + 0.05 * Math.sin(Math.PI * u), MAT.black(), 60);
    f.scale.y = 0.15; f.position.y = top + 0.012; g.add(f);
    for (const [x, z] of [[L - 0.95, c - 0.1], [L + 0.98, c + 0.34]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20), MAT.black()); d.position.set(x, top + 0.01, s * z); g.add(d); }
  }
  // Mango y voluta.
  const maple = varnish(woodTex("#8f4a1d", "#61290d", "#b87038", 5)), neck = new THREE.Mesh(new RoundedBoxGeometry(x0 + 0.5, 0.42, w0 * 1.02, 4, 0.18), maple); neck.position.set(x0 / 2, -0.36, 0); g.add(neck);
  const box = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.5, w0 * 0.86, 3, 0.1), maple); box.position.set(-1.2, -0.36, 0); g.add(box);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.02, w0 * 0.52), MAT.black()); slot.position.set(-1.15, -0.1, 0); g.add(slot);
  const spiral = Array.from({ length: 34 }, (_, i) => { const a = i * 0.36, r = 0.42 * Math.pow(0.955, i); return V(-2.62 - Math.cos(a) * r, -0.42 + Math.sin(a) * r, 0); });
  for (const s of [-1, 0, 1]) { const m = sweep(spiral, (u) => 0.13 * (1 - u * 0.45), maple, 110); m.position.z = s * w0 * 0.2; g.add(m); }
  const n = zs.length;
  for (let i = 0; i < n; i++) { const side = i < n / 2 ? Math.sign(zNut[0]) || 1 : -(Math.sign(zNut[0]) || 1), x = -0.55 - (i < n / 2 ? i : n - 1 - i) * 0.75 - (i < n / 2 ? 0 : 0.35), p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, w0 * 1.1, 14), MAT.black()); p.rotation.x = Math.PI / 2; p.position.set(x, -0.3, side * w0 * 0.42); g.add(p); const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), MAT.black()); b.scale.set(1, 0.45, 1.1); b.position.set(x, -0.3, side * (w0 * 0.98 + 0.15)); g.add(b); }
  // Puente de arce, curvo arriba, y cordal.
  const zm = Math.max(...zs.map(Math.abs)), br = new THREE.Shape(); br.moveTo(-zm - 0.3, 0); br.lineTo(-zm - 0.18, 0.5); br.quadraticCurveTo(0, 1.0, zm + 0.18, 0.5); br.lineTo(zm + 0.3, 0); br.quadraticCurveTo(0, 0.42, -zm - 0.3, 0);
  const bridge = new THREE.Mesh(new THREE.ExtrudeGeometry(br, { depth: 0.09, bevelEnabled: false, curveSegments: 24 }), new THREE.MeshStandardMaterial({ map: woodTex("#e3c08a", "#c39a5d", "#f2dcb0", 4), roughness: 0.6 })); bridge.rotation.y = Math.PI / 2; bridge.position.set(L - 0.045, top, 0); g.add(bridge);
  const tp = outline([[0, zm + 0.16], [2.5, 0.28], [2.7, 0], [2.5, -0.28], [0, -zm - 0.16], [-0.12, 0]]), tail = new THREE.Mesh(new THREE.ExtrudeGeometry(tp, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3 }), MAT.black()); tail.rotation.x = -Math.PI / 2; tail.position.set(L + 1.6, -0.42, 0); g.add(tail);
  if (id === "violin" || id === "viola") { const chin = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), MAT.black()); chin.scale.set(1.0, 0.22, 1.3); chin.position.set(x0 + len - 0.95, top + 0.22, Math.sign(zs[0] || 1) * 1.55); g.add(chin); }
  else { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 3, 14), MAT.chrome()); pin.rotation.z = Math.PI / 2; pin.position.set(x0 + len + 1.4, top - depth / 2, 0); g.add(pin); }
  return g;
}
/** Arco: vara, cerdas, nuez y punta; va a lo largo de z y se mueve sobre las cuerdas. */
export function bowStick(): THREE.Group {
  const g = new THREE.Group(), H = 11, wood = new THREE.MeshPhysicalMaterial({ color: 0x5c2412, roughness: 0.35, clearcoat: 0.8 });
  g.add(sweep([V(0, 0.55, -H / 2), V(0, 0.42, -H / 4), V(0, 0.36, 0), V(0, 0.42, H / 4), V(0, 0.5, H / 2)], (u) => 0.045 + u * 0.03, wood, 60));
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, H - 0.7), new THREE.MeshStandardMaterial({ color: 0xf3eddc, roughness: 0.8 })); hair.position.set(0, 0.06, -0.1); g.add(hair);
  const frog = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.42, 0.75, 3, 0.06), MAT.black()); frog.position.set(0, 0.26, H / 2 - 0.6); g.add(frog);
  const tip = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.5, 0.26, 3, 0.05), wood); tip.position.set(0, 0.3, -H / 2 + 0.08); g.add(tip);
  return g;
}
