// Fase 15 en Chrome real: boca y palmas a batería, enseñar una percusión, agrupación de 7/8, banda con percusionista y
// guía de clave, a tamaño de teléfono y de escritorio. Micrófono simulado, sin nube.
// Uso: node tests/e2e/percusion.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// Micrófono de mentira: «bum, tss, ka, tss» a corcheas de 60 (0,5 s), o un solo golpe repetido para enseñar.
const sr = 48000, S = { bum: [95, 0.08, 0.03, 0.03, 0.02], tss: [100, 0.001, 0.4, 0.8, 0.05], ka: [900, 0.012, 0.4, 0.15, 0.03] };
function wav(name, seq) {
  const step = 0.5, n = Math.round(sr * step * seq.length), b = Buffer.alloc(44 + n * 2), path = join(tmpdir(), name); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  seq.forEach((k, q) => { const [f, dec, no, hp, nd] = S[k]; let lp = 0; for (let i = 0; i < sr * step; i++) { const t = i / sr, w = rnd() * 2 - 1; lp += (w - lp) * hp; const v = (k === "tss" ? 0 : 0.45) * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / dec) + no * (hp < 0.5 ? lp * 2 : w - lp) * Math.exp(-t / nd); b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 26000))), 44 + (Math.round(q * sr * step) + i) * 2); } });
  writeFileSync(path, b); return path;
}
const abre = (w) => chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${w}`] });
let browser;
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
  browser = await abre(wav("mf-boca.wav", ["bum", "tss", "ka", "tss"]));
  let { ctx, page, errores } = await abrir(w, h);
  const sc = (f, a) => page.evaluate(f, a);
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f15-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await sc(() => [...document.querySelectorAll(".sheet")].filter((e) => e.scrollWidth > e.clientWidth + 1).length); ok(!o, `${n}: nada se sale a lo ancho`); };
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(700); };
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  const piezas = (t) => sc((t) => { const tr = window.__mf.ed.score.tracks.at(t); return { n: tr.name, d: tr.staves[0].bars.flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.map((n) => tr.percussionArticulations[n.percussionArticulation]?.outputMidiNumber))) }; }, t);
  // 1. Boca y palmas
  await sc(() => { const e = window.__mf.ed; e.setTempo(60, "from"); });
  await cmd("boca y palmas"); await page.locator(".hm .rec").first().waitFor(); await page.locator(".hm-opts").getByRole("button", { name: "2", exact: true }).click(); await foto("boca"); await cabe("boca y palmas");
  await page.locator(".hm .rec").first().click();
  await page.waitForFunction(() => /Escrito|No oí|No pude/.test(document.querySelector(".hm-status")?.textContent ?? ""), null, { timeout: 40000 });
  let p = await piezas(-1); const cuenta = (g) => p.d.filter((x) => x === g).length;
  ok(p.n === "Percusión" && p.d.length >= 12 && cuenta(42) + cuenta(46) >= p.d.length * 0.4 && cuenta(36) >= p.d.length * 0.15 && cuenta(38) >= p.d.length * 0.15, `bum, tss, ka quedan en su pieza (${p.d.join(" ")})`); await foto("escrito");
  // 2. Agrupación de 7/8
  await sc(() => { const e = window.__mf.ed; e.setCursor({ t: 0, b: 0, i: 0 }); while (e.score.masterBars.length < 8) e.insertBar(true); e.commit([4, 5, 6, 7].map((b) => ({ k: "barProp", b, prop: "ts", val: "7/8" }))); e.setCursor({ t: 0, b: 4, i: 0 }); });
  await sc(() => window.__mf.ed.clearSelection()); await cmd("metrica"); 
  if (!(await page.getByRole("button", { name: "3+2+2", exact: true }).count())) { await page.keyboard.press("Escape"); await cmd("cambiar metrica"); }
  await page.getByRole("button", { name: "3+2+2", exact: true }).click(); await page.waitForTimeout(400); await foto("metrica"); await cabe("métrica");
  ok(await sc(() => JSON.stringify([...window.__mf.ed.score.masterBars[4].beamingRules.groups.values()])) === "[[3,2,2]]", "7/8 queda en 3+2+2");
  // 3. Banda con percusionista
  await sc(() => window.__mf.ed.commit([0, 2, 4, 6].map((b, i) => ({ k: "beatFx", t: 0, b, v: 0, i: 0, fx: "text", val: ["Am", "Dm", "E7", "Am"][i] }))));
  await cmd("banda virtual"); await page.getByRole("button", { name: "Salsa / son" }).click(); await page.getByRole("button", { name: "Lo usual en este estilo" }).click(); await page.waitForTimeout(200); await foto("banda"); await cabe("banda");
  await page.getByRole("button", { name: "Agregar la banda" }).click(); await page.waitForTimeout(1500);
  const pistas = await sc(() => window.__mf.ed.score.tracks.map((t) => t.name)); ok(["Congas", "Bongó", "Timbales", "Claves"].every((x) => pistas.includes(`${x} (banda)`)), `el percusionista se suma (${pistas.slice(2).join(", ")})`);
  const k = pistas.indexOf("Congas (banda)"); p = await piezas(k); ok(p.d.includes(63) && p.d.includes(62) && p.d.includes(64), "las congas llevan abierto, tapado y tumbadora");
  ok(await sc((k) => window.__mf.ed.score.tracks[k].staves[0].bars[4].voices[0].beats.some((b) => b.notes.length && b.playbackStart === 1440), k), "en 7/8 siguen la agrupación 3+2+2");
  // 4. Guía de clave
  await cmd("guia de clave"); await page.locator(".cl-strip").waitFor(); await page.locator("#cl-track").selectOption({ label: "Claves (banda)" }); await page.waitForTimeout(300);
  ok(/son 3-2/.test(await page.locator(".cl-says").innerText()), `la guía reconoce la clave (${await page.locator(".cl-says").innerText()})`); await foto("clave"); await cabe("clave");
  await sc(() => window.__mf.ed.setCursor({ b: 2, i: 0 })); await page.waitForTimeout(400); ok(/^3 · tres/.test(await page.locator(".cl-bar").first().innerText()), "sigue al cursor");
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`); await ctx.close(); await browser.close();
  // 5. Enseñar un golpe
  browser = await abre(wav("mf-golpe.wav", ["ka"])); ({ ctx, page, errores } = await abrir(w, h));
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(800); await cmd("ensenale tu percusion");
  await page.locator("#gk-name").fill("Mi mesa"); await page.locator("#gk-stroke").fill("Seco"); await page.locator("#gk-sound").selectOption("62"); await page.getByRole("button", { name: "Grabar este golpe" }).click();
  await page.waitForFunction(() => /aprendido|Solo oí/.test(document.querySelector(".hm-status")?.textContent ?? ""), null, { timeout: 25000 });
  ok(/aprendido con (8|9|1\d) golpes/.test(await page.locator(".hm-status").innerText()), `aprende y se detiene solo (${await page.locator(".hm-status").innerText()})`); await foto("ensenar"); await cabe("enseñar");
  ok(await sc(() => JSON.parse(localStorage.getItem("mf:golpes"))[0].name === "Mi mesa"), "queda guardado"); ok(errores.length === 0, `sin errores al enseñar${errores.length ? ": " + errores.join(" / ") : ""}`);
  await ctx.close(); await browser.close();
}
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nPercusión: todo bien.");
