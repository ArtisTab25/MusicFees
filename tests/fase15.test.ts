// Fase 15: percusión y ritmo. Agrupaciones, banda en cualquier compás, percusionista, clave y golpes enseñados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, createSong, finishScore, fromJson, toJson } from "../src/score/model";
import { commonGroups, defaultGroups, groupsAt, parseGroups } from "../src/score/metrica";
import { STYLES, barHits, percPart, toPart, type BarIn } from "../src/band/band";
import { CLAVE, PLAYERS, findClave, percHits, type PercBar } from "../src/band/percu";
import { checkKit, classify, mouth, strikePrint, useKit, type Kit } from "../src/compose/golpes";
import { analyzeScore } from "../src/transcribe/symbolic";
import { rebuild } from "../src/compose/hum";
import type { Heard } from "../src/compose/captura";

const set = (sc: ReturnType<typeof createSong>, b: number, prop: string, val: unknown) => { applyOp(sc, { k: "barProp", b, prop, val } as never); finishScore(sc); };
test("agrupación: se guarda con la canción, sigue hasta que cambia el compás y rechaza lo que no suma", () => {
  const sc = createSong("blank_gtr", 6, "M"); for (let b = 0; b < 4; b++) set(sc, b, "ts", "7/8");
  assert.deepEqual(groupsAt(sc, 0).groups, [2, 2, 3]); set(sc, 1, "group", "3+2+2");
  const r = fromJson(toJson(sc)); assert.deepEqual([0, 1, 3, 4].map((b) => groupsAt(r, b).groups.join("+")), ["2+2+3", "3+2+2", "3+2+2", "1+1+1+1"]);
  set(r, 2, "group", "3+3+2"); assert.deepEqual(groupsAt(r, 2).groups, [3, 2, 2]); assert.equal(parseGroups("3+3+2", 7, 8), null);
  set(r, 1, "group", null); assert.deepEqual(groupsAt(r, 3).groups, [2, 2, 3]);
  const q = createSong("blank_gtr", 2, "Q"); set(q, 0, "ts", "5/4"); set(q, 0, "group", "2+3"); assert.deepEqual(groupsAt(fromJson(toJson(q)), 0).groups, [2, 3]);
  assert.deepEqual(defaultGroups(15, 16).reduce((a, b) => a + b, 0), 15); assert.ok(commonGroups(7, 8).some((g) => g.join() === "2,3,2")); assert.deepEqual(commonGroups(4, 4), []);
});
const bar = (meter: string, o: Partial<BarIn> = {}): BarIn => ({ meter, chords: [{ at: 0, name: "Am" }], role: "verse", first: false, last: false, ...o });
test("banda: todos los estilos llenan cualquier compás sin salirse, y siguen la agrupación", () => {
  for (const st of STYLES) for (const m of ["2/4", "3/4", "4/4", "5/4", "7/4", "6/8", "7/8", "9/8", "11/8", "12/8", "15/16"]) for (const role of ["verse", "chorus"] as const) {
    const [n, d] = m.split("/").map(Number), Q = (n * 4) / d, h = barHits(st, bar(m, { role }), { players: PLAYERS.map((x) => x[0]) });
    assert.ok(h.length && h.every((x) => x.t >= 0 && x.t < Q - 1e-6), `${st.id} ${m}`);
    assert.ok(h.some((x) => x.inst === "bass" && (x.t === 0 || st.id === "salsa")) || st.id === "tamborileros", `${st.id} ${m} bajo`);
    for (const which of ["drums", "bass"] as const) assert.equal(rebuild(toPart(h, which), [Math.round(Q * 960)], 240).length, 1);
  }
  const bass = (g: number[]) => barHits(STYLES[0], bar("7/8", { groups: g })).filter((x) => x.inst === "bass").map((x) => x.t);
  assert.deepEqual(bass([2, 2, 3]), [0, 1, 2]); assert.deepEqual(bass([3, 2, 2]), [0, 1.5, 2.5]);
});
test("banda: los patrones que ya existían en 4/4 no cambiaron", () => {
  const h = barHits(STYLES[0], bar("4/4")); assert.deepEqual(h.filter((x) => x.inst === "kick").map((x) => x.t), [0, 2, 2.5]); assert.ok(!h.some((x) => x.inst === "perc"));
});
test("percusionista: la clave alterna 3 y 2, el tumbao abre en el 4 y el remate deja libre lo demás", () => {
  const b = (index: number, o: Partial<PercBar> = {}): PercBar => ({ meter: "4/4", groups: [1, 1, 1, 1], chorus: false, index, fill: false, clave: "son", threeFirst: true, style: "salsa", ...o });
  assert.deepEqual([0, 1].map((i) => percHits("claves", b(i)).map((h) => h.t)), [[0, 1.5, 3], [1, 2]]); assert.equal(percHits("claves", b(0, { threeFirst: false })).length, 2);
  assert.deepEqual(percHits("congas", b(0)).filter((h) => h.gm === 63).map((h) => h.t), [3, 3.5]);
  assert.equal(percHits("congas", b(0, { fill: true })).filter((h) => h.t >= 3).length, 4);
  assert.ok(percPart(barHits(STYLES[0], bar("4/4"), { players: ["guiro"] }), "guiro").length >= 4);
});
test("guía de clave: encuentra 3-2 y 2-3, y señala el compás que la cruza", () => {
  const song = (first: "three" | "two", kind: "son" | "rumba") => Array.from({ length: 8 }, (_, i) => CLAVE[kind][(i % 2 === 0) === (first === "three") ? "three" : "two"].map((k) => ({ t: k / 2, w: 1 })).concat(i % 3 ? [{ t: 3.5, w: 0.4 }] : []));
  for (const f of ["three", "two"] as const) for (const k of ["son", "rumba"] as const) { const r = findClave(song(f, k))!; assert.equal(r.threeFirst, f === "three", `${f} ${k}`); assert.equal(r.kind, k); assert.deepEqual(r.cross, []); assert.ok(r.conf > 0.5); }
  const x = song("three", "son"); x[4] = CLAVE.son.two.map((k) => ({ t: k / 2, w: 1 })); assert.deepEqual(findClave(x)!.cross, [4]);
  assert.equal(findClave([[{ t: 0, w: 1 }]]), null);
});

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SR = 16000;
/** Golpe sintético: tono que cae + ruido filtrado, con variación de mano. */
function hit(x: Float32Array, t: number, o: { f: number; dec: number; noise: number; hp: number; nd: number }) { const v = 0.85 + rnd() * 0.3, f = o.f * (0.97 + rnd() * 0.06), at = Math.round(t * SR); let lp = 0; for (let i = 0; i < SR * 0.4; i++) { const s = i / SR, w = rnd() * 2 - 1; lp += (w - lp) * o.hp; x[at + i] += v * 0.4 * Math.sin(2 * Math.PI * f * s) * Math.exp(-s / o.dec) + v * o.noise * (o.hp < 0.5 ? lp * 2 : w - lp) * Math.exp(-s / o.nd); } }
const S = { bum: { f: 95, dec: 0.08, noise: 0.03, hp: 0.1, nd: 0.02 }, tss: { f: 100, dec: 0.001, noise: 0.35, hp: 0.9, nd: 0.05 }, ka: { f: 900, dec: 0.012, noise: 0.35, hp: 0.35, nd: 0.03 }, open: { f: 230, dec: 0.12, noise: 0.05, hp: 0.3, nd: 0.02 }, slap: { f: 300, dec: 0.02, noise: 0.3, hp: 0.3, nd: 0.03 }, tap: { f: 330, dec: 0.05, noise: 0.05, hp: 0.3, nd: 0.02 } };
test("boca a batería: bum, tss y ka caen en bombo, hi-hat y caja", () => {
  const seq = ["bum", "tss", "ka", "tss", "bum", "bum", "ka", "tss"] as const, x = new Float32Array(SR * 6); seq.forEach((k, i) => hit(x, 0.3 + i * 0.5, S[k]));
  const ns: Heard[] = seq.map((_, i) => ({ s: 0.3 + i * 0.5, e: 0.4 + i * 0.5, p: 60, a: 0.3 }));
  assert.deepEqual(mouth(x, SR, ns).map((n) => n.p), seq.map((k) => ({ bum: 36, tss: 42, ka: 38 })[k]));
});
test("enséñale tu percusión: con 8 ejemplos distingue abierto, slap y punta; y avisa si dos se confunden", () => {
  const teach = (o: (typeof S)["bum"], n = 8) => Array.from({ length: n }, () => { const x = new Float32Array(SR); hit(x, 0.2, o); return strikePrint(x, SR, 0.2); });
  const kit: Kit = { id: "k", name: "Conga", strokes: [{ name: "Abierto", gm: 63, ex: teach(S.open) }, { name: "Slap", gm: 62, ex: teach(S.slap) }, { name: "Punta", gm: 64, ex: teach(S.tap) }] };
  const names = ["open", "slap", "tap"] as const; let ok = 0; for (let i = 0; i < 60; i++) if (classify(kit, teach(S[names[i % 3]], 1)[0]).k === i % 3) ok++;
  assert.ok(ok >= 57, `${ok}/60`); const c = checkKit(kit); assert.ok(c.right >= c.total - 1, `${c.right}/${c.total}`);
  assert.ok(checkKit({ ...kit, strokes: [kit.strokes[0], { name: "Otro", gm: 64, ex: teach(S.open) }] }).mixed.length === 1);
  const x = new Float32Array(SR * 2); hit(x, 0.3, S.slap); hit(x, 1, S.open); assert.deepEqual(useKit(kit, x, SR, [{ s: 0.3, e: 0.4, p: 60, a: 1 }, { s: 1, e: 1.1, p: 60, a: 1 }]).map((n) => n.p), [62, 63]);
});
test("el análisis respeta 7/8, 6/8 y los cambios de compás", () => {
  const sc = createSong("blank_gtr", 8, "A"); for (let b = 0; b < 8; b++) set(sc, b, "ts", b === 3 ? "4/4" : "7/8");
  const am = [57, 60, 64], g = [55, 59, 62];
  for (let b = 0; b < 8; b++) applyOp(sc, { k: "setVoice", t: 0, b, v: 0, beats: Array.from({ length: b === 3 ? 8 : 7 }, () => ({ dur: 8, dots: 0, tup: 0, notes: (b % 2 ? g : am).map((p) => ({ pitch: p, fx: [] })) })) } as never); finishScore(sc);
  const a = analyzeScore(sc); assert.equal(a.meter, 3); assert.match(a.ts!, /^7\/8/); assert.equal(a.beats.length, 24);
  assert.deepEqual(a.chords.filter((c) => c.root >= 0).map((c) => c.b0 % 3), a.chords.filter((c) => c.root >= 0).map(() => 0), "cada acorde empieza en su compás"); assert.equal(a.chords.filter((c) => c.root >= 0).length, 8);
});
