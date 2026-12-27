// Instrumentos en 3D hechos con código (Three.js): mástil de guitarra o bajo según la afinación de la pista,
// y teclado de 88 teclas. No se descarga ningún modelo; todo sale de la escala, los trastes y las cuerdas.
import * as THREE from "three";
import { estudioLuz } from "./luz";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { FretHand, type GripHand, KeyHand, forgetHands, setHandOpacity } from "./hand";
import { fretSide, type FretArgs } from "./mano";
import { woodTex, MAT, whiteKey, blackKey, IVORY, EBONY, pianoCase, type GuitarModel } from "./models";
import { atrilRecto, banco, baseHihat, canasta, casco, COLOR_BATERIA, espolones, jirafa, patas, pedal, platillo, soporteToms } from "./bateria3d";
import { clavijero, cuerpoAcustico, cuerpoSolido, isSolida, mastil } from "./guitarras";
import { Lote } from "./piezas";
import { adelanto, bendAt, quiebre, slideAt, vibAt, vientre, type Gesto } from "./gestos";
import type { Acabado } from "./acabados";
import { buildInstrument, type Model3D } from "./vientos";
import { bowedBody, bowStick } from "./arcos";
import { applyOrbit, attachOrbit, clampOrbit, easeOrbit, HOME, isHome, type Orbit } from "./orbita";
import { bowNeck, bowPoint, BOW_L, fretPoint, handUnit, neckOf, stringZ } from "./medidas";
import { handOf } from "./revisar";
import { isLuth, LUTHS, luthBody, type LuthId } from "./cuerdas3d";
import { bowHand, InstHands, PluckHand } from "./manos";
import type { RightHit } from "./derecha";
import { layoutHand, handPiece, pieceNote, isLow, SOLO, type SoloId } from "./percusion3d";
import { Extras, numero, type Cae, type Viene } from "./extras";
import { BOWED, type BowedId, type InstId } from "./digitacion";
export type { GuitarModel } from "./models";

export const FINGER_COLORS = ["#9aa0a6", "#2f80ed", "#27ae60", "#f2994a", "#eb5757", "#9b51e0"]; // 0 al aire, 1–4 (5 en piano)
/** `pluck` = de cerca a la mano que pulsa. */
export type View = "tab" | "player" | "close" | "full" | "pluck" | "diag";

interface Hit { kind: "fret"; string: number; fret: number; finger: number; barre?: boolean; out?: boolean; next?: boolean; tech?: string; bend?: number; g?: Gesto }
/** Lo que viene después de un golpe: notas, en cuántos ms, y si la música va corriendo. */
export interface Sigue { next: Hit[]; ms: number; live: boolean; pos?: number; right?: { h: RightHit; s: number[] }; dur?: number }
interface KeyHit { kind: "key"; midi: number; finger: number; hand: "R" | "L"; next?: boolean }

const label = (() => {
  const cache = new Map<string, THREE.Texture>();
  return (txt: string, bg: string, fg = "#fff") => {
    const k = txt + bg + fg;
    let t = cache.get(k);
    if (!t) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d")!;
      g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      g.lineWidth = 8; g.strokeStyle = "rgba(255,255,255,.9)"; g.stroke();
      g.fillStyle = fg; g.font = "bold 76px Barlow, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(txt, 64, 70);
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      cache.set(k, t);
    }
    return t;
  };
})();

/** Etiqueta rectangular de técnica («PM», «↑1», «h»…). */
const tagTex = (() => {
  const cache = new Map<string, THREE.Texture>();
  return (txt: string) => {
    let t = cache.get(txt);
    if (!t) {
      const c = document.createElement("canvas"), g0 = c.getContext("2d")!;
      g0.font = "bold 50px Barlow, system-ui, sans-serif";
      c.width = Math.max(160, Math.ceil(g0.measureText(txt).width) + 44); c.height = 80;
      const g = c.getContext("2d")!;
      g.fillStyle = "#111"; g.strokeStyle = "#ffd23f"; g.lineWidth = 6;
      g.beginPath(); g.roundRect(4, 4, c.width - 8, 72, 18); g.fill(); g.stroke();
      g.fillStyle = "#ffd23f"; g.font = "bold 50px Barlow, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(txt, c.width / 2, 43);
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(txt, t);
    }
    return t;
  };
})();

const tmpV = new THREE.Vector3();
/** Escena con su cámara y su bucle de dibujo (solo dibuja mientras algo se mueve). */
/** Qué se ve transparente. */
export type Ghost = "off" | "hand" | "body";

export class Stage3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 300);
  private group = new THREE.Group();
  private marks = new THREE.Group();
  private scaleMarks = new THREE.Group();
  private raf = 0;
  private until = 0;
  private camTo = new THREE.Vector3(); private lookTo = new THREE.Vector3(); private look = new THREE.Vector3();
  // Cámara automática (base, look, up) más lo que el usuario giró, acercó o movió.
  private base = new THREE.Vector3(0, 5, 5); private up = new THREE.Vector3(0, 1, 0); private orb: Orbit = { ...HOME }; private orbTo: Orbit = { ...HOME };
  /** Mantener presionado el dibujo. */ onHold: ((x: number, y: number) => void) | null = null;
  /** Lo que se tocó en el modelo. Devuelve false si no se usa. */ onTouch: (p: Pick) => boolean = () => false;
  /** Avisa cuando cambia el ángulo (true = es el automático). */ onOrbit: (home: boolean) => void = () => {};
  /** Ritmo del movimiento: 1 normal; en cámara lenta la mano también va despacio. */ pace = 1;
  private trail = new THREE.Group();
  private ro: ResizeObserver;
  private strings: { mesh: THREE.Mesh; amp: number; phase: number; base: THREE.Vector3; /** forma en reposo, si la cuerda se puede doblar */ rest?: Float32Array; /** traste pisado: x, 0 = al aire */ xf?: number; dz?: number; flat?: boolean }[] = [];
  /** Golpe en curso: cuándo empezó, sus gestos y lo que ya está planeado para el siguiente. */
  private act: { t0: number; dur: number; g: { s: number; f: number; g: Gesto; unit: number }[]; most: number; plan: { at: number; run: () => void } | null } | null = null; private ready = "";
  private keys = new Map<number, { mesh: THREE.Mesh; black: boolean; down: number }>();
  private model: "fret" | "keys" | "drums" | "inst" | null = null;
  private bowed: BowedId | null = null; private bow: THREE.Group | null = null; private bowTo = 0;
  private inst: Model3D | null = null; private pressed = new Set<string>(); private slideTo = 0; private air = 1; private malletTo: THREE.Vector3[] = []; private nextMallet = 0; private handW = 0;
  private tuning: number[] = []; // grave → aguda, MIDI
  private frets = 22; private L = 12; private lefty = false; private view: View = "tab"; private guitar: GuitarModel | LuthId = "electric"; private bodyEnd = 0;
  /** Unidades del dibujo por metro, para la mano. */ private unit = 21;
  /** Acabado elegido ("" = el de cada instrumento). */ private skin: Acabado | "" = "";
  /** Se usa la próxima vez que se arme el instrumento. */ setSkin(a: Acabado | "") { this.skin = a; }
  /** "auto": sombras mientras el equipo pueda; si varios cuadros seguidos salen lentos, se apagan. */ static quality: "auto" | "alta" | "ligera" = (() => { try { const v = JSON.parse(localStorage.getItem("mf:prefs") ?? "{}")["learn:calidad"]; return v === "alta" || v === "ligera" ? v : "auto"; } catch { return "auto"; } })(); 
  /** Cuánto se le pide al equipo: 0 todo · 1 menos puntos · 2 sin sombras · 3 sin barniz. Baja solo si el dibujo se atrasa, y se recuerda una semana. */
  private static level = (() => { try { const [l, t] = JSON.parse(localStorage.getItem("mf:3d") ?? "[]"); if (l >= 0 && l <= 3) return Date.now() - t < 6048e5 ? l : Math.max(0, l - 1); } catch { /* sin recuerdo */ } return innerWidth < 900 ? 1 : 0; })() as number;
  private get lvl() { return Stage3D.quality === "alta" ? 0 : Stage3D.quality === "ligera" ? 3 : Stage3D.level; }
  private late = 0; private seenF = 0; private lastT = 0; private coat = true;
  /** Se perdió la memoria gráfica (el sistema la quitó). */ onLost: (() => void) | null = null;
  private shadows = true; private key!: THREE.DirectionalLight; private shade: THREE.Mesh | null = null;
  /** Calidad: con o sin sombras. */
  setShadows(on: boolean) { if (on === this.shadows) return; this.shadows = on; this.renderer.shadowMap.enabled = on; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true; }); this.kick(300); }
  /** Mide cada cuadro. Si de 24 seguidos más de la mitad llega tarde (menos de 20 por segundo), baja un escalón. */
  private pulse(t: number) {
    const d = t - this.lastT; this.lastT = t; if (this.o.still || Stage3D.quality !== "auto" || Stage3D.level >= 3 || d > 1500) { return; } this.seenF++; if (d > 50) this.late++; if (this.seenF < 24) return;
    const bad = this.late >= 13; this.seenF = this.late = 0; if (!bad) return; Stage3D.level++; try { localStorage.setItem("mf:3d", JSON.stringify([Stage3D.level, Date.now()])); } catch { /* sin recuerdo */ } this.fitQuality(); this.lastT = 0;
  }
  /** Aplica el nivel: puntos por pantalla, sombras y barniz. */
  fitQuality() {
    if (this.o.still || this.o.ratio) return; const l = this.lvl, k = Math.min(devicePixelRatio || 1, [2, 1.5, 1.35, 1.15][l]); if (Math.abs(this.renderer.getPixelRatio() - k) > 0.01) { this.renderer.setPixelRatio(k); this.resize(); }
    this.setShadows(l < 2); this.varnish();
  }
  /** Barniz y pelusa cuestan mucho por punto; en el nivel más ligero se quitan. */
  private varnish() {
    const on = this.lvl < 3; if (on && this.coat) return; this.coat = on; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) { const p = x as THREE.MeshPhysicalMaterial; if (!p.isMeshPhysicalMaterial) continue; const u = p.userData as { coat?: [number, number] }; u.coat ??= [p.clearcoat, p.sheen]; if (on) [p.clearcoat, p.sheen] = u.coat; else p.clearcoat = p.sheen = 0; } });
  }
  /** Los programas de la tarjeta se quedan armados: antes se tiraban y se volvían a compilar con cada nota, y eso traba. */
  private kept = new WeakSet<object>();
  private paint() { this.renderer.render(this.scene, this.camera); for (const p of this.renderer.info.programs ?? []) if (!this.kept.has(p)) { this.kept.add(p); (p as unknown as { usedTimes: number }).usedTimes++; } }
  /** La luz con sombra cubre justo lo que se ve (así la sombra sale nítida) y cada pieza sólida la da y la recibe. */
  private light() {
    if (!this.shadows) return; const r = Math.min(14, Math.max(2.2, this.camera.position.distanceTo(this.look) * (this.model === "drums" ? 0.62 : 0.55))), k = this.key, c = k.shadow.camera, dir = this.model === "drums" ? [-5, 11, 5] : [-3.2, 10, -4.6]; k.target.position.copy(this.look); k.position.set(this.look.x + dir[0], this.look.y + dir[1], this.look.z + dir[2]); if (Math.abs(c.right - r) > r * 0.06) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = 32; c.updateProjectionMatrix(); }
  }
  private solid() { this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const x = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material; m.castShadow = !x.transparent; m.receiveShadow = true; }); if (this.shade) { this.shade.visible = this.model === "fret"; this.shade.position.y = this.guitar === "acoustic" || isLuth(this.guitar) ? -2.7 : -1.5; } }
  private widthAt = (_x: number) => 1;
  private fretHand: FretHand | null = null;
  /** Qué está armado: si se pide lo mismo, no se vuelve a construir (editar una nota no rehace el instrumento). */ private sig = "";
  private same(k: string) { if (this.sig === k) return true; this.clear(); this.sig = k; return false; }
  private pluck: PluckHand | null = null; private bowH: GripHand | null = null; private instH: InstHands | null = null; private rightOn = true;
  private keyHands: { R: KeyHand; L: KeyHand } | null = null;
  private handPos = 1;
  private anchors = { R: 0, L: 0 };
  private hands = true;
  /** Muestra u oculta la mano animada. */
  setHands(on: boolean) { this.hands = on; if (this.fretHand) this.fretHand.group.visible = on; if (this.keyHands) this.keyHands.R.group.visible = this.keyHands.L.group.visible = on; if (this.pluck) this.pluck.group.visible = on && this.rightOn; if (this.bowH) this.bowH.group.visible = on; this.instH?.visible(on); this.kick(200); }
  /** Enseña (o esconde) la mano que pulsa y con qué toca en reposo. */
  setRight(on: boolean, style: "pua" | "dedos" = "pua") { this.rightOn = on; if (!this.pluck) return; this.pluck.style = style; this.pluck.group.visible = on && this.hands; this.pluck.stop(); this.pluck.rest(true); this.kick(300); }
  /** La otra mano toca: púa, dedos o rasgueo. */
  /** Tapping: la mano derecha pisa en el diapasón. */
  tapRight(string: number, fret: number) { if (this.model !== "fret" || this.bowed || !this.rightOn) return; const x = this.fretX(fret), s = this.strings[string - 1]; this.pluck?.tap(x, string); if (s) s.xf = x; }
  showRight(h: RightHit, strings: number[], mute = false) {
    this.pluck?.mute(mute);
    if (this.model !== "fret" || this.bowed || !this.rightOn || h.how === "nada") return; this.pluck?.play(h, strings); const x = this.pluckX, n = this.tuning.length;
    const tag = (t: string, s: number, c: string) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(t, c), transparent: true, depthTest: false })); sp.scale.setScalar(0.36); sp.position.set((this.lefty ? -1 : 1) * (x - 1.5), 0.2, this.zAt(s - 1, x)); this.marks.add(sp); };
    if (h.how === "dedos") strings.forEach((s, i) => tag(h.fingers[i], s, "#d9a441")); else tag(h.down ? "⊓" : "∨", h.how === "rasgueo" ? Math.round((n + 1) / 2) : strings[0], "#d9a441");
  }
  private get pluckX() { return Math.min(this.L * 0.88, Math.max(this.L * 0.8, this.L * (1 - 2 ** (-this.frets / 12)) + 1.2)); }
  /** Las otras manos, para medirlas en las pruebas. */ get others() { return { pluck: this.pluck?.now ?? null, inst: this.instH?.now ?? [], bow: this.bowH?.now ?? null }; }
  private focusX = 0; private camX = 0;
  /** Lo que se lee sobre el instrumento. */ readonly extras = new Extras({ fretX: (f) => this.fretX(f), zAt: (s, x) => this.zAt(s, x), widthAt: (x) => this.widthAt(x), keyX: (m) => this.keyX(m), isBlack: (m) => !!this.keys.get(m)?.black, L: () => this.L, sx: () => (this.lefty ? -1 : 1), strings: () => this.tuning.length });
  /** Marcas discretas: un punto de luz en vez del círculo con número (los dedos se leen en la tira). */ soft = false;
  /** Cuánto dura lo que suena, en ms (la cuerda se queda encendida ese tiempo). */ ring = 260;
  /** Parte de arriba que tapa la tira fija (0–0.6): el instrumento se dibuja debajo. */ private pad = 0;
  setPad(p: number) { if (Math.abs(p - this.pad) < 0.004) return; this.pad = p; this.resize(); this.kick(200); }
  /** Arrastrar o tocar la tira que va en la escena (0–1 del lienzo). */ onSheet: ((k: "down" | "move" | "up" | "tap", x: number, y: number) => void) | null = null;
  private rayAt(x: number, y: number) { const r = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera); return ray; }
  /** Pone la tira junto al mástil. false = este modelo no tiene dónde. */
  setSheet(c: HTMLCanvasElement | null): boolean { const ok = !!c && this.model === "fret" && !this.bowed; this.extras.sheet(ok ? c : null, this.camera.aspect < 1.1 ? 5.2 : 6.4); this.placeCamera(); this.kick(500); return ok; }
  /** La tira cambió: se vuelve a subir su dibujo. */
  sheetChanged() { this.extras.refresh(); this.kick(60, false); }
  showAhead(l: Viene[][]) { if (this.model === "fret") this.extras.coming(l); }
  /** Notas que caen sobre el teclado (null = quitarlas). */
  setRain(l: Cae[] | null) { const was = this.extras.raining; this.renderer.localClippingEnabled = !!l; this.extras.fall(this.model === "keys" ? l : null); const lid = this.group.getObjectByName("tapa"); if (lid) lid.visible = !this.extras.raining; if (was !== this.extras.raining) this.placeCamera(); this.kick(300); }
  rainAt(tick: number) { if (this.extras.raining) { this.extras.fallAt(tick); this.kick(60, false); } }

  /** `cut`: fondo transparente, para recortar el instrumento. `still`: no se anima solo; el clip pide cada cuadro con `tick`. */
  constructor(private host: HTMLElement, private o: { cut?: boolean; still?: boolean; ratio?: number } = {}) {
    (host as unknown as { __stage?: Stage3D }).__stage = this; // las pruebas en Chrome tocan el dibujo por aquí
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!o.cut, powerPreference: "low-power" });
    this.renderer.setPixelRatio(o.ratio ?? Math.min(devicePixelRatio || 1, o.still ? 2 : [2, 1.5, 1.35, 1.15][this.lvl]));
    this.renderer.setClearColor(0x1b1c22, o.cut ? 0 : 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.append(this.renderer.domElement); this.shadows = !o.still && this.lvl < 2; this.renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (this.dead) return; this.until = 0; if (Stage3D.quality === "auto" && Stage3D.level < 3) { Stage3D.level++; try { localStorage.setItem("mf:3d", JSON.stringify([Stage3D.level, Date.now()])); } catch { /* sin recuerdo */ } } this.onLost?.(); });
    this.renderer.shadowMap.enabled = this.shadows; this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Luz de estudio: un cuarto iluminado como reflejo (barniz, cromo y trastes brillan) y dos luces suaves.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(estudioLuz(), 0.025).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.8;
    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2a2622, 0.45));
    const key = new THREE.DirectionalLight(0xfff6ea, 1.9); key.position.set(-4, 10, 7); key.castShadow = true; key.shadow.mapSize.setScalar(innerWidth < 900 ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 1.6; this.key = key; this.scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x9fc3ff, 0.5); rim.position.set(6, 4, -8); this.scene.add(rim);
    // Fondo con degradado, como un estudio oscuro.
    const bg = document.createElement("canvas"); bg.width = 4; bg.height = 256;
    const bgc = bg.getContext("2d")!, gr = bgc.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#2a2d36"); gr.addColorStop(1, "#121318"); bgc.fillStyle = gr; bgc.fillRect(0, 0, 4, 256);
    const bgt = new THREE.CanvasTexture(bg); bgt.colorSpace = THREE.SRGBColorSpace; if (!o.cut) this.scene.background = bgt;
    if (!o.cut) { this.shade = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.34 })); this.shade.rotation.x = -Math.PI / 2; this.shade.position.y = -2.6; this.shade.receiveShadow = true; this.shade.visible = false; this.scene.add(this.shade); }
    this.scene.add(this.group, this.scaleMarks, this.marks, this.trail, this.extras.root);
    const el = this.renderer.domElement; el.tabIndex = 0; el.setAttribute("role", "application"); el.setAttribute("aria-label", "Instrumento en 3D. Flechas para girar, más y menos para acercar, cero para volver al ángulo automático.");
    attachOrbit(el, { hold: (x, y) => { if (!this.onHold) return false; this.onHold(x, y); return true; }, grab: (x, y) => { const f = this.onSheet, p = f && this.extras.uv(this.rayAt(x, y)); if (!f || !p) return null; let at = p; f("down", p.x, p.y); return (k, x2, y2) => { at = this.extras.uv(this.rayAt(x2, y2)) ?? at; f(k, at.x, at.y); }; }, tap: (x, y) => { const p = this.pick(x, y); return !!p && this.onTouch(p); }, get: () => this.orbTo, set: (o, now) => this.setOrbit(o, now), perPixel: () => (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.distanceTo(this.look)) / Math.max(50, el.clientHeight) });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }
  /** Suelta la memoria gráfica: sin esto, cada vez que se abría Aprender quedaba un lienzo vivo. */
  private dead = false;
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.until = 0; this.ro.disconnect(); this.clear(); this.extras.dispose(); this.scene.environment?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); }
  /** Qué cuerda y traste, tecla, llave o tambor hay bajo ese punto de la pantalla. La mano no estorba: se toca a través. */
  pick(x: number, y: number): Pick | null {
    const r = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    if (this.model === "fret") {
      // El toque se lleva al plano de las cuerdas; de espaldas al diapasón no se toca nada.
      this.group.updateMatrixWorld(); const inv = this.group.matrixWorld.clone().invert(), o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv); if (d.y > -0.05 || o.y < 0.1) return null; const k = (0.08 - o.y) / d.y, px = o.x + d.x * k, pz = o.z + d.z * k, n = this.tuning.length, bridge = this.L * 1.02; if (px < -0.55 || px > bridge) return null;
      let s = 0, best = Infinity; for (let i = 0; i < n; i++) { const e = Math.abs(this.zAt(i, Math.max(0, px)) - pz); if (e < best) { best = e; s = i; } } if (best > (this.widthAt(Math.max(0, px)) / Math.max(1, n - 1)) * 0.75) return null;
      let f = 0; if (px > 0) { const real = -12 * Math.log2(1 - Math.min(0.985, px / this.L)); f = this.bowed ? Math.round(real) : Math.ceil(real - 0.02); if (f > this.frets) f = 0; } return { kind: "fret", string: s + 1, fret: f, midi: this.tuning[s] + f };
    }
    const hits = (list: [THREE.Object3D, Pick][]) => { let out: Pick | null = null, near = Infinity; for (const [ob, p] of list) for (const h of ray.intersectObject(ob, true)) { if (h.distance < near) { near = h.distance; out = p; } } return out; };
    if (this.model === "keys") return hits([...this.keys].map(([midi, k]) => [k.mesh, { kind: "key", midi }]));
    if (this.model === "drums") return hits([...this.pieces].map(([id, p]) => [p.obj, { kind: "drum", midi: this.solo ? (id === "lo" ? 36 : 38) : this.handW ? pieceNote(id) ?? 38 : KIT_NOTE[id] ?? 38 }]));
    const m = this.inst; if (!m) return null; const exact = hits([...m.parts].map(([id, p]) => [p.obj, { kind: "part", id }])); if (exact) return exact;
    // Las llaves son chicas: si el dedo cayó junto a una (a menos de 22 px), cuenta esa.
    let near = 22, id = ""; const v = new THREE.Vector3(); for (const [k, p] of m.parts) { if (!p.mats.length) continue; p.obj.getWorldPosition(v).project(this.camera); const e = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - x, r.top + ((1 - v.y) / 2) * r.height - y); if (e < near) { near = e; id = k; } } return id ? { kind: "part", id } : null;
  }
  /** Dónde se ve en la pantalla una pieza (para las pruebas y las lecciones). */
  spot(p: Pick): { x: number; y: number } | null {
    const v = new THREE.Vector3(), r = this.renderer.domElement.getBoundingClientRect(); this.group.updateMatrixWorld();
    if (p.kind === "fret") { const x = Math.max(-0.2, this.fretX(p.fret)); this.group.localToWorld(v.set(x, 0.08, this.zAt(p.string - 1, Math.max(0, x)))); } else { const o = p.kind === "key" ? this.keys.get(p.midi)?.mesh : p.kind === "part" ? this.inst?.parts.get(p.id)?.obj : [...this.pieces].find(([id]) => KIT_NOTE[id] === p.midi)?.[1].obj; if (!o) return null; new THREE.Box3().setFromObject(o).getCenter(v); if (p.kind === "key" && !this.keys.get(p.midi)!.black) v.z += 0.5; }
    v.project(this.camera); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }
  private flags: THREE.Sprite[] = [];
  /** Señala lugares del dibujo sin mover la mano: lo que está mal, lo que tocaste, la nota de partida. */
  flag(list: ({ string: number; fret: number } | { midi: number } | { part: string })[], text: string, color: string) {
    this.flags = this.flags.filter((f) => f.parent); // las que ya se borraron con los demás letreros
    for (const p of list) {
      const at = new THREE.Vector3(); if ("string" in p) { if (this.model !== "fret") continue; const x = this.fretX(p.fret); at.set((this.lefty ? -1 : 1) * x, 0.2, this.zAt(p.string - 1, Math.max(0, x))); } else if ("midi" in p) { const k = this.keys.get(p.midi); if (!k) continue; at.set(k.mesh.position.x, 0.46, k.black ? -0.4 : 0.62); } else { const q = this.inst?.parts.get(p.part); if (!q) continue; at.copy(q.rest).add(q.off).multiplyScalar(this.inst!.group.scale.x); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(text, color), transparent: true, depthTest: false })); sp.renderOrder = 9; sp.scale.setScalar(this.model === "keys" ? 0.3 : 0.46); sp.position.copy(at); this.marks.add(sp); this.flags.push(sp);
    }
    this.kick(300);
  }
  /** Quita lo señalado. */
  unflag() { for (const f of this.flags) this.marks.remove(f); this.flags = []; this.kick(200); }
  /** Foto de lo que se ve ahora (JPEG), para los reportes. */
  /** Deja la cámara y las piezas en su lugar sin esperar la animación (para fotos). */
  settle() { this.resize(); }
  /** Trastes que alcanza la mano donde está. */ get reach() { const a = Math.max(1, Math.round(this.handPos)); return { a, b: Math.min(this.frets, a + 3) }; }
  /** Nota de la cuerda al aire (1 = la más grave). */
  openOf(s: number) { return this.tuning[s - 1] ?? 0; }
  /** La nota con la que se toca esa misma pieza en el modelo (un hi-hat abierto y uno cerrado son el mismo). */
  canon(m: number): number | null { return this.solo ? (isLow(this.solo, m) ? 36 : 38) : this.handW ? pieceNote(handPiece(m)) : KIT_NOTE[drumPiece(m)] ?? null; }
  get nStrings() { return this.tuning.length; }
  photo(width = 560): string {
    this.renderer.render(this.scene, this.camera); const c = this.renderer.domElement, k = Math.min(1, width / c.width), o = document.createElement("canvas"); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
    o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL("image/jpeg", 0.72);
  }
  /** Un cuadro del clip: `t` en ms de la canción. Devuelve el lienzo recién dibujado (hay que copiarlo en seguida). */
  tick(t: number): HTMLCanvasElement { this.frame(t); return this.renderer.domElement; }
  /** El instrumento solo, sin fondo, como PNG. */
  cutout(): string { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL("image/png"); }
  get orbit(): Orbit { return { ...this.orbTo }; }
  /** Ángulo del usuario; `now` lo aplica sin suavizar (mientras el dedo se mueve). */
  setOrbit(o: Orbit, now = false) { this.orbTo = clampOrbit(o); if (now) this.orb = { ...this.orbTo }; this.onOrbit(isHome(this.orbTo)); this.kick(700, false); }
  private aim() { applyOrbit(this.camera, this.base, this.look, this.up, this.orb); this.light(); }
  private jump(draw = true) { this.base.copy(this.camTo); this.look.copy(this.lookTo); this.aim(); if (draw) this.kick(60); }
  /** Deja ver a través de la mano o del cuerpo del instrumento. */
  setGhost(g: Ghost) {
    setHandOpacity(g === "hand" ? 0.35 : 1);
    const skip = [this.pluck?.group, this.bowH?.group, this.fretHand?.group, this.keyHands?.R.group, this.keyHands?.L.group];
    const walk = (o: THREE.Object3D) => { if (skip.includes(o as THREE.Group)) return; const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) { const d = x.userData; d.op ??= [x.opacity, x.transparent, x.depthWrite]; x.opacity = g === "body" ? d.op[0] * 0.3 : d.op[0]; x.transparent = g === "body" || d.op[1]; x.depthWrite = g === "body" ? false : d.op[2]; x.needsUpdate = true; } o.children.forEach(walk); };
    walk(this.group); this.kick(200);
  }
  /** Camino de cada dedo (o baqueta) de lo que suena a lo que sigue. */
  showTrail(now: Hit[] | KeyHit[] | string[], next: Hit[] | KeyHit[] | string[]) {
    this.trail.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.trail.clear();
    const at = (h: Hit | KeyHit | string): { id: string; p: THREE.Vector3; c: string } | null => {
      if (typeof h === "string") { const m = this.inst, x = m?.parts.get(h); return m && x ? { id: "", p: x.rest.clone().add(x.off).multiplyScalar(m.group.scale.x), c: "#d9a441" } : null; }
      if (h.kind === "fret") { if (h.fret <= 0 || !h.finger || h.out) return null; const x = this.fretX(h.fret); return { id: `f${h.finger}`, p: new THREE.Vector3(this.lefty ? -x : x, 0.14, this.zAt(h.string - 1, Math.max(0, x))), c: FINGER_COLORS[Math.min(5, h.finger)] }; }
      const k = this.keys.get(h.midi); return k ? { id: `${h.hand}${h.finger}`, p: new THREE.Vector3(k.mesh.position.x, 0.4, k.black ? -0.55 : 0.45), c: h.hand === "R" ? "#2f80ed" : "#27ae60" } : null;
    };
    const A = [...now].map(at).filter((x) => !!x), B = [...next].map(at).filter((x) => !!x); if (this.model === "inst") { A.splice(1); B.splice(1); }
    for (const a of A) {
      // Una nota a la vez: el camino va de una a otra aunque cambie el dedo (con el color del que sigue).
      const b = A.length === 1 && B.length === 1 ? B[0] : B.find((x) => x.id === a.id); if (!b) continue; const d = a.p.distanceTo(b.p); if (d < 0.08) continue;
      const mid = a.p.clone().add(b.p).multiplyScalar(0.5); if (this.model === "inst") mid.z += 0.3 + d * 0.25; else mid.y += 0.25 + d * 0.3;
      const c = new THREE.QuadraticBezierCurve3(a.p, mid, b.p), mat = new THREE.MeshBasicMaterial({ color: b.c, transparent: true, opacity: 0.85, depthTest: false }), size = this.model === "keys" ? 0.6 : 1;
      const line = new THREE.Mesh(new THREE.TubeGeometry(c, 28, 0.022 * size, 6), mat), tip = new THREE.Mesh(new THREE.ConeGeometry(0.075 * size, 0.2 * size, 12), mat.clone());
      tip.position.copy(c.getPoint(0.97)); tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.getTangent(0.97)); line.renderOrder = tip.renderOrder = 5; this.trail.add(line, tip);
    }
    this.kick(200);
  }
  private resize() {
    const w = Math.max(50, this.host.clientWidth), h = Math.max(50, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%"; this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h; if (this.pad) this.camera.setViewOffset(w, h, 0, (-h * this.pad) / 2, w, h); else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    this.placeCamera(true);
  }
  /** Dibuja durante `ms` (las cuerdas vibran, la cámara se acomoda); luego se detiene solo. */
  kick(ms = 600, moves = true) {
    if (this.o.still) return; if (moves) this.shadeT = Math.max(this.shadeT, performance.now() + ms);
    this.until = Math.max(this.until, performance.now() + ms);
    if (this.raf) return;
    let last = 0;
    // `raf` sigue puesto mientras se dibuja: un gesto que pide más cuadros a mitad del cuadro abría otro ciclo encima, y
    // tocando varios minutos se juntaban diez dibujando lo mismo.
    const loop = (t: number) => {
      if (this.dead) return;
      // Tope de 30 cuadros por segundo en teléfono para cuidar la batería.
      if (t - last >= (innerWidth < 900 ? 32 : 15)) { last = t; try { this.frame(t); } catch (e) { this.raf = 0; throw e; } this.pulse(t); }
      if (performance.now() < this.until) this.raf = requestAnimationFrame(loop);
      // Último cuadro: la cámara y las cuerdas quedan exactamente en su lugar.
      else { this.raf = 0; for (const x of this.strings) { x.amp = 0; if (x.rest) this.flex(x, t); else x.mesh.position.copy(x.base); } this.orb = { ...this.orbTo }; this.fretHand?.rest(); this.pluck?.finish(); this.bowH?.rest(); this.instH?.finish(); this.keyHands?.R.rest(); this.keyHands?.L.rest();
        for (const k of this.keys.values()) k.mesh.position.y = (k.down ? -0.12 : 0) + (k.black ? 0.18 : 0); this.jump(false); this.renderer.shadowMap.needsUpdate = true; this.paint(); }
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** Hasta cuándo hay algo moviéndose que cambie las sombras (girar la cámara no las cambia). */ private shadeT = 0;
  private camT = 0;
  private frame(t: number) {
    // Por tiempo y no por cuadro: en un equipo lento la cámara tarda lo mismo. Suave, para que se note la mano y no la cámara.
    { const k = 1 - Math.exp(-Math.min(120, Math.max(0, t - this.camT)) / 260); this.camT = t; this.base.lerp(this.camTo, k); this.look.lerp(this.lookTo, k); if (this.base.distanceToSquared(this.camTo) > 1e-4) this.until = Math.max(this.until, performance.now() + 60); }
    this.orb = easeOrbit(this.orb, this.orbTo, 0.25);
    this.aim();
    this.perform(t);
    for (const s of this.strings) {
      if (s.rest) { this.flex(s, t); continue; }
      if (s.amp < 0.001) { s.mesh.position.copy(s.base); continue; }
      s.amp *= 0.9;
      s.mesh.position.set(s.base.x, s.base.y + Math.sin(t / 9 + s.phase) * s.amp, s.base.z + Math.cos(t / 11 + s.phase) * s.amp * 0.6);
    }
    for (const k of this.keys.values()) k.mesh.position.y += ((k.down ? -0.12 : 0) + (k.black ? 0.18 : 0) - k.mesh.position.y) * 0.4;
    if (this.bow) this.bow.position.z += (this.bowTo - this.bow.position.z) * 0.12;
    if (this.inst) {
      for (const [id, p] of this.inst.parts) { const q = this.pressed.has(id) ? tmpV.copy(p.rest).add(p.press) : p.rest; p.obj.position.lerp(q, 0.35 * this.pace); }
      if (this.inst.slide) { const o = this.inst.slide.obj; o.position.x += (this.slideTo - o.position.x) * 0.22; }
      if (this.inst.bellows) { const b = this.inst.bellows; b.obj.scale.y += (this.air - b.obj.scale.y) * 0.14; b.end.position.y = b.y0 - b.h * b.obj.scale.y - 0.6; }
      this.inst.mallets?.forEach((m, i) => { const to = this.malletTo[i]; if (to) { m.position.lerp(to, 0.4); if (m.position.distanceTo(to) < 0.06) to.y = 0.75; } });
    }
    // La mano sigue moviéndose hacia su destino: mientras tanto se sigue dibujando.
    const moving = [this.pluck?.step(this.pace), this.bowH?.step(this.pace), this.instH?.step(this.pace), this.fretHand?.step(this.pace, t), this.keyHands?.R.step(this.pace), this.keyHands?.L.step(this.pace)].some(Boolean);
    if (this.extras.sheetH) this.extras.place(this.look.x);
    if ([moving, this.extras.step()].some(Boolean)) this.until = Math.max(this.until, performance.now() + 60);
    if (moving || performance.now() < this.shadeT) this.renderer.shadowMap.needsUpdate = true; if (!this.coat || this.lvl >= 3) this.varnish(); this.paint();
  }
  /** Dobla la cuerda donde la pisa el dedo y la hace vibrar solo de ahí al puente. */
  private flex(s: (typeof this.strings)[number], t: number) {
    const xf = s.xf ?? 0, dz = s.dz ?? 0; if (s.amp < 0.001) s.amp = 0; if (!s.amp && !xf && s.flat) return; const p = s.mesh.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array, R = s.rest!, L = this.L, dy = xf ? -0.038 : 0, vy = Math.sin(t / 9 + s.phase) * s.amp * 1.5, vz = Math.cos(t / 11 + s.phase) * s.amp;
    for (let i = 0; i < a.length; i += 3) { const x = R[i], q = quiebre(x, xf, L), v = s.amp ? vientre(x, xf, L) : 0; a[i + 1] = R[i + 1] + dy * q + vy * v; a[i + 2] = R[i + 2] + dz * q + vz * v; }
    p.needsUpdate = true; s.flat = !s.amp && !xf; s.amp *= 0.93;
  }
  /** Cada cuadro: bends, vibrato y deslizamientos de lo que suena, y la salida hacia lo que sigue. */
  private perform(t: number) {
    const A = this.act; if (!A) return; if (A.t0 < 0) A.t0 = t; const ms = (t - A.t0) * Math.min(1, this.pace), k = Math.min(1, ms / A.dur); let m = 0;
    for (const x of A.g) {
      const st = this.strings[x.s]; if (!st) continue; let tones = 0; if (x.g.bend) tones += bendAt(x.g.bend, k); if (x.g.vib && k < 1) tones += vibAt(ms, x.g.vib);
      if (tones || st.dz) { st.dz = tones * x.unit; if (A.most) m = Math.max(m, tones / A.most); }
      if (x.g.slide !== undefined || x.g.from !== undefined) { const e = x.g.from !== undefined ? 1 - Math.min(1, ms / Math.min(130, A.dur * 0.4)) : slideAt(k), to = this.fretX(x.g.from ?? x.g.slide!); m = Math.max(m, e); st.xf = this.fretX(x.f) + (to - this.fretX(x.f)) * e; }
      if (st.xf) this.extras.bend(x.s, st.xf, st.dz ?? 0);
    }
    if (this.hands && A.g.length) this.fretHand?.mix(m); if (A.plan && ms >= A.plan.at) { const p = A.plan; A.plan = null; p.run(); }
    if (A.plan || (A.g.length && k < 1)) this.until = Math.max(this.until, performance.now() + 120);
  }
  /** La música se detuvo: nada de salir hacia la nota siguiente. */
  hold() { if (this.act) this.act.plan = null; }
  private clear() {
    // Geometrías y materiales del instrumento anterior (las texturas de letreros se guardan y se vuelven a usar).
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const sk = m as THREE.SkinnedMesh; if (sk.isSkinnedMesh) { sk.skeleton.dispose(); (sk.material as THREE.Material).dispose(); return; } m.geometry?.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) { (x as THREE.MeshStandardMaterial)?.map?.dispose(); x?.dispose(); } });
    this.group.clear(); this.marks.clear(); this.trail.clear(); this.extras.clear(); this.camX = 0; this.vistos = []; forgetHands(); this.scaleMarks.clear(); this.strings = []; this.keys.clear(); this.fretHand = null; this.keyHands = null; this.pluck?.stop(); this.pluck = null; this.bowH = null; this.instH = null;
    this.act = null; this.ready = ""; this.bowed = null; this.bow = null; this.inst = null; this.pressed.clear(); this.handW = 0; this.solo = null; this.group.scale.x = 1; this.sig = "";
  }

  // ---------- guitarra y bajo ----------
  /** `tuning`: alturas MIDI de las cuerdas al aire, de la más grave a la más aguda.
   *  `model`: acústica, eléctrica o bajo eléctrico (cuerpo, clavijero, micrófonos y diapasón cambian). */
  buildFretboard(tuning: number[], frets: number, lefty: boolean, form: GuitarModel | LuthId = tuning[0] < 38 ? "bass" : "electric") {
    const luth = isLuth(form) ? LUTHS[form] : null, model: GuitarModel = isLuth(form) ? "acoustic" : form;
    if (this.same(`f${tuning}|${frets}|${lefty}|${form}|${this.view === "player"}|${this.skin}`)) return; this.model = "fret"; this.tuning = tuning; this.frets = frets; this.lefty = lefty; this.guitar = form;
    const bass = model === "bass", n = tuning.length, neckG = neckOf(n, frets, bass), L = (this.L = neckG.L); this.unit = handUnit(form, L);
    const fx = (f: number) => L * (1 - Math.pow(2, -f / 12)); // posición del traste f desde la cejuela
    const { w0, w1, end } = neckG;
    this.widthAt = neckG.widthAt;
    this.bodyEnd = 0;
    const flip = this.view !== "player";
    // Mástil (parte de atrás, redondeada) y diapasón: arce claro en la eléctrica, palo de rosa oscuro en los demás.
    const join = luth ? luth.join : model === "acoustic" ? 14 : bass ? Math.min(frets - 3, 20) : Math.min(frets - 5, 17);
    const x0 = fx(join) - (model === "acoustic" ? 0 : bass ? 1.3 : 1.0);
    const neckLen = x0 + 1.5, dark = model === "acoustic" || model === "single" || model === "twin";
    const neck = new THREE.Mesh(mastil(neckLen, w0, this.widthAt(neckLen), bass ? 0.4 : 0.34, bass ? 0.5 : 0.42), new THREE.MeshPhysicalMaterial({ map: woodTex(dark ? "#6b2f18" : "#d9a55c", dark ? "#3c170a" : "#a77034", dark ? "#8a4a2a" : "#efc988", 2), roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12 }));
    this.group.add(neck);
    const maple = model === "electric";
    const boardTex = woodTex(maple ? "#e2bf86" : "#3a2316", maple ? "#b88c52" : "#1c0f08", maple ? "#f3dcb0" : "#5a3825", 1);
    boardTex.repeat.set(1 / end, 1 / w1); boardTex.offset.set(0, 0.5);
    const shape = new THREE.Shape([new THREE.Vector2(0, -w0 / 2), new THREE.Vector2(end, -w1 / 2), new THREE.Vector2(end, w1 / 2), new THREE.Vector2(0, w0 / 2)]);
    const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), new THREE.MeshPhysicalMaterial({ map: boardTex, roughness: maple ? 0.3 : 0.65, clearcoat: maple ? 1 : 0 }));
    board.rotation.x = -Math.PI / 2; board.position.y = -0.12;
    this.group.add(board);
    // Cejuela de hueso, trastes con corona, filete e incrustaciones: todo lo que comparte material va en una sola malla.
    const lote = new Lote(), metal = MAT.nickel(), bone = MAT.plastic(0xf3efe2), bound = model === "single" || model === "acoustic"; lote.box(0.1, 0.15, w0 + 0.02, bone, [-0.02, 0.025, 0]);
    for (let f = 1; f <= frets; f++) { const x = fx(f); lote.add(new THREE.CapsuleGeometry(0.036, this.widthAt(x) - 0.07, 4, 10), metal, [x, 0.002, 0], [Math.PI / 2, 0, 0], [1, 1, 0.95]); }
    if (bound) for (const sz of [-1, 1]) lote.add(new THREE.BoxGeometry(Math.hypot(end, (w1 - w0) / 2), 0.125, 0.035), bone, [end / 2, -0.062, (sz * (w0 + w1)) / 4], [0, (-sz * Math.atan2((w1 - w0) / 2, end)), 0]);
    const dot = maple ? MAT.plastic(0x15161a) : MAT.pearl(), side = maple || bound ? MAT.plastic(0x15161a) : bone;
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
      if (f > frets) continue;
      const xa = fx(f - 1), xb = fx(f), x = (xa + xb) / 2, w = this.widthAt(x), gap = xb - xa;
      // Trapecios de nácar en la de un corte; puntos en las demás.
      if (model === "single") { const a = gap * 0.36, h0 = w * 0.3, h1 = w * 0.36, t = new THREE.ShapeGeometry(new THREE.Shape([[-a, -h1], [a, -h0], [a, h0], [-a, h1]].map(([u, v]) => new THREE.Vector2(u, v)))); lote.add(t, dot, [x, 0.004, 0], [-Math.PI / 2, 0, 0]); }
      else for (const z of f % 12 === 0 ? [-w / 4, w / 4] : [0]) lote.cyl(bass ? 0.1 : 0.08, 0.012, dot, [x, 0.0, z], [0, 0, 0], bass ? 0.1 : 0.08, 24);
      for (const o of f % 12 === 0 ? [-0.07, 0.07] : [0]) lote.cyl(0.022, 0.02, side, [x + o, -0.05, Math.sign(this.zAt(0, 0)) * (w / 2 + (bound ? 0.014 : 0))], [Math.PI / 2, 0, 0], 0.022, 10);
      // Número de traste debajo del mástil, como guía.
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: numero(f), depthTest: false, transparent: true }));
      sp.scale.setScalar(0.46); sp.position.set(x, 0.12, this.widthAt(x) / 2 + 0.3);
      this.group.add(sp);
    }
    lote.done(this.group);
    // Posición z de cada cuerda (la vista decide qué lado queda arriba en pantalla).
    const bridgeX = L;
    const zBridge = tuning.map((_, k) => this.zAt(k, bridgeX));
    const p0 = end + 0.45, p1 = bridgeX - (bass ? 1.1 : 0.75), skin = this.skin || undefined;
    const body = luth ? luthBody(form as LuthId, x0, bridgeX, zBridge) : isSolida(model) ? cuerpoSolido(model, x0, bridgeX, zBridge, p0, p1, flip, skin) : cuerpoAcustico(x0, bridgeX, zBridge, flip, skin);
    this.group.add(body.group);
    this.group.add(clavijero(model, w0, tuning.map((_, k) => this.zAt(k, 0)), flip));
    this.bodyEnd = x0 + (luth ? luth.len * L : model === "acoustic" ? 9.4 : bass ? 8.9 : 8.0);
    // Cuerdas: entorchadas (con textura de espiral) las graves, lisas las agudas.
    const steel = isSolida(model) && !luth, wound = steel ? woodTex("#c6c3bb", "#6e6b64", "#f2efe8", 9) : woodTex("#b98a52", "#6d4a22", "#e6c08a", 9); wound.repeat.set(60, 1);
    for (let k = 0; k < n; k++) {
      const r = 0.012 + (n - 1 - k) * (bass ? 0.007 : 0.0038);
      const len = bridgeX + (model === "single" || model === "twin" ? 0.04 : model === "bass" && !luth ? 0.02 : 0.42);
      const geo = new THREE.CylinderGeometry(r, r, len, 8, 40); geo.rotateZ(Math.PI / 2); geo.translate(len / 2 - 0.02, 0, 0);
      const plain = !bass && k >= n - 2;
      const mat = new THREE.MeshStandardMaterial({ color: plain ? 0xe6e9ec : steel ? 0xd4d2cc : 0xe4cfae, metalness: 0.95, roughness: plain ? 0.18 : 0.38, map: plain ? null : wound, emissive: 0x000000 });
      const mesh = new THREE.Mesh(geo, mat);
      const zNut = this.zAt(k, 0), zEnd = this.zAt(k, bridgeX);
      mesh.rotation.y = -Math.atan2(zEnd - zNut, bridgeX);
      mesh.position.set(0, 0.07, zNut);
      this.group.add(mesh);
      this.strings.push({ mesh, amp: 0, phase: k * 1.3, base: mesh.position.clone(), rest: (geo.attributes.position.array as Float32Array).slice(), flat: true }); mesh.frustumCulled = false;
      // Órdenes dobles: la segunda cuerda del par, más delgada y pegada a la primera.
      if (luth?.pairs) { const twin = new THREE.Mesh(geo, mat); twin.scale.set(1, 0.75, 0.75); twin.position.set(0, 0, (this.widthAt(0) / n) * 0.24); mesh.add(twin); }
    }
    this.group.scale.x = lefty ? -1 : 1;
    this.fretHand = new FretHand(() => this.kick(900));
    this.fretHand.group.visible = this.hands;
    this.group.add(this.fretHand.group);
    this.moveFretHand(new Map(), [], true);
    const px = this.pluckX, nS = this.tuning.length; this.pluck = new PluckHand(nS, px, (s) => this.zAt(s, px), Math.sign(this.zAt(nS - 1, 0)) || -1, this.unit, (ms) => this.kick(ms), this.L); this.pluck.group.visible = this.hands && this.rightOn; this.group.add(this.pluck.group);
    this.placeCamera(true);
    this.kick(900);
  }
  /** Pisa el golpe, prepara sus gestos y planea la salida hacia el siguiente. */
  private gesture(now: Hit[], to: ReturnType<typeof handOf>, far: number, sig?: Sigue) {
    const n = this.tuning.length, dur = Math.max(60, sig?.dur ?? this.ring), key = (p: typeof to) => JSON.stringify([p.pos, [...p.press].sort(), p.barre]), lista = this.ready === key(to); this.ready = "";
    this.strings.forEach((s, i) => { const h = now.find((x) => x.string - 1 === i); s.xf = h && h.fret > 0 ? this.fretX(h.fret) : 0; s.dz = 0; if (!s.xf) s.flat = false; });
    // Nota muerta: el dedo toca la cuerda sin llevarla al traste.
    const up = new Map<number, number>(), press = new Map(to.press); for (const h of now) if (h.g?.dead && h.fret > 0) { const s = this.strings[h.string - 1]; if (s) s.xf = 0; for (const [f, p] of press) if (p.s === h.string - 1) up.set(f, 0.12); }
    const g = now.filter((h) => h.g && h.fret > 0 && !h.g.tap && (h.g.bend || h.g.vib || h.g.slide !== undefined || h.g.from !== undefined)).map((h) => { const x = this.fretX(h.fret), gap = Math.abs(this.zAt(1, x) - this.zAt(0, x)), low = h.string - 1 < n / 2, dir = Math.sign(this.zAt(n - 1, x) - this.zAt(0, x)) * (low ? 1 : -1); return { s: h.string - 1, f: h.fret, g: h.g!, unit: dir * gap * 0.95 }; });
    const most = Math.max(0, ...g.map((x) => Math.max(...(x.g.bend?.map((p) => p[1]) ?? [0])) + (x.g.vib ? (x.g.vib === 2 ? 0.55 : 0.28) : 0)));
    // Para estirar, los dedos de atrás ayudan en la misma cuerda.
    if (most >= 0.5) for (const x of g) if (x.g.bend) for (const [f, p] of [...press]) if (p.s === x.s && f > 1) for (let q = f - 1, d = 1; q >= Math.max(1, f - 2) && p.f - d >= 1; q--, d++) if (!press.has(q) && !(q === 1 && to.barre.length > 1)) press.set(q, { s: x.s, f: p.f - d });
    const next = sig?.next.length ? handOf(sig.next.filter((h) => !h.g?.tap), to.pos, sig.pos) : null, near = next && Math.abs(next.pos - to.pos) <= 1 ? new Map([...next.press].filter(([f]) => !press.has(f))) : undefined;
    this.moveFretHand(press, to.barre, false, { ms: lista ? 50 : sig?.live ? Math.min(170, 70 + far * 25, dur * 0.5) : 260, up, near });
    this.act = { t0: -1, dur, g, most, plan: null }; let alt = false;
    if (g.length) {
      const sl = g.find((x) => x.g.slide !== undefined || x.g.from !== undefined), d = sl ? (sl.g.from ?? sl.g.slide!) - sl.f : 0;
      if (sl) { const move = new Map([...press].map(([f, p]) => [f, { s: p.s, f: Math.max(1, p.f + d) }])); this.fretHand?.alt(this.args(move, to.barre, Math.max(1, to.pos + d), {})); alt = true; }
      else { const pull = new Map<number, number>(); for (const [f, p] of press) { const x = g.find((q) => q.s === p.s); if (x) pull.set(f, x.unit * most); } this.fretHand?.alt(this.args(press, to.barre, to.pos, { up, near, pull })); alt = true; }
    }
    if (!alt) this.fretHand?.alt(null);
    if (sig?.live && next && sig.ms > 90) {
      const same = key(next) === key(to), jump = Math.abs(next.pos - to.pos), into = g.some((x) => x.g.slide !== undefined && sig.next.some((h) => h.string - 1 === x.s && h.fret === x.g.slide)), lead = adelanto(sig.ms, jump);
      this.act.plan = { at: sig.ms - lead, run: () => {
        if (sig.right) this.pluck?.prepare(sig.right.h, sig.right.s); if (same || into) return;
        // Lo que se queda pisado no se suelta; lo demás viaja levantado y cae con la nota.
        const air = new Map<number, number>(); for (const [f, p] of next.press) { const was = press.get(f); if (!was || was.s !== p.s || was.f !== p.f) air.set(f, jump ? 0.55 : 0.4); }
        for (const [f, p] of press) { const q = next.press.get(f); if (!q || q.s !== p.s || q.f !== p.f) { const s = this.strings[p.s]; if (s) { s.xf = 0; s.dz = 0; } } } if (this.act) this.act.g = []; this.fretHand?.alt(null);
        this.handPos = next.pos; this.moveFretHand(next.press, next.barre, false, { ms: lead * 0.95, up: air }); this.ready = key(next);
      } };
    }
    this.kick(Math.min(4000, sig?.live ? sig.ms + 200 : g.length ? dur + 200 : 500));
  }
  /** Mueve la mano izquierda a la posición actual (índice en `handPos`). */
  private moveFretHand(press: Map<number, { s: number; f: number }>, barre: number[], snap = false, o: { ms?: number; up?: Map<number, number>; near?: Map<number, { s: number; f: number }> } = {}) { this.fretHand?.set(this.args(press, barre, this.handPos, o), snap, o.ms ?? 0); }
  private args(press: FretArgs["press"], barre: number[], pos: number, o: { up?: FretArgs["up"]; near?: FretArgs["near"]; pull?: FretArgs["pull"] }): FretArgs {
    const n = this.tuning.length;
    return { fretX: (f) => this.fretX(f), zOf: (s, x) => this.zAt(s, Math.max(0, x)), halfW: (x) => this.widthAt(x) / 2, side: Math.sign(this.zAt(n - 1, 0)) || -1, pos, press, barre, strings: n, unit: this.unit, ...(o.up?.size ? { up: o.up } : {}), ...(o.near?.size ? { near: o.near } : {}), ...(o.pull?.size ? { pull: o.pull } : {}) };
  }
  /** Posición transversal de la cuerda `s` (0 = la más grave) a la distancia x de la cejuela. */
  private zAt(s: number, x: number) {
    const n = this.tuning.length, w = this.widthAt(x);
    // La cámara mira desde el frente (z positivo = abajo en pantalla). Vista de tablatura: la cuerda aguda
    // arriba, como se lee la tab; vista del músico: la grave arriba, como la ve quien toca.
    return stringZ(n, s, w, this.view === "player");
  }
  private fretX(f: number) { if (this.bowed) return bowPoint(this.L, f); return fretPoint(this.L, f); }

  /** Marca las notas que suenan (y, transparentes, las que siguen). `string` 1 = la más grave (como alphaTab). */
  showFrets(hits: Hit[], pos?: number, sig?: Sigue) {
    if (this.model !== "fret") return;
    this.marks.clear();
    const xs: number[] = [], lit: { string: number; fret: number; color: string }[] = [];
    for (const h of hits) {
      const s = h.string - 1, x = this.fretX(h.fret);
      if (s < 0 || s >= this.tuning.length) continue;
      // Nota fuera del alcance de la mano (una ligada que ya se soltó, o un salto): se marca sin dedo.
      const color = h.out ? "#5b606b" : FINGER_COLORS[Math.min(5, h.finger)];
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(h.out ? "·" : h.fret <= 0 ? "0" : String(h.finger), color), transparent: true, opacity: h.next ? 0.32 : h.out ? 0.6 : 1, depthTest: false }));
      sp.scale.setScalar(h.next ? 0.3 : 0.42);
      // Bend: el punto se corre sobre el diapasón tanto como se estira la cuerda.
      const nS = this.tuning.length, bendZ = h.bend ? Math.min(1.5, h.bend) * (Math.abs(this.widthAt(Math.max(0, x))) * 0.86 / Math.max(1, nS - 1)) * Math.sign(this.zAt(nS - 1, 0) - this.zAt(0, 0)) * (s < nS / 2 ? 1 : -1) : 0;
      sp.position.set(x, 0.14, this.zAt(s, Math.max(0, x)) + bendZ);
      if (this.lefty) sp.position.x *= -1;
      if (!h.next && !h.out) lit.push({ string: h.string, fret: h.fret, color });
      if (!this.soft || h.next || h.out || !this.hands) this.marks.add(sp); else (sp.material as THREE.Material).dispose();
      if (h.tech && !h.next && !this.soft) {
        const tt = tagTex(h.tech), tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: tt, depthTest: false }));
        tg.scale.set(0.25 * (tt.image as HTMLCanvasElement).width / 80, 0.25, 1);
        tg.position.set(sp.position.x, 0.2, sp.position.z - 0.32);
        this.marks.add(tg);
      }
      if (!h.next) {
        if (h.fret > 0) xs.push(x);
        const st = this.strings[s];
        if (st) { st.amp = h.g?.dead ? 0.008 : h.g?.pm ? 0.018 : 0.035; (st.mesh.material as THREE.MeshStandardMaterial).emissive.set(color); setTimeout(() => (st.mesh.material as THREE.MeshStandardMaterial).emissive.set(0x000000), 260); }
      }
    }
    this.extras.glow(lit, this.ring, document.body.classList.contains("still") || (!!sig?.live && this.hands));
    // Cejilla: barra del índice sobre las cuerdas que pisa.
    const barre = hits.filter((h) => h.barre && !h.next);
    if (barre.length > 1) {
      const x = this.fretX(barre[0].fret), ss = barre.map((h) => h.string - 1);
      const z0 = this.zAt(Math.min(...ss), x), z1 = this.zAt(Math.max(...ss), x);
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, Math.abs(z1 - z0), 4, 12), new THREE.MeshStandardMaterial({ color: FINGER_COLORS[1], transparent: true, opacity: 0.7 }));
      bar.rotation.x = Math.PI / 2; bar.position.set(this.lefty ? -x : x, 0.1, (z0 + z1) / 2);
      this.marks.add(bar);
    }
    if (xs.length) this.focusX = xs.reduce((a, b) => a + b, 0) / xs.length;
    // Mano: posición del índice deducida de los dedos (traste − dedo + 1); con solo cuerdas al aire se queda.
    const own = hits.filter((h) => !h.next && !h.g?.tap), to = handOf(own, this.handPos, pos), far = Math.abs(to.pos - this.handPos); this.handPos = to.pos;
    if (this.bowed) this.moveFretHand(to.press, to.barre); else this.gesture(hits.filter((h) => !h.next), to, far, sig);
    this.placeCamera();
    this.kick(700);
  }
  /**
   * Mapa de escalas: puntos planos sobre el diapasón (o las teclas) con las notas de la escala. Raíz en latón,
   * notas del acorde en hueso, las demás en arena tenue. `pcs` null = quitar.
   */
  showScale(pcs: number[] | null, root = 0, chord: number[] = [], zone: { a: number; b: number } | null = null) {
    this.scaleMarks.clear(); this.extras.frame(this.model === "fret" ? zone : null);
    if (!pcs) { this.kick(150); return; }
    const col = (pc: number) => (pc === root ? 0xd9a441 : chord.includes(pc) ? 0xf1e9df : 0xb9ab9c);
    const op = (pc: number) => (pc === root ? 0.95 : chord.includes(pc) ? 0.8 : 0.45);
    const mats = new Map<string, THREE.MeshBasicMaterial>();
    const mat = (pc: number, k = 1) => { let m = mats.get(`${pc}|${k}`); if (!m) { m = new THREE.MeshBasicMaterial({ color: col(pc), transparent: true, opacity: op(pc) * k, depthWrite: false }); mats.set(`${pc}|${k}`, m); } return m; };
    if (this.model === "fret") {
      const geo = new THREE.CircleGeometry(0.085, 20); geo.rotateX(-Math.PI / 2);
      this.tuning.forEach((open, s) => {
        for (let f = 0; f <= this.frets; f++) {
          const pc = (open + f) % 12;
          if (!pcs.includes(pc)) continue;
          const x = this.fretX(f), d = new THREE.Mesh(geo, mat(pc, !zone || (f >= zone.a && f <= zone.b) ? 1 : 0.28));
          d.position.set(this.lefty ? -x : x, 0.095, this.zAt(s, Math.max(0, x)));
          d.renderOrder = 1;
          this.scaleMarks.add(d);
        }
      });
    } else if (this.model === "keys") {
      const geo = new THREE.CircleGeometry(0.06, 16); geo.rotateX(-Math.PI / 2);
      const box = new THREE.Box3(), c = new THREE.Vector3();
      for (const [midi, k] of this.keys) {
        const pc = midi % 12;
        if (!pcs.includes(pc)) continue;
        box.setFromObject(k.mesh); box.getCenter(c);
        const d = new THREE.Mesh(geo, mat(pc));
        d.position.set(c.x, box.max.y + 0.004, box.max.z - (k.black ? 0.12 : 0.22));
        this.scaleMarks.add(d);
      }
    }
    this.kick(200);
  }
  /** Flecha de rasgueo (abajo o arriba) junto a la boca del cuerpo. */
  strum(down: boolean) {
    if (this.model !== "fret") return;
    const end = (this.L * (1 - Math.pow(2, -this.frets / 12)) + 0.4 + this.L) / 2, w = this.widthAt(end);
    const dir = new THREE.Vector3(0, 0, (down ? 1 : -1) * (this.view === "player" ? -1 : 1));
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3((this.lefty ? -1 : 1) * end, 0.35, -dir.z * w * 0.7), w * 1.4, 0xffd23f, 0.35, 0.25);
    this.marks.add(arrow);
  }

  // ---------- violín, viola, chelo y contrabajo ----------
  /** Instrumento de arco. Usa las mismas cuentas que el mástil: `fret` son semitonos desde la cuerda al aire. */
  buildBowed(id: BowedId, lefty: boolean) {
    if (this.same(`b${id}|${lefty}|${this.view === "player"}`)) return; this.model = "fret"; this.bowed = id; this.lefty = lefty;
    const tuning = (this.tuning = BOWED[id]), n = tuning.length, L = (this.L = BOW_L);
    this.frets = 24;
    const { w0, end, widthAt } = bowNeck(id);
    this.widthAt = widthAt;
    this.unit = handUnit(id, L);
    this.bodyEnd = 0.4 * L + 1.09 * L;
    this.group.add(bowedBody(id, tuning.map((_, k) => this.zAt(k, L)), tuning.map((_, k) => this.zAt(k, 0)), w0));
    // Diapasón de ébano, sin trastes; líneas tenues donde caen los dedos en la primera posición.
    const we = this.widthAt(end), shape = new THREE.Shape([new THREE.Vector2(0, -w0 / 2), new THREE.Vector2(end, -we / 2), new THREE.Vector2(end, we / 2), new THREE.Vector2(0, w0 / 2)]);
    const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }), new THREE.MeshPhysicalMaterial({ color: 0x1b1614, roughness: 0.45, clearcoat: 0.4 }));
    board.rotation.x = -Math.PI / 2; board.position.y = -0.2; this.group.add(board);
    const nut = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.16, w0 + 0.04, 2, 0.03), MAT.black()); nut.position.set(-0.05, 0.02, 0); this.group.add(nut);
    for (const f of [2, 4, 5, 7, 12]) { const x = this.fretX(f), tape = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.004, this.widthAt(x)), new THREE.MeshBasicMaterial({ color: 0xf1e9df, transparent: true, opacity: f === 12 ? 0.55 : 0.3 })); tape.position.set(x, 0.035, 0); this.group.add(tape); }
    for (let k = 0; k < n; k++) {
      const r = 0.017 + (n - 1 - k) * 0.006, z0 = this.zAt(k, 0), z1 = this.zAt(k, L), yB = 0.22, len = Math.hypot(L, z1 - z0, yB - 0.07);
      const geo = new THREE.CylinderGeometry(r, r, len, 10); geo.rotateZ(Math.PI / 2); geo.translate(len / 2, 0, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: k === n - 1 ? 0xeef0f2 : 0xc9ccd1, metalness: 0.95, roughness: 0.25, emissive: 0x000000 }));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(L, yB - 0.07, z1 - z0).normalize()); mesh.position.set(0, 0.07, z0);
      this.group.add(mesh); this.strings.push({ mesh, amp: 0, phase: k * 1.3, base: mesh.position.clone() });
      // Del puente al cordal.
      const a = new THREE.Vector3(L, yB, z1), b = new THREE.Vector3(L + 1.65, -0.28, z1 * 0.8), t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), mesh.material); t.position.copy(a).lerp(b, 0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); this.group.add(t);
    }
    this.bow = bowStick(); this.bow.position.set(L * 0.915, 0.24, 0); this.bowTo = 0; this.group.add(this.bow);
    // La nuez va del lado de las agudas, donde está el brazo del arco.
    const tr = Math.sign(this.zAt(n - 1, 0)) || -1; this.bow.rotation.y = tr > 0 ? 0 : Math.PI; this.bowH = bowHand(this.bow, -fretSide(tr), (ms) => this.kick(ms)); this.bowH.group.visible = this.hands;
    this.group.scale.x = lefty ? -1 : 1;
    this.fretHand = new FretHand(() => this.kick(900)); this.fretHand.group.visible = this.hands; this.group.add(this.fretHand.group);
    this.handPos = 2; this.focusX = 2;
    this.moveFretHand(new Map(), [], true);
    this.placeCamera(true); this.kick(900);
  }
  /** Pasa el arco: abajo (del talón a la punta) o arriba. */
  stroke(down: boolean) { if (this.bow) { this.bowTo = (down ? -1 : 1) * 2.6 * (this.view === "player" ? -1 : 1); this.kick(700); } }

  // ---------- vientos, armónica, láminas y arpa ----------
  buildInst(id: InstId, lo: number, hi: number): boolean {
    if (this.sig === `i${id}|${lo}|${hi}`) return true; const m = buildInstrument(id, lo, hi); if (!m) return false;
    this.same(`i${id}|${lo}|${hi}`); this.model = "inst"; this.inst = m; this.group.add(m.group); this.slideTo = m.slide?.x0 ?? 0; this.malletTo = []; this.focusX = 0; this.air = 1; this.instH = new InstHands(id, m, (ms) => this.kick(ms)); this.instH.visible(this.hands);
    this.placeCamera(true); this.kick(900); return true;
  }
  /** Piezas que se aprietan ahora (y, transparentes, las que siguen). `mark` = letrero junto a la primera pieza. */
  showInst(now: string[], next: string[] = [], mark = "") {
    const m = this.inst; if (this.model !== "inst" || !m) return;
    this.marks.clear();
    for (const id of this.pressed) for (const x of m.parts.get(id)?.mats ?? []) x.emissive.set(0x000000);
    this.pressed = new Set(now.filter((k) => m.parts.has(k)));
    const col = (h: string) => (h === "L" ? "#27ae60" : h === "R" ? "#2f80ed" : "#d9a441");
    let first = true; if (now.includes("push")) this.air = 0.62; if (now.includes("pull")) this.air = 1.15;
    for (const [list, soft] of [[next.filter((k) => !now.includes(k)), true], [now, false]] as [string[], boolean][]) for (const id of list) {
      const p = m.parts.get(id); if (!p) continue;
      if (!soft) for (const x of p.mats) { x.emissive.set(col(p.hand)); x.emissiveIntensity = 0.55; }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(p.tag || "●", col(p.hand)), transparent: true, opacity: soft ? 0.35 : 1, depthTest: false }));
      sp.scale.setScalar((soft ? 0.24 : 0.36) * (m.follow ? 0.8 : 1)); sp.position.copy(p.rest).add(p.off).multiplyScalar(m.group.scale.x); this.marks.add(sp);
      if (!soft && first) { first = false; if (m.follow) this.focusX = p.rest.x; if (mark) { const t = tagTex(mark), g = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); g.scale.set(0.32 * (t.image as HTMLCanvasElement).width / 80, 0.32, 1); g.position.copy(sp.position).add(new THREE.Vector3(0, 0.62, 0)); this.marks.add(g); } }
      if (!soft && m.mallets) { const i = m.mallets.length > 1 && now.length > 1 ? now.indexOf(id) % 2 : (this.nextMallet = 1 - this.nextMallet); this.malletTo[i] = p.rest.clone().add(new THREE.Vector3(0, 0.22, 0.3)); }
      if (!soft && m.slide && /^P[1-7]$/.test(id)) this.slideTo = m.slide.x0 + (Number(id[1]) - 1) * m.slide.step;
    }
    this.instH?.show(this.pressed);
    this.placeCamera(); this.kick(800);
  }
  /** Percusión de mano: arma solo las piezas que usa la pista. */
  private solo: SoloId | null = null;
  /** Un solo instrumento de percusión con dos zonas: golpe grave y golpe agudo. */
  buildSolo(id: SoloId) {
    this.clear(); this.model = "drums"; this.pieces.clear(); this.solo = id; this.handW = 3.4;
    const s = SOLO[id], { obj, lo, hi } = s.make(), y = 0.35 + s.h / 2; obj.position.y = y; obj.scale.setScalar(Math.min(1.5, 3.1 / s.h)); this.group.add(obj);
    for (const [k, z, c] of [["lo", lo, 0x2f80ed], ["hi", hi, 0xf2994a]] as const) {
      const m = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), d = new THREE.Mesh(new THREE.CircleGeometry(z.r, 40), m), g = new THREE.Group();
      if (z.to === "up") d.rotation.x = -Math.PI / 2; g.position.copy(z.at); g.add(d); obj.add(g);
      const edge = new THREE.Mesh(new THREE.RingGeometry(z.r, z.r + 0.045, 48), new THREE.MeshBasicMaterial({ color: k === "lo" ? 0x174a94 : 0xa1480c, side: THREE.DoubleSide })); edge.rotation.copy(d.rotation); g.add(edge);
      this.pieces.set(k, { obj: d, base: 0, mats: [m] });
    }
    this.placeCamera(true); this.kick(800);
  }
  buildHandPerc(midis: number[]) {
    this.clear(); this.model = "drums"; this.pieces.clear();
    const { group, items, W } = layoutHand([...new Set(midis.map(handPiece))]); this.handW = W; this.group.add(group);
    for (const { p, obj, at } of items) {
      const mats: THREE.MeshStandardMaterial[] = []; obj.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && "emissive" in m && !m.userData.shared && !mats.includes(m)) mats.push(m); });
      this.pieces.set(p.id, { obj, base: at.y, mats });
      const tx = tagTex(p.name), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false })), s = Math.min(0.34, (p.w * 1.05 * 80) / (tx.image as HTMLCanvasElement).width); sp.scale.set(s * (tx.image as HTMLCanvasElement).width / 80, s, 1); sp.position.set(at.x, at.y + (p.id === "conga" || p.id === "tumba" ? 1.75 : 0.95), at.z); this.group.add(sp);
    }
    this.placeCamera(true); this.kick(800);
  }

  // ---------- batería ----------
  private pieces = new Map<string, { obj: THREE.Object3D; base: number; mats: THREE.MeshStandardMaterial[] }>();
  buildDrums() {
    this.clear(); this.model = "drums"; this.pieces.clear();
    const RED = COLOR_BATERIA[this.skin || "cereza"];
    const add = (id: string, obj: THREE.Object3D, x: number, y: number, z: number, tilt = 0) => {
      obj.position.set(x, y, z); obj.rotation.x = tilt;
      this.group.add(obj);
      const mats: THREE.MeshStandardMaterial[] = [];
      obj.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && "emissive" in m && !m.userData.shared && !mats.includes(m)) mats.push(m); });
      this.pieces.set(id, { obj, base: y, mats });
      const tx = tagTex(DRUM_NAMES[id]), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false }));
      sp.scale.set(0.42 * (tx.image as HTMLCanvasElement).width / 80, 0.42, 1); sp.position.set(x, y + 0.75, z + 0.6); this.group.add(sp);
    };
    // Se ve desde donde se sienta quien toca: el parche del mazo de este lado y el del frente hacia el público.
    const kick = casco(1.05, 1.05, RED, { wood: true, front: true, lugs: 8 }); kick.rotation.x = Math.PI / 2;
    const kickG = new THREE.Group(); kickG.add(kick);
    add("kick", kickG, 0, 1.12, -0.55);
    add("snare", casco(0.62, 0.34, 0xd9dce0, { metal: true, snare: true, lugs: 10 }), -1.45, 1.45, 0.75, 0.18);
    add("tom1", casco(0.48, 0.44, RED, { lugs: 6 }), -0.55, 2.4, -0.25, 0.35);
    add("tom2", casco(0.54, 0.48, RED, { lugs: 6 }), 0.62, 2.4, -0.25, 0.35);
    add("floor", casco(0.72, 0.8, RED, { lugs: 8 }), 1.85, 1.15, 0.75, 0.05);
    const hh = new THREE.Group(); const top = platillo(0.62); top.position.y = 0.09; const low = platillo(0.62, { nut: false, flip: true }); hh.add(top, low);
    add("hihat", hh, -2.7, 2.0, 0.55, 0.06);
    add("crash", platillo(0.95), -1.85, 3.2, -0.85, 0.3);
    add("ride", platillo(1.08), 2.45, 2.9, -0.55, 0.25);
    add("perc", casco(0.36, 0.55, 0x6b4a2b, { lugs: 5 }), 3.4, 1.35, 1.0, 0.2);
    this.group.add(jirafa([-2.75, -1.35], [-1.85, 3.17, -0.86], 0.3), jirafa([3.3, -1.2], [2.45, 2.87, -0.56], 0.25), baseHihat(-2.7, 1.98, 0.55), canasta(-1.45, 1.27, 0.75, 0.5), atrilRecto(3.4, 1.0, 1.08), patas(1.85, 1.1, 0.75, 0.72, 0.8), espolones(1.12, -0.75, 1.05), soporteToms(2.2, -0.62, [[-0.4, 2.3, -0.62], [0.46, 2.3, -0.66]]), pedal(0, 0.62, 1.05), banco(0, 2.95));
    // Piso: alfombra redonda para ubicar el kit.
    const rug = new THREE.Mesh(new THREE.CircleGeometry(5.2, 72), new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0, 0.3); this.group.add(rug);
    this.placeCamera(true);
    this.kick(800);
  }
  /** Ilumina y hace rebotar las piezas que suenan (notas GM de batería). */
  showDrums(midis: number[]) {
    for (const m of midis) {
      const p = this.pieces.get(this.solo ? (isLow(this.solo, m) ? "lo" : "hi") : this.handW ? handPiece(m) : drumPiece(m));
      if (!p) continue;
      for (const m of p.mats) m.emissive.set(0x6b5410);
      if (this.solo) { p.mats[0].opacity = 1; p.obj.scale.setScalar(1.25); setTimeout(() => { p.mats[0].opacity = 0.55; p.obj.scale.setScalar(1); }, 150); } else p.obj.position.y = p.base - 0.1;
      setTimeout(() => { for (const m of p.mats) m.emissive.set(0x000000); p.obj.position.y = p.base; this.kick(100); }, 150);
    }
    this.kick(260);
  }

  // ---------- piano ----------
  buildKeys() {
    if (this.same("keys")) return; this.model = "keys";
    const white = [0, 2, 4, 5, 7, 9, 11];
    const W = 0.24, white0 = (m: number) => { let k = 0; for (let x = 21; x < m; x++) if (white.includes(x % 12)) k++; return k; };
    const wg = whiteKey(), bg = blackKey();
    for (let m = 21; m <= 108; m++) {
      const isW = white.includes(m % 12), i = white0(m);
      const mat = isW ? new THREE.MeshPhysicalMaterial({ color: IVORY, roughness: 0.28, clearcoat: 0.6 }) : new THREE.MeshPhysicalMaterial({ color: EBONY, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
      const mesh = new THREE.Mesh(isW ? wg : bg, mat);
      mesh.position.set(isW ? i * W : i * W - W / 2, isW ? 0 : 0.18, isW ? 0 : -0.28);
      this.group.add(mesh);
      this.keys.set(m, { mesh, black: !isW, down: 0 });
    }
    this.group.add(pianoCase(51 * W));
    this.focusX = this.keyX(60);
    this.keyHands = { R: new KeyHand(true, () => this.kick(900)), L: new KeyHand(false, () => this.kick(900)) };
    for (const kh of [this.keyHands.R, this.keyHands.L]) { kh.group.visible = this.hands; this.group.add(kh.group); }
    this.anchors = { R: this.keyX(60), L: this.keyX(52) };
    this.moveKeyHands(new Map(), new Map(), true);
    this.placeCamera(true);
    this.kick(800);
  }
  private moveKeyHands(r: Map<number, number>, l: Map<number, number>, snap = false) {
    if (!this.keyHands) return;
    const common = { keyW: 0.24, xOf: (m: number) => this.keyX(m), isBlack: (m: number) => !!this.keys.get(m)?.black };
    this.keyHands.R.set({ ...common, anchor: this.anchors.R, press: r }, snap);
    this.keyHands.L.set({ ...common, anchor: this.anchors.L, press: l }, snap);
  }
  private keyX(m: number) { return this.keys.get(Math.max(21, Math.min(108, m)))?.mesh.position.x ?? 0; }
  showKeys(hits: KeyHit[]) {
    if (this.model !== "keys") return;
    this.marks.clear();
    for (const k of this.keys.values()) { k.down = 0; (k.mesh.material as THREE.MeshStandardMaterial).color.set(k.black ? EBONY : IVORY); }
    const xs: number[] = [];
    for (const h of hits) {
      const k = this.keys.get(h.midi);
      if (!k) continue;
      const color = h.hand === "R" ? "#2f80ed" : "#27ae60";
      if (!h.next) { k.down = 1; (k.mesh.material as THREE.MeshStandardMaterial).color.set(color); xs.push(k.mesh.position.x); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(h.finger ? String(h.finger) : "·", color), transparent: true, opacity: h.next ? 0.35 : 1, depthTest: false }));
      sp.scale.setScalar(h.next ? 0.2 : 0.26);
      sp.position.set(k.mesh.position.x, 0.42, k.black ? -0.55 : 0.45);
      this.marks.add(sp);
    }
    if (xs.length) this.focusX = (Math.min(...xs) + Math.max(...xs)) / 2;
    // Manos: el pulgar se acomoda para que cada dedo caiga en su tecla (1 pulgar … 5 meñique).
    const R = new Map<number, number>(), Lh = new Map<number, number>();
    const W = 0.24 * 1.05;
    for (const h of hits.filter((x) => !x.next && x.finger > 0)) {
      (h.hand === "R" ? R : Lh).set(h.finger, h.midi);
      if (h.hand === "R") this.anchors.R = this.keyX(h.midi) - (h.finger - 1) * W;
      else this.anchors.L = this.keyX(h.midi) + (h.finger - 1) * W;
    }
    this.moveKeyHands(R, Lh);
    this.placeCamera();
    this.kick(500);
  }

  // ---------- cámaras ----------
  setView(v: View) {
    const was = this.view; this.view = v; if (was !== v) this.setOrbit({ ...HOME });
    // Los números de traste cambian de lado entre la vista de tablatura y la del músico.
    if (this.model === "fret" && (was === "player") !== (v === "player")) this.bowed ? this.buildBowed(this.bowed, this.lefty) : this.buildFretboard(this.tuning, this.frets, this.lefty, this.guitar);
    this.placeCamera(); this.kick(900);
  }
  /** Dónde ha estado la mano hace poco. */ private vistos: [number, number][] = [];
  /** La cámara está quieta y la que se mueve es la mano. Solo se reacomoda cuando la mano está por salirse del cuadro
   *  (`slack`: lo que cabe a cada lado), y entonces se centra entre los lugares de los últimos segundos para no volver a moverse. */
  private follow(x: number, slack: number) {
    const now = performance.now(), v = this.vistos; if (!v.length || Math.abs(v[v.length - 1][0] - x) > 0.05) v.push([x, now]); else v[v.length - 1][1] = now;
    while (v.length > 1 && (now - v[0][1] > 9000 || v.length > 40)) v.shift();
    if (!this.camX || Math.abs(x - this.camX) > slack) { let a = x, b = x; for (let i = v.length - 1; i >= 0; i--) { const lo = Math.min(a, v[i][0]), hi = Math.max(b, v[i][0]); if (hi - lo > slack * 1.7) break; a = lo; b = hi; } this.camX = (a + b) / 2 || 0.001; }
    return this.camX;
  }
  /** Lo que se ve a cada lado del centro, a lo largo del mástil, dejando sitio para la mano completa. */
  private cabe(d: number, across: boolean) { const h = Math.tan((this.camera.fov * Math.PI) / 360) * d; return Math.max(0.5, (across ? h * this.camera.aspect : h * (1 - this.pad)) - 0.75); }
  private placeCamera(snap = false) {
    if (snap) this.solid();
    const aspect = this.camera.aspect;
    if (this.model === "drums") {
      // Que quepa el kit completo (unos 8,5 de ancho y 4 de alto).
      const tan = Math.tan((this.camera.fov * Math.PI) / 360), d = Math.max((this.handW ? this.handW + 0.6 : 8.5) / (2 * tan * aspect), 4.6 / (2 * tan * (1 - this.pad))) * 1.08;
      this.camTo.set(0, 1.6 + d * 0.45, d * 0.9); this.lookTo.set(0, 1.6, 0);
      this.up.set(0, 1, 0);
      if (snap) { this.jump(); }
      return;
    }
    if (this.model === "inst" && this.inst) {
      const m = this.inst, whole = this.view !== "close", [x0, x1, y0, y1] = whole ? m.full : m.focus, tan = Math.tan((this.camera.fov * Math.PI) / 360), w = x1 - x0;
      const d = Math.max(w / (2 * tan * aspect), (y1 - y0) / (2 * tan * (1 - this.pad))) * 1.06 + 0.6, a = (m.tilt * Math.PI) / 2, [f0, f1] = m.full, half = Math.min(w, (y1 - y0) * aspect) / 2;
      // De cerca, la cámara sigue la nota sin salirse del instrumento.
      const cx = !whole && m.follow ? (f1 - f0 > half * 2 ? Math.max(f0 + half, Math.min(f1 - half, this.focusX)) : (f0 + f1) / 2) : (x0 + x1) / 2, cy = (y0 + y1) / 2;
      this.camTo.set(cx, cy + Math.sin(a) * d, Math.cos(a) * d); this.lookTo.set(cx, cy, 0); this.up.set(0, 1, 0);
      if (snap) { this.jump(); }
      return;
    }
    if (this.model === "keys") {
      // Teclado: se ven unas dos octavas y media alrededor de la mano (todo el teclado en pantallas anchas).
      const span = Math.min(52 * 0.24, Math.max(3.4, aspect * 2.2));
      const d = span / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * aspect) + 0.6;
      const x = this.view === "tab" && aspect > 2.6 ? 25 * 0.24 : this.follow(this.focusX, 0.5);
      // Con notas que caen, la cámara mira más arriba: el teclado queda abajo y las notas bajan hacia él.
      if (this.extras.raining) { const tall = aspect < 1.2, e = Math.max(d * 1.05, 4.6 / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * (1 - this.pad))); this.camTo.set(x, e * 0.86, e * 0.5); this.lookTo.set(x, tall ? 0.5 : 0.35, tall ? -0.95 : -0.75); }
      else { this.camTo.set(x, d * 0.85, d * 0.55); this.lookTo.set(x, 0, 0); }
    } else if (this.model === "fret") {
      const end = this.L * (1 - Math.pow(2, -this.frets / 12));
      const sx = this.lefty ? -1 : 1;
      if (this.view === "pluck" && this.bowed) { const x = sx * this.L * 0.9, tr = Math.sign(this.zAt(this.tuning.length - 1, 0)) || -1; this.camTo.set(x - sx * 7, 17, tr * 3 + 5); this.lookTo.set(x - sx * 0.6, 0, tr * 3); }
      else if (this.view === "pluck") { const x = sx * this.pluckX; this.camTo.set(x - sx * 3.1, 4.3, 0.9); this.lookTo.set(x + sx * 0.35, 0.1, 0.1); }
      else if (this.view === "close") {
        // Acercamiento al diapasón que sigue a la mano.
        const z = this.extras.sheetZ, k = 1 + Math.abs(z) * 0.32, x = sx * this.follow(this.focusX, this.cabe(4.9 * k, true));
        this.camTo.set(x, 4.3 * k, 2.4 * k + z * 0.45); this.lookTo.set(x, 0, z * 0.45);
      } else if (this.view === "diag" && !this.bowed) {
        // En diagonal, para la pantalla vertical: la cejuela arriba, el cuerpo abajo y la mano del lado de las agudas.
        const tan = Math.tan((this.camera.fov * Math.PI) / 360), tilt = 0.62 + Math.min(0.35, Math.max(-0.2, 1 - aspect) * 0.5), z = this.extras.sheetZ, room = 1 - this.pad;
        const span = Math.max(3.9, 4.6 * Math.min(1.15, this.L / 12)) + Math.abs(z) * 0.55, d = Math.max(span / (2 * tan * room), 3.5 / (2 * tan * aspect)) * 0.98;
        const x = sx * Math.max(1.4, Math.min(end - 0.6, this.follow(this.focusX, this.cabe(d, false) * 0.8) + 0.25)), up = new THREE.Vector3(-sx * Math.sin(tilt), 0, -Math.cos(tilt)), low = new THREE.Vector3(sx * 0.36, 0.88, 0.3).normalize();
        this.lookTo.set(x, 0, z * 0.42 - 0.12); this.camTo.copy(this.lookTo).addScaledVector(low, d); this.up.copy(up); if (snap) this.jump(); return;
      } else {
        // Todo el mástil si la pantalla es ancha; en una angosta (teléfono vertical), un tramo que sigue a la mano.
        // Pantalla muy ancha: la guitarra completa (del clavijero al final del cuerpo); si no, el mástil y el
        // arranque del cuerpo; en una angosta (teléfono vertical), un tramo que sigue a la mano.
        const tan = Math.tan((this.camera.fov * Math.PI) / 360);
        const all = this.view === "full" && this.bodyEnd > 0, whole = all || (aspect > 3.2 && this.bodyEnd > 0);
        const xmin = whole ? (this.guitar === "bass" ? -4.4 : this.guitar === "electric" ? -3.9 : -3.2) : -0.8, xmax = whole ? this.bodyEnd + 0.3 : end + 2.4, full = xmax - xmin;
        const span = all ? Math.max(full, (isLuth(this.guitar) ? Math.max(8, LUTHS[this.guitar].w * this.L * 1.1) : 9.5) * aspect) : Math.min(full, Math.max(3.8, aspect * 3.6));
        const z = this.view === "full" ? 0 : this.extras.sheetZ, d = Math.max(span / (2 * tan * Math.max(0.5, aspect)) + 0.3, z ? (Math.abs(z) + 1.9) / (2 * tan * (1 - this.pad)) : this.pad ? (this.widthAt(5) + 2.2) / (2 * tan * (1 - this.pad)) : 0), mid = z * 0.42;
        const lo = xmin + span / 2, hi = xmax - span / 2;
        const cx = sx * (span >= full ? (xmin + xmax) / 2 : Math.max(lo, Math.min(hi, this.follow(this.focusX, Math.max(0.5, span * 0.5 - 0.7 - span * 0.15)) + span * 0.15)));
        if (this.view === "player") { this.camTo.set(cx, d * 0.8, d * 0.62 + mid); this.lookTo.set(cx, 0, mid); }
        else { this.camTo.set(cx, d, d * 0.14 + mid); this.lookTo.set(cx, -0.1, mid); }
      }
    }
    this.up.set(0, 0, -1);
    if (snap) { this.jump(); }
  }
}

/** Lo que se toca con el dedo. `string` 1 = la más grave. */
export type Pick = { kind: "fret"; string: number; fret: number; midi: number } | { kind: "key"; midi: number } | { kind: "part"; id: string } | { kind: "drum"; midi: number };
const KIT_NOTE: Record<string, number> = { kick: 36, snare: 38, hihat: 42, tom1: 48, tom2: 45, floor: 41, crash: 49, ride: 51, perc: 56 };
const DRUM_NAMES: Record<string, string> = { kick: "Bombo", snare: "Caja", tom1: "Tom 1", tom2: "Tom 2", floor: "Tom piso", hihat: "Hi-hat", crash: "Crash", ride: "Ride", perc: "Perc." };
/** Pieza del kit para una nota GM de batería. */
export function drumPiece(m: number): string {
  if (m === 35 || m === 36) return "kick";
  if (m === 37 || m === 38 || m === 39 || m === 40) return "snare";
  if (m === 42 || m === 44 || m === 46) return "hihat";
  if (m === 48 || m === 50) return "tom1";
  if (m === 45 || m === 47) return "tom2";
  if (m === 41 || m === 43) return "floor";
  if (m === 49 || m === 52 || m === 55 || m === 57) return "crash";
  if (m === 51 || m === 53 || m === 59) return "ride";
  return "perc";
}
