// Tablatura escrita con guiones → notas con su cuerda, traste, técnica y lugar. Los trastes salen tal cual; el ritmo NO viene
// escrito: se propone por la separación entre números y se marca para revisarlo.
import type { ClipNote } from "../score/model";
import { G6, pcOf } from "./notas";

export interface TabEv { /** ticks desde el inicio del bloque */ s: number; e: number; ns: ClipNote[] }
export interface TabBlock {
  strings: number; /** aguda → grave */ tuning: number[]; bass: boolean;
  evs: TabEv[]; /** compases que ocupa */ bars: number; /** veces que se toca */ times: number;
  /** ¿las barras de compás venían escritas? */ barred: boolean; /** se leyó con la grave arriba */ upside: boolean;
}
const STD: Record<number, number[]> = { 4: [43, 38, 33, 28], 5: [43, 38, 33, 28, 23], 6: G6, 7: [...G6, 35], 8: [...G6, 35, 30] };

/** Afinación por las letras del margen (aguda → grave) y si la tabla venía de cabeza (la grave arriba). */
export function tuningOf(labels: string[], n: number): { tuning: number[]; upside: boolean } {
  const std = STD[n] ?? G6.slice(0, n), pcs = labels.map(pcOf);
  if (pcs.some((p) => p == null)) return { tuning: std, upside: false };
  const off = (p: number, m: number) => { const d = (((p - m) % 12) + 18) % 12 - 6; return d; }, cost = (l: number[]) => l.reduce((a, p, i) => a + Math.abs(off(p, std[i])), 0);
  const up = pcs as number[], down = up.slice().reverse(), upside = cost(down) < cost(up), use = upside ? down : up;
  // Más de una cuarta de diferencia ya no es una afinación alterada: es una letra mal leída.
  return { tuning: std.map((m, i) => { const d = off(use[i], m); return Math.abs(d) <= 4 ? m + d : m; }), upside };
}
interface Tok { col: number; w: number; str: number; note: ClipNote }

/** Lee un bloque: un renglón por cuerda, en el orden en que está escrito. `L`: largo del compás en ticks. */
export function readTab(rows: string[], L = 3840, times = 1): TabBlock | null {
  const n = rows.length; if (n < 4 || n > 8) return null;
  const clean = rows.map((r) => r.replace(/[–—_]/g, "-").replace(/\s+$/, ""));
  const lab = clean.map((r) => /^\s*([A-Ga-g][#b♯♭]?)?\s*\d?\s*[|:)\]]*\s*(?=[-\d(<xX|])/.exec(r)), c0 = Math.min(...clean.map((r, i) => (lab[i] ? lab[i]![0].length : Math.max(0, r.search(/[-|]/)))));
  const { tuning, upside } = tuningOf(lab.map((m) => m?.[1] ?? "?"), n);
  const W = Math.max(...clean.map((r) => r.length - c0)), body = clean.map((r) => r.slice(c0).padEnd(W, "-"));
  // Barras de compás: la misma columna en casi todas las cuerdas.
  const isBar = Array.from({ length: W }, (_, c) => body.filter((r) => r[c] === "|" || r[c] === ":").length >= Math.ceil(n * 0.7));
  const toks: Tok[] = [];
  body.forEach((r, i) => {
    const row = upside ? n - 1 - i : i, str = n - row, open = tuning[row]; let c = 0, last: Tok | null = null, link: "slide" | "hammer" | null = null;
    while (c < W) {
      const ch = r[c];
      if (/\d/.test(ch)) {
        const two = /\d/.test(r[c + 1] ?? "") && Number(ch + r[c + 1]) <= 24 && ch !== "0", f = Number(two ? ch + r[c + 1] : ch), w = two ? 2 : 1;
        if (link && last && last.col + last.w + 2 >= c) last.note.fx.push(link);
        // «7b9»: el 9 dice hasta dónde sube la cuerda, no es otra nota.
        if (last && r[c - 1] === "b" && f > (last.note.fret ?? 0) && f - (last.note.fret ?? 0) <= 4) { last.note.bend = { type: 1, pts: [[0, 0], [60, (f - (last.note.fret ?? 0)) * 2]] }; c += w; continue; }
        if (last && r[c - 1] === "r" && last.note.bend) { c += w; continue; }
        last = { col: c, w, str, note: { str, fret: f, pitch: open + f, fx: r[c - 1] === "(" && r[c + w] === ")" ? ["ghost"] : [] } }; toks.push(last); link = null; c += w; continue;
      }
      if ((ch === "x" || ch === "X") && !isBar[c]) { last = { col: c, w: 1, str, note: { str, fret: 0, pitch: open, fx: ["dead"] } }; toks.push(last); link = null; }
      else if (last && (ch === "/" || ch === "\\" || ch === "s")) link = "slide";
      else if (last && (ch === "h" || ch === "p")) link = "hammer";
      else if (last && ch === "~" && !last.note.fx.includes("vibrato") && c - last.col - last.w < 2) last.note.fx.push("vibrato");
      else if (last && ch === "b" && !last.note.bend) last.note.bend = { type: 1, pts: [[0, 0], [60, 4]] };
      else if (ch !== "(" && ch !== ")") { if (ch === "-") { if (last && c - last.col - last.w > 1) link = null; } }
      c++;
    }
  });
  if (!toks.length) return null;
  // Lo que cae en la misma columna (o a una, si hay trastes de dos cifras) suena junto.
  toks.sort((a, b) => a.col - b.col || b.str - a.str); const cols: { col: number; ns: Tok[] }[] = [];
  for (const t of toks) { const g = cols[cols.length - 1]; if (g && t.col - g.col <= 1 && !g.ns.some((x) => x.str === t.str)) g.ns.push(t); else cols.push({ col: t.col, ns: [t] }); }
  const cuts: number[] = []; for (let c = 0; c < W; c++) if (isBar[c] && !(c && isBar[c - 1])) cuts.push(c);
  const segs: { a: number; z: number }[] = []; let from = 0; for (const c of [...cuts, W]) { if (c - from > 1) segs.push({ a: from, z: c }); from = c + 1; while (isBar[from]) from++; }
  const full = segs.filter((s) => cols.some((c) => c.col >= s.a && c.col < s.z)), barred = cuts.some((c) => c > 0 && c < W - 1) || full.length > 1 || (cuts.length >= 2);
  const evs: TabEv[] = [], put = (s: number, c: { ns: Tok[] }) => evs.push({ s, e: s, ns: c.ns.map((t) => t.note) }); let bars = 0;
  for (const s of barred ? full : [{ a: 0, z: W }]) {
    const l = cols.filter((c) => c.col >= s.a && c.col < s.z);
    const lead = Math.min(2, l[0].col - s.a), len = s.z - s.a - lead, u16 = L / 240;
    if (barred && l.length <= u16) {
      // Con barras: cada número en la dieciseisava (u octava) que le toca según su lugar en el compás.
      const u = l.length <= L / 480 ? L / 480 : u16, step = L / u; let last = -1;
      l.forEach((c, i) => { let k = Math.round(((c.col - s.a - lead) / len) * u); k = Math.min(u - (l.length - i), Math.max(last + 1, k)); last = k; put(bars * L + k * step, c); });
      bars++;
    } else {
      // Sin barras: el hueco más corto vale una corchea (o dieciseisava si son muchos números).
      const gaps = l.slice(1).map((c, i) => c.col - l[i].col), g = Math.max(1, Math.min(...gaps, 99)), step = barred ? 240 : 480; let p = 0;
      l.forEach((c, i) => { if (i) p += Math.max(1, Math.round(gaps[i - 1] / g)) * step; put(bars * L + p, c); });
      bars += Math.max(1, Math.ceil((p + step) / L));
    }
  }
  evs.forEach((x, i) => { const nx = evs[i + 1]?.s ?? bars * L; x.e = Math.max(x.s + 120, Math.min(nx, (Math.floor(x.s / L) + 1) * L)); });
  return { strings: n, tuning, bass: n <= 5, evs, bars, times, barred, upside };
}
/** «esta la repites 4 veces», «x3», «(3 veces)». */
export function timesIn(s: string): number { const m = /(?:^|\s|\()[x×]\s*(\d{1,2})\b/i.exec(s) ?? /\b(\d{1,2})\s*(?:veces|x)\b/i.exec(s); const k = m ? Number(m[1]) : 1; return k >= 2 && k <= 16 ? k : 1; }
