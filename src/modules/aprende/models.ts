// Piezas de los instrumentos, hechas con código: cuerpos de guitarra acústica, eléctrica y bajo eléctrico,
// clavijeros, micrófonos, puentes; teclado de piano y batería. Texturas de madera, sunburst y platillos
// dibujadas en un canvas (no se descarga nada y no hay licencias de modelos ajenos).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type GuitarModel = "acoustic" | "electric" | "bass";

// ---------- texturas ----------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Veta de madera a lo largo (x): base, franjas onduladas y poros. */
export function woodTex(base: string, dark: string, light: string, seed = 1) {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  return canvasTex(1024, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 140; i++) {
      const y = rnd() * 256, a = 0.04 + rnd() * 0.12, amp = 2 + rnd() * 6, f = 0.004 + rnd() * 0.01, ph = rnd() * 6;
      g.strokeStyle = rnd() < 0.6 ? dark : light; g.globalAlpha = a; g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath();
      for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * f + ph) * amp);
      g.stroke();
    }
    g.globalAlpha = 1;
  }, true);
}
/** Tapa con sunburst: centro claro que oscurece hacia la orilla. */
export function burstTex(center: string, mid: string, edge: string) {
  return canvasTex(512, 512, (g) => {
    const gr = g.createRadialGradient(270, 256, 20, 256, 256, 300);
    gr.addColorStop(0, center); gr.addColorStop(0.55, mid); gr.addColorStop(0.85, edge); gr.addColorStop(1, "#0d0705");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    // Veta suave de la tapa (abeto o aliso).
    g.globalAlpha = 0.07; g.strokeStyle = "#000";
    for (let y = 0; y < 512; y += 6 + (y % 5)) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 3); g.stroke(); }
    g.globalAlpha = 1;
  });
}
/** Platillo: bronce con surcos concéntricos y brillo. */
function cymbalTex() {
  return canvasTex(512, 512, (g) => {
    const gr = g.createRadialGradient(256, 256, 10, 256, 256, 256);
    gr.addColorStop(0, "#f6dc8a"); gr.addColorStop(0.12, "#b88a2e"); gr.addColorStop(0.5, "#d8b25a"); gr.addColorStop(1, "#9a7024");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    g.globalAlpha = 0.18;
    for (let r = 20; r < 256; r += 3) { g.strokeStyle = r % 2 ? "#5a3e10" : "#fff3c4"; g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
    g.globalAlpha = 1;
  });
}

// ---------- materiales ----------
export const MAT = {
  nickel: () => new THREE.MeshStandardMaterial({ color: 0xd6dade, metalness: 1, roughness: 0.22 }),
  chrome: () => new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 1, roughness: 0.08 }),
  black: () => new THREE.MeshPhysicalMaterial({ color: 0x0e0f12, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
  plastic: (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }),
  pearl: () => new THREE.MeshPhysicalMaterial({ color: 0xf4f1e8, roughness: 0.25, sheen: 1, sheenColor: new THREE.Color(0xbfe6ff), iridescence: 0.6 }),
};
/** Material de tapa con la textura ajustada al tamaño de la figura (las UV de una extrusión van en unidades). */
export function topMat(tex: THREE.Texture, x0: number, z0: number, w: number, d: number, gloss = true) {
  const t = tex.clone(); t.needsUpdate = true;
  t.repeat.set(1 / w, 1 / d); t.offset.set(-x0 / w, -z0 / d);
  return gloss ? new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}

// ---------- contornos (en el plano: u a lo largo del mástil hacia el cuerpo, v a lo ancho) ----------
type P = [number, number];
export function outline(pts: P[]) {
  const s = new THREE.Shape();
  const v = pts.map(([u, w]) => new THREE.Vector2(u, w));
  s.moveTo(v[0].x, v[0].y);
  s.splineThru(v.slice(1).concat([v[0]]));
  return s;
}
/** Cuerpo eléctrico de doble corte (diseño propio, genérico). */
const ELECTRIC: P[] = [[1.2, 0.72], [0.2, 1.35], [-0.95, 2.0], [-0.75, 2.45], [0.6, 2.72], [2.4, 2.38], [4.1, 2.55], [6.1, 2.85], [7.55, 2.25], [8.0, 0.7], [8.0, -0.7], [7.55, -2.25], [6.1, -2.85], [4.1, -2.6], [2.5, -2.42], [1.0, -2.7], [-0.15, -2.55], [-0.4, -2.05], [0.3, -1.35], [1.2, -0.72]];
/** Bajo eléctrico: cuerpo más grande y cuernos más largos. */
const BASS: P[] = [[1.3, 0.85], [0.0, 1.55], [-2.0, 2.15], [-1.85, 2.6], [0.4, 2.95], [2.7, 2.55], [4.6, 2.75], [6.8, 3.1], [8.4, 2.4], [8.9, 0.8], [8.9, -0.8], [8.4, -2.4], [6.8, -3.1], [4.6, -2.8], [2.8, -2.6], [1.0, -2.95], [-0.6, -2.75], [-0.9, -2.2], [0.2, -1.5], [1.3, -0.85]];
/** Acústica: figura de ocho con cintura (dreadnought genérica). */
const ACOUSTIC: P[] = [[0, 1.05], [0.15, 2.1], [1.2, 2.75], [2.7, 2.55], [3.9, 2.35], [5.4, 3.35], [7.6, 3.75], [9.1, 2.6], [9.45, 0], [9.1, -2.6], [7.6, -3.75], [5.4, -3.35], [3.9, -2.35], [2.7, -2.55], [1.2, -2.75], [0.15, -2.1], [0, -1.05]];

export interface BodyInfo { group: THREE.Group; topY: number }
/** Cuerpo completo, con su tapa, laterales y herrajes. `x0`: donde empieza (en el eje del mástil).
 *  `bridgeX`: posición del puente (escala). `strings`: posición z de cada cuerda en el puente (grave → aguda). */
export function buildBody(model: GuitarModel, x0: number, bridgeX: number, stringZ: number[], pickupXs: number[], flip: boolean): BodyInfo {
  const g = new THREE.Group();
  // Al acostar la figura, v pasa a z = −v. `flip` la refleja para que el cuerno largo y las perillas queden
  // del lado que toca según la vista (graves arriba o abajo en pantalla).
  const F = (pp: P[]): P[] => (flip ? pp.map(([u, v]) => [u, -v] as P) : pp);
  const Z = (v: number) => (flip ? v : -v);
  const pts = F(model === "acoustic" ? ACOUSTIC : model === "bass" ? BASS : ELECTRIC);
  const shape = outline(pts);
  const depth = model === "acoustic" ? 1.9 : 0.85;
  const us = pts.map((p) => p[0]), vs = pts.map((p) => p[1]);
  const umin = Math.min(...us), umax = Math.max(...us), vmin = Math.min(...vs), vmax = Math.max(...vs);
  if (model === "acoustic") { const hole = new THREE.Path(); hole.absarc(2.55, 0, 0.92, 0, Math.PI * 2, true); shape.holes.push(hole); }
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 48 });
  const top = model === "acoustic" ? burstTex("#f2c47a", "#d58b3c", "#5a2a10") : model === "bass" ? burstTex("#3b5f9a", "#1f3766", "#0b1426") : burstTex("#f7c552", "#c0441b", "#2a0c06");
  const side = model === "acoustic" ? woodTex("#5a2e17", "#2a120a", "#7a4426", 3) : woodTex("#20232a", "#0a0b0d", "#363a44", 4);
  const body = new THREE.Mesh(geo, [topMat(top, umin, vmin, umax - umin, vmax - vmin), new THREE.MeshPhysicalMaterial({ map: side, roughness: 0.35, clearcoat: 0.8 })]);
  // Extruida hacia +z: se acuesta para que la tapa mire hacia arriba (y).
  body.rotation.x = -Math.PI / 2;
  const topY = -0.2;
  body.position.set(x0, topY - depth - 0.08, 0);
  // La tapa (cara de la extrusión en z = depth) queda en y = topY.
  g.add(body);
  // Encuadernado claro en la orilla de la tapa (acústica).
  if (model === "acoustic") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 10, 64), MAT.pearl());
    ring.rotation.x = Math.PI / 2; ring.position.set(x0 + 2.55, topY + 0.01, 0); g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.03, 8, 64), MAT.plastic(0x1a1a1a));
    ring2.rotation.x = Math.PI / 2; ring2.position.set(x0 + 2.55, topY + 0.01, 0); g.add(ring2);
    // Puente de palo de rosa con clavijas.
    const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.12, Math.abs(stringZ[0] - stringZ[stringZ.length - 1]) + 1.6, 3, 0.05), new THREE.MeshStandardMaterial({ map: woodTex("#2a150c", "#120804", "#3d2214", 7), roughness: 0.5 }));
    bridge.position.set(bridgeX + 0.25, topY + 0.06, (stringZ[0] + stringZ[stringZ.length - 1]) / 2); g.add(bridge);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, Math.abs(stringZ[0] - stringZ[stringZ.length - 1]) + 0.3), MAT.plastic(0xf3efe3));
    saddle.position.set(bridgeX, topY + 0.14, bridge.position.z); g.add(saddle);
    for (const z of stringZ) { const pin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), MAT.pearl()); pin.position.set(bridgeX + 0.42, topY + 0.14, z); g.add(pin); }
    // Golpeador en forma de gota, junto a la boca del lado de las cuerdas agudas (sin taparla).
    const pg = new THREE.Shape(); pg.absellipse(0, 0, 1.15, 0.8, 0, Math.PI * 2, false, 0.5);
    const pick = new THREE.Mesh(new THREE.ExtrudeGeometry(pg, { depth: 0.02, bevelEnabled: false, curveSegments: 40 }), new THREE.MeshPhysicalMaterial({ color: 0x2a0d06, roughness: 0.3, clearcoat: 1, transparent: true, opacity: 0.92 }));
    pick.rotation.x = -Math.PI / 2; pick.position.set(x0 + 3.0, topY + 0.005, Z(-1.95)); g.add(pick);
  } else {
    // Golpeador, micrófonos con polos, puente con selletas y perillas.
    const pgPts: P[] = model === "bass" ? [[1.4, 0.95], [0.3, 1.45], [0.1, 1.9], [1.8, 1.95], [5.2, 1.75], [7.0, 1.0], [7.2, -1.6], [5.0, -2.3], [2.2, -1.9], [1.4, -0.95]] : [[1.3, 0.8], [0.4, 1.3], [0.1, 1.8], [1.6, 1.95], [4.6, 1.6], [6.2, 0.8], [6.5, -1.5], [4.6, -2.2], [2.2, -1.85], [1.3, -0.8]];
    const pick = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(F(pgPts)), { depth: 0.03, bevelEnabled: false, curveSegments: 32 }), new THREE.MeshPhysicalMaterial({ color: model === "bass" ? 0x111111 : 0xf4f1e8, roughness: 0.3, clearcoat: 0.7 }));
    pick.rotation.x = -Math.PI / 2; pick.position.set(x0, topY + 0.01, 0); g.add(pick);
    const span = Math.abs(stringZ[0] - stringZ[stringZ.length - 1]);
    for (const px of pickupXs) {
      const pu = new THREE.Mesh(new RoundedBoxGeometry(model === "bass" ? 0.55 : 0.42, 0.18, span + 0.7, 3, 0.07), MAT.black());
      pu.position.set(px, topY + 0.1, (stringZ[0] + stringZ[stringZ.length - 1]) / 2); g.add(pu);
      for (const z of stringZ) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), MAT.nickel()); pole.position.set(px, topY + 0.2, z); g.add(pole); }
    }
    const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.12, span + 0.8, 2, 0.04), MAT.chrome());
    bridge.position.set(bridgeX + 0.3, topY + 0.07, (stringZ[0] + stringZ[stringZ.length - 1]) / 2); g.add(bridge);
    for (const z of stringZ) { const sad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.16), MAT.chrome()); sad.position.set(bridgeX, topY + 0.18, z); g.add(sad); }
    const knobs: P[] = model === "bass" ? [[7.4, -2.1], [7.9, -1.4]] : [[6.0, -1.9], [6.7, -1.55], [7.25, -0.95]];
    for (const [u, v] of knobs) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 24), model === "bass" ? MAT.chrome() : MAT.plastic(0xf4f1e8));
      k.position.set(x0 + u, topY + 0.12, Z(v)); g.add(k);
    }
  }
  return { group: g, topY };
}

/** Clavijero con sus clavijas: 3 + 3 (acústica), 6 en línea (eléctrica) o 4 en línea (bajo). */
export function buildHeadstock(model: GuitarModel, w0: number, stringZ: number[], flip: boolean): THREE.Group {
  const Z = (v: number) => (flip ? v : -v);
  void stringZ;
  const g = new THREE.Group();
  const n = stringZ.length, inline = model !== "acoustic";
  const len = inline ? (model === "bass" ? 3.4 : 2.9) : 2.5;
  const pts: P[] = inline
    ? [[0, -w0 / 2], [-0.6, -w0 / 2 - 0.05], [-len * 0.7, -w0 / 2 - 0.15], [-len, -w0 / 2 + 0.1], [-len - 0.2, w0 / 2 + 0.25], [-len * 0.6, w0 / 2 + 0.55], [-0.5, w0 / 2 + 0.2], [0, w0 / 2]]
    : [[0, -w0 / 2], [-0.4, -w0 / 2 - 0.25], [-len, -w0 / 2 - 0.35], [-len - 0.25, 0], [-len, w0 / 2 + 0.35], [-0.4, w0 / 2 + 0.25], [0, w0 / 2]];
  const head = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(flip ? pts.map(([u, v]) => [u, -v] as P) : pts), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 32 }),
    new THREE.MeshPhysicalMaterial({ map: inline ? woodTex("#d9b27a", "#a77a43", "#f0d4a2", 5) : woodTex("#3a1d0e", "#1c0c05", "#5a3018", 6), roughness: 0.35, clearcoat: 0.9 }));
  head.rotation.x = -Math.PI / 2; head.position.y = -0.2;
  g.add(head);
  // Clavijas: posición sobre el clavijero y botón al lado.
  const mat = MAT.chrome();
  for (let s = 0; s < n; s++) {
    let x: number, z: number, side: number;
    if (inline) { x = -0.55 - (s * (len - 0.9)) / Math.max(1, n - 1); z = Z(w0 / 2 + 0.05); side = Math.sign(z); }
    else { const half = Math.ceil(n / 2), k = s < half ? s : n - 1 - s; x = -0.5 - k * ((len - 0.9) / Math.max(1, half - 1)); side = Math.sign(Z(s < half ? 1 : -1)); z = side * (w0 / 2 - 0.05); }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.35, 12), mat); post.position.set(x, 0.02, z - side * 0.3); g.add(post);
    const gear = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.14, 0.28, 2, 0.04), mat); gear.position.set(x, -0.26, z + side * 0.05); g.add(gear);
    const btn = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.06, 0.42, 2, 0.03), model === "acoustic" ? MAT.pearl() : mat);
    btn.rotation.x = Math.PI / 2; btn.position.set(x, -0.18, z + side * 0.42); g.add(btn);
  }
  return g;
}

// ---------- piano ----------
export function whiteKey() { return new RoundedBoxGeometry(0.225, 0.2, 1.45, 2, 0.025); }
export function blackKey() { return new RoundedBoxGeometry(0.13, 0.2, 0.9, 2, 0.03); }
export const IVORY = 0xf7f3e8, EBONY = 0x121316;
export function pianoCase(width: number): THREE.Group {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new RoundedBoxGeometry(width + 0.7, 0.9, 0.8, 3, 0.08), MAT.black());
  back.position.set(width / 2 - 0.12, 0.3, -1.15); g.add(back);
  const felt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.04, 0.06), new THREE.MeshStandardMaterial({ color: 0x7a0f14, roughness: 0.9 }));
  felt.position.set(width / 2 - 0.12, 0.12, -0.74); g.add(felt);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.5, 1.9, 3, 0.08), MAT.black());
    cheek.position.set(sx < 0 ? -0.32 : width + 0.08, 0.1, -0.15); g.add(cheek);
  }
  const bed = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 0.2, 1.9), MAT.black());
  bed.position.set(width / 2 - 0.12, -0.2, -0.15); g.add(bed);
  return g;
}

// ---------- batería ----------
export function drumShell(r: number, h: number, wrap: number): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true), new THREE.MeshPhysicalMaterial({ color: wrap, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, metalness: 0.2, side: THREE.DoubleSide }));
  g.add(shell);
  const head = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 48), new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: 0.8 }));
  head.rotation.x = -Math.PI / 2; head.position.y = h / 2 + 0.005; g.add(head);
  for (const y of [h / 2, -h / 2]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 10, 56), MAT.chrome()); rim.rotation.x = Math.PI / 2; rim.position.y = y; g.add(rim); }
  // Tensores alrededor.
  const lugs = Math.max(6, Math.round(r * 10));
  for (let i = 0; i < lugs; i++) { const a = (i / lugs) * Math.PI * 2; const lug = new THREE.Mesh(new THREE.BoxGeometry(0.05, h * 0.5, 0.08), MAT.chrome()); lug.position.set(Math.cos(a) * (r + 0.03), 0, Math.sin(a) * (r + 0.03)); lug.rotation.y = -a; g.add(lug); }
  return g;
}
let cymbalTexture: THREE.Texture | null = null;
export function cymbal(r: number): THREE.Group {
  const g = new THREE.Group();
  cymbalTexture ??= cymbalTex();
  const pts = [new THREE.Vector2(0.001, 0.09), new THREE.Vector2(r * 0.18, 0.08), new THREE.Vector2(r * 0.22, 0.03), new THREE.Vector2(r, -0.04), new THREE.Vector2(r, -0.055), new THREE.Vector2(r * 0.22, 0.015), new THREE.Vector2(0.001, 0.06)];
  const geo = new THREE.LatheGeometry(pts, 64);
  // UV radiales para la textura de surcos.
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * r), 0.5 + pos.getZ(i) / (2 * r));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cymbalTexture, metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide }));
  g.add(mesh);
  return g;
}
export function stand(x: number, z: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, h, 10), MAT.chrome()); pole.position.set(x, h / 2, z); g.add(pole);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), MAT.chrome());
    leg.position.set(x + Math.cos(a) * 0.32, 0.18, z + Math.sin(a) * 0.32); leg.rotation.z = Math.cos(a) * 1.0; leg.rotation.x = -Math.sin(a) * 1.0; g.add(leg);
  }
  return g;
}
