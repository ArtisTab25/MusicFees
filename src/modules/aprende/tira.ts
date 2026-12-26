// La tira que se lee dentro de la escena 3D: qué notas van, en qué renglón y con qué técnica, en el orden en que suenan
// (con repeticiones). Aquí no se dibuja nada: `pintar.ts` la pinta y `atril.ts` la pone en la escena.
import type * as at from "@coderline/alphatab";
type Beat = at.model.Beat; type Note = at.model.Note; type Score = at.model.Score;

export interface Marca { /** renglón: 0 = el de arriba */ l: number; /** lo que se lee: traste, × o golpe */ s: string; /** dedo */ f?: string; pitch: number; hand?: "R" | "L"; tie?: boolean; dead?: boolean; ghost?: boolean; /** se une con la siguiente de su renglón */ link?: "h" | "p" | "sl"; /** bend en tonos */ bend?: number; vib?: boolean; harm?: boolean }
export interface Cel { t: number; d: number; b: Beat; notes: Marca[]; /** arriba de la tira: PM, T, S, P */ up?: string; dur: number; dots: number; tup: number }
export interface Barra { t: number; e: number; n: number; num: number; den: number }
export interface Acorde { t: number; e: number; name: string; /** trastes de la cuerda grave a la aguda; −1 = no suena */ frets?: number[] }
export interface Tira { cels: Cel[]; bars: Barra[]; chords: Acorde[]; /** letreros de los renglones, de arriba a abajo */ lines: string[]; end: number; /** pasa por compases en el orden del reproductor */ played: boolean }
export interface Vuelta { bar: number; start: number; end: number }

/** Orden en que suenan los compases. El del reproductor vale si es de esta canción y sus compases miden lo mismo; si no, el escrito. */
export function orden(sc: Score, cache?: { masterBars: { start: number; end: number; masterBar: at.model.MasterBar }[] } | null): { list: Vuelta[]; played: boolean } {
  const l = cache?.masterBars ?? [];
  if (l.length && l.every((m) => m.masterBar.score === sc && sc.masterBars[m.masterBar.index] === m.masterBar && Math.abs(m.end - m.start - m.masterBar.calculateDuration()) < 2)) return { list: l.map((m) => ({ bar: m.masterBar.index, start: m.start, end: m.end })), played: true };
  let t = 0; return { list: sc.masterBars.map((mb) => { const start = t; t += mb.calculateDuration(); return { bar: mb.index, start, end: t }; }), played: false };
}
/** Técnicas de una nota escrita. */
export function tecnica(n: Note | undefined): Partial<Marca> {
  if (!n) return {}; const o: Partial<Marca> = {};
  if (n.isDead) o.dead = true; if (n.isTieDestination) o.tie = true; if (n.isGhost) o.ghost = true; if (n.vibrato) o.vib = true; if (n.harmonicType) o.harm = true;
  if (n.hasBend && n.bendPoints?.length) { const v = Math.max(...n.bendPoints.map((p) => p.value)) / 4; if (v > 0) o.bend = v; }
  if (n.isHammerPullOrigin && n.hammerPullDestination) o.link = n.hammerPullDestination.realValue >= n.realValue ? "h" : "p"; else if (n.slideOutType === 1 || n.slideOutType === 2) o.link = "sl";
  return o;
}
export const tonos = (v: number) => { const w = Math.floor(v + 0.01), r = v - w, f = r > 0.6 ? "¾" : r > 0.35 ? "½" : r > 0.1 ? "¼" : ""; return `${w || !f ? w : ""}${f}`; };
/** Arma la tira. `notas` dice cómo se lee cada golpe en el instrumento que se ve. */
export function armar(sc: Score, beats: Beat[], notas: (b: Beat) => Marca[], o: { lines: string[]; order: { list: Vuelta[]; played: boolean }; chords?: { t: number; name: string; frets?: number[] }[] }): Tira {
  const byBar = new Map<number, Cel[]>();
  for (const b of beats) {
    const notes = notas(b); if (!notes.length) continue; const up = [b.tap || b.notes.some((n) => n.isLeftHandTapped) ? "T" : "", b.slap ? "S" : "", b.pop ? "P" : "", b.notes.some((n) => n.isPalmMute) ? "PM" : ""].filter(Boolean).join(" ");
    const i = b.voice.bar.index; (byBar.get(i) ?? byBar.set(i, []).get(i)!).push({ t: b.playbackStart, d: Math.max(1, b.playbackDuration), b, notes, dur: Number(b.duration), dots: b.dots, tup: b.tupletNumerator > 1 ? b.tupletNumerator : 1, ...(up ? { up } : {}) });
  }
  const start = sc.masterBars.map((m) => m.start), cels: Cel[] = [], bars: Barra[] = [], raw: { t: number; name: string; frets?: number[] }[] = [], ch = (o.chords ?? []).slice().sort((a, b) => a.t - b.t);
  for (const v of o.order.list) {
    const mb = sc.masterBars[v.bar]; if (!mb) continue; bars.push({ t: v.start, e: v.end, n: v.bar + 1, num: mb.timeSignatureNumerator, den: mb.timeSignatureDenominator });
    for (const c of byBar.get(v.bar) ?? []) cels.push({ ...c, t: v.start + c.t });
    const a = start[v.bar], len = v.end - v.start, inside = ch.filter((c) => c.t >= a && c.t < a + len), before = ch.filter((c) => c.t < a).pop();
    // Al volver por una repetición manda el acorde que ya venía sonando en ese compás.
    if (before && inside[0]?.t !== a) raw.push({ ...before, t: v.start }); for (const c of inside) raw.push({ ...c, t: v.start + c.t - a });
  }
  cels.sort((a, b) => a.t - b.t); const end = bars[bars.length - 1]?.e ?? 0, chords: Acorde[] = [];
  for (const c of raw) { const p = chords[chords.length - 1]; if (p && p.name === c.name) continue; if (p) p.e = c.t; if (p && p.t === c.t) chords.pop(); chords.push({ ...c, e: end }); }
  return { cels, bars, chords, lines: o.lines, end, played: o.order.played };
}
/** Primer golpe que empieza en `t` o después (búsqueda binaria). */
export function desde(l: { t: number }[], t: number): number { let a = 0, z = l.length; while (a < z) { const m = (a + z) >> 1; if (l[m].t < t) a = m + 1; else z = m; } return a; }
/** El golpe que manda en `t`: el último que ya empezó. −1 = todavía ninguno. */
export const actual = (l: { t: number }[], t: number) => desde(l, t + 1) - 1;
/** La vez que suena ese golpe más cerca de `t` (con repeticiones suena más de una). */
export function cerca(x: Tira, b: Beat, t: number): Cel | null { let r: Cel | null = null; for (const c of x.cels) if (c.b === b && (!r || Math.abs(c.t - t) < Math.abs(r.t - t))) r = c; return r; }
/** Píxeles por negra: lo más rápido de la pista se tiene que poder leer sin que lo lento deje la pantalla vacía. */
export function ancho(x: Tira): number { const g = x.cels.slice(1).map((c, i) => c.t - x.cels[i].t).filter((d) => d > 20).sort((a, b) => a - b); const q = (g[Math.floor(g.length * 0.12)] ?? 960) / 960; return Math.max(60, Math.min(170, 36 / Math.max(0.1, q))); }
/** Trastes que suenan juntos, para el diagrama (grave → aguda). */
export function forma(notes: Marca[], strings: number): number[] | undefined { const f = new Array<number>(strings).fill(-1); let n = 0; for (const m of notes) { const v = Number(m.s.replace(/[()<>]/g, "")); if (m.dead || !Number.isFinite(v)) continue; f[strings - 1 - m.l] = v; n++; } return n >= 3 ? f : undefined; }

/** Reloj suave: el reproductor avisa la posición a saltos; entre aviso y aviso se avanza al mismo paso. */
export class Reloj {
  private t = 0; private at = 0; private v = 0; private on = false;
  /** Posición exacta (al saltar, pausar o ir paso a paso). */ fija(t: number, now: number) { this.t = t; this.at = now; this.on = false; }
  aviso(t: number, now: number, seek = false) {
    const dt = now - this.at, d = t - this.t; if (!seek && this.on && dt > 5 && d > 0 && d < 4000) { const v = d / dt; this.v = this.v ? this.v + (v - this.v) * 0.35 : v; } else if (d < 0 || seek) this.v = seek ? this.v : 0;
    this.t = t; this.at = now; this.on = true;
  }
  para() { this.on = false; }
  /** No se adelanta más de un cuarto de segundo sin noticias. */
  en(now: number) { return this.on ? this.t + this.v * Math.max(0, Math.min(250, now - this.at)) : this.t; }
  get corre() { return this.on; }
}
