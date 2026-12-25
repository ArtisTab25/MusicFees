// Enlace de práctica: qué pasaje, a qué velocidad y desde qué ángulo. Va al final del enlace de la canción.
import type { Orbit } from "../modules/aprende/orbita";
export interface Pract { a: number; b: number; v: number; t: number; view?: string; orbit?: Orbit }
const VIEWS = ["tab", "player", "close", "full", "pluck"], num = (x: string, lo: number, hi: number) => { const n = Number(x); return x !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
export const packPract = (p: Pract) => `p=${p.a + 1}-${p.b + 1},${Math.round(p.v * 100)},${p.t + 1}${p.view ? `,${p.view}` : ""}${p.view && p.orbit ? `,${[p.orbit.yaw, p.orbit.pitch, p.orbit.zoom].map((x) => Math.round(x * 100)).join("_")}` : ""}`;
/** Lee lo que trae la dirección; si algo no cuadra, no hay pasaje (la canción se abre normal). */
export function readPract(hash: string): Pract | null {
  const m = hash.match(/[?&]p=([\w,.-]{3,60})/); if (!m) return null; const [r, v, t, view, o] = m[1].split(","), [a, b] = (r ?? "").split("-"), A = num(a, 1, 5000), B = num(b ?? "", 1, 5000), V = num(v ?? "", 10, 150), T = num(t ?? "", 1, 200); if (A == null || B == null || V == null || T == null || B < A) return null;
  const p: Pract = { a: A - 1, b: B - 1, v: V / 100, t: T - 1 }; if (view && VIEWS.includes(view)) { p.view = view; const q = (o ?? "").split("_").map((x) => num(x, -2000, 2000)); if (q.length === 3 && q.every((x) => x != null)) p.orbit = { yaw: q[0]! / 100, pitch: q[1]! / 100, zoom: q[2]! / 100, px: 0, py: 0 }; } return p;
}
