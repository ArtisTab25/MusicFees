// Qué es cada renglón de una hoja leída (acordes, letra, tablatura, sección, nota) y cómo se juntan varias capturas de
// la misma canción. Texto puro: sirve igual si viene de una imagen, de un PDF o pegado.
import { isChordLine, SECTION_RE } from "../modules/escenario/chart";

export type Kind = "titulo" | "artista" | "seccion" | "acordes" | "letra" | "tab" | "nota" | "nada";
export const KINDS: [Kind, string][] = [["acordes", "Acordes"], ["letra", "Letra"], ["tab", "Tablatura"], ["seccion", "Sección"], ["nota", "Nota"], ["titulo", "Título"], ["artista", "Artista"], ["nada", "No usar"]];
export interface Row {
  kind: Kind; text: string;
  /** Seguridad de la lectura, 0–100. */
  conf: number;
  /** De qué imagen salió y dónde está en ella. */
  page?: number; y0?: number; y1?: number;
  /** Alto de la letra, en la imagen. */
  size?: number;
}
/** Un renglón por debajo de esto se marca en ámbar. */
export const SURE = 72;

const dashes = (s: string) => (s.match(/[-–—_=]/g) ?? []).length;
/** ¿Es una cuerda de una tablatura escrita con guiones? */
export function isTabLine(l: string): boolean {
  const s = l.trim(); if (s.length < 8 || /={6}/.test(s)) return false;
  const body = s.replace(/^[A-Ga-g][#b♯♭]?\s*\d?\s*[|:)\]]?\s*/, ""), d = dashes(body);
  return d >= 5 && d / body.replace(/\s/g, "").length >= 0.3 && /^[-–—_|:\dhpbrtsvxXoO~/\\()<>[\]*.^\s]+$/.test(body.replace(/\s*[(x×]?\s*\d+\s*(veces|x)\s*\)?$/i, ""));
}
/** «G#m/C#m/D#m/E» o «G-C-D-G»: varios acordes seguidos en un renglón, sin espacios. */
export function openRun(l: string): string {
  const s = l.trim(); if (/\s/.test(s.replace(/\s*[-–/]\s*/g, "")) || isTabLine(l)) return l;
  const parts = s.split(/\s*[-–/]\s*/).filter(Boolean); if (parts.length < 3 || !isChordLine(parts.join(" "))) return l;
  return l.slice(0, l.length - l.trimStart().length) + parts.join("  ");
}
const HOWTO = /\b(capo|cejilla|traste|afinaci[oó]n|rasgueo|rasguea|acordes?|se toca|la tocas|lo tocas|t[oó]quen|toquen|repites?|repetir|veces|intro que|solo:|ritmo|tempo|tablatura|transcri|fichero|by|por:|@|https?:|www\.)/i;
const CLOCK = /^\W*\d{1,2}:\d{2}\b/;

/** Pone nombre a cada renglón. `size`: alto de la letra de cada uno, si viene de una imagen (para hallar el título). */
export function classify(lines: { text: string; conf?: number; page?: number; y0?: number; y1?: number; size?: number; kind?: Kind }[], o: { title?: boolean } = {}): Row[] {
  const sizes = lines.filter((l) => !l.kind).map((l) => l.size ?? 0).filter(Boolean).sort((a, b) => a - b), mid = sizes[Math.floor(sizes.length / 2)] ?? 0;
  const out: Row[] = [];
  let songOn = false;
  lines.forEach((l) => {
    const text = l.kind === "tab" ? l.text.trimEnd() : openRun(l.text.replace(/\t/g, "    ").trimEnd()); if (!text.trim()) return;
    const t = text.trim();
    let kind: Kind = l.kind ?? (isTabLine(text) ? "tab" : isChordLine(text) ? "acordes" : SECTION_RE.test(t) && !/^[A-D]$/.test(t) ? "seccion" : /^[^\p{L}\p{N}]+$/u.test(t) || (t.match(/[=_—–\-*]/g)?.length ?? 0) > t.length * 0.6 ? "nada" : "letra");
    // Antes del primer acorde, o si habla de cómo se toca, es una nota y no letra.
    if (kind === "letra" && (HOWTO.test(t) || (!songOn && t.endsWith(":")))) kind = "nota";
    if (kind === "acordes" || kind === "tab") songOn = true;
    out.push({ kind, text: kind === "seccion" ? t.replace(/^[[(]\s*|\s*[\])]?\s*:?\s*$/g, "") : text, conf: l.conf ?? 100, page: l.page, y0: l.y0, y1: l.y1, size: l.size });
  });
  // Barra de estado del teléfono, arriba de la captura.
  if (out[0] && CLOCK.test(out[0].text.trim())) out[0].kind = "nada";
  if (o.title !== false && !out.some((r) => r.kind === "titulo")) {
    // El título: letra más grande que la del texto, cerca del principio; si no, el primer renglón que no sea otra cosa.
    const k0 = out.findIndex((r) => r.kind === "acordes" || r.kind === "tab" || r.kind === "seccion"), top = out.map((r, i) => i).filter((i) => out[i].kind === "letra" || out[i].kind === "nota").slice(0, 4), size = (i: number) => out[i].size ?? 0;
    const best = top.slice().sort((a, b) => size(b) - size(a))[0], big = mid && best !== undefined && size(best) >= mid * 1.3 ? best : undefined;
    if (big !== undefined) { out[big].kind = "titulo"; out[big].text = out[big].text.trim(); const p = out[big - 1]; if (p && (p.kind === "letra" || p.kind === "nota")) { p.kind = "artista"; p.text = p.text.trim(); } }
    else if (!mid && k0 > 0 && out[0].kind === "letra") { out[0].kind = "titulo"; out[0].text = out[0].text.trim(); }
  }
  return out;
}

const bare = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9#]/g, "");
/** Parecido entre dos renglones (0–1), para reconocer el mismo renglón en dos capturas. */
export function alike(a: string, b: string): number {
  const x = bare(a), y = bare(b); if (!x || !y) return x === y ? 1 : 0; if (x === y) return 1;
  const prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { let d = prev[0]; prev[0] = i; for (let j = 1; j <= y.length; j++) { const v = Math.min(prev[j] + 1, prev[j - 1] + 1, d + (x[i - 1] === y[j - 1] ? 0 : 1)); d = prev[j]; prev[j] = v; } }
  return 1 - prev[y.length] / Math.max(x.length, y.length);
}
/** Junta las capturas en orden. Si la siguiente repite el final de la anterior (se deslizó poco), lo repetido va una vez. */
export function joinPages(pages: Row[][]): { rows: Row[]; cut: number } {
  let rows: Row[] = [], cut = 0;
  pages.forEach((p, n) => {
    if (!n) { rows = p.slice(); return; }
    // El encabezado de la app sale en todas: solo cuenta el de la primera.
    const next = p.filter((r) => !((r.kind === "titulo" || r.kind === "artista") && rows.some((q) => q.kind === r.kind)) && r.kind !== "nada"), prev = rows.filter((r) => r.kind !== "nada");
    let k = 0;
    for (let L = Math.min(prev.length, next.length); L >= 2; L--) {
      const tail = prev.slice(prev.length - L); let s = 0; for (let i = 0; i < L; i++) s += alike(tail[i].text, next[i].text); if (s / L > 0.85 && alike(tail[0].text, next[0].text) > 0.7) { k = L; break; }
    }
    cut += k; rows = [...rows, ...next.slice(k)];
  });
  return { rows, cut };
}
