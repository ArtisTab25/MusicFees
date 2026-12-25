// 4.3: leer letra con acordes y tablaturas de texto. Canciones inventadas para la prueba.
import { test } from "node:test"; import assert from "node:assert/strict";
import { alike, classify, isTabLine, joinPages, openRun, type Row } from "../src/leer/texto"; import { readTab, timesIn, tuningOf } from "../src/leer/tablatura"; import { build, layout, lyricChunks, split } from "../src/leer/cancion";
import { beatToClip, fromJson, toJson, voiceAt } from "../src/score/model"; import { clipTicks } from "../src/score/clip"; import { songSheet } from "../src/modules/escenario/live";
import { retime, tapTempo } from "../src/leer/ritmo"; import { INK, findTabs, skew, staffLines, toGray, turn } from "../src/leer/imagen";
const T = (s: string) => classify(s.split("\n").map((text) => ({ text }))), O = { meter: "4/4", tempo: 100, per: 1 as const };
const SONG = `Barco de papel
La forma más fácil es con capo en el segundo traste

INTRO
G#m/C#m/D#m/E

G#m         C#m          G#m
Barco de papel que vas al río
     E                 B7
llévate mi pena y mi frío
sin decirle nada a nadie

Coro
(G - Em)
Rema, rema`;
test("cada renglón se reconoce: título, nota, sección, acordes y letra", () => {
  assert.deepEqual(T(SONG).map((r) => r.kind), ["titulo", "nota", "seccion", "acordes", "acordes", "letra", "acordes", "letra", "letra", "seccion", "acordes", "letra"]);
  assert.equal(openRun("G#m/C#m/D#m/E"), "G#m  C#m  D#m  E"); assert.equal(openRun("G/B"), "G/B"); assert.ok(isTabLine("e ---7---5--|")); assert.ok(!isTabLine("Ay - ay - ay")); assert.ok(!isTabLine("========================")); });
test("dos capturas que se enciman se juntan una sola vez", () => {
  const l = T(SONG), a = l.slice(0, 8), b = l.slice(4).map((r) => ({ ...r, text: r.text.replace("papel", "pape1") })), j = joinPages([a, b]); assert.equal(j.cut, 4); assert.deepEqual(j.rows.map((r) => r.kind), l.map((r) => r.kind)); assert.ok(alike("mi pena", "ml pena") > 0.8 && alike("hola", "adiós") < 0.5);
  assert.equal(joinPages([l.slice(0, 4), l.slice(6)]).rows.length, 10); });
const G = ["e ------------------:---7----------------------------:", "b --8---------------:-----10------8------------------:", "g -----7------------:-----------------7--------------:", "d ---------10----9--:---------------------10---9-----:", "a ------------------:--------------------------------:", "e ------------------:--------------------------------:"];
test("tablatura de guitarra con barras: trastes, cuerdas y orden", () => {
  const t = readTab(G)!; assert.equal(t.bars, 2); assert.ok(t.barred && !t.upside && !t.bass); assert.deepEqual(t.evs.map((e) => e.ns.map((n) => `${n.str}:${n.fret}`).join("+")), ["5:8", "4:7", "3:10", "3:9", "6:7", "5:10", "5:8", "4:7", "3:10", "3:9"]); assert.ok(t.evs.every((e, i) => e.e > e.s && (!i || e.s >= t.evs[i - 1].e))); assert.equal(t.evs[4].s, 3840); });
test("bajo escrito con la grave arriba, dos cuerdas a la vez y sin barras", () => {
  const t = readTab(["E-4-4-2-4-4-2--------------", "A-4-4-2-4-4-2--6-6-4-6-6-4-", "D--------------------------", "G--------------------------"])!; assert.ok(t.upside && t.bass && !t.barred); assert.deepEqual(t.evs[0].ns.map((n) => [n.str, n.fret, n.pitch]).sort(), [[1, 4, 32], [2, 4, 37]]); assert.equal(t.evs.length, 12); assert.equal(t.evs[1].s - t.evs[0].s, 480); });
test("técnicas: ligado, slide, vibrato, bend, muerta y trastes de dos cifras", () => {
  const t = readTab(["e|-5h7---2/4~---|", "B|-----------x--|", "G|--------------|", "D|-12-----------|", "A|--------------|", "E|--------------|"])!, all = t.evs.flatMap((e) => e.ns); assert.ok(all.find((n) => n.fret === 5)!.fx.includes("hammer")); assert.ok(all.find((n) => n.fret === 2)!.fx.includes("slide")); assert.ok(all.find((n) => n.fret === 4)!.fx.includes("vibrato")); assert.equal(all.filter((n) => n.fx.includes("dead")).length, 1); assert.ok(all.some((n) => n.fret === 12));
  const b = readTab(["e|--7b9----|", "B|---------|", "G|---------|", "D|---------|", "A|---------|", "E|---------|"])!; assert.equal(b.evs.length, 1); assert.deepEqual(b.evs[0].ns[0].bend?.pts[1], [60, 4]); });
test("afinación por las letras del margen y repeticiones", () => { assert.deepEqual(tuningOf(["e", "B", "G", "D", "A", "D"], 6).tuning, [64, 59, 55, 50, 45, 38]); assert.deepEqual(tuningOf(["Eb", "Bb", "Gb", "Db", "Ab", "Eb"], 6).tuning, [63, 58, 54, 49, 44, 39]); assert.equal(timesIn(": esta la repites 4 veces :"), 4); assert.equal(timesIn("(x3)"), 3); assert.equal(timesIn("en 1994"), 1); });
test("la canción: acordes que suenan, letra bajo su compás, tablatura en su pista y todo cuadra", () => {
  const rows = [...T(SONG), ...T(G.join("\n")), { kind: "nota", text: "esta la repites 4 veces", conf: 100 } as Row], r = build(rows, O), sc = fromJson(toJson(r.score));
  assert.equal(sc.title, "Barco de papel"); assert.equal(sc.masterBars.length, 4 + 3 + 2 + 1 + 2 + 2); assert.deepEqual(sc.tracks.map((t) => t.name), ["Guitarra", "Guitarra 2"]); assert.equal(r.leida.bars.slice(4, 7).map((b) => b.words).join(" "), "Barco de papel que vas al río");
  for (const [t, tr] of sc.tracks.entries()) for (let b = 0; b < sc.masterBars.length; b++) { const v = voiceAt(tr, b, 0)!; if (!v.isEmpty) assert.ok(Math.abs(v.beats.reduce((n, x) => n + clipTicks(beatToClip(tr, x)), 0) - 3840) < 2, `pista ${t} compás ${b}`); }
  assert.equal(sc.masterBars[13].repeatCount, 4); assert.ok(sc.masterBars[12].isRepeatStart); const ly = voiceAt(sc.tracks[0], 4, 0)!.beats.map((x) => x.lyrics?.[0] ?? "").join(" ").replace(/\s+/g, " ").trim(); assert.equal(ly, r.leida.bars[4].words);
  const sheet = songSheet(sc, { phrases: [] }); assert.match(sheet.text, /G#m \| C#m \| D#m \| E/); assert.deepEqual(r.leida.notes.length, 2); });
test("medio compás y dos compases por acorde, 6/8 y solo tablatura", () => {
  const l = T("G   C   D\nuno dos tres"); assert.equal(layout(l, { ...O, per: 0.5 }).bars.length, 2); assert.equal(layout(l, { ...O, per: 2 }).bars.length, 6); const s = build(l, { ...O, meter: "6/8" }).score; assert.equal(voiceAt(s.tracks[0], 0, 0)!.beats.length, 2);
  const x = build(T(G.join("\n")), O); assert.equal(x.score.tracks.length, 1); assert.equal(x.guess[0].t, 0); assert.deepEqual(split("hola mundo cruel", [0, 7]), ["hola", "mundo cruel"]); assert.deepEqual(lyricChunks("a b", 4).filter((c) => c !== "_"), ["a", "b"]); assert.equal(build([], O).score.masterBars.length, 1); });

test("marcar el ritmo: golpes humanos quedan en negras, corcheas y tresillos, y no se cambia ninguna nota", () => {
  const ev = (n: number) => Array.from({ length: n }, (_, i) => ({ s: i * 480, e: i * 480 + 480, notes: [{ string: 1, fret: i }] })) as unknown as Parameters<typeof retime>[0], jit = [0.012, -0.015, 0.02, -0.01, 0.008, -0.018, 0.014, 0.005];
  const a = retime(ev(5), [0, 0.5, 1, 1.25, 1.5].map((t, i) => Math.max(0, t + jit[i])), 120, 3840); assert.deepEqual(a.evs.map((x) => x.s), [0, 960, 1920, 2400, 2880]); assert.equal(a.evs[4].e, 3840); assert.equal(a.bars, 1); assert.ok(a.off < 20);
  assert.deepEqual(retime(ev(4), [0, 1 / 6, 2 / 6, 0.5].map((t, i) => Math.max(0, t + jit[i] / 2)), 120, 3840).evs.map((x) => x.s), [0, 320, 640, 960]);
  assert.deepEqual(a.evs.map((x) => (x as unknown as { notes: { fret: number }[] }).notes[0].fret), [0, 1, 2, 3, 4]); assert.equal(retime(ev(3), [], 120, 3840).bars, 0); assert.ok(Math.abs(tapTempo([0, 500, 1010, 1495, 2000])! - 120) <= 2);
});
test("imagen: fondo oscuro, foto girada, pentagrama y cuerdas de guiones", () => {
  const paper = (w: number, h: number) => ({ w, h, d: new Uint8Array(w * h).fill(255) }), box = (g: { w: number; d: Uint8Array }, x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) g.d.fill(0, j * g.w + x, j * g.w + x + w); };
  const px = new Uint8ClampedArray(60 * 40 * 4).fill(20); for (let i = 3; i < px.length; i += 4) px[i] = 255; for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) px.fill(240, (y * 60 + x) * 4, (y * 60 + x) * 4 + 3); const g = toGray(px, 60, 40); assert.ok(g.dark); assert.ok(g.d[15 * 60 + 20] < INK && g.d[0] > INK, "la letra clara sobre negro queda como tinta");
  const lines = paper(600, 400); for (let k = 0; k < 8; k++) for (let x = 40; x < 540; x += 14) box(lines, x, 40 + k * 40, 5, 14); const t = turn(lines, 2); assert.ok(Math.abs(Math.abs(skew(t)) - 2) < 0.4, `inclinación ${skew(t)}`);
  const st = paper(800, 300); for (let p = 0; p < 3; p++) for (let k = 0; k < 5; k++) box(st, 20, 20 + p * 90 + k * 12, 760, 2); assert.equal(staffLines(st), 3); assert.ok(staffLines(lines) < 3);
  const tb = paper(700, 200); for (let k = 0; k < 6; k++) for (let x = 40; x < 640; x += 12) box(tb, x + 2, 40 + k * 22, 7, 2); const f = findTabs(tb); assert.equal(f.length, 1); assert.equal(f[0].ys.length, 6); assert.equal(findTabs(lines).length, 0);
});
