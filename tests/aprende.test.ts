import { test } from "node:test";
import assert from "node:assert/strict";
import { fingerFrets, fingerKeys } from "../src/modules/aprende/fingers";

const fs = (ev: { finger: number }[]) => ev.map((n) => n.finger);
test("aprende: dedos de acordes conocidos", () => {
  // Do mayor abierto (cuerda 1 = grave): 5.ª traste 3, 4.ª traste 2, 2.ª traste 1, al aire 3.ª y 1.ª
  const C = [{ string: 2, fret: 3 }, { string: 3, fret: 2 }, { string: 4, fret: 0 }, { string: 5, fret: 1 }, { string: 6, fret: 0 }];
  assert.deepEqual(fs(fingerFrets([C])[0]), [3, 2, 0, 1, 0]);
  // Fa con cejilla en el traste 1
  const F = [{ string: 1, fret: 1 }, { string: 2, fret: 3 }, { string: 3, fret: 3 }, { string: 4, fret: 2 }, { string: 5, fret: 1 }, { string: 6, fret: 1 }];
  const f = fingerFrets([F])[0];
  assert.deepEqual(fs(f), [1, 3, 4, 2, 1, 1]);
  assert.ok(f[0].barre && f[5].barre);
});
test("aprende: escala en una posición sin saltar", () => {
  // Pentatónica de La en el traste 5: la mano se queda con el índice en el 5.
  const notes = [[6, 5], [6, 8], [5, 5], [5, 7], [4, 5], [4, 7], [3, 5], [3, 7]].map(([s, f]) => [{ string: 7 - s, fret: f }]);
  const r = fingerFrets(notes).map((e) => e[0].finger);
  assert.deepEqual(r, [1, 4, 1, 3, 1, 3, 1, 3]);
});
test("aprende: dedos de piano", () => {
  const C = [{ midi: 60, hand: "R" as const }, { midi: 64, hand: "R" as const }, { midi: 67, hand: "R" as const }];
  assert.deepEqual(fingerKeys([C])[0].map((n) => n.finger), [1, 3, 5]);
  const scale = [60, 62, 64, 65, 67].map((m) => [{ midi: m, hand: "R" as const }]);
  assert.deepEqual(fingerKeys(scale).map((e) => e[0].finger), [1, 2, 3, 4, 5]);
  const lh = [{ midi: 48, hand: "L" as const }, { midi: 52, hand: "L" as const }, { midi: 55, hand: "L" as const }];
  assert.deepEqual(fingerKeys([lh])[0].map((n) => n.finger), [5, 3, 1]);
});

test("aprende: escuchar con YIN y comparar", async () => {
  const { yinHz, hzToMidi, matches } = await import("../src/modules/aprende/listen");
  const sr = 44100, buf = new Float32Array(4096);
  for (const [hz, midi] of [[110, 45], [196, 55], [440, 69], [82.41, 40]] as const) {
    for (let i = 0; i < buf.length; i++) buf[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sr) + 0.2 * Math.sin((4 * Math.PI * hz * i) / sr);
    assert.equal(Math.round(hzToMidi(yinHz(buf, sr))), midi);
  }
  buf.fill(0);
  assert.equal(yinHz(buf, sr), 0, "silencio");
  assert.ok(matches([48, 52, 55], [55], "mic"));
  assert.ok(!matches([48, 52, 55], [48, 52], "midi"));
  assert.ok(matches([48, 52, 55], [55, 52, 48, 60], "midi"));
});

test("aprende: progreso por compás", async () => {
  const { recordBar, summarize, weakSpan } = await import("../src/modules/aprende/progress");
  let s = {};
  s = recordBar(s, 0, true, 100); s = recordBar(s, 1, false, 80); s = recordBar(s, 1, false, 80); s = recordBar(s, 2, false, 80); s = recordBar(s, 2, true, 80); s = recordBar(s, 3, true, 60);
  const r = summarize(s, [0, 1, 2, 3, 4]);
  assert.equal(r.mastered, 1);
  assert.deepEqual(r.weak, [1, 2]);
  assert.deepEqual(weakSpan(r.weak), { s: 1, e: 2 });
});

test("aprende: afinador lee nota y cents", async () => {
  const { readPitch } = await import("../src/modules/aprende/tuner");
  assert.deepEqual(readPitch(440), { midi: 69, cents: 0 });
  assert.deepEqual(readPitch(82.41), { midi: 40, cents: 0 });
  assert.equal(readPitch(446).cents, 23);
  assert.equal(readPitch(435).cents, -20);
});

test("la mano no se estira a lo imposible: ligadas lejos se sueltan, saltos fuera de alcance sin dedo", () => {
  // Compás 30 de «RelaF ed 6»: 2 y 2 ligados de antes y un 12 nuevo. El 12 se toca; los 2 ya no.
  const [a] = fingerFrets([[{ string: 2, fret: 2, held: true }, { string: 3, fret: 2, held: true }, { string: 4, fret: 12 }]]);
  const twelve = a.find((n) => n.fret === 12)!;
  assert.ok(twelve.finger >= 1 && !twelve.out);
  assert.ok(a.filter((n) => n.fret === 2).every((n) => n.out));
  // Sin ligaduras: 2 y 12 juntos no caben en una mano; el que no alcanza queda marcado y sin dedo.
  const [b] = fingerFrets([[{ string: 2, fret: 2 }, { string: 4, fret: 12 }]]);
  assert.equal(b.filter((n) => n.out).length, 1);
  for (const n of b) if (!n.out) assert.ok(n.finger >= 1 && n.finger <= 4);
  // Un acorde normal no cambia.
  const [c] = fingerFrets([[{ string: 5, fret: 3 }, { string: 4, fret: 2 }, { string: 2, fret: 1 }]]);
  assert.deepEqual(c.map((n) => n.finger), [3, 2, 1]);
});

test("latencia: mediana de los toques contra su clic, sin los primeros 4 ni los sueltos", async () => {
  const { estimateLatency } = await import("../src/player/latency");
  const clicks = Array.from({ length: 16 }, (_, i) => 1 + i * 0.6);
  // Toques 180 ms después de cada clic, con ruido, más dos toques perdidos y los primeros desordenados.
  const taps = clicks.map((c, i) => c + 0.18 + ((i * 7) % 5 - 2) * 0.004).concat([2.0, 5.3]);
  taps[0] += 0.25; taps[1] -= 0.1;
  const ms = estimateLatency(clicks, taps)!;
  assert.ok(ms >= 170 && ms <= 190, String(ms));
  assert.equal(estimateLatency(clicks, taps.slice(0, 5)), null, "pocos toques");
  // Quien anticipa el pulso un poco: latencia 0, no negativa.
  assert.equal(estimateLatency(clicks, clicks.map((c) => c - 0.02)), 0);
});
