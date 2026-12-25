// Banda virtual (módulo 4 del plan 2): batería, bajo y acompañamiento a partir de los acordes, por estilo, con
// verso más ligero que el coro, platillo al entrar a una sección y redoble antes de cambiar. Aquí solo está el
// patrón (qué suena y cuándo, en negras); el sonido lo pone el Escenario y la partitura la escribe toPart().
import { parseChord } from "../modules/escenario/chart";
import { keysVoicing } from "../score/chords";
import type { ClipNote } from "../score/model";
import { defaultGroups } from "../score/metrica";
import { percHits, type ClaveKind, type Player } from "./percu";

export type Inst = "kick" | "snare" | "rim" | "hat" | "hatOpen" | "ride" | "crash" | "tom1" | "tom2" | "tom3" | "guiro" | "perc" | "bass" | "comp";
export interface Hit { t: number; inst: Inst; len: number; vel: number; midi?: number[]; /** percusión: pieza General MIDI y quién la toca */ gm?: number; who?: Player }
export const GM: Record<Exclude<Inst, "bass" | "comp" | "perc">, number> = { kick: 36, snare: 38, rim: 37, hat: 42, hatOpen: 46, ride: 51, crash: 49, tom1: 48, tom2: 45, tom3: 43, guiro: 73 };

/** `comp`: x golpe · d rasgueo abajo · u arriba · m apagado (azote, chapaneo). */
export interface Pat { kick?: string; snare?: string; rim?: string; hat?: string; guiro?: string; tom1?: string; tom3?: string; bass: string; comp: string; compLen?: number }
export interface BandStyle { id: string; /** de la región: propuesta de la app que falta corregir de oído */ region?: string; /** hecho por la persona */ own?: boolean; name: string; meters: Record<string, { verse: Pat; chorus?: Partial<Pat> }>; swing?: boolean; comp: "piano" | "guitar" }
// Rejilla de semicorcheas: 16 pasos en 4/4, 12 en 3/4, 8 en 2/4, 12 en 6/8 (corcheas en grupos de 3 → pasos de semicorchea ×2).
// Bajo: r raíz, f quinta, o octava, t tercera, a aproximación (medio tono a la raíz que sigue), - sostener.
export const STYLES: BandStyle[] = [
  { id: "rock", name: "Rock", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.r.r.r.r.r.r.r.", comp: "x.......x.......", compLen: 2 },
      chorus: { hat: "", kick: "x.....x.x.x.....", comp: "x.x.x.x.x.x.x.x.", compLen: 0.5 } } } },
  { id: "pop", name: "Pop", comp: "piano", meters: {
    "4/4": { verse: { kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.....r.r...f...", comp: "x...x...x...x...", compLen: 1 },
      chorus: { kick: "x.....x.x.....x.", comp: "x.x.x.x.x.x.x.x.", compLen: 0.5 } },
    "3/4": { verse: { kick: "x...........", snare: "....x...x...", hat: "x.x.x.x.x.x.", bass: "r.......f...", comp: "x...x...x...", compLen: 1 } } } },
  { id: "balada", name: "Balada", comp: "piano", meters: {
    "4/4": { verse: { kick: "x.......x.......", rim: "........x.......", hat: "x...x...x...x...", bass: "r.......f.......", comp: "x.......x.......", compLen: 2 },
      chorus: { rim: "", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.....r.f.......", comp: "x...x...x...x...", compLen: 1 } },
    "3/4": { verse: { kick: "x...........", rim: "........x...", hat: "x...x...x...", bass: "r...........", comp: "x...x...x...", compLen: 1 } },
    "6/8": { verse: { kick: "x...........", rim: "......x.....", hat: "x.x.x.x.x.x.", bass: "r.....f.....", comp: "x.x.x.x.x.x.", compLen: 0.5 } } } },
  { id: "cumbia", name: "Cumbia", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x.......x.......", rim: "....x.......x...", guiro: "x.xxx.xxx.xxx.xx", bass: "r.....f.r.....f.", comp: "..x...x...x...x.", compLen: 0.5 },
      chorus: { rim: "", snare: "....x.......x...", hat: "..x...x...x...x." } },
    "2/4": { verse: { kick: "x.......", rim: "....x...", guiro: "x.xxx.xx", bass: "r.....f.", comp: "..x...x.", compLen: 0.5 } } } },
  { id: "norteno", name: "Corrido / norteño (polka)", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x.......x.......", snare: "....x.......x...", bass: "r.......f.......", comp: "....x.......x...", compLen: 0.5 },
      chorus: { hat: "..x...x...x...x." } },
    "2/4": { verse: { kick: "x.......", snare: "....x...", bass: "r...f...", comp: "..x...x.", compLen: 0.5 } },
    "3/4": { verse: { kick: "x...........", snare: "....x...x...", bass: "r...........", comp: "....x...x...", compLen: 0.75 } } } },
  { id: "bolero", name: "Bolero", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x.....x.x.......", rim: "....x..x....x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.....f.r.......", comp: "x...x.x.x...x...", compLen: 0.5 } } } },
  { id: "reggae", name: "Reggae (one drop)", comp: "guitar", meters: {
    "4/4": { verse: { kick: "........x.......", rim: "........x.......", hat: "x.x.x.x.x.x.x.x.", bass: "r.....r...f.....", comp: "....x.......x...", compLen: 0.25 } } } },
  { id: "funk", name: "Funk", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x..x..x...x.....", snare: "....x..x.x..x...", hat: "xxxxxxxxxxxxxxxx", bass: "r..r..o...r.f...", comp: "..x...x..x..x...", compLen: 0.25 } } } },
  { id: "bossa", name: "Bossa nova", comp: "guitar", meters: {
    "4/4": { verse: { kick: "x..x....x..x....", rim: "x..x..x...x..x..", hat: "x.x.x.x.x.x.x.x.", bass: "r..f....r..f....", comp: "x..x..x...x..x..", compLen: 0.5 } } } },
  { id: "blues", name: "Blues shuffle", comp: "piano", swing: true, meters: {
    "4/4": { verse: { kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.t.f.o.f.t.r.a.", comp: "..x...x...x...x.", compLen: 0.5 } } } },
  { id: "salsa", name: "Salsa / son", comp: "piano", meters: {
    "4/4": { verse: { bass: "......f.....o...", comp: "x.....x...x...x.", compLen: 0.5 }, chorus: { kick: "x...............", comp: "x...x.x...x.x.x." } } } },
  { id: "vals", name: "Vals / ranchera", comp: "guitar", meters: {
    "3/4": { verse: { kick: "x...........", snare: "....x...x...", bass: "r.......f...", comp: "....x...x...", compLen: 0.75 } },
    "4/4": { verse: { kick: "x.......x.......", snare: "....x.......x...", bass: "r.......f.......", comp: "....x.......x...", compLen: 0.75 } } } },
  // Ritmos de la región. Son propuestas escritas por la app para corregirse de oído; de fuente, solo la figura «café con pan»
  // del zapateado (corcheas 1, 2, 3 y 5 de seis; guía de Smithsonian Folkways) y la mezcla de 6/8 con 3/4.
  { id: "jarocho", name: "Son jarocho", region: "Sotavento", comp: "guitar", meters: {
    "6/8": { verse: { rim: "x.x.x...x...", bass: "r.....f...f.", comp: "d.u.d.u.d.u.", compLen: 0.4 }, chorus: { kick: "x.....x.....", comp: "d.uud.m.d.u." } },
    "3/4": { verse: { rim: "x.x.x...x...", bass: "r...f...f...", comp: "d.d.u.d.u.u.", compLen: 0.4 }, chorus: { kick: "x...x...x..." } } } },
  { id: "huapango", name: "Huapango", region: "Huasteca", comp: "guitar", meters: {
    "6/8": { verse: { rim: "x...x.x...x.", bass: "r...f...f...", comp: "d.u.m.u.d.u.", compLen: 0.35 }, chorus: { kick: "x.....x.....", comp: "d.uum.u.d.u." } },
    "3/4": { verse: { rim: "x...x...x...", bass: "r...f...f...", comp: "d.u.m.u.d.u.", compLen: 0.35 } } } },
  { id: "zapateado", name: "Zapateado", region: "Tabasco", comp: "guitar", meters: {
    "6/8": { verse: { kick: "x.....x.....", rim: "x.x.x.x.x.x.", bass: "r.....f.....", comp: "..x.x...x.x.", compLen: 0.35 }, chorus: { kick: "x.....x...x.", snare: "....x.....x." } },
    "3/4": { verse: { kick: "x...........", rim: "x.x.x.x.x.x.", bass: "r...f...f...", comp: "....x...x...", compLen: 0.5 } } } },
  { id: "tamborileros", name: "Tamborileros", region: "Tabasco", comp: "guitar", meters: {
    "6/8": { verse: { tom3: "x.....x.....", tom1: "x.x.x.x.x.x.", bass: "............", comp: "............" }, chorus: { tom3: "x.....x...x.", tom1: "x.xxx.x.xxx.", rim: "....x.....x." } },
    "2/4": { verse: { tom3: "x...x...", tom1: "x.xxx.xx", bass: "........", comp: "........" } } } },
];
export const FIXED = STYLES.length;

export interface BarIn { meter: string; chords: { at: number; name: string }[]; role: "intro" | "verse" | "chorus" | "outro"; first: boolean; last: boolean; next?: string; /** agrupación del compás, en unidades de su denominador */ groups?: number[]; index?: number }
/** Percusionista: quién toca y con qué clave. */
export interface PercOpts { players: Player[]; clave?: ClaveKind; threeFirst?: boolean }
/** Papel de una sección por su nombre: el coro y el estribillo suenan más llenos. */
export function roleOf(section: string): BarIn["role"] {
  const s = section.toLowerCase();
  if (/coro|estribillo|chorus|final|outro/.test(s)) return /final|outro/.test(s) ? "outro" : "chorus";
  if (/intro|entrada/.test(s)) return "intro";
  return "verse";
}

const PC = (name: string) => parseChord(name);
/** Patrón de un compás: golpes en negras desde el inicio del compás. */
/** Patrón de un estilo para un compás que no trae escrito: bombo al empezar, caja en el último grupo, bajo y acordes por grupo. */
function byGroups(style: BandStyle, groups: number[], den: number): { verse: Pat; chorus: Partial<Pat> } {
  const n = Math.round(groups.reduce((a, b) => a + b, 0) * (16 / den)), row = () => new Array<string>(n).fill("."), k = row(), s = row(), h = row(), b = row(), c = row(), kc = row(); let p = 0;
  const base = style.meters["4/4"]?.verse ?? Object.values(style.meters)[0].verse, sub = groups.every((g) => g === 1) ? 4 : 2;
  groups.forEach((g, i) => { const w = g * (16 / den), last = i === groups.length - 1 && groups.length > 1, mid = groups.length > 3 && i % 2 === 1; if (!last && !mid) k[p] = "x"; if (last || mid) s[p] = "x"; if (g >= 3 && !last) kc[p + Math.round(w * 2 / 3)] = "x"; b[p] = i ? "f" : "r"; c[p] = "x"; p += w; });
  for (let i = 0; i < n; i += sub) h[i] = "x"; for (let i = 0; i < n; i++) if (k[i] === "x") kc[i] = "x";
  const J = (x: string[]) => x.join("");
  return { verse: { kick: J(k), ...(base.rim && !base.snare ? { rim: J(s) } : { snare: J(s) }), ...(base.guiro ? { guiro: J(h) } : { hat: J(h) }), bass: J(b), comp: J(c), compLen: base.compLen }, chorus: { kick: J(kc) } };
}
export function barHits(style: BandStyle, b: BarIn, perc?: PercOpts): Hit[] {
  const [num, den] = b.meter.split("/").map(Number);
  const key = `${num}/${den}`, quarters = (num * 4) / den;
  const groups = b.groups ?? defaultGroups(num, den), odd = groups.some((g) => g !== groups[0]) || (groups[0] > 1 && !(den === 8 && groups[0] === 3));
  // El patrón escrito del estilo manda; si no hay para este compás (o la agrupación es propia), se arma con sus grupos.
  const m = (!odd && style.meters[key]) || byGroups(style, groups, den);
  const usable = true;
  const pat: Pat = { ...m.verse, ...(b.role === "chorus" || b.role === "outro" ? m.chorus ?? {} : {}) };
  const steps = (pat.bass || pat.comp).length, stepQ = usable ? quarters / steps : 0.25;
  const n = usable ? steps : Math.round(quarters / 0.25);
  const out: Hit[] = [];
  const chordAt = (q: number) => { let c = b.chords[0]?.name; for (const x of b.chords) if (x.at <= q + 1e-6) c = x.name; return c; };
  const fillFrom = !style.region && b.last && b.next !== undefined ? n - Math.min(n, Math.round(1 / stepQ)) : n; // último tiempo: redoble
  const strong = (i: number) => (i * stepQ) % 1 === 0;
  const lane = (s: string | undefined, inst: Inst) => {
    if (!s) return;
    for (let i = 0; i < n; i++) if (s[i % s.length] === "x" && i < fillFrom) out.push({ t: i * stepQ, inst, len: stepQ, vel: strong(i) ? 1 : 0.7 });
  };
  lane(pat.kick, "kick"); lane(pat.snare, "snare"); lane(pat.rim, "rim"); lane(pat.tom1, "tom1"); lane(pat.tom3, "tom3");
  if (b.role === "chorus" && pat.hat && !m.chorus?.hat) lane(pat.hat.replace(/x/g, (_, i: number) => (i % 4 === 0 ? "x" : ".")), "ride");
  else lane(pat.hat, b.role === "chorus" ? "hatOpen" : "hat");
  if (b.role === "chorus" && m.chorus?.hat === "") lane("x.x.x.x.x.x.x.x.", "ride");
  lane(pat.guiro, "guiro");
  if (!style.region && b.first && (b.role === "chorus" || b.role === "outro" || b.role === "intro")) out.push({ t: 0, inst: "crash", len: 1, vel: 1 });
  if (fillFrom < n) {
    const k = n - fillFrom;
    for (let i = 0; i < k; i++) out.push({ t: (fillFrom + i) * stepQ, inst: (["snare", "tom1", "tom2", "tom3"] as Inst[])[Math.min(3, Math.floor((i * 4) / k))], len: stepQ, vel: 0.6 + 0.4 * (i / k) });
  }
  if (perc) for (const who of perc.players) for (const h of percHits(who, { meter: b.meter, groups, chorus: b.role === "chorus" || b.role === "outro", index: b.index ?? 0, fill: b.last && b.next !== undefined, clave: perc.clave ?? "son", threeFirst: perc.threeFirst ?? true, style: style.id })) out.push({ t: h.t, inst: "perc", len: h.len, vel: h.vel, gm: h.gm, who });
  // Bajo
  for (let i = 0; i < n; i++) {
    const ch = pat.bass[i % pat.bass.length];
    if (!"rftoa".includes(ch)) continue;
    const name = chordAt(i * stepQ); const c = name ? PC(name) : null;
    if (!c) continue;
    let len = stepQ; for (let j = i + 1; j < n && !"rftoa".includes(pat.bass[j % pat.bass.length]); j++) len += stepQ;
    const root = c.bass ?? c.root, third = c.type.iv.includes(3) && !c.type.iv.includes(4) ? 3 : 4;
    const nextC = b.next ? PC(b.next) : null;
    const base = 28 + ((root - 4 + 12) % 12); // de Mi1 a Re#2
    const p = ch === "r" ? base : ch === "f" ? base + 7 : ch === "o" ? base + 12 : ch === "t" ? base + third
      : nextC ? 28 + (((nextC.bass ?? nextC.root) - 4 + 12) % 12) - 1 : base + 7;
    out.push({ t: i * stepQ, inst: "bass", len: Math.min(len, quarters - i * stepQ), vel: strong(i) ? 1 : 0.8, midi: [p] });
  }
  // Acompañamiento
  for (let i = 0; i < n; i++) {
    const how = pat.comp[i % pat.comp.length]; if (!"xdum".includes(how)) continue;
    const name = chordAt(i * stepQ); const c = name ? PC(name) : null;
    if (!c) continue;
    const notes = keysVoicing(c.root, c.type, style.comp === "piano" ? 4 : 5, style.comp === "piano" ? 4 : 3);
    // Abajo suena todo; arriba, solo las cuerdas agudas y más suave; apagado, corto y seco.
    out.push({ t: i * stepQ, inst: "comp", len: how === "m" ? 0.08 : Math.min(pat.compLen ?? stepQ, quarters - i * stepQ), vel: how === "u" ? 0.62 : how === "m" ? 0.7 : strong(i) || how === "d" ? 0.9 : 0.75, midi: how === "u" ? notes.slice(-3) : notes });
  }
  return out.sort((a, z) => a.t - z.t);
}

/** Lo que toca un percusionista, para su pista. */
export function percPart(hits: Hit[], who: Player): { s: number; e: number; notes: ClipNote[] }[] {
  const by = new Map<number, { s: number; e: number; notes: ClipNote[] }>();
  for (const h of hits) if (h.inst === "perc" && h.who === who) { const s = Math.round(h.t * 960), ev = by.get(s) ?? { s, e: s + 240, notes: [] }; ev.notes.push({ drum: h.gm, fx: h.vel < 0.55 ? ["ghost"] : h.vel > 0.95 && h.t > 0 ? ["accent"] : [] }); by.set(s, ev); }
  return [...by.values()].sort((a, b) => a.s - b.s);
}
/** Notas de una parte (batería, bajo o acompañamiento) para la partitura, en eventos de ticks (960 por negra). */
export function toPart(hits: Hit[], which: "drums" | "bass" | "comp", offsetQ = 0): { s: number; e: number; notes: ClipNote[] }[] {
  const sel = hits.filter((h) => (which === "drums" ? h.inst !== "bass" && h.inst !== "comp" && h.inst !== "perc" : h.inst === which));
  const byT = new Map<number, { s: number; e: number; notes: ClipNote[] }>();
  for (const h of sel) {
    const s = Math.round((h.t + offsetQ) * 960), e = Math.round((h.t + offsetQ + (which === "drums" ? Math.min(h.len, 0.5) : h.len)) * 960);
    const ev = byT.get(s) ?? { s, e, notes: [] };
    if (which === "drums") { const d = GM[h.inst as keyof typeof GM]; if (!ev.notes.some((n) => n.drum === d)) ev.notes.push({ drum: d, fx: [] }); }
    else for (const m of h.midi ?? []) if (!ev.notes.some((n) => n.pitch === m)) ev.notes.push({ pitch: m, fx: [] });
    ev.e = Math.max(ev.e, e);
    byT.set(s, ev);
  }
  return [...byT.values()].sort((a, b) => a.s - b.s);
}

/** Compases en orden de la hoja (playOrder) → entrada de la banda: papel de la sección, primero y último de cada una. */
export function barsFromOrder(seq: { si: number; meter: string; groups?: number[]; chords: { at: number; name: string }[]; rest?: boolean }[], sectionName: (si: number) => string): BarIn[] {
  let carry = "";
  return seq.map((p, k) => {
    const prev = seq[k - 1], next = seq[k + 1];
    const chords = p.chords.length ? p.chords.map((c) => ({ at: c.at, name: c.name })) : carry ? [{ at: 0, name: carry }] : [];
    if (chords.length) carry = chords[chords.length - 1].name;
    return {
      meter: p.meter, groups: p.groups, index: k, chords: p.rest ? [] : chords, role: roleOf(sectionName(p.si)),
      first: !prev || prev.si !== p.si, last: !!next && next.si !== p.si, next: next?.chords[0]?.name ?? (next ? carry : undefined),
    };
  });
}
