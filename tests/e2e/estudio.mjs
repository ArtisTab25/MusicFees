// Estudio de grabación en Chrome real: graba dos entradas a la vez (bajo y melodía), espectro, condiciones y escritura.
// Uso: node tests/e2e/estudio.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/", WAV = join(tmpdir(), "mf-dos-entradas.wav");
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// Entrada 1: bajo. Entrada 2: melodía aguda. Negras a 100.
const L = [28, 31, 33, 35], M = [64, 67, 72, 76];
{
  const sr = 48000, n = Math.round(sr * 9.6), b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const t = i / sr, k = Math.floor(t / 0.6), u = t - k * 0.6, f = 440 * 2 ** ((L[k % 4] - 69) / 12), env = Math.min(1, u / 0.006) * Math.exp(-u * 2) * Math.min(1, (0.6 - u) / 0.03); let v = 0, y = 0; const f2 = 440 * 2 ** ((M[k % 4] - 69) / 12); for (let h = 1; h < 10; h++) { v += (Math.sin(2 * Math.PI * f * h * t) / h) * (h === 1 ? 0.25 : 1); y += Math.sin(2 * Math.PI * f2 * h * t) / h ** 1.4; } b.writeInt16LE(Math.round(v * env * 9000), 44 + i * 4); b.writeInt16LE(Math.round(y * env * 9000), 46 + i * 4); }
  writeFileSync(WAV, b);
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${WAV}`] });
const fallas = [], ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fallas.push(m); }, SHOTS = process.env.SHOTS;
for (const [w, h] of [[375, 740], [1280, 800]]) {
  console.log(`\n${w} × ${h}`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }); await ctx.route(/supabase\.co/, (r) => r.abort());
  await ctx.addInitScript((v) => { if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera" })); window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); }, LEGAL);
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => { errores.push(e.message); if (process.env.STACK) console.log(e.stack); });
  const sc = (f, a) => page.evaluate(f, a), foto = async (n) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/lab-${w}-${n}.png` }); } };
  const cabe = async (n) => ok(!await sc(() => [...document.querySelectorAll(".sheet, .sheet .body")].some((e) => e.scrollWidth > e.clientWidth + 1)), `${n}: nada se sale a lo ancho`);
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q, { timeout: 5000 }).catch(async (e) => { await page.screenshot({ path: "/tmp/falla.png" }); throw e; }); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(500); };
  await page.goto(APP); await page.waitForFunction(() => window.__mf && document.querySelector(".sheet"), null, { timeout: 60000 }); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  // 1. Grabar las dos entradas y ver el espectro
  await sc(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "bass_finger", name: "Bajo" }]); e.setCursor({ t: e.score.tracks.length - 1, b: 0, i: 0 }); localStorage.setItem("mf:entrada", JSON.stringify({ kind: "directo" })); }); await page.reload(); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900); await sc(() => { const e = window.__mf.ed; if (e.score.tracks.length < 2) e.commit([{ k: "trackAdd", preset: "bass_finger", name: "Bajo" }]); e.setCursor({ t: e.score.tracks.length - 1, b: 0, i: 0 }); });
  await cmd("estudio de grabacion"); await page.locator(".lab").waitFor(); await cabe("vacío"); await page.getByRole("button", { name: "Las dos, separadas" }).click(); await foto("vacio");
  await page.locator(".lab .rec").click(); await page.locator(".lab .rec.on").waitFor({ timeout: 15000 }); await page.waitForTimeout(3500); await foto("grabando");
  ok(await sc(() => { const c = document.querySelector(".lab-cv"), d = c.getContext("2d").getImageData(Math.max(0, c.width - 60), 0, 60, c.height).data; let hi = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 190) hi++; return hi > 20; }), "el espectro se mueve mientras grabas"); await page.waitForTimeout(3500); await page.locator(".lab .rec").click();
  const cuenta = async () => Number((await page.locator(".lab-count").innerText()).match(/\d+/)?.[0] ?? 0), listo = () => page.waitForFunction(() => /Cambia las condiciones|No oí notas/.test(document.querySelector(".lab .hm-status")?.textContent ?? ""), null, { timeout: 60000 }).then(() => page.waitForTimeout(400));
  await listo(); const n1 = await cuenta(); ok(n1 >= 10 && n1 <= 14, `entrada 1: cuenta las notas del bajo (${n1})`); await foto("toma"); await cabe("con toma");
  await page.getByRole("button", { name: "Nota siguiente" }).click(); ok(/^(Mi|Sol|La|Si)1/.test(await page.locator(".lab-info").innerText()) && /Hz/.test(await page.locator(".lab-info").innerText()), `dice qué nota es (${(await page.locator(".lab-info b").innerText())})`);
  await page.locator(".lab-info").getByRole("button", { name: "Quitar" }).click(); ok(await cuenta() === n1 - 1, "quitar una nota la saca de la cuenta");
  await page.locator(".lab-cv").click({ position: { x: 5, y: 5 } }); await page.getByRole("button", { name: "Entrada 2", exact: true }).click(); await page.waitForTimeout(600); await page.getByRole("group", { name: "Qué grabas" }).getByRole("button", { name: "Melodía" }).click(); await page.waitForTimeout(200); await listo();
  const n2 = await cuenta(); ok(n2 >= 10 && n2 <= 16, `entrada 2: es otra toma, con la melodía (${n2})`); await foto("dos");
  // 2. Las condiciones cambian el resultado
  await page.locator(".lab summary", { hasText: "Ajustar a mano" }).click(); await page.getByRole("slider", { name: "Hasta" }).fill("70"); await page.waitForTimeout(500); await listo(); const n3 = await cuenta(); ok(n3 < n2, `al bajar el registro quedan menos notas (${n2} → ${n3})`); ok(/antes/.test(await page.locator(".lab-count").innerText()), "compara con lo de antes"); await foto("mano"); await cabe("a mano");
  await page.getByRole("group", { name: "Condiciones de la grabación" }).getByRole("button", { name: "Cable limpio" }).click(); await page.waitForTimeout(500); await listo(); ok(await cuenta() >= 10, "una condición lista las devuelve");
  await page.getByRole("button", { name: "Usar siempre para melodía" }).click(); ok(await sc(() => JSON.parse(localStorage.getItem("mf:prefs"))["cap:cond"]?.melodia?.room === "no"), "se guardan para la próxima grabación");
  await page.getByRole("button", { name: "Oír", exact: true }).click(); await page.waitForTimeout(400); ok(await page.locator(".lab-head").isVisible(), "al oírla, la línea avanza"); await page.locator(".lab-tools").getByRole("button", { name: "Detener" }).click();
  // 3. Escribir las dos
  const t0 = await sc(() => window.__mf.ed.score.tracks.length); await page.getByRole("button", { name: /Escribir las dos/ }).click(); await page.waitForTimeout(900);
  const pistas = await sc(() => window.__mf.ed.score.tracks.map((t) => [t.name, t.staves[0].bars.flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.filter((n) => !n.isTieDestination).map((n) => n.realValue)))]));
  const bajo = pistas[t0 - 1][1], mel = pistas[pistas.length - 1][1]; ok(pistas.length === t0 + 1 && bajo.length >= 9 && bajo.every((n) => L.includes(n)), `el bajo cae en su pista (${bajo.join(" ")})`); ok(mel.length >= 9 && mel.every((n) => M.some((m) => (m - n) % 12 === 0)), `la otra entrada, en pista nueva (${pistas[pistas.length - 1][0]}: ${mel.join(" ")})`); await foto("escrito");
  const csp = await sc(() => window.__csp); ok(!csp.length, `sin bloqueos de seguridad ${csp.join()}`); ok(!errores.length, `sin errores ${errores.join(" | ")}`); await ctx.close();
}
await browser.close(); console.log(fallas.length ? `\nFallas: ${fallas.join("; ")}` : "\nEstudio: todo bien."); process.exit(fallas.length ? 1 : 0);
