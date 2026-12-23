// Una sola forma de abrir el micrófono para toda la app: sin filtros de llamada, con sensibilidad y nivelador.
// El sonido se procesa en el dispositivo y no sale de él.
import { Meter } from "./nivel";

export interface Mic {
  ac: AudioContext; stream: MediaStream;
  /** Señal ya con la sensibilidad aplicada: de aquí leen el detector y la grabación. */
  out: AudioNode; meter: Meter;
  /** Se está grabando: la sensibilidad se queda quieta. */
  locked: boolean; device: string; close(): void;
}
let kind = "voz";
/** Qué se va a oír (guitarra, bajo, voz…): cada instrumento recuerda su sensibilidad. */
export const setMicKind = (k: string) => { kind = k; };
const KEY = "mf:mic";
type Saved = Record<string, { gain: number; auto: boolean }>;
const load = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const profile = (device: string) => `${kind}|${device}`;
export function saveMic(m: Mic) {
  const all = load(); const k = profile(m.device); delete all[k];
  all[k] = { gain: Math.round(m.meter.gain * 100) / 100, auto: m.meter.auto };
  for (const x of Object.keys(all).slice(0, -30)) delete all[x];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin espacio */ }
}
let open: Mic[] = []; const subs = new Set<() => void>();
/** El micrófono abierto en este momento (el último), para dibujar su nivel. */
export const currentMic = (): Mic | null => open[open.length - 1] ?? null;
export function onMic(fn: () => void): () => void { subs.add(fn); return () => { subs.delete(fn); }; }
const tell = () => { document.body.classList.toggle("mic-on", open.length > 0); for (const f of subs) f(); };

export async function openMic(o: { echo?: boolean; ac?: AudioContext } = {}): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !!o.echo, noiseSuppression: false, autoGainControl: false } });
  const ac = o.ac ?? new AudioContext({ latencyHint: "interactive" });
  if (ac.state === "suspended") await ac.resume();
  const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(), g = ac.createGain();
  an.fftSize = 2048; src.connect(an); src.connect(g);
  const device = stream.getAudioTracks()[0]?.label || "micrófono", meter = new Meter(), saved = load()[profile(device)];
  if (saved) { meter.gain = saved.gain; meter.auto = saved.auto; }
  g.gain.value = meter.gain;
  const buf = new Float32Array(an.fftSize);
  const timer = window.setInterval(() => {
    an.getFloatTimeDomainData(buf); meter.push(buf, ac.currentTime, m.locked);
    if (Math.abs(g.gain.value - meter.gain) > 0.005) g.gain.setTargetAtTime(meter.gain, ac.currentTime, 0.02);
  }, 40);
  const m: Mic = { ac, stream, out: g, meter, locked: false, device, close: () => {
    if (!open.includes(m)) return;
    clearInterval(timer); saveMic(m); open = open.filter((x) => x !== m);
    stream.getTracks().forEach((t) => t.stop());
    if (o.ac) { src.disconnect(); g.disconnect(); } else void ac.close();
    tell();
  } };
  open.push(m); tell();
  return m;
}
