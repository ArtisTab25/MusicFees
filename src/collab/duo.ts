// Dúo que se recupera (4.14): qué se hace cuando la señal se corta y vuelve. No sabe de red ni de pantalla, así se prueba solo.
// Cada quien recuerda la última canción que los dos tenían igual (la base). Al volver, quien tocó algo sin señal pide la copia
// del otro, junta las dos por compases a partir de esa base y manda el resultado. Si los dos cambiaron el mismo compás gana
// siempre el mismo (la llave menor), así los dos lados llegan a la misma canción; lo del otro se guarda como versión.
import { huella, merge3 } from "../score/merge";

export interface Junta { json: string; /** compases que chocaron */ conflicts: number; /** no se pudo juntar: quedó una de las dos completa */ whole: boolean; /** hay algo mío que no quedó en el resultado */ mineLeft: boolean }
export function juntar(base: string | null, mine: string, theirs: string, iWin: boolean): Junta {
  const hm = huella(mine), ht = huella(theirs); if (hm === ht) return { json: theirs, conflicts: 0, whole: false, mineLeft: false };
  if (base) {
    const hb = huella(base); if (hm === hb) return { json: theirs, conflicts: 0, whole: false, mineLeft: false }; if (ht === hb) return { json: mine, conflicts: 0, whole: false, mineLeft: false };
    // Se parte siempre de la copia de quien gana, para que los dos aparatos armen exactamente lo mismo; si no se puede, al revés.
    const w = iWin ? mine : theirs, l = iWin ? theirs : mine;
    for (const [a, b, p] of [[w, l, "mine"], [l, w, "theirs"]] as const) { const r = merge3(base, a, b, p); if (r.ok && r.json) return { json: r.json, conflicts: r.conflicts.length, whole: false, mineLeft: !iWin && r.conflicts.length > 0 }; }
  }
  return { json: iWin ? mine : theirs, conflicts: 0, whole: true, mineLeft: !iWin };
}

export interface DuoEnv {
  me: string; json: () => string; /** pone esta canción en pantalla */ put: (json: string) => void;
  /** manda a los demás; true si la nube confirmó */ send: (event: "hello" | "copy" | "check", p: Record<string, unknown>) => void;
  /** llaves de los demás que están conectados */ others: () => string[];
  /** guarda lo tuyo como versión antes de cambiarlo */ keep: (json: string, why: string) => void; say: (m: string, bad?: boolean) => void;
  /** la canción quedó junta: hay que guardarla en la nube */ joined: () => void;
}
export class Duo {
  /** La última canción que los dos tenían igual. */ base: string | null = null;
  /** Hay cambios míos que quizá no llegaron. */ dirty = false;
  private flying = 0; private sentCopy = new Map<string, string>(); private asked = 0;
  constructor(private e: DuoEnv) {}
  /** Se mandó un cambio. `ok`: promesa de si la nube lo recibió; null = no hay señal. */
  out(ok: Promise<boolean> | null) { if (!ok) { this.dirty = true; return; } this.flying++; void ok.then((y) => { if (!y) this.dirty = true; }, () => { this.dirty = true; }).finally(() => { this.flying--; }); }
  /** Todo lo mío llegó: esta es la nueva base. */
  common(json: string) { if (!this.dirty && !this.flying) this.base = json; }
  /** Subió a la nube sin nadie más conectado: ya no hay nada pendiente. */
  saved(json: string) { if (!this.e.others().length) { this.dirty = false; this.base = json; } }
  /** Entré al canal (o volví). */
  joined() { this.asked = Date.now(); this.e.send("hello", { from: this.e.me, v: 2 }); }
  /** Alguien pide la canción. Contesta uno solo: el de llave menor entre los que ya estaban. */
  hello(from: string) { if (from === this.e.me) return; const l = [this.e.me, ...this.e.others().filter((k) => k !== from)].sort(); if (l[0] === this.e.me) this.copyTo(from); }
  private copyTo(to: string, joined = false) { const j = this.e.json(); this.sentCopy.set(to, j); this.e.send("copy", { to, from: this.e.me, json: j, joined }); }
  /** Llegó la canción de otro. */
  copy(from: string, theirs: string, joined: boolean) {
    const mine = this.e.json(), first = this.e.me < from;
    // Lo que edité entre que mandé mi copia y volvió junta también cuenta como mío.
    const before = joined ? this.sentCopy.get(from) ?? null : null; if (joined) this.sentCopy.delete(from);
    if (!this.dirty && !before) { this.base = theirs; if (huella(mine) !== huella(theirs)) { this.e.put(theirs); if (Date.now() - this.asked > 1500 || !joined) this.e.say("Sincronizado con tu dúo."); } if (joined) this.e.joined(); return; }
    const r = juntar(before ?? this.base, mine, theirs, first), hr = huella(r.json), had = this.dirty; this.dirty = false; this.base = r.json;
    if (r.mineLeft) this.e.keep(mine, r.whole ? "Lo mío antes de volver al dúo" : "Lo mío antes de juntar con el dúo");
    if (hr !== huella(mine)) this.e.put(r.json);
    if (had) this.e.say(r.whole ? (r.mineLeft ? "Volvió la señal. Los dos cambiaron pistas o el número de compases y no se pudo juntar: quedó la canción de tu dúo y la tuya está en Archivo → Versiones." : "Volvió la señal. No se pudo juntar con lo de tu dúo: quedó tu canción y la suya está en sus Versiones.")
      : r.conflicts ? `Volvió la señal: junté los cambios de los dos. En ${r.conflicts} ${r.conflicts === 1 ? "compás chocaban" : "compases chocaban"} y quedó ${first ? "lo tuyo" : "lo de tu dúo (lo tuyo está en Archivo → Versiones)"}.` : "Volvió la señal: junté tus cambios con los de tu dúo.");
    if (hr !== huella(theirs)) this.copyTo(from, true); this.e.joined();
  }
  /** Un rato sin cambios: se compara una huella por si algo se perdió en el camino. */
  check() { if (this.e.others().length && !this.dirty && !this.flying) this.e.send("check", { from: this.e.me, h: huella(this.e.json()) }); }
  /** Me llegó la huella de otro. Si no coincide, el de llave mayor pide la copia. `quiet`: hace rato que no cambia nada aquí. */
  checked(from: string, h: string, quiet: boolean) { if (!quiet || this.dirty || this.flying || huella(this.e.json()) === h) return; if (this.e.me > from) { this.asked = Date.now(); this.e.send("hello", { from: this.e.me, v: 2, only: from }); } else this.check(); }
}

// ---------- copias chicas para el canal ----------
const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export async function pack(json: string): Promise<string | null> { if (typeof CompressionStream === "undefined") return null; return b64(new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer())); }
/** Descomprime con un tope: lo que llega viene de otro aparato. */
export async function unpack(z: string, max = 20_000_000): Promise<string> {
  const rd = new Blob([Uint8Array.from(atob(z), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), out: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { void rd.cancel(); throw new Error("copia demasiado grande"); } out.push(value); } return new TextDecoder().decode(await new Blob(out as BlobPart[]).arrayBuffer());
}
