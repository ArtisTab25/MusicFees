// Sesiones guardadas: cómo estaba conectado cada instrumento (entrada, canal, filtros, nivel, condiciones y retraso), para
// volver a ponerlo con un toque. Vive en este aparato; en el respaldo viaja, pero cada aparato tiene sus propias entradas.
import { clean, type Entrada } from "../audio/entrada";
import type { Cond } from "../compose/lab";
import type { What } from "../compose/escribir";
export interface Sesion { id: string; name: string; at: number; what: What; entrada: Entrada; mic: { gain: number; auto: boolean } | null; /** nombre con el que el sistema abrió la entrada */ device: string; cond: Cond | null; latency: number; phones: boolean }
const KEY = "mf:sesiones", WHATS: What[] = ["melodia", "acordes", "bajo", "ritmo", "percu", "cifrado"];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
export function fix(x: Partial<Sesion> | null): Sesion | null { if (!x || typeof x.id !== "string" || typeof x.name !== "string") return null; return { id: x.id, name: x.name.slice(0, 60), at: num(x.at, 0, 9e15, 0), what: WHATS.includes(x.what as What) ? (x.what as What) : "melodia", entrada: clean(x.entrada ?? null), mic: x.mic ? { gain: num(x.mic.gain, 0.05, 32, 1), auto: x.mic.auto !== false } : null, device: String(x.device ?? ""), cond: x.cond ?? null, latency: num(x.latency, 0, 600, 0), phones: x.phones === true }; }
export function loadSesiones(): Sesion[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? l.map(fix).filter((x): x is Sesion => !!x) : []; } catch { return []; } }
export function saveSesiones(l: Sesion[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 40))); return true; } catch { return false; } }
/** Qué cambia entre la sesión y cómo está ahora, en palabras. */
export function about(s: Sesion): string { const e = s.entrada; return [e.kind === "mic" ? "micrófono" : e.kind === "directo" ? "directo" : "mezcladora", e.label || s.device || "la que dé el sistema", e.channel === "auto" ? "" : `canal ${e.channel}`, s.mic ? (s.mic.auto ? "nivel automático" : `nivel ×${Math.round(s.mic.gain * 10) / 10}`.replace(".", ",")) : "", e.hp ? `corte ${e.hp} Hz` : "", e.hum ? `sin zumbido de ${e.hum} Hz` : "", s.latency ? `${s.latency} ms` : ""].filter(Boolean).join(" · "); }
