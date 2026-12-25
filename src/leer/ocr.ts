// Tesseract en el navegador, con sus archivos servidos por la propia app: la imagen no sale del equipo.
import { pgm } from "./imagen";
import type { Engine, OLine, OSym } from "./pagina";

export const OCR_MB = 9;
type W = { setParameters: (p: Record<string, string>) => Promise<unknown>; recognize: (b: Blob, o: object, out: object) => Promise<{ data: { blocks: TBlock[] | null } }>; terminate: () => Promise<unknown> };
interface TBox { x0: number; y0: number; x1: number; y1: number }
interface TBlock { paragraphs: { lines: { bbox: TBox; confidence: number; words: { text: string; symbols: { text: string; confidence: number; bbox: TBox }[] }[] }[] }[] }
const linesOf = (r: { data: { blocks: TBlock[] | null } }) => (r.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
const sym = (s: { text: string; confidence: number; bbox: TBox }): OSym => ({ t: s.text, c: s.confidence, ...s.bbox });

let pair: Promise<[W, W]> | null = null, idle = 0;
async function start(): Promise<[W, W]> {
  const { createWorker } = (await import("tesseract.js")).default as unknown as { createWorker: (l: string, oem: number, o: object) => Promise<W> }, base = new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href.replace(/\/$/, "");
  const make = (l: string) => createWorker(l, 1, { workerPath: `${base}/worker.min.js`, corePath: `${base}/core.wasm.js`, langPath: base, gzip: false, cacheMethod: "none", workerBlobURL: false });
  const [spa, eng] = await Promise.all([make("spa"), make("eng")]);
  await spa.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" }); await eng.setParameters({ tessedit_pageseg_mode: "7" }); return [spa, eng];
}
/** El lector listo para usarse. Se apaga solo tras un minuto sin uso, para soltar la memoria. */
export async function engine(): Promise<Engine> {
  clearTimeout(idle); pair ??= start().catch((e) => { pair = null; throw e; }); const [spa, eng] = await pair, img = (g: Parameters<typeof pgm>[0]) => new Blob([pgm(g) as BlobPart], { type: "image/x-portable-graymap" });
  return {
    page: async (g) => linesOf(await spa.recognize(img(g), {}, { blocks: true })).map((l): OLine => { const syms: OSym[] = [], words: number[] = []; for (const w of l.words) { if (!w.text.trim()) continue; words.push(syms.length); syms.push(...w.symbols.map(sym)); } return { ...l.bbox, syms, words, conf: l.confidence }; }),
    line: async (g, only) => { await eng.setParameters({ tessedit_char_whitelist: only }); return linesOf(await eng.recognize(img(g), {}, { blocks: true })).flatMap((l) => l.words.flatMap((w) => w.symbols.map(sym))); },
  };
}
export function rest() { clearTimeout(idle); idle = window.setTimeout(() => { const p = pair; pair = null; void p?.then((l) => l.forEach((w) => void w.terminate())).catch(() => undefined); }, 60_000); }
