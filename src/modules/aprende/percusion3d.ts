// Percusión de mano en 3D: congas, bongós, timbales, güiro, maracas, claves… Se arma solo con lo que usa la pista.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MAT, drumShell, stand, woodTex } from "./models";
import { sweep } from "./vientos";

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const wood = (a: string, b: string, c: string, s = 3) => new THREE.MeshPhysicalMaterial({ map: woodTex(a, b, c, s), roughness: 0.35, clearcoat: 0.8 });
export interface HandPiece { id: string; name: string; /** Ancho que ocupa en la escena. */ w: number; /** Altura a la que va su centro. */ y: number; make: () => THREE.Object3D; legs?: number }

function barrel(r: number, h: number, c: [string, string, string]) {
  const g = new THREE.Group(), pts = [[r * 0.62, 0], [r * 0.84, h * 0.3], [r * 1.12, h * 0.68], [r * 1.02, h * 0.93], [r * 0.98, h]].map(([a, b]) => new THREE.Vector2(a, b - h / 2));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(30), 48), wood(...c)));
  const head = new THREE.Mesh(new THREE.CircleGeometry(r * 0.99, 48), new THREE.MeshStandardMaterial({ color: 0xeadfc6, roughness: 0.85 })); head.rotation.x = -Math.PI / 2; head.position.y = h / 2 + 0.02; g.add(head);
  for (const [y, q] of [[h / 2 + 0.02, 1.0], [h / 2 - 0.16, 1.05]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * q, 0.035, 10, 56), MAT.chrome()); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), MAT.chrome()); l.position.set(Math.cos(a) * r * 1.12, h / 2 - 0.25, Math.sin(a) * r * 1.12); g.add(l); }
  return g;
}
const RED: [string, string, string] = ["#8e2418", "#5a120b", "#b84a32"], OAK: [string, string, string] = ["#c98a45", "#8c5522", "#e6b678"];
function shaker(n: number, stick: boolean) { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const o = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), wood(...OAK, 5)); b.scale.y = 1.25; o.add(b); if (stick) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.9, 12), wood("#5a3018", "#2c1408", "#7a4a28")); s.position.y = -0.75; o.add(s); } o.position.x = (i - (n - 1) / 2) * 0.75; o.rotation.z = (i ? -1 : 1) * 0.25; g.add(o); } return g; }
function bell(s: number) { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.34 * s, 0.9 * s, 4, 1, true), new THREE.MeshStandardMaterial({ color: 0x33363d, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide })); b.scale.z = 0.6; b.rotation.set(Math.PI / 2, Math.PI / 4, 0); g.add(b); return g; }
export const HAND: HandPiece[] = [
  { id: "bongoA", name: "Bongó macho", w: 1.05, y: 2.0, make: () => barrel(0.4, 0.7, RED), legs: 1.6 }, { id: "bongoG", name: "Bongó hembra", w: 1.2, y: 2.0, make: () => barrel(0.5, 0.75, RED), legs: 1.6 },
  { id: "conga", name: "Conga", w: 1.45, y: 1.35, make: () => barrel(0.58, 2.5, OAK) }, { id: "tumba", name: "Tumbadora", w: 1.6, y: 1.35, make: () => barrel(0.68, 2.5, OAK) },
  { id: "timbalA", name: "Timbal alto", w: 1.4, y: 2.1, make: () => drumShell(0.62, 0.55, 0xc7a14d), legs: 1.8 }, { id: "timbalB", name: "Timbal bajo", w: 1.5, y: 2.1, make: () => drumShell(0.68, 0.6, 0xc7a14d), legs: 1.8 },
  { id: "bell", name: "Cencerro", w: 1.0, y: 2.5, make: () => bell(1), legs: 2.3 }, { id: "agogo", name: "Agogó", w: 1.1, y: 2.4, make: () => { const g = new THREE.Group(), a = bell(0.75), b = bell(0.95); a.position.x = -0.28; b.position.x = 0.32; g.add(a, b); return g; }, legs: 2.2 },
  { id: "guiro", name: "Güiro", w: 1.7, y: 1.9, make: () => { const g = new THREE.Group(), m = sweep([V(-0.8, 0), V(-0.4, 0.02), V(0.2, 0), V(0.75, 0.1)], (u) => 0.12 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.12)), wood("#a9743a", "#6d431a", "#d09a58", 4), 60); g.add(m); for (let i = 0; i < 12; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.014, 6, 24, Math.PI), MAT.black()); r.rotation.y = Math.PI / 2; r.position.set(-0.5 + i * 0.075, 0.03, 0.02); g.add(r); } return g; } },
  { id: "maracas", name: "Maracas", w: 1.5, y: 2.0, make: () => shaker(2, true) }, { id: "claves", name: "Claves", w: 1.3, y: 1.9, make: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.95, 6, 18), wood("#6d2a14", "#3c1207", "#96452a")); c.rotation.z = Math.PI / 2 + s * 0.45; c.position.set(0, s * 0.12, s * 0.12); g.add(c); } return g; } },
  { id: "cabasa", name: "Cabasa", w: 1.0, y: 1.9, make: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.4, 40), MAT.chrome()), s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 12), wood(...OAK)); s.position.y = -0.55; g.add(c, s); return g; } },
  { id: "shaker", name: "Shaker", w: 1.1, y: 1.9, make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 30), MAT.chrome()); m.rotation.z = 1.2; const g = new THREE.Group(); g.add(m); return g; } },
  { id: "cast", name: "Castañuelas", w: 1.0, y: 1.9, make: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), wood("#4a2212", "#241007", "#6c3820")); m.rotation.x = s * 1.2; m.position.z = s * 0.1; g.add(m); } return g; } },
  { id: "pandero", name: "Pandero", w: 1.3, y: 2.0, make: () => { const g = new THREE.Group(), r = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 12, 56), wood(...OAK)); g.add(r); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, d = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), MAT.chrome()); d.rotation.x = Math.PI / 2; d.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.06); g.add(d); } return g; } },
  { id: "tri", name: "Triángulo", w: 1.2, y: 2.2, make: () => { const g = new THREE.Group(); g.add(sweep([V(0.4, -0.35), V(-0.5, -0.35), V(-0.46, -0.3), V(0, 0.5), V(0.05, 0.5), V(0.52, -0.3)], () => 0.035, MAT.chrome(), 90)); return g; } },
  { id: "wood", name: "Woodblock", w: 1.2, y: 1.9, make: () => { const g = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.4, 0.5, 3, 0.06), wood("#a65a2c", "#6b3414", "#cf8550")), s = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.02), MAT.black()); s.position.set(0, 0.03, 0.25); g.add(b, s); return g; }, legs: 1.7 },
  { id: "cuica", name: "Cuíca", w: 1.2, y: 1.8, make: () => drumShell(0.42, 0.8, 0xbfc5cc) }, { id: "vibraslap", name: "Vibraslap", w: 1.3, y: 2.0, make: () => { const g = new THREE.Group(); g.add(sweep([V(-0.45, -0.1), V(-0.4, 0.45), V(0.3, 0.5), V(0.45, 0)], () => 0.03, MAT.chrome(), 50)); const a = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), wood(...OAK)), b = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.28, 0.3, 3, 0.04), wood(...RED)); a.position.set(-0.45, -0.15, 0); b.position.set(0.45, -0.1, 0); g.add(a, b); return g; } },
  { id: "snare", name: "Caja", w: 1.45, y: 1.6, make: () => drumShell(0.62, 0.32, 0xe8e4da), legs: 1.4 }, { id: "kick", name: "Bombo", w: 2.1, y: 1.05, make: () => { const g = new THREE.Group(), d = drumShell(0.95, 0.9, 0x7d1018); d.rotation.x = Math.PI / 2; g.add(d); return g; } }, { id: "otro", name: "Otros", w: 1.2, y: 1.6, make: () => drumShell(0.5, 0.5, 0x44617d), legs: 1.3 },
];
const GM: Record<number, string> = { 35: "kick", 36: "kick", 37: "snare", 38: "snare", 40: "snare", 54: "pandero", 56: "bell", 58: "vibraslap", 60: "bongoA", 61: "bongoG", 62: "conga", 63: "conga", 64: "tumba", 65: "timbalA", 66: "timbalB", 67: "agogo", 68: "agogo", 69: "cabasa", 70: "maracas", 73: "guiro", 74: "guiro", 75: "claves", 76: "wood", 77: "wood", 78: "cuica", 79: "cuica", 80: "tri", 81: "tri", 82: "shaker", 85: "cast" };
export const handPiece = (m: number) => GM[m] ?? "otro";
/** ¿La pista es de percusión de mano? (más de la mitad de sus golpes, o de sus piezas si está vacía) */
export function isHandPerc(midis: number[]) { return midis.length > 0 && midis.filter((m) => m === 54 || m === 56 || m === 58 || (m >= 60 && m <= 87)).length / midis.length > 0.5; }
/** Cómo se da cada golpe, para decirlo con palabras. */
export const STROKE: Record<number, string> = { 60: "bongó agudo, con los dedos en la orilla", 61: "bongó grave, abierto", 62: "conga apagada (slap tapado)", 63: "conga abierta", 64: "tumbadora abierta", 65: "timbal agudo", 66: "timbal grave", 56: "cencerro", 73: "güiro corto", 74: "güiro largo", 70: "maracas", 75: "claves", 69: "cabasa", 82: "shaker", 85: "castañuelas", 54: "pandero", 81: "triángulo abierto", 80: "triángulo apagado", 67: "agogó agudo", 68: "agogó grave", 76: "woodblock agudo", 77: "woodblock grave", 78: "cuíca apagada", 79: "cuíca abierta", 58: "vibraslap" };

/** Coloca las piezas en arco. Devuelve su grupo y dónde quedó cada una. */
export function layoutHand(ids: string[]): { group: THREE.Group; items: { p: HandPiece; obj: THREE.Object3D; at: THREE.Vector3 }[]; W: number } {
  const list = HAND.filter((p) => ids.includes(p.id)), group = new THREE.Group();
  // Muchas piezas: dos filas (las altas atrás).
  const back = list.length > 6 ? list.filter((p) => p.legs || p.y >= 1.9).slice(0, Math.floor(list.length / 2)) : [], front = list.filter((p) => !back.includes(p));
  const items: { p: HandPiece; obj: THREE.Object3D; at: THREE.Vector3 }[] = []; let W = 3;
  for (const [row, z, up] of [[front, 0.5, 0], [back, -1.5, 1.35]] as [HandPiece[], number, number][]) {
    const w = row.reduce((s, p) => s + p.w + 0.25, 0); W = Math.max(W, w); let x = -w / 2;
    for (const p of row) { x += p.w / 2 + 0.125; const at = V(x, p.y + up, z), obj = p.make(); obj.position.copy(at); group.add(obj); if (p.legs) group.add(stand(x, z, p.legs + up)); items.push({ p, obj, at }); x += p.w / 2 + 0.125; }
  }
  const rug = new THREE.Mesh(new THREE.CircleGeometry(W * 0.62 + 0.8, 64), new THREE.MeshStandardMaterial({ color: 0x3a2320, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.scale.y = 0.6; group.add(rug);
  return { group, items, W };
}
