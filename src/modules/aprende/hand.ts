// La mano dibujada. El modelo es la mano de MakeHuman (CC0), recortada y con sus huesos (`scripts/mano/armar.py`);
// la postura la calcula `mano.ts`. Aquí se carga, se viste (piel, uñas, puño) y se mueve de un acorde a otro.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import leftUrl from "./hands/mano-izq.glb?url";
import rightUrl from "./hands/mano-der.glb?url";
import { FIN, fretSide, gripSide, poseGrip, type GripArgs, Hand, keySide, place, poseFret, poseKeys, type Bone, type FretArgs, type KeyArgs, type Pose } from "./mano";

import { suave } from "./gestos";
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let loading: Promise<{ left: THREE.Object3D; right: THREE.Object3D }> | null = null;
function loadHands() {
  return (loading ??= (async () => { const ld = new GLTFLoader(), [l, r] = await Promise.all([ld.loadAsync(leftUrl), ld.loadAsync(rightUrl)]); return { left: l.scene, right: r.scene }; })());
}

const bonesOf = (tpl: THREE.Object3D) => { const m = new Map<string, Bone>(); for (const b of (tpl.getObjectByName("Armature") ?? tpl).children) m.set(b.name, { name: b.name, p: b.position.clone(), q: b.quaternion.clone() }); return m; };
/** Las dos manos como mecanismo, sin dibujarlas: para medir posturas. */
export async function handBones(): Promise<{ L: Hand; R: Hand }> { const t = await loadHands(); return { L: new Hand(bonesOf(t.left)), R: new Hand(bonesOf(t.right)) }; }

/** Tonos de piel: base y luz en los bordes. */
export const SKINS: { name: string; base: number; glow: number; nail: number }[] = [
  { name: "Clara", base: 0xd9a083, glow: 0xffb39a, nail: 0xe3aca0 }, { name: "Trigueña", base: 0xb97a55, glow: 0xf39a74, nail: 0xd79c8a }, { name: "Morena", base: 0x8d5636, glow: 0xd07f58, nail: 0xbd8270 }, { name: "Oscura", base: 0x4f2d1e, glow: 0x9a5a40, nail: 0x9a6a5c },
];
let tone = 1;
/** Transparencia de la mano (1 = opaca), para ver qué pisa. */
const mats = new Set<THREE.MeshPhysicalMaterial>(); let clear = 1;
const veil = (m: THREE.Material) => { m.transparent = clear < 1; m.opacity = clear; m.depthWrite = clear === 1; m.needsUpdate = true; };
export function setHandOpacity(v: number) { clear = v; mats.forEach(veil); }
/** Las manos viejas se sueltan al armar otro instrumento. */
export function forgetHands() { mats.clear(); }
const paint = (m: THREE.MeshPhysicalMaterial) => { const s = SKINS[tone]; if (m.name === "piel") { m.color.set(s.base); m.sheenColor.set(s.glow); } else if (m.name === "uña") m.color.set(s.nail); };
export function setSkin(i: number) { tone = Math.max(0, Math.min(SKINS.length - 1, i | 0)); mats.forEach(paint); }
const mat = (name: string, o: THREE.MeshPhysicalMaterialParameters) => { const m = new THREE.MeshPhysicalMaterial(o); m.name = name; mats.add(m); paint(m); veil(m); return m; };

/** Tamaño de la mano: 1 adulto; 0.86 mano chica (niños o manos pequeñas). Cambia el alcance de los dedos. */
export let handSize = 1;
export function setHandSize(k: number) { handSize = k; }

/** Secciones de la muñeca. */ const SEC = 12;
/** Una mano del modelo (izquierda o derecha), lista para posar. */
class Rig {
  readonly obj: THREE.Object3D; readonly hand: Hand; private bones: THREE.Object3D[][]; cur: Pose | null = null; to: Pose | null = null; private lift = 0;
  /** Movimiento con duración: de dónde salió, cuánto tarda y cuándo empezó. */ private from: Pose | null = null; private ms = 0; private t0 = -1; private high = 0;
  /** Segunda postura (cuerda estirada, traste de llegada) y cuánto de ella se ve. */ private alt: Pose | null = null; private k = 0;
  constructor(tpl: THREE.Object3D) {
    this.obj = cloneSkinned(tpl); const skin = mat("piel", { roughness: 0.5, sheen: 0.6, sheenRoughness: 0.4, clearcoat: 0.1, clearcoatRoughness: 0.55, vertexColors: true });
    this.obj.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.material = skin; m.frustumCulled = false; m.renderOrder = 1; m.castShadow = m.receiveShadow = true; } });
    const arm = this.obj.getObjectByName("Armature") ?? this.obj, map = bonesOf(this.obj);
    this.hand = new Hand(map); this.bones = this.hand.fingers.map((f) => f.names.map((n) => arm.getObjectByName(n)!));
    this.blush();
    const nail = mat("uña", { roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    FIN.forEach((f, i) => {
      // Uña: lámina curva sobre el dorso de la última falange.
      const w = [0.0125, 0.0098, 0.0104, 0.0098, 0.0082][i], g = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), tip = this.hand.fingers[i], L = tip.p[tip.tip].distanceTo(tip.p[tip.tip - 1]);
      const n = new THREE.Mesh(g, nail); n.scale.set(w / 2, 0.0021, w * 0.62); n.position.set(0, [0.0062, 0.0053, 0.0055, 0.0053, 0.0046][i], -(L - w * 0.12)); n.rotation.x = -0.12; n.name = `${f}-nail`; this.bones[i][tip.tip - 1].add(n);
    });
    // Muñeca y manga: siguen la orilla real de la malla y se doblan hacia donde queda el codo.
    this.ring = this.loop(); this.wristBone = arm.getObjectByName("wrist")!; this.wq = map.get("wrist")!.q.clone().invert(); this.wp = map.get("wrist")!.p.clone();
    const cuff = (this.cuff = new THREE.Mesh(new THREE.LatheGeometry([[0.0295, 0.05], [0.0312, 0.02], [0.0322, 0.017], [0.035, 0.0175], [0.0362, 0.021], [0.036, 0.046], [0.0345, 0.049], [0.0365, 0.053], [0.0385, 0.075], [0.0375, 0.09], [0.0405, 0.115], [0.0425, 0.15], [0.0418, 0.17], [0.0455, 0.205], [0.0475, 0.25], [0.046, 0.285], [0.036, 0.308], [0.001, 0.314]].map(([a, b]) => new THREE.Vector2(a, b)), 48), mat("tela", { color: 0x2b3340, roughness: 0.9, sheen: 0.4, sheenColor: new THREE.Color(0x6d7b90), side: THREE.DoubleSide })));
    cuff.name = "puño"; cuff.castShadow = cuff.receiveShadow = true; const N = this.ring.q.length, g = new THREE.BufferGeometry(), ix: number[] = [];
    for (let a = 0; a < SEC; a++) for (let k = 0; k < N; k++) { const x = a * N + k, y = a * N + ((k + 1) % N); ix.push(x, y, x + N, x + N, y, y + N); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SEC + 1) * N * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((SEC + 1) * N * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array((SEC + 1) * N * 3).fill(1), 3)); g.setIndex(ix);
    // El sentido de las caras depende de cómo se recorrió la orilla.
    if (this.ring.out) for (let t = 0; t < ix.length; t += 3) { const x = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = x; } g.setIndex(ix);
    this.sleeve = new THREE.Mesh(g, skin); this.sleeve.name = "muñeca"; this.sleeve.castShadow = this.sleeve.receiveShadow = true; this.sleeve.frustumCulled = false; this.wristBone.add(this.sleeve, cuff); this.bend(this.hand.F0.clone().negate());
  }
  private ring: { q: THREE.Vector3[]; n: THREE.Vector3[]; c: THREE.Vector3; t: THREE.Vector3; r: number; out: boolean }; private wristBone: THREE.Object3D; private wq: THREE.Quaternion; private wp: THREE.Vector3; private cuff: THREE.Mesh; private sleeve: THREE.Mesh; private bent = v3();
  /** Hacia dónde queda el codo, en la escena. null: en línea con la mano. */
  arm: THREE.Vector3 | null = null;
  /** Color de piel de verdad: yemas y nudillos más rojos, y manchas muy suaves. Se calcula una vez por malla. */
  private blush() {
    const g = (this.obj.getObjectByProperty("type", "SkinnedMesh") as THREE.SkinnedMesh).geometry; if (g.attributes.color) return; const p = g.attributes.position, c = new Float32Array(p.count * 3), v = v3();
    const spots = this.hand.fingers.flatMap((f) => f.p.map((q, i) => ({ q, r: i === f.tip ? 0.0125 : 0.0085, k: i === f.tip ? 1 : 0.62 })));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let red = 0; for (const s of spots) red = Math.max(red, s.k * Math.exp(-((v.distanceTo(s.q) / s.r) ** 2))); const n = Math.sin(v.x * 610 + v.z * 380) * Math.sin(v.y * 540 - v.z * 710) * 0.02; c.set([1 + n, 1 - red * 0.17 + n, 1 - red * 0.2 + n * 0.6], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  /** Orilla abierta de la malla, recorrida arista por arista, con sus normales: ahí empieza la muñeca. */
  private loop() {
    const g = (this.obj.getObjectByProperty("type", "SkinnedMesh") as THREE.SkinnedMesh).geometry, p = g.attributes.position, nn = g.attributes.normal, ix = g.index, key = (i: number) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`, T = ix ? ix.count : p.count, I = (i: number) => (ix ? ix.getX(i) : i);
    const half = new Map<string, [string, string, number]>(); for (let t = 0; t < T; t += 3) for (let e = 0; e < 3; e++) { const x = I(t + e), a = key(x), b = key(I(t + ((e + 1) % 3))); if (half.has(`${b}|${a}`)) half.delete(`${b}|${a}`); else half.set(`${a}|${b}`, [a, b, x]); }
    const next = new Map<string, [string, number]>(); for (const [a, b, x] of half.values()) next.set(a, [b, x]);
    let best: number[] = []; const used = new Set<string>(); for (const a0 of next.keys()) { if (used.has(a0)) continue; const l: number[] = []; let a = a0; while (next.has(a) && !used.has(a)) { used.add(a); const [b, x] = next.get(a)!; l.push(x); a = b; } if (l.length > best.length) best = l; }
    const q = best.map((i) => v3().fromBufferAttribute(p, i)), n = best.map((i) => v3().fromBufferAttribute(nn, i).normalize()), c = q.reduce((a, x) => a.add(x), v3()).multiplyScalar(1 / q.length), t = v3(); q.forEach((a, i) => t.add(v3().crossVectors(a.clone().sub(c), q[(i + 1) % q.length].clone().sub(c)))); t.normalize();
    const away = c.clone().sub(this.hand.K0), out = t.dot(away) < 0; if (!out) { /* gira hacia el antebrazo */ } else t.negate(); return { q, n, c, t, r: q.reduce((a, x) => a + x.distanceTo(c), 0) / q.length, out };
  }
  /** Dobla la muñeca hacia `d` (en el marco de la mano): curva corta y luego antebrazo recto dentro de la manga. */
  private bend(d: THREE.Vector3) {
    if (this.bent.lengthSq() && this.bent.angleTo(d) < 0.006) return; this.bent.copy(d); const { q, n, c, t, r } = this.ring, N = q.length, A = c.clone().addScaledVector(t, 0.02), B = A.clone().addScaledVector(d, 0.024), E = B.clone().addScaledVector(d, 0.05), pos = this.sleeve.geometry.attributes.position as THREE.BufferAttribute, nor = this.sleeve.geometry.attributes.normal as THREE.BufferAttribute, turn = new THREE.Quaternion(), full = new THREE.Quaternion().setFromUnitVectors(t, d), at = v3(), o = v3(), m = v3(), one = new THREE.Quaternion(), R = Math.min(r * 1.02, 0.0288);
    for (let i = 0; i <= SEC; i++) {
      const k = Math.min(1, i / (SEC - 2)), bend = k * k * (3 - 2 * k), l = (1 - k) * (1 - k), mid = 2 * k * (1 - k); if (i <= SEC - 2) at.set(0, 0, 0).addScaledVector(c, l).addScaledVector(A, mid).addScaledVector(B, k * k); else at.lerpVectors(B, E, (i - SEC + 2) / 2); turn.slerpQuaternions(one, full, bend);
      for (let j = 0; j < N; j++) {
        o.copy(q[j]).sub(c); const z = o.dot(t); o.addScaledVector(t, -z); const h = o.length() || 1; o.multiplyScalar((h + (R - h) * bend * 0.75) / h); m.copy(o).normalize().applyQuaternion(turn).lerp(o.copy(n[j]).applyQuaternion(turn), (1 - k) ** 2).normalize(); nor.setXYZ(i * N + j, ...m.applyQuaternion(this.wq).toArray());
        o.copy(q[j]).sub(c); o.addScaledVector(t, -z).multiplyScalar((h + (R - h) * bend * 0.75) / h).addScaledVector(t, z * (1 - bend)).applyQuaternion(turn).add(at).sub(this.wp).applyQuaternion(this.wq); pos.setXYZ(i * N + j, o.x, o.y, o.z);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true; const dl = d.clone().applyQuaternion(this.wq); this.cuff.position.copy(B).addScaledVector(d, -0.012).sub(this.wp).applyQuaternion(this.wq); this.cuff.quaternion.setFromUnitVectors(v3(0, 1, 0), dl);
  }
  /** El codo se queda en su lugar: la muñeca toma el ángulo que falta, sin pasar de lo que dobla una muñeca. */
  private aim(R: THREE.Quaternion) {
    const f = this.hand.F0.clone().negate(); if (!this.arm) { this.bend(f); return; } const d = this.arm.clone().normalize().applyQuaternion(R.clone().invert()), a = f.angleTo(d), M = 0.62; if (a > M) d.copy(f).applyQuaternion(new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), new THREE.Quaternion().setFromUnitVectors(f, d), M / a)); this.bend(d.normalize());
  }
  /** Lleva la mano entre su postura y la segunda, sin recalcular nada. */
  setAlt(p: Pose | null) { this.alt = p; this.k = 0; }
  mix(k: number) { if (!this.alt || Math.abs(k - this.k) < 1e-3) return false; this.k = k; if (this.cur) this.put(this.cur); return true; }
  private put(a: Pose) {
    const b = this.alt, m = this.k, p: Pose = b && m ? { K: a.K.clone().lerp(b.K, m), R: a.R.clone().slerp(b.R, Math.max(0, Math.min(1, m))), s: a.s, th: a.th.map((x, i) => x + (b.th[i] - x) * m) } : a;
    const h = this.hand, k = this.obj; k.scale.setScalar(p.s); k.quaternion.copy(p.R); this.aim(p.R); k.position.copy(p.K).sub(v3().copy(h.K0).multiplyScalar(p.s).applyQuaternion(p.R));
    // Al cambiar de acorde la mano se despega un poco y vuelve a caer.
    if (this.lift > 0) k.position.y += Math.sin(Math.PI * this.lift) * (this.high || 0.012) * p.s;
    place(h, { K: h.K0, R: new THREE.Quaternion(), s: 1, th: p.th }).forEach((f, i) => f.j.forEach((j, b) => { this.bones[i][b].position.copy(j); this.bones[i][b].quaternion.copy(f.rot[b]).multiply(h.fingers[i].q[b]); }));
  }
  /** `ms`: cuánto tarda en llegar (0 = se acerca poco a poco). */
  go(p: Pose, snap: boolean, ms = 0) {
    const cm = (a: Pose, b: Pose) => a.K.distanceTo(b.K) / (a.s * 0.01), turn = (a: Pose, b: Pose) => Math.max(...a.th.map((x, i) => Math.abs(x - b.th[i]))); this.from = null;
    if (!snap && this.cur && ms) { this.from = { K: this.cur.K.clone(), R: this.cur.R.clone(), s: this.cur.s, th: this.cur.th.slice() }; this.ms = ms; this.t0 = -1; const far = cm(p, this.cur); this.high = Math.min(0.011, Math.max(0, far - 0.8) * 0.0035); this.lift = 0; }
    else if (!snap && this.to && this.cur) { this.high = 0; this.lift = Math.min(1, cm(p, this.to) * 0.2 + turn(p, this.to) * 0.6) > 0.25 ? 1 : 0; }
    this.to = p; if (snap || !this.cur) { this.cur = { K: p.K.clone(), R: p.R.clone(), s: p.s, th: p.th.slice() }; this.lift = 0; this.put(this.cur); }
  }
  step(a: number, now = 0, pace = 1): boolean {
    const c = this.cur, t = this.to; if (!c || !t) return false; const f = this.from;
    if (f) {
      if (this.t0 < 0) this.t0 = now; const k = Math.min(1, ((now - this.t0) * pace) / this.ms), e = suave(k); c.K.lerpVectors(f.K, t.K, e); c.R.slerpQuaternions(f.R, t.R, e); c.s = f.s + (t.s - f.s) * e; c.th = f.th.map((x, i) => x + (t.th[i] - x) * e); this.lift = this.high && k < 1 ? k : 0;
      if (k >= 1) { this.go(t, true); return false; } this.put(c); return true;
    }
    let mv = this.lift > 0 || c.K.distanceToSquared(t.K) > 1e-7 || 1 - Math.abs(c.R.dot(t.R)) > 1e-7;
    c.K.lerp(t.K, a); c.R.slerp(t.R, a); c.s += (t.s - c.s) * a; c.th = c.th.map((x, i) => { const d = t.th[i] - x; if (Math.abs(d) < 1e-3) return t.th[i]; mv = true; return x + d * a; });
    this.lift = Math.max(0, this.lift - a * 0.42); if (!mv) { this.go(t, true); return false; } this.put(c); return true;
  }
}

/** Base común: carga el modelo (una vez) y elige la mano izquierda o derecha según el lado del pulgar. */
abstract class HandBase<A> {
  readonly group = new THREE.Group(); protected rigs: { L: Rig; R: Rig } | null = null; private rig: Rig | null = null; private last: A | null = null; private moving = false;
  constructor(private onReady?: () => void) {
    loadHands().then((t) => {
      this.rigs = { L: new Rig(t.left), R: new Rig(t.right) }; this.rigs.L.obj.visible = this.rigs.R.obj.visible = false; this.group.add(this.rigs.L.obj, this.rigs.R.obj);
      if (this.last) this.set(this.last, true); this.onReady?.();
    }).catch(() => { /* sin manos: el instrumento sigue funcionando */ });
  }
  /** Lado (±1) hacia donde debe quedar el pulgar, visto en el marco de la mano. */
  protected abstract want(o: A): number;
  protected abstract pose(h: Hand, o: A): Pose;
  protected get active() { return this.rig; }
  /** Hacia dónde queda el codo (en la escena). */ protected elbow(_o: A): THREE.Vector3 | null { return null; }
  set(o: A, snap = false, ms = 0) {
    this.last = o; if (!this.rigs) return; const r = this.rigs.L.hand.thumbSide === this.want(o) ? this.rigs.L : this.rigs.R;
    if (r !== this.rig) { if (this.rig) this.rig.obj.visible = false; r.obj.visible = true; this.rig = r; snap = true; }
    r.arm = this.elbow(o); r.go(this.pose(r.hand, o), snap, ms); this.moving = true;
  }
  /** La mano y la postura de ahora, para medirla. */
  get now(): { hand: Hand; pose: Pose; args: A } | null { return this.rig?.to && this.last ? { hand: this.rig.hand, pose: this.rig.to, args: this.last } : null; }
  /** Termina el movimiento de golpe (en un equipo lento el dibujo se detiene antes de llegar). */
  rest() { if (this.moving && this.rig?.to) { this.rig.go(this.rig.to, true); this.moving = false; } }
  step(pace = 1, now = 0): boolean { if (!this.moving || !this.rig) return false; return (this.moving = this.rig.step(0.24 * pace, now, pace)); }
}
/** Mano que toca o sostiene algo: cada dedo va a su punto. Recuerda las posturas que ya calculó (se repiten mucho). */
export class GripHand extends HandBase<GripArgs> {
  private memo = new Map<string, Pose>();
  constructor(onReady?: () => void, private pace = 1) { super(onReady); }
  protected want(o: GripArgs) { return gripSide(o); } protected elbow(o: GripArgs) { return o.arm ?? null; }
  protected pose(h: Hand, o: GripArgs) { const k = `${h.thumbSide}|${handSize}|${o.F.toArray().join()}|${o.tips.map((t) => `${t.f}:${t.t.toArray().map((x) => x.toFixed(3)).join()}`).join("|")}`; let p = this.memo.get(k); if (!p) { p = poseGrip(h, o, handSize); if (this.memo.size > 300) this.memo.clear(); this.memo.set(k, p); } return p; }
  step(pace = 1) { return super.step(Math.min(3, pace * this.pace)); }
}
/** Mano del diapasón. */
export class FretHand extends HandBase<FretArgs> {
  private memo = new Map<string, Pose>();
  protected want(o: FretArgs) { return fretSide(o.side); }
  /** Debajo del mástil y hacia el cuerpo. */ protected elbow(o: FretArgs) { return v3(0.42, -0.5, o.side * 0.78); }
  /** Las posturas se repiten mucho: se calculan una vez. */
  protected pose(h: Hand, o: FretArgs) { const m = (x?: Map<number, unknown>) => (x ? JSON.stringify([...x]) : ""), k = [h.thumbSide, handSize, o.side, o.pos, m(o.press), o.barre, m(o.up), m(o.near), m(o.pull)].join("|"); let p = this.memo.get(k); if (!p) { p = poseFret(h, o, handSize); if (this.memo.size > 400) this.memo.clear(); this.memo.set(k, p); } return p; }
  /** Postura a la que se lleva la mano mientras suena la nota (`mix`). */
  alt(o: FretArgs | null) { const r = this.active; r?.setAlt(o ? this.pose(r.hand, o) : null); }
  mix(k: number) { return this.active?.mix(k) ?? false; }
}
/** Una mano de piano: cinco dedos (1 pulgar … 5 meñique). */
export class KeyHand extends HandBase<KeyArgs> {
  constructor(private right: boolean, onReady?: () => void) { super(onReady); }
  protected want() { return keySide(this.right); } protected elbow() { return v3(this.right ? 0.22 : -0.22, 0.06, 1); } protected pose(h: Hand, o: KeyArgs) { return poseKeys(h, o, this.right, handSize); }
}
