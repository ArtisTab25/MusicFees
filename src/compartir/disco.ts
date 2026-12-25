// Proyecto de disco: canciones en orden, qué le falta a cada una, meta y pendientes. Se guarda en este equipo.
export const FASES = [["letra", "Letra"], ["arreglo", "Arreglo"], ["graba", "Grabación"], ["mezcla", "Mezcla"]] as const;
export type Fase = (typeof FASES)[number][0];
export interface Pista { id: string; title: string; done: Fase[] }
export interface Disco { id: string; title: string; goal: string; list: Pista[]; todo: { text: string; done: boolean }[]; t: number }
export interface Ficha { key?: string; bpm?: number; secs?: number }
const KEY = "mf:discos", str = (x: unknown, n: number) => String(x ?? "").slice(0, n), IDS = new Set<string>(FASES.map(([k]) => k));
export function fixDiscos(o: unknown): Disco[] { return (Array.isArray(o) ? o : []).filter((d) => d && typeof d.id === "string").slice(0, 50).map((d): Disco => ({ id: d.id, title: str(d.title, 80) || "Disco", goal: /^\d{4}-\d\d-\d\d$/.test(d.goal) ? d.goal : "", t: Number(d.t) || 0, list: (Array.isArray(d.list) ? d.list : []).filter((x: Pista) => x && typeof x.id === "string").slice(0, 60).map((x: Pista) => ({ id: x.id, title: str(x.title, 120), done: (Array.isArray(x.done) ? x.done : []).filter((f) => IDS.has(f)) })), todo: (Array.isArray(d.todo) ? d.todo : []).filter((x: { text: string }) => x?.text).slice(0, 100).map((x: { text: string; done: boolean }) => ({ text: str(x.text, 200), done: !!x.done })) })); }
export const loadDiscos = (): Disco[] => { try { return fixDiscos(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return []; } };
export function saveDiscos(l: Disco[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } }
export const progress = (d: Disco) => (d.list.length ? d.list.reduce((n, x) => n + x.done.length, 0) / (d.list.length * FASES.length) : 0);
const PC: Record<string, number> = { Do: 0, "Do♯": 1, Re: 2, "Mi♭": 3, Mi: 4, Fa: 5, "Fa♯": 6, Sol: 7, "La♭": 8, La: 9, "Si♭": 10, Si: 11 };
const readKey = (k?: string) => { const m = k?.match(/^(\S+) (mayor|menor)$/); return m && m[1] in PC ? { pc: PC[m[1]], minor: m[2] === "menor" } : null; };
/** Pasos entre dos tonos en el círculo de quintas (los relativos cuentan como el mismo). */
export function keyDist(a?: string, b?: string): number | null { const x = readKey(a), y = readKey(b); if (!x || !y) return null; const f = (k: { pc: number; minor: boolean }) => (((k.pc + (k.minor ? 3 : 0)) % 12) * 7) % 12, d = Math.abs(f(x) - f(y)); return Math.min(d, 12 - d); }
/** Cómo pasa el oído de una canción a la siguiente. Solo dice lo que conviene revisar. */
export function between(a: Ficha | undefined, b: Ficha | undefined): string { if (!a || !b) return ""; const o: string[] = [], d = keyDist(a.key, b.key); if (a.key && a.key === b.key) o.push("mismo tono"); else if (d != null && d <= 1) o.push("tonos cercanos"); else if (d != null && d >= 5) o.push("salto grande de tono"); if (a.bpm && b.bpm) { const r = b.bpm / a.bpm; if (Math.abs(r - 1) < 0.04) o.push("casi el mismo tempo"); else if (r > 1.35) o.push("sube mucho el tempo"); else if (r < 0.74) o.push("baja mucho el tempo"); } return o.join(", "); }
/** Avisos de todo el disco. */
export function review(l: (Ficha | undefined)[]): string[] {
  const out: string[] = [], k = l.map((x) => x?.key), run = (eq: (i: number) => boolean) => { let best = 1, n = 1, at = 0, end = 0; for (let i = 1; i < l.length; i++) { if (eq(i)) { n++; if (n > best) { best = n; end = i; } } else n = 1; } at = end - best + 1; return { best, at }; };
  const same = run((i) => !!k[i] && k[i] === k[i - 1]); if (same.best >= 3) out.push(`${same.best} canciones seguidas en ${k[same.at]} (de la ${same.at + 1} a la ${same.at + same.best}).`); const slow = run((i) => !!l[i]?.bpm && !!l[i - 1]?.bpm && Math.abs(l[i]!.bpm! / l[i - 1]!.bpm! - 1) < 0.05); if (slow.best >= 3) out.push(`${slow.best} canciones seguidas con casi el mismo tempo (de la ${slow.at + 1} a la ${slow.at + slow.best}).`);
  const s = l.map((x) => x?.secs ?? 0).filter((x) => x > 0).sort((a, b) => a - b), mid = s[s.length >> 1] ?? 0; if (s.length >= 3) l.forEach((x, i) => { if (x?.secs && x.secs > mid * 1.8) out.push(`La ${i + 1} dura casi el doble que las demás.`); }); return out;
}
/** Días que faltan para la meta (0 = hoy). */
export const daysTo = (goal: string, now = Date.now()) => { if (!goal) return null; const g = new Date(`${goal}T12:00:00`), n = new Date(now); n.setHours(12, 0, 0, 0); return Math.round((+g - +n) / 86_400_000); };
