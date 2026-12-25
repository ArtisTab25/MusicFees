// PDF de una hoja de cifrado: dibujado con líneas y texto (vectorial: se ve nítido a cualquier tamaño y
// pesa poco) y con la hoja misma guardada dentro, para reabrirlo editable en MusicFees («Abrir archivo»).
import { barsOf, MARK_TEXT, route, type Bar, type Chart } from "./chart";
import type { ChartDoc } from "./store";
import type { Ink } from "./ink";
import type { Snip } from "./live";
import { barSvg } from "./frase";
import { svgToPdf } from "./frasePdf";

const TAG = "MFHOJA1:";
const A4 = { w: 595.28, h: 841.89 }, M = 36;
/** Las fuentes estándar del PDF no traen ♭ ♯ ni símbolos musicales: se escriben como los escribe un músico a mano. */
const plain = (s: string) => s.replace(/♭/g, "b").replace(/♯/g, "#").replace(/𝄋/g, "Segno").replace(/𝄌/g, "Coda").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");

const b64 = (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ""; for (const x of bytes) bin += String.fromCharCode(x); return btoa(bin); };
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

/** La hoja guardada dentro de un PDF hecho por MusicFees (o null si el PDF es de otro lado). */
export function chartFromPdfSubject(subject: string | undefined): string | null {
  if (!subject || !subject.startsWith(TAG)) return null;
  try { return unb64(subject.slice(TAG.length)); } catch { return null; }
}

export async function chartPdf(c: Chart, doc: ChartDoc, fileJson: string, notesText: string, subtitle: string, /** frases de cada compás, en orden */ phr: { sn: Snip; i: number }[][] = []): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.setProperties({ title: plain(c.meta.title || doc.title), creator: "MusicFees", subject: TAG + b64(fileJson), keywords: "MusicFees hoja de cifrado" });
  let y = M;
  const W = A4.w - 2 * M;
  const newPage = () => { pdf.addPage(); y = M; };
  const need = (hgt: number) => { if (y + hgt > A4.h - M) newPage(); };

  pdf.setFont("helvetica", "bold"); pdf.setFontSize(22);
  pdf.text(plain(c.meta.title || doc.title), M, y + 18);
  y += 28;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(10.5); pdf.setTextColor(80);
  if (subtitle) { pdf.text(plain(subtitle), M, y + 8); y += 16; }
  const steps = route(c);
  if (steps.length > 1) {
    const line = steps.map((s) => (s.section == null ? `[${plain(s.label)}]` : plain(s.label) + (s.times > 1 ? ` x${s.times}` : ""))).join("  >  ");
    for (const l of pdf.splitTextToSize(line, W) as string[]) { pdf.text(l, M, y + 8); y += 13; }
  }
  if (notesText.trim()) {
    pdf.setTextColor(90, 60, 0); pdf.setFont("helvetica", "italic");
    for (const l of pdf.splitTextToSize(plain(notesText.trim()), W - 12) as string[]) { need(14); pdf.text(l, M + 6, y + 9); y += 13; }
    pdf.setFont("helvetica", "normal");
  }
  pdf.setTextColor(0);
  y += 6;
  // Dónde quedó cada compás (página y caja), para poner encima las anotaciones a mano.
  const boxes = new Map<string, { page: number; x: number; y: number; w: number; h: number }>();
  const page = () => pdf.getCurrentPageInfo().pageNumber;
  const cols = Math.min(8, Math.max(4, ...c.sections.flatMap((s) => s.rows.map((r) => r.bars.length))));
  const BH = 44; let flat = 0;

  c.sections.forEach((s, si) => {
    let bi = 0;
    if (s.name) {
      need(24 + BH);
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(12);
      const tw = pdf.getTextWidth(plain(s.name)) + 10;
      pdf.setLineWidth(1.2); pdf.rect(M, y, tw, 17); pdf.text(plain(s.name), M + 5, y + 12.5);
      y += 22;
    }
    for (const n of s.notes) {
      pdf.setFont("helvetica", "italic"); pdf.setFontSize(10); pdf.setTextColor(120, 80, 0);
      for (const l of pdf.splitTextToSize(plain(n), W) as string[]) { need(13); pdf.text(l, M, y + 9); y += 12; }
      pdf.setTextColor(0);
    }
    for (const row of s.rows) for (let k = 0, step = cols; k < row.bars.length; k += step) {
      // Con música escrita, menos compases por renglón: que los números se lean en papel.
      const art = row.bars.slice(k, k + cols).map((_, j) => (phr[flat + j] ?? []).map(({ sn, i }) => ({ name: i === 0 ? plain(sn.label) : "", ...barSvg(sn.bars[i].beats, sn, i === 0) })));
      const wide = Math.max(0, ...art.flat().map((a) => vbW(a.svg)));
      step = !wide ? cols : Math.min(cols, wide > 230 ? 2 : 4);
      const bars = row.bars.slice(k, k + step), bw = W / (wide ? step : cols), mus = art.slice(0, step);
      flat += bars.length;
      const lyr = bars.some((b) => b.lyric), MH = Math.max(0, ...mus.map((l) => l.reduce((n, a) => n + (a.name ? 9 : 2) + (a.h * bw) / vbW(a.svg), 0)));
      need(BH + MH + (lyr ? 12 : 0) + 6);
      pdf.setDrawColor(150); pdf.setLineWidth(0.6);
      pdf.line(M, y, M + bars.length * bw, y); pdf.line(M, y + BH + MH, M + bars.length * bw, y + BH + MH);
      pdf.setDrawColor(0);
      bars.forEach((b, j) => { boxes.set(`${si}:${bi++}`, { page: page(), x: M + j * bw, y, w: bw, h: BH }); drawBar(pdf, b, M + j * bw, y, bw, BH, j === bars.length - 1); });
      if (MH) {
        pdf.setDrawColor(0); pdf.setLineWidth(1.6);
        for (let j = 0; j <= bars.length; j++) pdf.line(M + j * bw, y + BH, M + j * bw, y + BH + MH);
        mus.forEach((l, j) => {
          let yy = y + BH;
          for (const a of l) {
            if (a.name) { pdf.setFont("helvetica", "italic"); pdf.setFontSize(7.5); pdf.setTextColor(90); pdf.text((pdf.splitTextToSize(a.name, bw - 8) as string[])[0], M + j * bw + 4, yy + 7); pdf.setTextColor(0); yy += 9; } else yy += 2;
            yy += svgToPdf(pdf, a.svg, M + j * bw + 1, yy, bw - 2);
          }
        });
      }
      y += BH + MH;
      if (lyr) {
        pdf.setFont("helvetica", "italic"); pdf.setFontSize(8.5); pdf.setTextColor(60);
        bars.forEach((b, j) => { if (b.lyric) pdf.text(pdf.splitTextToSize(plain(b.lyric), bw - 6)[0] as string, M + j * bw + 3, y + 9); });
        pdf.setTextColor(0); y += 12;
      }
      y += 8;
    }
    y += 4;
  });
  drawInk(pdf, doc.ink ?? [], boxes);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(140);
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { pdf.setPage(p); pdf.text(`MusicFees - para editarla: Tocar en vivo > Abrir archivo - ${p}/${pages}`, M, A4.h - 18); }
  return pdf.output("blob");
}

/** Ancho del dibujo de una frase, en sus propias medidas. */
const vbW = (svg: string) => Number(/viewBox="0 0 ([\d.]+)/.exec(svg)?.[1]) || 130;
type PDF = InstanceType<typeof import("jspdf").jsPDF>;
/** Trazos y flechas de ✏️, cada uno sobre su compás (medidas en anchos de compás, como en la pantalla). */
export function inkSegments(k: Ink, box: { x: number; y: number; w: number; h?: number }) {
  const pts: [number, number][] = [];
  // Lo vertical se lleva de la proporción del compás en pantalla a la del PDF (trazos viejos: 0,75).
  const sy = box.h ? box.h / ((k.h ?? 0.75) * box.w) : 1;
  for (let i = 0; i + 1 < k.p.length; i += 2) pts.push([box.x + k.p[i] * box.w, box.y + k.p[i + 1] * box.w * sy]);
  const width = Math.max(0.8, (k.w / 1000) * box.w);
  let head: [number, number][] | null = null;
  if (k.a && pts.length >= 2) {
    const [x2, y2] = pts[pts.length - 1];
    let i = pts.length - 2;
    while (i > 0 && Math.hypot(x2 - pts[i][0], y2 - pts[i][1]) < width * 3) i--;
    const ang = Math.atan2(y2 - pts[i][1], x2 - pts[i][0]), L = width * 3.2;
    head = [[x2, y2], [x2 - L * Math.cos(ang - 0.45), y2 - L * Math.sin(ang - 0.45)], [x2 - L * Math.cos(ang + 0.45), y2 - L * Math.sin(ang + 0.45)]];
  }
  return { pts, width, head };
}
function drawInk(pdf: PDF, ink: Ink[], boxes: Map<string, { page: number; x: number; y: number; w: number; h: number }>) {
  if (!ink.length) return;
  const back = pdf.getCurrentPageInfo().pageNumber;
  pdf.setLineCap("round"); pdf.setLineJoin("round");
  for (const k of ink) {
    const box = boxes.get(`${k.s}:${k.b}`);
    if (!box) continue;
    pdf.setPage(box.page);
    const { pts, width, head } = inkSegments(k, box);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(k.c.slice(i, i + 2), 16));
    pdf.setDrawColor(r, g, b); pdf.setFillColor(r, g, b); pdf.setLineWidth(width);
    for (let i = 1; i < pts.length; i++) pdf.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    if (head) pdf.triangle(head[0][0], head[0][1], head[1][0], head[1][1], head[2][0], head[2][1], "F");
  }
  pdf.setDrawColor(0); pdf.setFillColor(0, 0, 0); pdf.setLineCap("butt");
  pdf.setPage(back);
}
function drawBar(pdf: PDF, b: Bar, x: number, y: number, w: number, hgt: number, last: boolean) {
  pdf.setLineWidth(1.6); pdf.line(x, y, x, y + hgt);
  if (last && !b.double) pdf.line(x + w, y, x + w, y + hgt);
  if (b.double) { pdf.setLineWidth(1); pdf.line(x + w - 4, y, x + w - 4, y + hgt); pdf.setLineWidth(3); pdf.line(x + w - 1, y, x + w - 1, y + hgt); }
  let left = x + 4, right = x + w - 4;
  const dots = (xx: number) => { pdf.circle(xx, y + hgt * 0.4, 1.4, "F"); pdf.circle(xx, y + hgt * 0.62, 1.4, "F"); };
  if (b.repStart) { pdf.setLineWidth(3); pdf.line(x + 2, y + 6, x + 2, y + hgt - 4); dots(x + 8); left = x + 13; }
  if (b.repEnd) { pdf.setLineWidth(3); pdf.line(x + w - 2, y + 6, x + w - 2, y + hgt - 4); dots(x + w - 8); right = x + w - 13; if (b.repEnd > 2) { pdf.setFontSize(8); pdf.text(`x${b.repEnd}`, x + w - 20, y + 10); } }
  // Arriba: casilla, marcas, compás, tempo y texto.
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(8.5);
  let tx = x + 4;
  const top = (t: string, color: [number, number, number] = [0, 0, 0]) => { pdf.setTextColor(...color); pdf.text(t, tx, y + 10); tx += pdf.getTextWidth(t) + 4; pdf.setTextColor(0); };
  if (b.volta) { pdf.setLineWidth(1.2); pdf.line(x, y - 1, x + w - 6, y - 1); pdf.line(x, y - 1, x, y + 8); top(b.volta.join(",") + "."); }
  for (const m of b.marks) top(plain(MARK_TEXT[m]), [120, 40, 0]);
  if (b.meter) top(b.meter);
  if (b.tempo) top(`q=${b.tempo}`, [30, 70, 200]);
  if (b.text) { pdf.setFont("helvetica", "italic"); top(plain(b.text).slice(0, 30)); pdf.setFont("helvetica", "bold"); }
  const mid = y + hgt * 0.68;
  if (b.rest) {
    pdf.setLineWidth(5); pdf.line(left + 2, mid - 2, right - 2, mid - 2);
    pdf.setFontSize(12); pdf.text(String(b.rest), (left + right) / 2, mid - 9, { align: "center" });
    return;
  }
  if (b.same && !b.items.length) { pdf.setFontSize(18); pdf.text("%", (left + right) / 2, mid, { align: "center" }); return; }
  const labels = b.items.map((it) => (it.k === "chord" ? plain(it.name) + (it.hit ? "!" : "") : it.k === "slash" ? "/" : it.k === "nc" ? "N.C." : it.k === "rest" ? "-" : "~"));
  if (!labels.length) return;
  // Tamaño: el mayor que deja caber todo en el compás (máximo 18 pt).
  let fs = 18;
  pdf.setFont("helvetica", "bold");
  const widthAt = (f: number) => { pdf.setFontSize(f); return labels.reduce((n, l, i) => n + pdf.getTextWidth(l) * (b.items[i].k === "slash" ? 0.8 : 1), 0) + (labels.length - 1) * 5; };
  while (fs > 7 && widthAt(fs) > right - left) fs -= 0.5;
  const total = widthAt(fs), gap = labels.length > 1 ? (right - left - total) / (labels.length - 1) + 5 : 0;
  let cx = labels.length === 1 ? (left + right - total) / 2 : left;
  labels.forEach((l, i) => {
    const it = b.items[i];
    if (it.k === "slash" || it.k === "rest" || it.k === "hold") { pdf.setTextColor(140); pdf.setFont("helvetica", "normal"); } else pdf.setFont("helvetica", "bold");
    pdf.setFontSize(it.k === "slash" ? fs * 0.8 : fs);
    pdf.text(l, cx, mid);
    cx += pdf.getTextWidth(l) + gap;
    pdf.setTextColor(0);
  });
}

/** Todas las secciones y sus compases (para pruebas). */
export const countBars = (c: Chart) => c.sections.reduce((n, s) => n + barsOf(s).length, 0);
