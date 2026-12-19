// Anotaciones a mano sobre la hoja: trazos de color y flechas con el dedo o con lápiz. Cada trazo se
// guarda pegado a un compás (en medidas del ancho de ese compás), así sigue en su lugar aunque cambie el
// tamaño de letra, se gire el teléfono o se suba de tono.

export interface Ink {
  /** Compás donde empieza (sección y número dentro de la sección). */
  s: number; b: number;
  /** Color, grosor (en anchos de compás ×1000) y si es flecha. */
  c: string; w: number; a?: boolean;
  /** Alto del compás en anchos de compás cuando se dibujó (para llevarlo a otra proporción, como el PDF). */
  h?: number;
  /** Puntos x, y, x, y… relativos a la esquina del compás, en anchos de compás. */
  p: number[];
}
export const INK_COLORS: [string, string][] = [["#d62828", "Rojo"], ["#1d4ed8", "Azul"], ["#2f7a16", "Verde"], ["#e09100", "Ámbar"]];

export function validInk(x: unknown): Ink[] {
  if (!Array.isArray(x)) return [];
  return x.filter((k): k is Ink => !!k && typeof k === "object" && Number.isInteger((k as Ink).s) && Number.isInteger((k as Ink).b) &&
    /^#[0-9a-f]{6}$/i.test((k as Ink).c) && typeof (k as Ink).w === "number" && Array.isArray((k as Ink).p) && (k as Ink).p.length >= 4 &&
    (k as Ink).p.length <= 4000 && (k as Ink).p.every((n) => typeof n === "number" && isFinite(n)))
    .slice(0, 400).map((k) => ({ s: k.s, b: k.b, c: k.c, w: Math.max(5, Math.min(150, k.w)), ...(k.a ? { a: true } : {}), ...(typeof k.h === "number" && k.h > 0.05 && k.h < 5 ? { h: Math.round(k.h * 1000) / 1000 } : {}), p: k.p.map((n) => Math.round(n * 1000) / 1000) }));
}

const NS = "http://www.w3.org/2000/svg";
interface Opts { get: () => Ink[]; save: (ink: Ink[]) => void }
export interface InkLayer { redraw: () => void; setMode: (on: boolean) => void; readonly on: boolean; tool: { color: string; width: number; arrow: boolean }; undo: () => void; clear: () => void }

/** Capa SVG encima de la hoja `chart` (el elemento .esc-chart). */
export function inkLayer(chart: HTMLElement, o: Opts): InkLayer {
  const svg = document.createElementNS(NS, "svg");
  svg.classList.add("esc-ink");
  chart.append(svg);
  const tool = { color: INK_COLORS[0][0], width: 55, arrow: false };
  let on = false;
  const barRect = (s: number, b: number) => {
    const el = chart.querySelector<HTMLElement>(`.bar[data-s="${s}"][data-b="${b}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect(), c = chart.getBoundingClientRect();
    return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height };
  };
  const path = (k: Ink, pts: number[]) => {
    const g = document.createElementNS(NS, "g");
    const width = Math.max(1.5, (k.w / 1000) * (pts[2] ?? 100));
    const line = document.createElementNS(NS, "polyline");
    const xy = pts.slice(3);
    line.setAttribute("points", xy.join(" "));
    line.setAttribute("stroke", k.c); line.setAttribute("stroke-width", String(width));
    line.setAttribute("fill", "none"); line.setAttribute("stroke-opacity", "0.85"); line.setAttribute("stroke-linecap", "round"); line.setAttribute("stroke-linejoin", "round");
    g.append(line);
    if (k.a && xy.length >= 4) {
      const n = xy.length, x2 = xy[n - 2], y2 = xy[n - 1];
      // Punta: dirección del último tramo largo.
      let i = n - 4;
      while (i > 0 && Math.hypot(x2 - xy[i], y2 - xy[i + 1]) < width * 3) i -= 2;
      const ang = Math.atan2(y2 - xy[i + 1], x2 - xy[i]), L = width * 3.2;
      const head = document.createElementNS(NS, "polygon");
      head.setAttribute("points", [x2, y2, x2 - L * Math.cos(ang - 0.45), y2 - L * Math.sin(ang - 0.45), x2 - L * Math.cos(ang + 0.45), y2 - L * Math.sin(ang + 0.45)].join(" "));
      head.setAttribute("fill", k.c);
      g.append(head);
    }
    return g;
  };
  /** De medidas de compás a pixeles: [x0, y0, ancho, x, y, x, y…]. */
  const toPx = (k: Ink) => { const r = barRect(k.s, k.b); if (!r) return null; return [r.x, r.y, r.w, ...k.p.map((v, i) => (i % 2 ? r.y + v * r.w : r.x + v * r.w))]; };
  const redraw = () => {
    svg.setAttribute("width", String(chart.scrollWidth)); svg.setAttribute("height", String(chart.scrollHeight));
    svg.replaceChildren(...o.get().map((k) => { const px = toPx(k); return px ? path(k, px) : null; }).filter((x): x is SVGGElement => !!x));
  };
  // Dibujar: lápiz siempre; dedo o ratón solo con el modo Anotar.
  let cur: { k: Ink; r: { x: number; y: number; w: number; h: number }; el: SVGGElement; pts: number[]; id: number } | null = null;
  const local = (e: PointerEvent) => { const c = chart.getBoundingClientRect(); return [e.clientX - c.left, e.clientY - c.top]; };
  const nearestBar = (x: number, y: number) => {
    const c = chart.getBoundingClientRect();
    let best: HTMLElement | null = null, bd = Infinity;
    chart.querySelectorAll<HTMLElement>(".bar").forEach((el) => {
      const r = el.getBoundingClientRect(), cx = Math.max(r.left, Math.min(x + c.left, r.right)), cy = Math.max(r.top, Math.min(y + c.top, r.bottom));
      const d = Math.hypot(cx - x - c.left, cy - y - c.top);
      if (d < bd) { bd = d; best = el; }
    });
    return best as HTMLElement | null;
  };
  chart.addEventListener("pointerdown", (e) => {
    if (!(on || e.pointerType === "pen") || e.button > 0) return;
    const [x, y] = local(e), bar = nearestBar(x, y);
    if (!bar) return;
    e.preventDefault(); e.stopPropagation();
    chart.setPointerCapture(e.pointerId);
    const s = Number(bar.dataset.s), b = Number(bar.dataset.b), r = barRect(s, b)!;
    const k: Ink = { s, b, c: tool.color, w: tool.width, ...(tool.arrow ? { a: true } : {}), h: Math.round((r.h / r.w) * 1000) / 1000, p: [] };
    cur = { k, r, el: document.createElementNS(NS, "g"), pts: [x, y], id: e.pointerId };
    svg.append(cur.el);
  }, true);
  chart.addEventListener("pointermove", (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    e.preventDefault();
    const [x, y] = local(e), n = cur.pts.length;
    if (Math.hypot(x - cur.pts[n - 2], y - cur.pts[n - 1]) < 2) return;
    cur.pts.push(x, y);
    const g = path(cur.k, [cur.r.x, cur.r.y, cur.r.w, ...(cur.k.a ? [cur.pts[0], cur.pts[1], x, y] : cur.pts)]);
    cur.el.replaceWith(g); cur.el = g;
  }, true);
  const end = (e: PointerEvent) => {
    if (!cur || e.pointerId !== cur.id) return;
    const { k, r, pts } = cur;
    cur = null;
    const keep = k.a ? [pts[0], pts[1], pts[pts.length - 2], pts[pts.length - 1]] : pts;
    if (keep.length < 4 || Math.hypot(keep[keep.length - 2] - keep[0], keep[keep.length - 1] - keep[1]) < 4 && keep.length < 8) { redraw(); return; }
    k.p = keep.map((v, i) => Math.round(((v - (i % 2 ? r.y : r.x)) / r.w) * 1000) / 1000);
    o.save([...o.get(), k]);
    redraw();
  };
  chart.addEventListener("pointerup", end, true);
  chart.addEventListener("pointercancel", end, true);
  // Mientras se anota, el dedo dibuja en vez de mover la hoja.
  const setMode = (v: boolean) => { on = v; chart.classList.toggle("inking", v); };
  const ro = new ResizeObserver(() => redraw());
  ro.observe(chart);
  return {
    redraw, setMode, tool,
    get on() { return on; },
    undo: () => { const a = o.get(); if (a.length) { o.save(a.slice(0, -1)); redraw(); } },
    clear: () => { o.save([]); redraw(); },
  };
}
