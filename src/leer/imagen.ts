// Lo que se hace con los puntos de la imagen antes de leerla: fondo parejo, tinta oscura sobre blanco, hoja derecha, y
// encontrar las tablaturas de guiones. Sin pantalla ni red: se prueba con imágenes hechas a mano.
export interface Gray { w: number; h: number; /** 0 = tinta, 255 = papel */ d: Uint8Array }
export interface Box { x0: number; y0: number; x1: number; y1: number }
export const INK = 140;

/** De colores a tinta sobre papel. Los fondos oscuros se voltean y las sombras de una foto se emparejan. */
export function toGray(px: Uint8ClampedArray | Uint8Array, w: number, h: number): Gray & { dark: boolean } {
  const n = w * h, lum = new Uint32Array(256); for (let i = 0; i < n; i += 7) lum[(px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8]++;
  let s = 0, mid = 0, tot = 0; for (const v of lum) tot += v; while (s < tot / 2) s += lum[mid++]; const dark = mid < 115, d = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; d[i] = dark ? 255 - Math.max(r, g, b) : Math.min(r, g, b); }
  // El papel de cada zona: el tono claro más común en cuadros de 48 puntos.
  const S = 48, gw = Math.ceil(w / S), gh = Math.ceil(h / S), bg = new Float32Array(gw * gh), hist = new Uint32Array(256);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    hist.fill(0); let c = 0; for (let y = gy * S; y < Math.min(h, gy * S + S); y += 2) for (let x = gx * S; x < Math.min(w, gx * S + S); x += 2) { hist[d[y * w + x]]++; c++; }
    let k = 255, a = 0; while (k > 0 && a < c * 0.25) a += hist[k--]; bg[gy * gw + gx] = Math.max(60, k + 1);
  }
  const at = (gx: number, gy: number) => bg[Math.min(gh - 1, Math.max(0, gy)) * gw + Math.min(gw - 1, Math.max(0, gx))];
  for (let y = 0; y < h; y++) { const fy = y / S - 0.5, y0 = Math.floor(fy), ty = fy - y0; for (let x = 0; x < w; x++) { const fx = x / S - 0.5, x0 = Math.floor(fx), tx = fx - x0, v = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty, i = y * w + x; d[i] = Math.min(255, Math.round((d[i] * 250) / v)); } }
  return { w, h, d, dark };
}
/** Cuántos grados está chueca la hoja (entre −4 y 4): el giro donde los renglones quedan más marcados. */
export function skew(g: Gray): number {
  const k = Math.max(1, Math.floor(g.w / 600)), pts: [number, number][] = []; for (let y = 0; y < g.h; y += k) for (let x = 0; x < g.w; x += k) if (g.d[y * g.w + x] < INK) pts.push([x / k, y / k]);
  if (pts.length < 200) return 0; const H = Math.ceil(g.h / k) + 100;
  const score = (deg: number) => { const t = Math.tan((deg * Math.PI) / 180), r = new Float64Array(H); for (const [x, y] of pts) { const q = Math.round(y - x * t) + 50; if (q >= 0 && q < H) r[q]++; } let s = 0; for (const v of r) s += v * v; return s; };
  let best = 0, top = score(0) * 1.03; for (let a = -4; a <= 4; a += 0.5) { const s = score(a); if (s > top) { top = s; best = a; } } if (best) for (const a of [best - 0.25, best + 0.25]) { const s = score(a); if (s > top) { top = s; best = a; } }
  return best;
}
/** Endereza la hoja `deg` grados. */
export function turn(g: Gray, deg: number): Gray {
  if (!deg) return g; const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), d = new Uint8Array(g.w * g.h).fill(255), cx = g.w / 2, cy = g.h / 2;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const u = cx + (x - cx) * c - (y - cy) * s, v = cy + (x - cx) * s + (y - cy) * c, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.w - 1 || j >= g.h - 1) continue; const p = u - i, q = v - j, o = j * g.w + i; d[y * g.w + x] = (g.d[o] * (1 - p) + g.d[o + 1] * p) * (1 - q) + (g.d[o + g.w] * (1 - p) + g.d[o + g.w + 1] * p) * q; }
  return { w: g.w, h: g.h, d };
}
export function crop(g: Gray, b: Box, pad = 0): Gray {
  const x0 = Math.floor(b.x0) - pad, y0 = Math.floor(b.y0) - pad, w = Math.ceil(b.x1) + pad - x0, h = Math.ceil(b.y1) + pad - y0, d = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y++) { const sy = y + y0; if (sy < 0 || sy >= g.h) continue; for (let x = 0; x < w; x++) { const sx = x + x0; if (sx >= 0 && sx < g.w) d[y * w + x] = g.d[sy * g.w + sx]; } } return { w, h, d };
}
export function blank(g: Gray, b: Box) { for (let y = Math.max(0, b.y0); y < Math.min(g.h, b.y1); y++) g.d.fill(255, y * g.w + Math.max(0, b.x0), y * g.w + Math.min(g.w, b.x1)); }
/** Al doble de tamaño (promediando): la letra chica de una captura se lee mejor. */
export function double(g: Gray): Gray {
  const w = g.w * 2, h = g.h * 2, d = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const v = Math.max(0, (y - 0.5) / 2), j = Math.min(g.h - 1, Math.floor(v)), j1 = Math.min(g.h - 1, j + 1), q = v - j; for (let x = 0; x < w; x++) { const u = Math.max(0, (x - 0.5) / 2), i = Math.min(g.w - 1, Math.floor(u)), i1 = Math.min(g.w - 1, i + 1), p = u - i; d[y * w + x] = (g.d[j * g.w + i] * (1 - p) + g.d[j * g.w + i1] * p) * (1 - q) + (g.d[j1 * g.w + i] * (1 - p) + g.d[j1 * g.w + i1] * p) * q; } } return { w, h, d };
}
/** Pone recortes en fila, separados y a la misma línea, para leerlos de un jalón. Regresa dónde quedó cada uno. */
export function strip(parts: Gray[], gap: number): { img: Gray; at: { a: number; z: number }[] } {
  const h = Math.max(1, ...parts.map((p) => p.h)) + 24, w = parts.reduce((n, p) => n + p.w + gap, gap), d = new Uint8Array(w * h).fill(255), at: { a: number; z: number }[] = []; let x = gap;
  for (const p of parts) { for (let y = 0; y < p.h; y++) d.set(p.d.subarray(y * p.w, (y + 1) * p.w), (y + 12) * w + x); at.push({ a: x, z: x + p.w }); x += p.w + gap; } return { img: { w, h, d }, at };
}
/** Tramos con tinta a lo ancho de una franja, con el alto real de cada uno. */
export function runs(g: Gray, y0: number, y1: number, x0 = 0, x1 = g.w): Box[] {
  y0 = Math.floor(y0); y1 = Math.ceil(y1); x0 = Math.floor(x0); x1 = Math.ceil(x1); const out: Box[] = []; let cur: Box | null = null;
  for (let x = x0; x < x1; x++) { let a = -1, z = -1; for (let y = Math.max(0, y0); y < Math.min(g.h, y1); y++) if (g.d[y * g.w + x] < INK) { if (a < 0) a = y; z = y; } if (a < 0) { if (cur) { out.push(cur); cur = null; } } else if (cur) { cur.x1 = x + 1; cur.y0 = Math.min(cur.y0, a); cur.y1 = Math.max(cur.y1, z + 1); } else cur = { x0: x, y0: a, x1: x + 1, y1: z + 1 }; }
  if (cur) out.push(cur); return out;
}
/** Renglones con tinta, por alto parecido al de la letra (`tall`). */
export function bands(g: Gray, tall: number): Box[] {
  const out: Box[] = []; let a = -1; for (let y = 0; y <= g.h; y++) { let n = 0; if (y < g.h) for (let x = 0; x < g.w && n < 2; x++) if (g.d[y * g.w + x] < INK) n++; if (n >= 2 && a < 0) a = y; if (n < 2 && a >= 0) { if (y - a >= tall * 0.45 && y - a <= tall * 1.8) out.push({ x0: 0, x1: g.w, y0: a, y1: y }); a = -1; } } return out;
}
/** Junta tramos vecinos (letras de una misma palabra). */
export const group = (r: Box[], gap: number): Box[] => { const out: Box[] = []; for (const b of r) { const l = out[out.length - 1]; if (l && b.x0 - l.x1 < gap) { l.x1 = b.x1; l.y0 = Math.min(l.y0, b.y0); l.y1 = Math.max(l.y1, b.y1); } else out.push({ ...b }); } return out; };

export interface TabFound { box: Box; /** centro de cada cuerda */ ys: number[]; /** ancho de un carácter */ cell: number; /** donde empiezan los guiones */ x0: number; half: number }
const median = (l: number[]) => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
/** Tablaturas escritas con guiones: 4 a 8 renglones a la misma distancia, llenos de rayitas iguales y parejas. */
export function findTabs(g: Gray): TabFound[] {
  // Una cuerda se delata por sus guiones: muchas rayitas del mismo largo y a la misma altura.
  const rows: { y: number; cell: number; x0: number; x1: number; h: number; full: number }[] = [];
  for (let y = 1; y < g.h - 1; y++) {
    const dash: { a: number; z: number }[] = []; let a = -1;
    for (let x = 0; x <= g.w; x++) { const on = x < g.w && g.d[y * g.w + x] < INK; if (on && a < 0) a = x; if (!on && a >= 0) { if (x - a >= 3 && x - a < g.w / 12) dash.push({ a, z: x }); a = -1; } }
    if (dash.length < 6) continue; const len = median(dash.map((d) => d.z - d.a));
    // Un guion está solo: arriba y abajo no hay nada. Así un renglón de letra no se confunde con una cuerda.
    const off = Math.max(3, Math.round(len * 0.55)), free = (x: number) => [y - off, y + off].every((q) => q < 0 || q >= g.h || g.d[q * g.w + x] >= INK), same = dash.filter((d) => Math.abs(d.z - d.a - len) <= Math.max(1, len * 0.25) && free((d.a + d.z) >> 1)); if (same.length < 6 || same.length < dash.length * 0.45) continue;
    // El paso de la cuadrícula: la distancia más corta que se repite entre guiones seguidos.
    const gaps = same.slice(1).map((d, i) => d.a - same[i].a), close = (v: number) => gaps.filter((q) => Math.abs(q - v) <= Math.max(1, v * 0.12)), low = gaps.filter((v) => v > len && close(v).length >= Math.max(3, gaps.length * 0.2)).sort((p, q) => p - q)[0], near = low ? close(low) : []; if (!low || low > len * 4) continue;
    const step = near.reduce((n, v) => n + v, 0) / near.length, cells = gaps.map((v) => Math.max(1, Math.round(v / step))); if (gaps.filter((v, i) => Math.abs(v - cells[i] * step) <= step * 0.2).length < gaps.length * 0.8) continue;
    const i0 = Math.max(0, gaps.findIndex((_, i) => cells[i] <= 2 && (cells[i + 1] ?? 1) <= 3)), first = i0 && gaps.length > 6 ? i0 : cells[0] >= 2 && cells[1] === 1 && cells[2] === 1 ? 1 : i0;
    const l = rows[rows.length - 1]; if (l && y - l.y - l.h <= 1) { l.h = y - l.y; continue; }
    rows.push({ y, cell: (same[same.length - 1].a - same[0].a) / cells.reduce((n, v) => n + v, 0), x0: same[first].a + len / 2, x1: same[same.length - 1].z, h: 0, full: same.length / (1 + cells.reduce((n, v) => n + v, 0)) });
  }
  const out: TabFound[] = []; let i = 0;
  while (i < rows.length) {
    let j = i + 1; const d0 = j < rows.length ? rows[j].y - rows[i].y : 0, ok = d0 > rows[i].cell * 1.1;
    while (ok && j < rows.length && j - i < 8 && d0 < rows[i].cell * 6 && Math.abs(rows[j].y - rows[j - 1].y - d0) <= Math.max(3, d0 * 0.16)) j++;
    // En una tablatura la mayoría de las cuerdas son casi puros guiones.
    if (j - i >= 4 && rows.slice(i, j).filter((r) => r.full > 0.7).length >= (j - i) / 2) { const l = rows.slice(i, j), cell = l.reduce((m, r) => (r.x1 - r.x0 > m.x1 - m.x0 ? r : m)).cell, ys = l.map((r) => r.y + r.h / 2), half = Math.floor(d0 / 2); out.push({ box: { x0: 0, y0: Math.floor(ys[0] - half), x1: g.w, y1: Math.ceil(ys[ys.length - 1] + half) }, ys, cell, x0: Math.min(...l.map((r) => r.x0)), half }); i = j; } else i++;
  }
  return out;
}
/** ¿Es una hoja con pentagramas dibujados? Tres o más líneas largas, parejas y seguidas, varias veces en la página. */
export function staffLines(g: Gray): number {
  const ys: number[] = []; for (let y = 0; y < g.h; y++) { let n = 0; for (let x = 0; x < g.w; x += 2) if (g.d[y * g.w + x] < 200) n++; if (n > (g.w / 2) * 0.5 && (!ys.length || y - ys[ys.length - 1] > 3)) ys.push(y); }
  let k = 0; for (let i = 0; i + 2 < ys.length; ) { const d = ys[i + 1] - ys[i]; if (d < g.w / 20 && Math.abs(ys[i + 2] - ys[i + 1] - d) <= Math.max(2, d * 0.15)) { k++; i += 3; while (i < ys.length && ys[i] - ys[i - 1] < d * 1.3) i++; } else i++; } return k;
}
/** La imagen en un formato que el lector entiende sin más bibliotecas (PGM). */
export function pgm(g: Gray): Uint8Array { const head = new TextEncoder().encode(`P5\n${g.w} ${g.h}\n255\n`), out = new Uint8Array(head.length + g.d.length); out.set(head); out.set(g.d, head.length); return out; }
