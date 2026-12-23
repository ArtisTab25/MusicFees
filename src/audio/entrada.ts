// Por dónde entra el sonido: micrófono, instrumento directo (interfaz o cable) o mezcladora. Un solo ajuste para toda la
// app; se guarda en el dispositivo.
export type Kind = "mic" | "directo" | "mezcla";
export type Channel = "auto" | 1 | 2;
export interface Entrada {
  kind: Kind;
  /** Aparato elegido («» = el que dé el sistema). `n:` adelante = captura propia de la app de Android. */
  device: string; label: string; channel: Channel;
  /** Corte de graves en Hz (0 = sin corte) y zumbido de la corriente que se quita (0, 50 o 60 Hz). */
  hp: number; hum: number;
  /** Tamaño del búfer: corto responde antes; largo no se corta aunque el teléfono esté ocupado. */
  buffer: "corto" | "medio" | "largo";
  /** Volumen con el que te oyes por la app (0 = no). */
  monitor: number;
}
const KEY = "mf:entrada";
export const DEFAULT: Entrada = { kind: "mic", device: "", label: "", channel: "auto", hp: 0, hum: 0, buffer: "medio", monitor: 0 };
/** Lo que conviene a cada forma de conectar; el usuario lo puede cambiar. */
export const PRESET: Record<Kind, Partial<Entrada>> = {
  mic: { channel: "auto", hp: 0, hum: 0, monitor: 0 },
  directo: { channel: "auto", hp: 0, hum: 0, monitor: 0 },
  mezcla: { channel: "auto", hp: 0, hum: 0, monitor: 0 },
};
export const KIND_NAME: Record<Kind, string> = { mic: "Micrófono", directo: "Instrumento directo", mezcla: "Mezcladora" };
export function clean(x: Partial<Entrada> | null): Entrada {
  const o = { ...DEFAULT, ...(x ?? {}) }, one = <T,>(v: T, l: readonly T[], d: T) => (l.includes(v) ? v : d);
  return { kind: one(o.kind, ["mic", "directo", "mezcla"] as const, "mic"), device: String(o.device ?? ""), label: String(o.label ?? ""), channel: one(o.channel, ["auto", 1, 2] as const, "auto"), hp: one(o.hp, [0, 40, 80, 120], 0), hum: one(o.hum, [0, 50, 60], 0), buffer: one(o.buffer, ["corto", "medio", "largo"] as const, "medio"), monitor: Math.max(0, Math.min(1, Number(o.monitor) || 0)) };
}
let mem: Entrada | null = null;
export function entrada(): Entrada { if (!mem) try { mem = clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { mem = { ...DEFAULT }; } return mem!; }
export function setEntrada(p: Partial<Entrada>): Entrada { mem = clean({ ...entrada(), ...p }); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* sin espacio */ } return mem; }
/** Señal por cable: no hay cuarto, ni bocina que se meta, ni ruido que filtrar. */
export const isDirect = () => entrada().kind !== "mic";
export const LATENCY: Record<Entrada["buffer"], AudioContextLatencyCategory> = { corto: "interactive", medio: "balanced", largo: "playback" };
/** Restricciones para abrirla en el navegador. Los filtros de llamada van siempre apagados: aplastan la dinámica. */
export function constraints(e: Entrada, echo = false): MediaTrackConstraints {
  return { echoCancellation: echo && e.kind === "mic", noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, ...(e.device && !e.device.startsWith("n:") ? { deviceId: { exact: e.device } } : {}) };
}
/** Avisos según lo que de verdad se abrió. */
export function problems(e: Entrada, got: { label: string; channels: number; lost: number; secs: number; wrong: boolean }): string[] {
  const l: string[] = [];
  if (got.wrong) l.push(`Pediste «${e.label || "otra entrada"}», pero el sistema abrió «${got.label}».`);
  if (e.kind !== "mic" && /built|internal|integrad|tel[eé]fono|phone|bottom|back mic|camera|c[aá]mara/i.test(got.label)) l.push("Esto parece el micrófono del aparato, no tu cable. Revisa la conexión y vuelve a buscar entradas.");
  if (e.channel === 2 && got.channels < 2) l.push("Esta entrada llega con un solo canal: uso ese.");
  if (got.secs > 1 && got.lost > 0.03) l.push(`Se perdieron ${got.lost.toFixed(2)} s de sonido. Usa el búfer largo o cierra otras apps.`);
  return l;
}
