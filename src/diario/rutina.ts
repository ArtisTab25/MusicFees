// Práctica del día: arma una sesión corta con lo que más te cuesta. Sin pantalla.
import { reviewOrder, type Passage } from "../practice/passages";
import { TOPICS, type Progress, type Topic } from "../train/oido";
import { mastered } from "./diario";
export type StepKind = "ritmo" | "pasaje" | "oido" | "diapason" | "corrido";
export interface Step { kind: StepKind; secs: number; title: string; why: string; song?: string; from?: number; to?: number; track?: number; pass?: string; /** velocidad con la que se empieza */ speed?: number; topic?: Topic }
export interface Mat { /** pasajes de todas tus canciones */ passages: { song: string; title: string; p: Passage }[]; /** la canción abierta y su tramo con más notas, por si no hay pasajes */ open?: { song: string; title: string; track: number; dense: { from: number; to: number } | null } | null; oido: Progress; last?: Topic | null }
const bars = (a: number, z: number) => (a === z ? `compás ${a + 1}` : `compases ${a + 1} a ${z + 1}`);
/** El tema de oído más flojo; si todos van igual, uno que no sea el de ayer. */
export function weakTopic(p: Progress, last?: Topic | null): Topic { const rate = (t: Topic) => { const x = p[t]; return !x || x.recent.length < 4 ? 0.5 : x.recent.filter(Boolean).length / x.recent.length; }; return TOPICS.map((t) => t.id).sort((a, b) => rate(a) + (a === last ? 0.3 : 0) - rate(b) - (b === last ? 0.3 : 0))[0]; }
export function speedFor(p: Passage): number { const b = p.best ?? 0; return b ? Math.max(0.5, Math.min(1, Math.round((b - 0.05) * 20) / 20)) : 0.7; }
export function buildRoutine(m: Mat, mins = 15, now = Date.now()): Step[] {
  const S = mins * 60, all = m.passages, by = new Map(all.map((x) => [x.p, x])), todo = reviewOrder(all.map((x) => x.p), now), week = 7 * 864e5;
  // Lo ya dominado vuelve solo si lleva más de una semana sin tocarse.
  const live = todo.filter((p) => !mastered(p) || now - (p.last ?? p.t) > week).slice(0, mins <= 5 ? 1 : mins >= 30 ? 3 : 2), st: Step[] = [], n = live.length || (m.open?.dense ? 1 : 0), part = (k: number) => Math.round((S * k) / 30) * 30;
  if (mins > 5) st.push({ kind: "ritmo", secs: Math.max(60, part(0.13)), title: "Calienta con el ritmo", why: "Repite golpes de tus canciones" });
  const ps = n ? Math.max(120, Math.round((S * (mins > 5 ? 0.47 : 0.7)) / n / 30) * 30) : 0;
  for (const p of live) { const x = by.get(p)!, rate = p.reps ? `sale ${p.ok} de ${p.reps}` : "sin repasar todavía"; st.push({ kind: "pasaje", secs: ps, title: `${x.title}: ${bars(p.from, p.to)}`, why: mastered(p) ? "Ya lo dominas: repaso para que no se olvide" : p.note || rate, song: x.song, from: p.from, to: p.to, track: p.track, pass: p.id, speed: speedFor(p) }); }
  if (!live.length && m.open?.dense) st.push({ kind: "pasaje", secs: ps, title: `${m.open.title}: ${bars(m.open.dense.from, m.open.dense.to)}`, why: "El tramo con más notas de la canción abierta", song: m.open.song, from: m.open.dense.from, to: m.open.dense.to, track: m.open.track, speed: 0.7 });
  if (mins > 5 || !n) { const t = weakTopic(m.oido, m.last); st.push({ kind: "oido", secs: Math.max(60, part(n ? 0.2 : 0.35)), title: `Oído: ${TOPICS.find((x) => x.id === t)!.name.toLowerCase()}`, why: "Es donde más fallas o lo que menos has hecho", topic: t }); }
  const used = st.reduce((a, x) => a + x.secs, 0), left = Math.max(60, S - used); st.push(m.open ? { kind: "corrido", secs: left, title: `Toca «${m.open.title}» de corrido`, why: "Sin parar aunque te equivoques", song: m.open.song, track: m.open.track } : { kind: "diapason", secs: left, title: "Notas en el diapasón", why: "Para encontrarlas sin pensar" }); return st;
}
/** Tramo de hasta cuatro compases con más notas por segundo: donde seguramente te cuesta. */
export function densest(counts: number[], secs: number[], len = 4): { from: number; to: number } | null { let best = -1, at = -1; const L = Math.min(len, counts.length); for (let i = 0; i + L <= counts.length; i++) { let c = 0, t = 0; for (let k = i; k < i + L; k++) { c += counts[k]; t += secs[k]; } const v = t ? c / t : 0; if (c && v > best + 1e-9) { best = v; at = i; } } return at < 0 ? null : { from: at, to: at + L - 1 }; }
