// Lo que hace la mano mientras una nota suena: estirar la cuerda, vibrar, deslizar, apenas tocarla, pegarle con la derecha.
// Y cuándo empieza a moverse hacia lo que sigue. Puro: se prueba sin pantalla.
import type * as at from "@coderline/alphatab";
export interface Gesto { /** estiramiento en tonos según avanza la nota: [0–1, tonos] */ bend?: [number, number][]; /** 1 discreto, 2 amplio */ vib?: 1 | 2; /** traste al que se desliza */ slide?: number; /** traste del que viene deslizando */ from?: number; dead?: boolean; pm?: boolean; tap?: boolean; /** la nota siguiente es ligada */ leg?: "h" | "p" }
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), smooth = (k: number) => { const x = clamp(k, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Lee los efectos escritos de una nota. */
export function gestoDe(n: at.model.Note): Gesto | undefined {
  const g: Gesto = {}, b = n.beat;
  // Los bends de alphaTab van en cuartos de tono y su avance de 0 a 60.
  if (n.hasBend && n.bendPoints?.length) g.bend = n.bendPoints.map((p) => [p.offset / 60, p.value / 4]);
  const v = Math.max(n.vibrato as number, b?.vibrato as number || 0); if (v) g.vib = v > 1 ? 2 : 1;
  // 1 y 2: hasta la nota que sigue; 3 y 5: sale hacia abajo o hacia arriba sin destino.
  const so = n.slideOutType as number; if ((so === 1 || so === 2) && n.slideTarget && n.slideTarget.fret !== n.fret) g.slide = n.slideTarget.fret; else if (so === 3) g.slide = Math.min(24, n.fret + 4); else if (so === 4) g.slide = Math.max(1, n.fret - 4);
  const si = n.slideInType as number; if (si === 1) g.from = Math.max(1, n.fret - 2); else if (si === 2) g.from = n.fret + 2;
  if (n.isDead) g.dead = true; if (n.isPalmMute) g.pm = true; if (b?.tap) g.tap = true; if (n.isHammerPullOrigin && n.hammerPullDestination) g.leg = n.hammerPullDestination.fret > n.fret ? "h" : "p";
  return Object.keys(g).length ? g : undefined;
}
/** Tonos que lleva estirada la cuerda cuando va la fracción `k` de la nota. */
export function bendAt(p: [number, number][], k: number): number { if (!p.length) return 0; if (k <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (k <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return b > a ? x + (y - x) * smooth((k - a) / (b - a)) : y; } return p[p.length - 1][1]; }
/** Vibrato: entra poco a poco y va siempre hacia el mismo lado, como al tocar. En tonos. */
export const vibAt = (ms: number, depth: 1 | 2) => smooth((ms - 90) / 260) * (depth === 2 ? 0.55 : 0.28) * (0.5 - 0.5 * Math.cos((ms / 1000) * Math.PI * 2 * (depth === 2 ? 4.8 : 5.6)));
/** Avance de un deslizamiento que sale de la nota: espera, y corre al final. */
export const slideAt = (k: number) => smooth((k - 0.5) / 0.46);
/** Con cuánta anticipación (ms) sale la mano hacia el golpe siguiente. */
export const adelanto = (gap: number, far: number) => Math.min(gap * 0.5, clamp(80 + far * 28, 80, 240));
/** Curva de un movimiento humano: arranca y frena suave. */
export const suave = smooth;
/** Cuánto se aparta la cuerda en el punto `x` si el dedo la lleva a (dy, dz) en `xf`: recta a cada lado del dedo. */
export const quiebre = (x: number, xf: number, L: number) => (xf <= 0 ? 0 : x <= xf ? Math.max(0, x / xf) : Math.max(0, (L - x) / Math.max(1e-3, L - xf)));
/** Cuánto de la vibración se ve en `x`: nada en los extremos, todo en medio de lo que suena. */
export const vientre = (x: number, xf: number, L: number) => (x <= xf || x >= L ? 0 : Math.sin((Math.PI * (x - xf)) / (L - xf)));
