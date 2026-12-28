import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import * as at from "@coderline/alphatab";
import { align, feel, fixTomas, mapa, mapaText, marco, pasos, resume, subAt, subOf } from "../src/practice/pulso";
import { AttackDetector, OnsetDetector } from "../src/practice/metro";
import { songFor, SONGS, rhythmFor } from "../src/modules/aprende/lecciones";
import { clickLevels } from "../src/player/tiempos";
import { setGroups } from "../src/score/metrica";

const seq = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ t: i * 500, d: f(i) })), wob = (i: number) => [0, 9, -8, 4, -11, 7, 2, -5][i % 8];
test("pulso: adelantado, atrasado, parejo, disparejo, corres y frenas", () => {
  assert.equal(feel(seq(16, (i) => -40 + wob(i))).feel, "adelantado"); assert.equal(feel(seq(16, (i) => 40 + wob(i))).feel, "atrasado"); assert.equal(feel(seq(16, wob)).feel, "parejo");
  assert.equal(feel(seq(16, (i) => wob(i) * 9)).feel, "disparejo"); assert.equal(feel(seq(16, (i) => wob(i) - i * 9)).feel, "corres"); assert.equal(feel(seq(16, (i) => wob(i) + i * 9)).feel, "frenas"); assert.equal(feel(seq(3, wob)).feel, "pocas");
  assert.equal(feel(seq(16, (i) => (i === 7 ? 250 : wob(i)))).feel, "parejo", "una nota muy corrida no cambia el juicio");
});
test("pulso: empareja en orden, con notas de más, faltantes y equivocadas", () => {
  assert.deepEqual(align([0, 500, 1000], [20, 480, 1040], 200), [0, 1, 2]); assert.deepEqual(align([0, 500, 1000], [10, 990], 200), [0, -1, 1]); assert.deepEqual(align([0, 500], [5, 250, 510], 120), [0, 2]);
  assert.deepEqual(align([0, 100], [60], 120, (e) => e === 0), [0, -1], "prefiere la nota correcta");
});
test("pulso: partes del tiempo y marco de 7/8 y 6/8", () => {
  assert.equal(subOf(0.5, 1), "mitad"); assert.equal(subOf(0.75, 1), "cuartos"); assert.equal(subOf(1 / 3, 1), "tercios"); assert.equal(subOf(2, 1), "tiempo"); assert.equal(subOf(0.4, 1), null);
  const m = marco([{ groups: [2, 2, 3], den: 8 }, { groups: [3, 3], den: 8 }]); assert.deepEqual(m.clicks.map((c) => c.lv), [2, 0, 1, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0]); assert.equal(m.end, 6.5); assert.equal(m.entryLen, 3.5);
  assert.equal(subAt(m, 0.5), "mitad"); assert.equal(subAt(m, 3.5), "tiempo"); assert.equal(subAt(m, 4), "tercios"); assert.equal(marco([{ groups: [1, 1, 1, 1], den: 4 }]).clicks.length, 4);
});
test("mapa: compara contigo mismo, no con el retraso del teléfono", () => {
  const take = (lag: number) => resume(Array.from({ length: 16 }, (_, i) => ({ sub: i % 2 ? ("mitad" as const) : ("tiempo" as const), d: lag + (i % 2 ? -30 : 0) + (i % 3) - 1 })), 90, 1)!;
  for (const lag of [0, 180]) { const r = mapa([take(lag), take(lag)]), y = r.find((x) => x.sub === "mitad")!; assert.ok(Math.abs(y.rel! + 30) <= 2); assert.equal(y.n, 16); assert.match(mapaText(r), /«y».*antes/); }
  assert.match(mapaText(mapa([])), /faltan notas/); assert.equal(resume([{ sub: "tiempo", d: 1 }], 90, 1), null); assert.deepEqual(fixTomas([{ t: 1 }, null, { t: 1, bpm: 90, mid: 2, s: { mitad: [2, 3, 4], raro: [1, 2, 3], tiempo: ["x", 1, 2] } }]), [{ t: 1, bpm: 90, mid: 2, s: { mitad: [2, 3, 4] } }]);
});
test("ejercicio en pasos: pedazos, uniones y completo hasta su velocidad", () => {
  const p = pasos([0, 10, 20, 30, 40], (a, b) => `${a}-${b}`); assert.deepEqual(p.map((x) => [x.from, x.to]), [[0, 10], [10, 20], [0, 20], [20, 30], [10, 30], [30, 40], [20, 40], [0, 40], [0, 40], [0, 40]]); assert.equal(p.at(-1)!.speed, 1); assert.ok(p[0].speed < 0.7);
  assert.equal(pasos([0, 10], () => "x").length, 3); assert.equal(pasos([0], () => "x").length, 0); assert.ok(pasos(Array.from({ length: 13 }, (_, i) => i), () => "x").length <= 10);
});
test("lecciones: cada nota sabe cuándo va", () => {
  const s = songFor("keys", SONGS.find((x) => x.id === "alegria")!); assert.deepEqual(s.map((x) => x.at).slice(-3), [12, 13.5, 14]); assert.deepEqual(rhythmFor("kit", "basico").map((x) => x.at).slice(0, 3), [0, 0.5, 1]); for (const x of SONGS) assert.ok(!x.q || x.q.length === x.notes.length, x.id);
});
test("ataques pegados: se oyen aunque la cuerda siga sonando", () => {
  const sr = 48000, x = new Float32Array(sr * 3), at0 = [0.2, 0.7, 1.2, 1.7, 2.2]; at0.forEach((t, k) => { const f = 110 * 2 ** (k / 12), a = Math.floor(t * sr), z = k < 4 ? Math.floor(at0[k + 1] * sr) : x.length; for (let i = a; i < z; i++) { const u = (i - a) / sr; x[i] = 0.5 * Math.exp(-u * 0.7) * Math.sin(2 * Math.PI * f * u) + 0.12 * Math.exp(-u * 60) * Math.sin(2 * Math.PI * 3100 * u); } });
  const got = new AttackDetector().push(x, sr, 0); for (const t of at0) assert.ok(got.some((g) => Math.abs(g - t) < 0.015), `${t}: ${got}`); assert.ok(got.length <= 7); assert.ok(new OnsetDetector().push(x, sr, 0).length < 5, "el de palmadas no las distingue");
  assert.equal(new AttackDetector().push(new Float32Array(sr), sr, 0).length, 0);
});
test("clic sencillo: acento en el primer tiempo y en cada grupo", () => {
  const sc = new at.model.Score(); for (const [n, d, g] of [[4, 4, null], [7, 8, [3, 2, 2]]] as [number, number, number[] | null][]) { const mb = new at.model.MasterBar(); mb.timeSignatureNumerator = n; mb.timeSignatureDenominator = d; sc.addMasterBar(mb); if (g) setGroups(mb, g); }
  const b = [{ start: 0, end: 3840, masterBar: sc.masterBars[0] }, { start: 3840, end: 7200, masterBar: sc.masterBars[1] }]; assert.deepEqual(clickLevels(b, 5), [5, 2, 3845, 2, 5285, 1, 6245, 1]);
});
test("el cambio al metrónomo de alphaTab sigue teniendo dónde entrar", () => {
  const c = readFileSync("node_modules/@coderline/alphatab/dist/alphaTab.core.mjs", "utf8"); assert.ok(c.includes("this.channelNoteOn(this._metronomeChannel, SynthConstants.MetronomeKey, 95 / 127);"));
});
