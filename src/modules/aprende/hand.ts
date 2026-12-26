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
    // Muñeca (sigue la orilla real de la malla) y manga hasta el antebrazo.
    const wr = map.get("wrist")!;
    const cuff = new THREE.Mesh(new THREE.LatheGeometry([[0.031, 0.05], [0.0312, 0.02], [0.0322, 0.017], [0.035, 0.0175], [0.0362, 0.021], [0.036, 0.046], [0.0345, 0.049], [0.0365, 0.053], [0.0385, 0.075], [0.0372, 0.09], [0.0405, 0.115], [0.0425, 0.15], [0.041, 0.17], [0.0455, 0.2], [0.001, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 48), mat("tela", { color: 0x2b3340, roughness: 0.9, sheen: 0.4, sheenColor: new THREE.Color(0x6d7b90), side: THREE.DoubleSide }));
    cuff.name = "puño"; const wristBone = arm.getObjectByName("wrist")!, geo = this.edge(); cuff.castShadow = cuff.receiveShadow = true; { const g = this.wrist(geo.at, geo.dir), q = wr.q.clone().invert(); g.translate(-wr.p.x, -wr.p.y, -wr.p.z); g.applyQuaternion(q); const m = new THREE.Mesh(g, skin); m.castShadow = m.receiveShadow = true; m.name = "muñeca"; wristBone.add(m); } cuff.position.copy(geo.at.clone().sub(wr.p).applyQuaternion(wr.q.clone().invert())); cuff.quaternion.setFromUnitVectors(v3(0, 1, 0), geo.dir.clone().applyQuaternion(wr.q.clone().invert())); wristBone.add(cuff);
  }
  /** Color de piel de verdad: yemas y nudillos más rojos, y manchas muy suaves. Se calcula una vez por malla. */
  private blush() {
    const g = (this.obj.getObjectByProperty("type", "SkinnedMesh") as THREE.SkinnedMesh).geometry; if (g.attributes.color) return; const p = g.attributes.position, c = new Float32Array(p.count * 3), v = v3();
    const spots = this.hand.fingers.flatMap((f) => f.p.map((q, i) => ({ q, r: i === f.tip ? 0.0125 : 0.0085, k: i === f.tip ? 1 : 0.62 })));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let red = 0; for (const s of spots) red = Math.max(red, s.k * Math.exp(-((v.distanceTo(s.q) / s.r) ** 2))); const n = Math.sin(v.x * 610 + v.z * 380) * Math.sin(v.y * 540 - v.z * 710) * 0.02; c.set([1 + n, 1 - red * 0.17 + n, 1 - red * 0.2 + n * 0.6], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  /** La muñeca continúa la orilla de la malla hacia el antebrazo, para que la manga no quede flotando. */
  private wrist(at: THREE.Vector3, dir: THREE.Vector3): THREE.BufferGeometry {
    const g0 = (this.obj.getObjectByProperty("type", "SkinnedMesh") as THREE.SkinnedMesh).geometry, p = g0.attributes.position, ix0 = g0.index, u = v3(0, 1, 0).cross(dir).normalize(), w = v3().crossVectors(dir, u), v = v3(), key = (i: number) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
    // Orilla abierta de la malla: aristas de un solo triángulo.
    const times = new Map<string, [number, number]>(), T = ix0 ? ix0.count : p.count, I = (i: number) => (ix0 ? ix0.getX(i) : i); for (let t = 0; t < T; t += 3) for (let e = 0; e < 3; e++) { const x = I(t + e), y = I(t + ((e + 1) % 3)), a = key(x), b = key(y), k = a < b ? a + b : b + a, o = times.get(k); times.set(k, [o ? o[0] + 1 : 1, x]); }
    const seen = new Set<string>(), ring: { a: number; q: THREE.Vector3 }[] = []; for (const [n, i] of times.values()) { if (n !== 1 || seen.has(key(i))) continue; seen.add(key(i)); const q = v3().fromBufferAttribute(p, i), d = v.copy(q).sub(at); if (d.dot(dir) < -0.02) continue; ring.push({ a: Math.atan2(d.dot(w), d.dot(u)), q }); } ring.sort((x, y) => x.a - y.a);
    const g = new THREE.BufferGeometry(), N = ring.length; if (N < 6) return g; const S = 7, pos: number[] = [], ix: number[] = [], col: number[] = []; let far = 0; for (const r of ring) far = Math.max(far, v.copy(r.q).sub(at).dot(dir)); const mean = ring.reduce((s, r) => { v.copy(r.q).sub(at); return s + Math.hypot(v.dot(u), v.dot(w)); }, 0) / N;
    // Empieza exactamente en la orilla y se va haciendo un óvalo parejo.
    for (let i = 0; i <= S; i++) for (let k = 0; k <= N; k++) { const r = ring[k % N], d = v.copy(r.q).sub(at), x = d.dot(u), y = d.dot(w), z = d.dot(dir), h = Math.hypot(x, y) || 1, t = i / S, m = (h + (Math.min(mean * 1.04, 0.0295) - h) * t * 0.8) / h, q = at.clone().addScaledVector(u, x * m).addScaledVector(w, y * m).addScaledVector(dir, z + (far + 0.075 - z) * t); pos.push(q.x, q.y, q.z); col.push(1, 1, 1); }
    for (let i = 0; i < S; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  /** Dónde termina la malla (hacia el antebrazo) y hacia dónde mira. */
  private edge() {
    const m = this.obj.getObjectByProperty("type", "SkinnedMesh") as THREE.SkinnedMesh, p = m.geometry.attributes.position, wr = this.hand.bones.get("wrist")!.p, v = v3(), dir = this.hand.F0.clone().negate(), at = v3();
    // La orilla es plana: se busca la dirección en que el centro de lo más lejano queda justo enfrente.
    for (let it = 0; it < 5; it++) {
      let far = -Infinity, n = 0; for (let i = 0; i < p.count; i++) far = Math.max(far, v.fromBufferAttribute(p, i).sub(wr).dot(dir));
      at.set(0, 0, 0); for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).sub(wr).dot(dir) > far - 0.002) { at.add(v); n++; }
      at.multiplyScalar(1 / n); dir.copy(at).normalize();
    }
    return { at: at.add(wr).addScaledVector(dir, -0.012), dir };
  }
  /** Lleva la mano entre su postura y la segunda, sin recalcular nada. */
  setAlt(p: Pose | null) { this.alt = p; this.k = 0; }
  mix(k: number) { if (!this.alt || Math.abs(k - this.k) < 1e-3) return false; this.k = k; if (this.cur) this.put(this.cur); return true; }
  private put(a: Pose) {
    const b = this.alt, m = this.k, p: Pose = b && m ? { K: a.K.clone().lerp(b.K, m), R: a.R.clone().slerp(b.R, Math.max(0, Math.min(1, m))), s: a.s, th: a.th.map((x, i) => x + (b.th[i] - x) * m) } : a;
    const h = this.hand, k = this.obj; k.scale.setScalar(p.s); k.quaternion.copy(p.R); k.position.copy(p.K).sub(v3().copy(h.K0).multiplyScalar(p.s).applyQuaternion(p.R));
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
  set(o: A, snap = false, ms = 0) {
    this.last = o; if (!this.rigs) return; const r = this.rigs.L.hand.thumbSide === this.want(o) ? this.rigs.L : this.rigs.R;
    if (r !== this.rig) { if (this.rig) this.rig.obj.visible = false; r.obj.visible = true; this.rig = r; snap = true; }
    r.go(this.pose(r.hand, o), snap, ms); this.moving = true;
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
  protected want(o: GripArgs) { return gripSide(o); }
  protected pose(h: Hand, o: GripArgs) { const k = `${h.thumbSide}|${handSize}|${o.F.toArray().join()}|${o.tips.map((t) => `${t.f}:${t.t.toArray().map((x) => x.toFixed(3)).join()}`).join("|")}`; let p = this.memo.get(k); if (!p) { p = poseGrip(h, o, handSize); if (this.memo.size > 300) this.memo.clear(); this.memo.set(k, p); } return p; }
  step(pace = 1) { return super.step(Math.min(3, pace * this.pace)); }
}
/** Mano del diapasón. */
export class FretHand extends HandBase<FretArgs> {
  private memo = new Map<string, Pose>();
  protected want(o: FretArgs) { return fretSide(o.side); }
  /** Las posturas se repiten mucho: se calculan una vez. */
  protected pose(h: Hand, o: FretArgs) { const m = (x?: Map<number, unknown>) => (x ? JSON.stringify([...x]) : ""), k = [h.thumbSide, handSize, o.side, o.pos, m(o.press), o.barre, m(o.up), m(o.near), m(o.pull)].join("|"); let p = this.memo.get(k); if (!p) { p = poseFret(h, o, handSize); if (this.memo.size > 400) this.memo.clear(); this.memo.set(k, p); } return p; }
  /** Postura a la que se lleva la mano mientras suena la nota (`mix`). */
  alt(o: FretArgs | null) { const r = this.active; r?.setAlt(o ? this.pose(r.hand, o) : null); }
  mix(k: number) { return this.active?.mix(k) ?? false; }
}
/** Una mano de piano: cinco dedos (1 pulgar … 5 meñique). */
export class KeyHand extends HandBase<KeyArgs> {
  constructor(private right: boolean, onReady?: () => void) { super(onReady); }
  protected want() { return keySide(this.right); } protected pose(h: Hand, o: KeyArgs) { return poseKeys(h, o, this.right, handSize); }
}
