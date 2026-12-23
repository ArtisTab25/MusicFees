// Vientos, armónica, arpa y láminas en 3D, hechos con código (tubos, conos y llaves): no se descarga ningún modelo.
// Cada pieza que se aprieta tiene el mismo nombre que usa digitacion.ts. Todos van acostados: boquilla a la izquierda.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MAT, woodTex } from "./models";
import type { InstId } from "./digitacion";

export interface Part { obj: THREE.Object3D; rest: THREE.Vector3; /** Hacia dónde se hunde al apretarla. */ press: THREE.Vector3; mats: THREE.MeshStandardMaterial[]; /** Dedo (P pulgar, 1–4) y mano que la toca. */ tag: string; hand: "L" | "R" | ""; /** Dónde va la etiqueta, desde la pieza. */ off: THREE.Vector3 }
export interface Model3D {
  group: THREE.Group; parts: Map<string, Part>;
  /** Zona de las llaves (pantalla angosta) y el instrumento entero: [x0, x1, y0, y1]. */
  focus: [number, number, number, number]; full: [number, number, number, number];
  /** Inclinación de la cámara: 0 de frente, 1 desde arriba. */ tilt: number;
  slide?: { obj: THREE.Object3D; step: number; x0: number };
  mallets?: THREE.Object3D[];
  /** Sigue la nota con la cámara (láminas, arpa, flauta de pan). */ follow?: boolean;
}
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const metal = (color: number, rough = 0.22) => new THREE.MeshStandardMaterial({ color, metalness: 0.95, roughness: rough });
const BRASS = () => metal(0xd9a441, 0.24), SILVER = () => metal(0xdfe3e8, 0.18);
const EBONY = () => new THREE.MeshPhysicalMaterial({ color: 0x17161a, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });

function matsOf(o: THREE.Object3D) { const l: THREE.MeshStandardMaterial[] = []; o.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && "emissive" in m && !l.includes(m)) l.push(m); }); return l; }
class Kit {
  group = new THREE.Group(); parts = new Map<string, Part>();
  add(o: THREE.Object3D, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.group.add(o); return o; }
  part(id: string, o: THREE.Object3D, p: THREE.Vector3, tag: string, hand: Part["hand"], press = V(0, 0, -0.07), off = V(0, 0, 0.12)) { this.add(o, p.x, p.y, p.z); this.parts.set(id, { obj: o, rest: p.clone(), press, mats: matsOf(o), tag, hand, off }); }
  done(m: Omit<Model3D, "group" | "parts">): Model3D { return { group: this.group, parts: this.parts, ...m }; }
}
/** Tubo recto a lo largo de x, de radio r0 a r1. */
function tube(x0: number, x1: number, r0: number, r1: number, mat: THREE.Material, open = false) { const g = new THREE.CylinderGeometry(r1, r0, x1 - x0, 40, 1, open); g.rotateZ(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.x = (x0 + x1) / 2; return m; }
/** Superficie de revolución a lo largo de x: puntos [x, radio]. */
function turned(pts: [number, number][], mat: THREE.Material) { const g = new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), 56); g.rotateZ(-Math.PI / 2); const m = new THREE.Mesh(g, mat); mat.side = THREE.DoubleSide; return m; }
/** Tubo que sigue una curva con radio variable (codo del sax, campanas, tubería de los metales). */
export function sweep(pts: THREE.Vector3[], radius: (u: number) => number, mat: THREE.Material, seg = 120, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts, closed, "centripetal"), fr = c.computeFrenetFrames(seg, closed), pos: number[] = [], idx: number[] = [], N = 20;
  for (let i = 0; i <= seg; i++) { const u = i / seg, p = c.getPointAt(u), r = radius(u); for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2, cs = Math.cos(a) * r, sn = Math.sin(a) * r, n = fr.normals[i], b = fr.binormals[i]; pos.push(p.x + n.x * cs + b.x * sn, p.y + n.y * cs + b.y * sn, p.z + n.z * cs + b.z * sn); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); mat.side = THREE.DoubleSide;
  return new THREE.Mesh(g, mat);
}
/** Tubo delgado entre dos puntos (varillas, soportes). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; }
/** Llave redonda con su zapatilla: mira al frente (z). */
function cup(r: number, mat: THREE.Material, pearl = false) {
  const g = new THREE.Group(), d = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r, 0.07, 32), mat); d.rotation.x = Math.PI / 2; g.add(d);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 0.018, 8, 36), mat); rim.position.z = 0.035; g.add(rim);
  if (pearl) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.05, 28), MAT.pearl()); p.rotation.x = Math.PI / 2; p.position.z = 0.06; g.add(p); }
  return g;
}
/** Palanca alargada (llaves de meñique, laterales y de palma). */
function paddle(w: number, h: number, mat: THREE.Material, rot = 0) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.08, 3, 0.035), mat); m.rotation.z = rot; const g = new THREE.Group(); g.add(m); return g; }
/** Anillo de un hoyo (clarinete). */
function ring(r: number, mat: THREE.Material) { const g = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 10, 36), mat); g.add(t); const h = new THREE.Mesh(new THREE.CircleGeometry(r * 0.72, 28), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 })); h.position.z = -0.01; g.add(h); return g; }
/** Varilla del mecanismo con postes. */
function rail(k: Kit, x0: number, x1: number, y: number, z: number, mat: THREE.Material, posts = 5) { k.group.add(rod(V(x0, y, z), V(x1, y, z), 0.028, mat)); for (let i = 0; i < posts; i++) { const x = x0 + ((x1 - x0) * i) / (posts - 1), s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat); s.position.set(x, y, z); k.group.add(s, rod(V(x, y, z), V(x, y * 0.75, z - 0.12), 0.022, mat)); } }

// ---------- flauta ----------
function flute(small: boolean): Model3D {
  const k = new Kit(), S = SILVER(), body = small ? EBONY() : SILVER(), r = 0.19;
  k.group.add(turned([[-6.2, 0], [-6.2, 0.15], [-6.05, 0.2], [-5.9, 0.165], [-3.2, r]], S), tube(-3.2, 3.6, r, r, body), tube(3.6, 5.6, r, r, body));
  for (const x of [-6, -3.2, -2.9, 3.55, 3.7, 5.55]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.03, 8, 40), S); t.rotation.y = Math.PI / 2; t.position.x = x; k.group.add(t); }
  // Placa de la embocadura.
  const lip = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16), S); lip.scale.set(1, 0.62, 0.4); lip.position.set(-4.9, 0.03, 0.1); k.group.add(lip);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 28), MAT.black()); hole.scale.x = 1.3; hole.position.set(-4.9, 0.05, 0.272); k.group.add(hole);
  rail(k, -2.6, 3.4, 0.2, 0.14, S, 7); rail(k, 3.8, 5.3, 0.2, 0.14, S, 3);
  const z = r + 0.06, K = (id: string, x: number, tag: string, h: "L" | "R", R = 0.23) => k.part(id, cup(R, SILVER()), V(x, 0, z), tag, h);
  // Llaves que se mueven solas (sin dedo encima), para que el mecanismo se vea completo.
  for (const x of [-1.45, -0.35, 0.72]) k.add(cup(0.21, SILVER()), x, 0, z);
  K("L1", -2.05, "1", "L", 0.17); K("L2", -0.9, "2", "L"); K("L3", 0.18, "3", "L"); K("R1", 1.28, "1", "R"); K("R2", 1.95, "2", "R"); K("R3", 2.62, "3", "R");
  k.part("G#", paddle(0.5, 0.15, SILVER(), -0.35), V(0.62, -0.36, 0.14), "4", "L"); k.part("T", paddle(0.62, 0.2, SILVER()), V(-1.7, -0.38, 0.02), "P", "L", V(0, 0.07, 0));
  k.part("tD", paddle(0.16, 0.3, SILVER()), V(1.62, 0.24, 0.17), "2", "R"); k.part("tD#", paddle(0.16, 0.3, SILVER()), V(2.29, 0.24, 0.17), "3", "R");
  k.part("Eb", paddle(0.62, 0.17, SILVER(), 0.15), V(3.28, -0.3, 0.16), "4", "R");
  k.part("C#", paddle(0.3, 0.2, SILVER()), V(3.95, -0.27, 0.18), "4", "R"); k.part("C", paddle(0.3, 0.17, SILVER()), V(4.3, -0.27, 0.18), "4", "R"); k.part("B", paddle(0.3, 0.17, SILVER()), V(4.65, -0.27, 0.18), "4", "R");
  for (const x of [4.05, 4.65, 5.2]) k.add(cup(0.23, SILVER()), x, 0.02, z);
  return k.done({ focus: [-2.5, 4.9, -0.8, 0.9], full: [-6.3, 5.7, -0.8, 0.9], tilt: 0.25 });
}
function recorder(): Model3D {
  const k = new Kit(), wood = new THREE.MeshPhysicalMaterial({ map: woodTex("#c98f55", "#8d5a2c", "#e2b27c", 3), roughness: 0.4, clearcoat: 0.6 }), ivory = MAT.plastic(0xf4efe0);
  k.group.add(turned([[-5.6, 0], [-5.55, 0.12], [-4.7, 0.36], [-3.3, 0.36], [-3.2, 0.46], [-2.75, 0.46], [-2.65, 0.33], [2.6, 0.27], [2.65, 0.4], [3.05, 0.4], [3.15, 0.27], [4.0, 0.3], [4.3, 0.42], [4.45, 0.42], [4.45, 0.2]], wood));
  for (const x of [-3.2, -2.75, 2.65, 3.05, 4.4]) { const t = new THREE.Mesh(new THREE.TorusGeometry(x > 4 ? 0.42 : x > 0 ? 0.4 : 0.46, 0.035, 8, 40), ivory); t.rotation.y = Math.PI / 2; t.position.x = x; k.group.add(t); }
  const win = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.3, 0.05, 2, 0.02), MAT.black()); win.position.set(-4.25, 0, 0.345); k.group.add(win);
  const H = (id: string, x: number, y: number, tag: string, h: "L" | "R", r = 0.13) => { const g = new THREE.Group(), d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 28), new THREE.MeshStandardMaterial({ color: 0x140b06, roughness: 0.9 })); d.rotation.x = Math.PI / 2; g.add(d); k.part(id, g, V(x, y, 0.31), tag, h, V(0, 0, 0.02)); };
  H("L1", -2.0, 0, "1", "L"); H("L2", -1.3, 0, "2", "L"); H("L3", -0.6, 0, "3", "L"); H("R4", 0.25, 0, "1", "R"); H("R5", 0.95, 0, "2", "R"); H("R6", 1.65, 0, "3", "R"); H("6½", 1.65, 0.001, "½", "R", 0.09); H("R7", 3.4, -0.08, "4", "R"); H("7½", 3.4, -0.081, "½", "R", 0.09);
  // El hoyo del pulgar está atrás: se dibuja abajo, en una pestaña.
  const tab = () => { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 28), new THREE.MeshStandardMaterial({ color: 0x140b06, roughness: 0.9 })); p.rotation.x = Math.PI / 2; g.add(p, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 32), ivory)); return g; };
  k.part("T", tab(), V(-2.35, -0.72, 0.1), "P", "L", V(0, 0.03, 0)); k.part("T½", new THREE.Group(), V(-2.35, -0.72, 0.1), "P½", "L", V(0, 0, 0)); k.parts.get("T½")!.mats = k.parts.get("T")!.mats;
  return k.done({ focus: [-2.9, 3.9, -1, 0.8], full: [-5.7, 4.6, -1, 0.8], tilt: 0.12 });
}
function clarinet(): Model3D {
  const k = new Kit(), S = SILVER(), B = EBONY(), r = 0.3;
  k.group.add(turned([[-6.6, 0], [-6.6, 0.06], [-6.2, 0.2], [-5.5, 0.27], [-5.45, 0.24], [-5.2, 0.24]], EBONY()), turned([[-5.2, 0.3], [-4.9, 0.36], [-4.55, 0.33]], B), tube(-4.5, 0.6, r, r, B), tube(0.65, 4.3, r, r * 1.05, B), turned([[4.3, 0.32], [4.9, 0.38], [5.5, 0.55], [6.0, 0.86], [6.1, 0.9], [6.05, 0.8], [5.4, 0.45]], EBONY()));
  for (const [x, q] of [[-5.2, 0.31], [-4.52, 0.34], [0.6, 0.33], [0.68, 0.33], [4.3, 0.35], [6.08, 0.89]] as [number, number][]) { const t = new THREE.Mesh(new THREE.TorusGeometry(q, 0.045, 10, 44), S); t.rotation.y = Math.PI / 2; t.position.x = x; k.group.add(t); }
  const lig = tube(-6.1, -5.6, 0.25, 0.29, S, true); k.group.add(lig);
  rail(k, -3.9, 0.4, 0.3, 0.16, S, 6); rail(k, 1.0, 4.1, 0.3, 0.16, S, 4);
  const z = r + 0.04;
  k.part("L1", ring(0.2, SILVER()), V(-2.35, 0, z), "1", "L"); k.part("L2", ring(0.2, SILVER()), V(-1.5, 0, z), "2", "L"); k.part("L3", ring(0.2, SILVER()), V(-0.6, 0, z), "3", "L");
  k.part("R1", ring(0.2, SILVER()), V(1.2, 0, z), "1", "R"); k.part("R2", ring(0.2, SILVER()), V(1.95, 0, z), "2", "R"); k.part("R3", ring(0.2, SILVER()), V(2.75, 0, z), "3", "R");
  k.part("g", paddle(0.42, 0.13, SILVER(), 0.2), V(-3.35, 0.02, z), "1", "L"); k.part("A", paddle(0.5, 0.13, SILVER()), V(-3.0, 0.24, z - 0.06), "1", "L");
  k.part("T", ring(0.19, SILVER()), V(-2.75, -0.58, 0.05), "P", "L", V(0, 0.05, 0)); k.part("O", paddle(0.5, 0.15, SILVER()), V(-3.35, -0.58, 0.05), "P", "L", V(0, 0.05, 0));
  k.part("C#", paddle(0.55, 0.14, SILVER(), -0.25), V(0.15, -0.38, 0.2), "4", "L"); k.part("b", paddle(0.13, 0.36, SILVER()), V(1.58, 0.05, z), "2", "R");
  for (const [i, x] of [0.02, 0.3].entries()) k.add(paddle(0.24, 0.11, SILVER()), x + 0.55, 0.42 + i * 0.001, 0.12);
  k.part("s4", paddle(0.55, 0.13, SILVER()), V(0.62, 0.44, 0.16), "1", "R");
  k.part("F", paddle(0.32, 0.17, SILVER()), V(3.45, -0.3, 0.22), "4", "R"); k.part("G#", paddle(0.32, 0.17, SILVER()), V(3.82, -0.3, 0.22), "4", "R"); k.part("E", paddle(0.32, 0.17, SILVER()), V(3.45, -0.5, 0.16), "4", "R"); k.part("F#", paddle(0.32, 0.17, SILVER()), V(3.82, -0.5, 0.16), "4", "R");
  for (const x of [3.35, 3.95]) k.add(cup(0.25, SILVER()), x, 0.03, z);
  return k.done({ focus: [-3.8, 4.3, -1, 1], full: [-6.7, 6.2, -1.1, 1.1], tilt: 0.15 });
}
function sax(id: InstId): Model3D {
  const k = new Kit(), B = BRASS(), straight = id === "sax_sop", low = id === "sax_bari";
  const cone = (u: number) => 0.13 + u * 0.5;
  if (straight) k.group.add(turned([[-5.4, 0.1], [-4.6, 0.14], [4.2, 0.46], [4.9, 0.62], [5.4, 0.95], [5.45, 0.98], [5.35, 0.9]], B));
  else {
    k.group.add(sweep([V(-5.6, 0.9), V(-5.2, 1.15), V(-4.6, 1.1), V(-4.05, 0.62), V(-3.8, 0.1), V(-3.4, 0)], (u) => 0.12 + u * 0.08, BRASS(), 60));
    // Cuerpo cónico, codo y campana que sube.
    k.group.add(sweep([V(-3.4, 0), V(-1, 0), V(2, 0), V(4, 0), V(5.1, 0.25), V(5.65, 1.05), V(5.1, 1.85), V(4.2, 2.1), V(3.2, 2.35), V(2.5, 2.55)], (u) => (u < 0.86 ? 0.2 + u * 0.55 : 0.673 + Math.pow((u - 0.86) / 0.14, 2.2) * 0.62), B, 200));
    if (low) k.group.add(sweep([V(-3.6, 0.12), V(-4.3, -0.1), V(-4.6, -0.7), V(-4.1, -1.05), V(-3.6, -0.7), V(-3.5, -0.2)], () => 0.17, BRASS(), 60));
    for (const [x, y, q] of [[4.55, 2.02, 0.42]] as [number, number, number][]) k.add(cup(q, BRASS()), x, y, 0.72);
    k.add(cup(0.42, BRASS()), 5.55, 1.0, 0.66);
  }
  const mp = turned([[-0.75, 0], [-0.75, 0.05], [-0.35, 0.17], [0.15, 0.2], [0.25, 0.17]], EBONY()); mp.position.set(straight ? -5.5 : -5.72, straight ? 0 : 0.82, 0); mp.rotation.z = straight ? 0 : 0.55; k.group.add(mp);
  const zAt = (x: number) => (straight ? cone((x + 5.4) / 11) * 0.72 + 0.12 : 0.2 + ((x + 3.4) / 13.2) * 0.55 + 0.12);
  rail(k, -2.9, 3.6, 0.42, 0.3, BRASS(), 7);
  for (const [x, q] of [[-2.1, 0.19], [-0.5, 0.25], [0.35, 0.26], [1.42, 0.28], [3.1, 0.34]] as [number, number][]) k.add(cup(q, BRASS()), x, 0.02, zAt(x) - 0.05);
  const K = (id2: string, x: number, tag: string, h: "L" | "R", q: number) => k.part(id2, cup(q, BRASS(), true), V(x, 0, zAt(x)), tag, h);
  K("L1", -2.55, "1", "L", 0.2); K("L2", -1.65, "2", "L", 0.23); K("L3", -1.0, "3", "L", 0.23); K("R1", 0.95, "1", "R", 0.27); K("R2", 1.85, "2", "R", 0.28); K("R3", 2.5, "3", "R", 0.29);
  k.part("O", paddle(0.45, 0.2, BRASS()), V(-2.75, -0.62, 0.05), "P", "L", V(0, 0.05, 0));
  k.part("pD", paddle(0.42, 0.17, BRASS(), 0.5), V(-2.75, 0.62, 0.3), "1", "L"); k.part("pEb", paddle(0.42, 0.17, BRASS(), 0.5), V(-2.3, 0.72, 0.3), "1", "L"); k.part("pF", paddle(0.42, 0.17, BRASS(), 0.5), V(-1.85, 0.62, 0.3), "2", "L");
  k.part("G#", paddle(0.62, 0.17, BRASS()), V(-0.35, -0.5, 0.42), "4", "L"); k.part("C#", paddle(0.29, 0.17, BRASS()), V(-0.52, -0.71, 0.4), "4", "L"); k.part("B", paddle(0.29, 0.17, BRASS()), V(-0.19, -0.71, 0.4), "4", "L"); k.part("Bb", paddle(0.62, 0.15, BRASS()), V(-0.35, -0.91, 0.38), "4", "L");
  k.part("sBb", paddle(0.4, 0.17, BRASS()), V(0.75, 0.62, 0.35), "1", "R"); k.part("sE", paddle(0.4, 0.17, BRASS()), V(0.25, 0.62, 0.35), "1", "R"); k.part("hF#", paddle(0.17, 0.36, BRASS()), V(2.17, -0.42, 0.45), "3", "R");
  k.part("Eb", paddle(0.42, 0.2, BRASS()), V(3.05, -0.52, 0.5), "4", "R"); k.part("C", paddle(0.42, 0.2, BRASS()), V(3.05, -0.76, 0.47), "4", "R");
  if (low) k.part("a", paddle(0.4, 0.2, BRASS()), V(-2.2, -0.85, 0.05), "P", "L", V(0, 0.05, 0));
  return k.done({ focus: [-3.2, 3.6, -1.3, 1.1], full: straight ? [-6.3, 5.6, -1.2, 1.2] : [-6.5, 6.4, -1.4, 4.1], tilt: 0.12 });
}

// ---------- metales ----------
const flare = (from: number, r: number, R: number, pow = 3) => (u: number) => (u < from ? r : r + Math.pow((u - from) / (1 - from), pow) * (R - r));
function mouth(k: Kit, x: number, y: number, z: number, s = 1) { const m = turned([[-0.55, 0.05], [-0.55, 0.27], [-0.48, 0.3], [-0.35, 0.24], [-0.1, 0.12], [0.5, 0.075]], SILVER()); m.scale.setScalar(s); m.position.set(x, y, z); k.group.add(m); }
function valve(k: Kit, id: string, x: number, y0: number, y1: number, z: number, r: number, tag: string, mat: () => THREE.Material) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 32), mat()); c.position.set(x, (y0 + y1) / 2, z); k.group.add(c);
  for (const y of [y0, y1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.16, 32), mat()); cap.position.set(x, y, z); k.group.add(cap); }
  const p = new THREE.Group(), stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.6, 14), SILVER()), top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.09, 28), SILVER()), pearl = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.05, 28), MAT.pearl());
  top.position.y = 0.3; pearl.position.y = 0.36; p.add(stem, top, pearl);
  k.part(id, p, V(x, y1 + 0.34, z), tag, "R", V(0, -0.34, 0), V(0, 0.62, 0));
}
function trumpet(): Model3D {
  const k = new Kit(), t = 0.13;
  k.group.add(sweep([V(-5.2, 0.55, -0.3), V(-2, 0.55, -0.3), V(2, 0.55, -0.3), V(3.2, 0.55, -0.3), V(3.75, 0.1, -0.3), V(3.2, -0.45, -0.3), V(1.6, -0.45, -0.3), V(0.9, -0.45, -0.2)], () => t, BRASS(), 140));
  k.group.add(sweep([V(-0.9, -0.55, 0.15), V(-2.4, -0.55, 0.3), V(-3.2, -0.5, 0.35), V(-3.65, 0.05, 0.35), V(-3.2, 0.6, 0.35), V(-2, 0.62, 0.35), V(1, 0.62, 0.35), V(4, 0.62, 0.35), V(5.8, 0.62, 0.35)], flare(0.62, t, 1.15, 3.2), BRASS(), 200));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 10, 60), BRASS()); rim.rotation.y = Math.PI / 2; rim.position.set(5.8, 0.62, 0.35); k.group.add(rim);
  ["1", "2", "3"].forEach((n, i) => valve(k, `V${n}`, -0.62 + i * 0.62, -1.1, 1.0, 0, 0.26, n, BRASS));
  k.group.add(sweep([V(0.75, -0.1, 0), V(1.7, -0.1, 0.05), V(2.05, -0.3, 0.05), V(1.7, -0.75, 0.05), V(0.75, -0.75, 0)], () => 0.1, SILVER(), 50), sweep([V(-0.75, -0.2, 0.05), V(-1.4, -0.2, 0.05), V(-1.65, -0.45, 0.05), V(-1.4, -0.85, 0.05), V(-0.75, -0.85, 0)], () => 0.1, SILVER(), 50));
  k.group.add(rod(V(-2.6, 0.55, -0.3), V(-2.6, 0.62, 0.35), 0.05, BRASS()), rod(V(1.6, 0.55, -0.3), V(1.6, 0.62, 0.35), 0.05, BRASS()));
  mouth(k, -5.4, 0.55, -0.3);
  return k.done({ focus: [-3.4, 3.4, -1.3, 2.3], full: [-6.3, 6.5, -1.4, 2.3], tilt: 0.18 });
}
function horn(): Model3D {
  const k = new Kit(), coil: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) { const a = Math.PI * 0.75 - (i / 30) * Math.PI * 4.1; coil.push(V(Math.cos(a) * 1.75, Math.sin(a) * 1.75, -0.35 + (i / 30) * 0.7)); }
  k.group.add(sweep([V(-4.1, 2.2, -0.4), V(-2.9, 1.95, -0.4), V(-2, 1.6, -0.38), ...coil], (u) => 0.1 + u * 0.09, BRASS(), 260));
  k.group.add(sweep([V(-1.2, 1.35, 0.4), V(-1.95, 0.2, 0.42), V(-1.4, -1.3, 0.4), V(0.2, -1.85, 0.3), V(1.9, -1.7, 0.1), V(3.4, -1.6, 0)], flare(0.45, 0.2, 1.75, 2.8), BRASS(), 160));
  k.group.add(sweep(Array.from({ length: 13 }, (_, i) => V(Math.cos((i / 12) * Math.PI * 2) * 1.05, 0.15 + Math.sin((i / 12) * Math.PI * 2) * 0.95, 0.1)).slice(0, 12), () => 0.11, BRASS(), 100, true));
  // Cilindros y palancas: 1, 2 y 3 para los dedos; pulgar para pasar al lado de si♭.
  ["1", "2", "3"].forEach((n, i) => { const x = -0.7 + i * 0.6, c = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 30), SILVER()); c.rotation.x = Math.PI / 2; k.add(c, x, 0.35, 0.45); k.part(`V${n}`, paddle(0.3, 1.0, SILVER()), V(x - 0.1, 1.35, 0.62), n, "L", V(0, -0.05, -0.16), V(0, 0.75, 0.05)); });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 30), SILVER()); c.rotation.x = Math.PI / 2; k.add(c, 1.1, 0.35, 0.45);
  k.part("T", paddle(0.6, 0.28, SILVER(), 0.4), V(-1.5, 0.55, 0.62), "P", "L", V(0, -0.04, -0.14));
  mouth(k, -4.35, 2.25, -0.4, 0.85);
  return k.done({ focus: [-2.4, 2.4, -2.1, 2.6], full: [-5, 3.7, -3.4, 2.7], tilt: 0.1 });
}
function tuba(): Model3D {
  const k = new Kit();
  k.group.add(sweep([V(0.3, -0.2, 0.2), V(0.9, -1.4, 0.1), V(0.3, -2.9, 0), V(-0.9, -3.1, 0), V(-1.75, -2.2, 0), V(-1.75, 0, 0), V(-1.7, 1.6, 0), V(-1.6, 3.4, 0)], flare(0.3, 0.32, 1.85, 1.8), BRASS(), 200));
  k.group.add(sweep([V(-1.0, 1.6, 0.45), V(0.2, 2.2, 0.45), V(1.5, 1.7, 0.4), V(1.75, 0, 0.35), V(1.6, -1.8, 0.3), V(0.4, -2.5, 0.3), V(-0.7, -1.8, 0.35), V(-0.85, -0.6, 0.4)], (u) => 0.17 + u * 0.12, BRASS(), 160));
  k.group.add(sweep([V(-1.05, 1.6, 0.45), V(-1.9, 1.75, 0.8), V(-2.7, 1.6, 1.05)], () => 0.12, BRASS(), 40)); mouth(k, -3.1, 1.52, 1.12, 1.2);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.07, 12, 70), BRASS()); rim.rotation.x = Math.PI / 2; rim.position.set(-1.6, 3.4, 0); k.group.add(rim);
  ["1", "2", "3"].forEach((n, i) => { valve(k, `V${n}`, -0.35 + i * 0.68, -1.15, 0.65, 0.75, 0.29, n, SILVER); k.group.add(sweep([V(-0.35 + i * 0.68, -0.5, 0.8), V(-0.35 + i * 0.68, -1.5 - i * 0.2, 1.0), V(-0.1 + i * 0.68, -1.8 - i * 0.2, 1.0), V(0.05 + i * 0.68, -1.4, 0.95), V(0.0 + i * 0.68, -0.8, 0.8)], () => 0.1, SILVER(), 50)); });
  return k.done({ focus: [-2.6, 2.4, -2.4, 2.4], full: [-3.8, 2.4, -3.5, 3.7], tilt: 0.12 });
}
function trombone(): Model3D {
  const k = new Kit(), g = new THREE.Group(), step = 0.78, x0 = 0;
  // Parte fija: campana, afinación y vara interior. La exterior se mueve.
  k.group.add(sweep([V(-1.6, -0.55, 0), V(-3.4, -0.55, 0), V(-4.3, -0.4, 0), V(-4.75, 0.35, 0), V(-4.3, 1.1, 0), V(-3.2, 1.2, 0), V(-1, 1.2, 0), V(1.4, 1.2, 0), V(2.8, 1.2, 0)], flare(0.5, 0.13, 1.25, 2.8), BRASS(), 200));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 10, 60), BRASS()); rim.rotation.y = Math.PI / 2; rim.position.set(2.8, 1.2, 0); k.group.add(rim);
  k.group.add(tube(-2, 3.6, 0.085, 0.085, SILVER())); k.group.children[k.group.children.length - 1].position.y = -0.55;
  const inner = tube(-2, 3.6, 0.085, 0.085, SILVER()); inner.position.y = -1.35; k.group.add(inner, rod(V(-1.8, -0.55), V(-1.8, -1.35), 0.07, BRASS()), rod(V(-3.4, -0.55, 0), V(-3.4, 1.2, 0), 0.05, BRASS())); mouth(k, -2.2, -1.35, 0);
  const A = tube(-1.3, 4.1, 0.13, 0.13, BRASS()), B2 = tube(-1.3, 4.1, 0.13, 0.13, BRASS()); A.position.y = -0.55; B2.position.y = -1.35;
  g.add(A, B2, sweep([V(4.1, -0.55), V(4.5, -0.6), V(4.7, -0.95), V(4.5, -1.3), V(4.1, -1.35)], () => 0.13, BRASS(), 40), rod(V(-1.1, -0.55), V(-1.1, -1.35), 0.07, SILVER()));
  k.group.add(g);
  // Las siete posiciones, marcadas donde queda la mano derecha.
  for (let i = 1; i <= 7; i++) { const p = new THREE.Group(), d = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 28), new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.5 })); d.rotation.x = Math.PI / 2; p.add(d); k.part(`P${i}`, p, V(-1.1 + (i - 1) * step, -1.95, 0.1), String(i), "R", V(0, 0, 0)); }
  return k.done({ focus: [-3, 5.6, -2.4, 2.6], full: [-5, 9.6, -2.4, 2.6], tilt: 0.1, slide: { obj: g, step, x0 } });
}

// ---------- flauta de pan, armónica, láminas y arpa ----------
const WHITE = [0, 2, 4, 5, 7, 9, 11], isNat = (p: number) => WHITE.includes(p % 12);
/** Notas naturales de un registro: las alteradas van en una segunda fila, entre dos naturales. */
function layout(lo: number, hi: number, w: number) { while (!isNat(lo)) lo--; while (!isNat(hi)) hi++; let i = 0; const x = new Map<number, number>(); for (let p = lo; p <= hi; p++) { if (isNat(p)) x.set(p, i++ * w); else x.set(p, (i - 0.5) * w); } const W = (i - 1) * w; for (const [p, v] of x) x.set(p, v - W / 2); return { x, W }; }
function pan(lo: number, hi: number): Model3D {
  const k = new Kit(), w = 0.42, { x, W } = layout(lo, hi, w), len = (p: number) => 4.4 * Math.pow(2, -(p - Math.min(...x.keys())) / 17) + 0.6, bark = woodTex("#d8b06a", "#a87b3a", "#ecd09a", 2), cane = () => new THREE.MeshPhysicalMaterial({ map: bark, roughness: 0.45, clearcoat: 0.4 });
  for (const [p, px] of x) { const nat = isNat(p), L = len(p), g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, L, 24, 1, true), cane()), knot = t.material; t.position.y = -L / 2; (t.material as THREE.Material).side = THREE.DoubleSide; g.add(t); for (const y of [-0.05, -L + 0.05]) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 28), knot); n.rotation.x = Math.PI / 2; n.position.y = y; g.add(n); } k.part(`N${p}`, g, V(px, nat ? 0 : 0.55, nat ? 0 : -0.5), "", "", V(0, 0.1, 0.1), V(0, 0.45, 0.1)); }
  for (const y of [-0.75, -1.05]) k.add(new THREE.Mesh(new RoundedBoxGeometry(W + 0.6, 0.12, 0.1, 2, 0.04), new THREE.MeshStandardMaterial({ color: 0x8c1d22, roughness: 0.8 })), 0, y, 0.22);
  return k.done({ focus: [-2.4, 2.4, -3, 1.4], full: [-W / 2 - 0.5, W / 2 + 0.5, -5, 1.4], tilt: 0.3, follow: true });
}
function harmonica(): Model3D {
  const k = new Kit(), S = SILVER();
  for (const s of [1, -1]) { const c = new THREE.Mesh(new RoundedBoxGeometry(8.6, 0.6, 1.8, 5, 0.25), S); k.add(c, 0, s * 0.62, -0.75); const plate = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.06, 2), BRASS()); k.add(plate, 0, s * 0.33, -0.7); }
  k.add(new THREE.Mesh(new RoundedBoxGeometry(9.5, 0.6, 2, 3, 0.08), new THREE.MeshStandardMaterial({ map: woodTex("#7a4425", "#4a2612", "#9c6238", 2), roughness: 0.6 })), 0, 0, -0.72);
  for (let i = 0; i < 10; i++) { const g = new THREE.Group(), h = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.44, 0.06, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: 0.9 })); g.add(h); k.part(`H${i + 1}`, g, V(-3.78 + i * 0.84, 0, 0.29), String(i + 1), "", V(0, 0, 0.02), V(0, 0, 0.1)); }
  return k.done({ focus: [-4.8, 4.8, -1.6, 1.6], full: [-4.8, 4.8, -1.6, 1.6], tilt: 0.22 });
}
function bars(id: InstId, lo: number, hi: number): Model3D {
  const k = new Kit(), w = 0.52, { x, W } = layout(lo, hi, w), steel = id === "vibes" || id === "glock", min = Math.min(...x.keys());
  // Una sola textura para todas: cada lámina tiene su material (se ilumina sola), pero no su propia imagen.
  const grain = steel ? null : woodTex("#7d2f1c", "#4a170d", "#a34a2c", 4), hole = new THREE.MeshBasicMaterial({ color: 0x15110f }), pipe = metal(steel ? 0xb9bec6 : 0xc79a45, 0.3);
  const mat = () => (steel ? metal(id === "glock" ? 0xe6e9ee : 0xd6cba8, 0.25) : new THREE.MeshPhysicalMaterial({ map: grain, roughness: 0.35, clearcoat: 0.8 }));
  for (const [p, px] of x) { const nat = isNat(p), L = Math.max(1.1, 2.9 - (p - min) * 0.032), g = new THREE.Group(); g.add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.13, L, 3, 0.05), mat())); for (const z of [-L * 0.28, L * 0.28]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), hole); h.position.set(0, 0.07, z); g.add(h); }
    if (id !== "glock") { const R = Math.max(0.4, 2.2 - (p - min) * 0.04), r = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, R, 20), pipe); r.position.set(px, -R / 2 - 0.2 + (nat ? 0 : 0.25), nat ? 0.75 : -1.35); k.group.add(r); }
    k.part(`N${p}`, g, V(px, nat ? 0 : 0.28, nat ? 0.9 : -1.45), "", "", V(0, -0.05, 0), V(0, 0.25, nat ? 0.75 : 0)); }
  for (const z of [2.1, -0.15, -2.6]) k.add(new THREE.Mesh(new RoundedBoxGeometry(W + 1, 0.18, 0.12, 2, 0.04), steel ? MAT.black() : new THREE.MeshStandardMaterial({ map: woodTex("#3b2114", "#1d0f08", "#59351f", 6) })), 0, -0.2, z);
  const mallets = [0, 1].map((i) => { const g = new THREE.Group(), head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), new THREE.MeshStandardMaterial({ color: i ? 0x2f80ed : 0x27ae60, roughness: 0.8 })); g.add(head, rod(V(0, 0, 0), V(i ? 0.5 : -0.5, 0.9, 3), 0.035, MAT.plastic(0xd9c39a))); g.position.set(i ? 0.6 : -0.6, 0.9, 1); k.group.add(g); return g; });
  return k.done({ focus: [-2.9, 2.9, -1.2, 1.9], full: [-W / 2 - 0.6, W / 2 + 0.6, -1.6, 2.4], tilt: 0.62, mallets, follow: true });
}
function harp(lo: number, hi: number): Model3D {
  const k = new Kit(), wood = () => new THREE.MeshPhysicalMaterial({ map: woodTex("#a8642f", "#6b3614", "#c98a4d", 3), roughness: 0.35, clearcoat: 0.9 }), nats: number[] = []; for (let p = lo; p <= hi; p++) if (isNat(p)) nats.push(p);
  const n = nats.length, w = 0.22, W = (n - 1) * w, X = (i: number) => -W / 2 + i * w, foot = (i: number) => -3.6 + (i / (n - 1)) * 3.4, top = (i: number) => { const u = i / (n - 1); return 3.4 - 1.5 * Math.sin(u * Math.PI * 0.9) + u * 0.9; };
  // Graves a la izquierda, junto a la columna.
  nats.forEach((p, i) => { const pc = p % 12, col = pc === 0 ? 0xd8262f : pc === 5 ? 0x2b3a8c : 0xf1ead8, g = new THREE.Group(), L = top(i) - foot(i), s = new THREE.Mesh(new THREE.CylinderGeometry(0.03 - i * 0.0004, 0.03 - i * 0.0004, L, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })); g.add(s); k.part(`N${p}`, g, V(X(i), (top(i) + foot(i)) / 2, 0), "", "", V(0.05, 0, 0.08), V(0, 0, 0.15)); });
  k.group.add(sweep(Array.from({ length: 9 }, (_, j) => { const i = (j / 8) * (n - 1); return V(X(i), top(i) + 0.22, -0.02); }), () => 0.24, wood(), 90));
  k.group.add(sweep([V(X(0) - 0.35, foot(0) - 0.3), V(X(n - 1) + 0.35, foot(n - 1) - 0.25)], (u) => 0.55 - u * 0.25, wood(), 30));
  k.group.add(sweep([V(X(0) - 0.45, foot(0) - 0.5), V(X(0) - 0.45, 3.9)], () => 0.2, wood(), 30));
  k.add(new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.4, 1.5, 3, 0.1), wood()), X(0) - 0.2, foot(0) - 0.8, 0);
  return k.done({ focus: [-2.3, 2.3, -3, 2.4], full: [X(0) - 1, X(n - 1) + 0.7, -4.8, 4.4], tilt: 0.05, follow: true });
}

/** Arma el modelo; `lo`–`hi` es el registro que usa la pista (para láminas, arpa y flauta de pan). */
export function buildInstrument(id: InstId, lo = 60, hi = 72): Model3D | null {
  const wide = (min: number, a: number, z: number): [number, number] => { let l = Math.max(a, Math.floor(lo / 12) * 12), h = Math.min(z, Math.ceil((hi + 1) / 12) * 12); while (h - l < min && (l > a || h < z)) { if (l > a) l = Math.max(a, l - 12); if (h - l < min && h < z) h = Math.min(z, h + 12); } return [l, h]; };
  if (id === "flute" || id === "piccolo") return flute(id === "piccolo");
  if (id === "recorder") return recorder(); if (id === "clarinet") return clarinet();
  if (id.startsWith("sax")) return sax(id);
  if (id === "trumpet") return trumpet(); if (id === "horn") return horn(); if (id === "tuba") return tuba(); if (id === "trombone") return trombone();
  if (id === "harmonica") return harmonica(); if (id === "panflute") return pan(...wide(24, 48, 96));
  if (id === "marimba") return bars(id, ...wide(36, 36, 96)); if (id === "vibes") return bars(id, 53, 89); if (id === "xylophone") return bars(id, 65, 108); if (id === "glock") return bars(id, 79, 108);
  if (id === "harp") return harp(...wide(36, 24, 103));
  return null;
}
