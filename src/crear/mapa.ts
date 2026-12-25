// Mapa de acordes: el círculo de quintas con los acordes de tu tono encendidos y, más fuerte, los que siguen bien.
import { chordName } from "../compose/harmonize";
import { nextChord, romanToChord } from "../compose/taller";
import { parseChord } from "../modules/escenario/chart";
import { relOf, romanOf, type Key } from "../ideas/armonia";

const mod = (x: number) => ((x % 12) + 12) % 12;
export interface Spot { name: string; roman: string; /** dónde va en el círculo: 0–11 en quintas desde la tónica */ i: number; ring: "mayor" | "menor" | "dis"; /** 0 fuera del tono · 1 del tono · 2 sigue, poco usado o sorpresa · 3 lo más natural */ glow: 0 | 1 | 2 | 3; why: string }
/** Los que siguen bien, del más natural al más atrevido. Sin acorde anterior, la casa. */
export const follow = (key: Key, prev: string | null) => (prev ? nextChord(prev, key) : [{ name: romanToChord(key.minor ? "i" : "I", key)!.name, level: "común" as const, why: "empieza en casa" }]);
/** Los 25 acordes del mapa: mayores afuera, menores adentro y el disminuido del tono al centro. La tónica queda arriba. */
export function chordMap(key: Key, prev: string | null): Spot[] {
  const home = key.minor ? mod(key.pc + 3) : key.pc, diat = new Set((key.minor ? ["i", "bIII", "iv", "v", "bVI", "bVII"] : ["I", "ii", "iii", "IV", "V", "vi"]).map((r) => romanToChord(r, key)?.name)), out: Spot[] = [];
  const next = follow(key, prev), same = (a: string, b: string) => { const x = parseChord(a), y = parseChord(b), q = (t: { iv: number[] }) => (t.iv.includes(3) && !t.iv.includes(4) ? (t.iv.includes(6) && !t.iv.includes(7) ? "d" : "m") : "M"); return !!x && !!y && x.root === y.root && q(x.type) === q(y.type); };
  const add = (pc: number, q: "" | "m" | "dim", i: number, ring: Spot["ring"]) => { const name = chordName(pc, q, key), mine = diat.has(name), n = next.find((x) => same(x.name, name) && !(mine && prev && x.name !== name && same(prev, name))), r = relOf(name, key); out.push({ name: mine ? name : n?.name ?? name, roman: r ? romanOf(r) : "", i, ring, glow: n ? (n.level === "común" ? 3 : 2) : mine || ring === "dis" ? 1 : 0, why: n?.why ?? (mine ? "es de tu tono" : ring === "dis" ? "tensión que pide volver a casa" : "prestado: úsalo con intención") }); };
  for (let i = 0; i < 12; i++) { const pc = mod(home + i * 7); add(pc, "", i, "mayor"); add(mod(pc + 9), "m", i, "menor"); }
  add(mod(home + 11), "dim", 0, "dis"); return out;
}
/** Punto del círculo en un dibujo de 0 a 100. */
export const place = (s: Pick<Spot, "i" | "ring">): { x: number; y: number } => { if (s.ring === "dis") return { x: 50, y: 50 }; const a = (s.i / 12) * Math.PI * 2 - Math.PI / 2, r = s.ring === "mayor" ? 42 : 25; return { x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r }; };
