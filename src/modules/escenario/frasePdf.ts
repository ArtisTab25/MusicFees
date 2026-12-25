// Las frases de una hoja, en el PDF: el mismo dibujo que se ve en el atril (`barSvg`), pasado a trazos vectoriales.
// Solo entiende lo que ese dibujo usa; no es un lector general de SVG.
import type { jsPDF } from "jspdf";

// Claves de Sol y de Fa como trazo (contorno de Noto Music, licencia OFL): las letras del PDF no las traen.
const CLEF: Record<string, string> = {
  "𝄞": "M314 801Q300 854 291 906Q282 958 282 1012Q282 1059 288 1100Q295 1142 307 1177Q320 1217 341 1252Q362 1288 386 1311Q409 1334 427 1334Q451 1334 493 1249Q514 1206 524 1156Q534 1106 534 1049Q534 978 515 908Q496 837 460 775Q423 713 372 666L407 498Q422 500 432 501Q442 502 447 502Q508 502 556 468Q604 433 632 377Q661 321 661 254Q661 177 622 116Q582 54 503 25Q508 8 532 -117Q538 -147 541 -164Q544 -182 545 -195Q546 -208 546 -225Q546 -275 522 -314Q497 -354 456 -376Q414 -398 363 -398Q311 -398 271 -378Q231 -359 208 -324Q185 -290 185 -245Q185 -197 212 -165Q238 -133 287 -133Q329 -133 356 -164Q382 -194 382 -236Q382 -272 357 -299Q332 -326 292 -326H282Q308 -365 364 -365Q433 -365 472 -320Q511 -275 511 -205Q511 -188 507 -160Q503 -131 493 -91Q483 -51 478 -25Q472 1 470 12Q436 2 390 2Q304 2 222 52Q142 102 96 184Q50 266 50 361Q50 451 91 530Q132 609 192 675Q253 741 314 801ZM341 826Q364 838 390 870Q416 903 440 945Q464 987 479 1030Q494 1072 494 1106Q494 1142 483 1163Q472 1184 445 1184Q421 1184 398 1162Q376 1140 358 1104Q341 1067 331 1022Q321 977 321 930Q321 898 328 872Q334 846 341 826ZM495 55Q593 97 593 227Q593 270 571 306Q549 341 512 362Q475 383 429 383ZM398 379Q371 373 347 354Q323 334 308 306Q294 279 294 248Q294 223 307 196Q320 170 339 154Q352 142 365 136Q380 129 380 123Q380 120 370 117Q332 126 302 151Q271 176 254 212Q236 247 236 287Q236 330 254 370Q271 410 302 442Q334 474 374 490L345 641Q229 547 174 456Q120 366 120 277Q120 212 154 156Q188 100 247 66Q306 31 380 31Q400 31 420 35Q441 39 464 45Z",
  "𝄢": "M50 123Q216 231 288 301Q336 348 373 408Q410 469 432 536Q453 603 453 669Q453 728 435 774Q417 819 383 845Q349 871 302 871Q284 871 264 867Q245 863 224 855Q181 839 158 814Q135 788 135 765Q135 756 143 752Q151 748 158 748Q168 748 183 752Q190 754 196 755Q203 756 210 756Q248 756 272 734Q296 711 296 674Q296 638 266 612Q236 586 195 586Q146 586 111 617Q76 648 76 697Q76 756 109 802Q142 848 198 874Q255 900 324 900Q400 900 460 867Q520 834 556 776Q591 719 591 646Q591 551 538 464Q511 419 476 379Q442 339 389 298Q336 256 256 208Q176 160 57 101ZM687 809Q710 809 726 793Q742 777 742 754Q742 731 726 716Q710 700 687 700Q664 700 648 716Q632 731 632 754Q632 777 648 793Q664 809 687 809ZM687 589Q710 589 726 573Q742 557 742 534Q742 511 726 496Q710 480 687 480Q664 480 648 496Q632 511 632 534Q632 557 648 573Q664 589 687 589Z",
};
type Seg = number[];
interface Sub { x: number; y: number; segs: Seg[]; closed: boolean }
/** Un trazo SVG (M L H V Q C Z, absolutos o relativos) como tramos relativos de jsPDF. */
export function pathSubs(d: string): Sub[] {
  const tk = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)/gi) ?? [], out: Sub[] = [];
  let i = 0, c = "", x = 0, y = 0, sx = 0, sy = 0, cur: Sub | null = null;
  const n = () => Number(tk[i++]);
  const open = () => { const s: Sub = { x, y, segs: [], closed: false }; out.push(s); return s; };
  const add = (s: Seg) => { cur ??= open(); cur.segs.push(s); };
  while (i < tk.length) {
    if (/[a-z]/i.test(tk[i])) c = tk[i++]; else if (!c) break;
    const rel = c === c.toLowerCase(), bx = rel ? x : 0, by = rel ? y : 0;
    switch (c.toUpperCase()) {
      case "M": x = bx + n(); y = by + n(); sx = x; sy = y; cur = open(); c = rel ? "l" : "L"; break;
      case "L": { const X = bx + n(), Y = by + n(); add([X - x, Y - y]); x = X; y = Y; break; }
      case "H": { const X = bx + n(); add([X - x, 0]); x = X; break; }
      case "V": { const Y = by + n(); add([0, Y - y]); y = Y; break; }
      case "Q": {
        const a = bx + n() - x, b = by + n() - y, X = bx + n(), Y = by + n(), dx = X - x, dy = Y - y;
        add([(a * 2) / 3, (b * 2) / 3, dx + ((a - dx) * 2) / 3, dy + ((b - dy) * 2) / 3, dx, dy]); x = X; y = Y; break;
      }
      case "C": { const s = [bx + n() - x, by + n() - y, bx + n() - x, by + n() - y], X = bx + n(), Y = by + n(); add([...s, X - x, Y - y]); x = X; y = Y; break; }
      case "Z": { const s = out[out.length - 1]; if (s) s.closed = true; x = sx; y = sy; cur = null; c = ""; break; }
      default: return out;
    }
  }
  return out;
}
const attrs = (s: string) => Object.fromEntries([...s.matchAll(/([a-z0-9-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])) as Record<string, string>;
const rgb = (c: string): [number, number, number] => {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c)?.[1] ?? "111111", f = h.length === 3 ? [...h].map((x) => x + x).join("") : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
};

/** Dibuja en el PDF un compás hecho por `barSvg`, con su esquina en (x0, y0) y ese ancho. Regresa el alto que ocupó. */
export function svgToPdf(pdf: jsPDF, svg: string, x0: number, y0: number, w: number): number {
  const [, vw, vh] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [], k = w / (Number(vw) || w);
  const X = (v: string | number) => x0 + Number(v) * k, Y = (v: string | number) => y0 + Number(v) * k;
  const style = (a: Record<string, string>): "F" | "S" | "FD" | null => {
    const s = a.stroke && a.stroke !== "none" ? a.stroke : "", f = a.fill ? (a.fill === "none" ? "" : a.fill) : s ? "" : "#111";
    if (f) pdf.setFillColor(...rgb(f));
    if (s) { pdf.setDrawColor(...rgb(s)); pdf.setLineWidth(Number(a["stroke-width"] ?? 1) * k); }
    return f && s ? "FD" : f ? "F" : s ? "S" : null;
  };
  pdf.setLineCap("butt"); pdf.setLineJoin("round");
  for (const m of svg.matchAll(/<(line|rect|circle|ellipse|path|text)\b([^>]*?)\/?>(?:([^<]*)<\/text>)?/g)) {
    const a = attrs(m[2]);
    if (m[1] === "text") {
      const t = (m[3] ?? "").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&"), size = Number(a["font-size"]) * k;
      if (CLEF[t]) { clefPath(pdf, CLEF[t], X(a.x), Y(a.y), size / 1000); continue; }
      pdf.setFont("helvetica", a["font-style"] ? "bolditalic" : "bold"); pdf.setFontSize(size); pdf.setTextColor(17, 17, 17);
      pdf.text(t.replace(/♯/g, "#").replace(/♭/g, "b"), X(a.x), Y(a.y), a["text-anchor"] === "middle" ? { align: "center" } : {});
      continue;
    }
    const st = style(a); if (!st) continue;
    if (m[1] === "line") pdf.line(X(a.x1), Y(a.y1), X(a.x2), Y(a.y2));
    else if (m[1] === "rect") pdf.rect(X(a.x), Y(a.y), Number(a.width) * k, Number(a.height) * k, st);
    else if (m[1] === "circle") pdf.circle(X(a.cx), Y(a.cy), Number(a.r) * k, st);
    else if (m[1] === "path") { for (const s of pathSubs(a.d)) if (s.segs.length) pdf.lines(s.segs.map((g) => g.map((v) => v * k)), X(s.x), Y(s.y), [1, 1], st, s.closed); }
    else {
      // Cabeza de nota: una elipse inclinada, con cuatro curvas.
      const rx = Number(a.rx) * k, ry = Number(a.ry) * k, t = (Number(/rotate\((-?[\d.]+)/.exec(a.transform ?? "")?.[1] ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), K = 0.5523;
      const R = ([u, v]: number[]): [number, number] => [u * rx * c - v * ry * s, u * rx * s + v * ry * c], from = R([1, 0]);
      let last = from;
      const segs = [[[1, K], [K, 1], [0, 1]], [[-K, 1], [-1, K], [-1, 0]], [[-1, -K], [-K, -1], [0, -1]], [[K, -1], [1, -K], [1, 0]]].map((q) => {
        const p = q.map(R), o = p.flatMap(([u, v]) => [u - last[0], v - last[1]]); last = p[2]; return o;
      });
      pdf.lines(segs, X(a.cx) + from[0], Y(a.cy) + from[1], [1, 1], st, true);
    }
  }
  pdf.setDrawColor(0); pdf.setFillColor(0, 0, 0); pdf.setTextColor(0);
  return (Number(vh) || 0) * k;
}
/** Una clave: todos sus contornos en un solo relleno, para que los huecos queden huecos. */
function clefPath(pdf: jsPDF, d: string, x: number, y: number, q: number) {
  pdf.setFillColor(17, 17, 17);
  for (const s of pathSubs(d)) pdf.lines(s.segs.map((g) => g.map((v, i) => v * q * (i % 2 ? -1 : 1))), x + s.x * q, y - s.y * q, [1, 1], null as never, true);
  pdf.fillEvenOdd();
}
