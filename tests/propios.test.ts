import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from "spessasynth_core";
import * as at from "@coderline/alphatab";
import { samplesOf, JARANA } from "../src/sonido/propios";
import { songMidi } from "../src/player/smf"; import { setKitScore } from "../src/player/kit";
import { createSong, applyOp } from "../src/score/model"; import { kitHint } from "../src/score/kits"; import { gmName, OWN_PIECES } from "../src/score/instruments";
const own = readFileSync("public/soundfont/propios.sf3"), main = readFileSync("public/soundfont/GeneralUser-GS.sf3"), ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

test("sonidos propios: el archivo trae sus golpes y notas, y pesa poco", () => {
  const m = samplesOf(new Uint8Array(own)); for (const n of ["cajon_grave2", "cajon_agudo2", "djembe_grave2", "djembe_slap2", "tambora_mano2", "tambora_palo2", "tambora_madera2", "jarana_55", "jarana_91"]) assert.equal(String.fromCharCode(...m.get(n)!.subarray(0, 4)), "OggS", n); assert.ok(own.length < 400_000);
  const b = SoundBankLoader.fromArrayBuffer(ab(own)); assert.deepEqual(b.presets.map((p) => p.name).sort(), ["Cajon", "Djembe", "Jarana", "Tambora"]);
});
test("sonidos propios: cada pista llega al suyo y no al del banco general", async () => {
  const sc = createSong("blank_gtr", 1); applyOp(sc, { k: "trackAdd", preset: "cajon", name: "Cajón" } as never); applyOp(sc, { k: "trackAdd", preset: "jarana", name: "Jarana" } as never); assert.equal(sc.tracks[2].playbackInfo.bank, 90); assert.equal(sc.tracks[2].playbackInfo.program, 25);
  applyOp(sc, { k: "note", t: 2, b: 0, v: 0, i: 0, string: 1, fret: 0 } as never); applyOp(sc, { k: "perc", t: 1, b: 0, v: 0, i: 0, art: 0, midi: 36, on: true } as never);
  setKitScore(sc); const midi = songMidi(sc, new at.Settings()).midi; setKitScore(null);
  const syn = new SpessaSynthProcessor(44100, { effectsEnabled: false }); await syn.processorInitialized; syn.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(ab(main)), "main"); syn.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(ab(own)), "propios");
  assert.ok(BasicMIDI.fromArrayBuffer(midi.slice().buffer as ArrayBuffer).duration > 0); const seq = new SpessaSynthSequencer(syn); seq.skipToFirstNoteOn = false; seq.loopCount = 0; seq.loadNewSongList([BasicMIDI.fromArrayBuffer(midi.slice().buffer as ArrayBuffer)]); seq.currentTime = 0; seq.play(); const L = new Float32Array(128), R = new Float32Array(128); for (let i = 0; i < 400; i++) { seq.processTick(); syn.process(L, R, 0, 128); }
  const names = syn.midiChannels.map((c) => c.preset?.name).filter(Boolean); assert.ok(names.includes("Cajon"), names.join()); assert.ok(names.includes("Jarana"), names.join());
});
test("sonidos propios: elegirlos, dejarlos y sugerirlos por nombre", () => {
  const sc = createSong("blank_gtr", 2); applyOp(sc, { k: "trackProp", t: 0, prop: "program", val: JARANA }); assert.deepEqual([sc.tracks[0].playbackInfo.bank, sc.tracks[0].playbackInfo.program], [90, 25]); applyOp(sc, { k: "trackProp", t: 0, prop: "program", val: 24 }); assert.deepEqual([sc.tracks[0].playbackInfo.bank, sc.tracks[0].playbackInfo.program], [0, 24]);
  applyOp(sc, { k: "instrumentAt", t: 0, b: 1, program: JARANA }); const a = sc.tracks[0].staves[0].bars[1].voices[0].beats[0].automations.map((x) => [x.type, x.value]); assert.deepEqual(a, [[at.model.AutomationType.Bank, 90], [at.model.AutomationType.Instrument, 25]]);
  assert.equal(kitHint("Cajón", [36, 38])!.program, 100); assert.equal(kitHint("Djembé", [])!.program, 101); assert.equal(kitHint("Tambora", [])!.program, 102); assert.equal(gmName(JARANA), "Jarana jarocha"); assert.equal(OWN_PIECES[102].length, 3);
});

test("batería: suena el kit elegido, no la TR-808 que alphaTex deja escrita", () => {
  const prog = (sc: at.model.Score) => { setKitScore(sc); try { return BasicMIDI.fromArrayBuffer(songMidi(sc, new at.Settings()).midi.slice().buffer as ArrayBuffer).tracks.flatMap((t) => t.events).filter((e) => e.statusByte === 0xc9).map((e) => e.data[0]); } finally { setKitScore(null); } };
  const nueva = (id: string) => { const sc = createSong("blank_gtr", 1); applyOp(sc, { k: "trackAdd", preset: id, name: "x" } as never); return sc; };
  for (const [id, k] of [["drums", 0], ["drums_power", 16], ["cajon", 100], ["drums_808", 25]] as [string, number][]) { const sc = nueva(id); assert.ok(prog(sc).every((x) => x === k), `${id}: ${prog(sc)}`); sc.tracks[1].staves[0].bars[0].voices[0].beats[0].automations.push(at.model.Automation.buildInstrumentAutomation(false, 0, 25)); assert.ok(prog(sc).every((x) => x === k), `guardada antes, ${id}: ${prog(sc)}`); }
});
