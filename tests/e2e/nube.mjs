// Prueba de la cuenta y la nube con un servidor de mentira (nada llega a Supabase): segundo factor,
// enlaces que vencen, llave del dúo que cambia, enlace vencido y respaldo con canciones de la nube.
// Uso: node tests/e2e/nube.mjs http://localhost:4173/
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";

const APP = process.argv[2] || "http://localhost:4173/";
const LEGAL = JSON.parse(readFileSync(new URL("../../src/legal.json", import.meta.url), "utf8")).version;
const REF = readFileSync(new URL("../../src/config.ts", import.meta.url), "utf8").match(/https:\/\/(\w+)\.supabase\.co/)[1];
const fallas = [];
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fallas.push(m); };
const UID = "00000000-0000-4000-8000-00000000000a", SONG = "11111111-1111-4111-8111-111111111111", FID = "22222222-2222-4222-8222-222222222222";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 3600;
const user = { id: UID, aud: "authenticated", role: "authenticated", email: "axel@musicfees.app", app_metadata: { provider: "email" }, user_metadata: { full_name: "Axel" }, factors: [{ id: FID, status: "verified", factor_type: "totp", friendly_name: "MusicFees" }], created_at: "2026-01-01T00:00:00Z" };
const sesion = (aal) => ({ access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, aal, exp, role: "authenticated", session_id: "s", amr: [{ method: "password", timestamp: exp - 3600 }] })}.eHh4eHh4eHh4`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, serviceWorkers: "block" });
await ctx.addInitScript(([v, ref, s]) => {
  if (localStorage.getItem("mf:prefs")) return;
  localStorage.setItem("mf:prefs", JSON.stringify({ legal: v }));
  localStorage.setItem("mf:lastSeen", String(Date.now()));
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
}, [LEGAL, REF, sesion("aal1")]);
await ctx.routeWebSocket(/supabase\.co/, () => { /* el canal en vivo queda sin respuesta */ });
let doc = "", llave = "aaaaaaaa-0000-4000-8000-000000000001", cerrado = false, enlaces = [], llamadas = [];
await ctx.route(/supabase\.co/, async (r) => {
  const u = new URL(r.request().url()), m = r.request().method(), cuerpo = (() => { try { return r.request().postDataJSON(); } catch { return null; } })();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const j = (b, status = 200) => r.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(b) });
  if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
  const p = u.pathname; llamadas.push({ p, cuerpo });
  if (p === "/auth/v1/user") return j(user);
  if (p === "/auth/v1/token") return j(sesion("aal1"));
  if (p.endsWith("/challenge")) return j({ id: "33333333-3333-4333-8333-333333333333", type: "totp", expires_at: exp });
  if (p.endsWith("/verify")) return cuerpo.code === "123456" ? j(sesion("aal2")) : j({ code: 422, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" }, 422);
  if (p === "/rest/v1/mf_profiles") return j({ is_admin: true, display_name: "Axel", cloud_access: true });
  if (p === "/functions/v1/mf-admin") return j([{ id: UID, email: user.email, name: "Axel", is_admin: true, cloud_access: true, created_at: user.created_at, last_sign_in_at: null, provider: "email" }]);
  if (p === "/rest/v1/mf_songs") return j([{ id: SONG, title: "De la nube", updated_at: "2026-12-20T00:00:00Z", folder: null, tags: [] }]);
  if (p === "/rest/v1/mf_shares") return j(enlaces);
  if (p.endsWith("/mf_get_song")) return j([{ id: SONG, title: "De la nube", data: doc, version: 1, updated_at: "2026-12-20T00:00:00Z", access: "owner", owned: true, live_key: llave }]);
  if (p.endsWith("/mf_live_key")) return cerrado ? j({ code: "P0001", message: "MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo." }, 400) : j(llave);
  if (p.endsWith("/mf_share_create")) { const token = crypto.randomUUID(); enlaces.unshift({ token, role: cuerpo.p_role, label: "", created_at: new Date().toISOString(), expires_at: cuerpo.p_days ? new Date(Date.now() + cuerpo.p_days * 864e5).toISOString() : null, revoked_at: null }); return j(token); }
  if (p.endsWith("/mf_share_revoke")) { enlaces = enlaces.filter((x) => x.token !== cuerpo.p_token); llave = "aaaaaaaa-0000-4000-8000-000000000002"; return j(null); }
  return j([]);
});
const page = await ctx.newPage();
const errores = []; page.on("pageerror", (e) => errores.push(e.message));
await page.goto(APP);
await page.getByRole("button", { name: /Continuar/ }).waitFor({ timeout: 60000 });
await page.waitForTimeout(1500);

// ---------- segundo factor ----------
await page.getByRole("button", { name: /^Cuentas/ }).click();
await page.getByLabel(/Código de tu app/).fill("000000");
await page.getByRole("button", { name: "Entrar a Cuentas" }).click();
ok(await page.getByText("Ese código no es el de ahora").waitFor({ timeout: 8000 }).then(() => true, () => false), "un código equivocado no deja entrar a Cuentas");
await page.getByLabel(/Código de tu app/).fill("123 456");
await page.getByRole("button", { name: "Entrar a Cuentas" }).click();
ok(await page.getByText("axel@musicfees.app").first().waitFor({ timeout: 8000 }).then(() => true, () => false), "con el código correcto se ven las cuentas");
ok(await page.getByText(/^Activada\./).waitFor({ timeout: 8000 }).then(() => true, () => false), "Cuentas dice que la verificación está activada");
await page.evaluate(() => window.__sheets.close());

// ---------- enlaces que vencen y llave del dúo ----------
await page.getByRole("button", { name: /Continuar/ }).click();
await page.waitForTimeout(800);
await page.evaluate(() => window.__mf.saveNow()); await page.waitForTimeout(400);
doc = await page.evaluate(() => window.__mf.ed.json());
await page.evaluate((id) => window.__mf.openSong(id), SONG);
await page.waitForTimeout(800);
await page.evaluate(() => window.__sheets.share("edit"));
await page.getByRole("button", { name: "Crear enlace que vence en 7 días" }).click();
await page.getByText(/Editar · vence/).first().waitFor({ timeout: 8000 });
ok(llamadas.filter((x) => x.p.endsWith("mf_share_create")).at(-1).cuerpo.p_days === 7, "el enlace se crea con su vencimiento");
ok((await page.getByLabel("Enlace", { exact: true }).inputValue()).endsWith(enlaces[0].token), "se muestra el enlace nuevo");
const antes = llamadas.filter((x) => x.p.endsWith("mf_live_key")).length;
await page.getByRole("button", { name: "Quitar", exact: true }).first().click();
await page.waitForTimeout(800);
ok(llamadas.filter((x) => x.p.endsWith("mf_live_key")).length > antes, "al quitar un enlace la app pide la llave nueva");
cerrado = true;
await page.evaluate(() => window.__mf.checkLiveKey());
ok(/ya no está activo/.test(await page.locator("#toast").innerText()), "con el enlace vencido avisa y sale del dúo");
const guardados = llamadas.filter((x) => x.p.endsWith("mf_save_song")).length;
await page.evaluate(() => { window.__sheets.close(); window.__mf.ed.digit(7); });
await page.waitForTimeout(4500);
ok(llamadas.filter((x) => x.p.endsWith("mf_save_song")).length === guardados, "sin acceso ya no intenta guardar en la nube");

// ---------- respaldo con la nube ----------
await page.evaluate(() => window.__sheets.backupSheet());
const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.getByRole("button", { name: "Descargar respaldo (.zip)" }).click()]);
ok(readFileSync(await zip.path()).includes(`canciones/${SONG}.json`), "el respaldo trae la canción de la nube");
ok(errores.length === 0, `sin errores en la página${errores.length ? ": " + errores.join(" | ") : ""}`);
await browser.close();
if (fallas.length) { console.error(`${fallas.length} falla(s)`); process.exit(1); }
