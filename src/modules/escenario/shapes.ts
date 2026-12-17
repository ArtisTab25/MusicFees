// Figuras de un acorde para guitarra, bajo y piano (SVG en texto) y un sonido corto para oírlas.
import { G6, keysVoicing, pcName, voicings, diagramSvg, type NameSys } from "../../score/chords";
import type { ChordInfo } from "./chart";

export interface Shape { svg: string; label: string; notes: number[] }

export function guitarShapes(c: ChordInfo, sys: NameSys): Shape[] {
  return voicings(c.root, c.type).map((v) => ({
    svg: diagramSvg(v.frets, c.root, sys),
    label: v.frets.includes(0) && v.pos <= 4 ? "Abierta" : `Traste ${v.pos}`,
    notes: v.frets.map((f, s) => (f >= 0 ? G6[s] + f : -1)).filter((n) => n >= 0).sort((a, b) => a - b),
  }));
}

const B4 = [43, 38, 33, 28]; // sol, re, la, mi del bajo (aguda primero, como la guitarra)
/** Bajo: raíz, quinta y octava (o tercera) con la raíz en la 4.ª y en la 3.ª cuerda; con /bajo, esa nota. */
export function bassShapes(c: ChordInfo, sys: NameSys): Shape[] {
  const root = c.bass ?? c.root;
  const has = (iv: number) => c.type.iv.includes(iv);
  const fifth = has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7;
  const out: Shape[] = [];
  for (const string of [3, 2]) {
    const f0 = (((root - B4[string]) % 12) + 12) % 12;
    for (const f of f0 === 0 ? [0, 12] : [f0]) {
      if (f > 12) continue;
      const frets = [-1, -1, -1, -1];
      frets[string] = f;
      const up = (iv: number) => { const s = string - 1, ff = f + iv - 5; if (s >= 0 && ff >= 0 && ff <= 15) frets[s] = ff; };
      up(fifth); // quinta en la cuerda de al lado
      if (string - 2 >= 0 && f + 2 <= 15) frets[string - 2] = f + 2; // octava dos cuerdas arriba
      out.push({ svg: fretSvg(frets, B4, root, sys), label: `Raíz en ${pcName(B4[string], sys)}${f ? ` · traste ${f}` : " al aire"}`, notes: frets.map((x, s) => (x >= 0 ? B4[s] + x : -1)).filter((n) => n >= 0).sort((a, b) => a - b) });
    }
  }
  return out.slice(0, 3);
}

/** Piano: posición fundamental y sus inversiones (mano derecha), con la raíz o el /bajo en la izquierda. */
export function pianoShapes(c: ChordInfo, sys: NameSys): Shape[] {
  const base = keysVoicing(c.root, c.type, 4, 4).sort((a, b) => a - b);
  const left = 36 + (((c.bass ?? c.root) % 12) + 12) % 12;
  const out: Shape[] = [];
  let cur = base.slice();
  const names = ["Fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión"];
  for (let k = 0; k < Math.min(base.length, 4); k++) {
    out.push({ svg: keysSvg([left, ...cur], c.root, sys), label: names[k], notes: [left, ...cur] });
    cur = [...cur.slice(1), cur[0] + 12];
    if (cur[cur.length - 1] > 84) cur = cur.map((n) => n - 12);
  }
  return out;
}

/** Diagrama vertical genérico (bajo de 4 cuerdas); `tuning[0]` es la cuerda aguda. */
function fretSvg(frets: number[], tuning: number[], root: number, sys: NameSys): string {
  const n = tuning.length, pl = frets.filter((f) => f > 0), mn = pl.length ? Math.min(...pl) : 1, mx = pl.length ? Math.max(...pl) : 1;
  const start = mx <= 5 ? 1 : mn, X = (i: number) => 20 + i * 18, Y = (j: number) => 26 + j * 18;
  let o = `<svg viewBox="0 0 ${X(n - 1) + 26} 134" role="img" aria-label="Diagrama de bajo">`;
  for (let i = 0; i < n; i++) o += `<line class="dl" x1="${X(i)}" x2="${X(i)}" y1="${Y(0)}" y2="${Y(5)}"/>`;
  for (let j = 0; j <= 5; j++) o += `<line class="${j === 0 && start === 1 ? "dn" : "dl"}" x1="${X(0)}" x2="${X(n - 1)}" y1="${Y(j)}" y2="${Y(j)}"/>`;
  if (start > 1) o += `<text class="df" x="${X(n - 1) + 6}" y="${Y(0) + 12}">${start}</text>`;
  for (let s = 0; s < n; s++) {
    const i = n - 1 - s, f = frets[s];
    if (f < 0) o += `<text class="dt" x="${X(i)}" y="${Y(0) - 7}">×</text>`;
    else if (f === 0) o += `<circle cx="${X(i)}" cy="${Y(0) - 10}" r="3.6" class="dl" fill="none"/>`;
    else o += `<circle class="${(tuning[s] + f) % 12 === root ? "dr" : "dd"}" cx="${X(i)}" cy="${Y(f - start + 0.5)}" r="6"/>`;
    if (f >= 0) o += `<text class="dt" x="${X(i)}" y="${Y(5) + 13}" font-size="8.5">${pcName(tuning[s] + f, sys)}</text>`;
  }
  return o + `</svg>`;
}

/** Dos octavas y media de teclado con las teclas del acorde marcadas (la raíz en rojo). */
function keysSvg(notes: number[], root: number, sys: NameSys): string {
  const lo = 36 + 12 * Math.max(0, Math.floor((Math.min(...notes) - 36) / 12)), hi = Math.max(lo + 35, Math.ceil((Math.max(...notes) + 1) / 12) * 12 - 1);
  const white = [0, 2, 4, 5, 7, 9, 11], W = 11, set = new Set(notes);
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (white.includes(m % 12)) whites.push(m);
  let o = `<svg viewBox="0 0 ${whites.length * W + 2} 70" role="img" aria-label="Teclado">`;
  whites.forEach((m, i) => {
    const on = set.has(m);
    o += `<rect x="${1 + i * W}" y="1" width="${W}" height="56" rx="1.5" class="${on ? (m % 12 === root % 12 ? "kr" : "kd") : "kw"}"/>`;
  });
  whites.forEach((m, i) => {
    const b = m + 1;
    if (b > hi || white.includes(b % 12)) return;
    const on = set.has(b);
    o += `<rect x="${1 + i * W + W * 0.65}" y="1" width="${W * 0.7}" height="34" rx="1" class="${on ? (b % 12 === root % 12 ? "kr" : "kd") : "kb"}"/>`;
  });
  const label = [...set].sort((a, b) => a - b).map((n) => pcName(n, sys)).join(" ");
  return o + `<text class="dt" x="${(whites.length * W) / 2}" y="68" font-size="9">${label}</text></svg>`;
}

// ---------- sonido ----------
let ac: AudioContext | null = null;
/** Rasgueo corto (cuerda pulsada sintética): no necesita bajar ningún banco de sonidos. */
export function strum(notes: number[], kind: "guitar" | "bass" | "piano" = "guitar", len = 1.3) {
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
    const t0 = ac.currentTime + 0.02, out = ac.createGain();
    out.gain.value = 0.22;
    out.connect(ac.destination);
    notes.forEach((n, i) => {
      const t = t0 + (kind === "piano" ? 0 : i * (kind === "bass" ? 0.09 : 0.028));
      const o = ac!.createOscillator(), g = ac!.createGain(), f = ac!.createBiquadFilter();
      o.type = kind === "piano" ? "triangle" : "sawtooth";
      o.frequency.value = 440 * 2 ** ((n - 69) / 12);
      f.type = "lowpass";
      f.frequency.setValueAtTime(kind === "bass" ? 900 : 3200, t);
      f.frequency.exponentialRampToValueAtTime(kind === "bass" ? 250 : 700, t + 0.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === "bass" ? 0.9 : 0.5, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "piano" ? Math.max(len, 1.6) : len));
      o.connect(f).connect(g).connect(out);
      o.start(t); o.stop(t + Math.max(len, 1.6) + 0.1);
    });
  } catch { /* sin audio */ }
}
/** Clic del contador de multicompás (más agudo en el tiempo 1). */
export function click(accent: boolean) {
  try {
    ac ??= new AudioContext();
    const t = ac.currentTime + 0.005, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = accent ? 1600 : 1100;
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + 0.06);
  } catch { /* sin audio */ }
}
