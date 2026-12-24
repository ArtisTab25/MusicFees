// Cuerdas pulsadas de aquí y de allá: guitarra clásica, requinto, bajo sexto, vihuela, guitarrón, jarana, tres, cuatros,
// charango, ukulele, mandolina y banjo. Medidas en proporción al largo de la cuerda (L), aproximadas y hechas con código.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MAT, burstTex, outline, topMat, woodTex, type BodyInfo } from "./models";

export type LuthId = "classical" | "requinto" | "bajosexto" | "vihuela" | "guitarron" | "jarana" | "tres" | "cuatro" | "cuatropr" | "charango" | "ukulele" | "mandolin" | "banjo";
export interface Luth { name: string; /** traste donde empieza el cuerpo */ join: number; frets: number; /** largo y ancho mayor del cuerpo, en L */ len: number; w: number; /** cintura y hombro contra el ancho mayor */ waist: number; up: number; depth: number; top: [string, string, string]; side: [string, string, string]; pairs?: boolean; belly?: number; shape?: "drop" | "pot" }
const CEDAR: [string, string, string] = ["#d99a55", "#c27a38", "#8a4a1c"], PINE: [string, string, string] = ["#f2d199", "#e2b56c", "#b57c38"], ROSE: [string, string, string] = ["#4a2415", "#24100a", "#6b3a22"], RED: [string, string, string] = ["#8a3d1c", "#54200c", "#b45a2e"];
const S = (name: string, join: number, frets: number, len: number, w: number, waist: number, up: number, depth: number, top: Luth["top"], side: Luth["side"], o: Partial<Luth> = {}): Luth => ({ name, join, frets, len, w, waist, up, depth, top, side, ...o });
export const LUTHS: Record<LuthId, Luth> = {
  classical: S("Guitarra clásica", 12, 19, 0.76, 0.57, 0.65, 0.76, 1.7, CEDAR, ROSE), requinto: S("Requinto", 12, 19, 0.8, 0.6, 0.66, 0.77, 1.8, PINE, ROSE),
  bajosexto: S("Bajo sexto", 12, 20, 0.82, 0.66, 0.68, 0.78, 2.0, PINE, RED, { pairs: true }), vihuela: S("Vihuela", 10, 12, 0.88, 0.62, 0.62, 0.74, 1.1, PINE, RED, { belly: 1.5 }),
  guitarron: S("Guitarrón", 8, 12, 0.98, 0.86, 0.66, 0.74, 1.6, PINE, RED, { belly: 2.6 }), jarana: S("Jarana jarocha", 12, 14, 0.74, 0.35, 0.72, 0.84, 1.1, CEDAR, RED, { pairs: true }),
  tres: S("Tres cubano", 14, 19, 0.75, 0.55, 0.66, 0.77, 1.7, PINE, ROSE, { pairs: true }), cuatro: S("Cuatro venezolano", 14, 16, 0.7, 0.5, 0.66, 0.77, 1.6, PINE, RED), cuatropr: S("Cuatro puertorriqueño", 14, 19, 0.76, 0.52, 0.5, 0.86, 1.3, CEDAR, RED, { pairs: true }),
  charango: S("Charango", 12, 18, 0.72, 0.44, 0.74, 0.84, 1.0, PINE, RED, { pairs: true, belly: 1.0 }), ukulele: S("Ukulele", 12, 15, 0.74, 0.5, 0.72, 0.78, 1.5, CEDAR, RED),
  mandolin: S("Mandolina", 12, 20, 0.86, 0.7, 1, 1, 1.0, ["#d08a45", "#8f4417", "#34120a"], RED, { pairs: true, shape: "drop" }), banjo: S("Banjo", 21, 22, 0.42, 0.42, 1, 1, 1.0, PINE, RED, { shape: "pot" }),
};
export const isLuth = (m: string): m is LuthId => m in LUTHS;
type P = [number, number];
export function luthBody(id: LuthId, x0: number, L: number, zs: number[]): BodyInfo {
  const s = LUTHS[id], g = new THREE.Group(), len = s.len * L, h = (s.w * L) / 2, topY = -0.2, span = Math.abs(zs[0] - zs[zs.length - 1]), mid = (zs[0] + zs[zs.length - 1]) / 2;
  if (s.shape === "pot") {
    const r = len / 2, cx = x0 + r + 0.2, wood = new THREE.MeshPhysicalMaterial({ map: woodTex(...s.side, 3), roughness: 0.35, clearcoat: 0.9 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r, r, s.depth, 64), wood); rim.position.set(cx, topY - s.depth / 2 - 0.02, 0); g.add(rim);
    const skin = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.97, 0.04, 64), new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.75 })); skin.position.set(cx, topY - 0.02, 0); g.add(skin);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 12, 80), MAT.chrome()); hoop.rotation.x = Math.PI / 2; hoop.position.set(cx, topY, 0); g.add(hoop);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, k = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), MAT.chrome()); k.position.set(cx + Math.cos(a) * (r + 0.07), topY - 0.32, Math.sin(a) * (r + 0.07)); g.add(k); }
    const br = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.28, span + 0.5, 2, 0.04), MAT.plastic(0xe6c68c)); br.position.set(L, topY + 0.12, mid); g.add(br);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.08, span * 0.8, 2, 0.03), MAT.chrome()); tail.position.set(cx + r - 0.25, topY + 0.1, mid); g.add(tail);
    return { group: g, topY };
  }
  const up = h * s.up, wa = h * s.waist, half: P[] = s.shape === "drop" ? [[0, 0.06], [0.08, 0.32], [0.3, 0.74], [0.55, 0.99], [0.78, 0.93], [0.94, 0.55], [1, 0]].map(([u, v]) => [u * len, v * h] as P)
    : [[0, 0.4 * up], [0.016, 0.76 * up], [0.127, up], [0.286, up * 0.94], [0.41, wa], [0.57, h * 0.89], [0.8, h], [0.963, h * 0.7], [1, 0]].map(([u, v]) => [u * len, v] as P);
  const pts = [...half, ...half.slice(0, -1).reverse().map(([u, v]) => [u, -v] as P)], shape = outline(pts), hx = s.shape === "drop" ? len * 0.42 : len * 0.285, hr = Math.min(h * 0.3, 0.95);
  const hole = new THREE.Path(); if (s.shape === "drop") hole.absellipse(hx, 0, hr * 0.8, hr * 1.15, 0, Math.PI * 2, true); else hole.absarc(hx, 0, hr, 0, Math.PI * 2, true); shape.holes.push(hole);
  const side = new THREE.MeshPhysicalMaterial({ map: woodTex(...s.side, 3), roughness: 0.35, clearcoat: 0.8 }), body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: s.depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 48 }), [topMat(burstTex(...s.top), 0, -h, len, 2 * h), side]);
  body.rotation.x = -Math.PI / 2; body.position.set(x0, topY - s.depth - 0.08, 0); g.add(body);
  // Fondo de la caja, para que por la boca se vea oscuro.
  const dark = new THREE.Mesh(new THREE.CircleGeometry(hr * 1.4, 40), new THREE.MeshBasicMaterial({ color: 0x0d0705 })); dark.rotation.x = -Math.PI / 2; dark.position.set(x0 + hx, topY - 0.5, 0); g.add(dark);
  // Espalda abombada (vihuela, guitarrón, charango).
  if (s.belly) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), side); b.scale.set(len * 0.47, s.belly, h * 0.86); b.position.set(x0 + len * 0.52, topY - s.depth - 0.1, 0); g.add(b); }
  for (const [r, w, c] of [[hr * 1.14, 0.06, 0xf3ead6], [hr * 1.32, 0.035, 0x5a1d12]] as [number, number, number][]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 60), MAT.plastic(c)); t.rotation.x = Math.PI / 2; t.position.set(x0 + hx, topY + 0.005, 0); if (s.shape === "drop") t.scale.set(0.8, 1.15, 1); g.add(t); }
  const bw = span + (s.w > 0.4 ? 1.5 : 0.7), bridge = new THREE.Mesh(new RoundedBoxGeometry(s.shape === "drop" ? 0.22 : 0.62, s.shape === "drop" ? 0.24 : 0.14, bw, 3, 0.05), new THREE.MeshStandardMaterial({ map: woodTex("#2a150c", "#120804", "#3d2214", 7), roughness: 0.5 })); bridge.position.set(L + (s.shape === "drop" ? 0 : 0.2), topY + 0.07, mid); g.add(bridge);
  const bone = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, span + 0.24), MAT.plastic(0xf3efe3)); bone.position.set(L, topY + 0.16, mid); g.add(bone);
  if (s.shape === "drop") { const tail = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.08, span + 0.3, 2, 0.03), MAT.chrome()); tail.position.set(x0 + len - 0.3, topY + 0.06, mid); g.add(tail); }
  return { group: g, topY };
}
