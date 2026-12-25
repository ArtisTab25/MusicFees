// Dibujo de una frase dentro de su compás de la hoja: tablatura, pentagrama o solo ritmo. SVG propio y ligero, que se
// lee en el atril y no necesita abrir la canción.
import type { ClipBeat, ClipNote } from "../../score/model";
import type { Snip } from "./live";
import { fretEvents } from "../../transcribe/fretting";

const T = (b: ClipBeat) => (3840 / b.dur) * (b.dots ? 1.5 : 1) * (b.tup === 3 ? 2 / 3 : b.tup === 5 ? 4 / 5 : b.tup === 6 ? 2 / 3 : b.tup === 7 ? 4 / 7 : 1);
const INK = "#111";
const line = (x1: number, y1: number, x2: number, y2: number, w = 1.2, c = INK) => `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}" stroke="${c}" stroke-width="${w}"/>`;
const r = (n: number) => Math.round(n * 10) / 10;
const text = (x: number, y: number, s: string, size: number, o = "") => `<text x="${r(x)}" y="${r(y)}" font-size="${size}" text-anchor="middle" fill="${INK}" font-family="var(--f-ui, sans-serif)" font-weight="700" ${o}>${s.replace(/</g, "&lt;")}</text>`;
/** Grado diatónico (Do = 0) y alteración de una altura MIDI. */
const STEP = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const degree = (m: number) => Math.floor(m / 12) * 7 + STEP[m % 12][0];

/** Silencio: cuadro para redonda y blanca, gancho para lo demás. */
function rest(x: number, y: number, dur: number): string {
  if (dur <= 2) return `<rect x="${r(x - 5)}" y="${r(y - (dur === 1 ? 0 : 4))}" width="10" height="4" fill="${INK}"/>`;
  if (dur === 4) return `<path d="M${r(x - 2)} ${r(y - 9)}l5 6-4 4 5 6c-5-1-6 2-3 5-6-3-5-8-1-8l-5-6 4-3z" fill="${INK}"/>`;
  let s = line(x + 3, y - 6, x - 1, y + 8, 1.4); for (let k = 0; k < Math.log2(dur) - 2; k++) s += `<circle cx="${r(x - 3)}" cy="${r(y - 4 + k * 5)}" r="1.9" fill="${INK}"/><path d="M${r(x - 3)} ${r(y - 3 + k * 5)}q3 2 5.5-2" stroke="${INK}" fill="none" stroke-width="1.2"/>`;
  return s;
}
/** Plicas y barras: las corcheas y menores se unen por negra. `yOf`: de dónde sale la plica de cada tiempo. */
function stems(bs: { b: ClipBeat; x: number; q: number; y: number; on: boolean }[], top: number): string {
  let s = ""; const groups: (typeof bs)[] = [];
  for (const b of bs) { const g = groups[groups.length - 1]; if (b.on && b.b.dur >= 8 && g && g[g.length - 1].on && g[0].b.dur >= 8 && Math.floor(g[0].q / 960 + 1e-3) === Math.floor(b.q / 960 + 1e-3)) g.push(b); else groups.push([b]); }
  for (const g of groups) {
    for (const b of g) if (b.on && b.b.dur > 1) s += line(b.x, b.y, b.x, top, 1.3);
    const n = (d: number) => Math.max(0, Math.round(Math.log2(d)) - 2);
    if (g.length === 1) { const b = g[0]; if (b.on) for (let k = 0; k < n(b.b.dur); k++) s += `<path d="M${r(b.x)} ${r(top + k * 5)}q1 5 6 8" stroke="${INK}" stroke-width="1.6" fill="none"/>`; }
    else for (let k = 0; k < 4; k++) for (let i = 0; i < g.length; i++) {
      if (n(g[i].b.dur) <= k) continue;
      const nx = g[i + 1], pv = g[i - 1];
      if (nx && n(nx.b.dur) > k) s += line(g[i].x - 0.6, top + k * 5, nx.x + 0.6, top + k * 5, 3);
      else if (!(pv && n(pv.b.dur) > k)) s += line(g[i].x, top + k * 5, g[i].x + (nx ? 6 : -6), top + k * 5, 3);
    }
    const tup = g.filter((b) => b.b.tup > 1); if (tup.length) s += text((tup[0].x + tup[tup.length - 1].x) / 2, top - 4, String(tup[0].b.tup), 10, 'font-style="italic"');
  }
  return s;
}
/** Un compás de la frase como SVG. El ancho es fijo (se escala al de la celda); el alto depende de la vista. */
export function barSvg(beats: ClipBeat[], sn: Pick<Snip, "view" | "tun" | "bass" | "drums">, first = false): { svg: string; h: number } {
  const W = Math.max(130, 26 + beats.length * 17), left = first && sn.view === "staff" && !sn.drums ? 24 : 10, total = beats.reduce((n, b) => n + T(b), 0) || 1;
  // Mitad proporcional al tiempo y mitad pareja: lo corto no se encima y lo largo no deja huecos.
  let q = 0; const xs = beats.map((b, i) => { const x = left + 6 + ((q / total) * 0.55 + (i / Math.max(1, beats.length)) * 0.45) * (W - left - 14); const o = { x, q }; q += T(b); return o; });
  const dot = (x: number, y: number, b: ClipBeat) => (b.dots ? `<circle cx="${r(x + 8)}" cy="${r(y - 2)}" r="1.6" fill="${INK}"/>` : "");
  const on = (b: ClipBeat) => b.notes.length > 0; let s = "", H = 60;
  const tie = (i: number, y: number) => (i > 0 && beats[i].notes.some((n) => n.fx.includes("tie")) ? `<path d="M${r(xs[i - 1].x + 4)} ${r(y)}q${r((xs[i].x - xs[i - 1].x - 8) / 2)} 6 ${r(xs[i].x - xs[i - 1].x - 8)} 0" stroke="${INK}" fill="none" stroke-width="1.2"/>` : "");
  if (sn.view === "tab" && sn.tun?.length) {
    const n = sn.tun.length, gap = 11, y0 = 30; H = y0 + gap * (n - 1) + 14;
    for (let k = 0; k < n; k++) s += line(0, y0 + k * gap, W, y0 + k * gap, 0.8, "#8c897f");
    beats.forEach((b, i) => {
      if (!on(b)) { s += rest(xs[i].x, y0 + (gap * (n - 1)) / 2, b.dur); return; }
      for (const nt of b.notes) {
        const y = y0 + (n - (nt.str ?? 1)) * gap, t = nt.fx.includes("dead") ? "×" : nt.fx.includes("tie") ? `(${Number(nt.fret) || 0})` : nt.fx.includes("ghost") ? `(${Number(nt.fret) || 0})` : String(Number(nt.fret) || 0);
        s += `<rect x="${r(xs[i].x - t.length * 3.6 - 1)}" y="${r(y - 6)}" width="${r(t.length * 7.2 + 2)}" height="12" fill="#fdfcf6"/>` + text(xs[i].x, y + 4.6, t, 13);
      }
      s += dot(xs[i].x, y0 - 11, b);
    });
    s += stems(beats.map((b, i) => ({ b, ...xs[i], y: y0 - 10, on: on(b) })), 6);
  } else if (sn.view === "rhythm" || sn.drums) {
    const y = 38; H = 54; s += line(0, y, W, y, 0.8, "#8c897f");
    beats.forEach((b, i) => {
      const x = xs[i].x; if (!on(b)) { s += rest(x, y, b.dur); return; }
      s += b.notes.some((n) => n.fx.includes("dead")) ? `<path d="M${r(x - 4)} ${y - 4}l8 8m0-8l-8 8" stroke="${INK}" stroke-width="2"/>` : b.dur <= 2 ? `<path d="M${r(x)} ${y - 5}l6 5-6 5-6-5z" fill="none" stroke="${INK}" stroke-width="1.8"/>` : `<path d="M${r(x - 5)} ${y + 5}l5-10h4l-5 10z" fill="${INK}"/>`;
      if (b.notes.some((n) => n.fx.includes("accent"))) s += text(x, H - 1, "&gt;", 11);
      s += dot(x, y, b) + tie(i, y + 8);
    });
    s += stems(beats.map((b, i) => ({ b, ...xs[i], y: y - 4, on: on(b) })), 12);
  } else {
    // Pentagrama: clave de Sol o de Fa según la pista; lo muy agudo o grave lleva líneas adicionales.
    const all = beats.flatMap((b) => b.notes.map((n) => n.pitch).filter((p): p is number => p != null)), bottom = sn.bass ? degree(43) : degree(64), sp = 3.6;
    const hi = Math.max(bottom + 8, ...all.map(degree)), lo = Math.min(bottom, ...all.map(degree)), yb = 30 + (hi - bottom) * sp, Y = (d: number) => yb - (d - bottom) * sp; H = yb + (bottom - lo) * sp + 12;
    for (let k = 0; k < 5; k++) s += line(0, Y(bottom + k * 2), W, Y(bottom + k * 2), 0.8, "#8c897f");
    if (first) s += `<text x="3" y="${r(Y(bottom + (sn.bass ? 6 : 2)))}" font-size="${sn.bass ? 26 : 28}" font-family="var(--f-music, serif)" fill="${INK}">${sn.bass ? "𝄢" : "𝄞"}</text>`;
    const tops: number[] = [];
    beats.forEach((b, i) => {
      const x = xs[i].x, ps = b.notes.map((n: ClipNote) => n.pitch).filter((p): p is number => p != null);
      if (!ps.length) { s += rest(x, Y(bottom + 4), b.dur); tops.push(0); return; }
      for (const p of ps) {
        const d = degree(p), y = Y(d), ac = STEP[p % 12][1];
        for (let k = bottom - 2; k >= d; k -= 2) s += line(x - 8, Y(k), x + 6, Y(k), 0.9); for (let k = bottom + 10; k <= d; k += 2) s += line(x - 8, Y(k), x + 6, Y(k), 0.9);
        s += `<ellipse cx="${r(x - 1.5)}" cy="${r(y)}" rx="4.6" ry="3.4" transform="rotate(-20 ${r(x - 1.5)} ${r(y)})" ${b.dur <= 2 ? `fill="none" stroke="${INK}" stroke-width="1.7"` : `fill="${INK}"`}/>`;
        if (ac && !b.notes.some((n) => n.fx.includes("tie"))) s += text(x - 10, y + 4, ac > 0 ? "♯" : "♭", 11);
      }
      const low = Math.max(...ps.map((p) => Y(degree(p)))); tops.push(low); s += dot(x, low, b) + tie(i, low + 7);
    });
    s += stems(beats.map((b, i) => ({ b, x: xs[i].x + 2.6, q: xs[i].q, y: tops[i] - 1, on: on(b) })), 12);
  }
  return { h: r(H), svg: `<svg viewBox="0 0 ${r(W)} ${r(H)}" width="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}</svg>` };
}
/** La misma frase en otro tono (la hoja subida o bajada): en tablatura se vuelve a digitar. */
export function shiftSnip(sn: Snip, d: number): Snip {
  if (!d || sn.drums || sn.view === "rhythm") return sn;
  const bars = sn.bars.map((b) => {
    if (!sn.tun) return { ...b, beats: b.beats.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, pitch: (n.pitch ?? 60) + d })) })) };
    const lo = Math.min(...sn.tun!), ev = b.beats.map((x) => x.notes.filter((n) => n.pitch != null).map((n) => n.pitch! + d)), up = ev.flat().some((p) => p < lo) ? 12 : 0, placed = fretEvents(ev.map((e) => e.map((p) => p + up)), sn.tun!, 20).placed;
    return { ...b, beats: b.beats.map((x, i) => ({ ...x, notes: (placed[i] ?? []).map((p, k) => ({ pitch: p.pitch, str: p.str, fret: p.fret, fx: x.notes[k]?.fx ?? [] })) })) };
  });
  return { ...sn, bars };
}
