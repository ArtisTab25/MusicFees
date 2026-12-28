// Fase 40: el dúo se recupera de un corte de señal y termina con la misma canción en los dos lados. Dos navegadores y una nube de mentira.
import { chromium } from "playwright-core"; import { readFileSync } from "node:fs"; import { Nube } from "./lib/nube.mjs";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version, URL0 = process.env.URL ?? "http://localhost:4173/"; let bad = 0; const ID = "11111111-2222-4333-8444-555555555555";
const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const abre = async (n, w, client) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 780 }, serviceWorkers: "block" }), red = n ? await n.conecta(ctx) : null; if (red) red.st.key = client; else await ctx.route(/supabase\.co/, (r) => r.abort());
  await ctx.addInitScript(([v, c]) => { if (!localStorage.getItem("mf:prefs")) { localStorage.setItem("mf:prefs", JSON.stringify({ legal: v, offline: true, tour: "x", name: c.slice(0, 5) })); localStorage.setItem("mf:client", c); } }, [LEGAL, client]);
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", (e) => page.errs.push(e.message)); page.setDefaultTimeout(60000); return { ctx, page, red };
};
// Una canción de partida.
const s = await abre(null, 400, "semilla"); await s.page.goto(URL0); await s.page.waitForFunction(() => window.__mf?.ed); await s.page.waitForTimeout(1500); const data = await s.page.evaluate(() => { const e = window.__mf.ed; for (let i = e.score.masterBars.length; i < 12; i++) e.commit([{ k: "barIns", at: i }]); return e.json(); }); await s.ctx.close();
const N = new Nube(ID, "Dúo", data), A = await abre(N, 400, "aaaaa-1"), B = await abre(N, 1100, "bbbbb-2");
for (const x of [A, B]) { await x.page.goto(`${URL0}#/s/${ID}`); await x.page.waitForFunction(() => window.__mf?.live?.connected && window.__mf.live.peers.length, null, { timeout: 60000 }); }
await A.page.waitForFunction(() => window.__mf.live.peers.length === 2); ok(true, "los dos están en el canal");
const nota = (x, bar, fret) => x.page.evaluate(([bar, fret]) => { const e = window.__mf.ed; e.commit([{ k: "fret", t: 0, b: bar, v: 0, i: 0, str: 3, fret }]); }, [bar, fret]);
const frets = (x) => x.page.evaluate(() => window.__mf.ed.score.tracks[0].staves[0].bars.map((b) => b.voices[0].beats.flatMap((q) => q.notes.map((n) => n.fret)).join()).slice(0, 12)), espera = async (f, ms = 25000) => { const t = Date.now(); for (;;) { const [a, c] = [await frets(A), await frets(B)]; if (JSON.stringify(a) === JSON.stringify(c) && f(a)) return a; if (Date.now() - t > ms) return { a, c }; await new Promise((r) => setTimeout(r, 250)); } };
await nota(A, 0, 1); await nota(B, 1, 2); let r = await espera((a) => a[0] === "1" && a[1] === "2"); ok(Array.isArray(r), `con señal, lo de uno llega al otro ${JSON.stringify(r)}`); await A.page.waitForTimeout(6500);
// Se le corta la señal a B; los dos siguen.
await B.red.corta(); await nota(B, 3, 7); await nota(B, 4, 8); await nota(A, 6, 9); await nota(A, 7, 10); await A.page.waitForTimeout(3500); ok((await frets(A))[3] === "" && (await frets(B))[6] === "", "sin señal, cada quien tiene lo suyo"); await B.red.vuelve();
r = await espera((a) => a[3] === "7" && a[4] === "8" && a[6] === "9" && a[7] === "10", 60000); ok(Array.isArray(r), `al volver, los dos tienen todo ${JSON.stringify(r)}`); ok(/junté/.test(await B.page.locator("#toast").textContent()), await B.page.locator("#toast").textContent());
// Ahora al anfitrión, y chocan en un compás.
await A.page.waitForTimeout(6500); await A.red.corta(); await nota(A, 8, 3); await nota(A, 9, 4); await nota(B, 9, 12); await nota(B, 10, 5); await A.page.waitForTimeout(3500); await A.red.vuelve(); r = await espera((a) => a[8] === "3" && a[10] === "5" && a[9] !== "", 60000); ok(Array.isArray(r) && r[9] === "4", `con un compás que choca, quedan iguales y gana siempre el mismo ${JSON.stringify(r)}`);
await A.page.waitForTimeout(5000); const nube = await A.page.evaluate(async (j) => { const m = window.__mf; return m.ed.json().length > 0 && j.length > 0; }, N.songs.get(ID).data); ok(nube && N.guardados > 0, `la nube quedó guardada (${N.guardados} veces, versión ${N.songs.get(ID).version})`);
// Sin señal, B escribe y cierra la app; A guarda en la nube. Al abrir otra vez, se juntan en vez de pisarse.
await A.page.waitForTimeout(3000); await B.red.corta(); await nota(B, 2, 6); await B.page.waitForTimeout(3500); await nota(A, 5, 11); await A.page.waitForTimeout(6000); await B.page.close(); await B.red.vuelve(); B.page = await B.ctx.newPage(); B.page.errs = []; B.page.on("pageerror", (e) => B.page.errs.push(e.message)); await B.page.goto(`${URL0}#/s/${ID}`); await B.page.waitForFunction(() => window.__mf?.live?.connected, null, { timeout: 60000 }); r = await espera((a) => a[2] === "6" && a[5] === "11", 45000); ok(Array.isArray(r), `lo escrito sin señal antes de cerrar la app también se junta ${JSON.stringify(r)}`);
ok(!A.page.errs.length && !B.page.errs.length, `sin errores en la página ${[...A.page.errs, ...B.page.errs].slice(0, 2).join(" | ")}`);
await b.close(); console.log(bad ? `Dúo: ${bad} fallas.` : "Dúo: todo bien."); process.exit(bad ? 1 : 0);
