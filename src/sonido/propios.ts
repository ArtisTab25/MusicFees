// Sonidos propios que General MIDI no trae: cajón, djembé, tambora y jarana (public/soundfont/propios.sf3, armado con
// scripts/sonidos/arma.py a partir de grabaciones CC0). Se suman al banco que esté puesto, en los dos motores y al exportar.
import { OWN_SOUNDFONT_URL } from "../config";

/** Banco y programa juntos en un número: así la jarana se elige como cualquier otro sonido. */
export const JARANA = 90 * 128 + 25;
export const KIT_CAJON = 100, KIT_DJEMBE = 101, KIT_TAMBORA = 102;
export const isOwnKit = (k: number | undefined) => !!k && k >= KIT_CAJON && k <= KIT_TAMBORA;
/** ¿No se pudo bajar? Entonces la jarana suena como guitarra en vez de quedarse muda. */
export const own = { missing: false };
let bytes: Promise<Uint8Array | null> | null = null;
/** El banco propio, o null si no se pudo bajar (todo lo demás sigue sonando igual). */
export function ownBank(): Promise<Uint8Array | null> {
  return (bytes ??= fetch(OWN_SOUNDFONT_URL).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null)).catch(() => null).then((b) => { own.missing = !b; if (!b) bytes = null; return b; }));
}

// ---------- golpes sueltos, para los modelos 3D y las lecciones ----------
/** Dónde está cada sonido dentro del archivo: nombre → bytes Ogg. */
export function samplesOf(b: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), id = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]), out = new Map<string, Uint8Array>(); let smpl = 0, sh = 0, shLen = 0;
  const walk = (i: number, end: number) => { while (i + 8 <= end) { const n = v.getUint32(i + 4, true), k = id(i); if (k === "RIFF" || k === "LIST") walk(i + 12, i + 8 + n); else if (k === "smpl") smpl = i + 8; else if (k === "shdr") { sh = i + 8; shLen = n; } i += 8 + n + (n & 1); } }; walk(0, b.length);
  for (let i = sh; i + 46 <= sh + shLen - 46; i += 46) { let name = ""; for (let k = 0; k < 20 && b[i + k]; k++) name += String.fromCharCode(b[i + k]); out.set(name, b.subarray(smpl + v.getUint32(i + 20, true), smpl + v.getUint32(i + 24, true))); } return out;
}
const SOLO_HIT: Record<string, [string, string]> = { cajon: ["cajon_grave2", "cajon_agudo2"], djembe: ["djembe_grave2", "djembe_slap2"], tambora: ["tambora_mano2", "tambora_palo2"] };
const ready = new Map<string, AudioBuffer>(); let map: Map<string, Uint8Array> | null = null;
/** Prepara los golpes de ese instrumento (y las notas de la jarana) para que suenen al instante. */
export async function prepareOwn(kind: string, ac: BaseAudioContext): Promise<void> {
  const b = await ownBank(); if (!b) return; map ??= samplesOf(b); const want = SOLO_HIT[kind] ?? (kind === "jarana" ? [...map.keys()].filter((k) => k.startsWith("jarana_")) : []);
  await Promise.all(want.filter((n) => !ready.has(n) && map!.has(n)).map(async (n) => { try { ready.set(n, await ac.decodeAudioData(map!.get(n)!.slice().buffer as ArrayBuffer)); } catch { /* sin ese golpe: suena el de antes */ } }));
}
function start(ac: AudioContext, n: string, rate = 1, vol = 0.8, at = 0) { const b = ready.get(n); if (!b) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(ac.destination); s.start(ac.currentTime + at); return true; }
/** Golpe grave o agudo de un instrumento propio. false = todavía no está listo. */
export const hitOwn = (kind: string, low: boolean, ac: AudioContext) => { const h = SOLO_HIT[kind]; return !!h && start(ac, h[low ? 0 : 1]); };
/** Notas de la jarana, rasgueadas. */
export function playJarana(midis: number[], ac: AudioContext): boolean {
  if (!ready.has("jarana_55")) return false; const l = midis.slice().sort((a, b) => a - b), v = 0.7 / Math.sqrt(Math.max(1, l.length)); l.forEach((m, i) => { const r = Math.max(55, Math.min(91, 55 + Math.round((m - 55) / 3) * 3)); start(ac, `jarana_${r}`, 2 ** ((m - r) / 12), v, 0.01 + i * 0.022); }); return true;
}
