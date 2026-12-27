// Varias pistas de percusión en la misma canción: cada una con su canal, su kit y su silencio.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import * as at from "@coderline/alphatab"; import { BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from "spessasynth_core";
import { songMidi } from "../src/player/smf"; import { callada, channelsOf, drumChannels, drumsOff, reparte } from "../src/player/canales"; import { finishScore } from "../src/score/model"; import { drumNotes, fixName, kitHint } from "../src/score/kits";
const tex = (s: string) => { const i = new at.importer.AlphaTexImporter(); i.initFromString(s, new at.Settings()); const sc = i.readScore(); sc.finish(new at.Settings()); return sc; };
/** La misma canción armada a mano: articulaciones por número, como las trae un Guitar Pro viejo. */
function armada() {
  const sc = tex(`\\tempo 120 . \\track "Guitarra" 3.3.4 r r r | r.1 \\track "Batería" 1.1.4 1.1 1.1 1.1 | r.1 \\track "Percusi\ufffdn" r.2 r.2 | 1.1.4 1.1 1.1 1.1`);
  for (const [t, l] of [[1, [36, 38]], [2, [63, 64]]] as const) { const st = sc.tracks[t].staves[0]; st.isPercussion = true; let i = 0; for (const b of st.bars) for (const x of b.voices[0].beats) for (const n of x.notes) { n.percussionArticulation = l[i++ % 2]; n.string = -1; n.fret = -1; } }
  sc.finish(new at.Settings()); for (const t of [1, 2]) { sc.tracks[t].playbackInfo.primaryChannel = 9; sc.tracks[t].playbackInfo.secondaryChannel = 9; } return sc;
}
const sf = readFileSync("public/soundfont/sonivox.sf2"), bank = SoundBankLoader.fromArrayBuffer(sf.buffer.slice(sf.byteOffset, sf.byteOffset + sf.byteLength) as ArrayBuffer);
async function level(midi: Uint8Array, from: number, to: number) {
  const sr = 22050, syn = new SpessaSynthProcessor(sr, { effectsEnabled: false, eventsEnabled: false } as never); await syn.processorInitialized; syn.soundBankManager.addSoundBank(bank, "main");
  const seq = new SpessaSynthSequencer(syn); seq.skipToFirstNoteOn = false; seq.loadNewSongList([BasicMIDI.fromArrayBuffer(midi.slice().buffer as ArrayBuffer)]); seq.skipToFirstNoteOn = false; seq.currentTime = 0; seq.play();
  let sum = 0, n = 0, zc = 0, last = 0; for (let at = 0; at < to * sr; at += 128) { const L = new Float32Array(128), R = new Float32Array(128); seq.processTick(); syn.process(L, R, 0, 128); if (at >= from * sr) for (const v of L) { sum += v * v; n++; if (v * last < 0) zc++; last = v || last; } } return { rms: Math.sqrt(sum / n), zc: zc / n };
}
test("cada percusión lleva su canal, y las pistas con altura conservan el suyo", () => {
  const sc = armada(), m = drumChannels(sc); assert.equal(m.get(1), 9); assert.notEqual(m.get(2), 9); const mel = channelsOf(sc, sc.tracks[0]); assert.ok(!mel.includes(m.get(2)!) && !mel.includes(9)); assert.deepEqual(channelsOf(sc, sc.tracks[2]), [m.get(2)]);
  const notes = new Map<number, number>(), bm = BasicMIDI.fromArrayBuffer(songMidi(sc, new at.Settings()).midi.slice().buffer as ArrayBuffer); for (const t of bm.tracks) for (const e of t.events) if ((e.statusByte & 0xf0) === 0x90 && e.data[1] > 0) notes.set(e.statusByte & 15, (notes.get(e.statusByte & 15) ?? 0) + 1);
  assert.equal(notes.get(9), 4); assert.equal(notes.get(m.get(2)!), 4);
});
test("la segunda percusión suena como percusión, no como piano", async () => {
  const sc = armada(), solo2 = songMidi(sc, new at.Settings(), (t) => t === 2), ref = songMidi(sc, new at.Settings(), (t) => t === 2, true); // `ref`: por el canal 9 de siempre
  const a = await level(solo2.midi, 2, 4), b = await level(ref.midi, 2, 4); assert.ok(a.rms > 0.002, `suena (${a.rms})`); assert.ok(Math.abs(a.rms / b.rms - 1) < 0.15 && Math.abs(a.zc / b.zc - 1) < 0.15, `igual que en el canal 9: ${JSON.stringify([a, b])}`);
});
test("quién se calla: silencio, «solo» ajeno, y qué quitar del canal compartido", () => {
  const sc = armada(); assert.equal(drumsOff(sc).size, 0); sc.tracks[2].playbackInfo.isSolo = true; assert.deepEqual([...drumsOff(sc)], [1]); assert.equal(callada(sc, 1), "solo"); assert.equal(callada(sc, 2), null);
  sc.tracks[2].playbackInfo.isSolo = false; sc.tracks[1].playbackInfo.isMute = true; assert.deepEqual([...drumsOff(sc)], [1]); assert.equal(callada(sc, 1), "silencio"); sc.tracks[2].playbackInfo.volume = 0; assert.equal(callada(sc, 2), "volumen");
});
test("con muchas pistas no se acaban los canales: la que no cabe comparte el 9", () => {
  const sc = armada(); for (let i = 0; i < 6; i++) { const t = tex(". 3.3.1").tracks[0]; sc.addTrack(t); t.playbackInfo.primaryChannel = (i * 2 + 2) % 16; t.playbackInfo.secondaryChannel = (i * 2 + 3) % 16; } const m = drumChannels(sc); assert.equal(m.get(1), 9); assert.ok(m.get(2)! >= 0 && m.get(2)! < 16);
});
test("kit sugerido y nombres dañados", () => {
  const sc = armada(); assert.deepEqual(drumNotes(sc.tracks[2]), [63, 64, 63, 64]); const k = kitHint("Percusión", [63, 64, 65, 66])!; assert.equal(k.id, "latin"); assert.match(k.why, /congas y timbal/);
  assert.equal(kitHint("Batería", [36, 38, 42])!.id, "drums"); assert.equal(kitHint("DJ", [36])!.program, 25); assert.equal(kitHint("Batería", []), null);
  assert.equal(fixName("Percusi\ufffdn"), "Percusión"); assert.equal(fixName("BATER\ufffdA 2"), "BATERÍA 2"); assert.equal(fixName("Guitarra El\ufffdctrica"), "Guitarra Eléctrica"); assert.equal(fixName("X\ufffdq"), null); assert.equal(fixName("Bajo"), null);
});
test("diez pistas: ninguna le cambia el instrumento a otra", () => {
  const P = [29, 27, 33, 16, 52, 61, 48, 89, 0, 7], sc = tex(P.map((p, i) => `\\track "P${i}" \\staff {tabs} \\instrument ${p} \\tuning (E4 B3 G3 D3 A2 E2) :8 ${i % 3 ? "5.3" : "5.3{b (0 4)}"} 5.3 7.3 5.3 5.3 7.3 5.3 7.3 |`).join("\n")), m = reparte(sc);
  assert.equal(new Set([...m.values()].map((c) => c[0])).size, 10); const own = new Map<number, number>(); for (const [t, cs] of m) for (const c of cs) { assert.ok(c >= 0 && c < 16 && c !== 9); assert.ok(!own.has(c) || own.get(c) === t); own.set(c, t); }
  const bm = BasicMIDI.fromArrayBuffer(songMidi(sc, new at.Settings()).midi.slice().buffer as ArrayBuffer), prog = new Map<number, Set<number>>(); for (const t of bm.tracks) for (const e of t.events) if ((e.statusByte & 0xf0) === 0xc0) { const c = e.statusByte & 15; prog.set(c, (prog.get(c) ?? new Set()).add(e.data[0])); }
  for (const [t, cs] of m) for (const c of cs) assert.deepEqual([...(prog.get(c) ?? [])].filter((x) => x !== P[t]), [], `canal ${c}, pista ${t}`);
  // Con el sintetizador normal, dos pistas guardadas en el mismo canal se separan al abrir la canción.
  for (const t of sc.tracks) { t.playbackInfo.primaryChannel %= 16; t.playbackInfo.secondaryChannel %= 16; } finishScore(sc); const all = sc.tracks.flatMap((t) => [t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel]); assert.equal(new Set(all).size, 20); assert.ok(!all.includes(9));
});
