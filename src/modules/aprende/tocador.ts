// Tocar el modelo con el dedo, en Aprender, en la galería y en las lecciones: escucha los toques del dibujo, los hace sonar,
// los enseña y avisa qué salió. En los vientos con llaves se aprietan las llaves y luego se sopla.
import { h } from "../../ui/dom";
import type { Pick, Stage3D } from "./scene";
import { INSTS, nameOf, type InstId } from "./digitacion";
import { STROKE } from "./percusion3d";
import { isPercKind, type AnyKind } from "./lecciones";
import { Hands, isToggle } from "./tocar";
import { asGroups, pianoHands } from "./dosmanos";
import { fingerFrets } from "./fingers";
import { hit, play, prepara } from "./sonido";

export interface Emit { midis: number[]; drum: boolean; /** cuerda (1 = la más grave) y traste, si el modelo es de cuerdas con trastes */ string?: number; fret?: number; text: string }
export type Nota = Exclude<Pick, { kind: "part" | "drum" }>;
export interface TocadorOpts {
  /** Suena de otra forma (con el sonido de la pista). false = usa el sonido propio. */ sound?: (midi: number, drum: boolean) => boolean;
  /** Una nota terminada: para escribirla o calificarla. */ emit: (e: Emit) => void;
  /** Lo que se está apretando, en palabras. */ say: (t: string) => void;
}
export class Tocador {
  /** Botones del aire, el fuelle o la armónica. Vacío si con tocar basta. */
  readonly bar = h("div", { class: "toca-bar", role: "group", "aria-label": "Aire y llaves", hidden: true });
  private kind: AnyKind = "acoustic"; private hands: Hands | null = null; on = true; /** Junta los toques en un acorde hasta `flush()`. */ chord = false; private held: Nota[] = []; /** Armando un acorde: volver a tocar una nota la quita. */ arma = false;
  flush() { this.held = []; }
  get notas(): Nota[] { return this.held.slice(); }
  /** Pone estas notas como lo que se está apretando. */
  pon(l: Nota[], show = true) { this.held = l.slice(); if (show) this.pinta(); }
  /** El acorde que está puesto, de la nota grave a la aguda. */
  suena() { this.held.slice().sort((a, b) => a.midi - b.midi).forEach((x, i) => setTimeout(() => this.ring(x.midi, false), i * 28)); }
  private pinta(p?: Nota) {
    const l = this.held.filter((x): x is Extract<Pick, { kind: "fret" }> => x.kind === "fret"), k = this.held.filter((x) => x.kind === "key");
    if (k.length) { this.stage.showKeys(pianoHands(asGroups([k.map((x) => x.midi).sort((a, b) => a - b)]))[0].map((x) => ({ kind: "key" as const, ...x, ...(k.length > 1 ? {} : { finger: 2 }) }))); return; }
    if (!l.length) { this.stage.showFrets([]); this.stage.showKeys([]); return; }
    this.stage.showFrets((l.length > 1 ? fingerFrets([l.map((x) => ({ string: x.string, fret: x.fret }))])[0] : l.map((x) => ({ string: x.string, fret: x.fret, finger: x.fret ? 1 : 0 }))).map((x) => ({ kind: "fret" as const, ...x })), this.kind in INSTS ? Math.max(1, (p?.kind === "fret" ? p : l[0]).fret) : undefined);
  }
  constructor(private stage: Stage3D, private o: TocadorOpts) { stage.onTouch = (p) => this.on && this.touch(p); }
  /** Qué instrumento está dibujado. `harp` es el tono de la armónica y `shift` el del acordeón de botones. */
  set(kind: AnyKind, x: { harp?: number; shift?: number } = {}) { this.kind = kind; prepara(kind); this.hands = !isPercKind(kind) && kind in INSTS ? new Hands(kind as InstId) : null; if (this.hands) { this.hands.harp = x.harp ?? 0; this.hands.shift = x.shift ?? 0; } this.draw(); }
  /** En estos la nota sale al soplar, no al tocar. */
  get blows() { const id = this.kind as InstId; return !!this.hands && (isToggle(id) || INSTS[id].family === "slide"); }
  private ring(midi: number, drum: boolean) { if (this.o.sound?.(midi, drum)) return; try { if (drum) hit(midi, this.kind); else play([midi], this.kind); } catch { /* sin audio */ } }
  private draw() {
    const H = this.hands, fam = H ? INSTS[H.id].family : "", b = (t: string, f: () => void, c = "sbtn", p?: boolean) => h("button", { class: c, "aria-pressed": p, onclick: f }, t);
    const kids = !H ? [] : this.blows ? [b("Soplar", () => this.blow(), "sbtn toca-soplar"), b("Más agudo", () => this.air(true)), b("Más grave", () => this.air(false)), ...(isToggle(H.id) ? [b("Soltar todo", () => { H.clear(); this.view(H.now()); })] : [])]
      : fam === "harmonica" ? [b("Sopla", () => { H.blow = true; this.draw(); }, "sbtn", H.blow), b("Aspira", () => { H.blow = false; this.draw(); }, "sbtn", !H.blow)]
      : fam === "buttons" ? [b("Cerrando", () => { H.push = true; this.draw(); }, "sbtn", H.push), b("Abriendo", () => { H.push = false; this.draw(); }, "sbtn", !H.push)] : [];
    this.bar.replaceChildren(...kids); this.bar.hidden = !kids.length;
  }
  private view(o: { midi: number | null; keys: string[]; text: string }, sound = true) {
    const k = o.keys; this.stage.showInst(k, [], k.includes("blow") ? "sopla" : k.includes("draw") ? "aspira" : k.includes("push") ? "cerrando" : k.includes("pull") ? "abriendo" : ""); this.o.say(o.text); if (sound && o.midi !== null) this.ring(o.midi, false);
  }
  /** Más aire o menos aire: otra nota con las mismas llaves. */
  air(up: boolean) { if (this.hands) this.view(this.hands.air(up)); }
  /** Da por buena la nota que está puesta. */
  blow() { const H = this.hands; if (!H) return; const id = [...H.down], o = INSTS[H.id].family === "slide" ? (id.length ? H.touch(id[0]) : { midi: null, keys: [], text: "Elige una posición de la vara", others: [] }) : H.now(); this.view(o); if (o.midi !== null) { H.last = o.midi; this.o.emit({ midis: [o.midi], drum: false, text: o.text }); } }
  /** Pone las llaves de una nota (las lecciones lo usan para enseñar). */
  hold(keys: string[], midi: number) { if (this.hands) { this.hands.down = new Set(keys); this.hands.last = midi; } }
  touch(p: Pick): boolean {
    if (p.kind === "part") {
      const H = this.hands; if (!H) return false; const o = H.touch(p.id); this.view(o); if (!this.blows && o.midi !== null) this.o.emit({ midis: [o.midi], drum: false, text: o.text }); return true;
    }
    if (p.kind === "drum") { this.stage.showDrums([p.midi]); this.ring(p.midi, true); const t = STROKE[p.midi] ?? ""; this.o.say(this.kind === "handperc" ? t : ""); this.o.emit({ midis: [p.midi], drum: true, text: t }); return true; }
    if (this.arma && this.held.some((x) => x.midi === p.midi && (x.kind !== "fret" || (p.kind === "fret" && x.string === p.string)))) { this.held = this.held.filter((x) => !(x.midi === p.midi && (x.kind !== "fret" || (p.kind === "fret" && x.string === p.string)))); this.pinta(); this.o.emit({ midis: [], drum: false, text: "" }); return true; }
    this.ring(p.midi, false);
    this.held = this.chord || this.arma ? [...this.held.filter((x) => (x.kind === "fret" && p.kind === "fret" ? x.string !== p.string : x.midi !== p.midi)), p] : [p];
    this.pinta(p);
    if (p.kind === "key") { this.o.say(nameOf(p.midi)); this.o.emit({ midis: [p.midi], drum: false, text: nameOf(p.midi) }); return true; }
    if (this.kind in INSTS) this.stage.stroke(true);
    const text = `${nameOf(p.midi)}: cuerda ${this.stage.nStrings - p.string + 1}, ${p.fret ? (this.kind in INSTS ? `a ${p.fret} ${p.fret === 1 ? "semitono" : "semitonos"} de la cejuela` : `traste ${p.fret}`) : "al aire"}`; this.o.say(text); this.o.emit({ midis: [p.midi], drum: false, string: p.string, fret: p.fret, text }); return true;
  }
}
