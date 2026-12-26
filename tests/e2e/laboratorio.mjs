// Fase 21: mano nueva, laboratorio sin canción, revisor de la pista y «Esto está mal».
import { chromium } from "playwright-core"; import { readFileSync } from "node:fs";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version, URL0 = process.env.URL ?? "http://localhost:4173/", SHOTS = process.env.SHOTS; let bad = 0;
const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [w, hh] of [[375, 812], [1280, 800]]) {
  console.log(`— ${w}×${hh}`);
  const ctx = await b.newContext({ viewport: { width: w, height: hh }, hasTouch: w < 700, serviceWorkers: "block" }), sent = []; await ctx.route(/supabase\.co/, (r) => { sent.push(r.request().url()); return r.abort(); });
  await ctx.addInitScript((v) => { if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera" })); }, LEGAL);
  const page = await ctx.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("dialog", (d) => d.accept()); page.setDefaultTimeout(60000);
  const btn = (n, o = page) => o.getByRole("button", { name: n, exact: true }), foto = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/lab-${n}-${w}.png` }); };
  const ctl = async (on) => { const m = btn("Controles"); if (await m.isVisible() && (await m.getAttribute("aria-expanded") === "true") !== on) await m.click(); await page.waitForTimeout(250); };
  await page.goto(URL0); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(800);
  // Una pista de guitarra con un acorde bueno y otro imposible.
  await page.evaluate(() => { const e = window.__mf.ed, n = (l) => ({ dur: 2, dots: 0, tup: 0, notes: l.map(([str, fret]) => ({ str, fret, pitch: [0, 40, 45, 50, 55, 59, 64][str] + fret, fx: [] })) }); e.commit([{ k: "trackAdd", preset: "gtr_steel", name: "Guitarra" }]); const t = e.score.tracks.length - 1; e.commit([{ k: "setVoice", t, b: 0, v: 0, beats: [n([[2, 3], [3, 2], [4, 0], [5, 1], [6, 0]]), n([[1, 1], [6, 13]])] }]); e.setCursor({ t, b: 0, i: 0, v: 0 }); e.rerender(); });
  await page.waitForTimeout(500); await page.locator(".btn3d").click(); await page.locator(".learn canvas").waitFor(); await page.waitForTimeout(3500); await foto("mano");
  await ctl(true); await page.getByLabel("Tono de piel").selectOption({ label: "Piel: oscura" }); await btn("Revisar pista").click(); const rev = page.locator("dialog.rev"); await rev.waitFor();
  ok(/Revisé 2 golpes: 1 bien y 1 con algo/.test(await rev.innerText()), "el revisor distingue el acorde bueno del imposible"); await foto("revision");
  await rev.locator(".lab-bad").first().click(); await page.waitForTimeout(400); ok(/2\/2/.test(await page.locator(".learn-at").first().innerText()), "y lleva al golpe que falla"); 
  await ctl(true); await btn("Esto está mal").click(); const rep = page.locator("dialog.rep"); await rep.waitFor(); ok(await rep.locator("img").evaluate((i) => i.naturalWidth > 100), "el reporte lleva la foto del dibujo");
  ok(await rep.locator("input[type=checkbox]").isDisabled(), "sin cuenta no se puede enviar a la nube"); await rep.getByLabel("¿Qué está mal?").fill("El meñique no llega"); await foto("reporte"); await btn("Guardar reporte", rep).click(); await page.waitForTimeout(300);
  ok(await rep.count() === 0 && await page.evaluate(() => { const r = JSON.parse(localStorage.getItem("mf:reports"))[0]; return r.note === "El meñique no llega" && r.data.fingers.length === 2 && !!r.data.camera; }), "queda guardado con nota, dedos y ángulo");
  ok(!sent.some((u) => /mf_report/.test(u)), "nada salió a la nube");
  await ctl(true); await btn("Laboratorio").click(); const lab = page.locator("dialog.lab"); await lab.waitFor(); await page.waitForFunction(() => /automática/.test(document.querySelector(".lab-verdict")?.textContent ?? "")); await page.waitForTimeout(1500);
  ok(/Do mayor/.test(await lab.locator(".lab-text").innerText()) && /llegan a sus notas/.test(await lab.locator(".lab-verdict").innerText()), "abre con el instrumento de la pista y un Do mayor medido"); await foto("inicio");
  for (const [id, re] of [["violin", /Do/], ["keys", /pulgar|índice|meñique/], ["trumpet", /pist|sin|al aire/i], ["accordion_btn", /cerrando|abriendo/], ["harp", /Do/], ["solo:cajon", /grave/i], ["kit", /Bombo/], ["mandolin", /cuerda/]]) { await lab.getByLabel("Instrumento", { exact: true }).selectOption(id); await page.waitForTimeout(700); ok(re.test(await lab.locator(".lab-text").innerText()), `${id}: ${(await lab.locator(".lab-text").innerText()).slice(0, 60)}`); }
  await lab.getByRole("button", { name: "Escalas", exact: true }).click(); await btn("Paso siguiente", lab).click(); ok(/^2\//.test(await lab.locator(".learn-at").innerText()), "las escalas van paso a paso");
  await btn("Se ve bien", lab).click(); ok(/vista/i.test(await lab.locator('.lab-grid [aria-pressed="true"]').innerText()), "lo que apruebas queda marcado");
  await btn("Revisar todos los instrumentos", lab).click(); await lab.getByText(/^Revisé [\d,.]+ posturas/).waitFor({ timeout: 180000 }); const t = await lab.getByText(/^Revisé/).innerText(); ok(/^Revisé \d\d/.test(t), t); ok(await lab.locator(".lab-all tbody tr").count() > 45, "la cuadrícula tiene todos los instrumentos"); await lab.locator(".lab-all").scrollIntoViewIfNeeded(); await foto("todos");
  ok(await lab.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), "sin desborde"); await btn("Reportes", lab).click(); await page.waitForTimeout(300); ok(/El meñique no llega/.test(await page.locator("dialog.rep").innerText()), "los reportes se pueden volver a ver");
  await page.goBack(); await page.waitForTimeout(400); ok(await page.locator("dialog.rep").count() === 0 && await lab.count() === 1, "«Atrás» cierra solo la ventana de arriba"); await page.keyboard.press("Escape"); await page.waitForTimeout(600); ok(await lab.count() === 0 && await page.locator(".learn canvas").count() === 1, "Escape vuelve a la canción");
  await page.waitForTimeout(1500); await foto("vuelta"); ok(!errs.length, `sin errores en la página ${errs.slice(0, 2).join(" | ")}`); await ctx.close();
}
await b.close(); console.log(bad ? `Laboratorio: ${bad} fallas.` : "Laboratorio: todo bien."); process.exit(bad ? 1 : 0);
