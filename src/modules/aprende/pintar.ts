// Pinta la tira en un lienzo: tablatura, partitura o acordes. La misma pintura sirve para la tira fija y para la que va
// junto al mástil, dentro de la escena.
import { actual, ancho, desde, tonos, type Acorde, type Cel, type Tira } from "./tira";
export type Lectura = "tab" | "staff" | "chords";
export interface Pinta { w: number; h: number; pos: number; how: Lectura; /** notas en dos pentagramas */ grand?: boolean; /** clave de fa para lo grave */ bass?: boolean; drums?: boolean; /** semitonos que se suman al leer (la guitarra se escribe una octava arriba) */ shift?: number; flats?: boolean; /** los acordes son estimados, no escritos */ guess?: boolean }
const C = { ink: "#f1e9df", dim: "#b9ab9c", line: "#8a7867", on: "#f0bb55", bg: "rgba(34,27,24,.93)", edge: "#57493e", R: "#7db4ff", L: "#7fd69a" };
const UI = '"Atkinson Hyperlegible Next", system-ui, sans-serif', CIFRA = '"Petaluma Script", "Atkinson Hyperlegible Next", serif';
/** Dónde está la línea de lo que suena, y qué tan ancha es una negra. */
export const cabeza = (w: number) => Math.round(w * (w < 520 ? 0.3 : 0.26));
export const aTick = (x: Tira, w: number, pos: number, px: number) => pos + ((px - cabeza(w)) / ancho(x)) * 960;
type G = CanvasRenderingContext2D;
const txt = (g: G, s: string, x: number, y: number, size: number, c: string, f = UI, w = 700) => { g.font = `${w} ${size}px ${f}`; g.fillStyle = c; g.fillText(s, x, y); };

export function pintar(g: G, x: Tira, o: Pinta) {
  const { w, h, pos } = o, X0 = cabeza(w), k = ancho(x) / 960, xOf = (t: number) => X0 + (t - pos) * k, left = o.how === "tab" && x.lines.some((l) => l.length > 3) ? 74 : 34, t0 = pos - (X0 - left) / k, t1 = pos + (w - X0) / k + 200;
  g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.roundRect(0.5, 0.5, w - 1, h - 1, 14); g.fillStyle = C.bg; g.fill(); g.strokeStyle = C.edge; g.lineWidth = 1; g.stroke(); g.clip(); g.textAlign = "center"; g.textBaseline = "middle";
  const top = 26, now = actual(x.cels, pos), live = now >= 0 && pos < x.cels[now].t + x.cels[now].d ? x.cels[now].t : -1;
  const a = Math.max(0, desde(x.cels, t0) - 2), z = desde(x.cels, t1), seen = x.cels.slice(a, z), sound = (c: Cel) => c.t === live || (c.t < pos && pos < c.t + c.d && c.t >= live - 1);
  // Nombres de los acordes arriba (en la vista de acordes van en grande).
  const cs = x.chords.filter((c) => c.e > t0 && c.t < t1);
  if (o.how !== "chords" && !o.guess) for (const c of cs) { const px = Math.max(left + 14, xOf(c.t)), nx = xOf(c.e); if (nx - px < 18) continue; const cur = c.t <= pos && pos < c.e; g.textAlign = "left"; txt(g, c.name, px - 6, 13, 15, cur ? C.on : C.ink, CIFRA, 400); } g.textAlign = "center";
  const bars = (y0: number, y1: number) => { for (const b of x.bars) if (b.t >= t0 && b.t <= t1) { const px = xOf(b.t) - 9; if (px < left) continue; g.strokeStyle = C.line; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, y0); g.lineTo(px, y1); g.stroke(); txt(g, String(b.n), px, h - 8, 11, C.dim, UI, 600); } };
  if (o.how === "chords") acordes(g, cs, x, o, xOf, left, bars);
  else if (o.how === "tab") tab(g, seen, x, h, xOf, w, left, top, sound, pos, bars);
  else staff(g, seen, h, xOf, w, left, top, sound, pos, o, bars);
  // La línea de lo que suena.
  if (o.how === "chords" && !x.chords.length) { g.restore(); return; }
  const gr = g.createLinearGradient(X0 - 9, 0, X0 + 9, 0); gr.addColorStop(0, "rgba(240,187,85,0)"); gr.addColorStop(0.5, "rgba(240,187,85,.34)"); gr.addColorStop(1, "rgba(240,187,85,0)"); g.fillStyle = gr; g.fillRect(X0 - 9, 20, 18, h - 36); g.fillStyle = C.on; g.fillRect(X0 - 1, 20, 2, h - 36);
  g.restore();
}
function tab(g: G, seen: Cel[], x: Tira, h: number, xOf: (t: number) => number, w: number, left: number, top: number, sound: (c: Cel) => boolean, pos: number, bars: (a: number, b: number) => void) {
  const n = Math.max(1, x.lines.length), y0 = top + 12, gap = Math.min(26, (h - y0 - 30) / Math.max(1, n - 1)), Y = (l: number) => y0 + l * gap, size = Math.min(19, Math.max(12, gap * 0.92)), hot = new Set<number>(), fs = Math.max(9, size * 0.56);
  for (const c of seen) if (sound(c)) for (const m of c.notes) hot.add(m.l);
  for (let l = 0; l < n; l++) { g.strokeStyle = hot.has(l) ? "#a98548" : C.line; g.globalAlpha = hot.has(l) ? 1 : 0.7; g.lineWidth = 1; g.beginPath(); g.moveTo(left, Y(l)); g.lineTo(w, Y(l)); g.stroke(); } g.globalAlpha = 1; bars(Y(0), Y(n - 1));
  // Primero los trazos que unen notas y, encima, los números.
  const nextOn = (i: number, l: number) => { for (let j = i + 1; j < Math.min(seen.length, i + 9); j++) { const m = seen[j].notes.find((q) => q.l === l); if (m) return seen[j]; } return null; };
  seen.forEach((c, i) => { const px = xOf(c.t); for (const m of c.notes) {
    const y = Y(m.l), half = m.s.length * size * 0.29 + 2, on = sound(c), ex = xOf(c.t + c.d) - 10; g.strokeStyle = g.fillStyle = on ? C.on : C.ink;
    if (ex - px - half > 6 && !m.dead) { g.globalAlpha = on ? 0.95 : 0.42; g.lineWidth = on ? 2.6 : 2; g.beginPath(); g.moveTo(px + half, y); g.lineTo(ex, y); g.stroke(); }
    g.globalAlpha = c.t + c.d < pos ? 0.4 : 1; g.lineWidth = 1.5; const d = m.link && nextOn(i, m.l), nx = d ? xOf(d.t) : 0;
    if (d && m.link === "sl") { const up = (d.notes.find((q) => q.l === m.l)?.pitch ?? 0) >= m.pitch; g.beginPath(); g.moveTo(px + half + 1, y + (up ? 4 : -4)); g.lineTo(nx - half - 1, y + (up ? -4 : 4)); g.stroke(); }
    else if (d) { const r = Math.min(9, (nx - px) * 0.3); g.beginPath(); g.moveTo(px, y - size * 0.55); g.quadraticCurveTo((px + nx) / 2, y - size * 0.55 - r, nx, y - size * 0.55); g.stroke(); if (nx - px > 26) txt(g, m.link === "h" ? "H" : "P", (px + nx) / 2, y - size * 0.62 - r * 0.6 - 5, 9, g.strokeStyle as string); }
    if (m.bend) { const bx = px + half + 3, ty = Math.max(top - 2, y - gap * 0.95), mx = Math.max(bx + 8, Math.min(bx + 26, ex)); g.beginPath(); g.moveTo(bx, y - 2); g.quadraticCurveTo(mx, y - 2, mx, ty + 5); g.stroke(); g.beginPath(); g.moveTo(mx, ty + 1); g.lineTo(mx - 3.5, ty + 7); g.lineTo(mx + 3.5, ty + 7); g.fill(); txt(g, tonos(m.bend), mx + 9, ty + 3, 11, g.strokeStyle as string); }
    if (m.vib) { const a = px + half + 3, b = Math.max(a + 14, Math.min(ex, a + 80)); g.beginPath(); for (let q = a; q <= b; q += 1.5) { const yy = y - size * 0.62 + Math.sin((q - a) * 0.9) * 2.4; if (q === a) g.moveTo(q, yy); else g.lineTo(q, yy); } g.stroke(); }
    g.globalAlpha = 1;
  } });
  let lastUp = -99; for (const c of seen) {
    const px = xOf(c.t), on = sound(c), past = !on && c.t + c.d <= pos; g.globalAlpha = px < left + 6 ? 0 : past ? 0.38 : 1;
    if (c.up && px - lastUp > 16) { txt(g, c.up, px, Y(0) - size * 0.5 - 7, 10, on ? C.on : C.dim); lastUp = px; }
    for (const m of c.notes) {
      const y = Y(m.l), s = on ? size * 1.24 : size, t = m.dead ? "×" : m.tie || m.ghost ? `(${m.s})` : m.harm ? `‹${m.s}›` : m.s; g.font = `700 ${s}px ${UI}`; const tw = g.measureText(t).width + 4;
      g.fillStyle = "#241d1a"; g.fillRect(px - tw / 2, y - s * 0.52, tw, s * 1.04); txt(g, t, px, y + 1, s, on ? C.on : m.tie ? C.dim : C.ink); if (m.f && !m.tie && gap >= 15) txt(g, m.f, px + tw / 2 + fs * 0.35, y + s * 0.42, fs, on ? C.on : C.dim);
    }
  } g.globalAlpha = 1;
  g.fillStyle = "#241d1a"; g.fillRect(1, y0 - 12, left - 3, gap * (n - 1) + 24); x.lines.forEach((l, i) => { g.textAlign = "left"; txt(g, l, 9, Y(i) + 1, l.length > 2 ? 10 : 13, hot.has(i) ? C.on : C.dim); }); g.textAlign = "center";
}
const STEP = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]], SH = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]], FL = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
export function grado(m: number, flats?: boolean): [number, number] { const [s, a] = (flats === undefined ? STEP : flats ? FL : SH)[((m % 12) + 12) % 12]; return [Math.floor(m / 12) * 7 + s, a]; }
function staff(g: G, seen: Cel[], h: number, xOf: (t: number) => number, w: number, left: number, top: number, sound: (c: Cel) => boolean, pos: number, o: Pinta, bars: (a: number, b: number) => void) {
  // Renglón de arriba del pentagrama: fa5 en clave de sol, la3 en clave de fa.
  const two = !!o.grand, gap = Math.min(10, (h - top - 24) / (two ? 17 : 11)), F5 = grado(77)[0], A3 = grado(57)[0], ya = top + gap * (two ? 2.4 : 3.6), yb = ya + gap * 7.6;
  const sys = two ? [{ y: ya, d: F5, clef: "𝄞" }, { y: yb, d: A3, clef: "𝄢" }] : [{ y: ya, d: o.bass ? A3 : F5, clef: o.bass ? "𝄢" : "𝄞" }];
  for (const s of sys) for (let i = 0; i < 5; i++) { g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(8, s.y + i * gap); g.lineTo(w, s.y + i * gap); g.stroke(); } bars(sys[0].y, sys[sys.length - 1].y + gap * 4);
  const joined: { x: number; y: number; up: boolean; c: Cel; col: string }[][] = [];
  for (const c of seen) {
    const px = xOf(c.t); if (px < left) continue; const on = sound(c); g.globalAlpha = !on && c.t + c.d <= pos ? 0.4 : 1;
    for (const [i, s] of sys.entries()) {
      const ns = c.notes.filter((m) => !two || (m.hand ?? (m.pitch < 60 ? "L" : "R")) === (i ? "L" : "R")); if (!ns.length) continue;
      const ps = ns.map((m) => { const [d, a] = grado(m.pitch + (o.shift ?? 0), o.flats); return { m, a, y: s.y + ((s.d - d) * gap) / 2 }; }).sort((p, q) => p.y - q.y), col = on ? C.on : two ? (i ? C.L : C.R) : C.ink; g.fillStyle = g.strokeStyle = col;
      let last = -99, side = false; for (const p of ps) {
        g.lineWidth = 1; for (let q = s.y - gap; q >= p.y - 1; q -= gap) { g.beginPath(); g.moveTo(px - gap, q); g.lineTo(px + gap, q); g.stroke(); } for (let q = s.y + gap * 5; q <= p.y + 1; q += gap) { g.beginPath(); g.moveTo(px - gap, q); g.lineTo(px + gap, q); g.stroke(); }
        side = p.y - last < gap * 0.75 ? !side : false; last = p.y; const hx = px + (side ? gap * 1.15 : 0);
        if (p.m.dead) txt(g, "×", hx, p.y, gap * 1.7, col); else { g.save(); g.translate(hx, p.y); g.rotate(-0.35); g.beginPath(); g.ellipse(0, 0, gap * 0.66, gap * 0.46, 0, 0, 7); if (c.dur <= 2) { g.lineWidth = 1.7; g.stroke(); } else g.fill(); g.restore(); }
        if (p.a && !p.m.tie) txt(g, p.a > 0 ? "♯" : "♭", px - gap * 1.55, p.y, gap * 1.6, col); for (let q = 0; q < c.dots; q++) { g.beginPath(); g.arc(hx + gap * (1.2 + q * 0.6), p.y - gap * 0.25, 1.6, 0, 7); g.fill(); }
        if (p.m.f && ps.length === 1) txt(g, p.m.f, px, p.y - gap * 1.5 - (p.y > s.y + gap * 2 ? gap * 3 : 0), 10, C.dim);
      }
      if (c.dur > 1) { const up = (ps[0].y + ps[ps.length - 1].y) / 2 > s.y + gap * 2, e = up ? ps[ps.length - 1].y : ps[0].y, sx = px + (up ? gap * 0.6 : -gap * 0.6), tip = up ? ps[0].y - gap * 3.2 : ps[ps.length - 1].y + gap * 3.2; g.lineWidth = 1.3; g.beginPath(); g.moveTo(sx, e); g.lineTo(sx, tip); g.stroke();
        if (c.dur >= 8) { const G0 = joined[joined.length - 1], p = G0?.[G0.length - 1], q = { x: sx, y: tip, up, c, col }; if (p && p.up === up && c.t - p.c.t - p.c.d < 5 && Math.floor(p.c.b.playbackStart / 960) === Math.floor(c.b.playbackStart / 960) && p.c.b.voice === c.b.voice && Math.abs(p.y - tip) < gap * 4) G0.push(q); else joined.push([q]); } }
    }
  } g.globalAlpha = 1;
  for (const l of joined) { const n = Math.round(Math.log2(l[0].c.dur)) - 2, dir = l[0].up ? 1 : -1; g.fillStyle = g.strokeStyle = l.some((q) => q.col === C.on) ? C.on : l[0].col; for (let i = 0; i < Math.max(1, n); i++) { g.lineWidth = l.length > 1 ? 3 : 1.6; g.beginPath(); const y = i * 5 * dir; if (l.length > 1) { g.moveTo(l[0].x, l[0].y + y); g.lineTo(l[l.length - 1].x, l[l.length - 1].y + y); } else { g.moveTo(l[0].x, l[0].y + y); g.quadraticCurveTo(l[0].x + 2, l[0].y + y + 5 * dir, l[0].x + 7, l[0].y + y + 9 * dir); } g.stroke(); } }
  g.fillStyle = "#241d1a"; g.fillRect(1, top - 4, left - 8, h - top - 18); for (const s of sys) { for (let i = 0; i < 5; i++) { g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(8, s.y + i * gap); g.lineTo(left, s.y + i * gap); g.stroke(); } clave(g, s.clef === "𝄢", 18, s.y, gap); }
}
/** Claves con trazos: no todos los teléfonos traen los signos musicales en su letra. */
function clave(g: G, bass: boolean, x: number, y: number, s: number) {
  g.strokeStyle = g.fillStyle = C.dim; g.lineWidth = 1.7; g.beginPath();
  if (bass) { g.arc(x - s * 0.5, y + s, s * 0.32, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - s * 0.8, y + s); g.bezierCurveTo(x - s * 0.6, y - s * 0.3, x + s * 0.9, y - s * 0.1, x + s * 0.7, y + s * 1.2); g.quadraticCurveTo(x + s * 0.5, y + s * 2.4, x - s * 0.9, y + s * 3.1); g.stroke(); for (const d of [0.5, 1.5]) { g.beginPath(); g.arc(x + s * 1.25, y + s * d, s * 0.16, 0, 7); g.fill(); } return; }
  g.moveTo(x, y + s * 3); g.bezierCurveTo(x - s * 0.8, y + s * 3, x - s * 0.7, y + s * 2, x + s * 0.1, y + s * 2); g.bezierCurveTo(x + s * 1.3, y + s * 2, x + s * 1.2, y + s * 4, x - s * 0.1, y + s * 4); g.bezierCurveTo(x - s * 1.7, y + s * 4, x - s * 1.5, y + s * 2, x - s * 0.1, y + s * 1); g.bezierCurveTo(x + s * 0.9, y + s * 0.2, x + s * 0.7, y - s * 1.3, x + s * 0.25, y - s * 1.2); g.bezierCurveTo(x - s * 0.4, y - s * 1, x - s * 0.2, y + s * 0.6, x + s * 0.35, y + s * 5); g.quadraticCurveTo(x + s * 0.2, y + s * 5.9, x - s * 0.5, y + s * 5.4); g.stroke();
}
/** Diagrama de un acorde: trastes de la grave a la aguda. */
export function diagrama(g: G, f: number[], x: number, y: number, w: number, h: number, c: string = C.ink, dot = c) {
  const on = f.filter((v) => v > 0), hi = Math.max(0, ...on), lo = hi <= 4 ? 1 : Math.min(...on), rows = Math.max(4, hi - lo + 1), n = f.length, gx = w / Math.max(1, n - 1), gy = h / rows; g.strokeStyle = c; g.lineWidth = 1;
  for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x + i * gx, y); g.lineTo(x + i * gx, y + h); g.stroke(); } for (let i = 0; i <= rows; i++) { g.lineWidth = i === 0 && lo === 1 ? 3 : 1; g.beginPath(); g.moveTo(x, y + i * gy); g.lineTo(x + w, y + i * gy); g.stroke(); }
  g.textAlign = "center"; g.textBaseline = "middle"; f.forEach((v, i) => { const px = x + i * gx; if (v <= 0) txt(g, v ? "×" : "○", px, y - 7, 11, C.dim); else { g.fillStyle = dot; g.beginPath(); g.arc(px, y + (v - lo + 0.5) * gy, Math.min(gx, gy) * 0.36, 0, 7); g.fill(); } }); if (lo > 1) { g.textAlign = "left"; txt(g, `${lo}`, x + w + 5, y + gy / 2, 12, C.dim); g.textAlign = "center"; }
}
function acordes(g: G, cs: Acorde[], x: Tira, o: Pinta, xOf: (t: number) => number, left: number, bars: (a: number, b: number) => void) {
  const { w, h, pos } = o; bars(20, h - 18); if (!x.chords.length) { txt(g, "No encuentro acordes en esta canción", w / 2, h / 2, 15, C.dim); return; } if (o.guess) { g.textAlign = "right"; txt(g, "Estimados: no hay escritos", w - 10, 12, 11, C.dim, UI, 600); g.textAlign = "center"; }
  for (const c of cs) { const a = Math.max(left - 20, xOf(c.t) - 5), b = xOf(c.e) - 13, cur = c.t <= pos && pos < c.e, room = b - a; if (room < 10) continue; g.fillStyle = cur ? "rgba(240,187,85,.2)" : "rgba(241,233,223,.07)"; g.beginPath(); g.roundRect(a, 24, room, h - 46, 9); g.fill(); if (cur) { g.strokeStyle = C.on; g.lineWidth = 1.6; g.stroke(); }
    const dg = c.frets && room > 118 && h > 104, tx = a + (dg ? (room > 180 ? 104 : 88) : 0); g.save(); g.beginPath(); g.rect(a, 20, room, h - 30); g.clip(); g.textAlign = "left"; const s = Math.min(30, h * 0.24); g.font = `400 ${s}px ${CIFRA}`; const tw = g.measureText(c.name).width; txt(g, c.name, tx + 10, h / 2, Math.max(14, Math.min(s, (s * (b - tx - 16)) / tw)), cur ? C.on : C.ink, CIFRA, 400); if (dg) diagrama(g, c.frets!, a + 16, 48, 52, h - 84, C.dim, cur ? C.on : C.ink); g.restore(); }
}
