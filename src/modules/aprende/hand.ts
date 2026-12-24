// Manos 3D realistas. El modelo es la mano genérica de WebXR Input Profiles (MIT, © Amazon): una malla de mano
// anatómica con 25 articulaciones (muñeca, metacarpos y falanges). Sus huesos vienen sueltos (WebXR mueve cada
// articulación por separado), así que aquí se arma la cadena de cada dedo y se resuelve su postura con
// cinemática inversa: cada yema va a su tecla o a su cuerda, con las articulaciones dentro de sus límites
// (separación y flexión en el nudillo, flexión de la segunda falange; la tercera sigue a la segunda, como en una
// mano de verdad). Un dedo nunca se estira más de lo que mide: si la nota queda lejos, se queda corto.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import leftUrl from "./hands/left.glb?url";
import rightUrl from "./hands/right.glb?url";

type V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

let loading: Promise<{ left: THREE.Object3D; right: THREE.Object3D }> | null = null;
function loadHands() {
  return (loading ??= (async () => {
    const ld = new GLTFLoader();
    const [l, r] = await Promise.all([ld.loadAsync(leftUrl), ld.loadAsync(rightUrl)]);
    return { left: l.scene, right: r.scene };
  })());
}

// Piel cálida: base miel-rosada, brillo rojizo en los bordes (imita la luz que pasa por la piel) y poco barniz.
/** Transparencia de la mano (1 = opaca), para ver qué pisa. */
const mats = new Set<THREE.Material>(); let clear = 1;
const veil = (m: THREE.Material) => { m.transparent = clear < 1; m.opacity = clear; m.depthWrite = clear === 1; m.needsUpdate = true; };
export function setHandOpacity(v: number) { clear = v; mats.forEach(veil); }
/** Las manos viejas se sueltan al armar otro instrumento. */
export function forgetHands() { mats.clear(); }
const keep = <T extends THREE.Material>(m: T): T => { mats.add(m); veil(m); return m; };
const skin = () => keep(new THREE.MeshPhysicalMaterial({
  color: 0xc98a68, roughness: 0.5, metalness: 0,
  sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xff9e7d),
  clearcoat: 0.1, clearcoatRoughness: 0.6,
}));
const nailMat = () => keep(new THREE.MeshPhysicalMaterial({ color: 0xcf8f82, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, sheen: 0.2, sheenColor: new THREE.Color(0xffffff) }));

/** Tamaño de la mano: 1 adulto; 0.86 mano chica (niños o manos pequeñas). Cambia el alcance de los dedos. */
export let handSize = 1;
export function setHandSize(k: number) { handSize = k; }

/** Un grado de libertad: giro alrededor de `axis` (en el espacio de reposo) en la articulación `joint`. */
interface Dof { joint: number; axis: V3; lo: number; hi: number; nat: number }

const FIN = ["thumb", "index-finger", "middle-finger", "ring-finger", "pinky-finger"] as const;
const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tm = new THREE.Matrix4(), tr = new THREE.Matrix4(), tt = new THREE.Matrix4();

/** Cadena de un dedo: huesos desde el metacarpo hasta la punta, con su postura de reposo. */
class Chain {
  readonly bones: THREE.Object3D[];
  readonly p: V3[]; readonly q: THREE.Quaternion[];
  readonly dofs: Dof[] = [];
  /** La última falange sigue a otra con un factor. */
  readonly couple: { joint: number; axis: V3; from: number; k: number };
  cur: number[]; to: number[];
  private mats: THREE.Matrix4[];
  private out = v3();
  constructor(arm: THREE.Object3D, name: (typeof FIN)[number]) {
    const thumb = name === "thumb";
    const parts = thumb ? ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"] : ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"];
    this.bones = parts.map((s) => arm.getObjectByName(`${name}-${s}`)!);
    this.p = this.bones.map((b) => b.position.clone());
    this.q = this.bones.map((b) => b.quaternion.clone());
    this.mats = this.bones.map(() => new THREE.Matrix4());
    // Eje de flexión: el X local del hueso, con el signo que dobla hacia la palma (−Y local, según WebXR).
    const flex = (j: number) => {
      const ax = v3(1, 0, 0).applyQuaternion(this.q[j]);
      const d = this.p[j + 1].clone().sub(this.p[j]);
      const moved = d.clone().applyAxisAngle(ax, 0.1).sub(d);
      return moved.dot(v3(0, -1, 0).applyQuaternion(this.q[j])) > 0 ? ax : ax.negate();
    };
    const spread = (j: number) => v3(0, 1, 0).applyQuaternion(this.q[j]);
    if (thumb) {
      this.dofs.push({ joint: 0, axis: spread(0), lo: -0.7, hi: 0.7, nat: 0 });
      this.dofs.push({ joint: 0, axis: flex(0), lo: -0.5, hi: 0.9, nat: 0.15 });
      this.dofs.push({ joint: 1, axis: flex(1), lo: -0.25, hi: 1.0, nat: 0.2 });
      this.couple = { joint: 2, axis: flex(2), from: 2, k: 0.85 };
    } else {
      this.dofs.push({ joint: 1, axis: spread(1), lo: -0.3, hi: 0.3, nat: 0 });
      this.dofs.push({ joint: 1, axis: flex(1), lo: -0.3, hi: 1.55, nat: 0.3 });
      this.dofs.push({ joint: 2, axis: flex(2), lo: 0, hi: 1.85, nat: 0.45 });
      this.couple = { joint: 3, axis: flex(3), from: 2, k: 0.7 };
    }
    this.cur = this.dofs.map((d) => d.nat);
    this.to = [...this.cur];
  }
  /** Cinemática directa: la matriz de cada hueso y la punta (espacio del esqueleto). */
  fk(th: number[]): V3 {
    tm.identity();
    for (let b = 0; b < this.bones.length; b++) {
      let rot = false;
      tq.identity();
      for (let i = 0; i < this.dofs.length; i++) {
        const d = this.dofs[i];
        if (d.joint !== b) continue;
        tq.multiply(tq2.setFromAxisAngle(d.axis, th[i])); rot = true;
      }
      if (this.couple.joint === b) { tq.multiply(tq2.setFromAxisAngle(this.couple.axis, th[this.couple.from] * this.couple.k)); rot = true; }
      if (rot) {
        const p = this.p[b];
        tm.multiply(tt.makeTranslation(p.x, p.y, p.z)).multiply(tr.makeRotationFromQuaternion(tq)).multiply(tt.makeTranslation(-p.x, -p.y, -p.z));
      }
      this.mats[b].copy(tm);
    }
    return this.out.copy(this.p[this.p.length - 1]).applyMatrix4(this.mats[this.mats.length - 1]);
  }
  /** Lleva los huesos a la postura actual. */
  apply() {
    this.fk(this.cur);
    for (let b = 0; b < this.bones.length; b++) {
      const bone = this.bones[b], m = this.mats[b];
      bone.position.copy(this.p[b]).applyMatrix4(m);
      bone.quaternion.setFromRotationMatrix(m).multiply(this.q[b]);
    }
  }
  /** Cinemática inversa por descenso de coordenadas: la punta hacia `target`, sin alejarse de una postura natural. */
  solve(target: V3 | null, w = 1, nat?: number[], lam = 2e-5) {
    const nt = nat ?? this.dofs.map((d) => d.nat);
    if (!target) { this.to = [...nt]; return; }
    const th = [...this.to];
    const cost = (x: number[]) => {
      let c = w * this.fk(x).distanceToSquared(target);
      for (let i = 0; i < x.length; i++) c += lam * (x[i] - nt[i]) ** 2;
      return c;
    };
    let best = cost(th);
    for (const step of [0.4, 0.2, 0.1, 0.05, 0.025, 0.012]) {
      for (let pass = 0, improved = true; pass < 8 && improved; pass++) {
        improved = false;
        for (let i = 0; i < th.length; i++) for (const s of [step, -step]) {
          const old = th[i], d = this.dofs[i];
          th[i] = Math.min(d.hi, Math.max(d.lo, old + s));
          const c = cost(th);
          if (c < best) { best = c; improved = true; } else th[i] = old;
        }
      }
    }
    this.to = th;
  }
  step(a: number) {
    let moving = false;
    for (let i = 0; i < this.cur.length; i++) {
      const d = this.to[i] - this.cur[i];
      if (Math.abs(d) > 1e-4) { this.cur[i] += d * a; moving = true; } else this.cur[i] = this.to[i];
    }
    this.apply();
    return moving;
  }
  snap() { this.cur = [...this.to]; this.apply(); }
}

/** Una mano del modelo (izquierda o derecha) con sus cinco cadenas y su marco de reposo. */
/** Qué tanto sube la uña sobre el eje del hueso (radio del dedo en largos de falange distal). */
const NAIL_LIFT = 0.58;
class Rig {
  readonly obj: THREE.Object3D;
  readonly chains: Chain[];
  /** Marco de reposo: dirección de los dedos, normal de la palma y su cruz; centro de los nudillos; lado del pulgar. */
  private F0: V3; private N0: V3; private B0: V3; readonly K0: V3; readonly thumbSide: number;
  readonly pos = v3(); readonly quat = new THREE.Quaternion(); scale = 1;
  readonly posTo = v3(); readonly quatTo = new THREE.Quaternion(); scaleTo = 1;
  constructor(tpl: THREE.Object3D) {
    this.obj = cloneSkinned(tpl);
    const mat = skin();
    this.obj.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) { m.material = mat; m.frustumCulled = false; }
    });
    const arm = this.obj.getObjectByName("Armature") ?? this.obj;
    this.chains = FIN.map((f) => new Chain(arm, f));
    // Uñas: una lámina curva sobre el dorso de la última falange, hija del hueso (se mueve con el dedo).
    const nm = nailMat();
    for (const f of FIN) {
      const dist = arm.getObjectByName(`${f}-phalanx-distal`), tip = arm.getObjectByName(`${f}-tip`);
      if (!dist || !tip) continue;
      const d = tip.position.clone().sub(dist.position).applyQuaternion(dist.quaternion.clone().invert());
      if (dist.children.includes(tip)) d.copy(tip.position);
      const L = d.length(); if (!L) continue;
      const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      g.rotateX(-Math.PI / 2); // cúpula hacia +Y (dorso)
      const nail = new THREE.Mesh(g, nm);
      const w = (f === "thumb" ? 0.78 : f === "pinky-finger" ? 0.56 : 0.66) * L;
      nail.scale.set(w * 0.5, 0.12 * L, 0.46 * L);
      const dir = d.clone().normalize();
      nail.quaternion.setFromUnitVectors(v3(0, 0, 1), dir);
      nail.position.copy(dir.clone().multiplyScalar(L * 0.6)).add(v3(0, 1, 0).multiplyScalar(L * NAIL_LIFT));
      nail.name = `${f}-nail`;
      dist.add(nail);
    }
    const P = (n: string) => arm.getObjectByName(n)!.position.clone();
    const wrist = P("wrist"), mid = P("middle-finger-phalanx-proximal");
    this.K0 = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"].map((f) => P(`${f}-phalanx-proximal`)).reduce((a, b) => a.add(b), v3()).multiplyScalar(0.25);
    this.F0 = mid.clone().sub(wrist).normalize();
    const palm = v3(0, -1, 0).applyQuaternion(arm.getObjectByName("middle-finger-phalanx-proximal")!.quaternion);
    this.N0 = palm.sub(this.F0.clone().multiplyScalar(palm.dot(this.F0))).normalize();
    this.B0 = this.F0.clone().cross(this.N0);
    this.thumbSide = Math.sign(P("thumb-phalanx-proximal").sub(mid).dot(this.B0)) || 1;
  }
  /** Pone la mano: dedos hacia `F`, palma hacia `N`, centro de los nudillos en `K`, escala `s`. */
  place(F: V3, N: V3, K: V3, s: number) {
    const R = new THREE.Matrix4().makeBasis(F, N, F.clone().cross(N)).multiply(new THREE.Matrix4().makeBasis(this.F0, this.N0, this.B0).transpose());
    this.quatTo.setFromRotationMatrix(R);
    this.scaleTo = s;
    this.posTo.copy(K).sub(this.K0.clone().multiplyScalar(s).applyQuaternion(this.quatTo));
  }
  /** Un punto del instrumento, en el espacio del esqueleto con la colocación de destino. */
  local(p: V3) {
    const m = new THREE.Matrix4().compose(this.posTo, this.quatTo, v3(this.scaleTo, this.scaleTo, this.scaleTo));
    return p.clone().applyMatrix4(m.invert());
  }
  private put() { this.obj.position.copy(this.pos); this.obj.quaternion.copy(this.quat); this.obj.scale.setScalar(this.scale); }
  step(a: number) {
    let moving = this.pos.distanceToSquared(this.posTo) > 1e-8 || Math.abs(this.scale - this.scaleTo) > 1e-5 || 1 - Math.abs(this.quat.dot(this.quatTo)) > 1e-7;
    this.pos.lerp(this.posTo, a); this.quat.slerp(this.quatTo, a); this.scale += (this.scaleTo - this.scale) * a;
    this.put();
    for (const c of this.chains) if (c.step(a)) moving = true;
    return moving;
  }
  snap() {
    this.pos.copy(this.posTo); this.quat.copy(this.quatTo); this.scale = this.scaleTo;
    this.put();
    for (const c of this.chains) c.snap();
  }
}

/** Base común: carga el modelo (una vez) y elige la mano izquierda o derecha según el lado del pulgar. */
abstract class HandBase<A> {
  readonly group = new THREE.Group();
  protected rigs: { L: Rig; R: Rig } | null = null;
  protected rig: Rig | null = null;
  private pending: A | null = null;
  private moving = false;
  constructor(private onReady?: () => void) {
    loadHands().then((t) => {
      this.rigs = { L: new Rig(t.left), R: new Rig(t.right) };
      this.rigs.L.obj.visible = this.rigs.R.obj.visible = false;
      this.group.add(this.rigs.L.obj, this.rigs.R.obj);
      if (this.pending) this.set(this.pending, true);
      this.onReady?.();
    }).catch(() => { /* sin manos: el instrumento sigue funcionando */ });
  }
  /** Usa la mano cuyo pulgar queda hacia `thumbDir` con esa orientación; true si cambió de mano. */
  protected pick(F: V3, N: V3, thumbDir: V3) {
    const want = Math.sign(F.clone().cross(N).dot(thumbDir)) || 1;
    const r = this.rigs!.L.thumbSide === want ? this.rigs!.L : this.rigs!.R;
    if (this.rig === r) return false;
    if (this.rig) this.rig.obj.visible = false;
    r.obj.visible = true; this.rig = r;
    return true;
  }
  set(o: A, snap = false) {
    this.pending = o;
    if (!this.rigs) return;
    if (this.pose(o)) snap = true;
    if (snap) this.rig!.snap();
    this.moving = true;
  }
  /** Coloca la mano y resuelve cada dedo; true si cambió de mano (se salta sin animar). */
  protected abstract pose(o: A): boolean;
  step(pace = 1): boolean {
    if (!this.moving || !this.rig) return false;
    this.moving = this.rig.step(0.24 * pace);
    return this.moving;
  }
}

type FretArgs = { fretX: (f: number) => number; zOf: (s: number, x: number) => number; side: number; halfW: (x: number) => number; pos: number; press: Map<number, { s: number; f: number }>; barre: number[]; strings: number };

/** Mano del diapasón: un dedo por traste desde el índice; el pulgar detrás del mástil. */
export class FretHand extends HandBase<FretArgs> {
  protected pose(o: FretArgs) {
    const nutW = o.halfW(0) * 2, s = Math.max(14, (nutW / 0.043) * 0.62) * handSize, u = s * 0.01; // u = 1 cm a esta escala
    const sd = o.side;
    const home = [0, 1, 2, 3].map((k) => { const f = Math.max(1, o.pos + k); return (o.fretX(f - 1) + o.fretX(f)) / 2; });
    const xc = (home[0] + home[3]) / 2, hw = o.halfW(xc);
    // Los dedos suben por el borde agudo del mástil y se doblan sobre las cuerdas; la palma mira al mástil.
    const F = v3(0.12, 1, -0.3 * sd).normalize();
    const N = v3(0, 0, -sd); N.sub(F.clone().multiplyScalar(N.dot(F))).normalize();
    const changed = this.pick(F, N, v3(-1, 0, 0));
    const r = this.rig!;
    r.place(F, N, v3(xc, -0.6 * u, sd * (hw + 1.6 * u)), s);
    const strY = 0.08, pad = 0.55 * u;
    r.chains.forEach((c, i) => {
      if (i === 0) {
        // Pulgar: la yema descansa en la parte de atrás del mástil, a la altura del dedo medio.
        c.solve(r.local(v3(home[1] - 0.3 * u, -0.48 - 0.4 * u, -sd * hw * 0.15)), 0.5);
        return;
      }
      const k = i - 1, p = o.press.get(i);
      if (k === 0 && o.barre.length > 1) {
        const x = o.fretX(Math.max(1, o.pos)) - 0.8 * u;
        const far = o.barre.reduce((a, b) => (o.zOf(b, x) * sd < o.zOf(a, x) * sd ? b : a), o.barre[0]);
        c.solve(r.local(v3(x, strY + pad, o.zOf(far, x) - sd * 0.6 * u)), 1, [0, 0.55, 0.15], 6e-5);
      } else if (p) {
        const fx = o.fretX(p.f), x = fx - Math.min(1.2 * u, (fx - o.fretX(Math.max(0, p.f - 1))) * 0.3);
        c.solve(r.local(v3(x, strY + pad, o.zOf(p.s, x))));
      } else {
        // Dedo libre: suspendido sobre su traste, cerca de las cuerdas agudas.
        c.solve(r.local(v3(home[k], strY + 2.2 * u, sd * hw * 0.35)), 0.35);
      }
    });
    return changed;
  }
}

type KeyArgs = { anchor: number; keyW: number; press: Map<number, number>; xOf: (m: number) => number; isBlack: (m: number) => boolean };

/** Una mano de piano: cinco dedos (1 pulgar … 5 meñique); los que tocan bajan a su tecla. */
export class KeyHand extends HandBase<KeyArgs> {
  constructor(private right: boolean, onReady?: () => void) { super(onReady); }
  protected pose(o: KeyArgs) {
    const dir = this.right ? 1 : -1, W = o.keyW;
    const s = (W / 0.0235) * handSize, u = s * 0.01; // tecla blanca real: 23,5 mm
    const home = [0, 1, 2, 3, 4].map((k) => o.anchor + dir * k * W * 1.05);
    const black = [...o.press.values()].some((m) => o.isBlack(m));
    const F = v3(0, -0.22, -1).normalize();
    const N = v3(0, -1, 0); N.sub(F.clone().multiplyScalar(N.dot(F))).normalize();
    const changed = this.pick(F, N, v3(-dir, 0, 0));
    const r = this.rig!;
    const xc = (home[1] + home[2] + home[3] + home[4]) / 4;
    const top = 0.1;
    r.place(F, N, v3(xc, top + 5.2 * u, black ? 0.85 : 1.15), s);
    r.chains.forEach((c, k) => {
      const m = o.press.get(k + 1);
      if (m != null) {
        const b = o.isBlack(m);
        c.solve(r.local(v3(o.xOf(m), (b ? 0.28 : top) + 0.55 * u, b ? -0.08 : 0.42)));
      } else {
        c.solve(r.local(v3(home[k], top + (k === 0 ? 1.4 : 2) * u, k === 0 ? 0.55 : 0.4)), 0.35);
      }
    });
    return changed;
  }
}
