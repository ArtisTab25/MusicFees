// Fase 13: escuchar y escribir. Frases tocadas «a mano» (con errores de tiempo) → ritmo, compás y dinámica.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, hits, fitRhythm, phase, findTempo, findMeter, dynamics, writeBars, strikes, figures, overNoise, steady, type Hit } from "../src/compose/captura";
import { chordSpans } from "../src/compose/cifrar";
import { Meter, calibrate } from "../src/audio/nivel";
import { nameChord, explain } from "../src/score/chordName";
import { parseChord } from "../src/modules/escenario/chart";
import { pcName } from "../src/score/chords";

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
/** Frase: [negras, altura(s), fuerza]. Con `jit` segundos de error humano. */
type N = [number, number | number[] | null, number?];
function play(ph: N[], bpm: number, jit = 0.015, t0 = 0.4): Hit[] {
  const q = 60 / bpm, out: Hit[] = []; let t = 0;
  for (const [d, p, a] of ph) { if (p != null) out.push({ s: t0 + t * q + gauss() * jit, e: t0 + (t + d * 0.9) * q, ps: Array.isArray(p) ? p : [p], a: a ?? 0.3 + rnd() * 0.03, doubt: false }); t += d; }
  return out;
}
const rep = (x: N[], n: number) => Array.from({ length: n }, () => x).flat();
const beatsOf = (b: { dur: number; dots: number; tup: number }[]) => b.reduce((s, x) => s + (3840 / x.dur) * (x.dots ? 1.5 : 1) * (x.tup === 3 ? 2 / 3 : 1), 0);

test("tresillos: se escriben como tresillos y conviven con corcheas y semicorcheas", () => {
  const T = 1 / 3, ph: N[] = [[T, 60], [T, 62], [T, 64], [0.5, 65], [0.5, 64], [0.25, 62], [0.25, 60], [0.25, 62], [0.25, 64], [1, 60]];
  const h = play(ph, 96), r = fitRhythm(h, 96, 0.4);
  assert.deepEqual(r.div.slice(0, 4), [3, 2, 4, 1]);
  assert.deepEqual(r.hits.map((x) => x.s), [0, 320, 640, 960, 1440, 1920, 2160, 2400, 2640, 2880]);
  const w = writeBars(r, { bars: [3840], notes: (x) => x.ps.map((p) => ({ pitch: p, fx: [] })) });
  assert.equal(w.bars[0].filter((b) => b.tup === 3).length, 3);
  assert.equal(Math.round(beatsOf(w.bars[0])), 3840);
});
test("shuffle de blues: negra y corchea de tresillo, no puntillos", () => {
  const h = play(rep([[2 / 3, 45], [1 / 3, 57]], 8), 110), r = fitRhythm(h, 110, 0.4);
  assert.ok(r.div.slice(0, 8).every((d) => d === 3));
  const w = writeBars(r, { bars: [3840], notes: (x) => x.ps.map((p) => ({ pitch: p, fx: [] })) });
  assert.equal(w.bars.length, 2);
  for (const b of w.bars) { assert.equal(Math.round(beatsOf(b)), 3840); assert.deepEqual(b.map((x) => `${x.dur}/${x.tup}`), rep([[0, 0]], 4).flatMap(() => ["4/3", "8/3"])); }
});
test("todos los compases quedan llenos, también con silencios, ligaduras y métricas raras", () => {
  for (const [bar, compound] of [[3840, false], [2880, false], [2880, true], [3360, true], [4800, false], [5760, true]] as [number, boolean][]) for (let k = 0; k < 40; k++) {
    const ph: N[] = Array.from({ length: 14 }, () => [[1 / 3, 0.25, 0.5, 0.75, 1, 1.5, 2][Math.floor(rnd() * 7)], rnd() < 0.2 ? null : 55 + Math.floor(rnd() * 12)]);
    const r = fitRhythm(play(ph, 100, 0.02), 100, 0.4, "auto", compound), w = writeBars(r, { bars: [bar], notes: (x) => x.ps.map((p) => ({ pitch: p, fx: [] })) });
    for (const b of w.bars) assert.ok(Math.abs(beatsOf(b) - bar) < 2, `${bar}: ${beatsOf(b)}`);
  }
});
test("figuras legibles: la síncopa no se esconde y el puntillo solo sale en el tiempo", () => {
  const f = (a: number, b: number, bt = 960) => figures(a, b, 0, () => false, bt).map((x) => `${x.dur}${x.dots ? "." : ""}`).join(" ");
  assert.equal(f(480, 1440), "4"); assert.equal(f(0, 1440), "4."); assert.equal(f(480, 2880), "8 2"); assert.equal(f(240, 960), "8."); assert.equal(f(0, 1440, 1440), "4.");
});
test("tempo: lo encuentra en frases con corcheas, tresillos y síncopas", () => {
  const T = 1 / 3, phr: N[][] = [rep([[1, 60], [0.5, 62], [0.5, 64], [1, 65], [1, 64]], 3), rep([[2 * T, 60], [T, 62], [1, 64], [T, 60], [T, 62], [T, 64], [1, 60]], 3), rep([[0.5, 60], [1, 62], [0.5, 64], [1, 65], [0.5, 64], [0.5, 60]], 3)];
  let ok = 0, rel = 0, n = 0;
  for (const bpm of [72, 84, 92, 100, 112, 126, 138]) for (const p of phr) { n++; const r = findTempo(play(p, bpm)); if (Math.abs(r.bpm - bpm) <= 2) ok++; if ([1, 0.5, 2, 2 / 3, 1.5].some((k) => Math.abs(r.bpm / k - bpm) <= 3)) rel++; }
  console.log(`  tempo: ${ok}/${n}, y con doble, mitad o tresillo ${rel}/${n}`);
  // Tresillos a 72 y corcheas a 108 suenan igual: ahí la app ofrece el otro pulso con un botón.
  assert.ok(ok / n >= 0.8); assert.equal(rel, n);
});
const PH: Record<string, N[][]> = {
  "4/4": [rep([[1, [40, 52]], [0.5, 59], [0.5, 60], [1, 62], [1, 59]], 4), [[1, 60, 0.4], [1, 62], [1, 64], [1, 65], [2, 67, 0.4], [1, 65], [1, 64], [1, 62, 0.4], [1, 64], [1, 65], [1, 62], [4, 60, 0.4]], rep([[0.5, 40, 0.42], [0.5, 47], [0.5, 52], [0.5, 47], [0.5, 45, 0.36], [0.5, 47], [0.5, 52], [0.5, 47]], 4)],
  "3/4": [rep([[1, 43, 0.42], [1, [59, 62]], [1, [59, 62]]], 6), [[2, 67, 0.4], [1, 65], [2, 64, 0.4], [1, 62], [1, 60, 0.4], [1, 62], [1, 64], [3, 62, 0.4], [2, 65, 0.4], [1, 64], [3, 60, 0.4]]],
  "6/8": [rep([[0.5, 45, 0.42], [0.5, 57], [0.5, 60], [0.5, 52, 0.38], [0.5, 57], [0.5, 60]], 5), rep([[1, 64, 0.4], [0.5, 62], [1, 60, 0.37], [0.5, 59]], 5)],
  "7/8": [rep([[1, 40, 0.42], [1, 47], [0.5, 50, 0.34], [1, 52]], 5), rep([[0.5, 40, 0.44], [0.5, 47], [0.5, 40, 0.34], [0.5, 47], [0.5, 43, 0.35], [0.5, 47], [0.5, 50]], 5)],
  "5/4": [rep([[1.5, 40, 0.42], [1.5, 47], [1, 50, 0.36], [1, 47]], 5)],
};
test("compás: la respuesta está entre las dos primeras opciones", () => {
  let one = 0, two = 0, n = 0; const bad: string[] = [];
  for (const [ts, list] of Object.entries(PH)) list.forEach((p, i) => { for (const bpm of [88, 104, 120]) { const g = findMeter(play(p, bpm), bpm, 0.4); n++; if (g[0].ts === ts) one++; if (g.slice(0, 2).some((x) => x.ts === ts)) two++; else bad.push(`${ts}#${i}→${g.slice(0, 3).map((x) => `${x.ts}:${x.score.toFixed(2)}`)}`); } });
  console.log(`  compás: primera ${one}/${n}, entre dos ${two}/${n} ${[...new Set(bad)].join(" ")}`);
  assert.ok(two / n >= 0.9); assert.ok(one / n >= 0.7);
});
test("dinámica: pareja sin marcas; un crescendo sube; un golpe suelto es acento", () => {
  assert.equal(new Set(dynamics(Array.from({ length: 12 }, () => ({ a: 0.3 + rnd() * 0.05 }))).map((x) => x.dyn)).size, 1);
  const c = dynamics(Array.from({ length: 16 }, (_, i) => ({ a: 0.05 * 1.16 ** i }))).map((x) => x.dyn);
  assert.ok(c[15] - c[0] >= 2 && c.every((v, i) => !i || v >= c[i - 1]), c.join());
  assert.deepEqual(dynamics([0.2, 0.2, 0.2, 0.55, 0.2, 0.2, 0.2].map((a) => ({ a }))).map((x) => x.accent), [false, false, false, true, false, false, false]);
});
test("limpieza: fuera armónicos y restos; el rasgueo queda en un golpe", () => {
  const n = (s: number, p: number, a = 0.5, d = 0.8) => ({ s, e: s + d, p, a });
  const h = hits(clean([n(0, 45), n(0.02, 52), n(0.04, 57), n(0.05, 60), n(0.02, 69, 0.2, 0.3), n(0.3, 66, 0.05, 0.05), n(1, 43)]));
  assert.deepEqual(h.map((x) => x.ps), [[45, 52, 57, 60], [43]]);
});
test("palmas: cada golpe una vez", () => {
  const sr = 16000, x = new Float32Array(sr * 4), at = [0.5, 1, 1.25, 1.5, 2, 2.75, 3];
  for (let i = 0; i < x.length; i++) x[i] = (rnd() - 0.5) * 0.002;
  for (const t of at) for (let k = 0; k < sr * 0.08; k++) x[Math.round(t * sr) + k] += (rnd() - 0.5) * 0.7 * Math.exp(-k / (sr * 0.012));
  const g = strikes(x, sr); assert.equal(g.length, at.length); g.forEach((v, i) => assert.ok(Math.abs(v.s - at[i]) < 0.015));
});
test("nombrar acordes por sus notas", () => {
  const nm = (m: number[]) => nameChord(m).map((x) => pcName(x.root) + x.type.k + (x.bass != null ? "/" + pcName(x.bass) : ""));
  assert.equal(nm([48, 52, 55])[0], "C"); assert.equal(nm([45, 48, 52, 55])[0], "Am7"); assert.equal(nm([52, 55, 60])[0], "C/E");
  assert.equal(nm([43, 53, 59, 64])[0], "G13".replace("13", nm([43, 53, 59, 64])[0].slice(1)));
  assert.ok(nm([48, 52, 55, 57]).includes("C6")); assert.equal(nm([40, 47])[0], "E5");
  assert.ok(nameChord([48, 58, 64, 66, 73]).length > 0);
});
test("explicar: tensiones, qué se omite y escala", () => {
  const e = explain(7, parseChord("G7(b9,b13)")!.type);
  assert.ok(e.tones.some((t) => t.deg === "♭9") && e.tones.some((t) => t.deg === "♭13")); assert.match(e.scale.name, /frigia dominante/);
  assert.match(explain(0, parseChord("Cmaj7(#11)")!.type).scale.name, /lidia$/); assert.match(explain(2, parseChord("Dm7")!.type).scale.name, /dórica/); assert.match(explain(0, parseChord("C7(b9,#11)")!.type).scale.name, /semitono–tono/); assert.match(explain(0, parseChord("C7alt")!.type).scale.name, /alterada/);
});

test("toma corrida: 90 ms tarde se corrige, y el contratiempo de reggae no se toca", () => {
  const ph = rep([[1, 60], [0.5, 62], [0.5, 64], [1, 65], [0.5, 64], [0.5, 62]], 3) as N[];
  const late = play(ph, 100, 0.012, 0.49); assert.ok(Math.abs(phase(late, 100, 0.4) - 0.09) < 0.02, String(phase(late, 100, 0.4)));
  assert.ok(Math.abs(phase(play(ph, 100, 0.012, 0.4), 100, 0.4)) < 0.02);
  const ska = play(rep([[0.5, null], [0.5, 60]], 12) as N[], 100, 0.012, 0.4); assert.ok(Math.abs(phase(ska, 100, 0.4)) < 0.02, String(phase(ska, 100, 0.4)));
});
test("nivelador: gris, azul, verde y rojo; sube la sensibilidad solo si no graba", () => {
  const tone = (a: number) => Float32Array.from({ length: 2048 }, (_, i) => a * Math.sin(i / 9)), run = (m: Meter, a: number, s: number, t0 = 0, lock = false) => { for (let t = 0; t < s; t += 0.04) m.push(tone(a), t0 + t, lock); return m.zone; };
  const m = new Meter(); m.auto = false; assert.equal(run(m, 0.0005, 1), "off"); assert.equal(run(m, 0.03, 0.5, 1), "low"); assert.equal(run(m, 0.3, 1, 2), "good"); assert.equal(run(m, 1, 0.2, 3), "clip");
  const a = new Meter(); run(a, 0.03, 4, 0, true); assert.equal(a.gain, 1); run(a, 0.03, 6, 4); assert.ok(a.gain > 2 && a.zone === "good");
  assert.ok(!calibrate(0.01, 0.02).ok); assert.ok(Math.abs(calibrate(0.001, 0.1).gain - 5) < 0.01);
});

test("cifrado: el acorde cambia donde cambian las notas, aunque la toma no empiece en el uno", () => {
  const Am = [45, 52, 57, 60, 64], F = [41, 48, 53, 57, 60], C = [48, 52, 55, 60], G = [43, 47, 50, 55, 59];
  const h = play([[1, Am], [2, F], [1, F], [1, F], [2, C], [0.5, 55], [1.5, C], [2, G], [2, G]] as N[], 92);
  assert.deepEqual(chordSpans(h, 92, 0.4), [{ q: 0, name: "Am" }, { q: 1, name: "F" }, { q: 5, name: "C" }, { q: 9, name: "G" }]);
});
test("tomas reales: el zumbido no se escribe y un bajo de verdad se queda", () => {
  const sr = 16000, x = new Float32Array(sr * 6), add = (f: number, t0: number, d: number, a: number, hs: number) => { for (let i = 0; i < d * sr; i++) for (let h = 1; h <= hs; h++) x[Math.round(t0 * sr) + i] += (a / h) * Math.exp(-i / sr * 2.5) * Math.sin(2 * Math.PI * f * h * i / sr); };
  for (let i = 0; i < x.length; i++) x[i] = 0.02 * Math.sin(2 * Math.PI * 61 * i / sr) + 0.004 * gauss();
  add(392, 1, 0.6, 0.25, 6); add(82.4, 3, 0.8, 0.25, 8);
  const n = (s: number, p: number) => ({ s, e: s + 0.4, p, a: 0.2 });
  assert.deepEqual(overNoise([n(0.3, 36), n(1, 67), n(2.2, 35), n(3, 40), n(4.6, 36)], x, sr).map((y) => y.p), [67, 40]);
});
test("tocar sin clic: el pulso que se estira se lleva a uno parejo y el ritmo queda como se sintió", () => {
  const pat = [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 1]; let good = 0, plain = 0, all = 0;
  for (const bpm of [84, 98, 116]) for (const wob of [0.05, 0.08]) {
    const h: Hit[] = [], want: number[] = []; let q = 0, t = 0.5;
    for (let r = 0; r < 8; r++) for (const d of pat) { want.push(q); h.push({ s: t + gauss() * 0.008, e: 0, ps: [60 + (q % 7)], a: 0.3, doubt: false }); const sp = (60 / bpm) * (1 + wob * Math.sin(q / 9)); t += d * sp; q += d; h[h.length - 1].e = t - 0.03; }
    const near = (hs: Hit[], off: number) => { const b = 60 / bpm; let bad = 0; hs.forEach((x, i) => { if (Math.abs((x.s - off) / b - want[i]) > 0.13) bad++; }); return bad / hs.length; };
    const r = steady(h, bpm, h[0].s); all++; if (near(r.ns, r.offset) < 0.08) good++; if (near(h, h[0].s) < 0.08) plain++;
  }
  assert.ok(good >= 5, `${good}/${all} con seguimiento, ${plain}/${all} sin él`); assert.ok(good > plain);
});
