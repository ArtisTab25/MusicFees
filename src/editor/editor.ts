// Estado de edición: cursor, cuerda, duración actual, historial y aplicación de operaciones.
import * as at from "@coderline/alphatab";
import { describe, type StepInfo } from "./describir";
import {
  applyOp, barCapacity, beatAt, beatToClip, beatTicks, bendShapeOf, tempoAt, tempoChanges, dynIndex, finishScore, fromJson, kindOf, noteFxState, type BendShape,
  rowToString, stringToRow, barOf, voiceAt, voiceIds, staffOfVoice, voiceInStaff, VOICES_PER_STAFF, toJson, metaMap, voiceUsed, comments, proposals, type BarComment, type Proposal, type BeatRef, type Kind, type NoteFx, type Op,
} from "../score/model";
import type { Engine } from "../player/engine";
import { copy, countSelected, loadClip, ordered, planClear, planDeleteBars, planPaste, planTranspose, restsFor, saveClip, type Clip, type Selection } from "../score/clip";
import { nombrarTodo, nombreEn, ponerNombre, sugiere, type Sugerencia } from "../score/nombrar";
import { planInsertar, planJuntar, planPartir, type Plan } from "../score/insertar";
import type { NameSys } from "../score/chords";
import { planStrum, type StrumPattern } from "../score/strum";
import { rebuild, type TickEv } from "../compose/hum";
import { planChangeMeter, planDeleteSection, planDupSection, planFxOnSelection, planMoveBars, planScaleTime, sections, type SectionBlock } from "../score/structure";

type Score = at.model.Score;
type Beat = at.model.Beat;
const D = at.model.Duration;

export interface Cursor extends BeatRef { row: number }
/** Paso del historial que solo tocó voces de algunos compases: se deshace reponiendo esas voces. */
interface LocalStep { local: true; keys: string[]; inv: Op[] }
type Step = (LocalStep | { local?: false; json: string }) & { info: StepInfo };
/** Operaciones que solo cambian la voz de su compás (escribir notas, duraciones, efectos…). */
const LOCAL_OPS = new Set(["fret", "pitch", "perc", "delNote", "insBeat", "delBeat", "clear", "dur", "dots", "tuplet", "noteFx", "finger", "restring", "setVoice"]);
const LOCAL_BEATFX = new Set(["crescendo", "tap", "slap", "pop", "text", "chord", "pickStroke", "fadeIn", "brush", "vibratoBeat", "dynamics"]);
const isLocalOp = (o: Op) => LOCAL_OPS.has(o.k) || (o.k === "beatFx" && LOCAL_BEATFX.has((o as { fx: string }).fx));
/** Un estado de la canción que se puede volver a ver. */
export interface PastStep { info: StepInfo; /** cuántos pasos atrás (negativo) o adelante (positivo) está el estado que queda al regresar ahí */ to: number }
export type Listener = () => void;

export class Editor {
  score: Score;
  cursor: Cursor = { t: 0, b: 0, v: 0, i: 0, row: 0 };
  curDur = D.Quarter as number;
  viewAll = false;
  octave = 4;
  /** Historial: la canción entera en JSON, o (para lo que cambia dentro de compases) solo esos compases. */
  private undoStack: Step[] = [];
  private redoStack: Step[] = [];
  private lastLocalAt = 0;
  private listeners: Listener[] = [];
  /** Envía operaciones al dúo; lo conecta la capa de colaboración. */
  outbox: ((ops: Op[]) => void) | null = null;
  /** Avisa qué cambió (null = toda la canción: deshacer, rehacer, abrir otra). Lo usan las pistas congeladas. */
  onOps: ((ops: Op[] | null) => void) | null = null;
  onDirty: (() => void) | null = null;
  private digitBuf = { key: "", first: -1, at: 0 };
  /** Selección activa (una pista y una voz; puede cruzar compases). */
  sel: Selection | null = null;
  /** Modo propuesta: lo que se edita no se guarda ni se manda al dúo hasta enviarlo como propuesta. */
  proposal: { base: string; batches: Op[][]; redo: Op[][]; undo: Step[]; at: number } | null = null;
  /** Modo selección: mover el cursor extiende la selección (celular: botón o toque largo). */
  selecting = false;

  constructor(score: Score, public engine: Engine) {
    this.score = score;
    engine.tint = () => this.tintVoices();
  }

  // ---------- JSON de la canción (historial y guardado) ----------
  // Pasar la canción completa a JSON es lo más caro de cada tecla (medido: ~200 ms por tecla en
  // computadora, ~850 ms en un teléfono). Se calcula una vez por estado, en un momento libre, y lo
  // reusan deshacer, el guardado local, la nube y el dúo.
  private cleanJson: string | null = null;
  private snapT = 0;
  /** La canción actual en JSON (usa la copia ya calculada si la hay). */
  json(): string {
    if (this.cleanJson === null) this.cleanJson = toJson(this.score);
    return this.cleanJson;
  }
  /** Sube con cada cambio de la canción (no con el cursor): para guardar cálculos hasta que haga falta repetirlos. */
  rev = 0;
  private changed(byUser: boolean) {
    this.cleanJson = null; this.rev++;
    void byUser;
    // Ya no se pasa a JSON en cada pausa al escribir (era lo más caro de cada tecla en el teléfono):
    // deshacer guarda solo los compases que cambian, y el guardado lo calcula cuando dejas de escribir.
    clearTimeout(this.snapT);
  }
  /** Las voces que tocan estas operaciones, como estaban (para deshacer reponiéndolas). */
  private captureVoices(keys: string[]): Op[] {
    return keys.map((k) => {
      const [t, b, v] = k.split(":").map(Number), tr = this.score.tracks[t];
      const voice = voiceAt(tr, b, v);
      return { k: "setVoice", t, b, v, beats: voice ? voice.beats.map((x) => beatToClip(tr, x)) : [] } as Op;
    });
  }
  private applyLocal(step: LocalStep & { info: StepInfo }, to: Step[]) {
    to.push({ local: true, keys: step.keys, inv: this.captureVoices(step.keys), info: step.info });
    for (const op of step.inv) this.score = applyOp(this.score, op);
    finishScore(this.score);
    this.changed(false);
    this.clampCursor();
    if (!this.proposal) this.outbox?.(step.inv);
    this.onOps?.(step.inv);
    this.onDirty?.();
    this.rerender(firstBar(step.inv));
    this.emit();
  }
  /** Avisa de cada cambio. Devuelve cómo dejar de escuchar: quien se cierra tiene que soltarlo. */
  onChange(fn: Listener): () => void { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((x) => x !== fn); }; }
  emit() { for (const fn of this.listeners) fn(); }

  // ---------- consultas ----------
  get track() { return this.score.tracks[this.cursor.t]; }
  get kind(): Kind { return kindOf(this.track); }
  get beat(): Beat | null { return beatAt(this.score, this.cursor); }
  /** Compás del cursor en su pentagrama (en el piano, la voz 5–8 es el pentagrama de abajo). */
  get bar() { return barOf(this.track, this.cursor.b, this.cursor.v)!; }
  /** Voz del cursor. */
  get voice() { return voiceAt(this.track, this.cursor.b, this.cursor.v); }
  /** La pista tiene sistema de dos pentagramas (piano). */
  get grand() { return this.track.staves.length > 1; }
  get masterBar() { return this.score.masterBars[this.cursor.b]; }
  get stringCount() { return this.kind === "tab" ? this.track.staves[0].tuning.length : 0; }
  get str() { return rowToString(this.track, this.cursor.row); }
  noteAtCursor() {
    const b = this.beat;
    if (!b) return null;
    if (this.kind === "tab") return b.notes.find((n) => n.string === this.str) ?? null;
    return b.notes[0] ?? null;
  }
  renderTracks(): number[] {
    return this.viewAll ? this.score.tracks.map((_, i) => i) : [this.cursor.t];
  }

  // ---------- aplicar cambios ----------
  /** Aplica cambios del usuario: guarda historial, envía al dúo y vuelve a dibujar. */
  /** Avisa cuando una edición toca una pista bloqueada (la UI lo muestra). */
  onBlocked: ((msg: string) => void) | null = null;
  /** Página de solo lectura: nada cambia la canción. */
  readonly = false;
  commit(ops: Op[], opts: { history?: boolean; render?: boolean } = {}) {
    if (!ops.length || this.readonly) return;
    // Pistas bloqueadas: no se editan sus notas (sí se puede desbloquear, mover o mezclar).
    const meta = metaMap(this.score);
    const locked = ops.find((o) => "t" in o && typeof o.t === "number" && meta[o.t]?.locked && !["trackMeta", "trackMove", "trackFx", "auto", "trackDup"].includes(o.k) && !(o.k === "trackProp" && ["mute", "solo", "volume", "balance"].includes((o as { prop: string }).prop)));
    if (locked) { this.onBlocked?.(`La pista «${this.score.tracks[(locked as { t: number }).t]?.name}» está bloqueada. Desbloquéala desde su menú (mantén presionada la pista).`); return; }
    if (this.peeking !== null) { this.onBlocked?.("Estás viendo cómo estaba la canción. Regresa ahí o vuelve a la de ahora para seguir escribiendo."); return; }
    if (opts.history !== false) {
      const info = describe(ops, this.score.tracks.map((x) => x.name));
      const local = !this.proposal && ops.every(isLocalOp);
      if (local) {
        // Solo cambian voces de algunos compases: el paso guarda esas voces (rápido, sin JSON).
        // Varias teclas seguidas en los mismos compases (un traste de dos cifras) se deshacen juntas.
        const keys = [...new Set(ops.map((o) => { const r = o as unknown as BeatRef; return `${r.t}:${r.b}:${r.v}`; }))];
        const top = this.undoStack[this.undoStack.length - 1];
        // Avanzar abre un tiempo y luego cae la nota: es un solo paso, «Escribir nota».
        const step = (x: string) => x === "Agregar tiempo", merge = !!top?.local && (top.info.what === info.what || step(top.info.what) || step(info.what)) && Date.now() - this.lastLocalAt < 700 && keys.every((k) => top.keys.includes(k));
        if (!merge) this.undoStack.push({ local: true, keys, inv: this.captureVoices(keys), info });
        else { if (step(top.info.what)) top.info.what = info.what; else if (!step(info.what)) top.info.n++; top.info.at = info.at; }
        this.lastLocalAt = Date.now();
      } else {
        this.undoStack.push({ json: this.json(), info });
        this.lastLocalAt = 0;
      }
      if (this.undoStack.length > 120) this.undoStack.shift();
      // Modo propuesta: cada paso del historial guarda sus operaciones (para mandarlas juntas).
      if (this.proposal) {
        this.proposal.batches.push([]);
        this.proposal.batches[this.proposal.batches.length - 1].push(...ops);
        this.proposal.redo.length = 0;
      }
      this.redoStack.length = 0;
    }
    for (const op of ops) this.score = applyOp(this.score, op);
    finishScore(this.score);
    this.changed(true);
    this.clampCursor();
    if (!this.proposal) this.outbox?.(ops);
    this.onOps?.(ops);
    this.onDirty?.();
    if (opts.render !== false) this.rerender(firstBar(ops));
    // Efectos y masterizado no cambian el dibujo: se aplican directo al motor de estudio
    // (antes, deshacer o un cambio guardado sin redibujar no llegaba a sonar).
    if (ops.some((o) => o.k === "trackFx" || o.k === "master" || o.k === "auto")) this.engine.syncFx(this.score);
    this.emit();
  }
  /** Cambios que llegan del dúo: sin historial ni reenvío. */
  applyRemote(ops: Op[]) {
    if (this.peeking !== null) { this.peeking = null; this.onPeek?.(); }
    // Durante una propuesta lo del dúo también llega a la canción de base (a la que se vuelve al terminar).
    if (this.proposal) { let b = fromJson(this.proposal.base); for (const op of ops) b = applyOp(b, op); finishScore(b); this.proposal.base = toJson(b); }
    for (const op of ops) this.score = applyOp(this.score, op);
    finishScore(this.score);
    this.changed(false);
    this.clampCursor();
    this.onOps?.(ops);
    this.rerender();
    this.emit();
  }
  replaceScore(score: Score, keepHistory = false) {
    if (this.peeking !== null) { this.peeking = null; this.onPeek?.(); }
    this.score = score;
    this.onOps?.(null);
    this.changed(false);
    if (!keepHistory) { this.undoStack.length = 0; this.redoStack.length = 0; }
    this.clampCursor();
    this.rerender();
    this.emit();
  }
  /** Voces con notas en la pista (para marcar los botones 1–4). */
  usedVoices(t = this.cursor.t): Set<number> {
    const out = new Set<number>();
    // Del pentagrama donde está el cursor (en el piano, cada mano tiene sus voces 1–4).
    const st = this.score.tracks[t]?.staves[t === this.cursor.t ? staffOfVoice(this.cursor.v) : 0];
    for (const bar of st?.bars ?? []) bar.voices.forEach((v, i) => { if (!v.isEmpty && v.beats.some((b) => b.notes.length)) out.add(i); });
    return out;
  }
  /** Si la pista tiene varias voces (hojas encimadas), las que no se están editando se pintan gris
   *  claro. Solo dura lo que tarda en mandarse a dibujar. */
  private tintVoices(): () => void {
    const t = this.cursor.t, v = this.cursor.v, tr = this.score.tracks[t];
    if (!tr || this.usedVoices(t).size < 2 && voiceInStaff(v) === 0) return () => {};
    const M = at.model, gray = new M.Color(160, 164, 178, 255);
    const B = M.BeatSubElement, N = M.NoteSubElement;
    const beatParts = [B.StandardNotationStem, B.StandardNotationFlags, B.StandardNotationBeams, B.StandardNotationTuplet, B.StandardNotationRests, B.StandardNotationEffects,
      B.GuitarTabStem, B.GuitarTabFlags, B.GuitarTabBeams, B.GuitarTabTuplet, B.GuitarTabRests, B.GuitarTabEffects, B.Effects];
    const noteParts = [N.StandardNotationNoteHead, N.StandardNotationAccidentals, N.StandardNotationEffects, N.GuitarTabFretNumber, N.GuitarTabEffects, N.Effects];
    const touched: (at.model.Voice | at.model.Beat | at.model.Note)[] = [];
    // Solo se aclaran las otras voces del mismo pentagrama (en el piano, la otra mano se ve normal).
    const st = tr.staves[staffOfVoice(v)];
    if (st) for (const bar of st.bars) bar.voices.forEach((voice, vi) => {
      if (vi === voiceInStaff(v) || voice.isEmpty) return;
      const vs = new M.VoiceStyle(); vs.colors.set(M.VoiceSubElement.Glyphs, gray); voice.style = vs; touched.push(voice);
      for (const beat of voice.beats) {
        const bs = new M.BeatStyle(); for (const k of beatParts) bs.colors.set(k, gray); beat.style = bs; touched.push(beat);
        for (const n of beat.notes) { const ns = new M.NoteStyle(); for (const k of noteParts) ns.colors.set(k, gray); n.style = ns; touched.push(n); }
      }
    });
    return () => { for (const x of touched) (x as { style?: unknown }).style = undefined; };
  }
  /** Vuelve a dibujar. Con `fromBar`, solo desde el renglón de ese compás (mucho más rápido al escribir). */
  rerender(fromBar?: number) {
    this.engine.render(this.score, this.renderTracks(), fromBar);
  }
  /** Qué se va a deshacer o rehacer, en palabras. */
  get undoWhat() { return this.undoStack.at(-1)?.info.what ?? ""; }
  get redoWhat() { return this.redoStack.at(-1)?.info.what ?? ""; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() {
    // En una propuesta no se puede deshacer más atrás de donde empezó.
    if (this.proposal && !this.proposal.batches.length) { this.onBlocked?.("Ya estás en la canción como estaba al empezar la propuesta."); return; }
    if (this.peeking !== null) { this.endPeek(); return; }
    const prev = this.undoStack.pop();
    if (!prev) return;
    if (prev.local) { this.applyLocal(prev, this.redoStack); return; }
    if (this.proposal) this.proposal.redo.push(this.proposal.batches.pop()!);
    this.redoStack.push({ json: this.json(), info: prev.info });
    this.score = fromJson(prev.json);
    finishScore(this.score);
    this.cleanJson = prev.json;
    this.clampCursor();
    if (!this.proposal) this.outbox?.([{ k: "load", json: prev.json }]);
    this.onOps?.(null);
    this.onDirty?.();
    this.rerender();
    this.emit();
  }
  redo() {
    if (this.peeking !== null) { this.endPeek(); return; }
    const next = this.redoStack.pop();
    if (!next) return;
    if (next.local) { this.applyLocal(next, this.undoStack); return; }
    if (this.proposal) { const b = this.proposal.redo.pop(); if (b) this.proposal.batches.push(b); }
    this.undoStack.push({ json: this.json(), info: next.info });
    this.score = fromJson(next.json);
    finishScore(this.score);
    this.cleanJson = next.json;
    this.clampCursor();
    if (!this.proposal) this.outbox?.([{ k: "load", json: next.json }]);
    this.onOps?.(null);
    this.onDirty?.();
    this.rerender();
    this.emit();
  }

  // ---------- historial visible ----------
  /** Los pasos dados, del más viejo al más nuevo, y los que se deshicieron. */
  get past(): PastStep[] {
    const u = this.undoStack, r = this.redoStack;
    return [...u.map((s, i) => ({ info: s.info, to: i + 1 - u.length })), ...r.slice().reverse().map((s, i) => ({ info: s.info, to: i + 1 }))];
  }
  /** Cuántos pasos se pueden deshacer. */
  /** Lo que sigue es un paso aparte del historial, aunque venga en seguida. */
  cut() { this.lastLocalAt = 0; }
  get depth() { return this.undoStack.length; }
  /** La canción como estaba hace `n` pasos (no cambia nada). */
  private scoreBack(n: number): Score {
    const u = this.undoStack, k = u.length - n; let j = k; while (j < u.length && u[j].local) j++;
    const full = u[j], sc = { v: fromJson(full && !full.local ? full.json : this.json()) };
    for (let i = j - 1; i >= k; i--) { const s = u[i]; if (s.local) for (const op of s.inv) sc.v = applyOp(sc.v, op); }
    finishScore(sc.v); return sc.v;
  }
  /** Se está viendo un estado anterior (pasos atrás), sin haber regresado todavía. */
  peeking: number | null = null;
  onPeek: (() => void) | null = null;
  peek(n: number) {
    if (n <= 0 || n > this.undoStack.length) { this.endPeek(); return; }
    const sc = this.scoreBack(n), ts = this.renderTracks().filter((t) => t < sc.tracks.length); this.peeking = n;
    this.engine.render(sc, ts.length ? ts : [0]); this.onPeek?.();
  }
  endPeek() { if (this.peeking === null) return; this.peeking = null; this.rerender(); this.onPeek?.(); this.emit(); }
  /** Regresa (o avanza) varios pasos de una vez. */
  jump(to: number) { this.peeking = null; for (let i = 0; i < Math.abs(to); i++) { if (to < 0) this.undo(); else this.redo(); } this.onPeek?.(); if (!to) this.rerender(); }

  clampCursor() {
    const c = this.cursor;
    c.t = Math.max(0, Math.min(c.t, this.score.tracks.length - 1));
    const bars = this.track.staves[0].bars;
    c.b = Math.max(0, Math.min(c.b, bars.length - 1));
    // La voz virtual del cursor, o la primera de su pentagrama, o la primera de la pista.
    const voice = voiceAt(this.track, c.b, c.v) ?? voiceAt(this.track, c.b, staffOfVoice(c.v) * VOICES_PER_STAFF) ?? bars[c.b].voices[0];
    c.v = voice.bar.staff.index * VOICES_PER_STAFF + voice.index;
    c.i = Math.max(0, Math.min(c.i, voice.beats.length - 1));
    if (this.kind === "tab") c.row = Math.max(0, Math.min(c.row, this.stringCount - 1));
  }

  // ---------- movimiento ----------
  setCursor(ref: Partial<Cursor>, silent = false, extend = this.selecting && !silent) {
    const prevT = this.cursor.t, prevV = this.cursor.v;
    Object.assign(this.cursor, ref);
    this.clampCursor();
    this.digitBuf.key = "";
    const c = this.cursor;
    if (this.sel && !this.sel.all && (c.t !== this.sel.t || c.v !== this.sel.v)) { this.sel = null; this.selecting = false; }
    else if (this.sel?.all && extend) { this.sel.z = { b: c.b, i: 0 }; this.wholeBars(); if (!silent) this.emit(); return; }
    else if (extend) {
      if (!this.sel) this.sel = { t: prevT, v: prevV, a: { b: c.b, i: c.i }, z: { b: c.b, i: c.i } };
      this.sel.z = { b: c.b, i: c.i };
    } else if (!silent && this.sel && !this.selecting) this.sel = null;
    if (!silent) this.emit();
  }
  selectTrack(t: number) {
    this.cursor.t = t;
    this.cursor.v = 0;
    this.clampCursor();
    this.rerender();
    this.emit();
  }
  /** Shift + flecha empieza a seleccionar en el tiempo donde estaba el cursor (antes se quedaba fuera). */
  private anchor() { const c = this.cursor; if (!this.sel) this.sel = { t: c.t, v: c.v, a: { b: c.b, i: c.i }, z: { b: c.b, i: c.i } }; }
  prevBeat(extend = this.selecting) {
    const c = this.cursor;
    let { b, i } = c;
    if (i > 0) i--;
    else if (b > 0) { b--; i = (voiceAt(this.track, b, c.v)?.beats.length ?? 1) - 1; }
    if (extend) this.anchor();
    this.setCursor({ b, i }, false, extend);
  }
  nextBeatPlain(extend = this.selecting) {
    const c = this.cursor, voice = this.voice!;
    let { b, i } = c;
    if (i < voice.beats.length - 1) i++;
    else if (b < this.track.staves[0].bars.length - 1) { b++; i = 0; }
    if (extend) this.anchor();
    this.setCursor({ b, i }, false, extend);
  }
  stringUp() { if (this.kind === "tab") this.setCursor({ row: Math.max(0, this.cursor.row - 1) }); }
  stringDown() { if (this.kind === "tab") this.setCursor({ row: Math.min(this.stringCount - 1, this.cursor.row + 1) }); }

  /** Espacio: avanza un tiempo; si el compás tiene lugar crea uno nuevo, si no pasa al siguiente compás. */
  advance() {
    this.nombraSolo();
    const c = this.cursor, voice = this.voice!;
    const ops: Op[] = [];
    if (c.i < voice.beats.length - 1) { this.nextBeatPlain(); return; }
    const cap = barCapacity(this.masterBar), used = voiceUsed(voice);
    if (used < cap - 1) {
      const dur = fitDuration(this.curDur, cap - used); // la duración elegida se mantiene
      ops.push({ k: "insBeat", t: c.t, b: c.b, v: c.v, after: c.i, dur });
      this.commit(ops);
      this.setCursor({ i: c.i + 1 });
      return;
    }
    this.gotoNextBar(this.curDur);
  }
  /** Enter: siguiente compás (lo crea si es el último). */
  gotoNextBar(dur?: number) {
    if (dur === undefined) this.nombraSolo();
    const c = this.cursor, ops: Op[] = [];
    const bars = this.track.staves[0].bars.length;
    if (c.b + 1 >= bars) ops.push({ k: "barIns", at: bars });
    if (ops.length) this.commit(ops);
    this.setCursor({ b: c.b + 1, i: 0 }, true);
    // Compás vacío (silencio de redonda): toma la duración con la que se venía escribiendo.
    const nb = this.beat;
    const d = dur ?? this.curDur;
    if (nb && nb.voice.beats.length === 1 && nb.isRest && nb.duration !== d)
      this.commit([{ k: "dur", ...this.ref(), dur: d }], { history: false });
    this.emit();
  }
  ref(): BeatRef { const { t, b, v, i } = this.cursor; return { t, b, v, i }; }

  // ---------- escritura ----------
  /** Dígito en tablatura: dos dígitos seguidos (menos de 0.8 s) forman trastes de 10 a 24. */
  digit(d: number) {
    if (this.kind !== "tab") { this.setDurationByDigit(d); return; }
    const key = `${this.cursor.t}:${this.cursor.b}:${this.cursor.i}:${this.cursor.row}`;
    const now = Date.now(), buf = this.digitBuf;
    if (buf.key === key && now - buf.at < 800 && buf.first >= 1 && buf.first * 10 + d <= 24) {
      this.digitBuf = { key: "", first: -1, at: 0 };
      this.writeFret(buf.first * 10 + d);
      return;
    }
    this.digitBuf = { key, first: d, at: now };
    this.writeFret(d);
  }
  writeFret(fret: number) {
    const b = this.beat;
    if (!b) return;
    const ops: Op[] = [];
    if (b.isRest && b.voice.beats.length === 1 && b.duration !== this.curDur) ops.push({ k: "dur", ...this.ref(), dur: this.curDur });
    ops.push({ k: "fret", ...this.ref(), str: this.str, fret });
    this.commit(ops);
    const n = this.noteAtCursor();
    if (n) this.engine.playNote(n);
  }
  togglePitch(midi: number) {
    const b = this.beat;
    if (!b) return;
    const on = !b.notes.some((n) => n.realValue === midi);
    const ops: Op[] = [];
    if (on && b.isRest && b.voice.beats.length === 1 && b.duration !== this.curDur) ops.push({ k: "dur", ...this.ref(), dur: this.curDur });
    ops.push({ k: "pitch", ...this.ref(), pitch: midi, on });
    this.commit(ops);
    if (on) { const n = this.beat?.notes.find((x) => x.realValue === midi); if (n) this.engine.playNote(n); }
  }
  /** Pone o quita una pieza de percusión por su nota MIDI. La pista la agrega si su kit no la tenía
   *  (cualquier kit acepta batería y percusión latina). */
  togglePerc(midi: number) {
    const b = this.beat;
    if (!b) return;
    const arts = this.track.percussionArticulations;
    const on = !b.notes.some((n) => arts[n.percussionArticulation]?.outputMidiNumber === midi);
    const idx = arts.findIndex((a) => a.outputMidiNumber === midi);
    const ops: Op[] = [];
    if (on && b.isRest && b.voice.beats.length === 1 && b.duration !== this.curDur) ops.push({ k: "dur", ...this.ref(), dur: this.curDur });
    if (!on) for (const n of b.notes) { if (arts[n.percussionArticulation]?.outputMidiNumber === midi) ops.push({ k: "perc", ...this.ref(), art: n.percussionArticulation, on: false }); }
    else ops.push({ k: "perc", ...this.ref(), art: idx, on: true, midi });
    this.commit(ops);
    if (on) { const n = this.beat?.notes.find((x) => this.track.percussionArticulations[x.percussionArticulation]?.outputMidiNumber === midi); if (n) this.engine.playNote(n); }
  }
  /** Borrar: quita la nota de la cuerda; si el tiempo ya estaba vacío lo elimina y retrocede. */
  backspace() {
    const b = this.beat;
    if (!b) return;
    const n = this.kind === "tab" ? this.noteAtCursor() : null;
    if (n) { this.commit([{ k: "delNote", ...this.ref(), str: n.string }]); return; }
    if (b.notes.length && this.kind !== "tab") { this.commit([{ k: "clear", ...this.ref() }]); return; }
    if (b.voice.beats.length > 1) {
      const i = this.cursor.i;
      this.commit([{ k: "delBeat", ...this.ref() }]);
      this.setCursor({ i: Math.max(0, i - 1) });
      return;
    }
    this.prevBeat();
  }
  clearBeat() { this.commit([{ k: "clear", ...this.ref() }]); }
  // ---------- silencios, insertar, partir y juntar ----------
  /** Silencio: si hay notas, las quita; si ya está vacío, lo deja con la figura elegida y sigue. Así se escriben varios seguidos. */
  silencio() {
    const b = this.beat; if (!b) return;
    if (b.notes.length) { this.clearBeat(); return; }
    if (b.duration !== this.curDur) this.commit([{ k: "dur", ...this.ref(), dur: this.curDur }]);
    this.advance();
  }
  /** Pone un silencio de la figura elegida después de lo escrito, sin tocar sus notas, y sigue. */
  silencioSigue(): string { const b = this.beat; if (b?.notes.length && b.index === b.voice.beats.length - 1 && this.barGap < 1) this.gotoNextBar(); else if (b?.notes.length) { const m = this.insertar(true); if (m) return m; } this.silencio(); return ""; }
  private plan(p: Plan): string { if (p.why) return p.why; this.commit(p.ops); this.setCursor({ i: p.i }); return p.over > 1 ? "Al compás le sobra tiempo: acorta algo o borra un tiempo." : ""; }
  /** Abre un tiempo vacío antes o después del cursor, con la figura elegida. */
  insertar(after: boolean): string { this.cut(); return this.plan(planInsertar(this.score, this.ref(), this.curDur, 0, after)); }
  partir(en: 2 | 3 = 2): string { const m = this.plan(planPartir(this.score, this.ref(), en)); if (!m && this.beat) this.curDur = this.beat.duration; return m; }
  juntar(): string { const m = this.plan(planJuntar(this.score, this.ref())); if (!m && this.beat) this.curDur = this.beat.duration; return m; }
  // ---------- nombre del acorde ----------
  /** Cómo se escriben los nombres (C D E o Do Re Mi). */
  sys: NameSys = "en";
  /** Al avanzar, el acorde recién escrito queda con su nombre. */
  autoNombre = false;
  get nombre() { return nombreEn(this.beat); }
  sugerencia(max = 3): Sugerencia | null { return this.beat && this.kind !== "drums" ? sugiere(this.score, this.ref(), this.sys, max) : null; }
  /** Escribe (o quita, con null) el nombre sobre el tiempo del cursor. Si es el acorde escrito, lleva su diagrama. */
  nombrar(name: string | null): string {
    const b = this.beat; if (!b) return "Pon el cursor en un tiempo."; const s = name ? this.sugerencia(4) : null;
    this.cut(); this.commit(ponerNombre(this.score, this.ref(), name, name && s?.names.includes(name) ? s.frets : [])); return name ? `${name} en el compás ${this.cursor.b + 1}.` : "Nombre quitado.";
  }
  /** Nombra los acordes de la selección o de toda la pista. */
  nombrarTodos(): string {
    if (this.kind === "drums") return "Esta pista es de percusión: no lleva acordes."; const o = this.sel ? ordered(this.sel) : null, t = this.sel?.t ?? this.cursor.t, x = nombrarTodo(this.score, t, o ? o.s.b : 0, o ? o.e.b : this.score.masterBars.length - 1, this.sys);
    this.cut(); this.commit(x.ops); return x.n ? `${x.n} ${x.n === 1 ? "acorde con nombre" : "acordes con nombre"}.${x.sin ? ` En ${x.sin} ${x.sin === 1 ? "compás" : "compases"} las notas no forman un acorde claro.` : ""}` : x.sin ? "Aquí las notas no forman un acorde claro." : "No hay acordes sin nombre.";
  }
  private nombraSolo() {
    const b = this.beat; if (!this.autoNombre || !b || b.notes.length < 3 || nombreEn(b)) return; const s = this.sugerencia(1); if (!s || s.de !== "tiempo") return;
    // Solo cuando cambia: repetir el mismo acorde no repite su nombre dentro del compás.
    for (let i = b.index - 1; i >= 0; i--) { const n = nombreEn(b.voice.beats[i]); if (n) { if (n === s.names[0]) return; break; } }
    this.commit(ponerNombre(this.score, this.ref(), s.names[0], s.frets));
  }
  deleteBeat() { this.commit([{ k: "delBeat", ...this.ref() }]); }

  setDuration(dur: number) {
    this.curDur = dur;
    const b = this.beat;
    if (b && b.duration !== dur) this.commit([{ k: "dur", ...this.ref(), dur }]);
    else this.emit();
  }
  setDurationByDigit(d: number) {
    const map: Record<number, number> = { 1: D.Whole, 2: D.Half, 4: D.Quarter, 8: D.Eighth, 6: D.Sixteenth, 3: D.ThirtySecond };
    if (map[d]) this.setDuration(map[d]);
  }
  shorter() { const b = this.beat; if (b && b.duration < 64) this.setDuration(b.duration * 2); }
  longer() { const b = this.beat; if (b && b.duration > 1) this.setDuration(b.duration / 2); }
  toggleDot() { const b = this.beat; if (b) this.commit([{ k: "dots", ...this.ref(), n: b.dots ? 0 : 1 }]); }
  toggleDoubleDot() { const b = this.beat; if (b) this.commit([{ k: "dots", ...this.ref(), n: b.dots === 2 ? 0 : 2 }]); }
  toggleTuplet(n = 3) { const b = this.beat; if (b) this.commit([{ k: "tuplet", ...this.ref(), n: b.hasTuplet && b.tupletNumerator === n ? 0 : n }]); }

  toggleNoteFx(fx: NoteFx): string | null {
    const b = this.beat;
    if (!b) return null;
    const notes = this.kind === "tab" ? [this.noteAtCursor()].filter(Boolean) : b.notes;
    if (!notes.length) return "Primero escribe una nota en esta cuerda.";
    const on = !noteFxState(notes[0]!, fx);
    this.commit(notes.map((n) => ({ k: "noteFx", ...this.ref(), fx, on, ...(this.kind === "tab" ? { str: n!.string } : this.kind === "drums" ? { art: n!.percussionArticulation } : { pitch: n!.realValue }) }) as Op));
    return null;
  }
  beatFx(fx: "tap" | "slap" | "pop" | "fadeIn" | "vibratoBeat") {
    const b = this.beat;
    if (!b) return;
    const cur = fx === "tap" ? b.tap : fx === "slap" ? b.slap : fx === "pop" ? b.pop : fx === "fadeIn" ? b.fade !== at.model.FadeType.None : b.vibrato !== at.model.VibratoType.None;
    this.commit([{ k: "beatFx", ...this.ref(), fx, val: !cur }]);
  }
  pickStroke(dir: 0 | 1 | 2) { const b = this.beat; if (b) this.commit([{ k: "beatFx", ...this.ref(), fx: "pickStroke", val: b.pickStroke === dir ? 0 : dir }]); }
  /** Dinámica efectiva en el cursor (la del propio tiempo). */
  get dynamic() { return this.beat ? dynIndex(this.beat.dynamics) : 5; }
  setDynamic(i: number) { this.commit([{ k: "dynFrom", ...this.ref(), val: Math.max(0, Math.min(7, i)) }]); }
  louder() { this.setDynamic(this.dynamic + 1); }
  softer() { this.setDynamic(this.dynamic - 1); }
  hairpin(type: 1 | 2) { const b = this.beat; if (b) this.commit([{ k: "beatFx", ...this.ref(), fx: "crescendo", val: b.crescendo === type ? 0 : type }]); }
  text(t: string) { this.commit([{ k: "beatFx", ...this.ref(), fx: "text", val: t || null }]); }

  // ---------- compases ----------
  insertBar(after = true) {
    const at2 = this.cursor.b + (after ? 1 : 0);
    this.commit([{ k: "barIns", at: at2 }]);
    this.setCursor({ b: at2, i: 0 });
  }
  deleteBar() { this.commit([{ k: "barDel", at: this.cursor.b }]); }
  barProp(prop: Extract<Op, { k: "barProp" }>["prop"], val: number | string | boolean | null) {
    this.commit([{ k: "barProp", b: this.cursor.b, prop, val }]);
  }

  // ---------- selección y portapapeles ----------
  /** Empieza a seleccionar desde el cursor (o termina si ya estaba seleccionando). */
  toggleSelecting(on = !this.selecting) {
    this.selecting = on;
    const c = this.cursor;
    if (on && !this.sel) this.sel = { t: c.t, v: c.v, a: { b: c.b, i: c.i }, z: { b: c.b, i: c.i } };
    if (!on) this.sel = null;
    this.emit();
  }
  clearSelection() { if (this.sel || this.selecting) { this.sel = null; this.selecting = false; this.emit(); } }
  /** Extiende la selección a compases completos (o a toda la pista). */
  selectBars(all = false) {
    const c = this.cursor, bars = this.track.staves[0].bars;
    const s = all ? 0 : Math.min(this.sel?.a.b ?? c.b, this.sel?.z.b ?? c.b);
    const e = all ? bars.length - 1 : Math.max(this.sel?.a.b ?? c.b, this.sel?.z.b ?? c.b);
    this.sel = { t: c.t, v: c.v, a: { b: s, i: 0 }, z: { b: e, i: (voiceAt(this.track, e, c.v)?.beats.length ?? 1) - 1 }, all: this.sel?.all };
    this.selecting = true;
    this.emit();
  }
  /** Activa o quita «todas las pistas»: la selección pasa a ser de compases completos de la canción. */
  toggleAllTracks() {
    const c = this.cursor;
    if (!this.sel) this.sel = { t: c.t, v: c.v, a: { b: c.b, i: 0 }, z: { b: c.b, i: 0 } };
    this.sel.all = !this.sel.all;
    this.selecting = true;
    if (this.sel.all) this.wholeBars();
    this.emit();
  }
  private wholeBars() {
    const sel = this.sel!, { s, e } = ordered(sel), bars = this.score.tracks[sel.t].staves[0].bars;
    const fwd = sel.a.b <= sel.z.b;
    const first = { b: s.b, i: 0 }, last = { b: e.b, i: (voiceAt(this.score.tracks[sel.t], e.b, sel.v)?.beats.length ?? bars[e.b].voices[0].beats.length) - 1 };
    sel.a = fwd ? first : last; sel.z = fwd ? last : first;
  }
  get selBars() { if (!this.sel) return 0; const { s, e } = ordered(this.sel); return e.b - s.b + 1; }
  /** Lo que hay que copiar: la selección o, sin ella, el tiempo del cursor. */
  private target(): Selection {
    const c = this.cursor;
    return this.sel ?? { t: c.t, v: c.v, a: { b: c.b, i: c.i }, z: { b: c.b, i: c.i } };
  }
  get selectedCount() { return this.sel ? (this.sel.all ? this.selBars : countSelected(this.score, this.sel)) : 0; }
  get clip(): Clip | null { return loadClip(); }
  copySel(): string {
    const clip = copy(this.score, this.target());
    saveClip(clip);
    const n = clip.bars.reduce((k, b) => k + b.length, 0);
    if (clip.tracks) return `Copiado: ${clip.bars.length} ${clip.bars.length > 1 ? "compases" : "compás"} de todas las pistas.`;
    return clip.whole ? `Copiado: ${clip.bars.length} ${clip.bars.length > 1 ? "compases" : "compás"} de ${clip.from}.` : `Copiado: ${n} tiempo${n > 1 ? "s" : ""} de ${clip.from}.`;
  }
  cutSel(): string {
    const msg = this.copySel().replace("Copiado", "Cortado");
    this.commit(planClear(this.score, this.target()));
    return msg;
  }
  /** Pega en el inicio de la selección o en el cursor. `insert` abre compases nuevos en vez de sobrescribir. */
  paste(insert = false): string {
    const clip = loadClip();
    if (!clip) return "Primero copia algo.";
    const t = this.target();
    const start = t.a.b < t.z.b || (t.a.b === t.z.b && t.a.i <= t.z.i) ? t.a : t.z;
    const kind = this.kind;
    let warn = "";
    if (!clip.tracks && (clip.kind === "drums") !== (kind === "drums")) warn = " Solo se pegó el ritmo: la batería y los instrumentos con altura no se pueden convertir entre sí.";
    if (insert && !clip.whole) return "Para insertar, copia compases completos (botón «Compases»).";
    this.commit(planPaste(this.score, t.t, t.v, insert ? { b: start.b, i: 0 } : start, clip, insert));
    this.clearSelection();
    this.setCursor({ b: start.b, i: insert ? 0 : start.i });
    return `${insert ? "Insertado" : "Pegado"} en el compás ${start.b + 1}.${warn}`;
  }
  /** Copia los compases seleccionados y los inserta justo después. */
  duplicate(): string {
    if (!this.sel) return "Selecciona primero los compases.";
    this.selectBars();
    const clip = copy(this.score, this.sel);
    const { e } = ordered(this.sel);
    this.commit(planPaste(this.score, this.sel.t, this.sel.v, { b: e.b + 1, i: 0 }, clip, true));
    const n = clip.bars.length;
    this.clearSelection();
    this.setCursor({ b: e.b + 1, i: 0 });
    return `Duplicado: ${n} ${n > 1 ? "compases" : "compás"}.`;
  }
  /** Borra de la canción los compases seleccionados (en todas las pistas). */
  deleteBars(): string {
    const t = this.target();
    const n = ordered(t).e.b - ordered(t).s.b + 1;
    this.commit(planDeleteBars(this.score, t));
    this.clearSelection();
    this.setCursor({ b: Math.min(ordered(t).s.b, this.track.staves[0].bars.length - 1), i: 0 });
    return `Se borraron ${n} ${n > 1 ? "compases" : "compás"}.`;
  }
  // ---------- comentarios y propuestas ----------
  get comments(): BarComment[] { return comments(this.score); }
  get proposals(): Proposal[] { return proposals(this.score); }
  addComment(b: number, text: string, by: string, voz?: BarComment["voz"]) {
    const t = text.trim() || (voz ? "Nota de voz" : "");
    if (!t) return;
    this.commit([{ k: "comment", c: { id: crypto.randomUUID(), b, text: t, by, at: Date.now(), ...(voz ? { voz } : {}) } }]);
  }
  setCommentDone(c: BarComment, done: boolean) { this.commit([{ k: "comment", c: { ...c, done } }]); }
  deleteComment(id: string) { this.commit([{ k: "comment", del: id }]); }
  startProposal() {
    if (this.proposal) return;
    this.proposal = { base: this.json(), batches: [], redo: [], undo: this.undoStack.slice(), at: Date.now() };
    this.redoStack.length = 0;
    this.emit();
  }
  get proposalSize() { return this.proposal ? this.proposal.batches.reduce((n, b) => n + b.length, 0) : 0; }
  /** Vuelve a la canción como estaba al empezar (lo editado se descarta o se guarda como propuesta). */
  private endProposal(): { ops: Op[]; base: string } | null {
    const p = this.proposal;
    if (!p) return null;
    this.proposal = null;
    const ops = p.batches.flat();
    this.score = fromJson(p.base);
    finishScore(this.score);
    this.undoStack = p.undo; this.redoStack.length = 0;
    this.changed(false);
    this.clampCursor();
    this.rerender();
    return { ops, base: p.base };
  }
  discardProposal() { this.endProposal(); this.emit(); }
  sendProposal(title: string, by: string): string {
    const r = this.endProposal();
    if (!r || !r.ops.length) { this.emit(); return "La propuesta no tenía cambios."; }
    this.commit([{ k: "proposal", p: { id: crypto.randomUUID(), title: title.trim() || "Propuesta", by, at: Date.now(), ops: r.ops, bars: this.score.masterBars.length, tracks: this.score.tracks.length } }]);
    return `Propuesta enviada (${r.ops.length} cambio${r.ops.length > 1 ? "s" : ""}). Quien edite la canción la verá en Propuestas.`;
  }
  /** Aplica una propuesta (se puede deshacer) y la quita de la lista. */
  acceptProposal(id: string): string {
    const p = this.proposals.find((x) => x.id === id);
    if (!p) return "";
    const moved = p.bars !== this.score.masterBars.length || p.tracks !== this.score.tracks.length;
    this.commit([...p.ops, { k: "proposal", del: id }]);
    return `Aplicada «${p.title}» de ${p.by}.${moved ? " Ojo: la canción cambió de compases o pistas desde que se propuso; revisa el resultado (deshacer la quita)." : " Deshacer la quita."}`;
  }
  rejectProposal(id: string) { this.commit([{ k: "proposal", del: id }]); }

  // ---------- obra completa: secciones como bloques ----------
  get sections(): SectionBlock[] { return sections(this.score); }
  gotoBar(b: number) { this.clearSelection(); this.setCursor({ b: Math.max(0, Math.min(b, this.score.masterBars.length - 1)), i: 0 }); }
  /** Selecciona los compases de una sección en todas las pistas. */
  selectSection(k: number) {
    const s = this.sections[k];
    if (!s) return;
    const c = this.cursor;
    this.sel = { t: c.t, v: c.v, a: { b: s.b, i: 0 }, z: { b: s.e, i: (voiceAt(this.track, s.e, c.v)?.beats.length ?? 1) - 1 }, all: true };
    this.selecting = true;
    this.setCursor({ b: s.b, i: 0 }, true);
    this.emit();
  }
  dupSection(k: number): string {
    const s = this.sections[k];
    if (!s) return "";
    this.commit(planDupSection(this.score, s.b, s.e));
    this.gotoBar(s.e + 1);
    return `Sección «${s.name}» duplicada (${s.e - s.b + 1} compases).`;
  }
  /** Mueve la sección un lugar antes (-1) o después (+1) de la sección vecina. */
  moveSection(k: number, dir: -1 | 1): string {
    const list = this.sections, s = list[k], o = list[k + dir];
    if (!s || !o) return dir < 0 ? "Ya es la primera sección." : "Ya es la última sección.";
    const plan = planMoveBars(this.score, s.b, s.e, dir < 0 ? o.b : o.e + 1);
    if (!plan) return "";
    this.commit(plan.ops);
    this.gotoBar(plan.at);
    return `«${s.name}» ahora va ${dir < 0 ? "antes" : "después"} de «${o.name}».`;
  }
  /** Lleva la sección al lugar `to` de la lista (0 = primera). */
  placeSection(k: number, to: number): string {
    const list = this.sections, s = list[k]; to = Math.max(0, Math.min(list.length - 1, to)); if (!s || to === k) return "";
    const plan = planMoveBars(this.score, s.b, s.e, to < k ? list[to].b : list[to].e + 1); if (!plan) return "";
    this.commit(plan.ops); this.gotoBar(plan.at); return `«${s.name}» ahora es la parte ${to + 1} de ${list.length}.`;
  }
  /** Sube o baja un semitono la nota del cursor (en tablatura, solo la de esa cuerda; si no, el acorde). */
  nudge(semis: number): string {
    const b = this.beat; if (!b?.notes.length || this.kind === "drums") return "";
    if (this.kind === "tab") { const n = this.noteAtCursor(); if (!n) return ""; const f = n.fret + semis; if (f < 0 || f > 24) return f < 0 ? "Ya está al aire: más grave no hay en esta cuerda." : "No hay más trastes en esta cuerda."; this.commit([{ k: "fret", ...this.ref(), str: n.string, fret: f }]); }
    else { const { t, b: bi, v, i } = this.cursor, r = planTranspose(this.score, { t, v, a: { b: bi, i }, z: { b: bi, i } }, semis); if (r.lost || !r.ops.length) return "Esa nota queda fuera del instrumento."; this.commit(r.ops); }
    const n = this.noteAtCursor(); if (n) this.engine.playNote(n); return "";
  }
  deleteSection(k: number): string {
    const s = this.sections[k];
    if (!s) return "";
    this.commit(planDeleteSection(this.score, s.b, s.e));
    this.gotoBar(s.b);
    return `Se borró «${s.name}».`;
  }
  renameSection(k: number, name: string) {
    const s = this.sections[k];
    if (!s) return;
    const n = name.trim();
    this.commit([{ k: "barProp", b: s.b, prop: "section", val: n ? `${s.marker || n.slice(0, 1).toUpperCase()}|${n}` : null }]);
  }
  /** Compases que abarca la selección (o el del cursor). */
  private range() { const t = this.target(), { s, e } = ordered(t); return { s: s.b, e: e.b, all: !!t.all, t: t.t }; }
  /** Doble tiempo (0.5) o mitad de tiempo (2) en los compases seleccionados. */
  scaleTime(factor: 0.5 | 2): string {
    const r = this.range();
    const { ops, lost } = planScaleTime(this.score, r.t, r.s, r.e, factor, r.all);
    this.commit(ops);
    this.clearSelection();
    this.setCursor({ b: r.s, i: 0 });
    const what = factor === 2 ? "Mitad de tiempo" : "Doble tiempo";
    return `${what} en ${r.all ? "todas las pistas" : "esta pista"}, compás ${r.s + 1}${r.e > r.s ? `–${r.e + 1}` : ""}.${factor === 2 ? " Se agregaron compases para que quepa." : ""}${lost ? ` ${lost} nota${lost > 1 ? "s" : ""} ya no se podía${lost > 1 ? "n" : ""} acortar.` : ""}`;
  }
  /** Cambia la métrica de los compases seleccionados y reacomoda las notas de todas las pistas. */
  changeMeter(ts: string): string {
    const r = this.range();
    const plan = planChangeMeter(this.score, r.s, r.e, ts);
    if (!plan) return "Métrica no válida.";
    this.commit(plan.ops);
    this.clearSelection();
    this.setCursor({ b: r.s, i: 0 });
    const n = r.e - r.s + 1;
    return `Compases ${r.s + 1}–${r.s + plan.bars} en ${ts}${plan.bars !== n ? ` (eran ${n}, ahora ${plan.bars})` : ""}.`;
  }
  /** Aplica una técnica a todas las notas seleccionadas (o la quita si todas la tenían). */
  fxOnSelection(fx: NoteFx): string {
    if (!this.sel) return "Selecciona primero las notas o compases.";
    const { ops, notes, on } = planFxOnSelection(this.score, this.sel, fx);
    if (!notes) return "La selección no tiene notas.";
    this.commit(ops);
    return `${on ? "Aplicado a" : "Quitado de"} ${notes} nota${notes > 1 ? "s" : ""}.`;
  }
  deleteSel() { this.commit(planClear(this.score, this.target())); }
  /** Transpone la selección; sin selección, toda la pista. */
  // ---------- escritura activa ----------
  /** Repite el tiempo anterior: si el actual tiene notas, lo copia al siguiente; si está vacío,
   *  copia aquí el anterior. Así se escriben ritmos repetidos con un solo botón. */
  repeatPrev(): string {
    const c = this.cursor;
    const cur = this.beat;
    if (!cur) return "";
    let src: { b: number; i: number } | null = null;
    if (cur.notes.length) src = { b: c.b, i: c.i };
    else if (c.i > 0) src = { b: c.b, i: c.i - 1 };
    else if (c.b > 0) { const pv = voiceAt(this.track, c.b - 1, c.v); if (pv?.beats.length) src = { b: c.b - 1, i: pv.beats.length - 1 }; }
    if (!src) return "No hay un tiempo anterior que repetir.";
    // Siempre como «tiempo suelto»: si el compás tenía un solo tiempo, la copia contaba como compás
    // completo y al pegar reemplazaba el compás entero.
    const clip = { ...copy(this.score, { t: c.t, v: c.v, a: src, z: src }), whole: false };
    if (cur.notes.length) this.advance();
    const at0 = { b: this.cursor.b, i: this.cursor.i };
    this.commit(planPaste(this.score, c.t, c.v, at0, clip));
    this.setCursor(at0);
    return "";
  }
  /** Lo que le falta (positivo) o sobra (negativo) al compás del cursor, en ticks. */
  get barGap() {
    const voice = this.voice;
    return voice ? barCapacity(this.masterBar) - voiceUsed(voice) : 0;
  }
  /** Completa el compás con silencios. */
  fillBar(): string {
    const c = this.cursor, gap = this.barGap;
    if (gap < 1) return gap < -1 ? "Este compás tiene de más: acorta o borra algún tiempo." : "El compás ya está completo.";
    const voice = this.voice;
    if (!voice) return "No encontré la voz del cursor.";
    const clip = copy(this.score, { t: c.t, v: c.v, a: { b: c.b, i: 0 }, z: { b: c.b, i: voice.beats.length - 1 } });
    // Un compás vacío (un silencio) se llena desde cero.
    const keep = voice.beats.length === 1 && voice.beats[0].isEmpty ? [] : clip.bars[0] ?? [];
    const fill = restsFor(keep.length ? gap : barCapacity(this.masterBar));
    this.commit([{ k: "setVoice", t: c.t, b: c.b, v: c.v, beats: [...keep, ...fill] }]);
    return "Compás completado con silencios.";
  }
  /** Aplica un patrón de rasgueo a la selección o al compás del cursor. */
  strum(p: StrumPattern, range?: { a: number; z: number }): string {
    if (this.kind !== "tab") return "Los rasgueos son para guitarras y bajos en tablatura.";
    const t = this.sel ? this.sel.t : this.cursor.t;
    const a = range ? range.a : this.sel ? Math.min(this.sel.a.b, this.sel.z.b) : this.cursor.b, z = range ? range.z : this.sel ? Math.max(this.sel.a.b, this.sel.z.b) : this.cursor.b;
    const { ops, done, skipped } = planStrum(this.score, t, a, z, p);
    if (ops.length) this.commit(ops);
    this.clearSelection();
    if (!done) return `No se aplicó: cada compás necesita un acorde escrito y compás de ${p.ts}.`;
    return `«${p.name}» en ${done} ${done === 1 ? "compás" : "compases"}.${skipped ? ` ${skipped} sin acorde o con otro compás se dejaron igual.` : ""}`;
  }
  /** Escribe un traste en una cuerda (diapasón táctil). Fila 0 = la cuerda más aguda. */
  fretOn(row: number, fret: number) {
    this.setCursor({ row });
    this.writeFret(fret);
  }

  /** Compases que tocan las herramientas de ritmo: los de la selección o, sin ella, toda la pista. */
  private rhythmRange(): { a: number; z: number; whole: boolean } {
    const last = this.score.masterBars.length - 1;
    if (!this.sel) return { a: 0, z: last, whole: true };
    const o = ordered(this.sel);
    return { a: o.s.b, z: o.e.b, whole: false };
  }
  /** Cuantizar: lleva los ataques y finales a la rejilla (480 corchea, 240 semicorchea, 320 tresillo). */
  quantize(grid: number): string {
    const { a, z, whole } = this.rhythmRange(), tr = this.track, v = this.cursor.v, mbs = this.score.masterBars;
    const base = mbs[a].start, evs: TickEv[] = [];
    for (let b = a; b <= z; b++) {
      const voice = voiceAt(tr, b, v); if (!voice) continue;
      for (const bt of voice.beats) {
        if (bt.isRest || !bt.notes.length) continue;
        const s = mbs[b].start + bt.playbackStart - base, e = s + bt.playbackDuration;
        const clip = beatToClip(tr, bt);
        const last = evs[evs.length - 1];
        // Ligadura desde el tiempo anterior: se alarga ese evento.
        if (last && clip.notes.length && clip.notes.every((n) => n.fx.includes("tie")) && Math.abs(last.e - s) < 10) { last.e = e; continue; }
        evs.push({ s, e, notes: clip.notes });
      }
    }
    if (!evs.length) return "No hay notas que cuantizar aquí.";
    const barTicks = mbs.slice(a, z + 1).map((m) => m.calculateDuration());
    const bars = rebuild(evs, barTicks, grid);
    this.commit(bars.map((beats, i) => ({ k: "setVoice", t: this.cursor.t, b: a + i, v, beats }) as Op));
    const name = grid === 240 ? "semicorcheas" : grid === 320 ? "tresillos" : grid === 960 ? "negras" : "corcheas";
    return `Cuantizado a ${name} ${whole ? "en toda la pista" : `en los compases ${a + 1}–${z + 1}`}.`;
  }
  /** Swing: cómo se tocan las corcheas o semicorcheas (lo escrito no cambia). 0 = parejo. */
  swing(feel: number): string {
    const { a, z, whole } = this.rhythmRange();
    const ops: Op[] = [];
    for (let b = a; b <= z; b++) ops.push({ k: "barProp", b, prop: "feel", val: feel } as Op);
    this.commit(ops);
    return feel ? `Swing ${["", "de semicorcheas", "de corcheas", "con puntillo (semicorcheas)", "con puntillo (corcheas)"][feel] ?? ""} ${whole ? "en toda la canción" : `en los compases ${a + 1}–${z + 1}`}.` : "Ritmo parejo otra vez.";
  }
  /** Humanizar: varía un poco la fuerza de cada golpe (los tiempos fuertes un poco más). Se puede deshacer. */
  humanize(amount = 1): string {
    const { a, z, whole } = this.rhythmRange(), tr = this.track, v = this.cursor.v, ops: Op[] = [];
    let seed = 7 + a * 31 + this.cursor.t * 101;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let b = a; b <= z; b++) {
      const voice = voiceAt(tr, b, v); if (!voice) continue;
      const beats = voice.beats.map((bt) => {
        const cb = beatToClip(tr, bt);
        if (!cb.notes.length) return cb;
        const strong = bt.playbackStart % 1920 === 0, onBeat = bt.playbackStart % 960 === 0;
        const r = rnd(), d = strong ? amount : onBeat ? (r < 0.3 ? amount : 0) : r < 0.35 ? -amount : r > 0.85 ? amount : 0;
        return { ...cb, dyn: Math.max(1, Math.min(6, (cb.dyn ?? 4) + d)) };
      });
      ops.push({ k: "setVoice", t: this.cursor.t, b, v, beats } as Op);
    }
    this.commit(ops);
    return `Humanizado ${whole ? "en toda la pista" : `en los compases ${a + 1}–${z + 1}`}: los tiempos fuertes suenan un poco más y los demás varían.`;
  }
  /** Cambia el tono de toda la canción (todas las pistas menos la batería) en un solo paso de deshacer. */
  transposeSong(semis: number): string {
    const ops: Op[] = []; let lost = 0;
    this.score.tracks.forEach((tr, t) => {
      if (kindOf(tr) === "drums") return;
      const bars = tr.staves[0].bars;
      for (const v of voiceIds(tr, bars.length - 1)) {
        const last = voiceAt(tr, bars.length - 1, v);
        if (!last) continue;
        const r = planTranspose(this.score, { t, v, a: { b: 0, i: 0 }, z: { b: bars.length - 1, i: last.beats.length - 1 } }, semis);
        ops.push(...r.ops); lost += r.lost;
      }
    });
    if (ops.length) this.commit(ops);
    return `Canción ${semis > 0 ? "+" : ""}${semis} semitono${Math.abs(semis) === 1 ? "" : "s"}.${lost ? ` ${lost} nota${lost > 1 ? "s" : ""} quedaba${lost > 1 ? "n" : ""} fuera del rango y se quitó.` : ""}`;
  }
  /** Transpone una pista completa (todas sus voces). */
  transposeTrack(t: number, semis: number): string {
    const tr = this.score.tracks[t];
    if (!tr || kindOf(tr) === "drums") return "La batería no se transpone.";
    const bars = tr.staves[0].bars;
    const ops: Op[] = [];
    let lost = 0;
    for (const v of voiceIds(tr, bars.length - 1)) {
      const last = voiceAt(tr, bars.length - 1, v);
      if (!last) continue;
      const r = planTranspose(this.score, { t, v, a: { b: 0, i: 0 }, z: { b: bars.length - 1, i: last.beats.length - 1 } }, semis);
      ops.push(...r.ops); lost += r.lost;
    }
    this.commit(ops);
    return `«${tr.name}»: ${semis > 0 ? "+" : ""}${semis} semitono${Math.abs(semis) === 1 ? "" : "s"}.${lost ? ` ${lost} nota${lost > 1 ? "s" : ""} quedaba${lost > 1 ? "n" : ""} fuera del rango y se quitó.` : ""}`;
  }
  transpose(semis: number): string {
    if (this.kind === "drums") return "La batería no se transpone.";
    const bars = this.track.staves[0].bars, c = this.cursor;
    const sel = this.sel ?? { t: c.t, v: c.v, a: { b: 0, i: 0 }, z: { b: bars.length - 1, i: (voiceAt(this.track, bars.length - 1, c.v)?.beats.length ?? 1) - 1 } };
    const { ops, lost } = planTranspose(this.score, sel, semis);
    this.commit(ops);
    const what = this.sel ? "la selección" : "toda la pista";
    return `${semis > 0 ? "+" : ""}${semis} semitono${Math.abs(semis) > 1 ? "s" : ""} en ${what}.${lost ? ` ${lost} nota${lost > 1 ? "s" : ""} quedaba${lost > 1 ? "n" : ""} fuera del rango del instrumento y se quitó.` : ""}`;
  }

  // ---------- tempo ----------
  /** Posición del cursor dentro de su compás (0 = inicio, 1 = final), por duración. */
  get beatRatio() {
    const c = this.cursor, voice = this.voice!;
    let t = 0;
    for (let i = 0; i < c.i && i < voice.beats.length; i++) t += beatTicks(voice.beats[i]);
    return Math.min(0.999, t / barCapacity(this.masterBar));
  }
  get tempoHere() { return tempoAt(this.score, this.cursor.b, this.beatRatio); }
  get tempoList() { return tempoChanges(this.score); }
  private barTempos(b: number) {
    return this.score.masterBars[b].tempoAutomations.filter((a) => a.type === at.model.AutomationType.Tempo).map((a) => ({ r: a.ratioPosition, bpm: a.value }));
  }
  /** Cambia el tempo. `from`: desde este tiempo en adelante. `bar`: solo este compás (después vuelve el anterior). */
  setTempo(bpm: number, mode: "from" | "bar" = "from") {
    const c = this.cursor, r = mode === "bar" ? 0 : this.beatRatio;
    const ops: Op[] = [];
    const after = tempoAt(this.score, c.b + 1, 0);
    const keep = mode === "bar" ? [] : this.barTempos(c.b).filter((x) => Math.abs(x.r - r) > 1e-3);
    ops.push({ k: "tempo", b: c.b, list: [...keep, { r, bpm }] });
    const next = c.b + 1;
    if (mode === "bar" && next < this.score.masterBars.length && !this.barTempos(next).some((x) => x.r === 0))
      ops.push({ k: "tempo", b: next, list: [{ r: 0, bpm: after }, ...this.barTempos(next)] });
    this.commit(ops);
  }
  /** Accelerando o ritardando: del tempo actual a `to` bpm, repartido tiempo por tiempo hasta el compás `endBar`. */
  tempoRamp(to: number, endBar: number) {
    const c = this.cursor, from = this.tempoHere, last = Math.max(c.b, Math.min(endBar, this.score.masterBars.length - 1));
    const steps: { b: number; r: number }[] = [];
    for (let b = c.b; b <= last; b++) {
      const n = this.score.masterBars[b].timeSignatureNumerator;
      for (let k = 0; k < n; k++) { const r = k / n; if (b > c.b || r >= this.beatRatio - 1e-6) steps.push({ b, r }); }
    }
    const ops: Op[] = [];
    for (let b = c.b; b <= last; b++) {
      const mine = steps.filter((x) => x.b === b);
      const list = mine.map((x) => { const j = steps.indexOf(x); return { r: x.r, bpm: from + ((to - from) * (j + 1)) / steps.length }; });
      const keep = b === c.b ? this.barTempos(b).filter((x) => x.r < this.beatRatio - 1e-6) : [];
      ops.push({ k: "tempo", b, list: [...keep, ...list] });
    }
    this.commit(ops);
  }
  removeTempo(b: number, r: number) {
    this.commit([{ k: "tempo", b, list: this.barTempos(b).filter((x) => Math.abs(x.r - r) > 1e-3) }]);
  }

  // ---------- bends ----------
  get bendShape(): BendShape { return this.kind === "tab" ? bendShapeOf(this.noteAtCursor()) : "none"; }
  bend(shape: BendShape): string | null {
    const n = this.noteAtCursor();
    if (this.kind !== "tab" || !n) return "Primero escribe una nota en esta cuerda.";
    this.commit([{ k: "bend", ...this.ref(), str: n.string, shape: this.bendShape === shape ? "none" : shape }]);
    const fresh = this.noteAtCursor();
    if (fresh) this.engine.playNote(fresh);
    return null;
  }

  stringOfRow = (row: number) => rowToString(this.track, row);
  rowOfString = (s: number) => stringToRow(this.track, s);
}

/** La duración más larga que cabe en lo que queda del compás, sin pasar la actual. */
function fitDuration(cur: number, remaining: number): number {
  for (const d of [cur, cur * 2, cur * 4, cur * 8, cur * 16]) {
    if (d > 64) break;
    const t = 3840 / d;
    if (t <= remaining + 0.5) return d;
  }
  return 64;
}
export { beatTicks };

/** Primer compás que tocan los cambios, si todos son locales (notas, compases, tempo). Si alguno
 *  cambia la pista o la canción entera, `undefined` = dibujar todo. */
function firstBar(ops: Op[]): number | undefined {
  let min = Infinity;
  for (const o of ops) {
    if ("b" in o && typeof o.b === "number") min = Math.min(min, o.b);
    else if ((o.k === "barIns" || o.k === "barDel")) min = Math.min(min, o.at);
    else return undefined;
  }
  return Number.isFinite(min) ? min : undefined;
}
