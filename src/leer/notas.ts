export { G6 } from "../score/chords";
const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** Letra de una cuerda («E», «eb», «F#») → nota 0–11. */
export function pcOf(s: string): number | null { const m = /^([a-g])([#b♯♭]?)$/i.exec(s.trim()); if (!m) return null; const p = PC[m[1].toLowerCase()] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0); return (p + 12) % 12; }
