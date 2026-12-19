// Letrista (módulo 3 del plan 2): sílabas métricas en español (con sinalefa y la regla del final agudo o
// esdrújulo), acento de cada verso, rimas consonantes y asonantes, y esquema de rima. Reglas de la métrica
// española; el diccionario de rimas es una lista de palabras guardada en la app (public/dict/es.txt).

const V = "aeiouáéíóúü";
const STRONG = "aeoáéó", ACC_WEAK = "íú";
const isV = (c: string) => V.includes(c);
const INSEP = new Set(["bl", "br", "cl", "cr", "dr", "fl", "fr", "gl", "gr", "kl", "kr", "pl", "pr", "tr", "ch", "ll", "rr", "tl"]);

/** Sílabas ortográficas de una palabra («canción» → can·ción, «poesía» → po·e·sí·a). */
export function syllabify(word: string): string[] {
  const w = word.toLowerCase().replace(/[^a-záéíóúüñ]/g, "");
  if (!w) return [];
  // Núcleos vocálicos: grupos de vocales que forman una sola sílaba (diptongos y triptongos).
  const units: { s: number; e: number; v: boolean }[] = [];
  let i = 0;
  while (i < w.length) {
    if (!isV(w[i])) { let j = i; while (j < w.length && !isV(w[j])) j++; units.push({ s: i, e: j, v: false }); i = j; continue; }
    let j = i + 1;
    // La «u» de «que, qui, gue, gui» no es vocal que suene: va con la siguiente.
    while (j < w.length && isV(w[j])) {
      const a = w[j - 1], b = w[j];
      const hiato = (STRONG.includes(a) && STRONG.includes(b)) || ACC_WEAK.includes(a) && STRONG.includes(b) || STRONG.includes(a) && ACC_WEAK.includes(b) || a === b;
      if (hiato) break;
      j++;
    }
    units.push({ s: i, e: j, v: true }); i = j;
  }
  // Reparte las consonantes entre núcleos.
  const sy: string[] = [];
  let cur = "";
  units.forEach((u, k) => {
    const txt = w.slice(u.s, u.e);
    if (u.v) { cur += txt; return; }
    const hasPrev = units.slice(0, k).some((x) => x.v), hasNext = units.slice(k + 1).some((x) => x.v);
    if (!hasPrev) { cur += txt; return; }
    if (!hasNext) { cur += txt; return; }
    let cut: number;
    if (txt.length === 1) cut = 0;
    else if (txt.length === 2) cut = INSEP.has(txt) ? 0 : 1;
    else if (txt.length === 3) cut = INSEP.has(txt.slice(1)) ? 1 : 2;
    else cut = 2;
    // «ns, bs, rs + consonante» (cons-truir, abs-traer): se queda con la primera sílaba.
    cur += txt.slice(0, cut); sy.push(cur); cur = txt.slice(cut);
  });
  if (cur) sy.push(cur);
  // Vocales separadas por hiato quedaron juntas en `cur` si no había consonante: separarlas.
  const out: string[] = [];
  for (const s of sy) {
    let piece = "", seen = false;
    for (let k = 0; k < s.length; k++) {
      const ch = s[k], prev = s[k - 1];
      if (isV(ch) && seen && prev && isV(prev)) {
        const hiato = (STRONG.includes(prev) && STRONG.includes(ch)) || (ACC_WEAK.includes(prev) && STRONG.includes(ch)) || (STRONG.includes(prev) && ACC_WEAK.includes(ch)) || prev === ch;
        if (hiato) { out.push(piece); piece = ch; continue; }
      }
      if (isV(ch)) seen = true;
      piece += ch;
    }
    out.push(piece);
  }
  return out.filter(Boolean);
}

/** Sílaba tónica (índice). Tilde manda; si no, llana si acaba en vocal, n o s; aguda si no. */
export function stressIndex(word: string): number {
  const sy = syllabify(word);
  if (sy.length <= 1) return 0;
  const t = sy.findIndex((s) => /[áéíóú]/.test(s));
  if (t >= 0) return t;
  const w = word.toLowerCase().replace(/[^a-záéíóúüñ]/g, "");
  return /[aeiouns]$/.test(w) ? sy.length - 2 : sy.length - 1;
}
/** Palabras átonas (no llevan acento en el verso). */
const ATONAS = new Set(["el", "la", "los", "las", "lo", "un", "una", "unos", "unas", "de", "del", "a", "al", "en", "con", "por", "para", "sin", "sobre", "y", "e", "o", "u", "ni", "que", "si", "me", "te", "se", "nos", "os", "le", "les", "mi", "tu", "su", "mis", "tus", "sus", "pero", "como", "cuando", "donde", "porque"]);

export interface Meter { count: number; stresses: number[]; words: string[]; end: "aguda" | "llana" | "esdrújula" }
/** Sílabas métricas de un verso, con sinalefa entre palabras y la regla del final. */
export function meter(line: string): Meter {
  const words = line.toLowerCase().replace(/[¿?¡!.,;:"«»()—–-]/g, " ").split(/\s+/).filter((x) => /[a-záéíóúüñ]/.test(x));
  let count = 0; const stresses: number[] = [];
  words.forEach((w, k) => {
    const sy = syllabify(w); if (!sy.length) return;
    const prev = words[k - 1];
    // Sinalefa: termina en vocal (o «y» suelta) y la siguiente empieza en vocal o «h» + vocal.
    const endsV = prev && (/[aeiouáéíóúü]$/.test(prev) || prev === "y");
    const startsV = /^h?[aeiouáéíóúü]/.test(w) && !/^h?[ií][aeoáéó]/.test(w) && !/^hie/.test(w);
    const merge = endsV && startsV && !(stressIndex(w) === 0 && sy.length === 1 && !ATONAS.has(w) && /[áéíóú]/.test(w));
    const start = count - (merge ? 1 : 0);
    if (!ATONAS.has(w) || words.length === 1) stresses.push(start + stressIndex(w));
    count = start + sy.length;
  });
  const last = words[words.length - 1] ?? "";
  const sy = syllabify(last), si = stressIndex(last), fromEnd = sy.length - 1 - si;
  const end: Meter["end"] = fromEnd === 0 ? "aguda" : fromEnd === 1 ? "llana" : "esdrújula";
  return { count: count + (end === "aguda" ? 1 : end === "esdrújula" ? -1 : 0), stresses: stresses.map((x) => x + 1), words, end };
}

/** Normaliza como suena en México (seseo, b = v, h muda, ll = y) para comparar rimas. */
function sound(s: string): string {
  return s.toLowerCase().replace(/h/g, "").replace(/v/g, "b").replace(/z/g, "s").replace(/c([eéiíi])/g, "s$1").replace(/qu/g, "k").replace(/c/g, "k").replace(/g([eéií])/g, "j$1").replace(/ll/g, "y").replace(/[áà]/g, "a").replace(/[éè]/g, "e").replace(/[í]/g, "i").replace(/[ó]/g, "o").replace(/[úü]/g, "u");
}
export interface RhymeKey { cons: string; ason: string }
/** Desde la vocal tónica hasta el final: todo (consonante) o solo las vocales (asonante). */
export function rhymeKey(word: string): RhymeKey {
  const sy = syllabify(word);
  if (!sy.length) return { cons: "", ason: "" };
  const si = stressIndex(word);
  const tail = sy.slice(si).join("");
  const firstSy = sy[si];
  // En la tónica, desde su vocal fuerte (o la acentuada): «can-ción» → «ión» → vocal «o».
  let k = firstSy.search(/[áéíóú]/);
  if (k < 0) { const m = /[aeo]/.exec(firstSy) ?? /[iuü]/.exec(firstSy); k = m ? m.index : 0; }
  const fromVowel = tail.slice(k);
  const cons = sound(fromVowel);
  const vowels = sound(fromVowel).replace(/[^aeiou]/g, "");
  // Asonante: vocal tónica y la última; las débiles en diptongo no cuentan (patria → a-a).
  const syVow = sy.slice(si).map((s, i) => { const x = sound(i === 0 ? s.slice(k) : s).replace(/[^aeiou]/g, ""); return x.length > 1 ? (x.replace(/[iu]/g, "") || x[0]) : x; });
  const ason = syVow.length === 1 ? syVow[0] : syVow[0] + syVow[syVow.length - 1];
  return { cons, ason: ason || vowels };
}
export const lastWord = (line: string) => (line.toLowerCase().match(/[a-záéíóúüñ]+/g) ?? []).pop() ?? "";

/** Esquema de rima: mayúscula consonante, minúscula asonante, «–» suelto. Versos vacíos = «·». */
export function scheme(lines: string[]): string[] {
  const keys = lines.map((l) => (l.trim() ? rhymeKey(lastWord(l)) : null));
  const out: string[] = new Array(lines.length).fill("–");
  let next = 0;
  const labelCons = new Map<string, string>(), labelAs = new Map<string, string>();
  keys.forEach((k, i) => {
    if (!k) { out[i] = "·"; return; }
    const sameCons = keys.some((o, j) => j !== i && o && o.cons === k.cons && lastWord(lines[j]) !== lastWord(lines[i]));
    const sameAs = keys.some((o, j) => j !== i && o && o.ason === k.ason);
    if (sameCons) { if (!labelCons.has(k.cons)) labelCons.set(k.cons, String.fromCharCode(65 + next++)); out[i] = labelCons.get(k.cons)!; }
    else if (sameAs) { if (!labelAs.has(k.ason)) labelAs.set(k.ason, String.fromCharCode(97 + next++)); out[i] = labelAs.get(k.ason)!; }
  });
  return out;
}

/** Índice de rimas sobre la lista de palabras (se arma una vez, al abrir el Letrista). */
export class Rhymes {
  private cons = new Map<string, string[]>(); private ason = new Map<string, string[]>();
  constructor(words: string[]) {
    for (const w of words) {
      if (w.length < 2) continue;
      const k = rhymeKey(w);
      (this.cons.get(k.cons) ?? this.cons.set(k.cons, []).get(k.cons)!).push(w);
      (this.ason.get(k.ason) ?? this.ason.set(k.ason, []).get(k.ason)!).push(w);
    }
  }
  /** Rimas para `word`: consonantes primero; con `syl` se prefieren las del mismo número de sílabas. */
  find(word: string, kind: "cons" | "ason", max = 40, syl?: number): string[] {
    const k = rhymeKey(word), list = (kind === "cons" ? this.cons.get(k.cons) : this.ason.get(k.ason)) ?? [];
    const w0 = word.toLowerCase();
    const pool = kind === "ason" ? list.filter((x) => rhymeKey(x).cons !== k.cons) : list;
    return pool.filter((x) => x !== w0 && !x.endsWith(w0) && !w0.endsWith(x))
      .sort((a, b) => (syl ? Math.abs(syllabify(a).length - syl) - Math.abs(syllabify(b).length - syl) : 0) || a.length - b.length)
      .slice(0, max);
  }
}

/** ¿Cabe el verso en las notas? Sílabas métricas contra notas de la frase; acentos que caen en tiempo débil. */
export function fitToNotes(line: string, notesStrong: boolean[]): { syl: number; notes: number; diff: number; weakAccents: number[] } {
  const m = meter(line), notes = notesStrong.length;
  const weak = m.stresses.filter((s) => s - 1 < notes && !notesStrong[s - 1]);
  // La regla del final (+1 aguda) no cuenta para cantar: se usan las sílabas reales.
  const real = m.count - (m.end === "aguda" ? 1 : m.end === "esdrújula" ? -1 : 0);
  return { syl: real, notes, diff: real - notes, weakAccents: weak };
}

/** Sílabas para cantar un verso: las de cada palabra, con la sinalefa unida («te‿a»). Para la letra bajo las notas. */
export function singSyllables(line: string): { text: string; cont: boolean }[] {
  const words = line.replace(/[¿?¡!.,;:"«»()—–]/g, " ").split(/\s+/).filter((x) => /[a-záéíóúüñ]/i.test(x));
  const out: { text: string; cont: boolean }[] = [];
  words.forEach((w, k) => {
    const sy = syllabify(w);
    if (!sy.length) return;
    // Conserva mayúsculas del original repartiendo por largo.
    let pos = 0; const orig = w.replace(/[^a-záéíóúüñA-ZÁÉÍÓÚÜÑ]/g, "");
    const pieces = sy.map((s) => { const p = orig.slice(pos, pos + s.length); pos += s.length; return p; });
    const prev = words[k - 1], last = out[out.length - 1];
    const endsV = prev && (/[aeiouáéíóúü]$/i.test(prev) || prev.toLowerCase() === "y");
    const startsV = /^h?[aeiouáéíóúü]/i.test(w) && !/^h?[ií][aeoáéó]/i.test(w);
    pieces.forEach((p, i) => {
      if (i === 0 && endsV && startsV && last) { last.text += "‿" + p; last.cont = pieces.length > 1; return; }
      out.push({ text: p, cont: i < pieces.length - 1 });
    });
  });
  return out;
}
/** Texto para la operación «lyrics»: «ca- mi- nan- te no‿hay ca- mi- no». */
export function lyricsText(lines: string[]): string {
  return lines.filter((l) => l.trim() && !/^\s*\[.*\]\s*$/.test(l)).map((l) => singSyllables(l).map((s) => s.text + (s.cont ? "-" : "")).join(" ")).join(" ");
}
