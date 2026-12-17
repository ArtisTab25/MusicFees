// Instrumentos en 3D hechos con código (Three.js): mástil de guitarra o bajo según la afinación de la pista,
// y teclado de 88 teclas. No se descarga ningún modelo; todo sale de la escala, los trastes y las cuerdas.
import * as THREE from "three";

export const FINGER_COLORS = ["#9aa0a6", "#2f80ed", "#27ae60", "#f2994a", "#eb5757", "#9b51e0"]; // 0 al aire, 1–4 (5 en piano)
export type View = "tab" | "player" | "close";

interface Hit { kind: "fret"; string: number; fret: number; finger: number; barre?: boolean; next?: boolean; tech?: string; bend?: number }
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

/** Escena con su cámara y su bucle de dibujo (solo dibuja mientras algo se mueve). */
export class Stage3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 300);
  private group = new THREE.Group();
  private marks = new THREE.Group();
  private raf = 0;
  private until = 0;
  private camTo = new THREE.Vector3(); private lookTo = new THREE.Vector3(); private look = new THREE.Vector3();
  private ro: ResizeObserver;
  private strings: { mesh: THREE.Mesh; amp: number; phase: number; base: THREE.Vector3 }[] = [];
  private keys = new Map<number, { mesh: THREE.Mesh; black: boolean; down: number }>();
  private model: "fret" | "keys" | "drums" | null = null;
  private tuning: number[] = []; // grave → aguda, MIDI
  private frets = 22; private L = 12; private lefty = false; private view: View = "tab";
  private widthAt = (_x: number) => 1;
  private focusX = 0;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setClearColor(0x1b1c22);
    host.append(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 10, 8); this.scene.add(sun);
    this.scene.add(this.group, this.marks);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
  private resize() {
    const w = Math.max(50, this.host.clientWidth), h = Math.max(50, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%"; this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.placeCamera(true);
  }
  /** Dibuja durante `ms` (las cuerdas vibran, la cámara se acomoda); luego se detiene solo. */
  kick(ms = 600) {
    this.until = Math.max(this.until, performance.now() + ms);
    if (this.raf) return;
    let last = 0;
    const loop = (t: number) => {
      this.raf = 0;
      // Tope de 30 cuadros por segundo en teléfono para cuidar la batería.
      if (t - last >= (innerWidth < 900 ? 32 : 15)) { last = t; this.frame(t); }
      if (performance.now() < this.until) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  private frame(t: number) {
    this.camera.position.lerp(this.camTo, 0.18);
    this.look.lerp(this.lookTo, 0.18);
    this.camera.lookAt(this.look);
    for (const s of this.strings) {
      if (s.amp < 0.001) { s.mesh.position.copy(s.base); continue; }
      s.amp *= 0.9;
      s.mesh.position.set(s.base.x, s.base.y + Math.sin(t / 9 + s.phase) * s.amp, s.base.z + Math.cos(t / 11 + s.phase) * s.amp * 0.6);
    }
    for (const k of this.keys.values()) k.mesh.position.y += ((k.down ? -0.12 : 0) + (k.black ? 0.18 : 0) - k.mesh.position.y) * 0.4;
    this.renderer.render(this.scene, this.camera);
  }
  private clear() {
    this.group.clear(); this.marks.clear(); this.strings = []; this.keys.clear();
  }

  // ---------- guitarra y bajo ----------
  /** `tuning`: alturas MIDI de las cuerdas al aire, de la más grave a la más aguda. */
  buildFretboard(tuning: number[], frets: number, lefty: boolean) {
    this.clear(); this.model = "fret"; this.tuning = tuning; this.frets = frets; this.lefty = lefty;
    const bass = tuning[0] < 38, n = tuning.length, L = (this.L = bass ? 15 : 12);
    const fx = (f: number) => L * (1 - Math.pow(2, -f / 12)); // posición del traste f desde la cejuela
    const w0 = 0.22 * n + (bass ? 0.25 : 0.1), w1 = w0 * 1.28, end = fx(frets) + 0.4;
    this.widthAt = (x) => w0 + (w1 - w0) * (x / end);
    const wood = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.8 });
    // Diapasón: un trapecio (más ancho hacia el cuerpo).
    const shape = new THREE.Shape([new THREE.Vector2(0, -w0 / 2), new THREE.Vector2(end, -w1 / 2), new THREE.Vector2(end, w1 / 2), new THREE.Vector2(0, w0 / 2)]);
    const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), wood);
    board.rotation.x = -Math.PI / 2; board.position.y = -0.12;
    this.group.add(board);
    // Cuerpo (solo el arranque, para ubicarse) y clavijero.
    const body = new THREE.Mesh(new THREE.CylinderGeometry(w1 * 1.7, w1 * 1.8, 0.5, 48), new THREE.MeshStandardMaterial({ color: bass ? 0x22252b : 0x9b5a2a, roughness: 0.55 }));
    body.position.set(end + w1 * 1.5, -0.4, 0);
    this.group.add(body);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(w1 * 0.55, w1 * 0.55, 0.02, 40), new THREE.MeshBasicMaterial({ color: 0x0c0c0c }));
    if (!bass) { hole.position.set(end + w1 * 1.1, -0.14, 0); this.group.add(hole); }
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, w0 * 1.15), new THREE.MeshStandardMaterial({ color: 0x2a1a10 }));
    head.position.set(-0.95, -0.12, 0); this.group.add(head);
    const nut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, w0), new THREE.MeshStandardMaterial({ color: 0xf2efe6 }));
    nut.position.set(0, 0.02, 0); this.group.add(nut);
    // Trastes y marcas.
    const metal = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 0.8, roughness: 0.3 });
    for (let f = 1; f <= frets; f++) {
      const x = fx(f), w = this.widthAt(x);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, w), metal); fr.position.set(x, 0.0, 0); this.group.add(fr);
    }
    const dot = new THREE.MeshStandardMaterial({ color: 0xe8e2d0 });
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
      if (f > frets) continue;
      const x = (fx(f - 1) + fx(f)) / 2, w = this.widthAt(x);
      for (const z of f % 12 === 0 ? [-w / 4, w / 4] : [0]) {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 20), dot); d.position.set(x, 0.005, z); this.group.add(d);
      }
      // Número de traste debajo del mástil, como guía.
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(String(f), "#1b1c22", "#cfd3d8"), depthTest: false }));
      // Debajo del mástil en pantalla.
      sp.scale.setScalar(0.32); sp.position.set(x, 0.02, this.widthAt(x) / 2 + 0.28);
      this.group.add(sp);
    }
    // Cuerdas: más gruesas las graves.
    for (let s = 0; s < n; s++) {
      const r = 0.012 + (n - 1 - s) * (bass ? 0.006 : 0.0035);
      const geo = new THREE.CylinderGeometry(r, r, end + 0.8, 8); geo.rotateZ(Math.PI / 2); geo.translate((end + 0.8) / 2 - 0.4, 0, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: s < 3 && !bass ? 0xc9a46a : 0xd9dde2, metalness: 0.7, roughness: 0.35, emissive: 0x000000 }));
      // La cuerda va de la cejuela al cuerpo; se tuerce un poco para seguir el ensanche del mástil.
      const zNut = this.zAt(s, 0), zEnd = this.zAt(s, end);
      mesh.rotation.y = -Math.atan2(zEnd - zNut, end);
      mesh.position.set(0, 0.06, zNut);
      this.group.add(mesh);
      this.strings.push({ mesh, amp: 0, phase: s * 1.3, base: mesh.position.clone() });
    }
    this.group.scale.x = lefty ? -1 : 1;
    this.placeCamera(true);
    this.kick(800);
  }
  /** Posición transversal de la cuerda `s` (0 = la más grave) a la distancia x de la cejuela. */
  private zAt(s: number, x: number) {
    const n = this.tuning.length, w = this.widthAt(x) * 0.86;
    // La cámara mira desde el frente (z positivo = abajo en pantalla). Vista de tablatura: la cuerda aguda
    // arriba, como se lee la tab; vista del músico: la grave arriba, como la ve quien toca.
    const k = s / (n - 1) - 0.5;
    return (this.view === "player" ? k : -k) * w;
  }
  private fretX(f: number) { const fx = (k: number) => this.L * (1 - Math.pow(2, -k / 12)); return f <= 0 ? -0.18 : fx(f) - (fx(f) - fx(f - 1)) * 0.38; }

  /** Marca las notas que suenan (y, transparentes, las que siguen). `string` 1 = la más grave (como alphaTab). */
  showFrets(hits: Hit[]) {
    if (this.model !== "fret") return;
    this.marks.clear();
    const xs: number[] = [];
    for (const h of hits) {
      const s = h.string - 1, x = this.fretX(h.fret);
      if (s < 0 || s >= this.tuning.length) continue;
      const color = FINGER_COLORS[Math.min(5, h.finger)];
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(h.fret <= 0 ? "0" : String(h.finger), color), transparent: true, opacity: h.next ? 0.32 : 1, depthTest: false }));
      sp.scale.setScalar(h.next ? 0.3 : 0.42);
      // Bend: el punto se corre sobre el diapasón tanto como se estira la cuerda.
      const bendZ = h.bend ? Math.min(1, h.bend) * this.widthAt(Math.max(0, x)) / Math.max(2, this.tuning.length - 1) * (this.view === "player" ? 1 : -1) : 0;
      sp.position.set(x, 0.14, this.zAt(s, Math.max(0, x)) + bendZ);
      if (this.lefty) sp.position.x *= -1;
      this.marks.add(sp);
      if (h.tech && !h.next) {
        const tt = tagTex(h.tech), tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: tt, depthTest: false }));
        tg.scale.set(0.25 * (tt.image as HTMLCanvasElement).width / 80, 0.25, 1);
        tg.position.set(sp.position.x, 0.2, sp.position.z - 0.32);
        this.marks.add(tg);
      }
      if (!h.next) {
        if (h.fret > 0) xs.push(x);
        const st = this.strings[s];
        if (st) { st.amp = 0.035; (st.mesh.material as THREE.MeshStandardMaterial).emissive.set(color); setTimeout(() => (st.mesh.material as THREE.MeshStandardMaterial).emissive.set(0x000000), 260); }
      }
    }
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
    this.placeCamera();
    this.kick(700);
  }
  /** Flecha de rasgueo (abajo o arriba) junto a la boca del cuerpo. */
  strum(down: boolean) {
    if (this.model !== "fret") return;
    const end = this.L * (1 - Math.pow(2, -this.frets / 12)) + 0.4, w = this.widthAt(end);
    const dir = new THREE.Vector3(0, 0, (down ? 1 : -1) * (this.view === "player" ? -1 : 1));
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3((this.lefty ? -1 : 1) * (end + 0.9), 0.25, -dir.z * w * 0.7), w * 1.4, 0xffd23f, 0.35, 0.25);
    this.marks.add(arrow);
  }

  // ---------- batería ----------
  private pieces = new Map<string, { mesh: THREE.Mesh; base: number; color: number }>();
  buildDrums() {
    this.clear(); this.model = "drums"; this.pieces.clear();
    const add = (id: string, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0) => {
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: id.match(/hat|crash|ride/) ? 0.7 : 0.1, roughness: 0.45, emissive: 0x000000 }));
      mesh.position.set(x, y, z); mesh.rotation.x = rx;
      this.group.add(mesh); this.pieces.set(id, { mesh, base: y, color });
      const tx = tagTex(DRUM_NAMES[id]), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false })); sp.scale.set(0.45 * (tx.image as HTMLCanvasElement).width / 80, 0.45, 1); sp.position.set(x, y + 0.6, z + 0.55); this.group.add(sp);
    };
    const drum = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 36);
    add("kick", drum(1.1, 0.9), 0x8c1c13, 0, 1.1, -0.6, Math.PI / 2);
    add("snare", drum(0.65, 0.35), 0xd9d6cf, -1.4, 1.2, 0.7);
    add("tom1", drum(0.5, 0.4), 0x8c1c13, -0.55, 2.2, -0.2);
    add("tom2", drum(0.55, 0.45), 0x8c1c13, 0.6, 2.2, -0.2);
    add("floor", drum(0.75, 0.6), 0x8c1c13, 1.8, 1.1, 0.7);
    add("hihat", drum(0.6, 0.05), 0xc9a44b, -2.6, 1.9, 0.5);
    add("crash", drum(0.9, 0.04), 0xc9a44b, -1.8, 3.0, -0.8);
    add("ride", drum(1.0, 0.04), 0xc9a44b, 2.3, 2.7, -0.6);
    add("perc", drum(0.4, 0.5), 0x6b4a2b, 3.3, 1.3, 1.0);
    this.placeCamera(true);
    this.kick(800);
  }
  /** Ilumina y hace rebotar las piezas que suenan (notas GM de batería). */
  showDrums(midis: number[]) {
    for (const m of midis) {
      const p = this.pieces.get(drumPiece(m));
      if (!p) continue;
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.set(0xffd23f); p.mesh.position.y = p.base - 0.12;
      setTimeout(() => { mat.emissive.set(0x000000); p.mesh.position.y = p.base; this.kick(100); }, 160);
    }
    this.kick(260);
  }

  // ---------- piano ----------
  buildKeys() {
    this.clear(); this.model = "keys";
    const white = [0, 2, 4, 5, 7, 9, 11];
    const W = 0.24, white0 = (m: number) => { let k = 0; for (let x = 21; x < m; x++) if (white.includes(x % 12)) k++; return k; };
    const wm = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.5 }), bm = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.4 });
    for (let m = 21; m <= 108; m++) {
      const isW = white.includes(m % 12), i = white0(m);
      const mesh = isW ? new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.18, 1.45), wm.clone()) : new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.18, 0.9), bm.clone());
      mesh.position.set(isW ? i * W : i * W - W / 2, isW ? 0 : 0.18, isW ? 0 : -0.28);
      this.group.add(mesh);
      this.keys.set(m, { mesh, black: !isW, down: 0 });
    }
    const case_ = new THREE.Mesh(new THREE.BoxGeometry(52 * W + 0.4, 0.3, 0.5), new THREE.MeshStandardMaterial({ color: 0x111215 }));
    case_.position.set(51 * W / 2, 0.15, -0.95); this.group.add(case_);
    this.focusX = this.keyX(60);
    this.placeCamera(true);
    this.kick(800);
  }
  private keyX(m: number) { return this.keys.get(Math.max(21, Math.min(108, m)))?.mesh.position.x ?? 0; }
  showKeys(hits: KeyHit[]) {
    if (this.model !== "keys") return;
    this.marks.clear();
    for (const k of this.keys.values()) { k.down = 0; (k.mesh.material as THREE.MeshStandardMaterial).color.set(k.black ? 0x15161a : 0xf7f5ef); }
    const xs: number[] = [];
    for (const h of hits) {
      const k = this.keys.get(h.midi);
      if (!k) continue;
      const color = h.hand === "R" ? "#2f80ed" : "#27ae60";
      if (!h.next) { k.down = 1; (k.mesh.material as THREE.MeshStandardMaterial).color.set(color); xs.push(k.mesh.position.x); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(String(h.finger), color), transparent: true, opacity: h.next ? 0.35 : 1, depthTest: false }));
      sp.scale.setScalar(h.next ? 0.2 : 0.26);
      sp.position.set(k.mesh.position.x, 0.42, k.black ? -0.55 : 0.45);
      this.marks.add(sp);
    }
    if (xs.length) this.focusX = (Math.min(...xs) + Math.max(...xs)) / 2;
    this.placeCamera();
    this.kick(500);
  }

  // ---------- cámaras ----------
  setView(v: View) {
    const was = this.view; this.view = v;
    // Los números de traste cambian de lado entre la vista de tablatura y la del músico.
    if (this.model === "fret" && (was === "player") !== (v === "player")) this.buildFretboard(this.tuning, this.frets, this.lefty);
    this.placeCamera(); this.kick(900);
  }
  private placeCamera(snap = false) {
    const aspect = this.camera.aspect;
    if (this.model === "drums") {
      // Que quepa el kit completo (unos 8,5 de ancho y 4 de alto).
      const tan = Math.tan((this.camera.fov * Math.PI) / 360), d = Math.max(8.5 / (2 * tan * aspect), 4.6 / (2 * tan)) * 1.08;
      this.camTo.set(0, 1.6 + d * 0.45, d * 0.9); this.lookTo.set(0, 1.6, 0);
      this.camera.up.set(0, 1, 0);
      if (snap) { this.camera.position.copy(this.camTo); this.look.copy(this.lookTo); this.camera.lookAt(this.look); this.kick(60); }
      return;
    }
    if (this.model === "keys") {
      // Teclado: se ven unas dos octavas y media alrededor de la mano (todo el teclado en pantallas anchas).
      const span = Math.min(52 * 0.24, Math.max(3.4, aspect * 2.2));
      const d = span / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * aspect) + 0.6;
      const x = this.view === "tab" && aspect > 2.6 ? 25 * 0.24 : this.focusX;
      this.camTo.set(x, d * 0.85, d * 0.55); this.lookTo.set(x, 0, 0);
    } else if (this.model === "fret") {
      const end = this.L * (1 - Math.pow(2, -this.frets / 12));
      const sx = this.lefty ? -1 : 1;
      if (this.view === "close") {
        // Acercamiento al diapasón que sigue a la mano.
        const x = sx * this.focusX;
        this.camTo.set(x, 4.3, 2.4); this.lookTo.set(x, 0, 0);
      } else {
        // Todo el mástil si la pantalla es ancha; en una angosta (teléfono vertical), un tramo que sigue a la mano.
        const tan = Math.tan((this.camera.fov * Math.PI) / 360), full = end + 1.8;
        const span = Math.min(full, Math.max(3.4, aspect * 3.3));
        const d = span / (2 * tan * Math.max(0.5, aspect)) + 0.3;
        const lo = span / 2 - 0.6, hi = end + 1.2 - span / 2;
        const cx = sx * (span >= full ? end / 2 + 0.3 : Math.max(lo, Math.min(hi, this.focusX + span * 0.15)));
        if (this.view === "player") { this.camTo.set(cx, d * 0.8, d * 0.62); this.lookTo.set(cx, 0, 0); }
        else { this.camTo.set(cx, d, d * 0.22); this.lookTo.set(cx, 0, 0); }
      }
    }
    this.camera.up.set(0, 0, -1);
    if (snap) { this.camera.position.copy(this.camTo); this.look.copy(this.lookTo); this.camera.lookAt(this.look); this.kick(60); }
  }
}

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
