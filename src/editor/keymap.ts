// Atajos editables (mejora 9 del plan 2). Cada acción tiene una tecla por omisión; lo que el
// músico cambia se guarda en localStorage («mf:keys») y solo guarda las diferencias.
// Las teclas fijas (dígitos, flechas, Espacio, Enter, Borrar, Esc, punto, coma, + − < >) no se
// cambian: son las que el teclado de la app y el del teléfono mandan sin letras.

export type KeyGroup = "Duración" | "Efectos" | "Escribir" | "Tocar y moverse" | "Ventanas" | "Seleccionar";
export interface KeyAction { id: string; group: KeyGroup; what: string; def: string }

/** `def`: una letra o símbolo, o «Ctrl+<tecla>». */
export const KEY_ACTIONS: KeyAction[] = [
  { id: "dur.r", group: "Duración", what: "Redonda", def: "r" },
  { id: "dur.b", group: "Duración", what: "Blanca", def: "b" },
  { id: "dur.n", group: "Duración", what: "Negra", def: "n" },
  { id: "dur.c", group: "Duración", what: "Corchea", def: "c" },
  { id: "dur.s", group: "Duración", what: "Semicorchea", def: "s" },
  { id: "dur.f", group: "Duración", what: "Fusa", def: "f" },
  { id: "ed.rest", group: "Escribir", what: "Silencio: vacía el tiempo; si ya está vacío, sigue", def: "z" },
  { id: "ed.name", group: "Escribir", what: "Nombre del acorde: pone el que forman las notas", def: "q" },
  { id: "ed.ins", group: "Escribir", what: "Insertar un tiempo después", def: "o" },
  { id: "ed.insb", group: "Escribir", what: "Insertar un tiempo antes", def: "w" },
  { id: "ed.split", group: "Escribir", what: "Partir el tiempo en dos", def: "/" },
  { id: "ed.join", group: "Escribir", what: "Juntar con el tiempo que sigue", def: "y" },
  { id: "ed.up", group: "Escribir", what: "Cuerda más aguda", def: "k" },
  { id: "ed.down", group: "Escribir", what: "Cuerda más grave", def: "j" },
  { id: "fx.hammer", group: "Efectos", what: "Ligado (hammer-on / pull-off)", def: "h" },
  { id: "fx.slide", group: "Efectos", what: "Deslizar (slide)", def: "d" },
  { id: "fx.bend", group: "Efectos", what: "Estirar (bend de un tono)", def: "e" },
  { id: "fx.vibrato", group: "Efectos", what: "Vibrato", def: "v" },
  { id: "fx.palmMute", group: "Efectos", what: "Palm mute (apagado)", def: "p" },
  { id: "fx.letRing", group: "Efectos", what: "Dejar sonar (let ring)", def: "l" },
  { id: "fx.dead", group: "Efectos", what: "Nota muerta", def: "x" },
  { id: "fx.ghost", group: "Efectos", what: "Nota fantasma", def: "g" },
  { id: "fx.tap", group: "Efectos", what: "Tapping", def: "t" },
  { id: "fx.harmonic", group: "Efectos", what: "Armónico natural", def: "m" },
  { id: "fx.staccato", group: "Efectos", what: "Staccato", def: "i" },
  { id: "fx.tie", group: "Efectos", what: "Unir con la nota anterior (ligadura)", def: "u" },
  { id: "fx.accent", group: "Efectos", what: "Acento", def: "a" },
  { id: "fx.heavyAccent", group: "Efectos", what: "Acento fuerte", def: "!" },
  { id: "app.play", group: "Tocar y moverse", what: "Tocar o pausar desde el cursor", def: "Ctrl+Espacio" },
  { id: "app.loop", group: "Tocar y moverse", what: "Bucle de la selección o del compás", def: "Ctrl+L" },
  { id: "app.save", group: "Ventanas", what: "Guardar ahora", def: "Ctrl+S" },
  { id: "app.menu", group: "Ventanas", what: "Menú", def: "Ctrl+M" },
  { id: "app.sections", group: "Ventanas", what: "Secciones de la canción", def: "Ctrl+E" },
  { id: "app.comments", group: "Ventanas", what: "Comentarios", def: "Ctrl+G" },
  { id: "app.mic", group: "Tocar y moverse", what: "Grabar con el micrófono y escribir (otra vez: detener)", def: "Ctrl+B" },
  { id: "app.commands", group: "Ventanas", what: "Buscar una función o comando", def: "Ctrl+K" },
  { id: "app.find", group: "Seleccionar", what: "Buscar y reemplazar", def: "Ctrl+H" },
  { id: "app.passages", group: "Tocar y moverse", what: "Pasajes difíciles (marcar y repasar)", def: "Ctrl+P" },
  { id: "app.metro", group: "Tocar y moverse", what: "Metrónomo y entrenador de tempo", def: "Ctrl+J" },
];

/** Teclas que no se pueden asignar porque ya tienen un uso fijo. */
export const FIXED: Set<string> = new Set((["0","1","2","3","4","5","6","7","8","9"," ",".",",","+","=","-","_","<",">","Espacio","Enter","Escape","Backspace","Delete","Tab",
  "Ctrl+C","Ctrl+X","Ctrl+V","Ctrl+A","Ctrl+Z","Ctrl+Y","Ctrl+F","Ctrl+R","Ctrl+W","Ctrl+T","Ctrl+N","Ctrl+Q"]).map((k) => norm(k)));

const KEY = "mf:keys";
type Store = { get(k: string): string | null; set(k: string, v: string): void };
const ls: Store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
};

export class KeyMap {
  private custom: Record<string, string> = {};
  private byKey = new Map<string, string>();
  constructor(private store: Store = ls) { this.load(); }
  load() {
    try { this.custom = JSON.parse(this.store.get(KEY) || "{}") ?? {}; } catch { this.custom = {}; }
    this.rebuild();
  }
  private rebuild() {
    this.byKey.clear();
    // Lo que el músico eligió manda: una tecla nueva de la app nunca le quita la suya.
    for (const own of [false, true]) for (const a of KEY_ACTIONS) if (!!this.custom[a.id] === own) this.byKey.set(norm(this.key(a.id)), a.id);
  }
  key(id: string): string {
    const a = KEY_ACTIONS.find((x) => x.id === id);
    return this.custom[id] ?? a?.def ?? "";
  }
  /** Acción para una tecla («d», «Ctrl+L»). */
  action(k: string): string | undefined { return this.byKey.get(norm(k)); }
  /** Asigna; si otra acción usaba esa tecla, intercambian (no se pierde ningún atajo). Devuelve la acción desplazada. */
  set(id: string, k: string): { ok: boolean; swapped?: string; why?: string } {
    const n = norm(k);
    if (!n) return { ok: false, why: "Tecla vacía" };
    if (FIXED.has(n)) return { ok: false, why: `«${label(k)}» ya tiene un uso fijo` };
    const other = this.byKey.get(n);
    const prev = this.key(id);
    if (other && other !== id) this.put(other, prev);
    this.put(id, n);
    this.save();
    return { ok: true, swapped: other && other !== id ? other : undefined };
  }
  reset(id?: string) {
    if (id) delete this.custom[id]; else this.custom = {};
    this.save();
  }
  get changed() { return Object.keys(this.custom).length; }
  private put(id: string, k: string) {
    const a = KEY_ACTIONS.find((x) => x.id === id);
    if (a && norm(a.def) === norm(k)) delete this.custom[id]; else this.custom[id] = k;
  }
  private save() { this.store.set(KEY, JSON.stringify(this.custom)); this.rebuild(); }
}

/** Normaliza: letras en minúscula, «Ctrl+» delante, Espacio con nombre. */
export function norm(k: string): string {
  if (!k) return "";
  const ctrl = /^ctrl\+/i.test(k);
  let rest = ctrl ? k.slice(5) : k;
  if (rest === " ") rest = "Espacio";
  if (rest.length === 1) rest = rest.toLowerCase();
  return (ctrl ? "Ctrl+" : "") + rest;
}
/** Texto para mostrar: letras en mayúscula, «Ctrl + L». */
export function label(k: string): string {
  const n = norm(k);
  const ctrl = n.startsWith("Ctrl+");
  let rest = ctrl ? n.slice(5) : n;
  if (rest.length === 1) rest = rest.toUpperCase();
  return (ctrl ? "Ctrl + " : "") + rest;
}
/** Tecla de un evento en el mismo formato. */
export function fromEvent(e: KeyboardEvent): string {
  const mod = e.ctrlKey || e.metaKey;
  let k = e.key;
  if (["Control", "Meta", "Shift", "Alt"].includes(k)) return "";
  if (k === " ") k = "Espacio";
  return norm((mod ? "Ctrl+" : "") + k);
}

export const keymap = new KeyMap();
