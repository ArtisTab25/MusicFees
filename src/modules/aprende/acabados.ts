// Acabados: madera con veta, barniz que oscurece siguiendo la orilla del cuerpo (como un sunburst de verdad), arce flameado y carey.
import * as THREE from "three";
import { curva, type P } from "./piezas";
export type Acabado = "sunburst" | "negro" | "cereza" | "miel" | "azul" | "natural" | "blanco";
export const ACABADOS: Record<Acabado, string> = { sunburst: "Sunburst", negro: "Negro", cereza: "Rojo cereza", miel: "Miel flameado", azul: "Azul noche", natural: "Natural", blanco: "Blanco hueso" };
interface Def { base: string; dark: string; light: string; rings: [string, number, number][]; side: number; flame?: boolean; solid?: boolean; guard: "carey" | "negro" | "blanco" }
export const DEF: Record<Acabado, Def> = {
  sunburst: { base: "#e0962f", dark: "#8a4a12", light: "#f4c063", rings: [["#8e1f0a", 1.35, 0.085], ["#120605", 0.62, 0.13]], side: 0x120706, guard: "carey" },
  negro: { base: "#0c0d10", dark: "#08090b", light: "#15171c", rings: [], side: 0x0b0c0f, solid: true, guard: "negro" },
  cereza: { base: "#7d140f", dark: "#3f0705", light: "#a92a1c", rings: [["#3a0604", 0.7, 0.05]], side: 0x5c0f0b, guard: "negro" },
  miel: { base: "#dd9a34", dark: "#a05a14", light: "#f6cf7c", rings: [["#8c3a0c", 1.3, 0.05], ["#3a1206", 0.42, 0.08]], side: 0x5a2410, flame: true, guard: "blanco" },
  azul: { base: "#1f4a86", dark: "#0f2850", light: "#3f74b8", rings: [["#0b1a38", 1.5, 0.08], ["#04070f", 0.7, 0.11]], side: 0x070d1c, flame: true, guard: "blanco" },
  natural: { base: "#cf9850", dark: "#93602a", light: "#e8bd7c", rings: [["#a8702e", 0.8, 0.02]], side: 0xc8965a, guard: "carey" },
  blanco: { base: "#ece4d0", dark: "#e0d6bd", light: "#f6f0e2", rings: [], side: 0xe6dcc6, solid: true, guard: "negro" },
};
/** Tapa pintada a la medida de la silueta. */
export function tapa(pts: P[], a: Acabado, seed = 1): THREE.Texture {
  const D = DEF[a], us = pts.map((p) => p[0]), vs = pts.map((p) => p[1]), pad = 0.35, u0 = Math.min(...us) - pad, v0 = Math.min(...vs) - pad, w = Math.max(...us) + pad - u0, d = Math.max(...vs) + pad - v0, W = 1024, H = Math.round((W * d) / w), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!, k = W / w;
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = D.base; g.fillRect(0, 0, W, H);
  if (!D.solid) {
    for (let i = 0; i < 260; i++) { const y = rnd() * H, amp = 3 + rnd() * 9, f = 0.003 + rnd() * 0.006, ph = rnd() * 6; g.strokeStyle = rnd() < 0.55 ? D.dark : D.light; g.globalAlpha = 0.05 + rnd() * 0.13; g.lineWidth = 0.6 + rnd() * 2.6; g.beginPath(); for (let x = 0; x <= W; x += 24) g.lineTo(x, y + Math.sin(x * f + ph) * amp); g.stroke(); }
    // Flameado: bandas atravesadas, en espejo a los dos lados de la unión.
    if (D.flame) for (let i = 0; i < 74; i++) { const x = (i / 74) * W * 1.04 - 10 + rnd() * 8, ww = 5 + rnd() * 10, sk = 14 + rnd() * 26, col = i % 2 ? D.light : D.dark; for (const s of [-1, 1]) { const q = g.createLinearGradient(x - ww, 0, x + ww, 0); q.addColorStop(0, "transparent"); q.addColorStop(0.5, col); q.addColorStop(1, "transparent"); g.fillStyle = q; g.globalAlpha = 0.3; g.save(); g.translate(0, H / 2); g.scale(1, s); g.transform(1, 0, sk / H, 1, 0, 0); g.fillRect(x - ww, 0, ww * 2, H / 2); g.restore(); } }
  }
  const e = curva(pts, 220); g.lineJoin = "round"; for (const [col, wide, al] of D.rings) { g.strokeStyle = col; for (let i = 0; i < 34; i++) { g.globalAlpha = al; g.lineWidth = Math.max(1, wide * 2 * k * (1 - i / 34)); g.beginPath(); e.forEach((p, j) => g[j ? "lineTo" : "moveTo"]((p.x - u0) * k, H - (p.y - v0) * k)); g.closePath(); g.stroke(); } }
  g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / w, 1 / d); t.offset.set(-u0 / w, -v0 / d); return t;
}
/** Carey: manchas ámbar y café sobre rojo oscuro. */
export function carey(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!; let r = 77; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280); g.fillStyle = "#3a0d08"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) { const x = rnd() * 512, y = rnd() * 512, a = 3 + rnd() * 17; g.fillStyle = ["#6a180b", "#8a2c10", "#160403", "#2a0705", "#a04a16"][Math.floor(rnd() * 5)]; g.globalAlpha = 0.22 + rnd() * 0.3; g.beginPath(); g.ellipse(x, y, a, a * (0.25 + rnd() * 0.4), 0.7 + rnd() * 0.8, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.22, 0.22); return t;
}
