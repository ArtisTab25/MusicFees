// Fase 18 en Chrome real: instrumentos en 3D (vientos, arcos, láminas, percusión de mano), arcos y aire, y partes
// transpositoras. Sin nube.
// Uso: node tests/e2e/instrumentos.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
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
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f18-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await sc(() => [...document.querySelectorAll(".sheet, .sheet .body, .esc-chordcard")].filter((e) => e.scrollWidth > e.clientWidth + 1).length); ok(!o, `${n}: nada se sale a lo ancho`); };
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(900); };
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  const pon = (preset, bars, name = preset) => sc(([preset, bars, name]) => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset, name }]); const t = e.score.tracks.length - 1; e.commit(bars.map((l, b) => ({ k: "setVoice", t, b, v: 0, beats: l.map(([p, dur]) => ({ dur, dots: 0, tup: 0, notes: p ? [{ pitch: p, fx: [] }] : [] })) }))); e.setCursor({ t, b: 0, i: 0, v: 0 }); return t; }, [preset, bars, name]);
  // 1. Aprender: cada familia se ve como lo que es
  const abre = async () => { if (await page.locator(".learn").count()) { await sc(() => window.__mf.learn()); await page.waitForTimeout(200); } await sc(() => window.__mf.learn()); await page.waitForFunction(() => document.querySelector(".learn canvas") || /3D/.test(document.querySelector("#toast")?.textContent ?? ""), null, { timeout: 60000 }); await page.waitForTimeout(600); return page.locator(".learn canvas").count(); };
  const casos = [["flute", 71, /Si4: izquierda 1, pulgar, llave de mi♭/], ["sax_alto", 58, /la lee como Sol4.*izquierda 1-2-3/], ["trumpet", 63, /pistón 1/], ["trombone", 50, /4\.ª posición/], ["violin", 74, /dedo 3 en la segunda.*arco abajo/], ["marimba", 66, /Fa♯4/], ["harp", 66, /pedal en sostenido/], ["oboe", 67, /izquierda 1-2-3/], ["bassoon", 48, /llave de susurro/], ["charcheta", 61, /la lee como Si♭4.*pistón 1/], ["accordion_btn", 65, /cerrando, botón 5/, "Acordeón de botones"]];
  let gl = true;
  for (const [id, p, re, name] of w === 375 ? casos : casos.slice(0, 5)) {
    await pon(id, [[[p, 4], [p + 2, 4], [p + 4, 4], [p + 5, 4]]], name); if (!(await abre())) { gl = false; console.log("  sin WebGL: no se prueba el 3D"); break; }
    const t = await page.locator(".learn-finger").innerText(); ok(re.test(t), `${id}: ${t}`); await foto(id);
  }
  if (gl) {
    ok(await sc(() => document.documentElement.scrollWidth <= innerWidth + 1), "la ventana cabe a lo ancho");
    if (await page.getByRole("button", { name: "Controles" }).isVisible()) await page.getByRole("button", { name: "Controles" }).click();
    const m = page.getByRole("combobox", { name: "Modelo del instrumento" }); await m.selectOption("recorder"); await page.waitForTimeout(500); ok(/hoyos|fuera de lo que/.test(await page.locator(".learn-finger").innerText()), "se puede ver con otro instrumento"); await m.selectOption("keys"); await page.waitForTimeout(500); ok(await page.locator(".learn-finger").isHidden(), "y como piano"); await m.selectOption("auto");
    // Cuerdas con su propio cuerpo y percusión elegida a mano
    const ctl = async () => { const b = page.getByRole("button", { name: "Controles" }); if (await b.isVisible() && await b.getAttribute("aria-expanded") !== "true") await b.click(); };
    await pon("jarana", [[[64, 4], [65, 4], [67, 4], [69, 4]]]); await abre(); await ctl(); await page.getByRole("button", { name: "Completa", exact: true }).click(); await page.waitForTimeout(700); ok(await page.getByRole("button", { name: "Completa", exact: true }).getAttribute("aria-pressed") === "true", "la jarana se ve completa"); await foto("jarana");
    const cx = await m.boundingBox(); ok(cx && cx.x >= 0 && cx.x + cx.width <= w + 1, "los controles caben");
    await sc(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "drums", name: "Ritmo" }]); const t = e.score.tracks.length - 1; e.commit([{ k: "setVoice", t, b: 0, v: 0, beats: [36, 42, 36, 42].map((x) => ({ dur: 4, dots: 0, tup: 0, notes: [{ pitch: x, fx: [], perc: x, drum: x }] })) }]); e.setCursor({ t, b: 0, i: 0, v: 0 }); });
    await abre(); await ctl(); await m.selectOption("cajon"); await page.waitForTimeout(500); ok(/Azul: grave: palma/.test(await page.locator(".learn-legend").innerText()), "una pista de batería se puede ver como cajón"); await foto("cajon"); await m.selectOption("kit"); await page.waitForTimeout(400); ok(/pieza del kit/.test(await page.locator(".learn-legend").innerText()), "y volver a la batería completa");
    await sc(() => window.__mf.learn()); await page.waitForTimeout(200);
  }
  // 2. Arcos y aire
  const V = await pon("violin", [[[67, 4], [69, 8], [71, 8], [72, 4], [74, 4]], [[76, 2], [74, 4], [72, 4]], [[71, 4], [72, 4], [74, 4], [76, 4]], [[72, 1]]]);
  await cmd("arcos, aire"); await page.locator(".ar-mark").first().waitFor(); await foto("arcos"); await cabe("arcos"); ok(/arcos? marcados? y \d+ ligadura/.test(await page.locator(".id-body").innerText()), "propone arcos y ligaduras con su porqué");
  const notas = () => sc((t) => window.__mf.ed.score.tracks[t].staves[0].bars.slice(0, 4).map((b) => b.voices[0].beats.map((x) => x.notes[0]?.realValue)).join("|"), V), n0 = await notas(), marcas = () => sc((t) => window.__mf.ed.score.tracks[t].staves[0].bars.slice(0, 4).flatMap((b) => b.voices[0].beats).filter((x) => x.pickStroke || x.notes.some((n) => n.slurDestination) || x.text === "’").length, V);
  await page.getByRole("button", { name: "Ponerlas", exact: true }).click(); await page.waitForTimeout(700); ok(await marcas() > 1 && await notas() === n0, `pone las marcas sin tocar las notas (${await marcas()})`); await foto("marcas"); await page.getByRole("button", { name: "Quitar las que hay" }).click(); await page.waitForTimeout(500); ok(await marcas() === 0, "y las quita");
  await pon("trumpet", Array.from({ length: 8 }, (_, b) => (b === 3 ? [[70, 1]] : [[70, 4], [72, 4], [74, 4], [72, 4]]))); await page.waitForTimeout(500); ok(/respiros/.test(await page.locator(".id-body").innerText()), "en la trompeta propone respiros"); await foto("aire");
  const chicos = await sc(() => [...document.querySelectorAll(".ar-tabs button, .ar-mark, .id-body button")].filter((b) => b.getBoundingClientRect().height < 38).map((b) => b.textContent)); ok(!chicos.length, `botones para el dedo ${chicos.join(", ")}`);
  // 3. Partes transpositoras
  await cmd("exportar"); await page.getByRole("button", { name: "Partes para la banda" }).click(); const tono = page.getByRole("combobox", { name: "Tono en que lee trumpet" }).first(); await tono.waitFor(); ok(await tono.inputValue() === "2", "la trompeta lee en si♭"); await page.locator(".sheet .menu-tabs button", { hasText: /^Solo trumpet$/ }).click(); await page.waitForTimeout(300); await foto("partes"); await cabe("partes");
  const antes = await sc(() => window.__mf.ed.track.staves[0].displayTranspositionPitch), [d] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), page.getByRole("button", { name: /^Exportar Partes/ }).click()]), zip = readFileSync(await d.path()); ok(zip.includes("%PDF") || zip.length > 20000, `baja el .zip con la parte (${Math.round(zip.length / 1024)} KB)`); if (SHOTS) writeFileSync(`${SHOTS}/f18-${w}-parte.zip`, zip);
  ok(await sc(() => window.__mf.ed.track.staves[0].displayTranspositionPitch) === antes, "la partitura de la canción no se movió");
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`); ok((await sc(() => window.__csp)).length === 0, "la política de seguridad no bloquea nada"); await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nInstrumentos: todo bien.");
