// Guía hablada: dice dedo, cuerda y traste mientras practicas. Usa la voz del navegador o la del sistema en Android.
import { Capacitor, registerPlugin } from "@capacitor/core";
interface P { prepare(): Promise<{ ok: boolean }>; speak(o: { text: string; rate?: number }): Promise<{ id: string }>; stop(): Promise<void>; addListener(e: "done", f: (x: { id: string }) => void): Promise<unknown> }
const N = registerPlugin<P>("Habla"); let busy = false, voice: SpeechSynthesisVoice | null = null, ready = false, last = 0;
/** Prepara la voz. Devuelve por qué no se puede, o null si está lista. */
export async function prepara(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) { try { if (!ready) void N.addListener("done", () => { busy = false; }); ready = (await N.prepare()).ok; } catch { ready = false; } return ready ? null : "Este teléfono no tiene voz en español. Se instala en Ajustes → Idioma → Salida de texto a voz."; }
  if (!("speechSynthesis" in window)) return "Este navegador no puede hablar."; const S = speechSynthesis; let l = S.getVoices(); if (!l.length) { await new Promise<void>((r) => { const t = setTimeout(r, 1500); S.addEventListener("voiceschanged", () => { clearTimeout(t); r(); }, { once: true }); }); l = S.getVoices(); }
  voice = l.find((v) => /^es[-_](MX|US|419)/i.test(v.lang)) ?? l.find((v) => /^es/i.test(v.lang)) ?? null; return voice || !l.length ? null : "No encontré una voz en español en este equipo.";
}
/** Dice el texto. Con `wait`, solo si ya terminó lo anterior (para no encimarse mientras suena la canción). */
export function di(text: string, wait = false) {
  if (!text) return; if (wait && busy && Date.now() - last < 6000) return; busy = true; last = Date.now(); if (Capacitor.isNativePlatform()) { void N.speak({ text, rate: 1.25 }).catch(() => { busy = false; }); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = voice?.lang ?? "es-MX"; if (voice) u.voice = voice; u.rate = 1.25; u.onend = u.onerror = () => { busy = false; }; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
export function calla() { busy = false; if (Capacitor.isNativePlatform()) void N.stop().catch(() => {}); else if ("speechSynthesis" in window) speechSynthesis.cancel(); }

const DEDO = ["", "índice", "medio", "anular", "meñique"], CU = ["", "primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "séptima", "octava"];
/** Cuerdas con trastes, de la más grave a la más aguda. `n` = cuántas cuerdas tiene. */
export function diTrastes(l: { string: number; fret: number; finger?: number; barre?: boolean }[], n: number): string {
  const x = l.slice().sort((a, b) => a.string - b.string), cu = (s: number) => CU[n - s + 1] ?? `cuerda ${n - s + 1}`; if (!x.length) return "";
  if (x.length === 1) { const [q] = x; return q.fret ? `${q.finger ? `${DEDO[q.finger]}, ` : ""}${cu(q.string)}, traste ${q.fret}` : `${cu(q.string)} al aire`; }
  const bar = x.filter((q) => q.barre), low = bar.length ? Math.min(...bar.map((q) => q.fret)) : 0, rest = x.filter((q) => !q.barre && q.fret), open = x.filter((q) => !q.fret); return [bar.length ? `cejilla en el ${low}` : "", ...rest.map((q) => `${q.finger ? DEDO[q.finger] : "dedo"} en ${cu(q.string)} ${q.fret}`), open.length ? `${open.map((q) => cu(q.string)).join(" y ")} al aire` : ""].filter(Boolean).join("; ");
}
const TECLA = ["", "pulgar", "índice", "medio", "anular", "meñique"];
export function diTeclas(l: { midi: number; finger: number; hand: "R" | "L" }[], name: (m: number) => string): string { return (["L", "R"] as const).map((h) => { const x = l.filter((q) => q.hand === h).sort((a, b) => a.midi - b.midi); return x.length ? `${h === "R" ? "Derecha" : "Izquierda"}: ${x.map((q) => `${q.finger ? TECLA[q.finger] : ""} ${name(q.midi)}`.trim()).join(", ")}` : ""; }).filter(Boolean).join(". "); }
/** Quita símbolos que la voz lee mal. */
export const limpia = (t: string) => t.replace(/[⊓∨·]/g, ",").replace(/♯/g, " sostenido").replace(/♭/g, " bemol").replace(/½/g, " medio ").replace(/\s*\+\s*/g, " y ").replace(/(\p{L})-?\d\b/gu, "$1").replace(/\s+/g, " ").trim();
