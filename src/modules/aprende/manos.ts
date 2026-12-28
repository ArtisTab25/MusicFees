// Las otras manos: la que pulsa las cuerdas (púa, dedos o rasgueo), las de vientos, teclas y fuelle, y la que lleva el arco.
// Cada una dice a qué punto va cada dedo; la postura la resuelve `mano.ts`.
import * as THREE from "three";
import { GripHand, handSize } from "./hand";
import { gripSide, PAD, type GripArgs } from "./mano";
import { chordFingers } from "./fingers";
import { INSTS, type InstId } from "./digitacion";
import type { RightHit, Rh } from "./derecha";
import type { Model3D, Part } from "./vientos";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Tips = GripArgs["tips"];
const RH: Record<Rh, number> = { p: 0, i: 1, m: 2, a: 3 };

/** Mano que pulsa. `x` = dónde se toca, `zOf` = cada cuerda, `side` = lado de las agudas. */
export class PluckHand {
  readonly group = new THREE.Group(); private hand: GripHand; private pick: THREE.Mesh; private pickTo = V(); private timers: number[] = []; style: "pua" | "dedos" = "pua"; private ready = ""; private dx = 0;
  constructor(private n: number, private x: number, private zOf: (s: number) => number, private side: number, private unit: number, kick: (ms: number) => void, private bridge = x) {
    this.hand = new GripHand(() => kick(900), 2.4); this.kick = kick; const sh = new THREE.Shape([[-0.5, 0.45], [0.5, 0.45], [0.42, 0], [0, -0.62], [-0.42, 0]].map(([a, b]) => new THREE.Vector2(a * unit * 0.027, b * unit * 0.034)));
    this.pick = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: unit * 0.0012, bevelEnabled: true, bevelSize: unit * 0.0006, bevelThickness: unit * 0.0004, bevelSegments: 2 }), new THREE.MeshPhysicalMaterial({ color: 0xd9a441, roughness: 0.3, clearcoat: 0.6 }));
    this.pick.rotation.y = Math.atan2(-0.5, -0.86 * side); this.group.add(this.hand.group, this.pick); this.rest(true);
  }
  private kick: (ms: number) => void;
  get now() { return this.hand.now; }
  /** Con púa la mano va casi en línea con el antebrazo y un poco ladeada; con dedos, más atravesada. */
  private args(tips: Tips, pick = this.pick.visible): GripArgs { const k = this.side; return { tips, F: pick ? V(-0.74, -0.3, 0.68 * k) : V(-0.5, -0.4, 0.86 * k), N: pick ? V(-0.3, -0.9, -0.34 * k) : V(-0.1, -0.98, -0.16 * k), thumb: V(-1, 0, 0), unit: this.unit, floor: -(0.09 + PAD * 0.7 * this.u), arm: pick ? V(0.58, 0.15, -0.8 * k) : V(0.42, 0.16, -0.9 * k) }; }
  private get u() { return this.unit * handSize * 0.01; }
  private zAt = (s: number) => this.zOf(Math.max(0, Math.min(this.n - 1, s - 1)));
  /** Dónde queda cada dedo: el que toca, en su cuerda; los demás esperan arriba de las suyas. */
  private fingersOn(on: Map<number, number>, y = 0, dz = 0): Tips { const l = this.strings4(on, y, dz), a = l[3].t; l.push({ f: 4, soft: true, t: V(a.x + 1.5 * this.u, Math.max(a.y, 0.09 + 1.3 * this.u), a.z - this.side * 0.9 * this.u) }); return l; }
  private strings4(on: Map<number, number>, y = 0, dz = 0): Tips {
    const n = this.n, base = [Math.max(1, Math.floor(n / 2)), n - 2, n - 1, n].map((s) => Math.max(1, s)), u = this.u;
    return [0, 1, 2, 3].map((f) => { const s = on.get(f) ?? base[f], hit = on.has(f), k = f ? (f - 2) * 1.7 : -2.6; return { f, soft: !hit, t: V(this.x + this.dx + k * u, 0.09 + (PAD + (hit ? y : 0.9)) * u, this.zAt(s) + (hit ? dz : 0) * u) }; });
  }
  /** La púa entre la yema del pulgar y el costado del índice; medio, anular y meñique recogidos, sin estorbar a las cuerdas. */
  private pinch(z: number, y = 0): Tips {
    const u = this.u, k = this.side, x = this.x + this.dx, g = V(-0.5, 0, -0.86 * k), f = V(-0.7, 0, 0.7 * k), at = (a: number, b: number, up: number) => V(x, 0.09 + (up + y) * u, z).addScaledVector(g, a * u).addScaledVector(f, b * u); this.pickTo.set(x, 0.09 + (0.95 + y) * u, z);
    return [{ f: 0, t: at(0.75, 0.1, 1.55) }, { f: 1, t: at(-0.8, 0.1, 1.6) }, ...[2, 3, 4].map((n) => ({ f: n, soft: true, t: at(-1.1 - (n - 1) * 1.75, -1.5 - (n - 2) * 0.55, 1.5) }))];
  }
  private go(t: Tips, snap = false) { this.hand.set(this.args(t), snap); if (snap) this.pick.position.copy(this.pickTo); this.kick(500); }
  private later(ms: number, f: () => void) { this.timers.push(window.setTimeout(f, ms)); }
  stop() { this.timers.forEach(clearTimeout); this.timers = []; }
  rest(snap = false) { const p = this.style === "pua"; this.pick.visible = p; this.go(p ? this.pinch(this.zAt(Math.ceil(this.n / 2)), 0.9) : this.fingersOn(new Map()), snap); }
  /** Palm mute: la mano se corre hacia el puente y descansa ahí. */
  mute(on: boolean) { this.dx = on ? (this.bridge - this.x) * 0.55 : 0; }
  private plan(h: RightHit, strings: number[]) {
    const lo = Math.min(...strings), hi = Math.max(...strings), from = h.down ? lo : hi, to = h.down ? hi : lo, dir = Math.sign(this.zAt(this.n) - this.zAt(1)) || 1, sg = h.down ? dir : -dir, gap = Math.abs(this.zAt(2) - this.zAt(1)) || 0.2, pick = this.style === "pua" || h.how === "pua";
    const at = (z: number, y: number): Tips => (pick ? this.pinch(z, y) : [1, 2, 3].map((f) => ({ f, t: V(this.x + this.dx + (f - 2) * 1.6 * this.u, 0.09 + (PAD + y) * this.u, z) })));
    if (h.how === "dedos") { const on = new Map(strings.map((s, i) => [RH[h.fingers[i]], s])); return { pick: false, a: () => this.fingersOn(on), b: () => { const t = this.fingersOn(on, 0.9); for (const q of t) if (on.has(q.f)) q.t.z += (q.f ? -1 : 1) * dir * 0.8 * this.u; return t; }, wait: 60 }; }
    return { pick, a: () => at(this.zAt(from) - sg * gap * 0.6, 0.1), b: () => at(this.zAt(to) + sg * gap * 0.6, h.how === "rasgueo" ? 0.1 : 0), wait: h.how === "rasgueo" ? 45 : 30 };
  }
  private key(h: RightHit, s: number[]) { return `${h.how}${h.down}${h.fingers}${s}`; }
  /** Se coloca antes del golpe, para que el ataque caiga justo cuando suena. */
  prepare(h: RightHit, strings: number[]) { if (h.how === "nada" || !strings.length) return; this.stop(); const p = this.plan(h, strings); this.pick.visible = p.pick; this.go(p.a()); this.ready = this.key(h, strings); }
  play(h: RightHit, strings: number[]) {
    this.stop(); if (h.how === "nada" || !strings.length) return; const p = this.plan(h, strings), set = this.ready === this.key(h, strings); this.ready = ""; this.pick.visible = p.pick;
    // El pulgar empuja hacia las agudas; los demás jalan hacia la palma.
    if (set) { this.go(p.b()); return; } this.go(p.a()); this.later(p.wait, () => this.go(p.b()));
  }
  /** Tapping: el dedo medio de esta mano pisa en el diapasón. */
  tap(x: number, s: number) { this.stop(); this.ready = ""; const u = this.u, z = this.zAt(s), t = (y: number): Tips => [{ f: 2, t: V(x, 0.09 + (PAD + y) * u, z) }, { f: 1, soft: true, t: V(x - 1.9 * u, 0.09 + 2.2 * u, z + this.side * 0.3 * u) }, { f: 0, soft: true, t: V(x - 2.6 * u, 0.09 + 2.6 * u, z + this.side * 2.2 * u) }]; this.pick.visible = false; this.go(t(0)); }
  step(pace: number): boolean {
    const m = this.hand.step(pace), d = this.pick.position.distanceTo(this.pickTo); if (this.pick.visible) this.pick.position.lerp(this.pickTo, Math.min(0.6, 0.5 * pace + 0.1)); return m || (this.pick.visible && d > 0.004);
  }
  finish() { this.hand.rest(); this.pick.position.copy(this.pickTo); }
}

/** Mano fija que se mueve con la pieza que sostiene (arco, vara, fuelle, baquetas). */
function holding(o: GripArgs, onto: THREE.Object3D, kick: (ms: number) => void) { const h = new GripHand(() => kick(900)); onto.add(h.group); h.set(o, true); return h; }

/** Mano del arco: el pulgar por dentro y los dedos encima de la vara. `mirror` = −1 si el dibujo va en espejo. */
export function bowHand(bow: THREE.Object3D, side: number, kick: (ms: number) => void): GripHand {
  const u = 0.24, z = 4.35, at = (f: number, y: number, x = 0) => ({ f, t: V(x, y, z - (f - 3) * -0.0 + (f - 2.5) * 0.42) }), x = [1, -1].find((k) => gripSide({ F: V(k, -0.25, 0), N: V(0, -1, 0), thumb: V(0, 0, -1) }) === side) ?? 1;
  return holding({ tips: [{ f: 0, t: V(-x * 0.1, 0.18, z - 0.1), soft: true }, at(1, 0.55, x * 0.12), at(2, 0.5, x * 0.16), at(3, 0.5, x * 0.14), at(4, 0.6, 0)], F: V(x, -0.25, 0), N: V(0, -1, 0), thumb: V(0, 0, -1), unit: u * 100, floor: 9 }, bow, kick);
}

/** Manos de vientos, teclas, vara, fuelle y láminas. */
export class InstHands {
  private L: GripHand | null = null; private R: GripHand | null = null; private fixed: GripHand[] = []; private anchor: number | null = null; private fam: string; private unit = 24;
  constructor(private id: InstId, private m: Model3D, private kick: (ms: number) => void) {
    this.fam = INSTS[id].family; const P = m.parts, d = (a: string, b: string, cm: number) => { const x = P.get(a), y = P.get(b); return x && y ? (x.rest.distanceTo(y.rest) / cm) * 100 : 24; }, mk = () => { const h = new GripHand(() => kick(900), 1.3); m.group.add(h.group); return h; };
    if (this.fam === "wood") { this.L = mk(); this.R = mk(); this.unit = Math.max(16, Math.min(34, (d("L1", "L3", 4.6) + d(P.has("R1") ? "R1" : "R4", P.has("R3") ? "R3" : "R6", 4.6)) / 2)); }
    else if (this.fam === "valves") { this.R = mk(); this.unit = Math.min(30, d("V1", "V3", 4.6)); }
    else if (id === "accordion" || id === "melodica") { this.R = mk(); this.unit = (P.get("N62")!.rest.x - P.get("N60")!.rest.x) / 0.021; }
    else if (id === "accordion_btn") { this.R = mk(); this.unit = 28; }
    if (m.bellows) this.fixed.push(holding({ tips: [1, 2, 3, 4].map((f) => ({ f, t: V(1.3 - (f - 2.5) * 0.44, -0.05 + (f === 4 ? -0.12 : 0), 1.02) })), F: V(0, 1, -0.1), N: V(0, 0, -1), thumb: V(1, 0, 0), unit: 26 }, m.bellows.end, kick));
    if (m.slide) this.fixed.push(holding({ tips: [{ f: 0, t: V(-1.32, -0.95, 0.1) }, { f: 1, t: V(-0.92, -0.85, 0.2) }, { f: 2, t: V(-0.92, -1.12, 0.2) }, { f: 3, t: V(-0.75, -1.42, 0.2), soft: true }], F: V(0.35, 1, 0), N: V(0.2, 0, -1), thumb: V(-1, 0, 0), unit: 26 }, m.slide.obj, kick));
    m.mallets?.forEach((g, i) => { const s = i ? 1 : -1, at = (k: number) => V(s * 0.5 * k, 0.9 * k, 3 * k); this.fixed.push(holding({ tips: [{ f: 0, t: at(0.74).add(V(-s * 0.1, 0.06, 0)) }, ...[1, 2, 3, 4].map((f) => ({ f, t: at(0.76).add(V(s * (0.04 + (f - 1) * 0.2), -0.12, (f - 1) * 0.06)), soft: f > 1 }))], F: V(-s * 0.35, 0.05, -1), N: V(0, -1, -0.1), thumb: V(-s, 0, 0), unit: 14, floor: 99 }, g, kick)); });
    if (this.fam === "harp") { this.L = mk(); this.R = mk(); this.unit = 16; }
    // La armónica se sostiene de los extremos: índice arriba, pulgar abajo y la palma detrás.
    if (this.fam === "harmonica") for (const s of [-1, 1]) this.fixed.push(holding({ tips: [{ f: 1, t: V(s * 1.5, 1.25, -0.5) }, { f: 2, t: V(s * 1.7, 1.25, -1.35) }, { f: 3, t: V(s * 2.2, 1.1, -2.2), soft: true }, { f: 4, t: V(s * 3, 0.8, -2.9), soft: true }, { f: 0, t: V(s * 2.7, -1.2, -0.6) }], F: V(-s, -0.12, 0.05), N: V(0, -1, 0.3), thumb: V(-s * 0.4, 0, 1), unit: 62, floor: 99 }, m.group, kick));
    if (this.fam === "pipes") { const b = [...P.values()].filter((p) => p.rest.z === 0).map((p) => p.rest.x), x = [Math.min(...b), Math.max(...b)]; for (const s of [-1, 1]) { const e = x[s < 0 ? 0 : 1] + s * 0.25; this.fixed.push(holding({ tips: [{ f: 0, t: V(e - s * 0.35, -1.25, 0.32) }, { f: 1, t: V(e - s * 0.3, -0.7, -0.75) }, { f: 2, t: V(e - s * 0.45, -1.3, -0.75), soft: true }, { f: 3, t: V(e - s * 0.5, -1.9, -0.75), soft: true }, { f: 4, t: V(e - s * 0.4, -2.5, -0.7), soft: true }], F: V(-s, 0.15, -0.25), N: V(-s * 0.25, 0, 1), thumb: V(0, 1, 0.3), unit: 30, floor: 99 }, m.group, kick)); } }
    this.show(new Set(), true);
  }
  /** Arpa: una mano a cada lado de las cuerdas. El pulgar va arriba y en la más aguda; índice, medio y anular bajan hacia las graves. */
  private harp(front: boolean, midis: number[]): GripArgs {
    const P = this.m.parts, all = [...P.keys()].map((k) => Number(k.slice(1))).sort((a, b) => a - b), k = front ? 1 : -1, u = this.u, X = (m: number) => P.get(`N${m}`)!.rest.x, l = midis.slice().sort((a, b) => b - a).slice(0, 4), home = front ? 67 : 48, mid = l[0] ?? (front ? this.seen.R : this.seen.L) ?? home; if (l.length) front ? (this.seen.R = mid) : (this.seen.L = mid);
    const i0 = all.indexOf(mid), y0 = Math.min(1.5, P.get(`N${mid}`)!.rest.y + 0.3), tips: Tips = [], used = new Set<number>(); let last = X(mid);
    for (let f = 0; f < 4; f++) { const m = l.length === 1 && f !== 1 ? undefined : l.length === 1 ? l[0] : l[f], on = m !== undefined, x = on ? X(m) : X(all[Math.max(0, Math.min(all.length - 1, i0 + (l.length === 1 ? 1 : 0) - f * 1))] ?? mid); if (on) used.add(m); last = Math.min(last, x); tips.push({ f, soft: !on, t: V(on ? x : last, y0 + [1.5, 0.35, -0.35, -1][f] * u * 0.9, k * (on ? 0.02 + PAD * 0.6 * u : 0.75 * u)) }); }
    tips.push({ f: 4, soft: true, t: V(last - 0.2 * u, y0 - 2 * u, k * 1.6 * u) }); return { tips, F: V(-1, -0.12, -k * 0.22), N: V(-0.15, 0, -k), thumb: V(0, 1, 0), unit: this.unit, floor: 99 };
  }
  private seen: { L?: number; R?: number } = {};
  private get u() { return this.unit * handSize * 0.01; }
  private wood(hand: "L" | "R", down: Set<string>): GripArgs {
    const P = this.m.parts, mine = [...P].filter(([, p]) => p.hand === hand && p.mats.length), tips: Tips = [], up = 0.13 + 0.3 * this.u;
    for (const f of [1, 2, 3, 4]) { const home = mine.find(([, p]) => p.tag === String(f)), on = mine.find(([k, p]) => p.tag === String(f) && down.has(k)), p = on ?? home; if (p) tips.push({ f, soft: !on, t: p[1].rest.clone().add(on ? p[1].press : V()).add(V(0, 0, on ? up : up + 0.8 * this.u)) }); }
    const mid = tips[1]?.t ?? V(); tips.push({ f: 0, soft: true, t: V(mid.x - 0.4 * this.u, 0, -1.4 * this.u) });
    return { tips, F: V(0.05, hand === "L" ? -1 : 1, hand === "L" ? 0.75 : 0.05), N: V(0, 0, -1), thumb: V(-1, 0, 0), unit: this.unit, floor: 99 };
  }
  private valves(down: Set<string>): GripArgs {
    const horn = this.id === "horn", tips: Tips = [1, 2, 3].map((f) => { const k = `V${f}`, p = this.m.parts.get(k)!, on = down.has(k); return { f, soft: false, t: p.rest.clone().add(on ? p.press : V()).add(horn ? V(0.05, 0.25, 0.1 + 0.55 * this.u) : V(0, 0.42 + 0.55 * this.u, 0)) }; });
    if (horn) { const t = this.m.parts.get("T")!; tips.push({ f: 0, soft: true, t: t.rest.clone().add(down.has("T") ? t.press : V()).add(V(0, 0, 0.2)) }); return { tips, F: V(0.1, -1, -0.35), N: V(0, 0, -1), thumb: V(-1, 0, 0), unit: this.unit, floor: 99 }; }
    const a = this.m.parts.get("V1")!.rest; tips.push({ f: 0, soft: true, t: V(a.x - 0.5 * this.u, a.y - 3.2 * this.u, a.z + 1.2 * this.u) }); return { tips, F: V(0.55, 0.45, -0.75), N: V(0.1, -1, -0.45), thumb: V(-1, 0, 0), unit: this.unit, floor: 99 };
  }
  private keys(down: string[]): GripArgs {
    const P = this.m.parts, midis = down.map((k) => Number(k.slice(1))).filter((x) => P.has(`N${x}`)).sort((a, b) => a - b), w = P.get("N62")!.rest.x - P.get("N60")!.rest.x, x = (k: number) => P.get(`N${k}`)!.rest.x; let f: number[];
    if (midis.length > 1) { f = chordFingers(midis); this.anchor = x(midis[0]) - (Math.max(1, f[0]) - 1) * w; }
    else if (midis.length) { const q = x(midis[0]); let a = this.anchor; if (a === null || q < a - 0.1 * w || q > a + 4.1 * w) a = a !== null && q > a ? q - 4 * w : q; this.anchor = a; f = [Math.max(1, Math.min(5, Math.round((q - a) / w) + 1))]; } else { f = []; this.anchor ??= x(60); }
    const y = P.get("N60")!.rest.y, z = P.get("N60")!.rest.z, tips: Tips = []; for (let i = 1; i <= 5; i++) { const k = f.indexOf(i), p = k >= 0 ? P.get(`N${midis[k]}`)! : null, black = !!p && [1, 3, 6, 8, 10].includes(midis[k] % 12); tips.push(p ? { f: i - 1, t: V(p.rest.x, black ? p.rest.y - 0.15 : y - 0.4, p.rest.z + 0.09 + PAD * this.u) } : { f: i - 1, soft: true, t: V(this.anchor! + (i - 1) * w, y - 0.4, z + 0.35 + PAD * this.u + 0.8 * this.u) }); }
    return { tips, F: V(0.05, 1, -0.25), N: V(0, 0, -1), thumb: V(-1, 0, 0), unit: this.unit, floor: 99 };
  }
  private buttons(down: string[]): GripArgs {
    const P = this.m.parts, on = down.map((k) => P.get(k)).filter((p): p is Part => !!p).sort((a, b) => a.rest.x - b.rest.x), w = 0.76, xs = on.map((p) => p.rest.x); let a = this.anchor ?? -1.2; if (xs.length) { if (xs[0] < a - 0.1) a = xs[0]; if (xs[xs.length - 1] > a + 3.1 * w) a = xs[xs.length - 1] - 3 * w; } this.anchor = a;
    const tips: Tips = []; let last = 0; for (const p of on) { const f = Math.max(last + 1, Math.min(4, Math.round((p.rest.x - a) / w) + 1)); if (f > 4) break; last = f; tips.push({ f, t: p.rest.clone().add(p.press).add(V(0, 0, 0.12 + PAD * this.u)) }); }
    for (let f = 1; f <= 4; f++) if (!tips.some((t) => t.f === f)) tips.push({ f, soft: true, t: V(a + (f - 1) * w, on[0]?.rest.y ?? 1.14, 0.6 + 1.3 * this.u) });
    return { tips, F: V(0.05, 1, -0.25), N: V(0, 0, -1), thumb: V(-1, 0, 0), unit: this.unit, floor: 99 };
  }
  show(down: Set<string>, snap = false) {
    const ks = [...down]; if (this.fam === "wood") { this.L!.set(this.wood("L", down), snap); this.R!.set(this.wood("R", down), snap); } else if (this.fam === "valves") this.R!.set(this.valves(down), snap); else if (this.fam === "harp") { const l = ks.map((k) => Number(k.slice(1))).filter((x) => this.m.parts.has(`N${x}`)), hi = l.filter((x) => x >= 60), lo = l.filter((x) => x < 60); this.R!.set(this.harp(true, hi), snap); this.L!.set(this.harp(false, lo), snap); } else if (this.R) this.R.set(this.id === "accordion_btn" ? this.buttons(ks.filter((k) => k[0] === "B")) : this.keys(ks.filter((k) => k[0] === "N")), snap); this.kick(500);
  }
  private get all() { return [this.L, this.R, ...this.fixed].filter((h): h is GripHand => !!h); }
  /** Para medir: las manos que aprietan algo. */ get now() { return [this.L, this.R].filter((h): h is GripHand => !!h).map((h) => h.now); }
  visible(on: boolean) { for (const h of this.all) h.group.visible = on; }
  step(pace: number) { return this.all.map((h) => h.step(pace)).some(Boolean); }
  finish() { this.all.forEach((h) => h.rest()); }
  /** ¿Este modelo tiene manos? */ get any() { return this.all.length > 0; }
}
