// Utilería para armar modelos con muchas piezas chicas (tornillos, tensores, polos) sin que cada una cueste un dibujo:
// todo lo que comparte material se junta en una sola malla.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export type P = [number, number];
type V3 = [number, number, number];
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export class Lote {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k); g.clearGroups();
    g.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...s))); const l = this.by.get(mat); if (l) l.push(g); else this.by.set(mat, [g]); return this;
  }
  /** Tubo recto entre dos puntos. */
  rod(a: V3, b: V3, r: number, mat: THREE.Material, r2 = r, seg = 10) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), g = new THREE.CylinderGeometry(r2, r, len, seg); g.applyQuaternion(Q.setFromUnitVectors(UP, d.normalize())); const m = A.addScaledVector(d, len / 2); return this.add(g, mat, [m.x, m.y, m.z]);
  }
  box(w: number, h: number, d: number, mat: THREE.Material, p: V3, r: V3 = [0, 0, 0], round = 0.03) { return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.01, h / 2.01, d / 2.01)), mat, p, r); }
  cyl(r: number, h: number, mat: THREE.Material, p: V3, rot: V3 = [0, 0, 0], r2 = r, seg = 20) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), mat, p, rot); }
  /** Junta lo agregado y lo pone en `g`. */
  done(g: THREE.Group) { for (const [m, l] of this.by) { const geo = l.length > 1 ? mergeGeometries(l) : l[0]; if (geo) g.add(new THREE.Mesh(geo, m)); if (l.length > 1) l.forEach((x) => x.dispose()); } this.by.clear(); return g; }
}
/** Torno. El perfil se voltea si hace falta, para que las caras miren hacia afuera. */
export const lathe = (p: P[], seg = 48) => { const area = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), pts = area < -1e-9 && p.length > 3 ? p.slice().reverse() : p; return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y)), seg); };
/** Curva cerrada y suave por los puntos. */
export function curva(pts: P[], n = 180): THREE.Vector2[] { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).concat([pts[0]]).map(([a, b]) => new THREE.Vector2(a, b))); const l = s.getSpacedPoints(n); l.pop(); return l; }
/** Distancia de un punto a la orilla. */
export function orilla(edge: THREE.Vector2[], x: number, y: number) { let best = Infinity; for (let i = 0, n = edge.length; i < n; i++) { const a = edge[i], b = edge[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))), ex = a.x + dx * t - x, ey = a.y + dy * t - y, d = ex * ex + ey * ey; if (d < best) best = d; } return Math.sqrt(best); }
/** Puntos metidos `d` desde la orilla, repartidos cada `paso` (tornillos del golpeador). */
export function metidos(pts: P[], d: number, count: number): P[] {
  const e = curva(pts, 240), n = e.length, area = e.reduce((s, a, i) => { const b = e[(i + 1) % n]; return s + a.x * b.y - b.x * a.y; }, 0), k = area > 0 ? 1 : -1;
  return Array.from({ length: count }, (_, i) => { const j = Math.round((i / count) * n) % n, a = e[(j + n - 2) % n], b = e[(j + 2) % n], t = new THREE.Vector2().subVectors(b, a).normalize(); return [e[j].x - t.y * d * k, e[j].y + t.x * d * k] as P; });
}
