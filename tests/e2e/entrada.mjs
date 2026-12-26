// Entrada de sonido en Chrome real: elegir cómo conectas, ver los canales, grabar un bajo por «directo», y que la app no se
// trabe al grabar ni al escribir (con el procesador frenado 4 veces, como un teléfono modesto). Sin nube.
// Uso: node tests/e2e/entrada.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/", WAV = join(tmpdir(), "mf-bajo-mic.wav");
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// Un bajo tocando Mi, Sol, La, Si graves en negras a 100, con la fundamental débil. Estéreo: solo llega por el canal 1.
const L = [28, 31, 33, 35];
{
  const sr = 48000, n = Math.round(sr * 9.6), b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const t = i / sr, k = Math.floor(t / 0.6), u = t - k * 0.6, f = 440 * 2 ** ((L[k % 4] - 69) / 12), env = Math.min(1, u / 0.006) * Math.exp(-u * 2) * Math.min(1, (0.6 - u) / 0.03); let v = 0; for (let h = 1; h < 10; h++) v += (Math.sin(2 * Math.PI * f * h * t) / h) * (h === 1 ? 0.25 : 1); b.writeInt16LE(Math.round(v * env * 9000), 44 + i * 4); }
  writeFileSync(WAV, b);
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${WAV}`] });
const fallas = [], ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fallas.push(m); }, SHOTS = process.env.SHOTS;
for (const [w, h] of [[375, 740], [1280, 800]]) {
  console.log(`\n${w} × ${h}`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }); await ctx.route(/supabase\.co/, (r) => r.abort());
  await ctx.addInitScript((v) => { if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera" })); window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); }, LEGAL);
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => { errores.push(e.message); if (process.env.STACK) console.log(e.stack); });
  const sc = (f, a) => page.evaluate(f, a), foto = async (n) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/en-${w}-${n}.png` }); } };
  const cabe = async (n) => ok(!await sc(() => [...document.querySelectorAll(".sheet, .sheet .body")].some((e) => e.scrollWidth > e.clientWidth + 1)), `${n}: nada se sale a lo ancho`);
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q, { timeout: 5000 }).catch(async (e) => { await page.screenshot({ path: "/tmp/falla.png" }); throw e; }); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(500); };
  await page.goto(APP); await page.waitForFunction(() => window.__mf && document.querySelector(".sheet"), null, { timeout: 60000 }); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  // 1. Ventana de entrada
  await cmd("entrada de sonido"); await page.locator(".en").waitFor(); await page.getByRole("button", { name: "Instrumento directo" }).click();
  ok(await page.waitForFunction(() => /^(Mi|Sol|La|Si)1$/.test(document.querySelector(".en-note")?.textContent ?? ""), null, { timeout: 8000 }).then(() => true, () => false), `dice la nota que oye (${await page.locator(".en-note").innerText()})`);
  const niveles = () => sc(() => [...document.querySelectorAll(".en-ch")].filter((e) => !e.hidden).map((e) => Number(e.querySelector("i").style.transform.match(/[\d.]+/)?.[0] ?? 0)));
  let mx = [0, 0]; for (let i = 0; i < 12; i++) { const n = await niveles(); mx = mx.map((v, k) => Math.max(v, n[k] ?? 0)); await page.waitForTimeout(80); }
  ok(mx[0] > 0.3 && mx[1] < 0.05, `se ve por cuál canal llega (${mx.map((v) => v.toFixed(2)).join(" y ")})`);
  ok(await page.locator("#en-dev option").count() >= 2, "lista las entradas del equipo"); await foto("ventana"); await cabe("entrada");
  await page.getByRole("button", { name: "Canal 1 (izq.)" }).click(); await page.waitForTimeout(900);
  await page.locator(".en summary", { hasText: "Ajustes técnicos" }).click(); await page.getByRole("button", { name: "Largo", exact: true }).click(); await page.waitForTimeout(900); await foto("tecnicos"); await cabe("ajustes técnicos");
  await page.locator(".en summary", { hasText: "Lo que abrió" }).click(); ok(/Muestreo/.test(await page.locator(".en-spec").innerText()) && /ms/.test(await page.locator(".en-spec").innerText()), "muestra lo que abrió el sistema");
  await page.getByRole("button", { name: "Mezcladora" }).click(); await page.waitForTimeout(700); ok(/SPEAKER/.test(await page.locator(".en").innerText()), "la guía avisa de la salida para bocinas"); await foto("mezcla");
  await page.getByRole("button", { name: "Instrumento directo" }).click(); await page.getByRole("button", { name: "60 Hz (México)" }).click(); await page.waitForTimeout(500); ok(await sc(() => { const e = JSON.parse(localStorage.getItem("mf:entrada")); return e.kind === "directo" && e.hum === 60 && e.buffer === "largo"; }), "los ajustes quedan guardados");
  // 2. Grabar el bajo por cable, con el procesador frenado
  await sc(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "bass_finger", name: "Bajo" }]); e.commit([{ k: "songProp", prop: "tempo", val: 100 }]); e.setCursor({ t: e.score.tracks.length - 1, b: 0, i: 0 }); });
  await cmd("escribir tocando"); await page.locator(".hm").waitFor(); ok(/Entrada: Instrumento directo/.test(await page.locator(".en-chip").innerText()), "la ventana de grabar dice por dónde entra"); await foto("grabar"); await cabe("grabar");
  ok(await page.getByRole("button", { name: "Todo, con audífonos" }).count() === 0, "por cable no pregunta por los audífonos");
  await page.getByRole("button", { name: "De la canción", exact: true }).click(); await page.locator(".hm-opts").getByRole("button", { name: "4", exact: true }).click();
  const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.locator(".hm .rec").click(); await page.locator(".hm .rec.on").waitFor({ timeout: 15000 }); await page.waitForTimeout(1200); await sc(() => { window.__long = []; });
  await page.waitForTimeout(7000); const alGrabar = await sc(() => window.__long.splice(0)); ok(Math.max(0, ...alGrabar) < 250, `al grabar no se traba (lo más largo: ${Math.max(0, ...alGrabar)} ms)`);
  ok(await page.waitForFunction(() => /Escrito/.test(document.querySelector(".hm-status")?.textContent ?? ""), null, { timeout: 60000 }).then(() => true, () => false), "la toma se escribe sola");
  const largo = await sc(() => window.__long.splice(0)); console.log(`  pausas al escribir: ${largo.join(", ")} ms`); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const ns = await sc(() => window.__mf.ed.track.staves[0].bars.slice(0, 4).flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.filter((n) => !n.isTieDestination).map((n) => n.realValue))));
  ok(ns.length >= 13 && ns.length <= 18 && ns.every((n) => L.includes(n)), `el bajo queda en su octava (${ns.join(" ")})`); await foto("escrito");
  // 3. Entrada que ya no está: usa otra y lo dice
  await sc(() => { const e = JSON.parse(localStorage.getItem("mf:entrada")); localStorage.setItem("mf:entrada", JSON.stringify({ ...e, device: "no-existe", label: "Mi interfaz" })); }); await page.reload(); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  await cmd("entrada de sonido"); ok(await page.waitForFunction(() => /Pediste «Mi interfaz»/.test(document.querySelector(".en-warn")?.textContent ?? ""), null, { timeout: 8000 }).then(() => true, () => false), "si falta la interfaz elegida, avisa"); await foto("falta");
  const csp = await sc(() => window.__csp); ok(!csp.length, `sin bloqueos de seguridad ${csp.join()}`); ok(!errores.length, `sin errores ${errores.join(" | ")}`); await ctx.close();
}
await browser.close(); console.log(fallas.length ? `\nFallas: ${fallas.join("; ")}` : "\nEntrada: todo bien."); process.exit(fallas.length ? 1 : 0);
