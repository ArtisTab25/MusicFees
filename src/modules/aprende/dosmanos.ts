// Qué mano toca cada nota en un teclado. Se decide para que cada mano quede cómoda: si un acorde abre demasiado una sola,
// lo grave pasa a la izquierda. Se miran todos los golpes en orden (varias hipótesis a la vez) para no brincar de mano sin motivo.
import { fingerKeys, type KeyFingered, type KeyNote } from "./fingers";

export interface PNote { midi: number; /** mano escrita (dos pentagramas); sin ella, se decide */ staff?: "R" | "L"; /** dedo que puso el músico (1–5): esa nota no cambia de mano */ want?: number; /** segundos o ticks que dura */ dur?: number }
/** Lo que alcanza una mano sin forzar (octava) y lo más que se dibuja con una sola (novena), en semitonos. */
export const EASY = 12, MOST = 14;
const mid = (l: number[]) => (l[0] + l[l.length - 1]) / 2;
type Held = { midi: number; end: number };
interface Hyp { cost: number; R: number; L: number; hr: Held[]; hl: Held[]; prev: Hyp | null; split: ("R" | "L")[] }

/** Costo de poner esas notas (de grave a aguda) en una mano. */
export function handCost(l: number[], most = MOST): number {
  if (!l.length) return 0; const s = l[l.length - 1] - l[0], top = Math.min(EASY, most); let c = s <= 9 ? 0 : (s - 9) * 0.25; if (s > top) c += 3 + (s - top) * 2; if (s > most) c += 8; if (l.length > 5) c += 8 * (l.length - 5);
  // Llena y abierta a la vez: cinco notas en octava ya cansan; un hueco grande entre dedos vecinos, también.
  if (l.length === 5 && s > 12) c += 2; for (let i = 1; i < l.length; i++) { const g = l[i] - l[i - 1]; if (l.length > 2 && g > (i === 1 || i === l.length - 1 ? 9 : 6)) c += 1.2; } return c;
}
/** La mano de cada nota. `most`: lo más que abre tu mano, si la mediste. */
export function whichHand(groups: { t: number; notes: PNote[] }[], most = MOST): ("R" | "L")[][] {
  let beam: Hyp[] = [{ cost: 0, R: 72, L: 48, hr: [], hl: [], prev: null, split: [] }]; const none = new Map<string, Hyp>();
  for (const { t, notes } of groups) {
    const ix = notes.map((_, i) => i).sort((a, b) => notes[a].midi - notes[b].midi), n = ix.length, fixed = notes.map((x) => (x.want ? x.staff ?? (x.midi >= 60 ? "R" : "L") : null)), tries: ("R" | "L")[][] = [];
    for (let k = 0; k <= n; k++) { const s: ("R" | "L")[] = new Array(n); ix.forEach((i, j) => { s[i] = j < k ? "L" : "R"; }); if (s.every((h, i) => !fixed[i] || fixed[i] === h)) tries.push(s); }
    if (!tries.length || notes.some((x) => x.staff)) tries.push(notes.map((x, i) => fixed[i] ?? x.staff ?? (x.midi >= 60 ? "R" : "L")));
    none.clear();
    for (const h of beam) for (const s of tries) {
      const pick = (w: "R" | "L") => ix.filter((i) => s[i] === w).map((i) => notes[i].midi), r = pick("R"), l = pick("L"), hr = h.hr.filter((x) => x.end > t + 1e-6 && !notes.some((q) => q.midi === x.midi)), hl = h.hl.filter((x) => x.end > t + 1e-6 && !notes.some((q) => q.midi === x.midi));
      const full = (a: number[], b: Held[]) => [...a, ...b.map((x) => x.midi)].sort((x, y) => x - y); let c = h.cost + handCost(r, most) + handCost(l, most);
      // Lo que esa mano sigue sosteniendo también la abre, pero se puede soltar y dejar al pedal: pesa menos.
      if (r.length && hr.length) c += Math.min(2, 0.4 * (handCost(full(r, hr), most) - handCost(r, most))); if (l.length && hl.length) c += Math.min(2, 0.4 * (handCost(full(l, hl), most) - handCost(l, most)));
      notes.forEach((q, i) => { if (q.staff) { if (q.staff !== s[i]) c += 2.2; return; } if (s[i] === "R" ? q.midi < 60 : q.midi >= 60) c += 0.35 + Math.abs(q.midi - 60) * 0.07; });
      if (r.length) c += Math.abs(mid(r) - h.R) * 0.05; if (l.length) c += Math.abs(mid(l) - h.L) * 0.05;
      // Una melodía no cambia de mano porque sí: la que entra sola, sin haber tocado en el golpe anterior, paga.
      if (h.prev && !!r.length !== !!l.length) { const me = r.length ? "R" : "L"; if (!h.split.includes(me)) c += 1.6; }
      const nh: Hyp = { cost: c, R: r.length ? mid(r) : h.R, L: l.length ? mid(l) : h.L, hr: [...hr, ...ix.filter((i) => s[i] === "R" && notes[i].dur).map((i) => ({ midi: notes[i].midi, end: t + notes[i].dur! }))], hl: [...hl, ...ix.filter((i) => s[i] === "L" && notes[i].dur).map((i) => ({ midi: notes[i].midi, end: t + notes[i].dur! }))], prev: h, split: s };
      const id = `${nh.R}|${nh.L}|${r.length ? 1 : 0}${l.length ? 1 : 0}`, had = none.get(id); if (!had || had.cost > c) none.set(id, nh);
    }
    beam = [...none.values()].sort((a, b) => a.cost - b.cost).slice(0, 14);
  }
  const out: ("R" | "L")[][] = []; for (let h: Hyp | null = beam[0]; h?.prev; h = h.prev) out.unshift(h.split); return out;
}
/** Manos y dedos de una serie de golpes. Lo que ni con las dos manos se alcanza queda sin dedo (0). */
export function pianoHands(groups: { t: number; notes: PNote[] }[], most = MOST): KeyFingered[][] {
  const w = whichHand(groups, most); return fingerKeys(groups.map((g, i) => g.notes.map((x, j): KeyNote => ({ midi: x.midi, hand: w[i][j], ...(x.want ? { want: x.want } : {}) })).filter((x, j, a) => a.findIndex((y) => y.midi === x.midi && y.hand === x.hand) === j)), most).map((l, i) => groups[i].notes.map((x, j) => l.find((q) => q.midi === x.midi && q.hand === w[i][j])!));
}
export const asGroups = (evs: number[][]) => evs.map((e, t) => ({ t, notes: e.map((midi) => ({ midi })) }));
