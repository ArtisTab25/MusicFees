// Dos percusiones en la misma canción: se oyen por separado con «Solo» y silencio, con y sin motor de estudio; kit sugerido y avisos.
import { chromium } from "playwright-core"; import { readFileSync } from "node:fs";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version, URL0 = process.env.URL ?? "http://localhost:4173/", SHOTS = process.env.SHOTS, SONG = process.env.SONG; let bad = 0;
const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
for (const [w, hh] of [[375, 812], [1280, 800]]) {
  console.log(`— ${w}×${hh}`);
  const ctx = await b.newContext({ viewport: { width: w, height: hh }, hasTouch: w < 700, serviceWorkers: "block" }); await ctx.route(/supabase\.co/, (r) => r.abort());
  await ctx.addInitScript((v) => {
    if (!localStorage.getItem("mf:prefs")) localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, "learn:calidad": "ligera", tour: "x" }));
    // Todo lo que sale a las bocinas pasa por un medidor.
    const con = AudioNode.prototype.connect; window.__peak = async (ms) => { let m = 0; const t = performance.now(); while (performance.now() - t < ms) { for (const a of window.__an ?? []) { const d = new Float32Array(2048); a.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); } await new Promise((r) => setTimeout(r, 20)); } return m; };
    AudioNode.prototype.connect = function (d, ...r) { if (d instanceof AudioDestinationNode && !(d.context instanceof OfflineAudioContext)) { const a = this.context.createAnalyser(); a.fftSize = 2048; con.call(this, a); (window.__an ??= []).push(a); } return con.call(this, d, ...r); };
  }, LEGAL);
  const page = await ctx.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("dialog", (d) => d.accept()); page.setDefaultTimeout(60000); const ev = (f, a) => page.evaluate(f, a);
  await page.goto(URL0); await page.getByRole("button", { name: /Continuar/ }).click(); await page.waitForTimeout(900);
  await ev(() => { const e = window.__mf.ed; e.commit([{ k: "trackAdd", preset: "drums", name: "Batería" }]); e.commit([{ k: "trackAdd", preset: "drums", name: "Percusi\ufffdn" }]); const n = e.score.tracks.length, m = e.score.masterBars.length, put = (t, l) => { for (let b = 0; b < Math.min(4, m); b++) e.commit([{ k: "setVoice", t, b, v: 0, beats: l.map((x) => ({ dur: 4, dots: 0, tup: 0, fx: [], notes: [{ drum: x, fx: [] }] })) }]); }; put(n - 2, [36, 38, 36, 38]); put(n - 1, [63, 64, 65, 64]); window.__d = n - 2; window.__p = n - 1; });
  const prop = (t, p, v) => ev(([t, p, v]) => window.__mf.ed.commit([{ k: "trackProp", t: window[t], prop: p, val: v }]), [t, p, v]);
  const oir = async () => { await ev(() => { const e = window.__mf.engine; e.stop?.(); }); await page.waitForTimeout(300); await ev(() => { if (!window.__mf.engine.playing) window.__mf.engine.playPause(); }); await page.waitForFunction(() => window.__mf.engine.playing, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(500); const v = await ev(() => window.__peak(1300)); await ev(() => { if (window.__mf.engine.playing) window.__mf.engine.playPause(); }); await page.waitForTimeout(400); return v; };
  await page.waitForFunction(() => window.__mf.engine.soundReady, null, { timeout: 60000 });
  for (const studio of [false, true]) {
    const E = studio ? "estudio" : "normal"; if (studio) { await ev(() => window.__mf.setFx(true)); await page.waitForFunction(() => !!window.__mf.engine.fx, null, { timeout: 60000 }); await page.waitForTimeout(800); }
    await prop("__p", "solo", true); const a = await oir(); ok(a > 0.01, `${E}: «Solo» en la segunda percusión se oye (${a.toFixed(3)})`);
    await prop("__p", "volume", 0); const z = await oir(); ok(z < 0.004, `${E}: y con su volumen en cero, silencio: la batería no se cuela (${z.toFixed(3)})`); await prop("__p", "volume", 12);
    await prop("__p", "solo", false); await prop("__d", "solo", true); const d = await oir(); ok(d > 0.01, `${E}: «Solo» en la batería (${d.toFixed(3)})`); await prop("__d", "solo", false);
    await prop("__d", "mute", true); const p = await oir(); ok(p > 0.01, `${E}: batería en silencio, la otra percusión sigue (${p.toFixed(3)})`); await prop("__d", "mute", false);
  }
  const panel = async (t) => { for (let i = 0; i < 6 && await page.locator(".sheet:not(.dock)").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); } await ev((t) => { const e = window.__mf.ed; document.activeElement?.blur?.(); e.setTrack ? e.setTrack(window[t]) : (e.cursor.t = window[t]); }, t); await page.waitForTimeout(300); await page.keyboard.press("Control+k"); await page.locator(".sheet input").first().fill("Propiedades de la pista"); await page.waitForTimeout(300); await page.keyboard.press("Enter"); };
  // Panel de la pista: kit latino marcado, aviso de «Solo» y nombre dañado.
  await prop("__d", "solo", true); await panel("__p"); const S = page.locator(".sheet").last(); await S.getByLabel("Sonido", { exact: true }).waitFor();
  ok(/latina/.test(await S.getByLabel("Sonido", { exact: true }).evaluate((s) => s.selectedOptions[0].textContent)), "congas y timbal: marca «Percusión latina»"); ok(await S.getByText(/No se oye: «Batería» tiene «Solo»/).isVisible(), "dice por qué no se oye"); if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/perc-${w}.png` }); }
  ok(await S.evaluate((s) => s.scrollWidth <= s.clientWidth + 1), "sin desborde");
  await S.getByRole("button", { name: "Quitar los «Solo»" }).click(); ok(await ev(() => !window.__mf.ed.score.tracks.some((t) => t.playbackInfo.isSolo)), "y lo arregla"); await page.locator(".sheet").last().getByRole("button", { name: /Cambiar a «Percusión»/ }).click(); ok(await ev(() => window.__mf.ed.score.tracks[window.__p].name) === "Percusión", "nombre reparado");
  await prop("__d", "program", 0); await ev(() => { window.__mf.ed.commit([{ k: "trackProp", t: window.__d, prop: "name", val: "TR-808" }]); }); await panel("__d"); await page.locator(".sheet").last().getByRole("button", { name: "Usarlo" }).click(); ok(await page.locator(".sheet").last().getByLabel("Sonido", { exact: true }).inputValue() === "25", "kit sugerido por el nombre, con un toque");
  ok(!errs.length, `sin errores ${errs.slice(0, 2).join(" | ")}`); await ctx.close();
}
await b.close(); console.log(bad ? `\n${bad} fallas` : "\nPercusiones: todo bien."); process.exit(bad ? 1 : 0);
