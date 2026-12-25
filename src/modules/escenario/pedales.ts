// Pedales y control MIDI: qué hace cada pedal, botón o tecla, para todo o solo en un repertorio. Sin pantalla.
export type Act = "next" | "prev" | "play" | "secNext" | "secPrev" | "songNext" | "songPrev" | "sound" | "style" | "slower" | "faster" | "idea" | "mark" | "rec";
export const ACTS: { id: Act; name: string; group: string }[] = [
  { id: "next", name: "Página siguiente", group: "Hoja" }, { id: "prev", name: "Página anterior", group: "Hoja" }, { id: "secNext", name: "Sección siguiente", group: "Hoja" }, { id: "secPrev", name: "Sección anterior", group: "Hoja" },
  { id: "songNext", name: "Pieza siguiente", group: "Repertorio" }, { id: "songPrev", name: "Pieza anterior", group: "Repertorio" },
  { id: "play", name: "Tocar o parar", group: "Sonido" }, { id: "sound", name: "Cambiar el sonido", group: "Sonido" }, { id: "style", name: "Otro estilo de banda", group: "Sonido" }, { id: "slower", name: "Más lento", group: "Sonido" }, { id: "faster", name: "Más rápido", group: "Sonido" },
  { id: "rec", name: "Grabar o terminar el ensayo", group: "Ensayo" }, { id: "idea", name: "Grabar una idea", group: "Ensayo" }, { id: "mark", name: "Marcar en el ensayo", group: "Ensayo" },
];
const IDS = new Set(ACTS.map((a) => a.id));
/** Disparador: `key:PageDown`, `cc:64`, `note:36`, `pc:3`; con `*` al final si es pisada larga. */
export type Map1 = Record<string, Act>;
export interface Maps { all: Map1; sets: Record<string, Map1>; /** cambio de programa n abre la pieza n del repertorio */ pc?: boolean }
export const DEFAULTS: Map1 = { "key:ArrowDown": "next", "key:ArrowRight": "next", "key:PageDown": "next", "key:Enter": "next", "key:MediaTrackNext": "next", "key:ArrowUp": "prev", "key:ArrowLeft": "prev", "key:PageUp": "prev", "key:MediaTrackPrevious": "prev", "key:p": "play", "key:MediaPlayPause": "play" };
const fix1 = (o: unknown): Map1 => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([k, v]) => /^(key|cc|note|pc):.+/.test(k) && IDS.has(v as Act))) as Map1;
/** Lee lo guardado; `old` es el pedal de versiones anteriores (solo adelante y atrás). */
export function fixMaps(o: unknown, old?: { next?: string; prev?: string }): Maps { const x = (o ?? {}) as Partial<Maps>, sets: Maps["sets"] = {}; if (x.sets && typeof x.sets === "object") for (const [k, v] of Object.entries(x.sets)) sets[k] = fix1(v); const all = fix1(x.all); if (!o && old?.next) all[`key:${old.next}`] = "next"; if (!o && old?.prev) all[`key:${old.prev}`] = "prev"; return { all, sets, ...(x.pc ? { pc: true } : {}) }; }
export const mapFor = (m: Maps, set?: string | null): Map1 => ({ ...DEFAULTS, ...m.all, ...(set ? m.sets[set] : {}) });
/** Asigna un disparador en ese alcance (quita el que tenía esa acción con el mismo tipo de pisada solo si se pide). */
export function assign(m: Maps, set: string | null, trig: string, act: Act | null): Maps { const cur = { ...(set ? m.sets[set] ?? {} : m.all) }; if (act) cur[trig] = act; else delete cur[trig]; return set ? { ...m, sets: { ...m.sets, [set]: cur } } : { ...m, all: cur }; }
/** ¿Hace falta abrir MIDI en ese repertorio? */
export const usesMidi = (m: Maps, set?: string | null) => !!m.pc || [m.all, set ? m.sets[set] ?? {} : {}].some((x) => Object.keys(x).some((k) => !k.startsWith("key:")));
export function trigName(t: string): string { const long = t.endsWith("*") && t !== "key:*", s = long ? t.slice(0, -1) : t, i = s.indexOf(":"), k = s.slice(0, i), v = s.slice(i + 1), KEY: Record<string, string> = { ArrowDown: "flecha abajo", ArrowUp: "flecha arriba", ArrowLeft: "flecha izquierda", ArrowRight: "flecha derecha", PageDown: "AvPág", PageUp: "RePág", Enter: "Intro", " ": "espacio", MediaTrackNext: "pista siguiente", MediaTrackPrevious: "pista anterior", MediaPlayPause: "reproducir" }; const n = k === "key" ? KEY[v] ?? `tecla ${v}` : k === "cc" ? (v === "64" ? "pedal de sustain" : `control ${v}`) : k === "note" ? `nota ${v}` : `programa ${Number(v) + 1}`; return long ? `${n}, pisada larga` : n; }

export interface Sig { id: string; down: boolean; /** se sabe cuándo se suelta */ hold: boolean }
/** Un mensaje MIDI como pisada. Los controles cuentan desde 64; el aparato no importa, el canal tampoco. */
export function readMidi(d: ArrayLike<number>): Sig | null { const t = d[0] & 0xf0; if (t === 0x90 && d[2] > 0) return { id: `note:${d[1]}`, down: true, hold: true }; if (t === 0x80 || (t === 0x90 && !d[2])) return { id: `note:${d[1]}`, down: false, hold: true }; if (t === 0xb0 && d[1] < 120) return { id: `cc:${d[1]}`, down: d[2] >= 64, hold: true }; if (t === 0xc0) return { id: `pc:${d[1]}`, down: true, hold: false }; return null; }
export const LONG = 550;
/** Convierte subidas y bajadas en pisadas cortas y largas. Si un pedal no tiene pisada larga asignada, responde al pisar, sin espera. */
export class Presses {
  private at = new Map<string, { t: number; timer: ReturnType<typeof setTimeout> | null; fired: boolean }>();
  constructor(private hasLong: (id: string) => boolean, private fire: (id: string) => void) {}
  feed(s: Sig, now = Date.now()) {
    const cur = this.at.get(s.id); if (s.down) { if (cur && s.hold) return; if (!s.hold || !this.hasLong(s.id)) { if (s.hold) this.at.set(s.id, { t: now, timer: null, fired: true }); this.fire(s.id); return; } const x = { t: now, fired: false, timer: null as ReturnType<typeof setTimeout> | null }; x.timer = setTimeout(() => { x.fired = true; this.fire(`${s.id}*`); }, LONG); this.at.set(s.id, x); return; }
    if (!cur) return; this.at.delete(s.id); if (cur.timer) clearTimeout(cur.timer); if (!cur.fired) this.fire(s.id);
  }
  clear() { for (const x of this.at.values()) if (x.timer) clearTimeout(x.timer); this.at.clear(); }
}
export async function openMidi(on: (s: Sig) => void): Promise<{ names: () => string[]; close: () => void }> {
  if (!("requestMIDIAccess" in navigator)) throw new Error("Este navegador no recibe MIDI. Usa Chrome o la app de Android."); const ac = await navigator.requestMIDIAccess(), seen = new Set<MIDIInput>(), h = (e: MIDIMessageEvent) => { const s = e.data && readMidi(e.data); if (s) on(s); };
  // Con addEventListener conviven con quien ya escucha el mismo aparato (escribir con MIDI, Aprender).
  const look = () => { for (const i of ac.inputs.values()) if (!seen.has(i)) { seen.add(i); i.addEventListener("midimessage", h as EventListener); void i.open?.(); } }; look(); ac.addEventListener("statechange", look); return { names: () => [...ac.inputs.values()].filter((i) => i.state !== "disconnected").map((i) => i.name ?? "MIDI"), close: () => { ac.removeEventListener("statechange", look); for (const i of seen) i.removeEventListener("midimessage", h as EventListener); } };
}
