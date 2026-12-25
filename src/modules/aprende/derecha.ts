// La otra mano: con qué se toca cada golpe (púa, dedos o rasgueo). Manda lo escrito; lo demás sigue la costumbre:
// púa alternada sobre la rejilla, pulgar en los bordones, índice-medio-anular en las agudas y sin repetir dedo.
export type Style = "auto" | "pua" | "dedos";
export type Rh = "p" | "i" | "m" | "a";
/** Un golpe. `pick` 1 = arriba, 2 = abajo (como en alphaTab); `brush` 1–4 = rasgueo escrito; `rf` = dedo escrito por cuerda (0 pulgar … 3 anular). */
export interface RightEvent { /** cuerdas que suenan (1 = la más grave) */ strings: number[]; /** tick desde el inicio de su compás */ tick: number; dur: number; pick?: number; brush?: number; rf?: (number | undefined)[]; held?: boolean }
export interface RightHit { how: "pua" | "dedos" | "rasgueo" | "nada"; down: boolean; /** dedo de cada cuerda, en el orden de `strings` */ fingers: Rh[]; text: string }
const NAME: Record<Rh, string> = { p: "pulgar", i: "índice", m: "medio", a: "anular" }, RF: Rh[] = ["p", "i", "m", "a", "a"];

/** Estilo de costumbre según el modelo. */
export const styleFor = (kind: string): "pua" | "dedos" => (/^(classical|ukulele|guitarron|bass|vihuela|charango|banjo)$/.test(kind) ? "dedos" : "pua");
export function planRight(evs: RightEvent[], strings: number, style: "pua" | "dedos"): RightHit[] {
  const bass = strings <= 5 && strings >= 4, thumb = Math.max(1, Math.floor(strings / 2)); let last: Rh = "m", lastS = 0, lastT = -Infinity, abs = 0, prev = 0;
  return evs.map((e) => {
    if (e.tick <= prev) abs += 3840; prev = e.tick; const now = abs + e.tick;
    if (!e.strings.length || e.held) return { how: "nada", down: true, fingers: [], text: "" };
    const s = e.strings, n = s.length, grid = e.dur <= 240 ? 240 : e.dur <= 320 && e.dur % 160 === 0 ? 160 : 480, down = e.pick ? e.pick === 2 : e.brush ? e.brush === 2 || e.brush === 4 : Math.round(e.tick / grid) % 2 === 0, dirT = down ? "hacia abajo ⊓" : "hacia arriba ∨";
    const written = e.rf?.some((x) => x !== undefined && x >= 0);
    if (!written && (e.brush || n >= 5 || (style === "pua" && n >= 3))) return { how: "rasgueo", down, fingers: [], text: `rasgueo ${dirT}` };
    if (!written && (style === "pua" || e.pick)) return { how: "pua", down, fingers: [], text: `púa ${dirT}` };
    let f: Rh[];
    const order = s.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    if (n === 1) { const low = !bass && s[0] <= thumb; let r: Rh = low ? "p" : last === "i" ? "m" : "i"; if (!bass && !low && s[0] === strings && (lastS === strings - 1 || lastS === strings - 2) && now - lastT <= 960) r = "a"; if (r === last && r !== "p") r = r === "i" ? "m" : "i"; f = [r]; }
    else { f = new Array(n); const hi = (["i", "m", "a"] as Rh[]), withP = n > 3 || order[0][0] <= thumb || bass; order.forEach(([, i], k) => { f[i] = withP ? (k ? hi[Math.min(2, k - 1 + (n === 2 && order[1][0] === strings ? 1 : 0))] : "p") : hi[k]; }); }
    if (e.rf) f = f.map((x, i) => (e.rf![i] !== undefined && e.rf![i]! >= 0 ? RF[e.rf![i]!] : x));
    last = f[f.length - 1]; lastS = Math.max(...s); lastT = now;
    return { how: "dedos", down, fingers: f, text: [...new Set(order.map(([, i]) => NAME[f[i]]))].join(", ") };
  });
}
