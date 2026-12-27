// Envoltura de alphaTab: render de partitura/tablatura y reproducción con el banco de sonidos elegido.
import * as at from "@coderline/alphatab";
import type { FxEngine, FxTrack } from "./fxEngine";
import { songMidi } from "./smf";
import { channelsOf, drumsOff } from "./canales";
import "./voces";
import { drumKit, fxAtBar, fxChanges, masterOf, type MasterFx } from "../score/model";

// alphaTab 1.8.4 (salida con AudioWorklet): al oír cada nota mientras escribes, play() y pause() llegan muy
// seguidos; play() arranca su fuente cuando termina de cargar el worklet y para entonces pause() ya la paró
// o play() ya creó otra. El navegador lanza «cannot call start more than once» / «stop without start» como
// errores sin atrapar (la prueba de humo los detecta). Son inofensivos: se ignoran solo esos dos casos.
if (typeof AudioScheduledSourceNode !== "undefined") {
  const guard = <K extends "start" | "stop">(proto: { [k in K]: (...a: number[]) => void }, k: K) => {
    const f = proto[k];
    proto[k] = function (this: unknown, ...a: number[]) {
      try { return f.apply(this, a); } catch (e) { if ((e as DOMException)?.name !== "InvalidStateError") throw e; }
    } as (typeof proto)[K];
  };
  guard(AudioScheduledSourceNode.prototype as never, "stop");
  guard(AudioScheduledSourceNode.prototype as never, "start");
  if (typeof AudioBufferSourceNode !== "undefined") guard(AudioBufferSourceNode.prototype as never, "start");
}

// Misma carrera, otro síntoma: si pause() llega antes de que cargue el worklet, play() termina después y usa
// una fuente que pause() ya quitó (null.connect). Se deja una fuente muda en su lugar; el worklet sobrante
// queda en silencio y lo desconecta la siguiente pausa.
{
  const W = (at.synth as unknown as { AlphaSynthAudioWorkletOutput?: { prototype: { pause(): void } } }).AlphaSynthAudioWorkletOutput;
  if (W) {
    const mute = { connect() {}, disconnect() {}, start() {}, stop() {} };
    const orig = W.prototype.pause;
    W.prototype.pause = function (this: { source: unknown }) { orig.call(this); if (!this.source) this.source = mute; };
  }
}

// alphaTab fuerza el programa 0 en las pistas de batería (Track.finish), así que el kit elegido
// (cuarto, power, jazz, escobillas, electrónica, 808…) nunca llegaba al MIDI y siempre sonaba el
// estándar. Se corrige al generar el MIDI: el cambio de programa de una pista de batería usa su kit.
// Aplica al reproductor de alphaTab, al motor de estudio y a las exportaciones.
let kitScore: at.model.Score | null = null;
/** Mientras alphaTab arma su propio MIDI: percusiones calladas que comparten canal con otra que sí suena. */
let hushed: Set<number> | null = null;
export const setKitScore = (s: at.model.Score | null) => { kitScore = s; };
{
  const H = at.midi.AlphaSynthMidiFileHandler.prototype as unknown as { addProgramChange(track: number, tick: number, channel: number, program: number): void };
  const N = at.midi.AlphaSynthMidiFileHandler.prototype as unknown as { addNote(...a: number[]): void }, note = N.addNote; N.addNote = function (...a: number[]) { if (!hushed?.has(a[0])) note.apply(this, a); };
  const orig = H.addProgramChange;
  H.addProgramChange = function (track: number, tick: number, channel: number, program: number) {
    // alphaTab manda 0 en las pistas de batería: ahí va el kit elegido. Un cambio de kit escrito en un
    // compás (programa distinto de 0) se respeta.
    const kit = kitScore && program === 0 ? drumKit(kitScore, track) : undefined;
    return orig.call(this, track, tick, channel, kit ?? program);
  };
}

// El dibujo corre en otro hilo: si la canción cambia mientras se dibuja (edición rápida), el mapa de
// posiciones que vuelve apunta a tiempos que ya no existen y alphaTab lanza un error. Se descarta ese
// mapa viejo; el siguiente dibujo (que ya viene en camino) trae el bueno.
{
  const BL = at.rendering.BoundsLookup as unknown as { fromJson(json: unknown, score: at.model.Score): unknown };
  const orig = BL.fromJson;
  BL.fromJson = function (json: unknown, score: at.model.Score) {
    try { return orig.call(this, json, score); } catch { return null; }
  };
}

/** Un tiempo del metrónomo: segundos desde el inicio, si es el primero del compás y cuántos tiene el compás. */
export { beatTimes, tickToSeconds, type Beat } from "./tiempos";

type Score = at.model.Score;

export interface EngineEvents {
  rendered: () => void;
  position: (currentMs: number, endMs: number, tick: number) => void;
  state: (playing: boolean) => void;
  beat: (beat: at.model.Beat) => void;
  ready: () => void;
  loadProgress: (pct: number) => void;
}

export class Engine {
  api: at.AlphaTabApi;
  score: Score | null = null;
  tracks: number[] = [0];
  playing = false;
  soundReady = false;
  private listeners: Partial<{ [K in keyof EngineEvents]: EngineEvents[K][] }> = {};

  /** Motor con efectos (null = sintetizador de alphaTab). */
  fx: FxEngine | null = null;
  private fxTracks: () => FxTrack[] = () => [];
  private raf = 0;
  /** Banco cargado: una dirección (el incluido) o los bytes de un paquete descargado. */
  private source: string | Uint8Array;

  constructor(el: HTMLElement, scrollEl: HTMLElement, zoom = 0.9, source: string | Uint8Array) {
    this.source = source;
    const s = new at.Settings();
    s.core.engine = "svg";
    s.core.includeNoteBounds = true;
    // Sin hilo aparte: con hilo, cada tecla mandaba la canción entera al hilo de alphaTab (copiarla costaba
    // más que dibujar el renglón cambiado). Medido con CPU ×4 en «XD» (4 pistas, 119 compases): tecla → dibujo
    // 330 → 141 ms, y abrir 1,8 → 1,5 s con la tarea más larga más corta. «mf:worker» = "1" vuelve al hilo.
    s.core.useWorkers = (() => { try { return localStorage.getItem("mf:worker") === "1"; } catch { return false; } })();
    s.core.fontDirectory = `${import.meta.env.BASE_URL}font/`;
    s.display.layoutMode = at.LayoutMode.Page;
    s.display.scale = zoom;
    s.display.padding = [12, 12, 12, 12];
    s.notation.rhythmMode = at.TabRhythmMode.ShowWithBars;
    s.player.playerMode = at.PlayerMode.EnabledAutomatic;
    s.player.soundFont = typeof source === "string" ? source : null;
    s.player.scrollElement = scrollEl;
    s.player.enableCursor = true;
    s.player.enableAnimatedBeatCursor = true;
    s.player.enableUserInteraction = false;
    s.player.scrollMode = at.ScrollMode.Continuous;
    s.player.scrollOffsetY = -40;
    s.player.bufferTimeInMilliseconds = 400;
    this.api = new at.AlphaTabApi(el, s);
    // alphaTab busca el golpe que suena a partir del anterior, y al rehacer el MIDI conservaba el de la canción vieja:
    // después de editar, el cursor y el 3D seguían esa cadena (un aviso por compás en vez de uno por nota).
    { const api = this.api as unknown as { loadMidiForScore: () => void; _currentBeat: unknown }, load = this.api.loadMidiForScore.bind(this.api); api.loadMidiForScore = () => { const sc = this.api.score; hushed = sc ? drumsOff(sc) : null; this.hushKey = [...(hushed ?? [])].join(); try { load(); } finally { hushed = null; } api._currentBeat = null; }; }
    // Las posiciones (boundsLookup) llegan con «postRenderFinished», no con «renderFinished»: usar el
    // primero dibujaba el cursor y acomodaba el zoom con las posiciones del dibujo anterior.
    this.api.postRenderFinished.on(() => this.emit("rendered"));
    // alphaTab 1.8.4 falla al agrandar el ancho (paleta lateral oculta, ventana más ancha) en la ruta de
    // «resizeRender» del worker («previousContainer … topEffects» de null). Con un dibujo completo no pasa.
    {
      const api = this.api as unknown as { triggerResize: () => void; container: { isVisible: boolean; width: number }; settings: unknown; _renderer?: { width: number; updateSettings(s: unknown): void }; render(): void };
      const orig = api.triggerResize.bind(api);
      api.triggerResize = () => {
        if (!api.container.isVisible || !api._renderer) { orig(); return; }
        api._renderer.updateSettings(api.settings);
        api._renderer.width = api.container.width;
        api.render();
      };
    }
    this.api.playerPositionChanged.on((e) => {
      // Bucle de una parte con el motor de estudio: alphaTab no lo aplica ahí, se salta a mano.
      const r = this.range;
      // Sin bucle, la parte elegida se toca una vez y se detiene al final.
      if (r && this.fx && this.playing && (e.currentTick >= r.to - 2 || e.currentTick < r.from - 960)) {
        if (!this.api.isLooping && e.currentTick >= r.to - 2) this.api.pause();
        this.jumpTick(r.from);
      }
      this.emit("position", e.currentTime, e.endTime, e.currentTick);
    });
    this.api.playerStateChanged.on((e) => {
      this.playing = e.state === at.synth.PlayerState.Playing;
      this.emit("state", this.playing);
    });
    this.api.playedBeatChanged.on((b) => { this.applyScenes(b.voice.bar.index); this.emit("beat", b); });
    this.api.soundFontLoad.on((e) => this.emit("loadProgress", Math.round((e.loaded / Math.max(1, e.total)) * 100)));
    // Un banco descargado se entrega en bytes en cuanto el reproductor está listo para recibirlo.
    if (typeof source !== "string") {
      let sent = false;
      this.api.player?.ready.on(() => { if (!sent) { sent = true; this.api.loadSoundFont(source, false); } });
    }
    // Con efectos, el MIDI que genera alphaTab es el que toca el otro motor.
    // (alphaTab usa curvas de bend de MIDI 2.0; para el otro motor se genera un MIDI estándar con los mismos tiempos.)
    this.api.midiLoad.on(() => { if (this.fx) { const m = this.smf1(); this.fx.loadSong(m.midi, this.fxTracks(), m.beats, m.occ); this.reseek(); this.fx.seek(this.toSec!(this.lastTick) * 1000); this.fx.setMaster(masterOf(this.api.score!)); } });
    this.api.playerReady.on(() => {
      this.hilo();
      this.soundReady = true;
      this.emit("ready");
    });
  }

  on<K extends keyof EngineEvents>(k: K, fn: EngineEvents[K]): () => void {
    const list = (this.listeners[k] ??= [] as never[]) as unknown[];
    list.push(fn);
    return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
  }
  private emit<K extends keyof EngineEvents>(k: K, ...args: Parameters<EngineEvents[K]>) {
    for (const fn of (this.listeners[k] ?? []).slice()) (fn as (...a: unknown[]) => void)(...args);
  }

  /** alphaTab solo regenera el MIDI cuando cambia el objeto de la canción; las ediciones lo modifican
   *  en el lugar, así que sin esto lo escrito no sonaba hasta reabrir la canción. Se regenera una vez,
   *  al darle play (no en cada tecla: en el teléfono eso pesaba). */
  private midiDirty = false;
  render(score: Score, tracks: number[], fromBar?: number) {
    setKitScore(score);
    const same = score === this.score;
    if (same) this.midiDirty = true;
    this.score = score;
    const prev = this.tracks.join();
    this.tracks = tracks.filter((t) => t >= 0 && t < score.tracks.length);
    if (!this.tracks.length) this.tracks = [0];
    // Misma canción y mismas pistas: alphaTab rehace solo desde el renglón del compás cambiado.
    const partial = same && fromBar !== undefined && prev === this.tracks.join();
    // Varias teclas en el mismo cuadro de pantalla (un traste de dos cifras, deshacer seguido) se
    // dibujan una sola vez.
    const p = this.pendingRender;
    this.pendingRender = { full: !partial || (p?.full ?? false), from: Math.min(p?.from ?? Infinity, partial ? fromBar! : Infinity) };
    if (!p) requestAnimationFrame(() => this.flushRender());
  }
  private pendingRender: { full: boolean; from: number } | null = null;
  /** Dibuja ya lo pendiente (también lo llama quien necesita el dibujo al día antes de seguir). */
  flushRender() {
    const p = this.pendingRender;
    if (!p || !this.score) return;
    this.pendingRender = null;
    // El editor puede pintar la canción solo para este dibujo (voz activa); se quita en seguida, así
    // los colores nunca llegan al archivo guardado.
    const undo = this.tint?.();
    try { this.api.renderScore(this.score, this.tracks, p.full ? undefined : { firstChangedMasterBar: p.from, reuseViewport: true }); }
    finally { undo?.(); }
  }
  /** Lo pone el editor: colorea temporalmente y devuelve cómo deshacerlo. */
  tint: (() => () => void) | null = null;
  /** Cambia de banco de sonidos sin recargar la canción. */
  setSoundFont(source: string | Uint8Array) {
    if (source === this.source) return;
    this.source = source;
    this.soundReady = false;
    this.api.loadSoundFont(source, false);
  }
  // ---------- motor con efectos ----------
  /** Ticks → segundos de la canción cargada en el motor de estudio. */
  private toSec: ((tick: number) => number) | null = null;
  /** Pistas congeladas (suenan desde su audio ya procesado, no desde el sintetizador). */
  frozen = new Set<number>();
  /** Congela `tracks` con su mezcla ya procesada (null = descongelar todo). Vuelve a cargar el MIDI. */
  setFrozen(tracks: number[], buf: AudioBuffer | null) {
    this.frozen = new Set(buf ? tracks : []);
    this.fx?.setFrozen(buf);
    this.fx?.route(this.fxTracks());
    this.applyScenes(this.sceneBar, true);
    if (this.fx) { this.midiDirty = false; this.api.loadMidiForScore(); }
  }
  private smf1() {
    // Las notas de las pistas congeladas no van al sintetizador (ya suenan desde su audio).
    const x = songMidi(this.api.score!, this.api.settings, (t) => !this.frozen.has(t)); this.toSec = x.toSec; return x;
  }
  /** Activa los efectos: `soundFont` es el banco original (sin adaptar). */
  async enableFx(soundFont: Uint8Array, tracks: () => FxTrack[], master: MasterFx | null = null, light = false) {
    if (this.fx) return;
    const { FxEngine } = await import("./fxEngine");
    const fx = await FxEngine.create(soundFont, master, light);
    this.fx = fx;
    fx.metronome = this.metro;
    fx.countIn = this.count > 0;
    this.api.metronomeVolume = 0;
    this.api.countInVolume = 0;
    // Las pistas congeladas no pasan por sus cadenas en vivo (suenan ya procesadas): se quitan de la ruta.
    this.fxTracks = () => tracks().filter((t) => !this.frozen.has(t.index));
    this.soundReady = false;
    this.api.settings.player.playerMode = at.PlayerMode.EnabledExternalMedia;
    this.api.updateSettings();
    const output = () => (this.api.player as unknown as { instance?: { output?: { updatePosition(t: number): void }; handler?: unknown } }).instance;
    const tick = () => {
      output()?.output?.updatePosition(fx.timeMs);
      if (!fx.paused) this.raf = requestAnimationFrame(tick);
    };
    const handler = {
      get backingTrackDuration() { return fx.durationMs; },
      get playbackRate() { return rate; }, set playbackRate(v: number) { rate = v; fx.rate = v; },
      get masterVolume() { return vol; }, set masterVolume(v: number) { vol = v; fx.volume = v; },
      seekTo: (ms: number) => {
        // Al recargar el MIDI, alphaTab manda al reproductor a 0 por su cuenta (incluso después de
        // arrancar): se ignora mientras dura la recarga; la posición buena ya la puso reseek.
        if (this.reloading && ms < 5) { output()?.output?.updatePosition(fx.timeMs); return; }
        fx.seek(ms); output()?.output?.updatePosition(ms);
      },
      play: () => { void fx.play().then(() => { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(tick); }); },
      pause: () => { fx.pause(); cancelAnimationFrame(this.raf); output()?.output?.updatePosition(fx.timeMs); },
    };
    let rate = 1, vol = 1;
    const inst = output();
    if (inst) inst.handler = handler;
    this.api.loadMidiForScore();
    this.soundReady = true;
    this.emit("ready");
  }
  /** Vuelve al sintetizador de alphaTab (con metrónomo y cuenta inicial). */
  disableFx() {
    if (!this.fx) return;
    cancelAnimationFrame(this.raf);
    this.fx.destroy();
    this.fx = null;
    this.soundReady = false;
    this.api.settings.player.playerMode = at.PlayerMode.EnabledAutomatic;
    this.api.settings.player.soundFont = typeof this.source === "string" ? this.source : null;
    this.api.updateSettings();
    this.api.metronomeVolume = this.metro;
    this.api.countInVolume = this.count;
    if (typeof this.source !== "string") {
      const bytes = this.source;
      let sent = false;
      this.api.player?.ready.on(() => { if (!sent) { sent = true; this.api.loadSoundFont(bytes, false); } });
    }
  }
  /** Los bytes del banco actual (para exportar audio). */
  async soundFontBytes(): Promise<Uint8Array> {
    if (typeof this.source !== "string") return this.source;
    return new Uint8Array(await (await fetch(this.source)).arrayBuffer());
  }
  /** Cambia el tamaño de la partitura; resuelve cuando termina de dibujarse (o a los 4 s). */
  setZoom(z: number): Promise<void> {
    return new Promise((res) => {
      // Después de dibujar, alphaTab desplaza la vista hasta el cursor de reproducción: al cambiar el
      // tamaño eso mandaba la partitura al inicio. Se apaga ese desplazamiento mientras tanto.
      const p = this.api.settings.player, mode = p.scrollMode;
      if (!this.playing) p.scrollMode = at.ScrollMode.Off;
      let t = 0;
      const done = () => { clearTimeout(t); off(); window.setTimeout(() => { if (p.scrollMode === at.ScrollMode.Off) p.scrollMode = mode; }, 400); res(); };
      const off = this.on("rendered", done);
      t = window.setTimeout(done, 4000);
      this.api.settings.display.scale = z;
      this.api.updateSettings();
      this.api.render();
    });
  }
  setLayout(page: boolean) {
    this.api.settings.display.layoutMode = page ? at.LayoutMode.Page : at.LayoutMode.Horizontal;
    this.api.updateSettings();
    this.api.render();
  }
  get bounds() {
    return this.api.boundsLookup;
  }
  /** Si hay un play esperando a que el MIDI recargue, otro toque lo cancela (no arranca después solo). */
  private pendingPlay: (() => void) | null = null;
  private reloading = false;
  private reloadT = 0;
  playPause() {
    this.flushRender(); // un dibujo pendiente del mismo cuadro: el reproductor necesita la canción al día
    if (this.pendingPlay) { this.pendingPlay(); return; }
    if (this.playing || !this.midiDirty) { if (!this.playing && this.suelta && !this.fx) this.arranca(); else this.api.playPause(); return; }
    this.suelta = false;
    this.midiDirty = false;
    if (!this.fx && this.score) try { this.api.changeTrackVolume(this.score.tracks, 1); } catch { /* sin reproductor */ }
    // Espera a que el reproductor tenga el MIDI nuevo. El aviso puede llegar al registrarse (estado
    // anterior): solo cuenta después de pedir la recarga.
    let armed = false, done = false, t = 0;
    let off: (() => void) | null = null;
    const finish = () => { done = true; off?.(); clearTimeout(t); this.pendingPlay = null; clearTimeout(this.reloadT); this.reloadT = window.setTimeout(() => { this.reloading = false; }, 600); };
    const go = () => { if (!armed || done) return; finish(); this.applyRange(); this.reseek(); if (this.fx && this.toSec) this.fx.seek(this.toSec(this.lastTick) * 1000); this.api.play(); };
    this.reloading = true;
    this.pendingPlay = finish; // un segundo toque antes de arrancar = cancelar
    off = this.api.playerReady.on(go) as unknown as () => void;
    armed = true;
    t = window.setTimeout(go, 1500);
    this.api.loadMidiForScore();
  }
  stop() { this.api.stop(); }
  set speed(v: number) { this.api.playbackSpeed = v; }
  get speed() { return this.api.playbackSpeed; }
  /** Repetir: con una parte elegida (selección o sección) repite esa parte; sin ella, toda la canción. */
  set loop(v: boolean) { this.api.isLooping = v; if (!v && this.range?.kind === "bars") this.loopBars(null); }
  get loop() { return this.api.isLooping; }
  /** Parte que suena (ticks): «bars» = bucle de compases (secciones); «sel» = la selección del editor
   *  (suena solo esa parte; con Repetir, en bucle). null = toda la canción. */
  private range: { from: number; to: number; s: number; e: number; kind: "bars" | "sel"; calc?: () => { from: number; to: number } | null } | null = null;
  get loopRange() { return this.range ? { s: this.range.s, e: this.range.e, kind: this.range.kind } : null; }
  /** Toca solo la parte [from, to) que devuelve `calc` (se recalcula si la canción cambia). s/e: compases, para mostrarlos. */
  playRange(calc: () => { from: number; to: number } | null, s: number, e: number, restart = true) {
    const t = calc();
    if (!t || t.to <= t.from) { this.clearRange(); return; }
    this.range = { ...t, s, e, kind: "sel", calc };
    this.applyRange();
    let cur = this.lastTick;
    try { cur = this.api.tickPosition; } catch { /* sin reproductor */ }
    if (restart || cur < t.from || cur >= t.to) this.jumpTick(t.from);
  }
  /** Quita la parte elegida (vuelve a sonar toda la canción). */
  clearRange() { if (this.range) this.loopBars(null); }
  /** Repite en bucle los compases s..e (null = quitar). Empieza a tocar desde s. */
  loopBars(r: { s: number; e: number } | null) {
    this.flushRender();
    const score = this.api.score;
    if (!r || !score) {
      this.range = null;
      try { this.api.playbackRange = null; } catch { /* sin reproductor */ }
      return;
    }
    const mbs = score.masterBars;
    const from = mbs[r.s]?.start ?? 0;
    const last = mbs[Math.min(r.e, mbs.length - 1)];
    const to = last.start + last.calculateDuration();
    this.range = { from, to, s: r.s, e: r.e, kind: "bars" };
    this.api.isLooping = true;
    this.applyRange();
    this.jumpTick(from);
  }
  /** Al recargar el MIDI alphaTab olvida el rango: se vuelve a poner (recalculado por si cambiaron los compases). */
  private applyRange() {
    const r = this.range, score = this.api.score;
    if (!r || !score) return;
    const mbs = score.masterBars;
    if (r.s >= mbs.length) { this.range = null; return; }
    if (r.calc) { const t = r.calc(); if (!t || t.to <= t.from) { this.range = null; try { this.api.playbackRange = null; } catch { /* nada */ } return; } r.from = t.from; r.to = t.to; }
    else { const last = mbs[Math.min(r.e, mbs.length - 1)]; r.from = mbs[r.s].start; r.to = last.start + last.calculateDuration(); }
    const pr = new at.synth.PlaybackRange();
    pr.startTick = r.from; pr.endTick = r.to;
    try { this.api.playbackRange = pr; } catch { /* sin reproductor */ }
    if (this.lastTick < r.from || this.lastTick >= r.to) this.lastTick = r.from;
  }
  /** Lleva la reproducción a ese momento (ticks del reproductor, con repeticiones), suene o no. */
  seekTick(tick: number) { this.flushRender(); this.jumpTick(Math.max(0, Math.round(tick))); }
  private jumpTick(tick: number) {
    this.lastTick = tick;
    this.applyScenes(this.barOfTick(tick));
    if (this.fx && this.toSec) this.fx.seek(this.toSec(tick) * 1000);
    try { this.api.tickPosition = tick; } catch { /* sin reproductor */ }
  }
  // Con el motor de estudio, metrónomo y cuenta inicial los toca ese motor (alphaTab no suena).
  set metronome(v: number) { this.api.metronomeVolume = this.fx ? 0 : v; if (this.fx) this.fx.metronome = v; this.metro = v; }
  get metronome() { return this.metro; }
  set countIn(v: number) { this.api.countInVolume = this.fx ? 0 : v; if (this.fx) this.fx.countIn = v > 0; this.count = v; }
  get countIn() { return this.count; }
  private metro = 0;
  private count = 0;
  set master(v: number) { this.api.masterVolume = v; }
  get master() { return this.api.masterVolume; }
  /** Último tiempo pedido (en ticks); al recargar el MIDI del motor de estudio se vuelve a aplicar. */
  private lastTick = 0;
  private reseek() { try { this.api.tickPosition = this.lastTick; } catch { /* sin reproductor */ } }
  seekBeat(beat: at.model.Beat) {
    this.lastTick = beat.absolutePlaybackStart;
    this.applyScenes(beat.voice.bar.index);
    // Con el motor de estudio se le avisa directo: mientras alphaTab recarga, ignora la búsqueda.
    if (this.fx && this.toSec) this.fx.seek(this.toSec(this.lastTick) * 1000);
    try {
      this.api.tickPosition = beat.absolutePlaybackStart;
    } catch { /* aún sin reproductor */ }
  }
  /** Modo ahorro: sin animación del cursor ni resaltado de notas al tocar, desplazamiento por página. */
  saver = false;
  setSaver(on: boolean) {
    this.saver = on;
    const p = this.api.settings.player;
    p.enableAnimatedBeatCursor = !on;
    p.enableElementHighlighting = !on;
    p.scrollMode = on ? at.ScrollMode.OffScreen : at.ScrollMode.Continuous;
    this.api.updateSettings();
  }
  /** Oír cada nota al escribirla (preferencia del editor). */
  hearNotes = true;
  playBeat(beat: at.model.Beat) {
    if (!this.hearNotes) return;
    if (this.fx) { for (const n of beat.notes) this.playNote(n); return; }
    if (this.soundReady && !this.playing) try { this.suelta = true; this.api.playBeat(beat); } catch { /* sin sonido */ }
  }
  /** Une el hilo del sintetizador con la salida de sonido (ver src/player/hilo): cada vez que suena se crea una salida nueva. */
  private hilo() {
    const i = (this.api.player as unknown as { instance?: { _synth?: Worker; _output?: { _worklet: AudioWorkletNode | null; __hilo?: boolean } } } | null)?.instance, o = i?._output, w = i?._synth; if (!o || !w || o.__hilo || !("_worklet" in o)) return;
    let node: AudioWorkletNode | null = o._worklet; o.__hilo = true;
    Object.defineProperty(o, "_worklet", { get: () => node, set: (n: AudioWorkletNode | null) => { node = n; if (!n) return; const c = new MessageChannel(); n.port.postMessage({ cmd: "mf.hilo" }, [c.port1]); w.postMessage({ cmd: "mf.hilo" }, [c.port2]); } });
  }
  /** Se oyó una nota suelta desde la última vez que sonó la canción. */
  private suelta = false;
  /** Paso a paso en el 3D: mueve la posición y suena el golpe. */
  step(beat: at.model.Beat, tick: number) { const was = this.hearNotes; this.jumpTick(tick); this.hearNotes = true; try { this.playBeat(beat); } finally { this.hearNotes = was; } }
  /** Después de oír notas sueltas, el sintetizador de alphaTab se queda con la canción a medias: movía el tiempo pero no el
   *  lugar en la lista de notas, y al dar Reproducir disparaba de golpe todas las anteriores. Aquí se vuelve al inicio y se
   *  avanza en silencio hasta donde ibas, con los instrumentos ya puestos. */
  private arranca() {
    this.suelta = false; const p = this.api.player as unknown as { pause(): void; play(): boolean; tickPosition: number; playbackRange: unknown; countInVolume: number } | null; if (!p) { this.api.playPause(); return; }
    const last = this.lastTick, n = p.countInVolume; if (n) p.countInVolume = 0; p.pause(); p.playbackRange = null; p.tickPosition = 0; p.play(); this.applyRange(); p.tickPosition = last; if (n) { p.pause(); p.countInVolume = n; p.play(); }
  }
  /** Una probadita de la pista: sus primeros golpes, para oír el sonido recién elegido. */
  hearTrack(track: at.model.Track) {
    if (this.playing) return; const l = track.staves[0].bars.flatMap((b) => b.voices.flatMap((v) => v.beats)).filter((b) => b.notes.length).slice(0, 8), was = this.hearNotes;
    l.forEach((b, i) => setTimeout(() => { if (this.playing) return; this.hearNotes = true; try { this.playBeat(b); } finally { this.hearNotes = was; } }, 60 + i * 190));
  }
  /** Suena una altura suelta con el sonido de la pista (al tocar el modelo 3D). false = aquí no se puede. */
  tap(track: at.model.Track, midi: number, drum: boolean): boolean {
    if (!this.fx || this.playing) return false; const pi = track.playbackInfo; return this.fx.previewNote(this.score ? channelsOf(this.score, track)[0] : pi.primaryChannel, drum && this.score ? drumKit(this.score, track.index) ?? 0 : pi.program, midi, 100, drum);
  }
  playNote(note: at.model.Note) {
    if (!this.hearNotes) return;
    if (this.fx) {
      const tr = note.beat.voice.bar.staff.track, pi = tr.playbackInfo;
      const drum = tr.staves[0].isPercussion;
      const key = drum ? (tr.percussionArticulations[note.percussionArticulation]?.outputMidiNumber ?? (note.percussionArticulation > 26 ? note.percussionArticulation : 38)) : note.realValue;
      this.fx.previewNote(this.score ? channelsOf(this.score, tr)[0] : pi.primaryChannel, drum && this.score ? drumKit(this.score, tr.index) ?? 0 : pi.program, key, 100, drum);
      return;
    }
    if (this.soundReady && !this.playing) try { this.suelta = true; this.api.playNote(note); } catch { /* sin sonido */ }
  }
  /** Lleva al motor de estudio los efectos y el masterizado guardados en la canción. */
  syncFx(score: Score) {
    if (!this.fx) return;
    this.fx.route(this.fxTracks());
    this.fx.setMaster(masterOf(score));
    this.applyScenes(this.sceneBar, true);
  }
  // ---------- cambios de efectos dentro de una pista (desde cierto compás) ----------
  private sceneBar = 0;
  private sceneKeys = new Map<number, string>();
  /** Pone en cada pista la cadena de efectos que le toca en el compás `bar`. */
  applyScenes(bar: number, force = false) {
    if (!this.fx || !this.score) return;
    if (bar === this.sceneBar && !force) return;
    this.sceneBar = bar;
    const changes = fxChanges(this.score);
    for (const k of Object.keys(changes)) {
      const t = Number(k);
      if (this.frozen.has(t)) continue;
      const fx = fxAtBar(this.score, t, bar);
      const key = JSON.stringify(fx);
      if (!force && this.sceneKeys.get(t) === key) continue;
      this.sceneKeys.set(t, key);
      this.fx.setTrackFx(t, fx);
    }
    if (force) for (const t of [...this.sceneKeys.keys()]) if (!(t in changes)) this.sceneKeys.delete(t);
  }
  private barOfTick(tick: number) {
    const mbs = this.score?.masterBars ?? [];
    let b = 0;
    while (b + 1 < mbs.length && mbs[b + 1].start <= tick) b++;
    return b;
  }
  private hushKey = "";
  syncMix(score: Score) {
    if (this.fx) { this.fx.route(this.fxTracks()); this.applyScenes(this.sceneBar, true); return; }
    const off = drumsOff(score), drums = score.tracks.filter((t) => t.staves[0]?.isPercussion), any = drums.some((t) => !off.has(t.index)), key = [...off].join();
    for (const tr of score.tracks) {
      // Las percusiones comparten canal en este sintetizador: el canal suena si alguna suena, y las calladas no van en el MIDI.
      const d = drums.length > 1 && drums.includes(tr); this.api.changeTrackMute([tr], d ? !any : tr.playbackInfo.isMute); this.api.changeTrackSolo([tr], d ? any && drums.some((t) => t.playbackInfo.isSolo) : tr.playbackInfo.isSolo);
      this.api.changeTrackVolume([tr], 1); // el volumen de la pista ya va en el MIDI: ponerlo aquí también lo bajaba dos veces
    }
    if (key !== this.hushKey && this.score) { this.hushKey = key; this.midiDirty = true; if (this.playing) { this.playPause(); setTimeout(() => this.playPause(), 80); } }
  }
  /** Volumen y paneo (0–16) mientras se arrastran, sin guardar. Sin motor de estudio el paneo se oye al volver a tocar. */
  previewMix(track: at.model.Track, vol: number, pan = track.playbackInfo.balance) {
    const pi = track.playbackInfo; if (this.fx) { this.fx.setMix(this.score ? channelsOf(this.score, track) : [pi.primaryChannel, pi.secondaryChannel], vol, pan); return; }
    // El sintetizador de alphaTab aplica el volumen al cubo; esto lleva del guardado al nuevo.
    try { this.api.changeTrackVolume([track], Math.min(4, (vol / Math.max(1, pi.volume)) ** 3)); } catch { /* sin reproductor */ }
  }
}
