// Pídelo con palabras (función 26). No es una IA que inventa: entiende un vocabulario de pedidos en español y los traduce a
// cambios concretos, cada uno con su porqué, que tú apruebas. Trabaja en el dispositivo; lo que escribes no sale de aquí.
import type * as at from "@coderline/alphatab";
import { applyOp, finishScore, fromJson, kindOf, tempoAt, toJson, type Op } from "../score/model";
import { planDupSection, sections } from "../score/structure";
import { parseChord } from "../modules/escenario/chart";
import { barChordOps, writtenChords } from "../modules/escenario/live";
import { each, levers } from "../arreglo/tension";
import { line, mod, reachTrack, read, readAll, spanAt, spans, sum, type Key } from "../arreglo/base";
import { arrange, partsOps } from "../arreglo/arreglar";
import { transition } from "../arreglo/seccion";
import { markOps, planAir, planBow, playerOf } from "../arreglo/articular";
import { diatonicShift } from "../compose/voices";
import { chordName } from "../compose/harmonize";
import { DEFAULT_PLAYERS, type Player } from "../band/percu";
import { bandOps, songClave, styleOf } from "../band/cancion";

type Score = at.model.Score;
export interface Range { a: number; z: number; name: string }
export interface Prop { id: string; title: string; why: string; /** viene marcado */ on: boolean; ops: (sc: Score, r: Range) => Op[]; /** una sola vez, no en cada tramo */ once?: boolean }
export interface Ctx { key: Key; /** pista de la melodía (donde está el cursor) */ mel: number; sel: { a: number; z: number } | null; cursor: number }
export interface Asked { ranges: Range[]; where: string; heard: string[]; props: Prop[]; /** instrumento al que se limita, o null */ track: number | null; error?: string }

export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[«»"“”¿?¡!.,;:()]/g, " ").replace(/\s+/g, " ").trim();
const pitched = (sc: Score) => sc.tracks.map((_, t) => t).filter((t) => kindOf(sc.tracks[t]) !== "drums"), drumsIn = (sc: Score) => sc.tracks.map((_, t) => t).filter((t) => kindOf(sc.tracks[t]) === "drums");
const has = (sc: Score, t: number, r: Range) => readAll(sc, t, r.a, r.z).length > 0;

// ---------- dónde ----------
const NUM: Record<string, number> = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12 };
const num = (s: string | undefined) => (s == null ? NaN : NUM[s] ?? Number(s));
const ALIAS: [RegExp, RegExp][] = [[/\b(coro|coros|estribillo|estribillos)\b/, /coro(?!.*pre)|estribillo|chorus/], [/\b(pre ?-?coro)\b/, /pre/], [/\b(verso|versos|estrofa|estrofas)\b/, /verso|estrofa|verse/], [/\b(puente)\b/, /puente|bridge/], [/\b(intro|introduccion|entrada)\b/, /intro|entrada/], [/\b(outro|final|cierre)\b/, /outro|final|cierre/], [/\bsolo\b(?! (la|el|las|los|con|una?|de)\b)/, /\bsolo\b/]];
export function whereOf(sc: Score, q: string, c: Ctx): { ranges: Range[]; where: string; error?: string } {
  const last = sc.masterBars.length - 1, one = (a: number, z: number, name?: string): { ranges: Range[]; where: string } => { const x = Math.max(0, Math.min(last, Math.min(a, z))), y = Math.max(0, Math.min(last, Math.max(a, z))), n = name ?? (x === y ? `el compás ${x + 1}` : `los compases ${x + 1} a ${y + 1}`); return { ranges: [{ a: x, z: y, name: n }], where: n }; };
  const m = q.match(/\bcompas(?:es)? (?:del? )?(\d+|[a-z]+)(?: ?(?:a|al|-|hasta|y|hasta el) ?(?:el )?(\d+|[a-z]+))?/), a = num(m?.[1]);
  if (m && a > 0) { if (a > last + 1) return { ranges: [], where: "", error: `La canción tiene ${last + 1} compases.` }; const z = num(m[2]); return one(a - 1, z > 0 ? z - 1 : a - 1); }
  if (/\b(toda la cancion|toda la rola|toda la pieza|la cancion entera|todo)\b/.test(q)) return one(0, last, "toda la canción");
  const secs = sections(sc), named = secs.filter((s) => { const n = fold(s.name); return n.length > 2 && n !== "inicio" && new RegExp(`(^| )${n.replace(/[^a-z0-9 ]/g, "")}( |$)`).test(q); }), ali = ALIAS.find(([r]) => r.test(q));
  const l = named.length ? named : ali ? secs.filter((s) => ali[1].test(fold(s.name)) && (!ali[1].source.startsWith("coro") || !/pre/.test(fold(s.name)))) : [];
  if (l.length) { const ord = q.match(/\b(primer|primero|segundo|tercer|tercero|ultimo)\b/)?.[1], i = !ord ? -1 : ord.startsWith("prim") ? 0 : ord === "segundo" ? 1 : ord.startsWith("ter") ? 2 : l.length - 1, u = i >= 0 && l[i] ? [l[i]] : l; return { ranges: u.map((s) => ({ a: s.b, z: s.e, name: `«${s.name}»` })), where: u.length > 1 ? `«${u[0].name}» (${u.length} veces)` : `«${u[0].name}»` }; }
  if (ali && /outro|final/.test(ali[1].source)) return one(Math.max(0, last - 3), last, "los últimos compases");
  if (ali) return { ranges: [], where: "", error: `No encuentro «${q.match(ali[0])![0]}» en la canción. Marca tus secciones o dime los compases: «compases 5 a 8».` };
  if (c.sel) return one(c.sel.a, c.sel.z, "tu selección");
  if (/\b(aqui|este compas)\b/.test(q)) return one(c.cursor, c.cursor);
  const s = secs.find((x) => c.cursor >= x.b && c.cursor <= x.e); return s && secs.length > 1 ? { ranges: [{ a: s.b, z: s.e, name: `«${s.name}»` }], where: `«${s.name}», donde estás` } : one(0, last, "toda la canción");
}
const FAMILY: [RegExp, (sc: Score, t: number) => boolean][] = [
  [/\b(bateria|percusion|tambores)\b/, (sc, t) => kindOf(sc.tracks[t]) === "drums"], [/\bbajo(?! (?:de|una|un|el|la|dos)\b)\b/, (sc, t) => { const p = sc.tracks[t].playbackInfo.program; return p >= 32 && p < 40 && kindOf(sc.tracks[t]) !== "drums"; }],
  [/\bguitarras?\b/, (sc, t) => { const p = sc.tracks[t].playbackInfo.program; return p >= 24 && p < 32 && kindOf(sc.tracks[t]) !== "drums"; }], [/\b(piano|teclados?|organo)\b/, (sc, t) => sc.tracks[t].playbackInfo.program < 24 && kindOf(sc.tracks[t]) !== "drums"],
  [/\b(cuerdas|violin|violines|viola|chelo)\b/, (sc, t) => { const p = sc.tracks[t].playbackInfo.program; return p >= 40 && p < 52; }], [/\b(metales|trompetas?|trombon|tuba)\b/, (sc, t) => { const p = sc.tracks[t].playbackInfo.program; return p >= 56 && p < 64; }], [/\b(voz|coros)\b/, (sc, t) => { const p = sc.tracks[t].playbackInfo.program; return p >= 52 && p < 55; }],
];
/** Pistas de las que habla el pedido. */
export function tracksOf(sc: Score, q: string, c: Ctx): number[] {
  const byName = sc.tracks.map((_, t) => t).filter((t) => { const n = fold(sc.tracks[t].name); return n.length > 2 && ` ${q} `.includes(` ${n} `); }); if (byName.length) return byName;
  if (/\b(melodia|esta pista|mi pista)\b/.test(q)) return [c.mel];
  for (const [r, f] of FAMILY) if (r.test(q)) return sc.tracks.map((_, t) => t).filter((t) => f(sc, t)); return [];
}

// ---------- cambios ----------
const speed = (f: number, abs?: number) => (sc: Score, r: Range): Op[] => {
  const out: Op[] = [], base = tempoAt(sc, r.a), after = r.z + 1 < sc.masterBars.length ? tempoAt(sc, r.z + 1) : 0, k = abs ? abs / base : f;
  for (let b = r.a; b <= r.z; b++) { const l = sc.masterBars[b].tempoAutomations.map((x) => ({ r: x.ratioPosition, bpm: x.value * k })); if (b === r.a && !l.some((x) => x.r === 0)) l.unshift({ r: 0, bpm: base * k }); if (l.length) out.push({ k: "tempo", b, list: l }); }
  if (after && !sc.masterBars[r.z + 1].tempoAutomations.some((x) => x.ratioPosition === 0)) out.push({ k: "tempo", b: r.z + 1, list: [{ r: 0, bpm: after }, ...sc.masterBars[r.z + 1].tempoAutomations.map((x) => ({ r: x.ratioPosition, bpm: x.value }))] });
  return out;
};
const ease = (sc: Score, r: Range): Op[] => { const a = Math.max(r.a, r.z - 1), n = r.z - a + 1, bpm = tempoAt(sc, a), out: Op[] = []; let i = 0; const steps = sum(Array.from({ length: n }, (_, k) => sc.masterBars[a + k].timeSignatureNumerator)); for (let b = a; b <= r.z; b++) { const m = sc.masterBars[b].timeSignatureNumerator; out.push({ k: "tempo", b, list: Array.from({ length: m }, (_, j) => ({ r: j / m, bpm: bpm * (1 - (0.28 * i++) / Math.max(1, steps - 1)) })) }); } if (r.z + 1 < sc.masterBars.length && !sc.masterBars[r.z + 1].tempoAutomations.length) out.push({ k: "tempo", b: r.z + 1, list: [{ r: 0, bpm }] }); return out; };
const dyn = (d: number, only?: number[]) => (sc: Score, r: Range): Op[] => each(sc, r.a, r.z, (x) => ({ ...x, dyn: Math.max(1, Math.min(7, (x.dyn ?? 5) + d)) }), only ?? sc.tracks.map((_, t) => t));
const quiet = (ts: number[]) => (sc: Score, r: Range): Op[] => each(sc, r.a, r.z, () => null, ts.filter((t) => sc.tracks[t]));
/** Cambia cada nota según su lugar en la escala y el acorde que suena. */
const recolor = (sc: Score, r: Range, k: Key, f: (deg: number, chord: { root: number; pcs: number[] } | null) => number, names: (n: string) => string): Op[] => {
  const sp = spans(sc, r.a, r.z), out: Op[] = [];
  for (let b = r.a; b <= r.z; b++) { const w = writtenChords(sc).get(b); if (w?.length) { const l = w.map((x) => ({ q: x.q, name: names(x.name) })); if (l.some((x, i) => x.name !== w[i].name)) out.push(...barChordOps(sc, b, l)); } }
  let cur = sc; if (out.length) { cur = fromJson(toJson(sc)); for (const o of out) cur = applyOp(cur, o); finishScore(cur); }
  out.push(...each(cur, r.a, r.z, (x) => { const c = spanAt(sp, x.s); return { ...x, ns: x.ns.map((n) => (n.pitch == null ? n : (() => { const d = f(mod(n.pitch! - k.pc), c ? { root: mod(c.root - k.pc), pcs: c.pcs.map((p) => mod(p - k.pc)) } : null); return d ? { pitch: n.pitch! + d, fx: n.fx } : n; })())) }; }, pitched(cur)));
  return out;
};
/** Nombre del acorde después de mover sus notas de la escala. */
function renamed(name: string, k: Key, f: (deg: number, c: { root: number; pcs: number[] }) => number): string {
  const c = parseChord(name); if (!c) return name; const rel = { root: mod(c.root - k.pc), pcs: c.type.iv.map((x) => mod(c.root + x - k.pc)) }, mv = (pc: number) => mod(pc + f(mod(pc - k.pc), rel)), root = mv(c.root), iv = c.type.iv.map((x) => mod(mv(mod(c.root + x)) - root)), same = root === c.root && iv.every((x, i) => x === mod(c.type.iv[i])); if (same) return name;
  const mi = iv.includes(3) && !iv.includes(4), dim = mi && iv.includes(6) && !iv.includes(7), sev = iv.includes(10) ? "7" : iv.includes(11) ? "maj7" : "", base = chordName(root, "", { pc: k.pc, minor: true });
  const low = c.bass != null && c.bass !== c.root ? `/${chordName(mv(c.bass), "", { pc: k.pc, minor: true })}` : "";
  return `${base}${dim ? (sev ? "m7b5" : "dim") : mi ? `m${sev}` : sev}${low}`;
}
const toMinor = (d: number, c: { root: number; pcs: number[] } | null) => (d === 4 ? -1 : d === 9 ? -1 : d === 11 && !(c && c.root === 7) ? -1 : 0), toMajor = (d: number) => (d === 3 || d === 8 || d === 10 ? 1 : 0), borrow = (d: number, c: { root: number; pcs: number[] } | null) => (d === 9 && c && c.root === 5 ? -1 : 0);
const NM = ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"], say = (k: Key) => `${NM[k.pc]} ${k.minor ? "menor" : "mayor"}`;
const keySig = (k: Key) => { let f = mod((k.minor ? k.pc + 3 : k.pc) * 7); if (f > 6) f -= 12; return f; };
const mode = (k: Key, minor: boolean) => (sc: Score, r: Range): Op[] => { const f = minor ? toMinor : toMajor, ops = recolor(sc, r, k, f, (n) => renamed(n, k, f)); if (!ops.length) return []; const sig = keySig({ pc: k.pc, minor }), bars: Op[] = []; for (let b = r.a; b <= r.z; b++) bars.push({ k: "barProp", b, prop: "key", val: sig }); return [...bars, ...ops]; };
const shift = (n: number, ts: number[] | null) => (sc: Score, r: Range): Op[] => {
  const tr = (ts ?? pitched(sc)).filter((t) => kindOf(sc.tracks[t]) !== "drums"), out: Op[] = [];
  if (!ts && n % 12) { for (let b = r.a; b <= r.z; b++) { const w = writtenChords(sc).get(b); if (w?.length) out.push(...barChordOps(sc, b, w.map((x) => { const c = parseChord(x.name)!, up = (pc: number) => NMX[mod(pc + n)], suf = x.name.replace(/^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b♯♭]?/, "").replace(/\/.*$/, ""); return { q: x.q, name: `${up(c.root)}${suf}${c.bass != null ? `/${up(c.bass)}` : ""}` }; }))); } }
  let cur = sc; if (out.length) { cur = fromJson(toJson(sc)); for (const o of out) cur = applyOp(cur, o); finishScore(cur); }
  return [...out, ...tr.flatMap((t) => { const [lo, hi] = reachTrack(cur.tracks[t]); return each(cur, r.a, r.z, (x) => ({ ...x, ns: x.ns.map((q) => { if (q.pitch == null) return q; let p = q.pitch + n; if (n % 12) { while (p < lo) p += 12; while (p > hi) p -= 12; } return { pitch: p, fx: q.fx }; }) }), [t]); })];
};
const NMX = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const fits = (sc: Score, r: Range[], t: number, n: number) => { const [lo, hi] = reachTrack(sc.tracks[t]); return r.every((x) => line(readAll(sc, t, x.a, x.z)).every((q) => q.p + n >= lo && q.p + n <= hi)); };
/** Séptimas: en los acordes de tres notas o más, una nota repetida se vuelve la séptima. */
const sevenths = (k: Key) => (sc: Score, r: Range): Op[] => {
  const inK = new Set((k.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => mod(x + k.pc))), sev = (root: number, minor: boolean) => (inK.has(mod(root + 10)) || minor || mod(root - k.pc) === 7 ? 10 : 11), out: Op[] = [], sp = spans(sc, r.a, r.z);
  for (let b = r.a; b <= r.z; b++) { const w = writtenChords(sc).get(b); if (!w) continue; const l = w.map((x) => { const c = parseChord(x.name); if (!c || c.type.iv.length !== 3 || c.bass != null || !c.type.iv.includes(7)) return { q: x.q, name: x.name }; const mi = c.type.iv.includes(3); if (!mi && !c.type.iv.includes(4)) return { q: x.q, name: x.name }; return { q: x.q, name: `${x.name}${sev(c.root, mi) === 10 ? "7" : "maj7"}` }; }); if (l.some((x, i) => x.name !== w[i].name)) out.push(...barChordOps(sc, b, l)); }
  let cur = sc; if (out.length) { cur = fromJson(toJson(sc)); for (const o of out) cur = applyOp(cur, o); finishScore(cur); }
  out.push(...each(cur, r.a, r.z, (x) => { const c = spanAt(sp, x.s), ps = x.ns.map((n) => n.pitch).filter((p): p is number => p != null); if (!c || c.pcs.length !== 3 || ps.length < 4) return x; const s = mod(c.root + sev(c.root, c.pcs.includes(mod(c.root + 3)))); if (ps.some((p) => mod(p) === s)) return x; const low = Math.min(...ps), top = Math.max(...ps), i = x.ns.findIndex((n) => n.pitch != null && mod(n.pitch) === c.root && n.pitch !== low && (n.pitch !== top || ps.length > 4)); if (i < 0) return x; const p = x.ns[i].pitch!, q = p - mod(p - s); return { ...x, ns: x.ns.map((n, j) => (j === i ? { pitch: q, fx: n.fx } : n)) }; }, pitched(cur)));
  return out;
};
const touch = (fx: "staccato" | "accent", ts: number[] | null) => (sc: Score, r: Range): Op[] => each(sc, r.a, r.z, (x) => ({ ...x, ns: x.ns.map((n) => ({ ...n, fx: n.fx.includes(fx) ? n.fx : [...n.fx, fx] })) }), ts ?? pitched(sc));
const lever = (up: boolean, id: string, c: Ctx) => (sc: Score, r: Range): Op[] => levers(sc, r.a, r.z, up, 0.25, c.key, c.mel).find((x) => x.id === id)?.ops ?? [];
const group = (id: string, c: Ctx, whole = false) => (sc: Score, r: Range): Op[] => { const { parts } = arrange(sc, c.mel, r.a, r.z, id, "largo", c.key); return parts.length ? partsOps(sc, r.a, r.z, whole ? parts : parts.slice(1)) : []; };
const second = (c: Ctx) => (sc: Score, r: Range): Op[] => { const l = line(read(sc, c.mel, r.a, r.z)); if (!l.length) return []; return partsOps(sc, r.a, r.z, [{ preset: "voice", name: "Segunda voz", evs: l.map((n) => ({ s: n.s, e: n.e, dyn: n.dyn, ns: [{ pitch: diatonicShift(n.p, -2, c.key), fx: [] }] })) }]); };
const band = (style: string, parts: ("drums" | "bass" | "comp")[], pl: Player[]) => (sc: Score, r: Range): Op[] => bandOps(sc, styleOf(style), parts, pl, songClave(sc), r.a, r.z);
const trans = (id: Parameters<typeof transition>[2], c: Ctx) => (sc: Score, r: Range): Op[] => transition(sc, r.z, id, "pop", c.mel, c.key).ops;
const marks = (sc: Score, r: Range, ts: number[]): Op[] => ts.flatMap((t) => { const w = playerOf(sc.tracks[t]); return w ? markOps(t, (w.how === "arco" ? planBow(sc, t, r.a, r.z, "cantado") : planAir(sc, t, r.a, r.z, w.id, "cantado")).marks) : []; });

// ---------- qué ----------
type Mood = "triste" | "alegre" | "tenso" | "calma" | "fuerte" | "suave" | "rapido" | "lento" | "lleno" | "vacio" | "jazz" | "simple" | "misterio" | "nostalgia";
const MOODS: [Mood, RegExp, string][] = [
  ["triste", /\b(triste|tristes|melancolic\w+|sombri\w+|oscur\w+|deprimente|dolid\w+|llorar)\b/, "más triste"], ["alegre", /\b(alegre\w*|feliz|felices|luminos\w+|brillante|fiesta|festiv\w+|animad\w+|content\w+)\b/, "más alegre"],
  ["tenso", /\b(tens\w+|tension|dramatic\w+|epic\w+|intens\w+|agresiv\w+|poderos\w+|emocionante|que crezca|suspenso)\b/, "con más tensión"], ["calma", /\b(tranquil\w+|calmad\w+|relajad\w+|intim\w+|delicad\w+|dulce|calma|descans\w+)\b/, "más tranquilo"],
  ["fuerte", /\b(fuerte|fuertes|fortes?|volumen|recio|potente)\b/, "más fuerte"], ["suave", /\b(suave|suaves|suavecito|quedito|bajito|despacito)\b/, "más suave"], ["rapido", /\b(rapid\w+|acelera\w*|aprisa|velocidad|movid\w+)\b/, "más rápido"], ["lento", /\b(lent\w+|despacio|pausad\w+)\b/, "más lento"],
  ["lleno", /\b(llen\w+|gord\w+|grande|grandios\w+|gruesa?|completo|mas instrumentos|con cuerpo)\b/, "más lleno"], ["vacio", /\b(vaci\w+|minimalista|ligero|ligera|aliger\w+|menos instrumentos|desnud\w+|limpi\w+)\b/, "más vacío"],
  ["jazz", /\b(jazz\w*|sofisticad\w+|elegante|septimas)\b/, "con color de jazz"], ["simple", /\b(simple|sencill\w+|facil\w*)\b/, "más sencillo"], ["misterio", /\b(misterios\w+|tetric\w+|miedo|enigmatic\w+)\b/, "misterioso"], ["nostalgia", /\b(nostalgi\w+|agridulce|romantic\w+|sentimental|bonit\w+)\b/, "nostálgico"],
];
const OPP: Partial<Record<Mood, Mood>> = { triste: "alegre", alegre: "triste", tenso: "calma", calma: "tenso", fuerte: "suave", suave: "fuerte", rapido: "lento", lento: "rapido", lleno: "vacio", vacio: "lleno", simple: "lleno", jazz: "simple", misterio: "alegre" };
const GENRE: [RegExp, string, string][] = [[/\bcumbia\w*\b/, "cumbia", "cumbia"], [/\b(corrido|nortenos?|polka)\b/, "norteno", "corrido norteño"], [/\bbolero\w*\b/, "bolero", "bolero"], [/\bregg?ae\b/, "reggae", "reggae"], [/\bfunk\w*\b/, "funk", "funk"], [/\bbossa\w*( nova)?\b/, "bossa", "bossa nova"], [/\bblues\w*\b/, "blues", "blues"], [/\b(salsa|son)\b/, "salsa", "salsa"], [/\b(vals|ranchera\w*)\b/, "vals", "vals ranchero"], [/\bbalada\w*\b/, "balada", "balada"], [/\brock\w*\b/, "rock", "rock"], [/\bpop\b/, "pop", "pop"]];
const ADD = /\b(agrega\w*|anade\w*|mete\w*|pon\w*|suma\w*|con|quiero|dale)\b/, DROP = /\b(quita\w*|sin|calla\w*|saca\w*|silencia\w*|elimina\w*)\b/;

export function ask(sc: Score, text: string, c: Ctx): Asked {
  const q = fold(text), w = whereOf(sc, q, c), ts = tracksOf(sc, q, c), only = ts.length ? ts : null, props: Prop[] = [], heard: string[] = [], R = w.ranges;
  const none = (error: string): Asked => ({ ranges: R, where: w.where, heard, props: [], track: only?.[0] ?? null, error });
  if (!q) return none("Escribe qué quieres cambiar."); if (w.error) return none(w.error);
  const add = (id: string, title: string, why: string, ops: Prop["ops"], on = true, once = false) => { if (!props.some((p) => p.id === id)) props.push({ id, title, why, ops, on, once }); };
  const k = c.key, mel = kindOf(sc.tracks[c.mel]) === "drums" ? pitched(sc)[0] ?? 0 : c.mel; c = { ...c, mel };
  const bpm = R.length ? Math.round(tempoAt(sc, R[0].a)) : 100, tempo = (f: number, on = true, why = "") => add("tempo", `Tempo de ${bpm} a ${Math.round(bpm * f)}`, why || (f < 1 ? "Más espacio entre las notas." : "Más empuje."), speed(f), on);

  // Pedidos exactos primero: mandan sobre los de ánimo.
  const at = q.match(/\b(?:a|en) (\d{2,3}) ?(?:bpm|pulsos|de tempo)?\b/), pct = q.match(/(\d{1,2}) ?(?:%|por ciento)/);
  if (at && !/compas/.test(q) && Number(at[1]) >= 30 && Number(at[1]) <= 300) { heard.push(`tempo ${at[1]}`); add("tempo", `Tempo de ${bpm} a ${at[1]}`, "Como lo pediste.", speed(1, Number(at[1]))); }
  const tone = q.match(/\b(sub\w*|baj\w*|transpon\w*|transport\w*)\b(.*)/);
  if (tone && /(tonos?|semitonos?|octavas?)/.test(tone[2])) {
    const oct = tone[2].match(/(\w+)? ?octavas?/), semi = tone[2].match(/(\w+) semitonos?/), half = /medio tono/.test(tone[2]), full = tone[2].match(/(\w+) tonos?( y medio)?/), sg = /^baj/.test(tone[1]) || /\b(abajo|hacia abajo)\b/.test(q) ? -1 : 1;
    const n = sg * (oct ? 12 * (num(oct[1]) || 1) : semi ? num(semi[1]) || 1 : half ? 1 : full ? 2 * (num(full[1]) || 1) + (full[2] ? 1 : 0) : 1), who = only ? only.map((t) => `«${sc.tracks[t].name}»`).join(" y ") : "todo"; heard.push("cambio de altura");
    add("altura", `${n > 0 ? "Subir" : "Bajar"} ${who} ${Math.abs(n) === 12 ? "una octava" : Math.abs(n) === 24 ? "dos octavas" : `${Math.abs(n)} semitono${Math.abs(n) > 1 ? "s" : ""}`}`, only ? "Solo esa pista; las demás no cambian." : n % 12 ? "Notas y acordes juntos. La batería no cambia." : "Misma armonía, otro registro.", shift(n, only));
  }
  if (/\b(repit\w*|repet\w*|duplic\w*|otra vez|dos veces)\b/.test(q)) { heard.push("repetir"); add("doble", `Repetir ${w.where}`, "Copia el pasaje justo después.", (s, r) => planDupSection(s, r.a, r.z), true, true); }
  if (/\b(ritardando|frenando|frene|se vaya apagando|desacelera\w*)\b/.test(q)) { heard.push("frenar al final"); add("frena", "Ir frenando en los dos últimos compases", "La llegada pesa más.", ease); }
  if (/\b(crescendo|crezca|creciendo)\b/.test(q)) { heard.push("crescendo"); add("crece", "Crescendo en los dos últimos compases", "Crecen hasta lo que sigue.", trans("crescendo", c)); }
  if (/\bredoble\b/.test(q)) { heard.push("redoble"); add("redoble", "Redoble al final", "Anuncia lo que viene.", trans("redoble", c)); }
  if (/\b(corte|corta en seco)\b/.test(q)) { heard.push("corte"); add("corte", "Corte en el último tiempo", "Todos paran juntos: la entrada pega más.", trans("corte", c)); }
  if (/\b(swing|shuffle|atresillad\w*)\b/.test(q)) { const off = DROP.test(q); heard.push(off ? "sin swing" : "swing"); add("swing", off ? "Corcheas parejas" : "Corcheas con swing", off ? "Quita el balanceo." : "La primera corchea dura más que la segunda.", (_, r) => Array.from({ length: r.z - r.a + 1 }, (_x, i) => ({ k: "barProp", b: r.a + i, prop: "feel", val: off ? 0 : 2 }))); }
  if (/\b(staccato|cortit\w+|picad\w+|entrecortad\w+)\b/.test(q)) { heard.push("picado"); add("picado", "Notas cortas (staccato)", "Más aire entre una y otra.", touch("staccato", only)); }
  if (/\b(acentos?|acentuad\w+)\b/.test(q)) { heard.push("acentos"); add("acento", "Acentuar", "Cada nota pega más.", touch("accent", only)); }
  if (/\b(ligad\w+|legato|arcos|respiros|respirar)\b/.test(q)) { heard.push("ligado"); const l = (only ?? pitched(sc)).filter((t) => playerOf(sc.tracks[t])); if (l.length) add("ligado", "Arcos, respiros y ligaduras cantadas", `En ${l.slice(0, 3).map((t) => `«${sc.tracks[t].name}»`).join(", ")}.`, (s, r) => marks(s, r, l)); }
  // Quitar instrumentos («sin batería», «solo la guitarra»).
  if (DROP.test(q) && only && !/swing/.test(q)) { heard.push("quitar instrumento"); add("callar", `Callar ${only.map((t) => `«${sc.tracks[t].name}»`).join(" y ")}`, `Solo en ${w.where}; la pista sigue ahí.`, quiet(only)); }
  else if (/\b(solo|solamente|unicamente|deja) (la|el|las|los|con)\b/.test(q) && only) { heard.push("solo ese instrumento"); add("solo", `Dejar solo ${only.map((t) => `«${sc.tracks[t].name}»`).join(" y ")}`, "Las demás callan en ese tramo.", quiet(sc.tracks.map((_, t) => t).filter((t) => !only.includes(t)))); }
  // Agregar.
  else if (ADD.test(q) || /\bmas (percusion|cuerdas|metales|voces)\b/.test(q)) {
    const G: [RegExp, string, string][] = [[/\b(cuerdas|violines|cuarteto)\b/, "cuerdas", "cuerdas"], [/\b(metales|trompetas)\b/, "metales", "metales"], [/\b(maderas|flautas)\b/, "maderas", "maderas"], [/\b(coros?|voces)\b(?!.*\bmas\b)/, "coro", "coro de fondo"], [/\bmariachi\b/, "mariachi", "mariachi"], [/\btrio\b/, "trio", "trío romántico"]];
    for (const [r, id, n] of G) if (r.test(q) && !(id === "coro" && /\b(al|el|del|en el|los) coros?\b/.test(q))) { heard.push(n); add(`grupo-${id}`, `Agregar ${n}`, `Pistas nuevas que siguen tus acordes y dejan libre a «${sc.tracks[mel].name}».`, group(id, c, id === "mariachi" || id === "trio")); }
    if (/\bsegunda voz\b/.test(q)) { heard.push("segunda voz"); add("voz2", "Agregar segunda voz", "Una tercera abajo de la melodía, dentro del tono.", second(c)); }
    const pl = ([[/\bcongas?\b/, "congas"], [/\bbongos?\b/, "bongo"], [/\btimbales\b/, "timbales"], [/\bguiro\b/, "guiro"], [/\bmaracas\b/, "maracas"], [/\bclaves?\b/, "claves"], [/\bcencerro\b/, "cencerro"], [/\bpandero\b/, "pandero"]] as [RegExp, Player][]).filter(([r]) => r.test(q)).map(([, x]) => x), all = /\bpercusion\b/.test(q);
    if (pl.length || all) { heard.push("percusión"); add("perc", `Agregar ${pl.length ? pl.join(", ") : "congas y maracas"}`, "En pistas nuevas, con la clave de tu canción.", band("pop", [], pl.length ? pl : ["congas", "maracas"])); }
    const pr = (["drums", "bass", "comp"] as const).filter((x) => (x === "drums" ? /\bbateria\b/ : x === "bass" ? /\bbajo\b/ : /\b(acompanamiento|piano|teclado)\b/).test(q)); if (pr.length && !GENRE.some(([r]) => r.test(q))) { heard.push("banda"); add("banda", `Agregar ${pr.map((x) => ({ drums: "batería", bass: "bajo", comp: "acompañamiento" })[x]).join(" y ")}`, "Siguen los acordes escritos.", band("pop", [...pr], [])); }
  }
  for (const [r, id, n] of GENRE) if (r.test(q)) {
    heard.push(n); add(`banda-${id}`, `Batería, bajo y acompañamiento de ${n}`, "Pistas nuevas que siguen tus acordes.", band(id, ["drums", "bass", "comp"], [])); const p = DEFAULT_PLAYERS[id]; if (p?.length) add(`perc-${id}`, `Percusión de ${n}`, p.join(", ") + ".", band(id, [], p));
    const d = drumsIn(sc).filter((t) => R.some((x) => has(sc, t, x))); if (d.length) add("callar-bat", "Callar tu batería actual en ese tramo", "Para que no choque con la nueva.", quiet(d)); break;
  }
  // Ánimo. «menos triste» y «no tan rápido» piden lo contrario.
  const exact = props.length > 0;
  for (const [m0, r, n] of MOODS) {
    const hit = q.match(r); if (!hit) continue; if ((m0 === "fuerte" || m0 === "suave") && only && DROP.test(q)) continue; if (m0 === "lleno" && /\bcompleto\b/.test(hit[0]) && exact) continue;
    const pre = q.slice(Math.max(0, (hit.index ?? 0) - 12), hit.index), inv = /\b(menos|no tan|no muy|sin tanta?)\s$/.test(pre), m = inv ? OPP[m0] ?? m0 : m0; heard.push(inv ? `menos ${hit[0]}` : n); const much = /\b(mucho|muchisimo|bastante|muy)\b/.test(q), little = /\b(un poco|poquito|tantito|ligeramente|apenas)\b/.test(q), s = much ? 1.7 : little ? 0.5 : 1;
    const P = pct ? Number(pct[1]) / 100 : 0, other = R.length ? pitched(sc).filter((t) => t !== mel && R.some((x) => has(sc, t, x))) : [], drum = drumsIn(sc).filter((t) => R.some((x) => has(sc, t, x)));
    if (m === "triste") { if (!k.minor) { add("modo", `Pasar de ${say(k)} a ${say({ pc: k.pc, minor: true })}`, "Bajan medio tono la tercera, la sexta y la séptima. El dominante se queda mayor para que siga jalando.", mode(k, true)); add("prestado", "O solo oscurecer el cuarto acorde", `${NMX[mod(k.pc + 5)]} pasa a ${NMX[mod(k.pc + 5)]}m: tristeza sin cambiar de tono.`, (sc2, r2) => recolor(sc2, r2, k, borrow, (x) => renamed(x, k, borrow)), false); } tempo(1 - 0.1 * s); add("suave", "Tocar más suave", "Baja la fuerza de todos.", dyn(-1)); if (fits(sc, R, mel, -12)) add("registro", "Bajar la melodía una octava", `«${sc.tracks[mel].name}» suena más íntima abajo.`, shift(-12, [mel]), false); if (drum.length) add("callar-bat", "Callar la batería", "Su regreso se va a notar.", quiet(drum), false); }
    if (m === "alegre") { if (k.minor) add("modo", `Pasar de ${say(k)} a ${say({ pc: k.pc, minor: false })}`, "Suben medio tono la tercera, la sexta y la séptima.", mode(k, false)); tempo(1 + 0.08 * s); add("fuerte", "Tocar con más fuerza", "Más energía en todos.", dyn(1)); add("perc", "Agregar maracas y pandero", "Mueven el pulso sin estorbar.", band("pop", [], ["maracas", "pandero"]), k.minor === false); }
    if (m === "tenso") { add("fuerza", "Crecer poco a poco", "La fuerza sube a lo largo del tramo.", lever(true, "fuerza", c)); add("dominante", "Un dominante antes de lo que sigue", "Jala hacia el acorde que viene. Cambia el cifrado, no las notas.", lever(true, "dominante", c)); add("densidad", "Repetir el acompañamiento en corcheas", "Las notas largas se vuelven pulso.", lever(true, "densidad", c)); if (fits(sc, R, mel, 12)) add("registro", "Subir la melodía una octava", "Arriba suena más intensa.", shift(12, [mel]), false); add("redoble", "Redoble al final", "Anuncia lo que viene.", trans("redoble", c), false); }
    if (m === "calma") { add("suave", "Tocar más suave", "Baja la fuerza de todos.", dyn(-1)); add("aligera", "Aligerar el acompañamiento", "Menos ataques, más sostenidos.", lever(false, "densidad", c)); tempo(1 - 0.06 * s, false); if (drum.length) add("callar-bat", "Callar la batería", "Descansa ese tramo.", quiet(drum), false); }
    if (m === "fuerte") add("fuerte", only ? `Más fuerza en ${only.map((t) => `«${sc.tracks[t].name}»`).join(" y ")}` : "Tocar más fuerte", "Sube la dinámica escrita.", dyn(much ? 2 : 1, only ?? undefined));
    if (m === "suave") add("suave", only ? `Más suave ${only.map((t) => `«${sc.tracks[t].name}»`).join(" y ")}` : "Tocar más suave", "Baja la dinámica escrita.", dyn(much ? -2 : -1, only ?? undefined));
    if (m === "rapido") tempo(1 + (P || 0.1 * s)); if (m === "lento") tempo(1 - (P || 0.1 * s));
    if (m === "lleno") { add("grupo-cuerdas", "Agregar cuerdas de fondo", "Segundo violín, viola y chelo sostienen tus acordes.", group("cuerdas", c)); add("voz2", "Agregar segunda voz", "Una tercera abajo de la melodía.", second(c)); if (!drum.length) add("banda", "Agregar batería y bajo", "Siguen los acordes escritos.", band("pop", ["drums", "bass"], []), false); add("fuerte", "Tocar más fuerte", "Más cuerpo en todos.", dyn(1), false); }
    if (m === "vacio") { for (const t of [...drum, ...other].slice(0, 5)) add(`callar-${t}`, `Callar «${sc.tracks[t].name}»`, "Solo en ese tramo.", quiet([t]), drum.includes(t) || other.indexOf(t) > 0); add("aligera", "Aligerar el acompañamiento", "Menos ataques, más sostenidos.", lever(false, "densidad", c), !drum.length); }
    if (m === "jazz") { add("septimas", "Séptimas en los acordes", "En el cifrado y en las notas: una nota repetida del acorde se vuelve la séptima.", sevenths(k)); add("swing", "Corcheas con swing", "Balanceo de jazz.", (_, r2) => Array.from({ length: r2.z - r2.a + 1 }, (_x, j) => ({ k: "barProp", b: r2.a + j, prop: "feel", val: 2 }))); }
    if (m === "simple") { add("triadas", "Dejar los acordes en tríadas", "Sin séptimas ni tensiones en el cifrado.", lever(false, "simple", c)); add("aligera", "Aligerar el acompañamiento", "Menos ataques, más sostenidos.", lever(false, "densidad", c)); }
    if (m === "misterio") { if (!k.minor) add("modo", `Pasar de ${say(k)} a ${say({ pc: k.pc, minor: true })}`, "El modo menor oscurece.", mode(k, true)); add("suave", "Tocar más suave", "Que se escuche con atención.", dyn(-2)); if (drum.length) add("callar-bat", "Callar la batería", "Deja silencio alrededor.", quiet(drum)); add("aligera", "Aligerar el acompañamiento", "Menos ataques, más espacio.", lever(false, "densidad", c)); }
    if (m === "nostalgia") { if (!k.minor) add("prestado", "Oscurecer el cuarto acorde", `${NMX[mod(k.pc + 5)]} pasa a ${NMX[mod(k.pc + 5)]}m: mayor con una sombra.`, (sc2, r2) => recolor(sc2, r2, k, borrow, (x) => renamed(x, k, borrow))); add("grupo-cuerdas", "Agregar cuerdas de fondo", "Sostienen tus acordes.", group("cuerdas", c), false); tempo(1 - 0.05 * s); add("suave", "Tocar más suave", "Baja la fuerza de todos.", dyn(-1)); }
  }
  if (!props.length) return none(heard.length ? "Entendí el pedido, pero no hay a quién aplicarlo ahí." : "No entendí ese pedido.");
  return { ranges: R, where: w.where, heard: [...new Set(heard)], props, track: only?.[0] ?? null };
}
/** Prueba cada propuesta sobre una copia y deja solo las que de verdad cambian algo. */
export function useful(sc: Score, a: Asked): Prop[] { return a.props.filter((p) => { try { return (p.once ? a.ranges.slice(0, 1) : a.ranges).some((r) => p.ops(sc, r).length > 0); } catch { return false; } }); }
/** Operaciones de las propuestas aprobadas, en orden: cada una se calcula sobre el resultado de la anterior. */
export function build(sc: Score, a: Asked, ids: string[]): { ops: Op[]; failed: string[] } {
  let cur = fromJson(toJson(sc)); const ops: Op[] = [], failed: string[] = [], ORDER = ["callar", "solo", "modo", "prestado", "septimas", "triadas", "altura", "registro"], rank = (id: string) => { const i = ORDER.findIndex((x) => id.startsWith(x)); return id === "doble" ? 99 : i < 0 ? 50 : i; };
  for (const p of a.props.filter((x) => ids.includes(x.id)).sort((x, y) => rank(x.id) - rank(y.id))) {
    // De atrás para adelante: los tramos de antes no se mueven si uno agrega compases.
    for (const r of (p.once ? a.ranges.slice(0, 1) : [...a.ranges].reverse())) {
      try { const o = p.ops(cur, r); if (!o.length) continue; let next = fromJson(toJson(cur)); for (const x of o) next = applyOp(next, x); finishScore(next); cur = next; ops.push(...o); }
      catch { if (!failed.includes(p.title)) failed.push(p.title); }
    }
  }
  return { ops, failed };
}
export const EXAMPLES = ["Haz el coro más triste", "Hazlo cumbia", "Sube medio tono toda la canción", "Quita la batería en el verso", "Que el final vaya frenando", "Agrega cuerdas al coro", "Más jazz", "Compases 5 a 8 con más tensión", "Un poco más rápido", "Repite el coro"];
