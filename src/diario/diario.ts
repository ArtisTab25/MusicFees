// Diario de práctica: minutos por actividad y por canción, velocidad a la que salió limpio y pasajes dominados. Se llena
// solo mientras practicas; oír una canción sin tocar no cuenta. Vive en este aparato y viaja en el respaldo.
import type { Passage } from "../practice/passages";
export type Act = "cancion" | "pasajes" | "tomas" | "ritmo" | "oido" | "retos" | "leccion";
export const ACT_NAME: Record<Act, string> = { cancion: "Canciones", pasajes: "Pasajes", tomas: "Tomas", ritmo: "Ritmo", oido: "Oído", retos: "Retos", leccion: "Lecciones" };
export interface Day { /** segundos por actividad */ a: Partial<Record<Act, number>>; /** segundos por canción */ s?: Record<string, number>; /** mejor velocidad limpia (0–1,5) por canción */ v?: Record<string, number>; /** pasajes dominados ese día */ d?: number }
export type Diary = Record<string, Day>;
const KEY = "mf:diario", KEEP = 400;
export const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const num = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v > 0));
export function fixDiary(o: unknown): Diary { const out: Diary = {}; if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o as Record<string, Day>)) if (/^\d{4}-\d\d-\d\d$/.test(k) && v && typeof v === "object") out[k] = { a: num(v.a), ...(v.s ? { s: num(v.s) } : {}), ...(v.v ? { v: num(v.v) } : {}), ...(typeof v.d === "number" ? { d: v.d } : {}) }; return out; }
export function loadDiary(): Diary { try { return fixDiary(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { return {}; } }
export function saveDiary(d: Diary) { const ks = Object.keys(d).sort().slice(-KEEP); try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ks.map((k) => [k, d[k]])))); } catch { /* sin espacio */ } }
export function addTime(d: Diary, day: string, act: Act, secs: number, song?: string | null): Diary { const x = d[day] ?? { a: {} }; return { ...d, [day]: { ...x, a: { ...x.a, [act]: Math.round(((x.a[act] ?? 0) + secs) * 10) / 10 }, ...(song ? { s: { ...x.s, [song]: Math.round(((x.s?.[song] ?? 0) + secs) * 10) / 10 } } : {}) } }; }
export function addSpeed(d: Diary, day: string, song: string, v: number): Diary { const x = d[day] ?? { a: {} }; return (x.v?.[song] ?? 0) >= v ? d : { ...d, [day]: { ...x, v: { ...x.v, [song]: v } } }; }

// ---------- reloj ----------
/** Cuánto se suma entre dos señales de la misma actividad: si pasó mucho, es que hiciste una pausa. */
export const gap = (ms: number, max = 20_000) => (ms <= 0 ? 0 : ms > max ? 0 : ms / 1000);
let last: { act: Act; song: string | null; t: number } | null = null, acc = 0;
const flush = () => { if (!last || acc < 1) return; saveDiary(addTime(loadDiary(), dayOf(last.t), last.act, acc, last.song)); acc = 0; };
/** «Estoy practicando esto ahora». Se llama seguido (cada nota, golpe o respuesta); el tiempo se junta y se guarda de rato en rato. */
export function beat(act: Act, song?: string | null, now = Date.now()) { const sg = song ?? null; if (last && last.act === act && last.song === sg) { acc += gap(now - last.t, act === "oido" || act === "retos" || act === "leccion" ? 45_000 : 20_000); last.t = now; if (acc >= 10) flush(); return; } flush(); acc = 0; last = { act, song: sg, t: now }; }
export function speedOk(song: string | null, v: number) { if (song && v > 0) saveDiary(addSpeed(loadDiary(), dayOf(Date.now()), song, Math.round(v * 100) / 100)); }
if (typeof document !== "undefined") { document.addEventListener("visibilitychange", () => { if (document.hidden) { flush(); last = null; } }); addEventListener("pagehide", flush); }
export const settle = flush;

// ---------- pasajes ----------
/** Dominado: a su velocidad, tres vueltas limpias o más y que casi siempre salga. */
export const mastered = (p: Pick<Passage, "reps" | "ok" | "best">) => (p.best ?? 0) >= 1 && p.ok >= 3 && p.ok / Math.max(1, p.reps) >= 0.6;
export function masteredToday() { const d = loadDiary(), k = dayOf(Date.now()), x = d[k] ?? { a: {} }; saveDiary({ ...d, [k]: { ...x, d: (x.d ?? 0) + 1 } }); }

// ---------- semanas ----------
export interface Week { /** lunes */ from: string; label: string; mins: number; days: number; acts: { act: Act; mins: number }[]; v: Record<string, number>; done: number }
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const total = (x: Day | undefined) => Object.values(x?.a ?? {}).reduce((q, w) => q + w!, 0);
export function weeks(d: Diary, now: number, n = 8): Week[] {
  const t = new Date(now); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return Array.from({ length: n }, (_, i) => {
    const m = new Date(t); m.setDate(m.getDate() - 7 * (n - 1 - i)); const ds = Array.from({ length: 7 }, (_, k) => { const q = new Date(m); q.setDate(q.getDate() + k); return d[dayOf(q.getTime())]; }), a = new Map<Act, number>(), v: Record<string, number> = {}; let done = 0;
    for (const x of ds) { for (const [k, s] of Object.entries(x?.a ?? {})) a.set(k as Act, (a.get(k as Act) ?? 0) + s!); for (const [k, s] of Object.entries(x?.v ?? {})) v[k] = Math.max(v[k] ?? 0, s); done += x?.d ?? 0; }
    return { from: dayOf(m.getTime()), label: `${m.getDate()} ${MES[m.getMonth()]}`, mins: Math.round([...a.values()].reduce((q, w) => q + w, 0) / 60), days: ds.filter((x) => total(x) >= 60).length, acts: [...a].map(([act, s]) => ({ act, mins: Math.round(s / 60) })).filter((x) => x.mins > 0).sort((p, q) => q.mins - p.mins), v, done }; });
}
