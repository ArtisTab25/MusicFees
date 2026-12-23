// Administración de cuentas (solo administradores) y segundo factor de quien administra.
import type { Sheets } from "./sheets";
import { h, icon } from "./dom";
import { passwordProblem } from "../collab/cloud";

/** Campo para el código de 6 dígitos de la app autenticadora. */
function codeForm(label: string, go: (code: string) => Promise<void>) {
  const input = h("input", { type: "text", id: "mfa-code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "7", placeholder: "123456" }) as HTMLInputElement;
  const msg = h("p", { class: "progress", role: "alert" });
  const btn = h("button", { class: "primary" }, label);
  return h("form", { class: "sec", onsubmit: async (e: Event) => {
    e.preventDefault();
    const code = input.value.replace(/\D/g, "");
    if (code.length !== 6) { msg.textContent = "El código tiene 6 números."; return; }
    btn.disabled = true; msg.textContent = "Comprobando…";
    try { await go(code); } catch (err) { msg.textContent = (err as Error).message; input.select(); }
    btn.disabled = false;
  } }, h("div", { class: "field" }, h("label", { for: "mfa-code" }, "Código de tu app autenticadora"), input), btn, msg);
}
/** Pide el código antes de mostrar las cuentas (si el administrador ya activó el segundo factor). */
function askCode(s: Sheets) {
  s.panel("Cuentas", "full",
    h("p", { class: "note" }, "Administrar cuentas pide tu segundo factor. Abre tu app autenticadora y escribe el código de MusicFees."),
    codeForm("Entrar a Cuentas", async (code) => { await s.c.cloud.mfaVerify(code); usersSheet(s); }));
}
/** Activar o quitar el segundo factor. */
function factorSection(s: Sheets) {
  const { cloud } = s.c, box = h("div", { class: "sec" });
  const draw = async () => {
    const title = h("h3", null, "Verificación en dos pasos");
    let on: boolean;
    try { on = (await cloud.mfa()).enrolled; } catch (e) { box.replaceChildren(title, h("p", { class: "note" }, (e as Error).message)); return; }
    if (on) {
      const off = h("button", { class: "ghost danger", onclick: async () => {
        if (!confirm("¿Quitar la verificación en dos pasos? Bastará tu contraseña para administrar cuentas.")) return;
        try { await cloud.mfaRemove(); s.c.toast("Verificación en dos pasos quitada."); await draw(); } catch (e) { s.c.toast((e as Error).message, true); }
      } }, "Quitar verificación");
      box.replaceChildren(title, h("p", null, "Activada. Para crear, borrar o cambiar cuentas hace falta tu código, aunque alguien tenga tu contraseña."), off);
      return;
    }
    box.replaceChildren(title,
      h("p", { class: "note" }, "Protege la administración de cuentas con un código que cambia cada 30 segundos. Necesitas una app autenticadora en tu teléfono (Google Authenticator, Aegis, 1Password…)."),
      h("button", { class: "ghost", onclick: async (ev: Event) => {
        (ev.currentTarget as HTMLButtonElement).disabled = true;
        try {
          const f = await cloud.mfaEnroll();
          box.replaceChildren(title,
            h("p", null, "Escanea este código con tu app autenticadora, o escribe la clave a mano."),
            h("img", { src: f.qr, alt: "Código QR para la app autenticadora", width: "180", height: "180", style: "background:#fff;padding:8px;border-radius:8px" }),
            h("p", null, "Clave: ", h("code", { style: "word-break:break-all;user-select:all" }, f.secret)),
            h("p", { class: "note" }, "Guarda la clave en un lugar seguro: si pierdes el teléfono, con ella recuperas los códigos."),
            codeForm("Activar verificación", async (code) => { await cloud.mfaVerify(code, f.id); s.c.toast("Verificación en dos pasos activada."); await draw(); }));
        } catch (e) { s.c.toast((e as Error).message, true); await draw(); }
      } }, "Activar verificación"));
  };
  void draw();
  return box;
}

export async function usersSheet(s: Sheets) {
  // Con segundo factor activado, primero el código (la función del servidor también lo exige).
  try { const m = await s.c.cloud.mfa(); if (m.enrolled && !m.passed) { askCode(s); return; } } catch { /* sin red: la lista dirá qué pasó */ }
  const { cloud } = s.c;
  const list = h("div", { class: "trlist" }, h("p", { class: "note" }, "Cargando…"));
  const ne = h("input", { type: "email", id: "nu-email", placeholder: "correo@ejemplo.com", "aria-label": "Correo de la cuenta nueva" });
  const nn = h("input", { type: "text", id: "nu-name", placeholder: "Nombre (opcional)", "aria-label": "Nombre" });
  const np = h("input", { type: "text", autocomplete: "off", id: "nu-pass", placeholder: "Contraseña (mínimo 10)", "aria-label": "Contraseña nueva" });
  const adm = h("input", { type: "checkbox", id: "nu-admin" });
  const msg = h("p", { class: "progress", "aria-live": "polite" });
  const when = (t: string | null) => (t ? new Date(t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "nunca");
  const draw = async () => {
    try {
      const rows = (await cloud.users()).sort((a, b) => Number(a.cloud_access !== false || a.is_admin) - Number(b.cloud_access !== false || b.is_admin));
      list.replaceChildren(...rows.map((u) => {
        const pw = u.provider === "email" ? h("button", { class: "ghost", onclick: async () => {
          const field = h("input", { type: "text", autocomplete: "off", placeholder: "Nueva contraseña", "aria-label": `Nueva contraseña de ${u.email}` });
          const ok = h("button", { class: "primary", onclick: async () => { const bad = passwordProblem(field.value, u.email); if (bad) { msg.textContent = bad; return; } try { await cloud.setPassword(u.id, field.value); msg.textContent = `Contraseña de ${u.email} cambiada.`; draw(); } catch (e) { msg.textContent = (e as Error).message; } } }, "Guardar");
          pw!.replaceWith(h("span", { class: "inline" }, field, ok));
          field.focus();
        } }, "Contraseña") : null;
        const del = h("button", { class: "ibtn", "aria-label": `Borrar ${u.email}` }, icon("trash", 18));
        del.onclick = async () => {
          if (!del.dataset.armed) { del.dataset.armed = "1"; del.style.background = "#e5484d"; msg.textContent = `Toca otra vez para borrar la cuenta ${u.email} y sus canciones de la nube. No se puede deshacer.`; return; }
          try { await cloud.deleteUser(u.id); draw(); } catch (e) { msg.textContent = (e as Error).message; }
        };
        const hasCloud = u.cloud_access !== false || u.is_admin;
        const acc = u.is_admin ? null : h("button", { class: hasCloud ? "ghost" : "primary", "aria-label": `${hasCloud ? "Quitar" : "Dar"} acceso a la nube a ${u.email}`, onclick: async () => {
          try { await cloud.setCloudAccess(u.id, !hasCloud); msg.textContent = hasCloud ? `${u.email} ya no guarda en la nube (sus canciones siguen ahí, solo de lectura).` : `${u.email} ya puede guardar en la nube.`; draw(); }
          catch (e) { msg.textContent = (e as Error).message; }
        } }, hasCloud ? "Quitar nube" : "Dar acceso a la nube");
        return h("div", { class: `tr${hasCloud ? "" : " pending"}`, style: "grid-template-columns:1fr auto" },
          h("div", { class: "nm" }, h("b", null, u.name || u.email), h("small", null, `${u.email} · ${u.provider === "google" ? "Google" : "correo"}${u.is_admin ? " · administrador" : ""} · ${hasCloud ? "con nube" : "esperando acceso a la nube"} · última entrada: ${when(u.last_sign_in_at)}`)),
          h("span", { class: "acts" }, acc, pw, u.id === cloud.session?.userId ? null : del));
      }));
    } catch (e) { list.replaceChildren(h("p", { class: "note" }, (e as Error).message)); }
  };
  s.panel("Cuentas", "full",
    h("form", { class: "sec", onsubmit: async (e: Event) => {
      e.preventDefault();
      { const bad = passwordProblem(np.value, ne.value); if (bad) { msg.textContent = bad; return; } }
      try { await cloud.createUser(ne.value, np.value, nn.value, adm.checked); msg.textContent = `Cuenta ${ne.value.trim()} creada. Ya puede entrar con ese correo y contraseña.`; ne.value = np.value = nn.value = ""; adm.checked = false; draw(); }
      catch (err) { msg.textContent = (err as Error).message; }
    } }, h("h3", null, "Nueva cuenta"),
      h("div", { class: "field" }, h("label", { for: "nu-email" }, "Correo"), ne),
      h("div", { class: "field" }, h("label", { for: "nu-name" }, "Nombre"), nn),
      h("div", { class: "field" }, h("label", { for: "nu-pass" }, "Contraseña"), np),
      h("label", { class: "inline", for: "nu-admin" }, adm, "También es administrador"),
      h("div", { class: "inline" }, h("button", { class: "primary" }, "Crear cuenta"), h("button", { type: "button", class: "ghost", onclick: () => s.library() }, "Volver a la biblioteca"))),
    msg, h("div", { class: "sec" }, h("h3", null, "Cuentas"), list),
    factorSection(s),
    h("p", { class: "note" }, "Cualquiera puede crear su cuenta con «Entrar con Google», pero guarda solo en su dispositivo hasta que le des acceso a la nube aquí. Las cuentas que creas tú ya traen la nube."));
  draw();
}
