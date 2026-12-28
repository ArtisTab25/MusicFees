// Guardado en Supabase + sesión en vivo para el dúo (Realtime broadcast y presencia).
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { ARTIFACT, NO_CLOUD_MSG, PUBLIC_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import type { Op } from "../score/model";
import { pack, unpack } from "./duo";
import { delDoc, getDoc, putDoc } from "./vault";

export interface SongRow { id: string; title: string; data: string; version: number; updated_at: string; access?: "owner" | "edit" | "view"; owned?: boolean; live_key?: string }
export interface StageRow { kind: "chart" | "setlist"; id: string; data: unknown; t: number; deleted: boolean }
/** Con este nombre se guarda el enlace de la página de la canción (los demás de solo ver no lo llevan). */
export const PAGE_LABEL = "Página";
export interface ShareRow { token: string; role: "edit" | "view"; label: string; created_at: string; expires_at: string | null; revoked_at: string | null }
/** Alguien guardó otra versión en la nube mientras editabas (migración 005). */
export class ConflictError extends Error { constructor(public current: number, msg: string) { super(msg); } }

/** El enlace con el que se abrió la canción ya no da acceso (se quitó o venció). */
export class ForbiddenError extends Error {}

// ---------- llaves de los enlaces del dúo (migración 005) ----------
const TOKENS = "mf:tokens";
function tokenMap(): Record<string, string> { try { return JSON.parse(localStorage.getItem(TOKENS) || "{}"); } catch { return {}; } }
export const tokenFor = (song: string): string | null => tokenMap()[song] ?? null;
export function setToken(song: string, token: string | null) {
  const m = tokenMap();
  if (token) m[song] = token; else delete m[song];
  try { localStorage.setItem(TOKENS, JSON.stringify(m)); } catch { /* lleno */ }
}
const isUuid = (x: string | null | undefined) => !!x && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
/** La base todavía no tiene la migración 005 (la función no acepta esos parámetros). */
const no005 = (e: { message?: string; code?: string } | null) => !!e && (e.code === "PGRST202" || /Could not find the function|function .* does not exist/i.test(e.message ?? ""));
export interface Peer { key: string; name: string; color: string; cursor?: { t: number; b: number; i: number; row: number } }

const LOCAL_LIST = "mf:songs";
export const clientId = (() => {
  try {
    let id = localStorage.getItem("mf:client");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("mf:client", id); }
    return id;
  } catch { return crypto.randomUUID(); }
})();

export interface LocalEntry { id: string; title: string; updated: number; cloud: boolean }
export function localList(): LocalEntry[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_LIST) || "[]"); } catch { return []; }
}
function saveLocalList(list: LocalEntry[]) {
  try { localStorage.setItem(LOCAL_LIST, JSON.stringify(list.slice(0, 200))); } catch { /* lleno */ }
}
export function rememberSong(e: LocalEntry) {
  const list = localList().filter((x) => x.id !== e.id);
  list.unshift(e);
  saveLocalList(list);
}
export function forgetSong(id: string) {
  saveLocalList(localList().filter((x) => x.id !== id));
  void delDoc(id); void delDoc(`__base:${id}`);
}
/** Guarda en el dispositivo (IndexedDB). Lanza error si no se pudo. */
export const saveLocalDoc = (id: string, json: string) => putDoc(id, json);
export const loadLocalDoc = (id: string) => getDoc(id);

// ---------- seguridad de la sesión (auditoría 2.3.2) ----------
/** Intentos fallidos de entrar: tras 5 se espera 30 s, luego 1, 2, 4… minutos (tope 15). Supabase limita además por IP. */
const FAILS = "mf:loginFails";
type Fails = { n: number; until: number };
const readFails = (): Fails => { try { const f = JSON.parse(localStorage.getItem(FAILS) || "null"); return f && typeof f.n === "number" ? f : { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
export function loginWait(): number { return Math.max(0, Math.ceil((readFails().until - Date.now()) / 1000)); }
function noteFail(): void {
  const f = readFails(); f.n += 1;
  if (f.n >= 5) f.until = Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (f.n - 5));
  try { localStorage.setItem(FAILS, JSON.stringify(f)); } catch { /* lleno */ }
}
const clearFails = () => { try { localStorage.removeItem(FAILS); } catch { /* nada */ } };
/** Sesión sin usar más de 30 días en este dispositivo: se cierra sola (teléfono perdido o compartido). */
const LAST_SEEN = "mf:lastSeen", IDLE_MAX = 30 * 24 * 3600_000;
const touchSeen = () => { try { localStorage.setItem(LAST_SEEN, String(Date.now())); } catch { /* lleno */ } };
const idleTooLong = () => { try { const t = Number(localStorage.getItem(LAST_SEEN)); return t > 0 && Date.now() - t > IDLE_MAX; } catch { return false; } };
const COMMON = new Set(["1234567890", "0123456789", "contraseña", "contrasena", "password12", "passwords1", "qwertyuiop", "musicfees1", "1q2w3e4r5t", "aaaaaaaaaa", "12345678910", "iloveyou12", "abcdefghij", "asdfghjkl1", "contraseña1", "password123", "musicfees123"]);
/** Contraseña aceptable: 10 o más caracteres, no común, no repetida, distinta del correo. Devuelve el problema o null. */
export function passwordProblem(pass: string, email = ""): string | null {
  if (pass.length < 10) return "La contraseña necesita al menos 10 caracteres.";
  if (pass.length > 72) return "La contraseña puede tener hasta 72 caracteres.";
  const low = pass.toLowerCase();
  if (COMMON.has(low) || /^(.)\1+$/.test(pass) || /^(\d+)$/.test(pass) && new Set(pass).size < 4) return "Esa contraseña es demasiado fácil de adivinar.";
  const user = email.toLowerCase().split("@")[0];
  if (user.length >= 4 && low.includes(user)) return "La contraseña no debe contener tu correo.";
  if (new Set(pass).size < 5) return "Usa una contraseña con más variedad de caracteres.";
  return null;
}

/** cloudOk: el administrador le dio acceso a la nube (migración 009). Sin él, todo queda en el dispositivo. */
export interface Session { userId: string; email: string; username: string; isAdmin: boolean; provider: string; cloudOk: boolean }
export interface UserRow { id: string; email: string; name: string; is_admin: boolean; cloud_access?: boolean; created_at: string; last_sign_in_at: string | null; provider: string }

/** Nube: Supabase Auth (correo y contraseña, o Google) y biblioteca por usuario (003_supabase_auth.sql). */
/** Enlace con el que Google regresa a la app de Android (debe estar en Supabase → Redirect URLs). */
/** ¿Hay una sesión guardada de Supabase o se vuelve de entrar con Google? Sin eso no hace falta cargar el cliente al abrir. */
function hasStoredAuth(): boolean {
  try {
    if (/[?&#](code|access_token|error_description)=/.test(location.href)) return true;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) ?? ""; if (/^sb-.*-auth-token/.test(k)) return true; }
  } catch { return true; }
  return false;
}
export const APP_REDIRECT = "io.github.artistab25.musicfees://auth";
export { isUuid };
export class Cloud {
  session: Session | null = null;
  /** El cliente de Supabase se carga aparte (≈200 kB): solo cuando hay sesión guardada, vuelta de Google o se usa la nube. */
  client: SupabaseClient | null = null;
  private loading: Promise<SupabaseClient> | null = null;
  ok = true;
  /** Se resuelve cuando se sabe si hay sesión guardada (o al volver de entrar con Google). */
  ready: Promise<void>;
  onSession: (s: Session | null) => void = () => {};
  /** Se volvió del correo de «Olvidé mi contraseña»: hay que pedir la contraseña nueva. */
  onRecovery: () => void = () => {};
  recovering = false;
  constructor() {
    this.ready = ARTIFACT || !hasStoredAuth() ? Promise.resolve()
      : this.c().then(async (sb) => {
        const { data } = await sb.auth.getSession();
        if (data.session && idleTooLong()) { await sb.auth.signOut().catch(() => {}); return this.adopt(null); }
        if (data.session) touchSeen();
        return this.adopt(data.session?.user ?? null);
      }).catch(() => {});
    if (!ARTIFACT) setInterval(() => { if (this.session) touchSeen(); }, 3600_000);
  }
  /** Carga el cliente la primera vez que hace falta. */
  c(): Promise<SupabaseClient> {
    return this.loading ??= import("@supabase/supabase-js").then(({ createClient }) => {
      const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: !ARTIFACT, autoRefreshToken: !ARTIFACT, detectSessionInUrl: !ARTIFACT, flowType: "pkce" } });
      if (!ARTIFACT) sb.auth.onAuthStateChange((ev, sess) => {
        if (sess) touchSeen();
        void this.adopt(sess?.user ?? null).then(() => { this.onSession(this.session); if (ev === "PASSWORD_RECOVERY") { this.recovering = true; this.onRecovery(); } });
      });
      this.client = sb;
      return sb;
    }).catch((e) => { this.loading = null; throw e; });
  }
  private async adopt(user: { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> } | null) {
    if (!user) { this.session = null; return; }
    let isAdmin = false, cloudOk = false, name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? (user.email ?? "").split("@")[0]);
    try {
      const p = await this.profile(user.id);
      if (p) { isAdmin = p.isAdmin; cloudOk = p.cloudOk; name = p.name || name; }
    } catch { /* sin perfiles todavía */ }
    this.session = { userId: user.id, email: user.email ?? "", username: name, isAdmin, provider: String(user.app_metadata?.provider ?? "email"), cloudOk };
  }
  /** Perfil de la cuenta. Si la base no tiene la columna cloud_access (antes de 009), la nube queda permitida como antes. */
  private async profile(id: string): Promise<{ isAdmin: boolean; cloudOk: boolean; name: string } | null> {
    const sb = await this.c();
    const r = await sb.from("mf_profiles").select("is_admin, display_name, cloud_access").eq("id", id).maybeSingle();
    if (r.error && /cloud_access/i.test(r.error.message)) {
      const { data } = await sb.from("mf_profiles").select("is_admin, display_name").eq("id", id).maybeSingle();
      return data ? { isAdmin: !!data.is_admin, cloudOk: true, name: data.display_name ?? "" } : null;
    }
    const d = r.data as { is_admin?: boolean; display_name?: string; cloud_access?: boolean } | null;
    return d ? { isAdmin: !!d.is_admin, cloudOk: !!d.cloud_access || !!d.is_admin, name: d.display_name ?? "" } : null;
  }
  /** ¿Puede guardar en la nube? (tiene sesión y el administrador le dio acceso). */
  get canSave() { return !!this.session?.cloudOk; }
  /** Vuelve a preguntar si ya le dieron acceso (sin cerrar sesión). */
  async refreshAccess(): Promise<boolean> {
    if (!this.session) return false;
    try { const p = await this.profile(this.session.userId); if (p) { this.session.cloudOk = p.cloudOk; this.session.isAdmin = p.isAdmin; } } catch { /* sin red */ }
    return this.session.cloudOk;
  }
  /** Lanza un error con explicación si la cuenta todavía no tiene nube. */
  async needCloud() {
    if (!this.session) throw new Error("Entra con tu cuenta para guardar en la nube.");
    if (this.session.cloudOk || await this.refreshAccess()) return;
    throw new Error("Tu cuenta todavía no tiene acceso a la nube: el administrador debe autorizarla. Mientras, todo se guarda en este dispositivo.");
  }
  private explain(e: { message?: string; code?: string } | null): Error {
    const m = (e?.message ?? "").replace(/^MF_[A-Z]+(?: \d+)?: /, "");
    if (/mf_profiles|owner_id|mf_claim_song|schema cache|does not exist/i.test(m))
      return new Error("La base de datos todavía no tiene las cuentas nuevas. Aplica supabase/migrations/003_supabase_auth.sql en Supabase.");
    if (/Invalid login credentials/i.test(m)) return new Error("Correo o contraseña incorrectos.");
    if (/row-level security|MF_NOCLOUD|acceso a la nube/i.test(e?.message ?? "")) return new Error(m.includes("nube") ? m : "Tu cuenta no tiene acceso a la nube: el administrador debe autorizarla. Mientras, todo se guarda en este dispositivo.");
    if (/rate limit|too many requests|over_request_rate_limit|429/i.test(m)) return new Error("Demasiados intentos seguidos. Espera unos minutos y vuelve a intentar.");
    if (/should be different|same_password/i.test(m)) return new Error("La contraseña nueva debe ser distinta de la anterior.");
    if (/weak|Password should/i.test(m)) return new Error("La nube rechazó esa contraseña por débil. Usa al menos 10 caracteres variados.");
    if (/Email not confirmed/i.test(m)) return new Error("Falta confirmar el correo de esa cuenta.");
    if (/provider is not enabled|Unsupported provider/i.test(m)) return new Error("La entrada con Google todavía no está activada en Supabase (Authentication → Providers → Google).");
    if (/fetch|network|Failed/i.test(m)) return new Error("Sin conexión con la nube. Lo que escribas sigue guardándose en este teléfono.");
    return new Error(m || "Error de la nube");
  }
  async create(title: string, data: string): Promise<string> {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    const { data: id, error } = await (await this.c()).rpc("mf_create_song", { p_title: title, p_data: data });
    if (error) throw this.explain(error);
    return id as string;
  }
  /** true / false cuando ya se sabe si la base tiene la migración 005 (enlaces con llave). */
  has005: boolean | null = null;
  /** Lee una canción con un enlace, sin guardar el enlace en este equipo. null: ya no da acceso; "red": no hubo conexión. */
  async getWith(id: string, token: string): Promise<SongRow | null | "red"> {
    try { const { data, error } = await (await this.c()).rpc("mf_get_song", { p_id: id, p_token: token }); if (error) return /fetch|network|timeout/i.test(error.message) ? "red" : null; return ((data as SongRow[] | null)?.[0]) ?? null; } catch { return "red"; }
  }
  async get(id: string): Promise<SongRow | null> {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    const token = tokenFor(id);
    let { data, error } = await (await this.c()).rpc("mf_get_song", token && this.has005 !== false ? { p_id: id, p_token: token } : { p_id: id });
    if (error && token && no005(error)) { this.has005 = false; ({ data, error } = await (await this.c()).rpc("mf_get_song", { p_id: id })); }
    if (error) throw this.explain(error);
    const row = (data as SongRow[])[0] ?? null;
    if (row && row.access) this.has005 = true;
    return row;
  }
  /** Guarda en la nube. Con `expected` (la versión que abriste) no pisa lo que otro guardó después. */
  async save(id: string, title: string, data: string, expected: number | null = null): Promise<number> {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    const token = tokenFor(id);
    const base = { p_id: id, p_title: title, p_data: data };
    const extra = this.has005 === false ? {} : { ...(expected != null ? { p_expected_version: expected } : {}), ...(token ? { p_token: token } : {}) };
    let { data: v, error } = await (await this.c()).rpc("mf_save_song", { ...base, ...extra });
    if (error && Object.keys(extra).length && no005(error)) { this.has005 = false; ({ data: v, error } = await (await this.c()).rpc("mf_save_song", base)); }
    if (error) {
      const c = (error.message ?? "").match(/^MF_CONFLICT (\d+): (.*)$/);
      if (c) throw new ConflictError(Number(c[1]), c[2]);
      throw this.explain(error);
    }
    return Number(v);
  }
  // ---------- enlaces del dúo (migración 005) ----------
  async createShare(song: string, role: "edit" | "view" = "edit", label = "", days: number | null = null): Promise<string> {
    const { data, error } = await (await this.c()).rpc("mf_share_create", { p_song: song, p_role: role, p_label: label.slice(0, 60), ...(days ? { p_days: days } : {}) });
    if (error) { if (no005(error)) this.has005 = false; throw this.explain(error); }
    this.has005 = true;
    return String(data);
  }
  async shares(song: string): Promise<ShareRow[]> {
    if (!this.session || this.has005 === false) return [];
    const { data, error } = await (await this.c()).from("mf_shares").select("token, role, label, created_at, expires_at, revoked_at").eq("song_id", song).order("created_at", { ascending: false });
    if (error) { if (/mf_shares|schema cache|does not exist/i.test(error.message)) this.has005 = false; return []; }
    return data as ShareRow[];
  }
  async revokeShare(token: string) {
    const { error } = await (await this.c()).rpc("mf_share_revoke", { p_token: token });
    if (error) throw this.explain(error);
  }
  /** Llave actual del canal en vivo (migración 010), sin bajar la canción. `undefined`: la base aún no tiene la función. Lanza MF_FORBIDDEN si ya no hay acceso. */
  async liveKey(id: string): Promise<string | null | undefined> {
    const token = tokenFor(id);
    const { data, error } = await (await this.c()).rpc("mf_live_key", { p_id: id, ...(token ? { p_token: token } : {}) });
    if (!error) return (data as string | null) ?? null;
    if (no005(error)) return undefined;
    if (/^MF_FORBIDDEN/.test(error.message ?? "")) throw new ForbiddenError(this.explain(error).message);
    throw this.explain(error);
  }
  // ---------- segundo factor de quien administra (TOTP) ----------
  /** ¿Hay segundo factor activado, y esta sesión ya lo pasó? */
  async mfa(): Promise<{ enrolled: boolean; passed: boolean }> {
    const { data, error } = await (await this.c()).auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw this.explain(error);
    return { enrolled: data.nextLevel === "aal2", passed: data.currentLevel === "aal2" };
  }
  async mfaEnroll(): Promise<{ id: string; qr: string; secret: string }> {
    const mfa = (await this.c()).auth.mfa;
    // Un intento anterior sin terminar estorba al nuevo.
    const { data: l } = await mfa.listFactors();
    for (const f of l?.all ?? []) if (f.status !== "verified") await mfa.unenroll({ factorId: f.id });
    const { data, error } = await mfa.enroll({ factorType: "totp", friendlyName: "MusicFees", issuer: "MusicFees" });
    if (error) throw this.explain(error);
    return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
  }
  async mfaVerify(code: string, factorId?: string) {
    const mfa = (await this.c()).auth.mfa;
    const id = factorId ?? (await mfa.listFactors()).data?.totp[0]?.id;
    if (!id) throw new Error("Esta cuenta no tiene verificación en dos pasos.");
    const { error } = await mfa.challengeAndVerify({ factorId: id, code });
    if (error) throw /invalid|expired/i.test(error.message) ? new Error("Ese código no es el de ahora. Espera el siguiente y escríbelo.") : this.explain(error);
  }
  async mfaRemove() {
    const mfa = (await this.c()).auth.mfa, { data } = await mfa.listFactors();
    for (const f of data?.totp ?? []) { const { error } = await mfa.unenroll({ factorId: f.id }); if (error) throw this.explain(error); }
    await (await this.c()).auth.refreshSession();
  }
  // ---------- cuentas ----------
  async login(email: string, pass: string) {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    const wait = loginWait();
    if (wait) throw new Error(`Demasiados intentos fallidos. Espera ${wait > 90 ? `${Math.ceil(wait / 60)} min` : `${wait} s`} y vuelve a intentar.`);
    const { data, error } = await (await this.c()).auth.signInWithPassword({ email: email.trim(), password: pass });
    if (error) { if (/Invalid login credentials/i.test(error.message)) noteFail(); throw this.explain(error); }
    clearFails(); touchSeen();
    await this.adopt(data.user);
    return this.session!;
  }
  /** Entrar o crear cuenta con Google: sale a Google y vuelve a la app con la sesión. */
  async loginGoogle() {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    if (Capacitor.isNativePlatform()) {
      // En la app de Android: Google se abre en el navegador del sistema y regresa a la app por su
      // enlace propio (APP_SCHEME://auth). Ahí se cambia el código por la sesión.
      const { data, error } = await (await this.c()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: APP_REDIRECT, skipBrowserRedirect: true } });
      if (error || !data?.url) throw this.explain(error);
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: data.url, windowName: "_self" });
      return;
    }
    const redirectTo = location.origin + location.pathname;
    const { error } = await (await this.c()).auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) throw this.explain(error);
  }
  /** La app de Android recibió el regreso de Google (o de «olvidé mi contraseña»). */
  async handleAppUrl(url: string): Promise<boolean> {
    if (!url.startsWith(APP_REDIRECT)) return false;
    const u = new URL(url.replace(/#/, "?"));
    const code = u.searchParams.get("code"), err = u.searchParams.get("error_description");
    try { const { Browser } = await import("@capacitor/browser"); await Browser.close(); } catch { /* ya cerrado */ }
    if (err) throw new Error(err);
    if (code) { const { error } = await (await this.c()).auth.exchangeCodeForSession(code); if (error) throw this.explain(error); }
    return true;
  }
  async resetPassword(email: string) {
    const { error } = await (await this.c()).auth.resetPasswordForEmail(email.trim(), { redirectTo: Capacitor.isNativePlatform() ? PUBLIC_URL : location.origin + location.pathname });
    if (error) throw this.explain(error);
  }
  /** Contraseña nueva tras «Olvidé mi contraseña» (o cambio desde la cuenta). */
  async setMyPassword(pass: string) {
    const bad = passwordProblem(pass, this.session?.email ?? "");
    if (bad) throw new Error(bad);
    const { error } = await (await this.c()).auth.updateUser({ password: pass });
    if (error) throw this.explain(error);
  }
  async logout() { this.session = null; await (await this.c()).auth.signOut().catch(() => {}); }
  /** Administración (función de servidor mf-admin, solo administradores). */
  private async admin<T>(body: Record<string, unknown>): Promise<T> {
    const { data, error } = await (await this.c()).functions.invoke("mf-admin", { body });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      let msg = error.message;
      try { const j = await ctx?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
      if (/not found|404|Failed to send/i.test(msg)) msg = "Falta publicar la función mf-admin en Supabase (supabase/functions/mf-admin).";
      throw new Error(msg);
    }
    return data as T;
  }
  users() { return this.admin<UserRow[]>({ action: "list" }); }
  createUser(email: string, pass: string, name: string, admin = false) { return this.admin<{ id: string }>({ action: "create", email, password: pass, name, admin }); }
  setPassword(id: string, pass: string) { return this.admin<void>({ action: "password", id, password: pass }); }
  deleteUser(id: string) { return this.admin<void>({ action: "delete", id }); }
  /** Dar o quitar el acceso a la nube de una cuenta (migración 009). */
  setCloudAccess(id: string, on: boolean) { return this.admin<void>({ action: "access", id, on }); }
  /** Borra la cuenta propia con sus canciones de la nube (no se puede deshacer). */
  async deleteMe() { await this.admin<void>({ action: "delete-me" }); await this.logout(); }
  // ---------- mi biblioteca ----------
  /** true cuando la base ya tiene carpetas, etiquetas y versiones (migración 004). */
  has004: boolean | null = null;
  async mySongs(): Promise<{ id: string; title: string; updated_at: string; folder?: string | null; tags?: string[] }[]> {
    const sb = await this.c();
    const q = (cols: string) => sb.from("mf_songs").select(cols).eq("owner_id", this.session?.userId ?? "").order("updated_at", { ascending: false });
    if (this.has004 !== false) {
      const { data, error } = await q("id, title, updated_at, folder, tags");
      if (!error) { this.has004 = true; return data as unknown as { id: string; title: string; updated_at: string; folder: string | null; tags: string[] }[]; }
      if (!/folder|tags|column/i.test(error.message)) throw this.explain(error);
      this.has004 = false;
    }
    const { data, error } = await q("id, title, updated_at");
    if (error) throw this.explain(error);
    return data as unknown as { id: string; title: string; updated_at: string }[];
  }
  /** Carpeta y etiquetas de una canción propia en la nube (si la base ya las tiene). */
  async organize(id: string, folder: string | null, tags: string[]): Promise<boolean> {
    if (!this.session || this.has004 === false) return false;
    const { error } = await (await this.c()).from("mf_songs").update({ folder, tags }).eq("id", id);
    if (error) { if (/folder|tags|column/i.test(error.message)) this.has004 = false; return false; }
    return true;
  }
  // ---------- versiones en la nube ----------
  async cloudVersions(song: string): Promise<{ id: string; label: string; auto: boolean; created_at: string; title: string; size: number }[]> {
    if (!this.session || this.has004 === false) return [];
    const { data, error } = await (await this.c()).from("mf_versions").select("id, label, auto, created_at, title, data").eq("song_id", song).order("created_at", { ascending: false }).limit(40);
    if (error) { if (/mf_versions|schema cache|does not exist/i.test(error.message)) this.has004 = false; return []; }
    return (data as { id: string; label: string; auto: boolean; created_at: string; title: string; data: string }[]).map((x) => ({ id: x.id, label: x.label, auto: x.auto, created_at: x.created_at, title: x.title, size: x.data.length }));
  }
  async cloudVersionData(id: string): Promise<string | null> {
    const { data, error } = await (await this.c()).from("mf_versions").select("data").eq("id", id).maybeSingle();
    return error || !data ? null : (data as { data: string }).data;
  }
  async pushVersion(song: string, title: string, data: string, label: string, auto: boolean): Promise<boolean> {
    if (!this.session || this.has004 === false) return false;
    const { error } = await (await this.c()).from("mf_versions").insert({ song_id: song, title: title.slice(0, 120), label: label.slice(0, 80), auto, data });
    if (error) { if (/mf_versions|schema cache|does not exist/i.test(error.message)) this.has004 = false; return false; }
    return true;
  }
  // ---------- Tocar en vivo: hojas y repertorios propios en la nube (migración 007) ----------
  /** Lo que hay en la nube con `t` (hora del dispositivo que lo guardó) mayor que `since`. */
  async stagePull(since = 0): Promise<StageRow[]> {
    if (!this.session) return [];
    const { data, error } = await (await this.c()).from("mf_stage").select("kind, id, data, t, deleted").gt("t", since).order("t").limit(3000);
    if (error) throw this.explain(error);
    return (data ?? []) as StageRow[];
  }
  async stagePush(rows: StageRow[]) {
    if (!this.session || !rows.length) return;
    const { error } = await (await this.c()).from("mf_stage").upsert(rows.map((r) => ({ ...r, owner_id: this.session!.userId })), { onConflict: "owner_id,kind,id" });
    if (error) throw this.explain(error);
  }
  async deleteCloudVersion(id: string) { await (await this.c()).from("mf_versions").delete().eq("id", id); }
  async createMine(title: string, data: string) {
    await this.needCloud();
    const { data: row, error } = await (await this.c()).from("mf_songs").insert({ title: title.slice(0, 120) || "Sin título", data, owner_id: this.session?.userId }).select("id").single();
    if (error) throw this.explain(error);
    return (row as { id: string }).id;
  }
  async claim(id: string) { const { error } = await (await this.c()).rpc("mf_claim_song", { p_id: id }); if (error) throw this.explain(error); }
  // Reportes de «Esto está mal» (migración 012).
  private repErr(e: { message?: string; code?: string }): Error { return no005(e) || /mf_reports/.test(e.message ?? "") ? new Error("La nube todavía no recibe reportes.") : this.explain(e); }
  async sendReport(r: { what: string; note: string; data: unknown; image: string; version: string }) { if (ARTIFACT) throw new Error(NO_CLOUD_MSG); const { error } = await (await this.c()).rpc("mf_report_send", { p_what: r.what, p_note: r.note, p_data: r.data, p_image: r.image || null, p_version: r.version }); if (error) throw this.repErr(error); }
  async listReports() { const { data, error } = await (await this.c()).from("mf_reports").select("id, created_at, what, note, image, version, done, data").order("done").order("created_at", { ascending: false }).limit(60); if (error) throw this.repErr(error); return data as { id: string; created_at: string; what: string; note: string; image: string | null; version: string; done: boolean; data: Record<string, unknown> }[]; }
  async doneReport(id: string, on: boolean) { const { error } = await (await this.c()).rpc("mf_report_done", { p_id: id, p_done: on }); if (error) throw this.repErr(error); }
  async deleteMine(id: string) { const { error } = await (await this.c()).from("mf_songs").delete().eq("id", id); if (error) throw this.explain(error); }

  async list(ids: string[]) {
    if (ARTIFACT) throw new Error(NO_CLOUD_MSG);
    if (!ids.length) return [];
    const { data, error } = await (await this.c()).rpc("mf_list_songs", { p_ids: ids });
    if (error) throw this.explain(error);
    return data as { id: string; title: string; updated_at: string }[];
  }
}

/** Canal en vivo de una canción: operaciones, cursores y presencia del dúo. */
export class LiveSession {
  channel: RealtimeChannel;
  peers: Peer[] = [];
  connected = false;
  onOps: (ops: Op[], from: string) => void = () => {};
  onPeers: (peers: Peer[]) => void = () => {};
  onCursor: (key: string, c: Peer["cursor"]) => void = () => {};
  onSnapshotRequest: (from: string) => void = () => {};
  onSnapshot: (json: string, from: string, joined: boolean) => void = () => {};
  onCheck: (from: string, h: string) => void = () => {};
  /** Entró al canal, o volvió después de un corte. */
  onJoined: () => void = () => {};
  /** Los cambios que se mandaron: promesa de si la nube los recibió; null, no hay señal. */
  onSent: (ok: Promise<boolean> | null) => void = () => {};
  onReloadHint: () => void = () => {};
  /** Alguien cerró un enlace: la llave del canal cambió y cada quien pide la suya a la nube. */
  onRekey: () => void = () => {};
  /** La nube no dejó entrar al canal (llave vieja) o se cayó la conexión. */
  onDenied: () => void = () => {};
  /** El anfitrión avisa la versión que acaba de guardar (así nadie choca con ella al tomar el relevo). */
  onSaved: (version: number) => void = () => {};
  private me: Peer;

  /** `liveKey` (migración 006): llave secreta del canal, la da la base solo a quien tiene acceso. */
  constructor(cloud: Cloud, public songId: string, name: string, color: string, liveKey?: string) {
    this.me = { key: clientId, name, color };
    if (!cloud.client) throw new Error("La nube todavía no está lista.");
    this.channel = cloud.client.channel(liveKey ? `mf-song-${songId}-${liveKey}` : `mf-song-${songId}`, {
      // Privado (migración 011): al entrar, la nube revisa que la llave sea la vigente.
      config: { private: true, broadcast: { self: false, ack: true }, presence: { key: clientId } },
    });
    this.channel
      .on("broadcast", { event: "ops" }, ({ payload }) => this.onOps(payload.ops as Op[], payload.from))
      .on("broadcast", { event: "cursor" }, ({ payload }) => this.onCursor(payload.from, payload.c))
      .on("broadcast", { event: "hello" }, ({ payload }) => { if (!payload.only || payload.only === clientId) this.onSnapshotRequest(payload.from); })
      .on("broadcast", { event: "snapshot" }, ({ payload }) => void this.gotCopy(payload))
      .on("broadcast", { event: "check" }, ({ payload }) => { if (typeof payload?.h === "string") this.onCheck(String(payload.from), payload.h); })
      .on("broadcast", { event: "saved" }, ({ payload }) => { if (typeof payload?.v === "number") this.onSaved(payload.v); })
      .on("broadcast", { event: "reload" }, ({ payload }) => { if (!payload.to || payload.to === clientId) this.onReloadHint(); })
      .on("broadcast", { event: "rekey" }, () => this.onRekey())
      .on("presence", { event: "sync" }, () => {
        const st = this.channel.presenceState<Peer>();
        this.peers = Object.values(st).map((arr) => arr[0]).filter(Boolean);
        this.onPeers(this.peers);
      })
      .subscribe(async (status) => {
        this.connected = status === "SUBSCRIBED";
        if (status === "CHANNEL_ERROR") this.onDenied();
        if (this.connected) {
          await this.channel.track(this.me);
          this.onJoined();
        }
      });
  }
  /** El anfitrión es quien guarda en la base mientras ambos están conectados. */
  get isHost() {
    const keys = this.peers.map((p) => p.key).sort();
    return !keys.length || keys[0] === clientId;
  }
  get others() { return this.peers.filter((p) => p.key !== clientId); }
  sendOps(ops: Op[]) {
    if (!this.connected) { this.onSent(null); return; }
    const payload = { ops, from: clientId };
    // Los mensajes grandes (deshacer de canciones largas) van como aviso de recarga.
    if (JSON.stringify(payload).length > 180_000) {
      this.onSent(this.go("reload", {}));
      return;
    }
    this.onSent(this.go("ops", payload));
  }
  /** Manda y dice si la nube lo recibió. */
  private go(event: string, payload: Record<string, unknown>): Promise<boolean> { return this.channel.send({ type: "broadcast", event, payload }).then((r) => r === "ok", () => false); }
  sendHello(p: Record<string, unknown>) { if (this.connected) void this.go("hello", p); }
  sendCheck(p: Record<string, unknown>) { if (this.connected) void this.go("check", p); }
  /** Partes de una copia que llega en varios mensajes. */
  private parts = new Map<string, string[]>();
  private async gotCopy(p: { to?: string; from?: string; json?: string; z?: string; id?: string; k?: number; n?: number; joined?: boolean }) {
    if (p.to !== clientId) return; const from = String(p.from ?? "");
    if (typeof p.json === "string") { this.onSnapshot(p.json, from, !!p.joined); return; }
    if (typeof p.z !== "string" || typeof p.id !== "string" || !Number.isInteger(p.k) || !Number.isInteger(p.n) || p.n! < 1 || p.n! > 60 || p.k! < 0 || p.k! >= p.n!) return;
    const id = `${from}${p.id}`, l = this.parts.get(id) ?? []; l[p.k!] = p.z; this.parts.set(id, l); if (this.parts.size > 4) this.parts.delete(this.parts.keys().next().value!);
    if (l.filter((x) => x !== undefined).length < p.n!) return; this.parts.delete(id); try { this.onSnapshot(await unpack(l.join("")), from, !!p.joined); } catch { /* copia dañada: la huella la vuelve a pedir */ }
  }
  sendSaved(v: number) {
    if (this.connected) this.channel.send({ type: "broadcast", event: "saved", payload: { v } });
  }
  async sendRekey() { if (this.connected) await this.channel.send({ type: "broadcast", event: "rekey", payload: {} }); }
  sendCursor(c: Peer["cursor"]) {
    if (this.connected) this.channel.send({ type: "broadcast", event: "cursor", payload: { from: clientId, c } });
  }
  /** La canción completa para alguien. Va comprimida y, si no cabe en un mensaje, en partes. */
  async sendSnapshot(to: string, json: string, joined = false) {
    if (!this.connected) return; if (json.length < 170_000) { void this.go("snapshot", { to, from: clientId, json, joined }); return; }
    const z = await pack(json).catch(() => null); if (z === null) { void this.go("reload", { to }); return; }
    const MAX = 150_000, n = Math.ceil(z.length / MAX), id = Math.random().toString(36).slice(2, 10); for (let k = 0; k < n; k++) await this.go("snapshot", { to, from: clientId, id, k, n, z: z.slice(k * MAX, (k + 1) * MAX), joined });
  }
  async close() { await this.channel.unsubscribe(); }
}
