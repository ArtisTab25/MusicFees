// Fase 19 en Chrome real: buscar tarareando, banda que te sigue y pídelo con palabras, con un micrófono simulado. Sin nube.
// Uso: node tests/e2e/viva.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
// El «micrófono» toca esta frase más rápido y tres semitonos arriba de como está escrita, y luego calla.
const FRASE = [[60, 1], [64, 1], [67, 0.5], [65, 0.5], [64, 1], [69, 1.5], [67, 0.5], [62, 1], [59, 1], [60, 2]], WAV = join(tmpdir(), "mf-viva.wav");
{
  const sr = 48000, q = 60 / 112, n = Math.round(sr * 9.5), b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  let t0 = 0.8; for (const [p, d] of FRASE) { const f = 440 * 2 ** ((p + Number(process.env.SUBE ?? 0) - 69) / 12), L = Math.floor(d * q * sr), o = Math.round(t0 * sr); for (let i = 0; i < L && o + i < n; i++) { const u = i / sr, e = Math.min(1, u / 0.006) * Math.exp(-u * 2.2) * Math.min(1, (L / sr - u) / 0.02); let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(2 * Math.PI * f * h * u) / (h * h); b.writeInt16LE(Math.round(v * e * 11000), 44 + (o + i) * 2); } t0 += d * q; }
  writeFileSync(WAV, b);
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${WAV}`] });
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
  const foto = async (n) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/f19-${w}-${n}.png` }); } };
  const cabe = async (n) => { const o = await sc(() => [...document.querySelectorAll(".sheet, .sheet .body, .esc-chordcard")].filter((e) => e.scrollWidth > e.clientWidth + 1).length); ok(!o, `${n}: nada se sale a lo ancho`); };
  const cmd = async (q) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); } await page.keyboard.press("Control+k"); await page.locator("#cmd-q").fill(q); await page.waitForTimeout(150); await page.keyboard.press("Enter"); await page.waitForTimeout(900); };
  await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  // Verso y coro con melodía, acordes escritos y batería. La frase del micrófono está en el coro.
  await sc((F) => {
    const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "piano", name: "Melodía" }, { k: "trackAdd", preset: "piano", name: "Piano" }, { k: "trackAdd", preset: "drums", name: "Batería" }, { k: "barProp", b: 0, prop: "section", val: "A|Verso" }, { k: "barProp", b: 4, prop: "section", val: "B|Coro" }]); const t = e.score.tracks.length - 3;
    const N = (p, dur, dots = 0, x = {}) => ({ dur, dots, tup: 0, notes: p ? [{ pitch: p, fx: [] }] : [], ...x }), v = [[72, 74, 72, 71], [69, 71, 69, 67], [65, 67, 69, 71], [72, 71, 69, 71]], P = F.map((x) => x[0]), coro = [[N(P[0], 4), N(P[1], 4), N(P[2], 8), N(P[3], 8), N(P[4], 4)], [N(P[5], 4, 1), N(P[6], 8), N(P[7], 4), N(P[8], 4)], [N(P[9], 2), N(67, 4), N(65, 4)], [N(64, 2), N(62, 2)]], C = [["C", [48, 60, 64, 67, 72]], ["F", [41, 60, 65, 69, 72]], ["G", [43, 59, 62, 67, 71]], ["C", [48, 60, 64, 67, 72]]];
    e.commit(Array.from({ length: 8 }, (_, b) => [{ k: "setVoice", t, b, v: 0, beats: b < 4 ? v[b].map((p) => N(p, 4)) : coro[b - 4] }, { k: "setVoice", t: t + 1, b, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, text: C[b % 4][0], notes: C[b % 4][1].map((p) => ({ pitch: p, fx: [] })) }] }, { k: "setVoice", t: t + 2, b, v: 0, beats: [36, 42, 38, 42].map((p) => ({ dur: 4, dots: 0, tup: 0, notes: [{ drum: p, fx: [] }] })) }]).flat()); e.setCursor({ t, b: 0, i: 0 });
  }, FRASE);
  // 1. Buscar tarareando
  await cmd("buscar tarareando"); const estado = () => page.locator(".vv > .vv-state").first().innerText(); await page.waitForFunction(() => /Listo:/.test(document.querySelector(".vv-state")?.textContent ?? ""), null, { timeout: 20000 }); ok(/canci/.test(await estado()), await estado()); await foto("tararear"); await cabe("tararear");
  await page.locator(".vv-rec").click(); await page.locator(".vv-rec.on").waitFor({ timeout: 15000 }); await page.waitForTimeout(8600); await page.locator(".vv-rec").click(); await page.locator(".vv-hit").first().waitFor({ timeout: 40000 }).catch(() => {}); await foto("hallado"); await cabe("resultados");
  ok(/la encontré/.test(await estado()), await estado()); ok(/Melodía.*compás 5/s.test(await page.locator(".vv-hit").first().innerText().catch(() => "")), "dice la pista y el compás donde está"); await page.locator(".vv-hit").first().getByRole("button", { name: /^Oír/ }).click();
  await page.locator(".vv-hit").first().getByRole("button", { name: /^Ir a/ }).click(); await page.waitForTimeout(600); ok(await sc(() => window.__mf.ed.cursor.b) === 4, "y te lleva ahí");
  // 2. Banda que te sigue: sin cuenta, entra con la primera nota; la frase va más rápido que lo escrito y luego calla
  await cmd("banda que te sigue"); await page.locator(".vv-opts").waitFor(); await foto("seguir"); await cabe("seguir"); const casilla = page.getByLabel(/Con cuenta de entrada/); if (await casilla.isChecked()) await casilla.uncheck();
  await page.locator(".vv-rec").click(); await page.locator(".vv-rec.on").waitFor({ timeout: 15000 }); ok(/primera nota/.test(await page.locator(".vv .vv-state").innerText()), "espera tu primera nota");
  const vel = []; let espera = "", lejos = 0; for (let i = 0; i < 40 && !espera; i++) { await page.waitForTimeout(250); const [b, p, t] = await sc(() => [document.querySelector(".vv-big")?.textContent, document.querySelector(".vv-pace")?.textContent, document.querySelector(".vv .vv-state")?.textContent]); lejos = Math.max(lejos, Number(b?.split(" ")[0]) || 0); const v = Number(p?.match(/^(\d+)/)?.[1]); if (v) vel.push(v); if (i === 16) await foto("siguiendo"); if (/Te espero/.test(t ?? "")) espera = t; }
  const escrito = await sc(() => window.__mf.ed.tempoHere); ok(Math.max(...vel) > escrito + 4 && Math.max(...vel) < 135, `acelera contigo (escrito ${Math.round(escrito)}, llegó a ${Math.max(...vel)}; tocan a 112)`); ok(/compás [78]/.test(espera), `calla el micrófono y te espera: «${espera}»`); await cabe("siguiendo");
  await page.locator(".vv-rec").click(); await page.waitForTimeout(300); ok(await page.locator(".vv-opts").isVisible(), "parar regresa a las opciones");
  // 3. Pídelo con palabras (desde el buscador de funciones)
  await sc(() => window.__mf.ed.setCursor({ b: 0, i: 0 })); const mel = (b) => sc((b) => { const e = window.__mf.ed, t = e.score.tracks.find((x) => x.name === "Melodía"); return t.staves[0].bars[b].voices[0].beats.map((x) => x.notes[0]?.realValue).join(); }, b), v0 = await mel(0), c0 = await mel(4);
  await cmd("haz el coro más triste"); await page.locator(".vv-prop").first().waitFor(); await foto("pedir"); await cabe("pedir"); ok(/«Coro»/.test(await page.locator(".vv-res .vv-state").innerText()), await page.locator(".vv-res .vv-state").innerText()); const n = await page.locator(".vv-prop input:checked").count(); ok(n >= 3, `propone ${await page.locator(".vv-prop").count()} cambios, ${n} marcados`);
  await page.getByRole("button", { name: /^Aplicar/ }).click(); await page.waitForTimeout(900); ok(await mel(4) !== c0 && await mel(0) === v0, "cambia el coro y deja igual el verso"); await foto("pedido"); await page.getByRole("button", { name: "Dejarlo como estaba" }).click(); await page.waitForTimeout(700); ok(await mel(4) === c0, "y se regresa de un toque");
  await page.locator("#vv-q").fill("ponle queso"); await page.getByRole("button", { name: "Ver cambios" }).click(); ok(/No entendí/.test(await page.locator(".vv-res .vv-state").innerText()), "si no entiende, lo dice y da ejemplos"); await foto("no");
  const pistas = () => sc(() => window.__mf.ed.score.tracks.length), p0 = await pistas(); await page.locator("#vv-q").fill("hazlo cumbia"); await page.locator("#vv-q").press("Enter"); await page.getByRole("button", { name: /^Aplicar/ }).click(); await page.waitForTimeout(1200); ok(await pistas() > p0 + 3, `hazlo cumbia: ${await pistas() - p0} pistas nuevas`);
  const chicos = await sc(() => [...document.querySelectorAll(".vv button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 38).map((b) => b.textContent)); ok(!chicos.length, `botones para el dedo ${chicos.join(", ")}`);
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? ": " + errores.join(" / ") : ""}`); ok((await sc(() => window.__csp)).length === 0, "la política de seguridad no bloquea nada"); await ctx.close();
}
await browser.close();
if (fallas.length) { console.error(`\n${fallas.length} prueba(s) fallaron.`); process.exit(1); }
console.log("\nMúsica viva: todo bien.");
