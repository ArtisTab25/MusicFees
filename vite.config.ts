import { defineConfig, type Plugin } from "vite";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { alphaTab } from "@coderline/alphatab-vite";

// El motor WebAssembly de ONNX Runtime (21 MB) no va en el paquete: el transcriptor lo baja una vez
// como paquete descargable (scripts/models.mjs) y se lo pasa al motor en memoria.
const dropOrtWasm = (): Plugin => ({
  name: "mf-drop-ort-wasm",
  generateBundle(_, bundle) { for (const k of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(k)) delete bundle[k]; },
});

// El sonido de alphaTab, directo del hilo del sintetizador a la salida (src/player/hilo).
const hilo = (): Plugin => ({
  name: "mf-hilo",
  enforce: "pre",
  load(id) {
    const f = id.split("?")[0], src = (n: string) => readFileSync(resolve(__dirname, "src/player/hilo", n), "utf8");
    if (f.endsWith("alphaTab.worklet.mjs")) return src("salida.js");
    if (f.endsWith("alphaTab.worker.mjs")) return `import * as alphaTab from "./alphaTab.core.mjs";\n${src("worker.js")}\n${src("clic.js")}\nalphaTab.Environment.initializeWorker();\n`;
  },
  // El clic del metrónomo sencillo con acentos (clic.js): alphaTab no deja cambiarlo desde fuera.
  transform(code, id) {
    if (!id.split("?")[0].endsWith("alphaTab.core.mjs")) return;
    const old = "this.channelNoteOff(this._metronomeChannel, SynthConstants.MetronomeKey);", on = "this.channelNoteOn(this._metronomeChannel, SynthConstants.MetronomeKey, 95 / 127);";
    if (!code.includes(old) || !code.includes(on)) this.error("alphaTab cambió su metrónomo: revisa src/player/hilo/clic.js");
    return { code: code.replace(old, "const mfClic = globalThis.__mfClic; if (mfClic) mfClic(this, m, SynthConstants.MetronomeKey); else { " + old).replace(on, on + " }"), map: null };
  },
});

// Lista para el service worker: lo que hace falta para abrir la app y transcribir sin internet (código,
// fuente musical, modelo de notas y su motor). Los modelos grandes de separación tienen su propio guardado.
const precacheList = (): Plugin => ({
  name: "mf-precache-list",
  apply: "build",
  closeBundle() {
    const out = resolve(__dirname, "dist");
    if (!existsSync(out)) return;
    const files: string[] = ["./"];
    const walk = (d: string) => { for (const f of readdirSync(join(out, d))) { const r = d ? `${d}/${f}` : f; if (statSync(join(out, r)).isDirectory()) walk(r); else files.push(r); } };
    for (const d of ["assets", "font", "models/basic-pitch", "models/tfjs-wasm", "icons"]) if (existsSync(join(out, d))) walk(d);
    for (const f of ["index.html", "manifest.webmanifest", "soundfont/propios.sf3"]) if (existsSync(join(out, f))) files.push(f);
    writeFileSync(join(out, "precache.json"), JSON.stringify(files));
    // Plugins: lista aparte para descargarlos a pedido (Sonido y estudio → Plugins sin internet).
    if (existsSync(join(out, "wam"))) {
      const wam: [string, number][] = [];
      const w = (d: string) => { for (const f of readdirSync(join(out, d))) { const r = `${d}/${f}`, st = statSync(join(out, r)); if (st.isDirectory()) w(r); else if (!/\.(ts|dsp|md|map)$/.test(f) && f !== "files.json") wam.push([r, st.size]); } };
      w("wam");
      const bytes = wam.reduce((x, [, b]) => x + b, 0);
      writeFileSync(join(out, "wam", "files.json"), JSON.stringify({ files: wam, bytes, v: `${wam.length}-${bytes}` }));
    }
  },
});

// Política de seguridad de contenido (CSP) para la web y la app de Android: solo código de la propia app,
// WebAssembly de los modelos y conexiones a la propia app y a Supabase. El artefacto de Claude no la lleva
// (corre dentro de claude.ai con sus propias reglas).
const SUPABASE = "kxtjvycttkvunltojdht.supabase.co";
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' https://${SUPABASE} wss://${SUPABASE} https://artistab25.github.io blob: data:`,
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");
const csp = (): Plugin => ({
  name: "mf-csp",
  apply: "build", // el servidor de desarrollo inyecta scripts propios
  transformIndexHtml(html) {
    if (process.env.VITE_TARGET === "artifact") return html;
    return html.replace("<head>", `<head>\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">`);
  },
});

// Base relativa: funciona igual en GitHub Pages, en cualquier hosting y dentro de la app Android.
export default defineConfig({
  base: "./",
  // Versión visible en «Acerca de», en los respaldos y en el APK (una sola fuente: package.json).
  define: { __MF_TIENDA__: JSON.stringify(process.env.MF_TIENDA === "1"), __MF_VERSION__: JSON.stringify(JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf8")).version) },
  plugins: [hilo(), alphaTab(), dropOrtWasm(), precacheList(), csp()],
  // alphaTab calcula la ruta de su fuente musical desde su propio archivo: no se pre-empaqueta.
  optimizeDeps: { exclude: ["@coderline/alphatab", "onnxruntime-web"] },
  worker: { plugins: () => [hilo(), dropOrtWasm()] },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
  server: { host: true },
});
