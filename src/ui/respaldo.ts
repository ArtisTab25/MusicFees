// Respaldo: descargar todo en un .zip (con las canciones de la nube si hay cuenta), restaurar y copias automáticas.
import type { Sheets } from "./sheets";
import { filePick, h } from "./dom";
import { exportBackup, importBackup, type CloudDoc } from "../collab/backup";
import { download } from "../export/exporters";

export function backupSheet(s: Sheets) {
  const { cloud } = s.c;
  const withCloud = h("input", { type: "checkbox", id: "bk-cloud", checked: !!cloud.session }) as HTMLInputElement;
  /** Baja las canciones propias de la nube, una por una. Las que fallen se cuentan y se dicen. */
  const fetchCloud = async (say: (m: string) => void): Promise<{ docs: CloudDoc[]; failed: number }> => {
    const docs: CloudDoc[] = []; let failed = 0;
    if (!cloud.session || !withCloud.checked) return { docs, failed };
    const list = await cloud.mySongs();
    for (const [i, x] of list.entries()) {
      say(`Bajando de la nube ${i + 1} de ${list.length}: ${x.title}`);
      try { const row = await cloud.get(x.id); if (row) docs.push({ id: x.id, json: row.data, t: Date.parse(row.updated_at) }); else failed++; } catch { failed++; }
    }
    return { docs, failed };
  };
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const mb = (b: number) => (b / 1048576 >= 1 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const status = h("p", { class: "note", role: "status" }, "");
  const save = h("button", { class: "primary", onclick: async () => {
    save.disabled = true; status.textContent = "Preparando el respaldo…";
    try {
      const { docs, failed } = await fetchCloud((m) => { status.textContent = m; });
      status.textContent = "Armando el archivo…";
      const { zip, summary } = await exportBackup(docs);
      const d = new Date();
      const name = `MusicFees-respaldo-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.zip`;
      await download(zip as BlobPart, name, "application/zip");
      status.textContent = `Listo: ${n(summary.songs, "canción", "canciones")}, ${n(summary.versions, "versión", "versiones")}, ${n(summary.charts, "hoja de cifrado", "hojas de cifrado")} y ${summary.trash} en la papelera (${mb(summary.bytes)}). Guárdalo fuera del teléfono (correo, Drive, computadora).${failed ? ` No pude bajar ${n(failed, "canción", "canciones")} de la nube: revisa tu conexión y vuelve a intentar.` : ""}`;
      try { localStorage.setItem("mf:lastBackup", String(Date.now())); } catch { /* nada */ }
    } catch (e) { status.textContent = `No pude armar el respaldo: ${(e as Error).message}`; }
    save.disabled = false;
  } }, "Descargar respaldo (.zip)");
  const input = h("input", { type: "file", accept: ".zip,application/zip" }) as HTMLInputElement;
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    status.textContent = "Restaurando…";
    try {
      const r = await importBackup(new Uint8Array(await f.arrayBuffer()));
      status.textContent = `Restaurado: ${n(r.songsNew, "canción nueva", "canciones nuevas")}, ${r.songsUpdated} actualizadas, ${r.songsKept} ya estaban al día; ${n(r.versions, "versión", "versiones")}, ${n(r.charts, "hoja o repertorio", "hojas o repertorios")}${r.ideas ? `, ${n(r.ideas, "idea del Cuaderno", "ideas del Cuaderno")}` : ""} y ${r.trash} de la papelera. Nada se borró.`;
      s.c.toast("Respaldo restaurado. Abre la Biblioteca para verlas.");
    } catch (e) { status.textContent = `No pude restaurar: ${(e as Error).message}`; }
    input.value = "";
  };
  const last = Number((() => { try { return localStorage.getItem("mf:lastBackup"); } catch { return null; } })() || 0);
  // Respaldos automáticos: uno por semana dentro del dispositivo; de ahí se recupera una sola cosa.
  const autoSec = h("div", { class: "sec" });
  const drawAuto = async () => {
    const ab = await import("../collab/autobackup");
    const list = await ab.snaps().catch(() => []);
    const on = s.c.prefs.autoBackup !== false;
    const sw = h("input", { type: "checkbox", id: "pf-auto", checked: on, onchange: () => { s.c.prefs.autoBackup = sw.checked; s.c.savePrefs(); void drawAuto(); } }) as HTMLInputElement;
    const rows = list.map((sn) => {
      const items = h("div", { class: "auto-items" });
      const open = h("button", { class: "ghost", onclick: async () => {
        open.disabled = true;
        const all = await ab.snapItems(sn.id);
        items.replaceChildren(...all.map((it) => h("div", { class: "inline" },
          h("span", null, `${it.kind === "song" ? "Canción" : "Hoja"}: ${it.title}`),
          h("button", { class: "ghost", onclick: async (ev: Event) => {
            (ev.currentTarget as HTMLButtonElement).disabled = true;
            try { s.c.toast(await ab.restoreItem(sn.id, it)); } catch (e) { s.c.toast((e as Error).message, true); }
          } }, "Recuperar"))));
        if (!all.length) items.textContent = "Ese respaldo está vacío.";
      } }, "Ver qué trae");
      return h("div", null, h("div", { class: "inline" }, h("span", null, `${new Date(sn.t).toLocaleDateString()}: ${n(sn.songs, "canción", "canciones")}, ${n(sn.charts, "hoja", "hojas")} (${mb(sn.bytes)})`), open), items);
    });
    autoSec.replaceChildren(h("h3", null, "Respaldos automáticos"),
      h("label", { class: "inline", for: "pf-auto" }, sw, h("span", null, "Guardar uno por semana en este dispositivo")),
      ...(rows.length ? rows : [h("p", { class: "note" }, on ? "El primero se guarda solo en los próximos minutos de uso." : "Apagado.")]),
      h("p", { class: "note" }, "Se quedan los 4 más recientes. Recuperar una canción la deja en Archivo → Versiones (la de ahora no se toca); una hoja vuelve como copia. Si se pierde el teléfono se pierden con él: descarga uno de vez en cuando."),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: async (ev: Event) => {
        (ev.currentTarget as HTMLButtonElement).disabled = true;
        try { await ab.takeSnap(); s.c.toast("Respaldo guardado en el dispositivo."); } catch (e) { s.c.toast(`No pude guardarlo: ${(e as Error).message}`, true); }
        void drawAuto();
      } }, "Guardar uno ahora")));
  };
  void drawAuto();
  s.panel("Respaldo", "full",
    h("p", null, "Guarda en un solo archivo todas las canciones de este dispositivo, sus versiones, la papelera, carpetas, etiquetas y preferencias."),
    cloud.session ? h("label", { class: "inline", for: "bk-cloud" }, withCloud, h("span", null, "Incluir mis canciones de la nube")) : null,
    h("div", { class: "inline" }, save),
    h("h3", null, "Restaurar"),
    filePick(input, "Elegir respaldo (.zip)"),
    status,
    autoSec,
    h("p", { class: "note" }, `${last ? `Último respaldo: ${new Date(last).toLocaleString()}. ` : ""}Restaurar no borra nada: si una canción está aquí y en el respaldo, se queda la guardada más recientemente. No incluye tu sesión ni los modelos descargados.`));
}
