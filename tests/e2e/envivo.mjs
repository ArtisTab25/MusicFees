// Fase 14 en Chrome real: hoja libre → frase grabada → canción ligada, cambios en los dos sentidos, bandeja con
// candado, ensayo, repertorio fijado y ligar una hoja vieja. Micrófono simulado, sin nube.
// Uso: node tests/e2e/envivo.mjs http://localhost:4173/   (CHROME_PATH para otro navegador)
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// Micrófono de mentira: La (220 Hz) y Mi (330 Hz) alternados, una nota cada 0,6 s (negras a 100 bpm).
const WAV = join(tmpdir(), "mf-envivo-mic.wav");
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
    if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera" }));
    // Lo que bloquee la política de seguridad de contenido (CSP) se anota para fallar la prueba.
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  }, LEGAL);
  const page = await ctx.newPage();
  // Un respiro antes de «Atrás»: en una máquina lenta el guion se adelantaba a que la app anotara la ventana en el historial.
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
  const { ctx, page, errores } = await abrir(w, h);
  page.on("dialog", (d) => d.accept());
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f14-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await page.evaluate(() => [...document.querySelectorAll(".esc, .esc-chordcard, .esc-stage-scroll")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className + e.scrollWidth)); ok(!o.length, `${n}: nada se sale a lo ancho${o.length ? " " + o : ""}`); };
  const sc = (f, a) => page.evaluate(f, a);
  await page.getByRole("button", { name: /Tocar en vivo/ }).click();
  // 1. Hoja escrita a mano, sin canción
  await page.getByRole("button", { name: "Nueva hoja" }).click();
  await page.locator(".esc-src").fill("Título: Prueba viva\nTempo: 100\nCompás: 4/4\n\n[A] Am | F | C | G\n> hola | que | tal\n[B] Dm | E7 | r4 \"Marimba\" | Am");
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Tocar y reproducir" }).click();
  await page.locator(".esc-stage").waitFor(); await page.waitForTimeout(700); await page.getByRole("button", { name: "Pausa" }).first().click().catch(() => {});
  // 2. Tocar el fondo del compás 2 y grabar ahí
  const fondo = (k) => page.locator(".esc-stage .bar").nth(k).click({ position: { x: 4, y: 4 } });
  await fondo(1); await page.locator(".esc-barcard .rec").waitFor();
  ok(/Compás 2/.test(await page.locator(".esc-barcard h3").innerText()), "tocar un compás abre su tarjeta");
  await cabe("tarjeta"); await foto("tarjeta-libre");
  await page.locator(".esc-barcard").getByRole("button", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "Grabar aquí" }).click();
  await page.waitForFunction(() => /Ya está en la hoja|No oí|No pude|pista/.test(document.querySelector(".esc-barcard .hm-status")?.textContent ?? ""), null, { timeout: 40000 });
  console.log("  " + await page.locator(".esc-barcard .hm-status").innerText());
  await page.getByRole("button", { name: "Listo" }).click();
  await page.locator(".esc-stage .bfr svg").first().waitFor({ timeout: 8000 });
  ok(await page.locator(".esc-stage .bfr").count() === 2, "la frase queda bajo los compases 2 y 3");
  ok(await page.locator(".esc-stage .mrest").count() === 1 && /hola/.test(await page.locator(".esc-stage .esc-chart").innerText()), "la letra y el multicompás se conservan al ligar");
  const s1 = await sc(() => { const s = window.__mf.ed.score; return { n: s.masterBars.length, pistas: s.tracks.map((t) => t.name), notas: s.tracks.at(-1).staves[0].bars.slice(1, 3).flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.map((n) => n.realValue % 12))) }; });
  ok(s1.n === 11 && s1.notas.length >= 4 && s1.notas.every((x) => x === 9 || x === 4), `la canción nació con 11 compases y la frase La–Mi (${s1.n}, ${s1.pistas.join(", ")}, ${s1.notas.length} notas)`);
  await cabe("escenario con frase"); await foto("frase");
  // 3. Cambiar un acorde desde la hoja → canción
  await fondo(3); await page.locator("#bc-ch").fill("Bb C7"); await page.locator("#bc-ly").fill("nueva letra"); await foto("tarjeta-ligada");
  await page.getByRole("button", { name: "Guardar compás" }).click(); await page.waitForTimeout(900);
  ok(await sc(() => window.__mf.ed.score.tracks[0].staves[0].bars[3].voices[0].beats.map((b) => b.text).filter(Boolean).join(" ")) === "Bb C7", "el acorde escrito en la hoja llega a la canción");
  ok(/B♭/.test(await page.locator(".esc-stage .bar").nth(3).innerText()) && /nueva letra/.test(await page.locator(".esc-stage .bar").nth(3).innerText()), "y se ve en la hoja con su letra");
  // Palabra que no es acorde
  await fondo(4); await page.locator("#bc-ch").fill("Dame F"); await page.getByRole("button", { name: "Guardar compás" }).click();
  ok(/No reconozco/.test(await page.locator(".esc-barcard .err").innerText()), "avisa si algo no es un acorde"); await page.goBack(); await page.waitForTimeout(300);
  // Ritmo en la pista Golpes, y quitarlo con Deshacer
  await fondo(4); await page.locator(".esc-barcard").getByRole("button", { name: "Grabar", exact: true }).click(); await page.locator(".esc-barcard").getByRole("button", { name: "Ritmo", exact: true }).click(); await page.locator(".esc-barcard").getByRole("button", { name: "1", exact: true }).click(); await foto("tarjeta-grabar");
  await page.getByRole("button", { name: "Grabar aquí" }).click(); await page.waitForFunction(() => /pista «|No /.test(document.querySelector(".esc-barcard .hm-status")?.textContent ?? ""), null, { timeout: 40000 });
  ok(await sc(() => window.__mf.ed.score.tracks.at(-1).name) === "Golpes", `el ritmo cae en su pista de golpes (${await page.locator(".esc-barcard .hm-status").innerText()})`);
  await page.locator(".esc-barcard").getByRole("button", { name: "Deshacer", exact: true }).click(); await page.waitForTimeout(600); await page.getByRole("button", { name: "Cerrar" }).click(); await page.waitForTimeout(600);
  ok(await sc(() => window.__mf.ed.score.tracks.at(-1).name) === "Frases" && await page.locator(".esc-stage .bfr").count() === 2, "Deshacer lo quita de la hoja y de la canción");
  await fondo(4); await page.locator(".esc-barcard").getByRole("button", { name: "Frases", exact: true }).click(); await foto("tarjeta-frases");
  await page.locator("#bc-tr").selectOption({ label: "Frases" }); await page.getByRole("button", { name: "Mostrar en la hoja" }).click(); await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Quitar de la hoja" }).click(); await page.waitForTimeout(400); await page.locator(".esc-barcard").getByRole("button", { name: "Acordes y letra" }).click(); await page.goBack(); await page.waitForTimeout(700);
  // 4. Cambio en la canción → hoja abierta
  await sc(() => window.__mf.ed.commit([{ k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "text", val: "F#m7" }])); await page.waitForTimeout(1800);
  ok(/F♯m7/.test(await page.locator(".esc-stage .bar").first().innerText()), "un cambio en la canción se ve en la hoja abierta");
  // 5. Con candado: no se mueve, avisa; la idea va a la bandeja
  await page.locator(".esc-lock").click();
  await sc(() => window.__mf.ed.commit([{ k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "text", val: "D" }])); await page.waitForTimeout(1800);
  ok(/F♯m7/.test(await page.locator(".esc-stage .bar").first().innerText()) && (await page.locator(".esc-newbar").boundingBox())?.width >= 370, "con candado la hoja no se mueve y avisa");
  await foto("candado");
  await page.getByRole("button", { name: "Grabar una idea para la bandeja" }).click(); await page.waitForTimeout(3600);
  await page.getByRole("button", { name: "Grabar una idea para la bandeja" }).click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: /La canción cambió/ }).click(); await page.waitForTimeout(900);
  ok(/D/.test(await page.locator(".esc-stage .bar").first().innerText()), "al tocar el aviso se pone al día");
  await page.locator(".esc-lock").click(); await page.locator(".esc-lock").click();
  // 6. Ensayo
  await page.getByRole("button", { name: "Más opciones" }).click(); await foto("menu"); ok(await sc(() => { const r = document.querySelector(".esc-pop").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "el menú cabe completo"); await page.getByRole("menuitem", { name: "Grabar el ensayo" }).click(); await page.waitForTimeout(2500);
  ok(await page.locator(".esc-ens-btn").isVisible(), "el ensayo se graba con su tiempo a la vista"); await cabe("escenario grabando");
  await page.locator(".esc-ens-btn").click(); await page.getByRole("menuitem", { name: "Marcar este momento" }).click();
  await page.locator(".esc-ens-btn").click(); await page.getByRole("menuitem", { name: /Terminar/ }).click(); await page.waitForTimeout(800);
  // 7. Bandeja
  await page.getByRole("button", { name: "Más opciones" }).click(); await page.getByRole("menuitem", { name: "Ver la bandeja" }).click();
  await page.locator(".esc-idea").waitFor(); await page.locator(".esc-idea").getByRole("button", { name: "Melodía" }).click();
  await page.getByRole("button", { name: "Escribir en la canción" }).click();
  await page.waitForFunction(() => /pista «|No |no /.test(document.querySelector(".esc-idea .hm-status")?.textContent ?? ""), null, { timeout: 30000 });
  const bj = await page.locator(".esc-idea .hm-status").innerText(); ok(/notas en la pista/.test(bj), `la idea se escribe desde la bandeja (${bj})`); await cabe("bandeja"); await foto("bandeja");
  await page.goBack(); await page.waitForTimeout(500); await page.goBack(); await page.waitForTimeout(500);
  for (let i = 0; i < 3 && !(await page.getByRole("button", { name: /^Ensayos/ }).count()); i++) { await page.goBack(); await page.waitForTimeout(500); }
  await page.getByRole("button", { name: /^Ensayos/ }).click(); await page.locator("audio").waitFor(); await page.waitForTimeout(800);
  ok(await page.locator(".esc-marks button").count() >= 2, "el ensayo trae sus marcas");
  await page.locator(".esc-idea input[type=text]").fill("entra tarde"); await page.getByRole("button", { name: "Comentar aquí" }).click(); await page.waitForTimeout(300);
  await page.locator(".esc-marks button").last().click(); await page.waitForTimeout(500);
  ok(await sc(() => { const a = document.querySelector("audio"); return a.currentTime > 0 && /entra tarde/.test(document.querySelector(".esc-ennotes").innerText); }), "se brinca a una marca y se comenta"); await cabe("ensayos"); await foto("ensayos");
  await page.goBack(); await page.waitForTimeout(500);
  // 8. Hoja vieja con `from`: ver diferencias y ligar
  await sc(() => new Promise((res) => { const id = window.__mf.songId, r = indexedDB.open("mf-escenario", 1); r.onsuccess = () => { const t = r.result.transaction("charts", "readwrite"); t.objectStore("charts").put({ id: "vieja", text: "Título: Mi hoja vieja\nTempo: 100\nCompás: 4/4\n\n[A] D | F | C | Eb\n[B] Dm | E7 | r4 | A7", notes: "", shapes: {}, title: "Mi hoja vieja", t: Date.now() + 5, from: id }); t.oncomplete = res; }; }));
  await page.getByRole("button", { name: "Repertorios" }).click(); await page.getByRole("button", { name: "Hojas", exact: true }).click();
  await page.locator(".esc-row-main", { hasText: "Mi hoja vieja" }).click(); await page.getByRole("button", { name: "Ligar con su canción" }).click();
  await page.locator(".esc-diffrow").first().waitFor(); const difs = await page.locator(".esc-diffrow > b").allInnerTexts();
  ok(difs.join() === "Compás 4,Compás 11", `señala solo los compases distintos (${difs.join(", ")})`); await cabe("ligar"); await foto("ligar");
  await page.locator(".esc-diffrow").last().getByRole("button", { name: /Hoja/ }).click(); await page.getByRole("button", { name: "Ligar", exact: true }).click(); await page.waitForTimeout(1500);
  const u = await sc(() => window.__mf.ed.score.tracks[0].staves[0].bars.map((b) => b.voices[0].beats.map((x) => x.text).filter(Boolean).join(" ")));
  ok(u[10] === "A7" && u[3] === "Bb C7", `se queda lo elegido en cada compás (${u[3]} / ${u[10]})`); await foto("ligada");
  await page.goBack(); await page.waitForTimeout(500);
  // 9. Músico, repertorio, fijar
  await page.locator(".esc-row", { hasText: "Prueba viva" }).first().getByRole("button", { name: /Más opciones/ }).click(); await page.getByRole("menuitem", { name: "Hoja para un músico" }).click();
  await page.locator(".esc-row-main", { hasText: "Frases" }).first().click(); await page.locator(".bfr").first().waitFor();
  ok(/Frases/.test(await page.locator(".esc-title h1").innerText()), "la hoja del músico lleva su pista"); await foto("musico"); await page.goBack(); await page.waitForTimeout(500);
  await page.locator(".esc-row", { hasText: "Frases" }).first().getByRole("button", { name: /Más opciones/ }).click();
  { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.getByRole("menuitem", { name: "Exportar a PDF" }).click()]), pdf = (await import("node:fs")).readFileSync(await dl.path()); if (SHOTS) (await import("node:fs")).writeFileSync(`${SHOTS}/frases-${w}.pdf`, pdf); ok(pdf.subarray(0, 5).toString() === "%PDF-" && pdf.length > 4000, `la hoja con frases sale en PDF (${Math.round(pdf.length / 1024)} KB)`); }
  await page.getByRole("button", { name: "Repertorios" }).click(); await page.getByRole("button", { name: "Nuevo repertorio" }).click();
  await page.getByRole("button", { name: "Agregar una canción" }).click(); await page.locator(".esc-row-main", { hasText: "Prueba viva" }).first().click();
  await page.locator(".esc-setitems li").waitFor(); await page.getByRole("button", { name: "Fijar todas para la tocada" }).click(); await page.getByRole("button", { name: "Soltar todas las hojas" }).waitFor();
  await sc(() => window.__mf.ed.commit([{ k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "text", val: "Gm" }]));
  await page.getByRole("button", { name: "Tocar repertorio" }).click(); await page.waitForTimeout(1200);
  ok(!/Gm/.test(await page.locator(".esc-stage .bar").first().innerText()), "fijada: la hoja de la tocada no cambia"); await page.goBack(); await page.waitForTimeout(500); await cabe("repertorio"); await foto("repertorio");
  // 10. Desde el editor: el menú muestra la selección en la hoja
  await page.goBack(); await page.waitForTimeout(400); await page.goBack(); await page.waitForTimeout(400);
  for (let i = 0; i < 4 && !(await page.getByRole("button", { name: /Continuar/ }).isVisible().catch(() => false)); i++) { await page.goBack(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  await sc(() => window.__mf.ed.setCursor({ t: 0, b: 4, i: 0 })); await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill("mostrar en tocar"); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
  const liga = await sc(() => new Promise((res) => { const r = indexedDB.open("mf-escenario", 1); r.onsuccess = () => { const q = r.result.transaction("charts").objectStore("charts").getAll(); q.onsuccess = () => res(q.result.filter((x) => x.link?.phrases.some((p) => p.tn === "Guitarra")).length); }; }));
  ok(liga === 1, "«Mostrar en Tocar en vivo» pone el compás del editor en la hoja");
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`);
  ok((await sc(() => window.__csp)).length === 0, "la política de seguridad no bloquea nada");
  await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nTocar en vivo: todo bien.");
