// Oído en vivo de la «Banda que te sigue»: avisa cada nota con el momento en que empezó, en el reloj del audio.
import { openMic, type Mic } from "../audio/mic";
import { OnsetDetector } from "../practice/metro";
import { hzToMidi, listenMidi, yinHz } from "../modules/aprende/listen";

const WORKLET = `class Viva extends AudioWorkletProcessor{constructor(){super();this.on=true;this.b=new Float32Array(512);this.n=0;this.t=0;this.port.onmessage=()=>{this.on=false}}
process(i){const c=i[0]&&i[0][0];if(c&&this.on){if(!this.n)this.t=currentTime;this.b.set(c,this.n);this.n+=c.length;if(this.n>=512){const b=this.b;this.port.postMessage({t:this.t,b},[b.buffer]);this.b=new Float32Array(512);this.n=0}}return this.on}}registerProcessor("mf-viva",Viva)`;
export interface Ear { stop: () => void; mic: Mic | null }
/** Saca notas de bloques seguidos de audio. Aparte de la pantalla para poder probarlo. */
export class NoteEar {
  private ring = new Float32Array(4096); private det = new OnsetDetector(0.09); private pend: { t: number; tries: number }[] = []; private last = -1; private cand = -1; private same = 0; private lastAt = -1; private frames = 0;
  constructor(private sr: number, private on: (t: number, ps: number[]) => void) {}
  push(b: Float32Array, t: number) {
    // (Las notas graves «respiran» y parecen dos ataques: la misma altura antes de 120 ms no cuenta.)
    this.ring.copyWithin(0, b.length); this.ring.set(b, this.ring.length - b.length); const end = t + b.length / this.sr;
    for (const x of this.det.push(b, this.sr, t)) this.pend.push({ t: x, tries: 0 });
    // La altura se lee 75 ms después del ataque, cuando la nota ya se asentó.
    if (this.pend.length && end - this.pend[0].t >= 0.075 + this.pend[0].tries * 0.03) {
      const p = this.pend[0], m = this.read(); if (m > 0 || p.tries >= 2) { this.pend.shift(); if (m === this.last && p.t - this.lastAt < 0.12) return; this.lastAt = p.t; this.last = m; this.same = 0; this.on(p.t, m > 0 ? [m] : []); } else p.tries++;
    } else if (!this.pend.length && ++this.frames % 3 === 0) {
      // Notas ligadas (voz, violín, sax): cambian de altura sin ataque.
      const m = this.read(); if (m > 0 && m === this.cand) this.same++; else { this.cand = m; this.same = 0; }
      if (m > 0 && this.same === 2 && m !== this.last && end - this.lastAt > 0.12) { this.last = m; this.lastAt = end - 0.09; this.on(end - 0.09, [m]); }
    }
  }
  private read() { const hz = yinHz(this.ring.subarray(this.ring.length - 3072), this.sr); return hz ? Math.round(hzToMidi(hz)) : -1; }
}
export async function openEar(ac: AudioContext, how: "mic" | "midi", on: (t: number, ps: number[]) => void): Promise<Ear> {
  if (how === "midi") { const l = await listenMidi((ps) => on(ac.currentTime - 0.07, ps)); return { stop: l.stop, mic: null }; }
  // El eco se cancela porque la banda puede sonar por la bocina; con audífonos se oye mejor.
  const mic = await openMic({ ac, echo: true });
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })); try { await ac.audioWorklet.addModule(url); } catch (e) { if (!/already/i.test(String(e))) throw e; } finally { URL.revokeObjectURL(url); }
    const node = new AudioWorkletNode(ac, "mf-viva", { numberOfInputs: 1, numberOfOutputs: 0 }), ear = new NoteEar(ac.sampleRate, on); mic.out.connect(node);
    node.port.onmessage = (e: MessageEvent<{ t: number; b: Float32Array }>) => ear.push(e.data.b, e.data.t - mic.info.lag);
    return { mic, stop: () => { node.port.onmessage = null; node.port.postMessage(0); try { mic.out.disconnect(node); } catch { /* ya suelto */ } mic.close(); } };
  } catch (e) { mic.close(); throw e; }
}
