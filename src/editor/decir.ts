// El tiempo del cursor en palabras, para el lector de pantalla.
import type { Editor } from "./editor";
import { midiName } from "../score/chords";

const FIG: Record<number, string> = { 1: "redonda", 2: "blanca", 4: "negra", 8: "corchea", 16: "semicorchea", 32: "fusa", 64: "semifusa" };
export function dondeVoy(ed: Editor): string {
  const b = ed.beat, c = ed.cursor; if (!b) return ""; const tab = ed.kind === "tab", n = b.notes.slice().sort((x, y) => y.string - x.string), fig = `${FIG[b.duration] ?? ""}${b.dots ? " con puntillo" : ""}${b.hasTuplet ? " de tresillo" : ""}`;
  const que = !n.length ? `silencio de ${fig}` : `${fig}: ${n.length > 6 ? `${n.length} notas` : n.map((x) => (ed.kind === "drums" ? "golpe" : tab ? `cuerda ${ed.track.staves[0].tuning.length + 1 - x.string} ${x.fret ? `traste ${x.fret}` : "al aire"}` : midiName(x.realValue, ed.sys))).join(", ")}`;
  return `Compás ${c.b + 1}, tiempo ${c.i + 1}, ${que}.${ed.nombre ? ` Acorde ${ed.nombre}.` : ""}${tab ? ` Cuerda ${c.row + 1}.` : ""}`;
}
