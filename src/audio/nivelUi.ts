// Barra del nivelador: la misma en todo lo que escucha (hoja, Cuaderno, transcriptor, afinador, Aprender, Oído).
import "./nivel.css";
import { h, mientrasViva } from "../ui/dom";
import { calibrate, GAIN_MAX, GAIN_MIN, ZONE_TEXT, type Zone } from "./nivel";
import { currentMic, onMic, openMic, saveMic } from "./mic";

/** `compact`: solo barra y texto. La barra se mueve cuando hay un micrófono abierto y se apaga sola al salir de la página. */
export function levelBar(o: { compact?: boolean; idle?: string } = {}): HTMLElement {
  const fill = h("i"), txt = h("span", { class: "nv-txt" }), say = h("span", { class: "sr-only", role: "status" });
  const bar = h("div", { class: "nv-bar", "aria-hidden": "true" }, fill, h("b", { style: "left:42%" }), h("b", { style: "left:96%" }));
  const slider = h("input", { type: "range", min: String(Math.log2(GAIN_MIN)), max: String(Math.log2(GAIN_MAX)), step: "0.1", value: "0", "aria-label": "Sensibilidad del micrófono" }) as HTMLInputElement;
  const auto = h("input", { type: "checkbox", checked: true }) as HTMLInputElement;
  const test = h("button", { class: "ghost", type: "button" }, "Probar 5 segundos");
  const res = h("p", { class: "note", "aria-live": "polite" });
  const more = o.compact ? null : h("details", { class: "nv-more" }, h("summary", null, "Ajustar micrófono"),
    h("label", { class: "check" }, auto, " Ajustar la sensibilidad sola"),
    h("label", { class: "nv-sens" }, h("span", null, "Sensibilidad"), slider), test, res);
  const box = h("div", { class: "nivel", "data-z": "off" }, bar, txt, say, more);
  let raf = 0, zone: Zone | "" = "", since = 0, spoken = "";
  const idle = () => { box.dataset.z = "idle"; fill.style.transform = "scaleX(0)"; txt.textContent = o.idle ?? "El micrófono está apagado."; zone = ""; };
  const tick = () => {
    const m = currentMic();
    if (!m || !box.isConnected) { raf = 0; idle(); return; }
    fill.style.transform = `scaleX(${m.meter.level.toFixed(3)})`;
    const now = performance.now();
    if (m.meter.zone !== zone) { zone = m.meter.zone; since = now; }
    // El texto espera un instante para no parpadear; saturado sale de inmediato.
    if (box.dataset.z !== zone && (zone === "clip" || now - since > 220)) {
      box.dataset.z = zone; txt.textContent = ZONE_TEXT[zone as Zone];
      if (zone !== spoken && zone !== "good" && zone !== "off") { say.textContent = ZONE_TEXT[zone as Zone]; spoken = zone; }
    }
    if (document.activeElement !== slider) slider.value = String(Math.log2(m.meter.gain));
    auto.checked = m.meter.auto;
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (box.isConnected && currentMic() && !raf) raf = requestAnimationFrame(tick); else if (!currentMic() && !raf) idle(); };
  mientrasViva(onMic, box, () => { if (seen && !box.isConnected) return false; wake(); });
  let seen = false; requestAnimationFrame(() => { seen = box.isConnected; wake(); });
  slider.oninput = () => { const m = currentMic(); if (!m) return; m.meter.auto = false; m.meter.gain = 2 ** Number(slider.value); saveMic(m); };
  auto.onchange = () => { const m = currentMic(); if (m) { m.meter.auto = auto.checked; saveMic(m); } };
  test.onclick = async () => {
    test.disabled = true;
    let own = false, m = currentMic();
    try {
      if (!m) { m = await openMic(); own = true; }
      const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000)), was = m.meter.auto; m.meter.auto = false;
      res.textContent = "Guarda silencio un momento…"; await wait(0.4); let noise = 0, peak = 0;
      const an = m.ac.createAnalyser(); an.fftSize = 2048; const src = m.ac.createMediaStreamSource(m.stream); src.connect(an);
      const b = new Float32Array(2048), read = () => { an.getFloatTimeDomainData(b); let p = 0, e = 0; for (const v of b) { p = Math.max(p, Math.abs(v)); e += v * v; } return { p, r: Math.sqrt(e / b.length) }; };
      const rs: number[] = []; for (let i = 0; i < 24; i++) { await wait(0.05); rs.push(read().r); } noise = rs.sort((x, y) => x - y)[12];
      res.textContent = "Ahora toca suave y luego fuerte…"; for (let i = 0; i < 68; i++) { await wait(0.05); peak = Math.max(peak, read().p); }
      src.disconnect();
      const r = calibrate(noise, peak); m.meter.auto = was;
      if (r.ok) { m.meter.gain = r.gain; m.meter.noise = noise; saveMic(m); }
      res.textContent = r.text;
    } catch { res.textContent = "No pude usar el micrófono. Revisa el permiso de la app."; }
    if (own) m?.close();
    test.disabled = false;
  };
  return box;
}
