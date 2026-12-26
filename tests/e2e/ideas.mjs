// Fase 16 en Chrome real: ventana Ideas (siguiente acorde, cambiar, por qué, modular, revisar), acorde fantasma con Tab, e
// ideas en la hoja en vivo, también con la hoja transportada. Sin nube.
// Uso: node tests/e2e/ideas.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const fallas = [];
const ok = (cond, msg) => { console.log(`${cond ? "✓" : "✗"} ${msg}`); if (!cond) fallas.push(msg); };

async function abrir(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, serviceWorkers: "block" }); // sin la recarga única del service worker
  await ctx.route(/supabase\.co/, (r) => r.abort()); // la prueba no toca la nube real
  await ctx.addInitScript((v) => {
    if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera" }));
    // Lo que bloquee la política de seguridad de contenido (CSP) se anota para fallar la prueba.
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  }, LEGAL);
  const page = await ctx.newPage();
  const atras = page.goBack.bind(page); page.goBack = async (o) => { await page.waitForTimeout(250); return atras(o); };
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

const SHOTS = process.env.SHOTS;
for (const [w, h] of [[375, 740], [1280, 800]]) {
  console.log(`\n${w} × ${h}`);
  const { ctx, page, errores } = await abrir(w, h); page.on("dialog", (d) => d.accept());
  const sc = (f, a) => page.evaluate(f, a);
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f16-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await sc(() => [...document.querySelectorAll(".sheet, .sheet .body, .esc-chordcard")].filter((e) => e.scrollWidth > e.clientWidth + 1).length); ok(!o, `${n}: nada se sale a lo ancho`); };
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(900); };
  const acordes = () => sc(() => window.__mf.ed.score.tracks[0].staves[0].bars.map((b) => b.voices[0].beats.map((x) => x.text).filter(Boolean).join(" ")));
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  await sc(() => { const e = window.__mf.ed; e.setCursor({ t: 0, b: 0, i: 0 }); e.commit(["C", "Am", "Dm"].map((val, b) => ({ k: "beatFx", t: 0, b, v: 0, i: 0, fx: "text", val }))); e.setCursor({ t: 0, b: 3, i: 0 }); });
  // 1. Siguiente acorde
  await cmd("siguiente acorde"); await page.locator(".id-card").first().waitFor();
  ok(await sc(() => [...document.querySelectorAll(".id-top + .menu-tabs button, .id-card button")].every((b) => b.getBoundingClientRect().height >= 38)), "los botones se pueden tocar con el dedo");
  ok(/Do mayor|C mayor/.test(await page.locator(".id-key").innerText()), `tono detectado (${await page.locator(".id-key").innerText()})`);
  ok(/después de Dm/.test(await page.locator(".id-body .note").first().innerText()) && await page.locator(".id-card").count() >= 3, "propone para el compás vacío, después de Dm"); await foto("sigue"); await cabe("siguiente");
  await page.locator(".id-mix summary").click(); await page.locator("#id-a").selectOption("jazz"); await page.waitForTimeout(200); await foto("genero"); await cabe("género");
  ok(await page.locator(".id-card b").first().innerText() === "G7", "en jazz, tras Dm propone G7"); await page.getByRole("button", { name: "Escribir G7 en el compás 4" }).click(); await page.waitForTimeout(500);
  ok((await acordes())[3] === "G7", "lo escribe en su compás"); await page.locator(".id-card").getByRole("button", { name: /^Oír/ }).first().click();
  // 2. Fantasma
  await page.locator("#id-ghost").check(); await sc(() => window.__mf.ed.setCursor({ b: 4, i: 0 })); await page.waitForTimeout(900);
  ok(await page.locator(".ghost-chord").isVisible(), `el acorde fantasma aparece (${await page.locator(".ghost-chord").innerText()})`); await foto("fantasma"); const g = await page.locator(".ghost-chord").innerText();
  await page.getByRole("button", { name: "Cerrar todo" }).click(); await sc(() => document.activeElement?.blur?.()); await page.waitForTimeout(300); await page.keyboard.press("Tab"); await page.waitForTimeout(700);
  ok((await acordes())[4] === g, `Tab lo escribe (${(await acordes())[4]})`); await sc(() => window.__mf.ed.undo()); await page.waitForTimeout(300); ok((await acordes())[4] === "", "y se deshace");
  // 3. Por qué, cambiar, modular
  await sc(() => window.__mf.ed.setCursor({ b: 3, i: 0 })); await cmd("por que suena"); ok(/dominante/.test(await page.locator(".id-why").innerText()), "explica el acorde del cursor"); await foto("porque"); await cabe("por qué");
  await page.getByRole("button", { name: "Cambiar", exact: true }).click(); await page.getByRole("button", { name: "Cambiar G7 por Db7" }).click(); await page.waitForTimeout(400); ok((await acordes())[3] === "Db7", "cambia por el sustituto tritonal"); await foto("cambia");
  await page.getByRole("button", { name: "Modular" }).click(); await page.locator("#id-to").selectOption("G"); await page.waitForTimeout(200); await foto("modula"); await cabe("modular"); await sc(() => window.__mf.ed.setCursor({ b: 5, i: 0 })); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Escribir la ruta Directa" }).click(); await page.waitForTimeout(500); ok((await acordes()).slice(5, 7).join() === "D7,G", `escribe la ruta (${(await acordes()).join("|")})`);
  // 4. Revisor
  await sc(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "piano", name: "Voz" }]); const t = e.score.tracks.length - 1; e.commit([{ k: "setVoice", t, b: 0, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 65, fx: [] }] }] }]); });
  await page.getByRole("button", { name: "Revisar" }).click(); await page.waitForTimeout(400); ok(/Fa pelea con C/.test(await page.locator(".id-body").innerText()), "señala la nota que choca"); await foto("revisa"); await cabe("revisar");
  await page.getByRole("button", { name: "Cambiar a Mi" }).click(); await page.waitForTimeout(400); ok(await sc(() => window.__mf.ed.score.tracks.at(-1).staves[0].bars[0].voices[0].beats[0].notes.map((n) => n.realValue).join()) === "64" && /No encontré/.test(await page.locator(".id-body").innerText()), "el arreglo la mueve y ya no aparece");
  // 5. En la hoja en vivo, un tono arriba
  await page.reload(); await page.getByRole("button", { name: /Tocar en vivo/ }).click({ timeout: 30000 }); await page.getByRole("button", { name: /^Desde «/ }).click();
  await page.locator(".esc-chart").waitFor(); await page.getByRole("button", { name: "Subir un tono" }).click(); await page.waitForTimeout(500); await page.getByRole("button", { name: "Editar" }).click(); await page.waitForTimeout(500);
  await page.locator(".bar").nth(2).click({ position: { x: 5, y: 5 } }); await page.locator(".esc-barcard").getByRole("button", { name: "Ideas", exact: true }).click(); await page.locator(".esc-barcard .id-card").first().waitFor({ timeout: 8000 });
  const t = await page.locator(".esc-barcard").innerText(); ok(/Em · ii/.test(t), "en la hoja subida un tono, el Dm se explica como Em"); await foto("hoja"); await cabe("ideas en la hoja");
  await page.locator(".esc-barcard").getByRole("button", { name: /^Poner / }).first().click(); await page.waitForTimeout(900); const nuevo = (await acordes())[2]; ok(nuevo && nuevo !== "Dm", `y lo que elijo llega a la canción en su tono (${nuevo})`);
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`); ok((await sc(() => window.__csp)).length === 0, "la política de seguridad no bloquea nada"); await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nIdeas: todo bien.");
