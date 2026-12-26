// Fase 17 en Chrome real: Desarrollar (motivo, continuar, groove) y Arreglar (grupo, adaptar, densidad, tensión,
// transiciones, versiones). Sin nube.
// Uso: node tests/e2e/arreglar.mjs http://localhost:4173/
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
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f17-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await sc(() => [...document.querySelectorAll(".sheet, .sheet .body, .esc-chordcard")].filter((e) => e.scrollWidth > e.clientWidth + 1).length); ok(!o, `${n}: nada se sale a lo ancho`); };
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(900); };
  const acordes = () => sc(() => window.__mf.ed.score.tracks[0].staves[0].bars.map((b) => b.voices[0].beats.map((x) => x.text).filter(Boolean).join(" ")));
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  const M = [[67, 69, 67, 64], [69, 72, 71, 69], [69, 67, 65, 69], [71, 74, 71, 67], [72, 71, 69, 67], [69, 67, 64, 60], [62, 65, 67, 71], [72]];
  await sc((M) => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "piano", name: "Melodía" }]); const t = 1; e.commit([...["C", "Am", "F", "G7", "C", "Am", "G7", "C"].map((val, b) => ({ k: "beatFx", t: 0, b, v: 0, i: 0, fx: "text", val })), ...M.map((m, b) => ({ k: "setVoice", t, b, v: 0, beats: m.map((p) => ({ dur: m.length === 1 ? 1 : 4, dots: 0, tup: 0, notes: [{ pitch: p, fx: [] }] })) })), { k: "barProp", b: 0, prop: "section", val: "A|Verso" }, { k: "barProp", b: 4, prop: "section", val: "B|Coro" }]); e.setCursor({ t, b: 1, i: 0 }); }, M);
  const mel = (b, t = 1) => sc(([b, t]) => window.__mf.ed.score.tracks[t].staves[0].bars[b].voices[0].beats.flatMap((x) => x.notes.filter((n) => !n.isTieDestination).map((n) => n.realValue)), [b, t]), pistas = () => sc(() => window.__mf.ed.score.tracks.length), undo = async () => { await sc(() => window.__mf.ed.undo()); await page.waitForTimeout(350); }, tab = async (n) => { await page.locator(".ar-tabs").getByRole("button", { name: n, exact: true }).click(); await page.waitForTimeout(350); };
  // 1. Desarrollar
  await cmd("desarrollar tu motivo"); await page.locator(".ar-card").first().waitFor(); ok(await page.locator(".ar-card").count() >= 7, `formas de tu motivo (${await page.locator(".ar-card").count()})`); await foto("motivo"); await cabe("motivo");
  ok(await sc(() => [...document.querySelectorAll(".ar-tabs button, .ar-card button")].every((b) => b.getBoundingClientRect().height >= 38)), "botones para el dedo"); await page.getByRole("button", { name: "Oír Espejo" }).click(); await page.getByRole("button", { name: "Cambiar tu idea por Espejo" }).click(); await page.waitForTimeout(500); ok((await mel(1)).join() === "69,65,67,69", `espejo en su compás (${await mel(1)})`); await undo(); ok((await mel(1)).join() === "69,72,71,69", "y se deshace");
  await sc(() => window.__mf.ed.setCursor({ b: 7, i: 0 })); await page.waitForTimeout(400); ok(/casi no hay notas/.test(await page.locator(".id-body").innerText()), "con una sola nota, lo dice"); await sc(() => window.__mf.ed.setCursor({ b: 6, i: 0 })); await tab("Continuar"); ok(await page.locator(".ar-card").count() === 3, "tres continuaciones"); await foto("seguir"); await page.getByRole("button", { name: /^Escribir Respuesta/ }).click(); await page.waitForTimeout(500); { const m = await mel(7); ok(m.length === 4 && [0, 4, 7].includes(m[3] % 12), `la respuesta llega a casa (${m})`); } await undo();
  await sc(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "drums", name: "Batería" }]); e.commit(Array.from({ length: 8 }, (_, b) => ({ k: "setVoice", t: 2, b, v: 0, beats: [[4, 7], [8, 3], [8, 5], [4, 7], [4, 3]].map(([dur, dyn]) => ({ dur, dots: 0, tup: 0, dyn, notes: [{ drum: 38, fx: [] }] })) }))); e.setCursor({ t: 1, b: 0, i: 0 }); }); await tab("Groove"); await page.getByRole("combobox", { name: "Copiar de la pista" }).selectOption({ label: "Batería" }); await page.getByRole("button", { name: "Tomar su groove" }).click(); await page.getByLabel("También el ritmo").check(); await foto("groove"); await cabe("groove"); await page.getByRole("button", { name: /^Aplicar a «Melodía»/ }).click(); await page.waitForTimeout(500); ok((await mel(0)).length === 5, `copia el ritmo (${await mel(0)})`); await undo();
  // 2. Arreglar
  await cmd("arreglar para grupo"); await page.locator(".ar-card").first().waitFor(); await foto("grupo"); await cabe("grupo"); let n0 = await pistas(); await page.getByRole("button", { name: "Oír Cuarteto de cuerdas" }).click(); await page.getByRole("button", { name: "Escribir Cuarteto de cuerdas" }).click(); await page.waitForTimeout(900); ok(await pistas() === n0 + 4 && (await mel(0, n0)).length === 4 && (await mel(0, n0 + 3)).length >= 1, "cuarteto: cuatro pistas con notas"); await undo();
  await page.getByRole("button", { name: "Escribir Mariachi" }).click(); await page.waitForTimeout(900); ok(await pistas() === n0 + 5, `mariachi: cinco pistas (${await pistas() - n0})`); await undo(); ok(await pistas() === n0, "se deshace de una vez");
  await tab("Adaptar"); await page.getByRole("combobox", { name: "Pasar a" }).selectOption("gtr_nylon"); await page.getByRole("button", { name: "Fácil", exact: true }).click(); await foto("adaptar"); await cabe("adaptar"); await page.getByRole("button", { name: /^Escribir para Guitarra de nylon/ }).click(); await page.waitForTimeout(700); ok(await pistas() === n0 + 1 && await sc(() => window.__mf.ed.score.tracks.at(-1).staves[0].bars.every((b) => b.voices[0].beats.every((x) => x.notes.every((n) => n.fret <= 5)))), "a guitarra, fácil: nada pasa del traste 5"); await undo();
  await tab("Tablero"); ok(await page.locator(".ar-c").count() === n0 * 2, "mapa con cada pista y sección"); await foto("densidad"); await cabe("densidad"); await page.getByRole("button", { name: /^Melodía en Coro/ }).click(); await page.waitForTimeout(300); ok(await sc(() => window.__mf.ed.cursor.b) === 4 && await page.getByRole("button", { name: "Melodía en Coro: callado" }).count() === 1, "un cuadro calla al instrumento en su sección"); await sc(() => window.__mf.ed.undo()); await page.waitForTimeout(400);
  await tab("Tensión"); await page.locator(".ar-curve").scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const box = await page.locator(".ar-curve").boundingBox(); await page.mouse.move(box.x + 4, box.y + box.height * 0.7); await page.mouse.down(); for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 4 + ((box.width - 8) * i) / 12, box.y + box.height * (0.7 - i * 0.055)); await page.mouse.up(); await page.waitForTimeout(500); ok(await page.locator(".ar-zone").count() >= 1 && await page.locator(".ar-lever").count() >= 1, `dibujas la curva y propone (${await page.locator(".ar-lever").count()} maneras)`); await foto("tension"); await cabe("tensión"); await page.locator(".ar-lever button").first().click(); await page.waitForTimeout(500); ok(/de \d+ a \d+ \(buscabas/.test(await page.locator("#toast").innerText()), `dice cuánto se movió (${await page.locator("#toast").innerText()})`); await undo();
  await tab("Transiciones"); await sc(() => window.__mf.ed.setCursor({ t: 1, b: 2, i: 0 })); await page.waitForTimeout(400); ok(/Verso.*Coro/.test(await page.locator(".id-body .note").first().innerText()), "se pone en el último compás de la sección"); await foto("transicion"); await page.getByRole("button", { name: /^Escribir Redoble/ }).click(); await page.waitForTimeout(500); ok((await sc(() => window.__mf.ed.score.tracks[2].staves[0].bars[3].voices[0].beats.length)) >= 7, "redoble en la batería"); await undo();
  await sc(() => window.__mf.ed.setCursor({ t: 1, b: 4, i: 0 })); await tab("Versiones"); await page.getByRole("button", { name: /^Hacer otra versión de «Coro»/ }).click(); await page.waitForTimeout(400); await sc(() => window.__mf.ed.commit([{ k: "setVoice", t: 1, b: 4, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 84, fx: [] }] }] }])); await page.getByRole("button", { name: "Versión A", exact: true }).click(); await page.waitForTimeout(500); ok((await mel(4)).join() === "72,71,69,67", "la A sigue intacta"); await foto("versiones"); await cabe("versiones"); await page.getByRole("button", { name: "Oír B" }).click(); await page.waitForTimeout(900); ok((await mel(4)).join() === "84" && await sc(() => window.__mf.engine?.playing ?? true), "oír B la pone y la toca"); await sc(() => { const e = window.__mf.engine; if (e?.playing) e.playPause(); });
  await page.getByRole("button", { name: "Quedarme con la B" }).click(); await page.waitForTimeout(400); ok((await mel(4)).join() === "84" && await page.getByRole("button", { name: "Versión A", exact: true }).count() === 0, "elegir deja una sola");
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`); ok((await sc(() => window.__csp)).length === 0, "la política de seguridad no bloquea nada"); await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nArreglar: todo bien.");
