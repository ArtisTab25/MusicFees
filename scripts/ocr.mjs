// El lector de letras (Tesseract, Apache-2.0) para «Leer hoja o tablatura»: motor, letra en español y letra en inglés
// (solo para acordes y números). Se copia de node_modules a public/ocr; unos 9 MB que se bajan al usarlo la primera vez.
// Va también dentro del APK, para que lea sin internet. El modelo se guarda sin extensión .gz: Android quita esa
// extensión al empacar, y el lector reconoce por sí solo que está comprimido.
import { copyFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), N = join(ROOT, "node_modules"), OUT = join(ROOT, "public", "ocr");
mkdirSync(OUT, { recursive: true });
const files = [["tesseract.js/dist/worker.min.js", "worker.min.js"], ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "core.wasm.js"], ["@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz", "spa.traineddata"], ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "eng.traineddata"]];
let n = 0; for (const [a, b] of files) { copyFileSync(join(N, a), join(OUT, b)); n += statSync(join(OUT, b)).size; }
writeFileSync(join(OUT, "LICENCIA.txt"), "tesseract.js, tesseract.js-core y los modelos de Tesseract OCR (tessdata_best): Apache License 2.0.\nhttps://github.com/naptha/tesseract.js · https://github.com/tesseract-ocr\nhttps://www.apache.org/licenses/LICENSE-2.0\n");
console.log(`[lector] ${(n / 1e6).toFixed(1)} MB en public/ocr`);
