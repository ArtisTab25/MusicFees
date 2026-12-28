// Genera el sonido de una pista con el mismo sintetizador que toca en vivo, tan rápido como dé el equipo.
import { BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer, type BasicSoundBank } from "spessasynth_core";
export interface RenderIn { id: number; bank?: ArrayBuffer; own?: ArrayBuffer; midi: Uint8Array; sr: number; light: boolean }
export type RenderOut = { id: number; pct: number } | { id: number; pcm: Float32Array } | { id: number; err: string };
let bank: BasicSoundBank | null = null, own: BasicSoundBank | null = null;
const post = (m: RenderOut, t: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t), N = 128, RELEASE = 1.5;
self.onmessage = async (e: MessageEvent<RenderIn>) => {
  const { id, midi, sr, light } = e.data; try {
    if (e.data.bank) bank = SoundBankLoader.fromArrayBuffer(e.data.bank); if (e.data.own) own = SoundBankLoader.fromArrayBuffer(e.data.own); if (!bank) throw new Error("sin banco de sonidos");
    const syn = new SpessaSynthProcessor(sr, { effectsEnabled: false, eventsEnabled: false }); await syn.processorInitialized; syn.soundBankManager.addSoundBank(bank, "main"); if (own) syn.soundBankManager.addSoundBank(own, "propios"); syn.setSystemParameter("effectsEnabled", false); if (light) { syn.setSystemParameter("voiceCap", 96); syn.setSystemParameter("interpolationType", 0); }
    const seq = new SpessaSynthSequencer(syn); seq.skipToFirstNoteOn = false; seq.loopCount = 0; seq.loadNewSongList([BasicMIDI.fromArrayBuffer(midi.slice().buffer as ArrayBuffer)]); seq.skipToFirstNoteOn = false; seq.currentTime = 0; seq.play();
    const n = Math.ceil((seq.duration + RELEASE) * sr), pcm = new Float32Array(n * 2), L = new Float32Array(N), R = new Float32Array(N); let last = 0;
    for (let at = 0; at < n; at += N) { L.fill(0); R.fill(0); seq.processTick(); syn.process(L, R, 0, N); const m = Math.min(N, n - at); for (let i = 0; i < m; i++) { pcm[(at + i) * 2] = L[i]; pcm[(at + i) * 2 + 1] = R[i]; } const p = Math.floor((at / n) * 20); if (p > last) { last = p; post({ id, pct: p * 5 }); } }
    post({ id, pcm }, [pcm.buffer]);
  } catch (x) { post({ id, err: (x as Error).message }); }
};
