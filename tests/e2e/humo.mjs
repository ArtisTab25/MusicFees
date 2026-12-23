// Prueba de humo en Chrome real: abre la app compilada a tamaño de teléfono y de escritorio, escribe notas,
// guarda, recarga y hace un respaldo de ida y vuelta. Corre en GitHub Actions antes de publicar.
// Uso: node tests/e2e/humo.mjs http://localhost:4173/   (CHROME_PATH para otro navegador)
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// Micrófono de mentira: La (220 Hz) y Mi (330 Hz) alternados, una nota cada 0,6 s (negras a 100 bpm).
const WAV = join(tmpdir(), "mf-humo-mic.wav");
{
  const sr = 48000, n = Math.round(sr * 9.6), b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = Math.floor(t / 0.6), u = t - k * 0.6, f = k % 2 ? 329.63 : 220, env = Math.min(1, u / 0.01) * Math.exp(-u * 2.5) * Math.min(1, (0.6 - u) / 0.03);
    let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(2 * Math.PI * f * h * t) / h;
    b.writeInt16LE(Math.round(v * env * 9000), 44 + i * 2);
  }
  writeFileSync(WAV, b);
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${WAV}`] });
const fallas = [];
const ok = (cond, msg) => { console.log(`${cond ? "✓" : "✗"} ${msg}`); if (!cond) fallas.push(msg); };

async function abrir(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, serviceWorkers: "block" }); // sin la recarga única del service worker
  await ctx.route(/supabase\.co/, (r) => r.abort()); // la prueba no toca la nube real
  await ctx.addInitScript((v) => {
    if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true }));
    // Lo que bloquee la política de seguridad de contenido (CSP) se anota para fallar la prueba.
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  }, LEGAL);
  const page = await ctx.newPage();
  const errores = [], externos = [];
  page.on("pageerror", (e) => { errores.push(e.message); if (process.env.STACK) console.log(e.stack); });
  page.on("request", (r) => { if (/fonts\.googleapis|fonts\.gstatic/.test(r.url())) externos.push(r.url()); });
  const t0 = Date.now();
  await page.goto(APP);
  await page.waitForFunction(() => window.__mf && document.querySelector(".sheet"), null, { timeout: 60000 });
  await page.getByRole("button", { name: /Continuar/ }).waitFor({ timeout: 30000 });
  // Arranque medido en cada versión (meta del plan: escribiendo en menos de 3 s en el teléfono).
  console.log(`  arranque hasta Inicio: ${Date.now() - t0} ms`);
  await page.waitForTimeout(1000);
  return { ctx, page, errores, externos };
}
const notas = (page) => page.evaluate(() => window.__mf.ed.score.tracks[0].staves[0].bars[0].voices[0].beats.flatMap((b) => b.notes.map((n) => `${n.string}:${n.fret}`)));
async function aRespaldo(page) {
  const boton = page.getByRole("button", { name: /^Respaldo/ });
  if (!(await page.getByRole("button", { name: /Mis canciones/ }).count())) {
    await page.reload(); // al abrir, la app muestra Inicio
    await page.getByRole("button", { name: /Mis canciones/ }).waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
  }
  for (let i = 0; i < 3 && !(await boton.count()); i++) {
    await page.getByRole("button", { name: /Mis canciones/ }).click();
    await boton.first().waitFor({ timeout: 8000 }).catch(() => {});
  }
  await boton.first().click();
  await page.getByRole("button", { name: "Descargar respaldo (.zip)" }).waitFor();
}

for (const [w, h] of [[390, 844], [1366, 768]]) {
  console.log(`— ${w}×${h}`);
  let { ctx, page, errores, externos } = await abrir(w, h);
  ok(/Continuar/.test(await page.locator(".sheet").last().innerText()), "abre en Inicio");
  await page.getByRole("button", { name: /Continuar/ }).click();
  // Espera a que alphaTab termine de dibujar (antes de eso el teclado no tiene dónde escribir).
  await page.waitForFunction(() => !/Cargando partitura/.test(document.querySelector("main")?.textContent ?? "") && !document.querySelector(".sheet"), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.locator('[aria-label="Teclado de edición"]').focus();
  for (const k of ["3", " ", "5", " ", "7", " "]) { await page.keyboard.press(k === " " ? "Space" : k); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
  const escritas = await notas(page);
  ok(JSON.stringify(escritas) === JSON.stringify(["6:3", "6:5", "6:7"]), `escribe tres notas con el teclado (${escritas.join(" ")})`);
  await page.evaluate(() => window.__mf.saveNow());
  await page.reload();
  await page.waitForFunction(() => window.__mf && document.querySelector(".sheet"));
  await page.getByRole("button", { name: /Continuar/ }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(1000);
  ok((await notas(page)).length === 3, "las notas siguen ahí después de recargar");
  // Sonido: reproducir con el sintetizador y con el motor de estudio (worklets, WebAssembly de efectos).
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Reproducir" }).first().click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__mf.engine.playPause());
  await page.evaluate(() => window.__mf.setFx(true)).catch(() => {});
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__mf.engine.playPause());
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__mf.engine.playing && window.__mf.engine.playPause());
  const csp = await page.evaluate(() => window.__csp);
  ok(csp.length === 0, `la política de seguridad no bloquea nada${csp.length ? ": " + [...new Set(csp)].join(" / ") : ""}`);
  // Tocar en vivo: el ejemplo se dibuja, un acorde muestra sus figuras y la hoja queda guardada.
  await page.reload();
  await page.getByRole("button", { name: /Tocar en vivo/ }).click({ timeout: 30000 });
  await page.getByRole("button", { name: "Ver un ejemplo" }).click();
  await page.locator(".esc-chart .esc-sec").first().waitFor({ timeout: 15000 });
  ok(await page.locator(".esc-chart .esc-sec").count() === 4, "Escenario dibuja las 4 secciones del ejemplo");
  await page.locator(".esc-chart .ch").first().click();
  ok(await page.locator(".esc-shapegrid svg").count() >= 3, "un acorde muestra sus figuras");
  await page.goBack(); // Atrás del teléfono/navegador: cierra las figuras, no sale de la app
  await page.waitForTimeout(400);
  ok(await page.locator(".esc-chordpop").count() === 0 && await page.locator(".esc-chart").count() === 1, "Atrás cierra las figuras y se queda en la hoja");
  await page.goBack();
  await page.locator(".esc-list").waitFor({ timeout: 5000 });
  ok(/Cumbia de ejemplo/.test(await page.locator(".esc-list").innerText()), "Atrás regresa a la lista y la hoja quedó guardada");
  await page.getByRole("button", { name: "Atrás" }).click();
  await page.getByRole("button", { name: /Mis canciones/ }).waitFor();
  // Herramientas junto a la partitura: micrófono, Taller y buscador, sin tapar la música.
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.waitForTimeout(600);
  const alto = () => page.evaluate(() => Math.round(document.querySelector("#scoreWrap").getBoundingClientRect().height / innerHeight * 100));
  const meta = 45;
  let a = await alto(); ok(a >= meta, `la partitura ocupa ${a} % del alto al escribir`);
  await page.evaluate(() => window.__mf.ed.setCursor({ b: 2, i: 0 }));
  await page.getByRole("button", { name: "Grabar con el micrófono y escribir" }).click();
  await page.locator(".hm .rec.on").waitFor({ timeout: 8000 });
  a = await alto(); ok(a >= meta, `con el micrófono abierto queda ${a} %`);
  await page.waitForTimeout(8000);
  await page.getByRole("button", { name: "Grabar con el micrófono y escribir" }).click();
  await page.getByRole("button", { name: /^Escribir en/ }).click({ timeout: 15000 });
  await page.waitForTimeout(400);
  const oidas = await page.evaluate(() => window.__mf.ed.track.staves[0].bars.slice(2, 5).flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.filter((n) => !n.isTieDestination).map((n) => n.realValue % 12))));
  ok(oidas.length >= 6 && oidas.every((x) => x === 9 || x === 4), `el micrófono escribe lo que oye: La y Mi (${oidas.length} notas)`);
  await page.evaluate(() => window.__mf.ed.undo());
  await page.evaluate(() => window.__sheets.commands());
  await page.locator("#cmd-q").fill("taller");
  await page.keyboard.press("Enter");
  await page.getByRole("region", { name: "Taller armónico" }).waitFor({ timeout: 8000 });
  a = await alto(); ok(a >= meta, `con el Taller abierto queda ${a} %`);
  const nota = () => page.locator(".sheet.dock .note").nth(1).innerText();
  const n1 = await nota();
  await page.evaluate(() => window.__mf.ed.setCursor({ b: 4, i: 0 })); await page.waitForTimeout(500);
  ok(n1 !== await nota() && /compás 5/.test(await nota()), "el Taller sigue al cursor");
  await page.locator(".sheet.dock").getByRole("button", { name: "Cerrar todo" }).click();
  for (const [q, ver, lee] of [["7/8", "7/8", () => window.__mf.ed.masterBar.timeSignatureNumerator + "/" + window.__mf.ed.masterBar.timeSignatureDenominator], ["132 bpm", "132", () => String(Math.round(window.__mf.ed.tempoHere))]]) {
    await page.evaluate(() => window.__sheets.commands());
    await page.locator("#cmd-q").fill(q); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    ok(await page.evaluate(lee) === ver, `el buscador entiende «${q}»`);
    await page.evaluate(() => window.__mf.ed.undo());
  }
  await page.evaluate(() => window.__sheets.transcribe());
  ok(await page.getByRole("dialog", { name: "Transcribir audio" }).waitFor({ timeout: 8000 }).then(() => true, () => false), "el transcriptor abre");
  await page.reload();
  await page.getByRole("button", { name: /Mis canciones/ }).waitFor({ timeout: 30000 });
  // Aprender: abre el instrumento en 3D sobre la canción (o avisa si este Chrome no tiene WebGL).
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__mf.learn());
  await page.waitForFunction(() => document.querySelector(".learn canvas") || /3D/.test(document.querySelector("#toast")?.textContent ?? ""), null, { timeout: 20000 });
  ok(true, `Aprender abre (${await page.locator(".learn canvas").count() ? "con WebGL" : "sin WebGL: avisa"})`);
  await page.evaluate(() => window.__mf.learn()); // lo cierra
  await page.waitForTimeout(300);
  ok(await page.locator(".learn").count() === 0, "Aprender se cierra");
  await page.reload();
  await page.getByRole("button", { name: /Mis canciones/ }).waitFor({ timeout: 30000 });
  // Respaldo de ida y vuelta
  await aRespaldo(page);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.getByRole("button", { name: "Descargar respaldo (.zip)" }).click()]);
  const zip = join(tmpdir(), `mf-humo-${w}.zip`);
  await dl.saveAs(zip);
  ok(/^MusicFees-respaldo-.*\.zip$/.test(dl.suggestedFilename()), "descarga el respaldo");
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`);
  ok(externos.length === 0, "no pide tipografías a Google");
  await ctx.close();
  ({ ctx, page, errores } = await abrir(w, h));
  await aRespaldo(page);
  await page.setInputFiles(".sheet input[type=file]", zip);
  await page.waitForFunction(() => /Restaurado|No pude restaurar/.test([...document.querySelectorAll(".sheet")].at(-1)?.innerText ?? ""), null, { timeout: 20000 });
  const txt = await page.locator(".sheet").last().innerText();
  ok(/Restaurado: 1 canción nueva/.test(txt), "restaura el respaldo en un dispositivo nuevo");
  ok(/1 hoja o repertorio/.test(txt), "el respaldo trae la hoja de cifrado");
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("mf:songs")).find((x) => x.title === "Mi primera canción" && x.id !== window.__mf.songId)?.id);
  await page.evaluate((id) => window.__mf.openSong(id), id);
  ok((await notas(page)).length === 3, "la canción restaurada trae sus notas");
  ok(errores.length === 0, `sin errores al restaurar${errores.length ? ": " + errores.join(" / ") : ""}`);
  await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nPrueba de humo: todo bien.");
