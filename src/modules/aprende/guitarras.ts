// Guitarras y bajo eléctricos: siluetas propias, tapa curva o con la orilla redondeada, micrófonos, puentes, perillas y clavijeros.
// Las proporciones y las piezas siguen cómo se construyen de verdad; no se copia el clavijero ni el logotipo de ninguna marca.
import * as THREE from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import { curva, lathe, Lote, metidos, orilla, type P } from "./piezas";
import { carey, DEF, tapa, type Acabado } from "./acabados";
import { MAT, outline, woodTex, type BodyInfo, type GuitarModel } from "./models";
export type Solida = "electric" | "single" | "twin" | "bass";
export const isSolida = (m: string): m is Solida => m === "electric" || m === "single" || m === "twin" || m === "bass";
export const ACABADO_DE: Record<Solida, Acabado> = { electric: "sunburst", single: "miel", twin: "cereza", bass: "sunburst" };

// Contornos: u a lo largo del mástil hacia el cuerpo, v a lo ancho (positivo = lado de las graves).
export const FORMA: Record<Solida, P[]> = {
  electric: [[1.78, 0.7], [1.62, 1.0], [1.0, 1.2], [0.3, 1.36], [-0.4, 1.62], [-0.8, 1.98], [-0.6, 2.36], [0.1, 2.66], [1.1, 2.72], [2.2, 2.46], [3.2, 2.3], [4.2, 2.42], [5.6, 2.84], [6.9, 2.72], [7.85, 1.75], [8.1, 0.3], [7.9, -1.2], [7.1, -2.45], [5.7, -2.95], [4.2, -2.5], [3.35, -2.28], [2.75, -2.38], [2.1, -2.62], [1.5, -2.6], [1.16, -2.34], [1.2, -2.02], [1.6, -1.7], [2.02, -1.4], [2.1, -1.04], [1.78, -0.7]],
  single: [[1.2, 0.62], [0.72, 0.98], [0.34, 1.6], [0.5, 2.26], [1.2, 2.68], [2.15, 2.66], [3.2, 2.3], [4.15, 2.2], [5.2, 2.62], [6.35, 3.12], [7.55, 2.84], [8.35, 1.7], [8.6, 0], [8.35, -1.7], [7.55, -2.84], [6.35, -3.12], [5.2, -2.62], [4.2, -2.14], [3.35, -2.2], [2.55, -2.5], [1.85, -2.64], [1.3, -2.48], [1.22, -2.16], [1.62, -1.92], [2.12, -1.58], [2.34, -1.1], [2.1, -0.66]],
  twin: [[1.72, 0.7], [1.58, 1.02], [1.0, 1.24], [0.35, 1.44], [-0.3, 1.78], [-0.72, 2.22], [-0.42, 2.5], [0.4, 2.56], [1.5, 2.32], [2.6, 2.14], [3.9, 2.42], [5.4, 2.92], [6.8, 2.82], [7.8, 1.9], [8.15, 0.4], [7.98, -1.15], [7.2, -2.5], [5.75, -3.0], [4.2, -2.52], [3.2, -2.16], [2.4, -2.3], [1.6, -2.52], [1.05, -2.44], [0.86, -2.16], [1.08, -1.84], [1.5, -1.52], [1.92, -1.26], [1.98, -0.98], [1.72, -0.7]],
  bass: [[1.9, 0.8], [1.72, 1.08], [0.9, 1.26], [-0.1, 1.4], [-1.1, 1.62], [-1.75, 1.95], [-1.65, 2.35], [-0.8, 2.7], [0.4, 2.86], [1.9, 2.62], [3.1, 2.42], [4.4, 2.58], [5.9, 3.04], [7.5, 2.92], [8.6, 1.95], [8.95, 0.4], [8.75, -1.2], [7.9, -2.6], [6.4, -3.2], [4.7, -2.8], [3.4, -2.46], [2.3, -2.62], [1.0, -2.86], [0.0, -2.78], [-0.5, -2.42], [-0.42, -2.0], [0.3, -1.62], [1.1, -1.38], [1.72, -1.08], [1.9, -0.8]],
};
export const GOLPE: Partial<Record<Solida, P[]>> = {
  electric: [[2.0, 0.66], [1.86, 1.16], [1.2, 1.38], [0.5, 1.56], [0.1, 1.85], [0.4, 2.16], [1.4, 2.2], [2.7, 1.88], [4.3, 1.75], [5.5, 1.1], [6.2, 0.2], [7.3, -0.6], [7.45, -1.5], [6.7, -2.2], [5.4, -2.45], [4.2, -2.2], [3.3, -1.98], [2.5, -2.14], [1.9, -2.32], [1.62, -2.12], [1.86, -1.8], [2.26, -1.46], [2.32, -1.08], [2.0, -0.66]],
  twin: [[1.95, 0.66], [1.8, 1.16], [1.1, 1.46], [0.55, 1.85], [1.4, 1.94], [2.6, 1.78], [3.7, 1.85], [4.15, 1.6], [4.0, 0.9], [4.25, 0], [4.05, -0.9], [4.25, -1.65], [3.7, -1.9], [3.0, -1.86], [2.3, -1.98], [1.7, -1.9], [1.86, -1.6], [2.16, -1.28], [2.2, -0.98], [1.95, -0.66]],
  bass: [[2.1, 0.76], [1.95, 1.24], [1.1, 1.46], [0.0, 1.66], [-0.3, 1.95], [0.2, 2.26], [1.4, 2.3], [3.0, 1.9], [4.7, 1.55], [5.5, 0.85], [5.7, 0], [6.3, -0.75], [7.6, -1.1], [8.05, -1.75], [7.3, -2.4], [5.9, -2.6], [4.4, -2.45], [2.9, -2.15], [1.6, -2.36], [0.5, -2.46], [0.2, -2.1], [0.9, -1.7], [1.95, -1.26], [2.1, -0.76]],
};
const CROMO = () => MAT.chrome(), NEGRO = () => new THREE.MeshPhysicalMaterial({ color: 0x101114, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
/** Barra con las puntas redondas (micrófono sencillo, bobinas). */
function pastilla(len: number, wide: number, h: number, bevel = 0.03) { const s = new THREE.Shape(), r = wide / 2, a = len / 2 - r; s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false); s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 14 }); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2); return g; }
const plana = (pts: P[], depth: number, bevel = 0, offset = 0) => new THREE.ExtrudeGeometry(outline(pts), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: offset, bevelSegments: 2, curveSegments: 12 });
/** Perilla de plástico con estrías y tapa. */
function perilla(L: Lote, x: number, y: number, z: number, body: THREE.Material, cap: THREE.Material, r = 0.24) { L.add(lathe([[0, 0.3], [r * 0.72, 0.3], [r * 0.8, 0.27], [r * 0.86, 0.06], [r * 1.12, 0.02], [r * 1.14, 0], [0, 0]], 30), body, [x, y, z]); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; L.box(0.018, 0.2, 0.03, body, [x + Math.cos(a) * r * 0.84, y + 0.16, z + Math.sin(a) * r * 0.84], [0, -a, 0], 0.006); } L.cyl(r * 0.6, 0.012, cap, [x, y + 0.302, z]); }
/** Perilla de metal moleteada (bajo). */
function moleta(L: Lote, x: number, y: number, z: number, m: THREE.Material, r = 0.23) { L.add(lathe([[0, 0.34], [r * 0.78, 0.34], [r * 0.9, 0.3], [r * 0.92, 0], [0, 0]], 28), m, [x, y, z]); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; L.box(0.02, 0.24, 0.026, m, [x + Math.cos(a) * r * 0.9, y + 0.14, z + Math.sin(a) * r * 0.9], [0, -a, 0], 0.006); } }
const tornillo = (L: Lote, x: number, y: number, z: number, m: THREE.Material, dark: THREE.Material, r = 0.05) => { L.add(lathe([[0, r * 0.5], [r * 0.7, r * 0.36], [r, 0], [0, 0]], 12), m, [x, y, z]); L.box(r * 1.3, 0.006, r * 0.28, dark, [x, y + r * 0.47, z], [0, x * 7, 0], 0.002); };

export function cuerpoSolido(model: Solida, x0: number, bridgeX: number, stringZ: number[], p0: number, p1: number, flip: boolean, a: Acabado = ACABADO_DE[model]): BodyInfo {
  const g = new THREE.Group(), L = new Lote(), F = (pp: P[]): P[] => (flip ? pp.map(([u, v]) => [u, -v] as P) : pp), Z = (v: number) => (flip ? v : -v), D = DEF[a], pts = F(FORMA[model]), arched = model === "single", topY = -0.2, thick = model === "twin" ? 0.62 : 0.82, carve = arched ? 0.26 : 0, r = arched ? 0.05 : model === "twin" ? 0.1 : 0.19;
  const paint = tapa(pts, a, model.length), lac = { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.045 }, top = new THREE.MeshPhysicalMaterial({ map: paint, ...lac }), side = new THREE.MeshPhysicalMaterial({ color: D.side, ...lac });
  // Cuerpo con la orilla redondeada. En la de tapa curva, esta es la caoba y la tapa va encima.
  const geo = new THREE.ExtrudeGeometry(outline(pts), { depth: thick - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 6, curveSegments: 18 }), body = new THREE.Mesh(geo, [arched ? side : top, side]); body.rotation.x = -Math.PI / 2; body.position.set(x0, topY - carve - thick + r, 0); g.add(body);
  if (arched) {
    // Tapa tallada: sube desde la orilla y se aplana en el centro.
    const edge = curva(pts, 150), flat = new TessellateModifier(0.34, 7).modify(new THREE.ShapeGeometry(outline(pts), 10)), pos = flat.attributes.position; for (let i = 0; i < pos.count; i++) { const t = Math.min(1, Math.max(0, orilla(edge, pos.getX(i), pos.getY(i)) / 1.75)); pos.setZ(i, carve * (t * t * (3 - 2 * t))); }
    const alt = (x: number, y: number) => { const t = Math.min(1, orilla(edge, x, y) / 1.75); return carve * (t * t * (3 - 2 * t)); }, nor = flat.attributes.normal, N = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), e = 0.12; N.set(alt(x - e, y) - alt(x + e, y), alt(x, y - e) - alt(x, y + e), 2 * e).normalize(); nor.setXYZ(i, N.x, N.y, N.z); }
    const m = new THREE.Mesh(flat, top); m.rotation.x = -Math.PI / 2; m.position.set(x0, topY - carve + 0.012, 0); g.add(m);
    const ring = new THREE.CatmullRomCurve3(edge.filter((_, i) => i % 2 === 0).map((p) => new THREE.Vector3(p.x, 0, -p.y)), true); L.add(new THREE.TubeGeometry(ring, 220, 0.032, 6, true), MAT.plastic(0xd9c48f), [x0, topY - carve - 0.01, 0]);
  }
  const cr = CROMO(), ni = MAT.nickel(), bk = NEGRO(), dark = MAT.plastic(0x0a0a0c), cream = new THREE.MeshPhysicalMaterial({ color: 0xefe3c4, roughness: 0.4, clearcoat: 0.5 }), zs = stringZ, mid = (zs[0] + zs[zs.length - 1]) / 2, span = Math.abs(zs[0] - zs[zs.length - 1]), n = zs.length;
  const gp = GOLPE[model], hard = topY + 0.004; let deck = hard;
  if (gp) {
    const pp = F(gp), kind = D.guard, white = MAT.plastic(kind === "blanco" ? 0x1a1a1c : 0xefeade), face = kind === "carey" ? new THREE.MeshPhysicalMaterial({ map: carey(), roughness: 0.22, clearcoat: 1 }) : new THREE.MeshPhysicalMaterial({ color: kind === "negro" ? 0x0d0e10 : 0xf2eee2, roughness: 0.32, clearcoat: 0.8 });
    // Tres capas: la de abajo, clara, se asoma en la orilla biselada.
    L.add(plana(pp, 0.018), white, [x0, hard, 0], [-Math.PI / 2, 0, 0]); L.add(plana(pp, 0.022, 0.012, -0.035), face, [x0, hard + 0.018, 0], [-Math.PI / 2, 0, 0]); deck = hard + 0.052; for (const [u, v] of metidos(pp, 0.13, model === "twin" ? 9 : 11)) tornillo(L, x0 + u, deck, -v, ni, dark, 0.042);
  }
  if (model === "electric") {
    [p0, (p0 + p1) / 2, p1].forEach((x, i) => { const tilt = i === 2 ? 0.14 : 0; L.add(pastilla(span + 0.62, 0.42, 0.13), kindLight(D) ? bk : cream, [x, deck, mid], [0, tilt * (flip ? 1 : -1), 0]); for (const z of zs) L.cyl(0.05, 0.03, ni, [x + (z - mid) * Math.tan(tilt) * (flip ? 1 : -1), deck + 0.165, z]); });
    // Puente flotante: placa, seis tornillos, selletas dobladas con su resorte y la palanca.
    const bx = bridgeX; L.box(0.95, 0.06, span + 0.7, cr, [bx + 0.22, deck + 0.02, mid], [0, 0, 0], 0.02); for (let i = 0; i < 6; i++) tornillo(L, bx - 0.18, deck + 0.05, mid + (i / 5 - 0.5) * (span + 0.45), ni, dark, 0.055); for (const z of zs) { L.box(0.42, 0.045, 0.17, ni, [bx + 0.22, deck + 0.13, z], [0, 0, -0.12], 0.015); L.box(0.06, 0.12, 0.17, ni, [bx + 0.02, deck + 0.12, z], [0, 0, 0], 0.02); L.rod([bx + 0.42, deck + 0.12, z], [bx + 0.66, deck + 0.12, z], 0.028, ni); }
    const s = -Math.sign(zs[0] - mid) || 1, az = mid + s * (span / 2 + 0.22); L.cyl(0.07, 0.1, cr, [bx + 0.2, deck + 0.09, az]); const arm = new THREE.CatmullRomCurve3([[0.2, 0.12, 0], [0.24, 0.42, 0.06], [-0.2, 0.56, 0.4], [-1.5, 0.6, 1.05], [-2.1, 0.58, 1.3]].map(([x, y, z]) => new THREE.Vector3(bx + x, deck + y, az + s * z))); L.add(new THREE.TubeGeometry(arm, 40, 0.035, 8), cr); L.add(new THREE.CapsuleGeometry(0.065, 0.22, 6, 12), cream, [bx - 2.12, deck + 0.58, az + s * 1.31], [0, -s * 0.38, Math.PI / 2]);
    for (const [u, v] of [[5.55, -1.42], [6.2, -1.82], [6.85, -1.98]] as P[]) perilla(L, x0 + u, deck, Z(v), kindLight(D) ? bk : cream, ni, 0.23);
    // Selector de cinco posiciones y entrada de cable.
    L.box(0.62, 0.012, 0.07, dark, [x0 + 4.72, deck, Z(-1.62)], [0, Z(1) * 0.42, 0], 0.004); L.rod([x0 + 4.78, deck, Z(-1.64)], [x0 + 4.86, deck + 0.26, Z(-1.66)], 0.028, cr); L.add(new THREE.CapsuleGeometry(0.06, 0.1, 4, 10), cream, [x0 + 4.87, deck + 0.28, Z(-1.66)]); L.add(pastilla(0.95, 0.42, 0.03), cr, [x0 + 7.62, hard - 0.03, Z(-1.42)], [0, Z(1) * 0.9, 0]); L.cyl(0.11, 0.05, dark, [x0 + 7.62, hard + 0.01, Z(-1.42)]);
  } else if (model === "single" || model === "twin") {
    // Dos humbuckers con tapa de níquel y su marco.
    const y = model === "single" ? hard : deck; for (const x of [p0 + 0.1, p1]) { L.box(0.98, 0.1, span + 1.0, model === "single" ? cream : bk, [x, y + 0.04, mid], [0, 0, 0], 0.05); L.box(0.74, 0.16, span + 0.74, ni, [x, y + 0.12, mid], [0, 0, 0], 0.05); for (const z of zs) { L.cyl(0.05, 0.02, cr, [x - 0.17, y + 0.205, z]); L.box(0.075, 0.004, 0.014, dark, [x - 0.17, y + 0.217, z], [0, z * 5, 0], 0.002); } for (const s of [-1, 1]) tornillo(L, x, y + 0.09, mid + s * (span / 2 + 0.43), ni, dark, 0.05); }
    // Puente de selletas sobre dos postes y barra aparte: la cuerda sigue hasta la barra.
    const bx = bridgeX, ty = hard; L.box(0.24, 0.13, span + 0.62, ni, [bx, ty + 0.1, mid], [0, 0, 0], 0.05); for (const s of [-1, 1]) { L.cyl(0.13, 0.06, ni, [bx, ty + 0.03, mid + s * (span / 2 + 0.28)]); L.cyl(0.07, 0.18, cr, [bx, ty + 0.11, mid + s * (span / 2 + 0.28)]); } for (const z of zs) L.box(0.15, 0.09, 0.12, cr, [bx, ty + 0.18, z], [0, 0, 0], 0.03);
    const tx = bx + 0.95; L.add(new THREE.CapsuleGeometry(0.13, span + 0.55, 8, 16), ni, [tx, ty + 0.12, mid], [Math.PI / 2, 0, 0], [1.25, 1, 0.8]); for (const s of [-1, 1]) L.cyl(0.13, 0.26, cr, [tx, ty + 0.12, mid + s * (span / 2 + 0.34)], [0, 0, 0], 0.13); zs.forEach((z, k) => L.rod([bx + 0.02, 0.07, z], [tx, ty + 0.2, z], 0.012 + (n - 1 - k) * 0.0036, ni, undefined, 8));
    const cap = MAT.plastic(0xc9a24a), amber = new THREE.MeshPhysicalMaterial({ color: 0xb87a1e, roughness: 0.22, clearcoat: 1 }); for (const [u, v] of (model === "single" ? [[5.55, -2.02], [6.55, -2.25], [6.2, -1.3], [7.15, -1.5]] : [[5.5, -1.9], [6.35, -2.12], [6.15, -1.15], [7.0, -1.35]]) as P[]) perilla(L, x0 + u, hard - (model === "single" ? 0.07 : 0.02), Z(v), model === "single" ? amber : bk, model === "single" ? cap : ni, 0.27);
    if (model === "single") { L.cyl(0.24, 0.02, cream, [x0 + 1.35, hard - 0.03, Z(1.75)]); L.rod([x0 + 1.35, hard, Z(1.75)], [x0 + 1.28, hard + 0.28, Z(1.78)], 0.03, cr); L.add(new THREE.SphereGeometry(0.075, 14, 10), cream, [x0 + 1.27, hard + 0.32, Z(1.785)]); const pg = F([[2.55, -0.98], [2.9, -1.5], [3.7, -1.72], [4.7, -1.62], [5.1, -1.2], [4.9, -0.92], [3.6, -0.9]]); L.add(plana(pg, 0.03, 0.01), cream, [x0, hard + 0.08, 0], [-Math.PI / 2, 0, 0]); }
    else L.cyl(0.12, 0.05, cr, [x0 + 7.45, hard, Z(-0.7)]);
  } else {
    // Micrófono partido: cada mitad toma dos cuerdas (en 5 o 6 cuerdas, tres y dos o tres y tres), con dos polos por cuerda.
    const cut = Math.ceil(n / 2), x = (p0 + p1) / 2 + 0.15; for (const [part, dx] of [[zs.slice(0, cut), -0.3], [zs.slice(cut), 0.3]] as [number[], number][]) { const c = (part[0] + part[part.length - 1]) / 2, w = Math.abs(part[0] - part[part.length - 1]) + span / (n - 1); L.box(0.56, 0.2, w + 0.06, bk, [x + dx, deck + 0.09, c], [0, 0, 0], 0.07); for (const z of part) for (const o of [-1, 1]) L.cyl(0.052, 0.04, ni, [x + dx, deck + 0.2, z + (o * span) / (n - 1) / 4.6]); for (const s of [-1, 1]) { L.box(0.2, 0.05, 0.16, bk, [x + dx + s * 0.32, deck + 0.02, c], [0, 0, 0], 0.03); tornillo(L, x + dx + s * 0.35, deck + 0.045, c, ni, dark, 0.045); } }
    // Puente de placa doblada con cuatro selletas de barril, resorte y tornillo.
    const bx = bridgeX; L.box(1.15, 0.05, span + 0.72, cr, [bx + 0.35, hard + 0.02, mid], [0, 0, 0], 0.02); L.box(0.06, 0.34, span + 0.72, cr, [bx + 0.9, hard + 0.16, mid], [0, 0, 0], 0.02); for (const z of zs) { L.cyl(0.1, 0.24, ni, [bx, hard + 0.14, z], [Math.PI / 2, 0, 0]); for (let i = 0; i < 7; i++) L.add(new THREE.TorusGeometry(0.055, 0.014, 6, 12), ni, [bx + 0.18 + i * 0.09, hard + 0.14, z], [0, Math.PI / 2, 0]); L.rod([bx + 0.05, hard + 0.14, z], [bx + 0.94, hard + 0.14, z], 0.025, ni); } for (const s of [-1, 0, 1]) tornillo(L, bx + 0.6, hard + 0.045, mid + s * (span / 2 + 0.24), ni, dark, 0.055);
    for (const [u, v] of [[6.65, -1.72], [7.35, -1.86]] as P[]) moleta(L, x0 + u, deck, Z(v), cr); L.cyl(0.13, 0.04, cr, [x0 + 7.85, deck, Z(-1.62)]); L.cyl(0.08, 0.05, dark, [x0 + 7.85, deck + 0.005, Z(-1.62)]);
    L.add(new THREE.CapsuleGeometry(0.09, 0.9, 6, 12), bk, [x - 0.1, deck + 0.05, mid + Math.sign(zs[0] - mid) * (span / 2 + 0.52)], [0, 0, Math.PI / 2], [1, 1, 0.9]);
  }
  // Botones para la correa: en el cuerno de las graves y al final del cuerpo.
  const horn = FORMA[model].reduce((m, p) => (p[1] > 0 && p[0] < m[0] ? p : m), [9, 1] as P), tail = Math.max(...FORMA[model].map((p) => p[0])), yy = topY - carve - thick / 2, btn = lathe([[0, 0], [0.1, 0], [0.06, 0.06], [0.06, 0.14], [0.14, 0.2], [0.13, 0.24], [0, 0.25]], 18);
  L.add(btn, cr, [x0 + horn[0] + 0.03, yy, Z(horn[1])], [0, 0, Math.PI / 2]); L.add(btn, cr, [x0 + tail - 0.03, yy, Z(0.3)], [0, 0, -Math.PI / 2]);
  L.done(g); return { group: g, topY };
}
const kindLight = (d: (typeof DEF)[Acabado]) => d.guard === "blanco" && !d.flame;
/** Acústica: figura de ocho con cintura, boca con roseta, filete claro en las orillas y puente de clavijas. */
const ACUSTICA: P[] = [[0, 1.05], [0.15, 2.1], [1.2, 2.75], [2.7, 2.55], [3.9, 2.35], [5.4, 3.35], [7.6, 3.75], [9.1, 2.6], [9.45, 0], [9.1, -2.6], [7.6, -3.75], [5.4, -3.35], [3.9, -2.35], [2.7, -2.55], [1.2, -2.75], [0.15, -2.1], [0, -1.05]];
export function cuerpoAcustico(x0: number, bridgeX: number, stringZ: number[], flip: boolean, a: Acabado = "natural"): BodyInfo {
  const g = new THREE.Group(), L = new Lote(), topY = -0.2, depth = 1.9, n = stringZ.length, mid = (stringZ[0] + stringZ[n - 1]) / 2, span = Math.abs(stringZ[0] - stringZ[n - 1]), Z = (v: number) => (flip ? v : -v), D = DEF[a], shape = outline(ACUSTICA), hole = new THREE.Path(); hole.absarc(2.55, 0, 0.92, 0, Math.PI * 2, true); shape.holes.push(hole);
  const top = new THREE.MeshPhysicalMaterial({ map: tapa(ACUSTICA, a, 5), roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.1 }), side = new THREE.MeshPhysicalMaterial({ ...(D.solid ? { color: D.side } : { map: woodTex("#5a2e17", "#2a120a", "#7a4426", 3) }), roughness: 0.35, clearcoat: 0.9 }), cream = MAT.plastic(0xf1e7cd), dark = MAT.plastic(0x0b0908), ebony = new THREE.MeshPhysicalMaterial({ map: woodTex("#2a150c", "#120804", "#3d2214", 7), roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 3, curveSegments: 16 }), [top, side]); body.rotation.x = -Math.PI / 2; body.position.set(x0, topY - depth - 0.05, 0); g.add(body);
  const edge = curva(ACUSTICA, 150).map((p) => new THREE.Vector3(p.x, 0, -p.y)), ring = new THREE.CatmullRomCurve3(edge, true); for (const [y, m, r] of [[topY - 0.035, cream, 0.05], [topY - 0.1, dark, 0.035], [topY - depth - 0.03, cream, 0.05]] as [number, THREE.Material, number][]) L.add(new THREE.TubeGeometry(ring, 240, r, 6, true), m, [x0, y, 0]);
  for (const [r, w, m] of [[0.95, 0.03, dark], [1.04, 0.045, MAT.pearl()], [1.11, 0.022, dark], [1.17, 0.02, cream], [1.23, 0.022, dark]] as [number, number, THREE.Material][]) L.add(new THREE.RingGeometry(r - w, r + w, 72), m, [x0 + 2.55, topY + 0.004 + r * 0.002, 0], [-Math.PI / 2, 0, 0]); L.cyl(0.95, 0.02, dark, [x0 + 2.55, topY - depth * 0.6, 0]);
  L.box(0.78, 0.13, span + 1.7, ebony, [bridgeX + 0.24, topY + 0.06, mid], [0, 0, 0], 0.06); L.box(0.06, 0.12, span + 0.3, cream, [bridgeX, topY + 0.16, mid], [0, 0, 0], 0.02); for (const z of stringZ) { L.add(new THREE.SphereGeometry(0.065, 14, 10), cream, [bridgeX + 0.42, topY + 0.15, z]); L.add(new THREE.SphereGeometry(0.02, 8, 6), dark, [bridgeX + 0.42, topY + 0.21, z]); }
  // Golpeador en gota, del lado de las agudas y sin tapar la boca.
  const gota: P[] = [[2.0, -1.2], [2.8, -1.28], [3.45, -1.0], [3.95, -1.25], [4.35, -1.95], [3.9, -2.2], [2.9, -2.42], [2.0, -2.35], [1.62, -1.8]]; L.add(plana(flip ? gota.map(([u, v]) => [u, -v] as P) : gota, 0.015, 0.008), D.guard === "negro" ? new THREE.MeshPhysicalMaterial({ color: 0x0d0d0f, roughness: 0.25, clearcoat: 1 }) : new THREE.MeshPhysicalMaterial({ map: carey(), roughness: 0.22, clearcoat: 1 }), [x0, topY, 0], [-Math.PI / 2, 0, 0]);
  L.cyl(0.1, 0.12, cream, [x0 + 9.5, topY - depth / 2, Z(0)], [0, 0, Math.PI / 2]); L.done(g); return { group: g, topY };
}

/** Mástil por detrás: perfil en C que engorda hacia el cuerpo. */
export function mastil(len: number, w0: number, wEnd: number, d0 = 0.36, d1 = 0.44): THREE.BufferGeometry {
  const S = 26, J = 16, pos: number[] = [], uv: number[] = [], ix: number[] = []; for (let i = 0; i <= S; i++) { const t = i / S, x = -0.04 + t * len, w = (w0 + (wEnd - w0) * t) / 2, d = d0 + (d1 - d0) * t; for (let j = 0; j <= J; j++) { const a = (j / J) * Math.PI, c = Math.cos(a); pos.push(x, -0.1 - Math.sin(a) ** 0.78 * d, Math.sign(c) * Math.abs(c) ** 0.9 * w); uv.push(t * 1.2, j / J); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < J; j++) { const a = i * (J + 1) + j, b = a + J + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** Clavijero: en línea (eléctrica y bajo) o tres y tres. Con postes, tuercas, vueltas de cuerda, máquinas cerradas y botones. */
export function clavijero(model: GuitarModel, w0: number, zNut: number[], flip: boolean): THREE.Group {
  const g = new THREE.Group(), L = new Lote(), n = zNut.length, inline = model === "electric" || model === "bass", big = model === "bass", Z = (v: number) => (flip ? v : -v), len = inline ? (big ? 3.7 : 3.15) : 2.75, H = w0 / 2, half = Math.ceil(n / 2);
  const at = (s: number): P => { if (inline) { const t = s / Math.max(1, n - 1); return [-0.72 - t * (len - 1.05), H * 0.62 - t * w0 * (big ? 0.34 : 0.42)]; } const b = s < half, k = b ? s : n - 1 - s; return [-0.72 - k * ((len - 1.15) / Math.max(1, half - 1)), (b ? 1 : -1) * (H * 0.66 + k * 0.035)]; };
  const e = at(n - 1), m = at(Math.floor(n / 2)), o = big ? 0.42 : 0.33;
  const pts: P[] = inline
    ? [[0.02, -H], [-0.32, -H - 0.02], [-0.72, -H - (big ? 0.3 : 0.26)], [-1.3, -H - (big ? 0.36 : 0.34)], [-len * 0.72, e[1] - o * 1.7], [-len + 0.05, e[1] - o * 1.95], [-len - 0.32, e[1] - o * 1.2], [-len - 0.42, e[1] - o * 0.1], [-len - 0.12, e[1] + o * 0.86], [m[0], m[1] + o], [-0.72, H * 0.62 + o], [-0.28, H + 0.07], [0.02, H]]
    : [[0.02, -H], [-0.3, -H - 0.05], [-0.75, -H - 0.27], [-1.7, -H - 0.32], [-len + 0.05, -H - 0.4], [-len - 0.16, -H * 0.55], [-len - 0.02, 0], [-len - 0.16, H * 0.55], [-len + 0.05, H + 0.4], [-1.7, H + 0.32], [-0.75, H + 0.27], [-0.3, H + 0.05], [0.02, H]];
  const wood = inline ? new THREE.MeshPhysicalMaterial({ map: woodTex("#d79f52", "#a86f2a", "#efc583", 5), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }) : new THREE.MeshPhysicalMaterial({ map: woodTex("#3a1d0e", "#1c0c05", "#5a3018", 6), roughness: 0.35, clearcoat: 0.9 }), face = model === "single" || model === "twin" ? new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 }) : wood;
  const pp = flip ? pts.map(([u, v]) => [u, -v] as P) : pts, head = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(pp), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 4, curveSegments: 12 }), [face, wood]); head.rotation.x = -Math.PI / 2; head.position.y = -0.31; g.add(head);
  const Y = -0.06, cr = CROMO(), ni = MAT.nickel(), pearl = MAT.pearl(), dark = MAT.plastic(0x0b0b0d), k = big ? 1.3 : 1;
  const trebol = () => { const s = new THREE.Shape(), q: P[] = [[0, -0.1], [0.12, -0.12], [0.3, -0.28], [0.46, -0.2], [0.4, 0], [0.46, 0.2], [0.3, 0.28], [0.12, 0.12], [0, 0.1]]; s.moveTo(...q[0]); s.splineThru(q.slice(1).concat([q[0]]).map(([a, b]) => new THREE.Vector2(a, b))); const b = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 8 }); b.translate(0, 0, -0.025); return b; }, boton = big ? trebol() : null;
  for (let s = 0; s < n; s++) {
    const [x, v] = at(s), z = Z(v), side = inline ? Math.sign(Z(1)) : Math.sign(z), rs = 0.012 + (n - 1 - s) * (big ? 0.007 : 0.0038);
    L.add(lathe([[0, 0.05], [0.09 * k, 0.05], [0.13 * k, 0.03], [0.14 * k, 0], [0, 0]], 18), cr, [x, Y, z]); L.add(lathe([[0, 0.34 * (big ? 1.05 : 1)], [0.05 * k, 0.34], [0.065 * k, 0.3], [0.045 * k, 0.2], [0.06 * k, 0.1], [0.07 * k, 0], [0, 0]], 16), ni, [x, Y, z]); L.box(0.15 * k, 0.09, 0.022 * k, dark, [x, Y + 0.32, z], [0, 0.4, 0], 0.004);
    for (let i = 0; i < 3; i++) L.add(new THREE.TorusGeometry(0.06 * k + rs, rs, 6, 18), ni, [x, Y + 0.13 + i * rs * 2.1, z], [Math.PI / 2, 0, 0]);
    // La cuerda dobla en la cejuela y llega al poste por el lado de adentro.
    const inner = z - side * (0.06 * k + rs); L.rod([-0.02, 0.07, zNut[s]], [x, Y + 0.14, inner], rs, ni, rs, 8);
    // Por atrás: máquina cerrada, eje y botón.
    L.box(0.42 * k, 0.16, 0.36 * k, cr, [x, -0.4, z + side * 0.04], [0, 0, 0], 0.06); tornillo(L, x - 0.12 * k, -0.485, z + side * 0.04, ni, dark, -0.03); const ez = z + side * (big ? 0.62 : 0.44); L.rod([x, -0.4, z], [x, -0.4, ez], 0.032 * k, cr);
    if (boton) L.add(boton, cr, [x, -0.4, ez - side * 0.02], [0, (-side * Math.PI) / 2, 0.35]); else L.add(new THREE.CapsuleGeometry(0.13, 0.1, 6, 14), model === "acoustic" || !inline ? pearl : cr, [x, -0.4, ez + side * 0.14], [Math.PI / 2, 0, 0], [1.25, 0.5, 1]);
  }
  if (inline) for (const s of big ? [n - 1] : [n - 1, n - 3]) { const [x, v] = at(s), t = big ? 0.42 : 0.5, zz = zNut[s] + (Z(v) - zNut[s]) * t; L.cyl(0.07, 0.03, cr, [x * t, 0.075, zz]); L.cyl(0.03, 0.12, cr, [x * t, 0.02, zz]); }
  else { const c: P[] = [[-0.12, -0.13], [-0.5, -0.17], [-0.78, 0], [-0.5, 0.17], [-0.12, 0.13]]; L.add(plana(c, 0.025, 0.008), model === "acoustic" ? wood : dark, [0, Y, 0], [-Math.PI / 2, 0, 0]); }
  return L.done(g);
}
