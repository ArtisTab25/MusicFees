// Cambios dibujados: volumen, paneo y efectos que se mueven a lo largo de la canción. Las mismas cuentas sirven
// para tocar en vivo y para exportar, así lo que se oye es lo que se graba.
export type Lane = "vol" | "pan" | "reverb" | "delay" | "chorus" | "filter";
/** [posición, valor]: la posición es compás + fracción (4.5 = a la mitad del quinto compás); el valor va de 0 a 10. */
export type Pt = [number, number];
export type Lanes = Partial<Record<Lane, Pt[]>>;
/** Un compás tal como suena (con repeticiones), en segundos. */
export interface Occ { bar: number; t0: number; t1: number }

export const LANES: { id: Lane; name: string; rest: number; lo: string; hi: string; mid?: string }[] = [
  { id: "vol", name: "Volumen", rest: 10, lo: "Silencio", hi: "Normal" }, { id: "pan", name: "Paneo", rest: 5, lo: "Izquierda", hi: "Derecha", mid: "Centro" },
  { id: "reverb", name: "Reverb", rest: 0, lo: "Seco", hi: "Lejos" }, { id: "delay", name: "Delay", rest: 0, lo: "Sin eco", hi: "Mucho eco" },
  { id: "chorus", name: "Chorus", rest: 0, lo: "Seco", hi: "Ancho" }, { id: "filter", name: "Filtro", rest: 10, lo: "Cerrado", hi: "Abierto" },
];
const IDS = new Set<string>(LANES.map((l) => l.id)), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), r3 = (v: number) => Math.round(v * 1000) / 1000;
export const isLane = (x: unknown): x is Lane => typeof x === "string" && IDS.has(x);
/** Puntos válidos, en orden y dentro de la canción. */
export function fixPts(p: unknown, bars = Infinity): Pt[] {
  if (!Array.isArray(p)) return []; const out = p.filter((x): x is Pt => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] >= 0 && x[0] <= bars).map((x): Pt => [r3(x[0]), Math.round(clamp(x[1], 0, 10) * 100) / 100]);
  return out.sort((a, b) => a[0] - b[0]).slice(0, 4000);
}
export function valueAt(p: Pt[], pos: number): number {
  if (!p.length) return 0; if (pos <= p[0][0]) return p[0][1]; let a = 0, b = p.length - 1; if (pos >= p[b][0]) return p[b][1];
  while (b - a > 1) { const m = (a + b) >> 1; if (p[m][0] <= pos) a = m; else b = m; } const [x0, y0] = p[a], [x1, y1] = p[b]; return x1 > x0 ? y0 + ((y1 - y0) * (pos - x0)) / (x1 - x0) : y1;
}
/** Quita los puntos que no cambian el dibujo (Douglas–Peucker, con la altura en unidades de valor). */
export function thin(p: Pt[], eps = 0.12): Pt[] {
  if (p.length < 3) return p.slice(); const keep = new Set([0, p.length - 1]), st: [number, number][] = [[0, p.length - 1]];
  while (st.length) { const [a, b] = st.pop()!; let far = eps, at = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs(p[i][1] - valueAt([p[a], p[b]], p[i][0])); if (d > far) { far = d; at = i; } } if (at > 0) { keep.add(at); st.push([a, at], [at, b]); } } return p.filter((_, i) => keep.has(i));
}
const EDGE = 0.02;
/** Pone un trazo del dedo encima: cambia solo el tramo trazado, lo demás queda como estaba. */
export function draw(p: Pt[], trace: Pt[], rest: number, bars: number): Pt[] {
  const by = new Map<number, number>(); for (const [x, y] of trace) by.set(r3(clamp(x, 0, bars)), y); const t = fixPts([...by].map(([x, y]) => [x, y])); if (!t.length) return p; const a = t[0][0], b = t[t.length - 1][0], was = (x: number) => (p.length ? valueAt(p, x) : rest), out: Pt[] = p.filter(([x]) => x < a - EDGE || x > b + EDGE);
  if (a > EDGE) out.push([a - EDGE, was(a - EDGE)]); if (b < bars - EDGE) out.push([b + EDGE, was(b + EDGE)]); return thin(fixPts([...out, ...thin(t)], bars), 0.02);
}
/** Al meter o quitar un compás los cambios siguen a su música. */
export function shiftPts(p: Pt[], at: number, d: 1 | -1): Pt[] { return d > 0 ? p.map(([x, y]) => [x >= at ? x + 1 : x, y]) : p.filter(([x]) => x < at || x >= at + 1).map(([x, y]) => [x >= at + 1 ? x - 1 : x, y]); }

/** Los cambios en segundos, con cada repetición en su lugar. */
export function timeline(p: Pt[], occ: Occ[]): Pt[] {
  const out: Pt[] = [], put = (t: number, v: number) => { const l = out[out.length - 1]; if (l && t <= l[0]) { if (Math.abs(l[1] - v) < 1e-6) return; t = l[0] + 0.012; } out.push([t, v]); }; // un brinco dura 12 ms: sin chasquido
  for (const o of occ) { const at = (x: number) => o.t0 + (x - o.bar) * (o.t1 - o.t0); put(o.t0, valueAt(p, o.bar)); for (const [x, v] of p) if (x > o.bar && x < o.bar + 1) put(at(x), v); put(o.t1, valueAt(p, o.bar + 1)); } return out;
}
export const LAW = {
  vol: (v: number) => (v / 10) ** 2,
  /** Igual potencia, con el centro intacto: el mismo reparto que hace el sintetizador. */
  panL: (v: number) => Math.SQRT2 * Math.cos((v / 10) * Math.PI / 2), panR: (v: number) => Math.SQRT2 * Math.sin((v / 10) * Math.PI / 2),
  reverb: (v: number) => (v / 10) * 0.7, delay: (v: number) => (v / 10) * 0.5, chorus: (v: number) => (v / 10) * 0.7, filter: (v: number) => 200 * 100 ** (v / 10),
};
const STEP = 0.08;
/** [momento, valor ya convertido] desde `from`: puntos suficientes para que unirlos con rectas suene igual que la curva. */
export function ramps(tl: Pt[], law: (v: number) => number, from = 0): Pt[] {
  const out: Pt[] = [[from, law(valueAt(tl, from))]]; let [t, v] = [from, valueAt(tl, from)];
  for (const [x, y] of tl) { if (x <= from) continue; const n = Math.abs(y - v) < 1e-6 ? 1 : Math.max(1, Math.min(4000, Math.ceil((x - t) / STEP))); for (let i = 1; i <= n; i++) out.push([t + ((x - t) * i) / n, law(v + ((y - v) * i) / n)]); t = x; v = y; } return out;
}
/** Programa un parámetro de audio: en el segundo `song` de la canción cuando el reloj marca `ctx`. */
export function schedule(param: AudioParam, tl: Pt[], law: (v: number) => number, song: number, ctx: number, rate = 1) { param.cancelScheduledValues(0); const r = ramps(tl, law, song); param.setValueAtTime(r[0][1], ctx); for (let i = 1; i < r.length; i++) param.linearRampToValueAtTime(r[i][1], ctx + (r[i][0] - song) / rate); }
