// Percusionista virtual (función 39): congas, bongó, timbales, güiro, maracas y claves que siguen el género, la clave,
// la sección y la agrupación del compás. Solo el patrón; el sonido lo pone el banco o band/synth.
export type Player = "congas" | "bongo" | "timbales" | "guiro" | "maracas" | "claves" | "cencerro" | "pandero";
export const PLAYERS: [Player, string][] = [["congas", "Congas"], ["bongo", "Bongó"], ["timbales", "Timbales"], ["guiro", "Güiro"], ["maracas", "Maracas"], ["claves", "Claves"], ["cencerro", "Cencerro"], ["pandero", "Pandero"]];
/** Con qué percusiones suele ir cada estilo de la banda. */
export const DEFAULT_PLAYERS: Record<string, Player[]> = { cumbia: ["congas", "guiro", "cencerro"], bolero: ["bongo", "maracas", "congas"], salsa: ["congas", "bongo", "timbales", "claves"], bossa: ["claves", "maracas"], funk: ["congas", "cencerro"], reggae: ["bongo"], balada: ["pandero"], pop: ["pandero"], rock: ["pandero"], norteno: ["pandero"], blues: ["pandero"], vals: ["pandero"] };
export interface PHit { t: number; gm: number; vel: number; len: number }
export type ClaveKind = "son" | "rumba" | "bossa";
/** Golpes de la clave en corcheas (0–7) de cada lado. */
export const CLAVE: Record<ClaveKind, { three: number[]; two: number[] }> = { son: { three: [0, 3, 6], two: [2, 4] }, rumba: { three: [0, 3, 7], two: [2, 4] }, bossa: { three: [0, 3, 6], two: [2, 5] } };

const G = { openC: 63, muteC: 62, tumba: 64, bHi: 60, bLo: 61, tHi: 65, tLo: 66, bell: 56, gS: 73, gL: 74, mar: 70, cla: 75, pan: 54, rim: 37 };
// 16 pasos de semicorchea por compás de 4/4. X fuerte, x normal, o suave.
type Lane = [number, string];
const four = (p: Player, style: string, chorus: boolean, three: boolean): Lane[] => {
  switch (p) {
    case "congas": return style === "cumbia" ? [[G.muteC, "x...o...x...o..."], [G.openC, "..x...x...x...x."]] : style === "bolero" ? [[G.muteC, "x...x...x...o..."], [G.openC, "............X.x."]]
      : [[G.muteC, "o.o.X.o.o.o....."], [G.openC, "............x.x."], ...(three || chorus ? [[G.tumba, "......x........."] as Lane] : [])];
    case "bongo": return [[G.bHi, "X.o.x.o.X.o.o.o."], [G.bLo, "............X..."]];
    // Cáscara en la estrofa; en el coro, la campana.
    case "timbales": return chorus ? [[G.bell, three ? "X...x.x.x...x.x." : "X...x.x.x.x.x..."], [G.tLo, "............x..."]] : [[G.rim, three ? "X...x...x.x...x." : "X...x.x...x...x."], [G.tLo, "............o..."]];
    case "guiro": return style === "cumbia" ? [[G.gL, "X.......X......."], [G.gS, "....x.x.....x.x."]] : [[G.gL, "X.......X......."], [G.gS, "....x.o.....x.o."]];
    case "maracas": return [[G.mar, "x.o.x.o.x.o.x.o."]];
    case "cencerro": return [[G.bell, chorus ? "X...x...X...x..." : "X.......x......."]];
    case "pandero": return [[G.pan, chorus ? "x.o.X.o.x.o.X.o." : "....X.......X..."]];
    case "claves": return [];
  }
};
export interface PercBar { meter: string; groups: number[]; chorus: boolean; index: number; fill: boolean; clave: ClaveKind; /** el lado de tres cae en los compases pares (3-2) */ threeFirst: boolean; style: string }
export function percHits(p: Player, b: PercBar): PHit[] {
  const [num, den] = b.meter.split("/").map(Number), Q = (num * 4) / den, out: PHit[] = [], three = (b.index % 2 === 0) === b.threeFirst;
  const V: Record<string, number> = { X: 1, x: 0.78, o: 0.45 };
  if (num === 4 && den === 4) {
    if (p === "claves") for (const k of CLAVE[b.clave][three ? "three" : "two"]) out.push({ t: k / 2, gm: G.cla, vel: 1, len: 0.25 });
    for (const [gm, s] of four(p, b.style, b.chorus, three)) for (let i = 0; i < 16; i++) if (V[s[i]] && !(b.fill && i >= 12 && ["congas", "bongo", "timbales"].includes(p))) out.push({ t: i / 4, gm, vel: V[s[i]], len: 0.25 });
  } else {
    // Cualquier otro compás: el grave marca donde empieza cada grupo y lo demás lo completa.
    let q = 0; const starts = b.groups.map((g) => { const at = q; q += (g * 4) / den; return at; }), at = (t: number) => starts.some((s) => Math.abs(s - t) < 1e-6);
    const low = { congas: G.tumba, bongo: G.bLo, timbales: G.tLo, guiro: G.gL, maracas: G.mar, claves: G.cla, cencerro: G.bell, pandero: G.pan }[p], hi = { congas: G.openC, bongo: G.bHi, timbales: G.rim, guiro: G.gS, maracas: G.mar, claves: 0, cencerro: 0, pandero: G.pan }[p];
    for (let t = 0; t < Q - 1e-6; t += 0.5) { const s = at(t), last = starts.length > 1 && t >= starts[starts.length - 1]; if (s) out.push({ t, gm: p === "congas" && t === 0 ? G.muteC : low, vel: t ? 0.8 : 1, len: 0.25 }); else if (hi && (p !== "congas" || last || b.chorus)) out.push({ t, gm: hi, vel: 0.5, len: 0.25 }); }
  }
  if (b.fill && ["congas", "bongo", "timbales"].includes(p)) { const f = p === "congas" ? [G.openC, G.openC, G.tumba, G.tumba] : p === "bongo" ? [G.bHi, G.bHi, G.bHi, G.bLo] : [G.tHi, G.tHi, G.tLo, G.tLo], a = Math.max(0, Q - 1); for (let i = out.length - 1; i >= 0; i--) if (out[i].t >= a - 1e-6) out.splice(i, 1); f.forEach((gm, i) => out.push({ t: a + i / 4, gm, vel: 0.65 + i * 0.1, len: 0.25 })); }
  return out.sort((x, y) => x.t - y.t || x.gm - y.gm);
}

// ---------------------------------------------------------------- guía de clave (función 40)
export interface ClaveGuess { kind: ClaveKind; threeFirst: boolean; /** 0–1: qué tan claro es */ conf: number; /** compases cuyo ritmo va con el otro lado */ cross: number[]; bars: number }
/** `bars[b]`: ataques del compás en negras con su peso. Solo cuenta 4/4 (la clave dura dos compases). */
export function findClave(bars: ({ t: number; w: number }[] | null)[], fix: { kind?: ClaveKind; threeFirst?: boolean } = {}): ClaveGuess | null {
  const use = bars.map((b) => (b && b.length ? b : null)), n = use.filter(Boolean).length; if (n < 2) return null;
  // Acuerdo de un compás con un lado: ataques sobre sus golpes menos los que lo contradicen (el centro del otro lado).
  const side = (b: { t: number; w: number }[], hit: number[], other: number[]) => { let s = 0, W = 0; for (const x of b) { const k = Math.round(x.t * 2); if (Math.abs(x.t * 2 - k) > 0.2) continue; W += x.w; s += hit.includes(k) ? x.w : other.includes(k) ? -x.w * 0.8 : 0; } const miss = hit.filter((k) => !b.some((x) => Math.abs(x.t * 2 - k) < 0.2)).length; return W ? s / W - miss * 0.12 : 0; };
  let best: ClaveGuess | null = null, bs = -Infinity, second = -Infinity;
  for (const kind of fix.kind ? [fix.kind] : (["son", "rumba"] as ClaveKind[])) for (const threeFirst of fix.threeFirst != null ? [fix.threeFirst] : [true, false]) {
    const c = CLAVE[kind]; let s = 0; const cross: number[] = [];
    use.forEach((b, i) => { if (!b) return; const three = (i % 2 === 0) === threeFirst, a = side(b, three ? c.three : c.two, three ? c.two : c.three), z = side(b, three ? c.two : c.three, three ? c.three : c.two); s += a - z; if (z - a > 0.35) cross.push(i); });
    s = s / n - (kind === "rumba" ? 0.03 : 0);
    if (s > bs) { if (best && best.threeFirst !== threeFirst) second = Math.max(second, bs); bs = s; best = { kind, threeFirst, conf: 0, cross, bars: n }; } else if (best && best.threeFirst !== threeFirst) second = Math.max(second, s);
  }
  if (best) best.conf = Math.max(0, Math.min(1, bs / 0.8));
  return best;
}
