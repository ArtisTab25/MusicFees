// Qué tan a tiempo tocas (4.12): junta cada golpe con su nota, dice si vas adelantado, atrasado, parejo o disparejo y
// guarda en qué partes del tiempo te adelantas o te atrasas. Puro, salvo el guardado. Milisegundos: + es tarde.
export type Sub = "tiempo" | "mitad" | "cuartos" | "tercios";
export const SUB_NAME: Record<Sub, string> = { tiempo: "En el tiempo", mitad: "En la «y» (la mitad)", cuartos: "Semicorcheas sueltas", tercios: "Tresillos" };
/** En qué parte del tiempo cae: `off` desde el inicio del tiempo y `len` su largo, en la misma unidad. */
export function subOf(off: number, len: number): Sub | null {
  const f = (((off / len) % 1) + 1) % 1, near = (x: number) => Math.abs(f - x) < 0.02; if (near(0) || near(1)) return "tiempo"; if (near(0.5)) return "mitad"; if (near(0.25) || near(0.75)) return "cuartos"; if (near(1 / 3) || near(2 / 3)) return "tercios"; return null;
}
export const median = (l: number[]) => { if (!l.length) return 0; const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Empareja en orden: cada nota con un golpe a lo más a `tol` ms, cada golpe una vez, con el menor corrimiento total.
 *  `same`: si el golpe es de esa nota (una equivocada cuesta más, pero cuenta para el tiempo). Devuelve el golpe de cada nota o -1. */
export function align(exp: number[], got: number[], tol: number, same: (e: number, g: number) => boolean = () => true): number[] {
  const n = exp.length, m = got.length, C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), W = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)), miss = tol * 1.2, extra = tol * 0.6;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (!i && !j) continue; let best = Infinity, w = 0;
    if (i && C[i - 1][j] + miss < best) { best = C[i - 1][j] + miss; w = 1; }
    if (j && C[i][j - 1] + extra < best) { best = C[i][j - 1] + extra; w = 2; }
    if (i && j) { const d = Math.abs(got[j - 1] - exp[i - 1]); if (d <= tol) { const c = C[i - 1][j - 1] + d + (same(i - 1, j - 1) ? 0 : tol * 0.7); if (c <= best) { best = c; w = 3; } } }
    C[i][j] = best; W[i][j] = w;
  }
  const out = Array<number>(n).fill(-1); let i = n, j = m; while (i || j) { const w = W[i][j]; if (w === 3) { out[i - 1] = j - 1; i--; j--; } else if (w === 1) i--; else j--; } return out;
}

export type Feel = "parejo" | "adelantado" | "atrasado" | "disparejo" | "corres" | "frenas" | "pocas";
export interface Pulse { feel: Feel; /** corrimiento típico (ms) */ mid: number; /** cuánto varía alrededor de eso (ms) */ spread: number; /** cuánto se mueve de la primera a la última nota (ms) */ drift: number; n: number }
/** Al leer una grabación, el ataque sale unos 10 ms antes de donde se oye (medido con bajo y guitarra): se suma. */
export const PRONTO = 10;
export const LIMITS = { /** menos que esto casi no se oye */ off: 25, spread: 35, drift: 60 };
/** `devs`: desvío de cada nota tocada, en orden, con su momento (ms). */
export function feel(devs: { t: number; d: number }[]): Pulse {
  const n = devs.length, D = devs.map((x) => x.d), mid = median(D); if (n < 4) return { feel: "pocas", mid: Math.round(mid), spread: 0, drift: 0, n };
  // Pendiente típica (Theil-Sen): una nota muy corrida no la cambia.
  const sl: number[] = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (devs[j].t > devs[i].t) sl.push((D[j] - D[i]) / (devs[j].t - devs[i].t)); const k = median(sl), span = devs[n - 1].t - devs[0].t, tm = median(devs.map((x) => x.t));
  const rest = devs.map((x) => x.d - mid - k * (x.t - tm)), spread = 1.4826 * median(rest.map(Math.abs)), drift = k * span, r = { mid: Math.round(mid), spread: Math.round(spread), drift: Math.round(drift), n };
  // El corrimiento cuenta si es más grande que lo que daría la pura variación.
  const sure = (2 * 1.253 * spread) / Math.sqrt(n);
  if (n >= 8 && Math.abs(drift) >= LIMITS.drift && Math.abs(drift) > spread * 1.5) return { ...r, feel: drift < 0 ? "corres" : "frenas" };
  if (Math.abs(mid) >= LIMITS.off && Math.abs(mid) > sure) return { ...r, feel: mid < 0 ? "adelantado" : "atrasado" };
  return { ...r, feel: spread > LIMITS.spread ? "disparejo" : "parejo" };
}
export function feelText(p: Pulse): string {
  const a = Math.abs(p.mid);
  return p.feel === "pocas" ? "Faltan notas para decirte cómo vas de tiempo: toca al menos cuatro." : p.feel === "adelantado" ? `Vas adelantado: unos ${a} ms antes del pulso.` : p.feel === "atrasado" ? `Vas atrasado: unos ${a} ms después del pulso.`
    : p.feel === "corres" ? `Te vas acelerando: al final ibas ${Math.abs(p.drift)} ms más adelante que al empezar.` : p.feel === "frenas" ? `Te vas frenando: al final ibas ${Math.abs(p.drift)} ms más atrás que al empezar.`
    : p.feel === "disparejo" ? `En promedio vas con el pulso, pero disparejo: las notas se mueven unos ${p.spread} ms.` : "Vas parejo y con el pulso.";
}

// ---------- mapa ----------
export interface Note { sub: Sub | null; d: number }
/** Una toma ya resumida: por parte del tiempo, cuántas notas, su corrimiento y su variación. */
export interface Toma { t: number; bpm: number; mid: number; s: Partial<Record<Sub, [n: number, mid: number, spread: number]>> }
export function resume(notes: Note[], bpm: number, t: number): Toma | null {
  if (notes.length < 4) return null; const s: Toma["s"] = {};
  for (const k of Object.keys(SUB_NAME) as Sub[]) { const l = notes.filter((x) => x.sub === k).map((x) => x.d); if (l.length < 2) continue; const m = median(l); s[k] = [l.length, Math.round(m), Math.round(1.4826 * median(l.map((x) => Math.abs(x - m))))]; }
  return Object.keys(s).length ? { t, bpm: Math.round(bpm), mid: Math.round(median(notes.map((x) => x.d))), s } : null;
}
export interface Row { sub: Sub; n: number; /** respecto del clic */ abs: number; /** respecto de tus propias notas «en el tiempo» */ rel: number | null; spread: number }
/** Junta las tomas pesando por notas. `rel` no depende del retraso del aparato: compara contigo mismo dentro de cada toma. */
export function mapa(ts: Toma[]): Row[] {
  const out: Row[] = [];
  for (const sub of Object.keys(SUB_NAME) as Sub[]) {
    let n = 0, a = 0, sp = 0, rn = 0, r = 0; for (const t of ts) { const x = t.s[sub]; if (!x) continue; n += x[0]; a += x[0] * x[1]; sp += x[0] * x[2]; const base = t.s.tiempo; if (sub !== "tiempo" && base) { rn += x[0]; r += x[0] * (x[1] - base[1]); } }
    if (n) out.push({ sub, n, abs: Math.round(a / n), rel: rn ? Math.round(r / rn) : null, spread: Math.round(sp / n) });
  }
  return out;
}
export const MIN = 12;
/** Lo más útil que dice el mapa, en una frase. */
export function mapaText(rows: Row[]): string {
  const ok = rows.filter((r) => r.n >= MIN); if (!ok.length) return "Todavía faltan notas para decir algo seguro. Toca una lección con ritmo o grábate encima.";
  const w = ok.filter((r) => r.rel !== null).sort((a, b) => Math.abs(b.rel!) - Math.abs(a.rel!))[0]; if (w && Math.abs(w.rel!) >= 15) return `${SUB_NAME[w.sub]}: caes ${Math.abs(w.rel!)} ms ${w.rel! < 0 ? "antes" : "después"} de lo que tu propio pulso pide.`;
  const v = ok.slice().sort((a, b) => b.spread - a.spread)[0]; return v.spread > LIMITS.spread ? `${SUB_NAME[v.sub]}: es donde más te mueves, unos ${v.spread} ms.` : "Vas parejo en todas las partes del tiempo que has tocado.";
}
const KEY = "mf:pulso", KEEP = 80, int = (x: unknown) => typeof x === "number" && Number.isFinite(x);
export function fixTomas(o: unknown): Toma[] { return !Array.isArray(o) ? [] : (o as Toma[]).filter((x) => x && int(x.t) && int(x.bpm) && int(x.mid) && x.s && typeof x.s === "object").map((x) => ({ t: x.t, bpm: x.bpm, mid: x.mid, s: Object.fromEntries(Object.entries(x.s).filter(([k, v]) => k in SUB_NAME && Array.isArray(v) && v.length === 3 && v.every(int))) })).slice(-KEEP); }
export function loadTomas(): Toma[] { try { return fixTomas(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return []; } }
export function addToma(notes: Note[], bpm: number, now = Date.now()) { const x = resume(notes, bpm, now); if (!x) return; try { localStorage.setItem(KEY, JSON.stringify([...loadTomas(), x].slice(-KEEP))); } catch { /* sin espacio */ } }
export function clearTomas() { try { localStorage.removeItem(KEY); } catch { /* nada */ } }

// ---------- ejercicios ----------
export interface Paso { from: number; to: number; speed: number; text: string }
/** Parte un pasaje en pasos cortos: cada pedazo lento, cada par unido y al final completo hasta su velocidad.
 *  `cuts`: ticks donde se puede partir (inicios de tiempo o de compás), con el final incluido. */
export function pasos(cuts: number[], name: (from: number, to: number) => string): Paso[] {
  const c = [...new Set(cuts)].sort((a, b) => a - b), n = c.length - 1; if (n < 1) return []; const parts = Math.min(4, n), at = Array.from({ length: parts + 1 }, (_, i) => c[Math.round((i * n) / parts)]), out: Paso[] = [];
  const add = (a: number, z: number, speed: number, t = "") => out.push({ from: at[a], to: at[z], speed, text: t || name(at[a], at[z]) });
  if (parts === 1) { for (const s of [0.6, 0.8, 1]) add(0, 1, s); return out; }
  for (let i = 0; i < parts; i++) { add(i, i + 1, 0.6); if (i) add(i - 1, i + 1, 0.7, `Une: ${name(at[i - 1], at[i + 1])}`); }
  for (const s of [0.7, 0.85, 1]) add(0, parts, s, `Completo: ${name(at[0], at[parts])}`); return out;
}

// ---------- marco de compases ----------
export interface Marco { /** clics: dónde caen (negras) y qué tan fuertes, 2 = primer tiempo, 1 = grupo, 0 = tiempo */ clicks: { at: number; lv: 0 | 1 | 2 }[]; /** inicio y largo de cada pulso */ pulses: { at: number; len: number }[]; /** largo total */ end: number; /** clics de entrada: un compás como el primero */ entry: { at: number; lv: 0 | 1 | 2 }[]; entryLen: number }
/** Los clics de unos compases seguidos. En 6/8 o 7/8 suenan las corcheas y el pulso es el grupo. */
export function marco(bars: { groups: number[]; den: number }[]): Marco {
  const one = (b: { groups: number[]; den: number }, at0: number) => { const u = 4 / b.den, by = b.groups.some((g) => g > 1), clicks: Marco["clicks"] = [], pulses: Marco["pulses"] = []; let k = 0; b.groups.forEach((g, i) => { pulses.push({ at: at0 + k * u, len: g * u }); for (let j = 0; j < g; j++) clicks.push({ at: at0 + (k + j) * u, lv: j ? 0 : i ? (by ? 1 : 0) : 2 }); k += g; }); return { clicks, pulses, len: k * u }; };
  const out: Marco = { clicks: [], pulses: [], end: 0, entry: [], entryLen: 0 }; if (!bars.length) return out; const e = one(bars[0], 0); out.entry = e.clicks; out.entryLen = e.len;
  for (const b of bars) { const x = one(b, out.end); out.clicks.push(...x.clicks); out.pulses.push(...x.pulses); out.end += x.len; } return out;
}
/** En qué parte de su pulso cae. En un grupo de dos o cuatro corcheas se cuenta por negra. */
export function subAt(m: Marco, at: number): Sub | null { let p = m.pulses[0]; for (const x of m.pulses) if (x.at <= at + 1e-6) p = x; return p ? subOf(at - p.at, Math.abs(p.len - 1.5) < 1e-6 ? 1.5 : Math.min(1, p.len)) : null; }
