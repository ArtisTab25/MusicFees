// Batería: cascos con aros troquelados, tensores y casquillos, parches con cuello, bombo con aro de madera, garras y salida de aire,
// atriles de trípode con jirafa, hi-hat y bombo con su pedal, y banco.
import * as THREE from "three";
import { lathe, Lote } from "./piezas";
import { MAT } from "./models";
import type { Acabado } from "./acabados";
const TAU = Math.PI * 2;
let mats: ReturnType<typeof make> | null = null;
/** Metales y hules que comparten atriles y herrajes (no se encienden al tocar: no son de una sola pieza). */
function make() { const m = { cr: MAT.chrome(), ni: MAT.nickel(), rub: new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.85 }), blk: new THREE.MeshPhysicalMaterial({ color: 0x141519, roughness: 0.5, clearcoat: 0.4 }), felt: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 1 }) }; for (const x of Object.values(m)) x.userData.shared = true; return m; }
const common = () => (mats ??= make());
/** Parche: blanco rugoso con el centro gastado, o el del frente con su salida de aire. */
function parche(kind: "arena" | "frente" | "claro") {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!; g.fillStyle = kind === "frente" ? "#16171b" : kind === "claro" ? "#dcdcd4" : "#f0ece1"; g.fillRect(0, 0, 512, 512); let r = 5; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  if (kind === "arena") { for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? "#fff" : "#cfc8b8"; g.globalAlpha = 0.25; g.fillRect(rnd() * 512, rnd() * 512, 1.6, 1.6); } const q = g.createRadialGradient(256, 256, 10, 256, 256, 120); q.addColorStop(0, "rgba(120,112,96,.42)"); q.addColorStop(1, "rgba(120,112,96,0)"); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, 512, 512); }
  g.globalAlpha = 1; if (kind === "frente") { g.strokeStyle = "#cfd3d8"; g.lineWidth = 5; g.beginPath(); g.arc(350, 350, 58, 0, 7); g.stroke(); g.fillStyle = "#050506"; g.beginPath(); g.arc(350, 350, 55, 0, 7); g.fill(); g.strokeStyle = "#8d929a"; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Casco barnizado con chispa sutil. */
export const barniz = (c: number) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.28, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 });
export interface CascoO { wood?: boolean; lugs?: number; snare?: boolean; front?: boolean; metal?: boolean }
export function casco(r: number, h: number, color: number, o: CascoO = {}): THREE.Group {
  const g = new THREE.Group(), L = new Lote(), cr = MAT.chrome(), shell = o.metal ? new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: 0.2 }) : barniz(color), inside = new THREE.MeshStandardMaterial({ color: 0xc79a62, roughness: 0.7, side: THREE.BackSide }), H = h / 2;
  L.add(lathe([[r, -H], [r, H]], 64), shell); if (o.metal) L.add(new THREE.TorusGeometry(r, 0.022, 8, 64), shell, [0, 0, 0], [Math.PI / 2, 0, 0]); L.add(lathe([[r - 0.03, -H], [r - 0.03, H]], 48), inside);
  const top = new THREE.MeshStandardMaterial({ map: parche("arena"), roughness: 0.75 }), low = new THREE.MeshStandardMaterial({ map: parche(o.front ? "frente" : "claro"), roughness: o.front ? 0.25 : 0.4, side: THREE.DoubleSide }), dish = (m: THREE.Material, y: number, s: number) => { const d = new THREE.Mesh(new THREE.CircleGeometry(r * 0.965, 56), m); d.rotation.x = (-s * Math.PI) / 2; d.position.y = y; g.add(d); };
  dish(top, H + 0.022, 1); dish(low, -H - 0.022, -1); const collar = new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: 0.6, side: THREE.DoubleSide }); for (const s of [1, -1]) L.add(lathe([[r * 0.965, s * (H + 0.022)], [r * 0.99, s * (H + 0.012)], [r * 1.02, s * (H - 0.03)]], 56), collar);
  const n = o.lugs ?? Math.max(5, Math.min(10, Math.round(r * 5) * 2)), hoop = o.wood ? barniz(color) : cr, R = r * 1.03;
  for (const s of [1, -1]) {
    if (o.wood) L.add(lathe([[R - 0.02, s * (H + 0.1)], [R + 0.05, s * (H + 0.1)], [R + 0.06, s * (H + 0.07)], [R + 0.06, s * (H - 0.08)], [R - 0.02, s * (H - 0.1)], [R - 0.02, s * (H + 0.1)]], 64), hoop);
    else L.add(lathe([[R - 0.02, s * (H + 0.075)], [R + 0.03, s * (H + 0.085)], [R + 0.035, s * (H + 0.065)], [R + 0.012, s * (H + 0.045)], [R + 0.012, s * (H - 0.025)], [R + 0.065, s * (H - 0.035)], [R + 0.065, s * (H - 0.05)], [R - 0.01, s * (H - 0.05)]].map(([a, b]) => [a, b] as [number, number]), 64), hoop);
  }
  // Tensores: casquillo al centro (o dos, en cascos hondos), varilla hasta cada aro y su cabeza cuadrada; en el bombo, garras.
  const deep = h > 0.4, k = Math.min(1.25, 0.75 + r * 0.45);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU, C = Math.cos(a), S = Math.sin(a), pt = (q: number, y: number): [number, number, number] => [C * q, y, S * q], rr = R + 0.045;
    for (const s of deep ? [1, -1] : [0]) { const y = s * (H - (deep ? Math.min(0.26, h * 0.27) : 0)); L.box(0.07 * k, (deep ? 0.17 : 0.2) * k, 0.1 * k, cr, pt(r + 0.03, y), [0, -a, 0], 0.035); }
    for (const s of [1, -1]) { L.rod(pt(rr, s * (H + 0.05)), pt(r + 0.045, deep ? s * (H - Math.min(0.26, h * 0.27)) : 0), 0.013 * k, cr, undefined, 6); if (o.wood) { L.box(0.05, 0.2, 0.09, cr, pt(R + 0.075, s * (H + 0.02)), [0, -a, 0], 0.02); L.box(0.12, 0.03, 0.09, cr, pt(R + 0.03, s * (H + 0.115)), [0, -a, 0], 0.01); } else L.cyl(0.026 * k, 0.05, cr, pt(rr, s * (H + 0.045)), [0, 0, 0], 0.022 * k, 8); }
  }
  if (o.snare) { const a = 0.5; L.box(0.09, 0.2, 0.16, cr, [Math.cos(a) * (r + 0.05), 0, Math.sin(a) * (r + 0.05)], [0, -a, 0], 0.03); L.rod([Math.cos(a) * (r + 0.1), -0.06, Math.sin(a) * (r + 0.1)], [Math.cos(a) * (r + 0.14), 0.13, Math.sin(a) * (r + 0.14)], 0.02, cr); for (let i = 0; i < 12; i++) L.rod([-r * 0.9, -H - 0.035, (i - 5.5) * 0.022], [r * 0.9, -H - 0.035, (i - 5.5) * 0.022], 0.006, cr, undefined, 5); }
  L.done(g); return g;
}
let bronze: THREE.Texture | null = null;
function bronce() {
  if (bronze) return bronze; const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d")!, q = g.createRadialGradient(512, 512, 10, 512, 512, 512); q.addColorStop(0, "#e9cf86"); q.addColorStop(0.17, "#a97f2e"); q.addColorStop(0.24, "#d9b65f"); q.addColorStop(0.7, "#c79f48"); q.addColorStop(1, "#a67d30"); g.fillStyle = q; g.fillRect(0, 0, 1024, 1024); let r = 9; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 12; i < 512; i += 2.4) { g.globalAlpha = 0.05 + rnd() * 0.16; g.strokeStyle = rnd() < 0.5 ? "#5a3e10" : "#fff1c0"; g.lineWidth = 0.8 + rnd() * 1.4; g.beginPath(); g.arc(512, 512, i, 0, 7); g.stroke(); }
  // Martillado y el reflejo en abanico que deja el torno.
  for (let i = 0; i < 260; i++) { const a = rnd() * 7, d = 130 + rnd() * 360; g.globalAlpha = 0.1; g.fillStyle = i % 2 ? "#fff6d6" : "#6a4a14"; g.beginPath(); g.arc(512 + Math.cos(a) * d, 512 + Math.sin(a) * d, 6 + rnd() * 9, 0, 7); g.fill(); } for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; g.globalAlpha = 0.13; g.fillStyle = "#fffbe8"; g.beginPath(); g.moveTo(512, 512); g.arc(512, 512, 512, a, a + 0.22); g.fill(); }
  bronze = new THREE.CanvasTexture(c); bronze.colorSpace = THREE.SRGBColorSpace; bronze.anisotropy = 8; return bronze;
}
export function platillo(r: number, o: { nut?: boolean; flip?: boolean } = {}): THREE.Group {
  const g = new THREE.Group(), b = r * 0.2, geo = lathe([[0, r * 0.1], [b * 0.55, r * 0.088], [b * 0.92, r * 0.05], [b * 1.12, r * 0.034], [r * 0.6, r * 0.002], [r, -r * 0.055], [r, -r * 0.066], [r * 0.6, -r * 0.012], [b * 1.12, r * 0.02], [b * 0.55, r * 0.07], [0, r * 0.08]], 84), pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * r), 0.5 + pos.getZ(i) / (2 * r));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: bronce(), metalness: 0.92, roughness: 0.3, side: THREE.DoubleSide })); if (o.flip) m.rotation.x = Math.PI; g.add(m); if (o.nut !== false) { const L = new Lote(), c = common(); L.cyl(0.075, 0.05, c.felt, [0, r * 0.1 + 0.02, 0]); L.cyl(0.035, 0.12, c.cr, [0, r * 0.1 + 0.1, 0]); L.box(0.16, 0.045, 0.03, c.cr, [0, r * 0.1 + 0.14, 0]); L.done(g); } return g;
}
/** Trípode de patas dobles con gomas, tubo telescópico y tuercas de mariposa. */
function tripie(L: Lote, x: number, z: number, h: number, spread = 0.62, turn = 0.3) {
  const c = common(), joint = Math.min(0.75, h * 0.42); L.rod([x, 0.12, z], [x, h * 0.62, z], 0.042, c.cr); L.rod([x, h * 0.6, z], [x, h, z], 0.028, c.cr); L.cyl(0.06, 0.12, c.cr, [x, h * 0.61, z]); L.box(0.17, 0.05, 0.025, c.cr, [x + 0.09, h * 0.61, z], [0.4, 0, 0]); L.cyl(0.06, 0.1, c.cr, [x, joint, z]); L.cyl(0.055, 0.08, c.cr, [x, 0.22, z]);
  for (let i = 0; i < 3; i++) { const a = turn + (i / 3) * TAU, C = Math.cos(a), S = Math.sin(a), nx = -S * 0.028, nz = C * 0.028, mid = 0.55; for (const s of [1, -1]) { L.rod([x + nx * s, joint, z + nz * s], [x + C * spread + nx * s, 0.05, z + S * spread + nz * s], 0.016, c.cr, undefined, 6); L.rod([x + nx * s, 0.22, z + nz * s], [x + C * spread * mid + nx * s, joint + (0.05 - joint) * mid, z + S * spread * mid + nz * s], 0.013, c.cr, undefined, 6); } L.add(new THREE.CapsuleGeometry(0.045, 0.09, 4, 10), c.rub, [x + C * spread, 0.05, z + S * spread], [0, -a, Math.PI / 2 - 0.5]); }
}
/** Atril con jirafa: llega a `top` desde un trípode en `foot`, con el contrapeso del otro lado. */
export function jirafa(foot: [number, number], top: [number, number, number], tilt = 0): THREE.Group {
  const g = new THREE.Group(), L = new Lote(), c = common(), [x, z] = foot, T = new THREE.Vector3(...top), hub = new THREE.Vector3(x, top[1] * 0.8, z), d = T.clone().sub(hub), back = hub.clone().addScaledVector(d, -0.55); tripie(L, x, z, hub.y); L.rod(back.toArray(), T.toArray(), 0.024, c.cr); L.box(0.13, 0.13, 0.1, c.cr, hub.toArray(), [0, Math.atan2(d.x, d.z), 0], 0.04); L.box(0.18, 0.05, 0.025, c.cr, [hub.x + 0.12, hub.y, hub.z]); L.cyl(0.045, 0.1, c.cr, T.toArray(), [tilt, 0, 0]); L.cyl(0.07, 0.03, c.felt, [T.x, T.y + 0.05, T.z], [tilt, 0, 0]); return L.done(g);
}
/** Atril recto (percusión y piezas sueltas). */
export function atrilRecto(x: number, z: number, h: number): THREE.Group { const L = new Lote(); tripie(L, x, z, h, Math.min(0.62, 0.3 + h * 0.14)); return L.done(new THREE.Group()); }
/** Base de la caja: tres brazos con goma. */
export function canasta(x: number, y: number, z: number, r: number): THREE.Group { const L = new Lote(), c = common(), h = y - 0.25; tripie(L, x, z, h, 0.56, 0.9); for (let i = 0; i < 3; i++) { const a = 0.4 + (i / 3) * TAU, C = Math.cos(a), S = Math.sin(a); L.rod([x, h, z], [x + C * r, h + 0.03, z + S * r], 0.022, c.cr); L.rod([x + C * r, h + 0.03, z + S * r], [x + C * (r + 0.07), y + 0.02, z + S * (r + 0.07)], 0.024, c.rub); } return L.done(new THREE.Group()); }
/** Pedal: placa, cadena y, si es de bombo, el mazo. `dir` = hacia dónde mira la punta (−1 = z negativa). */
export function pedal(x: number, z: number, beater: number | null, len = 0.85): THREE.Group { const L = new Lote(), c = common(); L.box(0.34, 0.035, len, c.blk, [x, 0.04, z]); L.box(0.27, 0.035, len * 0.72, c.cr, [x, 0.17, z + 0.02], [0.2, 0, 0], 0.015); for (let i = 0; i < 6; i++) L.box(0.2, 0.012, 0.03, c.blk, [x, 0.2 + (i - 2.5) * 0.0205, z + 0.02 - (i - 2.5) * 0.1], [0.2, 0, 0], 0.005); L.box(0.27, 0.04, 0.18, c.cr, [x, 0.08, z + len * 0.42], [0, 0, 0], 0.015); if (beater !== null) { const zz = z - len / 2; for (const s of [-1, 1]) L.rod([x + s * 0.15, 0.04, zz], [x + s * 0.15, 0.55, zz], 0.03, c.cr); L.rod([x - 0.2, 0.55, zz], [x + 0.2, 0.55, zz], 0.025, c.cr); L.cyl(0.075, 0.04, c.cr, [x, 0.55, zz], [0, 0, Math.PI / 2]); L.rod([x, 0.27, zz + 0.09], [x, 0.55, zz + 0.07], 0.016, c.blk); L.rod([x, 0.55, zz], [x, beater, zz - 0.12], 0.014, c.cr); L.add(new THREE.CapsuleGeometry(0.085, 0.07, 6, 14), c.felt, [x, beater, zz - 0.13], [Math.PI / 2, 0, 0]); } return L.done(new THREE.Group()); }
/** Hi-hat: trípode, varilla y pedal (los platillos van aparte porque se mueven). */
export function baseHihat(x: number, y: number, z: number): THREE.Group { const g = new THREE.Group(), L = new Lote(), c = common(); tripie(L, x, z, y - 0.08, 0.6, 0.5); L.rod([x, y - 0.1, z], [x, y + 0.75, z], 0.014, c.cr); L.cyl(0.045, 0.11, c.cr, [x, y + 0.24, z]); L.cyl(0.08, 0.04, c.felt, [x, y - 0.06, z]); L.done(g); g.add(pedal(x, z + 0.42, null, 0.8)); return g; }
export function banco(x: number, z: number): THREE.Group { const L = new Lote(), c = common(), v = new THREE.MeshPhysicalMaterial({ color: 0x17181c, roughness: 0.55, sheen: 0.6, clearcoat: 0.15 }); tripie(L, x, z, 0.95, 0.6, 0.2); L.add(lathe([[0, 0.2], [0.5, 0.2], [0.6, 0.16], [0.63, 0.08], [0.6, 0.01], [0, 0]], 40), v, [x, 0.95, z]); L.add(new THREE.TorusGeometry(0.625, 0.014, 6, 48), c.blk, [x, 1.04, z], [Math.PI / 2, 0, 0]); return L.done(new THREE.Group()); }
/** Soporte doble de los toms, que sale del bombo. */
export function soporteToms(y0: number, z: number, ends: [number, number, number][]): THREE.Group { const L = new Lote(), c = common(), hy = Math.min(...ends.map((e) => e[1])) + 0.02; L.cyl(0.13, 0.05, c.cr, [0.02, y0, z]); L.rod([0.02, y0 - 0.1, z], [0.02, hy, z], 0.045, c.cr); L.box(0.2, 0.14, 0.14, c.cr, [0.02, hy, z], [0, 0, 0], 0.05); for (const e of ends) { L.rod([0.02, hy, z], e, 0.032, c.cr); L.add(new THREE.SphereGeometry(0.075, 14, 10), c.cr, [0.02 + (e[0] - 0.02) * 0.5, hy + (e[1] - hy) * 0.5, z + (e[2] - z) * 0.5]); L.box(0.08, 0.2, 0.16, c.cr, e, [0, 0, 0], 0.03); } return L.done(new THREE.Group()); }
/** Patas del tom de piso. */
export function patas(x: number, y: number, z: number, r: number, h: number): THREE.Group { const L = new Lote(), c = common(); for (let i = 0; i < 3; i++) { const a = 0.9 + (i / 3) * TAU, C = Math.cos(a), S = Math.sin(a), R = r + 0.1; L.rod([x + C * R, 0.06, z + S * R], [x + C * R, y + h * 0.32, z + S * R], 0.02, c.cr); L.box(0.1, 0.16, 0.12, c.cr, [x + C * (R - 0.03), y, z + S * (R - 0.03)], [0, -a, 0], 0.03); L.add(new THREE.CapsuleGeometry(0.04, 0.05, 4, 10), c.rub, [x + C * R, 0.06, z + S * R]); } return L.done(new THREE.Group()); }
/** Patas del bombo, abiertas hacia el frente. */
export function espolones(y: number, z: number, r: number): THREE.Group { const L = new Lote(), c = common(); for (const s of [-1, 1]) { const x = s * r * 0.86; L.cyl(0.07, 0.07, c.cr, [x, y - r * 0.52, z], [0, 0, 0.9 * -s]); L.rod([x, y - r * 0.52, z], [x + s * 0.42, 0.04, z - 0.42], 0.024, c.cr); L.add(new THREE.CapsuleGeometry(0.038, 0.06, 4, 10), c.rub, [x + s * 0.42, 0.045, z - 0.42]); } return L.done(new THREE.Group()); }
export const COLOR_BATERIA: Record<Acabado, number> = { sunburst: 0x8f3410, negro: 0x101114, cereza: 0x8a0f16, miel: 0xb9742a, azul: 0x0c6c86, natural: 0xcf9d5c, blanco: 0xe9e2d2 };
