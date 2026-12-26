// La mano como mecanismo: huesos, límites y postura. Aquí no se dibuja nada, así que se puede probar y medir sin pantalla.
// La palma y los dedos se resuelven juntos (mínimos cuadrados amortiguados): primero la mano se acomoda al acorde y los
// dedos hacen el resto, como al tocar. Cuida que la yema llegue, que los dedos no se encimen ni atraviesen el mástil y
// que las articulaciones queden en su rango. La postura no depende de la anterior: el mismo acorde da la misma mano.
import * as THREE from "three";

type V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Bone { name: string; p: V3; q: THREE.Quaternion }
export const FIN = ["thumb", "index-finger", "middle-finger", "ring-finger", "pinky-finger"] as const;
/** Un giro: articulación, eje en reposo, límites y lo natural (radianes, contados desde el reposo del modelo). */
export interface Dof { joint: number; axis: V3; lo: number; hi: number; nat: number }

/** Un dedo: del metacarpo a la punta. */
export class Finger {
  readonly names: string[]; readonly p: V3[]; readonly q: THREE.Quaternion[]; readonly dofs: Dof[] = []; /** primer giro en el vector de la mano */ at = 0;
  constructor(bones: Map<string, Bone>, readonly name: string) {
    const thumb = name === "thumb";
    this.names = (thumb ? ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"] : ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"]).map((s) => `${name}-${s}`);
    const B = this.names.map((n) => bones.get(n)!); this.p = B.map((b) => b.p.clone()); this.q = B.map((b) => b.q.clone());
    const flex = (j: number) => { const a = v3(1, 0, 0).applyQuaternion(this.q[j]), d = this.p[j + 1].clone().sub(this.p[j]), m = d.clone().applyAxisAngle(a, 0.1).sub(d); return m.dot(v3(0, -1, 0).applyQuaternion(this.q[j])) > 0 ? a : a.negate(); };
    // Cuánto viene doblada ya en reposo cada articulación, para que los límites sean los de una mano y no los del modelo.
    const bent = (j: number) => { const a = flex(j), u = this.p[j].clone().sub(this.p[j - 1]).projectOnPlane(a), w = this.p[j + 1].clone().sub(this.p[j]).projectOnPlane(a); return Math.atan2(u.clone().cross(w).dot(a), u.dot(w)); };
    const D = (joint: number, axis: V3, lo: number, hi: number, nat: number, r = 0) => this.dofs.push({ joint, axis, lo: lo - r, hi: hi - r, nat: nat - r });
    const side = (j: number) => v3(0, 1, 0).applyQuaternion(this.q[j]);
    if (thumb) { D(0, side(0), -0.8, 0.8, 0); D(0, flex(0), -0.6, 0.9, 0.1); D(1, flex(1), -0.3, 1, 0.2, bent(1)); D(2, flex(2), -0.35, 1.3, 0.25, bent(2)); }
    else { const w = name === "middle-finger" ? 0.42 : 0.55; D(1, side(1), -w, w, 0); D(1, flex(1), -0.45, 1.6, 0.55, bent(1)); D(2, flex(2), -0.12, 1.95, 0.8, bent(2)); D(3, flex(3), -0.4, 1.35, 0.5, bent(3)); }
  }
  get tip() { return this.p.length - 1; }
}

const Q = new THREE.Quaternion(), T = v3(), T2 = v3();
/** Esqueleto de una mano, con su marco de reposo. Los huesos vienen en metros. */
export class Hand {
  readonly fingers: Finger[]; readonly n: number;
  readonly F0: V3; readonly N0: V3; readonly B0: V3; readonly K0: V3; readonly thumbSide: number;
  constructor(readonly bones: Map<string, Bone>) {
    this.fingers = FIN.map((f) => new Finger(bones, f)); let n = 6; for (const f of this.fingers) { f.at = n; n += f.dofs.length; } this.n = n;
    const P = (k: string) => bones.get(k)!.p, mid = P("middle-finger-phalanx-proximal");
    this.K0 = FIN.slice(1).reduce((a, f) => a.add(P(`${f}-phalanx-proximal`)), v3()).multiplyScalar(0.25);
    this.F0 = mid.clone().sub(P("wrist")).normalize();
    const palm = v3(0, -1, 0).applyQuaternion(bones.get("middle-finger-phalanx-proximal")!.q);
    this.N0 = palm.addScaledVector(this.F0, -palm.dot(this.F0)).normalize(); this.B0 = this.F0.clone().cross(this.N0);
    this.thumbSide = Math.sign(P("thumb-phalanx-proximal").clone().sub(mid).dot(this.B0)) || 1;
  }
}

/** Una postura: dónde están los nudillos, hacia dónde mira la mano, su escala (unidades por metro) y los giros. */
export interface Pose { K: V3; R: THREE.Quaternion; s: number; th: number[] }
export function basis(h: Hand, F: V3, N: V3) {
  const f = F.clone().normalize(), n = N.clone().addScaledVector(f, -N.dot(f)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, n, f.clone().cross(n)).multiply(new THREE.Matrix4().makeBasis(h.F0, h.N0, h.B0).transpose()));
}
/** Dedo ya puesto: cada articulación en el mundo, y el eje y centro de cada giro. */
export interface Placed { j: V3[]; ax: V3[]; o: V3[]; rot: THREE.Quaternion[] }
export function place(h: Hand, p: Pose): Placed[] {
  return h.fingers.map((f) => {
    const j: V3[] = [], ax: V3[] = [], o: V3[] = [], rot: THREE.Quaternion[] = [], r = p.R.clone(), at = f.p[0].clone().sub(h.K0).multiplyScalar(p.s).applyQuaternion(p.R).add(p.K); let k = 0;
    for (let b = 0; b < f.p.length; b++) {
      if (b) at.add(T.copy(f.p[b]).sub(f.p[b - 1]).multiplyScalar(p.s).applyQuaternion(r));
      j.push(at.clone());
      for (; k < f.dofs.length && f.dofs[k].joint === b; k++) { ax.push(f.dofs[k].axis.clone().applyQuaternion(r)); o.push(at.clone()); r.multiply(Q.setFromAxisAngle(f.dofs[k].axis, p.th[f.at - 6 + k])); }
      rot.push(r.clone());
    }
    return { j, ax, o, rot };
  });
}

// ---------- resolver ----------
/** Suma de cuadrados que se va armando: filas (gradiente · cambio = −residuo). */
class System {
  A: Float64Array; b: Float64Array; cost = 0; private row: Float64Array;
  constructor(readonly h: Hand, readonly pose: Pose, readonly pl: Placed[], readonly u: number) { const n = h.n; this.A = new Float64Array(n * n); this.b = new Float64Array(n); this.row = new Float64Array(n); }
  /** Fila «residuo r con peso w», cuyo gradiente es mover el punto `p` (del dedo f, tras la articulación b) hacia `d`. */
  private grad(p: V3, f: number, b: number, d: V3, k: number) {
    const g = this.row; g[0] += k * d.x * this.u; g[1] += k * d.y * this.u; g[2] += k * d.z * this.u;
    T.copy(p).sub(this.pose.K).cross(d); g[3] += k * T.x; g[4] += k * T.y; g[5] += k * T.z;
    if (f < 0) return; const F = this.h.fingers[f], q = this.pl[f];
    for (let i = 0; i < F.dofs.length; i++) if (F.dofs[i].joint <= b) g[F.at + i] += k * T.copy(p).sub(q.o[i]).cross(d).dot(q.ax[i]);
  }
  private add(r: number, w: number) {
    const g = this.row, n = this.h.n, A = this.A, w2 = w * w; this.cost += w2 * r * r;
    for (let i = 0; i < n; i++) { const x = g[i]; if (!x) continue; this.b[i] -= w2 * x * r; for (let j = i; j < n; j++) A[i * n + j] += w2 * x * g[j]; } g.fill(0);
  }
  /** El punto debe quedar a `r` (cm) del deseado, medido en la dirección d. */
  along(p: V3, f: number, b: number, d: V3, r: number, w: number) { this.grad(p, f, b, d, 1 / this.u); this.add(r, w); }
  point(p: V3, f: number, b: number, t: V3, w: [number, number, number]) { for (let k = 0; k < 3; k++) if (w[k]) this.along(p, f, b, AX[k], (p.getComponent(k) - t.getComponent(k)) / this.u, w[k]); }
  /** Dos puntos de dedos distintos no se acercan a menos de `min` cm. */
  apart(p: V3, f: number, b: number, q: V3, g: number, c: number, min: number, w: number) { const d = T2.copy(p).sub(q), L = d.length() / this.u; if (L >= min || L < 1e-6) return; const n = d.clone().normalize(); this.grad(p, f, b, n, 1 / this.u); this.grad(q, g, c, n, -1 / this.u); this.add(L - min, w); }
  /** Dirección de la última falange: su parte a lo largo de `d` cerca de `v`. */
  aim(dir: V3, f: number, d: V3, v: number, w: number) { const F = this.h.fingers[f], q = this.pl[f], g = this.row, c = T2.copy(dir).cross(d); g[3] += c.x; g[4] += c.y; g[5] += c.z; for (let i = 0; i < F.dofs.length; i++) g[F.at + i] += c.dot(q.ax[i]); this.add(dir.dot(d) - v, w); }
  scalar(i: number, r: number, w: number, j = -1, k = 0) { this.row[i] = 1; if (j >= 0) this.row[j] = k; this.add(r, w); }
  /** Paso de Levenberg–Marquardt. */
  solve(lam: number): Float64Array | null {
    const n = this.h.n, L = new Float64Array(n * n), y = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = this.A[j * n + i] + (i === j ? lam * (1 + this.A[i * n + i]) : 0); for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; if (i === j) { if (s <= 0) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j]; }
    for (let i = 0; i < n; i++) { let s = this.b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k]; y[i] = s / L[i * n + i]; }
    return y;
  }
}
const AX = [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)];

export type Build = (s: System, pl: Placed[], pose: Pose) => void;
/** Punto más cercano entre dos tramos de dedo. */
function closest(a: V3, b: V3, c: V3, d: V3): [V3, V3] {
  const u = b.clone().sub(a), w = d.clone().sub(c), r = a.clone().sub(c), A = u.dot(u), E = w.dot(w), f = w.dot(r), c1 = u.dot(r), B = u.dot(w), den = A * E - B * B; const cl = (x: number) => Math.max(0, Math.min(1, x));
  let s = den > 1e-9 ? cl((B * f - c1 * E) / den) : 0, t = (B * s + f) / E; if (t < 0) { t = 0; s = cl(-c1 / A); } else if (t > 1) { t = 1; s = cl((B - c1) / A); } return [a.clone().addScaledVector(u, s), c.clone().addScaledVector(w, t)];
}
/** Grueso de un dedo (cm): lo menos que se acercan dos ejes. Se tocan, pero no se enciman. */
export const THICK = 1.3;
/** Entre yemas: la carne cede y se pueden juntar un poco más. */
const TIPS = 1.1;
/** Lleva la postura al mínimo. `reg`: pesos para no alejarse de la colocación de partida. */
export function solve(h: Hand, start: Pose, build: Build, reg = { x: 0.35, y: 0.3, z: 0.3, r: [0.8, 0.7, 0.8] as [number, number, number] }, iters = 90): Pose {
  const u = start.s * 0.01, off = new Float64Array(6); let pose = start;
  const make = (p: Pose, o: Float64Array) => {
    const pl = place(h, p), s = new System(h, p, pl, u);
    s.scalar(0, o[0], reg.x); s.scalar(1, o[1], reg.y); s.scalar(2, o[2], reg.z); for (let k = 0; k < 3; k++) s.scalar(3 + k, o[3 + k], reg.r[k]);
    h.fingers.forEach((f, i) => { f.dofs.forEach((d, k) => s.scalar(f.at + k, p.th[f.at - 6 + k] - d.nat, k ? 0.22 : 0.5)); if (i) { const t = f.at + 3, a = f.dofs; s.scalar(t, p.th[t - 6] - a[3].nat - 0.6 * (p.th[t - 7] - a[2].nat), 0.5, t - 1, -0.6); } });
    // Dedos vecinos: ninguno atraviesa a otro (falanges media y última contra las tres del vecino).
    for (let a = 1; a < 5; a++) for (let b = a + 1; b < Math.min(5, a + 3); b++) for (let i = 1; i < 4; i++) for (let j = 1; j < 4; j++) { if (i === 1 && j === 1) continue; const [x, y] = closest(pl[a].j[i], pl[a].j[i + 1], pl[b].j[j], pl[b].j[j + 1]); s.apart(x, a, i, y, b, j, i === 3 && j === 3 ? TIPS : THICK, 7); }
    build(s, pl, p); return s;
  };
  let sys = make(pose, off), lam = 0.01;
  for (let it = 0; it < iters; it++) {
    const dx = sys.solve(lam); if (!dx) { lam *= 10; continue; }
    const o = off.slice(), th = pose.th.slice(); let big = 0;
    for (let k = 0; k < 6; k++) { const m = k < 3 ? 2 : 0.4; dx[k] = Math.max(-m, Math.min(m, dx[k])); o[k] += dx[k]; big = Math.max(big, Math.abs(dx[k])); }
    for (const f of h.fingers) f.dofs.forEach((d, k) => { const i = f.at - 6 + k, n = Math.max(d.lo, Math.min(d.hi, th[i] + Math.max(-0.5, Math.min(0.5, dx[i + 6])))); big = Math.max(big, Math.abs(n - th[i])); th[i] = n; });
    const w = v3(dx[3], dx[4], dx[5]), a = w.length(), next: Pose = { K: pose.K.clone().add(v3(dx[0], dx[1], dx[2]).multiplyScalar(u)), R: a > 1e-9 ? new THREE.Quaternion().setFromAxisAngle(w.multiplyScalar(1 / a), a).multiply(pose.R) : pose.R.clone(), s: pose.s, th };
    const n = make(next, o); if (n.cost < sys.cost) { const gain = sys.cost - n.cost; sys = n; pose = next; off.set(o); lam = Math.max(1e-5, lam * 0.35); if (big < 1e-3 || gain < 1e-6 * n.cost) break; } else { lam *= 5; if (lam > 1e6) break; }
  }
  return pose;
}

const sideOf = (F: V3, N: V3, thumb: V3) => Math.sign(F.cross(N).dot(thumb)) || 1;
/** Lado del pulgar que hace falta: en un diapasón con las agudas de ese lado, y en cada mano del piano. */
export const fretSide = (sd: number) => sideOf(v3(0.1, 1, -0.35 * sd), v3(0.1, 0, -sd), v3(-1, 0, 0)), keySide = (right: boolean) => sideOf(v3(0, -0.12, -1), v3(0, -1, 0), v3(right ? -1 : 1, 0, 0));

// ---------- diapasón ----------
export interface FretArgs { fretX: (f: number) => number; zOf: (s: number, x: number) => number; /** lado de las cuerdas agudas (±1) */ side: number; halfW: (x: number) => number; pos: number; press: Map<number, { s: number; f: number }>; barre: number[]; strings: number; /** unidades del dibujo por metro (del largo real de la cuerda) */ unit: number; /** revés del mástil */ back?: number;
  /** dedos que ya están sobre su nota sin pisar todavía (cm arriba) */ up?: Map<number, number>; /** a dónde irá cada dedo libre en el golpe que sigue */ near?: Map<number, { s: number; f: number }>; /** corrimiento a lo ancho de lo que se pisa (cuerda estirada) */ pull?: Map<number, number> }
/** Del eje del dedo a la cuerda que pisa (cm). */
export const PAD = 0.6;
const STR = 0.09;
export interface Zone { t: V3; x0: number; x1: number }
/** A dónde va cada yema: la cuerda es exacta; a lo largo del traste puede pisar un poco más atrás para dejar lugar a otro dedo. */
export function fretTargets(o: FretArgs, u: number): Map<number, Zone> {
  const m = new Map<number, Zone>();
  for (const [f, p] of o.press) { if (f === 1 && o.barre.length > 1) continue; const x1 = o.fretX(p.f), x0 = o.fretX(Math.max(0, p.f - 1)), x = (x1 + x0) / 2 + (x1 - x0) * 0.42; m.set(f, { t: v3(x, STR + (PAD + (o.up?.get(f) ?? 0)) * u, o.zOf(p.s, x) + (o.pull?.get(f) ?? 0)), x0: Math.min(x, x0 + 0.55 * u), x1: x }); }
  return m;
}
export function poseFret(h: Hand, o: FretArgs, size = 1): Pose {
  const s = o.unit * size, u = s * 0.01, sd = o.side, up = v3(0, 1, 0), tg = fretTargets(o, u), bar = o.barre.length > 1, bx = o.fretX(Math.max(1, o.pos)) - 0.25 * u, back = o.back ?? -0.45;
  const home = [0, 1, 2, 3].map((k) => o.fretX(Math.max(1, o.pos + k))), near = new Map([...(o.near ?? [])].filter(([f]) => !tg.has(f) && !(bar && f === 1)).map(([f, p]) => { const x = o.fretX(p.f); return [f, v3(x, STR + (PAD + 0.75) * u, o.zOf(p.s, x))] as const; }));
  // De partida: los nudillos junto a la orilla de las agudas, a la altura de lo que se pisa.
  const xs = [...tg].map(([f, { t }]) => t.x - (f - 2.5) * 2 * u); if (bar) xs.push(bx + 3 * u);
  const xc = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : (home[0] + home[3]) / 2, zs = [...tg.values()].map(({ t }) => t.z * sd), far = zs.length || bar ? Math.min(...zs, ...(bar ? [Math.min(...o.barre.map((k) => o.zOf(k, bx) * sd))] : [])) : 0, hw = o.halfW(Math.max(0, xc));
  const reach = (hw - far) / u; // cuánto hay que cruzar, en cm
  const K = v3(xc, (0.2 + Math.max(0, reach - 3) * 0.25) * u, sd * (hw + (3.2 - Math.min(1.6, reach * 0.3)) * u));
  const F = v3(0.1, 1, -0.35 * sd), N = v3(0.1, 0, -sd), start: Pose = { K, R: basis(h, F, N), s, th: h.fingers.flatMap((f) => f.dofs.map((d) => d.nat)) };
  const barZ = bar ? Math.min(...o.barre.map((k) => o.zOf(k, bx) * sd)) - 0.5 * u : 0, last = v3(), bz = barreZone(o, u);
  return solve(h, start, (y, pl) => {
    pl.forEach((p, i) => {
      const n = p.j.length - 1, tip = p.j[n];
      if (i === 0) {
        // Pulgar: detrás del mástil, a la altura del índice y el medio, asomando hacia las graves.
        y.point(tip, 0, n, v3(K.x - 0.6 * u, back - 0.75 * u, -sd * hw * 0.55), [0.5, 1.4, 0.7]);
        for (let b = 1; b <= n; b++) { const q = p.j[b]; if (q.z * sd < hw + 0.4 * u && q.y > back - 0.7 * u && q.z * sd > -hw - 0.5 * u) y.along(q, 0, b, up, (q.y - back + 0.7 * u) / u, 6); }
        return;
      }
      const t = tg.get(i), flat = i === 1 && bar;
      if (flat) {
        y.point(tip, 1, n, v3(bx, STR + PAD * u, barZ * sd), [1.5, 26, 12]); if (tip.x < bz[0]) y.along(tip, 1, n, AX[0], (tip.x - bz[0]) / u, 16); if (tip.x > bz[1]) y.along(tip, 1, n, AX[0], (tip.x - bz[1]) / u, 16);
        for (let b = 1; b < n; b++) for (const k of [0, 0.5]) { const q = last.copy(p.j[b]).lerp(p.j[b + 1], k); if (q.z * sd < hw + 0.2 * u) { y.along(q, 1, b, up, (q.y - STR - PAD * u) / u, 14); y.along(q, 1, b, AX[0], (q.x - bx) / u, 1.5); if (q.x < bz[0]) y.along(q, 1, b, AX[0], (q.x - bz[0]) / u, 16); if (q.x > bz[1]) y.along(q, 1, b, AX[0], (q.x - bz[1]) / u, 16); } }
      } else if (t) { y.point(tip, i, n, t.t, [1.2, 28, 28]); if (tip.x < t.x0) y.along(tip, i, n, AX[0], (tip.x - t.x0) / u, 20); if (tip.x > t.x1) y.along(tip, i, n, AX[0], (tip.x - t.x1) / u, 28); y.aim(last.copy(tip).sub(p.j[n - 1]).normalize(), i, up, -0.82, 1.1); }
      else {
        // Dedo libre: si toca en el golpe que sigue, ya espera sobre su cuerda; si no, descansa cerca, sin estorbar.
        const q = near.get(i); if (q) y.point(tip, i, n, q, [0.7, 0.9, 0.7]); else y.point(tip, i, n, v3(home[i - 1], STR + 1.6 * u, sd * (far + hw) / 2), [0.3, 0.4, 0.2]); const m = STR + (q ? 1.05 : 1.2) * u; if (tip.y < m) y.along(tip, i, n, up, (tip.y - m) / u, 8);
      }
      // Nada atraviesa el diapasón: las falanges pasan por encima y los nudillos quedan fuera de la orilla.
      if (!flat) for (let b = 1; b < n; b++) for (const k of [0, 0.5]) { const q = last.copy(p.j[b]).lerp(p.j[b + 1], k); if (b === n - 1 && k) continue; const m = STR + (b === 1 ? 0.9 : 1) * u; if (q.z * sd < hw + 0.3 * u && q.y < m) y.along(q, i, b, up, (q.y - m) / u, 5); }
      const q = p.j[1], zmin = hw + (flat ? 0.2 : 1.1) * u; if (q.z * sd < zmin && q.y < STR + 1.4 * u) y.along(q, i, 0, AX[2], (q.z * sd - zmin) / u * sd, 5);
    });
  });
}

// ---------- teclado ----------
export interface KeyArgs { /** tecla blanca bajo el pulgar cuando no toca nada */ anchor: number; keyW: number; press: Map<number, number>; xOf: (m: number) => number; isBlack: (m: number) => boolean }
const TOP = 0.1, BTOP = 0.28;
/** Dónde puede ir la yema: a lo ancho y alto exactos; a lo largo de la tecla, en su zona. */
export function keyTargets(o: KeyArgs, u: number): Map<number, { t: V3; z0: number; z1: number }> {
  const m = new Map<number, { t: V3; z0: number; z1: number }>(), some = [...o.press.values()].some(o.isBlack);
  for (const [f, k] of o.press) { const b = o.isBlack(k); m.set(f, b ? { t: v3(o.xOf(k), BTOP + PAD * u, 0.02), z0: -0.5, z1: 0.14 } : { t: v3(o.xOf(k), TOP + PAD * u, some ? 0.32 : f === 1 || f === 5 ? 0.5 : 0.4), z0: 0.24, z1: 0.7 }); }
  return m;
}
export function poseKeys(h: Hand, o: KeyArgs, right: boolean, size = 1): Pose {
  const s = (o.keyW / 0.0235) * size, u = s * 0.01, dir = right ? 1 : -1, tg = keyTargets(o, u), up = v3(0, 1, 0), last = v3();
  const home = [0, 1, 2, 3, 4].map((k) => o.anchor + dir * k * o.keyW), xs = [...tg].map(([f, t]) => t.t.x - dir * (f - 3) * 1.9 * u), xc = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : home[2], black = [...o.press.values()].some(o.isBlack);
  const start: Pose = { K: v3(xc + dir * 0.4 * u, TOP + 5 * u, (black ? 0.42 : 0.55) + 4.6 * u), R: basis(h, v3(0, -0.12, -1), v3(0, -1, 0)), s, th: h.fingers.flatMap((f) => f.dofs.map((d) => d.nat)) };
  return solve(h, start, (y, pl) => pl.forEach((p, i) => {
    const n = p.j.length - 1, tip = p.j[n], t = tg.get(i + 1);
    if (t) { y.point(tip, i, n, t.t, [28, 28, 0.8]); if (tip.z < t.z0) y.along(tip, i, n, AX[2], (tip.z - t.z0) / u, 20); if (tip.z > t.z1) y.along(tip, i, n, AX[2], (tip.z - t.z1) / u, 20); if (i) y.aim(last.copy(tip).sub(p.j[n - 1]).normalize(), i, up, -0.75, 0.8); }
    else { const m = BTOP + 0.8 * u; y.point(tip, i, n, v3(home[i], TOP + 1.6 * u, 0.45), [tg.size ? 0.12 : 0.6, 0.4, 0.3]); if (tip.y < m) y.along(tip, i, n, up, (tip.y - m) / u, 6); }
    for (let b = i ? 1 : 0; b < n; b++) { const q = p.j[b], m = TOP + (b === n - 1 ? 1.1 : 1.6) * u; if (q.y < m) y.along(q, i, b, up, (q.y - m) / u, 5); }
  }), { x: 0.2, y: 0.35, z: 0.25, r: [1.6, 1, 2] });
}

// ---------- agarre: cada dedo a su punto (llaves, cuerdas que se pulsan, vara, arco, fuelle) ----------
export interface GripArgs { /** hacia dónde queda el codo */ arm?: V3;
  /** dedo (0 pulgar … 4 meñique) → dónde va la yema; `soft` = solo descansa cerca */ tips: { f: number; t: V3; soft?: boolean }[];
  /** hacia dónde apuntan los dedos y hacia dónde mira la palma */ F: V3; N: V3; /** de qué lado queda el pulgar */ thumb: V3; unit: number; /** nada baja de aquí (medido hacia la palma) */ floor?: number }
/** Lado del pulgar que pide un agarre: de ahí sale si es la mano izquierda o la derecha. */
export const gripSide = (o: Pick<GripArgs, "F" | "N" | "thumb">) => sideOf(o.F.clone(), o.N, o.thumb);
export function poseGrip(h: Hand, o: GripArgs, size = 1): Pose {
  const s = o.unit * size, u = s * 0.01, N = o.N.clone().normalize(), up = N.clone().negate(), R = basis(h, o.F, o.N), th = h.fingers.flatMap((f) => f.dofs.map((d) => d.nat)), rest: Pose = { K: v3(), R, s, th }, pl0 = place(h, rest), last = v3();
  // La mano empieza donde sus yemas, en reposo, quedan lo más cerca de los puntos. El pulgar pesa poco: se acomoda solo.
  const K = v3(); let W = 0; for (const { f, t, soft } of o.tips) { const w = (f ? 1 : 0.25) * (soft ? 0.5 : 1); K.addScaledVector(t.clone().sub(pl0[f].j[h.fingers[f].tip]), w); W += w; } if (W) K.multiplyScalar(1 / W);
  const deep = o.floor ?? Math.max(...o.tips.map((x) => x.t.dot(N)), 0), by = new Map(o.tips.map((x) => [x.f, x]));
  return solve(h, { K, R, s, th }, (y, pl) => pl.forEach((p, i) => {
    const n = p.j.length - 1, tip = p.j[n], t = by.get(i);
    if (t) y.point(tip, i, n, t.t, t.soft ? [6, 6, 6] : [26, 26, 26]); else if (i && tip.dot(N) > deep - 0.8 * u) y.along(tip, i, n, up, (deep - 0.8 * u - tip.dot(N)) / u, 5);
    // Las falanges no atraviesan lo que se toca.
    for (let b = i ? 1 : 2; b < n; b++) { const q = last.copy(p.j[b]), m = deep - (b === n - 1 ? 0.7 : 1.1) * u; if (i && q.dot(N) > m) y.along(q, i, b, up, (m - q.dot(N)) / u, 5); }
  }), { x: 0.3, y: 0.3, z: 0.3, r: [1.2, 1.2, 1.2] });
}

// ---------- medir ----------
export interface Fault { kind: "lejos" | "encimados"; finger: number; other?: number; /** cm */ d: number }
/** Lo que está mal en una postura: yemas a más de 5 mm de su lugar y dedos que se atraviesan. */
export function measure(h: Hand, p: Pose, want: { finger: number; at: V3; x?: [number, number]; z?: [number, number] }[], bar?: { at: V3[]; x: [number, number] }): { err: number[]; faults: Fault[] } {
  const pl = place(h, p), u = p.s * 0.01, err: number[] = [], faults: Fault[] = [];
  for (const w of want) { const t = pl[w.finger].j[h.fingers[w.finger].tip].clone(), a = w.at.clone(); if (w.x) a.x = Math.max(w.x[0], Math.min(w.x[1], t.x)); if (w.z) a.z = Math.max(w.z[0], Math.min(w.z[1], t.z)); const e = t.distanceTo(a) / u; err.push(e); if (e > 0.5) faults.push({ kind: "lejos", finger: w.finger, d: e }); }
  if (bar) for (const b of bar.at) { let e = Infinity; for (let i = 1; i < 4; i++) { const [x] = closest(pl[1].j[i], pl[1].j[i + 1], v3(bar.x[0], b.y, b.z), v3(bar.x[1], b.y, b.z)); e = Math.min(e, Math.hypot(x.y - b.y, x.z - b.z, x.x < bar.x[0] ? bar.x[0] - x.x : x.x > bar.x[1] ? x.x - bar.x[1] : 0) / u); } err.push(e); if (e > 0.5) faults.push({ kind: "lejos", finger: 1, d: e }); }
  for (let a = 1; a < 5; a++) for (let b = a + 1; b < 5; b++) { let m = 9; for (let i = 2; i < 4; i++) for (let j = 2; j < 4; j++) { const [x, y] = closest(pl[a].j[i], pl[a].j[i + 1], pl[b].j[j], pl[b].j[j + 1]); m = Math.min(m, x.distanceTo(y) / u); } if (m < 1) faults.push({ kind: "encimados", finger: a, other: b, d: m }); }
  return { err, faults };
}
/** Tramo del traste donde el índice acostado puede pisar. */
export const barreZone = (o: FretArgs, u: number): [number, number] => { const f = Math.max(1, o.pos), x = o.fretX(f) - 0.25 * u; return [Math.min(x, o.fretX(f - 1) + 0.9 * u), x + 0.25 * u]; };
/** Las cuerdas que pisa la cejilla, como puntos bajo el índice. */
export const barrePoints = (o: FretArgs, u: number) => { const x = o.fretX(Math.max(1, o.pos)) - 0.25 * u; return o.barre.map((k) => v3(x, STR + PAD * u, o.zOf(k, x))); };
