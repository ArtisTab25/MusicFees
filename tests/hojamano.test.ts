// 4.8: hojas de pentagrama escritas a mano. Todo dibujado aquí; ninguna hoja real.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import type { Gray } from "../src/leer/imagen"; import { alturaEn, enderezar, pentagramas, sinLineas } from "../src/leer/mano/pentagrama"; import { compases } from "../src/leer/mano/compases";
import { armar, costumbre, cuadrar, elegir, escribe, type Compas, type Ficha } from "../src/leer/mano/armado"; import { abrirRed, NC, rasgos, signos, SIGNOS } from "../src/leer/mano/red"; import { leerHoja } from "../src/leer/mano/lexico"; import { alinear, aSignos, ejemplos, recuerda, respuesta } from "../src/leer/mano/aprende";
import { build, deMano } from "../src/leer/cancion"; import { parseChart } from "../src/modules/escenario/chart";

const G = 15, curva = (x: number) => 14 * Math.sin(x / 260) + x * 0.012;
/** Papel pautado curvo con barras: `b` = [x, tipo]. */
function papel(rows: [number, "|" | "[" | "]"][][]): Gray {
  const w = 1100, h = 160 + rows.length * 150, d = new Uint8Array(w * h).fill(250), dot = (x: number, y: number, r: number) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = Math.round(x + i), v = Math.round(y + j); if (u >= 0 && v >= 0 && u < w && v < h) d[v * w + u] = 20; } };
  rows.forEach((l, k) => { const y0 = 120 + k * 150; for (let x = 60; x < 1040; x++) for (let n = 0; n < 5; n++) { const y = Math.round(y0 + n * G + curva(x)); d[y * w + x] = 30; d[(y + 1) * w + x] = 90; }
    for (const [x, t] of l) { const raya = (u: number) => { for (let y = 0; y <= 4 * G; y++) dot(u, y0 + y + curva(u), 1); }; raya(x); if (t !== "|") { raya(x + 11); const u = t === "[" ? x + 24 : x - 13; for (const s of [1.5, 2.5]) dot(u, y0 + s * G + curva(u), 2); } } });
  return { w, h, d };
}
test("pentagramas en papel curvo: los halla, los endereza y borra las líneas sin borrar las barras", () => {
  const g = papel([[[200, "["], [420, "|"], [640, "|"], [900, "]"]], [[300, "|"], [600, "|"], [1000, "|"]], []]), st = pentagramas(g); assert.equal(st.length, 3); assert.ok(Math.abs(st[0].gap - G) < 1); for (const x of [150, 500, 950]) assert.ok(Math.abs(alturaEn(st[0], x) - (120 + curva(x))) < 5, `altura en ${x}`);
  const b = compases(sinLineas(enderezar(g, st[0]))).barras.filter((q) => q.p > 0.7); assert.equal(b.length, 4); assert.ok(b[0].abre && !b[0].cierra && b[3].cierra && !b[3].abre && !b[1].doble); assert.equal(compases(sinLineas(enderezar(g, st[1]))).barras.filter((q) => q.p > 0.7).length, 3); assert.equal(compases(sinLineas(enderezar(g, st[2]))).barras.length, 0);
  assert.equal(pentagramas({ w: 400, h: 300, d: new Uint8Array(120000).fill(250) }).length, 0);
});
const f = (s: string, x: number, p = 0.99): Ficha => ({ s, k: s === "%" ? "igual" : /^x\d/.test(s) ? "veces" : s.startsWith("@") ? "marca" : s ? "acorde" : "texto", x0: x - 15, x1: x + 15, p }), barra = (x: number, o = {}) => ({ x, x0: x - 2, x1: x + 2, doble: false, abre: false, cierra: false, p: 0.95, ...o });
test("armar: acordes en su compás, repeticiones con veces, casillas, espera y marcas", () => {
  const c = { barras: [barra(100, { doble: true, abre: true, p: 1.2 }), barra(300), barra(500), barra(700, { doble: true, cierra: true, p: 1.2 }), barra(900)], casillas: [{ x0: 520, x1: 700 }, { x0: 710, x1: 900 }], esperas: [] }, l = armar(c, [f("@segno", 60), f("Fm", 160), f("C7", 350), f("%", 560), f("x4", 660), f("F", 760, 0.4)], 950);
  assert.equal(escribe(l), "||: @segno Fm | C7 | 1. % :|| x4 2. F |"); assert.ok(l[3].p < 0.5 && l[0].p > 0.9); assert.deepEqual(parseChart(escribe(l)).errors, []);
  // Una plica debajo de un acorde no es barra, aunque cruce el pentagrama.
  assert.equal(elegir([barra(200), barra(262, { p: 0.72 }), barra(400)], [f("G", 260), f("D", 460)]).length, 2);
  const z: Compas[][] = [[{ items: ["A"], marcas: [], p: 1, x0: 0, x1: 1, abre: true }, { items: ["D"], marcas: [], p: 1, x0: 0, x1: 1 }], [{ items: ["G"], marcas: [], p: 1, x0: 0, x1: 1, abre: true, cierra: 2 }]]; cuadrar(z); assert.equal(z[0][1].cierra, 2);
  assert.equal(costumbre([{ c, fs: [f("G", 200), f("D", 400), f("A", 600), f("E", 800)] }]), 0.18);
});
/** Probabilidades de mentira: cada signo en su paso, con otro parecido detrás. */
const probas = (l: [string, number, string?][], n: number) => { const P = new Float32Array(n * NC); for (let t = 0; t < n; t++) P[t * NC] = 1; for (const [s, t, alt] of l) { const c = SIGNOS.indexOf(s), q = t * NC; P[q] = 0.05; P[q + c] = alt ? 0.5 : 0.95; if (alt) P[q + SIGNOS.indexOf(alt)] = 0.45; } return P; };
test("léxico: solo acordes que existen, y pesan los que ya salieron en la hoja", () => {
  const a = probas([["D", 5], ["m", 9], ["%", 20], ["G", 30], ["7", 34], ["x", 45], ["3", 48]], 60), b = probas([["D", 5], ["m", 9], ["G", 20], ["7", 24], ["D", 40], ["m", 44]], 60), c = probas([["B", 5, "G"], ["7", 9], ["T", 30]], 60), r = leerHoja([a, b, b, c].map((P) => ({ P, n: 60, paso: 4 })));
  assert.deepEqual(r[0].map((x) => x.s), ["Dm", "%", "G7", "x3"]); assert.equal(r[3][0].s, "G7"); assert.ok(r[3][0].p < 0.72); assert.equal(r[3][1].k, "texto"); assert.ok(r[0][0].x0 < 24 && r[0][0].x1 > 36);
});
test("aprende: la respuesta sale de lo corregido y lo parecido cambia la lectura", () => {
  assert.deepEqual(aSignos("Bbmaj7").map((i) => SIGNOS[i]), ["B", "b", "M", "7"]); assert.deepEqual(respuesta([f("", 5), f("G", 50), f("D", 90)], "||: G | Dm | r2 | % :|| x3")!.map((i) => SIGNOS[i]).join(""), "TGDm%x3"); assert.equal(respuesta([], "| Hola |"), null);
  const F = 8, n = 12, d = new Float32Array(n * F); d.set([1, 0, 0, 2, 0, 0, 0, 1], 4 * F); const P = probas([["C", 4, "G"]], n), y = [SIGNOS.indexOf("G")]; assert.deepEqual(alinear(P, n, y), [[4]]); const m = recuerda(ejemplos({ n, d }, F, P, y), F), Q = m({ n, d }, P.slice()); assert.ok(Q[4 * NC + y[0]] > Q[4 * NC + SIGNOS.indexOf("C")]); let s = 0; for (let c = 0; c < NC; c++) s += Q[4 * NC + c]; assert.ok(Math.abs(s - 1) < 0.02);
});
test("la red que viaja con la app abre y da probabilidades", () => {
  const b = readFileSync("src/leer/mano/red.bin"), red = abrirRed(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), r = rasgos(red, { w: 200, h: 48, d: new Uint8Array(9600).fill(255) }); assert.equal(r.n, 50); assert.equal(r.d.length, 50 * red.F); const P = signos(r, red.F, red.fin); for (let t = 5; t < 45; t++) assert.ok(P[t * NC] > 0.9, "papel en blanco: nada"); assert.ok(b.length < 260_000);
});
test("de la hoja a la canción: repeticiones, casillas, espera, segno y nota por nota", () => {
  const B = (items: string[], o = {}): Compas => ({ items, marcas: [], p: 1, x0: 0, x1: 1, ...o }), d = deMano([B([], { r: 2 }), B(["Fm"], { abre: true, marcas: ["@segno"] }), B([], { igual: true }), B(["C", "G"], { vol: 1, cierra: 4 }), B(["B", "G#", "E", "G#", "A", "C#"], { vol: 2, doble: true })], "4/4", "Prueba"), { score } = build([], { title: "Prueba", meter: "4/4", tempo: 96, per: 1, strum: true }, d), m = score.masterBars, V = (b: number) => score.tracks[0].staves[0].bars[b].voices[0].beats;
  assert.equal(m.length, 6); assert.ok(m[2].isRepeatStart && m[4].repeatCount === 4 && m[4].alternateEndings === 1 && m[5].alternateEndings === 2 && m[5].isDoubleBar && m[2].directions?.size === 1); assert.ok(V(0).every((x) => !x.notes.length)); assert.ok(V(3).every((x) => x.notes.length > 2)); assert.deepEqual(V(4).map((x) => x.chord?.name ?? ""), ["C", "", "G", ""]); assert.equal(V(5).length, 8); assert.equal(V(5).filter((x) => x.chord).length, 6);
});
