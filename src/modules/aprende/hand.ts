// Mano animada, estilizada a propósito: cada dedo es UN tubo liso que se adelgaza hacia la yema (sin uniones,
// sin uñas, sin bolas en las articulaciones), el dorso es una pieza suave y sale un antebrazo, para que se lea
// como una mano de maniquí y no como un esqueleto. Piel mate de un solo tono, con un poco de brillo de tela
// (sheen) para dar volumen sin parecer plástico. Los dedos siguen una curva suave nudillo → yema y se acomodan
// poco a poco (interpolación por cuadro) hacia su nota.
import * as THREE from "three";

const RADIAL = 14, ALONG = 20;

/** Tubo que se adelgaza a lo largo de una curva; se rehace en cada cuadro sin crear objetos nuevos. */
class TaperTube {
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private cap0: THREE.Mesh;
  private cap1: THREE.Mesh;
  private p = new THREE.Vector3();
  constructor(parent: THREE.Object3D, mat: THREE.Material, private r0: number, private r1: number, private flat = 0.86) {
    this.pos = new Float32Array((ALONG + 1) * (RADIAL + 1) * 3);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    const idx: number[] = [];
    for (let i = 0; i < ALONG; i++) for (let j = 0; j < RADIAL; j++) {
      const a = i * (RADIAL + 1) + j, b = a + RADIAL + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    this.geo.setIndex(idx);
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    // Tapas redondas en los dos extremos: la yema y la base quedan cerradas y lisas.
    this.cap0 = new THREE.Mesh(new THREE.SphereGeometry(r0, 18, 12), mat);
    this.cap1 = new THREE.Mesh(new THREE.SphereGeometry(r1, 18, 12), mat);
    this.cap0.scale.set(1, flat, 1); this.cap1.scale.set(1, flat, 1);
    parent.add(mesh, this.cap0, this.cap1);
  }
  update(curve: THREE.Curve<THREE.Vector3>) {
    const fr = curve.computeFrenetFrames(ALONG, false);
    for (let i = 0; i <= ALONG; i++) {
      const t = i / ALONG;
      curve.getPointAt(t, this.p);
      // Grosor: de la base a la yema, con la yema apenas más llena (la almohadilla del dedo).
      const r = this.r0 + (this.r1 - this.r0) * t + Math.max(0, t - 0.8) * (this.r1 * 0.6);
      // Normal estable: el lado "de arriba" del dedo mira hacia +y, así la sección aplanada no se tuerce.
      const T = fr.tangents[i];
      const B = new THREE.Vector3(0, 1, 0).cross(T); if (B.lengthSq() < 1e-6) B.set(1, 0, 0); B.normalize();
      const N = T.clone().cross(B).normalize();
      for (let j = 0; j <= RADIAL; j++) {
        const a = (j / RADIAL) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const k = (i * (RADIAL + 1) + j) * 3;
        this.pos[k] = this.p.x + r * (c * B.x + s * N.x * this.flat);
        this.pos[k + 1] = this.p.y + r * (c * B.y + s * N.y * this.flat);
        this.pos[k + 2] = this.p.z + r * (c * B.z + s * N.z * this.flat);
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    curve.getPointAt(0, this.cap0.position);
    curve.getPointAt(1, this.cap1.position);
  }
}

/** Un dedo: cuatro puntos de control (nudillo, dos articulaciones, yema) con su destino. */
class Finger {
  readonly pts = [0, 1, 2, 3].map(() => new THREE.Vector3());
  readonly to = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private tube: TaperTube;
  private curve = new THREE.CatmullRomCurve3(this.pts, false, "centripetal");
  constructor(parent: THREE.Object3D, mat: THREE.Material, r: number) { this.tube = new TaperTube(parent, mat, r, r * 0.8); }
  /** Nudillo en `k`, yema en `tip`; `lift`: cuánto se arquea; `flat`: dedo estirado (cejilla). */
  aim(k: THREE.Vector3, tip: THREE.Vector3, lift: number, flat = false) {
    const d = tip.clone().sub(k);
    this.to[0].copy(k);
    this.to[1].copy(k).addScaledVector(d, flat ? 0.34 : 0.4).add(new THREE.Vector3(0, lift * (flat ? 0.25 : 1), 0));
    this.to[2].copy(k).addScaledVector(d, flat ? 0.68 : 0.78).add(new THREE.Vector3(0, lift * (flat ? 0.15 : 0.62), 0));
    this.to[3].copy(tip);
  }
  step(a: number) { for (let i = 0; i < 4; i++) this.pts[i].lerp(this.to[i], a); this.tube.update(this.curve); }
  snap() { for (let i = 0; i < 4; i++) this.pts[i].copy(this.to[i]); this.tube.update(this.curve); }
}

const skin = () => new THREE.MeshPhysicalMaterial({
  color: 0xc68662, roughness: 0.68, metalness: 0, sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffd2bd),
});

/** Dorso liso (elipsoide aplanado) con el antebrazo que sale hacia quien toca. */
class Back {
  readonly at = new THREE.Vector3(); readonly to = new THREE.Vector3();
  readonly dir = new THREE.Vector3(0, 0, 1);
  width = 1; widthTo = 1;
  private palm: THREE.Mesh;
  private arm: TaperTube;
  private armCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
  /** Fila de nudillos: un tubo que los une, para que los dedos nazcan de la mano y no del aire. */
  readonly kn: THREE.Vector3[]; readonly knTo: THREE.Vector3[];
  private knTube: TaperTube;
  private knCurve: THREE.CatmullRomCurve3;
  constructor(parent: THREE.Object3D, mat: THREE.Material, private depth: number, private thick: number, nKn: number, knR: number) {
    this.palm = new THREE.Mesh(new THREE.SphereGeometry(0.5, 36, 24), mat);
    parent.add(this.palm);
    this.arm = new TaperTube(parent, mat, thick * 0.62, thick * 0.78, 0.8);
    this.kn = Array.from({ length: nKn }, () => new THREE.Vector3());
    this.knTo = Array.from({ length: nKn }, () => new THREE.Vector3());
    this.knCurve = new THREE.CatmullRomCurve3(this.kn, false, "centripetal");
    this.knTube = new TaperTube(parent, mat, knR, knR, 0.75);
  }
  step(a: number) {
    this.at.lerp(this.to, a);
    this.width += (this.widthTo - this.width) * a;
    this.kn.forEach((v, i) => v.lerp(this.knTo[i], a));
    this.knTube.update(this.knCurve);
    this.palm.position.copy(this.at);
    this.palm.scale.set(this.width, this.thick, this.depth);
    const [p0, p1, p2] = this.armCurve.points;
    p0.copy(this.at).addScaledVector(this.dir, this.depth * 0.25);
    p1.copy(this.at).addScaledVector(this.dir, this.depth * 0.95).add(new THREE.Vector3(0, -0.06, 0));
    p2.copy(this.at).addScaledVector(this.dir, this.depth * 2.4).add(new THREE.Vector3(0, -0.4, 0));
    this.arm.update(this.armCurve);
  }
  snapTo() { this.at.copy(this.to); this.width = this.widthTo; this.kn.forEach((v, i) => v.copy(this.knTo[i])); this.step(1); }
}

/** Mano izquierda sobre el mástil: un dedo por traste desde el índice; pulgar detrás del mástil. */
export class FretHand {
  readonly group = new THREE.Group();
  private fingers: Finger[];
  private thumb: Finger;
  private back: Back;
  private moving = 0;
  constructor() {
    const m = skin();
    // Índice, medio, anular, meñique (el medio es el más grueso, el meñique el más fino).
    this.fingers = [0.112, 0.118, 0.11, 0.095].map((r) => new Finger(this.group, m, r));
    this.thumb = new Finger(this.group, m, 0.13);
    this.back = new Back(this.group, m, 0.95, 0.34, 4, 0.13);
  }
  /**
   * `fretX(f)`: posición del traste; `zOf(s, x)`: posición de la cuerda; `side`: signo de z del lado agudo
   * (de ahí vienen los dedos); `halfW`: medio ancho del mástil; `pos`: traste del índice; `press`: dedo → cuerda
   * y traste que pisa; `barre`: cuerdas que pisa el índice en cejilla.
   */
  set(o: { fretX: (f: number) => number; zOf: (s: number, x: number) => number; side: number; halfW: (x: number) => number; pos: number; press: Map<number, { s: number; f: number }>; barre: number[]; strings: number }, snap = false) {
    const xs = [0, 1, 2, 3].map((k) => (o.fretX(Math.max(1, o.pos + k) - 1) + o.fretX(Math.max(1, o.pos + k))) / 2);
    const xc = (xs[0] + xs[3]) / 2, hw = o.halfW(xc);
    // Nudillos en fila, un poco por fuera del borde agudo y por encima del mástil; la mano se abre lo justo
    // para que cada dedo quede frente a su traste (como una mano real: los dedos casi paralelos).
    const knY = 0.46, knZ = o.side * (hw + 0.2);
    const span = Math.min(0.25, Math.max(0.2, Math.abs(xs[3] - xs[0]) / 3 * 0.6));
    const kns = [0, 1, 2, 3].map((k) => new THREE.Vector3(xc + (k - 1.5) * span, knY - (k === 3 ? 0.05 : 0), knZ + o.side * (k === 3 ? 0.06 : k === 0 ? 0.02 : 0)));
    kns.forEach((v, k) => this.back.knTo[k].copy(v));
    this.back.dir.set(0, -0.3, o.side).normalize();
    this.back.to.set(xc, knY - 0.05, knZ + o.side * 0.45);
    this.back.widthTo = span * 3 + 0.34;
    this.fingers.forEach((fg, k) => {
      const kn = kns[k];
      const p = o.press.get(k + 1);
      if (k === 0 && o.barre.length > 1) {
        const x = xs[0];
        const far = o.barre.reduce((a, s) => (o.zOf(s, x) * o.side < o.zOf(a, x) * o.side ? s : a), o.barre[0]);
        fg.aim(kn, new THREE.Vector3(x, 0.13, o.zOf(far, x) - o.side * 0.08), 0.08, true);
      } else if (p) {
        // La yema pisa justo detrás del traste, sobre la cuerda.
        const fx = o.fretX(p.f) - Math.min(0.12, (o.fretX(p.f) - o.fretX(p.f - 1)) * 0.25);
        fg.aim(kn, new THREE.Vector3(fx, 0.14, o.zOf(p.s, fx)), 0.38);
      } else {
        // Dedo libre: relajado y curvado, la yema flota sobre las primeras cuerdas, frente a su traste.
        const fx = kn.x + (xs[k] - kn.x) * 0.6;
        fg.aim(kn, new THREE.Vector3(fx, 0.34, o.side * hw * 0.55), 0.22);
      }
      if (snap) fg.snap();
    });
    // Pulgar: sale de la base del dorso y descansa detrás del mástil (bajo el lado grave).
    const tk = new THREE.Vector3(xc - 0.3, knY - 0.35, o.side * (hw + 0.4));
    this.thumb.aim(tk, new THREE.Vector3(xs[1] - 0.05, -0.32, -o.side * hw * 0.25), -0.12);
    if (snap) { this.thumb.snap(); this.back.snapTo(); }
    this.moving = 1;
  }
  step(): boolean {
    if (this.moving <= 0) return false;
    const a = 0.26;
    this.back.step(a);
    for (const f of this.fingers) f.step(a);
    this.thumb.step(a);
    this.moving -= 0.04;
    return true;
  }
}

/** Una mano de piano: cinco dedos desde el dorso; los que tocan bajan a su tecla. */
export class KeyHand {
  readonly group = new THREE.Group();
  private fingers: Finger[];
  private back: Back;
  private moving = 0;
  constructor(private right: boolean) {
    const m = skin();
    this.fingers = [0.1, 0.085, 0.09, 0.083, 0.07].map((r) => new Finger(this.group, m, r));
    this.back = new Back(this.group, m, 0.85, 0.3, 4, 0.1);
  }
  set(o: { anchor: number; keyW: number; press: Map<number, number>; xOf: (m: number) => number; isBlack: (m: number) => boolean }, snap = false) {
    const dir = this.right ? 1 : -1, W = o.keyW;
    const xs = [0, 1, 2, 3, 4].map((k) => o.anchor + dir * k * W * 1.05);
    const xc = (xs[1] + xs[4]) / 2;
    const kns = [1, 2, 3, 4].map((k) => new THREE.Vector3(xc + dir * (k - 2.5) * W * 0.92, 0.66 - (k === 4 ? 0.04 : 0), 1.12 + (k === 4 ? 0.06 : 0)));
    kns.forEach((v, i) => this.back.knTo[i].copy(v));
    this.back.dir.set(0, -0.2, 1).normalize();
    this.back.to.set(xc, 0.66, 1.5);
    this.back.widthTo = Math.abs(xs[4] - xs[1]) + 0.36;
    this.fingers.forEach((fg, k) => {
      // El pulgar sale del costado del dorso, más atrás y más bajo; los demás, de la fila de nudillos.
      const kn = k === 0 ? new THREE.Vector3(xc - dir * (this.back.widthTo * 0.45), 0.56, 1.5) : kns[k - 1];
      const m = o.press.get(k + 1);
      if (m != null) {
        const black = o.isBlack(m);
        fg.aim(kn, new THREE.Vector3(o.xOf(m), black ? 0.32 : 0.12, black ? -0.15 : 0.3), k === 0 ? 0.08 : 0.3);
      } else fg.aim(kn, new THREE.Vector3(xs[k], 0.32, k === 0 ? 0.9 : 0.5), k === 0 ? 0.05 : 0.2);
      if (snap) fg.snap();
    });
    if (snap) this.back.snapTo();
    this.moving = 1;
  }
  step(): boolean {
    if (this.moving <= 0) return false;
    this.back.step(0.3);
    for (const f of this.fingers) f.step(0.3);
    this.moving -= 0.04;
    return true;
  }
}
