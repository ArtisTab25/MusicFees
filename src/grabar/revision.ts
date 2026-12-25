// Revisión asistida: junta las notas con duda y lo que no cuadra entre la toma y lo escrito, y ofrece qué hacer. Sin pantalla.
import type { Heard } from "../compose/captura";
import type { Ev } from "../arreglo/base";
export type Kind = "duda" | "altura" | "falta" | "sobra";
export interface Item { kind: Kind; /** ticks desde el inicio de la toma */ s: number; e: number; /** lo escrito (vacío si sobra en la toma) */ has: number[]; /** lo que se oyó */ got: number[] }
export interface Fix { label: string; /** alturas que quedan; [] = quitar */ to: number[]; same?: boolean }
/** `ev`: lo escrito en ticks; `heard`: lo oído en ticks; `shift`: semitonos que la app subió o bajó al escribir. */
export function compare(ev: Ev[], heard: { s: number; e: number; p: number; c?: number }[], shift = 0, tol = 200): Item[] {
  const used = new Set<number>(), out: Item[] = [];
  for (const x of ev) {
    const has = x.ns.map((n) => n.pitch).filter((p): p is number => p != null); if (!has.length) continue;
    const near = heard.map((h, i) => ({ h, i })).filter(({ h, i }) => !used.has(i) && Math.abs(h.s - x.s) <= tol).sort((a, b) => Math.abs(a.h.s - x.s) - Math.abs(b.h.s - x.s)), got = [...new Set(near.slice(0, Math.max(1, has.length)).map(({ h }) => h.p + shift))]; near.slice(0, Math.max(1, has.length)).forEach(({ i }) => used.add(i));
    const same = (a: number, b: number) => (((a - b) % 12) + 12) % 12 === 0;
    if (!got.length) { if (!heard.some((h) => h.s < x.s && h.e > x.s + 60 && has.some((p) => same(p, h.p + shift)))) out.push({ kind: "falta", s: x.s, e: x.e, has, got: [] }); continue; }
    if (!got.every((g) => has.some((p) => same(p, g)))) out.push({ kind: "altura", s: x.s, e: x.e, has, got });
  }
  heard.forEach((h, i) => { if (used.has(i) || h.e - h.s < 180 || (h.c ?? 1) < 0.5) return; if (ev.some((x) => Math.abs(x.s - h.s) <= tol || (x.s < h.s && x.e > h.s + 60 && x.ns.some((n) => n.pitch === h.p + shift)))) return; out.push({ kind: "sobra", s: h.s, e: h.e, has: [], got: [h.p + shift] }); });
  return out.sort((a, b) => a.s - b.s);
}
/** Notas en duda que además están escritas (las ámbar), sin repetir las que ya salieron. */
export const withDoubts = (l: Item[], ev: Ev[], at: number[]): Item[] => [...l, ...at.filter((s) => !l.some((x) => Math.abs(x.s - s) < 5)).flatMap((s) => { const x = ev.find((q) => Math.abs(q.s - s) < 5); const has = x?.ns.map((n) => n.pitch).filter((p): p is number => p != null) ?? []; return x && has.length ? [{ kind: "duda" as const, s: x.s, e: x.e, has, got: [] }] : []; })].sort((a, b) => a.s - b.s);
export function fixes(x: Item, name: (p: number) => string): Fix[] {
  const say = (l: number[]) => l.map(name).join(" + "), out: Fix[] = []; if (x.has.length) out.push({ label: `Está bien: ${say(x.has)}`, to: x.has, same: true }); if (x.got.length && say(x.got) !== say(x.has)) out.push({ label: x.has.length ? `Cambiar a ${say(x.got)}` : `Agregar ${say(x.got)}`, to: x.got });
  if (x.has.length === 1) for (const d of [1, -1, 12, -12]) if (!x.got.includes(x.has[0] + d)) out.push({ label: Math.abs(d) === 1 ? `${d > 0 ? "Medio tono arriba" : "Medio tono abajo"}: ${name(x.has[0] + d)}` : `Octava ${d > 0 ? "arriba" : "abajo"}`, to: [x.has[0] + d] });
  out.push(x.has.length ? { label: "Quitarla", to: [] } : { label: "No va: así está bien", to: [], same: true }); return out;
}
export const TEXT: Record<Kind, string> = { duda: "No la oí clara", altura: "Suena otra nota", falta: "Está escrita y no la oí", sobra: "Se oye y no está escrita" };
/** Deja un suceso con esas alturas; el resto del pasaje no cambia. */
export function put(ev: Ev[], x: Item, to: number[]): Ev[] { const i = ev.findIndex((q) => Math.abs(q.s - x.s) < 5 && q.ns.some((n) => n.pitch != null)); if (i < 0) return to.length ? [...ev.map((q) => (q.s < x.s && q.e > x.s ? { ...q, e: x.s } : q)), { s: x.s, e: Math.min(x.e, ...ev.filter((q) => q.s > x.s).map((q) => q.s)), ns: to.map((pitch) => ({ pitch, fx: [] })) }].sort((a, b) => a.s - b.s) : ev; if (!to.length) return ev.filter((_, k) => k !== i); return ev.map((q, k) => (k === i ? { ...q, ns: to.map((pitch) => q.ns.find((n) => n.pitch === pitch) ?? { pitch, fx: q.ns[0]?.fx ?? [] }) } : q)); }
/** De segundos de la toma a ticks. */
export const toTicks = (h: Heard[], offset: number, bpm: number) => { const k = (960 * bpm) / 60; return h.map((n) => ({ s: Math.round((n.s - offset) * k), e: Math.round((n.e - offset) * k), p: n.p, c: n.c })).filter((n) => n.e > 0); };
export const snap = (t: number, grid = 240) => Math.round(t / grid) * grid;
