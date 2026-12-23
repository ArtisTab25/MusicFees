// Ideas de armonía (fase 16): todo con reglas y con progresiones típicas de cada género, sin servicios de fuera.
// Puro: recibe acordes y notas, devuelve propuestas con su porqué. Lo usan la hoja de composición y Tocar en vivo.
import { chordName } from "../compose/harmonize";
import { isChordName, parseChord } from "../modules/escenario/chart";

export type Key = { pc: number; minor: boolean };
/** Acorde visto desde la tonalidad: semitonos sobre la tónica y especie. */
export interface Rel { iv: number; q: "M" | "m" | "d" }
const mod = (n: number) => ((n % 12) + 12) % 12;
const SCALE = [0, 2, 4, 5, 7, 9, 11], NUM = ["I", "II", "III", "IV", "V", "VI", "VII"], SHOW = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "V", "♭VI", "VI", "♭VII", "VII"];
export function relOf(name: string, key: Key): Rel | null { const c = parseChord(name); if (!c) return null; const iv = c.type.iv.map(mod), min = iv.includes(3) && !iv.includes(4); return { iv: mod(c.root - key.pc), q: min && iv.includes(6) && !iv.includes(7) ? "d" : min ? "m" : "M" }; }
export const romanOf = (r: Rel) => (r.q === "M" ? SHOW[r.iv] : SHOW[r.iv].replace(/[IV]+/, (x) => x.toLowerCase())) + (r.q === "d" ? "°" : "");
const id = (r: Rel) => `${r.iv}${r.q}`, un = (s: string): Rel => ({ iv: parseInt(s, 10), q: s.slice(-1) as Rel["q"] });
const roman = (t: string): Rel => { const m = /^(b|#)?([IViv]+)(°)?$/.exec(t)!; const d = NUM.indexOf(m[2].toUpperCase()); return { iv: mod(SCALE[d] + (m[1] === "b" ? -1 : m[1] === "#" ? 1 : 0)), q: m[3] ? "d" : m[2] === m[2].toLowerCase() ? "m" : "M" }; };

// ---------------------------------------------------------------- géneros
/** Colores: triadas, séptimas donde van, novenas, o todo con séptima de dominante (blues). */
type Color = "tri" | "dom" | "sev" | "nin" | "blu" | "add" | "pow";
export interface Genre { id: string; name: string; color: Color; major: string[]; minor: string[] }
export const GENRES: Genre[] = [
  { id: "bolero", name: "Bolero", color: "sev", major: ["I vi ii V", "I iii ii V", "I I ii V I", "IV iv I VI ii V I", "I #I° ii V", "ii V I vi"], minor: ["i iv V i", "i bVII bVI V", "iv bVII bIII bVI ii° V i", "i I iv V i"] },
  { id: "jazz", name: "Jazz", color: "sev", major: ["ii V I", "I vi ii V", "iii VI ii V I", "I IV iii VI ii V", "ii bII I", "I #I° ii #II° iii", "IV bVII I", "iii bIII ii bII I"], minor: ["ii° V i", "i vi° ii° V", "i iv bVII bIII bVI ii° V i", "i bII i"] },
  { id: "bossa", name: "Bossa nova", color: "nin", major: ["I II ii V I", "I II ii bII I", "I vi ii V", "I #I° ii V", "ii V iii VI ii V", "I iv I"], minor: ["i ii° V i", "i iv bVII bIII ii° V", "i bII i", "i bVI ii° V i"] },
  { id: "cumbia", name: "Cumbia", color: "dom", major: ["I V I", "I IV V I", "I V V I", "I vi IV V"], minor: ["i V i", "i iv V i", "i bVII bVI V", "i bVII i", "i bIII bVII i"] },
  { id: "salsa", name: "Salsa y son", color: "dom", major: ["I IV V IV", "I IV V V", "ii V ii V", "I VI ii V", "I V I"], minor: ["i iv V iv", "i iv V V", "i V i", "i bVII bVI V", "ii° V i"] },
  { id: "corrido", name: "Corrido y norteño", color: "dom", major: ["I V V I", "I IV V I", "I I V V I", "I IV I V I", "IV I V I", "I II V I"], minor: ["i V V i", "i iv V i", "i bVII bIII V i"] },
  { id: "mariachi", name: "Mariachi", color: "dom", major: ["I V I", "I IV V I", "I VI ii V I", "IV iv I V I", "I V V I"], minor: ["i V i", "i iv V i", "i bVII bVI V", "iv i V i"] },
  { id: "rock", name: "Rock y grunge", color: "pow", major: ["I bVII IV I", "I IV V IV", "I bIII IV", "I V IV", "I bVI bVII I", "I III IV iv"], minor: ["i bVII bVI bVII", "i bIII bVII IV", "i bVI bIII bVII", "i bVI bVII i"] },
  { id: "postpunk", name: "Post punk y shoegaze", color: "add", major: ["I iii IV", "I V ii IV", "IV I V I", "I IV I IV", "vi IV I iii"], minor: ["i bVI i bVI", "i bIII bVII bVI", "i bVII iv i", "i v bVI bVII"] },
  { id: "funk", name: "Funk y disco", color: "blu", major: ["I I IV IV", "I IV I IV", "ii V ii V", "I bVII IV I"], minor: ["i IV i IV", "i i iv iv", "i bVII bVI V", "i iv bVII bIII"] },
  { id: "house", name: "House y techno", color: "nin", major: ["I vi IV V", "IV V vi I", "ii iii IV iii"], minor: ["i bVI bIII bVII", "i bVII bVI bVII", "i iv i v", "i i bVI bVII"] },
  { id: "math", name: "Math rock", color: "add", major: ["I iii vi IV", "IV vi V I", "I II IV I", "IV I ii vi", "I bIII IV bVI"], minor: ["i bVI bIII v", "i bIII IV bVI", "bVI bVII i v"] },
  { id: "pop", name: "Pop", color: "tri", major: ["I V vi IV", "I vi IV V", "IV I V vi", "I IV vi V", "I iii vi IV"], minor: ["i bVI bIII bVII", "i bVII bVI bVII", "i iv bVI V", "bVI bVII i"] },
  { id: "barroco", name: "Barroco", color: "dom", major: ["I V vi iii IV I IV V", "I IV vii° iii vi ii V I", "I ii V I", "vi ii V I"], minor: ["i iv bVII bIII bVI ii° V i", "i V i bVII bIII bVII i V", "i ii° V i"] },
  { id: "blues", name: "Blues", color: "blu", major: ["I IV I V IV I", "I I IV I V IV I V", "I IV #IV° I VI ii V"], minor: ["i iv i V i", "i i iv i bVI V i"] },
];
type Table = Map<string, Map<string, number>>;
const add = (t: Table, a: string, b: string, w = 1) => { const m = t.get(a) ?? t.set(a, new Map()).get(a)!; m.set(b, (m.get(b) ?? 0) + w); };
/** De una sucesión de acordes a «de este va a este». Los repetidos seguidos no cuentan. */
export function movesOf(seqs: Rel[][], loop = false): Table { const t: Table = new Map(); for (const s of seqs) { const l = s.filter((r, i) => !i || id(r) !== id(s[i - 1])); l.forEach((r, i) => { const n = l[i + 1] ?? (loop && l.length > 1 ? l[0] : null); if (n && id(n) !== id(r)) add(t, id(r), id(n)); }); } return t; }
const tables = new Map<string, Table>();
const genreTable = (g: Genre, minor: boolean) => { const k = g.id + minor; let t = tables.get(k); if (!t) { t = movesOf((minor ? g.minor : g.major).map((p) => p.split(" ").map(roman)), true); tables.set(k, t); } return t; };
const prob = (t: Table | null | undefined, a: string, b: string) => { const m = t?.get(a); if (!m) return 0; let s = 0; for (const v of m.values()) s += v; return (m.get(b) ?? 0) / s; };

/** Mezcla: dos géneros con su parte (0–1 del segundo) y cuánto pesa el género frente a lo ya escrito (0–1). */
export interface Mix { a: string; b: string; share: number; genre: number }
export const DEFAULT_MIX: Mix = { a: "bolero", b: "bolero", share: 0, genre: 0.5 };
const gen = (x: string) => GENRES.find((g) => g.id === x) ?? GENRES[0];
const MAJOR_D = ["0M", "2m", "4m", "5M", "7M", "9m", "11d"], MINOR_D = ["0m", "2d", "3M", "5m", "7M", "7m", "8M", "10M"];
export const inKey = (r: Rel, key: Key) => (key.minor ? MINOR_D : MAJOR_D).includes(id(r));

/** Nombre del acorde con el color del género («G7», «Cmaj9», «Am7»). `plain`: solo la triada. */
export function spell(r: Rel, key: Key, color: Color = "tri"): string {
  const root = chordName(key.pc + r.iv, "", key), dom = r.q === "M" && (r.iv === 7 || !inKey(r, key) && ![10, 8, 3, 5].includes(r.iv));
  if (r.q === "d") return root + (color === "sev" || color === "nin" || color === "dom" ? (key.minor && r.iv === 2 || r.iv === 11 ? "m7b5" : "dim7") : "dim");
  if (r.q === "m") return root + (color === "sev" || color === "blu" ? "m7" : color === "nin" ? "m9" : color === "add" ? "m7" : "m");
  if (dom) return root + (color === "tri" || color === "add" ? "" : color === "pow" ? "" : color === "nin" ? "9" : "7");
  return root + (color === "sev" ? "maj7" : color === "nin" ? "maj9" : color === "blu" ? "7" : color === "add" ? "add9" : "");
}

// ---------------------------------------------------------------- por qué
const fnOf = (r: Rel, key: Key): "T" | "S" | "D" => (key.minor ? ({ "0m": "T", "3M": "T", "8M": "S", "5m": "S", "2d": "S", "7M": "D", "7m": "D", "10M": "D", "11d": "D" } as Record<string, "T" | "S" | "D">)[id(r)] : ({ "0M": "T", "9m": "T", "4m": "T", "5M": "S", "2m": "S", "7M": "D", "11d": "D" } as Record<string, "T" | "S" | "D">)[id(r)]) ?? "S";
const FN = { T: "tónica: se siente en casa", S: "subdominante: se aleja de casa", D: "dominante: pide resolver" };
const near = (a: number, b: number) => mod(b - a);
/** Explica un acorde en su lugar, en palabras. `next`: a dónde va, si se sabe. */
export function why(name: string, key: Key, next?: string | null, prev?: string | null): { roman: string; fn: string; lines: string[] } {
  const r = relOf(name, key); if (!r) return { roman: "", fn: "", lines: ["No reconozco este acorde."] };
  const n = next ? relOf(next, key) : null, p = prev ? relOf(prev, key) : null, lines: string[] = [], c = parseChord(name)!, iv = c.type.iv.map(mod), dom7 = r.q === "M" && iv.includes(10), home = chordName(key.pc, key.minor ? "m" : "", key); let fn = "";
  if (inKey(r, key)) { const f = FN[fnOf(r, key)]; fn = f.split(":")[0]; lines.push(`Es el ${romanOf(r)} de ${home}, ${f}.`); if (key.minor && id(r) === "7M") lines.push("Es mayor para tener la sensible: jala más fuerte hacia la tónica."); }
  else if (r.q === "M" && r.iv !== 10 && r.iv !== 8 && r.iv !== 3 && !(r.iv === 1) && (key.minor ? MINOR_D : MAJOR_D).some((x) => un(x).iv === mod(r.iv + 5) && un(x).q !== "d") && (dom7 || (n && n.iv === mod(r.iv + 5)))) { const t = (key.minor ? MINOR_D : MAJOR_D).map(un).find((x) => x.iv === mod(r.iv + 5))!; fn = "dominante secundaria"; lines.push(`Es una dominante prestada: funciona como la V de ${spell(t, key)} y hace que ese acorde llegue con más fuerza.`); }
  else if (r.iv === 1 && r.q === "M") { fn = dom7 ? "sustituto tritonal" : "napolitano"; lines.push(dom7 ? `Reemplaza a ${spell({ iv: 7, q: "M" }, key)}7: comparten las dos notas que piden resolver, y el bajo baja medio tono a ${home}.` : `Es el ♭II: suena oscuro y elegante, y suele ir a la dominante o bajar a ${home}.`); }
  else if (r.q === "d") { fn = "acorde de paso"; lines.push(n && [1, 11].includes(near(r.iv, n.iv)) ? `Es un disminuido de paso: el bajo camina medio tono hasta ${next}.` : "Es un disminuido: junta mucha tensión y casi siempre va de paso."); }
  else if (!key.minor && ["5m", "10M", "8M", "3M", "0m", "2d"].includes(id(r))) { fn = "prestado del menor"; lines.push(`Viene de ${chordName(key.pc, "m", key)}, el menor con la misma tónica. ${id(r) === "5m" ? "Es el iv menor: nostalgia de bolero." : id(r) === "10M" ? "El ♭VII abre el sonido, muy de rock." : "Oscurece el color sin cambiar de casa."}`); }
  else if (key.minor && ["0M", "5M", "9m", "2m"].includes(id(r))) { fn = "prestado del mayor"; lines.push(id(r) === "0M" && n && n.iv === 5 ? `Se vuelve mayor para empujar a ${next}.` : id(r) === "5M" ? "El IV mayor en tono menor da color dórico: claro y con movimiento." : `Viene de ${chordName(key.pc, "", key)} mayor: aclara el color.`); }
  else { fn = "fuera del tono"; lines.push(`No es de ${home}. Funciona por contraste, o porque una de sus notas conecta con el acorde de junto.`); }
  if (n && !(n.iv === r.iv && n.q === r.q)) {
    if (r.iv === 7 && r.q === "M" && n.iv === 0) lines.push(`Va a ${next}: cadencia auténtica, el final más claro.`);
    else if (r.iv === 5 && n.iv === 0) lines.push(`Va a ${next}: cadencia plagal, la del «amén». Cierra suave.`);
    else if (r.iv === 7 && n && (n.iv === 9 || n.iv === 8)) lines.push(`Va a ${next} en vez de a casa: cadencia rota, engaña al oído y alarga la frase.`);
    else if (n.iv === 7 && n.q === "M" && inKey(r, key)) lines.push(`Prepara a ${next}, la dominante.`);
    else if (near(r.iv, n.iv) === 5) lines.push(`Baja una quinta hasta ${next}, el movimiento más natural de la armonía.`);
    else if ([1, 11].includes(near(r.iv, n.iv))) lines.push(`Se mueve medio tono hasta ${next}: jala sin que se note la costura.`);
  }
  if (c.bass != null && mod(c.bass) !== c.root) lines.push(iv.includes(mod(c.bass - c.root)) ? "Está invertido: otra nota del acorde va en el bajo, y así la línea del bajo camina." : "El bajo no es del acorde: queda como pedal y le da tensión.");
  const ten = [[2, 14, "9"], [1, 13, "♭9"], [3, 15, "♯9"], [6, 18, "♯11"], [8, 20, "♭13"], [9, 21, "13"]].filter(([, x]) => c.type.iv.includes(x as number)).map((x) => x[2]); if (ten.length) lines.push(`La ${ten.join(", ")} es color: se puede quitar sin cambiar la función.`);
  if (p && p.iv === 7 && p.q === "M" && r.iv === 0) lines.push("Aquí se resuelve la tensión del compás anterior.");
  return { roman: romanOf(r), fn, lines };
}

// ---------------------------------------------------------------- siguiente acorde
export interface Idea { name: string; roman: string; level: "común" | "interesante" | "sorpresa"; why: string; score: number }
/** Qué tan bien le queda un acorde a unas notas (peso por clase), −1 a 1. */
export function fits(name: string, w: number[] | null): number { if (!w) return 0; const c = parseChord(name), tot = w.reduce((a, b) => a + b, 0); if (!c || !tot) return 0; const pcs = new Set(c.type.iv.map((x) => mod(c.root + x))); let s = 0; w.forEach((v, p) => { if (pcs.has(p)) s += v; else if (pcs.has(mod(p - 1)) && !pcs.has(mod(p))) s -= v * 0.9; else s -= v * 0.25; }); return s / tot; }
/**
 * De 3 a 5 opciones para seguir después de `prev`. Mezcla lo que ya hace la canción, lo que haces en tus otras canciones y los
 * dos géneros; si hay melodía en ese lugar, la respeta.
 */
export function nextIdeas(o: { prev: string | null; before?: string | null; key: Key; mix: Mix; song?: Table; style?: Table; melody?: number[] | null; max?: number }): Idea[] {
  const { key, mix } = o, A = gen(mix.a), B = gen(mix.b), color = mix.share > 0.5 ? B.color : A.color, home: Rel = { iv: 0, q: key.minor ? "m" : "M" }, p = (o.prev && relOf(o.prev, key)) || null, from = id(p ?? home), out = new Map<string, number>();
  const ta = genreTable(A, key.minor), tb = genreTable(B, key.minor), ws = (1 - mix.genre) * 0.9, wy = (1 - mix.genre) * 0.5, wg = 0.25 + mix.genre * 0.9;
  const cand = new Set<string>([...(key.minor ? MINOR_D : MAJOR_D)]); for (const t of [ta, tb, o.song, o.style]) t?.get(from)?.forEach((_, k) => cand.add(k));
  if (!p) cand.add(id(home));
  // Sorpresas de siempre: dominante de un vecino, préstamo y sustituto tritonal.
  const secs = (key.minor ? [5, 7, 3] : [2, 9, 7]).map((t) => ({ iv: mod(t + 7), q: "M" as const })); for (const s of secs) cand.add(id(s)); if (!key.minor) { cand.add("5m"); cand.add("10M"); }
  for (const k of cand) {
    if (p && k === from) continue; const r = un(k), g = prob(ta, from, k) * (1 - mix.share) + prob(tb, from, k) * mix.share;
    let s = ws * prob(o.song, from, k) + wy * prob(o.style, from, k) + wg * g + (inKey(r, key) ? 0.08 : 0) + (p && near(p.iv, r.iv) === 5 ? 0.08 : 0) - (r.q === "d" ? 0.06 : 0);
    if (!p && k === id(home)) s += 0.5;
    if (o.before && relOf(o.before, key) && id(relOf(o.before, key)!) === k) s -= 0.04;
    s += fits(spell(r, key), o.melody ?? null) * 0.45; out.set(k, s);
  }
  const ranked = [...out].sort((a, b) => b[1] - a[1]), max = o.max ?? 5, pick: [string, number, Idea["level"]][] = [];
  for (const [k, s] of ranked) { if (pick.length >= Math.max(2, max - 1)) break; pick.push([k, s, pick.length < 2 ? "común" : "interesante"]); }
  // Al menos una fuera del tono, si la melodía no la pelea.
  const odd = ranked.find(([k]) => !inKey(un(k), key) && !pick.some((x) => x[0] === k) && fits(spell(un(k), key), o.melody ?? null) > -0.2); if (odd) pick.push([odd[0], odd[1], "sorpresa"]);
  for (const x of pick) if (!inKey(un(x[0]), key)) x[2] = "sorpresa";
  return pick.map(([k, score, level]) => { const r = un(k), name = spell(r, key, color), w = why(name, key, null, o.prev); const song = prob(o.song, from, k) > 0.3; return { name, roman: w.roman, level, score, why: `${w.lines[0]}${song ? " Ya lo usaste así en esta canción." : ""}` }; });
}

/** Otros acordes para el mismo lugar: cambian el color sin pelear con la melodía. */
export function swaps(name: string, key: Key, next: string | null, melody: number[] | null): { name: string; why: string }[] {
  const r = relOf(name, key), c = parseChord(name); if (!r || !c) return []; const at = (iv: number, suf: string) => chordName(key.pc + iv, "", key) + suf, n = next ? relOf(next, key) : null, l: [string, string][] = [];
  if (r.q === "M") { l.push([at(mod(r.iv + 9), "m7"), "Su relativo menor: comparten dos notas."]); if (r.iv === 5 && !key.minor) l.push([at(5, "m6"), "El iv menor prestado: más nostálgico."]); if (r.iv === 0) l.push([at(4, "m7"), "El iii en lugar de la tónica: descansa menos."]); if (c.type.iv.includes(10) || r.iv === 7) l.push([at(mod(r.iv + 6), "7"), "Sustituto tritonal: el bajo baja medio tono."], [at(r.iv, "7sus4"), "Suspendido: guarda la resolución para después."], [at(r.iv, "7b9"), "Con ♭9: la misma función, más tensa."]); else l.push([at(r.iv, "maj7"), "Con séptima mayor: más suave."], [at(r.iv, "add9"), "Con novena: más abierto."]); }
  if (r.q === "m") { l.push([at(mod(r.iv + 3), "maj7"), "Su relativo mayor: comparten tres notas."], [at(r.iv, "m9"), "Con novena: más redondo."]); if (!(key.minor && r.iv === 0)) l.push([at(r.iv, "7"), "Vuelto dominante: empuja una quinta abajo."]); if (r.iv === 2) l.push([at(5, "maj7"), "El IV en lugar del ii: misma función."]); if (r.iv === 5) l.push([at(2, "m7b5"), "El iiø: misma función, más dramático."]); }
  if (r.q === "d") l.push([at(mod(r.iv + 8), "7b9"), "Es la misma tensión con una fundamental clara."]);
  if (n) { l.push([at(mod(n.iv + 7), "7"), `La dominante de ${next}: llega con más fuerza.`], [at(mod(n.iv - 1), "dim7"), `Disminuido de paso, medio tono abajo de ${next}.`]); }
  const base = fits(name, melody), seen = new Set([name]);
  return l.filter(([x]) => isChordName(x) && !seen.has(x) && (seen.add(x), true)).map(([x, y]) => ({ name: x, why: y, f: fits(x, melody) })).filter((x) => !melody || x.f > Math.min(base, 0.35) - 0.45).sort((a, b) => b.f - a.f).slice(0, 6).map(({ name: x, why: y }) => ({ name: x, why: y }));
}

// ---------------------------------------------------------------- mapa de modulación
export interface Route { id: "directa" | "suave" | "dramatica"; name: string; chords: string[]; why: string }
const triads = (k: Key) => (k.minor ? ["0m", "3M", "5m", "7m", "8M", "10M"] : ["0M", "2m", "4m", "5M", "7M", "9m"]).map(un).map((r) => ({ pc: mod(k.pc + r.iv), q: r.q }));
const homeOf = (k: Key) => chordName(k.pc, k.minor ? "m" : "", k);
/** Tres caminos de un tono a otro, para escucharlos y escoger. */
export function routes(from: Key, to: Key): Route[] {
  const A = homeOf(from), B = homeOf(to), T = (iv: number, s: string) => chordName(to.pc + iv, "", to) + s, V = T(7, "7"), two = to.minor ? T(2, "m7b5") : T(2, "m7");
  if (from.pc === to.pc && from.minor === to.minor) return [];
  const same = triads(from).filter((x) => triads(to).some((y) => y.pc === x.pc && y.q === x.q)).filter((x) => x.pc !== from.pc || triads(from).length < 2), pref = same.sort((x, y) => { const w = (z: typeof x) => { const iv = mod(z.pc - to.pc); return iv === 2 ? 3 : iv === 5 ? 2 : iv === 9 || iv === 8 ? 1 : 0; }; return w(y) - w(x); })[0];
  const nm = (x: { pc: number; q: string }) => chordName(x.pc, x.q === "m" ? "m" : "", to), smooth = pref ? [A, nm(pref), ...(mod(pref.pc - to.pc) === 2 ? [] : [two]), V, B] : [A, chordName(to.pc + 9, "7", to), two, V, B];
  // En menor el ♭VI y el ♭VII son de casa: ahí lo dramático es caer medio tono.
  const up = mod(to.pc - from.pc), epic = !to.minor && (up === 1 || up === 2), dramatic = epic ? [A, T(8, ""), T(10, ""), B] : [A, ...(T(5, "m") === A ? [] : [T(5, "m")]), T(1, "7"), B];
  return [
    { id: "directa", name: "Directa", chords: [A, V, B], why: `${V} es la dominante de ${B}: una sola puerta y ya estás allá.` },
    { id: "suave", name: "Suave", chords: smooth.filter((x, i) => x !== smooth[i - 1]), why: pref ? `${nm(pref)} vive en los dos tonos: cuando el oído se da cuenta, ya cambió de casa.` : `No comparten acordes: ${smooth[1]} abre una cadena de quintas que lleva hasta ${B}.` },
    { id: "dramatica", name: "Dramática", chords: dramatic, why: epic ? `♭VI y ♭VII suben por tonos hasta ${B}: la entrada épica de último coro.` : `${T(5, "m")} oscurece y ${T(1, "7")} cae medio tono sobre ${B}.` },
  ];
}
/** Tonos de llegada, del más cercano al más lejano (por alteraciones que cambian). */
export function nearKeys(from: Key): { key: Key; name: string; far: number }[] {
  const sig = (k: Key) => { const m = k.minor ? mod(k.pc + 3) : k.pc; const s = mod(m * 7); return s > 6 ? s - 12 : s; }, out: { key: Key; name: string; far: number }[] = [];
  for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) { if (pc === from.pc && minor === from.minor) continue; const k = { pc, minor }, d = Math.abs(sig(k) - sig(from)); out.push({ key: k, name: homeOf(k), far: Math.min(d, 12 - d) + (minor !== from.minor ? 0.4 : 0) }); }
  return out.sort((a, b) => a.far - b.far || a.key.pc - b.key.pc);
}
