// Lo que llega por el canal en vivo viene de otro dispositivo: antes de aplicarlo se revisa que tenga
// forma de operación de MusicFees, con números razonables y sin tamaños desmedidos (S4 del plan).
import type { Op } from "../score/model";

const KIND_LIST = ["analysis","auto","branch","barDel","barIns","barProp","beatFx","bend","chordDef","clear","comment","delBeat","delNote","dots","dur","dynFrom","finger","fret","fxAt","grand","insBeat","instrumentAt","load","lyrics","master","noteFx","perc","pitch","proposal","restring","retune","setVoice","slur","songProp","tempo","trackAdd","trackDel","trackDup","trackFx","trackMeta","trackMove","trackPaste","trackProp","tuplet","voices"] as const satisfies readonly Op["k"][];
// Si alguien agrega un tipo de operación y no lo pone en la lista, TypeScript marca error aquí.
type Missing = Exclude<Op["k"], (typeof KIND_LIST)[number]>;
const complete: [Missing] extends [never] ? true : Missing = true;
void complete;
const KINDS = new Set<string>(KIND_LIST);

const MAX_OPS = 2000, MAX_JSON = 20_000_000;
const okNum = (x: unknown, max = 100_000) => x === undefined || (typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= max);

/** true si el paquete parece un lote de operaciones válido. No garantiza que aplique (eso lo cuida el try). */
export function validOps(ops: unknown): ops is Op[] {
  if (!Array.isArray(ops) || ops.length === 0 || ops.length > MAX_OPS) return false;
  for (const op of ops) {
    if (!op || typeof op !== "object" || Array.isArray(op)) return false;
    const o = op as Record<string, unknown>;
    if (typeof o.k !== "string" || !KINDS.has(o.k)) return false;
    for (const f of ["t", "b", "v", "i", "str", "fret", "row", "dur", "len"]) if (!okNum(o[f])) return false;
    for (const f of ["json", "text", "name"]) if (o[f] !== undefined && (typeof o[f] !== "string" || (o[f] as string).length > MAX_JSON)) return false;
  }
  return true;
}
/** Una canción completa recibida (al unirse al dúo): texto JSON de tamaño razonable con pistas. */
export function validSnapshot(json: unknown): json is string {
  return typeof json === "string" && json.length > 2 && json.length <= MAX_JSON && json.trimStart().startsWith("{");
}
