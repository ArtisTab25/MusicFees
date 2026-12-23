// Buscar tarareando (función 24): compara lo tarareado con las melodías de tus canciones y de tu Cuaderno. No importa el
// tono ni la velocidad, y perdona notas de más, de menos o medio tono corridas. Todo se hace en el dispositivo.
import type * as at from "@coderline/alphatab";

/** Una línea melódica: altura MIDI, cuándo empieza cada nota (en negras) y su compás. */
export interface Line { name: string; p: number[]; on: number[]; bar: number[] }
export interface Tune { id: string; kind: "song" | "idea"; title: string; t: number; lines: Line[] }
export interface QN { p: number; on: number }
export interface Found { tune: Tune; line: Line; /** 0–1 */ score: number; /** notas de la línea que casan */ from: number; to: number; /** semitonos que hay que subir lo tarareado (por clase, −5…6) */ shift: number }

const MAX = 6000;
/** Melodías de una canción: la nota de arriba de cada pista con altura. Las pistas iguales se guardan una vez. */
export function linesOf(sc: at.model.Score): Line[] {
  const out: Line[] = [], seen = new Set<string>(); let total = 0;
  for (const tr of sc.tracks) {
    const st = tr.staves[0]; if (!st || st.isPercussion) continue;
    const l: Line = { name: tr.name, p: [], on: [], bar: [] };
    for (const bar of st.bars) { const start = (sc.masterBars[bar.index]?.start ?? 0) / 960; for (const bt of bar.voices[0]?.beats ?? []) { if (!bt.notes.length || bt.notes.every((n) => n.isTieDestination || n.isDead)) continue; l.p.push(Math.max(...bt.notes.map((n) => n.realValue))); l.on.push(Math.round((start + bt.playbackStart / 960) * 1000) / 1000); l.bar.push(bar.index); } }
    const key = l.p.join(); if (l.p.length < 4 || seen.has(key) || total > MAX) continue;
    seen.add(key); total += l.p.length; out.push(l);
  }
  return out;
}
const PITCH = [0, 0.45, 0.9, 1.1, 1.15, 1.15, 1.2];
/** La mejor coincidencia de lo tarareado dentro de una línea (alineación local, en los doce tonos). */
export function matchLine(q: QN[], l: Line): { score: number; from: number; to: number; shift: number } | null {
  const Q = q.length, T = l.p.length; if (Q < 3 || T < 3) return null;
  const lg = (on: (i: number) => number, n: number) => { const o = new Float32Array(n); for (let i = 2; i < n; i++) { const a = on(i) - on(i - 1), b = on(i - 1) - on(i - 2); o[i] = a > 0.02 && b > 0.02 ? Math.log2(a / b) : 0; } return o; };
  // Cociente entre cada duración y la anterior: no depende del tempo.
  const qr = lg((i) => q[i].on, Q), tr = lg((i) => l.on[i], T), qi = q.map((n, i) => (i ? n.p - q[i - 1].p : 0)), ti = l.p.map((p, i) => (i ? p - l.p[i - 1] : 0));
  let best = Infinity, from = 0, to = 0, shift = 0;
  // Los tonos que de verdad salen de emparejar notas (no hace falta probar los doce si la línea es corta).
  for (let s = 0; s < 12; s++) {
    let prev = new Float32Array(T + 1), pf = new Int32Array(T + 1); for (let j = 0; j <= T; j++) pf[j] = j;
    let cut = false;
    for (let i = 0; i < Q; i++) {
      const cur = new Float32Array(T + 1), cf = new Int32Array(T + 1), qp = q[i].p + s, again = i > 0 && qi[i] === 0; cur[0] = (i + 1) * 0.85; let low = cur[0];
      for (let j = 0; j < T; j++) {
        let d = (((qp - l.p[j]) % 12) + 12) % 12; if (d > 6) d = 12 - d;
        let c = PITCH[d];
        if (i && j) { const a = qi[i], b = ti[j]; if (a * b < 0 || Math.abs(a - b) >= 7) c += 0.25; if (i > 1 && j > 1) c += 0.18 * Math.min(1.6, Math.abs(qr[i] - tr[j])); }
        let v = prev[j] + c, f = pf[j];
        const skipQ = prev[j + 1] + (again ? 0.4 : 0.85), skipT = cur[j] + (ti[j] === 0 && j ? 0.35 : 0.75);
        if (skipQ < v) { v = skipQ; f = pf[j + 1]; } if (skipT < v && i < Q) { v = skipT; f = cf[j]; }
        cur[j + 1] = v; cf[j + 1] = f; if (v < low) low = v;
      }
      prev = cur; pf = cf; if (low >= best) { cut = true; break; }
    }
    if (cut) continue;
    for (let j = 1; j <= T; j++) if (prev[j] < best - 1e-6) { best = prev[j]; from = pf[j]; to = j - 1; shift = s; }
  }
  return best === Infinity ? null : { score: Math.max(0, 1 - best / Q), from, to, shift: shift > 6 ? shift - 12 : shift };
}
/** Medido con 600 melodías al azar: con ocho notas, la mejor coincidencia por casualidad ronda 0.81; con doce, 0.72. */
export const sure = (n: number) => (n >= 12 ? 0.82 : n >= 9 ? 0.87 : 0.91);
export const MAYBE = 0.62;
export function find(q: QN[], tunes: Tune[], max = 8): Found[] {
  const out: Found[] = [];
  for (const tune of tunes) { let b: Found | null = null; for (const line of tune.lines) { const m = matchLine(q, line); if (m && m.to > m.from && (!b || m.score > b.score)) b = { tune, line, ...m }; } if (b && b.score >= MAYBE) out.push(b); }
  return out.sort((a, b) => b.score - a.score || b.tune.t - a.tune.t).slice(0, max);
}
/** Las notas de un tarareo, listas para comparar: sin roces cortísimos. Los tiempos en segundos sirven igual que en negras. */
export const queryOf = (raw: { t: number; d: number; midi: number }[]): QN[] => raw.filter((n) => n.d >= 0.07).slice(0, 40).map((n) => ({ p: Math.round(n.midi), on: n.t }));

// ---------- índice en el dispositivo ----------
const DB = "mf-lineas", ST = "tunes";
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(ST, mode), r = fn(t.objectStore(ST)); t.oncomplete = () => { db.close(); ok((r as IDBRequest | undefined)?.result as T); }; t.onerror = () => { db.close(); no(t.error); }; }); }
export const allTunes = async () => (await tx<Tune[]>("readonly", (s) => s.getAll())) ?? [];
export const putTune = (t: Tune) => tx<void>("readwrite", (s) => { s.put(t); });
export const delTune = (id: string) => tx<void>("readwrite", (s) => { s.delete(id); });
