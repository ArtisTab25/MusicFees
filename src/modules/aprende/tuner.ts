// Afinador: escucha por el micrófono y dice la nota más cercana y cuántos cents está arriba o abajo.
// Se usa entre piezas en Tocar en vivo y en Aprender (mismo detector YIN del modo espera).
import { addLayer } from "../../ui/nav";
import { yinHz, hzToMidi } from "./listen";
import { openMic, type Mic } from "../../audio/mic";
import { levelBar } from "../../audio/nivelUi";

const NAMES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const EN = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** Nota más cercana y desviación en cents (−50…+50) para una frecuencia. */
export function readPitch(hz: number, a4 = 440): { midi: number; cents: number } {
  const m = 69 + 12 * Math.log2(hz / a4), midi = Math.round(m);
  return { midi, cents: Math.round((m - midi) * 100) };
}

/** Abre el afinador encima de todo. Devuelve una función para cerrarlo. */
export async function openTuner(opts: { latin: boolean; /** «Atrás» lo cierra (En vivo ya lo hace por su cuenta) */ nav?: boolean; onClose?: () => void; toast: (m: string, err?: boolean) => void }): Promise<() => void> {
  let mic: Mic;
  try { mic = await openMic(); }
  catch { opts.toast("Para afinar necesito el micrófono: revisa el permiso.", true); return () => {}; }
  const ac = mic.ac, an = ac.createAnalyser();
  an.fftSize = 4096;
  mic.out.connect(an);
  const buf = new Float32Array(an.fftSize);
  const name = document.createElement("b"), cents = document.createElement("span"), needle = document.createElement("i"), hzEl = document.createElement("small");
  const box = document.createElement("div");
  box.className = "mf-tuner";
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Afinador");
  const scale = document.createElement("div"); scale.className = "scale"; scale.append(needle);
  const close = document.createElement("button"); close.className = "ghost"; close.textContent = "Cerrar";
  const head = document.createElement("small"); head.textContent = "Afinador · toca una cuerda sola";
  const live = document.createElement("div"); live.setAttribute("aria-live", "polite"); live.append(name, cents);
  box.append(head, live, scale, hzEl, levelBar({ compact: true }), close);
  document.body.append(box); const off = addLayer({ depth: () => (opts.nav && box.isConnected ? 1 : 0), back: () => shut(), z: 8 });
  const names = opts.latin ? NAMES : EN;
  // Suavizado: mediana de las últimas lecturas para que la aguja no tiemble.
  const hist: number[] = [];
  let quiet = 0;
  const timer = window.setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const hz = yinHz(buf, ac.sampleRate, 0.1, 30, 1500);
    if (!hz) { if (++quiet > 20) { box.classList.remove("ok"); name.textContent = "—"; cents.textContent = ""; } return; }
    quiet = 0;
    hist.push(hz); if (hist.length > 5) hist.shift();
    const med = hist.slice().sort((a, b) => a - b)[Math.floor(hist.length / 2)];
    const r = readPitch(med);
    name.textContent = `${names[((r.midi % 12) + 12) % 12]}${Math.floor(r.midi / 12) - 1}`;
    cents.textContent = r.cents === 0 ? " afinada" : ` ${r.cents > 0 ? "+" : ""}${r.cents} cents ${r.cents > 0 ? "(alta: aflójala)" : "(baja: apriétala)"}`;
    needle.style.left = `${50 + Math.max(-50, Math.min(50, r.cents))}%`;
    box.classList.toggle("ok", Math.abs(r.cents) <= 4);
    hzEl.textContent = `${med.toFixed(1)} Hz · MIDI ${Math.round(hzToMidi(med))}`;
  }, 60);
  const shut = () => { clearInterval(timer); mic.close(); box.remove(); off(); opts.onClose?.(); };
  close.onclick = shut;
  return shut;
}
