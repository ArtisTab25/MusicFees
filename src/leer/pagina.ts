// Una imagen → renglones con texto. La letra la lee el modelo en español; los acordes, otro que solo conoce letras de
// acorde (el español se come los sostenidos); y las tablaturas, carácter por carácter sobre su propia cuadrícula.
import { isChordLine, isChordTok, SECTION_RE } from "../modules/escenario/chart";
import { bands, blank, crop, double, findTabs, group, runs, skew, staffLines, strip, toGray, turn, type Box, type Gray, type TabFound } from "./imagen";
import { alike, classify, openRun, type Kind, type Row } from "./texto";

export interface OSym extends Box { t: string; c: number }
export interface OLine extends Box { syms: OSym[]; /** palabras: índice de su primera letra */ words: number[]; conf: number }
/** El lector de letras. En la app es Tesseract; `only`: caracteres permitidos. */
export interface Engine { page: (g: Gray) => Promise<OLine[]>; line: (g: Gray, only: string) => Promise<OSym[]> }
export interface Page { rows: Row[]; /** imagen ya limpia y derecha, para enseñar cada renglón */ img: Gray; tabs: number; staves: number }
type Raw = { text: string; conf: number; y0: number; y1: number; size?: number; kind?: Kind };

const CHORD = "ABCDEFG#bmajdinsu0123456789/()+", TAB = "0123456789/hpbrxX()", median = (l: number[]) => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
const inside = (s: Box, a: number, z: number) => { const m = (s.x0 + s.x1) / 2; return m >= a - 2 && m <= z + 2; };

async function readTabBlock(g: Gray, t: TabFound, e: Engine): Promise<Raw[]> {
  const col = (x: number) => Math.round((x - t.x0) / t.cell), cells: { col: number; b: Box; k: "~" | "-" | "g" }[][] = [];
  const dashH = median(t.ys.flatMap((y) => runs(g, Math.round(y) - t.half + 1, Math.round(y) + t.half).filter((r) => r.x1 - r.x0 < t.cell && r.y1 - r.y0 <= t.half * 0.45).map((r) => r.y1 - r.y0))) || 3;
  for (const y of t.ys) {
    const l: { col: number; b: Box; k: "~" | "-" | "g" }[] = [];
    for (const r of group(runs(g, Math.round(y) - t.half + 1, Math.round(y) + t.half), Math.max(2, t.cell * 0.12))) {
      const h = r.y1 - r.y0, n = Math.max(1, Math.round((r.x1 - r.x0) / t.cell)), flat = h <= dashH + 1, wave = !flat && h <= dashH + 5 && h < t.half * 0.55;
      for (let i = 0; i < n; i++) { const x0 = r.x0 + (i * (r.x1 - r.x0)) / n, x1 = r.x0 + ((i + 1) * (r.x1 - r.x0)) / n; l.push({ col: col((x0 + x1) / 2), b: { x0, x1, y0: Math.round(y) - t.half + 1, y1: Math.round(y) + t.half }, k: flat ? "-" : wave ? "~" : "g" }); }
    }
    cells.push(l);
  }
  // Barra de compás: la misma columna con tinta en todas las cuerdas.
  const cols = new Map<number, number>(); for (const l of cells) for (const c of new Set(l.filter((x) => x.k === "g" && x.col >= 0).map((x) => x.col))) cols.set(c, (cols.get(c) ?? 0) + 1);
  const bar = (c: number) => (cols.get(c) ?? 0) >= Math.ceil(t.ys.length * 0.8);
  const read = async (l: { b: Box }[], only: string) => { if (!l.length) return []; const s = strip(l.map((x) => double(crop(g, x.b, 1))), Math.round(t.cell * 1.1)), sy = await e.line(s.img, only); return l.map((_, i) => { const k = sy.filter((q) => inside(q, s.at[i].a, s.at[i].z)); return { t: k.map((q) => q.t).join("")[0] ?? "", c: k[0]?.c ?? 0 }; }); };
  const labels = await read(cells.map((l) => l.find((x) => x.k === "g" && x.col < 0) ?? { b: { x0: 0, x1: 1, y0: 0, y1: 1 } }), "EADGBCFebgdacf#"), out: Raw[] = [];
  for (const [i, l] of cells.entries()) {
    const gl = l.filter((x) => x.k === "g" && x.col >= 0 && !bar(x.col)), got = await read(gl, TAB), W = Math.max(...cells.map((q) => Math.max(0, ...q.map((x) => x.col)))) + 1, s = Array.from({ length: W }, () => "-"); let conf = 100;
    for (const x of l) if (x.col >= 0) s[x.col] = bar(x.col) ? "|" : x.k === "~" ? "~" : s[x.col];
    // Lo que no se leyó en fila se intenta solo; si es bajito, es una onda de vibrato.
    for (const [k, x] of gl.entries()) if (!got[k].t) { const r = runs(g, x.b.y0, x.b.y1, Math.floor(x.b.x0), Math.ceil(x.b.x1)), hh = Math.max(0, ...r.map((q) => q.y1 - q.y0)); got[k] = hh < t.half * 0.6 ? { t: "~", c: 80 } : (await read([x, x, x], TAB)).find((q) => q.t) ?? got[k]; }
    gl.forEach((x, k) => { s[x.col] = got[k].t || "?"; conf = Math.min(conf, got[k].t ? got[k].c : 20); });
    const y = t.ys[i]; out.push({ text: `${/[A-Ga-g]/.test(labels[i]?.t ?? "") ? labels[i].t : " "}|${s.join("")}`, conf, y0: Math.round(y) - t.half, y1: Math.round(y) + t.half, kind: "tab" });
  }
  return out;
}

/** ¿Parece un renglón de acordes mal leído? Palabras cortas que empiezan con A–G en mayúscula. */
const maybeChords = (s: string) => { const l = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/[()|*,.\-–]/g, " ").replace(/(\S*\/){2,}\S*/g, (m) => m.replace(/\//g, " ")).split(/\s+/).filter(Boolean); return l.length > 0 && l.filter((w) => /^[A-G][A-Za-z0-9#+/íÍ°]{0,7}$/.test(w) && !/[eouáéóú]{1}[a-z]*[eouáéó]/.test(w)).length / l.length >= 0.75 && l.reduce((n, w) => n + w.length, 0) / l.length <= 5; };

/** Palabritas sueltas y muy separadas («[e», «B7      E      Lo»): puede ser un renglón de acordes que se leyó mal. */
const loose = (s: string) => { const l = s.trim().split(/\s{3,}/); return l.length <= 8 && l.every((w) => w.length <= 3 && !/\s/.test(w)); };

export async function readPage(px: Uint8ClampedArray | Uint8Array, w: number, h: number, e: Engine, o: { title?: boolean } = {}): Promise<Page> {
  let g: Gray = toGray(px, w, h); const deg = (g as Gray & { dark: boolean }).dark ? 0 : skew(g); if (deg) g = turn(g, deg);
  const staves = staffLines(g), tabs = findTabs(g), work: Gray = { ...g, d: g.d.slice() }, raw: Raw[] = [];
  for (const t of tabs) { raw.push(...await readTabBlock(g, t, e)); blank(work, t.box); }
  const big = w < 1500, lines = (await e.page(big ? double(work) : work)).map((l) => (big ? half(l) : l)).filter((l) => l.syms.length);
  // Ancho de una letra en la hoja: con él la posición se vuelve columna.
  const pitch: number[] = []; for (const l of lines) l.words.forEach((a, i) => { const z = l.words[i + 1] ?? l.syms.length; if (z - a >= 4) pitch.push((l.syms[z - 1].x0 - l.syms[a].x0) / (z - a - 1)); });
  const W = median(pitch) || 12, X0 = Math.min(...lines.filter((l) => l.conf > 50).map((l) => l.x0), w), tall = median(lines.map((l) => l.y1 - l.y0));
  const place = (l: { x: number; t: string }[]) => { let s = ""; for (const q of l) { const c = Math.max(0, Math.round((q.x - X0) / W)); s = s.padEnd(Math.max(c, s.length + (s ? 1 : 0))) + q.t; } return s; };
  const text = (l: OLine) => { const at: number[] = []; let s = ""; l.words.forEach((a, i) => { const z = l.words[i + 1] ?? l.syms.length, c = Math.max(0, Math.round((l.syms[a].x0 - X0) / W)); s = s.padEnd(i ? s.length + Math.max(1, Math.min(c - s.length, Math.round((l.syms[a].x0 - l.syms[a - 1].x1) / W))) : c); for (let k = a; k < z; k++) { at.push(s.length); s += l.syms[k].t; } }); return { s, at }; };
  const done: { l: OLine; r: Raw; chords?: { x: number; t: string }[]; at?: number[] }[] = [];
  /** Lee una franja como acordes: cada palabra recortada, con el modelo que solo conoce letras de acorde. */
  const chords = async (l: Box, syms: OSym[]) => {
    const y0 = Math.max(0, l.y0 - 3), y1 = l.y1 + 3, ws = group(runs(g, y0, y1, Math.max(0, l.x0 - 4), Math.min(w, l.x1 + 4)), W * 0.75).filter((b) => b.x1 - b.x0 > W * 0.3 && b.y1 - b.y0 > tall * 0.3), st = strip(ws.map((b) => double(crop(g, { ...b, y0, y1 }, 2))), Math.round(W * 2.4)), sy = ws.length ? await e.line(st.img, CHORD) : [];
      return ws.map((b, i) => {
        const k = sy.filter((q) => inside(q, st.at[i].a, st.at[i].z)), t = k.map((q) => q.t).join(""), was = syms.filter((q) => inside(q, b.x0, b.x1)).map((q) => q.t).join("");
        // Cuántos trazos sueltos tiene: «C» leída como «Cc» es uno, y «G#m» leído como «Gm» son tres.
        const n = runs(g, y0, y1, Math.floor(b.x0), Math.ceil(b.x1)).filter((q) => q.y1 - q.y0 > tall * 0.25).length, pick = [t, t.slice(0, n), was, was.slice(0, n)].find((q) => isChordTok(q)) ?? (t || was), ok = isChordTok(pick) || openRun(pick) !== pick;
        const both = !syms.length || alike(pick.replace(/#/g, ""), was) >= 0.5; return { x: b.x0, t: pick, ok, c: !ok ? 20 : pick.length === n && both ? 95 : pick === t ? Math.min(...k.map((q) => q.c)) : 45 };
      }).filter((q) => q.t && !/^[-–—_.,*:|~()]+$/.test(q.t));
  };
  for (const l0 of lines.sort((a, b) => a.y0 - b.y0)) {
    const l = snug(tidy(l0, W));
    const { s, at } = text(l), r: Raw = { text: s, conf: l.conf, y0: l.y0, y1: l.y1, size: median(l.syms.map((q) => q.y1 - q.y0)) };
    if ((!SECTION_RE.test(s.trim()) || /^[A-D]$/.test(s.trim())) && (isChordLine(s) || maybeChords(s) || loose(s))) {
      const got = await chords(l, l.syms);
      if (got.length && got.filter((q) => q.ok).length / got.length >= (isChordLine(s) || maybeChords(s) ? 0.75 : 1)) { r.text = place(got); r.kind = "acordes"; r.conf = Math.round(got.reduce((n, q) => n + (q.ok ? q.c : 0), 0) / got.length); if (got.some((q) => !q.ok)) r.conf = Math.min(r.conf, 40); done.push({ l, r, chords: got }); continue; }
    }
    done.push({ l, r, at });
  }
  // El lector se salta a veces un acorde solo en su renglón: lo que tiene tinta y nadie leyó se intenta como acordes.
  for (const b of bands(work, tall)) if (!done.some(({ l }) => Math.min(l.y1, b.y1) - Math.max(l.y0, b.y0) > (b.y1 - b.y0) * 0.4)) {
    const got = await chords(b, []); if (!got.length || got.length > 12 || !got.every((q) => q.ok)) continue; const syms = got.map((q) => ({ ...b, t: q.t, c: q.c, x0: q.x, x1: q.x + W })); done.push({ l: { ...b, syms, words: [0], conf: 80 }, r: { text: place(got), conf: Math.min(80, ...got.map((q) => q.c)), y0: b.y0, y1: b.y1, size: b.y1 - b.y0, kind: "acordes" }, chords: got });
  }
  done.sort((a, b) => a.l.y0 - b.l.y0);
  // Con letra de ancho variable la columna engaña: cada acorde se pone sobre la letra que tiene justo abajo.
  done.forEach((d, i) => { const n = done[i + 1]; if (!d.chords || !n?.at || n.l.y0 - d.l.y1 > tall * 2.5) return; let s = ""; for (const c of d.chords) { let k = n.l.syms.findIndex((q) => q.x1 > c.x + W * 0.3); const at = k >= 0 ? n.at[k] : n.r.text.length + Math.max(1, Math.round((c.x - n.l.x1) / W)); s = s.padEnd(Math.max(at, s.length + (s ? 1 : 0))) + c.t; } d.r.text = s; });
  raw.push(...done.map((d) => d.r)); raw.sort((a, b) => a.y0 - b.y0);
  // Fuera los íconos de la app y las manchas: poca seguridad y casi sin letras.
  const good = raw.filter((r) => r.kind || (r.conf >= 35 && (r.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2 && !((r.y0 > h * 0.93 || r.y1 < h * 0.04) && r.conf < 75)));
  return { rows: classify(good, o), img: g, tabs: tabs.length, staves };
}
/** Quita los íconos de los lados (flechas, estrellas): dibujos más altos que la letra y separados de ella. */
function tidy(l: OLine, W: number): OLine {
  const tall = median(l.syms.map((q) => q.y1 - q.y0)); let a = 0, z = l.words.length; const word = (i: number) => l.syms.slice(l.words[i], l.words[i + 1] ?? l.syms.length), odd = (i: number) => { const w = word(i); return w.length <= 3 && (w.every((q) => q.y1 - q.y0 > tall * 1.35) || !/[\p{L}\p{N}]/u.test(w.map((q) => q.t).join(""))); };
  const gap = (i: number) => word(i + 1)[0].x0 - word(i)[word(i).length - 1].x1; let k = 0; while (l.words.length - k > 1 && odd(k)) k++; if (k && gap(k - 1) > W * 1.7) a = k;
  while (z - a > 1 && odd(z - 1) && gap(z - 2) > W * 2) z--;
  if (!a && z === l.words.length) return l; const s0 = l.words[a], syms = l.syms.slice(s0, l.words[z] ?? l.syms.length); return { ...l, syms, words: l.words.slice(a, z).map((k) => k - s0), x0: syms[0].x0, x1: syms[syms.length - 1].x1, y0: Math.min(...syms.map((q) => q.y0)), y1: Math.max(...syms.map((q) => q.y1)) };
}
/** Alto verdadero del renglón: una mancha o el acorde de arriba no deben estirarlo. */
function snug(l: OLine): OLine { const a = median(l.syms.map((q) => q.y0)), z = median(l.syms.map((q) => q.y1)), h = Math.max(4, z - a), k = l.syms.filter((q) => q.y0 > a - h * 0.9 && q.y1 < z + h * 0.9); return k.length ? { ...l, y0: Math.min(...k.map((q) => q.y0)), y1: Math.max(...k.map((q) => q.y1)) } : l; }
const half = (l: OLine): OLine => { const f = (b: Box) => ({ x0: b.x0 / 2, y0: b.y0 / 2, x1: b.x1 / 2, y1: b.y1 / 2 }); return { ...l, ...f(l), syms: l.syms.map((s) => ({ ...s, ...f(s) })) }; };
