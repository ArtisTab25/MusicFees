// Mezcla en un cuarto: dónde queda cada instrumento. Adelante suena más; a los lados se abre. Sin pantalla.
export interface Seat { vol: number; pan: number }
const c16 = (v: number) => Math.max(0, Math.min(16, v));
/** Lugar en el cuarto (0–1): `x` de izquierda a derecha, `y` del fondo (0) a tus pies (1). */
export const toSpot = (s: Seat) => ({ x: 0.1 + (c16(s.pan) / 16) * 0.8, y: 0.09 + (c16(s.vol) / 16) * 0.72 });
export const toSeat = (x: number, y: number): Seat => ({ pan: Math.round(c16(((x - 0.1) / 0.8) * 16)), vol: Math.round(c16(((y - 0.09) / 0.72) * 16)) });
export type Role = "drums" | "perc" | "bass" | "voice" | "guitar" | "keys" | "other";
export function roleOf(program: number, drums: boolean, name: string): Role { if (drums) return /percu|conga|bong|timbal|g[üu]iro|maraca|clave|tambor/i.test(name) ? "perc" : "drums"; if (/voz|canto|melod[ií]a|solista/i.test(name) || (program >= 52 && program < 55)) return "voice"; if (program >= 32 && program < 40) return "bass"; if (program >= 24 && program < 32) return "guitar"; return program < 24 ? "keys" : "other"; }
/** Acomodo de partida, como una banda en el escenario: base y voz al centro, lo demás repartido a los lados. */
export function bandSeats(roles: Role[]): Seat[] {
  const sides: Record<string, number[]> = { guitar: [4, 12, 2, 14], keys: [11, 5, 13, 3], other: [13, 3, 10, 6], perc: [12, 4, 14, 2] }, used: Record<string, number> = {}, one = roles.filter((r) => !["drums", "bass"].includes(r)).length === 1;
  return roles.map((r) => { if (r === "drums") return { vol: 12, pan: 8 }; if (r === "bass") return { vol: 13, pan: 8 }; if (r === "voice") return { vol: 15, pan: 8 }; if (one) return { vol: 13, pan: 8 }; const k = used[r] = (used[r] ?? -1) + 1, p = sides[r][k % 4]; return { vol: r === "guitar" ? 12 : r === "perc" ? 10 : 11, pan: p }; });
}
/** Dicho con palabras, para lector de pantalla y para el rótulo. */
export function seatText(s: Seat): string { const d = s.pan - 8, side = d === 0 ? "al centro" : `${Math.abs(d) <= 2 ? "un poco " : Math.abs(d) >= 7 ? "todo " : ""}a la ${d < 0 ? "izquierda" : "derecha"}`; return `${s.vol === 0 ? "en silencio" : `volumen ${s.vol} de 16`}, ${side}`; }
/** Fichas encimadas: se separan en pantalla (la raya marca su lugar real). `size` en las mismas unidades que x, y. */
export function spread(p: { x: number; y: number }[], w: number, h: number, size: number, fixed = -1): { x: number; y: number }[] {
  const q = p.map((v) => ({ x: v.x * w, y: v.y * h })); for (let k = 0; k < 60; k++) { let moved = false; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { let dx = q[j].x - q[i].x, dy = q[j].y - q[i].y; let d = Math.hypot(dx, dy); if (d >= size - 0.5) continue; if (d < 1) { dx = j % 2 ? 1 : -1; dy = 0.35 * (j - i); d = Math.hypot(dx, dy); } const m = (size - Math.min(d, size)) / 2 + 0.3, ux = dx / d, uy = dy / d; moved = true; if (i !== fixed) { q[i].x -= ux * m * (j === fixed ? 2 : 1); q[i].y -= uy * m * (j === fixed ? 2 : 1); } if (j !== fixed) { q[j].x += ux * m * (i === fixed ? 2 : 1); q[j].y += uy * m * (i === fixed ? 2 : 1); } } for (const v of q) { v.x = Math.max(size / 2, Math.min(w - size / 2, v.x)); v.y = Math.max(size / 2, Math.min(h - size / 2, v.y)); } if (!moved) break; } return q;
}
