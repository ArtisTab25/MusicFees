// Escuchar lo que toca el alumno: por MIDI (exacto, también acordes) o por el micrófono (una nota a la vez,
// con YIN, el mismo método que usa el transcriptor para el bajo).

export type Heard = (midis: number[]) => void;
export interface Listener { stop: () => void; kind: "midi" | "mic" }

/** Altura (Hz) de un cuadro de audio con YIN (de Cheveigné y Kawahara, 2002); 0 si no hay nota clara. */
export function yinHz(buf: Float32Array, sr: number, thr = 0.12, fmin = 38, fmax = 1400): number {
  const maxT = Math.min(Math.floor(sr / fmin), buf.length >> 1), minT = Math.max(2, Math.floor(sr / fmax));
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  if (Math.sqrt(rms / buf.length) < 0.008) return 0; // silencio
  const d = new Float32Array(maxT + 1);
  for (let t = 1; t <= maxT; t++) {
    let s = 0;
    for (let i = 0; i < maxT; i++) { const x = buf[i] - buf[i + t]; s += x * x; }
    d[t] = s;
  }
  // Diferencia normalizada acumulada; el primer valle bajo el umbral es el periodo.
  let run = 0;
  for (let t = 1; t <= maxT; t++) { run += d[t]; d[t] = run ? (d[t] * t) / run : 1; }
  for (let t = minT; t < maxT; t++) {
    if (d[t] < thr) {
      while (t + 1 < maxT && d[t + 1] < d[t]) t++;
      // Interpolación parabólica para afinar el periodo.
      const a = d[t - 1], b = d[t], c = d[t + 1] ?? b, den = a + c - 2 * b;
      const tt = den ? t + (a - c) / (2 * den) : t;
      return sr / tt;
    }
  }
  return 0;
}
export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

export async function listenMidi(onNotes: Heard): Promise<Listener> {
  if (!("requestMIDIAccess" in navigator)) throw new Error("Este navegador no permite instrumentos MIDI. Usa Chrome o la app de Android.");
  const access = await navigator.requestMIDIAccess();
  let chord: number[] = [], t0 = 0, timer = 0;
  const onMsg = (e: MIDIMessageEvent) => {
    const d = e.data;
    if (!d || d.length < 3 || (d[0] & 0xf0) !== 0x90 || d[2] === 0) return;
    const now = performance.now();
    if (now - t0 > 60) chord = [];
    t0 = now; chord.push(d[1]);
    clearTimeout(timer);
    // Las notas que llegan juntas (menos de 60 ms) son un acorde.
    timer = window.setTimeout(() => onNotes(chord.slice()), 70);
  };
  const attach = () => { for (const i of access.inputs.values()) i.onmidimessage = onMsg; };
  attach();
  access.onstatechange = attach;
  if (![...access.inputs.values()].length) throw new Error("No encontré instrumentos MIDI conectados.");
  return { kind: "midi", stop: () => { for (const i of access.inputs.values()) i.onmidimessage = null; access.onstatechange = null; clearTimeout(timer); } };
}

export async function listenMic(onNotes: Heard): Promise<Listener> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ac = new AudioContext();
  const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser();
  an.fftSize = 4096;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  let last = -1, same = 0, timer = 0;
  // Una nota cuenta cuando se sostiene unos 100 ms (evita el golpe del ataque y los armónicos sueltos).
  timer = window.setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const hz = yinHz(buf, ac.sampleRate);
    const m = hz ? Math.round(hzToMidi(hz)) : -1;
    if (m === last) same++; else { last = m; same = 0; }
    if (m > 0 && same === 2) onNotes([m]);
  }, 45);
  return { kind: "mic", stop: () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ac.close(); } };
}

/** ¿Lo que se oyó corresponde a lo esperado? MIDI: todas las notas del golpe. Micrófono: una de ellas
 *  (en acordes se acepta la nota que el detector alcanza a oír, normalmente la más grave o la más fuerte). */
export function matches(expected: number[], heard: number[], kind: Listener["kind"]): boolean {
  if (!expected.length || !heard.length) return false;
  if (kind === "midi") return expected.every((m) => heard.includes(m));
  return heard.some((h) => expected.includes(h));
}
