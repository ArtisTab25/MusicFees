// Hojas de cifrado de Escenario: el texto que escribe el músico y lo que se dibuja a partir de él.
// El texto es el formato guardado (se lee, se copia y se manda por WhatsApp tal cual). Este archivo no toca
// el DOM: lo usan la vista, el respaldo y las pruebas.
import { CHORDS, chordFromSuffix, stackChords, type ChordType } from "../../score/chords";

export type Mark = "segno" | "coda" | "fine" | "tocoda" | "ds" | "dsalcoda" | "dsalfine" | "dc" | "dcalcoda" | "dcalfine";
export const MARK_TEXT: Record<Mark, string> = {
  segno: "𝄋", coda: "𝄌", fine: "Fine", tocoda: "al 𝄌", ds: "D.S.", dsalcoda: "D.S. al 𝄌", dsalfine: "D.S. al Fine",
  dc: "D.C.", dcalcoda: "D.C. al 𝄌", dcalfine: "D.C. al Fine",
};
const JUMPS = new Set<Mark>(["ds", "dsalcoda", "dsalfine", "dc", "dcalcoda", "dcalfine", "tocoda"]);

/** Acorde (con `hit`: golpe corto y acentuado, «G!»), barra de tiempo «/», silencio de un tiempo «_»,
 *  sostener lo anterior «~» y sin acorde «N.C.». */
export type Item = { k: "chord"; name: string; hit?: boolean } | { k: "slash" } | { k: "nc" } | { k: "rest" } | { k: "hold" };
export interface Bar {
  items: Item[];
  /** «%»: repite el compás anterior. */
  same?: boolean;
  /** Multicompás: cuántos compases de espera dibuja como uno solo. */
  rest?: number;
  repStart?: boolean;
  /** Fin de repetición: cuántas veces se toca en total (2 si no se dice). */
  repEnd?: number;
  /** Barra doble al final (fin de sección). */
  double?: boolean;
  volta?: number[];
  marks: Mark[];
  text?: string;
  meter?: string;
  tempo?: number;
  lyric?: string;
}
export interface Row { bars: Bar[]; line: number }
export interface Section { name: string; rows: Row[]; notes: string[]; line: number }
export interface ChartMeta { title: string; artist: string; key: string; tempo: number; meter: string; attacca: boolean }
export interface Chart { meta: ChartMeta; sections: Section[]; errors: { line: number; msg: string }[] }

const META_KEYS: Record<string, keyof ChartMeta> = {
  titulo: "title", "título": "title", title: "title",
  artista: "artist", autor: "artist", arreglo: "artist", artist: "artist",
  tono: "key", tonalidad: "key", key: "key",
  tempo: "tempo", bpm: "tempo",
  "compás": "meter", compas: "meter", meter: "meter", time: "meter",
  encadenar: "attacca", encadenada: "attacca", attacca: "attacca",
};
const MARK_WORDS: Record<string, Mark> = {
  segno: "segno", coda: "coda", fine: "fine", tocoda: "tocoda", alcoda: "tocoda",
  ds: "ds", dsalcoda: "dsalcoda", dsalfine: "dsalfine", dc: "dc", dcalcoda: "dcalcoda", dcalfine: "dcalfine",
};

// «Fadd9» y «Faug» son Fa con novena y Fa aumentado, no «Fa» seguido de letras sueltas.
const ROOT_RE = /^(Do|Re|Mi|Fa(?!dd|ug)|Sol|La|Si|[A-G])([#b♯♭]?)/;
const LATIN: Record<string, number> = { Do: 0, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11 };
const EN: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function readRoot(s: string): { pc: number; rest: string } | null {
  const m = ROOT_RE.exec(s);
  if (!m) return null;
  let pc = LATIN[m[1]] ?? EN[m[1]];
  if (m[2] === "#" || m[2] === "♯") pc++;
  if (m[2] === "b" || m[2] === "♭") pc--;
  return { pc: (pc + 12) % 12, rest: s.slice(m[0].length) };
}

/** Sufijos que se escriben de muchas formas → la clave de `CHORDS`. */
const ALIAS: [RegExp, string][] = [
  [/^(maj7|ma7|M7|Δ7?|7M|\+7M)$/, "maj7"], [/^(maj9|M9|Δ9)$/, "maj9"],
  [/^(m7b5|m7♭5|-7b5|-7♭5|ø7?|m7\(b5\)|m7\(♭5\))$/, "m7♭5"],
  [/^(dim7|°7|o7)$/, "dim7"], [/^(dim|°|o)$/, "dim"], [/^(aug|\+|\+5|#5)$/, "aug"],
  [/^(m|-|min|mi)$/, "m"], [/^(m7|-7|min7|mi7)$/, "m7"], [/^(m6|-6)$/, "m6"], [/^(m9|-9)$/, "m9"], [/^(m11|-11)$/, "m11"],
  [/^(mMaj7|m\(maj7\)|mM7|-Δ7?|m7M)$/, "m(maj7)"], [/^(madd9|m\(add9\)|m2)$/, "m(add9)"],
  [/^(sus|sus4)$/, "sus4"], [/^(sus2)$/, "sus2"], [/^(2|add9|add2|\(add9\))$/, "add9"], [/^(69|6\/9|6add9)$/, "6/9"],
  [/^(7sus|7sus4)$/, "7sus4"], [/^(7b9|7♭9)$/, "7♭9"], [/^(7#9|7♯9)$/, "7♯9"], [/^(7#5|7♯5|7\+5|\+7)$/, "7♯5"], [/^(7b5|7♭5)$/, "7♭5"],
  [/^(maj7#11|maj7♯11|Δ#11)$/, "maj7♯11"],
];

export interface ChordInfo { root: number; type: ChordType; bass: number | null; name: string }
/** Lee «Bbm7», «Sol7», «F#m7b5/E»… Devuelve null si no empieza con una nota. */
export function parseChord(name: string): ChordInfo | null {
  const [main, bassTxt] = splitBass(name);
  const r = readRoot(main);
  if (!r) return null;
  const type = suffixType(r.rest);
  const b = bassTxt ? readRoot(bassTxt) : null;
  // «D/C7»: lo de abajo no es solo un bajo, es otro acorde (poliacorde).
  if (b?.rest) {
    const low = exactType(b.rest);
    if (low) return { root: b.pc, type: stackChords(r.pc, type, b.pc, low), bass: null, name };
  }
  return { root: r.pc, type, bass: b ? b.pc : null, name };
}
/** Separa el bajo sin confundir la diagonal de «6/9». */
function splitBass(name: string): [string, string | undefined] {
  const [main, ...rest] = name.replace(/6\/9/g, "69").split("/");
  return [main, rest.length ? rest.join("/") : undefined];
}
function exactType(suf: string): ChordType | null {
  const t = CHORDS.find((c) => c.k === suf);
  if (t) return t;
  for (const [re, k] of ALIAS) if (re.test(suf)) return CHORDS.find((c) => c.k === k)!;
  return chordFromSuffix(suf);
}
function suffixType(suf: string): ChordType {
  const t = exactType(suf);
  if (t) return t;
  // Lo que no se entiende: la base más cercana. «maj…» va antes que «m…» para no volverlo menor.
  const base = /^(m7|-7|min7)/.test(suf) ? "m7" : /^(maj|Maj|M|Δ)/.test(suf) ? "maj7" : /^(7|11|13)/.test(suf) ? "7" : /^(m|-)/.test(suf) ? "m" : /^9/.test(suf) ? "9" : /^6/.test(suf) ? "6" : "";
  return CHORDS.find((c) => c.k === base)!;
}

/** ¿Es de verdad un nombre de acorde? («Coda», «Fine» o «Dame» empiezan con una nota pero no lo son). */
export function isChordName(name: string): boolean {
  const n = name.trim(); if (!n || /\s/.test(n) || n.length > 24) return false;
  const r = readRoot(n); if (!r) return false;
  if (exactType(r.rest)) return true;
  const i = r.rest.lastIndexOf("/"); if (i < 0) return false;
  const low = readRoot(r.rest.slice(i + 1));
  return !!exactType(r.rest.slice(0, i)) && !!low && (low.rest === "" || !!exactType(low.rest));
}

const emptyMeta = (): ChartMeta => ({ title: "", artist: "", key: "", tempo: 0, meter: "4/4", attacca: false });
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Separa un renglón de compases en sus compases, con las barras de repetición. */
function splitBars(line: string): { text: string; repStart: boolean; repEnd: number; double: boolean }[] {
  const out: { text: string; repStart: boolean; repEnd: number; double: boolean }[] = [];
  let cur = "", repStart = false, i = 0;
  const push = (end: { repEnd?: number; double?: boolean }) => {
    if (cur.trim() || repStart) out.push({ text: cur.trim(), repStart, repEnd: end.repEnd ?? 0, double: !!end.double });
    else if (out.length && (end.repEnd || end.double)) { const last = out[out.length - 1]; if (end.repEnd) last.repEnd = end.repEnd; if (end.double) last.double = true; }
    cur = ""; repStart = false;
  };
  while (i < line.length) {
    if (line.startsWith("||:", i)) { push({}); repStart = true; i += 3; continue; }
    if (line.startsWith(":||", i) || line.startsWith(":|", i)) {
      i += line.startsWith(":||", i) ? 3 : 2;
      const m = /^\s*[x×](\d+)/.exec(line.slice(i));
      if (m) i += m[0].length;
      push({ repEnd: m ? Math.max(2, +m[1]) : 2 });
      continue;
    }
    if (line.startsWith("||", i)) { push({ double: true }); i += 2; continue; }
    if (line[i] === "|") { push({}); i++; continue; }
    cur += line[i++];
  }
  push({});
  return out;
}

function readBar(text: string, line: number, errors: Chart["errors"]): Bar {
  const bar: Bar = { items: [], marks: [] };
  // Texto entre comillas: rótulo encima del compás («Marimba», «corte», «solo de acordeón»).
  text = text.replace(/"([^"]*)"|“([^”]*)”/g, (_, a, b) => { bar.text = (bar.text ? bar.text + " · " : "") + (a ?? b).trim(); return " "; });
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    let m: RegExpExecArray | null;
    if (tok === "/" || tok === "·") bar.items.push({ k: "slash" });
    else if (/^\/+$/.test(tok)) for (let k = 0; k < tok.length; k++) bar.items.push({ k: "slash" });
    else if (tok === "%") bar.same = true;
    else if (/^_+$/.test(tok)) for (let k = 0; k < tok.length; k++) bar.items.push({ k: "rest" });
    else if (/^~+$/.test(tok)) for (let k = 0; k < tok.length; k++) bar.items.push({ k: "hold" });
    else if (tok.length > 1 && tok.endsWith("!") && parseChord(tok.slice(0, -1))) bar.items.push({ k: "chord", name: tok.slice(0, -1), hit: true });
    else if (/^(N\.?C\.?|x|-)$/i.test(tok)) bar.items.push({ k: "nc" });
    else if ((m = /^[rR](\d+)$/.exec(tok))) bar.rest = Math.max(1, Math.min(999, +m[1]));
    else if ((m = /^(\d(?:[.,]\d)*)\.$/.exec(tok))) bar.volta = m[1].split(/[.,]/).map(Number);
    else if ((m = /^(\d{1,2})\/(\d{1,2})$/.exec(tok))) bar.meter = `${m[1]}/${m[2]}`;
    else if ((m = /^(?:q|♩|bpm)=?(\d{2,3})$/i.exec(tok))) bar.tempo = +m[1];
    else if (tok.startsWith("@")) {
      const mk = MARK_WORDS[norm(tok.slice(1)).replace(/[^a-z]/g, "")];
      if (mk) bar.marks.push(mk); else errors.push({ line, msg: `No conozco la marca «${tok}». Usa @segno, @coda, @fine, @ds, @dc, @dsalcoda…` });
    } else if (parseChord(tok)) bar.items.push({ k: "chord", name: tok });
    else errors.push({ line, msg: `No entiendo «${tok}»: ¿es un acorde? Empieza con una nota (C, Do, Bb, Fa#…).` });
  }
  return bar;
}

/** Lee el texto de una hoja. Nunca falla: lo que no entiende queda en `errors` con su renglón. */
export function parseChart(src: string): Chart {
  const meta = emptyMeta();
  const sections: Section[] = [];
  const errors: Chart["errors"] = [];
  let sec: Section | null = null, lastRow: Row | null = null;
  // Una nota («!») escrita antes de la primera sección es de esa sección, no de una sección vacía.
  let early: string[] = [];
  const lines = src.replace(/\r/g, "").split("\n");
  const ensure = (line: number) => { if (!sec) { sec = { name: "", rows: [], notes: early, line }; early = []; sections.push(sec); } return sec; };
  lines.forEach((raw, idx) => {
    const line = idx + 1;
    const t = raw.replace(/\s*\/\/.*$/, "").trim();
    if (!t) return;
    const mm = /^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s*:\s*(.*)$/.exec(t);
    if (mm && META_KEYS[norm(mm[1])] && !t.includes("|")) {
      const k = META_KEYS[norm(mm[1])], v = mm[2].trim();
      if (k === "tempo") meta.tempo = parseInt(v, 10) || 0;
      else if (k === "attacca") meta.attacca = /^(s[ií]|yes|1|true)/i.test(v);
      else (meta as unknown as Record<string, string>)[k] = v;
      return;
    }
    if (t.startsWith("!")) { if (sec) sec.notes.push(t.slice(1).trim()); else early.push(t.slice(1).trim()); return; }
    if (t.startsWith(">")) {
      if (!lastRow) { errors.push({ line, msg: "La letra («>») va debajo de un renglón de compases." }); return; }
      const parts = t.slice(1).split("|");
      lastRow.bars.forEach((b, i) => { const p = parts[i]?.trim(); if (p) b.lyric = p; });
      return;
    }
    let body = t;
    const sm = /^\[([^\]]*)\]\s*(.*)$/.exec(t);
    if (sm) {
      sec = { name: sm[1].trim(), rows: [], notes: early, line };
      early = [];
      sections.push(sec);
      body = sm[2];
      lastRow = null;
      if (!body) return;
    }
    const bars = splitBars(body).map((b) => {
      const bar = readBar(b.text, line, errors);
      if (b.repStart) bar.repStart = true;
      if (b.repEnd) bar.repEnd = b.repEnd;
      if (b.double) bar.double = true;
      return bar;
    });
    if (!bars.length) return;
    lastRow = { bars, line };
    ensure(line).rows.push(lastRow);
  });
  if (early.length) ensure(lines.length).notes.push(...early);
  if (!meta.meter) meta.meter = "4/4";
  return { meta, sections, errors };
}

export const barsOf = (s: Section) => s.rows.flatMap((r) => r.bars);
/** Compases que realmente se tocan en una sección (sin repeticiones ni saltos): un multicompás cuenta completo. */
export const barCount = (s: Section) => barsOf(s).reduce((n, b) => n + (b.rest ?? 1), 0);

export interface RouteStep { label: string; section: number | null; times: number }
/** La «ruta» de la pieza para la tira de arriba: secciones en orden, ×N y saltos. */
export function route(c: Chart): RouteStep[] {
  const out: RouteStep[] = [];
  c.sections.forEach((s, i) => {
    const bars = barsOf(s);
    if (!bars.length && !s.name) return;
    // Toda la sección se repite si termina en «:||» y no hay otro inicio de repetición ni casillas dentro
    // (sin «||:» la repetición regresa al principio de la sección).
    const whole = bars.length > 0 && !!bars[bars.length - 1].repEnd && !bars.slice(1).some((b) => b.repStart) && !bars.slice(0, -1).some((b) => b.repEnd) && !bars.some((b) => b.volta);
    const times = whole ? bars[bars.length - 1].repEnd! : 1;
    out.push({ label: s.name || (i === 0 ? "Inicio" : `Parte ${i + 1}`), section: i, times });
    for (const b of bars) for (const m of b.marks) if (JUMPS.has(m)) out.push({ label: MARK_TEXT[m], section: null, times: 1 });
  });
  // Dos pasos iguales seguidos (dos renglones de una sección dividida) se juntan.
  return out.filter((s, i) => !(i && s.section === null && out[i - 1].section === null && s.label === out[i - 1].label));
}

/** Acordes distintos de la hoja, en el orden en que aparecen (para el resumen y las figuras). */
export function chordsIn(c: Chart): string[] {
  const seen = new Set<string>();
  for (const s of c.sections) for (const b of barsOf(s)) for (const it of b.items) if (it.k === "chord") seen.add(it.name);
  return [...seen];
}

/** Medida (tiempo, compás) vigente al empezar cada compás: el multicompás cuenta con la última. */
export function meterAt(c: Chart, si: number, bi: number): { meter: string; tempo: number } {
  let meter = c.meta.meter || "4/4", tempo = c.meta.tempo || 100;
  for (let s = 0; s <= si; s++) {
    const bars = barsOf(c.sections[s]);
    for (let b = 0; b < bars.length && (s < si || b <= bi); b++) {
      if (bars[b].meter) meter = bars[b].meter!;
      if (bars[b].tempo) tempo = bars[b].tempo!;
    }
  }
  return { meter, tempo };
}

// ---------- puente desde una canción analizada ----------
export interface SongForChart {
  title: string; artist: string; tempo: number; meter: string; key: string;
  /** Acordes por compás: [compás, posición 0–1 dentro del compás, nombre]. */
  chords: [number, number, string][];
  sections: { b0: number; b1: number; name: string }[];
  bars: number;
}

/** Escribe una hoja a partir de los acordes y secciones de una canción (4 compases por renglón; «%» si se repite). */
export function chartFromSong(s: SongForChart): string {
  const byBar = new Map<number, [number, string][]>();
  for (const [b, pos, name] of s.chords) {
    const clean = name.replace(/\s+/g, "");
    if (!parseChord(clean)) continue;
    (byBar.get(b) ?? byBar.set(b, []).get(b)!).push([pos, clean]);
  }
  const secs = s.sections.length ? s.sections.slice().sort((a, b) => a.b0 - b.b0) : [{ b0: 0, b1: s.bars - 1, name: "" }];
  const lines = [`Título: ${s.title || "Sin título"}`];
  if (s.artist) lines.push(`Artista: ${s.artist}`);
  if (s.key) lines.push(`Tono: ${s.key}`);
  if (s.tempo) lines.push(`Tempo: ${Math.round(s.tempo)}`);
  lines.push(`Compás: ${s.meter || "4/4"}`, "");
  if (!s.chords.length) lines.push("! Esta canción no tenía acordes: cambia cada «/» por el acorde de ese compás.");
  let prev = "", held = "";
  for (const sec of secs) {
    const cells: string[] = [];
    for (let b = sec.b0; b <= Math.min(sec.b1, s.bars - 1); b++) {
      const list = (byBar.get(b) ?? []).sort((x, y) => x[0] - y[0]);
      let cell: string;
      if (!list.length) cell = held ? (prev === held ? "%" : held) : "/";
      else if (list.length === 1 && list[0][0] < 0.2) cell = list[0][1];
      else {
        // Dos o más acordes: se reparten en 4 tiempos con barras («G / D7 /»).
        const slots = ["/", "/", "/", "/"];
        if (list[0][0] >= 0.2 && held) slots[0] = held;
        for (const [pos, n] of list) slots[Math.min(3, Math.round(pos * 4))] = n;
        cell = slots.join(" ");
      }
      if (list.length) held = list[list.length - 1][1];
      if (cell === prev && cell !== "/" && cell !== "%") cell = "%";
      else prev = cell === "%" ? prev : cell;
      cells.push(cell);
    }
    if (!cells.length) continue;
    for (let i = 0; i < cells.length; i += 4) {
      const head = i === 0 ? `[${sec.name || "Tema"}] ` : "";
      lines.push(`${head}${cells.slice(i, i + 4).join(" | ")} |`);
    }
    lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export const SAMPLE = `Título: Cumbia de ejemplo
Artista: MusicFees
Tono: G
Tempo: 96
Compás: 4/4

! Entrada con acordeón; el bajo entra en el compás 3
[IN] G / D7 / | G | % | D7 :|| x2

[A] ||: G | C | D7 | G |
G | C | 1. D7 :|| 2. D7 / G / ||
> Así se escribe | la letra | debajo | del renglón

[Puente] Em | Am | "corte" D7 / / / | r8 "Solo de acordeón"

[Final] @segno C | G/B | Am7 | D7sus4 D7 ||
G | @fine G ||
`;

// ---------- transporte (subir o bajar el tono) ----------
const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const MIXED = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const LAT = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" } as Record<string, string>;

/** Tónica y modo del texto de «Tono:» («Mi mayor», «Am», «La menor», «Bb»). */
export function keyOf(key: string): { pc: number; minor: boolean } | null {
  const r = readRoot(key.trim());
  if (!r) return null;
  return { pc: r.pc, minor: /^(m(?!aj)|-|\s*menor|\s*minor|\s*min)/i.test(r.rest) };
}
/** Tabla de nombres según la tonalidad: con bemoles en Fa, Si♭, Mi♭…; con sostenidos en Mi, Si, Fa♯… */
function spelling(key: { pc: number; minor: boolean } | null): string[] {
  if (!key) return MIXED;
  const maj = key.minor ? (key.pc + 3) % 12 : key.pc;
  if ([5, 10, 3, 8, 1].includes(maj)) return FLAT;
  if ([7, 2, 9, 4, 11, 6].includes(maj)) return maj === 7 || maj === 2 ? MIXED : SHARP;
  return MIXED;
}
const nameIn = (pc: number, table: string[], latin: boolean) => {
  const n = table[((pc % 12) + 12) % 12];
  return latin ? LAT[n[0]] + n.slice(1) : n;
};
/** Mueve un acorde `semis` medios tonos y lo escribe como lo escribiría un músico en la tonalidad nueva. */
export function transposeChord(name: string, semis: number, newKey: { pc: number; minor: boolean } | null = null): string {
  if (!semis) return name;
  const [main, bassTxt] = splitBass(name);
  const r = readRoot(main);
  if (!r) return name;
  const latin = /^(Do|Re|Mi|Fa(?!dd|ug)|Sol|La|Si)/.test(main), table = spelling(newKey);
  let out = nameIn(r.pc + semis, table, latin) + r.rest;
  if (bassTxt !== undefined) { const b = readRoot(bassTxt); out += "/" + (b ? nameIn(b.pc + semis, table, /^(Do|Re|Mi|Fa(?!dd|ug)|Sol|La|Si)/.test(bassTxt)) + b.rest : bassTxt); }
  return out;
}
/** «Mi mayor» +1 → «Fa mayor». */
export function transposeKey(key: string, semis: number): string {
  if (!semis || !key.trim()) return key;
  const k = keyOf(key), r = readRoot(key.trim());
  if (!k || !r) return key;
  const nk = { pc: (k.pc + semis + 12 * 10) % 12, minor: k.minor };
  return nameIn(nk.pc, spelling(nk), /^(Do|Re|Mi|Fa(?!dd|ug)|Sol|La|Si)/.test(key.trim())) + r.rest;
}
/** La tonalidad nueva, para escribir bien los acordes (si la hoja no dice el tono, se adivina por el primer acorde). */
export function targetKey(c: Chart, semis: number) {
  const k = keyOf(c.meta.key) ?? (() => { const f = chordsIn(c)[0]; const i = f ? parseChord(f) : null; return i ? { pc: i.root, minor: i.type.iv.includes(3) && !i.type.iv.includes(4) } : null; })();
  return k ? { pc: (k.pc + semis + 120) % 12, minor: k.minor } : null;
}
/** Devuelve la hoja con todos sus acordes movidos (para mostrar; el texto no cambia). */
export function transposeChart(c: Chart, semis: number): Chart {
  if (!semis) return c;
  const nk = targetKey(c, semis);
  const sections = c.sections.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, bars: r.bars.map((b) => ({ ...b, items: b.items.map((i) => (i.k === "chord" ? { ...i, name: transposeChord(i.name, semis, nk) } : i)) })) })) }));
  return { ...c, meta: { ...c.meta, key: transposeKey(c.meta.key, semis) }, sections };
}
/** Reescribe el texto con los acordes movidos (botón «Dejar así en la hoja»). */
export function transposeText(src: string, semis: number): string {
  if (!semis) return src;
  const nk = targetKey(parseChart(src), semis);
  return src.split("\n").map((line) => {
    const t = line.trim();
    if (!t || t.startsWith(">") || t.startsWith("!") || t.startsWith("//")) return line;
    const mm = /^(\s*)([A-Za-zÁÉÍÓÚáéíóúñÑ]+)(\s*:\s*)(.*)$/.exec(line);
    if (mm && META_KEYS[norm(mm[2])] && !line.includes("|")) return META_KEYS[norm(mm[2])] === "key" ? mm[1] + mm[2] + mm[3] + transposeKey(mm[4], semis) : line;
    const head = /^(\s*\[[^\]]*\]\s*)?/.exec(line)![0];
    const body = line.slice(head.length).replace(/("[^"]*"|“[^”]*”)|(\/\/.*$)|([^\s|:"]+)/g, (all, q, com, tok) => {
      if (q || com || !tok) return all;
      if (/^(r\d+|\d+(\.\d+)*\.|\d+\/\d+|[q♩]=?\d+|bpm\d+|%|\/+|@\S+|N\.?C\.?|x\d*|-)$/i.test(tok)) return tok;
      if (/^_+$|^~+$/.test(tok)) return tok;
      const bang = tok.length > 1 && tok.endsWith("!") ? "!" : "", core = bang ? tok.slice(0, -1) : tok;
      return parseChord(core) ? transposeChord(core, semis, nk) + bang : tok;
    });
    return head + body;
  }).join("\n");
}

// ---------- recorrido para reproducir (repeticiones, casillas y saltos) ----------
/** `el`: cuál acorde escrito del compás es (para marcarlo); −1 si es el acorde que sigue sonando del compás anterior. */
export interface PlayBar { si: number; bi: number; beats: number; tempo: number; meter: string; rest?: boolean; chords: { at: number; name: string; hit?: boolean; el: number }[] }
/** Compases en el orden en que se tocan. Las repeticiones no se repiten después de un D.S./D.C. */
export function playOrder(c: Chart): PlayBar[] {
  const flat: { si: number; bi: number; b: Bar; meter: string; tempo: number }[] = [];
  let meter = c.meta.meter || "4/4", tempo = c.meta.tempo || 100;
  c.sections.forEach((s, si) => barsOf(s).forEach((b, bi) => {
    if (b.meter) meter = b.meter;
    if (b.tempo) tempo = b.tempo;
    flat.push({ si, bi, b, meter, tempo });
  }));
  const out: PlayBar[] = [];
  let i = 0, start = 0, pass = 1, jumped = false, segno = -1, lastChord = "";
  const beatsOf = (m: string) => { const [n, d] = m.split("/").map(Number); return (n || 4) * 4 / (d || 4); };
  while (i < flat.length && out.length < 4000) {
    const f = flat[i], b = f.b;
    if (b.repStart && !(b.volta)) { if (start !== i) pass = 1; start = i; }
    if (b.marks.includes("segno") && segno < 0) segno = i;
    // Casillas: en cada vuelta la suya; después de un D.S./D.C., solo la última (sin repetir).
    if (b.volta && (jumped ? !!flat[i + 1]?.b.volta : !b.volta.includes(pass))) { i++; continue; }
    const beats = beatsOf(f.meter) * (b.rest ?? 1);
    const items = b.same && !b.items.length ? [] : b.items;
    const chords: { at: number; name: string; hit?: boolean; el: number }[] = [];
    // Cada compás suena con su acorde: si empieza sin acorde escrito («/», «%»), sigue el anterior.
    const first = items[0];
    if (!b.rest && lastChord && (!first || first.k === "slash" || first.k === "hold")) chords.push({ at: 0, name: lastChord, el: -1 });
    let el = 0;
    items.forEach((it, k) => {
      if (it.k === "chord") { chords.push({ at: (k / items.length) * beats, name: it.name, el: el++, ...(it.hit ? { hit: true } : {}) }); lastChord = it.name; }
      else if (it.k === "nc") lastChord = "";
    });
    out.push({ si: f.si, bi: f.bi, beats, tempo: f.tempo, meter: f.meter, chords, ...(b.rest ? { rest: true } : {}) });
    if (jumped && b.marks.includes("fine")) break;
    if (jumped && b.marks.includes("tocoda")) {
      const coda = flat.findIndex((x, k) => k > i && x.b.marks.includes("coda"));
      if (coda > 0) { i = coda; continue; }
    }
    if (b.repEnd && !jumped && pass < b.repEnd) { pass++; i = start; continue; }
    if (b.repEnd) { pass = 1; start = i + 1; }
    else if (b.volta && pass > 1 && !(flat[i + 1]?.b.volta)) { pass = 1; start = i + 1; }
    const jump = b.marks.find((m) => /^(ds|dc)/.test(m));
    if (jump && !jumped) { jumped = true; pass = 1; i = jump.startsWith("ds") && segno >= 0 ? segno : 0; continue; }
    i++;
  }
  return out;
}

// ---------- cifras con letra (Cifra Club, Ultimate Guitar, PDF de otros programas, texto pegado) ----------
export const SECTION_RE = /^\s*[[(]?\s*(intro(?:ducci[oó]n)?|verso|estrofa|coro|estribillo|puente|pre-?coro|pre-?estribillo|solo|final|outro|interludio|instrumental|riff|parte\s*\w+|[A-D])\s*\d*\s*[\])]?\s*:?\s*$/i;
/** Un acorde escrito suelto: nota y luego solo lo que se usa en cifrados (m, 7, maj, sus, add, °, /bajo…); así
 *  «Coro», «Dame» o «Amor» no cuentan como acordes. */
const CHORD_TOK = /^\(?(Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b♯♭]?(m|min|maj|M|dim|aug|sus|add|no|°|ø|Δ|\+|-|\d|[#b♯♭]|\(|\))*(\/(Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b♯♭]?)?\)?$/;
export const isChordTok = (t: string) => t.length <= 12 && CHORD_TOK.test(t) && !!parseChord(t.replace(/[()]/g, ""));
/** ¿Es un renglón de acordes? (casi todo lo que tiene son acordes o barras). */
export function isChordLine(l: string): boolean {
  const toks = l.trim().split(/\s+/).filter((t) => t && !/^[|/:\-x%.]+$/.test(t) && !/^x\d+$/i.test(t));
  if (!toks.length) return false;
  return toks.filter(isChordTok).length / toks.length >= 0.8;
}
/** ¿El texto ya está escrito en el formato de hojas de MusicFees? */
export const looksLikeChart = (src: string) => /\|/.test(src) || /^\s*\[[^\]]+\]\s*\S/m.test(src) || /^\s*t[ií]tulo\s*:/im.test(src);

/** Convierte una cifra con acordes encima de la letra en una hoja: cada acorde es un compás (o lo que
 *  marquen las barras «|»), y la letra de abajo se reparte entre los acordes según su columna. */
export function lyricSheetToChart(lines: string[], title = ""): { text: string; chordLines: number } {
  const out: string[] = [];
  const clean = lines.map((l) => l.replace(/\t/g, "    ").replace(/\s+$/, ""));
  let t = title.trim();
  let i = 0;
  // Título: el primer renglón que no es acordes ni sección.
  if (!t) for (; i < clean.length; i++) { const l = clean[i].trim(); if (!l) continue; if (!isChordLine(l) && !SECTION_RE.test(l)) { t = l; i++; } break; }
  out.push(`Título: ${t || "Cifra importada"}`, "Compás: 4/4", "");
  let n = 0, pendingSection = "", loose = 0;
  for (; i < clean.length; i++) {
    const l = clean[i];
    if (!l.trim()) continue;
    if (SECTION_RE.test(l.trim()) && !isChordLine(l)) { pendingSection = l.trim().replace(/^[[(]\s*|\s*[\])]?\s*:?\s*$/g, ""); continue; }
    if (!isChordLine(l)) { if (l.trim() !== t) loose++; continue; }
    n++;
    // Columna de cada acorde (o compases ya marcados con «|»).
    let bars: string[], lyric: string | null = null;
    if (l.includes("|")) bars = l.split("|").map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+/).map((tk) => (isChordTok(tk) ? tk.replace(/[()]/g, "") : tk === "/" ? "/" : "")).filter(Boolean).join(" "));
    else {
      const cols: { c: number; name: string }[] = [];
      l.replace(/\S+/g, (m, off: number) => { if (isChordTok(m)) cols.push({ c: off, name: m.replace(/[()]/g, "") }); return m; });
      bars = cols.map((x) => x.name);
      const next = clean[i + 1];
      if (next && next.trim() && !isChordLine(next) && !SECTION_RE.test(next.trim())) {
        i++;
        // Cada corte se recorre al inicio de la palabra donde cae (el acorde va sobre una sílaba).
        const snap = (c: number) => { let k = Math.min(c, next.length); while (k > 0 && /\S/.test(next[k - 1] ?? "") && /\S/.test(next[k] ?? "")) k--; return k; };
        const cuts = cols.map((x, k) => (k === 0 ? 0 : snap(x.c)));
        const segs = cols.map((_, k) => next.slice(cuts[k], cuts[k + 1] ?? undefined).replace(/\s+/g, " ").trim().replace(/\|/g, "/"));
        lyric = segs.join(" | ");
      }
    }
    if (!bars.length) continue;
    out.push(`${pendingSection ? `[${pendingSection}] ` : ""}${bars.join(" | ")} |`);
    if (lyric && lyric.replace(/[\s|]/g, "")) out.push(`> ${lyric}`);
    if (pendingSection) pendingSection = "";
  }
  if (loose) out.push("", `// ${loose} ${loose === 1 ? "renglón" : "renglones"} de letra sin acordes arriba no ${loose === 1 ? "se pasó" : "se pasaron"} a la hoja.`);
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n") + "\n", chordLines: n };
}

/** Duración en segundos tocando la hoja completa (con repeticiones y saltos). `bpm`: tempo de hoy, si cambió. */
export function chartSeconds(c: Chart, bpm?: number | null): number {
  const base = c.meta.tempo || 100, f = bpm ? bpm / base : 1;
  return playOrder(c).reduce((s, b) => s + (b.beats * 60) / (b.tempo * f), 0);
}
/** «3:25» o «1 h 02 min». */
export function clockText(sec: number): string {
  const s = Math.round(sec);
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
