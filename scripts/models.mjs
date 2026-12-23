// Prepara los modelos de separación de fuentes antes de compilar (corre con `npm run build`).
//
// MDX-Net de KUIELab (Music Demixing Challenge 2021, MIT), en ONNX, tal como los publica el proyecto
// Ultimate Vocal Remover en GitHub: voz, batería y bajo (~30 MB cada uno). No viven en el repositorio:
// se descargan aquí (GitHub Actions tiene internet) y se parten en trozos de menos de 15 MB, que la
// app une al bajarlos una sola vez. También se copia el motor de ONNX Runtime Web (WebAssembly).
//
// Con MF_APK=1 no copia nada: la APK los baja del sitio publicado la primera vez que se usan.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, ".cache", "mdx");
const OUT = join(ROOT, "public", "models");
const PART = 15_000_000;
const UVR = "https://github.com/TRvlvr/model_repo/releases/download/all_public_uvr_models";
// Huellas de los archivos probados con MusicFees (2 nov 2026).
export const MODELS = {
  vocals: { file: "kuielab_a_vocals.onnx", bytes: 29703204, sha256: "daba83c2ee1afee9139766ad64c9b6808d6b6f092fff04bed3338be50baac721" },
  drums: { file: "kuielab_a_drums.onnx", bytes: 29703204, sha256: "40f586b7091934dd6f5563f0cba8f14bad57ce88440da1098bf388ea716c2901" },
  bass: { file: "kuielab_a_bass.onnx", bytes: 29703204, sha256: "0c3e77b9963185b1ea6bb46a4b8924137d9370fc1ccdefec7b1b416ef550dcaa" },
};
const log = (m) => console.log(`[modelos] ${m}`);
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

function split(bytes, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (let o = 0; o < bytes.length; o += PART) writeFileSync(join(dir, `part${++n}.bin`), bytes.subarray(o, o + PART));
  return n;
}

if (process.env.MF_APK) log("Compilación para Android: los modelos de separación se bajan del sitio publicado al usarlos.");
else {
  mkdirSync(CACHE, { recursive: true });
  for (const [stem, m] of Object.entries(MODELS)) {
    const cached = join(CACHE, m.file);
    let bytes = existsSync(cached) ? readFileSync(cached) : null;
    if (!bytes || sha256(bytes) !== m.sha256) {
      try {
        log(`Descargando ${m.file} (~30 MB)…`);
        const r = await fetch(`${UVR}/${m.file}`, { redirect: "follow" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        bytes = Buffer.from(await r.arrayBuffer());
      } catch (e) { log(`No se pudo descargar ${m.file}: ${e.message}. La separación no estará disponible en esta compilación.`); continue; }
      // Sin red se compila sin el modelo; un archivo distinto del probado detiene la compilación.
      if (sha256(bytes) !== m.sha256) throw new Error(`${m.file}: la huella no es la del archivo probado (${bytes.length} bytes). No se publica.`);
      writeFileSync(cached, bytes);
    }
    const parts = split(bytes, join(OUT, "mdx", stem));
    log(`${stem}: ${parts} partes · sha256 ${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}`);
  }
  // Demucs v4 de 6 fuentes (MIT): lo exporta scripts/export-demucs.py a .cache/demucs (GitHub Actions lo
  // corre antes de compilar). La red y los pesos en float16 se parten igual que los demás.
  const DEM = join(ROOT, ".cache", "demucs");
  const graph = join(DEM, "htdemucs_6s.graph39.onnx"), w16 = join(DEM, "htdemucs_6s.f16");
  if (existsSync(graph) && existsSync(w16)) {
    const g = readFileSync(graph), w = readFileSync(w16);
    rmSync(join(OUT, "demucs", "graph"), { recursive: true, force: true }); // red de 7,8 s: ya no se usa
    log(`Demucs 6 fuentes (trozos de 3,9 s): red ${split(g, join(OUT, "demucs", "graph39"))} parte(s), pesos ${split(w, join(OUT, "demucs", "weights"))} partes · sha256 ${createHash("sha256").update(w).digest("hex").slice(0, 12)}`);
  } else log("Sin Demucs 6 fuentes (corre scripts/export-demucs.py): el modo Fiel usará los tres modelos MDX-Net.");
  // Beat This! (CPJKU, MIT): lo prepara scripts/pack-beatthis.py en .cache/beatthis (GitHub Actions lo corre).
  const BT = join(ROOT, ".cache", "beatthis");
  const btg = join(BT, "beat_this.graph.onnx"), btw = join(BT, "beat_this.f16");
  if (existsSync(btg) && existsSync(btw)) {
    const w = readFileSync(btw);
    log(`Beat This!: red ${split(readFileSync(btg), join(OUT, "beatthis", "graph"))} parte(s), pesos ${split(w, join(OUT, "beatthis", "weights"))} partes · sha256 ${createHash("sha256").update(w).digest("hex").slice(0, 12)}`);
  } else log("Sin Beat This! (corre scripts/pack-beatthis.py): el pulso y el compás usan el detector propio.");
  const wasm = join(ROOT, "node_modules", "onnxruntime-web", "dist", "ort-wasm-simd-threaded.jsep.wasm");
  if (existsSync(wasm)) log(`ONNX Runtime Web: ${split(readFileSync(wasm), join(OUT, "ort"))} partes.`);
  else log("Falta onnxruntime-web (corre npm install).");
}
