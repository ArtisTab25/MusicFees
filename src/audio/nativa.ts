// Captura propia de la app de Android. Hay teléfonos donde el navegador muestra la interfaz USB en la lista pero sigue
// grabando con el micrófono interno; aquí se le pide el aparato directo al sistema (android/…/EntradaPlugin.java).
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface NativeDevice { id: number; name: string; type: string; channels: number }
interface EntradaPlugin {
  list(): Promise<{ devices: NativeDevice[] }>;
  start(o: { id: number }): Promise<{ rate: number; channels: number; routed: string; routedId: number }>;
  stop(): Promise<void>;
  addListener(ev: "audio", fn: (e: { d: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "lost", fn: (e: { why: string }) => void): Promise<PluginListenerHandle>;
}
const P = registerPlugin<EntradaPlugin>("Entrada");
export const hasNative = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Entrada");
export const nativeDevices = async (): Promise<NativeDevice[]> => { if (!hasNative()) return []; try { return (await P.list()).devices; } catch { return []; } };
/** De base64 (16 bits, canales intercalados) a muestras. */
export function decodePcm(b64: string): Float32Array { const s = atob(b64), n = s.length >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) { let v = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8); if (v > 32767) v -= 65536; x[i] = v / 32768; } return x; }

/** Lo que llega se guarda en una fila y sale parejo. `PRE`: segundos de colchón; se descuentan como latencia. */
export const PRE = 0.12;
const WORKLET = `class Nat extends AudioWorkletProcessor{constructor(o){super();const p=o.processorOptions;this.c=p.ch;this.r=p.rate/sampleRate;this.N=Math.ceil(p.rate*2);this.b=new Float32Array(this.N*this.c);this.w=0;this.p=0;this.go=false;this.pre=p.pre*p.rate;
this.port.onmessage=e=>{const x=e.data,n=x.length/this.c;for(let i=0;i<n;i++){const k=((this.w+i)%this.N)*this.c;for(let c=0;c<this.c;c++)this.b[k+c]=x[i*this.c+c]}this.w+=n;const q=this.w-this.p;if(!this.go&&q>=this.pre)this.go=true;if(q>this.pre*4)this.p=this.w-this.pre}}
process(i,o){const out=o[0],n=out[0].length;if(!this.go)return true;if(this.w-this.p<n*this.r+2){this.go=false;return true}
for(let j=0;j<n;j++){const f=Math.floor(this.p),t=this.p-f,a=(f%this.N)*this.c,b=((f+1)%this.N)*this.c;for(let c=0;c<out.length;c++){const h=Math.min(c,this.c-1);out[c][j]=this.b[a+h]*(1-t)+this.b[b+h]*t}this.p+=this.r}return true}}registerProcessor("mf-nativa",Nat);`;
export interface NativeInput { node: AudioNode; channels: number; rate: number; label: string; wrong: boolean; close(): void }
export async function openNative(ac: AudioContext, id: number, onLost: (why: string) => void): Promise<NativeInput> {
  const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })); await ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
  let node: AudioWorkletNode | null = null; const early: Float32Array[] = [];
  const a = await P.addListener("audio", (e) => { const x = decodePcm(e.d); if (node) node.port.postMessage(x, [x.buffer]); else early.push(x); }), l = await P.addListener("lost", (e) => onLost(e.why));
  const off = () => { void a.remove(); void l.remove(); };
  try {
    const r = await P.start({ id }); node = new AudioWorkletNode(ac, "mf-nativa", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [Math.min(2, r.channels)], processorOptions: { ch: r.channels, rate: r.rate, pre: PRE } });
    for (const x of early) node.port.postMessage(x, [x.buffer]); const nd = node;
    return { node, channels: r.channels, rate: r.rate, label: r.routed, wrong: r.routedId !== id, close: () => { off(); void P.stop(); nd.disconnect(); } };
  } catch (e) { off(); throw e; }
}
