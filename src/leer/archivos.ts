// De los archivos que elige el músico a páginas leídas: imágenes, PDF con texto y PDF que en realidad son fotos.
import { pdfRows } from "./pdf";
import type { Engine, Page } from "./pagina";
import { readPage } from "./pagina";
import { skew, toGray, turn, type Gray } from "./imagen";
import type { HojaMano } from "./mano/hoja";
import { classify, isTabLine, type Row } from "./texto";
import { isChordLine } from "../modules/escenario/chart";

export interface Leido { rows: Row[]; img?: Gray; name: string; /** pentagramas que trae */ staves: number; /** hoja de pentagramas escrita a mano, ya leída */ mano?: HojaMano }
const MAX_W = 1800, MAX_PAGES = 12;
/** Puntos de una imagen, a un tamaño que se pueda leer sin llenar la memoria del teléfono. */
export function pixels(src: CanvasImageSource, w: number, h: number): ImageData {
  const k = Math.min(1, MAX_W / w, 5200 / h), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height);
}
const good = (rows: Row[]) => rows.filter((r) => r.kind === "acordes" || r.kind === "tab").length;
export const fromText = (txt: string, name = "Texto"): Leido => ({ rows: classify(txt.split(/\r?\n/).map((text) => ({ text }))), name, staves: 0 });

export async function readFiles(files: File[], eng: () => Promise<Engine>, say: (msg: string) => void, usa = true): Promise<Leido[]> {
  const out: Leido[] = [], scan = async (d: ImageData, name: string) => {
    // Primero lo barato: si la hoja trae pentagramas, la lee el lector de escritura a mano y no el de letra impresa.
    const { pentagramas } = await import("./mano/pentagrama"); let g: Gray = toGray(d.data, d.width, d.height); let n = pentagramas(g).length;
    if (n < 2) { const deg = skew(g); if (deg) { const t = turn(g, deg), k = pentagramas(t).length; if (k > n) { g = t; n = k; } } }
    if (n >= 2) { say("Es una hoja con pentagramas: preparando el lector de escritura a mano…"); const [{ leerMano }, { cargarRed }, { memoria }] = await Promise.all([import("./mano/hoja"), import("./mano/carga"), import("./mano/memoria")]), red = await cargarRed(), mano = await leerMano(g, red, usa ? await memoria(red) : null, (i, de) => say(`Leyendo el renglón ${i} de ${de}…`)); if (mano.renglones.length) { out.push({ rows: [], name, staves: n, mano }); return; } }
    const p: Page = await readPage(d.data, d.width, d.height, await eng()); out.push({ rows: p.rows.map((r) => ({ ...r, page: out.length })), img: p.img, name, staves: p.staves }); };
  for (const [i, f] of files.entries()) {
    const n = files.length > 1 ? ` ${i + 1} de ${files.length}` : "";
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
      say(`Abriendo el PDF${n}…`); const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]); pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise, pages = Math.min(pdf.numPages, MAX_PAGES);
      for (let k = 1; k <= pages; k++) {
        const page = await pdf.getPage(k), lines = pdfRows((await page.getTextContent()).items as Parameters<typeof pdfRows>[0]), rows = classify(lines);
        if (lines.some((l) => isChordLine(l.text) || isTabLine(l.text)) && good(rows)) { out.push({ rows: rows.map((r) => ({ ...r, page: out.length, y0: undefined, y1: undefined })), name: f.name, staves: 0 }); continue; }
        if (lines.reduce((a, l) => a + l.text.trim().length, 0) > 400) { out.push({ rows: rows.map((r) => ({ ...r, page: out.length, y0: undefined, y1: undefined })), name: f.name, staves: 0 }); continue; }
        say(`Leyendo la página ${k} de ${pages}${n ? ` (archivo${n})` : ""}…`); const v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(4, 1500 / v0.width) }), c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height); const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); await page.render({ canvas: c, canvasContext: x, viewport: v }).promise; await scan(pixels(c, c.width, c.height), f.name);
      }
      void pdf.cleanup(); continue;
    }
    if (/^text\/|\.(txt|tab|crd|chordpro)$/i.test(f.type || f.name)) { out.push(fromText(await f.text(), f.name)); continue; }
    say(`Leyendo la imagen${n}…`); let b: ImageBitmap; try { b = await createImageBitmap(f); } catch { throw new Error(`«${f.name}» no es una imagen que el navegador pueda abrir. Prueba con JPG o PNG.`); }
    const d = pixels(b, b.width, b.height); b.close(); await scan(d, f.name);
  }
  return out;
}
