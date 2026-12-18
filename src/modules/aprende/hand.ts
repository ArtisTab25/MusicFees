// Mano animada: dedos de tres falanges hechos de cápsulas que se mueven hacia cada nota. No es un modelo
// descargado: cada dedo es una cadena que va del nudillo a la yema, doblada en arco, y se acomoda poco a poco
// (interpolación por cuadro) para que el cambio de posición se vea.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();

/** Un dedo: puntos nudillo → falange 1 → falange 2 → yema, y sus cápsulas. */
class Finger {
  readonly pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  readonly to = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private segs: THREE.Mesh[] = [];
  private joints: THREE.Mesh[] = [];
  private tip: THREE.Mesh;
  constructor(parent: THREE.Group, mat: THREE.Material, private r: number, nail: THREE.Material) {
    // Falanges: cilindros (de radio menor hacia la yema) unidos por articulaciones esféricas.
    for (let i = 0; i < 3; i++) {
      const r0 = r * (1 - i * 0.1), r1 = r * (1 - (i + 1) * 0.1);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 14, 1, true), mat);
      parent.add(m); this.segs.push(m);
    }
    for (let i = 0; i < 4; i++) {
      const j = new THREE.Mesh(new THREE.SphereGeometry(r * (1 - i * 0.1), 14, 10), mat);
      parent.add(j); this.joints.push(j);
    }
    this.tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 10, 8), nail);
    this.tip.scale.set(1, 0.45, 1);
    parent.add(this.tip);
  }
  /** Coloca el dedo con el nudillo en `k`, la yema en `tip` y un arco de altura `lift` (más alto = más doblado). */
  aim(k: THREE.Vector3, tip: THREE.Vector3, lift: number, flat = false) {
    const d = tip.clone().sub(k);
    this.to[0].copy(k);
    this.to[1].copy(k).addScaledVector(d, flat ? 0.34 : 0.4).add(new THREE.Vector3(0, flat ? lift * 0.25 : lift, 0));
    this.to[2].copy(k).addScaledVector(d, flat ? 0.68 : 0.78).add(new THREE.Vector3(0, flat ? lift * 0.15 : lift * 0.55, 0));
    this.to[3].copy(tip);
  }
  step(a: number) {
    for (let i = 0; i < 4; i++) this.pts[i].lerp(this.to[i], a);
    for (let i = 0; i < 3; i++) {
      const p = this.pts[i], q = this.pts[i + 1], m = this.segs[i];
      m.position.copy(p).add(q).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, tmp.copy(q).sub(p).normalize());
      m.scale.set(1, Math.max(0.001, p.distanceTo(q)), 1);
    }
    for (let i = 0; i < 4; i++) this.joints[i].position.copy(this.pts[i]);
    // Uña: sobre la yema, del lado de arriba.
    this.tip.position.copy(this.pts[3]).add(new THREE.Vector3(0, this.r * 0.55, 0));
  }
  snap() { for (let i = 0; i < 4; i++) this.pts[i].copy(this.to[i]); this.step(1); }
}

const skin = () => new THREE.MeshPhysicalMaterial({ color: 0xd9a582, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xffd2c0), transparent: true, opacity: 0.88 });
const nailMat = () => new THREE.MeshPhysicalMaterial({ color: 0xf1c6b4, roughness: 0.25, clearcoat: 0.8, transparent: true, opacity: 0.9 });

/** Mano izquierda sobre el mástil: índice a meñique sobre los trastes de la posición, pulgar detrás. */
export class FretHand {
  readonly group = new THREE.Group();
  private fingers: Finger[];
  private thumb: Finger;
  private palm: THREE.Mesh;
  private palmTo = new THREE.Vector3();
  private palmW = 1;
  private moving = 0;
  constructor() {
    const m = skin(), n = nailMat();
    this.fingers = [0, 1, 2, 3].map((i) => new Finger(this.group, m, i === 3 ? 0.1 : 0.118, n));
    this.thumb = new Finger(this.group, m, 0.13, n);
    // Dorso de la mano: caja redondeada que une los nudillos con la muñeca.
    this.palm = new THREE.Mesh(new RoundedBoxGeometry(1, 0.34, 1.15, 4, 0.16), m);
    this.group.add(this.palm);
  }
  /**
   * `fretX(f)`: posición del traste; `zOf(s, x)`: posición de la cuerda; `side`: signo de z del lado agudo
   * (de ahí vienen los dedos); `halfW`: medio ancho del mástil; `pos`: traste del índice; `press`: dedo → cuerda
   * y traste que pisa; `barre`: cuerdas que pisa el índice en cejilla.
   */
  set(o: { fretX: (f: number) => number; zOf: (s: number, x: number) => number; side: number; halfW: (x: number) => number; pos: number; press: Map<number, { s: number; f: number }>; barre: number[]; strings: number }, snap = false) {
    const xs = [0, 1, 2, 3].map((k) => o.fretX(Math.max(1, o.pos + k)));
    const xc = (xs[0] + xs[3]) / 2, hw = o.halfW(xc);
    // Dorso: del lado agudo, junto a los nudillos, con el ancho de la posición.
    const knY = 0.55, knZ = o.side * (hw + 0.36);
    this.palmTo.set(xc, knY - 0.04, knZ + o.side * 0.6);
    this.palmW = Math.max(0.9, Math.abs(xs[3] - xs[0]) + 0.45);
    this.fingers.forEach((fg, k) => {
      const x = xs[k], kn = new THREE.Vector3(x + (k - 1.5) * 0.06, knY, knZ);
      const p = o.press.get(k + 1);
      if (k === 0 && o.barre.length > 1) {
        // Cejilla: el índice acostado sobre todas las cuerdas que pisa.
        // La yema llega a la cuerda más lejana del lado de donde vienen los dedos.
        const far = o.barre.reduce((a, s) => (o.zOf(s, x) * o.side < o.zOf(a, x) * o.side ? s : a), o.barre[0]);
        fg.aim(kn, new THREE.Vector3(x, 0.1, o.zOf(far, x) - o.side * 0.08), 0.12, true);
      } else if (p) {
        fg.aim(kn, new THREE.Vector3(o.fretX(p.f), 0.1, o.zOf(p.s, o.fretX(p.f))), 0.5);
      } else {
        // Dedo libre: levantado, listo sobre su traste del lado agudo.
        fg.aim(kn, new THREE.Vector3(x, 0.5, o.side * (hw * 0.35)), 0.25);
      }
      if (snap) fg.snap();
    });
    // Pulgar detrás del mástil, a la altura del medio.
    const tk = new THREE.Vector3(xc - 0.3, 0.2, o.side * (hw + 0.7));
    this.thumb.aim(tk, new THREE.Vector3(xs[1], -0.32, -o.side * (hw * 0.6)), -0.1);
    if (snap) { this.thumb.snap(); this.palm.position.copy(this.palmTo); this.palm.scale.x = this.palmW; }
    this.moving = 1;
  }
  /** Avanza la animación; devuelve true mientras algo se mueve. */
  step(): boolean {
    if (this.moving <= 0) return false;
    const a = 0.28;
    this.palm.position.lerp(this.palmTo, a);
    this.palm.scale.x += (this.palmW - this.palm.scale.x) * a;
    for (const f of this.fingers) f.step(a);
    this.thumb.step(a);
    this.moving -= 0.04;
    return true;
  }
}

/** Una mano de piano: cinco dedos colgando del dorso; los que tocan bajan a su tecla. */
export class KeyHand {
  readonly group = new THREE.Group();
  private fingers: Finger[];
  private palm: THREE.Mesh;
  private palmTo = new THREE.Vector3();
  private moving = 0;
  constructor(private right: boolean) {
    const m = skin(), n = nailMat();
    this.fingers = [0, 1, 2, 3, 4].map((i) => new Finger(this.group, m, i === 0 ? 0.085 : i === 4 ? 0.066 : 0.075, n));
    this.palm = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.3, 0.9, 4, 0.14), m);
    this.group.add(this.palm);
  }
  /** `xOf(midi)` y `isBlack(midi)` del teclado; `anchor`: x del pulgar; `press`: dedo (1–5) → tecla. */
  set(o: { anchor: number; keyW: number; press: Map<number, number>; xOf: (m: number) => number; isBlack: (m: number) => boolean }, snap = false) {
    const dir = this.right ? 1 : -1, W = o.keyW;
    const xs = [0, 1, 2, 3, 4].map((k) => o.anchor + dir * k * W * 1.05);
    const xc = (xs[0] + xs[4]) / 2;
    this.palmTo.set(xc, 0.88, 1.32);
    this.fingers.forEach((fg, k) => {
      const kn = new THREE.Vector3(xs[k], k === 0 ? 0.72 : 0.85, k === 0 ? 1.15 : 0.9);
      const m = o.press.get(k + 1);
      if (m != null) {
        const black = o.isBlack(m);
        fg.aim(kn, new THREE.Vector3(o.xOf(m), black ? 0.27 : 0.08, black ? -0.25 : 0.2), 0.35);
      } else fg.aim(kn, new THREE.Vector3(xs[k], 0.38, k === 0 ? 0.55 : 0.3), 0.2);
      if (snap) fg.snap();
    });
    if (snap) this.palm.position.copy(this.palmTo);
    this.moving = 1;
  }
  step(): boolean {
    if (this.moving <= 0) return false;
    this.palm.position.lerp(this.palmTo, 0.3);
    for (const f of this.fingers) f.step(0.3);
    this.moving -= 0.04;
    return true;
  }
}
