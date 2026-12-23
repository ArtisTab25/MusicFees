// «Enséñale tu percusión»: tocas cada golpe unas ocho veces y la app aprende a distinguirlos. Sirve una conga, y también
// la mesa, el pecho o la boca. Los ejemplos se guardan como números, no como audio.
import "./compose.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { Recorder } from "./recorder";
import { bajar, golpes } from "./oido";
import type { Heard } from "./captura";
import { checkKit, kits, saveKit, strikePrint, useKit, type Kit } from "./golpes";
import { onGone } from "./ui";
import { levelBar } from "../audio/nivelUi";
import { setMicKind } from "../audio/mic";
import { DRUM_PIECES, LATIN_PIECES, WORLD_PIECES } from "../score/instruments";

export const PIECES = [["Batería", DRUM_PIECES], ["Percusión latina", LATIN_PIECES], ["Percusión del mundo", WORLD_PIECES]] as const;
export const pieceName = (gm: number) => PIECES.flatMap(([, l]) => l).find((p) => p.id === gm)?.name ?? `Pieza ${gm}`;
const NEED = 8;

export function golpesSheet(s: Sheets, id?: string) {
  const c = s.c, found = kits().find((k) => k.id === id); let kit: Kit = found ?? { id: `kit-${crypto.randomUUID()}`, name: "", strokes: [] };
  const name = h("input", { id: "gk-name", type: "text", value: kit.name, placeholder: "Mi mesa, congas de la casa", onchange: () => { kit.name = name.value.trim(); keep(); } }) as HTMLInputElement;
  const stroke = h("input", { id: "gk-stroke", type: "text", placeholder: "Abierto, slap, punta" }) as HTMLInputElement;
  const sound = h("select", { id: "gk-sound" }, ...PIECES.map(([g, l]) => h("optgroup", { label: g }, ...l.map((p) => h("option", { value: p.id, selected: p.id === 63 }, p.name))))) as HTMLSelectElement;
  const list = h("div", { class: "gk-list" }), status = h("p", { class: "hm-status", role: "status" }, "Escribe el nombre del golpe, elige cómo suena y tócalo ocho veces, dejando un respiro entre uno y otro."), check = h("p", { class: "note", "aria-live": "polite" });
  const keep = () => { try { saveKit({ ...kit, name: kit.name || "Mi percusión" }); } catch { c.toast("No pude guardar en este dispositivo.", true); } };
  let rec: Recorder | null = null, tick = 0;
  const halt = () => { clearInterval(tick); const t = rec?.stop() ?? null; rec = null; return t; };
  /** Graba hasta juntar `n` golpes, hasta que lo detengan o 20 s. */
  const listen = async (btn: HTMLButtonElement, label: string, n: number, done: (x: Float32Array, on: Heard[]) => void) => {
    const finish = () => { const t = halt(); btn.replaceChildren(icon("mic", 20), label); btn.classList.remove("on"); if (!t) return; void bajar(t.x, t.sr).then(async (x) => { const on = await golpes(x, 16000); if (body.isConnected) done(x, on.slice(0, Math.max(n, 12))); }); };
    if (rec) { finish(); return; }
    const r = new Recorder(); setMicKind("ritmo");
    try { await r.open(); } catch { c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; }
    if (!body.isConnected) { r.stop(); return; }
    rec = r; btn.replaceChildren(icon("close", 20), "Detener"); btn.classList.add("on"); const t0 = r.now; let busy = false;
    tick = window.setInterval(async () => { if (busy) return; busy = true; const secs = r.now - t0, k = (await golpes(r.slice(t0, r.now), r.sampleRate)).length; busy = false; if (rec !== r) return; status.textContent = n < 99 ? `Oí ${Math.min(k, n)} de ${n}` : `Oí ${k} golpes`; if (k >= n || secs > 20) window.setTimeout(() => { if (rec === r) finish(); }, 350); }, 300);
  };
  const recBtn = h("button", { class: "rec" }, icon("mic", 20), "Grabar este golpe");
  recBtn.onclick = () => {
    const nm = stroke.value.trim() || pieceName(Number(sound.value)), gm = Number(sound.value);
    void listen(recBtn, "Grabar este golpe", NEED, (x, on) => {
      if (on.length < 4) { status.textContent = `Solo oí ${on.length}. Tócalos más fuerte o más cerca, con un respiro entre uno y otro.`; return; }
      const ex = on.map((q) => strikePrint(x, 16000, q.s)), old = kit.strokes.find((k) => k.name === nm);
      if (old) { old.gm = gm; old.ex = [...old.ex, ...ex].slice(-12); } else kit.strokes.push({ name: nm, gm, ex });
      stroke.value = ""; status.textContent = `«${nm}» aprendido con ${ex.length} golpes.${kit.strokes.length < 2 ? " Ahora enséñame otro distinto." : ""}`; keep(); draw();
    });
  };
  const testBtn = h("button", { class: "rec" }, icon("mic", 20), "Probar");
  testBtn.onclick = () => void listen(testBtn, "Probar", 99, (x, on) => {
    if (!on.length) { status.textContent = "No oí golpes."; return; }
    const r = useKit(kit, x, 16000, on); status.textContent = `Oí: ${r.map((n) => { const k = kit.strokes.find((q) => q.gm === n.p); return (k?.name ?? pieceName(n.p)) + ((n.c ?? 1) < 0.5 ? " (?)" : ""); }).join(", ")}`;
  });
  const draw = () => {
    list.replaceChildren(...kit.strokes.map((k) => h("div", { class: "gk-row" }, h("span", null, h("b", null, k.name), h("small", null, `${pieceName(k.gm)} · ${k.ex.length} ejemplos`)),
      h("button", { class: "ibtn", "aria-label": `Borrar ${k.name}`, onclick: () => { kit = { ...kit, strokes: kit.strokes.filter((q) => q !== k) }; keep(); draw(); } }, icon("trash", 18)))));
    testBtn.hidden = kit.strokes.length < 2; const r = kit.strokes.length > 1 ? checkKit(kit) : null;
    check.textContent = r?.total ? (r.mixed.length ? `Se parecen mucho: ${r.mixed.map((m) => m.join(" y ")).join("; ")}. Toca esos golpes más distintos o enséñalos otra vez.` : `Los distingue bien: ${r.right} de ${r.total} ejemplos.`) : "";
  };
  const others = kits().filter((k) => k.id !== kit.id);
  const body = h("div", { class: "hm" },
    others.length && !found ? h("div", { class: "inline" }, h("span", { class: "lbl" }, "Guardadas:"), ...others.map((k) => h("button", { class: "ghost", onclick: () => golpesSheet(s, k.id) }, k.name))) : null,
    h("div", { class: "field" }, h("label", { for: "gk-name" }, "Nombre del instrumento"), name), list, check,
    h("div", { class: "field" }, h("label", { for: "gk-stroke" }, "Golpe"), stroke), h("div", { class: "field" }, h("label", { for: "gk-sound" }, "Suena como"), sound),
    h("div", { class: "inline" }, recBtn, testBtn), status, levelBar({ compact: true, idle: "Al grabar, aquí ves si te oigo bien." }),
    h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => { if (kit.strokes.length < 2) { c.toast("Enséñame al menos dos golpes distintos."); return; } keep(); c.prefs["cap:kit"] = kit.id; c.prefs["cap:que"] = "percu"; c.prefs["cap:modo"] = "toma"; c.savePrefs(); void s.compose("hum"); } }, "Usarla para escribir"),
      found ? h("button", { class: "ghost danger", onclick: () => { if (confirm(`¿Borrar «${kit.name}» y lo que aprendió?`)) { saveKit({ ...kit, strokes: [] }); s.back(); } } }, "Borrar instrumento") : null));
  draw(); s.panel("Enséñale tu percusión", "full", body); onGone(body, () => halt());
}
