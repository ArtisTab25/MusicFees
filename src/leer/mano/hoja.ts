// Una hoja de pentagramas escrita a mano → renglones de compases. Todo en el equipo.
import type { Gray } from "../imagen";
import { armar, costumbre, cuadrar, type Compas, type Ficha } from "./armado";
import { compases } from "./compases";
import { leerHoja } from "./lexico";
import { enderezar, pentagramas, sinLineas } from "./pentagrama";
import { rasgos, signos, type Red } from "./red";
import { altoLetra, tira, type Tira } from "./tira";
import type { Memoria } from "./aprende";

export interface RenglonMano { /** el renglón enderezado, para enseñarlo */ img: Gray; tira: Tira; fichas: Ficha[]; bars: Compas[] }
export interface HojaMano { /** la parte de arriba, con el título */ cabeza: Gray | null; renglones: RenglonMano[] }
/** ¿Trae pentagramas? Barato: se pregunta antes de intentar leer letra. */
export const tienePentagramas = (g: Gray) => pentagramas(g).length;
const pausa = () => new Promise<void>((r) => setTimeout(r));
export async function leerMano(g: Gray, red: Red, mem?: Memoria | null, avisa?: (n: number, de: number) => void): Promise<HojaMano> {
  const st = pentagramas(g), en = st.map((s) => enderezar(g, s)), rs = en.map((r) => sinLineas(r)), H = altoLetra(rs), l: { tira: Tira; P: Float32Array; n: number; paso: number }[] = [];
  for (const [i, r] of rs.entries()) { avisa?.(i + 1, rs.length); await pausa(); const t = tira(r, sinLineas(en[i], 1), H), f = rasgos(red, t); l.push({ tira: t, P: mem ? mem(f, signos(f, red.F, red.fin)) : signos(f, red.F, red.fin), n: f.n, paso: 4 * t.k }); }
  const fs = leerHoja(l), cs = rs.map(compases), extra = costumbre(cs.map((c, i) => ({ c, fs: fs[i] }))), bars = cs.map((c, i) => armar(c, fs[i], rs[i].w, extra));
  // Los renglones sin escribir del papel pautado no cuentan.
  const keep = bars.map((b, i) => b.some((x) => x.items.length || x.igual) || fs[i].some((f) => f.k === "texto")), used = bars.filter((_, i) => keep[i]); cuadrar(used);
  const y0 = st.length ? Math.round(Math.min(...st[0].ys) - st[0].gap * 5.5) : 0, cab = y0 > 30 ? { w: g.w, h: y0, d: g.d.slice(0, y0 * g.w) } : null;
  return { cabeza: cab, renglones: rs.map((_, i) => ({ img: en[i], tira: l[i].tira, fichas: fs[i], bars: bars[i] })).filter((_, i) => keep[i]) };
}
