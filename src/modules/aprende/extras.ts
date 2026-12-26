// Lo que la escena 3D agrega para leer sobre el instrumento: la tira junto al mástil, las notas que vienen, la cuerda
// encendida, la estela hacia el siguiente traste, la zona de la mano y las notas que caen en el piano.
import * as THREE from "three";

export interface Lugar { fretX: (f: number) => number; zAt: (s: number, x: number) => number; widthAt: (x: number) => number; keyX: (m: number) => number; isBlack: (m: number) => boolean; L: () => number; sx: () => number; strings: () => number }
export interface Viene { string: number; fret: number }
export interface Cae { midi: number; t: number; d: number; hand: "R" | "L" }

/** Letrero suelto, sin círculo: número blanco con sombra. */
const plain = (() => { const cache = new Map<string, THREE.Texture>(); return (txt: string, ring = "", fg = "#fff") => {
  const k = `${txt}|${ring}|${fg}`; let t = cache.get(k); if (t) return t; const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.textAlign = "center"; g.textBaseline = "middle";
  if (ring) { g.lineWidth = 7; g.strokeStyle = ring; g.fillStyle = "rgba(24,18,15,.62)"; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill(); g.stroke(); }
  g.font = `700 ${txt.length > 1 ? 66 : 78}px "Atkinson Hyperlegible Next", system-ui, sans-serif`; g.shadowColor = "#000"; g.shadowBlur = ring ? 0 : 14; g.fillStyle = fg; g.fillText(txt, 64, 69); if (!ring) g.fillText(txt, 64, 69);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(k, t); return t; }; })();
export const numero = (n: number) => plain(String(n));
const suave = (() => { let t: THREE.Texture | null = null; return () => { if (t) return t; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (t = new THREE.CanvasTexture(c)); }; })();
const PC = ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"];
const LATON = 0xf0bb55, MANO = { R: 0x2f80ed, L: 0x27ae60 };

export class Extras {
  readonly root = new THREE.Group();
  private ahead = new THREE.Group(); private halo = new THREE.Group(); private zone = new THREE.Group(); private rain = new THREE.Group();
  private sheetMesh: THREE.Mesh | null = null; private tex: THREE.CanvasTexture | null = null; private canvas: HTMLCanvasElement | null = null;
  /** alto y ancho de la tira en unidades del dibujo */ sheetW = 0; sheetH = 0;
  private lines: { m: THREE.Mesh; end: number; s: number; b: THREE.Vector3; dot: THREE.Sprite }[] = []; private comet: { m: THREE.Mesh; t0: number } | null = null; private last: THREE.Vector3 | null = null;
  private drops: Cae[] = []; private from = 0; private to = -1; private clip = [new THREE.Plane()]; private box: THREE.BufferGeometry | null = null; private mats: THREE.Material[] = [];
  /** hacia dónde sube la lluvia de notas y de dónde sale */ private dir = new THREE.Vector3(0, 0.62, -0.785).normalize(); private base = new THREE.Vector3(0, 0.12, -0.74);
  constructor(private at: Lugar) { this.root.add(this.ahead, this.halo, this.zone, this.rain); }
  private drop(g: THREE.Group) { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); const x = (m as THREE.Mesh | THREE.Sprite).material as THREE.Material | undefined; x?.dispose?.(); }); g.clear(); }
  clear() { for (const g of [this.ahead, this.halo, this.zone]) this.drop(g); this.lines = []; this.comet = null; this.last = null; this.fall(null); }
  dispose() { this.clear(); this.sheet(null); }

  // ---------- la tira junto al mástil ----------
  /** Pone (o quita) el lienzo de la tira en la escena. `w`: ancho en unidades del dibujo. */
  sheet(c: HTMLCanvasElement | null, w = 6.4) {
    if (!c) { if (this.sheetMesh) { this.root.remove(this.sheetMesh); this.sheetMesh.geometry.dispose(); (this.sheetMesh.material as THREE.Material).dispose(); this.tex?.dispose(); this.sheetMesh = null; this.tex = null; this.canvas = null; this.sheetW = this.sheetH = 0; } return; }
    const h = (w * c.height) / c.width; if (this.sheetMesh && this.canvas === c && Math.abs(this.sheetW - w) < 0.01 && Math.abs(this.sheetH - h) < 0.01) return;
    this.sheet(null); this.canvas = c; this.sheetW = w; this.sheetH = h; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    const geo = new THREE.PlaneGeometry(w, h); geo.rotateX(-Math.PI / 2); this.sheetMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false })); this.sheetMesh.renderOrder = 3; this.root.add(this.sheetMesh);
  }
  /** De qué lado del mástil va: el de las cuerdas graves, para no taparlo con la mano. */
  get side() { return Math.sign(this.at.zAt(0, 0)) || 1; }
  /** Centro de la tira, siguiendo a la cámara. */
  place(x: number) { const m = this.sheetMesh; if (!m) return; const edge = this.at.widthAt(Math.max(0, Math.abs(x) + this.sheetW / 2)) / 2; x += this.at.sx() * 0.55; m.position.set(x, 0.05, this.side * (edge + 0.68 + this.sheetH / 2)); }
  get sheetZ() { return this.sheetMesh ? this.side * (this.at.widthAt(5) / 2 + 0.68 + this.sheetH) : 0; }
  refresh() { if (this.tex) this.tex.needsUpdate = true; }
  /** Punto del lienzo (0–1) que hay bajo el rayo. */
  uv(ray: THREE.Raycaster): { x: number; y: number } | null { const h = this.sheetMesh && ray.intersectObject(this.sheetMesh)[0]; return h?.uv ? { x: h.uv.x, y: 1 - h.uv.y } : null; }

  // ---------- sobre el diapasón ----------
  /** Los golpes que siguen, cada vez más tenues. */
  coming(list: Viene[][]) {
    this.drop(this.ahead); const seen = new Set<string>();
    list.forEach((l, i) => { for (const n of l) { const k = `${n.string}|${n.fret}`; if (seen.has(k) || n.string < 1 || n.string > this.at.strings()) continue; seen.add(k); const x = this.at.fretX(n.fret), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: plain(String(n.fret), i ? "#b9ab9c" : "#f1e9df"), transparent: true, opacity: [0.9, 0.55, 0.36, 0.22][i] ?? 0.2, depthTest: false })); sp.renderOrder = 2; sp.scale.setScalar(i ? 0.3 : 0.38); sp.position.set(this.at.sx() * x, 0.12, this.at.zAt(n.string - 1, Math.max(0, x))); this.ahead.add(sp); } });
  }
  /** Punto de luz donde pisa el dedo y la cuerda encendida del traste al puente, `ms` milisegundos. */
  glow(list: { string: number; fret: number; color: string }[], ms: number, quiet: boolean) {
    this.drop(this.halo); this.lines = []; this.comet = null; const sx = this.at.sx(), end = performance.now() + Math.max(160, Math.min(4000, ms)); let mid: THREE.Vector3 | null = null;
    for (const n of list) {
      if (n.string < 1 || n.string > this.at.strings()) continue; const x = this.at.fretX(n.fret), s = n.string - 1, L = this.at.L(), z = this.at.zAt(s, Math.max(0, x)), z1 = this.at.zAt(s, L), a = new THREE.Vector3(sx * Math.max(0, x), 0.075, z), b = new THREE.Vector3(sx * L, 0.075, z1), len = a.distanceTo(b);
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: suave(), color: n.color, transparent: true, opacity: n.fret > 0 ? 0.95 : 0.4, depthTest: false, blending: THREE.AdditiveBlending })); dot.renderOrder = 1; dot.scale.setScalar(n.fret > 0 ? 0.62 : 0.3); dot.position.set(sx * x, 0.13, z); this.halo.add(dot);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), new THREE.MeshBasicMaterial({ color: LATON, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); line.position.copy(a).add(b).multiplyScalar(0.5); line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); this.halo.add(line); this.lines.push({ m: line, end, s, b, dot });
      if (n.fret > 0) mid = mid ?? new THREE.Vector3(sx * x, 0.16, z);
    }
    // Estela: de donde estaba la mano a donde cae la nota.
    if (mid && this.last && !quiet && list.length === 1) { const d = this.last.distanceTo(mid); if (d > 0.3) { const top = this.last.clone().add(mid).multiplyScalar(0.5); top.y += 0.1 + d * 0.12; const m = new THREE.Mesh(estela(new THREE.QuadraticBezierCurve3(this.last, top, mid)), new THREE.MeshBasicMaterial({ color: 0xffe7bd, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 4; this.halo.add(m); this.comet = { m, t0: performance.now() }; } }
    if (mid) this.last = mid;
  }
  /** La cuerda encendida sigue al dedo: estirada (`dz`) o deslizándose (`x`). */
  bend(s: number, x: number, dz: number) { for (const l of this.lines) if (l.s === s) { const a = new THREE.Vector3(this.at.sx() * x, 0.075, this.at.zAt(s, x) + dz), d = l.b.clone().sub(a), len = d.length(); l.m.position.copy(a).add(l.b).multiplyScalar(0.5); l.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); l.m.scale.y = len / (l.m.geometry as THREE.CylinderGeometry).parameters.height; l.dot.position.set(a.x, 0.13, a.z); } }
  /** Bordes de la zona de la escala que alcanza la mano. */
  frame(z: { a: number; b: number } | null) {
    this.drop(this.zone); if (!z) return; const wire = (f: number) => { const L = this.at.L(), x = f <= 0 ? 0 : L * (1 - 2 ** (-f / 12)), w = this.at.widthAt(x); const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, w * 1.08), new THREE.MeshBasicMaterial({ color: LATON, transparent: true, opacity: 0.9 })); m.position.set(this.at.sx() * x, 0.1, 0); this.zone.add(m); };
    wire(z.a - 1); wire(z.b);
  }

  // ---------- notas que caen en el piano ----------
  static readonly UNIT = 0.95 / 960;
  get raining() { return this.drops.length > 0; }
  fall(l: Cae[] | null) { this.drops = (l ?? []).slice().sort((a, b) => a.t - b.t); this.from = 0; this.to = -1; this.rain.clear(); for (const m of this.mats) m.dispose(); this.mats = []; this.box?.dispose(); this.box = null; }
  fallAt(tick: number) {
    if (!this.drops.length) return; const U = Extras.UNIT, back = 3840 * 2, fwd = 3840 * 2.5;
    // Se arma una ventana de compases y solo se mueve el grupo; al salirse, se arma la siguiente.
    if (tick < this.from + 100 || tick > this.to - 3840 * 1.2 || this.to < 0) {
      this.rain.clear(); this.from = tick - back; this.to = tick + fwd; this.box ??= new THREE.BoxGeometry(1, 1, 1);
      if (!this.mats.length) { const n = this.dir.clone(); this.clip[0].setFromNormalAndCoplanarPoint(n, this.base); for (const c of [MANO.R, MANO.L]) for (const b of [0, 1]) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(b ? 0.6 : 0.95), toneMapped: false, clippingPlanes: this.clip }); this.mats.push(m); } }
      for (const n of this.drops) { if (n.t + n.d < this.from || n.t > this.to) continue; const len = Math.max(0.1, n.d * U - 0.04), blk = this.at.isBlack(n.midi), w = blk ? 0.13 : 0.2, m = new THREE.Mesh(this.box, this.mats[(n.hand === "L" ? 2 : 0) + (blk ? 1 : 0)]); m.scale.set(w, len, 0.05); m.position.set(this.at.keyX(n.midi), n.t * U + len / 2, blk ? 0.03 : 0); this.rain.add(m);
        const s = new THREE.Mesh(planeGeo(), nameMat(PC[n.midi % 12], this.clip)); s.position.set(m.position.x, n.t * U + 0.11, 0.07); this.rain.add(s); }
      this.rain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.dir);
    }
    this.rain.position.copy(this.base).addScaledVector(this.dir, -tick * U);
  }
  get rainDir() { return this.dir; }
  /** Avanza lo que se apaga solo. true = falta por dibujar. */
  step(): boolean {
    const now = performance.now(); let on = false; for (const l of this.lines) { const k = (l.end - now) / 260, m = l.m.material as THREE.MeshBasicMaterial; m.opacity = 0.85 * Math.max(0, Math.min(1, k)); l.m.visible = m.opacity > 0.01; if (k > 0) on = true; }
    if (this.comet) { const k = (now - this.comet.t0) / 420, m = this.comet.m.material as THREE.MeshBasicMaterial; m.opacity = 0.6 * Math.max(0, 1 - k); this.comet.m.visible = k < 1; if (k < 1) on = true; } return on;
  }
  /** Cuándo se apaga la última cuerda, para dejar de dibujar mientras tanto. */ get until() { return this.lines.reduce((a, l) => Math.max(a, l.end), 0); }
}
/** Cinta que nace en punta y termina ancha. */
function estela(c: THREE.Curve<THREE.Vector3>) { const N = 22, p: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) { const q = c.getPoint(i / N), t = c.getTangent(i / N), n = new THREE.Vector3(-t.z, 0, t.x).normalize().multiplyScalar(0.015 + 0.13 * (i / N) ** 1.5); p.push(q.x + n.x, q.y, q.z + n.z, q.x - n.x, q.y, q.z - n.z); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex([...ix, ...ix.slice().reverse()]); return g; }
let pg: THREE.PlaneGeometry | null = null; const planeGeo = () => (pg ??= new THREE.PlaneGeometry(0.2, 0.2));
const names = new Map<string, THREE.MeshBasicMaterial>(); const nameMat = (t: string, clip: THREE.Plane[]) => { const m = names.get(t) ?? new THREE.MeshBasicMaterial({ map: plain(t), transparent: true, toneMapped: false, depthWrite: false }); names.set(t, m); m.clippingPlanes = clip; return m; };
