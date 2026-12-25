// Una sola forma de abrir la entrada de sonido para toda la app: el aparato y canal elegidos, sin filtros de llamada, con
// sensibilidad y nivelador. El sonido se procesa en el dispositivo y no sale de él.
import { Meter } from "./nivel";
import { constraints, entrada, LATENCY, setEntrada, type Entrada } from "./entrada";
import { hasNative, openNative, PRE } from "./nativa";

export interface Mic {
  ac: AudioContext; stream: MediaStream;
  /** Señal ya con canal, filtros y sensibilidad: de aquí leen el detector y la grabación. */
  out: AudioNode; meter: Meter;
  /** Grabando las dos entradas por separado: `out` es la 1 y esta la 2. */
  out2: AudioNode | null;
  /** Se está grabando: la sensibilidad se queda quieta. */
  locked: boolean; device: string; close(): void;
  /** Lo que de verdad se abrió. */
  info: { channels: number; rate: number; /** segundos que tarda en entrar */ lag: number; wrong: boolean; native: boolean };
  /** Pico de cada canal en este momento (para ver por cuál llega). */
  peaks(): number[];
  setMonitor(v: number): void;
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
/** Nivel guardado de un instrumento en un aparato, para las sesiones. */
export const micLevel = (what: string, device: string) => load()[`${what}|${device}`] ?? null;
export function setMicLevel(what: string, device: string, v: { gain: number; auto: boolean }) { const all = load(); all[`${what}|${device}`] = v; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin espacio */ } }
let open: Mic[] = []; const subs = new Set<() => void>(), lostSubs = new Set<(why: string) => void>();
/** La entrada abierta en este momento (la última), para dibujar su nivel. */
export const currentMic = (): Mic | null => open[open.length - 1] ?? null;
export function onMic(fn: () => void): () => void { subs.add(fn); return () => { subs.delete(fn); }; }
/** Se desconectó el cable o el sistema quitó la entrada mientras se usaba. */
export function onMicLost(fn: (why: string) => void): () => void { lostSubs.add(fn); return () => { lostSubs.delete(fn); }; }
const tell = () => { document.body.classList.toggle("mic-on", open.length > 0); for (const f of subs) f(); };

/** Mensaje claro según por qué no se pudo abrir. */
export function micError(e: unknown): string {
  const n = (e as { name?: string })?.name ?? "";
  if (n === "NotAllowedError" || n === "SecurityError") return "No tengo permiso para usar la entrada de sonido. Actívalo en los permisos de la app o del navegador.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "No encontré la entrada elegida. Revisa el cable o elige otra en «Entrada de sonido».";
  if (n === "NotReadableError" || n === "AbortError") return "Otra app está usando la entrada de sonido. Ciérrala y vuelve a intentar.";
  return "No pude usar la entrada de sonido. Revisa el permiso de la app.";
}
async function getStream(e: Entrada, echo: boolean): Promise<{ stream: MediaStream; wrong: boolean }> {
  try { return { stream: await navigator.mediaDevices.getUserMedia({ audio: constraints(e, echo) }), wrong: false }; }
  catch (err) {
    const n = (err as Error).name; if (!e.device || (n !== "OverconstrainedError" && n !== "NotFoundError")) throw err;
    // El identificador cambia al reconectar: se busca por su nombre antes de rendirse.
    const same = (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === "audioinput" && d.label && d.label === e.label);
    if (same) { setEntrada({ device: same.deviceId }); return { stream: await navigator.mediaDevices.getUserMedia({ audio: constraints({ ...e, device: same.deviceId }, echo) }), wrong: false }; }
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: constraints({ ...e, device: "" }, echo) }), wrong: true };
  }
}
export async function openMic(o: { echo?: boolean; ac?: AudioContext; two?: boolean } = {}): Promise<Mic> {
  const cfg = entrada(), native = cfg.device.startsWith("n:") && hasNative();
  const ac = o.ac ?? new AudioContext({ latencyHint: LATENCY[cfg.buffer] }), lose = (why: string) => { if (open.includes(m)) for (const f of lostSubs) f(why); };
  let stream = new MediaStream(), src: AudioNode, channels = 1, rate = ac.sampleRate, device = "micrófono", wrong = false, lag = ac.baseLatency || 0, shut = () => {};
  try {
    if (native) {
      // El permiso se pide igual que siempre; después graba la captura propia con el aparato elegido.
      const ask = await navigator.mediaDevices.getUserMedia({ audio: true }); ask.getTracks().forEach((t) => t.stop());
      if (ac.state === "suspended") await ac.resume();
      const n = await openNative(ac, Number(cfg.device.slice(2)), lose); src = n.node; channels = n.channels; rate = n.rate; device = n.label; wrong = n.wrong; lag = PRE + 0.02; shut = n.close;
      const d = ac.createMediaStreamDestination(); src.connect(d); stream = d.stream;
    } else {
      const g = await getStream(cfg.device.startsWith("n:") ? { ...cfg, device: "" } : cfg, !!o.echo); stream = g.stream; wrong = g.wrong || cfg.device.startsWith("n:");
      if (ac.state === "suspended") await ac.resume();
      const t = stream.getAudioTracks()[0], st = t?.getSettings?.() ?? {}; src = ac.createMediaStreamSource(stream); channels = st.channelCount ?? 1; rate = st.sampleRate ?? ac.sampleRate; device = t?.label || device;
      lag += (st as { latency?: number }).latency ?? 0; if (t) t.onended = () => lose("Se desconectó la entrada de sonido.");
      shut = () => stream.getTracks().forEach((x) => x.stop());
    }
  } catch (e) { stream.getTracks().forEach((t) => t.stop()); if (!o.ac) void ac.close(); throw e; }
  // Canal: «auto» suma los dos (una guitarra en la entrada 1 llega igual); si no, solo el elegido.
  const split = ac.createChannelSplitter(2), one = ac.createGain(), an = ac.createAnalyser(), pk = [ac.createAnalyser(), ac.createAnalyser()], g = ac.createGain(), two = !!o.two && channels > 1, g2 = two ? ac.createGain() : null, nodes: AudioNode[] = [split, one, g, ...(g2 ? [g2] : [])];
  one.channelCount = 1; one.channelCountMode = "explicit"; src.connect(split); pk.forEach((a, i) => { a.fftSize = 1024; if (i < channels) split.connect(a, i); });
  if (two) split.connect(one, 0); else if (cfg.channel === "auto" || channels < 2) src.connect(one); else split.connect(one, cfg.channel - 1);
  const filters = (from: AudioNode): AudioNode => { let last = from; const add = (type: BiquadFilterType, f: number, Q: number) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; last.connect(b); last = b; nodes.push(b); };
  if (cfg.hp) add("highpass", cfg.hp, 0.707); if (cfg.hum) for (const k of [1, 2, 3]) add("notch", cfg.hum * k, 18 * k); return last; }, last = filters(one);
  an.fftSize = 2048; last.connect(an); last.connect(g);
  if (g2) { const b = ac.createGain(); b.channelCount = 1; b.channelCountMode = "explicit"; split.connect(b, 1); nodes.push(b); const l2 = filters(b); l2.connect(an); l2.connect(g2); }
  const mon = ac.createGain(); mon.gain.value = cfg.monitor; g.connect(mon); if (cfg.monitor > 0) mon.connect(ac.destination);
  const meter = new Meter(), saved = load()[profile(device)];
  if (saved) { meter.gain = saved.gain; meter.auto = saved.auto; }
  g.gain.value = meter.gain; if (g2) g2.gain.value = meter.gain;
  const buf = new Float32Array(an.fftSize), pb = new Float32Array(1024);
  const timer = window.setInterval(() => {
    an.getFloatTimeDomainData(buf); meter.push(buf, ac.currentTime, m.locked);
    if (Math.abs(g.gain.value - meter.gain) > 0.005) for (const x of g2 ? [g, g2] : [g]) x.gain.setTargetAtTime(meter.gain, ac.currentTime, 0.02);
  }, 40);
  const m: Mic = {
    ac, stream, out: g, out2: g2, meter, locked: false, device, info: { channels, rate, lag, wrong, native },
    peaks: () => pk.slice(0, Math.max(1, Math.min(2, channels))).map((a) => { a.getFloatTimeDomainData(pb); let p = 0; for (const v of pb) p = Math.max(p, Math.abs(v)); return p; }),
    setMonitor: (v) => { mon.gain.value = v; mon.disconnect(); if (v > 0) mon.connect(ac.destination); },
    close: () => {
      if (!open.includes(m)) return;
      clearInterval(timer); saveMic(m); open = open.filter((x) => x !== m); shut();
      if (o.ac) { src.disconnect(); nodes.forEach((x) => x.disconnect()); mon.disconnect(); } else void ac.close();
      tell();
    },
  };
  open.push(m); tell();
  return m;
}
