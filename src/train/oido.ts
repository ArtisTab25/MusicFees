// Oído (módulo 5 del plan 2): intervalos, acordes, progresiones y dictado rítmico y melódico por niveles, con
// material de tus canciones cuando se puede. Progreso por tema y repaso de lo que más fallas.

export type Topic = "intervalos" | "acordes" | "progresiones" | "ritmo" | "melodia";
export const TOPICS: { id: Topic; name: string; sub: string }[] = [
  { id: "intervalos", name: "Intervalos", sub: "La distancia entre dos notas" },
  { id: "acordes", name: "Acordes", sub: "Mayor, menor, séptima…" },
  { id: "progresiones", name: "Progresiones", sub: "Qué acorde sigue (de tus canciones)" },
  { id: "ritmo", name: "Dictado rítmico", sub: "Qué ritmo sonó" },
  { id: "melodia", name: "Dictado melódico", sub: "Qué notas sonaron (puedes contestar tocando)" },
];

export interface Question { topic: Topic; key: string; prompt: string; play: PlayItem[]; options: string[]; answer: string; detail?: string; notes?: number[] }
/** Qué suena: notas (MIDI) juntas o seguidas, en negras desde el inicio. */
export interface PlayItem { t: number; midi: number[]; len: number; click?: boolean }

/** Aleatorio con semilla (repetible en pruebas). */
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];
function shuffle<T>(r: () => number, xs: T[]): T[] { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export const INTERVALS: { semis: number; name: string; level: number }[] = [
  { semis: 2, name: "2.ª mayor", level: 1 }, { semis: 4, name: "3.ª mayor", level: 1 }, { semis: 5, name: "4.ª justa", level: 1 }, { semis: 7, name: "5.ª justa", level: 1 }, { semis: 12, name: "Octava", level: 1 },
  { semis: 1, name: "2.ª menor", level: 2 }, { semis: 3, name: "3.ª menor", level: 2 }, { semis: 9, name: "6.ª mayor", level: 2 },
  { semis: 8, name: "6.ª menor", level: 3 }, { semis: 10, name: "7.ª menor", level: 3 }, { semis: 11, name: "7.ª mayor", level: 3 }, { semis: 6, name: "Tritono", level: 3 },
];
export const CHORD_KINDS: { iv: number[]; name: string; level: number }[] = [
  { iv: [0, 4, 7], name: "Mayor", level: 1 }, { iv: [0, 3, 7], name: "Menor", level: 1 },
  { iv: [0, 3, 6], name: "Disminuido", level: 2 }, { iv: [0, 4, 8], name: "Aumentado", level: 2 },
  { iv: [0, 4, 7, 10], name: "Séptima (dominante)", level: 3 }, { iv: [0, 4, 7, 11], name: "Mayor con 7.ª mayor", level: 3 }, { iv: [0, 3, 7, 10], name: "Menor con 7.ª", level: 3 },
];
/** Ritmos de un compás de 4/4 en corcheas (x = golpe, - = sostener o silencio). */
export const RHYTHMS: { grid: string; name: string; level: number }[] = [
  { grid: "x-x-x-x-", name: "♩ ♩ ♩ ♩", level: 1 }, { grid: "x---x---", name: "𝅗𝅥 𝅗𝅥", level: 1 }, { grid: "xxx-x-x-", name: "♪♪ ♩ ♩ ♩", level: 1 }, { grid: "x-x-xxxx", name: "♩ ♩ ♪♪ ♪♪", level: 1 },
  { grid: "xx-xx-x-", name: "♪ ♩ ♪ ♩ ♩", level: 2 }, { grid: "x--xx-x-", name: "♩. ♪ ♩ ♩", level: 2 }, { grid: "-xxx-xx-", name: "𝄾♪ ♪♪ 𝄾♪ ♩", level: 2 }, { grid: "x-xx-xx-", name: "♩ ♪ ♩ ♪ ♩", level: 2 },
  { grid: "x--x--x-", name: "♩. ♩. ♩ (tresillo cubano)", level: 3 }, { grid: "-x-x-x-x", name: "contratiempos", level: 3 }, { grid: "x-xxxx-x", name: "♩ ♪♪ ♪♪ ♩ ♪", level: 3 },
];

export interface Progress { [topic: string]: { level: number; recent: boolean[]; misses: Record<string, number>; total: number; ok: number } }
const KEY = "mf:oido";
export function loadProgress(): Progress { try { return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {}; } catch { return {}; } }
export function saveProgress(p: Progress) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* sin espacio */ } }
/** Anota una respuesta: sube de nivel con 8 de las últimas 10 bien; lo fallado se repite más. */
export function record(p: Progress, q: Question, ok: boolean): { p: Progress; levelUp: boolean } {
  const t = p[q.topic] ?? { level: 1, recent: [], misses: {}, total: 0, ok: 0 };
  const recent = [...t.recent, ok].slice(-10);
  const misses = { ...t.misses, [q.key]: Math.max(0, (t.misses[q.key] ?? 0) + (ok ? -1 : 2)) };
  let level = t.level, levelUp = false;
  if (recent.length >= 10 && recent.filter(Boolean).length >= 8 && level < 3) { level++; levelUp = true; }
  return { p: { ...p, [q.topic]: { level, recent: levelUp ? [] : recent, misses, total: t.total + 1, ok: t.ok + (ok ? 1 : 0) } }, levelUp };
}
/** Elige con más peso lo que más se ha fallado. */
function weighted<T extends { key: string }>(r: () => number, xs: T[], misses: Record<string, number>): T {
  const w = xs.map((x) => 1 + (misses[x.key] ?? 0) * 1.5), sum = w.reduce((a, b) => a + b, 0);
  let k = r() * sum; for (let i = 0; i < xs.length; i++) { k -= w[i]; if (k <= 0) return xs[i]; }
  return xs[xs.length - 1];
}

export interface Material {
  /** Acordes en orden de alguna canción tuya (nombres) para preguntar «qué sigue». */
  progressions?: { song: string; section: string; chords: string[] }[];
  /** Fragmentos de melodías tuyas (MIDI) para el dictado. */
  melodies?: { song: string; notes: number[] }[];
}

export function question(topic: Topic, level: number, misses: Record<string, number>, r: () => number, mat: Material = {}): Question {
  if (topic === "intervalos") {
    const pool = INTERVALS.filter((x) => x.level <= level).map((x) => ({ ...x, key: x.name }));
    const it = weighted(r, pool, misses), low = 52 + Math.floor(r() * 14), mode = level >= 2 ? pick(r, ["sube", "baja", "juntas"]) : "sube";
    const a = mode === "baja" ? low + it.semis : low, b = mode === "baja" ? low : low + it.semis;
    const play: PlayItem[] = mode === "juntas" ? [{ t: 0, midi: [a, b], len: 2 }] : [{ t: 0, midi: [a], len: 1 }, { t: 1.1, midi: [b], len: 1.5 }];
    const opts = shuffle(r, pool.map((x) => x.name)).filter((x) => x !== it.name).slice(0, 3);
    return { topic, key: it.name, prompt: mode === "juntas" ? "Dos notas juntas: ¿qué intervalo es?" : `La segunda nota ${mode}: ¿qué intervalo es?`, play, options: shuffle(r, [it.name, ...opts]), answer: it.name, notes: [a, b] };
  }
  if (topic === "acordes") {
    const pool = CHORD_KINDS.filter((x) => x.level <= level).map((x) => ({ ...x, key: x.name }));
    const ch = weighted(r, pool, misses), root = 52 + Math.floor(r() * 10), notes = ch.iv.map((i) => root + i);
    return { topic, key: ch.name, prompt: "¿Qué tipo de acorde es?", play: [{ t: 0, midi: notes, len: 1.6 }, ...notes.map((m, i) => ({ t: 2 + i * 0.5, midi: [m], len: 0.5 }))],
      options: shuffle(r, [ch.name, ...shuffle(r, pool.map((x) => x.name).filter((x) => x !== ch.name)).slice(0, 3)]), answer: ch.name };
  }
  if (topic === "progresiones") {
    const mine = (mat.progressions ?? []).filter((p) => p.chords.length >= 3);
    if (mine.length) {
      const p = pick(r, mine), i = 2 + Math.floor(r() * (p.chords.length - 2));
      const ctx = p.chords.slice(Math.max(0, i - 3), i), ans = p.chords[i];
      const others = [...new Set(p.chords.filter((c) => c !== ans))];
      const opts = shuffle(r, others).slice(0, 3);
      while (opts.length < 3) { const extra = pick(r, ["C", "G", "D", "Am", "Em", "F", "E7", "A7"]); if (extra !== ans && !opts.includes(extra)) opts.push(extra); }
      return { topic, key: `${p.song}|${i}`, prompt: `«${p.song}»${p.section ? `, ${p.section}` : ""}: suenan ${ctx.join(" – ")}. ¿Qué acorde sigue?`, play: [], options: shuffle(r, [ans, ...opts]), answer: ans, detail: [...ctx, ans].join(" – ") };
    }
    // Sin canciones con acordes: grados de la tonalidad de Do.
    const deg = level === 1 ? ["IV", "V", "I"] : ["IV", "V", "vi", "ii", "I"];
    const map: Record<string, number[]> = { I: [48, 52, 55, 60], IV: [53, 57, 60, 65], V: [55, 59, 62, 67], vi: [57, 60, 64, 69], ii: [50, 53, 57, 62] };
    const a = weighted(r, deg.map((d) => ({ key: d })), misses).key;
    return { topic, key: a, prompt: "Suena la tónica (I) y luego otro acorde: ¿cuál es?", play: [{ t: 0, midi: map.I, len: 1.8 }, { t: 2, midi: map[a], len: 1.8 }], options: shuffle(r, deg), answer: a };
  }
  if (topic === "ritmo") {
    const pool = RHYTHMS.filter((x) => x.level <= level).map((x) => ({ ...x, key: x.grid }));
    const rh = weighted(r, pool, misses);
    const play: PlayItem[] = [];
    for (let b = 0; b < 4; b++) play.push({ t: b, midi: [], len: 0.1, click: true });
    [...rh.grid].forEach((c, i) => { if (c === "x") play.push({ t: 4 + i * 0.5, midi: [72], len: 0.25 }); });
    const opts = shuffle(r, pool.filter((x) => x.grid !== rh.grid)).slice(0, 3).map((x) => x.name);
    return { topic, key: rh.grid, prompt: "Tras cuatro clics de entrada suena un compás de ritmo. ¿Cuál fue?", play, options: shuffle(r, [rh.name, ...opts]), answer: rh.name };
  }
  // Dictado melódico: un fragmento tuyo (3 a 5 notas) o uno de la escala.
  const len = level === 1 ? 3 : level === 2 ? 4 : 5;
  const mine = (mat.melodies ?? []).filter((m) => m.notes.length >= len);
  let notes: number[], from = "";
  if (mine.length) { const m = pick(r, mine), i = Math.floor(r() * (m.notes.length - len + 1)); notes = m.notes.slice(i, i + len); from = m.song; }
  else { const sc = [60, 62, 64, 65, 67, 69, 71, 72]; let k = Math.floor(r() * 5); notes = [sc[k]]; for (let j = 1; j < len; j++) { k = Math.max(0, Math.min(7, k + pick(r, [-2, -1, 1, 2]))); notes.push(sc[k]); } }
  const NAMES = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];
  const txt = (ns: number[]) => ns.map((m) => NAMES[((m % 12) + 12) % 12]).join(" ");
  const wrong = (): number[] => { const w = notes.slice(); const j = 1 + Math.floor(r() * (w.length - 1)); w[j] += pick(r, [-2, -1, 1, 2]); return w; };
  const opts = new Set<string>([txt(notes)]); let guard = 0;
  while (opts.size < 4 && guard++ < 40) opts.add(txt(wrong()));
  return { topic, key: txt(notes), prompt: `${from ? `De «${from}»: ` : ""}suena la primera nota de referencia y luego la frase. ¿Qué notas son? También puedes tocarlas.`, play: [{ t: 0, midi: [notes[0]], len: 1 }, ...notes.map((m, i) => ({ t: 1.5 + i * 0.6, midi: [m], len: 0.55 }))], options: shuffle(r, [...opts]), answer: txt(notes), notes };
}

/** ¿Lo que tocaste coincide con la frase? Compara clases de nota (la octava no importa). */
export function heardMatches(heard: number[], notes: number[]): boolean {
  const pc = (m: number) => ((Math.round(m) % 12) + 12) % 12;
  const h = heard.map(pc).filter((x, i, a) => i === 0 || x !== a[i - 1]);
  const n = notes.map(pc).filter((x, i, a) => i === 0 || x !== a[i - 1]);
  return h.length >= n.length && n.every((x, i) => h[h.length - n.length + i] === x);
}
