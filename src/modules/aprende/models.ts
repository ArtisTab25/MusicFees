// Lo que comparten los modelos hechos con código: maderas dibujadas en un canvas, metales, contornos y el teclado de piano.
// Guitarras y bajo en `guitarras.ts`; batería en `bateria3d.ts`. No se descarga nada y no hay licencias de modelos ajenos.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type GuitarModel = "acoustic" | "electric" | "single" | "twin" | "bass";

// ---------- texturas ----------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Veta de madera a lo largo (x): base, franjas onduladas y poros. */
export function woodTex(base: string, dark: string, light: string, seed = 1) {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  return canvasTex(1024, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 140; i++) {
      const y = rnd() * 256, a = 0.04 + rnd() * 0.12, amp = 2 + rnd() * 6, f = 0.004 + rnd() * 0.01, ph = rnd() * 6;
      g.strokeStyle = rnd() < 0.6 ? dark : light; g.globalAlpha = a; g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath();
      for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * f + ph) * amp);
      g.stroke();
    }
    g.globalAlpha = 1;
  }, true);
}
/** Tapa con sunburst: centro claro que oscurece hacia la orilla. */
export function burstTex(center: string, mid: string, edge: string) {
  return canvasTex(512, 512, (g) => {
    const gr = g.createRadialGradient(270, 256, 20, 256, 256, 300);
    gr.addColorStop(0, center); gr.addColorStop(0.55, mid); gr.addColorStop(0.85, edge); gr.addColorStop(1, "#0d0705");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    // Veta suave de la tapa (abeto o aliso).
    g.globalAlpha = 0.07; g.strokeStyle = "#000";
    for (let y = 0; y < 512; y += 6 + (y % 5)) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 3); g.stroke(); }
    g.globalAlpha = 1;
  });
}
// ---------- materiales ----------
export const MAT = {
  nickel: () => new THREE.MeshStandardMaterial({ color: 0xd6dade, metalness: 1, roughness: 0.22 }),
  chrome: () => new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 1, roughness: 0.08 }),
  black: () => new THREE.MeshPhysicalMaterial({ color: 0x0e0f12, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
  plastic: (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }),
  pearl: () => new THREE.MeshPhysicalMaterial({ color: 0xf4f1e8, roughness: 0.25, sheen: 1, sheenColor: new THREE.Color(0xbfe6ff), iridescence: 0.6 }),
};
/** Material de tapa con la textura ajustada al tamaño de la figura (las UV de una extrusión van en unidades). */
export function topMat(tex: THREE.Texture, x0: number, z0: number, w: number, d: number, gloss = true) {
  const t = tex.clone(); t.needsUpdate = true;
  t.repeat.set(1 / w, 1 / d); t.offset.set(-x0 / w, -z0 / d);
  return gloss ? new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}

// ---------- contornos (en el plano: u a lo largo del mástil hacia el cuerpo, v a lo ancho) ----------
type P = [number, number];
export function outline(pts: P[]) {
  const s = new THREE.Shape();
  const v = pts.map(([u, w]) => new THREE.Vector2(u, w));
  s.moveTo(v[0].x, v[0].y);
  s.splineThru(v.slice(1).concat([v[0]]));
  return s;
}
export interface BodyInfo { group: THREE.Group; topY: number }

// ---------- piano ----------
export function whiteKey() { return new RoundedBoxGeometry(0.225, 0.2, 1.45, 2, 0.025); }
export function blackKey() { return new RoundedBoxGeometry(0.13, 0.2, 0.9, 2, 0.03); }
export const IVORY = 0xf7f3e8, EBONY = 0x121316;
export function pianoCase(width: number): THREE.Group {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new RoundedBoxGeometry(width + 0.7, 0.9, 0.8, 3, 0.08), MAT.black());
  back.position.set(width / 2 - 0.12, 0.3, -1.15); back.name = "tapa"; g.add(back);
  const felt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.04, 0.06), new THREE.MeshStandardMaterial({ color: 0x7a0f14, roughness: 0.9 }));
  felt.position.set(width / 2 - 0.12, 0.12, -0.74); g.add(felt);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.5, 1.9, 3, 0.08), MAT.black());
    cheek.position.set(sx < 0 ? -0.32 : width + 0.08, 0.1, -0.15); g.add(cheek);
  }
  const bed = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 0.2, 1.9), MAT.black());
  bed.position.set(width / 2 - 0.12, -0.2, -0.15); g.add(bed);
  return g;
}

