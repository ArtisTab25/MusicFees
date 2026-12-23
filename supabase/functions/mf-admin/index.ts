// MusicFees: administración de cuentas. Solo la puede usar un administrador (mf_profiles.is_admin).
// Usa la llave de servicio, que vive en el servidor de Supabase y nunca llega al navegador.
// Acciones: list, create, password, delete, access (dar o quitar la nube). Y «delete-me», que cualquier cuenta usa para borrarse a sí misma.
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

// Solo responde a la app: la web publicada, la app de Android (Capacitor) y el servidor de desarrollo.
const ORIGINS = new Set(["https://artistab25.github.io", "https://localhost", "capacitor://localhost", "http://localhost", "http://localhost:5173", "http://localhost:4173"]);
const MIN_PASSWORD = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Misma regla que la app (src/collab/cloud.ts → passwordProblem): largo, variedad y que no sea el correo. */
function weak(password: string, email = ""): string | null {
  if (password.length < MIN_PASSWORD) return `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > 72) return "La contraseña puede tener hasta 72 caracteres.";
  if (new Set(password).size < 5) return "Usa una contraseña con más variedad de caracteres.";
  const user = email.toLowerCase().split("@")[0];
  if (user.length >= 4 && password.toLowerCase().includes(user)) return "La contraseña no debe contener el correo.";
  return null;
}
/** Nivel de la sesión («aal2» si pasó el segundo factor). El token ya se comprobó con getUser: aquí solo se lee. */
function sessionLevel(token: string): string {
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal ?? "aal1"; } catch { return "aal1"; }
}
/** Registro de lo que hace cada administrador (se ve en Supabase → Edge Functions → mf-admin → Logs). */
const audit = (who: string, action: string, target = "") => console.log(JSON.stringify({ mf_admin: action, by: who, target, at: new Date().toISOString() }));

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  const cors = {
    "Access-Control-Allow-Origin": ORIGINS.has(origin) ? origin : "https://artistab25.github.io",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: "Entra con tu cuenta primero." }, 401);
    // Si la cuenta activó la verificación en dos pasos, no basta la contraseña.
    if ((who.user.factors ?? []).some((f) => f.status === "verified") && sessionLevel(token) !== "aal2") {
      return json({ error: "Falta tu código de verificación en dos pasos. Abre Cuentas otra vez y escríbelo." }, 403);
    }
    const { data: me } = await admin.from("mf_profiles").select("is_admin").eq("id", who.user.id).maybeSingle();
    const body = await req.json().catch(() => ({}));

    // Borrar mi cuenta (lo pide Google Play): se borran sus canciones, versiones y la cuenta.
    if (body.action === "delete-me") {
      if (me?.is_admin) {
        const { count } = await admin.from("mf_profiles").select("id", { count: "exact", head: true }).eq("is_admin", true);
        if ((count ?? 0) <= 1) return json({ error: "Eres el único administrador: nombra a otro antes de borrar tu cuenta." }, 400);
      }
      await admin.from("mf_songs").delete().eq("owner_id", who.user.id);
      const { error } = await admin.auth.admin.deleteUser(who.user.id);
      if (error) throw error;
      audit(who.user.id, "delete-me");
      return json({ ok: true });
    }
    if (!me?.is_admin) return json({ error: "Solo un administrador puede administrar cuentas." }, 403);

    switch (body.action) {
      case "list": {
        const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 500 });
        if (error) throw error;
        const { data: profiles } = await admin.from("mf_profiles").select("id, display_name, is_admin, cloud_access");
        const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
        return json(data.users.map((u) => ({
          id: u.id, email: u.email ?? "", name: byId.get(u.id)?.display_name ?? "", is_admin: !!byId.get(u.id)?.is_admin,
          cloud_access: !!byId.get(u.id)?.cloud_access || !!byId.get(u.id)?.is_admin,
          created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null, provider: u.app_metadata?.provider ?? "email",
        })).sort((a, b) => a.created_at.localeCompare(b.created_at)));
      }
      case "create": {
        const email = String(body.email ?? "").trim().toLowerCase(), password = String(body.password ?? ""), name = String(body.name ?? "").trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Escribe un correo válido." }, 400);
        const bad = weak(password, email);
        if (bad) return json({ error: bad }, 400);
        const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: name ? { full_name: name } : {} });
        if (error) return json({ error: /already/i.test(error.message) ? "Ya existe una cuenta con ese correo." : "No se pudo crear la cuenta." }, 400);
        // Una cuenta que crea el administrador ya trae la nube (las de Google la esperan).
        await admin.from("mf_profiles").update(body.admin ? { is_admin: true, cloud_access: true } : { cloud_access: true }).eq("id", data.user.id);
        audit(who.user.id, body.admin ? "create-admin" : "create", data.user.id);
        return json({ id: data.user.id });
      }
      case "password": {
        const password = String(body.password ?? "");
        if (!UUID.test(String(body.id))) return json({ error: "Cuenta inválida." }, 400);
        const { data: target } = await admin.auth.admin.getUserById(String(body.id));
        const bad = weak(password, target?.user?.email ?? "");
        if (bad) return json({ error: bad }, 400);
        const { error } = await admin.auth.admin.updateUserById(String(body.id), { password });
        if (error) throw error;
        audit(who.user.id, "password", String(body.id));
        return json({ ok: true });
      }
      case "access": {
        if (!UUID.test(String(body.id))) return json({ error: "Cuenta inválida." }, 400);
        const on = body.on === true;
        const { error } = await admin.from("mf_profiles").update({ cloud_access: on }).eq("id", String(body.id));
        if (error) throw error;
        audit(who.user.id, on ? "cloud-on" : "cloud-off", String(body.id));
        return json({ ok: true });
      }
      case "delete": {
        if (!UUID.test(String(body.id))) return json({ error: "Cuenta inválida." }, 400);
        if (body.id === who.user.id) return json({ error: "No puedes borrar tu propia cuenta desde aquí." }, 400);
        // Sus canciones se borran con la cuenta (008: on delete cascade). Antes quedaban sin dueño, y una
        // canción sin dueño la abre y la sobrescribe cualquiera con su enlace.
        await admin.from("mf_songs").delete().eq("owner_id", String(body.id));
        const { error } = await admin.auth.admin.deleteUser(String(body.id));
        if (error) throw error;
        audit(who.user.id, "delete", String(body.id));
        return json({ ok: true });
      }
      default: return json({ error: "Acción desconocida." }, 400);
    }
  } catch (e) {
    // El detalle queda en los registros del servidor; a la app solo le llega un mensaje general.
    console.error("mf-admin:", (e as Error).message);
    return json({ error: "Error del servidor. Intenta de nuevo; si sigue, revisa los registros de mf-admin en Supabase." }, 500);
  }
});
